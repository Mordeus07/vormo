// Springs, chains and cables, plates full of holes, and changes to a finished part: bend, twist, taper and rough surfaces.
import {nameOf,recall} from '../../memory.js'
import {geometryKernel,makeSolid} from '../../boolean.js'
import {finishNormals} from '../../fillet.js'
import {topology} from '../../topology.js'
import {birdKinds,fishKinds,makeBird,makeFish} from '../../creatures.js'
import {flowerKinds,growFlower,growTree,treeKinds} from '../../tree.js'
import {craftMakers} from './craft.js'
import {runGroup} from './flow.js'
import {addExtra,flowing,readView} from './hull.js'

const add=(a,b,k=1)=>[a[0]+k*b[0],a[1]+k*b[1],a[2]+k*b[2]],sub=(a,b)=>add(a,b,-1),dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],size=a=>Math.hypot(a[0],a[1],a[2]),unit=a=>{const n=size(a)||1;return [a[0]/n,a[1]/n,a[2]/n]},clamp=(x,a=0,b=1)=>x<a?a:x>b?b:x
const axes=['x','y','z']
function check(s,ok,message,hint,details){if(!ok)s.failHead('RANGE',message,hint,details)}
// A round bar along a line, with flat or no ends. Frames travel with the line, so that it does not twist.
function wire(out,line,radius,{around=12,closed=false,up:start}={}){
 const n=line.length,first=out.position.length/3;let up=start||null
 for(let i=0;i<n;i++){
  const d=unit(sub(line[closed?(i+1)%n:Math.min(n-1,i+1)],line[closed?(i+n-1)%n:Math.max(0,i-1)]));up??=Math.abs(d[1])<.9?[0,1,0]:[1,0,0];up=unit(add(up,d,-dot(up,d)));const side=cross(up,d)
  for(let k=0;k<around;k++){const a=k/around*2*Math.PI;out.position.push(...add(add(line[i],side,Math.cos(a)*radius),up,Math.sin(a)*radius))}
 }
 for(let i=0;i<(closed?n:n-1);i++)for(let k=0;k<around;k++){const a=first+i*around+k,b=first+i*around+(k+1)%around,c=first+(i+1)%n*around+k,d=first+(i+1)%n*around+(k+1)%around;out.index.push(a,b,c,b,d,c)}
 if(!closed)for(let k=1;k<around-1;k++){const l=first+(n-1)*around;out.index.push(first,first+k+1,first+k,l,l+k,l+k+1)}
}
// Lines between two points hang by `sag` in the middle.
function hanging(points,sag,per){
 if(!sag)return points.length>2?smooth3(points,per):points
 const out=[];for(let i=0;i<points.length-1;i++){const [a,b]=[points[i],points[i+1]],n=per*3;for(let k=i?1:0;k<=n;k++){const t=k/n,p=add(a,sub(b,a),t);p[1]-=sag*4*t*(1-t);out.push(p)}}return out
}
function smooth3(points,per){
 const n=points.length,at=i=>points[Math.max(0,Math.min(n-1,i))],out=[]
 for(let i=0;i<n-1;i++){const [a,b,c,d]=[at(i-1),at(i),at(i+1),at(i+2)];for(let k=0;k<per;k++){const t=k/per,t2=t*t,t3=t2*t;out.push([0,1,2].map(q=>.5*(2*b[q]+(c[q]-a[q])*t+(2*a[q]-5*b[q]+4*c[q]-d[q])*t2+(3*b[q]-a[q]-3*c[q]+d[q])*t3)))}}
 out.push(points[n-1]);return out
}
function along(line){const run=[0];for(let i=1;i<line.length;i++)run.push(run[i-1]+size(sub(line[i],line[i-1])));return {length:run.at(-1),at(x){let i=0;while(i<line.length-2&&run[i+1]<x)i++;const t=(x-run[i])/(run[i+1]-run[i]||1);return {p:add(line[i],sub(line[i+1],line[i]),t),d:unit(sub(line[i+1],line[i]))}}}}

// These build the mesh of a new part. The shape statement reads the material and the placement after them.
export const meshMakers={
 // spring coil radius 2cm to 1cm height 8cm turns 8 wire 2mm [ground]
 spring(s){
  s.take('radius');const r1=s.length(),r2=s.eat('to')?s.length():r1;s.take('height');const h=s.length();s.take('turns');const turns=s.number();s.take('wire');const w=s.length(),flat=s.eat('ground')
  check(s,r1>0&&r2>=0&&h>=0&&w>0&&turns>0&&turns<=200,'Invalid spring','Write spring coil radius 2cm height 8cm turns 8 wire 2mm. turns goes up to 200.');check(s,Math.abs(r2-r1)>1e-9||h/turns>=w*2||flat,'The coils of the spring run into each other','Leave at least twice the wire between turns, here '+Math.ceil(w*2*turns*1e3)+'mm of height.')
  const steps=Math.ceil(turns*32),line=[];for(let i=0;i<=steps;i++){const t=i/steps,e=flat?1/Math.max(3,turns):0,rise=flat?clamp(t<e?t*t/(2*e)/(1-e):t>1-e?1-(1-t)**2/(2*e)/(1-e):(t-e/2)/(1-e)):t,a=t*turns*2*Math.PI,r=r1+(r2-r1)*t;line.push([Math.sin(a)*r,(rise-.5)*h,Math.cos(a)*r])}
  const out={position:[],index:[]};wire(out,line,w,{around:10});return {mesh:out}
 },
 // cable cord (3mm) [(x,y,z),...] sag 10cm
 cable(s){
  const r=s.lengths(1)[0],points=s.series(()=>s.lengths(3),400),sag=s.eat('sag')?s.length():0;check(s,r>0&&points.length>1,'A cable needs a radius and two points','Write cable cord (3mm) [(0,1m,0),(1m,1m,0)] sag 10cm.')
  const out={position:[],index:[]};wire(out,hanging(points,sag,12),r,{around:12});return {mesh:out,stay:true}
 },
 // chain links (2mm) [(x,y,z),...] link 2cm [wide 1.2cm] [sag 10cm]
 chain(s){
  const r=s.lengths(1)[0],points=s.series(()=>s.lengths(3),400),o={link:null,wide:null,sag:0};while(Object.hasOwn(o,s.peek())){const key=s.name();o[key]=s.length()}
  check(s,r>0&&points.length>1,'A chain needs a wire and two points','Write chain links (2mm) [(0,1m,0),(1m,1m,0)] link 2cm sag 10cm.');const long=o.link??r*9,wide=o.wide??Math.max(long*.62,r*4.6);check(s,long>=wide&&wide>=r*4.2&&long>=r*7,'The links do not fit into each other','Make a link at least 7 wires long and '+Math.ceil(r*4.2*1e3)+'mm wide.')
  const path=along(hanging(points,o.sag,12)),step=long-r*4.08,count=path.length<=long*1.02?1:Math.ceil((path.length-long)/step-1e-6)+1,out={position:[],index:[]};check(s,count<=1500,'The chain has '+count+' links','Use longer links or a shorter chain, up to 1500 links.')
  const bend=(wide-2*r)/2,half=(long-2*r)/2-bend;let up=null
  for(let i=0;i<count;i++){
   const {p,d}=path.at(count===1?path.length/2:long/2+(path.length-long)*i/(count-1));up??=Math.abs(d[1])<.9?[0,1,0]:[1,0,0];up=unit(add(up,d,-dot(up,d)));const side=cross(up,d),a=i%2?up:unit(add(side,up,.0)),ring=[]
   for(let k=0;k<20;k++){const t=k/20*2*Math.PI,c=Math.cos(t),q=Math.sin(t);ring.push(add(add(p,d,q*bend+Math.sign(Math.abs(q)<1e-9?0:q)*half),a,c*bend))}
   wire(out,ring,r,{around:8,closed:true,up:cross(d,a)})
  }
  return {mesh:out,stay:true,details:{links:count}}
 }
}
Object.assign(meshMakers,craftMakers)
// Faces that keep their own direction, however flat the angle between them is.
function facets({position,index}){const out={position:[],normal:[],uv:[],index:[]};for(let i=0;i<index.length;i+=3){const p=[0,1,2].map(k=>position.slice(3*index[i+k],3*index[i+k]+3)),n=unit(cross(sub(p[1],p[0]),sub(p[2],p[0])));for(const q of p){out.position.push(...q);out.normal.push(...n);out.uv.push(q[0],q[2]);out.index.push(out.index.length)}}return out}
export function madeMesh(s,command){const {mesh,flat,...more}=meshMakers[command](s);return {...more,mesh:flat?facets(mesh):finishNormals(mesh.position,mesh.index)}}

// --- Changes to a finished part ------------------------------------------------------
function dense(s,c,target,fine,kernelUse){
 const made=[],keep=q=>{made.push(q);return q}
 try{return c.withModel([c.nodes.get(target.id)],model=>{
  let solid;try{solid=keep(makeSolid(model.objects.get(target.id)))}catch{s.failHead('SOLID',target.id+' is not a closed solid','Use a closed part.',{parts:[target.id]})}
  return kernelUse(solid,keep,fine)
 })}finally{for(let i=made.length-1;i>=0;i--)made[i].delete()}
}
const plain=solid=>{const m=solid.getMesh(),position=[],n=m.numProp;for(let i=0;i<m.vertProperties.length;i+=n)position.push(m.vertProperties[i],m.vertProperties[i+1],m.vertProperties[i+2]);return {position,index:Array.from(m.triVerts)}}
function replace(s,id,target,mesh,fields,material){
 const {c}=s,node={kind:'mesh',id,mesh,...(material?c.materials.get(material):c.finishOf(target.id))},{report,box}=c.withModel([node],model=>({report:topology(model.objects.get(id),{allowInnerShells:true}),box:c.boundsOf(model.box(model.root))}))
 if(!report.watertight)s.failHead('SOLID','The part breaks open','Use a smaller change, or a simpler part.',{topology:report})
 c.count(s,report.triangles,'Use a coarser part.');c.addPart(s,node,{id,line:s.head.line,kind:'boolean',operands:[target.id],...(target.folds?{folds:true}:{}),...fields,...box});c.meshReports.set(id,report);c.consumed.add(target.id);c.paint(id,material?{material}:{source:target.id})
}
// bend out part angle 60deg along x toward up|down|...; twist out part angle 90deg along y; taper out part to .5 along y
const headings={right:[0,1],left:[0,-1],up:[1,1],down:[1,-1],front:[2,1],back:[2,-1]}
function deform(s,command){
 const {c}=s,id=c.newId(s),target=s.ref();let amount
 if(command==='taper'){s.take('to');amount=s.peek()==='('?s.numbers(2):Array(2).fill(s.number());check(s,amount.every(x=>x>=.01&&x<=20),'Invalid taper','Use the size of the far end as a share, such as to .5.')}
 else{s.take('angle');amount=s.angle();check(s,Math.abs(amount)>1e-9&&Math.abs(amount)<=(command==='bend'?360:36000),'Invalid angle','Use degrees, such as angle 60deg.')}
 const wide=[target.width,target.height,target.depth],lo=target.lo,hi=target.hi;let axis=command==='bend'?wide.indexOf(Math.max(...wide)):1,heading=null
 while(s.peek()){
  const t=s.tok(),key=s.name()
  if(key==='along'){const name=s.name();axis=axes.indexOf(name);if(axis<0)s.fail('CLAUSE','Unknown axis '+name,'Use along x, along y or along z.',{},t)}
  else if(key==='toward'&&command==='bend'){const name=s.name();heading=headings[name];if(!heading)s.fail('CLAUSE','Unknown direction '+name,'Use '+Object.keys(headings).join(', ')+'.',c.suggest(name,Object.keys(headings)),t)}
  else s.fail('CLAUSE','Unknown option '+key,command==='bend'?'Use along x|y|z and toward up|down|left|right|front|back.':'Use along x|y|z.',{},t)
 }
 heading??=axis===1?headings.front:headings.up;if(command==='bend'&&heading[0]===axis)s.failHead('CLAUSE','A part cannot bend along its own length','Choose another direction after toward.')
 const length=wide[axis],a=(axis+1)%3,b=(axis+2)%3,mid=[0,1,2].map(k=>(lo[k]+hi[k])/2),turn=Math.abs(amount)*Math.PI/180,smallest=Math.max(Math.min(wide[a],wide[b]),length*.01)
 let fine=command==='taper'&&amount[0]===amount[1]&&false?Infinity:Math.min(length,command==='taper'?length/24:length/Math.max(4,turn/(5*Math.PI/180)));fine=Math.max(fine,length/400)
 if(command==='bend'){const R=length/turn,half=wide[heading[0]]/2;check(s,half<R*.999,'The bend is too tight for the thickness','Bend by less than '+Math.floor(length/half*180/Math.PI)+' degrees, or use a longer or thinner part.')}
 const {position,index}=dense(s,c,target,fine,(solid,keep)=>{
  // Cut the part into slices, so that every one gets its own share of the change without needless triangles across.
  let now=solid;const cuts=Math.min(400,Math.max(2,Math.ceil(length/fine))),n=[0,0,0];n[axis]=1
  let q=keep(now.refineToLength(Math.max(fine,smallest*.12)));if(q.numTri()>260000)q=keep(now.refineToLength(Math.max(fine,smallest*.4)));return plain(q)
 })
 for(let i=0;i<position.length;i+=3){
  const p=position.slice(i,i+3),t=(p[axis]-lo[axis])/length
  if(command==='taper'){const ka=1+(amount[0]-1)*t,kb=1+(amount[1]-1)*t;position[i+a]=mid[a]+(p[a]-mid[a])*ka;position[i+b]=mid[b]+(p[b]-mid[b])*kb}
  else if(command==='twist'){const q=amount*Math.PI/180*t,x=p[a]-mid[a],y=p[b]-mid[b];position[i+a]=mid[a]+x*Math.cos(q)-y*Math.sin(q);position[i+b]=mid[b]+x*Math.sin(q)+y*Math.cos(q)}
  else{const [k,sign]=heading,way=sign*Math.sign(amount),R=length/turn,d=(p[k]-mid[k])*way,q=turn*t;position[i+axis]=lo[axis]+(R-d)*Math.sin(q);position[i+k]=mid[k]+way*(R-(R-d)*Math.cos(q))}
 }
 replace(s,id,target,finishNormals(position,index),{operation:command})
}
// Smooth noise in space, from 0 to 1.
const hash=(i,j,k,seed)=>{let h=Math.imul(i+101,374761393)^Math.imul(j+59,668265263)^Math.imul(k+17,1440662683)^Math.imul(seed+7,1274126177);h=Math.imul(h^h>>>13,1274126177);return ((h^h>>>16)>>>0)/4294967296}
function noise3(x,y,z,seed){
 const i=Math.floor(x),j=Math.floor(y),k=Math.floor(z),a=x-i,b=y-j,c=z-k,u=a*a*a*(a*(a*6-15)+10),v=b*b*b*(b*(b*6-15)+10),w=c*c*c*(c*(c*6-15)+10),m=(p,q,t)=>p+(q-p)*t
 return m(m(m(hash(i,j,k,seed),hash(i+1,j,k,seed),u),m(hash(i,j+1,k,seed),hash(i+1,j+1,k,seed),u),v),m(m(hash(i,j,k+1,seed),hash(i+1,j,k+1,seed),u),m(hash(i,j+1,k+1,seed),hash(i+1,j+1,k+1,seed),u),v),w)
}
function spots(x,y,z,seed){
 const i=Math.floor(x),j=Math.floor(y),k=Math.floor(z);let best=81
 for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++)for(let c=-1;c<=1;c++){const p=i+a+hash(i+a,j+b,k+c,seed)-x,q=j+b+hash(i+a,j+b,k+c,seed+31)-y,r=k+c+hash(i+a,j+b,k+c,seed+67)-z,d=p*p+q*q+r*r;if(d<best)best=d}
 return Math.min(1,Math.sqrt(best))
}
// Corners at the same place, to a millionth of a metre, get the same number.
function placesOf(position){
 const n=position.length/3,size=2**Math.ceil(Math.log2(Math.max(16,n*2))),mask=size-1,slots=new Int32Array(size).fill(-1),kept=[],of=new Int32Array(n);let count=0
 for(let i=0;i<n;i++){
  const a=Math.round(position[3*i]*1e6),b=Math.round(position[3*i+1]*1e6),c=Math.round(position[3*i+2]*1e6);let h=Math.imul(a,73856093)^Math.imul(b,19349663)^Math.imul(c,83492791);h=Math.imul(h^h>>>15,1274126177);h=(h^h>>>13)&mask
  for(;;h=h+1&mask){const id=slots[h];if(id<0){slots[h]=of[i]=count++;kept.push(a,b,c);break}if(kept[3*id]===a&&kept[3*id+1]===b&&kept[3*id+2]===c){of[i]=id;break}}
 }
 return {of,count}
}
// The sum of the directions of all faces around every place, longer for larger faces.
function pushOf(position,index,{of,count}){
 const push=new Float64Array(3*count)
 for(let i=0;i<index.length;i+=3){
  const a=3*index[i],b=3*index[i+1],c=3*index[i+2],ux=position[b]-position[a],uy=position[b+1]-position[a+1],uz=position[b+2]-position[a+2],vx=position[c]-position[a],vy=position[c+1]-position[a+1],vz=position[c+2]-position[a+2],x=uy*vz-uz*vy,y=uz*vx-ux*vz,z=ux*vy-uy*vx
  for(let k=0;k<3;k++){const o=3*of[index[i+k]];push[o]+=x;push[o+1]+=y;push[o+2]+=z}
 }
 return push
}
const surfaces={
 rough:(p,d,seed)=>{let sum=0,k=1,all=0;for(let o=0;o<d;o++){sum+=(noise3(p[0]*2**o,p[1]*2**o,p[2]*2**o,seed+o)-.5)*k;all+=k;k*=.5}return sum/all*2},
 rock:(p,d,seed)=>{let sum=0,k=1,all=0;for(let o=0;o<d;o++){sum+=(1-2*Math.abs(noise3(p[0]*2**o,p[1]*2**o,p[2]*2**o,seed+o)*2-1)*1.2)*k;all+=k;k*=.52}return sum/all-.75*(spots(p[0]*.8,p[1]*.8,p[2]*.8,seed+90)-.5)},
 dents:(p,d,seed)=>-(1-Math.min(1,spots(...p,seed)*1.5)**2),
 bark:(p,d,seed)=>{let sum=0,k=1,all=0;for(let o=0;o<d;o++){sum+=(1-Math.abs(noise3(p[0]*2**o*1.6,p[1]*2**o*.28,p[2]*2**o*1.6,seed+o)*2-1)*2)*k;all+=k;k*=.55}return sum/all},
 // Cloth: broad soft swells, and a few long folds that run across each other and fade out.
 folds:(p,d,seed)=>{
  const w=[0,1,2].map(k=>p[k]+.7*(noise3(p[0]*.8,p[1]*.8,p[2]*.8,seed+40+k)-.5));let sum=.9*(noise3(...w.map(x=>x*.7),seed)-.5),k=.95
  for(let o=0;o<d;o++){const a=seed*1.7+o*2.4,q=[w[0]*Math.cos(a)+w[1]*Math.sin(a),w[1]*Math.cos(a)-w[0]*Math.sin(a),w[2]],f=1.5**o,ridge=1-Math.abs(noise3(q[0]*f*1.5,q[1]*f*.5,q[2]*f*1.1,seed+7+o)*2-1),fade=noise3(...w.map(x=>x*.9),seed+20+o);sum+=k*(ridge**4*Math.max(0,fade*2-.5)-.12);k*=.72}
  return sum
 },
 // Hide of a reptile: rows of keeled plates with grooves between them, uneven like grown things.
 scales:(p,d,seed)=>{let a=9,b=9,c=0;const q=[p[0]*2.2+.18*noise3(p[0]*2,p[1]*2,p[2]*2,seed),p[1]*2.2+.18*noise3(p[0]*2+5,p[1]*2,p[2]*2,seed),p[2]*1.7],g=q.map(Math.floor);for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)for(let k=-1;k<=1;k++){const x=[g[0]+i,g[1]+j,g[2]+k],w=[0,1,2].map(n=>x[n]+.5+.34*(noise3(x[0]*.73+n*9.1,x[1]*.73+n*3.7,x[2]*.73+n*5.3,seed+n)-.5)*2),r=Math.hypot(q[0]-w[0],q[1]-w[1],q[2]-w[2]);if(r<a){b=a;a=r;c=Math.hypot(q[0]-w[0],q[1]-w[1])}else if(r<b)b=r}const edge=Math.min(1,(b-a)*3.4);return edge*(.55+.45*Math.max(0,1-c*2.1))*1.3-.5},
 // Paper or foil that was pressed together: flat faces between sharp edges.
 crumple:(p,d,seed)=>{let sum=0,all=0;const w=[0,1,2].map(k=>p[k]+.5*(noise3(p[0],p[1],p[2],seed+60+k)-.5));for(let o=0;o<d+3;o++){const a=seed+o*2.39996,h=1-2*((o*.618+.31)%1),l=Math.sqrt(1-h*h),f=.8+.32*o,t=(w[0]*l*Math.cos(a)+w[1]*h+w[2]*l*Math.sin(a))*f+o*.37,k=1/f;sum+=k*(4*Math.abs(t-Math.floor(t)-.5)-1);all+=k}return sum/all*1.6}
}
// Rounds the edges of a dense mesh as if a cloth lay over them: every corner moves toward the middle of its neighbours,
// and a second, opposite step keeps the volume.
function soften(position,index,turns){
 const {of,count}=placesOf(position),where=new Float64Array(3*count);for(let i=of.length-1;i>=0;i--)for(let k=0;k<3;k++)where[3*of[i]+k]=position[3*i+k]
 const n=count,links=Array.from({length:n},()=>new Set());for(let i=0;i<index.length;i+=3){const [a,b,c]=[0,1,2].map(k=>of[index[i+k]]);for(const [u,v] of [[a,b],[b,c],[c,a]])if(u!==v){links[u].add(v);links[v].add(u)}}
 const near=links.map(set=>[...set]);let now=Float64Array.from(where);for(let t=0;t<turns*2;t++){const share=t%2?-.52:.5,next=new Float64Array(now.length);for(let i=0;i<n;i++)for(let k=0;k<3;k++){let sum=0;for(const j of near[i])sum+=now[3*j+k];next[3*i+k]=now[3*i+k]+share*((near[i].length?sum/near[i].length:now[3*i+k])-now[3*i+k])}now=next}
 of.forEach((j,i)=>{for(let k=0;k<3;k++)position[3*i+k]=now[3*j+k]})
}
// roughen stone body by 1cm size 8cm [rock|dents|bark|folds|crumple|scales] [detail 4] [seed 1]
function roughen(s){
 const {c}=s,id=c.newId(s),target=s.ref();s.take('by');const by=s.length(),o={size:Math.max(target.width,target.height,target.depth)*.3,detail:null,seed:1,kind:'rough'}
 while(s.peek()){const t=s.tok(),key=s.name();if(Object.hasOwn(surfaces,key))o.kind=key;else if(key==='size')o.size=s.length();else if(key==='detail'||key==='seed')o[key]=s.number();else s.fail('CLAUSE','Unknown option '+key,'Use '+Object.keys(surfaces).join(', ')+', size, detail or seed.',c.suggest(key,[...Object.keys(surfaces),'size','detail','seed']),t)}
 o.detail??=o.kind==='folds'||o.kind==='scales'?2:4;check(s,by>0&&o.size>0&&Number.isInteger(o.detail)&&o.detail>=1&&o.detail<=7&&Number.isInteger(o.seed),'Invalid surface','Write roughen stone body by 1cm size 8cm rock detail 4 seed 1.');check(s,by<Math.min(target.width,target.height,target.depth)*.45,'The surface is rougher than the part is thick','Use a smaller height after by.')
 const mesh=recall(nameOf('roughen',c.nodes.get(target.id),by,o,target.lo,target.hi),()=>{
 const finest=o.kind==='folds'?o.size/26:o.kind==='scales'?o.size/9:o.size/2**(o.kind==='dents'?0:o.detail-1)/2.6,{position,index}=dense(s,c,target,finest,(solid,keep)=>{let fine=Math.max(finest,Math.max(target.width,target.height,target.depth)/260),q;for(;;){q=keep(solid.refineToLength(fine));if(q.numTri()<220000)break;fine*=1.35}return plain(q)})
 if(o.kind==='folds')soften(position,index,14)
 const places=placesOf(position),push=pushOf(position,index,places),run=surfaces[o.kind],moved=position.slice();for(let i=0;i<position.length/3;i++){const at=3*places.of[i],n=unit([push[at],push[at+1],push[at+2]]),h=run([position[3*i]/o.size,position[3*i+1]/o.size,position[3*i+2]/o.size],o.detail,o.seed)*by;for(let k=0;k<3;k++)moved[3*i+k]+=n[k]*h}
 const mesh=finishNormals(moved,index)
 // Cloth has no sharp edges: every corner takes the mean direction of all faces around it.
 if(o.kind==='folds'){
  const {position:p,index:f,normal}=mesh,places=placesOf(p),mean=pushOf(p,f,places);for(let i=0;i<p.length/3;i++){const at=3*places.of[i],n=unit([mean[at],mean[at+1],mean[at+2]]);for(let k=0;k<3;k++)normal[3*i+k]=n[k]}
 }
 return mesh
 })
 replace(s,id,target,mesh,{operation:'roughen',...(o.kind==='folds'?{folds:true}:{})})
}
// perforate grille plate facing front round 2mm pitch 4mm inside rect (10cm,6cm) at (0,5cm) [depth 5mm]
function perforate(s){
 const {c}=s,id=c.newId(s),target=s.ref();s.take('facing');const views=readView(s);if(views.length>1)s.failHead('CLAUSE','Holes go in from one side','Use front, back, top, bottom, left or right.')
 const [view]=views,axis=3-view.u-view.v,sign=view.dir[axis],kinds=['round','hex','square','slot'],t=s.tok(),kind=s.name();if(!kinds.includes(kind))s.fail('CLAUSE','Unknown hole '+kind,'Use round 3mm, hex 4mm, square 4mm or slot (20mm,3mm).',c.suggest(kind,kinds),t)
 const hole=kind==='slot'?s.lengths(2):Array(2).fill(s.length());let pitch=null,depth=null,area=null,at=[(target.lo[view.u]+target.hi[view.u])/2,(target.lo[view.v]+target.hi[view.v])/2]
 while(s.peek()){
  const t=s.tok(),key=s.name()
  if(key==='pitch')pitch=s.peek()==='('?s.lengths(2):Array(2).fill(s.length());else if(key==='depth')depth=s.length();else if(key==='at')at=s.lengths(2)
  else if(key==='inside'){const word=s.peek();if(word==='rect'||word==='ellipse'){s.name();area={kind:word,size:s.lengths(2)}}else area={kind:'outline',list:s.series(()=>s.lengths(2),400)};if(area.list&&s.eat('smooth'))area.list=flowing(area.list,true)}
  else s.fail('CLAUSE','Unknown option '+key,'Use pitch, inside, at and depth.',c.suggest(key,['pitch','inside','at','depth']),t)
 }
 check(s,hole.every(x=>x>0),'A hole needs a size','Use the diameter, such as round 3mm.');pitch??=kind==='slot'?[hole[0]*1.35,hole[1]*2]:Array(2).fill(hole[0]*1.6);check(s,pitch.every((p,k)=>p>hole[k]*1.02),'The holes run into each other','Use a pitch above '+(Math.round(Math.max(...hole)*1050)/1e3)+'mm.'.replace('mm.','m.'))
 const wide=[target.hi[view.u]-target.lo[view.u],target.hi[view.v]-target.lo[view.v]];area??={kind:'rect',size:wide.map((w,k)=>w-hole[k])}
 const edge=Math.max(...hole)/2,box=area.list?[0,1].map(k=>[Math.min(...area.list.map(p=>p[k])),Math.max(...area.list.map(p=>p[k]))]):[0,1].map(k=>[at[k]-area.size[k]/2,at[k]+area.size[k]/2])
 const within=(u,v)=>{if(area.kind==='rect')return Math.abs(u-at[0])<=area.size[0]/2-hole[0]/2+1e-9&&Math.abs(v-at[1])<=area.size[1]/2-hole[1]/2+1e-9;if(area.kind==='ellipse')return Math.hypot((u-at[0])/Math.max(1e-9,area.size[0]/2-edge),(v-at[1])/Math.max(1e-9,area.size[1]/2-edge))<=1;let inside=false,near=Infinity;area.list.forEach((p,i)=>{const q=area.list[(i+1)%area.list.length],d=[q[0]-p[0],q[1]-p[1]],k=clamp(((u-p[0])*d[0]+(v-p[1])*d[1])/(d[0]**2+d[1]**2||1));near=Math.min(near,Math.hypot(u-p[0]-d[0]*k,v-p[1]-d[1]*k));if((p[1]>v)!==(q[1]>v)&&u<p[0]+(v-p[1])/(q[1]-p[1])*d[0])inside=!inside});return inside&&near>=edge}
 // Round and hexagonal holes stand in staggered rows, like a honeycomb.
 const stagger=kind==='round'||kind==='hex',rise=stagger?pitch[1]*Math.sqrt(3)/2:pitch[1],mid=[(box[0][0]+box[0][1])/2,(box[1][0]+box[1][1])/2],rows=Math.floor((box[1][1]-box[1][0])/2/rise),columns=Math.ceil((box[0][1]-box[0][0])/2/pitch[0])+1,holes=[]
 for(let j=-rows;j<=rows;j++)for(let i=-columns;i<=columns;i++){const u=mid[0]+(i+(stagger&&j%2?.5:0))*pitch[0],v=mid[1]+j*rise;if(within(u,v))holes.push([u,v])}
 if(!holes.length)s.failHead('PERFORATE','No hole fits','Use smaller holes or a larger area.');check(s,holes.length<=8000,holes.length+' holes are too many','Use up to 8000, with a larger pitch.')
 const around=kind==='round'?holes.length>2500?8:holes.length>700?12:20:0,one=kind==='round'?Array.from({length:around},(_,i)=>{const a=i/around*2*Math.PI;return [Math.cos(a)*hole[0]/2,Math.sin(a)*hole[0]/2]}):kind==='hex'?Array.from({length:6},(_,i)=>{const a=(i+.5)/6*2*Math.PI;return [Math.cos(a)*hole[0]/Math.sqrt(3),Math.sin(a)*hole[0]/Math.sqrt(3)]}):kind==='square'?[[-1,-1],[1,-1],[1,1],[-1,1]].map(([a,b])=>[a*hole[0]/2,b*hole[0]/2]):Array.from({length:20},(_,i)=>{const a=i/19*0+(i<10?-90+i*20:90+(i-10)*20)*Math.PI/180,r=Math.min(...hole)/2,l=Math.max(...hole)/2-r,x=Math.cos(a)*r+(i<10?l:-l),y=Math.sin(a)*r;return hole[0]>=hole[1]?[x,y]:[-y,x]})
 const thick=target.hi[axis]-target.lo[axis],far=depth??thick*1.2,kernel=geometryKernel(),mesh=dense(s,c,target,0,(solid,keep)=>{
  const flat=keep(kernel.Manifold.extrude(holes.map(([u,v])=>one.map(([a,b])=>[u+a,v+b])),far+thick*.1)),e=[[0,0,0],[0,0,0],[0,0,0]];e[0][view.u]=1;e[1][view.v]=1;e[2][axis]=-sign;const shift=[0,0,0];shift[axis]=(sign>0?target.hi[axis]:target.lo[axis])+sign*thick*.1
  const cut=keep(solid.subtract(keep(flat.transform([...e[0],0,...e[1],0,...e[2],0,...shift,1]))));if(cut.isEmpty())s.failHead('PERFORATE','Nothing is left of the part','Use smaller holes.');return plain(cut)
 })
 replace(s,id,target,finishNormals(mesh.position,mesh.index),{operation:'perforate',holes:holes.length})
}
// tree old oak height 7m [seed 3] [leaves .8] [leaf_size 1] [color #5d7f35] [bark #6a5746] at (2m,0,-3m)
function tree(s){
 const {c}=s,name=s.declare(),t=s.tok(),kind=s.name(),kinds=Object.keys(treeKinds),o={height:null,seed:1,leaves:1,leafSize:1,color:null,bark:null,detail:c.density||'standard'};if(!kinds.includes(kind))s.fail('CLAUSE','Unknown tree '+kind,'Use '+kinds.join(', ')+'.',c.suggest(kind,kinds),t)
 const read=(key,t)=>{
  if(key==='height')o.height=s.length();else if(key==='seed'||key==='leaves')o[key]=s.number();else if(key==='leaf_size')o.leafSize=s.number()
  else if(key==='color'||key==='bark'){if(!s.peek().startsWith('#'))s.fail('COLOR',key+' needs a color','Write '+key+' #5d7f35.');o[key]=s.take().v}
  else if(key==='detail'){o.detail=s.name();if(!['low','standard','high'].includes(o.detail))s.fail('DETAIL','Unknown detail '+o.detail,'Use low, standard or high.',{},t)}
  else return false
  return true
 }
 runGroup(s,name,(prefix,suffix)=>{
  const height=o.height??(kind==='bush'?1.2:8);check(s,height>0&&height<=200&&o.leaves>=0&&o.leaves<=4&&o.leafSize>0&&o.leafSize<=10&&Number.isInteger(o.seed)&&o.seed>=0,'Invalid tree','Write tree old oak height 7m seed 3 leaves .8 leaf_size 1. leaves goes from 0 to 4.')
  const {wood,leaf,kind:look}=growTree(kind,{...o,height}),dark=(hex,k)=>'#'+[1,3,5].map(i=>Math.round(parseInt(hex.slice(i,i+2),16)*k).toString(16).padStart(2,'0')).join(''),put=(id,mesh,color,rough,pattern,double)=>{
   const node={kind:'mesh',id,mesh,color,metal:0,rough,...(double?{doubleSided:true}:{})},part={id,line:s.head.line,kind:'plant',...c.withModel([node],model=>c.boundsOf(model.box(model.root)))};if(c.ids.has(id))s.failHead('DUPLICATE','Duplicate part '+id,'Change the name.')
   c.count(s,mesh.index.length/3,'Use detail low or fewer leaves.');addExtra(c,node,part);c.surfaceSettings[id]={pattern}
  }
  const bark=o.bark?[o.bark,dark(o.bark,.35)]:look.bark,color=o.color||look.color,normals=smoothNormals(wood)
  put(prefix+'wood'+suffix,{...wood,normal:normals},bark[0],.95,{style:kind==='birch'?'wood':'bark',color:bark[0],second:bark[1]},false)
  if(leaf.index.length)put(prefix+'leaves'+suffix,leaf,color,.62,{style:'leaves',color,second:dark(color,.42)},true)
 },null,read)
}
// flower red rose height 45cm [open .8] [color #b01c2e] [seed 2]
function flower(s){
 const {c}=s,name=s.declare(),t=s.tok(),kind=s.name(),kinds=Object.keys(flowerKinds);if(!kinds.includes(kind))s.fail('CLAUSE','Unknown flower '+kind,'Use '+kinds.join(', ')+'.',c.suggest(kind,kinds),t);const o={height:.4,seed:1,open:1,nod:null,color:null}
 runGroup(s,name,(prefix,suffix)=>{
  check(s,o.height>0&&o.height<=20&&o.open>=0&&o.open<=1.2&&Number.isInteger(o.seed),'Invalid flower','Write flower red rose height 45cm open .8. open goes from 0 for a bud to 1.');const made=growFlower(kind,o),tint=o.color||made.kind.color
  for(const [id,mesh,color,pattern,rough] of [['petals',made.petals,tint,{style:'leaves',color:tint,second:darker(tint,.62)},.55],['stem',made.green,'#4a7032',{style:'leaves',color:'#4a7032',second:'#29431b'},.6],['heart',made.heart,made.kind.heart,null,.95],['threads',made.threads,made.kind.threads,null,.7]]){if(!mesh.index.length)continue;const full=prefix+id+suffix,node={kind:'mesh',id:full,mesh,color,metal:0,rough,doubleSided:true};if(c.ids.has(full))s.failHead('DUPLICATE','Duplicate part '+full,'Change the name.');c.count(s,mesh.index.length/3);addExtra(c,node,{id:full,line:s.head.line,kind:'plant',...c.withModel([node],model=>c.boundsOf(model.box(model.root)))});if(pattern)c.surfaceSettings[full]={pattern}}
 },null,key=>{if(key==='height')o.height=s.length();else if(key==='open'||key==='seed')o[key]=s.number();else if(key==='nod')o.nod=s.angle();else if(key==='color'){if(!s.peek().startsWith('#'))s.fail('COLOR','color needs a color','Write color #b01c2e.');o.color=s.take().v}else return false;return true})
}
const darker=(hex,k)=>'#'+[1,3,5].map(i=>Math.round(parseInt(hex.slice(i,i+2),16)*k).toString(16).padStart(2,'0')).join('')
// bird polly parrot length 35cm [spread 1] [wing #1f55b5] and fish nemo clownfish length 10cm [bend .3] [body #e85f17]
function creature(s,command){
 const {c}=s,name=s.declare(),t=s.tok(),kind=s.name(),bird=command==='bird',kinds=Object.keys(bird?birdKinds:fishKinds);if(!kinds.includes(kind))s.fail('CLAUSE','Unknown '+command+' '+kind,'Use '+kinds.join(', ')+'.',c.suggest(kind,kinds),t)
 const o={length:null,spread:0,bend:.12,seed:1,colors:{},detail:c.density||'standard'},places=Object.keys((bird?birdKinds:fishKinds)[kind].colors),read=(key,t)=>{
  if(key==='length')o.length=s.length();else if(key==='seed'||key==='spread'&&bird||key==='bend'&&!bird)o[key]=s.number()
  else if(places.includes(key)){if(!s.peek().startsWith('#'))s.fail('COLOR',key+' needs a color','Write '+key+' #1f55b5.');o.colors[key]=s.take().v}
  else if(key==='detail'){o.detail=s.name();if(!['low','standard','high'].includes(o.detail))s.fail('DETAIL','Unknown detail '+o.detail,'Use low, standard or high.',{},t)}
  else return false
  return true
 },usual={sparrow:.15,parrot:.85,eagle:.85,owl:.55,duck:.55,chicken:.45,penguin:.9,flamingo:1.2,trout:.4,goldfish:.12,shark:3,clownfish:.1,tuna:1.6,angelfish:.13}
 runGroup(s,name,(prefix,suffix)=>{
  const length=o.length??usual[kind];check(s,length>0&&length<=50&&o.spread>=0&&o.spread<=1&&Math.abs(o.bend)<=1&&Number.isInteger(o.seed),'Invalid '+command,bird?'Write bird polly parrot length 35cm spread 1. spread goes from 0 for folded wings to 1.':'Write fish nemo clownfish length 10cm bend .3. bend goes from -1 to 1.')
  const made=bird?makeBird(geometryKernel(),kind,o):makeFish(kind,o),axis=made.axis||[0,0,1];let lo=Infinity,hi=-Infinity
  for(const {mesh:{position:p}} of made.parts)for(let i=0;i<p.length;i+=3){const x=p[i+1]*axis[1]+p[i+2]*axis[2];if(x<lo)lo=x;if(x>hi)hi=x}
  const k=length/(hi-lo),drop=bird?made.ground:0,put=(id,mesh,look,color)=>{
   const full=prefix+id+suffix,node={kind:'mesh',id:full,mesh:{...mesh,position:mesh.position.map((x,i)=>(i%3===1?x-drop:x)*k)},color,metal:0,rough:look.rough,...(look.double?{doubleSided:true}:{})};if(c.ids.has(full))s.failHead('DUPLICATE','Duplicate part '+full,'Change the name.');c.count(s,mesh.index.length/3,'Use detail low.')
   addExtra(c,node,{id:full,line:s.head.line,kind:'plant',...c.withModel([node],model=>c.boundsOf(model.box(model.root)))});const settings={...(look.coat?{coat:look.coat}:{}),...(look.feather?{pattern:{style:'feathers',color,second:darker(color,.5)}}:look.scales?{pattern:{style:'scales',color,second:darker(color,.55)}}:look.fin?{pattern:{style:'rays',color,second:darker(color,.55)}}:{})};if(Object.keys(settings).length)c.surfaceSettings[full]=settings
  }
  for(const {id,mesh,look} of made.parts){
   if(!look.belly){put(id,mesh,look,look.color);continue}
   // The back, the belly and the bands of a fish are separate parts with clean borders.
   const shares={body:[],belly:[],bands:[]};for(let i=0;i<mesh.index.length;i+=3){const t=mesh.index.slice(i,i+3),y=t.reduce((q,v)=>q+mesh.normal[3*v+1],0)/3,z=t.reduce((q,v)=>q+mesh.position[3*v+2],0)/3;shares[look.bands&&[[19,27],[-6,3],[-31,-26]].some(([a,b])=>z>a&&z<b)?'bands':y<-.42?'belly':'body'].push(...t)}
   for(const [part,index] of Object.entries(shares)){if(!index.length)continue;const at=new Map(),own={position:[],normal:[],uv:[],index:[]};for(const v of index){if(!at.has(v)){at.set(v,own.position.length/3);own.position.push(...mesh.position.slice(3*v,3*v+3));own.normal.push(...mesh.normal.slice(3*v,3*v+3));own.uv.push(...mesh.uv.slice(2*v,2*v+2))}own.index.push(at.get(v))}put(part,own,look,part==='body'?look.color:part==='belly'?look.belly:look.bands)}
  }
 },null,read)
}
function smoothNormals({position,index}){const sum=new Float64Array(position.length);for(let i=0;i<index.length;i+=3){const [a,b,c]=[3*index[i],3*index[i+1],3*index[i+2]],ux=position[b]-position[a],uy=position[b+1]-position[a+1],uz=position[b+2]-position[a+2],vx=position[c]-position[a],vy=position[c+1]-position[a+1],vz=position[c+2]-position[a+2],n=[uy*vz-uz*vy,uz*vx-ux*vz,ux*vy-uy*vx];for(const o of [a,b,c])for(let k=0;k<3;k++)sum[o+k]+=n[k]}const out=[];for(let i=0;i<sum.length;i+=3)out.push(...unit([sum[i],sum[i+1],sum[i+2]]));return out}
export const commands={tree,flower,bird:creature,fish:creature,bend:deform,twist:deform,taper:deform,roughen,perforate}
