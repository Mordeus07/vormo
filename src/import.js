// Meshes from files of other programs: GLB, STL and OBJ. Each material becomes one mesh in metres.
import {Matrix4,Quaternion,Vector3} from 'three'

export class ImportError extends Error{constructor(message,hint){super(message);this.hint=hint}}
const kinds={5120:Int8Array,5121:Uint8Array,5122:Int16Array,5123:Uint16Array,5125:Uint32Array,5126:Float32Array},counts={SCALAR:1,VEC2:2,VEC3:3,VEC4:4,MAT4:16},largest={5120:127,5121:255,5122:32767,5123:65535,5125:4294967295}
const hex=list=>'#'+list.slice(0,3).map(x=>{const s=x<=.0031308?12.92*x:1.055*x**(1/2.4)-.055;return Math.max(0,Math.min(255,Math.round(s*255))).toString(16).padStart(2,'0')}).join('')

function readGLB(data){
 const view=new DataView(data.buffer,data.byteOffset,data.byteLength);if(data.length<20||view.getUint32(0,true)!==0x46546c67||view.getUint32(4,true)!==2)throw new ImportError('This is not a GLB file of version 2','Export the model again as glTF binary (.glb).')
 if(view.getUint32(8,true)>data.length)throw new ImportError('The GLB is cut off','Export or download it again.')
 let json=null,bin=null;for(let at=12;at+8<=data.length;){const size=view.getUint32(at,true),type=view.getUint32(at+4,true),body=data.subarray(at+8,at+8+size);if(type===0x4e4f534a)json=JSON.parse(Buffer.from(body).toString('utf8'));else if(type===0x004e4942)bin=body;at+=8+size+(size%4?4-size%4:0)}
 if(!json||!Array.isArray(json.meshes))throw new ImportError('The GLB holds no mesh','Export the visible objects as one GLB.')
 const packed=(json.extensionsRequired||[]).find(name=>/draco|meshopt|quantization/i.test(name)&&!/quantization/i.test(name));if(packed)throw new ImportError('The GLB is compressed with '+packed,'Export it without mesh compression.')
 const bytes=index=>{const b=json.bufferViews[index];if((b.buffer||0)!==0||!bin||json.buffers?.[0]?.uri)throw new ImportError('The GLB points to other files','Export everything into one .glb file.');return {start:bin.byteOffset+(b.byteOffset||0),length:b.byteLength,stride:b.byteStride}}
 const read=index=>{
  const a=json.accessors[index],n=counts[a.type],Kind=kinds[a.componentType],size=Kind.BYTES_PER_ELEMENT,out=new Float64Array(a.count*n)
  const fill=(part,count,places)=>{const {start,stride}=bytes(part.bufferView),step=stride||size*n,from=start+(part.byteOffset||0),d=new DataView(bin.buffer),get={5120:'getInt8',5121:'getUint8',5122:'getInt16',5123:'getUint16',5125:'getUint32',5126:'getFloat32'}[a.componentType];if(from+(count-1)*step+size*n>bin.byteOffset+bin.length)throw new ImportError('The GLB is cut off','Export or download it again.');for(let i=0;i<count;i++)for(let k=0;k<n;k++){const v=d[get](from+i*step+k*size,true);out[(places?places[i]:i)*n+k]=a.normalized?Math.max(-1,v/largest[a.componentType]):v}}
  if(a.bufferView!==undefined)fill(a,a.count,null)
  if(a.sparse){const {count,indices,values}=a.sparse,{start}=bytes(indices.bufferView),d=new DataView(bin.buffer),wide=kinds[indices.componentType].BYTES_PER_ELEMENT,places=Array.from({length:count},(_,i)=>{const at=start+(indices.byteOffset||0)+i*wide;return wide===1?d.getUint8(at):wide===2?d.getUint16(at,true):d.getUint32(at,true)});fill(values,count,places)}
  return out
 }
 const groups=new Map(),image=info=>{
  if(!info)return null;const texture=json.textures?.[info.index],picture=json.images?.[texture?.source];if(picture?.bufferView===undefined||!/png|jpe?g/.test(picture.mimeType||''))return null;const {start,length}=bytes(picture.bufferView);return {data:Buffer.from(bin.buffer.slice(start,start+length)),move:info.extensions?.KHR_texture_transform||null}
 }
 const look=index=>{
  const m=json.materials?.[index]||{},p=m.pbrMetallicRoughness||{},e=m.extensions||{},gloss=e.KHR_materials_pbrSpecularGlossiness,base=gloss?.diffuseFactor||p.baseColorFactor||[1,1,1,1],light=(m.emissiveFactor||[0,0,0]).map(x=>x*(e.KHR_materials_emissive_strength?.emissiveStrength??1)),glow=Math.max(...light)
  return {name:m.name||'',color:glow>.05&&!m.emissiveTexture?hex(light.map(x=>x/glow)):hex(base),metal:gloss?0:p.metallicFactor??1,rough:gloss?1-(gloss.glossinessFactor??1):p.roughnessFactor??1,glow:glow>.05&&!m.emissiveTexture?Math.min(10,glow):0,double:Boolean(m.doubleSided),clear:(e.KHR_materials_transmission?.transmissionFactor||0)>.5||m.alphaMode==='BLEND'&&base[3]<.6,image:image(gloss?.diffuseTexture||p.baseColorTexture),relief:image(m.normalTexture),surface:gloss?null:image(p.metallicRoughnessTexture)}
 }
 const add=(index,matrix)=>{
  const mesh=json.meshes[index],flip=matrix.determinant()<0,spin=matrix.clone().invert().transpose()
  for(const part of mesh.primitives){
   if((part.mode??4)<4||part.attributes.POSITION===undefined)continue
   const key=part.material??-1;if(!groups.has(key))groups.set(key,{...look(key),position:[],normal:[],uv:[],index:[],bare:false});const g=groups.get(key),p=read(part.attributes.POSITION),n=part.attributes.NORMAL===undefined?null:read(part.attributes.NORMAL),uv=part.attributes.TEXCOORD_0===undefined?null:read(part.attributes.TEXCOORD_0),first=g.position.length/3,v=new Vector3(),move=g.image?.move
   if(!n)g.bare=true
   for(let i=0;i<p.length;i+=3){
    v.set(p[i],p[i+1],p[i+2]).applyMatrix4(matrix);g.position.push(v.x,v.y,v.z);if(n){v.set(n[i],n[i+1],n[i+2]).transformDirection(spin);g.normal.push(v.x,v.y,v.z)}else g.normal.push(0,0,0)
    let a=uv?uv[i/3*2]:0,b=uv?uv[i/3*2+1]:0;if(move){const [sx,sy]=move.scale||[1,1],[ox,oy]=move.offset||[0,0],r=move.rotation||0,c=Math.cos(r),s=Math.sin(r);a*=sx;b*=sy;[a,b]=[c*a+s*b+ox,-s*a+c*b+oy]}g.uv.push(a,b)
   }
   const list=part.indices===undefined?Array.from({length:p.length/3},(_,i)=>i):Array.from(read(part.indices)),mode=part.mode??4,face=(a,b,c)=>{if(a!==b&&b!==c&&a!==c)g.index.push(first+a,first+(flip?c:b),first+(flip?b:c))}
   if(mode===4)for(let i=0;i+2<list.length;i+=3)face(list[i],list[i+1],list[i+2]);else if(mode===5)for(let i=0;i+2<list.length;i++)i%2?face(list[i+1],list[i],list[i+2]):face(list[i],list[i+1],list[i+2]);else for(let i=1;i+1<list.length;i++)face(list[0],list[i],list[i+1])
  }
 }
 const walk=(index,parent,depth)=>{
  if(depth>200)throw new ImportError('The nodes of the GLB run in a circle','Export it again.')
  const node=json.nodes[index],own=node.matrix?new Matrix4().fromArray(node.matrix):new Matrix4().compose(new Vector3(...(node.translation||[0,0,0])),new Quaternion(...(node.rotation||[0,0,0,1])),new Vector3(...(node.scale||[1,1,1]))),matrix=parent.clone().multiply(own)
  if(node.mesh!==undefined)add(node.mesh,matrix);for(const child of node.children||[])walk(child,matrix,depth+1)
 }
 const scene=json.scenes?.[json.scene??0],roots=scene?.nodes||json.nodes?.map((_,i)=>i).filter(i=>!json.nodes.some(node=>node.children?.includes(i)));if(roots?.length)for(const root of roots)walk(root,new Matrix4(),0);else json.meshes.forEach((_,i)=>add(i,new Matrix4()))
 return [...groups.values()]
}
function readSTL(data){
 const position=[],count=data.length>=84?data.readUInt32LE(80):0
 if(data.length===84+50*count&&count)for(let i=0;i<count;i++)for(let k=0;k<9;k++)position.push(data.readFloatLE(84+50*i+12+4*k))
 else{const text=data.toString('latin1');for(const m of text.matchAll(/vertex\s+(\S+)\s+(\S+)\s+(\S+)/g))position.push(+m[1],+m[2],+m[3])}
 // STL has no units. Millimetres with Z up is what printers and CAD use.
 const out=[];for(let i=0;i<position.length;i+=3)out.push(position[i]/1e3,position[i+2]/1e3,-position[i+1]/1e3)
 return [{name:'',color:'#c9ccd0',metal:0,rough:.6,glow:0,double:false,clear:false,image:null,relief:null,bare:true,position:out,normal:out.map(()=>0),uv:Array(out.length/3*2).fill(0),index:Array.from({length:out.length/3},(_,i)=>i)}]
}
function readOBJ(data){
 const points=[],turns=[],groups=new Map();let now=null;const group=name=>{if(!groups.has(name))groups.set(name,{name,color:'#c9ccd0',metal:0,rough:.6,glow:0,double:false,clear:false,image:null,relief:null,bare:true,position:[],normal:[],uv:[],index:[]});now=groups.get(name)}
 for(const line of data.toString('utf8').split(/\r?\n/)){
  const w=line.trim().split(/\s+/);if(w[0]==='v')points.push([+w[1],+w[2],+w[3]]);else if(w[0]==='vt')turns.push([+w[1],1-(+w[2]||0)]);else if(w[0]==='usemtl')group(w[1]||'')
  else if(w[0]==='f'){if(!now)group('');const corner=w.slice(1).map(x=>{const [a,b]=x.split('/').map(Number),p=points[a<0?points.length+a:a-1],t=b?turns[b<0?turns.length+b:b-1]:null;if(!p)throw new ImportError('The OBJ names a point that does not exist','Export it again.');now.position.push(...p);now.normal.push(0,0,0);now.uv.push(...(t||[0,0]));return now.position.length/3-1});for(let i=1;i+1<corner.length;i++)now.index.push(corner[0],corner[i],corner[i+1])}
 }
 return [...groups.values()]
}
// Returns the meshes of a file, one for each material.
export function readModel(name,data){
 let list;try{list=/\.glb$/i.test(name)?readGLB(data):/\.stl$/i.test(name)?readSTL(data):readOBJ(data)}catch(error){if(error instanceof ImportError)throw error;throw new ImportError('The file is damaged: '+error.message,'Export or download it again.')}
 list=list.filter(g=>g.index.length);if(!list.length)throw new ImportError('The file holds no surface','Export triangles, not points, curves or cameras.')
 for(const g of list)if(!g.position.every(Number.isFinite))throw new ImportError('The file holds invalid numbers','Export it again.')
 return list
}
