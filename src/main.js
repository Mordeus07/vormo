import fs from 'node:fs'
import path from 'node:path'
import {isMainThread} from 'node:worker_threads'
import {createInterface} from 'node:readline'
import {advise} from './advice.js'
import {build,glb} from './core.js'
import {initializeBooleans} from './boolean.js'
import {simplifyFar} from './lod.js'
import {makePage} from './page.js'
import {compile,CompileError} from './language/compiler.js'
import {reference,specification} from './language/reference.js'
import version from 'vormo-version'
import {topologyData} from './sculpt.js'
import {render} from './preview.js'
import {studio} from './studio.js'
import {finishGLB} from './surface.js'
import {cadFormats,exportCad,exportSection,exportVolumes,parsePlane} from './cad/index.js'
import {photo} from './photo/index.js'
import {rig,looks} from './looks.js'
import {RigError} from './rig.js'
const qualities=['draft','standard','final']
const qualitySpec={type:'string',enum:qualities}
function appearance(r,look){
 if(!look)return r
 if(!Object.hasOwn(looks,look))throw Error('Unknown look '+look)
 const stage=rig(look)
 stage.camera=r.stage.camera
 return {...r,stage,scene:{...r.scene,presentation:{...stage,finishes:r.scene.presentation?.finishes||{},surfaces:r.scene.presentation?.surfaces||{}}}}
}
globalThis.FileReader=class {readAsArrayBuffer(blob){blob.arrayBuffer().then(data=>{this.result=data;this.onloadend?.()})}}
const angles=['perspective','side','front','top']
const usage=`vormo check|inspect|topology|build|render|export|section source.vo3 [parameter=value] [options]
vormo spec [topic]   print the language reference, or one topic of it
vormo mcp            serve the tools to an MCP client over stdio

Options
 --to=step,3mf,stl,vdb file types for export: STEP for CAD, 3MF and STL for 3D printing, VDB for smoke
 --at=z=0              plane for section: a DXF and SVG drawing of the cut, in millimetres
 --out=folder          where build and render write, default beside the source
 --photo               trace light rays for a realistic picture   --samples=n  rays per pixel
 --quality=draft|standard|final   --view=perspective|front|side|top   --flat
 --look=studio|daylight|dusk|neon   --lights   --lod also build lighter files for distant views
 --page                build also writes an HTML page that shows the model in any browser, to turn and play
 --camera=azimuth,elevation       direction in degrees, 0 looks at the front
 --focus=part,group               fill the frame with these parts
 --clip=name --time=seconds       pose of the image
 --part=id             part for inspect and topology   --vertex=n --face=n
 --verbose             list every passed check
 --no-audit            skip the automatic review   --no-mark  keep the colors of failing parts
 --root=folder         let include and image reach files in this folder

render still draws a model that has errors. It marks the parts involved and exits with code 1.`
const report=e=>e.report||{ok:false,code:e instanceof RigError?'RIG':'ERROR',message:e.message,...e.details}
const markColor='#ff2bd6'
// Compile for an image. A model with errors keeps every part that could be built, and the parts named by an error glow.
function drawable(run,mark=true){
 try{return {result:run()}}catch(error){
  if(!(error instanceof CompileError)||!error.partial.summary)throw error
  const {partial,report}=error,ids=new Set()
  for(const item of report.errors)for(const [id,part] of partial.parts){
   const named=[...(item.parts||[]),...(item.colliding||[]).flat()]
   // Older checks name source lines only.
   if(named.length?named.includes(id):item.code==='CONSTRAINT'&&[item.partLine,...(item.partLines||[])].includes(part.line))ids.add(id)
  }
  const marked=partial.scene.nodes.filter(node=>ids.has(node.id)).map(node=>node.id)
  if(!mark||!marked.length)return {result:partial,report}
  const {finishes={},surfaces={}}=partial.scene.presentation||{},without=map=>Object.fromEntries(Object.entries(map).filter(([id])=>!ids.has(id)))
  const scene={...partial.scene,nodes:partial.scene.nodes.map(node=>ids.has(node.id)?{...node,color:markColor,metal:0,rough:.6,glow:.35}:node),
   presentation:{...partial.stage,finishes:without(finishes),surfaces:without(surfaces)}}
  return {result:{...partial,scene},report:{...report,marked,markColor}}
 }
}
const flat=(result,angle='perspective')=>{
 if(!angles.includes(angle))throw Error('Choose '+angles.join(', '))
 const m=build(result.scene)
 try{return render(m,angle)}finally{m.dispose()}
}
// Long pictures say on stderr how far they are and how long it still takes. The result on stdout stays plain JSON.
function tellProgress(quality){
 const live=process.stderr.isTTY;let said=-1e9,warned=false
 return ({done,total,known,seconds,finished})=>{
  if(finished){if(live&&said>0)process.stderr.write('\r'+' '.repeat(60)+'\r');return}
  if(!known||seconds<2||done/total<.02||seconds-said<(live?1:15))return
  said=seconds;const share=Math.min(.99,done/total),left=seconds/share-seconds,text='photo '+Math.round(share*100)+'%, about '+(left<90?Math.max(1,Math.round(left/5)*5)+' s':Math.round(left/60)+' min')+' left'
  process.stderr.write(live?'\r'+text.padEnd(60):text+'\n')
  if(!warned&&left>300){warned=true;process.stderr.write((live?'\n':'')+(quality==='final'?'This takes long. Without --quality=final the picture is smaller and ready about six times sooner.':'This takes long. --quality=draft gives a small picture quickly.')+'\n')}
 }
}
// Another camera direction, and the parts that fill the frame. A name also stands for its group or its copies.
function viewpoint(result,camera,focus){
 const options={}
 if(camera){
  if(camera.length!==2||camera.some(x=>!Number.isFinite(x))||camera[1]<0||camera[1]>90)throw Error('Camera needs an azimuth and an elevation from 0 to 90, such as 215,10')
  options.camera=camera
 }
 if(focus){
  options.focus=result.scene.nodes.map(node=>node.id).filter(id=>focus.some(name=>id===name||id.startsWith(name.replace(/\*$/,'').replace(/_?$/,'_'))))
  if(!options.focus.length)throw Error('No visible part matches '+focus.join(', ')+'. Parts: '+result.scene.nodes.slice(0,30).map(node=>node.id).join(', '))
 }
 return options
}
const view=(result,angle='perspective')=>studio(result,angle,'draft').png
function inspection(r,key){
 let part=r.parts.get(key)
 if(!part)throw Error('No part named '+key+'. Available IDs: '+[...r.parts.keys()].slice(0,30).join(', '))
 const {mesh,...node}=r.nodes.get(key)
 return {...part,visible:r.scene.nodes.some(n=>n.id===key),node,...(mesh?{mesh:{vertices:mesh.position.length/3,triangles:mesh.index.length/3}}:{})}
}
function readTopology(r,id,vertex,face){
 if(!id&&r.editable.size===1)id=r.editable.keys().next().value
 const mesh=r.editable.get(id)
 if(!mesh)throw Error('Choose an editable mesh with --part. Available: '+[...r.editable.keys()].join(', '))
 if(vertex!==undefined&&face!==undefined)throw Error('Choose a vertex or a face')
 const data=topologyData(mesh)
 if(vertex!==undefined){
  if(!Number.isInteger(vertex)||!data.vertices[vertex])throw Error('Unknown vertex '+vertex)
  return {id,vertex,position:data.vertices[vertex],edges:data.edges.filter(edge=>edge.vertices.includes(vertex))}
 }
 if(face!==undefined){
  if(!Number.isInteger(face)||!data.faces[face])throw Error('Unknown face '+face)
  return {id,face,vertices:data.faces[face],positions:data.faces[face].map(index=>data.vertices[index])}
 }
 return {id,...data}
}
function objFile(entries){
 const lines=['# Vormo editable triangle and quad faces. Coordinates in metres.']
 let offset=1
 for(const [id,mesh] of entries){
  lines.push('o '+id)
  for(const p of mesh.vertices)lines.push('v '+p.join(' '))
  for(const face of mesh.faces)lines.push('f '+face.map(i=>i+offset).join(' '))
  offset+=mesh.vertices.length
 }
 return lines.join('\n')+'\n'
}
function schema(properties={},required=[]){return {type:'object',properties,required,additionalProperties:false}}
const src={type:'string',description:'Complete Vormo source. First call vormo_spec for syntax.'}
const props={source:src,
 params:{type:'object',additionalProperties:{type:['number','string']},description:'Parameter overrides. Use a string with a unit such as "168mm", or a number in metres, degrees or a plain count.'},
 files:{type:'object',additionalProperties:{type:'string'},description:'Files for include and image, by the path used in the source. Text for .vo3 files and base64 for .png and .jpg files.'}}
const api=[
 ['vormo_spec','Vormo modeling language reference. Pass a topic for one section.',schema({topic:{type:'string'}})],
 ['vormo_check','Compile in memory, run all checks and report measured bounds with automatic warnings, or every independent error with its line and a repair hint. Set verbose to include each check.',schema({...props,verbose:{type:'boolean'}},['source'])],
 ['vormo_inspect','Read the generated part IDs or the bounds, placement target and node for a single ID.',schema({...props,id:{type:'string'}},['source'])],
 ['vormo_topology','Read editable polygon loops and stable local vertex IDs. Request a vertex or face when the mesh is large.',schema({...props,id:{type:'string'},vertex:{type:'integer'},face:{type:'integer'}},['source','id'])],
 ['vormo_render','Render with materials, lights and shadows. Optionally sample a named clip at a time in seconds. Returns measured exposure, warnings and a PNG. A model with errors is still drawn, with the parts involved in bright magenta.',schema({...props,angle:{type:'string',enum:angles},quality:qualitySpec,look:{type:'string',enum:Object.keys(looks)},clip:{type:'string'},time:{type:'number',minimum:0},camera:{type:'array',items:{type:'number'},minItems:2,maxItems:2,description:'Azimuth and elevation in degrees'},focus:{type:'array',items:{type:'string'},description:'Parts or groups that fill the frame'},photo:{type:'boolean',description:'Follow light rays for a realistic picture. Takes from a few seconds in draft quality to minutes in final quality.'},samples:{type:'integer',minimum:1,maximum:4096}},['source'])],
 ['vormo_preview','Render a fast shaded preview. No files are written.',schema({...props,angle:{type:'string',enum:angles}},['source'])],
 ['vormo_scene','Return compiled scene JSON. Use GLB for interoperability with derived meshes. No files are written.',schema(props,['source'])]
].map(([name,description,inputSchema])=>({name,description,inputSchema}))
function request(name,args){
 if(name==='vormo_spec')return specification(args.topic)
 if(!api.some(a=>a.name===name))throw Error('Unknown tool')
 const files=args.files||{},run=()=>compile(args.source,args.params,{
  readFile:path=>Object.hasOwn(files,path)?{id:path,text:files[path]}:null,
  readBytes:path=>Object.hasOwn(files,path)?{id:path,data:Buffer.from(files[path].replace(/^data:[^,]*,/,''),'base64')}:null})
 if(name==='vormo_render'||name==='vormo_preview'){
  const {result,report}=drawable(run),marked=report?{errors:report.errors,marked:report.marked}:null
  if(name==='vormo_preview'){
   const png=view(result,args.angle)
   return report?{png,metrics:marked,failed:true}:png
  }
  if(args.time!==undefined&&!args.clip)throw Error('Pose time requires a clip ID')
  const pose=args.clip?{clip:args.clip,time:args.time??0}:null,seen=viewpoint(result,args.camera,args.focus),shown=appearance(result,args.look)
  const finish=image=>({...image,metrics:{...image.metrics,...marked,...(result.summary.warnings?{warnings:result.summary.warnings}:{})},failed:Boolean(report)})
  return args.photo?photo(shown,args.angle,args.quality||'draft',{...seen,samples:args.samples},pose).then(finish):finish(studio(shown,args.angle,args.quality||'standard',seen,pose))
 }
 const r=run()
 switch(name){
 case 'vormo_check':return args.verbose?{...r.summary,results:r.checks}:r.summary
 case 'vormo_inspect':return args.id?inspection(r,args.id):[...r.parts.keys()]
 case 'vormo_scene':return r.scene
 case 'vormo_topology':return readTopology(r,args.id,args.vertex,args.face)
 }
}
async function serve(){
 const send=o=>process.stdout.write(JSON.stringify(o)+'\n')
 for await(const line of createInterface({input:process.stdin,crlfDelay:Infinity})){
  let a
  try{a=JSON.parse(line)}catch{send({jsonrpc:'2.0',id:null,error:{code:-32700,message:'Malformed JSON'}});continue}
  if(a?.id===undefined)continue
  let out={jsonrpc:'2.0',id:a.id}
  if(a.method==='initialize'){
   const v=a.params?.protocolVersion
   out.result={protocolVersion:['2024-11-05','2025-03-26','2025-06-18','2025-11-25'].includes(v)?v:'2025-11-25',serverInfo:{name:'vormo',version},capabilities:{tools:{}}}
  }else if(a.method==='ping')out.result={}
  else if(a.method==='tools/list')out.result={tools:api}
  else if(a.method==='tools/call'){
   try{
    const val=await request(a.params.name,a.params.arguments||{})
    out.result={...(val.failed?{isError:true}:{}),content:val.png?[{type:'text',text:JSON.stringify(val.metrics)},{type:'image',data:val.png.toString('base64'),mimeType:'image/png'}]:[Buffer.isBuffer(val)?{type:'image',data:val.toString('base64'),mimeType:'image/png'}:{type:'text',text:typeof val==='string'?val:JSON.stringify(val)}]}
   }catch(e){out.result={isError:true,content:[{type:'text',text:JSON.stringify(report(e))}]}}
  }else out.error={code:-32601,message:'Unknown method'}
  send(out)
 }
}
// Included files and images are read from the folder of the source, or from --root.
function fileAccess(input,root){
 const base=path.resolve(root),main=path.dirname(path.resolve(input))
 const resolve=(name,from,extension)=>{
  if(path.isAbsolute(name)||!name.toLowerCase().endsWith(extension))return null
  const file=path.resolve(from?path.dirname(path.join(main,from)):main,name)
  if(!fs.existsSync(file))return null
  // Resolve links first, so that a link cannot lead outside the folder.
  const real=fs.realpathSync(file),inside=path.relative(fs.realpathSync(base),real)
  if(inside.startsWith('..')||path.isAbsolute(inside))return null
  return {file:real,id:path.relative(main,file).replaceAll('\\','/')}
 }
 return {
  readFile(name,from){const found=resolve(name,from,'.vo3');return found&&{id:found.id,text:fs.readFileSync(found.file,'utf8')}},
  readBytes(name,from){const found=['.png','.jpg','.jpeg','.hdr','.glb','.stl','.obj'].map(extension=>resolve(name,from,extension)).find(Boolean);return found&&{id:found.id,data:fs.readFileSync(found.file)}}
 }
}
async function cli(){
 let [verb,input,...args]=process.argv.slice(2)
 if(verb==='spec')return console.log(specification(input))
 if(verb==='mcp'){
  await initializeBooleans()
  return serve()
 }
 if(!verb||[verb,input,...args].includes('--help'))return console.log(usage)
 if(!input||!['check','build','inspect','render','topology','export','section'].includes(verb))throw Error(usage)
 let cutAt='z=0',formats=['step'],real=false,samples,quality='standard',look,flatMode=false,lights=false,lod=false,page=false,vertex,face,clip,time
 let set=Object.create(null),part,angle='perspective',dest=path.dirname(input),verbose=false,audit=true,mark=true,camera,focus,root=path.dirname(input)
 for(let arg of args){
  if(arg==='--flat')flatMode=true
  else if(arg==='--lights')lights=true
  else if(arg==='--lod')lod=true
  else if(arg==='--page')page=true
  else if(arg.startsWith('--quality='))quality=arg.slice(10)
  else if(arg==='--photo')real=true
  else if(arg.startsWith('--at='))cutAt=arg.slice(5)
  else if(arg.startsWith('--to=')){formats=arg.slice(5).split(',');if(formats.some(name=>!cadFormats.includes(name)))throw Error('Choose --to='+cadFormats.join(', '))}
  else if(arg.startsWith('--samples=')){samples=Number(arg.slice(10));if(!Number.isInteger(samples)||samples<1||samples>100000)throw Error('Use --samples with a whole number, such as 200')}
  else if(arg.startsWith('--look='))look=arg.slice(7)
  else if(arg.startsWith('--clip='))clip=arg.slice(7)
  else if(arg.startsWith('--time='))time=Number(arg.slice(7))
  else if(arg.startsWith('--out='))dest=arg.slice(6)
  else if(arg.startsWith('--part='))part=arg.slice(7)
  else if(arg.startsWith('--vertex='))vertex=Number(arg.slice(9))
  else if(arg.startsWith('--face='))face=Number(arg.slice(7))
  else if(arg.startsWith('--view='))angle=arg.slice(7)
  else if(arg==='--verbose')verbose=true
  else if(arg==='--no-audit')audit=false
  else if(arg.startsWith('--camera='))camera=arg.slice(9).split(',').map(Number)
  else if(arg.startsWith('--focus='))focus=arg.slice(8).split(',')
  else if(arg==='--no-mark')mark=false
  else if(arg.startsWith('--root='))root=arg.slice(7)
  else{
   const m=/^([a-zA-Z][a-zA-Z0-9_]*)=([+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][-+]?\d+)?(?:mm|cm|m|deg)?|#[\da-fA-F]{6})$/.exec(arg)
   if(!m&&arg.startsWith('--'))throw Error('Unknown option '+arg+'. Options: '+[...new Set(usage.match(/--[a-z-]+/g))].join(', '))
   if(!m||m[1] in set)throw Error('Invalid or duplicate argument: '+arg+'. Write parameters as name=value')
   set[m[1]]=m[2]
  }
 }
 await initializeBooleans()
 const run=()=>compile(fs.readFileSync(input,'utf8'),set,{audit,...fileAccess(input,root)})
 const drawn=verb==='render'?drawable(run,mark):{result:run()},r=appearance(drawn.result,look)
 const out=drawn.report?{...drawn.report}:{...r.summary}
 if(verbose){out.results=r.checks;out.presentation=r.stage}
 if(verb==='section'){
  const plane=parsePlane(cutAt),{dxf,svg,report}=exportSection(compile(fs.readFileSync(input,'utf8'),set,{audit:false,cad:true,...fileAccess(input,root)}),plane),base=path.join(dest,path.parse(input).name+'.section')
  fs.mkdirSync(dest,{recursive:true});fs.writeFileSync(base+'.dxf',dxf);fs.writeFileSync(base+'.svg',svg)
  out.section=report;out.outputs=[base+'.dxf',base+'.svg']
 }
 if(verb==='export'){
  // Exact surfaces are recognized on a finer version of the model.
  const fine=formats.includes('step')?compile(fs.readFileSync(input,'utf8'),set,{audit:false,cad:true,...fileAccess(input,root)}):null,base=path.join(dest,path.parse(input).name)
  fs.mkdirSync(dest,{recursive:true});out.outputs=[]
  for(const format of formats){
   if(format==='vdb'){out.vdb=exportVolumes(r).map(({name,data,...report})=>{const file=base+'.'+name+'.vdb';fs.writeFileSync(file,data);out.outputs.push(file);return {name,bytes:data.length,...report}});continue}
   const {data,report}=exportCad(format==='step'?fine:r,format),file=base+'.'+format
   fs.writeFileSync(file,data);out.outputs.push(file);out[format]=report
  }
 }
 if(verb==='inspect')out.inspection=part?inspection(r,part):[...r.parts.keys()]
 if(verb==='topology')out.topology=readTopology(r,part,vertex,face)
 if(['build','render'].includes(verb)){ 
  const base=path.join(dest,path.parse(input).name)
  if(time!==undefined&&!clip)throw Error('Pose time requires --clip')
  if(time!==undefined&&(!Number.isFinite(time)||time<0))throw Error('Pose time must be a nonnegative number')
  if(clip&&flatMode)throw Error('Posed previews use studio shading')
  if(samples&&!real)throw Error('--samples belongs to --photo')
  const image=real?await photo(r,angle,quality,{...viewpoint(r,camera,focus),samples,progress:tellProgress(quality)},clip?{clip,time:time??0}:null):flatMode?{png:flat(r,angle),metrics:{mode:'flat'}}:studio(r,angle,quality,viewpoint(r,camera,focus),clip?{clip,time:time??0}:null)
  out.image=image.metrics
  if(real&&!drawn.report){const advice=advise(r);if(advice.length)out.advice=advice}
  const files=[[base+'.png',image.png]]
  if(verb==='build'){
   const bin=finishGLB(await glb(r.scene),r.scene,r.stage,lights)
   files.push([base+'.scene.json',JSON.stringify(r.scene,null,2)+'\n'],[base+'.glb',bin])
   if(page)files.push([base+'.html',await makePage(r,bin,path.parse(input).name)])
   if(lod)for(const [level,far,tolerance] of [[1,'low',.004],[2,'far',.02]]){
    const light=simplifyFar(compile(fs.readFileSync(input,'utf8'),set,{audit:false,far,...fileAccess(input,root)}),tolerance),data=finishGLB(await glb(light.scene),light.scene,light.stage,lights)
    files.push([base+'.lod'+level+'.glb',data]);(out.lod??=[]).push({level,triangles:build(light.scene).summary.triangles})
   }
   const modeled=r.scene.nodes.filter(n=>r.editable.has(n.id)).map(n=>[n.id,r.editable.get(n.id)])
   if(modeled.length){
    files.push([base+'.obj',objFile(modeled)],[base+'.topology.json',JSON.stringify({units:'m',meshes:modeled.map(([id,mesh])=>({id,...mesh}))})+'\n'])
   }
  }
  for(const [p] of files)if(path.resolve(p)===path.resolve(input))throw Error('Choose a different output folder')
  fs.mkdirSync(dest,{recursive:true})
  for(const [p,data] of files){const tmp=p+'.'+process.pid+'.tmp';fs.writeFileSync(tmp,data,{flag:'wx'});fs.renameSync(tmp,p)}
  out.outputs=files.map(([p])=>p)
 }
 console.log(JSON.stringify(out,null,2))
 if(drawn.report)process.exitCode=1
}
// Reports about a model go to standard output, also when it has errors. Problems with the command go to standard error.
if(isMainThread&&require.main===module)cli().catch(e=>{(e instanceof CompileError?console.log:console.error)(JSON.stringify(report(e),null,2));process.exitCode=1})
export * as poseTools from './pose.js'
export {geometryKernel as kernel} from './boolean.js'
export {decodeJPEG} from './jpeg.js'
import {handlers} from './language/statements/index.js'
import {functions} from './language/quantities.js'
import {finishes} from './looks.js'
import {patterns} from './maps.js'
// The words of the language, for editors.
export const words={control:['repeat','if','else','fn','group','use','include','model'],commands:[...handlers.keys()].filter(name=>!['repeat','if','group','use','param','let','fn','def','mat','curve','profile','section','check','assert','allow'].includes(name)),finishes:Object.keys(finishes),patterns:Object.keys(patterns),functions:[...functions.keys()]}
export {exportCad,exportSection,exportVolumes,parsePlane} from './cad/index.js'
export {photo,prepare,traceScene} from './photo/index.js'
export {denoise} from './photo/denoise.js'
export {advise,compile,reference,specification,view,request,glb,studio,finishGLB,flat,initializeBooleans}

