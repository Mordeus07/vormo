import {geometryKernel} from '../../boolean.js'
import {isosurface} from '../../isosurface.js'
import {makeCollider} from '../../cloth.js'
import {nameOf,recall} from '../../memory.js'
import {makeRig} from '../../rig.js'
import {crop,makeCloud,makeSmoke,pack} from '../../smoke.js'

export const topLevel=['smoke','cloud','steam']
const frameRate=12
// Nested skins stand for the smoke in programs that cannot draw a volume. Together they get denser toward the middle.
function shells(values,[nx,ny,nz],lo,cell,shares){
 const half=nx*ny*nz>40000?2:1,[mx,my,mz]=[nx,ny,nz].map(n=>Math.ceil(n/half)+4),field=new Float32Array(mx*my*mz),out={position:[],normal:[],uv:[],index:[]},kernel=geometryKernel()
 for(let k=0;k<mz-4;k++)for(let j=0;j<my-4;j++)for(let i=0;i<mx-4;i++){let sum=0,n=0;for(let c=0;c<half;c++)for(let b=0;b<half;b++)for(let a=0;a<half;a++){const x=i*half+a,y=j*half+b,z=k*half+c;if(x<nx&&y<ny&&z<nz){sum+=values[(z*ny+y)*nx+x];n++}}field[((k+2)*my+j+2)*mx+i+2]=n?sum/half**3:0}
 for(const step of [1,mx,mx*my]){const next=field.slice();for(let o=step;o<field.length-step;o++)next[o]=.25*(field[o-step]+2*field[o]+field[o+step]);field.set(next)}
 let peak=0;for(const q of field)if(q>peak)peak=q
 const size=cell*half,start=lo.map(q=>q+(.5*half-2*half)*cell)
 for(const share of shares){
  const level=peak*share,cut=field.map(q=>{const d=level-q;return Math.abs(d)<peak*1e-5?peak*1e-5:d});for(let k=0;k<mz;k++)for(let j=0;j<my;j++)for(let i=0;i<mx;i++)if(!i||!j||!k||i===mx-1||j===my-1||k===mz-1)cut[(k*my+j)*mx+i]=level
  const {points,triangles}=isosurface(cut,[mx,my,mz],start,size);if(!triangles.length)continue
  let p=points,t=triangles,n=3
  try{const solid=new kernel.Manifold(new kernel.Mesh({numProp:3,vertProperties:Float32Array.from(points),triVerts:triangles}));if(solid.status()==='NoError'&&!solid.isEmpty()){const light=solid.simplify(size*.12),mesh=light.getMesh();if(mesh.triVerts.length){p=mesh.vertProperties;t=mesh.triVerts;n=mesh.numProp}light.delete()}solid.delete()}catch{}
  const first=out.position.length/3,count=p.length/n,normal=new Float64Array(3*count)
  for(let i=0;i<t.length;i+=3){const [a,b,c]=[n*t[i],n*t[i+1],n*t[i+2]],u=[0,1,2].map(q=>p[b+q]-p[a+q]),v=[0,1,2].map(q=>p[c+q]-p[a+q]),m=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];for(let k=0;k<3;k++)for(let q=0;q<3;q++)normal[3*t[i+k]+q]+=m[q]}
  for(let i=0;i<count;i++){const l=Math.hypot(normal[3*i],normal[3*i+1],normal[3*i+2])||1;out.position.push(p[n*i],p[n*i+1],p[n*i+2]);out.normal.push(normal[3*i]/l,normal[3*i+1]/l||(l===1?1:0),normal[3*i+2]/l);out.uv.push(0,0)}
  for(const i of t)out.index.push(first+i)
 }
 return out.index.length?out:null
}
// The skins of one picture of the smoke, and those of its flames.
const skins=(frame,look)=>frame&&{frame,mesh:shells(frame.density,frame.size,frame.lo,look.cell,[.08,.25,.5]),fire:look.glow&&frame.heat?shells(frame.heat,frame.size,frame.lo,look.cell,[.3,.6]):null}
function addFrame(s,name,{frame,mesh,fire},look,{hidden=false,main=false}={}){
 const {c}=s,volume={size:frame.size,lo:frame.lo,cell:look.cell,density:pack(frame.density),...(frame.heat&&look.glow?{heat:pack(frame.heat),glow:look.glow}:{}),sigma:look.sigma,color:look.color,forward:look.forward}
 const put=(id,mesh,node,settings,first)=>{
  c.count(s,mesh.index.length/3,'Use fewer cells or a shorter clip.')
  const made={kind:'mesh',id,mesh,...node,...(hidden?{hidden:true}:{})},box=c.withModel([{...made,hidden:false}],model=>c.boundsOf(model.box(model.root))),part={id,line:s.head.line,kind:'smoke',...box}
  if(first)c.addPart(s,made,part);else{c.ids.set(id,part);c.parts.set(id,part);c.nodes.set(id,made);c.order.push(part);c.scene.nodes.push(made)}
  c.surfaceSettings[id]=settings;return part
 }
 const part=put(name,mesh,{color:look.color,metal:0,rough:1,volume},{haze:Math.min(.6,.12+look.thick*.16)*(look.glow?.45:1)},main),ids=[name]
 // Flames shine in a mesh of their own.
 if(fire){const id=name+'_flame';put(id,fire,{color:'#ff7a1f',metal:0,rough:1,glow:1.7,volume:{skip:true}},{haze:.8},false);ids.push(id)}
 return {part,ids}
}
// smoke plume at (0,0,0) radius 8cm height 1.2m over [log] wind (.3,0,0) fire .8 seconds 4 clip burn duration 2
// steam vapor on coffee
function smoke(s,command){
 const {c}=s,id=c.newId(s),damp=command==='steam',o={sources:[],radius:null,height:null,width:null,wind:[0,0,0],fire:0,density:1,swirl:.5,cells:null,seconds:null,color:'#b9bcc2',solids:[],rise:1,floor:false,clip:null},words=['at','radius','height','width','wind','fire','density','swirl','rise','cells','seconds','over','color','clip']
 if(damp){
  // Thin wisps that rise from a warm surface and vanish on the way.
  s.take('on');const part=s.ref(),wide=Math.min(part.width,part.depth)
  o.sources.push([(part.lo[0]+part.hi[0])/2,part.top,(part.lo[2]+part.hi[2])/2]);Object.assign(o,{radius:wide*.4,height:wide*2.6,width:wide*2.2,density:.5,swirl:.75,color:'#ffffff',seconds:null})
 }
 while(s.peek()){
  const t=s.tok(),key=s.name(),share=(low,high)=>{const q=s.number();if(!(q>=low&&q<=high))s.fail('RANGE','Invalid '+key,'Use '+low+' to '+high+'.',{value:q},t);return q}
  if(key==='at')o.sources.push(...(s.peek()==='['?s.tuple(null,'[',']',()=>s.lengths(3)):[s.lengths(3)]))
  else if(['radius','height','width'].includes(key))o[key]=s.length()
  else if(key==='wind')o.wind=s.tuple(3)
  else if(key==='fire')o.fire=share(0,1);else if(key==='density')o.density=share(.05,5);else if(key==='swirl')o.swirl=share(0,1);else if(key==='rise')o.rise=share(.1,4)
  else if(key==='seconds')o.seconds=share(.2,900)
  else if(key==='cells'){o.cells=share(16,96);if(!Number.isInteger(o.cells))s.fail('RANGE','Invalid cells','Use a whole number, 40 is usual.',{},t)}
  else if(key==='color'){if(!s.peek()?.startsWith('#'))s.fail('COLOR','color needs #rrggbb','Write color #b9bcc2.');o.color=s.take().v}
  else if(key==='over')o.solids.push(...(s.peek()==='['?s.partList():[s.ref({group:true})]).flatMap(part=>part.group?c.visibleMembers(part):part))
  else if(key==='clip'){o.clip={id:s.name(),duration:0};s.take('duration');o.clip.duration=share(.2,6)}
  else s.fail('CLAUSE','Unknown smoke option '+key,'Use '+words.join(', ')+'.',c.suggest(key,words),t)
 }
 if(!o.sources.length||!(o.radius>0))s.failHead('SMOKE','Smoke needs a place and a size','Write smoke NAME at (x,y,z) radius 8cm.')
 if(o.clip&&(c.clips.has(o.clip.id)||c.rigs.has(id)))s.failHead('DUPLICATE','Duplicate clip '+o.clip.id,'Change the name.')
 if(damp&&o.fire)s.failHead('SMOKE','Steam does not burn','Use smoke with fire.')
 const lo=[0,1,2].map(k=>Math.min(...o.sources.map(p=>p[k]))),hi=[0,1,2].map(k=>Math.max(...o.sources.map(p=>p[k]))),height=o.height??o.radius*14,width=o.width??o.radius*7,wide=[hi[0]-lo[0]+width,height+o.radius*1.5,hi[2]-lo[2]+width],speed=Math.sqrt(9.81*o.radius*2)*1.1*o.rise,drift=[0,2].map(k=>o.wind[k===0?0:2]*height/Math.max(.2,speed))
 if(!(height>o.radius))s.failHead('RANGE','Invalid height','Use a height well above the radius.')
 // The wind carries smoke to one side, so the box reaches farther there.
 const start=[lo[0]-width/2+Math.min(0,drift[0]),lo[1]-o.radius*1.5,lo[2]-width/2+Math.min(0,drift[1])];wide[0]+=Math.abs(drift[0]);wide[2]+=Math.abs(drift[1])
 // The ground closes the box for smoke, and the warm surface does for steam.
 const base=damp?lo[1]:0,floor=damp||start[1]<0&&lo[1]>=-1e-6;if(floor){wide[1]+=start[1]-base;start[1]=base}
 // Unless a number of cells is asked for, a large box gets larger cells. Smoke has no sharp edges that would suffer.
 let cell=width/(o.cells??40);if(o.cells===null)cell=Math.min(o.radius*.42,Math.max(cell,Math.cbrt(wide[0]*wide[1]*wide[2]/100000)))
 const size=wide.map(q=>Math.max(8,Math.round(q/cell)))
 if(o.cells===null&&size[0]*size[1]*size[2]>1.6e6)s.failHead('SMOKE','The source is tiny compared with its box','Use a smaller width or height, or a larger radius.',{cells:size})
 if(size[0]*size[1]*size[2]>1.6e6)s.failHead('LIMIT','The smoke box is too large','Use fewer cells or a smaller height. It has '+size.join(' x ')+' cells.',{cells:size})
 if(cell>o.radius*.6)s.failHead('SMOKE','The source is smaller than two cells','Use more cells or a smaller width.')
 let solid=null,around=null
 if(o.solids.length){
  for(const part of o.solids)if(!c.report(part).watertight)s.failHead('SMOKE','Smoke flows around closed solids only',part.id+' is open.',{parts:[part.id]})
  around=o.solids.flatMap(part=>Array.from(c.contacts.shape(part.id).corners));let ready=null
  const collider=()=>ready??=makeCollider(around,start.map(q=>q-cell*2),start.map((q,k)=>q+size[k]*cell+cell*2),cell);solid=(x,y,z)=>{const {sample,out}=collider();return sample(x,y,z)&&out[0]<0}
 }
 const order={size,lo:start,cell,sources:o.sources.map(at=>({at,radius:o.radius,wisps:damp})),wind:o.wind,swirl:o.swirl,closedFloor:floor,lift:speed**2/(o.radius*5),cooling:(o.fire?2.4:3.5)*o.radius*4/speed,fade:.1*speed/height*4}
 const dt=Math.min(Math.max(1/30,Math.min(.2,height/speed/60)),cell*2.5/speed),look={cell,sigma:(damp?2.4:4.5)*o.density*(o.fire?1-.75*o.fire:1)/(2*o.radius),color:o.color,glow:o.fire?30*o.fire/(2*o.radius):0,thick:o.density,forward:.35}
 const begin=o.seconds??damp?Math.max(.6,3.5*height/speed):Math.max(4,5*height/speed),count=o.clip?Math.max(3,Math.min(48,Math.round(o.clip.duration*frameRate))):1,shows=[]
 const pictures=recall(nameOf('smoke',order,around,look,begin,dt,count,o.clip?.duration,damp),()=>{
  const sim=makeSmoke({...order,solid}),list=[]
  // A tall column needs hundreds of steps. Most of them are taken on a grid of half the fineness.
  if(begin/dt>150&&cell*2<o.radius*.9){const rough=makeSmoke({...order,solid,size:size.map(q=>Math.ceil(q/2)),cell:cell*2});rough.run(begin*.72,Math.min(dt*1.25,.2));sim.load(rough);sim.run(begin*.28,dt)}else sim.run(begin,dt)
  for(let f=0;f<count;f++){if(f)sim.run(o.clip.duration/count,dt);list.push(skins(crop(sim.picture({rises:damp?1.3:0}),size,start,cell),look))}
  return list
 })
 let first=null
 for(let f=0;f<count;f++){
  const picture=pictures[f],made=picture?.mesh&&addFrame(s,f?id+'_'+f:id,picture,look,{hidden:f>0,main:f===0})
  if(!made)s.failHead('SMOKE','The smoke has gone out','Use more density or less wind.')
  first??=made.part;for(const part of made.ids)shows.push({part,from:f*(o.clip?.duration||0)/count,to:f===count-1?o.clip?.duration||0:(f+1)*o.clip.duration/count})
 }
 Object.assign(first,{cells:size,cellM:cell,riseSpeed:Math.round(speed*100)/100,...(o.clip?{frames:count}:{})})
 if(o.clip){
  c.rigs.set(id,makeRig(id,[{id:'drift',parent:null,point:[0,0,0],axis:[0,1,0],limits:[0,1],kind:'dial'}]));c.rootNames.add(o.clip.id)
  c.clips.set(o.clip.id,{id:o.clip.id,rig:id,duration:o.clip.duration,line:s.head.line,shows,tracks:[{joint:'drift',keys:[{time:0,value:0},{time:o.clip.duration,value:1}]}]})
 }
}
// cloud puff (60m,20m,40m) at (0,80m,0) density 1 seed 3
function cloud(s){
 const {c}=s,id=c.newId(s),extent=s.lengths(3),o={at:[0,0,0],density:1,seed:1,cells:72,color:'#ffffff'}
 while(s.peek()){
  const t=s.tok(),key=s.name()
  if(key==='at')o.at=s.lengths(3);else if(['density','seed','cells'].includes(key))o[key]=s.number();else if(key==='color'&&s.peek()?.startsWith('#'))o.color=s.take().v
  else s.fail('CLAUSE','Unknown cloud option '+key,'Use at, density, seed, cells or color #rrggbb.',c.suggest(key,['at','density','seed','cells','color']),t)
 }
 if(!extent.every(q=>q>0)||!(o.density>0&&o.density<=5)||!Number.isInteger(o.cells)||o.cells<16||o.cells>140)s.failHead('RANGE','Invalid cloud','Use positive sizes, density up to 5 and 16 to 140 cells.')
 const cell=Math.max(...extent)/o.cells,size=extent.map(q=>Math.max(6,Math.round(q/cell))),lo=o.at.map((q,k)=>q-size[k]*cell/2),look={cell,sigma:22*o.density/Math.min(...extent),color:o.color,glow:0,thick:3,forward:.6},picture=recall(nameOf('cloud',size,o.seed,lo,cell),()=>skins(crop(makeCloud({size,seed:o.seed}),size,lo,cell),look))
 const made=picture?.mesh&&addFrame(s,id,picture,look,{main:true});if(!made)s.failHead('SMOKE','The cloud is empty','Use another seed.')
}
export const commands={smoke,cloud,steam:smoke}
