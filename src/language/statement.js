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

// Brackets with a comma inside hold a point: (x,y) or (x,y,z).
export function isPoint(tokens,from){
 if(tokens[from]?.v!=='(')return false
 for(let at=from,depth=0;at<tokens.length;at++){const {v}=tokens[at];if(v==='('||v==='[')depth++;else if(v===')'||v===']'){if(!--depth)return false}else if(v===','&&depth===1)return true}
 return false
}
// Reads one row of tokens. It evaluates expressions and resolves names in the scope of the row.
export class Statement{
 constructor(compiler,row,scope){
  // A name that stands for a color is replaced by the color, wherever it is used.
  this.c=compiler;this.row=row;this.tokens=row.tokens.some((t,i)=>i&&scope.env.get(t.v)?.color)?row.tokens.map((t,i)=>i>1||i&&row.tokens[0].v!=='param'&&row.tokens[0].v!=='let'?{...t,v:scope.env.get(t.v)?.color||t.v}:t):row.tokens;this.scope=scope;this.j=0;this.head=row.tokens[0]
  const last=row.tokens.at(-1)
  this.eol={v:'',line:this.head.line,col:last.col+last.v.length,file:this.head.file}
  this.nesting=0;this.dry=0;this.compared=[]
 }
 // A color out of a list, such as mat body[i] colors[i], stands for the color too.
 paint(){
  for(let at=1;at<this.tokens.length;at++){
   const known=this.scope.env.get(this.tokens[at].v);if(!known?.list?.[0]?.color||this.tokens[at+1]?.v!=='['||['let','param'].includes(this.tokens[0].v)&&at<2)continue
   this.j=at;const t=this.tok(),{color}=this.pick();this.tokens=[...this.tokens.slice(0,at),{...t,v:color},...this.tokens.slice(this.j)];this.j=0
  }
 }
 // The item of a list that name[i] stands for. The cursor stands on the name.
 pick(){
  const t=this.take(),{list}=this.scope.env.get(t.v);this.take('[');const token=this.tok(),i=this.number();this.take(']')
  if(this.dry)return list[0]
  if(!Number.isInteger(i)||i<0||i>=list.length)this.fail('INDEX',t.v+' has '+list.length+' items, from 0 to '+(list.length-1)+', got '+i,'Check the loop bounds, or use '+t.v+'[i%'+t.v+'.count].',{index:i},token)
  return list[i]
 }
 // A value in a list or behind let: a number, a color or a point (x,y,z).
 value(){
  if(this.peek().startsWith('#'))return {color:this.take().v}
  if(this.peek()==='('){
   if(isPoint(this.tokens,this.j))return {tuple:this.tuple(null,'(',')',()=>this.expression())}
  }
  const known=this.scope.env.get(this.peek())
  if(known?.tuple&&this.peek(1)!=='.'){this.j++;return known}
  if(known?.list&&this.peek(1)==='['){const start=this.j,item=this.pick();if(item?.tuple&&this.peek()!=='.'||item?.color)return item;this.j=start}
  if(known?.fn?.point&&this.peek(1)==='('){const start=this.j,made=this.call(known.fn);if(this.peek()!=='.')return made;this.j=start}
  return this.expression()
 }
 list(){const items=this.series(()=>this.value());return {list:items}}
 // Run a function of the model: fn wave(x) = sin(x*4)*2cm. It sees the names that stood above it.
 call(fn){
  const t=this.take(),args=this.tuple(null,'(',')',()=>this.expression())
  if(args.length!==fn.args.length)this.fail('ARITY',t.v+' takes '+fn.args.length+' values, got '+args.length,'Write '+t.v+'('+fn.args.join(',')+').',{},t)
  if(this.dry)return quantity(0)
  if(++this.c.callDepth>200){this.c.callDepth=0;this.fail('LIMIT',t.v+' calls itself without end','Stop it with a condition: n < 1 ? 0 : ...',{},t)}
  const {tokens,j,scope,nesting,compared}=this;this.tokens=fn.tokens;this.j=0;this.nesting=0;this.compared=[];this.scope={...scope,env:new Map(fn.env)};fn.args.forEach((name,i)=>this.scope.env.set(name,args[i]))
  try{const made=this.value();this.end();this.c.callDepth--;return made}finally{Object.assign(this,{tokens,j,scope,nesting,compared})}
 }
 // Write out a point or a list that a name stands for, where the syntax wants brackets.
 unfold(start,n){
  const t=this.tok(),known=this.scope.env.get(t.v);if(!known||!known.list&&!known.tuple&&!known.fn)return
  const from=this.j;let value=known
  if(known.fn){if(this.peek(1)!=='('||!known.fn.point)return;value=this.call(known.fn);if(this.dry)value={tuple:Array(n||2).fill(quantity(0))}}
  else if(known.list&&start==='(')if(this.peek(1)==='[')value=this.pick();else return
  else this.j++
  if(!(start==='('?value.tuple:value.list)){this.j=from;return}
  const at=v=>({...t,v}),single=item=>item.color?[at(item.color)]:item.tuple?[at('('),...item.tuple.flatMap((q,i)=>i?[at(','),{...t,v:'0',q}]:[{...t,v:'0',q}]),at(')')]:[{...t,v:'0',q:item}],made=start==='('?single(value):[at('['),...value.list.flatMap((item,i)=>i?[at(','),...single(item)]:single(item)),at(']')]
  this.tokens=[...this.tokens.slice(0,from),...made,...this.tokens.slice(this.j)];this.j=from
 }
 // What a repeat or a for runs through: a count, a range such as 1 to 9 step 2, or a list.
 steps(limit){
  const t=this.tok(),known=this.scope.env.get(t.v),bad=count=>this.fail('REPEAT','Invalid count '+count,'Use a whole number from 1 to '+limit+', a range such as 1 to 9 step 2, or a list. i in 24 counts from 0.',{count},t)
  if(t.v==='['||known?.list&&!['[','.'].includes(this.peek(1))){const {list}=t.v==='['?this.list():(this.j++,known);if(!this.dry&&!list.length)bad(0);return list.map((value,i)=>({value,name:i}))}
  const first=this.expression();if(!this.eat('to')){if(this.dry)return [{value:quantity(0),name:0}];if(!isBare(first))this.fail('UNITS','Expected a plain number, got '+describe(first),'Divide by a value with the same unit to get a count, or write a range such as 0cm to 50cm step 10cm.',{},t);if(!Number.isInteger(first.v)||first.v<1||first.v>limit)bad(first.v);return Array.from({length:first.v},(_,i)=>({value:quantity(i),name:i}))}
  const last=this.expression(),unit=this.dry?quantity(0):shared(first,last),by=this.eat('step')?this.expression():null;if(this.dry)return [{value:quantity(0),name:0}]
  if(!unit||by&&!shared(unit,by))this.fail('UNITS','The range mixes units','Use one unit, such as 0cm to 50cm step 10cm.',{},t)
  const step=by?by.v:last.v<first.v?-1:1,count=Math.floor((last.v-first.v)/step+1e-6)+1;if(!(step&&count>=1&&count<=limit))bad(step?count:'with step 0')
  // Whole numbers name the copies themselves: post_1, post_3. Other ranges count from 0.
  const whole=[first.v,step].every(Number.isInteger)&&Math.min(first.v,last.v)>=0;return Array.from({length:count},(_,i)=>{const v=first.v+i*step;return {value:{...unit,v},name:whole?v:i}})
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
  if(String(t.v).startsWith('#'))this.fail('COLOR','A color does not fit here','Give one color, right after the name or the finish. Only patterns such as leather, stripes or planks take a second one.',{},t)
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
  if(value.group&&!group){
   // A group of one part stands for that part.
   const seen=this.c.visibleMembers(value);if(seen.length===1)return seen[0]
   this.fail('TYPE',name+' is a group','Name one of its parts: '+(seen.slice(0,8).map(part=>part.id).join(', ')||name+'_part')+(seen.length>8?' ...':'')+'.',{},t)
  }
  return value
 }
 // [part, prefix_*, group] expands generated IDs in declaration order.
 partList(){
  return this.tuple(null,'[',']',()=>{
   // A star alone means every part of this block so far.
   if(this.eat('*')){const all=this.c.order.filter(part=>part.id.startsWith(this.scope.prefix)&&!this.c.consumed.has(part.id));if(!all.length)this.fail('UNBOUND','There are no parts yet','Declare parts on earlier lines.');return all}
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
  if(start==='('&&this.peek()!=='(')this.unfold(start,n)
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
 series(one,limit=60000){
  if(this.peek()!=='[')this.unfold('[')
  const out=[],head=this.tok()
  let rounds=0
  const list=()=>{
   this.take('[')
   if(this.eat(']'))return
   do{item()}while(this.eat(','))
   this.take(']')
  }
  const element=()=>{
   if(this.scope.env.get(this.peek())?.list&&!['[','.'].includes(this.peek(1)))this.unfold('[')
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
     // A point or a list in place of a name lengthens the row while it is read.
     const kept=this.tokens;this.j=start;element()
     if(this.j!==stop+this.tokens.length-kept.length)this.fail('SYNTAX','Unexpected '+this.peek(),'Write (x,y) for i in 12, or [(x,y),(x,y)] for i in 12.')
     this.tokens=kept;return at
    }
    const token=this.tok(),name=this.name()
    if(name==='pi')this.fail('NAME','pi cannot count points','Choose another name such as i.',{},token)
    this.take('in')
    const through=this.steps(limit),next=this.j,{scope}=this
    let after=next
    try{for(const {value} of this.dry?through.slice(0,1):through){
     if(++rounds>limit*4)this.fail('LIMIT','More than '+limit+' points','Use fewer points.',{},head)
     this.scope={...scope,env:new Map(scope.env).set(name,value)}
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
 // One size alone needs no brackets: sphere ball 3cm.
 lengths(n){if(n===1&&this.peek()!=='(')return [this.length()];return this.tuple(n,'(',')',()=>this.length())}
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
  if(t.q){this.j++;return t.q}
  if(/^(?:\d|\.\d)/.test(t.v)){this.j++;return this.finite(parseNumber(t.v),t)}
  const own=this.scope.env.get(t.v)
  if(own?.fn&&this.peek(1)==='(')return this.measure(this.call(own.fn),t)
  if(own?.list){if(this.peek(1)==='.'){this.j+=2;const what=this.name();if(what!=='count')this.fail('PROPERTY','A list has no '+what,'Use '+t.v+'.count, or an item such as '+t.v+'[0].',{},t);return quantity(own.list.length)}if(this.peek(1)!=='[')this.fail('TYPE',t.v+' is a list','Use an item such as '+t.v+'[0], '+t.v+'.count, or repeat h in '+t.v+' {.',{},t);return this.measure(this.pick(),t)}
  if(own?.tuple){this.j++;return this.measure(own,t)}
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
 // A number out of a value. A point gives its x, y or z.
 measure(value,t){
  if(!value.tuple)return value.color?this.fail('TYPE',t.v+' is a color','Use a number here.',{},t):value
  if(!this.eat('.'))this.fail('TYPE',t.v+' is a point','Read .x, .y or .z of it, or use the point where (x,y,z) stands.',{},t)
  const axis=this.name(),i=['x','y','z'].indexOf(axis);if(this.dry)return quantity(0);if(i<0||i>=value.tuple.length)this.fail('PROPERTY','This point has no '+axis,'Use '+['x','y','z'].slice(0,value.tuple.length).join(', ')+'.',{},t);return value.tuple[i]
 }
 // Record a passed test or report a failed one at the start of the row.
 record(ok,what,details,hint){
  if(!ok)this.failHead('CONSTRAINT',what+' failed',hint,details)
  this.c.checks.push({line:this.head.line,...(this.head.file?{file:this.head.file}:{}),what,...details})
 }
}
