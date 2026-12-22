import {Vector3} from 'three'
import {easeProgress,easeCurvature} from './easing.js'

const radians=Math.PI/180
const epsilon=1e-8
const vector=values=>new Vector3(...values)
const clamp=(value,min,max)=>Math.max(min,Math.min(max,value))
const unwrap=(angle,reference)=>angle+2*Math.PI*Math.round((reference-angle)/(2*Math.PI))
function ensure(condition,message,details){
 if(!condition)throw Object.assign(new Error(message),{details})
}

export function makeIKChains(joints,declarations){
 const names=new Set(),used=new Set(),chains=[]
 for(const chain of declarations){
  const {id,root,mid,tip,bend,tolerance,line}=chain,where={chain:id,chainLine:line}
  const first=joints.get(root),second=joints.get(mid)
  ensure(!names.has(id),'Duplicate IK chain '+id,where)
  ensure(first&&second&&!first.parent&&second.parent===root&&first.kind!=='slide'&&second.kind!=='slide',
   'IK needs a root rotation joint and its direct rotation child',where)
  ensure(!used.has(root)&&!used.has(mid),'IK chains must use distinct joints',where)
  ensure(bend==='positive'||bend==='negative','IK bend must be positive or negative',where)
  ensure(tolerance>=1e-6&&tolerance<=.01,'IK tolerance must be between .001 mm and 10 mm',where)
  const normal=vector(first.axis),upper=vector(second.point).sub(vector(first.point))
  const lower=vector(tip).sub(vector(second.point)),a=upper.length(),b=lower.length()
  ensure(a>=1e-5&&b>=1e-5&&a<=100&&b<=100,'IK links must be between .01 mm and 100 m',where)
  ensure(normal.distanceTo(vector(second.axis))<=epsilon,'IK joint axes must point in the same direction',where)
  ensure(Math.abs(upper.dot(normal))<=epsilon&&Math.abs(lower.dot(normal))<=epsilon,
   'IK pivots and tip must lie in the plane perpendicular to the joint axes',where)
  upper.normalize()
  const y=new Vector3().crossVectors(normal,upper)
  const restBend=Math.atan2(lower.dot(y),lower.dot(upper))
  chains.push({...chain,origin:first.point,normal:first.axis,x:upper.toArray(),y:y.toArray(),
   lengths:[a,b],restBend,rootLimits:first.limits,midLimits:second.limits})
  names.add(id);used.add(root);used.add(mid)
 }
 return chains
}

function approach(angle,limits){
 const nearest=angle-360*Math.round(angle/360)
 const turns=[0,1,-1,2,-2]
 return turns.map(n=>nearest+360*n).find(value=>value>=limits[0]-1e-9&&value<=limits[1]+1e-9)??nearest
}

function solvePath(chain,targets,duration){
 const {id,lengths:[a,b],normal,x,y,origin,bend,restBend,tolerance}=chain
 const inner=Math.max(epsilon,Math.abs(a-b)),outer=a+b,root=vector(origin),normalAxis=vector(normal)
 const basisX=vector(x),basisY=vector(y)
 const where={chain:id}
 ensure(targets.length>=2&&targets[0].time===0,'IK target track needs two or more keys and must start at 0',where)
 let previous=-1
 const points=targets.map(({time,point,line,ease})=>{
  const detail={...where,targetLine:line,time}
  ensure(time<=duration&&Math.fround(time)>Math.fround(previous),'IK target times must increase within the clip duration',detail)
  ensure(time!==0||!ease,'The first IK target has no incoming segment to ease',detail)
  previous=time
  const local=vector(point).sub(root),z=local.dot(normalAxis),u=local.dot(basisX),v=local.dot(basisY),radius=Math.hypot(u,v)
  ensure(Math.abs(z)<=epsilon,'IK target is outside the joint plane',{...detail,planeOffsetM:z})
  ensure(radius>=inner&&radius<=outer+epsilon,'IK target is outside the reach of the two links',{...detail,radiusM:radius})
  return {time,u,v,ease,heading:Math.atan2(v,u)}
 })
 const anglePair=({u,v,heading})=>{
  const cosine=clamp((u*u+v*v-a*a-b*b)/(2*a*b),-1,1)
  const elbow=(bend==='positive'?1:-1)*Math.acos(cosine)
  const shoulder=heading-Math.atan2(b*Math.sin(elbow),a+b*Math.cos(elbow))
  return [shoulder/radians,(elbow-restBend)/radians]
 }
 const rawStart=anglePair(points[0])
 const adjustments=[approach(rawStart[0],chain.rootLimits)-rawStart[0],approach(rawStart[1],chain.midLimits)-rawStart[1]]
 const solve=point=>anglePair(point).map((angle,index)=>angle+adjustments[index])
 const poses=[{time:0,angles:solve(points[0])}]
 let errorBoundM=0
 function subdivide(start,end,first,last,segment,depth){
  const swing=(last[0]-first[0])*radians
  const fold=(last[1]-first[1])*radians
  // A rotating link's deviation from its chord is bounded by length * angular change² / 8.
  const fraction=(end.time-start.time)/(segment.end.time-segment.start.time)
  const bound=(a*swing*swing+b*(swing+fold)**2+segment.curvatureM*fraction*fraction)/8
  if(bound<=tolerance){
   ensure(poses.length<1024,'IK bake exceeds its key budget',{...where,time:end.time})
   poses.push({time:end.time,angles:last})
   errorBoundM=Math.max(errorBoundM,bound)
   return
  }
  const time=(start.time+end.time)/2
  ensure(depth<20&&Math.fround(time)>Math.fround(start.time)&&Math.fround(time)<Math.fround(end.time),
   'IK target segment cannot meet the bake tolerance',{...where,time})
  const left=segment.start,right=segment.end
  const progress=easeProgress(right.ease,(time-left.time)/(right.time-left.time))
  const u=left.u+(right.u-left.u)*progress,v=left.v+(right.v-left.v)*progress
  const mid={time,u,v,heading:unwrap(Math.atan2(v,u),(start.heading+end.heading)/2)},angles=solve(mid)
  subdivide(start,mid,first,angles,segment,depth+1)
  subdivide(mid,end,angles,last,segment,depth+1)
 }
 for(let i=1;i<points.length;i++){
  const start=points[i-1],end=points[i],du=end.u-start.u,dv=end.v-start.v,length2=du*du+dv*dv
  const closest=length2>0?clamp(-(start.u*du+start.v*dv)/length2,0,1):0
  const radius=Math.hypot(start.u+du*closest,start.v+dv*closest)
  ensure(radius>=inner-epsilon*.01&&radius>epsilon*.99,
   'IK target segment crosses the inner reach limit',{...where,from:start.time,to:end.time,radiusM:radius})
  end.heading=unwrap(end.heading,start.heading)
  const segment={start,end,curvatureM:Math.sqrt(length2)*easeCurvature(end.ease)}
  subdivide(start,end,poses.at(-1).angles,solve(end),segment,0)
 }
 const keys=[]
 for(const {time,angles} of poses){
  for(const [index,joint,limits] of [[0,chain.root,chain.rootLimits],[1,chain.mid,chain.midLimits]]){
   const angle=angles[index]
   ensure(angle>=limits[0]-1e-9&&angle<=limits[1]+1e-9,'IK solution exceeds joint limits',{...where,joint,time,angle,limits})
   keys.push({joint,time,angle:clamp(angle,...limits)})
  }
 }
 const reach={chain:id,targets,errorBoundM,bakedPoses:poses.length}
 if(chain.marker&&targets.some(key=>key.ease))reach.markerKeys=poses.map(({time})=>({time,point:targetAt(reach,time)}))
 return {keys,reach}
}

export function bakeIK(rig,authored,targets,duration){
 const grouped=new Map()
 for(const row of targets){
  ensure(rig.ik?.some(chain=>chain.id===row.chain),'Unknown IK chain '+row.chain,{chain:row.chain,targetLine:row.line})
  const list=grouped.get(row.chain)||[]
  list.push(row);grouped.set(row.chain,list)
 }
 const keys=[],reaches=[]
 for(const chain of rig.ik||[]){
  if(!grouped.has(chain.id))continue
  const manual=authored.find(key=>key.joint===chain.root||key.joint===chain.mid)
  ensure(!manual,'An IK-driven joint already has an authored key',{chain:chain.id,joint:manual?.joint,keyLine:manual?.line})
  const baked=solvePath(chain,grouped.get(chain.id),duration)
  keys.push(...baked.keys);reaches.push(baked.reach)
  ensure(authored.length+keys.length<=2048,'IK bake exceeds the clip key budget',{chain:chain.id})
 }
 return {keys,reaches}
}

export function targetAt(reach,time){
 const targets=reach.targets
 for(let i=1;i<targets.length;i++){
  const a=targets[i-1],b=targets[i]
  if(time<=b.time){
   const fraction=easeProgress(b.ease,(time-a.time)/(b.time-a.time))
   return a.point.map((value,index)=>value+(b.point[index]-value)*fraction)
  }
 }
 return targets.at(-1).point
}

export function tipPosition(chain,shoulder,elbow){
 const [a,b]=chain.lengths,upper=shoulder*radians,lower=upper+elbow*radians+chain.restBend
 const u=a*Math.cos(upper)+b*Math.cos(lower),v=a*Math.sin(upper)+b*Math.sin(lower)
 return chain.origin.map((value,index)=>value+u*chain.x[index]+v*chain.y[index])
}

