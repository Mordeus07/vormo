const assert=require('node:assert/strict')
const {compile,glb,finishGLB,studio,prepare,traceScene,initializeBooleans}=require('../dist/vormo.cjs')

const near=(a,b,tolerance,label='')=>assert.ok(Math.abs(a-b)<=tolerance,label+' '+a+' is not '+b)
const quiet={audit:false}
function failure(source,options=quiet){
 try{compile(source,{},options)}catch(error){assert.ok(error.report,error.stack);return error.report}
 assert.fail('Expected an error for '+source)
}
const copiesOf=(result,id)=>{const {count,data}=result.scene.nodes.find(node=>node.id===id).copies,bytes=Buffer.from(data,'base64');return Array.from({length:count},(_,i)=>Array.from({length:10},(_,k)=>bytes.readFloatLE(40*i+4*k)))}

function ground(){
 // Closed forms: a hill has its full height in the middle, half of it halfway down, and nothing outside.
 const hill=compile('terrain land (100m,100m) cells 100 base 5m {\n hill (10m,-20m) radius 20m height 8m\n}\nassert height(land,10m,-20m) == 8m\nassert abs(height(land,20m,-20m)-4m) < 1cm\nassert height(land,-40m,40m) == 0m\nassert slope(land,-40m,40m) == 0deg\ncheck watertight land\n',{},quiet)
 near(hill.parts.get('land').bottom,-5,1e-6)
 // Points between the grid follow the triangles that are drawn.
 const mesh=hill.scene.nodes[0].mesh,column=i=>[mesh.position[3*i],mesh.position[3*i+1],mesh.position[3*i+2]],[a,b,c]=[5045,5046,5146].map(column),middle=a.map((x,k)=>(x+b[k]+c[k])/3)
 compile('terrain land (100m,100m) cells 100 base 5m {\n hill (10m,-20m) radius 20m height 8m\n}\nassert abs(height(land,'+middle[0]+'m,'+middle[2]+'m)-'+middle[1]+'m) <= .01mm\n',{},quiet)
 // Level ground is level, and a riverbed only goes down.
 const source='terrain land (200m,120m) cells 200 {\n noise height 9m size 40m seed 3\n flat (40m,20m) size (30m,20m) level 6m blend 10m\n river [(-100m,-30m),(0,-20m),(100m,-35m)] width 8m depth 2m\n}\n'
 compile(source+'repeat i in 5 {\n assert height(land,28m+i*6m,12m+i*4m) == 6m\n}\n'+'repeat i in 9 {\n let x = -90m+i*20m\n assert height(land,x,-20m-.0015/1m*x*x) < 9m\n}\n',{},quiet)
 const land=compile(source,{},quiet).parts.get('land').field,line=[[-100,-30],[0,-20],[100,-35]],level=(x,z)=>{const i=Math.round((x-land.x0)/land.step[0]),j=Math.round((z-land.z0)/land.step[1]);return land.heights[j*(land.nx+1)+i]}
 assert.ok(level(-100,-30)>=level(0,-20)&&level(0,-20)>=level(100,-35),'The river runs downhill')
 // Rain moves soil but does not dig holes: the lowest point stays, and little of the volume is lost.
 const mountains='terrain land (200m,200m) cells 128 {\n ridges height 60m size 120m seed 2\n',before=compile(mountains+'}\n',{},quiet).parts.get('land').field.heights,after=compile(mountains+' erode drops 20000\n}\n',{},quiet).parts.get('land').field.heights
 const sum=list=>list.reduce((s,x)=>s+x,0);assert.ok(Math.min(...after)>=Math.min(...before)-.5);near(sum(after)/sum(before),1,.06,'Soil');assert.notDeepEqual([...after.slice(0,500)],[...before.slice(0,500)])
 // The same source gives the same ground.
 assert.deepEqual([...compile(mountains+' erode drops 2000\n}\n',{},quiet).parts.get('land').field.heights.slice(4000,4100)],[...compile(mountains+' erode drops 2000\n}\n',{},quiet).parts.get('land').field.heights.slice(4000,4100)])
 assert.equal(failure('terrain land (10m,10m) {\n hill (0,0) radius 3m\n}\n').code,'TERRAIN')
 assert.equal(failure('box b (1m,1m,1m)\nassert height(b,0,0) == 1m\n').code,'TYPE')
 const road=compile('terrain land (100m,100m) cells 60 {\n noise height 4m size 30m\n}\nroad r [(-40m,0),(0,10m),(40m,0)] width 5m on land\ncheck watertight r\ncheck intersections r\nroad d [(-40m,20m),(40m,20m)] width 1m dash (2m,3m)\ncheck watertight d\n',{},quiet)
 near(road.parts.get('d').width,77,.5) // 16 dashes, the last one ends at 77 m.
}
async function copies(){
 const source='group lamp {\n cylinder pole (5cm,2m) at (0,1m,0)\n box head (30cm,10cm,10cm) at (10cm,2m,0) turn (0,0,10)\n}\nplace row of lamp {\n repeat i in 5 {\n  copy at (i*3m,0,0) turn i*90 scale (1,1+i,1)\n }\n}\nassert row.count == 5\nassert abs(row.width-12.2m) < 20cm\n'
 const row=compile(source,{},quiet);assert.equal(row.summary.parts,2);assert.deepEqual(row.summary.copies,{row:5})
 const list=copiesOf(row,'lamp_pole');near(list[4][0],12,1e-6);near(list[1][4],Math.SQRT1_2,1e-6);near(list[3][8],4,1e-6)
 near(row.summary.bounds.max[1],2*5+.5,.4)
 // The GLB stores one mesh and the placements.
 const binary=Buffer.from(finishGLB(await glb(row.scene),row.scene,row.stage)),length=binary.readUInt32LE(12),json=JSON.parse(binary.subarray(20,20+length)),node=json.nodes.find(n=>n.name==='lamp_pole'),{attributes}=node.extensions.EXT_mesh_gpu_instancing
 assert.ok(json.extensionsUsed.includes('EXT_mesh_gpu_instancing'));assert.equal(json.accessors[attributes.TRANSLATION].count,5);assert.equal(json.accessors[attributes.SCALE].type,'VEC3')
 // A picture of copies equals a picture of the same boxes built one by one, in both renderers.
 const scene=(body)=>'mat a #cc4444 rough .6\nmat f #888888\nbox floor_plate (3m,2cm,2m) f floor\n'+body
 const placed=compile(scene('box b (20cm,30cm,10cm) a at (0,17cm,0)\nplace all of b {\n repeat i in 4 {\n  copy at (i*50cm-75cm,0,i*20cm-30cm) turn i*25\n }\n}\n'),{},quiet)
 const built=compile(scene('repeat i in 4 {\n box b (20cm,30cm,10cm) a turn (0,i*25,0) at (i*50cm-75cm,17cm,i*20cm-30cm)\n}\n'),{},quiet)
 const difference=(x,y)=>{let sum=0;for(let i=0;i<x.length;i++)sum+=Math.abs(x[i]-y[i]);return sum/x.length}
 const {inflateSync}=require('node:zlib'),pixels=({png})=>{const at=png.indexOf('IDAT')-4;return inflateSync(png.subarray(at+8,at+8+png.readUInt32BE(at)))}
 assert.ok(difference(pixels(studio(placed,'perspective','draft')),pixels(studio(built,'perspective','draft')))<1.2,'Fast pictures agree')
 const photo=model=>traceScene(prepare(model,{width:64,height:48,samples:64}),1),[one,two]=[await photo(placed),await photo(built)]
 assert.ok(difference(one.color,two.color)<.004,'Traced pictures agree')
 for(const line of ['check watertight row','box c (1m,1m,1m) on row'])assert.equal(failure(source+line+'\n').code,'TYPE')
 assert.equal(failure('box b (1m,1m,1m)\nplace p of b {\n copy turn 3\n}\n').code,'PLACEMENT')
}
function scattering(){
 const land='terrain land (100m,100m) cells 80 {\n hill (0,0) radius 40m height 30m\n}\nroad way [(-50m,45m),(50m,45m)] width 4m on land\nbox hut (6m,4m,6m) at (30m,2m,-40m)\ncylinder stem (20cm,2m) at (0,1m,0)\n'
 const forest=compile(land+'scatter wood of stem on land count 300 seed 5 spacing 2m scale (.5,1.5) slope 60 above 1m below 25m avoid [way,hut] by 1m sink 10cm\n',{},quiet),list=copiesOf(forest,'stem'),field=forest.parts.get('land').field
 assert.equal(list.length,300)
 const at=(x,z)=>30*(t=>t<=0?0:t*t*(3-2*t))(1-Math.hypot(x,z)/40)
 for(const [i,[x,y,z,,,,,s]] of list.entries()){
  near(y+.1,at(x,z),.15,'On the ground');assert.ok(y+.1>=.9&&y+.1<=25.1&&s>=.5&&s<=1.5)
  assert.ok(Math.abs(z-45)>2+1&&!(Math.abs(x-30)<4&&Math.abs(z+40)<4))
  for(const [u,,w] of list.slice(0,i))assert.ok(Math.hypot(x-u,z-w)>=2-1e-4)
 }
 assert.ok(field)
 assert.equal(failure(land+'scatter wood of stem on land count 10 above 90m\n').code,'SCATTER')
 const crowded=compile(land+'scatter wood of stem on land count 5000 spacing 8m\n',{},{});assert.ok(crowded.summary.warnings.some(w=>w.code==='SCATTER'))
 // random(i) is repeatable and evenly spread.
 const values=compile('repeat i in 200 {\n sphere s (1cm) at (random(i)*1m,random(i,1)*1m,0)\n}\n',{},quiet),x=[...values.parts.values()].map(part=>part.x);near(x.reduce((a,b)=>a+b)/200,.5,.06);assert.equal(new Set(x).size,200)
}
function budget(){
 // A hundred thousand copies are checked quickly and stay small.
 const start=performance.now(),many=compile('box b (10cm,10cm,10cm) at (0,5cm,0)\nplace field of b {\n repeat i in 320 {\n  repeat j in 320 {\n   copy at (i*20cm,0,j*20cm)\n  }\n }\n}\n',{},{}),seconds=(performance.now()-start)/1000
 assert.equal(many.summary.copies.field,102400);assert.equal(many.summary.drawnTriangles,1228800);assert.ok(seconds<20,'Took '+seconds+' s')
 return seconds
}
initializeBooleans().then(async()=>{ground();await copies();scattering();const seconds=budget();console.log(JSON.stringify({passed:true,copies:102400,seconds:Math.round(seconds*10)/10}))}).catch(error=>{console.error(error.report?JSON.stringify(error.report,null,1):error);process.exitCode=1})
