const assert=require('node:assert/strict')
const {compile,glb,finishGLB,studio,initializeBooleans}=require('../dist/vormo.cjs')
const jpeg=require('./fixtures/jpeg.json')

const near=(a,b,tolerance,label='')=>assert.ok(Math.abs(a-b)<=tolerance,label+' '+a+' is not '+b)
function failure(source,options){
 try{compile(source,{},options)}catch(error){assert.ok(error.report,error.stack);return error.report}
 assert.fail('Expected an error for '+source)
}
const files=Object.fromEntries(Object.entries(jpeg).map(([name,{data}])=>[name+'.jpg',Buffer.from(data,'base64')]))
const options={audit:false,readBytes:name=>files[name]?{id:name,data:files[name]}:null}
async function exported(model){
 const binary=Buffer.from(finishGLB(await glb(model.scene),model.scene,model.stage)),length=binary.readUInt32LE(12),json=JSON.parse(binary.subarray(20,20+length)),start=28+length
 return {json,part(name){
  const {primitives:[{attributes,indices,material}]}=json.meshes[json.nodes.find(node=>node.name===name).mesh]
  const read=i=>{
   const a=json.accessors[i],v=json.bufferViews[a.bufferView],width={SCALAR:1,VEC2:2,VEC3:3}[a.type],size={5126:4,5125:4,5123:2}[a.componentType],at=start+(v.byteOffset||0)+(a.byteOffset||0)
   return Array.from({length:a.count},(_,k)=>Array.from({length:width},(_,c)=>{const o=at+(k*width+c)*size;return a.componentType===5126?binary.readFloatLE(o):size===4?binary.readUInt32LE(o):binary.readUInt16LE(o)}))
  }
  return {position:read(attributes.POSITION),normal:read(attributes.NORMAL),uv:read(attributes.TEXCOORD_0),index:read(indices).flat(),material:json.materials[material]}
 }}
}
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],dot=(a,b)=>a.reduce((sum,x,i)=>sum+x*b[i],0)
const triangles=({position,index})=>Array.from({length:index.length/3},(_,i)=>[0,1,2].map(k=>position[index[3*i+k]]))
const volume=mesh=>triangles(mesh).reduce((sum,[a,b,c])=>sum+dot(a,cross(b,c))/6,0)

function points(){
 // A computed circle equals the same points written out, with units, nesting and mixed lists.
 const circle=compile('extrude a (1cm) [(cos(i*30)*2cm,sin(i*30deg)*2cm) for i in 12]\n',{},options)
 assert.equal(circle.scene.nodes[0].points.length,12)
 near(circle.scene.nodes[0].points[3][1],.02,1e-12)
 const mixed=compile('let n = 3\ntube t (1mm) [(0,0,0),[(i*1cm+1cm,0,0),(i*1cm+1cm,5mm,0)] for i in n,(9cm,0,0)]\n',{},options)
 assert.deepEqual(mixed.scene.nodes[0].points.map(p=>p.map(x=>Math.round(x*1000))),[[0,0,0],[10,0,0],[10,5,0],[20,0,0],[20,5,0],[30,0,0],[30,5,0],[90,0,0]])
 const nested=compile('tube t (1mm) [(i*1cm,j*1cm,0) for i in 3 for j in i+1]\n',{},options)
 assert.equal(nested.scene.nodes[0].points.length,6)
 assert.equal(failure('extrude a (1cm) [(cos(i*30)*2cm,0) for i in 2.5]').code,'REPEAT')
 assert.equal(failure('extrude a (1cm) [(cos(k)*2cm,0) for i in 8]').code,'UNBOUND')
 assert.equal(failure('extrude a (1cm) [(1cm,0) for i in 900 for j in 900]').code,'LIMIT')
}
async function panels(){
 // Half a pipe: the closed form of a wall with the same thickness everywhere.
 const arc=n=>'[(35cm*cos(180-i*'+180/(n-1)+'),35cm*sin(180-i*'+180/(n-1)+')) for i in '+n+']'
 const model=compile('section a at 0 '+arc(181)+'\nsection b at 50cm '+arc(181)+'\nsurface s [a,b] thickness 4mm along normal\ncheck watertight s\ncheck thickness s min 4mm\n',{},options)
 const shell=(await exported(model)).part('s'),exact=Math.PI/2*(.35**2-.346**2)*.5
 near(volume(shell),exact,exact*2e-4,'Shell volume')
 const measured=model.checks.find(check=>check.what==='thickness s')
 near(measured.minimumM,.004,1e-5);near(measured.typicalM,.004,1e-6)
 // The outside lies to the left of the drawing direction, and flip changes it.
 const height=flip=>{const {parts}=compile('section a at 0 [(0,0),(10cm,0)]\nsection b at 10cm [(0,0),(10cm,0)]\nsurface s [a,b] thickness 2mm along normal'+flip+'\ncheck watertight s\n',{},options);return [parts.get('s').bottom,parts.get('s').top]}
 near(height('')[0],-.002,1e-9);near(height(' flip')[1],.002,1e-9)
 // Sharp folds keep the full wall on both sides of the corner.
 const step='[(0,0),(4cm,0),(4cm,4cm),(8cm,4cm)]'
 compile('section a at 0 '+step+'\nsection b at 9cm '+step+'\nsurface z [a,b] thickness 3mm along normal\ncheck watertight z\ncheck thickness z min 3mm\ncheck intersections z\n',{},options)
 assert.match(failure('section a at 0 '+arc(13)+'\nsection b at 50cm '+arc(13)+'\nsurface s [a,b] thickness 40cm along normal').message,/curves more tightly/)
 assert.match(failure('section a at 0 '+step+'\nsection b at 9cm '+step+'\nsurface z [a,b] thickness 3mm').message,/along normal/)
 assert.match(failure('section a at 0 [(0,0),(4cm,4cm),(4cm,0),(0,4cm)]\nsection b at 9cm [(0,0),(4cm,4cm),(4cm,0),(0,4cm)]\nsurface z [a,b]').message,/crosses itself/)
 // A wall that is thin in one place is found.
 const thin=failure('box a (10cm,10cm,10cm)\nbox b (6cm,6cm,6cm) at (1.9cm,0,0)\nsubtract c a [b]\ncheck thickness c min 2mm\n')
 near(thin.errors[0].minimumM,.001,1e-6)

 // Patches: a flat square, a saddle whose middle is the mean of its edges, and a bulge of a known height.
 const square='curve a [(0,0,0),(1m,0,0)]\ncurve b [(1m,0,0),(1m,1m,0)]\ncurve c [(0,1m,0),(1m,1m,0)]\ncurve d [(0,1m,0),(0,0,0)]\n'
 const flat=compile(square+'patch p [a,b,c,d] steps 10 thickness 1cm\ncheck watertight p\ncheck thickness p min 1cm\n',{},options)
 near(volume((await exported(flat)).part('p')),.01,1e-8);near(flat.parts.get('p').front,0,1e-9);near(flat.parts.get('p').back,-.01,1e-7)
 const domed=compile(square+'patch p [a,b,c,d] steps 10 bulge 5cm\n',{},options)
 near(domed.parts.get('p').front,.05,1e-7)
 const saddle=compile('curve a [(0,0,0),(1m,0,20cm)]\ncurve b [(1m,0,20cm),(1m,1m,0)]\ncurve c [(1m,1m,0),(0,1m,20cm)]\ncurve d [(0,1m,20cm),(0,0,0)]\npatch p [a,b,c,d] steps 2\n',{},options)
 const middle=(await exported(saddle)).part('p').position.find(p=>Math.abs(p[0]-.5)<1e-6&&Math.abs(p[1]-.5)<1e-6)
 near(middle[2],.1,1e-7)
 const ruled=compile('curve a [(0,0,0),(1m,0,0)]\ncurve b [(1m,1m,0),(0,1m,0)]\npatch p [a,b] steps (4,2)\npatch q [b,a] steps (4,2)\ncheck seam p start q end\n',{},options)
 assert.equal(ruled.parts.get('p').triangles??0,0)
 assert.match(failure(square.replace('(1m,1m,0)]\ncurve c','(1m,1.1m,0)]\ncurve c')+'patch p [a,b,c,d]').message,/do not meet/)
}
async function sweeps(){
 // A mitered frame has the volume of its outline times the length of its center line.
 const profile='profile p rect (2cm,3cm)\n'
 const frame=compile(profile+'sweep f p along [(0,0,0),(40cm,0,0),(40cm,30cm,0),(0,30cm,0)] straight closed up (0,0,1)\ncheck watertight f\ncheck intersections f\n',{},options)
 near(volume((await exported(frame)).part('f')),.02*.03*1.4,1e-8,'Frame volume')
 near(frame.parts.get('f').width,.42,1e-7);near(frame.parts.get('f').depth,.03,1e-7)
 const pipe=compile(profile+'sweep f p along [(0,0,0),(40cm,0,0),(40cm,30cm,0),(40cm,30cm,20cm)] straight\ncheck watertight f\n',{},options)
 near(volume((await exported(pipe)).part('f')),.02*.03*.9,1e-8,'Bent bar')
 // A closed smooth path is a torus.
 const torus=compile('profile p [(cos(i*10)*2cm,sin(i*10)*2cm) for i in 36]\nsweep t p along [(cos(i*15)*20cm,0,sin(i*15)*20cm) for i in 24] closed steps 180\ncheck watertight t\n',{},options)
 near(volume((await exported(torus)).part('t')),2*Math.PI**2*.2*.02**2,2*Math.PI**2*.2*.02**2*.01,'Torus')
 // Its start and end share one shading direction.
 const {position,normal}=(await exported(torus)).part('t'),seen=new Map()
 position.forEach((p,i)=>{const key=p.map(x=>x.toFixed(6)).join();if(seen.has(key))assert.ok(dot(normal[i],seen.get(key))>.9999);else seen.set(key,normal[i])})
 // Linear scaling gives a frustum.
 const horn=compile('profile p rect (10cm,10cm)\nsweep h p along [(0,0,0),(0,0,30cm)] scale .5 steps 8\ncheck watertight h\n',{},options)
 near(volume((await exported(horn)).part('h')),.3/3*(.01+.0025+.005),1e-8,'Frustum')
 assert.match(failure(profile+'sweep f p along [(0,0,0),(40cm,0,0),(1cm,1mm,0)] straight').message,/too sharply/)
 assert.match(failure(profile+'sweep f p along [(0,0,0),(4cm,0,0),(4cm,1cm,0),(0,1cm,0)] straight up (0,0,1)').message,/too wide/)
}
async function materials(){
 for(const [name,{pixels}] of Object.entries(jpeg)){
  // Read decoded pixels back through a GLB made from a normal map, which is stored unchanged.
  const model=compile('mat m image "'+name+'.jpg" tile 40cm\nbox b (40cm,40cm,1cm) m\n',{},options),{json}=await exported(model)
  assert.equal(json.images[0].mimeType,'image/jpeg')
  const {decodeJPEG}=require('../dist/vormo.cjs'),{width,height,rgb}=decodeJPEG(files[name+'.jpg'])
  assert.deepEqual([width,height],[40,24])
  for(const [x,y,...expected] of pixels)expected.forEach((value,c)=>near(rgb[3*(y*width+x)+c],value,3,name+' '+x+','+y))
 }
 const maps=await exported(compile('mat m image "baseline.jpg" normal "progressive.jpg" roughness "baseline.jpg" metalness "progressive.jpg" tile 20cm bump .5\nmat n #ff0000 roughness "baseline.jpg" rough .5\nbox b (40cm,40cm,1cm) m\nbox c (40cm,40cm,1cm) n\n',{},options))
 const body=maps.part('b').material
 assert.equal(body.pbrMetallicRoughness.roughnessFactor??1,1);assert.equal(body.pbrMetallicRoughness.metallicFactor??1,1)
 assert.ok(body.pbrMetallicRoughness.metallicRoughnessTexture&&body.pbrMetallicRoughness.baseColorTexture);assert.equal(body.normalTexture.scale,.5)
 near(maps.part('c').material.pbrMetallicRoughness.roughnessFactor,.5,1e-6)
 // The projection repeats twice over 40 cm.
 const across=maps.part('b').uv.map(p=>p[0]);near(Math.max(...across)-Math.min(...across),2,1e-6)

 const wall=await exported(compile('mat w bricks #ff0000 #00ff00 tile 45cm\nmat h hammered\nbox b (90cm,45cm,10cm) w\nsphere s (10cm) h\n',{},options))
 const brick=wall.part('b').material
 assert.deepEqual(brick.pbrMetallicRoughness.baseColorFactor??[1,1,1,1],[1,1,1,1]);assert.ok(brick.normalTexture)
 // Around a cylinder the image runs a whole number of times and stands upright.
 const round=(await exported(compile('mat m image "baseline.jpg" tile 20cm wrap\ncylinder c (10cm,40cm) m\n',{},options))).part('c')
 const side=round.normal.map((n,i)=>i).filter(i=>Math.abs(round.normal[i][1])<.5),u=side.map(i=>round.uv[i][0])
 near(Math.max(...u)-Math.min(...u),3,1e-6)
 const top=side.filter(i=>round.position[i][1]>.19).map(i=>round.uv[i][1]),bottom=side.filter(i=>round.position[i][1]<-.19).map(i=>round.uv[i][1])
 near(Math.max(...top),0,1e-5);near(Math.min(...bottom),2,1e-3)
 assert.equal(failure('mat m #ffffff wrap\nbox a (1cm,1cm,1cm) m').code,'MATERIAL')
 assert.equal(failure('mat m bricks image "baseline.jpg"\nbox a (1cm,1cm,1cm) m',options).code,'MATERIAL')
 files['broken.jpg']=files['baseline.jpg'].subarray(0,120)
 assert.equal(failure('mat m image "broken.jpg"\nbox a (1cm,1cm,1cm) m',options).code,'IMAGE')
}
async function decals(){
 const start='mat m image "baseline.jpg" fit\nmat p #808080\nbox b (20cm,20cm,20cm) p\ncylinder c (5cm,20cm) p at (40cm,0,0)\n'
 const flat=compile(start+'decal d (8cm,4cm) m on b facing front offset (2cm,1cm)\ndecal e (6cm,4cm) m on c facing right\n',{},options),{part}=await exported(flat),d=part('d')
 near(flat.parts.get('d').coveredShare,1,1e-6)
 near(flat.parts.get('d').width,.08,1e-7);near(flat.parts.get('d').height,.04,1e-7);near(flat.parts.get('d').left,-.02,1e-7)
 // Upright and not mirrored: right in the picture is right on the front face, and v runs down.
 const corner=(x,y)=>d.uv[d.position.findIndex(p=>Math.abs(p[0]-x)<1e-5&&Math.abs(p[1]-y)<1e-5)]
 corner(.06,.03).forEach((value,i)=>near(value,[1,0][i],1e-5));corner(-.02,-.01).forEach((value,i)=>near(value,[0,1][i],1e-5))
 // On the cylinder every vertex lies just above the radius.
 for(const [x,,z] of part('e').position)near(Math.hypot(x-.4,z),.05,2.5e-4)
 assert.equal(failure(start+'decal d (8cm,4cm) m on b at (90cm,0,0)',options).code,'DECAL')
 const over=compile(start+'decal d (8cm,4cm) m on b facing front offset (10cm,0) depth 1mm\n'.replace('10cm','9cm'),{},{readBytes:options.readBytes})
 assert.ok(over.summary.warnings.some(warning=>warning.code==='DECAL')||over.parts.get('d').coveredShare>.6)
 // A decal follows the part it lies on.
 const moving=compile(start+'decal d (8cm,4cm) m on b\nrig r {\n joint j at (0,0,0) axis (0,1,0) limits (-90,90)\n}\nattach b to r.j\nclip k on r duration 1 {\n key j at 0 angle 0\n key j at 1 angle 40\n}\n',{},options)
 assert.ok(moving.scene.motion.attachments.some(item=>item.part==='d'&&item.joint==='j'))
 assert.equal(studio(flat,'perspective','draft').png.toString('latin1',1,4),'PNG')
}
initializeBooleans().then(async()=>{
 points();await panels();await sweeps();await materials();await decals()
 console.log(JSON.stringify({passed:true}))
}).catch(error=>{console.error(error.report?JSON.stringify(error.report,null,1):error);process.exitCode=1})
