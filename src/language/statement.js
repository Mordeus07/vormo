import {heightAt,slopeAt} from '../terrain.js'
import {Skipped,problem} from './diagnostics.js'
import {accepts,arithmetic,describe,expected,functions,isBare,lengthOf,parseNumber,quantity,shared,truth} from './quantities.js'

export const tiny=1e-5
export const snap=v=>Math.round(v*1e9)/1e9
const identifier=/^[a-zA-Z][a-zA-Z0-9_]*$/
const comparisons=new Map([
 ['==',(a,b)=>Math.abs(a-b)<=tiny],['!=',(a,b)=>Math.abs(a-b)>tiny],
 ['<=',(a,b)=>a<=b+tiny],['>=',(a,b)=>a>=b-tiny],['<',(a,b)=>a<b],['>',(a,b)=>a>b]
])
const sums=new Set(['+','-']),products=new Set(['*','/','%'])
const lengths=new Set(['width','height','depth','left','right','bottom','top','back','front','x','y','z'])

// Reads one row of tokens. It evaluates expressions and resolves names in the scope of the row.
export class Statement{
 constructor(compiler,row,scope){
  this.c=compiler;this.row=row;this.tokens=row.tokens;this.scope=scope;this.j=0;this.head=row.tokens[0]
  const last=row.tokens.at(-1)
  this.eol={v:'',line:this.head.line,col:last.col+last.v.length,file:this.head.file}
  this.nesting=0;this.dry=0;this.compared=[]
 }
 tok(){return this.tokens[this.j]||this.eol}
 peek(ahead=0){return (this.tokens[this.j+ahead]||this.eol).v}
 // Report a problem at a token. The default is the next token to be read.
 fail(code,message,hint,details,token=this.tok()){
  const {prefix,suffix}=this.scope
  problem(token,code,message,hint,{...(prefix||suffix?{instance:prefix+suffix}:{}),...details})
 }
 failHead(code,message,hint,details){this.fail(code,message,hint,details,this.head)}
 take(v){
  const t=this.tok()
  if(!t.v||v&&t.v!==v)this.fail('SYNTAX','Expected '+(v||'a value')+', got '+(t.v||'end of line'),'Check delimiters and argument counts.')
  this.j++;return t
 }
 eat(v){return this.peek()===v?(this.j++,true):false}
 name(){
  const t=this.take()
  if(!identifier.test(t.v))this.fail('NAME','Invalid name','Start a name with a letter. Use only letters, digits and underscores.',{},t)
  return t.v
 }
 end(){if(this.peek())this.fail('EXTRA','Unexpected '+this.peek(),'Use one statement per line.')}
 string(what){
  const t=this.take()
  if(!t.v.startsWith('"'))this.fail('SYNTAX','Expected '+what+' in double quotes','Put double quotes around it.',{},t)
  return JSON.parse(t.v)
 }

 // --- Names ---------------------------------------------------------------
 // The name this row introduces. If the row fails, later uses of the name are skipped quietly.
 declare(){return this.declared=this.name()}
 bind(name,value){
  const {local,env,depth}=this.scope,{rootNames}=this.c
  if(local.has(name)||name==='pi'||!depth&&rootNames.has(name))this.failHead('DUPLICATE','Duplicate name '+name,'Give each declaration a distinct name.')
  local.add(name)
  if(!depth)rootNames.add(name)
  if(value!==undefined)env.set(name,value)
 }
 // Generated IDs can be written post[i], which stands for post_0, post_1 and so on.
 index(){
  let result=''
  while(this.peek()==='['){
   this.j++
   const t=this.tok(),value=this.number()
   if(!this.dry&&(!Number.isInteger(value)||value<0))this.fail('INDEX','An index must be a whole number from zero, got '+value,'Check the loop bounds. Use if i > 0 { before reaching for i-1.',{index:value},t)
   this.take(']');result+='_'+value
  }
  return result
 }
 candidates(name,index){
  const {prefix,suffix}=this.scope,out=[]
  for(let p=prefix;;p=p.replace(/[^_]*_$/,'')){
   for(let s=suffix;;s=s.replace(/_\d+$/,'')){out.push(p+name+s+index);if(!s)break}
   if(!p)return out
  }
 }
 lookup(name,token,index=''){
  const {env}=this.scope,{ids}=this.c
  let value=index?env.get(name+index):env.get(name)
  if(value===undefined)for(const id of this.candidates(name,index))if((value=ids.get(id))!==undefined)break
  if(value!==undefined)return value
  this.checkPoison(name+index)
  this.fail('UNBOUND','Unknown name '+name+index,'Declare it earlier. Check spelling and generated instance IDs.',{name:name+index,...this.c.suggest(name+index,[...env.keys(),...ids.keys()])},token)
 }
 checkPoison(name){if(this.c.isPoisoned(name,this.scope.prefix))throw new Skipped()}
 // A named material, profile, rig and so on.
 find(map,what,hint='Declare it on an earlier line.'){
  const t=this.tok(),name=this.name(),value=map.get(name)
  if(value===undefined){
   this.checkPoison(name)
   this.fail('UNBOUND','Unknown '+what+' '+name,hint,{name,...this.c.suggest(name,[...map.keys()])},t)
  }
  return value
 }
 // A profile or section, which can be made inside a repeat or definition. name_* finds all copies.
 findLocal(map,what,many=false){
  const t=this.tok(),name=this.name()
  if(many&&this.eat('*')){
   for(let p=this.scope.prefix;;p=p.replace(/[^_]*_$/,'')){
    const list=[...map].filter(([id])=>id.startsWith(p+name)).map(([,value])=>value)
    if(list.length)return list
    if(!p)break
   }
   this.checkPoison(name)
   this.fail('UNBOUND','No '+what+' matches '+name+'*','Check the names and their order.',{},t)
  }
  const index=this.index()
  for(const id of this.candidates(name,index))if(map.has(id))return [map.get(id)]
  this.checkPoison(name+index)
  this.fail('UNBOUND','Unknown '+what+' '+name+index,'Declare it on an earlier line.',{name:name+index,...this.c.suggest(name,[...map.keys()])},t)
 }
 // A joint name can carry the suffix of the repeat that surrounds it.
 suffixed(name,known){
  const index=this.index()
  for(let s=this.scope.suffix;;s=s.replace(/_\d+$/,'')){
   if(known(name+s+index))return name+s+index
   if(!s)break
  }
  this.checkPoison(name)
  return name+index
 }
 ref({group=false,index=true,copies=false}={}){
  const t=this.tok(),name=this.name(),value=this.lookup(name,t,index?this.index():'')
  if(!value.id)this.fail('TYPE',name+' is not a part','Use an existing part here.',{},t)
  if(value.copies&&!copies)this.fail('TYPE',name+' is a set of copies','Checks and placements work on one part. Use '+value.of[0]+' before it is copied, or read '+name+'.count.',{},t)
  if(value.group&&!value.lo){
   if(this.c.errors.size)throw new Skipped()
   this.fail('TYPE',name+' has no parts','Add a shape to its block.',{},t)
  }
  if(value.group&&!group)this.fail('TYPE',name+' is a group','Name one of its parts, such as '+(value.members[0]?.id||name+'_part')+'.',{},t)
  return value
 }
 // [part, prefix_*, group] expands generated IDs in declaration order.
 partList(){
  return this.tuple(null,'[',']',()=>{
   const t=this.tok(),name=this.name()
   if(this.eat('*')){
    for(let p=this.scope.prefix;;p=p.replace(/[^_]*_$/,'')){
     const list=[...this.c.ids.values()].filter(value=>!value.group&&!value.copies&&value.id.startsWith(p+name))
     if(list.length)return list
     if(!p)break
    }
    this.checkPoison(name)
    this.fail('UNBOUND','No parts match '+name+'*','Check the generated IDs and declaration order.',{},t)
   }
   const value=this.lookup(name,t,this.index())
   if(!value.id||value.copies)this.fail('TYPE',name+' is not a part','Use a part ID.',{},t)
   return value.group?this.c.visibleMembers(value):value
  }).flat()
 }

 // --- Values --------------------------------------------------------------
 tuple(n=null,start='(',stop=')',one=()=>this.any()){
  this.take(start)
  const values=[]
  if(!this.eat(stop)){
   do{values.push(one())}while(this.eat(','))
   this.take(stop)
  }
  if(n!==null&&values.length!==n)this.fail('ARITY','Expected '+n+' values, got '+values.length,'Use comma-separated arguments.')
  return values
 }
 // [(x,y), (r*cos(i*5deg),r*sin(i*5deg)) for i in 72, [(a,b),(c,d)] for k in 4]
 // An item followed by for is repeated, and a nested list repeats several items together.
 series(one,limit=1024){
  const out=[],head=this.tok()
  let rounds=0
  const list=()=>{
   this.take('[')
   if(this.eat(']'))return
   do{item()}while(this.eat(','))
   this.take(']')
  }
  const element=()=>{
   if(this.peek()==='[')return list()
   const value=one()
   if(this.dry)return
   if(out.length>=limit)this.fail('LIMIT','More than '+limit+' points','Use fewer points. Curves are smoothed between them.',{},head)
   out.push(value)
  }
  const item=()=>{
   const start=this.j
   let stop=start,depth=0
   for(;stop<this.tokens.length;stop++){
    const {v}=this.tokens[stop]
    if(depth===0&&(v==='for'||v===','||v===']'))break
    if(v==='('||v==='[')depth++
    else if(v===')'||v===']')depth--
   }
   if(this.tokens[stop]?.v!=='for')return element()
   const expand=at=>{
    this.j=at
    if(!this.eat('for')){
     this.j=start;element()
     if(this.j!==stop)this.fail('SYNTAX','Unexpected '+this.peek(),'Write (x,y) for i in 12, or [(x,y),(x,y)] for i in 12.')
     return at
    }
    const token=this.tok(),name=this.name()
    if(name==='pi')this.fail('NAME','pi cannot count points','Choose another name such as i.',{},token)
    this.take('in')
    const from=this.tok(),count=this.number(),next=this.j,{scope}=this
    if(!this.dry&&(!Number.isInteger(count)||count<1||count>limit))this.fail('REPEAT','Invalid point count '+count,'Use a whole number from 1 to '+limit+', such as for i in 24. i starts at 0.',{count},from)
    let after=next
    try{for(let i=0;i<(this.dry?1:count);i++){
     if(++rounds>limit*4)this.fail('LIMIT','More than '+limit+' points','Use fewer points.',{},head)
     this.scope={...scope,env:new Map(scope.env).set(name,{v:i,l:0,a:0})}
     after=expand(next)
    }}finally{this.scope=scope}
    return after
   }
   this.j=expand(stop)
  }
  list()
  return out
 }
 typed(kind){
  const t=this.tok(),q=this.expression()
  if(!this.dry&&!accepts[kind](q))this.fail('UNITS','Expected '+expected[kind]+', got '+describe(q),
   kind==='length'?'Use mm, cm or m. Bare numbers are metres.':kind==='angle'?'Use degrees, written 45 or 45deg.':kind==='volume'?'Use ml, cl or l, such as 250ml.':kind==='number'?'Divide by a value with the same unit to get a ratio or a count.':'Compare two values with ==, !=, <, >, <= or >=.',{},t)
  if(kind==='length'&&isBare(q)&&Math.abs(q.v)>=1)this.c.bareSizes=true
  return q.v
 }
 length(){return this.typed('length')}
 angle(){return this.typed('angle')}
 volume(){return this.typed('volume')}
 number(){return this.typed('number')}
 any(){return this.typed('any')}
 condition(){return this.typed('condition')}
 lengths(n){return this.tuple(n,'(',')',()=>this.length())}
 angles(n){return this.tuple(n,'(',')',()=>this.angle())}
 numbers(n){return this.tuple(n,'(',')',()=>this.number())}
 directions(){return this.tuple(3)}

 // condition ? a : b binds loosest, then or, and, not, comparison, sums and products.
 expression(){
  if(++this.nesting>50)this.fail('LIMIT','Expression too deep','Split into let declarations.')
  const t=this.tok()
  let value=this.either()
  if(this.eat('?')){
   if(!this.dry&&!value.bool)this.fail('UNITS','Expected a condition before ?','Write width > 1m ? 6 : 4.',{},t)
   const choose=value.v,first=this.unless(!choose,()=>this.expression())
   this.take(':')
   const second=this.unless(choose,()=>this.expression())
   value=choose?first:second
  }
  this.nesting--;return value
 }
 // Read tokens without evaluating them, for the branch that is not taken.
 unless(skip,run){
  if(skip)this.dry++
  try{return run()}finally{if(skip)this.dry--}
 }
 logical(t,...values){
  if(!this.dry&&values.some(q=>!q.bool))this.fail('UNITS','and, or and not need conditions','Compare values first, such as a > 1m and b < 2m.',{},t)
 }
 either(){
  let a=this.both()
  while(this.peek()==='or'){
   const t=this.take(),b=this.unless(a.v===true,()=>this.both())
   this.logical(t,a,a.v===true?truth(true):b);a=truth(a.v||b.v)
  }
  return a
 }
 both(){
  let a=this.negated()
  while(this.peek()==='and'){
   const t=this.take(),b=this.unless(a.v===false,()=>this.negated())
   this.logical(t,a,a.v===false?truth(true):b);a=truth(a.v&&b.v)
  }
  return a
 }
 negated(){
  if(this.peek()==='not'){
   const t=this.take(),a=this.negated()
   this.logical(t,a);return truth(!a.v)
  }
  const a=this.sum(),op=this.peek()
  if(!comparisons.has(op))return a
  const t=this.take(),b=this.sum()
  if(!this.dry){
   if(!shared(a,b))this.fail('UNITS','Cannot compare '+describe(a)+' with '+describe(b),'Compare values with the same unit.',{},t)
   this.compared.push({op,left:a.v,right:b.v})
  }
  return truth(comparisons.get(op)(a.v,b.v))
 }
 chain(operators,next){
  let a=next()
  while(operators.has(this.peek())){
   const t=this.take(),b=next()
   if(this.dry){a=quantity(0);continue}
   if((t.v==='/'||t.v==='%')&&b.v===0)this.fail('MATH','Division by zero','Check parameters and denominators.',{},t)
   const result=arithmetic(t.v,a,b)
   if(!result)this.fail('UNITS','Cannot combine '+describe(a)+' '+t.v+' '+describe(b),'Use values with the same unit.',{},t)
   a=this.finite(result,t)
  }
  return a
 }
 finite(q,t,what){
  if(!this.dry&&!q.bool&&!Number.isFinite(q.v))this.fail('MATH',what?what+' has no value':'Non-finite result','Check square roots, units and denominators.',{},t)
  return q
 }
 sum(){return this.chain(sums,()=>this.product())}
 product(){return this.chain(products,()=>this.unary())}
 unary(){
  const t=this.tok()
  if(t.v==='-'||t.v==='+'){
   this.j++
   if(++this.nesting>50)this.fail('LIMIT','Expression too deep','Split into let declarations.')
   const q=this.unary()
   this.nesting--
   if(q.bool&&!this.dry)this.fail('UNITS','A condition has no sign','Remove the sign.',{},t)
   return t.v==='-'?{...q,v:-q.v}:q
  }
  return this.primary()
 }
 primary(){
  const t=this.tok()
  if(this.eat('(')){const q=this.expression();this.take(')');return q}
  if(/^(?:\d|\.\d)/.test(t.v)){this.j++;return this.finite(parseNumber(t.v),t)}
  const key=this.name()
  if(this.peek()==='('){
   if(key==='height'||key==='slope'){
    // height(land,x,z) is the ground level at a place, and slope(land,x,z) its steepness.
    this.take('(');const token=this.tok(),name=this.name(),land=this.dry?null:this.lookup(name,token)
    if(land&&!land.field)this.fail('TYPE',name+' is not a terrain','Name a terrain.',{},token)
    this.take(',');const x=this.length();this.take(',');const z=this.length();this.take(')')
    if(this.dry)return quantity(0)
    return key==='height'?lengthOf(heightAt(land.field,x,z)):{v:slopeAt(land.field,x,z).angle,l:0,a:1}
   }
   const fn=functions.get(key)
   if(!fn)this.fail('FUNCTION','Unknown function '+key,'Choose '+[...functions.keys()].join(', ')+'.',{},t)
   const args=this.tuple(Array.isArray(fn[0])?null:fn[0],'(',')',()=>this.expression())
   if(Array.isArray(fn[0])&&!fn[0].includes(args.length))this.fail('ARITY',key+' takes '+fn[0].join(' or ')+' values','Write '+key+'(i) or '+key+'(i,j).',{},t)
   if(this.dry)return quantity(0)
   if(key==='sqrt'&&args[0].v<0&&args[0].v>-1e-12)args[0]={...args[0],v:0}
   const result=fn[1](...args)
   if(!result)this.fail('UNITS',key+' cannot take '+args.map(describe).join(' and '),'Check the units of the arguments.',{},t)
   return this.finite(result,t,key+'('+args.map(q=>Number(q.v.toPrecision(6))).join(', ')+')')
  }
  // A number has no copies, so a bracket after it starts a list, as in: section a at reach [(0,0),...].
  const known=this.scope.env.get(key),index=known&&!known.id?'':this.index()
  if(this.dry){
   if(this.eat('.'))this.name()
   return quantity(0)
  }
  const value=this.lookup(key,t,index)
  if(!value.id)return value
  if(!this.eat('.'))this.fail('TYPE',key+' is a part, not a number','Read a measurement such as '+key+'.width.',{},t)
  const property=this.name()
  if(!Object.hasOwn(value,property)||typeof value[property]!=='number')this.fail('PROPERTY','Unknown numeric property '+property,'Try width, height, depth, left, right, bottom, top, back, front, x, y or z.',{},t)
  return lengths.has(property)||property.endsWith('M')?lengthOf(value[property]):quantity(value[property])
 }
 // Record a passed test or report a failed one at the start of the row.
 record(ok,what,details,hint){
  if(!ok)this.failHead('CONSTRAINT',what+' failed',hint,details)
  this.c.checks.push({line:this.head.line,...(this.head.file?{file:this.head.file}:{}),what,...details})
 }
}
