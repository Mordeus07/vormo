import {Vector3} from 'three'
import {ensureRig} from './rig.js'
import {targetAt} from './ik.js'
import {correctiveWeight,skinPoints} from './corrective.js'
import {boxGap,clamp,componentSamples,descend,fit,makeTree,moveLeaf,moved,treeDistance,triangleGap,winding} from './distance.js'
import {gather,identity,invert,makeStage,multiply,readMesh,span,transform,translation} from './pose.js'

// Lengths compared by a clearance check share the 0.01 mm tolerance of the static checks.
export const clearanceTolerance=1e-5
const precision=5e-5
const limits={queries:40000,triangleTests:20000000,pairs:512,proofVisits:20000}

// --- Bounds that hold for every value of one joint ---------------------------
// Sliding keeps the projection across the slide axis. Rotation keeps the height along the axis and the radius.
// A gap in those two coordinates therefore holds throughout the motion, for example along a drawer rail.
// `line` holds the joint axis and two directions across it, in the frame of the part.
function invariantImage(tree,{origin,u,e1,e2,slide}){
 const tri=tree.tri,count=tri.length/9
 const flat=new Float64Array(tri.length),box=new Float64Array(count*4),nodes=new Float64Array(tree.nodes.length*4)
 const along=(axis,i)=>(tri[i]-origin[0])*axis[0]+(tri[i+1]-origin[1])*axis[1]+(tri[i+2]-origin[2])*axis[2]
 for(let t=0;t<count;t++){
  let lo=[Infinity,Infinity],hi=[-Infinity,-Infinity]
  const include=(x,y)=>{lo=[Math.min(lo[0],x),Math.min(lo[1],y)];hi=[Math.max(hi[0],x),Math.max(hi[1],y)]}
  const p=[]
  for(let k=0;k<3;k++){
   const i=9*t+3*k,x=along(e1,i),y=along(e2,i)
   flat[i]=x;flat[i+1]=y;p.push([x,y])
   if(slide)include(x,y)
   else include(along(u,i),Math.hypot(x,y))
  }
  if(!slide)include(lo[0],axisRadius(p))
  box.set([...lo,...hi],4*t)
 }
 for(let n=tree.nodes.length-1;n>=0;n--){
  const node=tree.nodes[n],from=node.left<0?box:nodes
  const children=node.left<0?Array.from({length:node.end-node.start},(_,i)=>node.start+i):[node.left,node.right]
  for(let k=0;k<4;k++)nodes[4*n+k]=(k<2?Math.min:Math.max)(...children.map(c=>from[4*c+k]))
 }
 return {slide,flat,box,nodes}
}
// Smallest distance from the joint axis to a triangle seen along that axis.
function axisRadius(p){
 const turns=p.map(([x,y],i)=>x*p[(i+1)%3][1]-y*p[(i+1)%3][0])
 if(turns.every(t=>t>0)||turns.every(t=>t<0))return 0
 return Math.min(...p.map(([x,y],i)=>{
  const dx=p[(i+1)%3][0]-x,dy=p[(i+1)%3][1]-y,length=dx*dx+dy*dy,t=length>0?clamp(-(x*dx+y*dy)/length):0
  return Math.hypot(x+dx*t,y+dy*t)
 }))
}
function rectangleGap(a,i,b,j){
 const x=Math.max(0,a[4*i]-b[4*j+2],b[4*j]-a[4*i+2]),y=Math.max(0,a[4*i+1]-b[4*j+3],b[4*j+1]-a[4*i+3])
 return Math.sqrt(x*x+y*y)
}
// Try to show that every triangle pair stays `target` apart while b moves at most `slack` from pose m.
// Each pair may use the motion bound or the invariant. False means unproven, not a violation.
function proveInterval(a,b,m,slack,target,first,second,work){
 const lower=boxGap(a,b,m),stack=[[0,0]]
 for(let visits=0;stack.length;visits++){
  if(visits>limits.proofVisits)return false
  const [i,j]=stack.pop()
  if(lower(i,j)-slack>=target||rectangleGap(first.nodes,i,second.nodes,j)>=target)continue
  const p=a.nodes[i],q=b.nodes[j]
  if(p.left>=0||q.left>=0){stack.push(...descend(a,b,i,j));continue}
  moveLeaf(b,q,m)
  for(let s=p.start;s<p.end;s++)for(let t=q.start;t<q.end;t++){
   if(rectangleGap(first.box,s,second.box,t)>=target)continue
   work.triangleTests++
   if(first.slide&&triangleGap(first.flat,9*s,second.flat,9*t)>=target)continue
   if(triangleGap(a.tri,9*s,moved,9*(t-q.start))-slack<target)return false
  }
 }
 return true
}

// --- Parts in motion ---------------------------------------------------------
// `extra` covers vertices that a corrective shape can move away from their rest position.
function radiusFrom(joint,points,accept,extra=0){
 let pivot=0,axial=0
 const [ux,uy,uz]=joint.axis,[px,py,pz]=joint.point
 for(let i=0;i<points.length/3;i++){
  if(accept&&!accept(i))continue
  const x=points[3*i]-px,y=points[3*i+1]-py,z=points[3*i+2]-pz,along=x*ux+y*uy+z*uz,all=x*x+y*y+z*z
  pivot=Math.max(pivot,Math.sqrt(all));axial=Math.max(axial,Math.sqrt(Math.max(0,all-along*along)))
 }
 return {pivot:pivot+extra,axial:axial+extra}
}

function makePart(entry,rig,clip,stage){
 const {id,line,mesh,closed,attachment,skin,restPosition}=entry
 const {points,index}=readMesh(mesh)
 const corners=gather(points,index),tree=makeTree(corners)
 fit(tree,corners)
 const part={id,line,tree,closed,corners,samples:componentSamples(points,index),carriers:[],place:()=>identity}
 if(skin&&skin.rig===rig.id){
  // Influences share the indexing of rig.joints and the geometry vertices.
  const shapes=skin.correctives||[],extra=shapes.reduce((sum,shape)=>sum+shape.maxDisplacementM,0)
  for(const [slot,joint] of rig.joints.entries()){
   const weighted=new Set()
   for(let i=0;i<skin.weights.length;i++)if(skin.indices[i]===slot&&skin.weights[i]>0)weighted.add(i>>2)
   if(weighted.size)part.carriers.push({joint:joint.id,radius:radiusFrom(joint,points,i=>weighted.has(i),extra)})
  }
  let current
  part.deform=time=>{
   if(current===time)return
   current=time
   const posed=skinPoints(points,skin,rig,stage,time)
   part.corners=gather(posed,index)
   part.posed=posed
   fit(tree,part.corners)
  }
  // Blended joint matrices never lengthen a vector, so a shape moves the skin by at most its weight change.
  if(shapes.length)part.slack=(start,middle,end)=>shapes.reduce((sum,shape)=>{
   const weight=time=>correctiveWeight(shape,stage.value(shape.driver,time)),origin=weight(middle)
   const times=[start,end,...stage.keyTimes(shape.driver).filter(time=>time>start&&time<end)]
   return sum+shape.maxDisplacementM*Math.max(...times.map(time=>Math.abs(weight(time)-origin)))
  },0)
 }else if(attachment&&attachment.rig===rig.id){
  const joint=stage.joints.get(attachment.joint)
  part.carriers.push({joint:joint.id,radius:radiusFrom(joint,points)})
  part.place=time=>stage.pose(time).get(joint.id)
 }else{
  const chain=(rig.ik||[]).find(value=>value.marker===id),reachTrack=chain&&clip.reaches?.find(value=>value.chain===chain.id)
  if(reachTrack){
   part.place=time=>translation(targetAt(reachTrack,time).map((x,k)=>x-restPosition[k]))
   // Target segments are straight, so the farthest point from the middle is an interval end or a target.
   part.slack=(start,middle,end)=>{
    const origin=targetAt(reachTrack,middle)
    let result=Math.max(span(targetAt(reachTrack,start),origin),span(targetAt(reachTrack,end),origin))
    for(const key of reachTrack.targets)if(key.time>start&&key.time<end)result=Math.max(result,span(key.point,origin))
    return result
   }
  }
 }
 part.vertex=i=>part.posed?part.posed.subarray(3*i,3*i+3):points.subarray(3*i,3*i+3)
 return part
}

// Upper bound on how far the two parts move relative to each other between `middle` and any time in the interval.
// Ancestor joints shared by every carrier move both parts together and drop out. The remaining motion is
// measured in that shared frame, where a blended skin point moves no farther than its fastest influence.
function makeSlack(a,b,stage){
 const paths=[a,b].flatMap(part=>part.carriers.length?part.carriers.map(c=>stage.chains.get(c.joint)):[[]])
 let shared=0
 while(paths.every(path=>shared<path.length&&path[shared]===paths[0][shared]))shared++
 const motions=[a,b].map(part=>part.carriers.map(({joint,radius})=>stage.chains.get(joint).slice(shared).map(id=>
  [id,stage.joints.get(id).kind==='slide'?1:stage.reach(id,joint,radius)])))
 const slack=(start,middle,end)=>{
  const changes=new Map(),change=id=>{
   if(!changes.has(id))changes.set(id,stage.change(id,start,middle,end))
   return changes.get(id)
  }
  const farthest=carriers=>carriers.reduce((result,terms)=>Math.max(result,terms.reduce((sum,[id,factor])=>sum+factor*change(id),0)),0)
  return farthest(motions[0])+farthest(motions[1])+(a.slack?.(start,middle,end)||0)+(b.slack?.(start,middle,end)||0)
 }
 // While only one joint between two rigid parts moves, their relative motion is a turn or slide about one line.
 const ids=[...new Set(motions.flat(2).map(([id])=>id))],rigid=!a.deform&&!b.deform&&!a.slack&&!b.slack
 const single=(start,middle,end)=>{
  if(!rigid)return null
  const active=ids.filter(id=>stage.change(id,start,middle,end)>0)
  return active.length===1?stage.joints.get(active[0]):null
 }
 return {slack,single}
}

function makeHeap(){
 const items=[]
 return {
  get size(){return items.length},
  push(item){
   let i=items.push(item)-1
   while(i>0){const p=(i-1)>>1;if(items[p].lower<=items[i].lower)break;[items[p],items[i]]=[items[i],items[p]];i=p}
  },
  pop(){
   const top=items[0],last=items.pop()
   if(items.length){
    items[0]=last
    for(let i=0;;){
     let c=2*i+1
     if(c>=items.length)break
     if(c+1<items.length&&items[c+1].lower<items[c].lower)c++
     if(items[i].lower<=items[c].lower)break
     ;[items[c],items[i]]=[items[i],items[c]];i=c
    }
   }
   return top
  }
 }
}

export const makeClearanceBudget=()=>({queries:0,triangleTests:0})

// Bound the smallest surface distance between two part sets over a continuous time interval.
// A distance at one instant and a bound on relative motion prove a clearance for a whole interval.
// Intervals that cannot be proven are split until the minimum is known within `precision`.
export function auditClearance({rig,clip,first,second,minimum,start,end,work}){
 ensureRig(first.length*second.length<=limits.pairs,'A clearance check accepts up to '+limits.pairs+' part pairs',{pairs:first.length*second.length})
 const loose=rig.joints.find(joint=>['ball','free'].includes(joint.kind)&&clip.tracks.some(track=>track.joint===joint.id))
 ensureRig(!loose,'A clearance proof needs joints with one axis',{joint:loose?.id})
 const stage=makeStage(rig,clip),parts=new Map()
 const load=entry=>{if(!parts.has(entry.id))parts.set(entry.id,makePart(entry,rig,clip,stage));return parts.get(entry.id)}
 const required=minimum-clearanceTolerance,before=work.queries
 const spend=(details={})=>{
  if(++work.queries>limits.queries||work.triangleTests>limits.triangleTests)
   ensureRig(false,'Clearance search budget exceeded before the interval was proven',{inconclusive:true,distanceQueries:work.queries-1,...details})
 }
 const pairs=[]
 for(const x of first)for(const y of second){
  const a=load(x),b=load(y),pair={a,b,...makeSlack(a,b,stage),seed:null,attempts:24}
  pair.measure=(time,cutoff=Infinity)=>{
   spend({parts:[a.id,b.id],time})
   a.deform?.(time);b.deform?.(time)
   const world=a.place(time),relative=multiply(invert(world),b.place(time))
   const result=treeDistance(a.tree,b.tree,relative,cutoff,pair.seed,work)
   if(result.leaves)pair.seed=result.leaves
   if(!result.points)return {distance:result.distance,time}
   const p=result.points
   return {distance:result.distance,time,points:[transform(world,p[0],p[1],p[2]),transform(world,p[3],p[4],p[5])]}
  }
  pair.prove=(from,time,to,slack,target)=>{
   if(pair.attempts<=0)return false
   const joint=pair.single(from,time,to)
   if(!joint)return false
   // Express the axis of the moving joint, as it stands now, in the frame of each part.
   const posed=stage.pose(time).get(joint.id),turn=(m,v)=>transform([m[0],m[1],m[2],0,m[4],m[5],m[6],0,m[8],m[9],m[10],0],...v)
   const u=turn(posed,joint.axis),origin=transform(posed,...joint.point),across=(p,q)=>[p[1]*q[2]-p[2]*q[1],p[2]*q[0]-p[0]*q[2],p[0]*q[1]-p[1]*q[0]]
   const side=across(u,Math.abs(u[1])<.8?[0,1,0]:[1,0,0]),length=Math.hypot(...side),e1=side.map(x=>x/length),e2=across(u,e1),slide=joint.kind==='slide'
   const image=part=>{
    const back=invert(part.place(time)),line={origin:transform(back,...origin),u:turn(back,u),e1:turn(back,e1),e2:turn(back,e2),slide}
    // A slide moves its own origin along the axis, which does not change the image.
    if(slide){const shift=line.u.reduce((sum,x,k)=>sum+x*line.origin[k],0);line.origin=line.origin.map((x,k)=>x-shift*line.u[k])}
    const key=JSON.stringify([line.origin,line.u,line.e1,line.e2].flat().map(x=>Math.round(x*1e9)))
    part.images??=new Map()
    if(!part.images.has(key)){
     if(part.images.size>=8)part.images.delete(part.images.keys().next().value)
     part.images.set(key,invariantImage(part.tree,line))
    }
    return part.images.get(key)
   }
   const relative=multiply(invert(a.place(time)),b.place(time))
   const proven=proveInterval(a.tree,b.tree,relative,slack,target,image(a),image(b),work)
   pair.attempts+=proven?4:-1
   return proven
  }
  pair.moves=pair.slack(0,clip.duration/2,clip.duration)>1e-9
  pairs.push(pair)
 }
 ensureRig(pairs.some(pair=>pair.moves),'No selected pair moves relative to the other during '+clip.id+'. Use check clear for fixed parts',
  {moving:first.map(p=>p.id),against:second.map(p=>p.id)})

 // Containment cannot change while the surfaces stay apart, so one instant decides it for the interval.
 const openParts=new Set()
 function enclosed(pair,time){
  pair.a.deform?.(time);pair.b.deform?.(time)
  for(const [inner,outer] of [[pair.a,pair.b],[pair.b,pair.a]]){
   if(!outer.closed){openParts.add(outer.id);continue}
   const m=multiply(invert(outer.place(time)),inner.place(time))
   for(const vertex of inner.samples){
    const p=transform(m,...inner.vertex(vertex)),{center,half}=outer.tree
    if(p.some((x,k)=>Math.abs(x-center[k])>half[k]))continue
    if(Math.abs(winding(outer.corners,...p))>.5)return {inside:inner.id,solid:outer.id,point:transform(outer.place(time),...p)}
   }
  }
  return null
 }

 let closest={distance:Infinity},proven=Infinity
 const failures=[]
 // Boxes give a cheap order. Later pairs only need to be measured as far as the closest gap so far.
 const middle=(start+end)/2
 for(const pair of pairs){
  pair.a.deform?.(middle);pair.b.deform?.(middle)
  pair.apart=boxGap(pair.a.tree,pair.b.tree,multiply(invert(pair.a.place(middle)),pair.b.place(middle)))(0,0)
 }
 pairs.sort((a,b)=>a.apart-b.apart)
 for(const pair of pairs){
  const names=[pair.a.id,pair.b.id],reach=pair.slack(start,middle,end)
  pair.initial=pair.measure(middle,Math.max(required,closest.distance)+reach)
  let local=pair.initial
  const consider=result=>{if(result.points&&result.distance<local.distance)local=result}
  const inside=local.distance>0?enclosed(pair,middle):null
  if(inside){
   failures.push({pair,result:{...local,distance:0,points:[inside.point,inside.point]},inside})
   continue
  }
  // Too far away to matter at any time in the interval.
  if(!pair.initial.points){proven=Math.min(proven,pair.initial.distance-reach);continue}
  const heap=makeHeap()
  // The value an interval must reach to be settled.
  const target=()=>{
   const accurate=Math.min(local.distance,closest.distance)-precision
   return local.distance<required?accurate:Math.max(required,accurate)
  }
  function bounded(a,c,b,slack,result,floor){
   let lower=Math.max(floor,result.distance-slack)
   const wanted=target()
   if(lower<wanted&&result.distance>=wanted&&pair.prove(a,c,b,slack,wanted))lower=wanted
   return {start:a,end:b,lower}
  }
  heap.push(bounded(start,middle,end,reach,pair.initial,0))
  let lower=0
  while(heap.size){
   const interval=heap.pop()
   lower=Math.max(0,interval.lower)
   const goal=Math.min(local.distance,closest.distance)
   // Stop once the requirement is settled and the reported minimum is accurate.
   if(local.distance===0||interval.lower>=goal-precision&&(interval.lower>=required||local.distance<required))break
   const mid=(interval.start+interval.end)/2
   ensureRig(mid>interval.start&&mid<interval.end,'Clearance could not be proven at the threshold',
    {inconclusive:true,parts:names,time:mid,clearanceM:local.distance,requiredM:minimum})
   for(const [a,b] of [[interval.start,mid],[mid,interval.end]]){
    const c=(a+b)/2,slack=pair.slack(a,c,b)
    const cutoff=Math.max(goal,required)+slack
    const result=pair.measure(c,cutoff)
    consider(result)
    heap.push(bounded(a,c,b,slack,result,interval.lower))
   }
  }
  if(local.distance<required)failures.push({pair,result:local})
  else{
   proven=Math.min(proven,lower)
   if(local.distance<closest.distance)closest={...local,pair}
  }
 }

 function windows(pair){
  const steps=128,step=(end-start)/steps
  const bad=time=>pair.measure(time,minimum).distance<required
  const edge=(good,wrong)=>{for(let i=0;i<18;i++){const m=(good+wrong)/2;if(bad(m))wrong=m;else good=m}return wrong}
  const spans=[]
  let open=null,last=start
  for(let i=0;i<=steps;i++){
   const time=i===steps?end:start+i*step,wrong=bad(time)
   if(wrong&&open===null)open=i?edge(last,time):start
   if(!wrong&&open!==null){spans.push([open,edge(time,last)]);open=null}
   last=time
  }
  if(open!==null)spans.push([open,end])
  return spans
 }
 const round=x=>Math.round(x*1e7)/1e7
 const describe=({distance,time,points})=>({clearanceM:round(distance),time:round(time),points:points?.map(p=>p.map(round)),
  joints:Object.fromEntries([...stage.joints.keys()].filter(id=>clip.tracks.some(t=>t.joint===id)).map(id=>[id,round(stage.value(id,time))]))})
 const summary={requiredM:minimum,interval:[start,end],pairs:pairs.length}
 if(!failures.length)return {pass:true,...summary,parts:[closest.pair.a.id,closest.pair.b.id],partLines:[closest.pair.a.line,closest.pair.b.line],
  ...describe(closest),provenM:round(Math.min(proven,closest.distance)),distanceQueries:work.queries-before,...(openParts.size?{openParts:[...openParts]}:{})}
 failures.sort((a,b)=>a.result.distance-b.result.distance)
 const detailed=failures.slice(0,8).map(({pair,result,inside})=>{
  const spans=inside?[[start,end]]:windows(pair)
  // A brief contact can fall between scan steps. Keep the instant that proved it.
  if(!spans.some(([a,b])=>result.time>=a&&result.time<=b))spans.push([result.time,result.time])
  spans.sort((a,b)=>a[0]-b[0])
  return {parts:[pair.a.id,pair.b.id],partLines:[pair.a.line,pair.b.line],collision:result.distance===0,...describe(result),
   ...(inside?{inside:inside.inside,solid:inside.solid}:{}),shortByM:round(minimum-result.distance),
   firstViolation:round(spans[0][0]),violations:spans.slice(0,6).map(s=>s.map(round))}
 })
 detailed.sort((a,b)=>a.clearanceM-b.clearanceM||a.firstViolation-b.firstViolation)
 const [worst,...others]=detailed
 return {pass:false,...summary,failedPairs:failures.length,...worst,...(others.length?{otherFailures:others}:{}),
  distanceQueries:work.queries-before,...(openParts.size?{openParts:[...openParts]}:{})}
}
