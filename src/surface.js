import {hash,noise,png} from './pixels.js'
import {physical} from './looks.js'
import {encoded,hasMaps,materialMaps} from './maps.js'
const clamp=x=>Math.max(0,Math.min(1,x))
const uint=x=>{const b=Buffer.alloc(4);b.writeUInt32LE(x);return b}
const tiles=new Map(),pi=Math.PI
const textured=new Set(['walnut','oak','brushed','woven','concrete','rubber'])
export function textureKey(style,settings={}){
 return textured.has(style)||settings.scratches?'tex:'+String(style)+':'+(settings.texture||512)+':'+(settings.scratches||0):null
}
export function texture(style,settings={}){
 const id=textureKey(style,settings)
 if(!id)return null
 if(tiles.has(id))return tiles.get(id)
 const N=settings.texture||512
 const texels=new Float32Array(N*N),slopes=new Float32Array(N*N*2),wood=style==='walnut'||style==='oak'
 for(let j=0;j<N;j++)for(let i=0;i<N;i++){
  const u=i/N,v=j/N,t=hash(i,j)
  let k=1
  if(wood){
   let warp=u+.043*noise(u,v,5,2)+.009*noise(u,v,16,4)+.0014*noise(u,v,100,9)
   const rings=Math.sin(2*pi*warp*37+noise(warp,v,25,3)*7)
   const vein=noise(warp,v,92,7),fiber=noise(warp,v,205,16)
   k=.39+.36*noise(warp,v,19,2)+.2*vein+.098*fiber+.071*t-.145*Math.pow(Math.max(0,rings),5)
   if(style==='oak')k=.41+.59*k
  }else if(style==='brushed')k=.65+.129*t+.22*noise(u,v,6,426)
  else if(style==='rubber')k=.78+.22*t
  else if(style==='woven'){
   const a=u*76,b=v*76,p=(Math.floor(a)+Math.floor(b))%2
   k=.39+.43*(p?Math.sin(pi*(a%1)):Math.sin(pi*(b%1)))+.18*t
  }else if(style==='concrete')k=.42+.25*noise(u,v,5,5)+.16*noise(u,v,18,18)+.12*noise(u,v,74,74)+.09*t-(t<.023?.28:0)
  if(settings.scratches){
   const line=v*123+u*3,band=Math.floor(line),across=Math.abs(line-band-.5)
   const start=hash(band,33),along=(u+start)%1,length=.09+.45*hash(band,7)
   const taper=clamp(Math.min(along,length-along)*30)
   const mark=clamp(1-across*11)*taper
   k*=1-mark*.65*settings.scratches
  }
  texels[j*N+i]=clamp(k)
 }
 const factor=({walnut:.21,oak:.21,brushed:.15,woven:.29,concrete:.37,rubber:.17})[style]??.2
 for(let y=0;y<N;y++)for(let x=0;x<N;x++){
  const k=y*N+x
  slopes[2*k]=(texels[y*N+((x+N-1)%N)]-texels[y*N+((x+1)%N)])*factor
  slopes[2*k+1]=(texels[((y+N-1)%N)*N+x]-texels[((y+1)%N)*N+x])*factor
 }
 const entry={texels,slopes,N}
 if(tiles.size>=24)tiles.delete(tiles.keys().next().value)
 tiles.set(id,entry);return entry
}
function texturePNG(tile,channel){
 const N=tile.N
 const rgb=Buffer.alloc(N*N*3)
 for(let i=0;i<N*N;i++){
  let k=i*3,t=tile.texels[i]
  if(channel==='color')rgb[k]=rgb[k+1]=rgb[k+2]=Math.round(255*Math.pow(t,1/2.2))
  else if(channel==='roughness'){rgb[k]=rgb[k+2]=255;rgb[k+1]=Math.round(255*(1-.28*t))}
  else{
   let dx=tile.slopes[2*i],dy=tile.slopes[2*i+1],s=127.5/Math.hypot(dx,dy,1)
   rgb[k]=Math.round(127.5+dx*s);rgb[k+1]=Math.round(127.5+dy*s);rgb[k+2]=Math.round(127.5+s)
  }
 }
 return png(N,N,rgb)
}
// Half of the smallest side is a fair guess for how far light travels through a part.
function thicknessOf(json,primitive){
 const {min,max}=json.accessors[primitive.attributes.POSITION]
 return min&&max?Math.min(...max.map((x,k)=>x-min[k]))/2:.01
}
const pad=(b,fill=0)=>Buffer.concat([b,Buffer.alloc((4-b.length%4)%4,fill)])
// Append standard material maps, leaving original vertex buffers and transforms intact.
export function finishGLB(raw,scene,rig,withLights=false){
 if(!scene.presentation&&!withLights)return Buffer.from(raw)
 const bytes=Buffer.from(raw),end=bytes.readUInt32LE(12)+20
 const json=JSON.parse(bytes.toString('utf8',20,end))
 const bin=[pad(bytes.subarray(end+8))]
 let len=bin[0].length
 const tags=scene.presentation?.finishes||{},settings=scene.presentation?.surfaces||{},images=new Map(),mats=new Map()
 const anisoExtension='KHR_materials_anisotropy'
 let usesAnisotropy=false
 const used=new Set()
 function mapFor(style,p,kind){
  const id=textureKey(style,p)+'-'+kind
  if(!images.has(id)){
   const data=texturePNG(texture(style,p),kind)
   const bufferView=json.bufferViews.push({buffer:0,byteLength:data.length,byteOffset:len})-1
   const source=(json.images??=[]).push({name:id,bufferView,mimeType:'image/png'})-1
   bin.push(pad(data));len+=bin.at(-1).length
   const index=(json.textures??=[]).push({source})-1
   images.set(id,index)
  }
  return {index:images.get(id)}
 }
 // An image of the material, shared by every part that uses the same pixels.
 function picture(pixels,name){
  if(!images.has(pixels)){
   const {data,mimeType}=encoded(pixels),bufferView=json.bufferViews.push({buffer:0,byteLength:data.length,byteOffset:len})-1
   const source=(json.images??=[]).push({name,bufferView,mimeType})-1
   bin.push(pad(data));len+=bin.at(-1).length
   images.set(pixels,(json.textures??=[]).push({source})-1)
  }
  return {index:images.get(pixels)}
 }
 const variants=new Map()
 for(const n of json.nodes){
  if(n.mesh===undefined)continue
  const style=tags[n.name],properties=settings[n.name]
  if(!style&&!properties)continue
  const pbr=properties||{}
  const variant=JSON.stringify([style,pbr])
  const k=n.mesh+':'+variant
  if(variants.has(k)){n.mesh=variants.get(k);continue}
  const mesh=structuredClone(json.meshes[n.mesh])
  for(const p of mesh.primitives){
   const id=p.material+':'+variant
   if(!mats.has(id)){
    const m=structuredClone(json.materials[p.material])
    if(style)m.name=style
    if(pbr.haze){const body=m.pbrMetallicRoughness;m.alphaMode='BLEND';m.doubleSided=true;body.baseColorFactor=[...(body.baseColorFactor||[1,1,1,1]).slice(0,3),pbr.haze]}
    if(textureKey(style,pbr)&&p.attributes.TEXCOORD_0!==undefined){
     m.pbrMetallicRoughness.baseColorTexture=mapFor(style,pbr,'color')
     m.pbrMetallicRoughness.metallicRoughnessTexture=mapFor(style,pbr,'roughness')
     if(pbr.bump!==0)m.normalTexture={...mapFor(style,pbr,'normal'),scale:pbr.bump??1}
    }
    if(hasMaps(pbr)&&p.attributes.TEXCOORD_0!==undefined){
     const maps=materialMaps(pbr,scene.images),name=pbr.image||pbr.pattern?.style||'maps',body=m.pbrMetallicRoughness
     m.name=name
     if(maps.color)body.baseColorTexture=picture(maps.color,name)
     if(maps.surface)body.metallicRoughnessTexture=picture(maps.surface,name+' surface')
     if(maps.normal&&pbr.bump!==0)m.normalTexture={...picture(maps.normal,name+' normal'),scale:pbr.bump??1}
     // Patterns already contain their colors and roughness.
     if(pbr.pattern){body.baseColorFactor=[1,1,1,1];body.roughnessFactor=1}
     if(pbr.decal&&maps.color?.alpha)m.alphaMode='BLEND'
    }
    const anisotropy=pbr.anisotropy??(style==='brushed'?.6:0)
    if(anisotropy>0&&p.attributes.TEXCOORD_0!==undefined){
     usesAnisotropy=true
     m.extensions={...m.extensions,[anisoExtension]:{anisotropyStrength:anisotropy,anisotropyRotation:(pbr.grain_angle||0)*Math.PI/180}}
    }
    const optics={...physical[style],...pbr},extend=(name,value)=>{used.add(name);m.extensions={...m.extensions,[name]:value}}
    // Most programs hide one clear thing behind another. A colored drink in a glass is therefore written as solid color.
    const color=m.pbrMetallicRoughness.baseColorFactor||[1,1,1],drink=pbr.liquid&&Math.max(...color.slice(0,3))-Math.min(...color.slice(0,3))>.25
    if(drink)m.pbrMetallicRoughness.roughnessFactor=.08
    else if(optics.clear>0){
     extend('KHR_materials_transmission',{transmissionFactor:optics.clear})
     extend('KHR_materials_ior',{ior:optics.ior??1.5})
     const tint=m.pbrMetallicRoughness.baseColorFactor||[1,1,1,1]
     // Color comes from the thickness of the glass, so the surface itself stays clear.
     if(!m.doubleSided){extend('KHR_materials_volume',{thicknessFactor:thicknessOf(json,p),attenuationDistance:optics.depth??.02,attenuationColor:tint.slice(0,3)});m.pbrMetallicRoughness.baseColorFactor=[1,1,1,1]}
    }else if(optics.ior&&optics.ior!==1.5)extend('KHR_materials_ior',{ior:optics.ior})
    if(optics.coat>0)extend('KHR_materials_clearcoat',{clearcoatFactor:optics.coat,clearcoatRoughnessFactor:.06})
    mats.set(id,json.materials.push(m)-1)
   }
   p.material=mats.get(id)
  }
  n.mesh=json.meshes.push(mesh)-1;variants.set(k,n.mesh)
 }
 // Remove unreferenced meshes and materials after splitting shared primitives.
 function compact(key,objects,property){
  const lookup=new Map(),out=[]
  for(const o of objects)if(o[property]!==undefined){
   let i=o[property];if(!lookup.has(i)){lookup.set(i,out.length);out.push(json[key][i])}
   o[property]=lookup.get(i)
  }
  json[key]=out
 }
 compact('meshes',json.nodes,'mesh')
 compact('materials',json.meshes.flatMap(m=>m.primitives),'material')
 if(usesAnisotropy)(json.extensionsUsed??=[]).push(anisoExtension)
 for(const name of used)if(json.materials.some(m=>m.extensions?.[name]))(json.extensionsUsed??=[]).push(name)
 const s=json.scenes[json.scene||0]
 s.extras={...s.extras,vormo:rig}
 if(withLights){
  const ext='KHR_lights_punctual',lights=[]
  for(const [name,l] of Object.entries(rig.lights)){
   if(l.power===0)continue
   const length=Math.hypot(...l.from),[x,y,z]=l.from.map(v=>v/length)
   const q=Math.sqrt(Math.max(0,2*(z+1)))
   const rotation=q<1e-6?[0,1,0,0]:[-y/q,x/q,0,q/2]
   const color=l.color.slice(1).match(/../g).map(s=>Math.pow(parseInt(s,16)/255,2.2))
   let light=lights.push({name,type:'directional',intensity:l.power,color})-1
   s.nodes.push(json.nodes.push({name:'Vormo '+name,rotation,extensions:{[ext]:{light}}})-1)
  }
  if(lights.length){(json.extensionsUsed??=[]).push(ext);(json.extensions??={})[ext]={lights}}
 }
 json.buffers[0].byteLength=len
 const header=pad(Buffer.from(JSON.stringify(json)),32)
 return Buffer.concat([bytes.subarray(0,8),uint(28+header.length+len),uint(header.length),Buffer.from('JSON'),header,uint(len),Buffer.from([66,73,78,0]),...bin])
}

