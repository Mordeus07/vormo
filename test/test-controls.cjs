const assert=require('node:assert/strict')
const {compile,studio,finishGLB,glb}=require('../dist/solidra.cjs')
function expectReport(text,code){
  try{compile(text)}catch(error){
    assert.equal(error.report?.code,code,error.message)
    return error.report
  }
  assert.fail('Expected '+code)
}
function decode(bytes){
  const end=20+bytes.readUInt32LE(12)
  return [JSON.parse(bytes.toString('utf8',20,end)),bytes.subarray(end+8)]
}
async function test(){
  const parts=[
    'box block (1, .6, .5) bevel .03',
    'sphere ball (.3) on block',
    'cylinder peg (.15,.18) right block',
    'ring loop (.2,.04) left block'
  ].join('\n')
  const counts=['low','standard','high'].map(detail=>compile('detail '+detail+'\n'+parts).summary.triangles)
  assert(counts[0]<counts[1]&&counts[1]<counts[2])
  assert.equal(compile(parts).summary.triangles,counts[1])
  assert.equal(compile('detail low\nsphere s (.3) detail high').summary.triangles,
    compile('detail high\nsphere s (.3)').summary.triangles)
  const budget=expectReport('budget triangles '+counts[0]+'\n'+parts,'TRIANGLE_BUDGET')
  assert.equal(budget.triangles,counts[1])
  assert.equal(budget.limit,counts[0])
  assert.equal(budget.line,1)
  assert.equal(compile('budget triangles '+counts[0]+'\ndetail low\n'+parts).summary.triangles,counts[0])
  const path='tube handle (.028) [(-.3,0,0),(-.3,.18,0),(0,.29,0),(.31,.18,0),(.31,0,0)] detail high'
  const open=expectReport(path+'\ncheck watertight handle','CONSTRAINT')
  assert.equal(open.boundaryEdges,48)
  assert.equal(open.partLine,1)
  assert(open.hint.includes('cap'))
  const closed=compile(path+' cap\ncheck watertight handle').checks[0]
  assert(closed.watertight)
  assert.equal(closed.boundaryEdges,0)
  assert.equal(closed.shells,1)
  const lathe='lathe part [(0,-.2),(.12,-.2),(.12,.2),(0,.2)]\ncheck watertight part'
  assert(compile(lathe).checks[0].watertight)
  const insideOut=expectReport('lathe part [(0,.2),(.12,.2),(.12,-.2),(0,-.2)]\ncheck watertight part','CONSTRAINT')
  assert.equal(insideOut.nonPositiveShells,1)

  expectReport('mat m chrome gloss .1 rough .2\nbox a (1,1,1) m','MATERIAL')
  expectReport('mat m brushed texture 2048\nbox a (1,1,1) m','RANGE')
  expectReport('detail ultra\nsphere a (1)','DETAIL')
  expectReport('ao 1.1\nsphere a (1)','RANGE')

  const model=`look studio
shadows soft
ao .75
mat metalwork brushed #d4d8dd gloss .7 anisotropy .8 grain_angle 32 scratches .5 bump 2 texture 256
box base (1,.2,1) metalwork floor bevel .04
sphere ball (.34) metalwork on base`
  const material=compile(model)
  assert(Math.abs(material.scene.nodes[0].rough-.3)<1e-9)
  const normal=studio(material,'perspective','draft').png
  const alternate=(a,b)=>studio(compile(model.replace(a,b)),'perspective','draft').png
  assert(!normal.equals(alternate('anisotropy .8','anisotropy 0')))
  assert(!normal.equals(alternate('grain_angle 32','grain_angle -65')))
  assert(!normal.equals(alternate('scratches .5','scratches 0')))
  assert(!normal.equals(alternate('bump 2','bump 0')))
  assert(!normal.equals(alternate('ao .75','ao 0')))
  const [doc,bin]=decode(finishGLB(await glb(material.scene),material.scene,material.stage))
  const extension='KHR_materials_anisotropy'
  assert(doc.extensionsUsed.includes(extension))
  const pbr=doc.materials.find(m=>m.name==='brushed')
  assert.equal(pbr.extensions[extension].anisotropyStrength,.8)
  assert(Math.abs(pbr.extensions[extension].anisotropyRotation-32*Math.PI/180)<1e-9)
  assert.equal(pbr.normalTexture.scale,2)
  for(const image of doc.images){
    const view=doc.bufferViews[image.bufferView]
    assert.equal(bin.readUInt32BE(view.byteOffset+16),256)
    assert.equal(bin.readUInt32BE(view.byteOffset+20),256)
  }
  console.log(JSON.stringify({passed:true,triangles:{low:counts[0],standard:counts[1],high:counts[2]},
    tube:{openEdges:open.boundaryEdges,cappedEdges:closed.boundaryEdges},
    invertedLatheDetected:true,appearanceExport:{maps:doc.images.length,resolution:256,anisotropy:.8,normalScale:2}},null,2))
}
test().catch(error=>{console.error(error);process.exitCode=1})

