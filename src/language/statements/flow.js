import {snap} from '../statement.js'
import {placeGroup,readPlacement} from '../placement.js'

export const topLevel=['param','model','def']

function declareValue(s,command){
 const name=s.declare()
 s.take('=')
 let value=s.expression()
 if(command==='param'){
  if(value.bool)s.failHead('UNITS','A parameter must be a number','Use 1 or 0 and test it with if flag == 1.')
  value=s.c.parameter(s,name,value)
  s.c.params.set(name,value.v)
 }
 s.bind(name,value)
}
function model(s){
 const t=s.take()
 let title
 try{
  if(!t.v.startsWith('"'))throw Error()
  title=JSON.parse(t.v)
 }catch{s.fail('SYNTAX','Invalid title','Use double quotes around the model title.',{},t)}
 if(!title.length||title.length>96)s.fail('NAME','Invalid title length','Use 1–96 characters.')
 s.c.scene.name=title
}
function define(s){
 const name=s.declare(),args=s.tuple(null,'(',')',()=>s.name())
 if(!s.row.body.length||new Set(args).size!==args.length||args.includes('pi'))s.failHead('DEF','Invalid definition','Use distinct parameters and a nonempty body.')
 s.bind(name)
 s.c.defs.set(name,{args,body:s.row.body})
}
function groupPlacement(s){
 return readPlacement(s,(option,token,place)=>{
  // One material for every part, such as a library part that brings no color of its own.
  if(option==='mat'){place.material=s.peek();s.find(s.c.materials,'material');return true}
  if(option!=='mirror')return false
  place.mirror=s.name()
  if(!['x','y','z'].includes(place.mirror))s.fail('CLAUSE','Unknown mirror axis '+place.mirror,'Use mirror x, mirror y or mirror z.',{},token)
  return true
 })
}
// Run a block whose parts form one group, then place the group as a unit.
function runGroup(s,name,rows,env){
 const {c,scope}=s,place=groupPlacement(s)
 s.end()
 const id=scope.prefix+name+scope.suffix
 if(c.ids.has(id))s.failHead('DUPLICATE','Duplicate name '+id,'Change the group name.')
 const start={parts:c.order.length,groups:c.groups.length,deferred:c.deferred.length}
 const group={id,group:true,line:s.head.line,kind:'group',members:[]}
 s.bind(name,group)
 c.run(rows,{env,local:new Set(),prefix:scope.prefix+name+'_',suffix:scope.suffix,depth:scope.depth+1,editing:null})
 group.members=c.order.slice(start.parts)
 c.ids.set(id,group);c.groups.push(group)
 if(place.material)for(const part of c.visibleMembers(group)){
  const node=c.nodes.get(part.id)
  for(const key of ['color','metal','rough','glow'])delete node[key]
  Object.assign(node,c.materials.get(place.material))
  delete c.painted[part.id];delete c.surfaceSettings[part.id]
  c.paint(part.id,{material:place.material})
 }
 // A definition can contain only calculations and checks.
 if(!group.members.length&&!place.kind&&!place.turn&&!place.mirror)return
 if(group.members.length||!c.errors.size)placeGroup(c,s,group,place,start)
}
function use(s){
 const name=s.declare()
 s.take('=')
 const definition=s.find(s.c.defs,'definition','Define this block before calling it.')
 const values=s.tuple(definition.args.length,'(',')',()=>s.expression()),env=new Map(s.scope.env)
 definition.args.forEach((arg,i)=>env.set(arg,values[i]))
 runGroup(s,name,definition.body,env)
}
function group(s){
 const name=s.declare()
 runGroup(s,name,s.row.body,new Map(s.scope.env))
}
function repeat(s){
 const {scope,row,c}=s,name=s.name()
 s.take('in')
 const count=s.number()
 s.end()
 if(!row.body.length||name==='pi'||!Number.isInteger(count)||count<1||count>512)
  s.failHead('REPEAT','Invalid repeat','Supply an integer count from 1 to 512 and a nonempty body.',{count})
 for(let i=0;i<count;i++)c.run(row.body,{...scope,env:new Map(scope.env).set(name,{v:i,l:0,a:0}),local:new Set(),suffix:scope.suffix+'_'+i,depth:scope.depth+1})
}
// Both branches share the scope of the statement, so a let inside the body stays visible after it.
function choose(s){
 const yes=s.condition(),{row,c,scope}=s
 s.end()
 if(yes)c.run(row.body,scope)
 else if(row.otherwise){
  const next=row.otherwise
  if(next.tokens[0].v==='else')c.run(next.body,scope)
  else c.run([next],scope)
 }
}
function assertion(s){
 const start=s.j,first=s.expression(),{compared}=s
 if(!first.bool)s.fail('OPERATOR','Expected a comparison','Use ==, !=, <, >, <= or >=.')
 const [only]=compared
 const single=compared.length===1&&!s.tokens.slice(start,s.j).some(token=>['and','or','not','?'].includes(token.v))
 if(single)s.record(first.v,'assert '+only.op,{left:snap(only.left),right:snap(only.right),delta:snap(only.left-only.right)},'Adjust an input or placement. Delta is left minus right.')
 else s.record(first.v,'assert',{compared:compared.map(({op,left,right})=>({op,left:snap(left),right:snap(right)}))},'Adjust an input or placement so that the whole condition holds.')
}
export const commands={param:declareValue,let:declareValue,model,def:define,use,group,repeat,if:choose,assert:assertion}
