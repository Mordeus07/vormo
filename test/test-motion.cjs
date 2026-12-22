const assert=require('node:assert/strict')
const fs=require('node:fs')
const path=require('node:path')
const {spawnSync}=require('node:child_process')
const {compile,glb,request,initializeBooleans}=require('./n3.cjs')

const input=name=>fs.readFileSync(path.join(__dirname,name+'.n3'),'utf8')
const hinge=input('hinge'),limb=input('limb'),drawer=input('drawer')
function reject(source,message){
 assert.throws(()=>compile(source),error=>error.report?.code==='RIG'&&error.report?.message.includes(message))
}
function jsonFromGLB(glb){
 assert.equal(glb.readUInt32LE(0),0x46546c67)
 return JSON.parse(glb.subarray(20,20+glb.readUInt32LE(12)))
}

async function main(){
 await initializeBooleans()
 const invalid=[
  [hinge.replace('axis (-1,0,0)','axis (0,0,0)'),'nonzero'],
  [hinge.replace('joint hinge at','joint hinge parent unknown at'),'Declare parent'],
  [hinge.replace('angle 95','angle 106'),'outside its limits'],
  [hinge.replace('at 1.6 angle','at .9 angle'),'increasing key times'],
  [hinge.replace('at 1.6 angle','at 1.000000001 angle'),'too close'],
  [hinge.replace('attach inset to','attach lid to'),'already has'],
  [limb.replace('blend shoulder','vertex 0 weights [(shoulder,.5),(elbow,.25)]\n blend shoulder'),'sum to one'],
  [limb.replace('blend shoulder','vertex 999999 weights [(shoulder,1)]\n blend shoulder'),'out of range'],
  [limb.replace('blend shoulder','vertex 0 weights [(shoulder,.5),(shoulder,.5)]\n blend shoulder'),'distinct'],
  [limb.replace('143mm to 238mm','238mm to 143mm'),'increasing'],
  [hinge.replace('clip openClose', 'union joined [lid,inset]\nclip openClose'),'was consumed'],
  [drawer.replace('at 1.3 distance travel','at 1.3 distance 200mm'),'outside its limits'],
  [drawer.replace('at 1.3 distance travel','at 1.3 angle 30'),'Expected distance key'],
  [drawer.replace('at .3 angle 35','at .3 distance 35mm'),'Expected angle key'],
  [drawer.replace('check distance pull carriage','check angle pull carriage'),'requires a distance check'],
  [drawer.replace('limits (0,travel)','limits (10mm,travel)'),'rest distance']
 ]
 for(const [source,message] of invalid)reject(source,message)
 const extended=compile(drawer,{travel:.168})
 const [slide,hingeJoint]=extended.scene.motion.rigs[0].joints
 assert.equal(slide.kind,'slide')
 assert.equal(hingeJoint.parent,slide.id)
 assert.deepEqual(slide.axis,[0,0,1])
 assert.equal(extended.scene.motion.clips[0].tracks[0].keys[2].distance,.168)
 assert.equal(extended.checks.find(result=>result.what==='distance pull.carriage'&&result.time===1.5).actual,.168)

 const custom=compile(limb.replace('blend shoulder','vertex 0 weights [(shoulder,.75),(elbow,.25)]\n blend shoulder'))
 const [skin]=custom.scene.motion.skins
 assert.equal(skin.summary.overrides,1)
 assert.deepEqual(skin.weights.slice(0,4),[.75,.25,0,0])
 const variant=compile(hinge.replace('box lid (220mm,15mm,128mm)','box lid (240mm,15mm,128mm)'))
 assert.equal(variant.summary.motion.attachments,4)

 const spin=`box rotor (2cm,1cm,2cm)
rig motor {
 joint shaft at (0,0,0) axis (0,1,0) limits (0,720)
}
attach rotor to motor.shaft
clip spin on motor duration 3 {
 key shaft at 0 angle 0
 key shaft at 2 angle 540
}
check angle spin shaft at 1 equals 270
check angle spin shaft at 2.5 equals 540
`
 const exported=Buffer.from(await glb(compile(spin).scene)),json=jsonFromGLB(exported)
 const [{channels,samplers}]=json.animations
 assert.equal(channels.length,1)
 const sample=samplers[channels[0].sampler],time=json.accessors[sample.input],rotations=json.accessors[sample.output]
 const view=json.bufferViews[rotations.bufferView],base=28+exported.readUInt32LE(12)+view.byteOffset+(rotations.byteOffset||0)
 assert.deepEqual(time.min,[0]);assert.deepEqual(time.max,[3])
 assert.equal(time.count,6)
 const halfway=base+16*2
 assert.ok(Math.abs(exported.readFloatLE(halfway+4)-Math.sin(135*Math.PI/180))<1e-6)
 assert.ok(Math.abs(exported.readFloatLE(halfway+12)-Math.cos(135*Math.PI/180))<1e-6)
 assert.throws(()=>request('n3_render',{source:limb,clip:'flex',time:2.5}),/outside/)

 const rpc=(id,method,params)=>JSON.stringify({jsonrpc:'2.0',id,method,params})
 const proc=spawnSync(process.execPath,[path.join(__dirname,'n3.cjs'),'mcp'],{
  encoding:'utf8',maxBuffer:4*1024*1024,input:[
   rpc(1,'tools/call',{name:'n3_check',arguments:{source:limb,verbose:true}}),
   rpc(2,'tools/call',{name:'n3_render',arguments:{source:limb,quality:'draft',clip:'flex',time:1.1}})
  ].join('\n')+'\n'
 })
 assert.equal(proc.status,0,proc.stderr)
 const [checked,rendered]=proc.stdout.trim().split('\n').map(JSON.parse)
 assert.equal(JSON.parse(checked.result.content[0].text).motion.skins,1)
 assert.deepEqual(JSON.parse(rendered.result.content[0].text).pose,{clip:'flex',time:1.1})
 assert.equal(rendered.result.content[1].mimeType,'image/png')
 console.log(JSON.stringify({passed:true,rejectedCases:invalid.length,weightOverride:true,resizedAttachment:true,longRotationAndHold:true,sliderLimitsAndResize:true,mcpPose:true},null,2))
}
main().catch(error=>{console.error(error);process.exitCode=1})

