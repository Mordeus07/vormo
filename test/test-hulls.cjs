// Bodies from their outlines, panels and lines that follow a surface, and places for the picture.
const assert=require('node:assert/strict')
const {compile,exportCad,finishGLB,glb,initializeBooleans,prepare,studio}=require('../dist/vormo.cjs')

const quiet={audit:false},near=(a,b,tolerance,label='')=>assert.ok(Math.abs(a-b)<=tolerance,label+' '+a+' is not '+b)
function failure(source){
 try{compile(source,{},quiet)}catch(error){assert.ok(error.report,error.stack);return error.report}
 assert.fail('Expected an error for '+source)
}
const meshOf=(model,id)=>model.scene.nodes.find(node=>node.id===id).mesh,points=({position:p})=>Array.from({length:p.length/3},(_,i)=>p.slice(3*i,3*i+3))
function volume({position:p,index}){let sum=0;for(let i=0;i<index.length;i+=3){const [a,b,c]=[3*index[i],3*index[i+1],3*index[i+2]];sum+=p[a]*(p[b+1]*p[c+2]-p[b+2]*p[c+1])+p[a+1]*(p[b+2]*p[c]-p[b]*p[c+2])+p[a+2]*(p[b]*p[c+1]-p[b+1]*p[c])}return sum/6}
const bar=square=>`hull h {\n top [(-1m,20cm),(1m,20cm)]\n bottom [(-1m,0),(1m,0)]\n width [(-1m,30cm),(1m,30cm)]\n belly .5\n square ${square}\n}\n`
function bodies(){
 // An oval bar has the volume of an ellipse times its length. Squarer sections approach the box and stay inside it.
 const round=compile(bar(0)+'check watertight h\n',{},quiet),part=round.parts.get('h');near(volume(meshOf(round,'h')),Math.PI*.15*.1*2,.0009,'Oval');near(part.width,.3,1e-6);near(part.height,.2,1e-6);near(part.depth,2,1e-9)
 const box=volume(meshOf(compile(bar(1),{},quiet),'h')),half=volume(meshOf(compile(bar(.5),{},quiet),'h'));assert.ok(box>.94*.12&&box<.12&&half<box&&half>volume(meshOf(round,'h')))
 // The outlines are met at the given places, and a curve does not swing past its points.
 const model=compile('hull h ends 5cm {\n top [(-1m,30cm),(0,30cm),(20cm,80cm),(1m,80cm)]\n bottom [(-1m,0),(1m,10cm)]\n width [(-1m,40cm),(0,1m),(1m,40cm)]\n lean .4\n bend [(-1m,0),(1m,20cm)]\n}\ncheck watertight h\n',{},quiet),all=points(meshOf(model,'h')),at=(z,pick)=>all.filter(p=>Math.abs(p[2]-z)<.02).map(pick)
 near(Math.max(...all.map(p=>p[1])),.8,1e-6,'Highest');near(Math.max(...at(-.5,p=>p[1])),.3,.002,'Level part');near(Math.max(...at(0,p=>p[0]))-Math.min(...at(0,p=>p[0])),1,.012,'Width in the middle');near((Math.max(...at(0,p=>p[0]))+Math.min(...at(0,p=>p[0])))/2,.1,.004,'Bend')
 const top=at(0,p=>p).filter(p=>p[1]>.27),foot=at(0,p=>p).filter(p=>p[1]>.1&&p[1]<.17);assert.ok(Math.max(...top.map(p=>p[0]-.1))<.62*Math.max(...foot.map(p=>p[0]-.1)),'The sides lean in')
 assert.equal(failure('hull h {\n top [(0,1m),(1m,1m)]\n width [(0,1m),(1m,1m)]\n}').code,'HULL');assert.match(failure('hull h {\n top [(1m,1m),(0,1m)]\n bottom [(0,0),(1m,0)]\n width [(0,1m),(1m,1m)]\n}').message,/backwards/)
 assert.match(failure('hull h {\n top [(0,0),(1m,0)]\n bottom [(0,1m),(1m,1m)]\n width [(0,1m),(1m,1m)]\n}').message,/no height/);assert.match(JSON.stringify(failure('hull h {\n topp [(0,0),(1m,0)]\n}')),/top/);assert.equal(failure(bar(3)).code,'RANGE')
}
const ball='sphere s (10cm) at (0,10cm,0) detail high\n'
function panels(){
 // On a sphere a panel is a cap that stands out by exactly `raise`.
 const model=compile(ball+'overlay cap on s facing right ellipse (8cm,8cm) at (0,10cm) raise 3mm\noverlay both on s facing sides rect (6cm,4cm) round 1cm at (0,10cm) raise 2mm\ncheck watertight cap\ncheck watertight both\n',{},quiet),cap=points(meshOf(model,'cap')),far=p=>Math.hypot(p[0],p[1]-.1,p[2])
 near(Math.max(...cap.map(far)),.103,2e-4,'Raised');near(model.parts.get('cap').hi[0],.103,2e-4);near(model.parts.get('cap').height,.08,.004);assert.ok(volume(meshOf(model,'cap'))>0)
 const both=model.parts.get('both');near(both.hi[0],-both.lo[0],1e-4,'Both sides');near(both.hi[0],.102,3e-4)
 // A panel covers a board from end to end, although its middle lies lower than half its height.
 {const board=compile('hull deck ends (5cm,5cm) {\n top [(-40cm,16cm),(-27cm,11cm),(27cm,11cm),(40cm,16cm)]\n bottom [(-40cm,15cm),(-27cm,10cm),(27cm,10cm),(40cm,15cm)]\n width [(-40cm,16cm),(40cm,16cm)]\n square .9\n}\noverlay grip on deck facing top [(-6cm,-34cm),(6cm,-34cm),(6cm,34cm),(-6cm,34cm)] raise .8mm\n',{},quiet),grip=board.parts.get('grip'),mesh=meshOf(board,'grip');assert.ok(grip.lo[1]<.111&&grip.hi[1]>.12);let covered=0;for(let i=0;i<mesh.index.length;i+=3){const [a,b,c]=[0,1,2].map(k=>mesh.position.slice(3*mesh.index[i+k],3*mesh.index[i+k]+3)),area=((b[2]-a[2])*(c[0]-a[0])-(b[0]-a[0])*(c[2]-a[2]))/2;if(area>0)covered+=area}assert.ok(Math.abs(covered-.12*.68)<.002,'covered '+covered)}
 // An open tube takes words and panels as well, from every side.
 for(const [side,outline,at] of [['front','(2cm,0),(2.4cm,3cm),(2cm,6cm)','(0,3cm)'],['back','(2cm,0),(2.4cm,3cm),(2cm,6cm)','(0,3cm)'],['left','(2cm,0),(2.4cm,3cm),(2cm,6cm)','(0,3cm)'],['right','(2cm,0),(2.4cm,3cm),(2cm,6cm)','(0,3cm)'],['top','(6cm,0),(1cm,3cm)','(0,3.5cm)']])for(const what of ['text "4x" size 1cm','ellipse (2cm,1cm)']){
  const open=compile('lathe tube ['+outline+']\noverlay o on tube facing '+side+' '+what+' at '+at+' raise .4mm\n',{},quiet),mesh=meshOf(open,'o');assert.ok(volume(mesh)>0,side+' '+what+' faces outwards');assert.ok(Math.max(open.parts.get('o').width,open.parts.get('o').depth)>.005,side+' '+what)
 }
 // The body stays as it is.
 near(model.parts.get('s').width,.2,1e-6);assert.equal(model.summary.parts,3)
 assert.match(failure(ball+'overlay a on s facing front ellipse (1cm,1cm) at (50cm,0)').message,/misses/);assert.match(JSON.stringify(failure(ball+'overlay a on s facing rihgt ellipse (1cm,1cm)')),/right/)
}
function lines(){
 const model=compile(ball+'strip ring on s facing right [(-6cm,10cm),(6cm,10cm)] width 4mm raise 1mm\nstrip thread on s facing front [(-5cm,10cm),(5cm,10cm)] width 2mm raise 1mm dash (6mm,4mm)\nstrip loop on s facing top [(-4cm,0),(0,4cm),(4cm,0),(0,-4cm)] smooth closed width 3mm raise 1mm\ncheck watertight ring\ncheck watertight thread\ncheck watertight loop\n',{},quiet),far=p=>Math.hypot(p[0],p[1]-.1,p[2])
 const ring=points(meshOf(model,'ring')).map(far);near(Math.max(...ring),.101,1.5e-4,'Raised line');assert.ok(Math.min(...ring)>.0985,'It lies on the surface');near(model.parts.get('ring').depth,.12,.002);near(model.parts.get('ring').height,.004,3e-4)
 for(const id of ['ring','thread','loop'])assert.ok(volume(meshOf(model,id))>0,id)
 // Ten centimetres hold ten stitches of 6 mm with gaps of 4 mm. Each is a piece of its own.
 const {index,position}=meshOf(model,'thread'),group=Array.from({length:position.length/3},(_,i)=>i),find=i=>group[i]===i?i:group[i]=find(group[i]),spot=new Map();points({position}).forEach((p,i)=>{const key=p.map(x=>Math.round(x*1e7)).join();if(spot.has(key))group[find(i)]=find(spot.get(key));else spot.set(key,i)});for(let i=0;i<index.length;i+=3){group[find(index[i])]=find(index[i+1]);group[find(index[i+2])]=find(index[i+1])}
 const pieces=new Set(group.map((_,i)=>find(i))).size;assert.ok(pieces>=9&&pieces<=11,'Stitches '+pieces)
 assert.match(failure(ball+'strip a on s facing right [(50cm,0),(60cm,0)]').message,/misses/);assert.equal(failure(ball+'strip a on s facing right [(0,10cm)]').code,'STRIP')
}
// Pieces of a mesh that do not touch each other.
function pieces({position,index}){const group=Array.from({length:position.length/3},(_,i)=>i),find=i=>{while(group[i]!==i)i=group[i]=group[group[i]];return i},spot=new Map();points({position}).forEach((p,i)=>{const key=p.map(x=>Math.round(x*1e6)).join();if(spot.has(key))group[find(i)]=find(spot.get(key));else spot.set(key,i)});for(let i=0;i<index.length;i+=3){group[find(index[i])]=find(index[i+1]);group[find(index[i+2])]=find(index[i+1])}return new Set(group.map((_,i)=>find(i))).size}
function arches(){
 const rows=' top [(-2m,1m),(2m,1m)]\n bottom [(-2m,20cm),(2m,20cm)]\n width [(-2m,1.8m),(2m,1.8m)]\n square .5\n',plain=compile('hull car ends 20cm {\n'+rows+'}\n',{},quiet),model=compile('hull car ends 20cm {\n'+rows+' arch (1.2m,35cm) radius 40cm flare 5cm depth 30cm\n}\ncheck watertight car\ncheck watertight car_liner\n',{},quiet),all=points(meshOf(model,'car')),part=model.parts.get('car')
 // The wing reaches half of the width plus the flare, and is the same on both sides.
 near(part.arches[0].openingAtM,.95,1e-9);near(part.hi[0],.95,.004,'Wing');near(part.lo[0],-part.hi[0],1e-4)
 // Nothing of the body is left where the wheel stands, on both sides, and the middle stays.
 const inside=all.filter(([x,y,z])=>Math.abs(x)>.66&&Math.hypot(z-1.2,y-.35)<.395);assert.equal(inside.length,0);assert.ok(volume(meshOf(model,'car'))<volume(meshOf(plain,'car')))
 // The opening is upright: its edge stands in one plane above the axle.
 const edge=all.filter(([x,y,z])=>x>.8&&y>.5&&Math.abs(Math.hypot(z-1.2,y-.35)-.4)<.002);assert.ok(edge.length>10);assert.ok(Math.max(...edge.map(p=>p[0]))-Math.min(...edge.filter(p=>p[0]>.9).map(p=>p[0]))<.05)
 // Far from the wheel the body does not change.
 near(Math.max(...all.filter(p=>p[2]<-.5).map(p=>p[0])),.9,1e-3)
 assert.ok(points(meshOf(model,'car_liner')).every(([x,y,z])=>Math.abs(x)<.94&&Math.hypot(z-1.2,y-.35)<.42));assert.equal(model.summary.parts,2)
 assert.equal(failure('hull car {\n'+rows+' arch (1m,30cm)\n}').code,'HULL');assert.match(JSON.stringify(failure('hull car {\n'+rows+' arch (1m,30cm) raduis 30cm\n}')),/radius/)
}
function soft(){
 // The rim of a round hole is a ring: its volume is that of a torus.
 const block='box b (20cm,4cm,20cm) at (0,2cm,0)\ncylinder hole (5cm,10cm) at (0,2cm,0)\nsubtract out b [hole]\n',ring=compile(block+'rim r on out near (5cm,4cm,0) width 1cm\ncheck watertight r\n',{},quiet),torus=2*Math.PI*Math.PI*.05*.005**2
 assert.equal(ring.parts.get('r').closed,true);near(volume(meshOf(ring,'r')),torus,torus*.09,'Torus');near((ring.parts.get('r').lo[1]+ring.parts.get('r').hi[1])/2,.04,2e-4);near(ring.parts.get('r').hi[0],.055,.0008);assert.equal(failure('sphere s (5cm)\nrim r on s near (0,5cm,0) width 5mm').code,'RIM')
 // Buttons go in by the depth, the back of the cushion stays flat, and the cushion is replaced.
 const cushion='box pad (60cm,40cm,14cm) round 4cm at (0,20cm,0)\n',model=compile(cushion+'tuft t on pad facing front grid (3,2) depth 3cm button 2cm\ncheck watertight t\n',{},quiet),face=points(meshOf(model,'t')),at=(x,y,r)=>face.filter(p=>p[2]>0&&Math.hypot(p[0]-x,p[1]-y)<r).map(p=>p[2])
 near(Math.min(...at(0,.1,.01)),.04,.004,'Button');assert.ok(Math.max(...at(.1,.2,.03))>.062,'Full between the buttons');near(Math.min(...face.map(p=>p[2])),-.07,1e-4);assert.equal(model.parts.get('t').buttons,6);assert.equal(pieces(meshOf(model,'t_buttons')),6);assert.ok(!model.scene.nodes.some(node=>node.id==='pad'))
 assert.equal(compile(cushion+'tuft t on pad facing front diamond (3,2)\n',{},quiet).parts.get('t').buttons,5);assert.equal(failure(cushion+'tuft t on pad facing front grid (0,2)').code,'RANGE');assert.equal(failure(cushion+'tuft t on pad facing front grid (2,2) depth 30cm').code,'RANGE')
 // Four pairs of holes: one straight lace and six crossing ones. They lie on the shoe and never sink through it.
 const shoe='box shoe (12cm,6cm,24cm) round 1cm at (0,3cm,0)\n',laces=compile(shoe+'mat steel chrome\nlaces l on shoe facing top [(2cm,6cm),(2cm,4cm),(2cm,2cm),(2cm,0)] width 6mm raise 2mm eyelets steel\ncheck watertight l\n',{},quiet),lace=meshOf(laces,'l')
 assert.equal(pieces(lace),7);assert.equal(pieces(meshOf(laces,'l_eyelets')),8);assert.ok(volume(lace)>0);const box=laces.parts.get('l');near(box.lo[0],-box.hi[0],2e-4);assert.ok(box.hi[1]>.062&&box.hi[1]<.066,'Height '+box.hi[1]);assert.ok(box.lo[1]>.056)
 assert.ok(compile(shoe+'laces l on shoe facing top [(2cm,4cm),(2cm,2cm),(2cm,0)] width 6mm bow 8cm\n',{},quiet).parts.get('l').width>.06)
 assert.equal(failure(shoe+'laces l on shoe facing top [(2cm,4cm),(20cm,2cm)] width 6mm').code,'LACES')
}
async function places(){
 const plain='cylinder cup (4cm,9cm) floor\n',bare=compile(plain,{},quiet)
 for(const kind of ['table','kitchen','room','garage','street','outdoor','sea','forest','desert','snow','moon','showroom','workshop','portrait','dark']){
  const model=compile('setting '+kind+'\n'+plain,{},quiet)
  // The model itself does not change: its bounds, its parts and the files made of it.
  assert.deepEqual(model.summary.bounds,bare.summary.bounds,kind);assert.equal(model.summary.parts,1)
  const scene=prepare(model,{width:48,height:40,samples:1});if(kind!=='dark')assert.ok(scene.mat.length>prepare(bare,{width:48,height:40,samples:1}).mat.length,kind)
  // The camera frames the cup and not the walls.
  assert.ok(scene.camera.report.distanceM<1.2,kind+' '+scene.camera.report.distanceM);assert.ok(studio(model,'perspective','draft').png.length>2000)
 }
 const data=finishGLB(await glb(compile('setting garage\n'+plain,{},quiet).scene),compile('setting garage\n'+plain,{},quiet).scene,bare.stage),json=JSON.parse(data.subarray(20,20+data.readUInt32LE(12)).toString());assert.ok(!JSON.stringify(json.nodes).includes('setting0'))
 assert.ok(!exportCad(compile('setting table\n'+plain,{},quiet),'step').data.toString().includes('setting0'))
 // Whatever side the picture is taken from, the wall stays behind the model and the lamp before it.
 for(const kind of ['table','room','workshop']){const seen=[0,100,180,260].map(turn=>studio(compile('setting '+kind+'\nmat w #c8c4bc\ncylinder cup (4cm,9cm) w floor\n',{},quiet),'perspective','draft',{camera:[turn,12]}).metrics.meanLuma);for(const light of seen)near(light/seen[0],1,.12,kind+' from all sides '+seen)}
 // What the model sets itself has priority.
 const own=compile('setting table\ncamera (70,30) lens 40\nlight key power 9\n'+plain,{},quiet).stage;assert.deepEqual(own.camera,[70,30]);assert.equal(own.lens,40);assert.equal(own.lights.key.power,9)
 assert.match(JSON.stringify(failure('setting garge\n'+plain)),/garage/)
}
initializeBooleans().then(async()=>{for(const run of [bodies,panels,lines,arches,soft,places])await run();console.log(JSON.stringify({passed:true},null,2))}).catch(error=>{console.error(error.report?JSON.stringify(error.report,null,1).slice(0,3000):error);process.exitCode=1})
