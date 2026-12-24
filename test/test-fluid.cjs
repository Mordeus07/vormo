// Liquids at an exact level, liquids in motion, smoke, fire and clouds, and the files that carry them.
const assert=require('node:assert/strict')
const {compile,exportVolumes,finishGLB,glb,initializeBooleans,prepare,studio,traceScene}=require('../dist/vormo.cjs')

const quiet={audit:false},near=(a,b,tolerance,label='')=>assert.ok(Math.abs(a-b)<=tolerance,label+' '+a+' is not '+b)
function failure(source){
 try{compile(source,{},quiet)}catch(error){assert.ok(error.report,error.stack);return error.report}
 assert.fail('Expected an error for '+source)
}
const shared=list=>{const out=new Float32Array(new SharedArrayBuffer(list.length*4));out.set(list);return out}
// The same light from everywhere, without lamps or a floor.
function uniform(scene,level=1){
 const width=16,height=8,rows=Array.from({length:height+1},(_,j)=>(1-Math.cos(j/height*Math.PI))/2),columns=Array.from({length:height},()=>Array.from({length:width+1},(_,i)=>i/width)).flat()
 // The table expects the mean over cell centers, which differs a little from the exact integral.
 const sines=Array.from({length:height},(_,j)=>Math.sin((j+.5)/height*Math.PI)),sum=sines.reduce((a,b)=>a+b)
 let run=0
 rows.forEach((_,j)=>{rows[j]=run/sum;run+=sines[j]||0})
 scene.env={width,height,rgb:shared(Array(3*width*height).fill(level)),rows:shared(rows),columns:shared(columns),total:4*Math.PI*level,turn:0}
 scene.lights=[];scene.floor=null;scene.backdrop=null;scene.limit=Infinity;return scene
}
const nodeOf=(model,id)=>model.scene.nodes.find(node=>node.id===id)
function volume({position:p,index}){let sum=0;for(let i=0;i<index.length;i+=3){const [a,b,c]=[3*index[i],3*index[i+1],3*index[i+2]];sum+=p[a]*(p[b+1]*p[c+2]-p[b+2]*p[c+1])+p[a+1]*(p[b+2]*p[c]-p[b]*p[c+2])+p[a+2]*(p[b]*p[c+1]-p[b+1]*p[c])}return sum/6}
const cup='box outer (10cm,12cm,8cm) at (0,6cm,0)\nbox inner (8cm,12cm,6cm) at (0,7cm,0)\nsubtract cup outer [inner]\n'
function still(){
 // A box of 8 by 6 cm inside: 240 ml stand 5 cm high above the bottom at 1 cm.
 const model=compile(cup+'liquid tea in cup volume 240ml\nliquid half in cup full .5\nliquid low in cup level 2cm\ncheck watertight tea\n',{},quiet),tea=model.parts.get('tea')
 near(tea.depthM,.05,1e-6,'Depth');near(tea.levelM,.06,1e-6);near(tea.volumeMl,240,.01);near(tea.capacityMl,528,.05,'Capacity');near(tea.belowRimM,.06,1e-4)
 near(model.parts.get('half').depthM,.055,1e-5);near(model.parts.get('low').volumeMl,96,.01)
 // The part reaches a hair into the walls. Its surface is flat and exact.
 near(tea.top,.06,1e-7);near(tea.width,.0801,1.1e-4);near(volume(nodeOf(model,'tea').mesh)*1e6,240,1.5)
 // In a tilted vessel the surface stays level.
 const tilted=compile('group g turn (0,0,20) {\n box outer (10cm,12cm,8cm) at (0,6cm,0)\n box inner (8cm,12cm,6cm) at (0,7cm,0)\n subtract cup outer [inner]\n}\nliquid tea in g_cup volume 200ml\n',{},quiet),{position:p,normal:n}=nodeOf(tilted,'tea').mesh,top=tilted.parts.get('tea').levelM
 let flat=0;for(let i=0;i<p.length;i+=3)if(n[i+1]>.999){near(p[i+1],top,1e-6);flat++}assert.ok(flat>=4);near(tilted.parts.get('tea').volumeMl,200,.01)
 const over=failure(cup+'liquid tea in cup volume 600ml');assert.equal(over.code,'LIQUID');assert.match(over.message,/528/)
 assert.match(failure('box outer (10cm,12cm,8cm) at (0,6cm,0)\nbox hole (8cm,20cm,6cm) at (0,6cm,0)\nsubtract pipe outer [hole]\nliquid tea in pipe volume 20ml').message,/hold a liquid/)
 assert.equal(failure(cup+'liquid tea in cup volume 20mm').code,'UNITS');assert.equal(failure(cup+'liquid tea in cup').code,'LIQUID')
}
async function moving(){
 const model=compile(cup+'liquid stream pour 160ml at (0,22cm,0) radius 7mm seconds .9 over cup points 1500 clip serve duration 1.5\n',{},quiet),stream=model.parts.get('stream'),frames=model.scene.nodes.filter(node=>node.id==='stream'||/^stream_\d+$/.test(node.id)),clip=model.scene.motion.clips[0]
 assert.equal(frames.length,36);assert.equal(clip.shows.length,36);assert.ok(stream.largestVolumeError<.01,'Volume error '+stream.largestVolumeError);near(stream.lastVolumeMl,160,2,'Poured');assert.equal(stream.lostMl,undefined)
 // Nothing leaves the cup, and at the end the liquid covers the bottom up to about the right height.
 const {position:p}=frames.at(-1).mesh;let high=-1,low=1,wide=0,sum=0,n=0;for(let i=0;i<p.length;i+=3){low=Math.min(low,p[i+1]);wide=Math.max(wide,Math.abs(p[i])-.04,Math.abs(p[i+2])-.03);if(Math.abs(p[i])<.03&&Math.abs(p[i+2])<.02&&p[i+1]>.025){sum+=p[i+1];n++}high=Math.max(high,p[i+1])}
 assert.ok(wide<.002,'Through the wall by '+wide);near(low,.01,.003);near(sum/n,.01+.16/.0048*1e-3,.006,'Level');assert.ok(high<.07)
 // Only one frame is visible at rest and in every pose. The GLB switches them without blending.
 assert.equal(model.summary.parts,2);assert.equal(frames.filter(node=>!node.hidden).length,1)
 const early=studio(model,'front','draft',{},{clip:'serve',time:.2}).png,late=studio(model,'front','draft',{},{clip:'serve',time:1.45}).png;assert.ok(!early.equals(late))
 const data=finishGLB(await glb(model.scene),model.scene,model.stage),json=JSON.parse(data.subarray(20,20+data.readUInt32LE(12)).toString()),[animation]=json.animations
 assert.equal(animation.channels.filter(channel=>channel.target.path==='scale').length,36);assert.ok(animation.samplers.every(sampler=>sampler.interpolation==='STEP'));assert.equal(json.nodes.filter(node=>node.scale?.every(x=>x===0)).length,35)
 assert.match(failure('liquid a ball 2cm at (0,1m,0)').message,/clip/);assert.match(failure('liquid a clip c duration 1').message,/No liquid/)
}
async function gases(){
 const model=compile('box base (20cm,4cm,20cm) at (0,2cm,0)\nsmoke plume at (0,5cm,0) radius 5cm fire .8 over base cells 24 seconds 1.2 clip burn duration .4\ncloud puff (4m,2m,3m) at (0,6m,0) cells 32\n',{},quiet),plume=nodeOf(model,'plume'),frames=model.scene.nodes.filter(node=>/^plume_\d+$/.test(node.id))
 assert.equal(model.parts.get('plume').frames,5);assert.equal(frames.length,4);assert.ok(plume.volume.density.peak>.3&&plume.volume.heat.peak>.3);assert.ok(model.parts.get('plume').top>.3,'Hot air rises');assert.ok(model.parts.get('plume').bottom>.02,'and not through the base')
 // The shells for other programs are closed and lie inside the grid.
 const {mesh,volume:grid}=plume;assert.ok(volume(mesh)>0);for(let i=0;i<mesh.position.length;i++)assert.ok(mesh.position[i]>=grid.lo[i%3]-2*grid.cell&&mesh.position[i]<=grid.lo[i%3]+(grid.size[i%3]+2)*grid.cell)
 const data=finishGLB(await glb(model.scene),model.scene,model.stage),json=JSON.parse(data.subarray(20,20+data.readUInt32LE(12)).toString());assert.ok(json.materials.some(material=>material.alphaMode==='BLEND'&&material.pbrMetallicRoughness.baseColorFactor[3]<1))
 // VDB: the header, one numbered file for each frame, and the same total of density as in the grid.
 const files=exportVolumes(model);assert.deepEqual(files.map(file=>file.name).sort(),['plume_0000','plume_0001','plume_0002','plume_0003','plume_0004','puff'].sort())
 for(const {data} of files){assert.equal(data.readUInt32LE(0),0x56444220);assert.equal(data.readUInt32LE(8),224);assert.ok(data.includes('Tree_float_5_4_3'))}
 assert.equal(failure('smoke a at (0,0,0) radius 1cm height 1m width 1m').code,'SMOKE');assert.match(JSON.stringify(failure('smoke a at (0,0,0) radius 5cm fier 1')),/fire/)
}
function streams(){
 // Falling 10 cm from .15 m/s the speed grows to sqrt(.15^2+2*9.81*h), and the flow stays the same.
 const model=compile('box b (4cm,1cm,4cm) at (0,.5cm,0)\nliquid jet from (0,11cm,0) onto b width 3mm\nliquid side from (0,11cm,0) onto b width 3mm speed (.1,0,0)\ncheck watertight jet\ncheck watertight side\n',{},quiet),jet=model.parts.get('jet'),{position:p,index}=nodeOf(model,'jet').mesh
 near(jet.landingSpeed,Math.sqrt(.15**2+2*9.81*.1),.02);near(jet.flowMlPerSecond,Math.PI*.0015**2*.15*1e6,.01);assert.ok(volume({position:p,index})>0)
 // Half the width of a slice. The stream also sways a little.
 const wide=y=>{let lo=1,hi=-1;for(let i=0;i<p.length;i+=3)if(Math.abs(p[i+1]-y)<.0015){lo=Math.min(lo,p[i]);hi=Math.max(hi,p[i])}return (hi-lo)/2}
 const thinner=Math.sqrt(.15/Math.sqrt(.15**2+2*9.81*.05));near(wide(.06)/.0015,thinner,.05,'Half way');near(model.parts.get('side').landsAt[0],.1*Math.sqrt(2*.1/9.81),.0005)
 assert.match(failure('box b (4cm,1cm,4cm) at (0,.5cm,0)\nliquid jet from (0,0,0) onto b').message,/below/)
 // Steam rises from the middle of its part and is gone at the top.
 const steam=compile('cylinder cup (4cm,8cm) floor\nsteam vapor on cup\n',{},quiet),{volume:grid}=nodeOf(steam,'vapor'),part=steam.parts.get('vapor');assert.ok(part.bottom>.07&&part.top>.12&&part.top<.3);near(part.x,0,.012)
 const [nx,ny,nz]=grid.size,bytes=Buffer.from(grid.density.data,'base64'),row=j=>{let sum=0;for(let k=0;k<nz;k++)for(let i=0;i<nx;i++)sum+=bytes[(k*ny+j)*nx+i];return sum};assert.ok(row(Math.floor(ny*.9))<row(Math.floor(ny*.3))*.6,'Steam thins out')
 assert.equal(failure('cylinder cup (4cm,8cm) floor\nsteam vapor on cup fire 1').code,'SMOKE')
}
async function light(){
 // White fog in even light is invisible: every ray that it turns finds the same light.
 const model=compile('cloud puff (2m,2m,2m) at (0,2m,0) cells 24 density .6\n',{},quiet),middle=async change=>{
  const scene=uniform(prepare(model,{width:12,height:12,samples:384,maxDepth:64}));change?.(scene);const {color}=await traceScene(scene,1);let sum=0;for(let y=4;y<8;y++)for(let x=4;x<8;x++)sum+=color[3*(y*12+x)+1]/16;return sum
 }
 const white=await middle();assert.ok(white>.86&&white<1.01,'White fog '+white)
 const black=await middle(scene=>{for(const gas of scene.volumes){gas.color=[0,0,0];gas.density.fill(1);gas.sigma=.5/((gas.hi[2]-gas.lo[2]))}});assert.ok(black>.5&&black<.75,'exp(-.5) for a straight way: '+black)
}
initializeBooleans().then(async()=>{for(const run of [still,streams,moving,gases,light])await run();console.log(JSON.stringify({passed:true},null,2))}).catch(error=>{console.error(error.report?JSON.stringify(error.report,null,1).slice(0,3000):error);process.exitCode=1})
