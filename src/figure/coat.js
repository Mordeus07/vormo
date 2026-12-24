// Clothes that go over the shirt: jackets, coats, vests, a cook's jacket, ties and aprons. Lengths are in centimetres, in the
// pose in which the body is made, with the arms held out.
import {join,shade,shell,ball,rope,reach} from './wear.js'

export const outers=['jacket','coat','vest','chef']
export const outerColors={jacket:'#2a3142',coat:'#6d5a45',vest:'#4a4038',chef:'#f1f0ec'}
const clamp=(x,a=0,b=1)=>x<a?a:x>b?b:x,mix=(a,b,t)=>a+(b-a)*t,ease=(a,b,x)=>{const t=clamp((x-a)/(b-a));return t*t*(3-2*t)},add=(a,b,k=1)=>[a[0]+k*b[0],a[1]+k*b[1],a[2]+k*b[2]],unit=a=>{const l=Math.hypot(...a)||1;return a.map(x=>x/l)},cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]
// The front of a body at a place, found from the inside.
const frontOf=distance=>{const kept=new Map();return (x,y)=>{const key=Math.round(x*20)+','+Math.round(y*20);if(!kept.has(key)){let from=0;while(from<9&&distance(x,y,from)>0)from+=1;kept.set(key,distance(x,y,from)>0?null:from+reach(distance,[x,y,from],[0,0,1],24))}return kept.get(key)}}
// A thin piece of cloth that lies on the body: a grid of places, each with its height above the surface.
function patch(front,rows,columns,at,thick=.3){
 const layer=lift=>Array.from({length:rows+1},(_,j)=>Array.from({length:columns+1},(_,i)=>{const [x,y,h]=at(i/columns,j/rows);return [x,y,(front(x,y)??front(x*.8,y)??0)+h+lift]})),top=layer(0),low=layer(-thick)
 // Upper face, lower face and the rim between them.
 const n=columns+1,points=[...top.flat(),...low.flat()],uv=points.map(p=>[p[0]/1.6,p[1]/1.6]).flat(),index=[],half=n*(rows+1),face=(a,b,c,d)=>{const u=add(points[b],points[a],-1),v=add(points[d],points[a],-1);index.push(a,b,c,a,c,d)}
 const flip=(()=>{const [a,b,d]=[top[0][0],top[0][columns],top[rows][0]],m=cross(add(b,a,-1),add(d,a,-1));return m[2]<0})()
 for(let j=0;j<rows;j++)for(let i=0;i<columns;i++){const a=j*n+i,b=a+1,c=a+n+1,d=a+n;flip?face(a,d,c,b):face(a,b,c,d);flip?face(half+a,half+b,half+c,half+d):face(half+a,half+d,half+c,half+b)}
 const rim=[];for(let i=0;i<columns;i++)rim.push([i,i+1]);for(let j=0;j<rows;j++)rim.push([j*n+columns,(j+1)*n+columns]);for(let i=columns;i>0;i--)rim.push([rows*n+i,rows*n+i-1]);for(let j=rows;j>0;j--)rim.push([j*n,(j-1)*n])
 for(const [a,b] of rim)flip?face(a,b,half+b,half+a):face(b,a,half+a,half+b)
 return {points,uv,index}
}
// A band around the neck between two angles from the back. Each row gives the distance from the skin, or from `over`, and a height.
function neckband({distance,over,from,to,back,front,rows,point=0}){
 const n=72,middle=y=>{let a=-3,b=2;for(let k=0;k<60&&distance(0,y,a)<0;k++)a-=.25;for(let k=0;k<60&&distance(0,y,b)<0;k++)b+=.25;return (a+b)/2},angles=Array.from({length:n+1},(_,i)=>mix(from,to,i/n)),around=(field,a,y,most)=>Math.min(most,reach(field,[0,y,middle(y)],[Math.sin(a),0,-Math.cos(a)],most))
 const lines=rows.map(([out,up,free])=>{
  let list=angles.map((a,i)=>{const f=(1-Math.cos(a))/2,edge=Math.max(0,Math.abs(i/n*2-1)*6-5),y=mix(back,front,f**1.2)+up-(free?point*edge:0),r=around(distance,a,Math.max(y,mix(back,front,f**1.2)-2),10)+out;return {a,y,r:!free||!over?r:free==='under'?around(over,a,y,22)-.45:Math.max(r,around(over,a,y,22)+.35)}})
  for(let k=0;k<4;k++)list=list.map((p,i)=>i&&i<n?{...p,r:.5*p.r+.25*(list[i-1].r+list[i+1].r)}:p)
  return list.map(({a,y,r})=>[Math.sin(a)*r,y,middle(y)-Math.cos(a)*r])
 })
 const run=[0];for(let j=1;j<lines.length;j++)run.push(run[j-1]+Math.hypot(...[0,1,2].map(k=>lines[j][n>>1][k]-lines[j-1][n>>1][k])));const made=shell(lines,{ring:false,uv:(u,j)=>[u*26,-run[j]/1.6]});made.index.reverse();return made
}
const plate=(front,x,y,w,h,lift,thick)=>patch(front,4,8,(u,v)=>[x+(u-.5)*w,y+(v-.5)*h,lift+.12*Math.sin(Math.PI*u)],thick)
const button=(front,x,y,r,lift)=>{const z=(front(x,y)??0)+lift;return join([ball([x,y,z],[r,r,.28],14),ball([x,y,z+.12],[r*.62,r*.62,.24],12)])}

// The collar of a shirt, for ties and jackets.
export function shirtCollar(skin,shirt,y){return shade(neckband({distance:skin,over:shirt,from:-3.125,to:3.125,back:y+2.7,front:y-.9,point:2.4,rows:[[1.5,-2.2,'under'],[.3,-1.6],[.12,.6],[.15,1.8],[.36,2.15],[.68,1.85],[1.2,.2,true],[1.9,-1.6,true],[1.75,-1.7,true]]}))}
// The strip of cloth down the front of a shirt, with its buttons and a breast pocket.
export function shirtFront(shirt,y,low){
 const front=frontOf(shirt),strip=patch(front,48,4,(u,v)=>[(u-.5)*3.2,mix(low,y-1.4,v),.16],.14),pocket=patch(front,8,8,(u,v)=>[9.2+(u-.5)*(9.6-1.2*Math.max(0,.2-v)*5),mix(y-26,y-15.5,v),.14],.12),buttons=[];for(let k=0;k<8;k++){const h=mix(y-2.6,low+3,k/7);buttons.push(button(front,0,h,.52,.24))}
 return {cloth:shade(join([strip,pocket])),buttons:shade(join(buttons))}
}
// Bands and seams that hold a shirt together: cuffs or turned-up sleeves, the seam around each arm hole and the hem.
export function shirtSeams({shirt,arms,sleeve,hem,rolled,under}){
 const cloth=[],seams=[],ring=(at,axis,out)=>{const u=unit(cross(axis,[0,0,1])),v=cross(axis,u),n=52;return Array.from({length:n+1},(_,i)=>{const a=-i/n*2*Math.PI,d=[0,1,2].map(k=>u[k]*Math.cos(a)+v[k]*Math.sin(a));return add(at,d,reach(shirt,at,d,16)+out)})}
 for(const {place,upper} of arms){
  // Rows along the arm, from the end of the sleeve back: the cloth is folded over, so it is thick.
  const wide=rolled?4.6:sleeve>.9?6:2.2,thick=rolled?.62:under?.1:.3,axis=t=>unit(add(place(t+.4),place(t-.4),-1)),row=(back,out)=>ring(place(sleeve*55-back),axis(sleeve*55-back),out),end=.25
  const band=shell([row(end+.5,-.2),row(end,.02),row(end-.05,thick*.7),row(end+.25,thick),row(wide*.5,thick*1.05),row(wide-.3,thick),row(wide,thick*.6),row(wide+.06,-.1)],{ring:false,uv:(u,j)=>[u*17,j*.6]});band.index.reverse();cloth.push(band)
  seams.push(rope(ring(upper(1.4),axis(1.4),-.015),.075))
 }
 if(under)return {cloth:shade(join(cloth)),seams:shade(join(seams))}
 const waist=(y,out)=>{const n=96;return Array.from({length:n+1},(_,i)=>{const a=i/n*2*Math.PI,d=[Math.sin(a),0,Math.cos(a)];return add([0,y,-.6],d,reach(shirt,[0,y,-.6],d,34)+out)})},low=shell([waist(hem+1.9,-.1),waist(hem+1.8,.13),waist(hem+.9,.17),waist(hem+.05,.13),waist(hem+.02,-.2)],{ring:false,uv:(u,j)=>[u*60,-j*.5]});low.index.reverse();cloth.push(low)
 return {cloth:shade(join(cloth)),seams:shade(join(seams))}
}
// Under a jacket it lies flat where the jacket closes over it.
export function makeTie(shirt,y,low,under=false){
 const front=frontOf(shirt),knot=patch(front,6,6,(u,v)=>[(u-.5)*mix(2.3,3.7,v),mix(y-4.6,y-.2,v),1+.5*Math.sin(Math.PI*u)],.6),blade=patch(front,34,8,(u,v)=>{const q=1-v,wide=mix(2.4,8.4,ease(0,1,q)**.8),tip=q>.93?1-(q-.93)/.07:1;return [(u-.5)*wide*tip+.15*Math.sin(q*3),mix(y-4,low,q),(.55+.35*Math.sin(Math.PI*u))*(under?mix(1,.12,ease(.25,.75,q)):1)+.25*Math.exp(-(((q-.03)/.05)**2))]},under?.12:.35);return shade(join([knot,blade]))
}
// Apron: a bib and a skirt in front, a band around the waist and straps around the neck.
export function makeApron({body,waist,chest,hem,lift=0}){
 const front=frontOf(body),half=y=>y>waist?mix(17,10.5,ease(waist,chest,y)**.8):mix(17,20,clamp((waist-y)/20)),hang=new Map(),level=(x,y)=>{if(y>=waist-6)return front(x,y);if(!hang.has(x))hang.set(x,front(x,waist-6)??front(x*.8,waist-6)??0);return Math.max(hang.get(x)-.02*(waist-6-y),front(x,y)??-9)}
 // Below the band the cloth falls in soft pipes that widen toward the hem. The bib pulls in slanted creases toward its straps.
 const hang2=(x,y)=>{const down=clamp((waist-2-y)/26),pipes=Math.max(0,Math.sin(x*.52+1.1+.35*Math.sin(y*.09)))**1.4+.45*Math.max(0,Math.sin(x*1.13+.4-.03*y))**2,up=clamp((y-waist-2)/6)*clamp((chest-1-y)/5),pull=Math.max(0,Math.sin((y-waist)*.62-Math.abs(x)*.55+.5*Math.sin(x*.7)))**3;return 1.25*down*pipes+.4*up*pull*clamp(Math.abs(x)/5)}
 const cloth=patch((x,y)=>level(x,y),72,44,(u,v)=>{const y=mix(hem,chest,v),x=(u*2-1)*half(y);return [x,y,.75+lift+hang2(x,y)]},.25)
 const pocket=patch((x,y)=>level(x,y),8,14,(u,v)=>[(u-.5)*22,mix(waist-24,waist-9,v),1.05+lift+.25*Math.sin(Math.PI*u)+hang2((u-.5)*22,mix(waist-24,waist-9,v))],.25)
 const ring=y=>Array.from({length:73},(_,i)=>{const a=i/72*2*Math.PI,r=reach(body,[0,y,-1],[Math.sin(a),0,Math.cos(a)],30)+.75+lift;return [Math.sin(a)*r,y,-1+Math.cos(a)*r]}),band=shell([1.7,1.7,-1.7,-1.7].map((h,j)=>ring(waist).map(p=>{const l=Math.hypot(p[0],p[2]+1)||1,o=j===0||j===3?0:.32;return [p[0]+p[0]/l*o,p[1]+h,p[2]+(p[2]+1)/l*o]})),{ring:false});band.index.reverse()
 return {cloth:shade(join([cloth,pocket])),band:shade(band)}
}
// Straps from the corners of the bib up to the neck and around it.
export function makeStraps({body,skin,chest,neck,lift=0}){
 const front=frontOf(body),side=s=>{const line=[];for(let k=0;k<=14;k++){const t=k/14,x=s*mix(9.4,7.4,t),y=mix(chest-1.4,neck-3.5,t);line.push([x,y,(front(x,y)??0)+.6+lift])}return line},left=side(1),right=side(-1),back=[];for(let k=1;k<12;k++){const a=mix(1.95,-1.95,k/12),y=neck+1.2-.9*Math.abs(a)/1.95,r=reach(skin,[0,y,-1.5],[Math.sin(a),0,-Math.cos(a)],12)+.8;back.push([Math.sin(a)*r,y,-1.5-Math.cos(a)*r])}
 return shade(rope([...left,...back,...right.reverse()],.55))
}
// Jackets. `solidOf` gives the cloth as a solid with sleeves; this adds what lies on it.
export const opening=(kind,{neck,waist})=>{
 // The place of the first button, and the outline of the neck in front, seen from the front.
 const button=kind==='coat'?waist+15:kind==='vest'?waist+13:waist+7;return {button,wedge:kind==='chef'?null:[[.35,button],[5.4,neck-9],[7.4,neck+1],[8,neck+9],[-8,neck+9],[-7.4,neck+1],[-5.4,neck-9],[-.1,button]]}
}
export function makeTrim(kind,{outer,skin,neck,waist,hem}){
 const front=frontOf(outer),{button:first}=opening(kind,{neck,waist}),cloth=[],buttons=[],line=[]
 if(kind==='chef'){
  const collar=neckband({distance:skin,over:outer,from:-3.11,to:3.11,back:neck+3.2,front:neck-.4,rows:[[2,-2.4,'under'],[.95,-1.8],[.75,1.5],[.95,1.8],[1.25,1.5],[1.45,-1.6],[2.5,-3.4,true]]});cloth.push(collar)
  for(const s of [-1,1])for(let k=0;k<5;k++)buttons.push(ball([s*(5.6+.35*k*(k<3?-1:0)),mix(neck-10,waist+4,k/4),(front(s*5.4,mix(neck-10,waist+4,k/4))??0)+.42],[.78,.78,.62],14))
  line.push(patch(front,40,2,(u,v)=>{const y=mix(hem+.5,neck-4,v);return [8.2+(u-.5)*.5-1.2*ease(neck-24,neck-4,y),y,.16]},.2))
 }else{
  if(kind!=='vest'){
   // Lapels grow from the button to the notch. The collar goes on from there around the back.
   const top=neck-7.4,high=kind==='coat'?7.4:5.6
   for(const s of [-1,1])cloth.push(patch(front,30,8,(u,v)=>{const y=mix(first-.6,top,v),inner=mix(.1,6.1,v**1.08)-.5,wide=high*Math.min(1,(v/.82)**.9)*(v>.9?1-.0*(v-.9):1);return [s*(inner+wide*u),y+1.7*u*ease(.7,1,v),.34+.42*u*(1-u)*2+.12*u]},.3))
   const reachTo=2.32,fall=kind==='coat'?-3.6:-2.4;cloth.push(neckband({distance:skin,over:outer,from:-reachTo,to:reachTo,back:neck+3.1,front:neck-6.2,point:.4,rows:[[2,-1.6,'under'],[1.6,-.8],[1.55,1.3],[1.8,1.9],[2.3,1.8],[3,.2,true],[3.8,fall*.5,true],[4.6,fall,true],[4.4,fall-.15,true]]}))
   for(const s of [-1,1])cloth.push(plate(front,s*(kind==='coat'?12.2:11.2),waist-(kind==='coat'?14:8),kind==='coat'?14:12.5,kind==='coat'?6:4.6,.32,.3))
  }
  cloth.push(plate(front,kind==='vest'?9.2:11.4,first+(kind==='vest'?12:16),kind==='vest'?7.4:8.4,1.6,.24,.24))
  const count=kind==='coat'?4:kind==='vest'?5:2,step=kind==='coat'?11.5:kind==='vest'?6.2:9.5;for(let k=0;k<count;k++){const y=first-1.6-k*step;if(y>hem+3)buttons.push(button(front,-.75,y,kind==='coat'?1.2:.9,.26))}
  // The edge where the left side lies over the right one.
  const end=kind==='coat'?hem+.4:Math.max(hem+.6,first-count*step+4);line.push(patch(front,40,2,(u,v)=>{const y=mix(end,first,v);return [1.25+(u-.5)*.32+(1-v)*.5,y,.1]},.16))
 }
 return {cloth:shade(join(cloth)),buttons:shade(join(buttons)),line:shade(join(line))}
}
