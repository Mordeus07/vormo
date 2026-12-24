import {BufferGeometry,Float32BufferAttribute,Vector3} from 'three'
import {auditClearance} from '../../clearance.js'
import {contactTolerance} from '../../contact.js'
import {measureSkin,skinPoints} from '../../corrective.js'
import {compareSeams} from '../../forms.js'
import {auditIntersections} from '../../intersections.js'
import {deviation,silhouette} from '../../retopo.js'
import {makeStage,readMesh,transform} from '../../pose.js'
import {wallThickness} from '../../thickness.js'
import {targetAt} from '../../ik.js'
import {jointProperty,jointValueAt,measureReach} from '../../rig.js'
import {Diagnostic} from '../diagnostics.js'
import {snap,tiny} from '../statement.js'

const findClip=(s,hint='Declare the clip first.')=>s.find(s.c.clips,'clip',hint)

function reach(s){
 const {c}=s,key=s.peek(),clip=findClip(s),id=s.suffixed(s.name(),name=>[...(clip.reaches||[]),...(clip.long||[])].some(value=>value.chain===name)),long=clip.long?.find(value=>value.chain===id)
 if(long){
  s.take('at');const time=s.number();s.take('within');const tolerance=s.length(),rig=c.rigs.get(clip.rig),chain=rig.chains.find(value=>value.id===id),tip=transform(makeStage(rig,clip).pose(time).get(chain.last),...chain.tip),target=targetAt(long,time)
  s.record(Math.hypot(...tip.map((x,k)=>x-target[k]))<=tolerance,'reach '+key+'.'+id,{time,tolerance,target,tip,errorM:Math.hypot(...tip.map((x,k)=>x-target[k]))},'Use a reachable target or a smaller tolerance for the chain.');return
 }
 const track=clip.reaches?.find(value=>value.chain===id)
 if(!track)s.failHead('RIG','Unknown IK target track','Use a clip and a driven IK chain in that clip.')
 const chain=c.rigs.get(clip.rig).ik.find(value=>value.id===id)
 s.take('at');const time=s.number()
 s.take('within');const tolerance=s.length()
 if(time<0||time>clip.duration||tolerance<0)s.failHead('RIG','Invalid reach time or tolerance','Use a clip time and a nonnegative distance.')
 const measured=measureReach(clip,chain,track,time)
 s.record(measured.errorM<=tolerance,'reach '+key+'.'+id,{time,tolerance,...measured},'Use a reachable target and reduce the IK bake tolerance if necessary.')
}
function jointValue(s,verb){
 const {c}=s,key=s.peek(),clip=findClip(s),{joints}=c.rigs.get(clip.rig),id=s.suffixed(s.name(),name=>joints.some(j=>j.id===name))
 const joint=joints.find(j=>j.id===id)
 if(!joint)s.failHead('RIG','Unknown clip or joint','Use a clip and one of its rig joint IDs.')
 if(verb!==jointProperty(joint))s.failHead('RIG','Joint requires a '+jointProperty(joint)+' check','Match the check to the joint type.',{joint:id})
 const read=()=>verb==='angle'?s.angle():s.length()
 s.take('at');const time=s.number()
 s.take('equals');const expected=read(),tolerance=s.eat('within')?read():.00001
 if(time<0||time>clip.duration||tolerance<0)s.failHead('RIG','Invalid pose time or tolerance','Use a clip time and a nonnegative tolerance.')
 const actual=jointValueAt(clip,id,verb,time)
 s.record(Math.abs(actual-expected)<=tolerance,verb+' '+key+'.'+id,{time,expected,actual,tolerance},'Inspect the key values around the requested time.')
}
function clearance(s){
 const {c}=s,key=s.peek(),clip=findClip(s,'Declare the clip before its clearance check.'),first=s.partList(),second=s.partList()
 s.take('min')
 const minimum=s.length()
 let start=0,finish=clip.duration
 if(s.eat('from')){start=s.number();s.take('to');finish=s.number()}
 const all=[...first,...second]
 if(!first.length||!second.length||new Set(all.map(part=>part.id)).size!==all.length)s.failHead('CLEARANCE','Clearance needs two part lists without repeated parts','List the moving parts first and the parts to avoid second.')
 if(minimum<=0||minimum>10000)s.failHead('CLEARANCE','Clearance must be a positive distance','Use a small distance such as .2mm to test for collisions only.',{minimum})
 if(start<0||finish>clip.duration||start>=finish)s.failHead('CLEARANCE','Invalid clearance interval','Use increasing times within the clip.',{duration:clip.duration})
 if(++c.poseChecks>400)s.failHead('LIMIT','Clearance check budget exceeded','Use at most 400 clearance checks. Group parts in lists.')
 c.defer(s,()=>{
  const hidden=all.find(part=>c.consumed.has(part.id))
  if(hidden)s.failHead('CLEARANCE','Part '+hidden.id+' was consumed by another operation','Check the final visible part.',{part:hidden.id})
  const result=c.withModel(all.map(part=>c.nodes.get(part.id)),model=>{
   const entry=part=>({id:part.id,line:part.line,mesh:model.objects.get(part.id),closed:c.report(part).watertight,
    attachment:c.attachments.get(part.id),skin:c.skinBinds.get(part.id),restPosition:c.nodes.get(part.id).pos||[0,0,0]})
   try{return auditClearance({rig:c.rigs.get(clip.rig),clip,first:first.map(entry),second:second.map(entry),minimum,start,end:finish,work:c.clearanceWork})}
   catch(error){
    if(error instanceof Diagnostic||!error.details)throw error
    s.failHead('CLEARANCE',error.message,error.details.inconclusive?
     'Lower the required clearance slightly below the nominal gap, check a shorter time range, or list fewer parts.':'Check the clip, the attachments and the part lists.',error.details)
   }
  })
  const {pass,...details}=result
  s.record(pass,'clearance '+key,details,'Change the key times so the parts pass at different moments, or resize the parts. To see the pose, render the clip at the reported time. Points and distances are in world metres.')
 })
}
// Volume, compression and self-intersection of a skin in one pose.
function pose(s,verb){
 const {c}=s,part=s.ref()
 s.take('in')
 const key=s.peek(),clip=findClip(s,'Use a clip that moves this part.')
 s.take('at')
 const time=s.number(),minimum=verb==='intersections'?undefined:(s.take('min'),s.number())
 if(time<0||time>clip.duration||minimum<=0)s.failHead('RIG','Invalid pose time or minimum ratio','Use a clip time and a positive ratio such as .98.',{duration:clip.duration})
 const skin=c.skinBinds.get(part.id)
 if(skin?.rig!==clip.rig)s.failHead('RIG','Part is not skinned to the rig of this clip','Bind the part with skin first.',{part:part.id})
 if(++c.poseChecks>400)s.failHead('LIMIT','Pose check budget exceeded','Use at most 400 clearance and pose checks.')
 c.defer(s,()=>{
  if(verb==='volume'&&!c.report(part).watertight)s.failHead('RIG','Volume needs a closed part','Run check watertight first.',{partLine:part.line})
  const measured=c.withModel([c.nodes.get(part.id)],model=>measureSkin({mesh:model.objects.get(part.id),skin,rig:c.rigs.get(clip.rig),clip,time}))
  const {posed,index,volumeRatio,minAreaRatio,triangle,trianglePoint}=measured,what=verb+' '+key+'.'+part.id,partLine=part.line
  if(verb==='volume')return s.record(volumeRatio>=minimum,what,{time,volumeRatio,minimum,partLine},'Add preserve volume to a correct block, or inflate the region that collapses.')
  if(verb==='area')return s.record(minAreaRatio>=minimum,what,{time,minAreaRatio,minimum,triangle,point:trianglePoint,partLine},'Smooth the crease in a correct block or widen the skin blend.')
  const geometry=new BufferGeometry()
  try{
   geometry.setAttribute('position',new Float32BufferAttribute(posed,3));geometry.setIndex(Array.from(index))
   const audit=auditIntersections({geometry})
   const point=audit.triangles&&[0,1,2].map(k=>[0,1,2].reduce((sum,i)=>sum+posed[3*index[3*audit.triangles[0]+i]+k],0)/3)
   s.record(audit.clear,what,{time,...audit,...(point?{point}:{}),partLine},audit.inconclusive?'Reduce the density of the skinned part.':'The skin passes through itself near this point. Smooth or move the crease in a correct block, or reduce the joint angle.')
  }finally{geometry.dispose()}
 })
}
// Feet that stand on the ground must not slide. Measured from the finished pose, not from the plan.
function feet(s){
 const {c}=s,key=s.peek(),clip=findClip(s)
 if(!clip.contacts)s.failHead('CHECK',key+' has no planned steps','Use a clip made with act.')
 s.take('within')
 const limit=s.length(),stage=makeStage(c.rigs.get(clip.rig),clip),groups=new Map()
 let most=0,when=0,deepest=0
 for(const contact of clip.contacts){
  const place=time=>transform(stage.pose(time).get(contact.joint),...contact.point),p=place(contact.time),name=contact.leg+':'+contact.cycle+':'+contact.point.join()
  if(contact.still){
   if(!groups.has(name))groups.set(name,{p,time:contact.time})
   const first=groups.get(name)
   // Also halfway since the last key, where the player blends two poses.
   for(const [q,time] of [[p,contact.time],...(first.time<contact.time?[[place((first.last+contact.time)/2),(first.last+contact.time)/2]]:[])]){const slip=Math.hypot(...q.map((x,k)=>x-first.p[k]));if(slip>most){most=slip;when=time}}
   first.last=contact.time
  }
  deepest=Math.max(deepest,-p[1])
 }
 s.record(most<=limit,'feet '+key,{maxSlipM:snap(most),limitM:limit,time:snap(when),deepestM:snap(deepest),steps:new Set(clip.contacts.map(x=>x.leg+':'+x.cycle)).size,...(clip.gait||{})},'Lower the speed, or make the clip without inplace.')
}
// Skirts and long hair must stay outside the body for the whole clip.
function clothes(s){
 const {c}=s,key=s.peek(),clip=findClip(s),figure=c.figures.get(clip.rig)
 if(!figure?.sway?.length)s.failHead('CHECK','No skirt or long hair moves in '+key,'Use a clip of a person with skirt or a long haircut.')
 s.take('within')
 const limit=s.length()
 c.defer(s,()=>{
  const stage=makeStage(c.rigs.get(clip.rig),clip),parts=figure.sway.map(set=>({set,id:clip.rig+(set.kind==='skirt'?'_skirt':'_hair')})).filter(({id})=>c.skinBinds.has(id)&&!c.consumed.has(id)),turn=figure.place.facing||figure.place.at
  if(turn)s.failHead('CHECK','Clothes are measured at the origin','Check the same person without at and facing. The motion is the same.')
  let deepest=0,when=0,where=null,tested=0,which=null
  for(const {set,id} of parts){
   const {points}=c.withModel([c.nodes.get(id)],model=>readMesh(model.objects.get(id))),skin=c.skinBinds.get(id),count=points.length/3,every=Math.max(1,Math.floor(count/4000)),rows=[]
   for(let i=0;i<count;i+=every)rows.push(i)
   const some={weights:rows.flatMap(i=>skin.weights.slice(4*i,4*i+4)),indices:rows.flatMap(i=>skin.indices.slice(4*i,4*i+4))},rest=Float64Array.from(rows.flatMap(i=>Array.from(points.subarray(3*i,3*i+3))))
   for(let f=0,frames=Math.max(4,Math.round(clip.duration*15));f<=frames;f++){
    const time=clip.duration*f/frames,posed=skinPoints(rest,some,c.rigs.get(clip.rig),stage,time),matrices=stage.pose(time)
    for(let i=0;i<posed.length;i+=3){tested++;const hit=set.bodies(matrices,posed[i],posed[i+1],posed[i+2],0);if(hit&&-hit.distance>deepest){deepest=-hit.distance;when=time;which=id;where=Array.from(posed.subarray(i,i+3))}}
   }
  }
  s.record(deepest<=limit,'clothes '+key,{deepestM:snap(deepest),limitM:limit,time:snap(when),...(where?{point:where.map(snap)}:{}),testedPoints:tested,parts:which?[which]:parts.map(({id})=>id)},'Use a wider or shorter skirt, or a slower movement.')
 })
}
function weights(s){
 const part=s.ref(),bind=s.c.skinBinds.get(part.id)
 if(!bind)s.failHead('RIG','Part has no skin weights','Bind the part with skin first.')
 s.record(bind.summary.maxNormalizationError<=2e-7,'weights '+part.id,bind.summary,'Normalize the vertex influences.')
}
function faces(s){
 const part=s.ref(),mesh=s.c.editable.get(part.id)
 s.take('atmost')
 const limit=s.number()
 if(!mesh||!Number.isInteger(limit)||limit<1)s.failHead('SCULPT','Face check requires an editable mesh and a positive integer budget','Use check faces part atmost N.')
 s.record(mesh.faces.length<=limit,'faces '+part.id,{faces:mesh.faces.length,limit,partLine:part.line},'Use a coarser guide or revise the polygon budget.')
}
function compareShapes(s,verb){
 const {c}=s,a=s.ref(),b=s.ref(),first=c.editable.get(a.id),second=c.editable.get(b.id)
 if(!first||!second)s.failHead('SCULPT','Shape comparison requires two editable meshes','Use the sculpt and its lower-density result.')
 s.take(verb==='deviation'?'within':'min')
 const limit=verb==='deviation'?s.length():s.number()
 if(limit<0||verb==='silhouette'&&limit>1)s.failHead('SCULPT','Invalid shape comparison threshold','Use a nonnegative distance or a silhouette overlap from 0 to 1.')
 const key=verb+' '+a.id+' '+b.id
 if(!c.comparisons.has(key)){
  if(c.comparisons.size>=16)s.failHead('LIMIT','Shape comparison budget exceeded','Use at most 16 separate shape comparisons.')
  c.comparisons.set(key,verb==='deviation'?deviation(first,second):silhouette(first,second))
 }
 const result=c.comparisons.get(key),pass=verb==='deviation'?result.sampledMaxM<=limit:result.minimumIoU>=limit
 s.record(pass,key,{...result,threshold:limit,partLines:[a.line,b.line]},'Increase guide density where the shape differs or adjust the guide to follow that feature.')
}
function seam(s){
 const {formBoundaries}=s.c,a=s.ref(),edge1=s.name(),b=s.ref(),edge2=s.name(),formA=formBoundaries.get(a.id),formB=formBoundaries.get(b.id)
 if(!formA?.edges[edge1]||!formB?.edges[edge2])s.failHead('SEAM','Unknown form boundary','Inspect the surfaces or use an available start, end, left or right boundary.',{parts:[a.id,b.id],boundaries:[a.boundaries,b.boundaries]})
 const tolerance=s.eat('within')?s.length():.00001
 if(tolerance<0||tolerance>10000)s.failHead('SEAM','Invalid seam tolerance','Use a nonnegative distance.')
 const limit=s.eat('angle')?s.angle():undefined
 if(limit!==undefined&&(limit<0||limit>180))s.failHead('SEAM','Invalid angle tolerance','Use 0 to 180 degrees.')
 s.c.defer(s,()=>{
  const result=compareSeams(formA.edges[edge1],formB.edges[edge2],formA.adjacent[edge1],formB.adjacent[edge2])
  const tangent=limit===undefined||result.maxTangentAngleDeg!==null&&result.maxTangentAngleDeg<=limit+1e-8
  s.record(result.sameCount&&result.maxGapM<=tolerance&&tangent,'seam '+a.id+'.'+edge1+' '+b.id+'.'+edge2,
   {...result,toleranceM:tolerance,...(limit===undefined?{}:{angleLimitDeg:limit}),partLines:[a.line,b.line]},'Reuse a named section and align the nearby sections if the seam angle is too large.')
 })
}
function intersections(s){
 if(s.tokens.some(token=>token.v==='in'))return pose(s,'intersections')
 const {c}=s,part=s.ref()
 c.defer(s,()=>{
  if(!c.intersectionReports.has(part.id)){
   if(c.intersectionReports.size>=24)s.failHead('LIMIT','Intersection audit budget exceeded','Check up to 24 separate meshes per compilation.')
   c.intersectionReports.set(part.id,c.withModel([c.nodes.get(part.id)],model=>auditIntersections(model.objects.get(part.id))))
  }
  const result=c.intersectionReports.get(part.id)
  s.record(result.clear,'intersections '+part.id,{...result,partLine:part.line},result.inconclusive?'Reduce the sampling density for the intersection audit.':'Inspect crossing sections or a sweep that bends back through itself.')
 })
}
function probe(s,verb){
 const {c}=s,part=s.ref()
 if(++c.probeCount>2000)s.failHead('LIMIT','Probe budget exceeded','Use at most 2000 clearance and solid checks.')
 const outside=p=>p.some(x=>Math.abs(x)>10000),place=(p,frame)=>frame?new Vector3(...p).applyMatrix4(frame).toArray():p
 let run
 if(verb==='solid'){
  s.take('at')
  const point=s.lengths(3)
  if(outside(point))s.failHead('PROBE','Probe coordinates out of range','Use coordinates within ±10000 metres.')
  run=(tester,frame)=>{
   const {pass,...details}=tester.solid(place(point,frame))
   s.record(pass,'solid '+part.id,{partLine:part.line,...details},'Move the probe away from a face or restore material at this point.')
  }
 }else{
  s.take('from');const from=s.lengths(3)
  s.take('to');const to=s.lengths(3),radius=s.eat('radius')?s.length():0
  if(outside([...from,...to])||radius<0||radius>10000||Math.hypot(...to.map((n,i)=>n-from[i]))<1e-6)s.failHead('PROBE','Invalid clearance segment','Use distinct endpoints and a nonnegative radius in metres.')
  run=(tester,frame)=>{
   const start=place(from,frame),end=place(to,frame),{pass,...details}=tester.clearance(start,end,radius)
   s.record(pass,'void '+part.id,{partLine:part.line,start,end,radius,...details},'Start and end in empty space. Move or enlarge the cutter if the intended opening is blocked.')
  }
 }
 c.defer(s,frame=>{
  const topology=c.report(part,true)
  if(!topology.watertight)s.failHead('PROBE','Probes require a closed oriented part','Run check watertight first.',{partLine:part.line,topology})
  run(c.probes.get(part.id),frame)
 })
}
function watertight(s){
 const {c}=s,part=s.ref()
 c.defer(s,()=>{
  const report=c.report(part)
  const hint=part.kind==='tube'&&report.boundaryEdges&&!c.nodes.get(part.id).cap?'Add cap to close both ends of the tube.':'Inspect the profile for open ends, reversed winding or collapsed faces. This check cannot repair the mesh.'
  s.record(report.watertight,'watertight '+part.id,{parts:[part.id],partLine:part.line,...report},hint)
 })
}
function thickness(s){
 const {c}=s,part=s.ref()
 s.take('min')
 const minimum=s.length()
 if(minimum<=0)s.failHead('CHECK','The thickness must be positive','Use a wall such as 1.2mm.')
 c.defer(s,()=>{
  if(!c.report(part).watertight)s.failHead('CHECK','Wall thickness needs a closed part','Run check watertight first.',{parts:[part.id],partLine:part.line})
  const {minimumM,typicalM,point,samples}=c.withModel([c.nodes.get(part.id)],model=>wallThickness(model.objects.get(part.id)))
  s.record(minimumM>=minimum-tiny,'thickness '+part.id,{parts:[part.id],partLine:part.line,minimumM:snap(minimumM),typicalM:snap(typicalM),requiredM:minimum,point:point?.map(snap),samples},'The wall is thinnest behind this point. Thicken it there. A face that meets another at a sharp angle also ends in a thin edge.')
 })
}
// Faces that hang over empty space at a shallow angle need supports in a 3D printer.
function overhang(s){
 const {c}=s,part=s.ref({group:true})
 s.take('atmost')
 const limit=s.angle()
 if(limit<0||limit>=90)s.failHead('CHECK','Invalid overhang angle','Use the angle from the vertical that your printer manages, such as 45deg.')
 c.defer(s,()=>{
  const list=part.group?c.visibleMembers(part):[part],floor=Math.min(...list.map(p=>p.bottom))
  let areaM2=0,steepest=0,point
  for(const {id} of list){
   const {corners}=c.contacts.shape(id)
   for(let i=0;i<corners.length;i+=9){
    const u=[0,1,2].map(k=>corners[i+3+k]-corners[i+k]),v=[0,1,2].map(k=>corners[i+6+k]-corners[i+k]),n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]],length=Math.hypot(...n)
    if(!length||n[1]>=0||Math.max(corners[i+1],corners[i+4],corners[i+7])<floor+tiny)continue
    const angle=Math.asin(Math.min(1,-n[1]/length))*180/Math.PI
    if(angle<=limit+.01)continue
    areaM2+=length/2
    if(angle>steepest+.01){steepest=angle;point=[0,1,2].map(k=>snap((corners[i+k]+corners[i+3+k]+corners[i+6+k])/3))}
   }
  }
  s.record(areaM2<=1e-6,'overhang '+part.id,{parts:list.map(p=>p.id),partLine:part.line,areaM2,limitDeg:limit,...(point?{steepestDeg:snap(steepest),point}:{})},'Turn the part, add a chamfer below the face, or split the part.')
 })
}
function ground(s){
 const part=s.ref({group:true})
 s.c.defer(s,()=>s.record(Math.abs(part.bottom)<=tiny,'ground '+part.id,{parts:part.group?part.members.map(p=>p.id):[part.id],gap:snap(part.bottom),partLines:[part.line],moveFirstBy:[0,snap(-part.bottom),0]},'Place with floor or translate Y by '+snap(-part.bottom)+' m.'))
}
function inside(s){
 const a=s.ref({group:true}),b=s.ref({group:true})
 different(s,a,b)
 s.c.defer(s,()=>{
  const margin=Math.min(...a.lo.map((x,i)=>Math.min(x-b.lo[i],b.hi[i]-a.hi[i]))),fits=a.lo.every((x,i)=>a.hi[i]-x<=b.hi[i]-b.lo[i]+tiny)
  const move=fits?a.lo.map((x,i)=>Math.max(0,b.lo[i]-x)+Math.min(0,b.hi[i]-a.hi[i])):null
  s.record(margin>=-tiny,'inside '+a.id+' '+b.id,{parts:[a,b].flatMap(p=>p.group?p.members.map(m=>m.id):[p.id]),partLines:[a.line,b.line],axisGaps:axisGaps(a,b).map(snap),moveFirstBy:move?.map(snap)||null,margin:snap(margin)},move?moveHint:'The first part is too large. Resize it before moving.')
 })
}
const moveHint='Add moveFirstBy to the first part offset in metres, or correct its placement rule. Recheck all constraints.'
const axisGaps=(a,b)=>a.lo.map((x,i)=>Math.max(x-b.hi[i],b.lo[i]-a.hi[i]))
function different(s,a,b){
 const members=value=>value.group?value.members:[value]
 if(members(a).some(part=>members(b).includes(part)))s.failHead('CHECK','Invalid check','Choose two different parts.')
}
// The closest or most overlapping pair between two parts or groups.
function closest(c,a,b,cutoff){
 const list=value=>value.group?c.visibleMembers(value):[value]
 let result=null
 for(const x of list(a))for(const y of list(b)){
  const found={...c.contacts.relate(x,y,result?Math.min(cutoff,result.gapM+1e-12):cutoff),pair:[x,y]}
  if(!result||found.penetrating&&!result.penetrating||found.penetrating===result.penetrating&&(found.gapM<result.gapM||found.penetrating&&(found.thicknessM||0)>(result.thicknessM||0)))result=found
 }
 return result
}
function contact(s,verb){
 const {c}=s,a=s.ref({group:true}),b=s.ref({group:true})
 different(s,a,b)
 let minimum=0,maximum=Infinity
 if(verb==='gap'){
  if(s.eat('max')){maximum=s.length();if(s.eat('min'))minimum=s.length()}
  else{s.take('min');minimum=s.length();if(s.eat('max'))maximum=s.length()}
  if(minimum<0||maximum<minimum)s.failHead('CHECK','Invalid gap range','Use nonnegative distances with min below max.')
 }
 c.defer(s,()=>{
  const relation=closest(c,a,b,verb==='clear'?contactTolerance*2:Infinity),[x,y]=relation.pair,{gapM,penetrating,points,method,inside,solid,thicknessM}=relation
  const gaps=axisGaps(x,y),space=Math.max(...gaps),axis=gaps.indexOf(space)
  let move=[0,0,0]
  if(penetrating||space>0&&verb==='clear')move[axis]=x.mid[axis]<=y.mid[axis]?y.lo[axis]-x.hi[axis]:y.hi[axis]-x.lo[axis]
  else if(verb==='touch'&&points)move=points[1].map((value,k)=>value-points[0][k])
  const pass=!penetrating&&(verb==='clear'||(verb==='touch'?gapM<=contactTolerance:gapM>=minimum-contactTolerance&&gapM<=maximum+contactTolerance))
  const shown=penetrating||verb!=='clear'
  s.record(pass,verb+' '+a.id+' '+b.id,{parts:[x.id,y.id],partLines:[a.line,b.line],...(shown?{gapM:snap(gapM)}:{}),penetrating,
   ...(penetrating&&thicknessM!==undefined?{overlapThicknessM:snap(thicknessM)}:{}),...(inside?{inside,solid}:{}),...(method?{method}:{}),...(verb==='gap'?{minimum,...(maximum<Infinity?{maximum}:{})}:{}),
   ...(points&&shown?{points:points.map(p=>p.map(snap))}:{}),axisGaps:gaps.map(snap),moveFirstBy:move.map(snap)},moveHint)
 })
}
// No two parts of a list may run into each other.
function apart(s){
 const {c}=s,list=s.partList()
 if(list.length<2||new Set(list.map(part=>part.id)).size!==list.length)s.failHead('CHECK','Expected at least two different parts','List parts or a prefix, such as check apart [post_*].')
 c.defer(s,()=>{
  const colliding=[]
  let pairs=0
  for(let i=0;i<list.length;i++)for(let j=i+1;j<list.length;j++){
   if(++pairs>4000)s.failHead('LIMIT','Too many pairs','List at most 90 parts in one check.')
   if(c.contacts.relate(list[i],list[j],2*contactTolerance).penetrating)colliding.push([list[i].id,list[j].id])
  }
  s.record(!colliding.length,'apart '+list.length+' parts',{pairs,...(colliding.length?{colliding:colliding.slice(0,12),collidingPairs:colliding.length}:{})},'Increase the spacing between the listed pairs.')
 })
}
const verbs={reach,angle:jointValue,distance:jointValue,clearance,volume:pose,area:pose,intersections,weights,feet,clothes,faces,deviation:compareShapes,silhouette:compareShapes,
 seam,void:probe,solid:probe,watertight,thickness,overhang,ground,inside,touch:contact,clear:contact,gap:contact,apart}
function check(s){
 const t=s.tok(),verb=s.name()
 if(!Object.hasOwn(verbs,verb))s.fail('CHECK','Unknown check '+verb,'Choose '+Object.keys(verbs).join(', ')+'.',s.c.suggest(verb,Object.keys(verbs)),t)
 verbs[verb](s,verb)
}
export const commands={check}
