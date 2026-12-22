const assert=require('node:assert/strict')
const fs=require('node:fs')
const path=require('node:path')
const {spawnSync}=require('node:child_process')
const {initializeBooleans,compile,glb}=require('../dist/solidra.cjs')

function trianglesFromGLB(bytes,name){
 const data=Buffer.from(bytes)
 assert.equal(data.toString('ascii',0,4),'glTF')
 assert.equal(data.readUInt32LE(8),data.length)
 const end=20+data.readUInt32LE(12)
 const json=JSON.parse(data.toString('utf8',20,end)),bin=data.subarray(end+8)
 const node=json.nodes.find(n=>n.name===name)
 assert(node?.mesh!==undefined)
 assert(!node.matrix&&!node.translation&&!node.rotation&&!node.scale,'Derived mesh is baked in world coordinates')
 const output=[]
 for(const prim of json.meshes[node.mesh].primitives){
  const p=json.accessors[prim.attributes.POSITION],pv=json.bufferViews[p.bufferView]
  const ix=json.accessors[prim.indices],iv=json.bufferViews[ix.bufferView]
  assert.equal(p.componentType,5126)
  const vertex=id=>[0,1,2].map(k=>bin.readFloatLE((pv.byteOffset||0)+(p.byteOffset||0)+id*(pv.byteStride||12)+4*k))
  for(let i=0;i<ix.count;i+=3){
   const ids=[0,1,2].map(k=>{
    const start=(ix.byteOffset||0)+(iv.byteOffset||0)
    switch(ix.componentType){
     case 5121:return bin.readUInt8(start+i+k)
     case 5123:return bin.readUInt16LE(start+(i+k)*2)
     case 5125:return bin.readUInt32LE(start+(i+k)*4)
     default:assert.fail('Unexpected index type '+ix.componentType)
    }
   })
   output.push(ids.map(vertex))
  }
 }
 return output
}
function auditEdges(triangles){
 const edges=new Map()
 for(const face of triangles){
  const v=face.map(p=>p.join(','))
  assert.equal(new Set(v).size,3)
  for(let i=0;i<3;i++){
   const a=v[i],b=v[(i+1)%3],key=a<b?a+'|'+b:b+'|'+a
   const tally=edges.get(key)||[0,0]
   tally[0]++;tally[1]+=a<b?1:-1
   edges.set(key,tally)
  }
 }
 const invalid=[...edges.values()].filter(([count,winding])=>count!==2||winding!==0)
 assert.equal(invalid.length,0,'All welded edges must have two oppositely oriented incident faces')
 return edges.size
}
// This decoder projects triangles to the plane normal to the probe axis and
// interpolates the crossing coordinate. It does not use the compiler probe code.
function crossings(triangles,axis,u,v){
 const a=(axis+1)%3,b=(axis+2)%3,out=[]
 for(const [p,q,r] of triangles){
  const dx=q[a]-p[a],dy=q[b]-p[b],ex=r[a]-p[a],ey=r[b]-p[b]
  const det=dx*ey-dy*ex
  if(Math.abs(det)<1e-14)continue
  const x=u-p[a],y=v-p[b],s=(x*ey-y*ex)/det,t=(dx*y-dy*x)/det
  if(s>=-1e-7&&t>=-1e-7&&s+t<=1+1e-7)out.push(p[axis]+s*(q[axis]-p[axis])+t*(r[axis]-p[axis]))
 }
 return out.sort((n,m)=>n-m).filter((value,i,all)=>i===0||value-all[i-1]>1e-7)
}
const near=(a,b,tolerance=2e-6)=>assert(Math.abs(a-b)<tolerance,'Expected '+b+' but got '+a)
function bad(source,code,text){
 assert.throws(()=>compile(source),error=>error.report?.code===code&&error.report?.message.includes(text))
}
async function test(){
 await initializeBooleans()
 const src=fs.readFileSync(path.join(__dirname,'../examples/enclosure.sdra'),'utf8')
 const variants=[{}, {width:.224,depth:.148,height:.067,wall:.008,screw_radius:.003}]
 const results=[]
 for(let i=0;i<variants.length;i++){
  const model=compile(src,variants[i]),{width,depth,height,wall,screw_radius}=model.summary.parameters
  const part=model.parts.get('enclosure')
  assert.equal(part.cuts.length,13)
  assert(part.cuts.every(cut=>cut.removedM3>0))
  assert.equal(model.scene.nodes.length,3)
  assert.equal(model.checks.filter(c=>c.what==='void enclosure').length,29)
  assert(model.checks.some(c=>c.what==='watertight enclosure'&&c.boundaryEdges===0&&c.nonManifoldEdges===0))
  const dir=i===0?'default':'wide'
  const exported=path.join(__dirname,'../dist/examples',dir,'enclosure.glb')
  const data=fs.existsSync(exported)?fs.readFileSync(exported):await glb(model.scene)
  const triangles=trianglesFromGLB(data,'enclosure')
  assert.equal(triangles.length,model.scene.nodes.find(n=>n.id==='enclosure').mesh.index.length/3)
  const edges=auditEdges(triangles)

  // Rays parallel to +Y are indexed by world Z and X, respectively.
  const roofHits=(x,z)=>crossings(triangles,1,z,x)
  const blocked=(x,z)=>roofHits(x,z).some(y=>y>height-wall-.0008&&y<height+.0008)
  for(let level=-3;level<=3;level++)for(const x of [-width*.18,0,width*.18]){
   for(const dz of [-.00115,0,.00115])assert(!blocked(x,level*depth*.102+dz),'Vent roof is blocked')
  }
  const xEdge=width/2-wall-.006,zEdge=depth/2-wall-.006
  for(const sx of [-1,1])for(const sz of [-1,1]){
   for(const d of [-.75,0,.75])assert(!blocked(sx*xEdge+d*screw_radius,sz*zEdge),'Screw bore is blocked')
  }
  assert(blocked(0,depth*.102/2),'A roof web between vents was removed')
  // A +Z ray across the front enters material exactly at the pocket floor
  // and leaves to the interior at z = depth/2 - wall.
  for(const dx of [-width*.09,0,width*.09]){
   const z=crossings(triangles,2,-width*.21+dx,height*.49)
   near(z.at(-1),depth/2-.004)
   near(z.at(-2),depth/2-wall)
  }
  results.push({variant:dir,widthMm:Math.round(width*1000),compilerChecks:model.summary.checks,triangles:triangles.length,closedEdges:edges,verifiedVents:7,verifiedScrewHoles:4,recessDepthMm:4})
 }
 const shapes='box a (1,1,1)\nbox b (1,1,1) at (0.5,0,0)'
 const union=compile(shapes+'\nunion out [a,b]\ncheck watertight out')
 near(union.parts.get('out').volumeM3,1.5)
 assert.deepEqual(union.scene.nodes.map(n=>n.id),['out'])
 const common=compile(shapes+'\nintersect out [a,b]\ncheck watertight out')
 near(common.parts.get('out').volumeM3,.5)
 const hollow=compile('box a (1,1,1)\nbox b (.5,.5,.5)\nsubtract out a [b]\ncheck watertight out\ncheck void out from (0,0,0) to (.1,0,0)\ncheck solid out at (.4,0,0)')
 near(hollow.parts.get('out').volumeM3,.875)
 const chain=compile(shapes+'\nunion wide [a,b]\nbox c (.2,.2,2) at (0.24,0,0)\nsubtract out wide [c]\ncheck watertight out\ncheck void out from (.24,0,-.6) to (.24,0,.6) radius .07')
 near(chain.parts.get('out').volumeM3,1.46)
 bad('box a (1,1,1)\nbox b (1,1,1) at (3,0,0)\nsubtract out a [b]','BOOLEAN','did not remove measurable volume')
 bad('box a (1,1,1)\nbox b (1,1,1) at (3,0,0)\nintersect out [a,b]','BOOLEAN','no valid solid')
 bad('box a (1,1,1)\ntube b (.1) [(0,0,0),(0,1,0)]\nsubtract out a [b]','BOOLEAN','not a closed')
 bad(shapes+'\nsubtract out a [b]\ncheck void out from (-.25,0,-1) to (-.25,0,1)','CONSTRAINT','void out failed')
 bad(shapes+'\nsubtract out a [b]\ncheck solid out at (.24,0,0)','CONSTRAINT','solid out failed')
 bad(shapes+'\nsubtract out a [absent_*]','UNBOUND','No parts match')
 bad(shapes+'\nsubtract out a [b]\ncheck void out from (-.25,0,0) to (-.25,.1,0)','CONSTRAINT','void out failed')
 const rpc=(id,method,params)=>JSON.stringify({jsonrpc:'2.0',id,method,params})
 const command=[rpc(1,'initialize',{protocolVersion:'2025-11-25'}),rpc(2,'tools/call',
  {name:'solidra_check',arguments:{source:src,params:variants[1],verbose:true}})].join('\n')+'\n'
 const server=spawnSync(process.execPath,[path.join(__dirname,'../dist/solidra.cjs'),'mcp'],{input:command,encoding:'utf8'})
 assert.equal(server.status,0,server.stderr)
 const [init,checked]=server.stdout.trim().split('\n').map(line=>JSON.parse(line))
 assert.equal(init.result.serverInfo.version,require('../package.json').version)
 const report=JSON.parse(checked.result.content[0].text)
 assert.equal(report.checks,48)
 assert.equal(report.results.filter(check=>check.what==='void enclosure').length,29)
 console.log(JSON.stringify({passed:true,variants:results,booleanCases:4,rejectedCases:7,mcpVerified:true},null,2))
}
module.exports={trianglesFromGLB,auditEdges,crossings}
if(require.main===module)test().catch(error=>{console.error(error);process.exitCode=1})

