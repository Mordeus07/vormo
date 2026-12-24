import {functions} from '../quantities.js'
import {isPoint,snap} from '../statement.js'
import {placeGroup,readPlacement} from '../placement.js'

export const topLevel=['param','model','def']

function declareValue(s,command){
 const name=s.declare()
 s.take('=')
 if(command==='let'&&(s.peek()==='['||s.peek()==='(')){const made=s.peek()==='['?s.list():s.value();if(made.list||made.tuple){if(made.list&&!made.list.length)s.failHead('LIST','The list is empty','Write let sizes = [1cm,2cm,3cm].');s.bind(name,made);return}s.j=s.tokens.findIndex(t=>t.v==='=')+1}
 // A color can have a name too: param paint = #a3141a, or let skin = night ? #20242c : #e8e4da.
 const colored=s.tokens.slice(s.j).some(t=>String(t.v).startsWith('#')),color=()=>{if(!s.peek().startsWith('#'))s.fail('COLOR','Expected a color','Write #a3141a.');return s.take().v}
 if(colored){
  let picked;if(s.peek().startsWith('#'))picked=color();else{const all=s.tokens,end=all.findIndex((t,i)=>i>=s.j&&t.v==='?');if(end<0)s.fail('COLOR','Expected a color','Write #a3141a, or condition ? #a3141a : #14304f.');s.tokens=all.slice(0,end);const yes=s.condition();s.end();s.tokens=all;s.take('?');const a=color();s.take(':');const b=color();picked=yes?a:b}
  if(command==='param'){const given=s.c.overrides.get(name);if(given!==undefined){s.c.usedOverrides.add(name);if(!/^#[\da-f]{6}$/i.test(String(given)))s.fail('PARAM','Invalid override '+name,'Give a color such as '+name+'=#a3141a.');picked=String(given)}s.c.params.set(name,picked)}
  s.bind(name,{color:picked});return
 }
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
function groupPlacement(s,extra){
 return readPlacement(s,(option,token,place)=>{
  if(extra?.(option,token,place))return true
  // One material for every part, such as a library part that brings no color of its own.
  if(option==='mat'){place.material=s.peek();s.find(s.c.materials,'material');return true}
  if(option!=='mirror')return false
  place.mirror=s.name()
  if(!['x','y','z'].includes(place.mirror))s.fail('CLAUSE','Unknown mirror axis '+place.mirror,'Use mirror x, mirror y or mirror z.',{},token)
  return true
 })
}
// Run a block whose parts form one group, then place the group as a unit.
export function runGroup(s,name,rows,env,extra){
 const {c,scope}=s,place=groupPlacement(s,extra)
 s.end()
 const id=scope.prefix+name+scope.suffix
 if(c.ids.has(id))s.failHead('DUPLICATE','Duplicate name '+id,'Change the group name.')
 const start={parts:c.order.length,groups:c.groups.length,deferred:c.deferred.length}
 const group={id,group:true,line:s.head.line,kind:'group',members:[]}
 s.bind(name,group)
 if(typeof rows==='function')rows(scope.prefix+name+'_',scope.suffix);else c.run(rows,{env,local:new Set(),prefix:scope.prefix+name+'_',suffix:scope.suffix,depth:scope.depth+1,editing:null})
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
 const values=s.tuple(definition.args.length,'(',')',()=>s.peek().startsWith('#')?{color:s.take().v}:s.expression()),env=new Map(s.scope.env)
 definition.args.forEach((arg,i)=>env.set(arg,values[i]))
 runGroup(s,name,definition.body,env)
}
function group(s){
 const name=s.declare()
 runGroup(s,name,s.row.body,new Map(s.scope.env))
}
// repeat i in 6 {, repeat i in 1 to 9 step 2 {, repeat h in heights {, repeat i, h in heights {
function repeat(s){
 const {scope,row,c}=s,first=s.name(),second=s.eat(',')?s.name():null
 s.take('in')
 if(!row.body.length||[first,second].includes('pi')||first===second)s.failHead('REPEAT','Invalid repeat','Give each name once, and put rows between the brackets.')
 const through=s.steps(10000)
 s.end()
 through.forEach(({value,name},i)=>{const env=new Map(scope.env).set(second||first,value);if(second)env.set(first,{v:i,l:0,a:0});c.run(row.body,{...scope,env,local:new Set(),suffix:scope.suffix+'_'+name,depth:scope.depth+1})})
}
// fn wave(x,k) = sin(x*k)*2cm, or a point: fn ring(a) = (3cm*cos(a),3cm*sin(a))
function formula(s){
 const name=s.declare();if(functions.has(name)||['height','slope'].includes(name))s.failHead('DUPLICATE',name+' is a built-in function','Choose another name.')
 const args=s.tuple(null,'(',')',()=>s.name());s.take('=');if(new Set(args).size!==args.length||args.includes('pi'))s.failHead('DEF','Invalid function','Give each value a name of its own.')
 const tokens=s.tokens.slice(s.j);if(!tokens.length)s.fail('SYNTAX','The function is empty','Write fn wave(x) = sin(x*4)*2cm.');s.j=s.tokens.length;const made={fn:{args,tokens,env:null,point:isPoint(tokens,0)}};s.bind(name,made);made.fn.env=new Map(s.scope.env)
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
export const commands={fn:formula,param:declareValue,let:declareValue,model,def:define,use,group,repeat,if:choose,assert:assertion}
