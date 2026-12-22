// Replays exported GLBs in Three.js and measures gaps with Manifold's minGap.
// Neither the Solidra motion code nor its distance search takes part in the measurement.
import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import {AnimationMixer,LoopOnce,Vector3} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import ManifoldModule from 'manifold-3d'
import embeddedWasm from 'solidra-manifold-wasm'

const dir=process.argv[2]||__dirname
// Eased tracks are baked to .02 degrees or .02 mm. This covers that and 32-bit GLB coordinates.
const exportTolerance=1e-4
const search=.04

function compiled(name,params){
 const proc=spawnSync(process.execPath,[path.join(__dirname,'../solidra.cjs'),'check',path.join(__dirname,'../../examples',name+'.sdra'),...params,'--verbose'],{encoding:'utf8',maxBuffer:2**25})
 assert.equal(proc.status,0,proc.stderr)
 return JSON.parse(proc.stdout).results.filter(result=>result.what.startsWith('clearance'))
}
async function load(file,clipName){
 const data=fs.readFileSync(path.join(dir,file))
 const gltf=await new GLTFLoader().parseAsync(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength),'')
 const clip=gltf.animations.find(value=>value.name===clipName)
 assert.ok(clip)
 const mixer=new AnimationMixer(gltf.scene),action=mixer.clipAction(clip).setLoop(LoopOnce,1)
 action.clampWhenFinished=true
 return {scene:gltf.scene,duration:clip.duration,seek(time){
  action.reset().play();mixer.setTime(time);gltf.scene.updateMatrixWorld(true)
 }}
}
function solid(kernel,mesh){
 const p=mesh.geometry.attributes.position,index=mesh.geometry.index,v=new Vector3()
 const vertProperties=new Float32Array(p.count*3)
 for(let i=0;i<p.count;i++){
  mesh.getVertexPosition(i,v)
  vertProperties.set(v.applyMatrix4(mesh.matrixWorld).toArray(),3*i)
 }
 const data=new kernel.Mesh({numProp:3,vertProperties,triVerts:index?Uint32Array.from(index.array):Uint32Array.from({length:p.count},(_,i)=>i)})
 data.merge()
 const result=new kernel.Manifold(data)
 assert.equal(result.status(),'NoError',mesh.name)
 return result
}
function gap(kernel,model,groups,time){
 model.seek(time)
 const solids=groups.map(names=>names.map(name=>{
  const mesh=model.scene.getObjectByName(name)
  assert.ok(mesh?.isMesh,'Missing '+name)
  return solid(kernel,mesh)
 }))
 let smallest=Infinity,parts
 solids[0].forEach((a,i)=>solids[1].forEach((b,j)=>{
  const d=a.minGap(b,search)
  if(d<smallest){smallest=d;parts=[groups[0][i],groups[1][j]]}
 }))
 solids.flat().forEach(value=>value.delete())
 return {smallest,parts}
}
async function verify(kernel,{name,file=name+'.glb',params=[],clip,samples,groups}){
 const claims=compiled(name,params),model=await load(file,clip)
 assert.equal(claims.length,groups.length)
 return {file,clip,checks:claims.map((claim,index)=>{
  const [start,end]=claim.interval
  const atClaim=gap(kernel,model,groups[index],claim.time).smallest
  const limit=Math.min(claim.clearanceM,search)
  assert.ok(Math.abs(atClaim-limit)<exportTolerance,file+' line '+claim.line+': GLB gap '+atClaim+' at '+claim.time+', compiler '+claim.clearanceM)
  let measured=atClaim
  for(let i=0;i<=samples;i++){
   const time=start+(end-start)*i/samples,{smallest,parts}=gap(kernel,model,groups[index],time)
   assert.ok(smallest>=Math.min(claim.provenM,search)-exportTolerance,file+' '+parts+' at '+time+': '+smallest+' is below the proven '+claim.provenM)
   measured=Math.min(measured,smallest)
  }
  return {line:claim.line,samples:samples+1,parts:claim.parts,compilerClearanceM:claim.clearanceM,provenM:claim.provenM,
   glbGapAtReportedTimeM:atClaim,glbSmallestSampledGapM:measured,...(claim.clearanceM>search?{searchLimitM:search}:{})}
 })}
}
const walls=['front','rear','cheek_0','cheek_1','rail_0','rail_1']
const scanner=[
 [['cap','turret','band','eye','mast','battery_0','battery_1'],['lid','lidInset']],
 [['platform','battery_0','battery_1'],walls],
 [['lid','lidInset','handle'],walls],
 [['eye'],['battery_0','battery_1','front']]
]
const housing=['guide_0','guide_1','frame_0','frame_1','bottom','top']
const drawer=[[['tray','trayBack','trayLeft','trayRight','lining'],housing],[['faceplate'],housing]]
async function main(){
 const kernel=await ManifoldModule({wasmBinary:Buffer.from(embeddedWasm,'base64')})
 kernel.setup()
 const models=[]
 for(const job of [
  {name:'popup',clip:'deploy',samples:100,groups:scanner},
  {name:'popup',file:'tall/popup.glb',params:['payload=84mm'],clip:'deploy',samples:100,groups:scanner},
  {name:'drawer',clip:'pull',samples:60,groups:drawer},
  {name:'drawer',file:'wide/drawer.glb',params:['travel=168mm'],clip:'pull',samples:60,groups:drawer},
  {name:'limb',clip:'flex',samples:60,groups:[[['arm'],['mount']]]},
  {name:'elbow',clip:'flex',samples:60,groups:[[['arm'],['mount']]]}
 ])models.push(await verify(kernel,job))
 console.log(JSON.stringify({passed:true,playback:'Three.js GLTFLoader and AnimationMixer',distance:'Manifold minGap',models},null,2))
}
main().catch(error=>{console.error(error);process.exitCode=1})
