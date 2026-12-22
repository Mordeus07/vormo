import fs from 'node:fs'
import path from 'node:path'
import {createInterface} from 'node:readline'
import {build,glb} from './core.js'
import {compile,reference} from './language.js'
import {render} from './preview.js'
globalThis.FileReader=class {readAsArrayBuffer(blob){blob.arrayBuffer().then(data=>{this.result=data;this.onloadend?.()})}}
const angles=['perspective','side','front','top']
const usage='node n3.cjs check|inspect|build source.n3 [parameter=number] [--part=id] [--view=front] [--out=folder] [--verbose]\nnode n3.cjs spec | mcp'
const report=e=>e.report||{ok:false,code:'ERROR',message:e.message}
const view=(result,angle='perspective')=>{
 if(!angles.includes(angle))throw Error('Choose '+angles.join(', '))
 const m=build(result.scene)
 try{return render(m,angle)}finally{m.dispose()}
}
function inspection(r,key){
 let part=r.parts.get(key)
 if(!part)throw Error('No part named '+key+'. Available IDs: '+[...r.parts.keys()].slice(0,30).join(', '))
 return {...part,node:r.scene.nodes.find(n=>n.id===key)}
}
function schema(properties={},required=[]){return {type:'object',properties,required,additionalProperties:false}}
const src={type:'string',description:'Complete N3 source. First call n3_spec for syntax.'}
const props={source:src,params:{type:'object',additionalProperties:{type:'number'},description:'Numeric parameter overrides in metres or bare counts.'}}
const api=[
 ['n3_spec','N3 modeling language reference.',schema()],
 ['n3_check','Compile in memory, run all assertions and report measured bounds or a line-numbered error.',schema(props,['source'])],
 ['n3_inspect','Read the generated part IDs or the bounds, placement target and node for a single ID.',schema({...props,id:{type:'string'}},['source'])],
 ['n3_preview','Render a PNG of the model using flat CPU shading. No files are written.',schema({...props,angle:{type:'string',enum:angles}},['source'])],
 ['n3_scene','Return the compiled scene for the Nexus viewer as JSON. No files are written.',schema(props,['source'])]
].map(([name,description,inputSchema])=>({name,description,inputSchema}))
function request(name,args){
 if(name==='n3_spec')return reference
 if(!api.some(a=>a.name===name))throw Error('Unknown tool')
 let r=compile(args.source,args.params)
 switch(name){
 case 'n3_check':return r.summary
 case 'n3_inspect':return args.id?inspection(r,args.id):[...r.parts.keys()]
 case 'n3_scene':return r.scene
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
   out.result={protocolVersion:['2024-11-05','2025-03-26','2025-06-18','2025-11-25'].includes(v)?v:'2025-11-25',serverInfo:{name:'n3',version:'0.1.0'},capabilities:{tools:{}}}
  }else if(a.method==='ping')out.result={}
  else if(a.method==='tools/list')out.result={tools:api}
  else if(a.method==='tools/call'){
   try{
    const val=request(a.params.name,a.params.arguments||{})
    out.result={content:[Buffer.isBuffer(val)?{type:'image',data:val.toString('base64'),mimeType:'image/png'}:{type:'text',text:typeof val==='string'?val:JSON.stringify(val)}]}
   }catch(e){out.result={isError:true,content:[{type:'text',text:JSON.stringify(report(e))}]}}
  }else out.error={code:-32601,message:'Unknown method'}
  send(out)
 }
}
async function cli(){
 let [verb,input,...args]=process.argv.slice(2)
 if(verb==='spec')return console.log(reference)
 if(verb==='mcp')return serve()
 if(!verb||verb==='--help')return console.log(usage)
 if(!input||!['check','build','inspect'].includes(verb))throw Error(usage)
 let set=Object.create(null),part,angle='perspective',dest=path.dirname(input),verbose=false
 for(let arg of args){
  if(arg.startsWith('--out='))dest=arg.slice(6)
  else if(arg.startsWith('--part='))part=arg.slice(7)
  else if(arg.startsWith('--view='))angle=arg.slice(7)
  else if(arg==='--verbose')verbose=true
  else{
   const m=/^([a-zA-Z][a-zA-Z0-9_]*)=([+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][-+]?\d+)?)(mm|cm|m|deg)?$/.exec(arg)
   if(!m||m[1] in set)throw Error('Invalid or duplicate argument: '+arg)
   set[m[1]]=Number(m[2])*(m[3]==='mm'?.001:m[3]==='cm'?.01:1)
  }
 }
 let r=compile(fs.readFileSync(input,'utf8'),set)
 let out={...r.summary}
 if(verbose)out.results=r.checks
 if(verb==='inspect')out.inspection=part?inspection(r,part):[...r.parts.keys()]
 if(verb==='build'){
  const base=path.join(dest,path.parse(input).name)
  const png=view(r,angle),bin=Buffer.from(await glb(r.scene))
  const files=[[base+'.nexus.json',JSON.stringify(r.scene,null,2)+'\n'],[base+'.glb',bin],[base+'.png',png]]
  for(const [p] of files)if(path.resolve(p)===path.resolve(input))throw Error('Choose a different output folder')
  fs.mkdirSync(dest,{recursive:true})
  for(const [p,data] of files){const tmp=p+'.'+process.pid+'.tmp';fs.writeFileSync(tmp,data,{flag:'wx'});fs.renameSync(tmp,p)}
  out.outputs=files.map(([p])=>p)
 }
 console.log(JSON.stringify(out,null,2))
}
if(require.main===module)cli().catch(e=>{console.error(JSON.stringify(report(e),null,2));process.exitCode=1})
export {compile,reference,view,request,glb}

