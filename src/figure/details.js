// Fine parts of a person: eyebrows, eyelashes, beard and nails. Lengths are in centimetres of the head or the hand.
import {dice} from './hair.js'
import {eyeCenter,eyeRadius,lidLines,lipLine,mouthWidth} from './head.js'

const clamp=(x,a=0,b=1)=>x<a?a:x>b?b:x,ease=(a,b,x)=>{const t=clamp((x-a)/(b-a));return t*t*(3-2*t)},add=(a,b,k=1)=>[a[0]+k*b[0],a[1]+k*b[1],a[2]+k*b[2]],dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],unit=a=>{const n=Math.hypot(a[0],a[1],a[2])||1;return [a[0]/n,a[1]/n,a[2]/n]},cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]
// Middle line and half height of an eyebrow, from t=0 at the nose to t=1 at the temple.
export const browAt=(t,{female=0,old=0}={})=>({x:1.35+3.35*t,y:1.62+(.62-.2*female)*Math.sin(clamp(t)*2.05)-.42*clamp(t-.62)/.38+.1*female*clamp(1-t*3),half:(.33-.02*female)*(1-.65*ease(.45,1.05,t))*(1+old*.15)})
// The front of the face at a place seen from the front.
export function faceFront(distance){
 return (x,y)=>{let z=12.5,step=.25;while(z>2&&distance(x,y,z)>0)z-=step;let a=z,b=z+step;for(let i=0;i<14;i++){const m=(a+b)/2;if(distance(x,y,m)>0)b=m;else a=m}return (a+b)/2}
}
// Ribbons with the place of their root, which carries them when the face moves.
function gather(){
 const mesh={position:[],normal:[],uv:[],index:[]},roots=[]
 return {mesh,roots,strand(points,width,out,shade,root=points[0]){
  const first=mesh.position.length/3,n=points.length
  points.forEach((p,i)=>{
   const d=unit(add(points[Math.min(n-1,i+1)],points[Math.max(0,i-1)],-1)),side=unit(cross(d,out)),face=unit(cross(side,d)),half=width/2*(1-.8*(i/(n-1))**1.6)
   for(const s of [-1,1]){mesh.position.push(...add(p,side,s*half));mesh.normal.push(...unit(add(face,side,s*.5)));mesh.uv.push(shade,i/(n-1));roots.push(root)}
   if(i<n-1){const a=first+2*i;mesh.index.push(a,a+2,a+1,a+1,a+2,a+3)}
  })
 }}
}
// Long stiff hairs that spread from the pads beside a nose. `pads` gives the place, the way out and the side of each pad.
export function growWhiskers({pads,length,count=11}){
 const {mesh,roots,strand}=gather(),random=dice(31)
 for(const {at,out,side,wide} of pads)for(let i=0;i<count;i++){
  const row=i%3-1,t=Math.floor(i/3)/Math.ceil(count/3),root=add(add(at,[0,1,0],row*wide*.3),out,-t*wide*.8),long=length*(.6+.5*random()),d=unit(add(add(side,[0,1,0],.12*row+.1*(random()-.5)),out,.28-.5*t)),points=[]
  for(let k=0;k<=7;k++){const f=k/7;points.push(add(add(root,d,long*f),[0,-1,0],long*.16*f*f))}
  for(const face of [[0,1,0],out])strand(points,length*.007,face,random(),root)
 }
 return {mesh,roots}
}
export function growBrows({front,female,old,detail}){
 const {mesh,roots,strand}=gather(),random=dice(11),count=Math.round((detail==='high'?760:460)*(1.15-.2*female))
 for(const s of [1,-1])for(let i=0;i<count;i++){
  const t=(random()**.85)*1.02,{x,y,half}=browAt(t,{female,old}),off=(random()+random()-1)*.95,length=(.78-.2*female+.15*old)*(1-.3*t)*(.6+.4*ease(0,.15,t))*(.7+.5*random())
  // Hairs stand up at the nose and lie along the arch at the temple. Those above and below lean toward the middle line.
  const angle=(1.05*ease(.3,0,t)+.42-.62*t-off*.55*(1-ease(.25,0,t)))+(random()-.5)*.35
  let p=[s*x,y+off*half,0];const points=[],steps=4
  for(let k=0;k<=steps;k++){const f=k/steps,bend=angle-.35*f;points.push([p[0],p[1],front(p[0],p[1])+.02+.1*Math.sin(f*2.2)*(.6+.6*random())]);p=add(p,[s*Math.cos(bend),Math.sin(bend),0],length/steps)}
  strand(points,(.034-.006*female)*(.6+.7*random())*(.6+.4*ease(0,.25,t)),[0,0,1],random())
 }
 return {mesh,roots}
}
export function growLashes({front,eyes,female,detail,child=0}){
 const {mesh,roots,strand}=gather(),random=dice(5),lids=lidLines(eyes,{female}),er=eyeRadius*eyes,sides=[]
 for(const s of [1,-1]){
  const [cx,cy,cz]=eyeCenter(s)
  for(const upper of [true,false]){
   const count=Math.round((upper?74:40)*(detail==='high'?1.3:1)*(.75+.3*female)),longest=(upper?.66+.2*female:.36+.06*female)*eyes*(1-.15*child)
   for(let i=0;i<count;i++){
    const t=clamp((i+random())/count,.03,.985),x=lids.inner+(lids.outer-lids.inner)*t,y=(upper?lids.upper(x)+.03:lids.lower(x)-.03),wx=cx+s*x,wy=cy+y,ball=Math.sqrt(Math.max(.05,(er+.05)**2-x*x-y*y))
    const root=[wx,wy,Math.max(cz+ball,Math.min(front(wx,wy),cz+ball+.22))],length=longest*(.35+.65*Math.sin(Math.PI*clamp(.16+t*.74)))*(.75+.4*random()),lean=(x/er)*.75+(random()-.5)*.28
    const points=[];for(let k=0;k<=5;k++){const f=k/5,out=f-.28*f*f,rise=upper?-.16*f+.52*f*f:-.42*f-.02*f*f;points.push([root[0]+s*lean*length*f,root[1]+rise*length,root[2]+out*length*.86])}
    // Two crossed ribbons, so that a lash is seen from every side.
    for(const tilt of [-.7,.7])strand(points,.026,[s*tilt,.8,.5],random(),root)
    for(let k=0;k<24;k++)sides.push({s,upper})
   }
  }
 }
 return {mesh,roots,sides}
}
// Hair on the chin, the cheeks and the upper lip. `share` tells how thick it grows at a place.
export const beardShare=([x,y,z])=>{
 const far=Math.abs(x),jaw=ease(-2.9,-6.6,y+far*.24)*ease(-14,-11.6,y)*ease(-1,2,z),lip=Math.hypot(Math.max(0,far-mouthWidth*.95)*1.4,(y-lipLine(x)+.18)*1.05)
 return jaw*ease(.85,1.15,lip)*(1-ease(-5.4,-4.9,y)*ease(1.6,.6,far)*0)
}
export function growBeard({faces,distance,slope,amount,detail}){
 const {mesh,roots,strand}=gather(),random=dice(23),sums=[]
 let total=0;const kept=[]
 for(const t of faces){
  const middle=[0,1,2].map(k=>(t[0][k]+t[1][k]+t[2][k])/3),share=beardShare(middle);if(share<.04)continue
  total+=Math.hypot(...cross(add(t[1],t[0],-1),add(t[2],t[0],-1)))*share;sums.push(total);kept.push(t)
 }
 const count=total?Math.round((detail==='high'?21000:13500)*(.5+.5*amount)):0,longest=.25+Math.max(0,amount-.35)*3.2
 for(let i=0;i<count;i++){
  const at=random()*total;let a=0,b=sums.length-1;while(a<b){const m=(a+b)>>1;if(sums[m]<at)a=m+1;else b=m}
  const [p0,p1,p2]=kept[a],u=Math.sqrt(random()),v=random();let p=[0,1,2].map(k=>p0[k]*(1-u)+p1[k]*u*(1-v)+p2[k]*u*v)
  const n=slope(p),chin=ease(4.5,0,Math.abs(p[0]))*ease(-7.5,-9.5,p[1]),length=longest*(.55+.6*chin)*(.4+.95*random())*(.3+.7*clamp(beardShare(p)*1.3)),steps=longest>.6?5:3,points=[p]
  // Neighbors lean together in locks.
  const lock=Math.sin(p[0]*2.6+Math.sin(p[1]*1.3)*1.2);let d=unit(add(add([Math.sign(p[0])*.12-p[0]*.05+lock*.24,-1.2,.1],n,.5),[random()-.5,random()-.5,random()-.5],.62))
  const root=p
  for(let k=1;k<=steps;k++){p=add(p,d,length/steps);const far=distance(p),room=.05+.12*k/steps;if(far<room)p=add(p,slope(p),room-far);points.push(p);d=unit(add(d,[-p[0]*.03+(random()-.5)*.5,-.3+(random()-.5)*.3,-.05+(random()-.5)*.4]))}
  strand(points,.019*(.6+.8*random()),n,random(),root)
 }
 return {mesh,roots}
}
// Curved plates that lie on the back of the finger tips.
export function makeNails({fingers,distance}){
 const mesh={position:[],normal:[],index:[],uv:[]},owner=[],nu=8,nt=9
 for(const {from,tip,back,radius,joint} of fingers){
  const along=unit(add(tip,from,-1)),length=Math.hypot(...add(tip,from,-1)),up=unit(add(back,along,-dot(back,along))),side=unit(cross(along,up)),first=mesh.position.length/3,w=radius*.8
  const height=(t,u)=>{const base=add(add(from,along,t),side,u);let a=0,b=radius*2.2;for(let i=0;i<16;i++){const m=(a+b)/2;if(distance(add(base,up,m))<0)a=m;else b=m}return a}
  const start=length-radius*.62,end=length+radius*.98,last=length+radius*.3,grid=[]
  for(let j=0;j<=nt;j++)for(let i=0;i<=nu;i++){
   const f=j/nt,q=i/nu*2-1,round=Math.sqrt(Math.max(0,1-(q*q)*.92)),t=(start+radius*.34*(1-round))*(1-f)+(end-radius*.5*(1-round))*f,u=q*w*(1-.1*f),hold=Math.min(t,last)
   const h=height(hold,u*.93)-(t-hold)*.16,edge=Math.max(ease(.75,1,Math.abs(q)),ease(.2,0,f));grid.push(add(add(add(from,along,t),side,u),up,h+.05*(1-edge)-.02*edge))
  }
  const id=(i,j)=>first+j*(nu+1)+i,at=(i,j)=>grid[clamp(j,0,nt)*(nu+1)+clamp(i,0,nu)]
  for(let j=0;j<=nt;j++)for(let i=0;i<=nu;i++){let n=unit(cross(add(at(i+1,j),at(i-1,j),-1),add(at(i,j+1),at(i,j-1),-1)));if(dot(n,up)<0)n=n.map(x=>-x);mesh.position.push(...at(i,j));mesh.normal.push(...n);mesh.uv.push(i/nu,j/nt);owner.push(joint)}
  const flip=dot(cross(side,along),up)<0
  for(let j=0;j<nt;j++)for(let i=0;i<nu;i++){const [a,b,c,d]=[id(i,j),id(i+1,j),id(i,j+1),id(i+1,j+1)];mesh.index.push(...(flip?[a,c,b,b,c,d]:[a,b,c,b,d,c]))}
 }
 return {mesh,owner}
}
