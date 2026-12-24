// Birds with single feathers and fish with fins. Lengths are shares of the body, from the tip of the beak to the end of the body: 100.
import {capsule,ellipsoid,makeField,meshField,relaxOn} from './figure/field.js'
import {dice} from './figure/hair.js'
import {makeHull} from './hull.js'

const add=(a,b,k=1)=>[a[0]+k*b[0],a[1]+k*b[1],a[2]+k*b[2]],sub=(a,b)=>add(a,b,-1),dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],size=a=>Math.hypot(a[0],a[1],a[2]),unit=a=>{const n=size(a)||1;return [a[0]/n,a[1]/n,a[2]/n]},mix=(a,b,t)=>a.map((x,i)=>x+(b[i]-x)*t),clamp=(x,a=0,b=1)=>x<a?a:x>b?b:x,rad=Math.PI/180
// pitch: how upright the body stands. body: half width, half height, half length. neck: length and direction. beak: length, half height, hook.
const sparrow={pitch:32,body:[17,17,31],neck:[12,62],head:13.5,beak:[9,3.6,.1],legs:17,leg:1.1,toes:9,tail:[42,5.5,9],wing:62,span:92,colors:{back:'#8a5f3d',belly:'#d6c8b4',head:'#7a4a2c',cheek:'#d6c8b4',wing:'#5e4330',tail:'#4f3a2c',beak:'#3a322b',legs:'#b07a62',eye:'#120d0a'}}
export const birdKinds={
 sparrow,
 parrot:{...sparrow,pitch:58,body:[15,16,33],neck:[13,72],head:14.5,beak:[13,6.2,1],legs:9,leg:1.7,toes:10,tail:[88,4.6,11],wing:74,span:120,colors:{back:'#c8241c',belly:'#c8241c',head:'#c8241c',cheek:'#f1ece2',wing:'#1f55b5',tail:'#c8241c',beak:'#e6dcc6',legs:'#4a4643',eye:'#141210'}},
 eagle:{...sparrow,pitch:52,body:[18,18,36],neck:[15,64],head:13,beak:[13,5.2,1],legs:15,leg:2.6,toes:14,tail:[42,10,12],wing:82,span:165,trousers:true,colors:{back:'#3f2b1d',belly:'#463122',head:'#f0ebe0',cheek:'#f0ebe0',wing:'#33231a',tail:'#efe9de',beak:'#e0a72e',legs:'#dba432',eye:'#d8b03a'}},
 owl:{...sparrow,pitch:80,body:[22,20,34],neck:[9,84],head:21,beak:[6,3.4,.9],legs:9,leg:2.4,toes:10,tail:[24,9,9],wing:62,span:135,trousers:true,face:'#e2d3b8',tufts:true,big:true,colors:{back:'#7d6040',belly:'#cbb592',head:'#86683f',cheek:'#e2d3b8',wing:'#5f4730',tail:'#6b5138',beak:'#2e2822',legs:'#cbb592',eye:'#d99a1e'}},
 duck:{...sparrow,pitch:8,body:[20,17,38],neck:[27,70],head:11.5,beak:[15,2.6,0],flat:true,legs:11,leg:1.6,toes:12,web:true,tail:[20,8,7],wing:58,span:125,colors:{back:'#8c8279',belly:'#cfc9c0',head:'#1f5a3c',cheek:'#1f5a3c',wing:'#7a7068',tail:'#e8e4dc',beak:'#d9a92e',legs:'#e0762a',eye:'#100c0a'}},
 chicken:{...sparrow,pitch:22,body:[20,20,33],neck:[25,70],head:9.5,beak:[7,3,.3],legs:24,leg:1.9,toes:13,tail:[36,8,11],lift:58,wing:46,span:80,comb:true,trousers:true,colors:{back:'#a8552a',belly:'#8a3f1e',head:'#c46a30',cheek:'#c9322a',wing:'#7d3a1c',tail:'#1f2a28',beak:'#d9b050',legs:'#d8b34a',eye:'#c0701c'}},
 penguin:{...sparrow,pitch:80,body:[17,17,38],neck:[13,82],head:11.5,beak:[13,2.6,.25],legs:3,leg:2.6,toes:12,web:true,tail:[13,5,7],wing:40,span:60,flipper:true,sleek:true,colors:{back:'#1c1f26',belly:'#f1efe8',head:'#16181d',cheek:'#f0b43a',wing:'#1c1f26',tail:'#1c1f26',beak:'#33302f',legs:'#2a2826',eye:'#0d0a08'}},
 flamingo:{...sparrow,pitch:14,body:[14,14,26],neck:[66,80],head:7.6,beak:[13,3.4,1],legs:88,leg:1.2,toes:11,web:true,tail:[16,6,7],wing:46,span:110,curve:true,colors:{back:'#ee8f8c',belly:'#f3a9a2',head:'#f2a29c',cheek:'#f2a29c',wing:'#e56a68',tail:'#ee8f8c',beak:'#22201f',legs:'#dd7a74',eye:'#e8c24a'}}
}
function sheet(){return {position:[],normal:[],uv:[],index:[]}}
// One feather: a ribbon along its middle line, folded a little like a roof, narrow at the root and round at the tip.
function vane(out,line,width,up,cell,{blunt=.5}={}){
 const n=line.length,first=out.position.length/3
 for(let i=0;i<n;i++){const t=i/(n-1),d=unit(sub(line[Math.min(n-1,i+1)],line[Math.max(0,i-1)])),side=unit(cross(d,up)),face=unit(cross(side,d)),w=width/2*Math.min(1,.34+t*2.4)*Math.sqrt(Math.max(.02,1-Math.max(0,(t-blunt)/(1-blunt))**2.4));for(const s of [-1,0,1]){out.position.push(...add(add(line[i],side,s*w),face,s?-w*.16:0));out.normal.push(...unit(add(face,side,s*.42)));out.uv.push((cell+.5+s*.47)/8,t)}}
 for(let i=0;i<n-1;i++)for(let k=0;k<2;k++){const a=first+i*3+k;out.index.push(a,a+1,a+3,a+1,a+4,a+3)}
}
export function makeBird(kernel,kind,{spread=0,seed=1,detail='standard',colors={}}={}){
 // In flight the body lies level.
 const usual=birdKinds[kind],k={...usual,pitch:usual.pitch*(1-.8*spread)},tint={...k.colors,...colors},random=dice(seed*131+7),fine={low:.45,standard:1,high:1.8}[detail],axis=[0,Math.sin(k.pitch*rad),Math.cos(k.pitch*rad)],up=[0,axis[2],-axis[1]],[bw,bh,bl]=k.body
 const at=(x,h,l)=>add(add([x,0,0],up,h),axis,l),parts=[],list=[],put=(id,mesh,look)=>{if(mesh.index.length)parts.push({id,mesh,look})}
 // The body, with its middle at the origin. It is moved onto its legs in the end.
 const neckFrom=at(0,bh*.25,bl*.62),bend=k.neck[1]*rad,along=[0,Math.sin(bend),Math.cos(bend)],skull=k.curve?add(neckFrom,[0,k.neck[0],10]):add(neckFrom,along,k.neck[0]),R=k.head
 list.push(ellipsoid([0,0,0],[bw,bh,bl],3,{turn:[-k.pitch,0,0]}),ellipsoid(at(0,-bh*.16,bl*.34),[bw*.9,bh*.92,bl*.56],6,{turn:[-k.pitch,0,0]}),ellipsoid(at(0,bh*.1,-bl*.78),[bw*.44,bh*.4,bl*.42],7,{turn:[-k.pitch,0,0]}))
 if(k.curve){const p=[neckFrom,add(neckFrom,[0,16,16]),add(neckFrom,[0,34,8]),add(neckFrom,[0,52,-1]),skull];for(let i=1;i<p.length;i++)list.push(capsule(p[i-1],p[i],i===1?6.4:4.4,4.2,3))}
 else list.push(capsule(neckFrom,skull,Math.min(bw,R*1.12),R*.86,8))
 list.push(ellipsoid(skull,[R*.92,R*.92,R],2.4));const face=k.curve?[0,-.42,.9]:[0,k.pitch>70?-.06:-.1,1],f=unit(face)
 if(k.trousers)for(const s of [1,-1])list.push(ellipsoid(add(at(s*bw*.42,-bh*.72,-bl*.12),[0,-3,0]),[bw*.34,bh*.56,bw*.4],5))
 const field=makeField(list,4),lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];for(const s of list)for(const p of s.kind===0?[s.c]:[s.a,s.b])for(let q=0;q<3;q++){const r=s.kind===0?Math.max(...s.r):Math.max(s.r1,s.r2);lo[q]=Math.min(lo[q],p[q]-r-3);hi[q]=Math.max(hi[q],p[q]+r+3)}
 const e=R*({low:.34,standard:.22,high:.15}[detail]),solid=meshField(kernel,field,lo,hi,e),raw=solid.getMesh(),v=[],faces=[];for(let i=0;i<raw.vertProperties.length;i+=raw.numProp)v.push([raw.vertProperties[i],raw.vertProperties[i+1],raw.vertProperties[i+2]]);for(let i=0;i<raw.triVerts.length;i+=3)faces.push([raw.triVerts[i],raw.triVerts[i+1],raw.triVerts[i+2]]);solid.delete();const skin=relaxOn(field,v,faces,e)
 // Which color a place has.
 const region=p=>{const toHead=size(sub(p,skull)),n=dot(p,up);if(toHead<R*1.28){const c=sub(p,skull);return Math.abs(c[0])>R*.42&&c[2]>-R*.35&&c[1]<R*.4||k.face&&c[2]>R*.35?'cheek':'head'}if(k.curve&&p[1]>neckFrom[1]+4)return 'head';if(kind==='duck'&&toHead<R*2.5)return 'head';return n<-bh*.18+3*Math.sin(p[2]*.3)?'belly':'back'}
 const under={};for(const t of faces){const m=t.reduce((s,i)=>add(s,skin[i],1/3),[0,0,0]),name=region(m),mesh=under[name]??=Object.assign(sheet(),{names:new Map()});for(const i of t){if(!mesh.names.has(i)){mesh.names.set(i,mesh.position.length/3);mesh.position.push(...skin[i]);mesh.normal.push(...field.slope(skin[i]));mesh.uv.push(skin[i][0]*.05,skin[i][2]*.05)}mesh.index.push(mesh.names.get(i))}}
 for(const [name,{names,...mesh}] of Object.entries(under)){void names;put('skin_'+name,mesh,{color:tint[name],rough:k.sleek?.42:.9,coat:k.sleek?.3:0})}
 // Small feathers cover the body and lie toward the tail.
 if(!k.sleek){
  const coats={},sums=[0];for(const [a,b,c] of faces)sums.push(sums.at(-1)+size(cross(sub(skin[b],skin[a]),sub(skin[c],skin[a]))));const total=sums.at(-1),count=Math.round(3400*fine)
  for(let i=0;i<count;i++){
   const x=random()*total;let a=0,b=faces.length-1;while(a<b){const m=(a+b)>>1;if(sums[m+1]<x)a=m+1;else b=m}
   const t=faces[a],u=Math.sqrt(random()),w=random();let p=[0,1,2].map(q=>skin[t[0]][q]*(1-u)+skin[t[1]][q]*u*(1-w)+skin[t[2]][q]*u*w);const n=field.slope(p),name=region(p),near=size(sub(p,skull)),beakSide=sub(p,skull);if(dot(unit(beakSide),f)>.9&&near<R*1.3)continue
   const headShare=clamp((near-R)/(R*1.6)),long=(R*.34+(bl*.3-R*.34)*headShare)*(.8+.4*random()),flow=near<R*1.3?unit(sub(beakSide,f.map(q=>q*R*1.3))):add(axis.map(q=>-q),[0,-.12,0]);let d=unit(add(flow,n,-dot(flow,n)));const line=[add(p,n,-.15)];for(let j=1;j<=3;j++){p=add(p,d,long/3);const far=field.distance(...p),out=field.slope(p);p=add(p,out,.35+.5*j/3-far);d=unit(add(d,out,-dot(d,out)));line.push(p)}
   vane(coats[name]??=sheet(),line,long*.62,n,Math.floor(random()*8))
  }
  for(const [name,mesh] of Object.entries(coats))put('down_'+name,mesh,{color:tint[name],rough:.85,feather:true,double:true})
 }
 // Wings
 const wing=sheet(),covert=sheet(),outside=(p,far)=>{for(let i=0;i<4;i++){const d=field.distance(...p);if(d>=far)break;p=add(p,field.slope(p),far-d)}return p}
 for(const s of [1,-1]){
  const root=at(s*bw*.86,bh*.42,bl*.5)
  if(k.flipper){const line=[];for(let i=0;i<=9;i++){const t=i/9;line.push(outside(add(root,add([s*(3+12*spread*t+4*t),0,0],axis,-k.wing*t)),2.2-t))}vane(wing,line,9.5,[s,0,.1],1,{blunt:.35});vane(wing,line.map(p=>add(p,[s*.5,0,0])),9.4,[-s,0,-.1],2,{blunt:.35});continue}
  if(spread<=.02){
   // Folded: long feathers from the wrist to the tail, shorter rows on top.
   const W=k.wing;for(const [row,count,long,wide,start,drop,far] of [[0,9,1,.115,.1,.5,.8],[1,8,.74,.12,.04,.42,1.5],[2,8,.5,.12,0,.32,2.1],[3,7,.3,.12,-.03,.22,2.6]])for(let i=0;i<count;i++){
    const q=i/(count-1),begin=add(add(root,axis,-W*(start+.06*q)),up,-bh*(1.02*q*drop*2-.32)),length=W*long*(1-.34*q*(row?1:.9)),line=[];for(let j=0;j<=7;j++){const t=j/7;line.push(outside(add(add(begin,axis,-length*t),up,bh*.55*t*q),far+.5*t+q*.15))}vane(row?covert:wing,line,W*wide*(row===3?1.2:1),[s,.25,0],(i*3+row)%8)
   }
  }else{
   const S=k.span/2,lift=.34*spread,elbow=add(root,[s*S*.26,S*.1*lift*2,S*.07]),wrist=add(elbow,[s*S*.3,S*.22*lift,S*.1]),hand=add(wrist,[s*S*.16,S*.1*lift,-S*.03]),bones=[root,elbow,wrist,hand],place=t=>{const x=t*3,i=Math.min(2,Math.floor(x));return mix(bones[i],bones[i+1],x-i)},back=unit(add([0,0,-1],[0,-.12,0]))
   for(const [row,count,long,wide,mesh,high] of [[0,17,1,.095,wing,0],[1,15,.56,.1,covert,.7],[2,14,.32,.095,covert,1.2]])for(let i=0;i<count;i++){
    const t=i/(count-1),out=clamp((t-.62)/.38),d=unit(add(back,[s,0,0],out*2.6+.06)),length=S*(.3+.12*t+.24*out)*long,line=[],p=add(place(Math.min(1,t)),[0,high-.4*t,0]);for(let j=0;j<=6;j++){const u=j/6;line.push(add(add(p,d,length*u),[0,1,0],length*(.1*out*u*u-.05*u)))}vane(mesh,line,S*wide*(1-.25*out),[0,1,0],(i*5+row)%8,{blunt:row?.4:.62})
   }
   // The arm itself, with small feathers over its front edge.
   for(let i=0;i<34*fine;i++){const t=i/(34*fine),p=add(place(t),[0,1.4+random(),1.6-3*random()]),line=[0,1,2,3].map(j=>add(add(p,back,S*.045*j),[0,-.35*j,0]));vane(covert,line,S*.075,[0,1,0],i%8)}
   const arm=makeField([capsule(root,elbow,4,2.8,1),capsule(elbow,wrist,2.8,1.8,1),capsule(wrist,hand,1.8,.8,1)],4);const a=[0,1,2].map(q=>Math.min(...bones.map(p=>p[q]))-6),b=[0,1,2].map(q=>Math.max(...bones.map(p=>p[q]))+6),m=meshField(kernel,arm,a,b,1.3),g=m.getMesh(),flesh=sheet();for(let i=0;i<g.vertProperties.length;i+=g.numProp){const p=[g.vertProperties[i],g.vertProperties[i+1],g.vertProperties[i+2]];flesh.position.push(...p);flesh.normal.push(...arm.slope(p));flesh.uv.push(0,0)}flesh.index=Array.from(g.triVerts);m.delete();put('arm_'+(s>0?'left':'right'),flesh,{color:tint.wing,rough:.9})
  }
 }
 put('wings',wing,{color:tint.wing,rough:k.sleek?.45:.7,feather:!k.sleek,double:true});put('coverts',covert,{color:kind==='parrot'?'#d8a51e':mixColor(tint.wing,tint.back,.55),rough:.75,feather:true,double:true})
 // Tail
 const [tl,tw,count]=k.tail,tail=sheet(),lift=(k.lift||0)*rad,end=at(0,bh*.12,-bl*.92);for(let i=0;i<count;i++){const q=count>1?i/(count-1)*2-1:0,open=(k.flat||kind==='eagle'?.42:.2)+.25*spread,d0=unit(add(add(axis.map(x=>-x),[1,0,0],q*open),up,Math.sin(lift)*1.6)),line=[];for(let j=0;j<=7;j++){const t=j/7;line.push(add(add(end,d0,tl*t*(1-.1*Math.abs(q))),[0,1,0],lift?-tl*.42*t*t:-tl*.03*t*t+(.5-Math.abs(q))*.8))}vane(tail,line,tw,up,i%8,{blunt:.7})}
 put('tail',tail,{color:tint.tail,rough:.75,feather:true,double:true})
 // Solid small parts from soft shapes.
 const hard=(id,shapes,look,cell)=>{const on=makeField(shapes,2),a=[Infinity,Infinity,Infinity],b=[-Infinity,-Infinity,-Infinity];for(const s of shapes)for(const p of s.kind===0?[s.c]:[s.a,s.b])for(let q=0;q<3;q++){const r=s.kind===0?s.r[q]:Math.max(s.r1,s.r2);a[q]=Math.min(a[q],p[q]-r-cell*2);b[q]=Math.max(b[q],p[q]+r+cell*2)}const m=meshField(kernel,on,a,b,cell),g=m.getMesh(),out=sheet();for(let i=0;i<g.vertProperties.length;i+=g.numProp){const p=[g.vertProperties[i],g.vertProperties[i+1],g.vertProperties[i+2]];out.position.push(...p);out.normal.push(...on.slope(p));out.uv.push(p[0]*.1,p[1]*.1)}out.index=Array.from(g.triVerts);m.delete();put(id,out,look)}
 const [bk,br,hook]=k.beak,root=add(skull,f,R*.72),tip=add(root,f,bk+R*.24),down=unit(add([0,-1,0],f,.25)),shapes=[]
 if(k.flat){shapes.push(capsule(add(root,[2.2,0,0]),add(tip,[2.6,-1.6,0]),br,br*.72,2),capsule(add(root,[-2.2,0,0]),add(tip,[-2.6,-1.6,0]),br,br*.72,2),capsule(root,add(tip,[0,-1.2,0]),br*1.1,br*.8,2))}
 else{const middle=mix(root,tip,.6);shapes.push(capsule(add(root,[0,br*.12,0]),middle,br,br*.66,1.2),capsule(middle,add(tip,down,bk*.42*hook),br*.66,br*.14,1.2),capsule(add(root,down,br*.55),add(mix(root,tip,hook>.5?.52:.82),down,br*(hook>.5?.95:.28)),br*.55,br*.2,.5))}
 hard('beak',shapes,{color:tint.beak,rough:.35,coat:.4},Math.max(.22,br*.16))
 const er=R*(k.big?.27:.16);for(const s of [1,-1]){let q=k.big?add(skull,[s*R*.4,R*.14,R*.8]):add(skull,[s*R*.82,R*.16,R*.34]);const n=field.slope(q);q=add(q,n,-(field.distance(...q)+er*.32));hard('eye_'+(s>0?'left':'right'),[ellipsoid(q,[er,er,er],.1)],{color:tint.eye,rough:.04,coat:1},er*.24);if(!/^#[0-2]/.test(tint.eye))hard('pupil_'+(s>0?'left':'right'),[ellipsoid(add(q,n,er*.5),[er*.62,er*.62,er*.62],.1)],{color:'#0b0908',rough:.04,coat:1},er*.16)}
 if(k.tufts){const ear=sheet();for(const s of [1,-1])for(let i=0;i<5;i++){const p=add(skull,[s*R*(.46+.05*i),R*.8,R*.12]),line=[0,1,2,3].map(j=>add(p,[s*j*1.1,j*R*.17,-j*.5]));vane(ear,line,R*.24,[0,.2,1],i)}put('tufts',ear,{color:tint.head,rough:.85,feather:true,double:true})}
 if(k.comb){const c=[];for(let i=0;i<5;i++)c.push(ellipsoid(add(skull,[0,R*(.86+.32*Math.sin((i+.7)/5*Math.PI)),R*(.75-.34*i)]),[1.1,R*.34,R*.22],1));for(const s of [1,-1])c.push(ellipsoid(add(skull,[s*2,-R*.95,R*.8]),[1.1,R*.42,R*.24],.8));hard('comb',c,{color:'#c2231d',rough:.55},.5)}
 // Legs reach down to the ground. The toes lie flat on it.
 // An upright body carries them near its lower end.
 const steep=Math.sin(k.pitch*rad),hip=at(0,-bh*(.62-.3*steep*steep),-bl*(.1+.7*steep**3)),ground=hip[1]-bh*.35-k.legs,legs=[],feet=[]
 for(const s of [1,-1]){
  const h=[s*bw*.4,hip[1]-bh*.1,hip[2]],knee=[s*bw*.42,ground+k.legs*.52+1,hip[2]-(k.legs>20?k.legs*.1:2.5)],foot=[s*bw*.44,ground+k.leg*1.1,hip[2]+2];legs.push(capsule(h,knee,k.leg*1.7,k.leg*1.15,1),capsule(knee,foot,k.leg*1.05,k.leg,1))
  const ends=[];for(const a of [-32,0,32,180]){const l=k.toes*(a===180?.5:a?.92:1),d=[Math.sin((a+s*6)*rad),0,Math.cos((a+s*6)*rad)],t=add(foot,d,l);t[1]=ground+k.leg*.55;legs.push(capsule(foot,t,k.leg*.9,k.leg*.55,.8));if(a!==180){ends.push(t);feet.push(capsule(add(t,d,-.4),add(add(t,d,k.leg*1.3),[0,-k.leg*.3,0]),k.leg*.5,k.leg*.12,.2))}}
  if(k.web){const w=sheet();w.position.push(...foot,...ends[0],...ends[1],...ends[2]);for(let i=0;i<4;i++)w.normal.push(0,1,0);w.uv.push(0,0,1,0,1,1,0,1);w.index.push(0,1,2,0,2,3);put('web_'+(s>0?'left':'right'),w,{color:tint.legs,rough:.6,double:true})}
 }
 hard('legs',legs,{color:tint.legs,rough:.6},Math.max(.3,k.leg*.34));hard('claws',feet,{color:'#26211d',rough:.35},Math.max(.16,k.leg*.17))
 return {parts,ground,axis}
}
const mixColor=(a,b,t)=>'#'+[1,3,5].map(i=>Math.round(parseInt(a.slice(i,i+2),16)*(1-t)+parseInt(b.slice(i,i+2),16)*t).toString(16).padStart(2,'0')).join('')

// --- Fish ----------------------------------------------------------------------------------
// profile: half height along the body from the nose to the root of the tail. wide: half width as a share of it.
const trout={high:[1.5,7,11,12.5,11.5,8.5,5,3.6],wide:.56,tail:[17,19,.45],back:[[46,62,12]],belly:[[60,70,9]],breast:13,colors:{body:'#7d8a6a',belly:'#e8e0cc',fin:'#6f7a5c',eye:'#d8c27a'},scales:true}
export const fishKinds={
 trout,
 goldfish:{high:[2,11,18,20.5,18,12,7,5],wide:.72,tail:[38,36,.7],back:[[30,68,17]],belly:[[66,76,13]],breast:16,colors:{body:'#e8761e',belly:'#f6c67a',fin:'#ee8a35',eye:'#e8d9a0'},scales:true},
 shark:{high:[2,7,11,12.6,11,7.5,4.2,2.6],wide:.86,tail:[24,30,.6],heavy:true,back:[[42,55,17],[80,85,4]],belly:[[78,83,4]],breast:25,gills:5,under:true,colors:{body:'#66727c',belly:'#e6e8e6',fin:'#5c6871',eye:'#0e0d0c'},scales:false},
 clownfish:{high:[2.4,12,18,19.5,18,14,9,7.4],wide:.52,tail:[20,20,.12],back:[[26,80,11]],belly:[[56,80,11]],breast:17,bands:'#f4f1ea',colors:{body:'#e85f17',belly:'#f07a2a',fin:'#e85f17',eye:'#1a1310'},scales:true},
 tuna:{high:[1.6,9,15,17,15,10,4,1.8],wide:.7,tail:[16,34,.86],heavy:true,back:[[34,46,13],[56,62,17]],belly:[[58,64,16]],breast:21,colors:{body:'#22405e',belly:'#d5dadd',fin:'#2b4660',eye:'#cfd0c0'},scales:false},
 angelfish:{high:[2,18,31,36,33,24,12,7],wide:.24,tail:[28,30,.35],back:[[36,74,34]],belly:[[44,74,34]],breast:14,bands:'#1c1c20',colors:{body:'#d9d6c8',belly:'#ece8da',fin:'#cfc9b4',eye:'#c23a22'},scales:true}
}
export function makeFish(kind,{colors={},bend=.12,detail='standard'}={}){
 const k=fishKinds[kind],tint={...k.colors,...colors},parts=[],n=k.high.length,z=i=>50-i/(n-1)*86,sway=l=>bend*22*Math.sin((50-l)/100*Math.PI*1.35)*((50-l)/100),rows=k.high.map((h,i)=>[z(i),h]).reverse()
 const {mesh}=makeHull({top:rows.map(([l,h])=>[l,h*1.02]),bottom:rows.map(([l,h])=>[l,-h*.98]),width:rows.map(([l,h])=>[l,Math.max(1.2,h*2*k.wide)]),square:[[0,.12]],belly:[[0,.46]],ends:[2,3]},{steps:{low:48,standard:96,high:160}[detail],around:{low:8,standard:14,high:20}[detail]})
 const height=l=>{const x=(50-l)/86*(n-1),i=Math.max(0,Math.min(n-2,Math.floor(x)));return k.high[i]+(k.high[i+1]-k.high[i])*clamp(x-i)},move=p=>[p[0]+sway(p[2]),p[1],p[2]]
 for(let i=0;i<mesh.position.length;i+=3){const p=move(mesh.position.slice(i,i+3));for(let q=0;q<3;q++)mesh.position[i+q]=p[q];mesh.uv[i/3*2]=(p[1]+40)/14;mesh.uv[i/3*2+1]=(p[2]+60)/14}
 parts.push({id:'body',mesh,look:{color:tint.body,belly:tint.belly,bands:k.bands,rough:.3,coat:.7,scales:k.scales,half:Math.max(...k.high)}})
 const fins=sheet(),fan=(points,cell)=>{const rows=points.length,cols=points[0].length,first=fins.position.length/3;for(let i=0;i<rows;i++)for(let j=0;j<cols;j++){const p=points[i][j],a=sub(points[Math.min(rows-1,i+1)][j],points[Math.max(0,i-1)][j]),b=sub(points[i][Math.min(cols-1,j+1)],points[i][Math.max(0,j-1)]);fins.position.push(...p);fins.normal.push(...unit(cross(a,b)));fins.uv.push(j/(cols-1)*(k.heavy?1:3)+cell*.1,i/(rows-1))}for(let i=0;i<rows-1;i++)for(let j=0;j<cols-1;j++){const a=first+i*cols+j;fins.index.push(a,a+1,a+cols,a+1,a+cols+1,a+cols)}}
 const soft=k.heavy?0:1,flow=(u,t)=>soft*1.2*Math.sin(u*9+t*2)*t
 // Fins along the back and the belly, leaning toward the tail.
 for(const [list,s] of [[k.back,1],[k.belly,-1]])for(const [from,to,tall] of list){const grid=[];for(let i=0;i<=6;i++){const t=i/6,row=[];for(let j=0;j<=18;j++){const u=j/18,l=50-(from+(to-from)*u),h=height(l)*.94,shape=Math.sin(Math.PI*Math.min(1,.16+u*(k.heavy?1:.8)))**.7*(k.heavy?1-u*.75:1),q=[flow(u,t),s*(h+tall*shape*t),l-tall*(k.heavy?.95:.5)*t];row.push(move(q))}grid.push(row)}fan(grid,1)}
 // Tail
 {const [long,tall,fork]=k.tail,grid=[];for(let i=0;i<=8;i++){const t=i/8,row=[];for(let j=0;j<=24;j++){const v=j/24*2-1,reach=1-fork*(1-Math.abs(v)**1.3),l=-35-long*t*reach,h=(3+(tall-3)*t**.8)*v;row.push(move([soft*1.4*Math.sin(v*6+t*3)*t,h,l]))}grid.push(row)}fan(grid,2)}
 // Breast and belly fins on both sides
 for(const s of [1,-1])for(const [l0,h0,long,wide,down] of [[24,-.22,k.breast,k.breast*.5,.35],[8,-.86,k.breast*.62,k.breast*.32,.9]]){if(k.heavy&&down>.5)continue;const base=[s*height(l0)*k.wide*(down>.5?.35:.9),height(l0)*h0,l0],d=unit([s*(k.heavy?1.25:.75),-down,-.95]),w=unit([0,.35,.9]),grid=[];for(let i=0;i<=6;i++){const t=i/6,row=[];for(let j=0;j<=10;j++){const v=j/10-.5;row.push(move(add(add(base,d,long*t*(1-(k.heavy?.55:.3)*(v<0?-v*2:0))),w,wide*v*(.4+.9*Math.sin(Math.PI*Math.min(.92,.2+t*.72))))))}grid.push(row)}fan(grid,3)}
 parts.push({id:'fins',mesh:fins,look:{color:tint.fin,rough:.45,coat:.4,fin:!k.heavy,double:true}})
 const er=Math.max(1.5,k.high[1]*.2),ball=(c,r)=>{const m=sheet();for(let j=0;j<=12;j++)for(let i=0;i<=20;i++){const a=j/12*Math.PI,b=i/20*2*Math.PI,d=[Math.sin(a)*Math.cos(b),Math.cos(a),Math.sin(a)*Math.sin(b)];m.position.push(...add(c,d,r));m.normal.push(...d);m.uv.push(i/20,j/12)}for(let j=0;j<12;j++)for(let i=0;i<20;i++){const a=j*21+i,b=a+21;if(j)m.index.push(a,a+1,b);if(j<11)m.index.push(a+1,b+1,b)}return m}
 for(const s of [1,-1]){const l=38,h=height(l),c=move([s*(h*k.wide*.9-er*.35),h*.22,l]);parts.push({id:'eye_'+(s>0?'left':'right'),mesh:ball(c,er),look:{color:tint.eye,rough:.04,coat:1}},{id:'pupil_'+(s>0?'left':'right'),mesh:ball(add(c,[s*er*.5,0,er*.08]),er*.62),look:{color:'#0a0908',rough:.04,coat:1}})}
 return {parts,length:100}
}
