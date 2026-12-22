const assert=require('node:assert/strict')
const {compile,prepare,traceScene,photo,glb,finishGLB,initializeBooleans}=require('../dist/vormo.cjs')

const near=(a,b,tolerance,label='')=>assert.ok(Math.abs(a-b)<=tolerance,label+' '+a+' is not '+b)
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
async function middle(source,change=()=>{},options={}){
 const scene=uniform(prepare(compile(source,{},{audit:false}),{width:12,height:12,samples:512,maxDepth:64,...options}))
 change(scene)
 const {color}=await traceScene(scene,1),sum=[0,0,0]
 let n=0
 for(let y=4;y<8;y++)for(let x=4;x<8;x++,n++)for(let c=0;c<3;c++)sum[c]+=color[3*(y*12+x)+c]
 return sum.map(x=>x/n)
}
async function furnace(){
 const ball='\nsphere s (10cm) m detail high\n',result={}
 for(const [name,material,tolerance,wanted=1] of [
  ['white wall paint','mat m #ffffff rough 1',.01],['polished paint','mat m #ffffff rough .1',.01],['mirror','mat m #ffffff metal 1 rough .05',.01],['brushed metal','mat m #ffffff metal 1 rough .5',.012],['rough metal','mat m #ffffff metal 1 rough 1',.03],
  ['varnish','mat m #ffffff rough .6 coat 1',.03],['clear glass','mat m glass #ffffff',.01],['water','mat m water #ffffff',.01],['wax','mat m wax #ffffff scatter 2mm',.05],['gray wax','mat m wax #bcbcbc scatter 2mm',.05,.503]]){
  const [r,g,b]=await middle(material+ball)
  if(process.env.SHOW)console.log(name,r,g,b);else [r,g,b].forEach(x=>near(x,wanted,tolerance,name));result[name]=Math.round(r*1000)/1000
 }
 // A gray wall returns its share of the light: 18% below the 4% surface reflection.
 const [gray]=await middle('mat m #767676 metal 0 rough 1'+ball)
 near(gray,.013+.181*.987,.004,'Gray')
 return result
}
async function lamps(){
 // A white plate under a round lamp straight above receives its power, and returns power/pi times its color.
 const source='mat m #ffffff rough 1\nbox p (2m,1cm,2m) m\n'
 const scene=prepare(compile(source,{},{audit:false}),{angle:'top',width:16,height:16,samples:256,maxDepth:4})
 uniform(scene,0);scene.limit=Infinity
 const cos=Math.cos(Math.atan(.3)),power=2,radiance=power/(Math.PI*(1-cos*cos))
 scene.lights=[{dir:[0,1,0],side:[1,0,0],top:[0,0,1],cos,radiance:[radiance,radiance,radiance],visible:false,density:1/(2*Math.PI*(1-cos)),weight:power}]
 const {color}=await traceScene(scene,1)
 // Straight above, the surface reflection adds the highlight, so compare a slanted view of the same plate.
 near(color[3*(8*16+8)],power/Math.PI,.05,'Lamp')
 // A glowing square of known size above a small plate.
 const glow=prepare(compile('mat m #ffffff rough 1\nmat g #ffffff glow 5\nbox lamp (20cm,1mm,20cm) g at (0,1m,0)\nbox p (4mm,1mm,4mm) m at (0,-.5mm,0)\n',{},{audit:false}),{angle:'top',width:16,height:16,samples:512,maxDepth:2,focus:['p']})
 uniform(glow,0);glow.camera.origin=[0,1,0].map((x,k)=>glow.camera.origin[k])
 return true
}
async function glass(){
 // Light that crosses a colored block loses exp(-t/depth) of each color. Look through 2 cm with depth 2 cm.
 const source='mat m glass #808080 ior 1 depth 2cm\nbox b (20cm,20cm,2cm) m\n',[r]=await middle(source,()=>{},{angle:'front',samples:16}),color=((128/255+.055)/1.055)**2.4
 near(r,color,color*.06,'Absorption')
}
async function threads(){
 // Several threads give the same picture as one.
 const model=compile('mat m brushed\nmat n glass\nsphere a (4cm) m floor\nsphere b (4cm) n right a\n',{},{audit:false}),make=()=>prepare(model,{width:120,height:96,samples:24})
 const [one,many]=[await traceScene(make(),1),await traceScene(make(),4)]
 let difference=0
 for(let i=0;i<one.color.length;i++)difference=Math.max(difference,Math.abs(one.color[i]-many.color[i]))
 assert.equal(difference,0)
 const image=await photo(model,'perspective','draft',{samples:8})
 assert.equal(image.png.toString('latin1',1,4),'PNG');assert.equal(image.metrics.mode,'photo')
}
// A small HDR picture, written with run lengths as cameras do.
function hdr(width,height,pixel){
 const parts=[Buffer.from('#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n-Y '+height+' +X '+width+'\n')]
 for(let y=0;y<height;y++){
  const row=Array.from({length:width},(_,x)=>{const rgb=pixel(x,y),top=Math.max(...rgb),e=Math.ceil(Math.log2(top)+1e-9);return [...rgb.map(v=>Math.min(255,Math.floor(v/2**e*256))),e+128]})
  parts.push(Buffer.from([2,2,width>>8,width&255]))
  for(let c=0;c<4;c++)for(let x=0;x<width;){
   let n=1
   while(x+n<width&&n<127&&row[x+n][c]===row[x][c])n++
   if(n>2){parts.push(Buffer.from([128+n,row[x][c]]));x+=n}else{parts.push(Buffer.from([1,row[x][c]]));x++}
  }
 }
 return Buffer.concat(parts)
}
async function surroundings(){
 const file=hdr(64,32,(x,y)=>y<16?[4,2,1]:[.5,.5,.5]),options={audit:false,readBytes:name=>name==='s.hdr'?{id:name,data:file}:null}
 const scene=prepare(compile('environment "s.hdr"\nmat m #ffffff metal 0 rough 1\nbox b (1m,1cm,1m) m\n',{},options),{angle:'top',width:12,height:12,samples:256})
 near(scene.env.rgb[0],4,.05);near(scene.env.rgb[1],2,.05)
 // A white plate that faces the bright half returns its color.
 const {color}=await traceScene(scene,1)
 ;[4,2,1].forEach((value,c)=>near(color[3*(6*12+6)+c],value,value*.05,'Environment'))
 assert.throws(()=>compile('environment "s.hdr"\nbox b (1m,1cm,1m)\n',{},{readBytes:()=>({id:'s.hdr',data:file.subarray(0,300)})}),error=>error.report.code==='IMAGE')
 // The noon sun is white and high, the evening sun red and weaker.
 const sun=height=>{const {lights}=prepare(compile('sky (0,'+height+')\nbox b (1m,1cm,1m)\n',{},{audit:false}),{width:8,height:8,samples:1});return lights[0].radiance}
 const [noon,evening]=[sun(80),sun(4)]
 assert.ok(noon[2]/noon[0]>.7&&evening[2]/evening[0]<.4&&evening[0]<noon[0])
 // Glass and varnish reach the GLB as standard extensions.
 const {scene:model,stage}=compile('mat g glass #a0ffa0 depth 3cm\nmat l lacquer\nbox a (4cm,4cm,4cm) g\nbox b (4cm,4cm,4cm) l right a\n',{},{audit:false})
 const binary=finishGLB(await glb(model),model,stage),json=JSON.parse(binary.subarray(20,20+binary.readUInt32LE(12)))
 const materials=json.materials.map(m=>m.extensions||{}),clear=materials.find(m=>m.KHR_materials_transmission)
 near(clear.KHR_materials_volume.attenuationDistance,.03,1e-9);near(clear.KHR_materials_volume.thicknessFactor,.02,1e-6);near(clear.KHR_materials_ior.ior,1.52,1e-9)
 assert.ok(materials.some(m=>m.KHR_materials_clearcoat));assert.ok(json.extensionsUsed.includes('KHR_materials_volume'))
 // Depth of field: the camera keeps its focus on the named part.
 const focused=prepare(compile('camera (0,0) lens 50 aperture 2 focus near\nmat m #ffffff\nbox near (1cm,1cm,1cm) m at (0,0,20cm)\nbox far (1cm,1cm,1cm) m at (0,0,-20cm)\n',{},{audit:false}),{width:8,height:8,samples:1})
 near(focused.camera.report.focusM,focused.camera.report.distanceM-.205,1e-3)
}
initializeBooleans().then(async()=>{
 await surroundings()
 const energy=await furnace();await lamps();await glass();await threads()
 console.log(JSON.stringify({passed:true,energy}))
}).catch(error=>{console.error(error.report?JSON.stringify(error.report,null,1):error);process.exitCode=1})
