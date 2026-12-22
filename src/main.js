import fs from 'node:fs'
import path from 'node:path'
import {createInterface} from 'node:readline'
import {build,glb} from './core.js'
import {initializeBooleans} from './boolean.js'
import {compile} from './language/compiler.js'
import {reference} from './language/reference.js'
import version from 'n3-version'
import {topologyData} from './sculpt.js'
import {render} from './preview.js'
import {studio} from './studio.js'
import {finishGLB} from './surface.js'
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
const usage='node n3.cjs check|inspect|topology|build|render source.n3 [parameter=number] [--quality=draft|standard|final] [--look=studio|daylight|dusk|neon] [--clip=name --time=seconds] [--lights] [--flat] [--part=id] [--view=front] [--out=folder] [--verbose]\nnode n3.cjs spec | mcp'
const report=e=>e.report||{ok:false,code:e instanceof RigError?'RIG':'ERROR',message:e.message,...e.details}
const flat=(result,angle='perspective')=>{
 if(!angles.includes(angle))throw Error('Choose '+angles.join(', '))
 const m=build(result.scene)
 try{return render(m,angle)}finally{m.dispose()}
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
 const lines=['# N3 editable triangle and quad faces. Coordinates in metres.']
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
const src={type:'string',description:'Complete N3 source. First call n3_spec for syntax.'}
const props={source:src,params:{type:'object',additionalProperties:{type:'number'},description:'Numeric parameter overrides in metres or bare counts.'}}
const api=[
 ['n3_spec','N3 modeling language reference.',schema()],
 ['n3_check','Compile in memory, run all assertions and report measured bounds or a line-numbered error. Set verbose to include each check.',schema({...props,verbose:{type:'boolean'}},['source'])],
 ['n3_inspect','Read the generated part IDs or the bounds, placement target and node for a single ID.',schema({...props,id:{type:'string'}},['source'])],
 ['n3_topology','Read editable polygon loops and stable local vertex IDs. Request a vertex or face when the mesh is large.',schema({...props,id:{type:'string'},vertex:{type:'integer'},face:{type:'integer'}},['source','id'])],
 ['n3_render','Render with materials, lights and shadows. Optionally sample a named clip at a time in seconds. Returns measured exposure and a PNG.',schema({...props,angle:{type:'string',enum:angles},quality:qualitySpec,look:{type:'string',enum:Object.keys(looks)},clip:{type:'string'},time:{type:'number',minimum:0}},['source'])],
 ['n3_preview','Render a fast shaded preview. No files are written.',schema({...props,angle:{type:'string',enum:angles}},['source'])],
 ['n3_scene','Return compiled scene JSON. Use GLB for interoperability with derived meshes. No files are written.',schema(props,['source'])]
].map(([name,description,inputSchema])=>({name,description,inputSchema}))
function request(name,args){
 if(name==='n3_spec')return reference
 if(!api.some(a=>a.name===name))throw Error('Unknown tool')
 let r=compile(args.source,args.params)
 switch(name){
 case 'n3_check':return args.verbose?{...r.summary,results:r.checks}:r.summary
 case 'n3_inspect':return args.id?inspection(r,args.id):[...r.parts.keys()]
 case 'n3_scene':return r.scene
 case 'n3_topology':return readTopology(r,args.id,args.vertex,args.face)
 case 'n3_render':{
  if(args.time!==undefined&&!args.clip)throw Error('Pose time requires a clip ID')
  return studio(appearance(r,args.look),args.angle,args.quality||'standard',{},args.clip?{clip:args.clip,time:args.time??0}:null)
 }
 case 'n3_preview':return view(r,args.angle)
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
   out.result={protocolVersion:['2024-11-05','2025-03-26','2025-06-18','2025-11-25'].includes(v)?v:'2025-11-25',serverInfo:{name:'n3',version},capabilities:{tools:{}}}
  }else if(a.method==='ping')out.result={}
  else if(a.method==='tools/list')out.result={tools:api}
  else if(a.method==='tools/call'){
   try{
    const val=request(a.params.name,a.params.arguments||{})
    out.result={content:val.png?[{type:'text',text:JSON.stringify(val.metrics)},{type:'image',data:val.png.toString('base64'),mimeType:'image/png'}]:[Buffer.isBuffer(val)?{type:'image',data:val.toString('base64'),mimeType:'image/png'}:{type:'text',text:typeof val==='string'?val:JSON.stringify(val)}]}
   }catch(e){out.result={isError:true,content:[{type:'text',text:JSON.stringify(report(e))}]}}
  }else out.error={code:-32601,message:'Unknown method'}
  send(out)
 }
}
async function cli(){
 let [verb,input,...args]=process.argv.slice(2)
 if(verb==='spec')return console.log(reference)
 if(verb==='mcp'){
  await initializeBooleans()
  return serve()
 }
 if(!verb||verb==='--help')return console.log(usage)
 if(!input||!['check','build','inspect','render','topology'].includes(verb))throw Error(usage)
 let quality='standard',look,flatMode=false,lights=false,vertex,face,clip,time
 let set=Object.create(null),part,angle='perspective',dest=path.dirname(input),verbose=false
 for(let arg of args){
  if(arg==='--flat')flatMode=true
  else if(arg==='--lights')lights=true
  else if(arg.startsWith('--quality='))quality=arg.slice(10)
  else if(arg.startsWith('--look='))look=arg.slice(7)
  else if(arg.startsWith('--clip='))clip=arg.slice(7)
  else if(arg.startsWith('--time='))time=Number(arg.slice(7))
  else if(arg.startsWith('--out='))dest=arg.slice(6)
  else if(arg.startsWith('--part='))part=arg.slice(7)
  else if(arg.startsWith('--vertex='))vertex=Number(arg.slice(9))
  else if(arg.startsWith('--face='))face=Number(arg.slice(7))
  else if(arg.startsWith('--view='))angle=arg.slice(7)
  else if(arg==='--verbose')verbose=true
  else{
   const m=/^([a-zA-Z][a-zA-Z0-9_]*)=([+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][-+]?\d+)?)(mm|cm|m|deg)?$/.exec(arg)
   if(!m||m[1] in set)throw Error('Invalid or duplicate argument: '+arg)
   set[m[1]]=Number(m[2])*(m[3]==='mm'?.001:m[3]==='cm'?.01:1)
  }
 }
 await initializeBooleans()
 let r=appearance(compile(fs.readFileSync(input,'utf8'),set),look)
 let out={...r.summary}
 if(verbose){out.results=r.checks;out.presentation=r.stage}
 if(verb==='inspect')out.inspection=part?inspection(r,part):[...r.parts.keys()]
 if(verb==='topology')out.topology=readTopology(r,part,vertex,face)
 if(['build','render'].includes(verb)){ 
  const base=path.join(dest,path.parse(input).name)
  if(time!==undefined&&!clip)throw Error('Pose time requires --clip')
  if(time!==undefined&&(!Number.isFinite(time)||time<0))throw Error('Pose time must be a nonnegative number')
  if(clip&&flatMode)throw Error('Posed previews use studio shading')
  const image=flatMode?{png:flat(r,angle),metrics:{mode:'flat'}}:studio(r,angle,quality,{},clip?{clip,time:time??0}:null)
  out.image=image.metrics
  const files=[[base+'.png',image.png]]
  if(verb==='build'){
   const bin=finishGLB(await glb(r.scene),r.scene,r.stage,lights)
   files.push([base+'.nexus.json',JSON.stringify(r.scene,null,2)+'\n'],[base+'.glb',bin])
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
}
if(require.main===module)cli().catch(e=>{console.error(JSON.stringify(report(e),null,2));process.exitCode=1})
export {compile,reference,view,request,glb,studio,finishGLB,flat,initializeBooleans}

