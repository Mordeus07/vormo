import {Vector3} from 'three'
import {jointMotion,jointProperty,jointValueAt,valueGap} from './joints.js'

const radians=Math.PI/180

// --- Rigid transforms, row-major 3x4 -----------------------------------------
export const identity=[1,0,0,0,0,1,0,0,0,0,1,0]
export function multiply(a,b){
 const out=new Array(12)
 for(let r=0;r<12;r+=4){
  for(let c=0;c<4;c++)out[r+c]=a[r]*b[c]+a[r+1]*b[4+c]+a[r+2]*b[8+c]
  out[r+3]+=a[r+3]
 }
 return out
}
export const invert=m=>[
 m[0],m[4],m[8],-(m[0]*m[3]+m[4]*m[7]+m[8]*m[11]),
 m[1],m[5],m[9],-(m[1]*m[3]+m[5]*m[7]+m[9]*m[11]),
 m[2],m[6],m[10],-(m[2]*m[3]+m[6]*m[7]+m[10]*m[11])]
export const transform=(m,x,y,z)=>[m[0]*x+m[1]*y+m[2]*z+m[3],m[4]*x+m[5]*y+m[6]*z+m[7],m[8]*x+m[9]*y+m[10]*z+m[11]]
export const translation=([x,y,z])=>[1,0,0,x,0,1,0,y,0,0,1,z]
export function rotation([x,y,z],[px,py,pz],angle){
 const c=Math.cos(angle),s=Math.sin(angle),t=1-c
 const m=[t*x*x+c,t*x*y-s*z,t*x*z+s*y,0,t*x*y+s*z,t*y*y+c,t*y*z-s*x,0,t*x*z-s*y,t*y*z+s*x,t*z*z+c,0]
 const q=transform(m,px,py,pz)
 m[3]=px-q[0];m[7]=py-q[1];m[11]=pz-q[2]
 return m
}
// The same for a quaternion.
export function turnAround([x,y,z,w],[px,py,pz]){
 const m=[1-2*(y*y+z*z),2*(x*y-z*w),2*(x*z+y*w),0,2*(x*y+z*w),1-2*(x*x+z*z),2*(y*z-x*w),0,2*(x*z-y*w),2*(y*z+x*w),1-2*(x*x+y*y),0],q=transform(m,px,py,pz)
 m[3]=px-q[0];m[7]=py-q[1];m[11]=pz-q[2]
 return m
}
export const span=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2])

// Vertices in rest world space, and the triangle index.
export function readMesh(mesh){
 const p=mesh.geometry.attributes.position,index=mesh.geometry.index,v=new Vector3()
 const points=new Float64Array(p.count*3)
 for(let i=0;i<p.count;i++)points.set(v.fromBufferAttribute(p,i).applyMatrix4(mesh.matrixWorld).toArray(),3*i)
 return {points,index:index?Uint32Array.from(index.array):Uint32Array.from({length:p.count},(_,i)=>i)}
}
export function gather(points,index){
 const corners=new Float64Array(index.length*3)
 for(let i=0;i<index.length;i++)for(let k=0;k<3;k++)corners[3*i+k]=points[3*index[i]+k]
 return corners
}
// Joint transforms and motion bounds of one clip, computed directly from the rig declaration.
export function makeStage(rig,clip){
 const joints=new Map(rig.joints.map(joint=>[joint.id,joint]))
 const chains=new Map(rig.joints.map(joint=>[joint.id,joint.parent?[...rigPath(joint.parent),joint.id]:[joint.id]]))
 function rigPath(id){const joint=joints.get(id);return joint.parent?[...rigPath(joint.parent),id]:[id]}
 const keyed=new Map(clip.tracks.map(track=>[track.joint,track.keys]))
 const value=(id,time)=>jointValueAt(clip,id,jointProperty(joints.get(id)),time)
 // Easing curves are monotone, so extremes over an interval occur at its ends or at an authored key.
 function change(id,start,middle,end){
  const keys=keyed.get(id)
  if(!keys)return 0
  const property=jointProperty(joints.get(id)),origin=value(id,middle)
  let result=Math.max(valueGap(property,value(id,start),origin),valueGap(property,value(id,end),origin))
  let lo=0,hi=keys.length
  while(lo<hi){const k=(lo+hi)>>1;if(keys[k].time<=start)lo=k+1;else hi=k}
  for(;lo<keys.length&&keys[lo].time<end;lo++)result=Math.max(result,valueGap(property,keys[lo][property],origin))
  return property==='angle'||property==='turn'?result*radians:property==='value'?0:result
 }
 const extent=new Map(rig.joints.map(joint=>[joint.id,joint.kind==='slide'||joint.kind==='free'?
  Math.max(0,...(keyed.get(joint.id)||[]).map(key=>joint.kind==='free'?Math.hypot(...key.offset):Math.abs(key.distance))):0]))
 let cacheTime,cache
 function pose(time){
  if(cacheTime===time)return cache
  const matrices=new Map()
  for(const joint of rig.joints){
   const amount=value(joint.id,time)
   const {rotation:turn,shift}=jointMotion(joint,amount),local=jointProperty(joint)==='angle'?rotation(joint.axis,joint.point,amount*radians):shift.some(x=>x)?translation(shift):turnAround(turn,joint.point)
   matrices.set(joint.id,joint.parent?multiply(matrices.get(joint.parent),local):local)
  }
  cacheTime=time;cache=matrices
  return matrices
 }
 // Farthest that points carried by `leaf` can lie from the pivot of `id`, in any pose of the clip.
 function reach(id,leaf,radius){
  if(id===leaf)return joints.get(id).kind==='ball'?radius.pivot:radius.axial
  const path=chains.get(leaf)
  let total=radius.pivot
  for(let i=path.indexOf(id)+1;i<path.length;i++)
   total+=span(joints.get(path[i-1]).point,joints.get(path[i]).point)+extent.get(path[i])
  return total
 }
 const keyTimes=id=>(keyed.get(id)||[]).map(key=>key.time)
 return {joints,chains,change,pose,value,reach,keyTimes}
}

