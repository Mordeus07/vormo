import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import {AnimationMixer,LoopOnce,Vector3} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'

const dir=process.argv[2]||__dirname
const xAxis=new Vector3(-1,0,0),zAxis=new Vector3(0,0,1)
const radians=Math.PI/180,tolerance=.000002
const v=(...values)=>new Vector3(...values)
const turn=(point,pivot,axis,angle)=>point.clone().sub(pivot).applyAxisAngle(axis,angle*radians).add(pivot)
const node=(gltf,name)=>{
 const result=gltf.scene.getObjectByName(name)
 assert.ok(result,'Missing exported node '+name)
 return result
}
const world=object=>object.getWorldPosition(v())
function errorFrom(actual,expected,label){
 const error=actual.distanceTo(expected)
 assert.ok(error<tolerance,label+': '+error+' m error')
 return error
}
async function read(name,clipName,duration,paths,clipCount=1){
 const file=fs.readFileSync(path.join(dir,name+'.glb'))
 const gltf=await new GLTFLoader().parseAsync(file.buffer.slice(file.byteOffset,file.byteOffset+file.byteLength),'')
 assert.equal(gltf.animations.length,clipCount)
 gltf.testClip=gltf.animations.find(clip=>clip.name===clipName)
 assert.ok(gltf.testClip,'Could not load '+clipName)
 assert.ok(Math.abs(gltf.testClip.duration-duration)<1e-6)
 const animation=gltf.parser.json.animations.find(clip=>clip.name===clipName)
 assert.deepEqual(animation.channels.map(channel=>channel.target.path).sort(),paths.slice().sort())
 for(const channel of animation.channels){
  assert.equal(animation.samplers[channel.sampler].interpolation,'LINEAR')
 }
 gltf.scene.updateMatrixWorld(true)
 return gltf
}
function sampler(gltf){
 const mixer=new AnimationMixer(gltf.scene)
 const action=mixer.clipAction(gltf.testClip).setLoop(LoopOnce,1)
 action.clampWhenFinished=true
 return time=>{
  action.reset().play()
  mixer.setTime(time)
  gltf.scene.updateMatrixWorld(true)
 }
}
async function verifyHinge(){
 const model=await read('hinge','openClose',2.6,['rotation']),seek=sampler(model)
 const hinge=node(model,'__solidra_7_caseRig_hinge'),base=node(model,'base'),pin=node(model,'pivotBar')
 const moving=['lid','inset','badge','latch'].map(name=>node(model,name))
 moving.forEach(mesh=>assert.equal(mesh.parent,hinge))
 assert.equal(base.parent,pin.parent)
 const pivot=v(0,.052,-.055)
 const stationary=[[base,v(0,.0195,0)],[pin,pivot]]
 const closed=[v(0,.06,0),v(0,.068,0),v(0,.0695,.012),v(0,.053,.065)]
 const samples=[[0,0],[.25,23.75],[.5,47.5],[1,95],[1.3,95],[1.6,95],[2.1,47.5],[2.6,0],[3,0]]
 let error=0
 for(const [time,angle] of samples){
  seek(time)
  error=Math.max(error,errorFrom(world(hinge),pivot,'Hinge pivot at '+time))
  for(const [mesh,expected] of stationary)error=Math.max(error,errorFrom(world(mesh),expected,mesh.name+' at '+time))
  moving.forEach((mesh,index)=>{
   error=Math.max(error,errorFrom(world(mesh),turn(closed[index],pivot,xAxis,angle),mesh.name+' at '+time))
   const direction=v(0,0,1).applyQuaternion(mesh.getWorldQuaternion(hinge.quaternion.clone()))
   error=Math.max(error,errorFrom(direction.multiplyScalar(.1),v(0,0,.1).applyAxisAngle(xAxis,angle*radians),'Rigid rotation at '+time))
  })
 }
 return {file:'hinge.glb',clip:'openClose',durationSeconds:2.6,samples:samples.map(([seconds,angleDegrees])=>({seconds,angleDegrees})),fixedNodes:stationary.length,attachedParts:moving.length,maxErrorM:error}
}
async function verifyLimb(){
 const model=await read('limb','flex',2.2,['rotation','rotation']),seek=sampler(model)
 const arm=node(model,'arm'),shoulder=node(model,'__solidra_6_armRig_shoulder'),elbow=node(model,'__solidra_6_armRig_elbow')
 assert.ok(arm.isSkinnedMesh,'Arm loaded as a skinned mesh')
 assert.equal(elbow.parent,shoulder)
 assert.equal(node(model,'sleeve').parent,shoulder)
 assert.deepEqual(arm.skeleton.bones,[shoulder,elbow])
 const {skins,accessors}=model.parser.json
 assert.equal(skins.length,1)
 assert.equal(accessors[skins[0].inverseBindMatrices].count,2)
 const p=arm.geometry.getAttribute('position'),weights=arm.geometry.getAttribute('skinWeight'),joints=arm.geometry.getAttribute('skinIndex')
 assert.equal(weights.count,p.count)
 assert.equal(joints.count,p.count)
 const shoulderPivot=v(0,.027,0),elbowPivot=v(0,.190,0)
 const rest=Array.from({length:p.count},(_,i)=>v().fromBufferAttribute(p,i).applyMatrix4(arm.matrixWorld))
 let mixed=0,upper=0,lower=0,weightError=0
 const elbowWeights=rest.map((_,i)=>{
  let sum=0,elbowWeight=0
  for(let slot=0;slot<4;slot++){
   const joint=joints.getComponent(i,slot),weight=weights.getComponent(i,slot)
   assert.ok((joint===0||joint===1)&&weight>=0&&weight<=1)
   sum+=weight
   if(joint===1)elbowWeight+=weight
  }
  weightError=Math.max(weightError,Math.abs(sum-1))
  assert.ok(Math.abs(sum-1)<1e-6)
  if(elbowWeight===0)upper++
  else if(elbowWeight===1)lower++
  else mixed++
  return elbowWeight
 })
 assert.ok(mixed>0&&upper>0&&lower>0)
 const samples=[[0,0,0],[.275,-3.5,25],[.55,-7,50],[1.1,-14,100],[1.65,-7,50],[2.2,0,0],[2.6,0,0]]
 let error=0,peakDisplacement=0,minAreaRatio=1
 const index=arm.geometry.getIndex()
 assert.ok(index)
 for(const [time,upperAngle,lowerAngle] of samples){
  seek(time)
  error=Math.max(error,errorFrom(world(shoulder),shoulderPivot,'Shoulder pivot at '+time),
   errorFrom(world(elbow),turn(elbowPivot,shoulderPivot,zAxis,upperAngle),'Elbow pivot at '+time))
  const posed=rest.map((point,i)=>{
   const expected=turn(point,elbowPivot,zAxis,lowerAngle).lerp(point,1-elbowWeights[i])
   const actual=arm.getVertexPosition(i,v()).applyMatrix4(arm.matrixWorld)
   error=Math.max(error,errorFrom(actual,turn(expected,shoulderPivot,zAxis,upperAngle),'Arm vertex '+i+' at '+time))
   peakDisplacement=Math.max(peakDisplacement,actual.distanceTo(point))
   return actual
  })
  for(let i=0;i<index.count;i+=3){
   const a=index.getX(i),b=index.getX(i+1),c=index.getX(i+2)
   const area=points=>points[b].clone().sub(points[a]).cross(points[c].clone().sub(points[a])).length()
   const ratio=area(posed)/area(rest)
   assert.ok(ratio>.005,'Triangle collapsed during flex at '+time)
   minAreaRatio=Math.min(minAreaRatio,ratio)
  }
 }
 assert.ok(peakDisplacement>.15)
 return {file:'limb.glb',clip:'flex',durationSeconds:2.2,samples:samples.map(([seconds,shoulderDegrees,elbowDegrees])=>({seconds,shoulderDegrees,elbowDegrees})),vertices:p.count,mixedVertices:mixed,upperOnlyVertices:upper,lowerOnlyVertices:lower,maxWeightError:weightError,maxErrorM:error,peakDisplacementM:peakDisplacement,minAreaRatio}
}
async function verifyDrawer(file,travel){
 const model=await read(file,'pull',3,['translation','rotation']),seek=sampler(model)
 const carriage=node(model,'__solidra_9_drawerRig_carriage'),latch=node(model,'__solidra_9_drawerRig_latch')
 const tray=node(model,'tray'),face=node(model,'faceplate'),tab=node(model,'pullTab'),top=node(model,'top')
 assert.equal(latch.parent,carriage)
 assert.equal(tab.parent,latch)
 assert.equal(tray.parent,carriage)
 assert.equal(face.parent,carriage)
 const targets=Object.fromEntries(model.parser.json.animations[0].channels.map(({target})=>[target.path,model.parser.json.nodes[target.node].name]))
 assert.equal(targets.translation,carriage.name)
 assert.equal(targets.rotation,latch.name)

 const samples=[[0,0,0],[.15,0,17.5],[.3,0,35],[.8,.5,35],[1.3,1,35],[1.5,1,35],[1.7,1,35],
  [2.2,.5,35],[2.7,0,35],[2.85,0,17.5],[3,0,0],[3.2,0,0]]
 const latchPivot=v(0,.046,.136),fixedTop=v(0,.064,0)
 let maxErrorM=0
 for(const [seconds,fraction,angle] of samples){
  seek(seconds)
  const delta=v(0,0,travel*fraction)
  const positions=[
   [carriage,v(0,.031,.058).add(delta)],
   [latch,latchPivot.clone().add(delta)],
   [tray,v(0,.026,.011).add(delta)],
   [face,v(0,.038,.125).add(delta)],
   [tab,turn(v(0,.039,.136),latchPivot,xAxis,angle).add(delta)],
   [top,fixedTop]
  ]
  for(const [object,point] of positions){
   maxErrorM=Math.max(maxErrorM,errorFrom(world(object),point,object.name+' at '+seconds))
  }
 }
 return {file:file+'.glb',clip:'pull',durationSeconds:3,travelMm:Math.round(travel*1000),maxErrorM,
  samples:samples.map(([seconds,fraction,latchDegrees])=>({seconds,distanceM:travel*fraction,latchDegrees}))}
}
async function verifyReach(eased){
 const name=eased?'trackEased':'track'
 const model=await read('reach',name,4,['rotation','rotation','translation'],2),seek=sampler(model)
 const shoulder=node(model,'__solidra_8_reachRig_shoulder'),elbow=node(model,'__solidra_8_reachRig_elbow')
 const cursor=node(model,'cursor'),tool=node(model,'toolCenter'),foot=node(model,'foot')
 assert.equal(elbow.parent,shoulder)
 assert.equal(tool.parent,elbow)
 const channels=model.parser.json.animations.find(animation=>animation.name===name).channels
 const targets=channels.map(({target})=>[model.parser.json.nodes[target.node].name,target.path])
 assert.deepEqual(targets.sort(),[[shoulder.name,'rotation'],[elbow.name,'rotation'],[cursor.name,'translation']].sort())
 const points=[[0,v(.177,.160,0)],[.75,v(.140,.233,0)],[1.4,v(.052,.263,0)],
  [2.15,v(-.041,.244,0)],[2.95,v(.020,.196,0)],[4,v(.177,.160,0)]]
 let maxErrorM=0,maxTargetErrorM=0,sumSquaredErrors=0,maxLinkLengthErrorM=0,step=1,sampleCount=0
 const times=new Set([...Array.from({length:481},(_,i)=>i/120),...points.map(([time])=>time),.1875,.5625,4.25])
 const expectedShoulder=v(0,.075,0),expectedFoot=v(0,.0065,0)
 for(const time of [...times].sort((a,b)=>a-b)){
  seek(time)
  while(step<points.length-1&&time>points[step][0])step++
  const [start,a]=points[step-1],[end,b]=points[step]
  const fraction=(Math.min(time,end)-start)/(end-start)
  const progress=eased?3*fraction**2-2*fraction**3:fraction
  const target=a.clone().lerp(b,progress)
  const hand=world(tool),middle=world(elbow),base=world(shoulder)
  const error=hand.distanceTo(target)
  assert.ok(error<.00012,'Tool misses the target at '+time+' s by '+error+' m')
  assert.ok(middle.clone().sub(base).cross(hand.clone().sub(middle)).z>0,'Arm changed bend direction')
  const markerError=world(cursor).distanceTo(target)
  assert.ok(markerError<(eased?.0001:2e-6),'Incorrect marker speed or position at '+time)
  maxTargetErrorM=Math.max(maxTargetErrorM,markerError)
  errorFrom(base,expectedShoulder,'Shoulder at '+time)
  errorFrom(world(foot),expectedFoot,'Stand at '+time)
  maxLinkLengthErrorM=Math.max(maxLinkLengthErrorM,Math.abs(base.distanceTo(middle)-.126),
   Math.abs(middle.distanceTo(hand)-.112))
  maxErrorM=Math.max(maxErrorM,error)
  sumSquaredErrors+=error**2
  sampleCount++
 }
 assert.ok(maxLinkLengthErrorM<2e-6,'Link stretch during reach')
 const firstLeg=points[1][1].clone().sub(points[0][1])
 function measuredProgress(time){
  seek(time)
  return world(cursor).sub(points[0][1]).dot(firstLeg)/firstLeg.lengthSq()
 }
 const quarterProgress=measuredProgress(.1875),threeQuarterProgress=measuredProgress(.5625)
 const first20msProgress=measuredProgress(.02),last20msProgress=1-measuredProgress(.73)
 assert.ok(Math.abs(quarterProgress-(eased?.15625:.25))<.0013)
 assert.ok(Math.abs(threeQuarterProgress-(eased?.84375:.75))<.0013)
 assert.ok(first20msProgress<(eased?.003:.028)&&last20msProgress<(eased?.003:.028))
 return {file:'reach.glb',clip:name,durationSeconds:4,sampleCount,maxErrorM,maxTargetErrorM,
  quarterProgress,threeQuarterProgress,first20msProgress,last20msProgress,
  rmsErrorM:Math.sqrt(sumSquaredErrors/sampleCount),maxLinkLengthErrorM}
}
Promise.all([verifyReach(true),verifyReach(false),verifyDrawer('drawer',.145),verifyDrawer('wide/drawer',.168),verifyHinge(),verifyLimb()]).then(models=>{
 console.log(JSON.stringify({passed:true,playback:'Three.js GLTFLoader and AnimationMixer',models},null,2))
}).catch(error=>{console.error(error);process.exitCode=1})

