// Hair, fur and cloth: where they lie, how they hang and how they move.
const assert=require('node:assert/strict')
const {compile,glb,initializeBooleans}=require('../dist/vormo.cjs')

const quiet={audit:false},near=(a,b,tolerance,label='')=>assert.ok(Math.abs(a-b)<=tolerance,label+' '+a+' is not '+b)
function failure(source){
 try{compile(source,{},quiet)}catch(error){assert.ok(error.report,error.stack);return error.report}
 assert.fail('Expected an error for '+source)
}
const nodeOf=(model,id)=>model.scene.nodes.find(node=>node.id===id),checkOf=(model,what)=>model.checks.find(check=>check.what===what)
const heights=mesh=>{let lo=Infinity,hi=-Infinity;for(let i=1;i<mesh.position.length;i+=3){lo=Math.min(lo,mesh.position[i]);hi=Math.max(hi,mesh.position[i])}return [lo,hi]}
function haircuts(){
 const bare=compile('person p height 1.7m haircut bald detail low',{},quiet);assert.equal(nodeOf(bare,'p_hair'),undefined)
 const top=bare.parts.get('p_head').top,low={}
 for(const cut of ['buzz','short','quiff','bob','long','ponytail','curly','afro']){
  const model=compile('person p height 1.7m haircut '+cut+' detail low',{},quiet),{mesh}=nodeOf(model,'p_hair'),[lo,hi]=heights(mesh)
  assert.ok(mesh.position.every(Number.isFinite),cut);assert.ok(hi>top&&hi<top+.16,cut+' starts on the head: '+(hi-top));low[cut]=lo
  // The crown is covered: hair lies above the skull in every direction near the top.
  const head=model.parts.get('p_head'),covered=new Set();for(let i=0;i<mesh.position.length;i+=3)if(mesh.position[i+1]>top-.03)covered.add(Math.floor(Math.atan2(mesh.position[i]-head.x,mesh.position[i+2])/Math.PI*4+4)%8)
  assert.ok(covered.size>=(cut==='ponytail'?5:7),cut+' leaves the crown bare: '+covered.size)
 }
 assert.ok(low.long<low.bob&&low.bob<low.short&&low.ponytail<low.bob)
 const short=heights(nodeOf(compile('person p height 1.7m haircut long length .6 detail low',{},quiet),'p_hair').mesh)[0];assert.ok(short>low.long+.08)
 assert.match(JSON.stringify(failure('person p haircut mohican')),/ponytail/)
}
function dress(){
 const model=compile(`person eva height 1.7m female 1 weight .35 haircut long skirt .62 detail low
act stroll on eva duration 1.6 {
 walk speed 1.4
}
act dash on eva duration 1 {
 run speed 3
}
check clothes stroll within 1cm
check clothes dash within 6cm
check feet stroll within 3mm
`,{},quiet)
 const report=checkOf(model,'clothes stroll');assert.ok(report.testedPoints>20000);assert.ok(report.deepestM<=.01)
 // The skirt swings: its hem does not simply turn with the hips.
 const clip=model.scene.motion.clips.find(clip=>clip.id==='stroll'),track=clip.tracks.find(track=>track.joint==='skirt0_2');assert.ok(track.keys.some(key=>Math.abs(key.turn[3])<.999))
 for(const id of ['eva_hair','eva_skirt']){const skin=model.scene.motion.skins.find(skin=>skin.part===id);assert.ok(skin,id);for(let i=0;i<skin.weights.length;i+=4)near(skin.weights[i]+skin.weights[i+1]+skin.weights[i+2]+skin.weights[i+3],1,1e-6)}
 assert.match(JSON.stringify(failure('person p haircut short detail low\nact go on p duration 1 {\n walk speed 1\n}\ncheck clothes go within 1mm')),/skirt/)
}
function furs(){
 const model=compile(`mat grass #5f8f3a
box turf (20cm,3cm,20cm) grass at (0,1.5cm,0)
fur lawn on turf length 5cm count 3000 lean .1 vary .2 mat grass
animal rex dog height 50cm detail low
fur coat on rex_body length 2cm count 4000
`,{},quiet),{mesh}=nodeOf(model,'lawn'),[lo,hi]=heights(mesh)
 assert.equal(model.parts.get('lawn').hairs,3000);assert.ok(hi>.03+.03&&hi<.03+.0501,'Grass height '+hi);assert.ok(lo>-.055)
 const skin=model.scene.motion.skins.find(skin=>skin.part==='rex_coat'||skin.part==='coat');assert.ok(skin&&skin.rig==='rex')
 const again=compile('box b (10cm,10cm,10cm)\nfur f on b length 1cm count 1000 seed 4',{},quiet),same=compile('box b (10cm,10cm,10cm)\nfur f on b length 1cm count 1000 seed 4',{},quiet);assert.deepEqual(nodeOf(again,'f').mesh.position,nodeOf(same,'f').mesh.position)
 assert.equal(failure('box b (1cm,1cm,1cm)\nfur f on b count 100').code,'FUR')
 assert.equal(failure('box b (1cm,1cm,1cm)\nfur f on b length 1cm lean 3').code,'RANGE')
}
async function sheets(){
 const model=compile(`mat linen #ddd8cc
cylinder top (30cm,4cm) at (0,72cm,0)
cylinder leg (5cm,70cm) at (0,35cm,0)
cloth cover (1m,1m) at (0,78cm,0) over [top,leg] mat linen cells 44
cloth rug (40cm,30cm) at (1.5m,20cm,0) mat linen cells 24 floor
cylinder pole (1.5cm,2m) at (-1.4m,1m,0)
cloth flag (60cm,40cm) at (-1.085m,1.75m,0) turn (90,0,0) pin left wind (6,0,1) mat linen clip wave duration 1.5 cells 22
check watertight cover
check watertight flag
check clear cover top
check clear cover leg
`,{},quiet),cover=model.parts.get('cover'),rug=model.parts.get('rug')
 near(cover.top,.745,.016,'The cloth lies on the table');assert.ok(cover.bottom<.62&&cover.bottom>.3,'and hangs over its edge: '+cover.bottom);assert.ok(cover.averageStretch<.03,'Stretch '+cover.averageStretch)
 near(rug.bottom,0,.004);assert.ok(rug.top<.012,'A sheet on the floor lies flat: '+rug.top);near(rug.width,.4,.01)
 // Without wind a sheet on a table comes to rest.
 assert.ok(cover.restSpeed<.6,'Rest speed '+cover.restSpeed)
 const clip=model.scene.motion.clips.find(clip=>clip.id==='wave');assert.ok(clip.tracks.length>=8);assert.ok((await glb(model.scene)).byteLength>1000)
 assert.equal(failure('cloth sheet (1m,1m) at (0,1m,0)').code,'CLOTH')
 assert.equal(failure('cloth sheet (1m,1m) at (0,1m,0) pin middle').code,'CLOTH')
 assert.match(JSON.stringify(failure('box b (1m,1m,1m)\ncloth sheet (1m,1m) at (0,1m,0) ovr b')),/over/)
}
initializeBooleans().then(async()=>{
 for(const run of [haircuts,dress,furs,sheets])await run()
 console.log(JSON.stringify({passed:true},null,2))
}).catch(error=>{console.error(error.report?JSON.stringify(error.report,null,1).slice(0,3000):error);process.exitCode=1})
