import {Euler,Matrix3,Quaternion,Vector3} from 'three'
import {makeCollider,makeSheet,sheetMesh} from '../../cloth.js'
import {makeRig} from '../../rig.js'
import {dice} from '../../figure/hair.js'
import {addExtra} from './hull.js'

export const topLevel=['fur','cloth']
const add=(a,b,k=1)=>[a[0]+k*b[0],a[1]+k*b[1],a[2]+k*b[2]],dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],unit=a=>{const n=Math.hypot(...a)||1;return a.map(x=>x/n)},cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]
// fur coat on rex_body length 2.5cm count 30000 comb (0,-.4,-1) curl .2
function fur(s){
 const {c}=s,id=c.newId(s)
 s.take('on')
 const target=s.ref(),o={length:null,count:null,comb:null,lean:.55,curl:0,width:null,seed:1,vary:.35}
 let material=null
 while(s.peek()){
  const t=s.tok(),key=s.name()
  if(key==='length')o.length=s.length();else if(key==='count')o.count=s.number();else if(key==='comb')o.comb=s.directions();else if(key==='lean')o.lean=s.number();else if(key==='curl')o.curl=s.number()
  else if(key==='width')o.width=s.length();else if(key==='seed')o.seed=s.number();else if(key==='vary')o.vary=s.number()
  else if(key==='mat'){material=s.peek();s.find(c.materials,'material')}
  else if(c.materials.has(key))material=key
  else s.fail('CLAUSE','Unknown fur option '+key,'Use length, count, comb, lean, curl, width, vary, seed or mat.',c.suggest(key,['length','count','comb','lean','curl','width','vary','seed','mat']),t)
 }
 if(!(o.length>0))s.failHead('FUR','Fur needs a length','Add length 2cm.')
 if(!(o.lean>=0&&o.lean<=1)||!(o.curl>=0&&o.curl<=1)||!(o.vary>=0&&o.vary<=1))s.failHead('RANGE','lean, curl and vary go from 0 to 1','Use lean 0 for hair that stands up and 1 for hair that lies flat.')
 // The coat that an animal comes with makes room for the one that is written.
 const own=target.figure&&c.parts.get(target.id.replace(/_[a-z]+$/,'')+{body:'_fur',ruff:'_ruff_fur',mane:'_mane_fur'}[target.id.split('_').at(-1)]);if(own?.auto){c.consumed.add(own.id);c.skinBinds.delete(own.id)}
 growFur(s,{id,target,o,material})
}
// Grow hair on a part. `extra` parts belong to a statement that makes more than the hair.
export function growFur(s,{id,target,o,material=null,extra=false}){
 const {c}=s
 const node=c.nodes.get(target.id),figure=target.figure&&c.figures.get(target.figure)
 const mesh=c.withModel([node],model=>{
  const object=model.objects.get(target.id),{position,normal,uv}=object.geometry.attributes,index=object.geometry.index,turn=new Matrix3().getNormalMatrix(object.matrixWorld),v=new Vector3(),out={p:[],n:[],uv:[],index:index?Array.from(index.array):Array.from({length:position.count},(_,i)=>i)}
  for(let i=0;i<position.count;i++){out.p.push(v.fromBufferAttribute(position,i).applyMatrix4(object.matrixWorld).toArray());out.n.push(v.fromBufferAttribute(normal,i).applyNormalMatrix(turn).toArray());out.uv.push(uv?[uv.getX(i),uv.getY(i)]:[0,0])}
  return out
 })
 const sums=[0]
 for(let i=0;i<mesh.index.length;i+=3){const [a,b,d]=[0,1,2].map(k=>mesh.p[mesh.index[i+k]]);sums.push(sums.at(-1)+Math.hypot(...cross(add(b,a,-1),add(d,a,-1)))/2)}
 const area=sums.at(-1),count=o.count??Math.round(Math.min(40000,Math.max(500,area/(o.length*.055)**2/2.5)))
 if(!Number.isInteger(count)||count<1||count>600000)s.failHead('RANGE','Invalid number of hairs','Use 1000 to 600000.')
 const width=o.width??Math.min(o.length*.11,Math.sqrt(area/count)*.5),random=dice(o.seed),segments=o.curl||o.length>.06?5:3,skin=c.skinBinds.get(target.id),out={position:[],normal:[],uv:[],index:[]},indices=[],weights=[]
 const comb=o.comb?unit(o.comb):figure?.legs.length===4?unit([0,-.35,-1]):[0,-1,0],top=target.top,low=target.bottom
 for(let k=0;k<count;k++){
  const x=random()*area;let a=0,b=sums.length-2;while(a<b){const m=(a+b)>>1;if(sums[m+1]<x)a=m+1;else b=m}
  const t=[0,1,2].map(q=>mesh.index[3*a+q]),u=Math.sqrt(random()),w=random(),share=[1-u,u*(1-w),u*w],blend=list=>t.reduce((sum,i,q)=>sum.map((v,j)=>v+list[i][j]*share[q]),list[t[0]].map(()=>0))
  const root=blend(mesh.p),n=unit(blend(mesh.n)),at=blend(mesh.uv)
  let length=o.length*(1-o.vary*random())
  // Animals have short hair on the face and the legs, and long hair on the tail.
  if(figure?.legs.length===4){const h=(root[1]-low)/(top-low),nose=figure.nose?Math.hypot(...figure.nose.map((v,j)=>v-root[j]))/figure.size:1;length*=Math.min(1,.28+1.1*Math.max(0,h*1.6-.28))*Math.min(1,.18+Math.max(0,nose-.12)*1.9)}
  const flow=unit(add(comb,n,-dot(comb,n))),start=unit(add(add(n,flow,o.lean*1.5),[random()-.5,random()-.5,random()-.5],.45)),phase=random()*6.28,side=unit(cross(start,[.31,.8,.52])),other=cross(start,side),first=out.position.length/3
  let p=add(root,n,-length*.04),d=start
  for(let i=0;i<=segments;i++){
   const f=i/segments,half=width*.5*(1-.88*f*f)
   let q=p;if(o.curl){const angle=phase+f*length/.012*2,r=o.curl*length*.16*f;q=add(add(p,side,Math.cos(angle)*r),other,Math.sin(angle)*r)}
   const across=unit(cross(d,n))
   for(const e of [-1,1]){out.position.push(...add(q,across,e*half));out.normal.push(...unit(add(add(n,d,-dot(n,d)*.7),across,e*.5)));out.uv.push(...at)
    if(skin)for(let j=0;j<4;j++){indices.push(skin.indices[4*t[0]+j]);weights.push(skin.weights[4*t[0]+j])}}
   if(i<segments){const m=first+2*i;out.index.push(m,m+2,m+1,m+1,m+2,m+3)}
   d=unit(add(d,flow,o.lean*.8/segments));const into=dot(d,n);if(into<.06)d=unit(add(d,n,.06-into))
   p=add(p,d,length/segments)
  }
 }
 const made={kind:'mesh',id,mesh:out,doubleSided:true,...(material?c.materials.get(material):{...c.finishOf(target.id),rough:.8,metal:0})}
 c.count(s,out.index.length/3,'Use a smaller count.')
 const box=c.withModel([made],model=>c.boundsOf(model.box(model.root))),part={id,line:s.head.line,kind:'fur',on:target.id,hairs:count,lengthM:o.length,...box}
 if(extra){part.auto=true;part.figure=target.figure;addExtra(c,made,part)}else c.addPart(s,made,part)
 // The hair takes its color from the skin right below it.
 if(material)c.paint(id,{material})
 else if(c.surfaceSettings[target.id]){const {scatter,coat,...rest}=c.surfaceSettings[target.id];c.surfaceSettings[id]=rest}
 if(skin)c.skinBinds.set(id,{part:id,rig:skin.rig,indices,weights,summary:skin.summary,line:s.head.line})
 else if(c.attachments.has(target.id))c.attachments.set(id,{...c.attachments.get(target.id),part:id,line:s.head.line})
}
// cloth cover (1.6m,1.2m) at (0,90cm,0) over [table_*] mat linen
function cloth(s){
 const {c}=s,id=c.newId(s),[width,depth]=s.lengths(2),o={at:[0,0,0],turn:null,cells:56,thickness:.0015,stiff:.3,pin:[],wind:null,seconds:3.2,floor:null,friction:.5,clip:null},solids=[]
 let material=null
 if(!(width>0&&depth>0))s.failHead('DIMENSION','Non-positive dimensions on '+id,'Give the width and the depth of the sheet.',{values:[width,depth]})
 const words=['at','turn','over','cells','thickness','stiff','pin','wind','seconds','floor','friction','clip','mat']
 while(s.peek()){
  const t=s.tok(),key=s.name()
  if(key==='at')o.at=s.lengths(3)
  else if(key==='turn')o.turn=s.angles(3)
  else if(key==='over'){for(const part of s.peek()==='['?s.partList():[s.ref({group:true})].flatMap(part=>part.group?c.visibleMembers(part):part))solids.push(part)}
  else if(key==='cells'){o.cells=s.number();if(!Number.isInteger(o.cells)||o.cells<6||o.cells>160)s.fail('RANGE','Invalid number of cells','Use 6 to 160 cells along the longer side.',{},t)}
  else if(key==='thickness')o.thickness=s.length()
  else if(['stiff','friction','seconds'].includes(key)){o[key]=s.number();if(!(o[key]>=0&&o[key]<=(key==='seconds'?20:1)))s.fail('RANGE','Invalid '+key,key==='seconds'?'Use up to 20 seconds.':'Use 0 to 1.',{},t)}
  else if(key==='wind')o.wind=s.lengths(3)
  else if(key==='floor')o.floor=0
  else if(key==='pin'){const names=['back','front','left','right','corners'],one=()=>{const q=s.tok(),name=s.name();if(!names.includes(name))s.fail('CLOTH','Unknown edge '+name,'Use '+names.join(', ')+'.',{},q);return name};o.pin=s.peek()==='['?s.tuple(null,'[',']',one):[one()]}
  else if(key==='clip'){o.clip={id:s.name(),duration:0};s.take('duration');o.clip.duration=s.number();if(!(o.clip.duration>=.5&&o.clip.duration<=12))s.fail('RANGE','Invalid clip duration','Use .5 to 12 seconds.',{},t)}
  else if(key==='mat'){material=s.peek();s.find(c.materials,'material')}
  else if(c.materials.has(key))material=key
  else s.fail('CLAUSE','Unknown cloth option '+key,'Use '+words.join(', ')+'.',c.suggest(key,words),t)
 }
 if(!(o.thickness>0&&o.thickness<Math.min(width,depth)/10))s.failHead('RANGE','Invalid thickness','Use a thickness such as 1mm.')
 if(!solids.length&&!o.pin.length&&o.floor===null)s.failHead('CLOTH','Nothing holds the cloth','Add over [parts], pin back or floor. Otherwise it falls forever.')
 for(const part of solids)if(!c.report(part).watertight)s.failHead('CLOTH','Cloth needs closed solids below it',part.id+' is open. Close it, or leave it out.',{parts:[part.id]})
 const cell=Math.max(width,depth)/o.cells,nx=Math.max(3,Math.round(width/cell)),nz=Math.max(3,Math.round(depth/cell)),turn=new Quaternion().setFromEuler(new Euler(...(o.turn||[0,0,0]).map(a=>a*Math.PI/180))),v=new Vector3(),rest=[]
 for(let j=0;j<=nz;j++)for(let i=0;i<=nx;i++)rest.push(...v.set((i/nx-.5)*width,0,(j/nz-.5)*depth).applyQuaternion(turn).toArray().map((x,k)=>x+o.at[k]))
 const pinned=new Set(),at=(i,j)=>j*(nx+1)+i
 for(const edge of o.pin){if(edge==='corners')for(const i of [0,nx])for(const j of [0,nz])pinned.add(at(i,j));else for(let k=0;k<=(edge==='back'||edge==='front'?nx:nz);k++)pinned.add(edge==='back'?at(k,0):edge==='front'?at(k,nz):edge==='left'?at(0,k):at(nx,k))}
 // The points keep half the thickness and a little more, because straight threads cut across round shapes.
 let margin=o.thickness/2+cell*.1
 const reach=Math.hypot(width,depth)/2+cell*4,colliders=[]
 if(solids.length){
  const lo=[0,1,2].map(k=>Math.max(Math.min(...solids.map(p=>p.lo[k]))-cell*3,o.at[k]-reach)),hi=[0,1,2].map(k=>Math.min(Math.max(...solids.map(p=>p.hi[k]))+cell*3,o.at[k]+reach)),corners=solids.flatMap(part=>Array.from(c.contacts.shape(part.id).corners)),h=Math.max(cell*.5,Math.cbrt(Math.max(1e-12,(hi[0]-lo[0])*(hi[1]-lo[1])*(hi[2]-lo[2]))/1.6e6))
  // A grid of distances rounds off sharp edges by about a fifth of its cells.
  margin+=h*.24
  if(hi.every((x,k)=>x>lo[k]))colliders.push(makeCollider(corners,lo,hi,h))
 }
 const sheet=makeSheet({rest,nx,nz,pinned,stiff:o.stiff,margin,colliders,floor:o.floor,friction:o.friction}),dt=1/600,gap=Math.min(cell*.8,Math.max(o.thickness*1.5,cell*.28))
 let time=0,steps=Math.round(o.seconds/dt)
 const run=count=>{for(let k=0;k<count;k++){time+=dt;const late=o.wind?0:Math.max(0,time/o.seconds-.55)/.45;sheet.step(dt,{wind:o.wind,time,damping:o.wind?.6:1.2+9*late,rub:.06+.3*late});if(k%6===0)sheet.separate(gap)}}
 run(steps)
 if(!sheet.x.every(Number.isFinite))s.failHead('CLOTH','The cloth became unstable','Use fewer cells or a weaker wind.')
 const frames=[Float64Array.from(sheet.x)]
 if(o.clip){
  const count=Math.max(4,Math.min(24,Math.round(o.clip.duration*8)));o.clip.frames=count
  const more=[];for(let f=1;f<=count+3;f++){run(Math.round(o.clip.duration/count/dt));more.push(Float64Array.from(sheet.x))}
  // The last frames melt into the first ones, so that the clip can repeat.
  for(let f=1;f<count;f++){const blend=Math.max(0,(f-(count-4))/4),x=more[f-1];if(blend>0){const early=f-count<0?frames[0]:frames[0];frames.push(x.map((q,k)=>q+(early[k]-q)*blend*blend*(3-2*blend)))}else frames.push(x)}
 }
 const mesh=sheetMesh(frames[0],nx,nz,o.thickness),node={kind:'mesh',id,mesh,...(material?c.materials.get(material):{color:'#e4ded2',metal:0,rough:.92})}
 c.count(s,mesh.index.length/3,'Use fewer cells.')
 let least=Infinity
 for(const {sample,out} of colliders)for(let i=0;i<sheet.count;i++)if(sample(sheet.x[3*i],sheet.x[3*i+1],sheet.x[3*i+2]))least=Math.min(least,out[0])
 const stretch=sheet.stretch(),box=c.withModel([node],model=>c.boundsOf(model.box(model.root))),part={id,line:s.head.line,kind:'cloth',cells:[nx,nz],restSpeed:Math.round(sheet.speed()*1e4)/1e4,averageStretch:Math.round(stretch.average*1e5)/1e5,...(least<Infinity?{nearestM:least}:{}),...box}
 c.addPart(s,node,part);c.paint(id,{material})
 if(o.clip){
  const count=o.clip.frames,rig=makeRig(id,[{id:'base',parent:null,point:[0,0,0],axis:[0,1,0],limits:[0,1],kind:'free'},...Array.from({length:count-1},(_,k)=>({id:'pose'+(k+1),parent:null,point:[0,0,0],axis:[0,1,0],limits:[0,1],kind:'dial'}))]),vertices=mesh.position.length/3
  c.rigs.set(id,rig);c.rootNames.add(o.clip.id)
  const correctives=frames.slice(1).map((x,k)=>{const other=sheetMesh(x,nx,nz,o.thickness),shape={id:'pose'+(k+1),line:s.head.line,driver:'pose'+(k+1),from:0,to:1,edits:[],vertices:Array.from({length:vertices},(_,i)=>i),offsets:other.position.map((p,i)=>p-mesh.position[i]),normals:other.normal.map((p,i)=>p-mesh.normal[i])};shape.maxDisplacementM=shape.offsets.reduce((m,d)=>Math.max(m,Math.abs(d)),1e-6);return shape})
  c.skinBinds.set(id,{part:id,rig:id,indices:new Array(vertices*4).fill(0),weights:Array.from({length:vertices*4},(_,i)=>i%4?0:1),summary:{vertices,mixedVertices:0,maxNormalizationError:0,usedJoints:['base'],overrides:0},correctives,line:s.head.line})
  const step=o.clip.duration/count
  c.clips.set(o.clip.id,{id:o.clip.id,rig:id,duration:o.clip.duration,line:s.head.line,tracks:Array.from({length:count-1},(_,k)=>{const at=(k+1)*step,keys=[{time:0,value:0}];if(at-step>1e-9)keys.push({time:at-step,value:0});keys.push({time:at,value:1},{time:at+step,value:0});if(at+step<o.clip.duration-1e-9)keys.push({time:o.clip.duration,value:0});return {joint:'pose'+(k+1),keys}})})
 }
}
export const commands={fur,cloth}
