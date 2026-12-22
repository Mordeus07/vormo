const fs=require('node:fs'),assert=require('node:assert/strict'),path=require('node:path'),{spawnSync}=require('node:child_process')
const rel=name=>path.join(__dirname,name==='solidra.cjs'?'../dist':'../examples',name)
const {compile,view,glb,request}=require(rel('solidra.cjs'))
const load=key=>fs.readFileSync(rel(key+'.sdra'),'utf8')
const table=load('table'),speaker=load('speaker')
const counts={tables:0,speakers:0,checks:0,negativeTests:0,glbReads:0}
function near(a,b){assert(Math.abs(a-b)<1e-5,a+' does not equal '+b)}
function reject(src,code,params={},line){
 let err
 try{compile(src,params)}catch(e){err=e.report}
 assert.equal(err?.code,code,JSON.stringify({code,err,src:src.slice(0,60)}))
 if(line)assert.equal(err.line,line)
 if(line===19){assert.deepEqual(err.partLines,[18,13]);assert.deepEqual(err.moveFirstBy,[0,.002,0])}
 counts.negativeTests++
}
// Decode the GLB container independently. Compute bounds from actual vertex positions,
// matrices, quaternions and translations rather than trusting the compiler's reported bounds.
function unpack(buffer){
 const data=Buffer.from(buffer)
 assert.equal(data.toString('ascii',0,4),'glTF');assert.equal(data.readUInt32LE(4),2)
 assert.equal(data.readUInt32LE(8),data.length)
 const end=data.readUInt32LE(12)+20
 const json=JSON.parse(data.toString('utf8',20,end))
 const meshes=new Map()
 for(const node of json.nodes){
  if(node.mesh===undefined)continue
  assert.equal(node.scale,undefined);const m=node.matrix
  const [x,y,z,w]=node.rotation||[0,0,0,1],p=node.translation||[0,0,0]
  const lo=[Infinity,Infinity,Infinity],hi=lo.map(v=>-v)
  for(const prim of json.meshes[node.mesh].primitives){
   const acc=json.accessors[prim.attributes.POSITION],v=json.bufferViews[acc.bufferView]
   assert.equal(acc.componentType,5126);assert.equal(acc.type,'VEC3')
   for(let i=0;i<acc.count;i++){
    let k=end+8+(v.byteOffset||0)+(acc.byteOffset||0)+i*(v.byteStride||12)
    let a=data.readFloatLE(k),b=data.readFloatLE(k+4),c=data.readFloatLE(k+8)
    let tx=2*(y*c-z*b),ty=2*(z*a-x*c),tz=2*(x*b-y*a)
    let q=[a+w*tx+y*tz-z*ty,b+w*ty+z*tx-x*tz,c+w*tz+x*ty-y*tx]
    for(let j=0;j<3;j++){let t=m?m[j]*a+m[4+j]*b+m[8+j]*c+m[12+j]:q[j]+p[j];assert(Number.isFinite(t));lo[j]=Math.min(t,lo[j]);hi[j]=Math.max(t,hi[j])}
   }
  }
  meshes.set(node.name,{lo,hi})
 }
 counts.glbReads++
 return meshes
}
async function suite(){
 for(const width of [.58,1,1.6,2.2,3])for(const height of [.4,.6,.74,1.01,1.25])for(const depth of [.45,.75,1,1.35]){
  let r=compile(table,{width,height,depth})
  const nodes=unpack(await glb(r.scene))
  assert.equal(nodes.size,5)
  const top=nodes.get('top')
  near(top.hi[1],height);near(top.lo[0],-width/2);near(top.hi[2],depth/2)
  for(let i=0;i<2;i++)for(let j=0;j<2;j++){
   const leg=nodes.get('post_'+i+'_'+j)
   near(leg.lo[1],0);near(leg.hi[1],top.lo[1])
   near(leg.lo[0],i?width/2-.12:.07-width/2)
   near(leg.lo[2],j?depth/2-.12:.07-depth/2)
  }
  counts.tables++;counts.checks+=r.summary.checks
 }
 for(const width of [.24,.3,.4])for(const ratio of [1.6,1.95])for(const screws of [4,6,8,12]){
  let r=compile(speaker,{width,height:width*ratio,screws})
  let nodes=unpack(await glb(r.scene))
  assert.equal(nodes.size,24+4*screws)
  const cabinet=nodes.get('cabinet'),baffle=nodes.get('baffle')
  near(cabinet.lo[1],0);near(cabinet.hi[2],baffle.lo[2])
  for(let k of ['bass','high']){
   const seat=nodes.get(k+'_seat');near(seat.lo[2],baffle.hi[2])
   let radius=(seat.hi[0]-seat.lo[0])/2
   for(let i=0;i<screws;i++){
    let obj=nodes.get(k+'_bolt_'+i);near(obj.lo[2],seat.hi[2])
    let x=(obj.lo[0]+obj.hi[0])/2,y=(obj.lo[1]+obj.hi[1]-seat.lo[1]-seat.hi[1])/2
    near(x,.88*radius*Math.cos(2*Math.PI*i/screws));near(y,.88*radius*Math.sin(2*Math.PI*i/screws))
   }
  }
  counts.speakers++;counts.checks+=r.summary.checks
 }
 reject(table,'CONSTRAINT',{width:.1},9)
 reject(table,'PARAM',{widht:3})
 reject(table.replace('under top','under top gap 2mm'),'CONSTRAINT',{},19)
 reject(speaker,'CONSTRAINT',{height:.2})
 reject('box a (1,2,0)','DIMENSION')
 reject('box a (1,2,1) on missing','UNBOUND')
 reject('sphere s (1)\nsphere s (1)','DUPLICATE')
 reject('sphere s (1/0)','MATH')
 reject('sphere s (1) at (1,2,3) floor','PLACEMENT')
 reject('box s (1,1,1) round 2','ROUND')
 reject('repeat i in 10000 {\n box a (1,1,1)\n}','REPEAT')
 reject('repeat i in 2 {\n sphere a (1)','BLOCK')
 reject('box a (1,2,3)\nbox b (1,1,1)\ncheck clear a b','CONSTRAINT')
 reject('box a (1,2,3)\nbox b (1,1,1) on a\ncheck inside b a','CONSTRAINT')
 reject('let x = require("fs")','FUNCTION')
 reject('box base (1,1,1)\nsphere s (1) on base gap 1mm\ncheck touch s base','CONSTRAINT')
 let r=compile('extrude a (2cm) [(0,0),(.3,0),(.1,.2)] turn (20,70,30) floor\ntube b (1cm) [(0,0,0),(.5,.5,0),(1,.5,1)] on a\nsphere c (20mm) right b\nbox d (2,2,2) behind c\ncheck ground a\nassert a.top == b.bottom\nassert c.left == b.right\nassert d.front == c.back')
 let other=unpack(await glb(r.scene));near(other.get('a').hi[1],other.get('b').lo[1]);near(other.get('b').hi[0],other.get('c').lo[0]);near(other.get('c').lo[2],other.get('d').hi[2])
 let msg=(id,name,args)=>({id,jsonrpc:'2.0',method:'tools/call',params:{name,arguments:args}})
 let requests=[{id:1,jsonrpc:'2.0',method:'initialize',params:{protocolVersion:'2025-11-25'}},{jsonrpc:'2.0',method:'notifications/initialized'},{id:2,jsonrpc:'2.0',method:'tools/list'},msg(3,'solidra_spec',{}),msg(4,'solidra_check',{source:table}),msg(5,'solidra_inspect',{source:speaker,id:'bass_seat'}),msg(6,'solidra_preview',{source:speaker,angle:'side'}),msg(7,'solidra_scene',{source:table}),msg(8,'solidra_check',{source:table,params:{width:.05}}),msg(9,'solidra_render',{source:speaker,quality:'draft',look:'neon'})]
 let job=spawnSync(process.execPath,[rel('solidra.cjs'),'mcp'],{encoding:'utf8',input:requests.map(o=>JSON.stringify(o)).join('\n')+'\n'})
 assert.equal(job.status,0,job.stderr)
 const results=job.stdout.trim().split('\n').map(line=>JSON.parse(line).result)
 assert.equal(results.length,9);assert.equal(results[1].tools.length,7);assert(results[2].content[0].text.includes('cylinder'))
 let content=k=>JSON.parse(results[k-1].content[0].text)
 assert.equal(content(4).parts,5);assert.equal(content(5).target,'baffle');assert.equal(Buffer.from(results[5].content[0].data,'base64').toString('ascii',1,4),'PNG')
 assert.equal(content(7).nodes.length,5);assert.equal(content(8).code,'CONSTRAINT');assert(results[7].isError)
 assert.equal(content(9).look,'neon')
 assert.equal(results[8].content[1].mimeType,'image/png')
 assert.equal(Buffer.from(results[8].content[1].data,'base64').toString('ascii',1,4),'PNG')
 let res=compile(speaker)
 assert.deepEqual(res.scene,compile(speaker).scene)
 let bytes=s=>Buffer.byteLength(s.replaceAll('\r',''))
 console.log(JSON.stringify({passed:true,...counts,mcpToolsTested:7,speaker:{sourceBytes:bytes(speaker),minifiedCompiledJSONBytes:bytes(JSON.stringify(res.scene)),parts:res.summary.parts},measure:'Local geometric checks only. No Blender or language-model benchmark.'},null,2))
}
suite().catch(e=>{console.error(e);process.exitCode=1})

