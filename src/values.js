import {Quaternion} from 'three'

// Values of joints: a number, a free movement (offset) or a free rotation as a quaternion (turn).
export const restValue=property=>property==='turn'?[0,0,0,1]:property==='offset'?[0,0,0]:0
const a=new Quaternion(),b=new Quaternion()
export function mixValue(property,from,to,t){
 if(property==='turn')return a.fromArray(from).slerp(b.fromArray(to),t).toArray()
 if(property==='offset')return from.map((x,k)=>x+(to[k]-x)*t)
 return from+(to-from)*t
}
// Size of the change between two values: an angle in degrees, or a distance.
export function valueGap(property,from,to){
 if(property==='turn')return a.fromArray(from).angleTo(b.fromArray(to))*180/Math.PI
 if(property==='offset')return Math.hypot(...from.map((x,k)=>x-to[k]))
 return Math.abs(from-to)
}
