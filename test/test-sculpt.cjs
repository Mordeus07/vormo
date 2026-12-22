const assert=require('node:assert/strict')
const fs=require('node:fs')
const path=require('node:path')
const {spawnSync}=require('node:child_process')
const {initializeBooleans,compile,glb}=require('../dist/solidra.cjs')
const {trianglesFromGLB,auditEdges,crossings}=require('./test-booleans.cjs')
const at=(...files)=>path.join(__dirname,'../dist/examples',...files)
const text=file=>fs.readFileSync(path.join(__dirname,'../examples',file),'utf8')
function reject(source,code,message,parameters={}){
 let report
 try{compile(source,parameters)}catch(error){report=error.report}
 assert.equal(report?.code,code,JSON.stringify(report))
 assert(report.message.includes(message),report.message)
 return report
}
function readOBJ(file){
 const vertices=[],faces=[]
 for(const line of fs.readFileSync(file,'utf8').split(/\r?\n/)){
  if(line.startsWith('v '))vertices.push(line.slice(2).trim().split(/ +/).map(Number))
  if(line.startsWith('f '))faces.push(line.slice(2).trim().split(/ +/).map(value=>Number(value)-1))
 }
 return {vertices,faces}
}
async function verifyFiles(compiled,id,folder,name){
 const expected=compiled.editable.get(id),objFile=at(folder,name+'.obj')
 if(fs.existsSync(objFile)){
  assert.deepEqual(readOBJ(objFile),expected)
  const sidecar=JSON.parse(fs.readFileSync(at(folder,name+'.topology.json'),'utf8'))
  assert.deepEqual(sidecar.meshes,[{id,...expected}])
 }
 const file=at(folder,name+'.glb')
 const triangles=trianglesFromGLB(fs.existsSync(file)?fs.readFileSync(file):await glb(compiled.scene),id)
 assert.equal(triangles.length,compiled.summary.triangles)
 const exported=triangles.flat()
 let i=0
 for(const f of expected.faces){
  const order=f.length===4?[0,1,2,0,2,3]:[0,1,2]
  for(const k of order)assert.deepEqual(exported[i++].map(n=>n===0?0:n),expected.vertices[f[k]].map(n=>Math.fround(n)||0))
 }
 return {triangles,closedEdges:auditEdges(triangles)}
}
// A scanline fill on triangles read back from the binary files. It uses a
// different rasterization method and resolution from the compiler silhouette.
function exportedSilhouettes(a,b){
 const results={},size=192
 for(const [label,angle] of [['front',0],['side',90],['threeQuarter',38],['oppositeQuarter',-38]]){
  const r=angle*Math.PI/180,cos=Math.cos(r),sin=Math.sin(r)
  const p=tris=>tris.map(t=>t.map(([x,y,z])=>[x*cos-z*sin,y]))
  const first=p(a),second=p(b)
  let loX=Infinity,loY=Infinity,hiX=-Infinity,hiY=-Infinity
  for(const tris of [first,second])for(const t of tris)for(const [x,y] of t){
   loX=Math.min(loX,x);loY=Math.min(loY,y);hiX=Math.max(hiX,x);hiY=Math.max(hiY,y)
  }
  const scale=(size-10)/Math.max(hiX-loX,hiY-loY)
  const raster=triangles=>{
   const mask=new Uint8Array(size*size)
   for(const tri of triangles){
    const pts=tri.map(([x,y])=>[5+(x-loX)*scale,5+(y-loY)*scale])
    const yLo=Math.max(0,Math.ceil(Math.min(...pts.map(p=>p[1]))-.5))
    const yHi=Math.min(size-1,Math.floor(Math.max(...pts.map(p=>p[1]))-.5))
    for(let row=yLo;row<=yHi;row++){
     const y=row+.5,intersections=[]
     for(let i=0;i<3;i++){
      const [x1,y1]=pts[i],[x2,y2]=pts[(i+1)%3]
      if(y>=Math.min(y1,y2)&&y<Math.max(y1,y2))intersections.push(x1+(y-y1)/(y2-y1)*(x2-x1))
     }
     if(intersections.length!==2)continue
     const from=Math.max(0,Math.ceil(Math.min(...intersections)-.5)),to=Math.min(size-1,Math.floor(Math.max(...intersections)-.5))
     for(let col=from;col<=to;col++)mask[row*size+col]=1
    }
   }
   return mask
  }
  const one=raster(first),two=raster(second)
  let intersection=0,union=0
  for(let i=0;i<one.length;i++){intersection+=one[i]&two[i];union+=one[i]|two[i]}
  results[label]=intersection/union
 }
 return {resolution:[size,size],minimumIoU:Math.min(...Object.values(results)),views:results}
}
const tetra=`mesh base {
 vertex (0,0,0)
 vertex (.1,0,0)
 vertex (0,.1,0)
 vertex (0,0,.1)
 face [0,2,1]
 face [0,1,3]
 face [0,3,2]
 face [1,2,3]
}`

async function test(){
 await initializeBooleans()
 const source=text('bust.sdra'),detailed=compile(text('portrait.sdra')),low=compile(source)
 assert.equal(detailed.parts.get('portrait').faces,8272)
 assert.equal(low.parts.get('bust').quads,2068)
 assert.equal(low.parts.get('bust').triangleFaces,0)
 assert.equal(low.parts.get('bust').faceBudget,2150)
 assert.equal(low.scene.nodes.length,1)
 assert.deepEqual(low.editable.get('portrait'),detailed.editable.get('portrait'))
 const before=await verifyFiles(detailed,'portrait','reference','portrait')
 const after=await verifyFiles(low,'bust','retopo','bust')
 const shape=exportedSilhouettes(before.triangles,after.triangles)
 assert(shape.minimumIoU>=.98)
 let maxLandmarkM=0
 for(const [x,y] of [[0,.209],[0,.184],[.029,.232],[-.04,.216],[.051,.19],[.08,.064],[0,.296]]){
  const a=crossings(before.triangles,2,x,y),b=crossings(after.triangles,2,x,y)
  assert(a.length&&b.length,'Missing landmark sample')
  const delta=Math.abs(a.at(-1)-b.at(-1))
  assert(delta<.004,'Exported landmark deviation exceeds 4 mm')
  maxLandmarkM=Math.max(maxLandmarkM,delta)
 }
 const deviation=low.checks.find(c=>c.what.startsWith('deviation '))
 assert(deviation.sampledMaxM<.004)
 assert(deviation.resultToSource.samples>6000&&deviation.sourceToResult.samples>24000)

 const edited=compile(tetra+'\nsplit subdiv base edge (0,1)\nsculpt changed subdiv {\n vertex 4 at (.045,-.003,0)\n}\ncheck watertight changed')
 assert.equal(edited.parts.get('subdiv').insertedVertex,4)
 assert.equal(edited.parts.get('changed').faces,6)
 assert.deepEqual(edited.editable.get('changed').vertices[4],[.045,-.003,0])
 const mirrored=compile('cage original rings 8 [(0,.05,.03,0),(.07,.05,.03,0),(.15,.04,.028,0)]\nregion sides at (.05,.07,0) radius (.012,.026,.012) mirror x\nsculpt moved original {\n move sides by (.008,0,0)\n}\ncheck watertight moved')
 const ring=mirrored.editable.get('moved').vertices
 assert(Math.abs(ring[10][0]-.058)<1e-9&&Math.abs(ring[14][0]+.058)<1e-9)
 const firstTip='\nregion tip at (.1,0,0) radius (.03,.03,.03)'
 const smooth=compile(tetra+firstTip+'\nsculpt out base {\n smooth tip strength .3 steps 1\n}\ncheck watertight out')
 assert.deepEqual(smooth.editable.get('out').vertices[1].map(n=>Math.round(n*1000)),[70,10,10])
 const inflate=compile(tetra+firstTip+'\nsculpt out base {\n inflate tip by .004\n}\ncheck watertight out')
 assert(Math.abs(Math.hypot(...inflate.editable.get('out').vertices[1].map((v,i)=>v-[.1,0,0][i]))-.004)<1e-8)
 const adapted=compile('cage base rings 8 [(0,.06,.04,0),(.08,.06,.04,0),(.16,.05,.033,0)]\nsubdivide fine base steps 2\nretopo out fine guide base budget 128\ncheck watertight out')
 assert.equal(adapted.parts.get('out').guideSubdivisions,1)
 assert.equal(adapted.parts.get('out').faces,112)

 reject(source,'SCULPT','Guide exceeds', {face_budget:1000})
 reject(source,'CONSTRAINT','deviation', {surface_tolerance:.0001})
 reject(source,'CONSTRAINT','silhouette', {silhouette_target:.99999})
 reject(tetra+'\nsplit edited base edge (2,8)','SCULPT','do not form')
 reject(tetra.replace('face [0,2,1]','face [0,1,2]'),'SCULPT','consistently wound')
 reject(tetra+'\nregion empty at (5,5,5) radius (.1,.1,.1)\nsculpt out base {\n move empty by (.01,0,0)\n}','SCULPT','did not contain')
 reject(tetra+'\nsculpt out base {\n vertex 11 at (0,0,0)\n}','SCULPT','Unknown vertex')

 const rpc=(id,method,params)=>JSON.stringify({jsonrpc:'2.0',id,method,params})
 const processResult=spawnSync(process.execPath,[path.join(__dirname,'../dist/solidra.cjs'),'mcp'],{encoding:'utf8',
  input:[rpc(1,'initialize',{protocolVersion:'2025-11-25'}),rpc(2,'tools/call',{name:'solidra_topology',arguments:{source,id:'bust',face:720}})].join('\n')+'\n'})
 assert.equal(processResult.status,0,processResult.stderr)
 const [init,reply]=processResult.stdout.trim().split('\n').map(line=>JSON.parse(line))
 assert.equal(init.result.serverInfo.version,require('../package.json').version)
 assert.equal(JSON.parse(reply.result.content[0].text).vertices.length,4)
 console.log(JSON.stringify({passed:true,referenceFaces:8272,resultFaces:2068,resultTriangles:low.summary.triangles,
  budget:2150,referenceClosedEdges:before.closedEdges,resultClosedEdges:after.closedEdges,
  sampledDeviation:deviation,exportedSilhouettes:shape,exportedLandmarks:{samples:7,maxDifferenceM:maxLandmarkM},
  editTests:5,rejectedCases:7,mcpVerified:true},null,2))
}
test().catch(error=>{console.error(error);process.exitCode=1})

