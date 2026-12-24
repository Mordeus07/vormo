// Reptiles, dinosaurs and frogs. A row of ovals along the back gives the body, further rows the head and the lower jaw, and
// chains of joints the limbs. All lengths are shares of the whole animal, which is 100 long from the nose to the tip of the tail.
import {capsule,ellipsoid} from './field.js'
import {makeSkinner} from './skinner.js'
import {fillPicture,fillRelief,paintEye} from './paint.js'
import {eyeball} from './person.js'
import {noise} from '../pixels.js'

const add=(a,b,k=1)=>a.map((x,i)=>x+k*b[i]),sub=(a,b)=>a.map((x,i)=>x-b[i]),dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],unit=a=>{const l=Math.hypot(...a)||1;return a.map(x=>x/l)},cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],mix=(a,b,t)=>a.map((x,i)=>x+(b[i]-x)*t),lerp=(a,b,t)=>a+(b-a)*t,clamp=(x,a=0,b=1)=>x<a?a:x>b?b:x,ease=(a,b,x)=>{const t=clamp((x-a)/(b-a));return t*t*(3-2*t)}
const sides=[['left',1],['right',-1]],linear=hex=>[1,3,5].map(i=>(parseInt(hex.slice(i,i+2),16)/255)**2.2)
const random=(i,j=0,k=0)=>{let h=Math.imul(i+91,374761393)^Math.imul(j+57,668265263)^Math.imul(k+33,1440662683);h=Math.imul(h^h>>>13,1274126177);return ((h^h>>>16)>>>0)/4294967296}

// A row is [z, y, half width, half height] with an optional place to the side, from front to back.
const snake=()=>{const out=[];let x=0,z=50;const n=72;for(let i=0;i<=n;i++){const s=i/n*100,turn=1.25*ease(0,14,s)*Math.sin((s-7)*2*Math.PI/31),r=(.82+.95*ease(5,38,s))*(1-.86*ease(58,100,s)**1.25);out.push([z,r*.92+.02+1.6*ease(9,0,s),r,r*.94,x]);x+=Math.sin(turn)*100/n;z-=Math.cos(turn)*100/n}return out}
const crocodile={
 body:[[35,6.9,3.5,2.6],[30,6.5,4.1,3.5],[24,6.4,5,4.2],[16,6.5,6.3,4.6],[6,6.5,6.9,4.7],[-4,6.4,6,4.4],[-10,6.1,4.7,3.9],[-18,5.3,3.4,3.5,.6],[-28,4.1,2.2,2.9,2.6],[-38,2.8,1.3,2.2,6],[-46,1.8,.7,1.4,10],[-50,1.3,.3,.7,12.4]],
 head:[[50,6.2,1.4,.8],[48.6,6.5,1.75,1.15],[46,6.35,1.45,.95],[43,6.6,1.85,1.1],[40,7,2.55,1.4],[37.5,7.4,3.35,1.75],[35,7.3,3.8,2.1],[32,7,3.6,2.6]],
 jaw:[[49.4,5.2,1.15,.55],[46,5.05,1.35,.62],[42,4.95,2,.8],[38,4.85,3,1.1],[34,5,3.4,1.6]],
 front:[[5.2,5.6,21],[9.3,4.7,18.4],[10,1.7,22],[10.5,.7,24]],hind:[[4.8,5.8,-6],[10.2,5.2,-2.4],[11,2,-7],[12,.75,-4.6]],thick:[2,1.35,.9],stout:[2.7,1.75,1.1],toes:{count:5,length:3,wide:.36,spread:62,claw:.9},
 eye:[2.05,9.15,35.4],ball:.62,brow:1.05,pupil:'slit',iris:'#a8913a',teeth:{upper:26,lower:18,size:.62},shields:true,scale:1.05,keel:.5,
 color:'#5d5a3e',under:'#c4b78e',mark:'#2f2e20',bands:.55,usual:3.5}
export const reptileKinds={
 crocodile,
 lizard:{
  body:[[39,5.2,2.2,2.2],[34,4.7,3,2.8],[26,4.5,3.9,3.2],[16,4.4,4.1,3.2],[8,4.3,3.3,2.8],[3,4.1,2.5,2.4],[-5,3.4,1.9,2,-.6],[-14,2.6,1.4,1.5,-2.8],[-24,1.9,1,1.05,-5],[-34,1.3,.7,.75,-4.4],[-43,.9,.45,.5,-1.2],[-50,.7,.2,.2,3]],
  head:[[50,4.7,1.1,.85],[48,5.1,1.95,1.45],[45,5.7,2.7,2.1],[42,5.8,2.95,2.3],[39,5.4,2.5,2.2]],jaw:[[49.5,3.9,1,.5],[46,3.8,2.05,.8],[42,3.9,2.6,1.15],[39.5,4.2,2.2,1.4]],
  front:[[2.6,4.7,33],[7,5,30.8],[7.8,1.7,35],[8.4,.55,37]],hind:[[2.4,4.3,6],[8.2,4.8,10],[8.8,1.5,4],[10,.55,6.4]],thick:[1.3,.95,.6],stout:[1.7,1.2,.7],toes:{count:5,length:3.4,wide:.24,spread:80,claw:.55},
  eye:[2.45,6.5,45.2],ball:.8,brow:1.05,pupil:'round',iris:'#c98a2a',crest:{from:40,to:-20,height:1.5,step:1.25},scale:.62,keel:.2,color:'#6f9440',under:'#c9cf97',mark:'#38521f',bands:.6,usual:.9},
 snake:{
  body:snake(),head:[[50.6,2.35,.5,.4],[49.7,2.45,.95,.62],[48.2,2.55,1.3,.78],[46.8,2.55,1.35,.8],[45.6,2.4,1.02,.78]],jaw:[[50.2,1.85,.5,.24],[48.6,1.8,1.05,.36],[46.4,1.85,1.1,.42]],
  eye:[1.02,2.85,48.9],ball:.24,brow:.1,pupil:'slit',iris:'#c09a30',scale:.42,keel:.12,color:'#8a7348',under:'#d9cba2',mark:'#33271a',saddles:true,tongue:true,usual:2.4},
 turtle:{
  body:[[27,21,8,8],[14,20,17,9],[0,20,21,9],[-20,19,17,8.5],[-34,16,8,6.5],[-42,12.6,3,3.2],[-49,9.4,.9,1]],
  head:[[50,29.4,2.3,2],[46.5,31,4.9,4.4],[41,31,6.5,5.9],[35,28,5.8,5.8],[27,22,6.6,6.6]],jaw:[[49,26.6,2.3,1],[43,26.6,4.7,2],[37,26.6,4.8,2.8]],
  front:[[17,17.5,21],[25.5,13,25],[27,5.4,25.4],[27.4,3,27]],hind:[[16,16.5,-24],[24.5,12,-22.6],[26,5.4,-25.6],[26.4,3,-24]],thick:[7.6,6.6,6.2],stout:[8.2,7.2,6.4],toes:{count:5,length:4,wide:1.5,spread:62,claw:2.6,short:true},
  eye:[5.3,32.6,43.4],ball:1.55,brow:2.3,pupil:'round',iris:'#33200f',shell:{at:[0,21.5,-3],r:[31,27,38]},scale:2.5,keel:.05,color:'#776b4c',under:'#a3946c',mark:'#4b422d',bands:0,usual:.45,coarse:2.6},
 frog:{
  body:[[36,31,17.5,11.5],[24,33,22,15],[10,31,25,17.5],[-6,26,24.5,17],[-22,19,18.5,13],[-36,12.5,10,8],[-42,10,4.6,4.4]],
  head:[[50,28.8,6,3.4],[46,30.8,12.2,6],[38,33.4,17.5,9],[30,34,20,12]],jaw:[[49.6,25.4,6.6,2.6],[45,24.9,12.6,3.6],[38,24.6,17.6,4.6],[30,24.6,20.4,6]],
  front:[[17,24,20],[26.5,16.5,15],[24,5.5,24],[25,2.6,29]],hind:[[13,17,-28],[36,19,4],[27,6.4,-29],[36,2.6,-9]],thick:[6.4,4.8,3.4],stout:[9.4,6.8,3.6],toes:{count:4,length:13,wide:1.15,spread:74,claw:0,pads:1.7},
  eye:[13.2,42.4,35],ball:5.4,brow:6.6,pupil:'goat',iris:'#c8962e',scale:0,color:'#5f8f35',under:'#dfe0b8',mark:'#2f4a1c',bands:0,spots:true,wet:true,usual:.08,coarse:2.2},
 trex:{
  body:[[35.5,36,2.9,3.7],[31,34.4,3.3,4.3],[27,31.8,4,5.3],[22,29.2,5.2,6.6],[14,27.8,6.2,7.6],[6,27.6,6,7.2],[-1,27.8,5.2,6.4],[-8,27.4,3.9,4.9],[-18,26.8,2.7,3.4,.5],[-32,26.3,1.6,2,2.4],[-44,27.2,.8,1,5],[-50,28,.35,.4,6.8]],
  head:[[50,34.9,1.4,1.3],[48.5,35.5,2,2.1],[45,36.2,2.2,2.6],[41.6,37.1,2.45,3],[38.4,37.6,3.5,3.4],[36.4,37.5,3.7,3.5],[34,36.6,3.3,3.7]],jaw:[[48.8,31.8,1.25,.8],[45,31.7,1.7,1.05],[40,32.3,2.35,1.6],[36,33.8,2.9,2.3]],
  front:[[4.5,25.6,23.6],[5.4,22.3,21.2],[5.1,21.5,24.4],[5,21.2,25.6]],hind:[[4.2,27,3],[6,18.4,9.6],[5.5,9.4,1.4],[5.8,1.5,4.6]],thick:[1.5,.95,.65],stout:[5,3.1,1.6],toes:{count:3,length:5.6,wide:1.05,spread:58,claw:2.1},fingers:{count:2,length:1.6,wide:.34,spread:36,claw:.95},thigh:[3.3,7.6,5.6],
  eye:[2.75,39,38.6],ball:.56,brow:1.05,pupil:'round',iris:'#c98d22',teeth:{upper:22,lower:18,size:.8},scale:.72,keel:.05,folds:.5,color:'#6a5a42',under:'#b3a17e',mark:'#372e22',bands:.6,usual:12},
 longneck:{
  body:[[43,39.6,1.15,1.3],[40,36.4,1.3,1.5],[36,31,1.6,1.9],[31,24.9,2.2,2.7],[26,20.4,3.3,4],[20,18.2,5,5.8],[12,17.3,6.4,7],[3,17,6.4,6.7],[-4,16.8,4.9,5.6],[-11,15.6,3,3.8],[-22,12.4,1.7,2,.8],[-36,8.4,.8,.9,4],[-46,6.4,.4,.4,8],[-50,6,.2,.2,10]],
  head:[[48.6,38.7,.9,.65],[46.6,39.5,1.12,1],[44.4,40.2,1.35,1.3],[42.6,39.8,1.2,1.3]],jaw:[[48.1,37.75,.75,.35],[45.4,38.2,1.05,.6],[43.2,38.9,1.1,.85]],
  front:[[4.4,15.6,18],[5.1,9,17],[5.1,3.6,17.8],[5.1,1.2,18.3]],hind:[[4.2,16.2,-1],[5.1,9.2,1.2],[5.1,3.4,-.8],[5.1,1.2,0]],thick:[2.9,2.15,1.8],stout:[3.5,2.4,1.9],toes:{count:5,length:.9,wide:.62,spread:80,claw:.7,short:true},
  eye:[1.22,40.7,45.2],ball:.24,brow:.4,pupil:'round',iris:'#2c1c10',scale:.5,keel:0,folds:.9,color:'#7a7468',under:'#a49a86',mark:'#4b463c',bands:.25,usual:22},
 triceratops:{
  body:[[32,22,6,7],[25,21.6,8,9],[14,21.8,10.5,11.2],[2,22,11.2,11.8],[-8,21.4,9,10],[-16,19.5,6,7],[-28,15.5,3.4,4,.8],[-40,11.4,1.6,1.8,3.4],[-50,8.8,.5,.5,6.4]],
  head:[[50,15.4,1.1,1.9],[47.6,17.3,2.4,3],[43,19.5,3.5,4.2],[37,21,5.2,5.2],[32,21.6,5.9,5.9]],jaw:[[47.6,12.7,1.2,1.2],[42,13.8,2.6,1.7],[35,16,3.8,2.7]],
  front:[[7.6,17,22],[9.6,10,20],[9.2,4.4,21.6],[9.2,1.4,22.4]],hind:[[7.4,19,-4],[9.6,11.6,1],[9.2,4.8,-3.4],[9.2,1.4,-1.8]],thick:[3.9,2.9,2.4],stout:[5.2,3.5,2.6],toes:{count:4,length:1.7,wide:.95,spread:76,claw:1.1,short:true},
  eye:[4.9,22.4,40],ball:.62,brow:1.15,pupil:'round',iris:'#7a4a1c',frill:true,horns:[[[2.9,24.4,37.4],[4.4,30.5,43.4],[4.9,33.6,50.4],1.55],[[0,21.4,46.4],[0,24.4,47.6],[0,26.4,48.6],1.15]],scale:.95,keel:0,folds:.8,color:'#7b6a4c',under:'#b09d78',mark:'#4a3b29',bands:.4,usual:8},
 stegosaurus:{
  body:[[44,9.4,1.6,1.8],[38,10.8,2.5,2.9],[30,14.6,4.3,5.1],[20,19.5,6.5,8],[8,23.4,8,10.3],[-4,24,7.4,9.5],[-13,21,5,6.8],[-25,17,2.8,3.8,.5],[-38,15,1.5,1.9,2.2],[-50,15.6,.5,.5,4.8]],
  head:[[50,8.2,.95,.85],[47.4,9,1.4,1.35],[44.4,9.7,1.75,1.75],[42,9.9,1.8,2]],jaw:[[49.4,7.1,.8,.4],[46,7.5,1.25,.65],[43,8.2,1.5,1]],
  front:[[5,15,22.6],[6.7,8.6,20.4],[6.2,3.6,22.2],[6.2,1.1,22.9]],hind:[[5.8,20,-3],[7.4,12,.8],[6.8,4.4,-3.2],[6.8,1.1,-1.8]],thick:[2.5,1.8,1.5],stout:[4.6,2.8,1.9],toes:{count:3,length:1.3,wide:.75,spread:62,claw:.8,short:true},
  eye:[1.6,10.4,45.4],ball:.34,brow:.55,pupil:'round',iris:'#8a5a20',plates:true,spikes:true,scale:.75,keel:0,folds:.6,color:'#6d7148',under:'#a9a47c',mark:'#3f4229',bands:.5,usual:8}
}
export const reptileOptions=['color','under','mark','eye']
// Fine rows between the given ones, on a smooth curve.
function curve(rows,step){
 const p=rows.map(([z,y,a,b,x=0])=>[x,y,z,a,b]),out=[],at=i=>p[clamp(i,0,p.length-1)]
 for(let i=0;i<p.length-1;i++){
  const [a,b,c,d]=[at(i-1),at(i),at(i+1),at(i+2)],n=Math.max(1,Math.round(Math.hypot(...sub(c,b).slice(0,3))/step))
  for(let k=0;k<n;k++){const t=k/n;out.push(b.map((_,q)=>{const v=.5*(2*b[q]+(c[q]-a[q])*t+(2*a[q]-5*b[q]+4*c[q]-d[q])*t*t+(3*b[q]-a[q]-3*c[q]+d[q])*t**3);return q>2?Math.max(.12,v):v}))}
 }
 out.push(p.at(-1));return out
}
// One piece of a body between two ovals, as a soft shape: the oval changes evenly from one end to the other.
function piece(a,b,k,bone){
 const from=a.slice(0,3),way=sub(b,a).slice(0,3),l=Math.hypot(...way)||1,t=way.map(x=>x/l),side=unit(cross([0,1,0],t)),up=cross(t,side),reach=l/2+Math.max(a[3],a[4],b[3],b[4])
 const at=(x,y,z)=>{
  const px=x-from[0],py=y-from[1],pz=z-from[2],h=px*t[0]+py*t[1]+pz*t[2],s=h<0?0:h>l?1:h/l,over=h<0?h:h>l?h-l:0,rx=a[3]+(b[3]-a[3])*s,ry=a[4]+(b[4]-a[4])*s,rz=rx<ry?rx:ry
  const u=px*side[0]+py*side[1]+pz*side[2],v=px*up[0]+py*up[1]+pz*up[2],near=Math.sqrt(u*u/(rx*rx)+v*v/(ry*ry)+over*over/(rz*rz)),slope=Math.sqrt(u*u/rx**4+v*v/ry**4+over*over/rz**4)
  return slope<1e-9?-rz:near*(near-1)/slope
 }
 return {kind:2,at,center:from.map((x,i)=>x+way[i]/2),reach,k,bone,c:from.map((x,i)=>x+way[i]/2),r:[reach,reach,reach]}
}
const along=(rows,z)=>{let best=0,least=Infinity;rows.forEach((r,i)=>{const d=Math.abs(r[2]-z);if(d<least){least=d;best=i}});return best}
export function makeReptile(kernel,kind,given={},detail='standard',memory){
 const k={...reptileKinds[kind],...given},scale=given.length/100,toWorld=q=>q.map(x=>x*scale),coarse=k.coarse||1,edge={low:.95,standard:.56,high:.4}[detail]*coarse*(kind==='snake'?.55:1),step=1.6*coarse
 const back=curve(k.body,kind==='snake'?.9:step),head=curve(k.head,step*.7),jaw=curve(k.jaw,step*.7),limbs=[],slither=kind==='snake',two=kind==='trex',legged=Boolean(k.front)
 // --- Joints. They have the names of the other animals, so that the same clips and poses work.
 const joints=[],joint=(id,parent,point,more)=>joints.push({id,parent,point,axis:[0,1,0],limits:[0,120],kind:'ball',...more}),hinge=(axis,low,high)=>({kind:undefined,axis,limits:[low,high]}),spot=share=>back[Math.round(share*(back.length-1))].slice(0,3)
 const hipAt=legged?along(back,k.hind[0][2]):Math.round(back.length*.45),chestAt=legged?along(back,k.front[0][2]):Math.round(back.length*.12),midAt=Math.round((hipAt+chestAt)/2),neckAt=Math.round(chestAt*.45),point=i=>back[i].slice(0,3),tailAt=[0,1,2,3].map(i=>Math.min(back.length-2,Math.round(lerp(hipAt+2,back.length-1,i/4))))
 joint('root',null,[0,0,0],{kind:'free'});joint('pelvis','root',point(hipAt));joint('spine','pelvis',point(midAt));joint('chest','spine',point(chestAt));joint('neck','chest',point(neckAt));joint('head','neck',head.at(-1).slice(0,3),{tip:head[0].slice(0,3)});joint('jaw','head',jaw.at(-1).slice(0,3),{...hinge([1,0,0],0,35),tip:jaw[0].slice(0,3)})
 tailAt.forEach((at,i)=>joint('tail'+(i+1),i?'tail'+i:'pelvis',point(at),i===3?{tip:back.at(-1).slice(0,3)}:{}))
 const shapes=[],row=(rows,soft,bone)=>{for(let i=0;i<rows.length-1;i++)shapes.push(piece(rows[i],rows[i+1],soft,typeof bone==='function'?bone(i):bone))},boneAt=i=>i>=tailAt[3]?'tail4':i>=tailAt[2]?'tail3':i>=tailAt[1]?'tail2':i>=tailAt[0]?'tail1':i>=(hipAt+midAt)/2?'pelvis':i>=(midAt+chestAt)/2?'spine':i>=neckAt?'chest':'neck'
 row(back,.35*coarse,boneAt);row(head,.5*coarse,'head')
 // The elbow of a sprawling leg bends in the plane of its own three points. `usual` serves where the leg is straight.
 const knee=(a,b,c,usual)=>{const u=unit(sub(b,a)),v=unit(sub(c,b)),n=cross(u,v),l=Math.hypot(...n),bent=Math.atan2(l,dot(u,v))*180/Math.PI;return bent<4?hinge(usual,-4,110):hinge(n.map(x=>x/l),-bent+1,Math.max(20,150-bent))}
 const claws=[],turnBy=(d,a)=>[d[0]*Math.cos(a)+d[2]*Math.sin(a),0,d[2]*Math.cos(a)-d[0]*Math.sin(a)]
 if(legged)for(const [name,s] of sides)for(const [which,line,thick,names] of [['front',k.front,k.thick,['shoulder_','elbow_','wrist_','toes_']],['hind',k.hind,k.stout,['hip_','knee_','ankle_','pawtoe_']]]){
  const [A,B,C,D]=line.map(([x,y,z])=>[s*x,y,z]),[a,b,c]=thick,bone=i=>names[i]+name,air=two&&which==='front',feet=air?k.fingers:k.toes,soft=Math.max(.5,a*.5)
  joint(bone(0),which==='front'?'chest':'pelvis',A);joint(bone(1),bone(0),B,knee(A,B,C,which==='front'?[-1,0,0]:[1,0,0]));joint(bone(2),bone(1),C)
  shapes.push(capsule(A,B,a,(a+b)/2,soft*1.4,{bone:bone(0)}),capsule(B,C,b,c,soft*.7,{bone:bone(1)}),capsule(C,D,c,c*.95,soft*.4,{bone:bone(2)}));if(k.thigh&&which==='hind')shapes.push(ellipsoid(add(mix(A,B,.42),[0,0,-1]),k.thigh,2.4,{bone:bone(0),turn:[-38,0,0]}))
  limbs.push({name:which+s,line:[A,B,C,D],r:[a,b,c,c],bone:bone(2)})
  // Toes fan out from the foot, and each ends in a claw.
  const ahead=unit([air?0:s*.28*(kind==='trex'||feet.short?.4:1),0,1]),tips=[]
  for(let i=0;i<feet.count;i++){
   const t=feet.count>1?i/(feet.count-1)-.5:0,d=turnBy(ahead,s*t*feet.spread*Math.PI/180),l=feet.length*(1-.5*t*t),r=feet.wide,root=add(D,d,feet.short?c*.55:c*.25),low=air?[0,-.55,0]:[0,0,0]
   const from=[root[0],air?root[1]:Math.max(r*1.15,D[1]*.8),root[2]],knuckle=add(add(from,d,l*.5),air?[0,-.2,0]:[0,feet.short?-.1*r:r*.5,0]),tip=[knuckle[0]+d[0]*l*.5,air?knuckle[1]-l*.4:r*.9,knuckle[2]+d[2]*l*.5];tips.push(tip)
   shapes.push(capsule(from,knuckle,r*1.2,r*1.1,r*.8,{bone:bone(3)}),capsule(knuckle,tip,r*1.1,r*(feet.pads||.85),r*.5,{bone:bone(3)}));if(feet.pads)shapes.push(ellipsoid(add(tip,[0,-r*.2,0]),[r*1.6,r*.75,r*1.6],r*.4,{bone:bone(3)}))
   if(feet.claw)claws.push([bone(3),add(tip,d,-r*.2),add(add(tip,d,feet.claw*.6),[0,air?-feet.claw*.45:r*.12,0]),add(add(tip,d,feet.claw*1.05),[0,air?-feet.claw:-r*.7,0]),r*.72])
  }
  joint(bone(3),bone(2),D,{...hinge([-1,0,0],-40,70),tip:tips[Math.floor(tips.length/2)]})
 }
 // --- Things that stand up from the skin
 for(const s of [1,-1]){const e=[s*k.eye[0],k.eye[1],k.eye[2]];shapes.push(ellipsoid(add(e,[-s*k.brow*.35,-k.brow*.1,-k.brow*.1]),[k.brow*.95,k.brow*.9,k.brow*1.35],k.brow*.6,{bone:'head'}))}
 const topAt=(i,x)=>{const [cx,cy,cz,rx,ry]=back[i],q=clamp(x/rx,-.98,.98);return [cx+x,cy+ry*Math.sqrt(1-q*q),cz]}
 if(k.shields){
  // Bony shields lie in rows along the back, and run into the high crest of the tail.
  let far=0;for(let i=2;i<back.length-1;i++){far+=Math.hypot(...sub(back[i],back[i-1]).slice(0,3));if(far<1.75)continue;far=0;const [,,cz,rx]=back[i],tail=ease(-6,-26,cz),rows=tail>.95?[0]:tail>.35?[.55]:[.13,.38,.63]
   for(const share of rows)for(const s of share?[1,-1]:[1]){const p=topAt(i,s*share*rx*(1-.55*tail)),h=lerp(.42,1.15,tail)*(1-.35*share);shapes.push(ellipsoid(add(p,[0,h*.12-.12,0]),[lerp(.62,.2,tail),h,.86],.22,{bone:boneAt(i),turn:[-14,0,-s*share*34*(1-tail)]}))}}
  for(const s of [1,-1])shapes.push(ellipsoid([s*.55,7.55,48.9],[.42,.34,.55],.3,{bone:'head'}),ellipsoid([s*2.2,8.5,33.4],[.7,.6,1.6],.6,{bone:'head'}))
 }
 if(k.frill){
  const c=[0,28.6,28.6];shapes.push(ellipsoid(c,[12.4,11.2,1.5],1.8,{bone:'head',turn:[-32,0,0]}));for(let i=0;i<13;i++){const a=(-105+i*17.5)*Math.PI/180,u=[Math.sin(a)*12.2,Math.cos(a)*11,0],t=32*Math.PI/180;shapes.push(ellipsoid(add(c,[u[0],u[1]*Math.cos(t),-u[1]*Math.sin(t)]),[1.5,1.5,1.1],.7,{bone:'head'}))}
  for(const s of [1,-1])shapes.push(ellipsoid([s*6.3,18.6,35.4],[1.5,1.6,2.2],1.2,{bone:'head'}))
 }
 const work=makeSkinner(kernel,{shapes,joints,toWorld,widthOf:bone=>/toe/.test(bone)?1*coarse:/wrist|ankle|jaw/.test(bone)?1.6*coarse:/elbow|knee/.test(bone)?2.4*coarse:/tail/.test(bone)?3:4*coarse,cell:2.6*coarse,memory}),{field,region,trim,thinner,finish,weights,keep,push}=work
 try{
  const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];for(const s of shapes)for(const p of s.kind===1?[s.a,s.b]:[s.c])for(let i=0;i<3;i++){const r=s.kind===1?Math.max(s.r1,s.r2):s.kind===2?Math.max(...back.concat(head).map(q=>Math.max(q[3],q[4])))*.35+2*coarse:s.r[i];lo[i]=Math.min(lo[i],p[i]-r-coarse);hi[i]=Math.max(hi[i],p[i]+r+coarse)}
  // Everything that is wider than the row of ovals.
  for(const q of [...back,...head]){lo[0]=Math.min(lo[0],q[0]-q[3]-1);hi[0]=Math.max(hi[0],q[0]+q[3]+1);lo[1]=Math.min(lo[1],q[1]-q[4]-1);hi[1]=Math.max(hi[1],q[1]+q[4]+1);lo[2]=Math.min(lo[2],q[2]-1);hi[2]=Math.max(hi[2],q[2]+2)}
  lo[1]=Math.min(-.5*coarse,lo[1])
  // The head is finer than the body, and both meet in one plane.
  const cut=head.at(-1)[2]+(k.frill?-14:0),plane=[0,0,cut],near=[[lo[0],lo[1],cut-2*edge],[hi[0],hi[1],hi[2]]];if(!k.frill&&!slither){const wide=Math.max(...head.map(q=>q[3]),k.eye[0]+k.brow)+2*coarse;near[0][0]=-wide;near[1][0]=wide;const reach=legged&&Math.max(k.front[3][2]+k.toes.length+2)>cut;if(reach){near[0][0]=lo[0];near[1][0]=hi[0]}}
  const whole=thinner(trim(keep(trim(region(field,lo,hi,edge),plane,[0,0,-1]).add(trim(region(field,...near,edge*.62),plane,[0,0,1]))),[0,0,0],[0,1,0]),edge*.02),mesh=finish(whole,field)
  dress(mesh,k,{back:wholeLine(head,back),limbs,field,detail,push,name:'body',skin:()=>weights(mesh),head,coarse,kind})
  // The lower jaw is a part of its own, so that a dark line runs between the lips.
  const list=[];for(let i=0;i<jaw.length-1;i++)list.push(piece(jaw[i],jaw[i+1],.4*coarse,'jaw'));const low=[Infinity,Infinity,Infinity],high=[-Infinity,-Infinity,-Infinity];for(const q of jaw)for(const [i,r] of [[0,q[3]],[1,q[4]],[2,q[4]+q[3]]]){low[i]=Math.min(low[i],q[i]-r-.4*coarse);high[i]=Math.max(high[i],q[i]+r+.4*coarse)}
  const chin=makeJaw(work,list,low,high,edge*.62);dress(chin,k,{back:jaw,limbs:[],field:chin.on,detail,push,name:'jaw',joint:'jaw',head:jaw,coarse,kind,chin:true})
  for(const [name,s] of sides){
   const r=k.ball;let at=[s*k.eye[0],k.eye[1],k.eye[2]],out=unit([s,.32,.34]);for(let i=0;i<5;i++)at=add(at,out,-(field.distance(...at)+r*.42)*.8)
   const x=unit(cross([0,1,0],out)),y=cross(out,x),ball=eyeball(r,detail==='low'?12:24),turn=q=>[0,1,2].map(a=>x[a]*q[0]+y[a]*q[1]+out[a]*q[2]),rest=ball.local.map(q=>add(at,turn(q))),normal=[];for(let i=0;i<ball.normal.length;i+=3)normal.push(...turn(ball.normal.slice(i,i+3)))
   push('eye_'+name,{rest,position:rest.flatMap(toWorld),normal,uv:ball.uv,index:ball.index},{picture:paintEye(k.iris,detail==='low'?128:256,{dark:/^#[0-3]/.test(k.iris),slit:k.pupil==='slit',flat:k.pupil==='goat',white:0}),rough:.04,coat:1},{joint:'head'})
   if(detail!=='low'&&!k.wet){const c=add(add(at,y,r*.62),out,r*.22);work.rigid('lid_'+name,'head',[ellipsoid(c,[r*1.25,r*.5,r*1.05],.05,{turn:[0,Math.atan2(out[0],out[2])*180/Math.PI,-s*14]})],{color:k.color,rough:.7},r*.16,add(c,[r,r,r],-2),add(c,[r,r,r],2))}
  }
  if(k.teeth){
   const rowOf=(rows,count,sign,where)=>{const made=[];for(let i=0;i<count;i++){const s=i%2?1:-1,t=(Math.floor(i/2)+.5)/(count/2),[cx,cy,cz,rx,ry]=rows[Math.min(rows.length-1,Math.round(t*(rows.length-1)*.74))],size=k.teeth.size*(.65+.6*random(i,where)),root=[cx+s*rx*.86,cy-sign*ry*.35,cz],tip=add(root,[s*size*.12,-sign*size*1.45-sign*ry*.35,-size*.18]);made.push(capsule(root,tip,size*.3,size*.06,.04))}
    const a=[Infinity,Infinity,Infinity],b=[-Infinity,-Infinity,-Infinity];for(const t of made)for(const p of [t.a,t.b])for(let i=0;i<3;i++){a[i]=Math.min(a[i],p[i]-t.r1-.2);b[i]=Math.max(b[i],p[i]+t.r1+.2)}work.rigid(where?'teeth_low':'teeth',where?'jaw':'head',made,{color:'#e9dfc4',rough:.3,coat:.4},k.teeth.size*.16,a,b)}
   rowOf(head,k.teeth.upper,1,0);rowOf(jaw,k.teeth.lower,-1,1)
  }
  const box=(list,m)=>{const a=[Infinity,Infinity,Infinity],b=[-Infinity,-Infinity,-Infinity];for(const s of list)for(const p of s.kind===0?[s.c]:[s.a,s.b])for(let i=0;i<3;i++){const r=(s.kind===0?s.turn?Math.max(...s.r):s.r[i]:Math.max(s.r1,s.r2))+m;a[i]=Math.min(a[i],p[i]-r);b[i]=Math.max(b[i],p[i]+r)}return [a,b]}
  const byBone=new Map();for(const [bone,a,b,c,r] of claws){if(!byBone.has(bone))byBone.set(bone,[]);byBone.get(bone).push(capsule(a,b,r,r*.62,.05),capsule(b,c,r*.62,r*.12,.1))}
  for(const [bone,list] of byBone)work.rigid('claws_'+bone,bone,list,{color:'#2c2620',rough:.35,coat:.3},Math.max(.05,list[0].r1*.42),...box(list,.15*coarse),{floor:!two||bone.startsWith('pawtoe')})
  if(k.horns)k.horns.forEach(([a,b,c,r],i)=>{for(const s of a[0]?[1,-1]:[1]){const m=q=>[s*q[0],q[1],q[2]],list=[capsule(m(a),m(b),r,r*.72,.3),capsule(m(b),m(c),r*.72,r*.12,.3)];work.rigid('horn'+i+(a[0]?s>0?'_left':'_right':''),'head',list,{color:'#cfc0a0',rough:.42,coat:.15},.3,...box(list,.6))}})
  if(k.crest){const list=[];let far=0;for(let i=1;i<back.length-1;i++){const cz=back[i][2];if(cz>k.crest.from||cz<k.crest.to)continue;const at=clamp((k.crest.from-cz)/(k.crest.from-k.crest.to)),h=k.crest.height*(1-.8*at)*(.5+.5*ease(0,.08,at)),n=Math.max(1,Math.round(step/k.crest.step));for(let j=0;j<n;j++){const p=add(mix(back[i].slice(0,3),back[i+1].slice(0,3),j/n),[0,lerp(back[i][4],back[i+1][4],j/n)-.15,0]);list.push(capsule(p,add(p,[0,h,-h*.55]),.17,.035,.05,{bone:boneAt(i)}))}}
   work.soft('crest',list,{color:k.under,rough:.6},.13,.2)}
  if(k.plates){const list=[];let far=0,n=0;for(let i=3;i<back.length-3;i++){far+=Math.hypot(...sub(back[i],back[i-1]).slice(0,3));if(far<4.2)continue;far=0;const [cx,cy,cz,,ry]=back[i],h=1.6+6.2*Math.exp(-(((cz+1)/19)**2)),s=n++%2?1:-1;list.push(ellipsoid([cx+s*.9,cy+ry+h*.72-.6,cz],[.42,h*.98,h*.62],.15,{bone:boneAt(i),turn:[-10,0,-s*7]}))}work.soft('plates',list,{color:'#8a5a3a',rough:.75},.4,.5)}
  if(k.spikes){const list=[];for(const i of [back.length-3,back.length-6])for(const s of [1,-1]){const p=back[i].slice(0,3);list.push(capsule(p,add(p,[s*5,3.2,-3.4]),.62,.1,.2,{bone:'tail4'}))}work.soft('spikes',list,{color:'#cfc0a0',rough:.45},.22,.4)}
  if(k.tongue){const a=[0,2.05,50.4],b=[0,1.95,52.2],list=[capsule(a,b,.1,.085,.03),capsule(b,[.42,2.15,53.3],.075,.03,.03),capsule(b,[-.42,2.15,53.3],.075,.03,.03)];work.rigid('tongue','jaw',list,{color:'#3a1518',rough:.3,coat:.5},.05,...box(list,.1))}
  if(k.shell)shell(work,k,detail,push)
  const at=q=>toWorld(q),named=new Map(joints.map(j=>[j.id,j.point])),leg=(a,b,c,d,phase)=>{const g=at(named.get(d));return {upper:a,lower:b,foot:c,toe:d,phase,ground:[g[0],0,g[2]],ball:[g[0],0,g[2]+k.toes.length*.4*scale]}}
  const hip=legged?k.hind[0][1]*scale:0
  return {parts:work.parts,joints:joints.map(j=>({...j,point:at(j.point),...(j.tip?{tip:at(j.tip)}:{})})),dials:[],scale,nose:at(head[0].slice(0,3)),size:Math.max(...back.map(q=>q[1]+q[4]))*scale,legLength:hip*.9,
   legs:legged&&!two?[leg('hip_left','knee_left','ankle_left','pawtoe_left',{walk:0,trot:0,gallop:0}),leg('shoulder_left','elbow_left','wrist_left','toes_left',{walk:.25,trot:.5,gallop:.55}),leg('hip_right','knee_right','ankle_right','pawtoe_right',{walk:.5,trot:.5,gallop:.1}),leg('shoulder_right','elbow_right','wrist_right','toes_right',{walk:.75,trot:0,gallop:.67})]:[]}
 }finally{work.done();work.dispose()}
}
function makeJaw(work,list,lo,hi,e){
 let made=null;work.rigid('jaw','jaw',list,{},e,lo,hi);made=work.parts.pop();const near=list
 return {rest:made.rest,position:made.mesh.position,normal:made.mesh.normal,index:made.mesh.index,on:{distance:(x,y,z)=>near.reduce((m,s)=>Math.min(m,s.at(x,y,z)),Infinity)}}
}
// --- The skin -------------------------------------------------------------------------
// The body and every limb get a field of their own in the picture, laid out around their own middle line, so that scales keep
// their shape on all of them.
// The middle line of the whole body runs from the nose over the head into the back.
const wholeLine=(head,back)=>{const last=head.at(-1);return [...head,...back.filter(q=>Math.hypot(...sub(q,last).slice(0,3))>.8&&(q[2]<last[2]-.3||q[1]<last[1]-3))]}
function dress(mesh,k,{back,limbs,detail,push,name,skin,joint,coarse,kind,chin=false}){
 const size=detail==='low'?512:detail==='high'?3072:2048,lines=[{p:back.map(q=>q.slice(0,3)),r:back.map(q=>(q[3]+q[4])/2),oval:back.map(q=>[q[3],q[4]])},...limbs.map(({line,r})=>({p:[...line,add(line[3],unit(sub(line[3],line[2])),k.toes.length*1.3)],r:[...r,r[3]]}))]
 for(const line of lines){line.far=[0];for(let i=1;i<line.p.length;i++)line.far.push(line.far[i-1]+Math.hypot(...sub(line.p[i],line.p[i-1])));line.total=line.far.at(-1);line.mean=line.r.reduce((a,b)=>a+b,0)/line.r.length;line.wide=Math.max(...line.r)}
 const place=(line,p)=>{
  // The closest place on the middle line, how far along it lies, and the angle around it. Zero is the top.
  let best=Infinity,at=0,d=null,way=null;for(let i=0;i<line.p.length-1;i++){const a=line.p[i],w=sub(line.p[i+1],a),l2=dot(w,w)||1,t=clamp(dot(sub(p,a),w)/l2),q=add(a,w,t),off=sub(p,q),far=Math.hypot(...off)-lerp(line.r[i],line.r[i+1],t);if(far<best){best=far;at=line.far[i]+t*Math.sqrt(l2);d=off;way=w}}
  const t=unit(way),up0=Math.abs(t[1])>.8?[0,0,1]:[0,1,0],side=unit(cross(up0,t)),up=cross(t,side);return {best,at,angle:Math.atan2(dot(d,side),dot(d,up))}
 }
 // Which line a face belongs to, and new corners where two fields of the picture meet.
 const count=lines.length,rows=count>1?.36:0,rect=n=>n===0?[0,rows,1,1-rows]:[(n-1)/(count-1),0,1/(count-1),rows-.004],room=1.16,made={rest:[],position:[],normal:[],index:[]},uv=[],names=new Map(),known=new Map()
 const spot=(n,v)=>{const key=n*4e6+v;let got=known.get(key);if(!got)known.set(key,got=place(lines[n],mesh.rest[v]));return got}
 for(let i=0;i<mesh.index.length;i+=3){
  const v=[mesh.index[i],mesh.index[i+1],mesh.index[i+2]];let n=0,least=Infinity
  for(let j=0;j<count;j++){let sum=0;for(const q of v)sum+=spot(j,q).best;if(j)sum+=lines[j].r[0]*.6;if(sum<least){least=sum;n=j}}
  const [x,y,w,h]=rect(n),line=lines[n],us=v.map(q=>spot(n,q).angle/(2*Math.PI)+.5),split=Math.max(...us)-Math.min(...us)>.5
  v.forEach((q,a)=>{const late=split&&us[a]<.5,key=n+':'+q+(late?'+':'');if(!names.has(key)){names.set(key,made.rest.length);made.rest.push(mesh.rest[q]);made.position.push(...mesh.position.slice(3*q,3*q+3));made.normal.push(...mesh.normal.slice(3*q,3*q+3));uv.push(x+w*Math.min(.999,(us[a]+(late?1:0)+.01)/room),y+h*(.004+.992*clamp(spot(n,q).at/line.total)))}made.index.push(names.get(key))})
 }
 const read=(u,v)=>{const n=v>=rows||count===1?0:Math.min(count-1,1+Math.floor(u*(count-1))),[x,y,w,h]=rect(n),line=lines[n];return {n,line,turn:((u-x)/w*room-.01-.5)*2*Math.PI,at:clamp(((v-y)/h-.004)/.992)*line.total}}
 // One scale: how close the point lies to its middle and to the next one, and a number of its own.
 const scaleAt=({n,line,turn,at},size)=>{
  const around=Math.max(6,Math.round(2*Math.PI*line.mean/size)),x=(turn/(2*Math.PI)+.5)*around,y=at/size*1.05,J=Math.floor(y);let near=9,next=9,mid=0,id=0
  for(let j=J-1;j<=J+1;j++){const shift=(j&1)*.5,I=Math.floor(x-shift);for(let i=I-1;i<=I+1;i++){const p=((i%around)+around)%around,dx=x-shift-i-.5-.3*(random(p,j,n)-.5),dy=(y-j-.5-.26*(random(p+31,j,n)-.5)),d=Math.sqrt(dx*dx+dy*dy);if(d<near){next=near;near=d;mid=Math.abs(dx);id=random(p+7,j+3,n)}else if(d<next)next=d}}
  return {gap:next-near,mid,id}
 }
 const s=k.scale||0,color=linear(k.color),under=linear(k.under),mark=linear(k.mark),lips=k.head[Math.floor(k.head.length/2)]
 const tint=(p,u,v)=>{
  const q=read(u,v),c=color.slice(),to=(hex,share)=>{for(let i=0;i<3;i++)c[i]+=(hex[i]-c[i])*clamp(share)},ragged=noise(p[0]*.021/coarse+.4,p[2]*.021/coarse+.3,20,20)-.5,down=Math.cos(q.turn)
  // Dark marks on the back, pale below.
  if(q.n===0&&!chin){
   if(k.bands)to(mark,k.bands*ease(-.35,.55,down)*ease(-.15,.5,Math.sin(q.at/lines[0].total*2*Math.PI*11+ragged*5)+ragged*1.4))
   if(k.saddles){const f=q.at/2.9,m=Math.abs(f-Math.floor(f)-.5),far=Math.abs(q.turn);to(mark,.92*ease(.36,.3,Math.hypot(m*.95,far*.24)+ragged*.05));to(mark,.8*ease(.2,.13,Math.hypot(Math.min(Math.abs(f-Math.floor(f)),Math.abs(f-Math.ceil(f))),(far-1.9)*.3)))}
   if(k.spots){const spot=noise(p[0]*.011+.2,p[2]*.011+.7,9,9);to(mark,.85*ease(.6,.66,spot+ragged*.05)*ease(-.1,.5,down))}
  }else if(k.bands&&q.n)to(mark,k.bands*.6*ease(.2,.7,Math.sin(q.at*1.9/coarse+ragged*4)))
  to(under,.9*ease(chin?.6:-.25,chin?-.1:-.82,down)*(q.n?.5:1))
  let tone=.9+.24*noise(p[2]*.013/coarse+.5,p[0]*.013/coarse+p[1]*.017/coarse+.5,30,30)
  if(s){const {gap,mid,id}=scaleAt(q,s*(chin?.7:1)),body=ease(.03,.2,gap);tone*=(.5+.5*body)*(.8+.4*id)+k.keel*.25*ease(.2,0,mid)}
  else tone*=.92+.16*noise(p[0]*.05/coarse+.1,p[2]*.05/coarse+.6,60,60)
  // The inside of the mouth shows between open jaws.
  return c.map(x=>x*tone)
 }
 const rise=(p,u,v)=>{
  const q=read(u,v);let h=0;if(s){const w=s*(chin?.7:1),{gap,mid,id}=scaleAt(q,w),body=ease(.02,.24,gap);h+=w*.13*body*(.8+.3*id)+w*k.keel*.12*ease(.22,0,mid)*body}
  else{const a=noise(p[0]*.03/coarse+.3,p[2]*.03/coarse+.2,22,22);h+=.35*coarse*ease(.66,.86,a)*.6}
  if(k.folds){const f=(1-Math.abs(2*noise(q.at*.011+.1,q.turn*.09+.5,34,9)-1))**6;h-=k.folds*.16*f*coarse}
  return h
 }
 made.uv=uv;const picture=()=>fillPicture(made,made.rest,uv,size,color,tint),relief=detail==='low'?null:()=>fillRelief(made,made.rest,uv,size,rise)
 if(skin){const w=skin(),of=new Map();for(const [key,i] of names)of.set(i,Number(key.split(':')[1].replace('+','')));const indices=[],values=[];for(let i=0;i<made.rest.length;i++){const v=of.get(i);indices.push(...w.indices.slice(4*v,4*v+4));values.push(...w.weights.slice(4*v,4*v+4))}push(name,made,{picture,...(relief?{relief}:{}),rough:k.wet?.28:.66,...(k.wet?{coat:.5}:{})},{skin:{indices,weights:values}})}
 else push(name,made,{picture,...(relief?{relief}:{}),rough:k.wet?.28:.66,...(k.wet?{coat:.5}:{})},{joint})
}
// The shell of a tortoise: a high dome of horny plates with rings of growth, on a flat base.
function shell(work,k,detail,push){
 const {at:c,r}=k.shell,list=[ellipsoid(c,r,1,{}),ellipsoid([c[0],c[1]-15,c[2]],[r[0]*1.3,14,r[2]*1.25],5,{carve:true}),ellipsoid([c[0],c[1]-5.6,c[2]],[r[0]*1.06,4.6,r[2]*1.05],5,{})],plates=[]
 for(let i=0;i<5;i++)plates.push([0,(i-2)*.4,1]);for(const s of [1,-1])for(let i=0;i<4;i++)plates.push([s*.52,(i-1.5)*.42,1]);for(let i=0;i<24;i++){const a=(i+.5)/24*2*Math.PI;plates.push([Math.sin(a)*1.02,Math.cos(a)*1.02,.55])}
 const cellOf=(x,z)=>{let a=9,b=9,id=0,own=null;plates.forEach(([p,q,w],i)=>{const d=Math.hypot(x-p,z-q)+(w<1?.13:0);if(d<a){b=a;a=d;id=i;own=[p,q]}else if(d<b)b=d});return {gap:b-a,near:a,id}}
 const lo=c.map((x,i)=>x-r[i]*1.12-1),hi=c.map((x,i)=>x+r[i]*1.12+1);work.rigid('shell','spine',list,{},detail==='low'?2.6:1.35,lo,hi);const made=work.parts.pop(),mesh={rest:made.rest,position:made.mesh.position,normal:made.mesh.normal,index:made.mesh.index},uv=mesh.rest.flatMap(p=>[.5+(p[0]-c[0])/(r[0]*2.4),.5+(p[2]-c[2])/(r[2]*2.4)])
 // The underside takes its own small field of the picture, or it would show the plates of the top.
 mesh.uv=uv;const size=detail==='low'?512:1536,dark=linear('#3a2c1a'),pale=linear('#a98a4e'),read=p=>cellOf((p[0]-c[0])/r[0],(p[2]-c[2])/r[2])
 push('shell',mesh,{picture:()=>fillPicture(mesh,mesh.rest,uv,size,dark,p=>{const {gap,near,id}=read(p),ring=.5+.5*Math.sin(near*95+random(id)*6),t=clamp(ease(.24,.05,near)*.75+.28*ring*ease(.02,.12,gap)+.3*(noise(p[0]*.02+.5,p[2]*.02+.5,40,40)-.5)),seam=.35+.65*ease(0,.035,gap);return dark.map((x,i)=>(x+(pale[i]-x)*t)*seam)}),...(detail==='low'?{}:{relief:()=>fillRelief(mesh,mesh.rest,uv,size,p=>{const {gap,near}=read(p);return 1.5*ease(0,.05,gap)+.22*Math.sin(near*95)*ease(.02,.1,gap)+1.1*ease(.3,0,near)})}),rough:.42,coat:.12},{joint:'spine'})
}
