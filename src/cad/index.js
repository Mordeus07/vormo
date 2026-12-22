import {unpack} from '../smoke.js'
import {vdb} from '../vdb.js'
import {crc32,deflateRawSync} from 'node:zlib'
import {Vector3} from 'three'
import {build,empty} from '../core.js'
import {topology} from '../topology.js'
import version from 'vormo-version'
import {makeBrep} from './brep.js'
import {gridBrep} from './grid.js'
import {describeSection,section,sectionDxf,sectionSvg} from './section.js'
import {writeStep} from './step.js'
import {partSurfaces} from './surfaces.js'

export {parsePlane} from './section.js'
export const cadFormats=['step','3mf','stl','vdb']
// World triangles of every visible part.
function solidsOf(result){
 const model=build({...empty(),nodes:result.scene.nodes.filter(node=>!node.hidden).map(({uv,...node})=>node)}),list=[],p=new Vector3()
 try{
  if(result.scene.nodes.some(node=>node.copies))throw new CadError('Copies from place and scatter cannot be exported for manufacturing',{hint:'Export a single source part, or build the parts with repeat.'})
  for(const node of result.scene.nodes){
   if(node.hidden||node.volume)continue
   const part=result.parts.get(node.id)
   if(part.kind==='decal')continue
   const mesh=model.objects.get(node.id),at=mesh.geometry.attributes.position,position=new Float64Array(at.count*3)
   for(let i=0;i<at.count;i++)p.fromBufferAttribute(at,i).applyMatrix4(mesh.matrixWorld).toArray(position,3*i)
   const index=mesh.geometry.index?Array.from(mesh.geometry.index.array):Array.from({length:at.count},(_,i)=>i)
   list.push({id:node.id,color:node.color,position,index,line:part.line,kind:part.kind,closed:topology(mesh,{allowInnerShells:true}).watertight})
  }
  return list
 }finally{model.dispose()}
}
export class CadError extends Error{constructor(message,report){super(message);this.report={ok:false,code:'EXPORT',message,...report}}}
function closedSolids(result){
 const solids=solidsOf(result),open=solids.filter(solid=>!solid.closed).map(solid=>solid.id)
 if(open.length)throw new CadError('Open surfaces cannot be exported as solids',{parts:open,hint:'Give surfaces a thickness and close tubes with cap. Hide helper parts by removing them from the model.'})
 if(!solids.length)throw new CadError('There is no solid part to export',{})
 return solids
}
// If an unusual shape was matched with the wrong surface, its corners would travel. Then keep its triangles.
function exactSolid(position,index,list){
 try{
  const brep=makeBrep(position,index,list)
  if(brep.movedM<=brep.scale*4e-3)return brep
 }catch{/* fall through to flat faces */}
 return makeBrep(position,index,[])
}
function smoothSolid(grids){try{return gridBrep(grids)}catch{return null}}
export function exportStep(result,time){
 const report=[],bodies=closedSolids(result).map(({id,color,position,index,kind})=>{
  const grids=result.compiler.grids.get(id),{list,free}=grids?{free:false}:partSurfaces(result.compiler,id),brep=grids&&smoothSolid(grids)||exactSolid(position,index,list||[])
  report.push({part:id,exactFaces:brep.exactFaces,...(brep.approximateFaces?{flatFaces:brep.approximateFaces}:{}),...(free?{source:kind}:{})})
  return {id,color,brep}
 })
 const flat=report.filter(item=>item.flatFaces)
 return {data:writeStep(result.scene.name,bodies,{version,time}),bodies,report:{parts:report,exact:!flat.length,
  ...(flat.length?{note:'Free curves of '+flat.slice(0,6).map(item=>item.part).join(', ')+' are written as small flat faces. Cylinders, cones, spheres, rings and planes are exact.'}:{})}}
}
export function exportStl(result){
 const solids=closedSolids(result),count=solids.reduce((sum,solid)=>sum+solid.index.length/3,0),out=Buffer.alloc(84+50*count)
 out.write('Vormo '+version+' millimetres, Z up');out.writeUInt32LE(count,80)
 let at=84
 for(const {position,index} of solids)for(let i=0;i<index.length;i+=3){
  const [a,b,c]=[0,1,2].map(k=>{const v=3*index[i+k];return [position[v]*1000,-position[v+2]*1000,position[v+1]*1000]})
  const u=b.map((x,k)=>x-a[k]),v=c.map((x,k)=>x-a[k]),n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]],size=Math.hypot(...n)||1
  for(const x of [...n.map(x=>x/size),...a,...b,...c]){out.writeFloatLE(x,at);at+=4}
  at+=2
 }
 return {data:out,report:{triangles:count}}
}
// 3MF keeps the parts apart, with their names and colors.
export function export3mf(result){
 const solids=closedSolids(result),colors=[...new Set(solids.map(solid=>solid.color||'#dbe2ed'))],escape=text=>text.replace(/[<>&"]/g,c=>'&#'+c.charCodeAt(0)+';')
 const text=x=>String(Math.round(x*1e6)/1e3)
 const objects=solids.map(({id,color,position,index},k)=>{
  const names=new Map(),vertices=[],weld=[]
  for(let i=0;i<position.length;i+=3){
   const key=text(position[i])+' '+text(-position[i+2])+' '+text(position[i+1])
   if(!names.has(key)){names.set(key,vertices.length);const [x,y,z]=key.split(' ');vertices.push('<vertex x="'+x+'" y="'+y+'" z="'+z+'"/>')}
   weld.push(names.get(key))
  }
  const triangles=[]
  for(let i=0;i<index.length;i+=3){const [a,b,c]=[0,1,2].map(j=>weld[index[i+j]]);if(a!==b&&b!==c&&c!==a)triangles.push('<triangle v1="'+a+'" v2="'+b+'" v3="'+c+'"/>')}
  return '<object id="'+(k+2)+'" type="model" name="'+escape(id)+'" pid="1" pindex="'+colors.indexOf(color||'#dbe2ed')+'"><mesh><vertices>'+vertices.join('')+'</vertices><triangles>'+triangles.join('')+'</triangles></mesh></object>'
 })
 const model='<?xml version="1.0" encoding="UTF-8"?>\n<model unit="millimeter" xml:lang="en-US" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02"><metadata name="Title">'+escape(result.scene.name)+'</metadata><metadata name="Application">Vormo '+version+'</metadata><resources><basematerials id="1">'+
  colors.map(color=>'<base name="'+color+'" displaycolor="'+color.toUpperCase()+'"/>').join('')+'</basematerials>'+objects.join('')+'</resources><build>'+solids.map((_,k)=>'<item objectid="'+(k+2)+'"/>').join('')+'</build></model>'
 const files=[['[Content_Types].xml','<?xml version="1.0" encoding="UTF-8"?>\n<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/></Types>'],
  ['_rels/.rels','<?xml version="1.0" encoding="UTF-8"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/></Relationships>'],['3D/3dmodel.model',model]]
 return {data:zip(files),report:{parts:solids.length}}
}
function zip(files){
 const parts=[],central=[]
 let offset=0
 for(const [name,text] of files){
  const raw=Buffer.from(text),data=deflateRawSync(raw),title=Buffer.from(name),head=Buffer.alloc(30)
  head.writeUInt32LE(0x04034b50,0);head.writeUInt16LE(20,4);head.writeUInt16LE(8,8);head.writeUInt16LE(0x21,12);head.writeUInt32LE(crc32(raw),14);head.writeUInt32LE(data.length,18);head.writeUInt32LE(raw.length,22);head.writeUInt16LE(title.length,26)
  const entry=Buffer.alloc(46);entry.writeUInt32LE(0x02014b50,0);entry.writeUInt16LE(20,4);head.copy(entry,6,4,30);entry.writeUInt32LE(offset,42)
  parts.push(head,title,data);central.push(entry,title);offset+=30+title.length+data.length
 }
 const directory=Buffer.concat(central),end=Buffer.alloc(22)
 end.writeUInt32LE(0x06054b50,0);end.writeUInt16LE(files.length,8);end.writeUInt16LE(files.length,10);end.writeUInt32LE(directory.length,12);end.writeUInt32LE(offset,16)
 return Buffer.concat([...parts,directory,end])
}
// The cut through a model at a plane such as {axis:'z', at:0}.
export function exportSection(result,plane){
 const cut=section(closedSolids(result),plane)
 if(!cut.bounds)throw new CadError('The plane does not cut the model',{hint:'Choose a position inside the bounds that check reports.'})
 return {dxf:sectionDxf(cut),svg:sectionSvg(cut,result.scene.name+'  '+plane.axis+' = '+Math.round(plane.at*1e6)/1e3),report:describeSection(cut)}
}
// One file for each grid of smoke, and one for each frame of a clip.
export function exportVolumes(result){
 const files=[],{nodes}=result.scene,own=nodes.filter(node=>node.volume&&!node.volume.skip),moving=new Set(own.filter(node=>node.hidden).map(node=>node.id.replace(/_\d+$/,'')))
 for(const {id,volume} of own){
  const grids=[{name:'density',values:unpack(volume.density).map(q=>q*volume.sigma)},...(volume.heat?[{name:'temperature',values:unpack(volume.heat)}]:[])]
  // Frames are numbered the way other programs expect a sequence.
  const frame=/^(.+)_(\d+)$/.exec(id),name=frame&&moving.has(frame[1])?frame[1]+'_'+frame[2].padStart(4,'0'):moving.has(id)?id+'_0000':id
  files.push({name,data:vdb(grids,volume),cells:volume.size,cellM:volume.cell,peakDensity:volume.density.peak*volume.sigma})
 }
 if(!files.length)throw new CadError('There is no smoke, fire or cloud to export',{hint:'VDB files hold volumes. Use step, 3mf or stl for solid parts.'})
 return files
}
export function exportCad(result,format,time){
 if(format==='step')return exportStep(result,time)
 return format==='stl'?exportStl(result):export3mf(result)
}
