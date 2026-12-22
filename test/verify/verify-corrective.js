// Plays the exported arm in Three.js and measures it with Manifold. No Solidra deformation code is used.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import {AnimationMixer,LoopOnce,Vector3} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import ManifoldModule from 'manifold-3d'
import embeddedWasm from 'solidra-manifold-wasm'

const dir=process.argv[2]||__dirname,degrees=180/Math.PI
async function load(file){
 const data=fs.readFileSync(path.join(dir,file))
 const gltf=await new GLTFLoader().parseAsync(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength),'')
 const clip=gltf.animations.find(value=>value.name==='flex'),mixer=new AnimationMixer(gltf.scene)
 const action=mixer.clipAction(clip).setLoop(LoopOnce,1);action.clampWhenFinished=true
 const arm=gltf.scene.getObjectByName('arm'),elbow=gltf.scene.getObjectByName('__solidra_6_armRig_elbow')
 assert.ok(arm?.isSkinnedMesh&&elbow)
 return {arm,elbow,clip,seek(time){
  action.reset().play();mixer.setTime(time);gltf.scene.updateMatrixWorld(true)
  const p=arm.geometry.attributes.position
  return Array.from({length:p.count},(_,i)=>arm.getVertexPosition(i,new Vector3()).applyMatrix4(arm.matrixWorld))
 }}
}
function volume(kernel,arm,points){
 const mesh=new kernel.Mesh({numProp:3,vertProperties:Float32Array.from(points.flatMap(p=>p.toArray())),triVerts:Uint32Array.from(arm.geometry.index.array)})
 mesh.merge()
 const solid=new kernel.Manifold(mesh)
 assert.equal(solid.status(),'NoError')
 const result=solid.volume()
 solid.delete()
 return result
}
async function verify(kernel,file,girth,reference){
 const model=await load(file),{arm,elbow}=model
 assert.equal(arm.geometry.morphAttributes.position.length,1)
 const rest=model.seek(0)
 assert.equal(arm.morphTargetInfluences[0],0)
 const restVolume=volume(kernel,arm,rest)
 let maxRestErrorM=null
 if(reference){
  const original=reference.seek(0)
  assert.equal(original.length,rest.length)
  maxRestErrorM=Math.max(...rest.map((p,i)=>p.distanceTo(original[i])))
  assert.ok(maxRestErrorM<1e-7,'The correction changed the rest shape')
 }
 let minVolumeRatio=Infinity,maxVolumeRatio=0,maxWeightError=0
 const samples=90
 for(let i=0;i<=samples;i++){
  const points=model.seek(2.2*i/samples),ratio=volume(kernel,arm,points)/restVolume
  const angle=2*Math.atan2(elbow.quaternion.z,elbow.quaternion.w)*degrees
  maxWeightError=Math.max(maxWeightError,Math.abs(arm.morphTargetInfluences[0]-(angle/100)**2))
  minVolumeRatio=Math.min(minVolumeRatio,ratio);maxVolumeRatio=Math.max(maxVolumeRatio,ratio)
 }
 assert.ok(minVolumeRatio>.99&&maxVolumeRatio<1.02,file+' volume '+minVolumeRatio+' to '+maxVolumeRatio)
 assert.ok(maxWeightError<.003,'Weight error '+maxWeightError)
 // Away from the brush regions, a blended vertex must keep its distance from the elbow axis at full flex.
 const posed=model.seek(1.1),pivot=elbow.getWorldPosition(new Vector3()),restPivot=new Vector3(0,.19,0)
 const inside=(p,x,y,z,a,b,c)=>((p.x-x)/a)**2+((p.y-y)/b)**2+((p.z-z)/c)**2<1.05
 let checked=0,maxRadiusErrorM=0
 rest.forEach((p,i)=>{
  if(p.y<.19-.046*girth||p.y>.19+.047*girth||inside(p,.031*girth,.19,.001,.02,.024,.024)||inside(p,-.034*girth,.122,.002,.03,.034,.03))return
  const a=Math.hypot(p.x-restPivot.x,p.y-restPivot.y),b=Math.hypot(posed[i].x-pivot.x,posed[i].y-pivot.y)
  maxRadiusErrorM=Math.max(maxRadiusErrorM,Math.abs(a-b));checked++
 })
 assert.ok(checked>200&&maxRadiusErrorM<5e-6,'Radius error '+maxRadiusErrorM+' over '+checked)
 const result={file,samples:samples+1,minVolumeRatio,maxVolumeRatio,maxWeightError,radiusVertices:checked,maxRadiusErrorM,maxRestErrorM}
 if(reference){
  const start=volume(kernel,reference.arm,reference.seek(0))
  result.uncorrectedVolumeRatio=volume(kernel,reference.arm,reference.seek(1.1))/start
  result.correctedVolumeRatio=volume(kernel,arm,model.seek(1.1))/restVolume
  assert.ok(result.uncorrectedVolumeRatio<.97)
 }
 return result
}
async function main(){
 const kernel=await ManifoldModule({wasmBinary:Buffer.from(embeddedWasm,'base64')})
 kernel.setup()
 const models=[await verify(kernel,'elbow.glb',1,await load('limb.glb')),await verify(kernel,'thick/elbow.glb',1.15)]
 console.log(JSON.stringify({passed:true,playback:'Three.js GLTFLoader and AnimationMixer',volume:'Manifold',models},null,2))
}
main().catch(error=>{console.error(error);process.exitCode=1})
