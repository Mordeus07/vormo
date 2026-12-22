import {
 AnimationClip, Bone, BufferAttribute, Group, InterpolateDiscrete, Mesh, NumberKeyframeTrack, Quaternion, QuaternionKeyframeTrack,
 Skeleton, SkinnedMesh, Vector3, VectorKeyframeTrack
} from 'three'
import {boneWeights} from './blob.js'
import {bakeIK,makeIKChains,targetAt,tipPosition} from './ik.js'
import {bakeEasedKeys} from './easing.js'
import {makeChains,solveChain} from './chain.js'
import {RigError,ensureRig,jointMotion,jointProperty,jointValueAt,restValue,valueGap} from './joints.js'
import {addShapes,bakeWeights,correctiveWeight} from './corrective.js'

export {RigError,ensureRig,jointProperty,jointValueAt}
const axes={x:0,y:1,z:2}
const radians=Math.PI/180
const jointNodeName=(rig,joint)=>'__vormo_'+rig.length+'_'+rig+'_'+joint
const indexOf=(rig,name)=>rig.joints.findIndex(joint=>joint.id===name)
const turnSteps=(a,b)=>Math.max(1,Math.ceil(Math.abs(b.angle-a.angle)/150))

export function makeRig(id,joints,chains=[]){
 ensureRig(joints.length>=1&&joints.length<=256,'A rig requires 1 to 256 joints')
 const known=new Map()
 for(const joint of joints){
  const {id,parent,point,axis,limits,line}=joint
  const where={joint:id,jointLine:line}
  ensureRig(!known.has(id),'Duplicate joint '+id,where)
  ensureRig(!parent||known.has(parent),'Declare parent '+parent+' before '+id,where)
  ensureRig(point.every(x=>Number.isFinite(x)&&Math.abs(x)<=10000),'Joint position is out of range',where)
  if(['ball','free','dial'].includes(joint.kind)){
   // These have no axis. A ball is limited by its largest turn, and a dial by its two values.
   ensureRig(joint.kind!=='dial'||limits[0]<=0&&limits[1]>=0&&limits[0]<limits[1],'Dial limits must enclose its rest value of zero',where)
   known.set(id,{...joint,axis:[0,1,0]});continue
  }
  const length=Math.hypot(...axis)
  ensureRig(Number.isFinite(length)&&length>1e-8,'Joint axis must be nonzero',where)
  const slide=joint.kind==='slide',max=slide?10000:720
  const limitMessage=slide?'Slide limits must enclose its rest distance of zero and stay within ±10000 metres':
   'Joint limits must enclose its rest angle of zero and stay within ±720 degrees'
  ensureRig(limits[0]<=0&&limits[1]>=0&&limits[0]<limits[1]&&Math.max(...limits.map(Math.abs))<=max,limitMessage,where)
  known.set(id,{...joint,axis:axis.map(x=>x/length)})
 }
 const ik=makeIKChains(known,chains.filter(chain=>!chain.first)),long=makeChains(known,chains.filter(chain=>chain.first))
 return {id,joints:[...known.values()],...(ik.length?{ik}:{}),...(long.length?{chains:long}:{})}
}

export function makeClip(id,rig,duration,keys,targets=[]){
 ensureRig(Math.fround(duration)>0&&duration<=300,'Clip duration must be greater than zero and at most 300 seconds')
 ensureRig(keys.length+targets.length>0&&keys.length+targets.length<=2048,'A clip requires 1 to 2048 key or target rows')
 const long=new Map((rig.chains||[]).map(chain=>[chain.id,chain])),baked=bakeIK(rig,keys,targets.filter(target=>!long.has(target.chain)),duration),tracks=new Map()
 for(const [name,chain] of long){
  const own=targets.filter(target=>target.chain===name)
  if(own.length){const solved=solveChain(rig,chain,keys,own,duration);baked.keys.push(...solved.keys);baked.long=[...(baked.long||[]),...solved.reaches]}
 }
 for(const key of [...keys,...baked.keys]){
  const {joint,time,line,ease}=key,j=rig.joints.find(j=>j.id===joint)
  const where={joint,keyLine:line,time}
  ensureRig(j,'Unknown joint '+joint,where)
  const property=jointProperty(j),value=key[property]
  ensureRig(value!==undefined,'Expected '+property+' key for '+joint,where)
  ensureRig(time>=0&&time<=duration,'Key time is outside the clip duration',where)
  if(property==='turn')ensureRig(valueGap('turn',value,restValue('turn'))<=j.limits[1]+1e-6,'Joint turns further than its limit',{...where,turnDeg:valueGap('turn',value,restValue('turn')),limit:j.limits[1]})
  else if(property!=='offset')ensureRig(value>=j.limits[0]&&value<=j.limits[1],'Joint '+property+' is outside its limits',{...where,[property]:value,limits:j.limits})
  const track=tracks.get(joint)||[]
  ensureRig(track.length||!ease,'The first joint key has no incoming segment to ease',where)
  ensureRig(track.length?time>track.at(-1).time:time===0,'Each joint track must start at 0 and use increasing key times',where)
  const prior=track.at(-1)
  if(prior){
   ensureRig(property!=='turn'||valueGap('turn',prior.turn,key.turn)<179,'A ball joint cannot turn by half a circle between two keys. Add a key between them',where)
   const steps=property==='angle'?turnSteps(prior,key):1
   let previous=Math.fround(prior.time)
   for(let i=1;i<=steps;i++){
    const sample=Math.fround(i===steps?time:prior.time+(time-prior.time)*i/steps)
    ensureRig(sample>previous,'Key times are too close to represent in a GLB track',where)
    previous=sample
   }
  }
  track.push({time,[property]:value,...(ease?{ease}:{})})
  tracks.set(joint,track)
 }
 ensureRig([...tracks.values()].some(t=>t.length>=2),'A clip needs at least one joint with two or more keys')
 let remaining=16384
 const prepared=[]
 for(const [joint,keys] of tracks){
  if(!keys.some(key=>key.ease)){
   prepared.push({joint,keys})
   continue
  }
  const property=jointProperty(rig.joints.find(value=>value.id===joint))
  const bakedKeys=bakeEasedKeys(keys,property,remaining)
  ensureRig(bakedKeys,'Easing exceeds the clip key budget',{joint})
  for(let i=1;i<bakedKeys.length;i++){
   ensureRig(Math.fround(bakedKeys[i].time)>Math.fround(bakedKeys[i-1].time),
    'Easing samples are too close to represent in a GLB track',{joint,time:bakedKeys[i].time})
  }
  remaining-=bakedKeys.length
  prepared.push({joint,keys,bakedKeys})
 }
 return {id,rig:rig.id,duration,tracks:prepared,...(baked.reaches.length?{reaches:baked.reaches}:{}),...(baked.long?{long:baked.long}:{})}
}

export function measureReach(clip,chain,reach,time){
 const target=targetAt(reach,time)
 const tip=tipPosition(chain,jointValueAt(clip,chain.root,'angle',time),jointValueAt(clip,chain.mid,'angle',time))
 return {target,tip,errorM:Math.hypot(...tip.map((value,index)=>value-target[index])),bakeBoundM:reach.errorBoundM}
}

export function makeSkin(part,rig,mesh,blend,overrides){
 ensureRig(mesh?.isMesh,'Only a mesh can be skinned')
 const p=mesh.geometry.attributes.position,indices=[],weights=[]
 const byVertex=new Map(),v=new Vector3(),usage=new Set()
 for(const edit of overrides){
  const {vertex,influences,line}=edit,where={vertex,weightLine:line}
  ensureRig(Number.isInteger(vertex)&&vertex>=0&&vertex<p.count,'Skin vertex ID is out of range',where)
  ensureRig(!byVertex.has(vertex),'Duplicate weight override',where)
  ensureRig(influences.length>=1&&influences.length<=4,'A vertex needs 1 to 4 weights',where)
  const values=influences.map(([joint,weight])=>[indexOf(rig,joint),weight])
  ensureRig(values.every(([i,w])=>i>=0&&w>=0&&w<=1)&&new Set(values.map(([i])=>i)).size===values.length,
   'Weight joints must be distinct rig joints with values from 0 to 1',where)
  const sum=values.reduce((s,[,w])=>s+w,0)
  ensureRig(Math.abs(sum-1)<1e-6,'Skin weights must sum to one',{...where,sum})
  byVertex.set(vertex,values.map(([i,w])=>[i,w/sum]))
 }
 let a,b,automatic=null
 if(blend?.auto!==undefined){
  ensureRig(blend.auto>0,'Automatic weights need a positive blend width',{blendLine:blend.line})
  automatic=boneWeights(rig.joints,Array.from({length:p.count},(_,i)=>v.fromBufferAttribute(p,i).applyMatrix4(mesh.matrixWorld).toArray()),mesh.geometry.index?Array.from(mesh.geometry.index.array):Array.from({length:p.count},(_,i)=>i),blend.auto)
 }else if(blend){
  a=indexOf(rig,blend.a);b=indexOf(rig,blend.b)
  ensureRig(a>=0&&b>=0&&a!==b,'Blend needs two distinct rig joints',{blendLine:blend.line})
  ensureRig(Object.hasOwn(axes,blend.axis)&&blend.end-blend.start>1e-7,'Blend needs an axis and increasing start/end stations',{blendLine:blend.line})
 }
 ensureRig(blend||byVertex.size===p.count,'Skin needs a blend or a weight row for every vertex')
 let mixedVertices=0,maxNormalizationError=0
 for(let i=0;i<p.count;i++){
  let values=byVertex.get(i)||automatic?.[i]
  if(!values){
   v.fromBufferAttribute(p,i).applyMatrix4(mesh.matrixWorld)
   const t=Math.max(0,Math.min(1,(v.getComponent(axes[blend.axis])-blend.start)/(blend.end-blend.start)))
   const w=t*t*(3-2*t)
   values=[[a,1-w],[b,w]]
  }
  const nonzero=values.filter(([,w])=>w>0)
  if(nonzero.length>1)mixedVertices++
  let sum=0
  for(let k=0;k<4;k++){
   const [joint,weight]=nonzero[k]||[0,0]
   const stored=Math.fround(weight)
   indices.push(joint);weights.push(stored);sum+=stored
   if(stored>0)usage.add(joint)
  }
  maxNormalizationError=Math.max(maxNormalizationError,Math.abs(sum-1))
 }
 return {part,rig:rig.id,indices,weights,summary:{vertices:p.count,mixedVertices,maxNormalizationError,
  usedJoints:[...usage].map(i=>rig.joints[i].id),overrides:byVertex.size}}
}

function quaternionTrack(clip,{node,joint},track){
 const axis=new Vector3(...joint.axis),rotation=new Quaternion(),times=[],values=[]
 const key=(time,angle)=>{
  times.push(time)
  rotation.setFromAxisAngle(axis,angle*radians)
  values.push(...rotation.toArray())
 }
 const keys=track.bakedKeys||track.keys
 key(keys[0].time,keys[0].angle)
 for(let i=1;i<keys.length;i++){
  const a=keys[i-1],b=keys[i],steps=turnSteps(a,b)
  for(let j=1;j<steps;j++)key(a.time+(b.time-a.time)*j/steps,a.angle+(b.angle-a.angle)*j/steps)
  key(b.time,b.angle)
 }
 if(Math.fround(times.at(-1))<Math.fround(clip.duration))key(clip.duration,keys.at(-1).angle)
 return new QuaternionKeyframeTrack(node.name+'.quaternion',times,values)
}

// Free rotations and movements are stored as they are keyed.
function freeTrack(clip,{node,joint,restPosition},track){
 const property=jointProperty(joint),keys=track.bakedKeys||track.keys,times=keys.map(key=>key.time),values=keys.flatMap(key=>property==='turn'?key.turn:key.offset.map((x,k)=>x+restPosition.getComponent(k)))
 if(Math.fround(times.at(-1))<Math.fround(clip.duration)){times.push(clip.duration);values.push(...values.slice(property==='turn'?-4:-3))}
 return property==='turn'?new QuaternionKeyframeTrack(node.name+'.quaternion',times,values):new VectorKeyframeTrack(node.name+'.position',times,values)
}
function translationTrack(clip,{node,axis,restPosition},track){
 const keys=track.bakedKeys||track.keys,times=keys.map(key=>key.time),values=[]
 const point=new Vector3()
 for(const key of keys)values.push(...point.copy(restPosition).addScaledVector(axis,key.distance).toArray())
 if(Math.fround(times.at(-1))<Math.fround(clip.duration)){
  times.push(clip.duration)
  values.push(...point.toArray())
 }
 return new VectorKeyframeTrack(node.name+'.position',times,values)
}

// Construct true node hierarchies, skin attributes, inverse binds and animation tracks.
export function animateModel(model,motion){
 if(!motion)return {animations:[],dispose(){}}
 const rigs=new Map(),allocated=[],names=new Set(),markers=new Map()
 model.root.traverse(node=>names.add(node.name))
 function uniqueName(base){
  let name=base
  for(let i=2;names.has(name);i++)name=base+'_'+i
  names.add(name)
  return name
 }
 for(const rig of motion.rigs){
  const branches=new Map(),root=new Group()
  root.name=uniqueName('__vormorig_'+rig.id)
  model.root.add(root)
  for(const joint of rig.joints){
   const node=new Bone(),parent=branches.get(joint.parent)
   node.name=uniqueName(jointNodeName(rig.id,joint.id))
   node.position.fromArray(joint.point)
   if(parent)node.position.sub(new Vector3(...parent.joint.point))
   const parentNode=parent?.node||root
   parentNode.add(node)
   branches.set(joint.id,{node,joint,axis:new Vector3(...joint.axis),restPosition:node.position.clone()})
  }
  for(const chain of rig.ik||[]){
   if(chain.marker){
    const node=model.objects.get(chain.marker)
    markers.set(chain.marker,{node,restPosition:node.position.clone()})
   }
  }
  rigs.set(rig.id,{branches,chains:rig.ik||[],bones:[...branches.values()].map(branch=>branch.node)})
 }
 model.root.updateMatrixWorld(true)
 for(const {part,rig,joint} of motion.attachments){
  rigs.get(rig).branches.get(joint).node.attach(model.objects.get(part))
 }
 model.root.updateMatrixWorld(true)
 for(const skin of motion.skins){
  const original=model.objects.get(skin.part),geometry=original.geometry.clone()
  allocated.push(geometry)
  // Texture seams duplicate vertices. Copies take the weights and shapes of their source.
  const source=original.geometry.userData.source||Array.from({length:geometry.attributes.position.count},(_,i)=>i)
  const spread=values=>source.flatMap(vertex=>values.slice(4*vertex,4*vertex+4))
  geometry.setAttribute('skinIndex',new BufferAttribute(Uint16Array.from(spread(skin.indices)),4))
  geometry.setAttribute('skinWeight',new BufferAttribute(Float32Array.from(spread(skin.weights)),4))
  if(skin.correctives)addShapes(geometry,skin.correctives,original.matrixWorld,source)
  const mesh=new SkinnedMesh(geometry,original.material)
  copyTransform(mesh,original)
  original.parent.add(mesh)
  original.removeFromParent()
  mesh.updateWorldMatrix(true,false)
  mesh.bind(new Skeleton(rigs.get(skin.rig).bones),mesh.matrixWorld)
  model.objects.set(skin.part,mesh)
 }
 model.root.updateMatrixWorld(true)
 const clips=motion.clips.map(clip=>{
  const {branches,chains}=rigs.get(clip.rig)
  const tracks=clip.tracks.filter(track=>branches.get(track.joint).joint.kind!=='dial').map(track=>{
   const branch=branches.get(track.joint)
   return ['ball','free'].includes(branch.joint.kind)?freeTrack(clip,branch,track):branch.joint.kind==='slide'?translationTrack(clip,branch,track):quaternionTrack(clip,branch,track)
  })
  for(const reach of clip.reaches||[]){
   const chain=chains.find(value=>value.id===reach.chain)
   if(!chain.marker)continue
   const keys=reach.markerKeys||reach.targets
   const {node}=markers.get(chain.marker),times=keys.map(key=>key.time),values=keys.flatMap(key=>key.point)
   if(Math.fround(times.at(-1))<Math.fround(clip.duration)){
    times.push(clip.duration);values.push(...keys.at(-1).point)
   }
   tracks.push(new VectorKeyframeTrack(node.name+'.position',times,values))
  }
  for(const skin of motion.skins){
   if(skin.rig!==clip.rig||!skin.correctives)continue
   const {times,values}=bakeWeights(skin.correctives,clip,motion.rigs.find(rig=>rig.id===clip.rig))
   if(times)tracks.push(new NumberKeyframeTrack(model.objects.get(skin.part).name+'.morphTargetInfluences',times,values))
  }
  // Frames of a simulation take turns: one has its full size while the others have none.
  for(const {part,from,to} of clip.shows||[]){
   const times=[],values=[],key=(time,size)=>{times.push(time);values.push(size,size,size)}
   if(from>0)key(0,0);key(from,1);if(to<clip.duration)key(to,0)
   tracks.push(new VectorKeyframeTrack(model.objects.get(part).name+'.scale',times,values,InterpolateDiscrete))
  }
  return new AnimationClip(clip.id,clip.duration,tracks)
 })
 function pose(clipName,time){
  const clip=motion.clips.find(c=>c.id===clipName)
  ensureRig(clip,'Unknown clip '+clipName)
  ensureRig(Number.isFinite(time)&&time>=0&&time<=clip.duration,'Pose time lies outside the clip',{duration:clip.duration,time})
  for(const [id,{branches}] of rigs)for(const [name,{node,joint,axis,restPosition}] of branches){
   const property=jointProperty(joint),{rotation,shift}=jointMotion(joint,id===clip.rig?jointValueAt(clip,name,property,time):restValue(property))
   node.quaternion.fromArray(rotation);node.position.copy(restPosition).add(new Vector3(...shift))
  }
  for(const {node,restPosition} of markers.values())node.position.copy(restPosition)
  for(const other of motion.clips)for(const {part,from,to} of other.shows||[]){const object=model.objects.get(part),on=other===clip?time>=from&&(time<to||to>=clip.duration):from===0;object.visible=on;object.scale.setScalar(on?1:0)}
  for(const reach of clip.reaches||[]){
   const chain=rigs.get(clip.rig).chains.find(value=>value.id===reach.chain)
   if(chain.marker)markers.get(chain.marker).node.position.fromArray(targetAt(reach,time))
  }
  for(const skin of motion.skins)(skin.correctives||[]).forEach((shape,index)=>{
   const joint=rigs.get(skin.rig).branches.get(shape.driver).joint
   const value=skin.rig===clip.rig?jointValueAt(clip,shape.driver,jointProperty(joint),time):0
   model.objects.get(skin.part).morphTargetInfluences[index]=correctiveWeight(shape,value)
  })
  model.root.updateMatrixWorld(true)
 }
 function bakeSkinned(){
  for(const skin of motion.skins){
   const source=model.objects.get(skin.part),geometry=source.geometry.clone(),attr=geometry.attributes.position,v=new Vector3()
   allocated.push(geometry)
   for(let i=0;i<attr.count;i++){
    source.getVertexPosition(i,v)
    attr.setXYZ(i,v.x,v.y,v.z)
   }
   geometry.deleteAttribute('skinIndex');geometry.deleteAttribute('skinWeight')
   geometry.morphAttributes={}
   geometry.computeVertexNormals()
   const mesh=new Mesh(geometry,source.material)
   copyTransform(mesh,source)
   source.parent.add(mesh);source.removeFromParent();model.objects.set(skin.part,mesh)
  }
  model.root.updateMatrixWorld(true)
 }
 return {animations:clips,pose,bakeSkinned,dispose(){allocated.forEach(g=>g.dispose())}}
}

function copyTransform(target,source){
 target.name=source.name
 target.userData={...source.userData}
 target.position.copy(source.position)
 target.quaternion.copy(source.quaternion)
 target.scale.copy(source.scale)
 target.castShadow=source.castShadow;target.receiveShadow=source.receiveShadow
}

