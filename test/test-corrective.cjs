const assert=require('node:assert/strict')
const fs=require('node:fs')
const path=require('node:path')
const {spawnSync}=require('node:child_process')
const {compile,glb,request,initializeBooleans}=require('../dist/solidra.cjs')

const elbow=fs.readFileSync(path.join(__dirname,'../examples/elbow.sdra'),'utf8')
const near=(actual,expected,tolerance,label)=>assert.ok(Math.abs(actual-expected)<=tolerance,label+': expected '+expected+', got '+actual)
const block=/correct elbowBend[^]*?\n}\n/
assert.match(elbow,block)
const checks=source=>source.split('\n').filter(line=>!/^check (volume|area|intersections|clearance)/.test(line)).join('\n')
const plain=checks(elbow),uncorrected=plain.replace(block,'')
function report(source,params){
 try{compile(source,params)}catch(error){
  assert.ok(error.report,error.stack)
  return error.report
 }
 assert.fail('Expected a diagnostic')
}
const measure=(source,row)=>compile(source+'\n'+row+'\n').checks.find(check=>check.line===source.split('\n').length+1)
// A square bar skinned halfway at one ring. Every expected value has a closed form.
const bar=(rows,range='from 0 to 90')=>`mesh bar {
${[0,.1,.2].flatMap(y=>[[-.02,-.02],[.02,-.02],[.02,.02],[-.02,.02]].map(([x,z])=>` vertex (${x},${y},${z})`)).join('\n')}
 face [0,1,2,3]
 face [8,11,10,9]
${[0,4].flatMap(k=>[0,1,2,3].map(i=>` face [${k+i},${k+i+4},${k+(i+1)%4+4},${k+(i+1)%4}]`)).join('\n')}
}
region middle at (0,.1,0) radius (.05,.05,.05)
rig r {
 joint root at (0,0,0) axis (0,0,1) limits (-90,90)
 joint bend parent root at (0,.1,0) axis (0,0,1) limits (-170,170)
}
skin bar to r {
 blend root bend along y from .05 to .15
}
correct fix on bar drive bend ${range} {
${rows}
}
clip go on r duration 1 {
 key bend at 0 angle -90
 key bend at 1 angle 90
}
`

async function main(){
 await initializeBooleans()
 const good=compile(elbow)
 assert.equal(good.summary.motion.correctives,1)
 const full='check volume arm in flex at 1.1 min .1',before=measure(uncorrected,full).volumeRatio,after=measure(plain,full).volumeRatio
 assert.ok(before<.97&&after>.99&&after<1.02,'Volume '+before+' to '+after)
 const area='check area arm in flex at 1.1 min .01'
 assert.ok(measure(plain,area).minAreaRatio>1.4*measure(uncorrected,area).minAreaRatio)
 near(measure(plain,'check volume arm in flex at 0 min .1').volumeRatio,1,1e-9,'Rest volume')
 const collapsed=report(uncorrected+'\ncheck volume arm in flex at 1.1 min .99\n')
 assert.equal(collapsed.code,'CONSTRAINT');assert.match(collapsed.hint,/preserve volume/)

 // At 90 degrees the middle ring turns 45 degrees. Linear blending shrinks its radius by cos 45.
 const [shape]=compile(bar(' preserve volume')).scene.motion.skins[0].correctives
 assert.deepEqual(shape.vertices.filter((_,i)=>Math.hypot(...shape.offsets.slice(3*i,3*i+3))>1e-9),[4,5,6,7])
 near(shape.maxDisplacementM,.02*(Math.SQRT2-1),1e-8,'Arc correction')
 const half=compile(bar(' preserve volume strength .5')).scene.motion.skins[0].correctives[0]
 near(half.maxDisplacementM,.01*(Math.SQRT2-1),1e-8,'Half strength')
 // World-space edits survive the inverse of the blended joint matrix.
 const pushed=compile(bar(' move middle by (0,0,5mm)')).scene.motion.skins[0].correctives[0]
 const amount=(1-(.02/.05)**2*2)**2
 near(pushed.offsets[3*pushed.vertices.indexOf(4)+2],.005*amount,1e-8,'Move along the joint axis')
 // The shape is inactive on the other side of rest.
 const mirrored=bar(' preserve volume'),flat=mirrored.replace(/correct fix[^]*?\n}\n/,'')
 for(const time of [0,.25,.5]){
  const row=`check volume bar in go at ${time} min .01`
  near(measure(mirrored,row).volumeRatio,measure(flat,row).volumeRatio,1e-12,'Inactive side')
 }
 assert.ok(measure(mirrored,'check volume bar in go at 1 min .01').volumeRatio>measure(flat,'check volume bar in go at 1 min .01').volumeRatio+.05)

 // Clearance includes the corrected surface.
 const pad=plain+'\nbox pad (10mm,60mm,60mm) at (96mm,190mm,0)\n',row='check clearance flex [arm] [pad] min .1mm'
 const corrected=measure(pad,row),linear=measure(pad.replace(block,''),row)
 assert.ok(linear.clearanceM-corrected.clearanceM>.003,'Corrected elbow should sit closer to the pad')

 const crossing=report(elbow.replace('drive elbow from 0 to 100 ease in {','drive elbow from 0 to 100 ease in {\n move elbowTip by (-45mm,-45mm,0)'))
 assert.equal(crossing.code,'CONSTRAINT')
 const folded=report(plain.replace('move elbowTip by (3mm,3mm,0)','move elbowTip by (-45mm,-45mm,0)')+'\ncheck intersections arm in flex at 1.1\n')
 assert.match(folded.message,/^intersections flex.arm/)
 assert.equal(folded.point.length,3)

 const edit=(from,to)=>plain.replace(from,to),head='correct elbowBend on arm drive elbow from 0 to 100 ease in {'
 const invalid=[
  [edit(head,head.replace('elbow from','wrist from')),/Unknown driver/],
  [edit(head,head.replace('to 100','to 130')),/joint limits/],
  [edit(head,head.replace('from 0','from -5')),/away from it/],
  [edit(head,head.replace('from 0','from 100')),/away from it/],
  [edit(head,head.replace('on arm','on cuff')),/no skin/],
  [edit(head,head.replace('ease in','ease spring')),/easing/],
  [edit(' preserve volume',' preserve volume strength 1.2'),/strength/],
  [edit(' preserve volume',' stretch elbowTip by 2'),/Unknown corrective edit/],
  [edit('move elbowTip','move nothing'),/Unknown sculpt region/],
  [edit(block,'correct elbowBend on arm drive elbow from 0 to 100 {\n preserve volume strength 0\n}\n'),/does not change/],
  [edit(block,'correct elbowBend on arm drive elbow from 0 to 100 {\n}\n'),/1 to 32 edits/],
  [bar(' preserve volume','from 0 to 170'),/turns too far/],
  [plain+'\ncheck volume cuff in flex at 1 min .9\n',/not skinned/],
  [plain+'\ncheck volume arm in flex at 9 min .9\n',/Invalid pose time/]
 ]
 for(const [source,message] of invalid)assert.match(report(source).message,message)

 const binary=Buffer.from(await glb(good.scene)),json=JSON.parse(binary.subarray(20,20+binary.readUInt32LE(12)))
 const node=json.nodes.find(value=>value.name==='arm'),primitive=json.meshes[node.mesh].primitives[0]
 assert.deepEqual(Object.keys(primitive.targets[0]).sort(),['NORMAL','POSITION'])
 assert.deepEqual(json.meshes[node.mesh].extras.targetNames,['elbowBend'])
 assert.equal(json.animations[0].channels.filter(channel=>channel.target.path==='weights').length,1)
 assert.equal(request('solidra_scene',{source:elbow}).motion.skins[0].correctives[0].id,'elbowBend')

 const proc=spawnSync(process.execPath,[path.join(__dirname,'../dist/solidra.cjs'),'mcp'],{encoding:'utf8',input:JSON.stringify(
  {jsonrpc:'2.0',id:1,method:'tools/call',params:{name:'solidra_check',arguments:{source:elbow,params:{girth:1.15}}}})+'\n'})
 assert.equal(proc.status,0,proc.stderr)
 assert.equal(JSON.parse(JSON.parse(proc.stdout).result.content[0].text).motion.correctives,1)
 console.log(JSON.stringify({passed:true,volumeRatio:{linear:before,corrected:after},closedFormCases:4,inactiveSide:true,clearanceUsesCorrection:true,rejectedCases:invalid.length+3,glbMorphTarget:true,mcpVerified:true},null,2))
}
main().catch(error=>{console.error(error);process.exitCode=1})
