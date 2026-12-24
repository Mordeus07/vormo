// The page that `vormo build --page` writes: the model in a browser, to turn, light and play. It loads nothing from the network.
import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {OrbitControls} from 'three/addons/controls/OrbitControls.js'
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js'

const data=window.VORMO,byId=id=>document.getElementById(id),bytes=text=>Uint8Array.from(atob(text),c=>c.charCodeAt(0)).buffer
async function start(){
 const view=byId('view'),renderer=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});view.append(renderer.domElement)
 renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=2**(data.stage.exposure||0)*1.05;renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap
 const scene=new T.Scene(),maker=new T.PMREMGenerator(renderer),load=text=>new Promise((yes,no)=>new GLTFLoader().parse(bytes(text),'',yes,no)),model=await load(data.model),place=data.place?await load(data.place):null
 scene.environment=maker.fromScene(new RoomEnvironment(),.03).texture;scene.environmentIntensity=Math.min(1,.12+(data.stage.ambient??.4)*.85)
 for(const [root,own] of [[model.scene,true],[place?.scene,false]])root?.traverse(o=>{if(!o.isMesh)return;o.castShadow=own;o.receiveShadow=true;o.frustumCulled=false;const list=Array.isArray(o.material)?o.material:[o.material];for(const m of list)for(const key of ['map','normalMap','roughnessMap'])if(m[key])m[key].anisotropy=8})
 scene.add(model.scene);if(place)scene.add(place.scene)
 // The bounds count what the model is made of, not its surroundings.
 const box=new T.Box3().setFromObject(model.scene),middle=box.getCenter(new T.Vector3()),wide=box.getSize(new T.Vector3()),R=Math.max(1e-6,wide.length()/2),camera=new T.PerspectiveCamera(32,1,R*.01,R*400),controls=new OrbitControls(camera,renderer.domElement)
 const sky=data.stage.sky,turn=(a,e)=>new T.Vector3(Math.sin(a*Math.PI/180)*Math.cos(e*Math.PI/180),Math.sin(e*Math.PI/180),Math.cos(a*Math.PI/180)*Math.cos(e*Math.PI/180)),lamps=[]
 const lamp=(color,power,from,shadow)=>{const l=new T.DirectionalLight(color,power);l.position.copy(middle).addScaledVector(from.normalize(),R*6);l.target.position.copy(middle);if(shadow){l.castShadow=true;l.shadow.mapSize.set(2048,2048);const c=l.shadow.camera,q=R*1.9;Object.assign(c,{left:-q,right:q,top:q,bottom:-q,near:R*.5,far:R*14});c.updateProjectionMatrix();l.shadow.normalBias=R*.0015;l.shadow.bias=-.0003;l.shadow.radius=5}scene.add(l,l.target);lamps.push([l,power])}
 if(sky)lamp('#fff1da',3.6,turn(...sky.sun),true);else for(const [role,l] of Object.entries(data.stage.lights))if(l.power>0)lamp(l.color,l.power*(role==='key'?.95:.7),new T.Vector3(...l.from),role==='key')
 const ground=new T.Mesh(new T.CircleGeometry(R*60,96),new T.MeshStandardMaterial({color:data.stage.ground||'#8d9096',roughness:.8}));ground.rotation.x=-Math.PI/2;ground.position.y=box.min.y-R*.0015;ground.receiveShadow=true;scene.add(ground)
 // Where a thing stands, little light reaches the ground.
 {const c=document.createElement('canvas');c.width=c.height=128;const g=c.getContext('2d'),f=g.createRadialGradient(64,64,6,64,64,64);f.addColorStop(0,'rgba(0,0,0,.72)');f.addColorStop(.55,'rgba(0,0,0,.42)');f.addColorStop(1,'rgba(0,0,0,0)');g.fillStyle=f;g.fillRect(0,0,128,128);const shade=new T.Mesh(new T.PlaneGeometry(Math.max(wide.x,R*.08)*1.28,Math.max(wide.z,R*.08)*1.28),new T.MeshBasicMaterial({map:new T.CanvasTexture(c),transparent:true,depthWrite:false}));shade.rotation.x=-Math.PI/2;shade.position.set(middle.x,box.min.y+R*.0012,middle.z);shade.renderOrder=1;if(data.stands!==false)scene.add(shade)}
 // A soft wall behind everything: the sky, or the color of the floor.
 const canvas=document.createElement('canvas');canvas.width=4;canvas.height=512;const paint=canvas.getContext('2d'),fade=paint.createLinearGradient(0,0,0,512),base=new T.Color(data.stage.ground||'#8d9096'),stop=(at,c)=>fade.addColorStop(at,'#'+c.getHexString());if(sky){stop(0,new T.Color('#3f78b8'));stop(.42,new T.Color('#9cc0e0'));stop(.5,new T.Color('#dfe6ea'));stop(.52,base.clone())}else{stop(0,base.clone().multiplyScalar(.55));stop(.5,base.clone().multiplyScalar(.95));stop(1,base.clone())}paint.fillStyle=fade;paint.fillRect(0,0,4,512);const wall=new T.CanvasTexture(canvas);wall.mapping=T.EquirectangularReflectionMapping;wall.colorSpace=T.SRGBColorSpace;scene.background=wall;const mist=new T.Fog(sky?'#dfe6ea':base.clone().multiplyScalar(.95),R*14,R*52);scene.fog=sky||!place?mist:null
 const [az,el]=data.stage.camera||[30,16],home=()=>{const far=R/Math.sin(camera.fov*Math.PI/360)*(camera.aspect<1?1/camera.aspect:1)*1.02;const aim=middle.clone();aim.y-=R*(view.clientWidth<700?.3:.12);controls.target.copy(aim);camera.position.copy(aim).addScaledVector(turn(az,Math.max(3,el)),far);controls.update()}
 Object.assign(controls,{enableDamping:true,dampingFactor:.07,minDistance:R*.25,maxDistance:R*14,maxPolarAngle:Math.PI*.497,autoRotateSpeed:1.1})
 const size=()=>{const w=view.clientWidth,h=view.clientHeight;renderer.setPixelRatio(Math.min(devicePixelRatio,2));renderer.setSize(w,h);camera.aspect=w/h;camera.updateProjectionMatrix()};size();home();addEventListener('resize',size)
 // Buttons
 const toggle=(id,on,run)=>{const b=byId(id);let state=on;const show=()=>b.setAttribute('aria-pressed',state);show();b.onclick=()=>{state=!state;show();run(state)};run(on);return next=>{state=next;show();run(next)}}
 const spin=toggle('spin',!matchMedia('(prefers-reduced-motion: reduce)').matches,on=>{controls.autoRotate=on});renderer.domElement.addEventListener('pointerdown',()=>spin(false))
 if(place)toggle('place',true,on=>{place.scene.visible=on;ground.visible=!on;scene.fog=on&&!sky?null:mist});else byId('place').hidden=true
 byId('home').onclick=home;byId('light').oninput=e=>{const k=+e.target.value;for(const [l,p] of lamps)l.intensity=p*k;scene.environmentIntensity=Math.min(1,.12+(data.stage.ambient??.4)*.85)*(.4+.6*k)}
 byId('save').onclick=()=>{const a=document.createElement('a');a.download=data.name+'.png';a.href=renderer.domElement.toDataURL('image/png');a.click()}
 byId('glb').onclick=()=>{const a=document.createElement('a');a.download=data.name+'.glb';a.href=URL.createObjectURL(new Blob([bytes(data.model)],{type:'model/gltf-binary'}));a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1e4)}
 let mixer=null,action=null;const clips=byId('clip');if(model.animations.length){mixer=new T.AnimationMixer(model.scene);const run=name=>{mixer.stopAllAction();const clip=model.animations.find(c=>c.name===name);action=clip?mixer.clipAction(clip):null;action?.reset().play()};for(const {name} of model.animations)clips.append(new Option(name.replaceAll('_',' '),name));clips.append(new Option('no movement',''));clips.onchange=()=>run(clips.value);run(model.animations[0].name)}else clips.hidden=true
 const clock=new T.Clock();renderer.setAnimationLoop(()=>{mixer?.update(Math.min(.05,clock.getDelta()));controls.update();renderer.render(scene,camera)})
 let faces=0;model.scene.traverse(o=>{if(o.isMesh)faces+=(o.geometry.index||o.geometry.attributes.position).count/3*(o.isInstancedMesh?o.count:1)});const unit=v=>v>=1?(+v.toFixed(2))+' m':v>=.01?(+(v*100).toFixed(1))+' cm':(+(v*1000).toFixed(1))+' mm';byId('facts').textContent=[wide.x,wide.y,wide.z].map(unit).join(' × ')+'  ·  '+Math.round(faces).toLocaleString('en-US')+' triangles';document.body.dataset.ready='true'
}
start().catch(error=>{byId('facts').textContent='This browser cannot show the model: '+error.message})
