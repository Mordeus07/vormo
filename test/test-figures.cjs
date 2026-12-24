const assert=require('node:assert/strict')
const {compile,glb,finishGLB,initializeBooleans}=require('../dist/vormo.cjs')

const near=(a,b,tolerance,label='')=>assert.ok(Math.abs(a-b)<=tolerance,label+' '+a+' is not '+b)
const quiet={audit:false}
function failure(source){
 try{compile(source,{},quiet)}catch(error){assert.ok(error.report,error.stack);return error.report}
 assert.fail('Expected an error for '+source)
}
const checkOf=(model,what)=>model.checks.find(check=>check.what===what)
function person(){
 const model=compile(`person ada height 1.68m female 1 detail low
act stroll on ada duration 2.4 {
 walk speed 1.3
 wave right from .4 to 2
 say "Salom, dunyo" from .3
}
act dash on ada duration 1 {
 run speed 3.2
}
act hop on ada duration 2 {
 jump at .1 height 40cm
}
act pick on ada duration 2 {
 reach left at (30cm,120cm,45cm) from .3 to 1.8
 look at (30cm,120cm,45cm)
}
check watertight ada_trousers
check watertight ada_hand_left
check watertight ada_shirt
check weights ada_head
check feet stroll within 3mm
check feet dash within 6mm
check feet hop within 6mm
`,{},quiet)
 const {bounds}=model.summary;near(bounds.max[1]-bounds.min[1],1.68,.01,'Height');near(bounds.min[1],0,.002,'Soles')
 // Left and right match, and the feet stand under the hips.
 near(model.parts.get('ada_hand_left').x,-model.parts.get('ada_hand_right').x,.004);near(model.parts.get('ada_shoe_left').x,-model.parts.get('ada_shoe_right').x,.002)
 assert.ok(checkOf(model,'feet stroll').steps>=4);near(checkOf(model,'feet stroll').speed,1.3,1e-9)
 const rig=model.scene.motion.rigs[0];assert.ok(rig.joints.length>=60)
 for(const {weights,indices} of model.scene.motion.skins){assert.ok(indices.every(i=>i<rig.joints.length));for(let i=0;i<weights.length;i+=4)near(weights[i]+weights[i+1]+weights[i+2]+weights[i+3],1,1e-6)}
 // The body travels by speed times time.
 const track=(clip,joint)=>model.scene.motion.clips.find(c=>c.id===clip).tracks.find(t=>t.joint===joint)?.keys,root=track('stroll','root');near(root.at(-1).offset[2]-root[0].offset[2],1.3*2.4,1e-6)
 // The jump reaches its height, and the flight takes as long as gravity says.
 const hop=track('hop','root'),top=Math.max(...hop.map(key=>key.offset[1]));near(top,.4,.004);const air=hop.filter(key=>key.offset[1]>.001);near(air.at(-1).time-air[0].time,2*Math.sqrt(.8/9.81),.05)
 // Speech opens the mouth, and m, b and p would press the lips.
 assert.ok(Math.max(...track('stroll','jaw').map(key=>key.angle))>8);assert.ok(track('stroll','press').some(key=>key.value>.7))
 // A blink brings the upper lid down by about the height of the eye.
 const skin=model.scene.motion.skins.find(item=>item.part==='ada_head'),shape=skin.correctives.find(item=>item.id==='blink_left');near(shape.maxDisplacementM,.0085,.003,'Lid');assert.equal(skin.correctives.length,9)
 const smile=skin.correctives.find(item=>item.id==='smile');let up=0;smile.vertices.forEach((_,i)=>{up=Math.max(up,smile.offsets[3*i+1])});assert.ok(up>.005)
 return model
}
function placing(){
 // A turned figure walks where it looks, and its feet stand as still as at the origin.
 const model=compile('animal rex dog height 60cm detail low at (2m,0,1m) facing 90\nact go on rex duration 1.5 {\n walk speed 1\n}\ncheck feet go within 3mm\n',{},quiet),part=model.parts.get('rex_body')
 near(part.z,1,.02);assert.ok(part.width>part.depth*1.8);const root=model.scene.motion.clips[0].tracks.find(t=>t.joint==='root').keys;near(root.at(-1).offset[0]-root[0].offset[0],1.5,1e-6);near(root.at(-1).offset[2]-root[0].offset[2],0,1e-6)
}
function characters(){
 // One line makes very different people. A child-like figure has a larger head.
 const pair=compile('person tall height 1.95m weight .8 muscle .7 detail low\nperson toon height 1.1m head 1.9 eyes 1.4 female 1 detail low sleeves 1\n',{},quiet),width=id=>pair.parts.get(id+'_head').width/pair.summary.bounds.max[1]
 const share=id=>pair.parts.get(id+'_head').height/(pair.parts.get(id+'_head').top)
 assert.ok(share('toon')>share('tall')*1.35);assert.ok(width('toon')>0);near(pair.parts.get('toon_head').top,1.1,.01)
 // The wrist shows between a long sleeve and the hand.
 for(const name of ['toon','tall'])assert.ok(pair.parts.get(name+'_arm_left').bottom<=pair.parts.get(name+'_hand_left').top+.004)
 // A child has a larger head and a straight body, whatever else is asked for.
 const ages=compile('person kid height 1.2m age 7 female 1 detail low\nperson adult height 1.7m age 30 female 1 detail low\n',{},quiet),chest=id=>ages.parts.get(id+'_shirt').depth/ages.parts.get(id+'_head').top
 assert.ok(share('toon')>0&&ages.parts.get('kid_head').height/ages.parts.get('kid_head').top>1.15*ages.parts.get('adult_head').height/ages.parts.get('adult_head').top);assert.ok(chest('kid')<chest('adult')*.92,'Child '+chest('kid')+' adult '+chest('adult'))
 assert.equal(failure('person p age 200').code,'RANGE');assert.equal(failure('person p colour #ffffff').code,'CLAUSE')
 assert.equal(failure('person p detail low\nact a on p duration 1 {\n say "a sentence that is much too long for one second of time"\n}\n').code,'RIG')
 assert.equal(failure('person p detail low\nact a on p duration 1 {\n walk\n run\n}\n').code,'RIG')
 assert.equal(failure('person p detail low\nact a on p duration 2 {\n reach left at (3m,1m,0)\n}\n').code,'RIG')
}
async function animals(){
 const model=compile('animal rex dog height 60cm detail low\nact go on rex duration 1.5 {\n walk\n}\nact run on rex duration 1 {\n gallop\n}\ncheck watertight rex_body\ncheck feet go within 3mm\ncheck feet run within 12mm\nanimal daisy cow detail low color #a07040 spots none\n',{},quiet)
 near(model.parts.get('rex_body').bottom,0,.003);assert.ok(model.parts.get('daisy_horn_left'));near(model.parts.get('daisy_hoof_toes_left').bottom,0,.003)
 assert.equal(failure('animal x dragon').code,'CLAUSE')
 // The GLB holds the skin, the skeleton and the clips.
 const binary=Buffer.from(finishGLB(await glb(model.scene),model.scene,model.stage)),json=JSON.parse(binary.subarray(20,20+binary.readUInt32LE(12)))
 assert.equal(json.animations.length,2);assert.ok(json.skins.length>=1);assert.ok(json.images.length>=2)
}
function joints(){
 // Balls, free joints and dials in a hand-made rig, and a chain of eight joints that follows a point in space.
 const body='blob arm blend 2cm {\n limb (0,0,0) (0,100cm,0) radius 6cm to 2cm\n}\n',chain='rig r {\n repeat i in 8 {\n  if i == 0 {\n   joint link at (0,0,0) ball limit 60\n  } else {\n   joint link parent link[i-1] at (0,i*12.5cm,0) ball limit 60\n  }\n }\n chain grip from link[0] to link[7] tip (0,100cm,0) within 2mm\n}\n'
 const follow=compile(body+chain+'skin arm to r {\n auto blend 8cm\n}\nclip c on r duration 2 {\n target grip at 0 point (5cm,98cm,0)\n target grip at 2 point (50cm,40cm,40cm) ease inOut\n}\ncheck reach c grip at 0 within 3mm\ncheck reach c grip at 1.27 within 6mm\ncheck reach c grip at 2 within 3mm\n',{},quiet)
 assert.equal(follow.scene.motion.clips[0].tracks.length,8)
 assert.match(failure(body+chain+'clip c on r duration 1 {\n target grip at 0 point (0,99cm,0)\n target grip at 1 point (0,3m,0)\n}\n').message,/cannot reach/)
 const dial=compile(body+'region tip at (0,100cm,0) radius (5cm,8cm,5cm)\nrig r {\n joint base at (0,0,0) free\n joint turn parent base at (0,50cm,0) ball limit 90\n dial swell\n}\nskin arm to r {\n auto blend 6cm\n}\ncorrect fat on arm drive swell from 0 to 1 {\n inflate tip by 3cm\n}\nclip c on r duration 1 {\n key base at 0 offset (0,0,0)\n key base at 1 offset (1m,0,0)\n key turn at 0 turn (0,0,0)\n key turn at 1 turn (0,0,90)\n key swell at 0 value 0\n key swell at 1 value 1\n}\ncheck volume arm in c at 1 min 1.005\n',{},quiet)
 assert.equal(dial.scene.motion.clips[0].tracks.length,3)
 assert.equal(failure(body+'rig r {\n joint a at (0,0,0) ball limit 20\n}\nclip c on r duration 1 {\n key a at 0 turn (0,0,0)\n key a at 1 turn (0,0,45)\n}\n').code,'RIG')
}
// Every kind stands on its four feet, walks without sliding and is closed.
function wild(){
 const heights={lion:1.1,tiger:1,bear:1.05,zebra:1.3,sheep:.7,goat:.75,pig:.8,elephant:3.1,rhino:1.7,giraffe:3,camel:1.9}
 for(const [kind,height] of Object.entries(heights)){
  const model=compile('animal a '+kind+' detail low\nact go on a duration 1.2 {\n walk\n}\ncheck watertight a_body\ncheck feet go within 4mm\n',{},quiet),part=id=>model.parts.get('a_'+id),low=Math.min(...[...model.parts.values()].map(p=>p.bottom));near(low,0,.012*height,kind)
  assert.ok(part('body').top>height*.92,kind+' '+part('body').top);assert.ok(part('eye_left')&&part('eye_right'));near(part('eye_left').x,-part('eye_right').x,1e-3,kind);assert.ok(part('eye_left').z>part('body').z,kind+' looks ahead')
 }
 const has=(kind,id)=>compile('animal a '+kind+' detail low\n',{},quiet).parts.has('a_'+id);assert.ok(has('elephant','tusk_left')&&!has('elephant','nose')&&has('lion','ruff')&&has('rhino','horns')&&has('goat','horn_left'))
}
initializeBooleans().then(async()=>{wild();const model=person();placing();characters();await animals();joints();console.log(JSON.stringify({passed:true,walkSlipMm:checkOf(model,'feet stroll').maxSlipM*1000,triangles:model.summary.triangles}))}).catch(error=>{console.error(error.report?JSON.stringify(error.report,null,1):error);process.exitCode=1})
