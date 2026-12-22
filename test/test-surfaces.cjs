const assert=require('node:assert/strict')
const {deflateSync,crc32}=require('node:zlib')
const {compile,glb,finishGLB,studio,initializeBooleans}=require('../dist/solidra.cjs')

const near=(a,b,tolerance,label='')=>assert.ok(Math.abs(a-b)<=tolerance,label+' '+a+' is not '+b)
function failure(source,options){
 try{compile(source,{},options)}catch(error){assert.ok(error.report,error.stack);return error.report}
 assert.fail('Expected an error')
}
// Write a small PNG with a chosen color type so that the decoder is tested against independent bytes.
function png(width,height,type,pixel,extra=[]){
 const word=n=>{const b=Buffer.alloc(4);b.writeUInt32BE(n);return b},chunk=(name,data)=>{const body=Buffer.concat([Buffer.from(name),data]);return Buffer.concat([word(data.length),body,word(crc32(body))])}
 const rows=[]
 let above
 for(let y=0;y<height;y++){
  const row=Buffer.from(Array.from({length:width},(_,x)=>pixel(x,y)).flat())
  // Alternate the "none" and "up" filters.
  rows.push(Buffer.from([y%2?2:0]),y%2?Buffer.from(row.map((v,i)=>v-above[i])):row);above=row
 }
 return Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),chunk('IHDR',Buffer.concat([word(width),word(height),Buffer.from([8,type,0,0,0])])),...extra.map(([name,data])=>chunk(name,data)),chunk('IDAT',deflateSync(Buffer.concat(rows))),chunk('IEND',Buffer.alloc(0))])
}
// Read one mesh of a GLB as triangles with positions, normals and texture coordinates.
function read(binary,name){
 const json=JSON.parse(binary.subarray(20,20+binary.readUInt32LE(12))),start=28+binary.readUInt32LE(12),node=json.nodes.find(n=>n.name===name),[primitive]=json.meshes[node.mesh].primitives
 const values=i=>{
  const a=json.accessors[i],v=json.bufferViews[a.bufferView],width={SCALAR:1,VEC2:2,VEC3:3}[a.type],size={5126:4,5125:4,5123:2}[a.componentType],at=start+(v.byteOffset||0)+(a.byteOffset||0)
  return Array.from({length:a.count},(_,k)=>Array.from({length:width},(_,c)=>{const o=at+(k*width+c)*size;return a.componentType===5126?binary.readFloatLE(o):size===4?binary.readUInt32LE(o):binary.readUInt16LE(o)}))
 }
 const {POSITION,NORMAL,TEXCOORD_0}=primitive.attributes
 return {json,primitive,position:values(POSITION),normal:values(NORMAL),uv:TEXCOORD_0===undefined?null:values(TEXCOORD_0),index:primitive.indices===undefined?null:values(primitive.indices).flat()}
}
const sub=(a,b)=>a.map((x,i)=>x-b[i]),cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0)
const volume=({position,index})=>{let v=0;for(let i=0;i<index.length;i+=3){const [a,b,c]=[0,1,2].map(k=>position[index[i+k]]);v+=dot(a,cross(b,c))/6}return v}
const part=(result,id)=>result.parts.get(id)

async function rounding(){
 // Closed forms. A rounded convex edge removes r²(1 - pi/4) per length, and a corner adds the ball terms.
 const r=.01,side=.06,box='box a (6cm,6cm,6cm)\n',edge=r*r*(1-Math.PI/4)
 const vertical=part(compile(box+'fillet f a radius 1cm edges vertical steps 24\ncheck watertight f\n'),'f')
 near(vertical.removedM3,4*side*edge,4*side*edge*.01,'Vertical fillets')
 const all=part(compile(box+'fillet f a radius 1cm steps 24\ncheck watertight f\n'),'f')
 const inner=side-2*r,rounded=inner**3+6*inner*inner*r+3*Math.PI*r*r*inner+4/3*Math.PI*r**3
 near(all.volumeM3,rounded,rounded*3e-4,'Rounded cube');assert.equal(all.edges,12)
 const cut=part(compile(box+'chamfer f a size 1cm edges top\n'),'f')
 // Four prisms of area r²/2. Neighbors share a corner piece of r³/3.
 near(cut.removedM3,4*side*r*r/2-4*r**3/3,1e-10,'Chamfer');near(cut.width,side,1e-7)
 const step='box a (12cm,4cm,8cm) floor\nbox s (5cm,2cm,10cm) at (3.5cm,4cm,0)\nsubtract raw a [s]\n'
 const web=part(compile(step+'fillet f raw radius 6mm edges concave steps 24\ncheck watertight f\n'),'f')
 near(web.addedM3,.08*.006**2*(1-Math.PI/4),2e-9,'Inner corner')
 const mixed=part(compile(step+'fillet f raw radius 4mm edges all\ncheck watertight f\ncheck intersections f\n'),'f')
 assert.ok(mixed.convexEdges>10&&mixed.concaveEdges===1)
 // A hole rim, a rim after another fillet, and a turned part.
 const pipe=compile('cylinder t (3cm,5cm) at (0,2.5cm,0)\ncylinder b (18mm,6cm) at (0,2.5cm,0)\nsubtract p t [b]\nfillet q p radius 5mm edges top steps 24\nchamfer z q size 2mm edges bottom\ncheck watertight z\ncheck void z from (0,-1cm,0) to (0,6cm,0) radius 17mm\n')
 assert.equal(part(pipe,'q').edges,96)
 near(part(pipe,'q').removedM3,.005**2*(1-Math.PI/4)*2*Math.PI*(.03+.018),1e-8,'Rims')
 compile('box a (6cm,3cm,4cm) turn (20,30,40)\nfillet f a radius 5mm\ncheck watertight f\n')
 // Shading follows the surface on every triangle.
 const mesh=read(Buffer.from(await glb(pipe.scene)),'z')
 for(let i=0;i<mesh.index.length;i+=3){
  const ids=mesh.index.slice(i,i+3),[a,b,c]=ids.map(k=>mesh.position[k]),n=cross(sub(b,a),sub(c,a)),length=Math.hypot(...n)
  for(const k of ids)assert.ok(dot(mesh.normal[k],n)>.7*length,'Shading normal points away from its face')
 }
 const large=failure('box a (5cm,4mm,5cm)\nfillet f a radius 3mm\n')
 assert.equal(large.code,'FILLET');near(large.largestM,.002,1e-6)
 assert.match(failure('sphere a (1cm)\nfillet f a radius 1mm\n').message,/No sharp edges/)
 assert.match(failure('box a (1cm,1cm,1cm)\nfillet f a radius 1mm edges upper\n').message,/Expected edges/)
 assert.match(failure('tube a (1cm) [(0,0,0),(0,1,0)]\nfillet f a radius 1mm\n').message,/closed solid/)
}
async function organic(){
 const ball=compile('blob b detail 3mm {\n ball (0,0,0) radius 5cm\n}\ncheck watertight b\n'),v=volume(read(Buffer.from(await glb(ball.scene)),'b'))
 near(v,4/3*Math.PI*.05**3,1e-6,'Ball')
 for(const p of ball.editable.get('b').vertices)near(Math.hypot(...p),.05,2e-5,'Vertex on the ball')
 // A capsule with equal ends is a cylinder and two half balls.
 const capsule=compile('blob b detail 3mm {\n limb (0,0,0) (0,10cm,0) radius 2cm\n}\n')
 near(volume(read(Buffer.from(await glb(capsule.scene)),'b')),Math.PI*.02**2*.1+4/3*Math.PI*.02**3,1e-6,'Capsule')
 const twin=compile('blob b blend 1cm detail 5mm {\n ball (0,0,0) radius (4cm,3cm,5cm)\n limb (2cm,2cm,0) (6cm,8cm,1cm) radius 1.5cm to 6mm mirror x\n carve ball (0,3cm,4cm) radius 1cm\n}\ncheck watertight b\ncheck intersections b\n')
 const part=twin.parts.get('b')
 near(part.left,-part.right,4e-4,'Mirror')
 assert.equal(part.shells,1);assert.equal(part.pieces,4)
 for(const [row,message] of [['ball (0,0,0) radius 0',/positive/],['limb (0,0,0) (1cm,0,0) radius 3cm to 1cm',/shorter/],['cube (0,0,0) radius 1cm',/Unknown blob piece/],['carve ball (0,0,0) radius 1cm',/starts with/]])
  assert.match(failure('blob b {\n '+row+'\n}\n').message,message)
 const fine=failure('blob b detail .1mm {\n ball (0,0,0) radius 10cm\n}\n')
 assert.ok(fine.suggestedDetailM>.0001)
 // Automatic weights: rigid far from the joint, even at it, and nothing crosses to a neighboring limb.
 const legs=compile('blob b blend 5mm detail 6mm {\n limb (-3cm,20cm,0) (3cm,20cm,0) radius 2cm\n limb (2.5cm,20cm,0) (2.5cm,0,0) radius 1.5cm mirror x\n}\nrig r {\n joint hip at (0,20cm,0) axis (1,0,0) limits (-90,90)\n repeat i in 2 {\n  joint leg parent hip at ((i*2-1)*2.5cm,18cm,0) axis (1,0,0) limits (-90,90)\n  joint knee parent leg at ((i*2-1)*2.5cm,10cm,0) axis (1,0,0) limits (-90,90) tip ((i*2-1)*2.5cm,0,0)\n }\n}\nskin b to r {\n auto blend 2cm\n}\ncheck weights b\n')
 const [skin]=legs.scene.motion.skins,joints=legs.scene.motion.rigs[0].joints.map(j=>j.id)
 legs.editable.get('b').vertices.forEach(([x,y],i)=>{
  const w=Object.fromEntries([0,1,2,3].map(k=>[joints[skin.indices[4*i+k]],skin.weights[4*i+k]]).filter(([,w])=>w>0))
  if(y<.14)assert.equal(w[x>0?'leg_0':'leg_1']||w[x>0?'knee_0':'knee_1']||0,0,'Weight crossed to the other leg')
  if(y<.05)assert.ok(w[x>0?'knee_1':'knee_0']>.98)
 })
}
async function textures(){
 const pixel=(x,y)=>[x*60,y*60,128],rgb=png(4,4,2,pixel),files={'a.png':rgb,'rgba.png':png(4,4,6,(x,y)=>[...pixel(x,y),255]),'gray.png':png(4,4,0,(x)=>[x*60]),'palette.png':png(4,4,3,x=>[x%2],[['PLTE',Buffer.from([255,0,0,0,0,255])]])}
 const options={readBytes:name=>files[name]?{id:name,data:files[name]}:null},build=(source)=>compile(source,{},options)
 const model=build('mat t image "a.png" tile 20cm\nmat f #ffffff image "a.png" fit\nbox a (1m,40cm,60cm) t floor\nbox b (1m,40cm,60cm) f on a\ncylinder c (10cm,30cm) t on b\n')
 const binary=finishGLB(await glb(model.scene),model.scene,model.stage),tiled=read(binary,'a'),fitted=read(binary,'b')
 assert.equal(tiled.json.images.length,1)
 const image=tiled.json.images[0],view=tiled.json.bufferViews[image.bufferView],at=28+binary.readUInt32LE(12)+view.byteOffset
 assert.deepEqual(binary.subarray(at,at+view.byteLength),rgb)
 assert.ok(tiled.json.materials[tiled.primitive.material].pbrMetallicRoughness.baseColorTexture)
 // Real scale: one texture unit is 20 cm along every edge of the box.
 for(let i=0;i<tiled.index.length;i+=3)for(let k=0;k<3;k++){
  const a=tiled.index[i+k],b=tiled.index[i+(k+1)%3]
  near(Math.hypot(...sub(tiled.uv[a],tiled.uv[b]))*.2,Math.hypot(...sub(tiled.position[a],tiled.position[b])),1e-6,'Tile scale')
 }
 // Seen from the front, the image starts at the top left.
 fitted.position.forEach((p,i)=>{if(fitted.normal[i][2]>.9){near(fitted.uv[i][0],p[0]+.5,1e-6);near(fitted.uv[i][1],.5-p[1]/.4,1e-6)}})
 for(const name of Object.keys(files))assert.equal(studio(build('mat t image "'+name+'" fit\nbox a (1,1,1) t floor\n'),'front','draft').png.toString('latin1',1,4),'PNG')
 assert.match(failure('mat t image "none.png"\nbox a (1,1,1) t',options).message,/Cannot find/)
 files['bad.png']=Buffer.from('not an image at all, sorry about that one');assert.match(failure('mat t image "bad.png"\nbox a (1,1,1) t',options).message,/not a PNG/)
 files['cut.png']=rgb.subarray(0,rgb.length-30);assert.equal(failure('mat t image "cut.png"\nbox a (1,1,1) t',options).code,'IMAGE')

 // Unwrapped charts stay inside the square and never overlap. Tested by filling a pixel grid.
 const shapes='box a (20cm,10cm,6cm) round 1cm\nsphere b (5cm) at (20cm,0,0)\nring c (5cm,2cm) at (0,20cm,0)\nbox d (10cm,10cm,10cm) at (20cm,20cm,0)\ncylinder e (3cm,20cm) at (20cm,20cm,0)\nsubtract g d [e]\ntube h (1cm) [(0,0,0),(5cm,8cm,0),(9cm,0,4cm),(2cm,-5cm,6cm)] cap at (40cm,0,0)\nblob k blend 2cm {\n ball (40cm,20cm,0) radius 4cm\n limb (40cm,20cm,0) (46cm,28cm,2cm) radius 2cm to 1cm\n}\nunwrap [a,b,c,g,h,k]\n'
 const unwrapped=compile(shapes),flat=Buffer.from(await glb(unwrapped.scene))
 for(const {what,charts,coverage,maxStretch} of unwrapped.checks.filter(check=>check.what.startsWith('unwrap'))){
  const mesh=read(flat,what.slice(7)),grid=1500,owner=new Int32Array(grid*grid).fill(-1)
  let covered=0
  for(let t=0;t<mesh.index.length;t+=3){
   const [a,b,c]=mesh.index.slice(t,t+3).map(i=>mesh.uv[i].map(x=>x*grid)),det=(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0])
   for(const p of [a,b,c])assert.ok(p.every(x=>x>=0&&x<=grid),'Outside the atlas')
   if(Math.abs(det)<1e-9)continue
   for(let y=Math.ceil(Math.min(a[1],b[1],c[1]));y<=Math.max(a[1],b[1],c[1]);y++)for(let x=Math.ceil(Math.min(a[0],b[0],c[0]));x<=Math.max(a[0],b[0],c[0]);x++){
    const u=((x-a[0])*(c[1]-a[1])-(y-a[1])*(c[0]-a[0]))/det,v=((b[0]-a[0])*(y-a[1])-(b[1]-a[1])*(x-a[0]))/det
    if(u<=1e-3||v<=1e-3||u+v>=1-1e-3)continue
    const i=y*grid+x
    assert.equal(owner[i],-1,what+' covers one spot twice');owner[i]=t;covered++
   }
  }
  near(covered/grid/grid,coverage,.03,what+' coverage');assert.ok(charts>0&&maxStretch<1.4)
 }
 assert.equal(failure('box a (1,1,1)\nbox b (1,1,1) at (.5,0,0)\nunwrap a\nsubtract c a [b]\n').code,'UNWRAP')
 // Seams split vertices without breaking a skin.
 const skinned=build('mat t image "a.png" tile 5cm\nblob b mat t {\n limb (0,0,0) (0,20cm,0) radius 3cm\n}\nrig r {\n joint a at (0,0,0) axis (0,0,1) limits (0,90)\n joint c parent a at (0,10cm,0) axis (0,0,1) limits (0,90) tip (0,20cm,0)\n}\nskin b to r {\n auto blend 4cm\n}\ncorrect f on b drive c from 0 to 80 {\n preserve volume\n}\nclip k on r duration 1 {\n key c at 0 angle 0\n key c at 1 angle 80\n}\n')
 const {json,primitive,position}=read(Buffer.from(await glb(skinned.scene)),'b'),count=name=>json.accessors[primitive.attributes[name]].count
 assert.ok(position.length>skinned.editable.get('b').vertices.length)
 assert.deepEqual([count('JOINTS_0'),count('WEIGHTS_0'),json.accessors[primitive.targets[0].POSITION].count],Array(3).fill(position.length))
 assert.equal(studio(skinned,'perspective','draft',{},{clip:'k',time:1}).metrics.pose.clip,'k')
}
async function main(){
 await initializeBooleans()
 for(const run of [rounding,organic,textures])try{await run()}catch(error){error.message='['+run.name+'] '+error.message;throw error}
 console.log(JSON.stringify({passed:true,closedForms:8,atlasShapes:6,imageTypes:4},null,2))
}
main().catch(error=>{console.error(error.report||error);process.exitCode=1})
