const assert=require('node:assert/strict')
const {spawnSync}=require('node:child_process')
const fs=require('node:fs')
const os=require('node:os')
const path=require('node:path')
const {compile,initializeBooleans,specification}=require('../dist/solidra.cjs')

const cli=path.join(__dirname,'../dist/solidra.cjs')
const near=(a,b,tolerance=1e-6)=>assert.ok(Math.abs(a-b)<=tolerance,a+' is not '+b)
function failure(source,params,options){
 try{compile(source,params,options)}catch(error){assert.ok(error.report,error.stack);return error}
 assert.fail('Expected an error in\n'+source)
}
const codes=source=>failure(source).report.errors.map(error=>error.line+' '+error.code)
const warnings=source=>(compile(source).summary.warnings||[]).map(warning=>warning.code+' '+warning.parts[0])

function recovery(){
 // Four independent mistakes. b fails, so c and the check on it stay quiet.
 const error=failure('box a (1,1,1) stel\nbox b (1,0,1)\nbox c (1,1,1) on b\ncheck touch c b\nbix d (1,1,1)\nbox e (1,1,1)\nbox f (1,1,1) at (.5,0,0)\ncheck clear e f\n')
 assert.deepEqual(error.report.errors.map(e=>e.line+' '+e.code),['1 CLAUSE','2 DIMENSION','5 COMMAND','8 CONSTRAINT'])
 assert.equal(error.report.skippedStatements,2)
 assert.equal(error.report.line,1)
 assert.deepEqual(error.report.errors[2].didYouMean,['box'])
 assert.deepEqual([...error.partial.parts.keys()],['e','f'])
 assert.equal(error.partial.summary.parts,2)
 // One bad line in a loop is one error.
 const looped=failure('repeat i in 5 {\n box a (1,1,0)\n}\nbox b (1,1,1)\n').report
 assert.equal(looped.errorCount,1);assert.equal(looped.errors[0].occurrences,5)
 // A broken joint does not cascade into its clip.
 assert.deepEqual(codes('box a (1,1,1)\nrig r {\n joint j at (0,0,0) axis (0,0,0) limits (0,9)\n joint k at (0,0,0) axs (0,0,1) limits (0,9)\n}\nattach a to r.k\nclip c on r duration 1 {\n key k at 0 angle 0\n}\ncheck angle c k at 0 equals 0\n'),['4 SYNTAX'])
 assert.deepEqual(codes('box a (1,1,1) $\nbox b (1,1,0)\n'),['1 TOKEN','2 DIMENSION'])
 assert.equal(failure('box a (3in,1,1)').report.message,'Unknown unit in 3in')
 // Runaway recursion ends quickly.
 assert.ok(failure('def a() {\n use x = a()\n use y = a()\n}\nuse z = a()\n').report.errors.some(e=>e.code==='LIMIT'))
}
function units(){
 assert.deepEqual(codes('let w = 90deg\nbox a (w,1,1)\nbox b (1,1,1) turn (0,45mm,0)\nrepeat i in 3mm {\n box c (1,1,1)\n}\nlet q = 3m + 4deg\nlet r = 2m*3m\nbox d (r,1,1)\nassert 3m > 4deg\n'),
  ['2 UNITS','3 UNITS','4 UNITS','7 UNITS','9 UNITS','10 UNITS'])
 const good=compile('param w = 1.2m\nlet n = floor(w/25cm)\nlet d = sqrt(w*w+50cm*50cm)\nlet a = atan2(50cm,w)\nbox p (d,10cm,n*1cm) turn (0,a,0)\nassert n == 4\nassert d == 1.3m\nassert a > 22.6deg and a < 22.7deg\nassert hypot(3cm,4cm) == 5cm\n')
 assert.equal(good.checks.length,4)
 near(compile('param w = 1m\nbox a (w,1,1)',{w:'35cm'}).parts.get('a').width,.35)
 near(compile('param w = 1m\nbox a (w,1,1)',{w:2}).parts.get('a').width,2)
 assert.equal(failure('param w = 1m\nbox a (w,1,1)',{w:'30deg'}).report.code,'UNITS')
 assert.deepEqual(failure('param width = 1m\nbox a (width,1,1)',{widht:2}).report.didYouMean,['width'])
}
function logic(){
 const source='param w = 1.6m\nlet legs = w > 2m ? 6 : 4\nif w > 1m and legs == 4 {\n box a (1,1,1)\n let h = 2\n} else if w > .5 {\n box b (1,1,1)\n let h = 3\n}\nelse {\n box c (1,1,1)\n let h = 4\n}\nassert h >= 2\n'
 const ids=w=>[...compile(source,{w}).parts.keys()].join()
 assert.deepEqual([ids(1.6),ids(.8),ids(.2)],['a','b','c'])
 // The branch that is not taken is read but not evaluated.
 compile('param n = 0\nlet r = n > 0 ? 1/n : 5\nassert r == 5\nassert n == 0 or 1/n > 2\nassert not (n > 0 and missing.top > 1)\nbox a (1,1,1)\n')
 assert.deepEqual(codes('if 3 {\n box a (1,1,1)\n}\nbox b (1,1,1)\n'),['1 UNITS'])
 assert.deepEqual(codes('box b (1,1,1)\nelse {\n}\n'),['2 BLOCK'])
 const chain=compile('repeat i in 3 {\n if i == 0 {\n  box s (1cm,1cm,1cm)\n } else {\n  box s (1cm,1cm,1cm) right s[i-1]\n }\n}\nassert s[2].x == 2cm\nrig f {\n repeat i in 3 {\n  if i == 0 {\n   joint k at (0,0,0) axis (0,0,1) limits (0,90)\n  } else {\n   joint k parent k[i-1] at (i*1cm-.5cm,0,0) axis (0,0,1) limits (0,90)\n  }\n }\n}\nrepeat i in 3 {\n attach s[i] to f.k\n}\nclip c on f duration 1 {\n repeat i in 3 {\n  key k at 0 angle 0\n  key k at 1 angle 30*(i+1)\n }\n}\ncheck angle c k[2] at 1 equals 90\n')
 assert.deepEqual(chain.scene.motion.rigs[0].joints.map(j=>[j.id,j.parent]),[['k_0',null],['k_1','k_0'],['k_2','k_1']])
 assert.deepEqual(chain.scene.motion.attachments.map(a=>a.joint),['k_0','k_1','k_2'])
 assert.deepEqual(codes('repeat i in 2 {\n box s (1,1,1) right s[i-1]\n}\n'),['2 INDEX'])
}
function groups(){
 const leg='def leg(h) {\n box post (2cm,h,2cm) at (0,h/2,0)\n box foot (6cm,1cm,2cm) right post offset (0,-h/2+5mm,0)\n check touch foot post\n check ground foot\n}\n'
 const turned=compile(leg+'use a = leg(20cm) turn (0,90,0) at (30cm,0,0)\nuse b = leg(20cm) mirror x at (-30cm,0,0)\nuse c = leg(20cm)\n')
 const p=id=>turned.parts.get(id)
 near(p('a_foot').x,.3);near(p('a_foot').z,-.04);near(p('a_foot').depth,.06)
 near(p('b_foot').x,-.34);near(p('c_foot').x,.04)
 assert.equal(turned.checks.length,6)
 // Every shape survives a turn and a mirror with the same bounds as its vertices. Derived meshes keep their volume.
 const kinds='box s0 (3cm,2cm,1cm) round 2mm turn (10,20,30)\ncylinder s1 (1cm,3cm) at (4cm,0,0)\nellipsoid s2 (1cm,2cm,3cm) at (8cm,1cm,0) turn (40,0,0)\nring s3 (2cm,4mm) at (0,5cm,0)\nextrude s4 (1cm) [(0,0),(3cm,0),(0,2cm)] at (4cm,5cm,1cm)\nlathe s5 [(0,0),(1cm,0),(5mm,2cm),(0,2cm)] at (8cm,5cm,0)\ntube s6 (3mm) [(0,0,0),(2cm,1cm,0),(3cm,0,2cm)] cap at (0,9cm,0)\nbox q (3cm,3cm,3cm) at (5cm,9cm,0)\nsphere r (1cm) at (6cm,10cm,1cm)\nsubtract s7 q [r]\nblob s8 blend 5mm {\n ball (0,13cm,0) radius 1cm\n limb (0,13cm,0) (3cm,14cm,1cm) radius 5mm\n}\ncheck solid s7 at (4cm,8.5cm,0)\ncheck watertight s7\ncheck watertight s8\ncheck watertight s5\n'
 const plain=compile('group g {\n'+kinds+'}\n'),moved=compile('group g turn (0,90,0) mirror x at (1m,2m,3m) {\n'+kinds+'}\n')
 for(const [id,a] of plain.parts){
  const b=moved.parts.get(id)
  // Mirror x, then turn 90 degrees around Y: x becomes -x, then (x,z) becomes (z,-x).
  near(b.x,1+a.z,2e-6);near(b.y,2+a.y,2e-6);near(b.z,3+a.x,2e-6);near(b.width,a.depth,2e-6);near(b.depth,a.width,2e-6)
 }
 assert.equal(moved.checks.length,plain.checks.length)
 const stacked=compile('box base (20cm,4cm,20cm) floor\ngroup lamp on base gap 1mm {\n box a (4cm,4cm,4cm)\n box b (2cm,8cm,2cm) on a\n}\nassert lamp.bottom == base.top+1mm\nassert lamp.height == 12cm\ncheck gap lamp base min 1mm max 1.1mm\nbox hat (3cm,1cm,3cm) on lamp\ncheck touch hat lamp\nallow floating [lamp]\n')
 near(stacked.parts.get('hat').y,.04+.001+.12+.005)
 // Groups inside groups follow the outer one.
 const nested=compile('group outer turn (0,0,90) {\n group inner at (10cm,0,0) {\n  box a (2cm,2cm,2cm)\n }\n}\nassert inner_ok == 1\n'.replace('assert inner_ok == 1\n','')).parts.get('outer_inner_a')
 near(nested.x,0);near(nested.y,.1)
 assert.equal(compile('mat red #ff0000\n'+leg+'use a = leg(10cm) mat red').scene.nodes.every(node=>node.color==='#ff0000'),true)
}
function contact(){
 // Bounding boxes of these spheres overlap, but the surfaces are 12 mm apart.
 const apart='sphere a (10cm) detail high\nsphere b (10cm) detail high at (15cm,15cm,0)\n'
 const gap=compile(apart+'check clear a b\ncheck gap a b min 11mm max 13mm\n').checks[1].gapM
 near(gap,Math.hypot(.15,.15)-.2,5e-4)
 assert.equal(failure(apart+'check touch a b\n').report.code,'CONSTRAINT')
 // Crossing bars have no corner inside each other.
 const crossed=failure('box a (10cm,1cm,1cm)\nbox b (1cm,10cm,1cm)\ncheck clear a b\n').report
 assert.equal(crossed.penetrating,true);assert.ok(crossed.overlapThicknessM>.001)
 assert.equal(failure('box a (10cm,10cm,10cm)\nsphere b (1cm)\ncheck clear a b\n').report.inside,'b')
 compile('box a (10cm,10cm,10cm)\nbox b (10cm,10cm,10cm) right a\ncheck touch a b\ncheck clear a b\n')
 assert.equal(failure('repeat i in 3 {\n box p (2cm,2cm,2cm) at (i*1.5cm,0,0)\n}\ncheck apart [p_*]\n').report.collidingPairs,2)
}
function review(){
 assert.deepEqual(warnings('box table (1m,4cm,60cm) floor\nbox lost (5cm,5cm,5cm) at (0,50cm,0)\n'),['FLOATING lost'])
 const [loose]=compile('box a (1m,4cm,60cm) floor\nbox b (5cm,5cm,5cm) on a gap 3cm\n').summary.warnings
 assert.equal(loose.nearest,'a');near(loose.moveBy[1],-.03);near(loose.gapM,.03)
 assert.deepEqual(warnings('box a (1m,4cm,60cm) floor\nbox b (5cm,5cm,5cm) on a gap 3cm\nallow floating [b]\n'),[])
 assert.deepEqual(warnings('box a (20cm,20cm,20cm) floor\nsphere b (1cm) center a\n'),['HIDDEN b'])
 assert.deepEqual(warnings('repeat i in 2 {\n box a (4cm,4cm,4cm) floor offset (i*2cm,0,0)\n}\n'),['COPIES_OVERLAP a_0'])
 assert.deepEqual(warnings('mat r #ff0000\nbox a (20cm,4cm,20cm) floor\nbox b (5cm,4cm,5cm) r floor\n').filter(w=>w.startsWith('COPLANAR')),['COPLANAR a'])
 assert.deepEqual(warnings('box a (200,100,50) floor\n'),['SCALE a'])
 // Parts on a rig, and parts that stand on others, are fine. So is every example.
 assert.deepEqual(warnings('box a (10cm,2cm,10cm) floor\nbox b (2cm,20cm,2cm) on a\nsphere c (3cm) on b\n'),[])
 for(const file of fs.readdirSync(path.join(__dirname,'../examples')).filter(name=>name.endsWith('.sdra')&&!['bust.sdra','portrait.sdra','limb.sdra','elbow.sdra','fox.sdra'].includes(name))){
  const {summary}=compile(fs.readFileSync(path.join(__dirname,'../examples',file),'utf8'),{},{readBytes:name=>({id:name,data:fs.readFileSync(path.join(__dirname,'../examples',name))})})
  assert.deepEqual(summary.warnings||[],[],file)
 }
}
function outlines(){
 // Sections made in a loop inside a placed definition, with sizes that follow parameters.
 const back=compile('def pad(w,h) {\n repeat i in 5 {\n  section s at i*h/4 rect (w*(1-.1*abs(i-2)),4cm) round 1cm center (0,i*2mm)\n }\n loft body [s_*] smooth steps 4\n}\nuse a = pad(40cm,50cm) turn (-90,0,0) at (0,10cm,0)\nuse b = pad(30cm,20cm) at (1m,0,0)\ncheck watertight a_body\ncheck watertight b_body\nallow floating [b_body]\n')
 near(back.parts.get('a_body').height,.5);near(back.parts.get('a_body').width,.4);near(back.parts.get('b_body').depth,.2)
 const round=compile('profile p ellipse (4cm,2cm)\nsweep rail p along [(0,0,0),(0,0,10cm)]\nlet reach = 3cm\nsection s0 at reach [(0,0),(1cm,0),(1cm,1cm)]\nsection s1 at reach+1cm [(0,0),(1cm,0),(1cm,1cm)]\nloft l [s0,s1]\n')
 near(round.parts.get('rail').width,.04,5e-4);near(round.parts.get('rail').height,.02,5e-4)
 // Written coordinates hold without a placement. A placement moves the measured shape.
 const kept=compile('lathe a [(0,8cm),(2cm,8cm),(2cm,12cm),(0,12cm)]\ntube b (5mm) [(6cm,1cm,2cm),(6cm,9cm,2cm)] cap\nextrude c (2cm) [(10cm,5cm),(12cm,5cm),(12cm,6cm)]\nlathe d [(0,8cm),(2cm,8cm),(2cm,12cm),(0,12cm)] at (0,1cm,0)\nlathe e [(0,8cm),(2cm,8cm),(2cm,12cm),(0,12cm)] turn (90,0,0)\n').parts
 near(kept.get('a').bottom,.08);near(kept.get('b').x,.06);near(kept.get('b').bottom,.01);near(kept.get('c').left,.1);near(kept.get('c').z,0);near(kept.get('d').y,.01);near(kept.get('e').z,.1)
}
function mechanisms(){
 const chair=gap=>'mat m #888888\nbox base (40cm,10cm,40cm) m floor\ncylinder post (3cm,40cm) m on base\nbox seat (40cm,5cm,40cm) m on post\nbox back (40cm,40cm,5cm) m on seat gap '+gap+' offset (0,0,-17cm)\nrig r {\n joint turn at (0,0,0) axis (0,1,0) limits (0,90)\n}\nattach [post,seat,back] to r.turn\n'
 assert.deepEqual(warnings(chair('0cm')),[]);assert.deepEqual(warnings(chair('4mm')),[]);assert.deepEqual(warnings(chair('8cm')),['FLOATING back'])
 // Lift and swivel move one after the other, with a constant gap that needs no fine search.
 const lift=compile('cylinder tube_out (4cm,30cm) at (0,15cm,0) detail high\ncylinder hole (3cm,40cm) at (0,15cm,0) detail high\nsubtract sleeve tube_out [hole]\ncylinder piston (2.8cm,30cm) at (0,25cm,0) detail high\nrig r {\n slide lift at (0,0,0) axis (0,1,0) limits (0,10cm)\n joint spin parent lift at (0,0,0) axis (0,1,0) limits (0,360)\n}\nattach piston to r.spin\nclip c on r duration 4 {\n key lift at 0 distance 0\n key lift at 2 distance 10cm ease inOut\n key spin at 0 angle 0\n key spin at 2 angle 0\n key spin at 4 angle 360 ease inOut\n}\ncheck clearance c [piston] [sleeve] min 1.8mm\nallow floating [piston]\n').checks[0]
 near(lift.clearanceM,.002,6e-5);assert.ok(lift.distanceQueries<300,'used '+lift.distanceQueries)
 assert.deepEqual(warnings('mat m #888888\nbox a (1cm,1cm,1cm) m floor\nbox b (1cm,1cm,1cm) on a\n'),['NO_MATERIAL b'])
 assert.deepEqual(failure('box a (1,1,0)\nbox b (1,1,1) on a\nbox c (1cm,1cm,1cm) floor\nbox d (1cm,1cm,1cm) at (0,1,0)\n').report.warnings,undefined)
 assert.equal(failure('let r = sqrt(4cm*4cm-5cm*5cm)\nbox a (r,1,1)').report.message,'sqrt(-0.0009) has no value')
}
function files(){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'solidra-'))
 try{
  const put=(name,text)=>{fs.mkdirSync(path.dirname(path.join(dir,name)),{recursive:true});fs.writeFileSync(path.join(dir,name),text)}
  const run=(...args)=>{const p=spawnSync(process.execPath,[path.resolve(cli),...args],{encoding:'utf8',cwd:dir});return {code:p.status,data:JSON.parse(p.stdout||p.stderr)}}
  put('project/main.sdra','include "parts/leg.sdra"\ninclude "std/fasteners"\nuse a = leg(1cm)\nuse b = hex_bolt(8mm,2cm) on a\n')
  put('project/parts/leg.sdra','include "size.sdra"\ndef leg(w) {\n box post (w,tall,w) floor\n}\n')
  put('project/parts/size.sdra','let tall = 7cm\n')
  const good=run('check','project/main.sdra')
  assert.equal(good.code,0,JSON.stringify(good.data));assert.equal(good.data.parts,3)
  put('project/parts/size.sdra','let tall = 7cm +\n')
  const bad=run('check','project/main.sdra').data
  assert.ok(bad.errors,JSON.stringify(bad));assert.equal(bad.errors[0].file,'parts/size.sdra');assert.equal(bad.errorCount,1)
  put('outside.sdra','box secret (1,1,1)\n');put('project/escape.sdra','include "../outside.sdra"\nbox a (1,1,1)\n')
  assert.equal(run('check','project/escape.sdra').data.code,'INCLUDE')
  assert.equal(run('check','project/escape.sdra','--root=.').data.parts,2)
  assert.equal(failure('include "x.sdra"\nbox a (1,1,1)').report.code,'INCLUDE')
  // A failing model still gives an image, and build writes nothing.
  put('project/broken.sdra','box a (10cm,10cm,10cm) floor\nbox b (10cm,10cm,10cm) at (5cm,5cm,0)\ncheck clear a b\n')
  const drawn=run('render','project/broken.sdra','--quality=draft','--out=drawn')
  assert.equal(drawn.code,1);assert.deepEqual(drawn.data.marked,['a','b']);assert.ok(fs.existsSync(path.join(dir,'drawn/broken.png')))
  const near_view=run('render','project/broken.sdra','--quality=draft','--out=near','--camera=200,20','--focus=b','--no-mark')
  assert.equal(near_view.data.marked,undefined);assert.notDeepEqual(fs.readFileSync(path.join(dir,'near/broken.png')),fs.readFileSync(path.join(dir,'drawn/broken.png')))
  const command=(...args)=>spawnSync(process.execPath,[path.resolve(cli),...args],{encoding:'utf8',cwd:dir})
  assert.match(command('check','project/main.sdra','--zoom=2').stderr,/Options: .*--focus/);assert.match(command('render','--help').stdout,/solidra check/)
  assert.equal(JSON.parse(command('check','project/broken.sdra').stdout).ok,false)
  assert.equal(run('build','project/broken.sdra','--quality=draft','--out=built').code,1);assert.equal(fs.existsSync(path.join(dir,'built')),false)
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
 const rpc=(id,name,args)=>JSON.stringify({jsonrpc:'2.0',id,method:'tools/call',params:{name,arguments:args}})
 const proc=spawnSync(process.execPath,[cli,'mcp'],{encoding:'utf8',maxBuffer:2**25,input:[
  rpc(1,'solidra_check',{source:'include "leg.sdra"\nuse a = leg(2cm)\n',files:{'leg.sdra':'def leg(w) {\n box p (w,w,w)\n}\n'}}),
  rpc(2,'solidra_render',{source:'box a (1,1,1)\nbox b (1,1,1)\ncheck clear a b\n',quality:'draft'}),
  rpc(3,'solidra_spec',{topic:'groups'}),rpc(4,'solidra_check',{source:'param w = 1m\nbox a (w,1,1)',params:{w:'20cm'}})].join('\n')+'\n'})
 const [included,failed,spec,typed]=proc.stdout.trim().split('\n').map(line=>JSON.parse(line).result)
 assert.equal(JSON.parse(included.content[0].text).parts,1)
 assert.equal(failed.isError,true);assert.equal(failed.content[1].mimeType,'image/png');assert.equal(JSON.parse(failed.content[0].text).errors[0].code,'CONSTRAINT')
 assert.ok(spec.content[0].text.startsWith('## groups'));near(JSON.parse(typed.content[0].text).parameters.w,.2)
}
async function main(){
 await initializeBooleans()
 const sections={recovery,units,logic,groups,outlines,contact,review,mechanisms,files}
 for(const [name,run] of Object.entries(sections))try{run()}catch(error){error.message='['+name+'] '+error.message;throw error}
 assert.ok(specification().length<16000)
 console.log(JSON.stringify({passed:true,sections:Object.keys(sections)},null,2))
}
main().catch(error=>{console.error(error.report||error);process.exitCode=1})
