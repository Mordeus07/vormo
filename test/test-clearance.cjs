const assert=require('node:assert/strict')
const fs=require('node:fs')
const path=require('node:path')
const {spawnSync}=require('node:child_process')
const {compile,initializeBooleans}=require('../dist/solidra.cjs')

const input=name=>fs.readFileSync(path.join(__dirname,'../examples',name+'.sdra'),'utf8')
const popup=input('popup'),limb=input('limb'),reach=input('reach')
const near=(actual,expected,tolerance,label)=>assert.ok(Math.abs(actual-expected)<=tolerance,label+': expected '+expected+', got '+actual)
const clearances=(source,params)=>compile(source,params).checks.filter(check=>check.what.startsWith('clearance'))
function failure(source,params,code='CONSTRAINT'){
 try{compile(source,params)}catch(error){
  assert.equal(error.report?.code,code,error.message)
  return error.report
 }
 assert.fail('Expected the clearance check to fail')
}
const reject=(source,message,code='CLEARANCE')=>assert.match(failure(source,{},code).message,message)

// A bar on a pivot. Its corner radius is known, and it points at the wall only for an instant.
const bar=(wall,min='1mm')=>`box bar (200mm,20mm,20mm) at (0,0,0)
box wall (10mm,300mm,20mm) at (${wall}mm+5mm,0,0)
rig r {
 joint j at (0,0,0) axis (0,0,1) limits (0,360)
}
attach bar to r.j
clip spin on r duration 1 {
 key j at 0 angle 90
 key j at 1 angle 270
}
check clearance spin [bar] [wall] min ${min}
`
// A small block crosses a thin plate in a fraction of the clip.
const bullet=(offset,range='')=>`box shot (4mm,4mm,4mm) at (-500mm,${offset},0)
box plate (1mm,100mm,100mm)
rig r {
 slide s at (0,0,0) axis (1,0,0) limits (0,1)
}
attach shot to r.s
clip fire on r duration 10 {
 key s at 0 distance 0
 key s at 7.311 distance 0
 key s at 7.313 distance 1
 key s at 10 distance 1
}
check clearance fire [shot] [plate] min 1mm${range}
`
const shell=target=>`box outer (100mm,100mm,100mm)
box cavity (80mm,80mm,80mm)
subtract hollow outer [cavity]
box solid (100mm,100mm,100mm)
box seed (10mm,10mm,10mm)
rig r {
 slide s at (0,0,0) axis (1,0,0) limits (-1,1)
}
attach seed to r.s
clip slip on r duration 1 {
 key s at 0 distance -20mm
 key s at 1 distance 20mm
}
check clearance slip [seed] [${target}] min 1mm
`

async function main(){
 await initializeBooleans()
 // Analytic minimum: wall face minus the corner radius sqrt(100² + 10²) mm.
 const radius=Math.hypot(.1,.01)
 const [swing]=clearances(bar(105))
 near(swing.clearanceM,.105-radius,6e-5,'Rotating corner')
 assert.ok(swing.provenM<=.105-radius+1e-7&&swing.provenM>.105-radius-6e-5)
 near(Math.abs(swing.time-.5),Math.asin(.01/radius)/Math.PI,.02,'Closest time')
 const hitWall=failure(bar(100.2,'.1mm'))
 assert.equal(hitWall.collision,true)
 assert.equal(hitWall.violations.length,2)
 assert.ok(hitWall.violations.every(([a,b])=>b>a&&b-a<.1))
 const close=failure(bar(101,'1mm'))
 assert.equal(close.collision,false)
 near(close.shortByM,.001-(.101-radius),6e-5,'Shortfall')

 const crossing=failure(bullet('0'))
 assert.equal(crossing.collision,true)
 near(crossing.firstViolation,7.312,.0002,'Brief crossing')
 near(clearances(bullet('55mm'))[0].clearanceM,.003,6e-5,'Near miss')
 near(clearances(bullet('0',' from 0 to 7.3'))[0].clearanceM,.4975,6e-5,'Limited interval')

 near(clearances(shell('hollow'))[0].clearanceM,.015,6e-5,'Inside a cavity')
 const buried=failure(shell('solid'))
 assert.equal(buried.collision,true)
 assert.deepEqual([buried.inside,buried.solid],['seed','solid'])
 const openTube=shell('pipe').replace('rig r {','tube pipe (60mm) [(-1,0,0),(1,0,0)]\nrig r {')
 assert.deepEqual(clearances(openTube)[0].openParts,['pipe'])

 // The gap equals the requirement for the whole stroke.
 const flush=bullet('0').replace('box plate (1mm,100mm,100mm)','box plate (1.2,4mm,4mm) at (0,-5mm,0)')
 near(clearances(flush)[0].clearanceM,.001,1e-7,'Constant gap')

 // Parts on one joint move together. A child joint only contributes its own motion.
 const nested=`box carrier (40mm,10mm,40mm)
box cam (10mm,10mm,10mm) at (0,12mm,0)
box post (4mm,10mm,4mm) at (12mm,12mm,0)
rig r {
 slide s at (0,0,0) axis (0,1,0) limits (0,5)
 joint j parent s at (0,12mm,0) axis (0,1,0) limits (0,360)
}
attach carrier to r.s
attach cam to r.j
clip go on r duration 1 {
 key s at 0 distance 0
 key s at 1 distance 5
 key j at 0 angle 0
 key j at 1 angle 90
}
check clearance go [cam] [post] min 1mm
attach post to r.s
`
 const [cam]=clearances(nested)
 near(cam.clearanceM,.01-Math.hypot(.005,.005),6e-5,'Nested cam')
 assert.ok(cam.distanceQueries<400,'Shared slide motion should cancel, used '+cam.distanceQueries)

 // IK marker and skin deformation.
 const marker=reach+'\nbox flag (10mm,10mm,10mm) at (52mm,290mm,0)\ncheck clearance track [cursor] [flag] min 5mm\n'
 near(clearances(marker)[0].clearanceM,.022-.0065,8e-5,'Marker path')
 const stop=limb+'\nbox stop (10mm,10mm,10mm) at (-120mm,190mm,0)\n'
 near(clearances(stop+'check clearance flex [arm] [stop] min 1mm from 0 to .2\n').at(-1).time,.2,.02,'Limb approach')
 const punched=failure(stop+'check clearance flex [arm] [stop] min 1mm\n')
 assert.deepEqual(punched.parts,['arm','stop'])
 assert.equal(punched.collision,true)

 // The accepted scanner and two sizes, then a lid that closes too early.
 for(const params of [{},{payload:.084},{payload:.04}]){
  const results=clearances(popup,params)
  assert.equal(results.length,4)
  assert.ok(results.every(result=>result.provenM>=result.requiredM-1e-5))
 }
 const early=failure(popup,{closeAt:3.2})
 assert.equal(early.line,popup.split('\n').findIndex(line=>line.startsWith('check clearance'))+1)
 assert.equal(early.collision,true)
 assert.ok(early.failedPairs>=3&&early.firstViolation>3.2&&early.firstViolation<4.1)
 const quiet=popup.split('\n').filter(line=>!line.startsWith('check clearance')).join('\n')
 for(const time of [0,5]){
  const pose=time?'from 4.5 to 5':'from 0 to 3.2'
  clearances(quiet+'\ncheck clearance deploy [cap] [lid] min 3mm '+pose+'\n',{closeAt:3.2})
 }

 const base=bar(105),line='check clearance spin [bar] [wall] min 1mm'
 const invalid=[
  [base.replace(line,'check clearance nope [bar] [wall] min 1mm'),/Unknown clip/,'UNBOUND'],
  [base.replace(line,'check clearance spin [bar] [bar] min 1mm'),/repeated/],
  [base.replace(line,'check clearance spin [bar] [] min 1mm'),/two part lists/],
  [base.replace(line,'check clearance spin [bar] [wall] min 0'),/positive/],
  [base.replace(line,line+' from .5 to .5'),/interval/],
  [base.replace(line,line+' from 0 to 2'),/interval/],
  [base.replace(line,'check clearance spin [bar] [zip_*] min 1mm'),/No parts match/,'UNBOUND'],
  [base.replace(line,line+' max 3mm'),/Unexpected/,'EXTRA'],
  [base.replace('attach bar to r.j','box other (1mm,1mm,1mm) at (1,1,1)\nattach other to r.j'),/No selected pair moves/],
  [base+'box chip (5mm,400mm,40mm) at (112mm,0,0)\nsubtract cut wall [chip]\n',/consumed/]
 ]
 for(const [source,message,code] of invalid)reject(source,message,code)

 const rpc={jsonrpc:'2.0',id:1,method:'tools/call',params:{name:'solidra_check',arguments:{source:popup,params:{closeAt:3.2}}}}
 const proc=spawnSync(process.execPath,[path.join(__dirname,'../dist/solidra.cjs'),'mcp'],{encoding:'utf8',input:JSON.stringify(rpc)+'\n'})
 assert.equal(proc.status,0,proc.stderr)
 const reply=JSON.parse(proc.stdout).result
 assert.equal(reply.isError,true)
 assert.equal(JSON.parse(reply.content[0].text).collision,true)
 console.log(JSON.stringify({passed:true,analyticCases:8,briefCrossingDetected:true,containment:true,sharedMotionCancelled:true,skinAndMarker:true,scannerVariants:3,rejectedCases:invalid.length,mcpVerified:true},null,2))
}
main().catch(error=>{console.error(error.report||error);process.exitCode=1})
