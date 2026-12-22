import {BufferGeometry,Float32BufferAttribute,Matrix3} from 'three'
import {easeProgress} from './easing.js'
import {brush} from './sculpt.js'
import {ensureRig,jointProperty,jointValueAt} from './joints.js'
import {makeStage,readMesh,rotation,transform,translation} from './pose.js'

const radians=Math.PI/180
const shapeTolerance=2e-5
export const maxCorrectives=8

// Weight of a corrective shape for a value of its driver joint. It is zero at rest and one at the authored pose.
export function correctiveWeight(shape,value){
 const t=(value-shape.from)/(shape.to-shape.from)
 return easeProgress(shape.ease,Math.max(0,Math.min(1,t)))
}

// Corrected rest position of every vertex, before the joints move it. Shapes are sparse.
function correctedRest(points,shapes,weightOf){
 if(!shapes?.length)return points
 const out=Float64Array.from(points)
 for(const shape of shapes){
  const weight=weightOf(shape)
  if(weight)shape.vertices.forEach((vertex,i)=>{for(let k=0;k<3;k++)out[3*vertex+k]+=weight*shape.offsets[3*i+k]})
 }
 return out
}
function blend(points,skin,matrices){
 const posed=new Float64Array(points.length)
 for(let i=0;i<points.length/3;i++){
  let total=0
  for(let k=4*i;k<4*i+4;k++){
   const weight=skin.weights[k]
   if(!weight)continue
   const q=transform(matrices[skin.indices[k]],points[3*i],points[3*i+1],points[3*i+2])
   for(let axis=0;axis<3;axis++)posed[3*i+axis]+=weight*q[axis]
   total+=weight
  }
  for(let axis=0;axis<3;axis++)posed[3*i+axis]/=total
 }
 return posed
}
// World positions of a skinned part at a clip time, including its corrective shapes.
export function skinPoints(points,skin,rig,stage,time){
 const matrices=rig.joints.map(joint=>stage.pose(time).get(joint.id))
 return blend(correctedRest(points,skin.correctives,shape=>correctiveWeight(shape,stage.value(shape.driver,time))),skin,matrices)
}

function normalsOf(points,index){
 const geometry=new BufferGeometry()
 try{
  geometry.setAttribute('position',new Float32BufferAttribute(points,3))
  geometry.setIndex(Array.from(index))
  geometry.computeVertexNormals()
  return Array.from(geometry.attributes.normal.array)
 }finally{geometry.dispose()}
}

// Shape the skin at the driver's end value with every other joint at rest. Store the change in rest space,
// so that ordinary skinning reproduces the shaped surface at that pose.
export function makeCorrective({id,rig,skin,mesh,faces,driver,from,to,ease,edits,line}){
 const joint=rig.joints.find(value=>value.id===driver)
 ensureRig(joint,'Unknown driver joint '+driver,{joint:driver})
 ensureRig(!['ball','free'].includes(joint.kind),'A corrective follows a joint with one axis, a slide or a dial',{joint:driver})
 ensureRig(joint.limits[0]<=Math.min(from,to)&&joint.limits[1]>=Math.max(from,to),'Driver range is outside the joint limits',{joint:driver,limits:joint.limits,range:[from,to]})
 ensureRig(from!==to&&(to>from?from>=0:from<=0),'A corrective must start at or beyond the rest value and move away from it',{joint:driver,range:[from,to]})
 ensureRig(edits.length>=1&&edits.length<=32,'A corrective needs 1 to 32 edits')
 const {points,index}=readMesh(mesh),count=points.length/3
 const below=new Set()
 for(const [slot,value] of rig.joints.entries())if(value.id===driver||below.has(rig.joints.findIndex(j=>j.id===value.parent)))below.add(slot)
 const dial=joint.kind==='dial',moved=dial?[1,0,0,0,0,1,0,0,0,0,1,0]:joint.kind==='slide'?translation(joint.axis.map(x=>x*to)):rotation(joint.axis,joint.point,to*radians)
 const matrices=rig.joints.map((_,slot)=>below.has(slot)?moved:[1,0,0,0,0,1,0,0,0,0,1,0])
 const share=Array.from({length:count},(_,i)=>{
  let inside=0,total=0
  for(let k=4*i;k<4*i+4;k++){total+=skin.weights[k];if(below.has(skin.indices[k]))inside+=skin.weights[k]}
  return inside/total
 })
 ensureRig(dial||share.some(w=>w>0),'The driver joint does not move this skin',{joint:driver})
 const base=blend(points,skin,matrices),rest=Array.from({length:count},(_,i)=>Array.from(points.subarray(3*i,3*i+3)))
 let shaped=Array.from({length:count},(_,i)=>Array.from(base.subarray(3*i,3*i+3)))
 const applied=[]
 for(const edit of edits){
  const where={editLine:edit.line}
  if(edit.operation==='preserve'){
   ensureRig(!joint.kind,'Volume preservation needs a rotating driver joint',where)
   ensureRig(edit.value>=0&&edit.value<=1,'Volume strength must be from 0 to 1',where)
   // Linear blending cuts across the arc between two joint poses. Turning by the blended angle stays on it.
   const half=to*radians/2
   shaped=shaped.map((p,i)=>{
    const w=share[i]
    if(w===0||w===1)return p
    const arc=transform(rotation(joint.axis,joint.point,2*Math.atan2(w*Math.sin(half),1-w+w*Math.cos(half))),...rest[i])
    return p.map((x,k)=>x+(arc[k]-base[3*i+k])*edit.value)
   })
   applied.push({...where,operation:'preserve volume',strength:edit.value})
  }else{
   ensureRig(faces,'Region edits need a part with an editable cage. Use preserve volume for other shapes',where)
   const result=brush({vertices:shaped,faces},edit.region,edit.operation,edit.value,edit.iterations,rest)
   shaped=result.mesh.vertices
   applied.push({...where,operation:edit.operation,region:edit.region.id,editedVertices:result.editedVertices})
  }
 }
 const before=normalsOf(base,index),after=normalsOf(shaped.flat(),index)
 const vertices=[],offsets=[],normals=[],inverse=new Matrix3()
 const apply=(e,x,y,z)=>[e[0]*x+e[3]*y+e[6]*z,e[1]*x+e[4]*y+e[7]*z,e[2]*x+e[5]*y+e[8]*z]
 const unit=v=>{const length=Math.hypot(...v)||1;return v.map(x=>x/length)}
 let maxDisplacementM=0
 for(let i=0;i<count;i++){
  const w=share[i],mix=matrices[0].map((_,k)=>(k%5===0&&k<11?1-w:0)+moved[k]*w)
  inverse.set(mix[0],mix[1],mix[2],mix[4],mix[5],mix[6],mix[8],mix[9],mix[10])
  ensureRig(inverse.determinant()>.02,'The driver turns too far for one corrective. End the range at a smaller angle',{joint:driver,to,vertex:i})
  inverse.invert()
  const e=inverse.elements,offset=apply(e,...shaped[i].map((x,k)=>x-base[3*i+k]))
  const first=unit(apply(e,...before.slice(3*i,3*i+3))),second=unit(apply(e,...after.slice(3*i,3*i+3)))
  const turn=second.map((x,k)=>x-first[k]),length=Math.hypot(...offset)
  if(length<1e-9&&Math.hypot(...turn)<1e-6)continue
  maxDisplacementM=Math.max(maxDisplacementM,length)
  vertices.push(i);offsets.push(...offset);normals.push(...turn)
 }
 ensureRig(maxDisplacementM>1e-7,'The corrective does not change the skin',{joint:driver})
 return {id,line,driver,from,to,...(ease?{ease}:{}),edits:applied,maxDisplacementM,vertices,offsets,normals}
}

// Shapes become relative glTF morph targets in the local space of the skinned mesh.
export function addShapes(geometry,shapes,matrixWorld,source){
 const count=geometry.attributes.position.count,inverse=new Matrix3().setFromMatrix4(matrixWorld).invert().elements
 const turn=new Matrix3().setFromMatrix4(matrixWorld).transpose().elements
 const target=(shape,values,e)=>{
  const array=new Float32Array(count*3),slot=new Map(shape.vertices.map((vertex,i)=>[vertex,i]))
  source.forEach((from,vertex)=>{
   if(!slot.has(from))return
   const i=slot.get(from),[x,y,z]=values.slice(3*i,3*i+3)
   for(let k=0;k<3;k++)array[3*vertex+k]=e[k]*x+e[k+3]*y+e[k+6]*z
  })
  const attribute=new Float32BufferAttribute(array,3)
  attribute.name=shape.id
  return attribute
 }
 geometry.morphTargetsRelative=true
 geometry.morphAttributes={position:shapes.map(shape=>target(shape,shape.offsets,inverse)),normal:shapes.map(shape=>target(shape,shape.normals,turn))}
}

// Sample the shape weights so that linear playback stays within .02 mm of the authored response.
export function bakeWeights(shapes,clip,rig){
 const kinds=new Map(rig.joints.map(joint=>[joint.id,jointProperty(joint)]))
 const weight=(shape,time)=>correctiveWeight(shape,jointValueAt(clip,shape.driver,kinds.get(shape.driver),time))
 const times=new Set([0,clip.duration])
 let active=false
 for(const shape of shapes){
  const keys=clip.tracks.find(track=>track.joint===shape.driver)?.keys
  if(!keys)continue
  active=true
  const tolerance=Math.min(.01,shapeTolerance/shape.maxDisplacementM/2)
  const value=time=>jointValueAt(clip,shape.driver,kinds.get(shape.driver),time)
  const split=(a,b,depth)=>{
   const start=weight(shape,a),end=weight(shape,b)
   if(depth<12&&[.17,.5,.83].some(t=>Math.abs(weight(shape,a+(b-a)*t)-start-(end-start)*t)>tolerance)){
    const middle=(a+b)/2
    split(a,middle,depth+1);times.add(middle);split(middle,b,depth+1)
   }
  }
  for(let i=1;i<keys.length;i++){
   const [a,b]=[keys[i-1].time,keys[i].time]
   times.add(a);times.add(b)
   // The response has corners where the driver enters and leaves the range. Joint values are monotone between keys.
   const corners=[shape.from,shape.to].flatMap(limit=>{
    if((value(a)-limit)*(value(b)-limit)>=0)return []
    let lo=a,hi=b
    for(let k=0;k<40;k++){const mid=(lo+hi)/2;if((value(mid)-limit)*(value(a)-limit)>0)lo=mid;else hi=mid}
    return [(lo+hi)/2]
   }).sort((x,y)=>x-y)
   corners.forEach(time=>times.add(time))
   const stops=[a,...corners,b]
   for(let k=1;k<stops.length;k++)split(stops[k-1],stops[k],0)
  }
 }
 if(!active)return {}
 const sorted=[...times].sort((a,b)=>a-b).filter((time,i,all)=>!i||Math.fround(time)>Math.fround(all[i-1]))
 return {times:sorted,values:sorted.flatMap(time=>shapes.map(shape=>weight(shape,time)))}
}

// Volume and the most compressed triangle of a posed skin, relative to its rest shape.
export function measureSkin({mesh,skin,rig,clip,time}){
 const {points,index}=readMesh(mesh),posed=skinPoints(points,skin,rig,makeStage(rig,clip),time)
 function measure(p){
  const areas=[]
  let volume=0
  for(let i=0;i<index.length;i+=3){
   const [a,b,c]=[0,1,2].map(k=>p.subarray(3*index[i+k],3*index[i+k]+3))
   volume+=(a[0]*(b[1]*c[2]-b[2]*c[1])+a[1]*(b[2]*c[0]-b[0]*c[2])+a[2]*(b[0]*c[1]-b[1]*c[0]))/6
   const u=[0,1,2].map(k=>b[k]-a[k]),v=[0,1,2].map(k=>c[k]-a[k])
   areas.push(Math.hypot(u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0])/2)
  }
  return {volume,areas}
 }
 const first=measure(points),second=measure(posed)
 let minAreaRatio=Infinity,triangle=0
 second.areas.forEach((area,i)=>{const ratio=area/first.areas[i];if(ratio<minAreaRatio){minAreaRatio=ratio;triangle=i}})
 return {posed,index,volumeRatio:second.volume/first.volume,minAreaRatio,triangle,
  trianglePoint:[0,1,2].map(k=>[0,1,2].reduce((sum,j)=>sum+posed[3*index[3*triangle+j]+k],0)/3)}
}
