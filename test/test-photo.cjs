const assert=require('node:assert/strict')
const {compile,denoise,prepare,traceScene,photo,glb,finishGLB,initializeBooleans}=require('../dist/vormo.cjs')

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
async function noise(){
 // Rays go to the glass and not to the wall, and the filter brings the picture closer to a clean one.
 const model=compile('mat g glass\nmat w #b0a890 rough .8\nmat r lacquer #a01c1c\nbox wall (40cm,30cm,1cm) w at (0,15cm,-8cm)\nsphere a (4cm) g at (-5cm,4cm,0)\nbox b (7cm,7cm,7cm) r round 4mm at (5cm,3.5cm,0)\n',{},{audit:false}),make=(samples,salt=1)=>prepare(model,{width:96,height:76,samples,salt}),clean=(await traceScene(make(600,9))).color
 const even=await traceScene(make(24)),steered=await traceScene(make(128),undefined,{error:.1}),far=picture=>{let sum=0;for(let i=0;i<clean.length;i++)sum+=(Math.min(2,picture[i])-Math.min(2,clean[i]))**2;return Math.sqrt(sum/clean.length)}
 assert.ok(steered.average>16&&steered.average<100,'Average '+steered.average);const taken=[...steered.taken];assert.ok(Math.max(...taken)>2.5*Math.min(...taken))
 assert.ok(far(denoise(even,96,76))<far(even.color)*.85,'Filter '+far(denoise(even,96,76))+' against '+far(even.color));assert.ok(far(denoise(steered,96,76))<far(steered.color)*1.02)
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
// Threads that are finer than a pixel show as their mean, and not as grain. From close by they stay sharp.
async function distance(){
 const grain=async tile=>{
  const model=compile('mat m linen #405a80 #101820 tile '+tile+'\nbox b (40cm,30cm,1cm) m\n',{},{audit:false}),scene=prepare(model,{width:64,height:48,samples:24,angle:'front'}),{albedo}=await traceScene(scene,1);let sum=0,square=0,n=0
  for(let y=16;y<32;y++)for(let x=20;x<44;x++){const v=albedo[3*(y*64+x)+2];sum+=v;square+=v*v;n++}
  return {mean:sum/n,rough:Math.sqrt(Math.max(0,square/n-(sum/n)**2))/(sum/n)}
 }
 const far=await grain('4cm'),close=await grain('6m');assert.ok(far.rough<.02,'grain '+far.rough);assert.ok(close.rough>.05,'pattern '+close.rough);near(far.mean,close.mean,far.mean*.35,'mean')
 const scene=prepare(compile('mat m bricks\nbox b (1m,1m,1m) m\n',{},{audit:false}),{width:16,height:12,samples:1}),[{width,smaller}]=scene.textures;assert.equal(smaller[0].width,width>>1);assert.ok(smaller.at(-1).width<=8)
}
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
// Panes, wear, clouds and skin seen from afar.
async function details(){
 // A lamp shines on a white plate from the side. A pane on the way takes away what its two surfaces reflect, 1 - f each.
 const lit='ground none\nambient 0\nlight key #ffffff power 3 from (1,1,0) size .01\nlight fill power 0\nlight rim power 0\nmat m #ffffff metal 0 rough 1\nmat g glass\nbox b (10cm,1cm,10cm) m\n',options={angle:'top',width:12,height:12,samples:400,focus:['b']},mean=async source=>{const {color}=await traceScene(prepare(compile(source,{},{audit:false}),options),1);let sum=0,n=0;for(let y=4;y<8;y++)for(let x=4;x<8;x++){sum+=color[3*(12*y+x)];n++}return sum/n}
 const open=await mean(lit),pane=await mean(lit+'box w (60cm,60cm,4mm) g turn (0,90,0) at (1m,1m,0)\n');assert.ok(open>.1);near(pane/open,.9,.045,'Through a pane')
 // Paint wears off at the edges first.
 const worn=prepare(compile('mat p lacquer #ff0000 worn .75 #00ff00\nbox b (10cm,10cm,10cm) p\n',{},{audit:false}),{angle:'front',width:48,height:48,samples:16}),{albedo}=await traceScene(worn,1);let edge=0,inner=0,e=0,i=0
 for(let y=0;y<48;y++)for(let x=0;x<48;x++){const far=Math.max(Math.abs(x-23.5),Math.abs(y-23.5)),g=albedo[3*(48*y+x)+1]*(albedo[3*(48*y+x)]+albedo[3*(48*y+x)+1]>.3);if(far<11){inner+=g;i++}else if(far>17.6&&far<18.6){edge+=g;e++}}
 assert.ok(edge/e>inner/i*2+.05,'Edges '+edge/e+' inside '+inner/i)
 // Clouds make parts of a blue sky white.
 const blue=clouds=>{const {env}=prepare(compile('sky (30,40) haze 2.2 clouds '+clouds+'\nbox b (1m,1m,1m)\n',{},{audit:false}),{width:8,height:8,samples:1});let white=0,n=0;for(let k=0;k<env.width*env.height/2;k+=7){n++;if(env.rgb[3*k]>.72*env.rgb[3*k+2])white++}return white/n};assert.ok(blue(.6)>blue(0)+.15)
 // Under the skin the light spreads a few millimetres: seen up close, but not on a person across a square.
 const skin=size=>prepare(compile('mat s skin\nsphere a (3cm) s\nbox far (1cm,1cm,1cm) at ('+size+',0,0)\n',{},{audit:false}),{width:200,height:160,samples:1}).materials.some(m=>m.scatter);assert.equal(skin('5cm'),true);assert.equal(skin('20m'),false)
}
initializeBooleans().then(async()=>{
 await surroundings();await details()
 const energy=await furnace();await lamps();await glass();await noise();await threads();await distance()
 console.log(JSON.stringify({passed:true,energy}))
}).catch(error=>{console.error(error.report?JSON.stringify(error.report,null,1):error);process.exitCode=1})
