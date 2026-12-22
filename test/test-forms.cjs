const assert=require('node:assert/strict')
const fs=require('node:fs')
const path=require('node:path')
const {spawnSync}=require('node:child_process')
const {initializeBooleans,compile,glb,studio}=require('../dist/solidra.cjs')
const {trianglesFromGLB,auditEdges,crossings}=require('./test-booleans.cjs')

const near=(a,b,tol=2e-6)=>assert(Math.abs(a-b)<=tol,'Expected '+b+' but got '+a)
function failure(source,code,message){
 let report
 try{compile(source)}catch(error){report=error.report}
 assert.equal(report?.code,code,JSON.stringify(report))
 assert(report.message.includes(message),report.message)
 assert(report.line>0)
 return report
}

const outline='profile roundRect [(-.04,-.02),(.04,-.02),(.05,-.01),(.05,.01),(.04,.02),(-.04,.02),(-.05,.01),(-.05,-.01)]'
const square='[(-.1,-.1),(.1,-.1),(.1,.1),(-.1,.1)]'
const strip='[(0,0),(.2,.04),(.4,0)]'
const solidLoft='section a at 0 '+square+'\nsection b at .3 '+square+'\nloft block [a,b]\ncheck watertight block\ncheck intersections block'
const sample=(axis,points)=>points.map(v=>v[axis])
const span=values=>Math.max(...values)-Math.min(...values)

async function test(){
 await initializeBooleans()
 const modelSource=fs.readFileSync(path.join(__dirname,'../examples/panel.sdra'),'utf8')
 const cases=[['default',{}],['wide',{width:1.68,length:1.44,shell:.0045}]]
 const models=[]
 for(const [variant,parameters] of cases){
  const model=compile(modelSource,parameters),parts=model.parts
  assert.equal(model.scene.nodes.length,3)
  assert.equal(model.summary.checks,13)
  const seam=model.checks.find(c=>c.what==='seam hood.end valance.start')
  near(seam.maxGapM,0);assert(seam.maxTangentAngleDeg<40)
  assert(model.checks.filter(c=>c.what.startsWith('intersections ')).every(c=>c.clear))
  const file=path.join(__dirname,'../dist/examples',variant,'panel.glb')
  const binary=fs.existsSync(file)?fs.readFileSync(file):await glb(model.scene)
  const hood=trianglesFromGLB(binary,'hood'),valance=trianglesFromGLB(binary,'valance'),trim=trianglesFromGLB(binary,'lower_trim')
  const closedEdges=[hood,valance,trim].map(auditEdges).reduce((a,b)=>a+b,0)
  const width=parameters.width??1.42,length=parameters.length??1.26,thickness=parameters.shell??.0032
  near(span(sample(0,hood.flat())),width)
  near(span(sample(2,[...hood,...valance].flat())),length)
  function seamPositions(tris,z){
   return [...new Set(tris.flat().filter(p=>Math.abs(p[2]-z)<1e-7).map(v=>JSON.stringify(v)))].sort()
  }
  const a=seamPositions(hood,length*.38),b=seamPositions(valance,length*.38)
  assert(a.length>=18)
  assert.deepEqual(a,b)
  // Read the two Y intersections on actual GLB triangles at four points inside the skin.
  for(const [x,z] of [[0,0],[width*.18,length*.11],[-width*.15,-length*.12],[width*.12,length*.43]]){
   const ys=crossings(z/length>.38?valance:hood,1,z,x)
   assert.equal(ys.length,2)
   near(ys[1]-ys[0],thickness)
  }
  assert(hood.flat().every(p=>p.every(Number.isFinite)))
  models.push({variant,widthMm:width*1000,lengthMm:length*1000,thicknessMm:thickness*1000,
   checks:model.summary.checks,triangles:model.summary.triangles,closedEdges,seamMatchedVertices:a.length,
   seamTangentAngleDeg:Math.round(seam.maxTangentAngleDeg*100)/100,verifiedThicknessSamples:4,
   sweepLengthMm:Math.round(parts.get('lower_trim').pathLengthM*1000)})
 }
 const upright=compile(outline+'\nsweep a roundRect along [(0,0,0),(0,.3,0),(.14,.63,0)] twist 40\ncheck watertight a\ncheck intersections a')
 assert.equal(upright.parts.get('a').twistDegrees,40)
 const straight=compile(outline+'\nsweep a roundRect along [(0,0,0),(0,0,.5)] steps 24 twist 90\ncheck watertight a\ncheck intersections a')
 const straightMesh=straight.scene.nodes[0].mesh
 const boundsAt=z=>{
  const points=[]
  for(let i=0;i<straightMesh.position.length;i+=3)if(Math.abs(straightMesh.position[i+2]-z)<1e-7)points.push(straightMesh.position.slice(i,i+3))
  return [span(sample(0,points)),span(sample(1,points))]
 }
 near(boundsAt(0)[0],.1);near(boundsAt(0)[1],.04)
 near(boundsAt(.5)[0],.04);near(boundsAt(.5)[1],.1)
 const open=compile('section a at 0 '+strip+'\nsection b at .3 '+strip+'\nsurface skin [a,b]\ncheck intersections skin')
 assert.equal(open.scene.nodes[0].doubleSided,true)
 const openGlb=Buffer.from(await glb(open.scene))
 const doc=JSON.parse(openGlb.toString('utf8',20,20+openGlb.readUInt32LE(12)))
 assert.equal(doc.materials[0].doubleSided,true)
 assert.equal(studio(open,'perspective','draft').png.toString('ascii',1,4),'PNG')
 const loft=compile(solidLoft)
 assert.equal(loft.parts.get('block').kind,'loft')
 const range=compile('section a at 0 '+square+'\nsection b at .3 '+square+'\nloft trimmed [a,b] range (.06,.24) smooth\ncheck watertight trimmed\ncheck intersections trimmed')
 const trimmed=trianglesFromGLB(await glb(range.scene),'trimmed').flat()
 near(Math.min(...sample(2,trimmed)),.06);near(Math.max(...sample(2,trimmed)),.24)
 const trimmedSkin=compile('section a at 0 '+strip+'\nsection b at .3 '+strip+'\nsurface trimmed [a,b] range (.06,.24) thickness .007\ncheck watertight trimmed\ncheck intersections trimmed')
 const sectionHits=crossings(trianglesFromGLB(await glb(trimmedSkin.scene),'trimmed'),1,.12,.1)
 near(sectionHits[1]-sectionHits[0],.007)
 const cut=compile(solidLoft+'\ncylinder bore (.025,.35) at (0,0,.15) turn (90,0,0)\nsubtract cut block [bore]\ncheck void cut from (0,0,-.01) to (0,0,.31) radius .02\ncheck watertight cut')
 assert(cut.parts.get('cut').cuts[0].removedM3>0)
 const loop=outline+'\nsweep loop roundRect along [(-.4,0,-.4),(.4,0,.4),(-.4,0,.4),(.4,0,-.4)] steps 70'
 const crossing=failure(loop+'\ncheck intersections loop','CONSTRAINT','intersections loop')
 assert(crossing.triangles.length===2)
 failure(outline+'\nsweep a roundRect along [(0,0,0),(0,1,0)] up (0,1,0)','FORM','parallel')
 failure(outline+'\nsweep a roundRect along [(0,0,0),(0,0,0),(1,0,0)]','FORM','collapsed segment')
 failure('profile crossed [(0,0),(.3,.3),(0,.3),(.3,0)]','FORM','intersecting edges')
 failure('section a at .3 '+square+'\nsection b at 0 '+square+'\nloft block [a,b]','FORM','must increase')
 failure('section a at 0 '+square+'\nsection b at .3 '+strip+'\nloft block [a,b]','FORM','same number')
 failure(modelSource.replace('nose,lip','crown,lip'),'CONSTRAINT','seam hood.end')
 failure(modelSource.replace('angle 30deg','angle 1deg'),'CONSTRAINT','seam hood.end')
 failure('section a at 0 '+strip+'\nsection b at .3 '+strip+'\nsurface skin [a,b]\ncheck watertight skin','CONSTRAINT','watertight skin')

 failure('section a at 0 '+square+'\nsection b at .3 '+square+'\nloft a1 [a,b] range (-.1,.2)','FORM','range must increase')
 const make=(id,method,params)=>JSON.stringify({jsonrpc:'2.0',id,method,params})
 const r=spawnSync(process.execPath,[path.join(__dirname,'../dist/solidra.cjs'),'mcp'],{encoding:'utf8',
  input:[make(1,'initialize',{protocolVersion:'2025-11-25'}),make(2,'tools/call',{name:'solidra_check',arguments:{source:modelSource,params:cases[1][1],verbose:true}})].join('\n')+'\n'})
 assert.equal(r.status,0,r.stderr)
 const [init,result]=r.stdout.trim().split('\n').map(line=>JSON.parse(line))
 assert.equal(init.result.serverInfo.version,require('../package.json').version)
 assert.equal(JSON.parse(result.result.content[0].text).checks,13)
 console.log(JSON.stringify({passed:true,models,twistDegreesMeasuredFromVertices:90,trimRangeVerified:true,invalidCases:10,mcpVerified:true},null,2))
}
test().catch(error=>{console.error(error);process.exitCode=1})

