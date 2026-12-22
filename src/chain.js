import {Quaternion,Vector3} from 'three'
import {ensureRig,jointMotion,jointProperty,jointValueAt,restValue} from './joints.js'
import {easeProgress} from './easing.js'

// Inverse kinematics for a chain of any length in space, by turning one joint after another toward the target.
const vec=p=>new Vector3(...p),radians=Math.PI/180
export function makeChains(known,rows){
 return rows.map(row=>{
  const where={chain:row.id,chainLine:row.line},path=[]
  for(let id=row.last;id;id=known.get(id)?.parent){ensureRig(known.has(id),'Unknown joint '+id,where);path.unshift(id);if(id===row.first)break}
  ensureRig(path[0]===row.first,row.first+' is not above '+row.last+' in the rig',where)
  ensureRig(path.every(id=>!known.get(id).kind||known.get(id).kind==='ball'),'A chain needs turning joints',where)
  return {...row,path}
 })
}
const targetOf=(targets,time)=>{
 for(let i=1;i<targets.length;i++)if(time<=targets[i].time){const a=targets[i-1],b=targets[i],t=easeProgress(b.ease,(time-a.time)/(b.time-a.time));return a.point.map((x,k)=>x+(b.point[k]-x)*t)}
 return targets.at(-1).point
}
export function solveChain(rig,chain,keys,targets,duration,rate=30){
 const where={chain:chain.id,targetLine:targets[0].line},joints=new Map(rig.joints.map(joint=>[joint.id,joint]))
 ensureRig(targets[0].time===0&&targets.every((target,i)=>!i||target.time>targets[i-1].time)&&targets.at(-1).time<=duration,'Targets start at 0 and use increasing times inside the clip',where)
 for(const id of chain.path)ensureRig(!keys.some(key=>key.joint===id),'Joint '+id+' is driven by a chain and cannot have keys of its own',where)
 // Joints above the chain may be keyed. Their motion is taken into account.
 const above=[];for(let id=joints.get(chain.path[0]).parent;id;id=joints.get(id).parent)above.unshift(id)
 const base={tracks:[...new Set(keys.map(key=>key.joint))].map(joint=>({joint,keys:keys.filter(key=>key.joint===joint)}))}
 const values=new Map(chain.path.map(id=>[id,restValue(jointProperty(joints.get(id)))])),frames=Math.max(1,Math.ceil(duration*rate)),out=[],reaches=[]
 const steps=(list,time,visit)=>{let q=new Quaternion(),p=null,last=null;for(const id of list){const joint=joints.get(id),value=values.has(id)?values.get(id):jointValueAt(base,id,jointProperty(joint),time),{rotation,shift}=jointMotion(joint,value),own=new Quaternion().fromArray(rotation),at=last?vec(joint.point).sub(vec(last.point)).add(vec(shift)).applyQuaternion(q).add(p):vec(joint.point).add(vec(shift));visit?.(id,q,at);q=q.clone().multiply(own);p=at;last=joint}return {q,p,last}}
 let worst=0
 for(let f=0;f<=frames;f++){
  const time=duration*f/frames,goal=vec(targetOf(targets,time)),all=[...above,...chain.path]
  const tip=()=>{const {q,p,last}=steps(all,time);return vec(chain.tip).sub(vec(last.point)).applyQuaternion(q).add(p)}
  let error=Infinity
  for(let round=0;round<60;round++){
   error=tip().distanceTo(goal);if(error<=chain.tolerance*.3)break
   for(let i=chain.path.length-1;i>=0;i--){
    const id=chain.path[i],joint=joints.get(id);let frame
    steps(all,time,(name,q,at)=>{if(name===id)frame={q:q.clone(),p:at.clone()}})
    const inverse=frame.q.clone().invert(),from=tip().sub(frame.p).applyQuaternion(inverse),to=goal.clone().sub(frame.p).applyQuaternion(inverse)
    if(from.length()<1e-9||to.length()<1e-9)continue
    if(joint.kind==='ball'){
     const turned=new Quaternion().setFromUnitVectors(from.normalize(),to.normalize()).multiply(new Quaternion().fromArray(values.get(id))),angle=2*Math.acos(Math.min(1,Math.abs(turned.w)))/radians
     // Stop at the largest turn that the joint allows.
     values.set(id,(angle>joint.limits[1]?new Quaternion().slerp(turned,joint.limits[1]/angle):turned).toArray())
    }else{
     const axis=vec(joint.axis),a=from.addScaledVector(axis,-from.dot(axis)),b=to.addScaledVector(axis,-to.dot(axis));if(a.length()<1e-9||b.length()<1e-9)continue
     const angle=Math.atan2(new Vector3().crossVectors(a,b).dot(axis),a.dot(b))/radians;values.set(id,Math.max(joint.limits[0],Math.min(joint.limits[1],values.get(id)+angle)))
    }
   }
  }
  worst=Math.max(worst,error)
  ensureRig(error<=chain.tolerance,'The chain cannot reach its target',{...where,time:Math.round(time*1000)/1000,missM:error,point:goal.toArray()})
  for(const id of chain.path){const value=values.get(id);out.push({joint:id,time,[jointProperty(joints.get(id))]:value,line:targets[0].line})}
 }
 reaches.push({chain:chain.id,targets,errorBoundM:worst,path:chain.path})
 return {keys:out,reaches}
}
