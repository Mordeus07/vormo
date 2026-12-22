// Numbers carry the unit they were written with. `l` and `a` are the powers of length and angle.
// A bare number has neither and can stand for a length in metres, an angle in degrees or a count.
export const quantity=(v,l=0,a=0)=>({v,l,a})
export const lengthOf=v=>quantity(v,1)
export const angleOf=v=>quantity(v,0,1)
export const truth=v=>({v:Boolean(v),bool:true})
export const isBare=q=>!q.bool&&q.l===0&&q.a===0

export function describe(q){
 if(q.bool)return 'a condition'
 if(isBare(q))return 'a plain number'
 if(q.l===0&&q.a===1)return 'an angle'
 return (q.a===0&&{1:'a length',2:'an area',3:'a volume'}[q.l])||'a value with compound units'
}
export function parseNumber(text){
 const v=parseFloat(text)
 if(text.endsWith('deg'))return angleOf(v)
 if(text.endsWith('mm'))return lengthOf(v*.001)
 if(text.endsWith('cm'))return lengthOf(v*.01)
 return text.endsWith('m')?lengthOf(v):quantity(v)
}
export const accepts={
 length:q=>!q.bool&&(q.l===1||isBare(q)),
 angle:q=>!q.bool&&q.l===0,
 number:isBare,
 any:q=>!q.bool,
 condition:q=>Boolean(q.bool)
}
export const expected={length:'a length',angle:'an angle',number:'a plain number',any:'a number',condition:'a condition such as width > 1m'}

// Values that are added or compared must share units. A bare number adopts the other unit.
export function shared(a,b){
 if(a.bool||b.bool)return null
 if(isBare(a))return b
 if(isBare(b)||a.l===b.l&&a.a===b.a)return a
 return null
}
const degrees=180/Math.PI
const same=run=>(...q)=>{
 const unit=q.reduce((a,b)=>a&&shared(a,b))
 return unit&&!unit.bool&&{...unit,v:run(...q.map(x=>x.v))}
}
const turn=run=>q=>accepts.angle(q)&&quantity(run(q.v*Math.PI/180))
const inverse=run=>q=>isBare(q)&&angleOf(run(q.v)*degrees)
export const functions=new Map(Object.entries({
 sin:[1,turn(Math.sin)],cos:[1,turn(Math.cos)],tan:[1,turn(Math.tan)],
 asin:[1,inverse(Math.asin)],acos:[1,inverse(Math.acos)],atan:[1,inverse(Math.atan)],
 atan2:[2,(y,x)=>shared(y,x)&&angleOf(Math.atan2(y.v,x.v)*degrees)],
 sqrt:[1,q=>!q.bool&&q.l%2===0&&q.a%2===0&&quantity(Math.sqrt(q.v),q.l/2,q.a/2)],
 hypot:[2,same(Math.hypot)],
 abs:[1,same(Math.abs)],ceil:[1,same(Math.ceil)],floor:[1,same(Math.floor)],round:[1,same(Math.round)],
 min:[2,same(Math.min)],max:[2,same(Math.max)]
}))
export function arithmetic(op,a,b){
 if(a.bool||b.bool)return null
 if(op==='*')return quantity(a.v*b.v,a.l+b.l,a.a+b.a)
 if(op==='/')return quantity(a.v/b.v,a.l-b.l,a.a-b.a)
 const unit=shared(a,b)
 return unit&&{...unit,v:op==='+'?a.v+b.v:op==='-'?a.v-b.v:a.v%b.v}
}
