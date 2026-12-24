import {Worker,isMainThread,parentPort,workerData} from 'node:worker_threads'
import os from 'node:os'
import * as T from 'three'
import {build,dropHidden} from '../core.js'
import {animateModel,ensureRig} from '../rig.js'
import {hasMaps,materialMaps} from '../maps.js'
import {physical} from '../looks.js'
import {png} from '../pixels.js'
import {film} from '../studio.js'
import {texture} from '../surface.js'
import {readVolume} from '../volume.js'
import {viewedFrom,withSetting} from '../setting.js'
import {topology} from '../topology.js'
import {buildTree} from './bvh.js'
import {denoise} from './denoise.js'
import {findEdges,softness} from './edges.js'
import {decodeHDR,makeDistribution,makeSky,makeStudio} from './environment.js'
import {planetSky} from './planet.js'
import {buildWide} from './wide.js'
import {makeTracer,reflectionTable,renderRows} from './tracer.js'

const linear=hex=>new T.Color(hex).toArray(),vec=(...v)=>new T.Vector3(...v)
const shared=(Type,data)=>{const out=new Type(new SharedArrayBuffer(Math.max(1,data.length)*Type.BYTES_PER_ELEMENT));out.set(data);return out}
export const photoLevels={draft:[480,384,24],standard:[800,640,96],final:[1600,1280,256]}
// How much noise of a pixel is left for the filter, as a share of its brightness.
const photoErrors={draft:.2,standard:.13,final:.115}

// Curves are drawn with more triangles than in the model, which has to stay light.
function refined(scene){
 const surfaces=scene.presentation?.surfaces||{},decals=Object.values(surfaces).some(settings=>settings.decal)
 // Decals were cut from the original triangles, so their parts must not change.
 return decals||scene.motion?scene:{...scene,nodes:scene.nodes.map(node=>node.kind==='mesh'||node.detail||node.copies||scene.nodes.length>400?node:{...node,detail:'high'})}
}
function readMaterial(name,object,scene,unit,addImage,figure=false){
 const {finishes={},surfaces={}}=scene.presentation||{},style=finishes[name],settings=surfaces[name]||{},{material}=object,usual=physical[style]||{}
 const read=key=>settings[key]??usual[key],result={color:material.color.toArray(),metal:material.metalness,rough:material.roughness,glow:material.emissiveIntensity,
  coat:read('coat')??0,coatRough:.06,clear:read('clear')??0,ior:read('ior')??1.5,bump:settings.bump??1,image:-1,normal:-1,orm:-1,cut:-1,baked:false,mapped:false,
  double:Boolean(object.userData.vormoDoubleSided),closed:true,absorb:null,scatter:null}
 if(!result.clear&&!result.glow&&!figure){
  // Nothing is perfectly even: broad and fine variation of the shine, wear on the edges and dirt in the corners.
  const wide=new T.Box3().setFromObject(object).getSize(vec()),grain=Math.max(.004,Math.min(.5,Math.max(...wide.toArray())*.3))
  result.uneven=1/(grain*unit);if(settings.worn)Object.assign(result,{worn:settings.worn,wornColor:settings.wornColor?linear(settings.wornColor):null,bend:unit*Math.min(.012,Math.max(...wide.toArray())*.06)})
  if(settings.dirt)Object.assign(result,{dirt:settings.dirt,dirtColor:linear(settings.dirtColor||'#4a3c2c'),corner:unit*Math.min(.05,Math.max(...wide.toArray())*.1)})
 }
 if(result.clear||read('scatter'))result.closed=topology(object,{allowInnerShells:true}).watertight
 if(result.clear){
  const depth=(read('depth')??.02)*unit
  if(result.closed)result.absorb=result.color.map(c=>-Math.log(Math.min(.9999,Math.max(1e-4,c)))/depth)
 }
 if(result.clear>=1&&result.rough<=.05)result.thin=result.closed?wallOf(object)*unit:1
 if(read('scatter')&&result.closed)result.scatter=(usual.scatterColor||[1,1,1]).map(c=>read('scatter')*c*unit)
 if(!object.geometry.attributes.uv)return result
 if(hasMaps(settings)){
  const {color,normal,surface}=materialMaps(settings,scene.images)
  if(color){result.image=addImage(color,true);if(color.alpha&&settings.decal)result.cut=result.image}
  if(normal&&result.bump)result.normal=addImage(normal)
  if(surface)result.orm=addImage(surface)
  result.baked=Boolean(settings.pattern);result.mapped=true
 }else{
  const drawn=texture(style,settings)
  if(drawn){
   const {N,texels,slopes}=drawn
   if(!drawn.pictures){
    const color=Buffer.alloc(3*N*N),normal=Buffer.alloc(3*N*N),surface=Buffer.alloc(3*N*N,255)
    for(let i=0;i<N*N;i++){
     const t=texels[i],a=slopes[2*i],b=-slopes[2*i+1],s=127.5/Math.hypot(a,b,1)
     color.fill(Math.round(255*(t<=.0031308?12.92*t:1.055*t**(1/2.4)-.055)),3*i,3*i+3)
     normal[3*i]=Math.round(127.5+a*s);normal[3*i+1]=Math.round(127.5+b*s);normal[3*i+2]=Math.round(127.5+s)
     surface[3*i+1]=Math.round(255*(1-.28*t))
    }
    drawn.pictures=[color,normal,surface].map(rgb=>({width:N,height:N,rgb}))
   }
   ;[result.image,result.normal,result.orm]=drawn.pictures.map((picture,i)=>addImage(picture,i===0))
   if(!result.bump)result.normal=-1
   result.mapped=true
  }
 }
 return result
}
// Thickness of a pane, a helmet or a bottle, and 0 for solid glass such as a ball or a lens, which bends light too much.
function wallOf({geometry,matrixWorld}){
 const g=geometry.clone().applyMatrix4(matrixWorld),{position}=g.attributes,index=g.index,n=(index||position).count,a=vec(),b=vec(),c=vec(),q=vec();let volume=0,area=0
 for(let i=0;i<n;i+=3){const [u,v,w]=[0,1,2].map(k=>index?index.getX(i+k):i+k);a.fromBufferAttribute(position,u);b.fromBufferAttribute(position,v);c.fromBufferAttribute(position,w);q.crossVectors(b.clone().sub(a),c.clone().sub(a));area+=q.length()/2;volume+=a.dot(q)/6}
 g.computeBoundingBox();const thick=2*Math.abs(volume)/(area||1),wide=Math.max(...g.boundingBox.getSize(vec()).toArray());g.dispose();return thick<.06*wide?thick:0
}
// Copies of a picture at half, a quarter and so on of its size. Colors are averaged as light.
const kept=new WeakMap()
function halves(picture,color){
 if(kept.has(picture))return kept.get(picture)
 const list=[],encode=x=>Math.round(255*(x<=.0031308?12.92*x:1.055*x**(1/2.4)-.055)),table=Float32Array.from({length:256},(_,i)=>{const x=i/255;return color?x<=.04045?x/12.92:((x+.055)/1.055)**2.4:i})
 for(let {width,height,rgb}=picture;Math.min(width,height)>=8;){
  const w=width>>1,h=height>>1,out=new Uint8Array(w*h*3)
  for(let y=0;y<h;y++)for(let x=0;x<w;x++)for(let k=0;k<3;k++){const o=3*(2*y*width+2*x)+k,sum=(table[rgb[o]]+table[rgb[o+3]]+table[rgb[o+3*width]]+table[rgb[o+3*width+3]])/4;out[3*(y*w+x)+k]=color?encode(sum):Math.round(sum)}
  list.push({width:w,height:h,rgb:out});width=w;height=h;rgb=out
 }
 kept.set(picture,list);return list
}
// Triangles, materials and light of a compiled model, with the subject scaled to a radius of about one.
export function prepare(given,{angle='perspective',width,height,samples,camera,focus,pose,limit=20,maxDepth=10,salt=1}={}){
 const result=withSetting(given,viewedFrom(given.stage,{angle,camera}));if(result.subject&&!(given.stage.eye&&!camera))focus??=result.subject
 const scene=refined(result.scene),stage={...result.stage,...(camera?{camera}:{})},model=build(scene)
 let runtime
 try{
  if(pose){
   ensureRig(scene.motion?.clips.length,'This scene has no clips')
   runtime=animateModel(model,scene.motion);runtime.pose(pose.clip,pose.time);runtime.bakeSkinned()
  }
  dropHidden(model.root)
  const box=new T.Box3().setFromObject(model.root,true),middle=box.getCenter(vec())
  // Wide surroundings must not shrink the subject so far that light below the skin gets lost in rounding.
  let across=box.getSize(vec()).length();if(result.subject?.length){const own=new T.Box3();for(const id of result.subject){const object=model.objects.get(id);if(object)own.union(new T.Box3().setFromObject(object,true))}if(!own.isEmpty())across=Math.min(across,12*own.getSize(vec()).length())}
  const unit=2/Math.max(1e-9,across)
  const meshes=[],images=[],known=new Map(),materials=[],names=[]
  const addImage=(pixels,color)=>{
   if(!known.has(pixels)){
    known.set(pixels,images.length)
    images.push({width:pixels.width,height:pixels.height,rgb:shared(Uint8Array,pixels.rgb),smaller:pixels.alpha?null:halves(pixels,color).map(p=>({width:p.width,height:p.height,rgb:shared(Uint8Array,p.rgb)})),...(pixels.alpha?{alpha:shared(Uint8Array,pixels.alpha)}:{})})
   }
   return known.get(pixels)
  }
  // Meshes with copies are stored once, after the others.
  const clouds=[];model.root.traverse(object=>{if(object.isMesh&&!object.userData.vormoVolume)meshes.push(object);else if(object.userData.vormoVolume&&!object.userData.vormoVolume.skip)clouds.push(object)})
  meshes.sort((a,b)=>Boolean(a.isInstancedMesh)-Boolean(b.isInstancedMesh))
  let count=0
  for(const {geometry} of meshes)count+=(geometry.index||geometry.attributes.position).count/3
  const tri=new Float32Array(9*count),nor=new Float32Array(9*count),uv=new Float32Array(6*count),mat=new Uint16Array(count),p=vec(),normalMatrix=new T.Matrix3()
  let t=0
  const parts=[],pieces=[],small=new T.Box3(),extent=vec()
  for(const object of meshes){
   const from=t
   const {geometry,matrixWorld,name}=object,{position,normal,uv:at}=geometry.attributes,index=geometry.index,n=(index||position).count,id=materials.length
   materials.push(readMaterial(name,object,scene,unit,addImage,result.parts?.get(name)?.kind==='figure'));names.push(name);normalMatrix.getNormalMatrix(matrixWorld)
   if(object.isInstancedMesh)parts.push({object,from:t,to:t+n/3})
   else if(!object.userData.vormoDoubleSided&&!materials[id].clear)pieces.push({from,to:from+n/3,width:softness(Math.min(...small.setFromObject(object).getSize(extent).toArray()))*unit})
   // Every corner is moved into the scene once, and then handed to the triangles that meet there.
   const corners=position.count,moved=new Float32Array(3*corners),turned=new Float32Array(3*corners)
   for(let v=0;v<corners;v++){
    p.fromBufferAttribute(position,v);if(!object.isInstancedMesh)p.applyMatrix4(matrixWorld).sub(middle).multiplyScalar(unit);moved[3*v]=p.x;moved[3*v+1]=p.y;moved[3*v+2]=p.z
    p.fromBufferAttribute(normal,v).applyNormalMatrix(normalMatrix);turned[3*v]=p.x;turned[3*v+1]=p.y;turned[3*v+2]=p.z
   }
   const list=index?index.array:null
   for(let i=0;i<n;i+=3,t++){
    mat[t]=id
    for(let k=0;k<3;k++){
     const v=list?list[i+k]:i+k,q=9*t+3*k
     tri[q]=moved[3*v];tri[q+1]=moved[3*v+1];tri[q+2]=moved[3*v+2];nor[q]=turned[3*v];nor[q+1]=turned[3*v+1];nor[q+2]=turned[3*v+2]
     if(at){uv[6*t+2*k]=at.getX(v);uv[6*t+2*k+1]=at.getY(v)}
    }
   }
  }
  const tree=forest(tri,parts),sorted=(Type,source,size)=>{const out=shared(Type,new Type(source.length));tree.order.forEach((from,to)=>{for(let k=0;k<size;k++)out[size*to+k]=source[size*from+k]});return out}
  const edges=findEdges(tri,nor,pieces),sortedEdges=edges&&shared(Int32Array,new Int32Array(tree.order.length));if(edges)tree.order.forEach((from,to)=>{sortedEdges[to]=edges.edgeOf[from]})
  const data={edges:edges&&{of:sortedEdges,rows:shared(Float32Array,edges.rows)},copies:placeCopies(parts,tree.roots,middle,unit),tri:sorted(Float32Array,tri,9),nor:sorted(Float32Array,nor,9),uv:sorted(Float32Array,uv,6),mat:sorted(Uint16Array,mat,1),bounds:shared(Float32Array,tree.bounds),links:shared(Int32Array,tree.links),
   materials,textures:images,table:reflectionTable(),width,height,samples,limit,maxDepth,salt}
  data.volumes=clouds.map(object=>{
   const volume=readVolume(object.userData.vormoVolume,middle.toArray(),unit),box=new T.Box3().setFromObject(object)
   return {...volume,name:object.name,corners:[box.min,box.max].map(p=>p.clone().sub(middle).multiplyScalar(unit).toArray()),density:shared(Float32Array,volume.density),heat:volume.heat&&volume.glow?shared(Float32Array,volume.heat):null}
  })
  data.air=stage.sky?.air?stage.sky.air*unit:0
  Object.assign(data,lighting(stage,(box.min.y-middle.y)*unit,scene))
  data.emitters=findEmitters(data)
  // Where nothing is copied, or before the copies, rays use the wide tree.
  data.wide=process.env.VORMO_PLAIN_RAYS?null:buildWide({bounds:parts.length?tree.bounds.slice(0,6*tree.roots[0]):tree.bounds,links:parts.length?tree.links.slice(0,2*tree.roots[0]):tree.links},parts.length?data.tri.subarray(0,9*parts[0].from):data.tri,t=>{const material=materials[data.mat[t]];return material.cut>=0||Boolean(material.thin)})
  data.camera=aim(stage,angle,data,names,focus,{middle,unit,floor:data.floor?.y??-Infinity})
  // Where light spreads less than a pixel under the surface, the plain color looks the same and is much quicker.
  const pixel=2*data.camera.halfWidth*data.camera.focus/width;for(const material of materials)if(material.scatter&&Math.max(...material.scatter)*2<pixel)material.scatter=null
  return data
 }finally{runtime?.dispose();model.dispose()}
}
// One tree for everything that stands alone, and one for each mesh that is copied. They share their arrays.
function forest(tri,parts){
 const count=tri.length/9,alone=parts.length?parts[0].from:count,pieces=[[0,alone],...parts.map(({from,to})=>[from,to])],order=new Uint32Array(count),bounds=[],links=[],roots=[]
 let nodes=0
 for(const [from,to] of pieces){
  const tree=buildTree(tri.subarray(9*from,9*to))
  tree.order.forEach((k,i)=>{order[from+i]=from+k})
  for(let i=0;i<tree.links.length;i+=2)tree.links[i]+=tree.links[i+1]?from:nodes
  roots.push(nodes);nodes+=tree.links.length/2;bounds.push(tree.bounds);links.push(tree.links)
 }
 const join=(Type,list)=>{const out=new Type(list.reduce((sum,x)=>sum+x.length,0));let at=0;for(const x of list){out.set(x,at);at+=x.length}return out}
 return {order,bounds:join(Float32Array,bounds),links:join(Int32Array,links),roots:roots.slice(1)}
}
function placeCopies(parts,roots,middle,unit){
 if(!parts.length)return null
 const count=parts.reduce((sum,{object})=>sum+object.count,0),boxes=new Float32Array(9*count),matrices=new Float32Array(12*count),inverse=new Float32Array(12*count),own=new Int32Array(count),matrix=new T.Matrix4(),world=new T.Matrix4().makeScale(unit,unit,unit).multiply(new T.Matrix4().makeTranslation(-middle.x,-middle.y,-middle.z)),p=vec()
 let i=0
 parts.forEach(({object},part)=>{
  object.geometry.computeBoundingBox()
  const {min,max}=object.geometry.boundingBox
  for(let k=0;k<object.count;k++,i++){
   object.getMatrixAt(k,matrix);matrix.premultiply(world);own[i]=roots[part]
   const write=(out,{elements:e})=>{for(let r=0;r<3;r++)for(let c=0;c<4;c++)out[12*i+4*r+c]=e[4*c+r]}
   write(matrices,matrix)
   const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity]
   for(let q=0;q<8;q++){p.set(q&1?min.x:max.x,q&2?min.y:max.y,q&4?min.z:max.z).applyMatrix4(matrix);p.toArray().forEach((x,d)=>{lo[d]=Math.min(lo[d],x);hi[d]=Math.max(hi[d],x)})}
   boxes.set([...lo,...hi,...lo],9*i);write(inverse,matrix.invert())
  }
 })
 const tree=buildTree(boxes),sorted=(Type,source,size)=>{const out=shared(Type,new Type(source.length));tree.order.forEach((from,to)=>{for(let k=0;k<size;k++)out[size*to+k]=source[size*from+k]});return out}
 return {bounds:shared(Float32Array,tree.bounds),links:shared(Int32Array,tree.links),roots:sorted(Int32Array,own,1),matrices:sorted(Float32Array,matrices,12),inverse:sorted(Float32Array,inverse,12),alone:parts[0].from}
}
function findEmitters({tri,mat,materials,copies}){
 // A scene of smoke alone has no triangles.
 if(!materials.length)return null
 const list=[],sums=[0]
 for(let t=0;t<(copies?copies.alone:mat.length);t++){
  const {glow,color,mapped}=materials[mat[t]]
  if(!(glow>0)||mapped)continue
  const o=9*t,a=[3,4,5].map(k=>tri[o+k]-tri[o+k-3]),b=[6,7,8].map(k=>tri[o+k]-tri[o+k-6]),area=Math.hypot(a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0])/2
  const weight=area*glow*(.2126*color[0]+.7152*color[1]+.0722*color[2])
  if(weight>0){list.push(t);sums.push(sums.at(-1)+weight)}
 }
 return list.length?{list:shared(Uint32Array,list),sums:shared(Float64Array,sums),total:sums.at(-1)}:null
}
const direction=(azimuth,elevation)=>{const [a,b]=[azimuth,elevation].map(x=>x*Math.PI/180);return [Math.sin(a)*Math.cos(b),Math.sin(b),Math.cos(a)*Math.cos(b)]}
// A lamp far away that fills a cone. Its strength is the light that arrives on a surface facing it.
function lamp(from,spread,color,power,visible=false){
 const dir=vec(...from).normalize(),angle=Math.atan(spread),cos=Math.cos(angle),side=vec().crossVectors(Math.abs(dir.y)>.99?vec(1,0,0):vec(0,1,0),dir).normalize(),top=vec().crossVectors(dir,side)
 const radiance=color.map(c=>c*power/(Math.PI*Math.sin(angle)**2))
 return {dir:dir.toArray(),side:side.toArray(),top:top.toArray(),cos,radiance,visible,density:1/(2*Math.PI*(1-cos)),weight:power*(.2126*color[0]+.7152*color[1]+.0722*color[2])}
}
function lighting(stage,floorY,scene){
 const lights=[]
 let picture,turn=0,backdrop=null,planet=null
 if(stage.environment){
  const {image,power=1}=stage.environment
  turn=(stage.environment.turn||0)*Math.PI/180
  picture=decodeHDR(Buffer.from(scene.images[image],'base64'))
  if(power!==1)picture={...picture,rgb:picture.rgb.map(x=>x*power)}
 }else if(stage.sky){
  const sun=direction(...stage.sky.sun)
  picture=makeSky(sun,stage.sky.haze,{misty:stage.floor===false,clouds:stage.sky.clouds||0,...(stage.sky.clouds?{width:1536,height:768}:{})})
  if(picture.sun.some(c=>c>0))lights.push(lamp(sun,.0047*Math.max(1,stage.sky.haze/2.5),picture.sun,1,true))
 }else if(stage.orbit){
  const key=stage.lights.key,sun=vec(...key.from).normalize().toArray();planet={sun,light:linear(key.color).map(c=>c*key.power*.75)};picture=planetSky(planet)
  for(const light of Object.values(stage.lights))if(light.power>0)lights.push(lamp(light.from,light.size,linear(light.color),light.power*.75))
 }else{
  // The floor and bounced light brighten a real studio, so the lamps are set lower than in the fast preview.
  picture=makeStudio(stage.ambient*.75)
  for(const light of Object.values(stage.lights))if(light.power>0)lights.push(lamp(light.from,light.size,linear(light.color),light.power*.75))
 }
 const {rows,columns,total}=makeDistribution(picture),env={width:picture.width,height:picture.height,rgb:shared(Float32Array,picture.rgb),rows:shared(Float32Array,rows),columns:shared(Float32Array,columns),total,turn}
 const ground=linear(stage.ground)
 if(!stage.environment&&!stage.sky&&!planet){
  // The far wall gets the brightness of an open floor, so that both meet without a line.
  let up=0
  for(let j=0;j<env.height/2;j++)for(let i=0;i<env.width;i++){const a=(j+.5)/env.height*Math.PI;up+=env.rgb[3*(j*env.width+i)]*Math.cos(a)*Math.sin(a)*2*Math.PI*Math.PI/(env.width*env.height)}
  const level=[0,1,2].map(c=>up+lights.reduce((sum,light)=>sum+Math.max(0,light.dir[1])*light.radiance[c]*Math.PI*(1-light.cos**2),0))
  backdrop=ground.map((c,k)=>c*level[k]/Math.PI*.97)
 }
 const material={color:ground,metal:0,rough:.7,glow:0,coat:0,coatRough:.06,clear:0,ior:1.5,image:-1,normal:-1,orm:-1,cut:-1,scatter:null,absorb:null,closed:true}
 return {lights,env,backdrop,planet,floor:stage.floor===false?null:{y:floorY-1e-4,x:0,z:0,inner:2.2,outer:7,material}}
}
// Place a camera so that the wanted triangles fill the frame.
function aim(stage,angle,{tri,mat,width,height,copies,volumes},names,focus,{middle,unit,floor}){
 const views={front:[0,0,1],side:[1,0,0],top:[0,1,0]},eye=stage.eye&&!views[angle]&&!focus?stage.eye.map(p=>vec(...p).sub(middle).multiplyScalar(unit)):null
 const back=eye?eye[0].clone().sub(eye[1]).normalize():vec(...(views[angle]||direction(...stage.camera))).normalize()
 const right=(Math.abs(back.y)>.99999?vec(1,0,0):vec().crossVectors(vec(0,1,0),back)).normalize(),up=vec().crossVectors(back,right)
 const lens=stage.lens||85,halfWidth=18/lens,halfHeight=halfWidth*height/width,mx=halfWidth*.78/(stage.room||1),my=halfHeight*.8/(stage.room||1)
 const wanted=focus?new Set(focus.map(id=>names.indexOf(id))):null,points=[]
 const alone=copies?copies.alone:tri.length>=9?mat.length:0,step=Math.max(1,Math.floor(alone/200000))
 if(copies&&!wanted)for(let i=0;i<copies.links.length;i+=2)if(copies.links[i+1])for(let k=0;k<8;k++){const b=copies.bounds,p=vec(b[3*i+(k&1?0:3)],b[3*i+(k&2?1:4)],b[3*i+(k&4?2:5)]);points.push([p.dot(right),p.dot(up),p.dot(back)])}
 for(let t=0;t<alone;t+=step)if(!wanted||wanted.has(mat[t]))for(let k=0;k<3;k++){const p=vec().fromArray(tri,9*t+3*k);points.push([p.dot(right),p.dot(up),p.dot(back)])}
 for(const {name,corners} of volumes)if(!focus||focus.includes(name))for(let k=0;k<8;k++){const p=vec(corners[k&1][0],corners[k>>1&1][1],corners[k>>2][2]);points.push([p.dot(right),p.dot(up),p.dot(back)])}
 // Each side of the frame gives a plane that all points must stay behind.
 let x=0,y=0,z=1
 const reach=(axis,slope)=>{let high=-Infinity,low=-Infinity;for(const p of points){const a=p[axis]/slope+p[2],b=-p[axis]/slope+p[2];if(a>high)high=a;if(b>low)low=b}return {distance:(high+low)/2,center:(high-low)/2*slope}}
 if(points.length){
  const h=reach(0,mx),v=reach(1,my);z=Math.max(h.distance,v.distance);x=h.center;y=v.center
 }
 let origin=vec().addScaledVector(right,x).addScaledVector(up,y).addScaledVector(back,z)
 if(origin.y<floor+.02)origin.y=floor+.02
 if(eye){origin=eye[0];z=origin.dot(back)}
 let target=eye?eye[1].dot(back):points.length?points.reduce((sum,p)=>sum+p[2],0)/points.length:0
 if(stage.sharpFront&&!stage.focusOn){
  // The nearest part of the model in the middle of the picture.
  const near=[],own=names.map(name=>!name.startsWith('setting0_'));for(let t=0;t<alone;t+=step)if(own[mat[t]]&&(!wanted||wanted.has(mat[t]))){const p=vec().fromArray(tri,9*t),far=origin.clone().sub(p),d=far.dot(back);if(d>0&&Math.abs(far.dot(right))<d*halfWidth*.45&&Math.abs(far.dot(up))<d*halfHeight*.5)near.push(d)}
  if(near.length){near.sort((a,b)=>a-b);target=z-near[Math.floor(near.length*.12)]}
 }
 if(stage.focusOn){
  const id=names.indexOf(stage.focusOn);let nearest=-Infinity
  for(let t=0;t<mat.length;t++)if(mat[t]===id)for(let k=0;k<3;k++)nearest=Math.max(nearest,vec().fromArray(tri,9*t+3*k).dot(back))
  if(nearest>-Infinity)target=nearest
 }
 // Distances are told from the middle of what is framed, not from that of the surroundings.
 const heart=focus&&points.length?points.reduce(([a,b],p)=>[Math.min(a,p[2]),Math.max(b,p[2])],[Infinity,-Infinity]).reduce((a,b)=>a+b)/2:0
 // The opening of a real lens in the size of the scene.
 return {origin:origin.toArray(),right:right.toArray(),up:up.toArray(),back:back.toArray(),halfWidth,halfHeight,lens:stage.aperture?lens/1000/stage.aperture/2*unit:0,focus:Math.max(.05,z-target),
  report:{lensMm:lens,distanceM:(z-heart)/unit,...(stage.aperture?{aperture:stage.aperture,focusM:(z-target)/unit}:{})}}
}

const pictures=(width,height)=>{const n=width*height,make=k=>new Float32Array(new SharedArrayBuffer(n*k*4)),count=()=>new Uint16Array(new SharedArrayBuffer(n*2));return {color:make(3),albedo:make(3),normal:make(3),mean:make(1),square:make(1),taken:count(),plan:count(),next:new Int32Array(new SharedArrayBuffer(8))}}
function work(scene,out,tracer=makeTracer(scene)){
 const rows=2
 for(;;){
  const y=Atomics.add(out.next,0,rows)
  if(y>=scene.height)return tracer
  Atomics.add(out.next,1,renderRows(scene,tracer,y,Math.min(scene.height,y+rows),out))
 }
}
if(!isMainThread&&workerData?.vormoPhoto){let tracer;parentPort.on('message',()=>{tracer=work(workerData.scene,workerData.out,tracer);parentPort.postMessage('done')})}
const firstSamples=16
// After a few samples everywhere, the rest go where the picture is still noisy: a wall needs few, a glass many.
function planSamples({mean,square,taken,plan},{width,height,samples},{error,exposure=1}){
 const n=width*height,own=new Float32Array(n);for(let i=0;i<n;i++)own[i]=square[i]/Math.max(1,taken[i]-1)
 // A few samples can miss a rare bright path, so the neighbors have a say.
 const wide=new Float32Array(n),line=new Float32Array(n),reach=3
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){let sum=0,k=0;for(let u=Math.max(0,x-reach);u<=Math.min(width-1,x+reach);u++){sum+=own[y*width+u];k++}line[y*width+x]=sum/k}
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){let sum=0,k=0;for(let v=Math.max(0,y-reach);v<=Math.min(height-1,y+reach);v++){sum+=line[v*width+x];k++}wide[y*width+x]=sum/k}
 let total=0
 for(let i=0;i<n;i++){
  // The eye sees grain best in the shadows, so they count more than their brightness.
  const allowed=error*(mean[i]+.055/exposure),want=Math.max(own[i],wide[i])/(allowed*allowed);plan[i]=Math.min(samples,Math.max(taken[i],Math.ceil(want)));total+=plan[i]-taken[i]}
 return total
}
// `error` is the wanted noise of a pixel before the filter, as a share of its brightness. Without it every pixel gets all samples.
export async function traceScene(scene,threads=Math.max(1,Math.min(16,(os.availableParallelism?.()||os.cpus().length)-1)),{error=0,exposure=1,progress}={}){
 const out=pictures(scene.width,scene.height),pixels=scene.width*scene.height,adaptive=error>0&&scene.samples>firstSamples,alone=threads<=1||pixels*scene.samples<200000
 let tracer,workers=[]
 const round=async()=>{
  Atomics.store(out.next,0,0)
  if(alone){tracer=work(scene,out,tracer);return}
  await Promise.all(workers.map(worker=>new Promise((resolve,reject)=>{
   worker.removeAllListeners();worker.once('message',resolve);worker.once('error',reject);worker.once('exit',code=>reject(Error('A render thread stopped with code '+code)));worker.postMessage('go')
  })))
 }
 if(!alone)workers=Array.from({length:threads},()=>new Worker(__filename,{workerData:{vormoPhoto:true,scene,out}}))
 const start=performance.now(),state={total:0,known:!adaptive},timer=progress&&!alone?setInterval(()=>progress({done:Atomics.load(out.next,1),...state,seconds:(performance.now()-start)/1000}),1000):null
 try{
  out.plan.fill(adaptive?firstSamples:scene.samples);state.total=pixels*(adaptive?firstSamples:scene.samples);await round()
  if(adaptive){state.total+=planSamples(out,scene,{error,exposure});state.known=true;await round()}
 }finally{clearInterval(timer);progress?.({finished:true});for(const worker of workers){worker.removeAllListeners();worker.terminate()}}
 // The remaining noise of each pixel, for the filter.
 out.spread=new Float32Array(pixels);let sum=0
 for(let i=0;i<pixels;i++){const n=out.taken[i];sum+=n;out.spread[i]=n>1?out.square[i]/(n-1)/n:0}
 out.average=sum/pixels
 return out
}
export async function photo(result,angle='perspective',quality='standard',{camera,focus,samples,size,progress}={},pose=null){
 const start=performance.now(),[w,h,usual]=photoLevels[quality],[width,height]=size||[w,h]
 const scene=prepare(result,{angle,width,height,samples:samples||usual,camera,focus,pose}),exposure=2**result.stage.exposure,out=await traceScene(scene,undefined,{error:(photoErrors[quality]||.05)*Math.sqrt(usual/(samples||usual)),exposure,progress}),clean=denoise(out,width,height)
 const bytes=Buffer.alloc(width*height*3)
 let sum=0,dark=0,hot=0
 for(let i=0;i<width*height;i++){
  for(let c=0;c<3;c++)bytes[3*i+c]=Math.max(0,Math.min(255,Math.round(255*film(clean[3*i+c]*exposure)+((Math.imul(i*3+c^1234567,1597334677)>>>0)/4294967296-.5)*.9)))
  const l=(bytes[3*i]*.2126+bytes[3*i+1]*.7152+bytes[3*i+2]*.0722)/255
  sum+=l;if(l<.03)dark++;if(l>.985)hot++
 }
 const n=width*height,round=x=>Math.round(x*1000)/1000,suggestions=[]
 if(hot/n>.08)suggestions.push('More than 8% of the picture is white. Try exposure '+(result.stage.exposure-1)+'.')
 else if(sum/n<.12)suggestions.push('The picture is dark. Try exposure '+(result.stage.exposure+1)+'.')
 return {png:png(width,height,bytes),metrics:{mode:'photo',resolution:[width,height],samples:scene.samples,averageSamples:Math.round(out.average),triangles:scene.mat.length,camera:scene.camera.report,meanLuma:round(sum/n),darkFraction:round(dark/n),whiteFraction:round(hot/n),seconds:round((performance.now()-start)/1000),...(pose?{pose}:{}),suggestions}}
}
