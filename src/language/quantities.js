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
 if(text.endsWith('ml'))return quantity(v*1e-6,3)
 if(text.endsWith('cl'))return quantity(v*1e-5,3)
 if(text.endsWith('l'))return quantity(v*1e-3,3)
 if(text.endsWith('mm'))return lengthOf(v*.001)
 if(text.endsWith('cm'))return lengthOf(v*.01)
 return text.endsWith('m')?lengthOf(v):quantity(v)
}
export const accepts={
 length:q=>!q.bool&&(q.l===1||isBare(q)),
 angle:q=>!q.bool&&q.l===0,
 volume:q=>!q.bool&&q.l===3,
 number:isBare,
 any:q=>!q.bool,
 condition:q=>Boolean(q.bool)
}
export const expected={length:'a length',angle:'an angle',volume:'a volume',number:'a plain number',any:'a number',condition:'a condition such as width > 1m'}

// Values that are added or compared must share units. A bare number adopts the other unit.
export function shared(a,b){
 if(a.bool||b.bool)return null
 if(isBare(a))return b
 if(isBare(b)||a.l===b.l&&a.a===b.a)return a
 return null
}
function scatterHash(a,b,c){
 let h=0x9e3779b9
 for(const x of [a,b,c]){const n=Math.round(x*1e6);h=Math.imul(h^(n|0),0x85ebca6b);h=Math.imul(h^h>>>13^Math.floor(n/4294967296),0xc2b2ae35);h^=h>>>16}
 return (h>>>0)/4294967296
}
// Smooth hills between 0 and 1, about one hill per unit.
function hills(x,y,z){
 const cell=[x,y,z].map(Math.floor),t=[x,y,z].map((v,k)=>{const f=v-cell[k];return f*f*f*(f*(f*6-15)+10)});let sum=0
 for(let i=0;i<8;i++){const on=[i&1,i>>1&1,i>>2];sum+=scatterHash(...on.map((o,k)=>cell[k]+o))*on.reduce((w,o,k)=>w*(o?t[k]:1-t[k]),1)}
 return sum
}
const degrees=180/Math.PI
const same=run=>(...q)=>{
 if(!q.length)return null;const unit=q.reduce((a,b)=>a&&shared(a,b))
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
 abs:[1,same(Math.abs)],
 // With a second value they go to a multiple of it: round(width,5mm).
 ceil:[[1,2],same((x,n=1)=>Math.ceil(x/n-1e-9)*n)],floor:[[1,2],same((x,n=1)=>Math.floor(x/n+1e-9)*n)],round:[[1,2],same((x,n=1)=>Math.round(x/n)*n)],
 mod:[2,same((x,n)=>x-Math.floor(x/n)*n)],sign:[1,q=>!q.bool&&quantity(Math.sign(q.v))],
 clamp:[3,same((x,a,b)=>Math.min(b,Math.max(a,x)))],
 // mix goes from a to b as t goes from 0 to 1. smooth tells how far x is from a to b, with a soft start and end.
 mix:[3,(a,b,t)=>{const unit=shared(a,b);return unit&&isBare(t)&&{...unit,v:a.v+(b.v-a.v)*t.v}}],
 smooth:[3,(a,b,x)=>{const unit=shared(a,b)&&shared(shared(a,b),x);if(!unit||a.v===b.v)return null;const t=Math.min(1,Math.max(0,(x.v-a.v)/(b.v-a.v)));return quantity(t*t*(3-2*t))}],
 pow:[2,(x,n)=>!x.bool&&isBare(n)&&(isBare(x)||Number.isInteger(n.v))&&quantity(x.v**n.v,x.l*n.v,x.a*n.v)],exp:[1,q=>isBare(q)&&quantity(Math.exp(q.v))],log:[1,q=>isBare(q)&&quantity(Math.log(q.v))],
 noise:[[1,2,3],(x,y=quantity(0),z=quantity(0))=>[x,y,z].every(isBare)&&quantity(hills(x.v,y.v,z.v))],
 // The same numbers always give the same result, so a model never changes by itself.
 random:[[1,2,3],(a,b=quantity(0),c=quantity(0))=>[a,b,c].every(q=>!q.bool)&&quantity(scatterHash(a.v,b.v,c.v))],
 min:[null,same(Math.min)],max:[null,same(Math.max)]
}))
export function arithmetic(op,a,b){
 if(a.bool||b.bool)return null
 if(op==='*')return quantity(a.v*b.v,a.l+b.l,a.a+b.a)
 if(op==='/')return quantity(a.v/b.v,a.l-b.l,a.a-b.a)
 const unit=shared(a,b)
 return unit&&{...unit,v:op==='+'?a.v+b.v:op==='-'?a.v-b.v:a.v%b.v}
}
