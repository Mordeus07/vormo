import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {OrbitControls} from 'three/addons/controls/OrbitControls.js'

const byId=id=>document.getElementById(id)
const take=byId('take')
const viewport=byId('viewport'),status=byId('status'),timeline=byId('timeline'),time=byId('time'),play=byId('play')
const specs={
 fox:{file:'fox',title:'Ember the fox',fit:.86,targetY:.29,camera:[.85,.3,.95],openAt:0},
 popup:{file:'popup',title:'Beacon pop-up scanner',fit:.43,targetY:.128,camera:[.66,.5,1.15],openAt:2.1},
 reach:{file:'reach',title:'Atlas inspection arm',fit:.333,targetY:.13,camera:[.28,.16,1.31],openAt:1.4,clip:'trackEased'},
 drawer:{file:'drawer',title:'Cobalt instrument drawer',fit:.378,targetY:.058,camera:[.65,.72,1.26],openAt:1.5},
 hinge:{file:'hinge',title:'Field instrument enclosure',fit:.289,targetY:.084,camera:[.7,.55,1.2],openAt:1.3},
 elbow:{file:'elbow',title:'Corrected character arm',fit:.452,targetY:.181,camera:[.18,.1,1.28],openAt:1.1},
 limb:{file:'limb',title:'Stylized character arm',fit:.452,targetY:.181,camera:[.38,.13,1.25],openAt:1.1}
}
async function start(){
 const renderer=new T.WebGLRenderer({antialias:true,alpha:false})
 renderer.setPixelRatio(Math.min(window.devicePixelRatio,2))
 renderer.setClearColor('#202932',1)
 renderer.toneMapping=T.ACESFilmicToneMapping
 renderer.toneMappingExposure=1.22
 renderer.shadowMap.enabled=true
 renderer.shadowMap.type=T.PCFShadowMap
 viewport.prepend(renderer.domElement)
 const scene=new T.Scene()
 const camera=new T.OrthographicCamera(-1,1,1,-1,.01,12)
 const controls=new OrbitControls(camera,renderer.domElement)
 controls.enableDamping=true
 controls.enablePan=false
 controls.minZoom=.58
 controls.maxZoom=3.2
 controls.maxPolarAngle=Math.PI*.49
 scene.add(new T.HemisphereLight('#deecff','#655c57',2.25))
 const key=new T.DirectionalLight('#ffe0bb',2.55)
 key.position.set(-.6,.9,.7)
 key.castShadow=true
 key.shadow.mapSize.set(1024,1024)
 Object.assign(key.shadow.camera,{left:-.46,right:.4,top:.46,bottom:-.34,near:.45,far:2})
 key.shadow.camera.updateProjectionMatrix()
 key.shadow.bias=-.00015
 key.shadow.normalBias=.001
 scene.add(key)
 const rim=new T.DirectionalLight('#a7ceff',2.25)
 rim.position.set(.5,.8,-.8)
 scene.add(rim)
 const floor=new T.Mesh(new T.PlaneGeometry(100,100),new T.MeshStandardMaterial({color:'#202932',roughness:.95}))
 floor.rotation.x=-Math.PI/2
 floor.position.y=-.0008
 floor.receiveShadow=true
 scene.add(floor)

 const loader=new GLTFLoader(),cache=new Map()
 let active,selected,fit=.25,request=0,playing=false,cursor=0,lastFrame=0
 const showTime=(seconds,duration)=>{
  timeline.value=String(seconds)
  time.textContent=seconds.toFixed(2)+' / '+duration.toFixed(2)+' s'
 }
 function resize(){
  const width=viewport.clientWidth,height=viewport.clientHeight
  if(!width||!height)return
  const aspect=width/height,halfHeight=fit/(2*Math.min(aspect,1))
  camera.top=halfHeight;camera.bottom=-halfHeight
  camera.left=-halfHeight*aspect;camera.right=halfHeight*aspect
  camera.updateProjectionMatrix()
  renderer.setSize(width,height,false)
 }
 function playingState(value){
  playing=value
  play.textContent=value?'Pause':'Play'
 }
 function seek(seconds){
  if(!active)return
  cursor=Math.min(active.duration,Math.max(0,seconds))
  active.action.reset().play()
  active.mixer.setTime(cursor)
  showTime(cursor,active.duration)
 }
 function selectClip(name,seconds){
  const clip=active.clips.find(value=>value.name===name)
  if(!clip)return
  active.mixer.stopAllAction()
  active.action=active.mixer.clipAction(clip).setLoop(T.LoopOnce,1)
  active.action.clampWhenFinished=true
  active.duration=clip.duration
  playingState(false)
  byId('clip').textContent=clip.name
  timeline.max=String(clip.duration)
  take.value=clip.name
  seek(seconds)
 }
 async function choose(id){
  if(id===selected)return
  selected=id
  const serial=++request,spec=specs[id]
  playingState(false)
  play.disabled=true;timeline.disabled=true
  status.textContent='Loading the GLB…'
  for(const key of Object.keys(specs))byId(key).setAttribute('aria-pressed',String(key===id))
  try{
   if(!cache.has(id)){
    const data=Uint8Array.from(atob(window.solidraGlbs[id]),byte=>byte.charCodeAt(0))
    cache.set(id,loader.parseAsync(data.buffer,'').then(gltf=>{
     const mixer=new T.AnimationMixer(gltf.scene)
     gltf.scene.traverse(object=>{
      if(object.isMesh){object.castShadow=true;object.receiveShadow=true}
      if(object.isSkinnedMesh)object.frustumCulled=false
     })
     return {mixer,clips:gltf.animations,model:gltf.scene}
    }).catch(error=>{cache.delete(id);throw error}))
   }
   const model=await cache.get(id)
   if(serial!==request)return
   active?.model.removeFromParent()
   active=model
   scene.add(model.model)
   fit=spec.fit
   controls.target.set(id==='limb'||id==='elbow'?-.047:id==='reach'?.06:0,spec.targetY,id==='drawer'?.07:0)
   camera.position.fromArray(spec.camera)
   camera.position.add(controls.target)
   camera.zoom=1
   controls.update();resize()
   byId('title').textContent=spec.title
   take.replaceChildren(...model.clips.map(clip=>new Option(
    clip.name==='track'?'Linear':clip.name==='trackEased'?'Eased':clip.name,clip.name)))
   take.hidden=model.clips.length<2
   selectClip(spec.clip||model.clips[0].name,spec.openAt)
   status.textContent=''
   play.disabled=false;timeline.disabled=false
  }catch(error){
   if(serial!==request)return
   selected=null
   status.textContent='The model could not be loaded.'
   console.error(error)
  }
 }
 take.addEventListener('change',()=>selectClip(take.value,cursor))
 for(const id of Object.keys(specs))byId(id).addEventListener('click',()=>choose(id))
 play.addEventListener('click',()=>{
  if(playing){playingState(false);return}
  if(cursor>=active.duration-.0001)seek(0)
  playingState(true)
 })
 timeline.addEventListener('input',()=>{
  playingState(false)
  seek(Number(timeline.value))
 })
 new ResizeObserver(resize).observe(viewport)
 renderer.setAnimationLoop(frame=>{
  const delta=lastFrame?Math.min((frame-lastFrame)/1000,.1):0
  lastFrame=frame
  if(active&&playing){
   const step=Math.min(delta,active.duration-cursor)
   active.mixer.update(step)
   cursor+=step
   showTime(cursor,active.duration)
   if(cursor>=active.duration)playingState(false)
  }
  controls.update()
  renderer.render(scene,camera)
 })
 await choose('fox')
}
start().catch(error=>{
 status.textContent='This preview requires a browser with WebGL 2.'
 console.error(error)
})

