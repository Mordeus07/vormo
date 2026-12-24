// Reptiles and dinosaurs, eyes, streams, painted ground, tall smoke, the view from orbit, glowing patterns and the memory between runs.
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),{spawnSync}=require('node:child_process')
const {compile,initializeBooleans,prepare,glb,finishGLB}=require('../dist/vormo.cjs')
const quiet={audit:false},make=source=>compile(source,{},quiet),failure=source=>{try{make(source)}catch(error){return error.report||error}assert.fail('Should fail: '+source)},near=(a,b,e,m='')=>assert.ok(Math.abs(a-b)<=e,m+' '+a+' is not '+b)
const nodeOf=(model,id)=>model.scene.nodes.find(node=>node.id===id)
function reptiles(){
 for(const [kind,length,walks] of [['crocodile',3,1],['lizard',1,1],['turtle',.5,1],['frog',.1,1],['longneck',20,1],['triceratops',8,1],['stegosaurus',7,1],['trex',12,0],['snake',2,0]]){
  const model=make('animal a '+kind+' length '+length+'m detail low\ncheck watertight a_body\n'+(walks?'act go on a duration 1.2 {\n walk\n}\ncheck feet go within '+Math.max(4,length*3)+'mm\n':'')),part=id=>model.parts.get('a_'+id),all=[...model.parts.values()],low=Math.min(...all.map(p=>p.bottom))
  near(low,0,.02*length,kind+' stands');near(all.reduce((m,p)=>Math.max(m,p.front),-1e9)-all.reduce((m,p)=>Math.min(m,p.back),1e9),length*(kind==='snake'?.8:.99),length*(kind==='snake'?.2:.08),kind+' length')
  assert.ok(part('jaw')&&part('eye_left')&&part('eye_right'),kind);assert.ok(part('eye_left').z>part('body').z,kind+' looks ahead');near(part('eye_left').y,part('eye_right').y,.004*length,kind)
  if(!walks)assert.equal(failure('animal a '+kind+' detail low\nact go on a duration 1 {\n walk\n}\n').code,'RIG')
 }
 const has=(kind,id)=>make('animal a '+kind+' detail low\n').parts.has('a_'+id);assert.ok(has('crocodile','teeth')&&has('turtle','shell')&&has('triceratops','horn0_left')&&has('stegosaurus','plates')&&has('trex','claws_pawtoe_left')&&has('snake','tongue')&&!has('frog','teeth'))
 assert.match(JSON.stringify(failure('animal a crocodile height 1m')),/length/);assert.equal(failure('animal a trex length 90m').code,'RANGE');assert.match(JSON.stringify(failure('animal a crocodil')),/crocodile/)
}
function eyes(){
 const model=make('sphere head (10cm) at (0,10cm,0)\neye e 1.2cm iris #8aa03a slit lid #5a6b3a at (4cm,12cm,8cm) toward (1,0,1)\n'),e=model.parts.get('e');near(e.x,.04,2e-3);assert.ok(model.parts.has('e_lid'));assert.equal(failure('eye e 1cm iris green').code,'COLOR');assert.equal(failure('eye e 1cm white .9').code,'RANGE')
}
const hill='terrain land (200m,200m) cells 60 {\n hill (0,0) radius 90m height 50m\n noise height 2m size 30m seed 2\n}\n'
function streams(){
 const model=make(hill+'mat melt lava glow 5 tile 4m\nstream s on land from (5m,10m) width 6m mat melt\n'),s=model.parts.get('s'),{line}=s.track,land=model.parts.get('land'),far=line.map(([x,z])=>Math.hypot(x,z));assert.ok(s.lengthM>40,'Length '+s.lengthM);assert.ok(far.at(-1)>far[0]+35,'It runs away from the top');assert.ok(s.top<land.top&&s.bottom<land.top*.45)
 assert.equal(failure(hill+'stream s on land width 6m').code,'ROAD');assert.equal(failure(hill+'stream s on land from (300m,0) width 6m').code,'ROAD')
 // Covers paint the ground also when it names a material, and steep places differ from flat ones.
 const painted=make('mat soil gravel\n'+hill.replace('cells 60 {','cells 60 mat soil {').replace('}\n',' cover #ff0000 slope 30\n}\n'));assert.ok(painted.scene.presentation.surfaces.land.image);assert.ok(painted.scene.presentation.surfaces.land.normal)
}
function smoke(){
 const s=make('smoke ash at (0,0,0) radius 40m height 500m cells 30\n').parts.get('ash');assert.ok(s.top>280,'The column rises '+s.top);assert.ok(make('cloud c (60m,20m,40m) at (0,80m,0) cells 40\n').parts.get('c').width>30)
}
function orbit(){
 const model=make('setting orbit\nmat cells solar\nbox panel (4m,10cm,2m) cells\n'),scene=prepare(model,{width:64,height:48,samples:1});assert.ok(scene.planet&&!scene.floor&&!scene.backdrop);near(Math.hypot(...scene.planet.sun),1,1e-9)
 // Bright below, where the Earth is, and black above.
 const {rgb,width,height}=scene.env,mean=(from,to)=>{let sum=0;for(let i=3*width*from;i<3*width*to;i++)sum+=rgb[i];return sum/(3*width*(to-from))};assert.ok(mean(Math.floor(height*.75),height)>mean(0,height>>2)*20)
 assert.ok(!JSON.stringify(make('setting portrait #445566\nsphere s (10cm)\n').stage).includes('shelf'))
}
async function glowing(){
 const scene=make('mat melt lava glow 4 tile 10cm\nbox b (20cm,20cm,20cm) melt\n').scene,bytes=finishGLB(await glb(scene),scene),json=JSON.parse(bytes.subarray(20,20+bytes.readUInt32LE(12)).toString()),material=json.materials.find(m=>m.emissiveTexture);assert.ok(material,'The gaps glow in the GLB');assert.equal(material.emissiveTexture.index,material.pbrMetallicRoughness.baseColorTexture.index)
}
// A second run takes the costly steps from the disk and gives the very same model.
function memory(){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'vormo-test-')),file=path.join(dir,'a.vo3');fs.writeFileSync(file,hill.replace('}\n',' erode drops 8000\n}\n')+'sphere s (10cm)\nroughen r s by 5mm size 4cm rock\ncylinder c (6cm,12cm)\nhollow h c wall 4mm open top\nliquid tea in h volume 100ml\nsmoke ash at (3m,0,0) radius 10cm height 1m\nanimal a lizard detail low\n')
 const env={...process.env,TEMP:dir,TMP:dir,TMPDIR:dir},run=name=>{const out=path.join(dir,name),r=spawnSync(process.execPath,[path.join(__dirname,'../dist/vormo.cjs'),'build',file,'--out='+out],{env,encoding:'utf8'});assert.equal(r.status,0,r.stdout+r.stderr);return fs.readFileSync(path.join(out,'a.glb'))}
 try{const first=run('one'),kept=fs.readdirSync(path.join(dir,'vormo-cache')).length;assert.ok(kept>=5,'Kept '+kept);assert.ok(first.equals(run('two')));delete env.TEMP;env.VORMO_NO_CACHE='1';assert.ok(first.equals(run('three')),'The same without the memory')}finally{fs.rmSync(dir,{recursive:true,force:true})}
}
initializeBooleans().then(async()=>{for(const run of [reptiles,eyes,streams,smoke,orbit,glowing,memory]){try{await run()}catch(error){console.error(run.name);throw error}}console.log(JSON.stringify({passed:true},null,2))}).catch(error=>{console.error(error.report?JSON.stringify(error.report,null,1).slice(0,3000):error);process.exitCode=1})
