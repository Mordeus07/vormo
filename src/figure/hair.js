// Hair as many thin ribbons that grow from the scalp, follow the head and hang down. Lengths are in centimetres of the head.
const clamp=(x,a=0,b=1)=>x<a?a:x>b?b:x,ease=(a,b,x)=>{const t=clamp((x-a)/(b-a));return t*t*(3-2*t)},unit=a=>{const n=Math.hypot(a[0],a[1],a[2])||1;return [a[0]/n,a[1]/n,a[2]/n]},dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],add=(a,b,k=1)=>[a[0]+k*b[0],a[1]+k*b[1],a[2]+k*b[2]],cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]
export function dice(seed){let s=Math.imul(seed+1,0x9e3779b1)|0;return ()=>{s=s+0x6d2b79f5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return ((t^t>>>14)>>>0)/4294967296}}
// Height of the hairline around the head: angle 0 is the front, 180 the back.
const line=[[0,6.3],[24,6.9],[42,5.2],[58,3.2],[70,.4],[80,-1],[88,1.6],[112,1.4],[128,-2.6],[150,-5.4],[180,-6.4]]
export function hairline(angle,{female=0,age=30}={}){
 const a=Math.abs(angle),i=Math.max(1,line.findIndex(([x])=>x>=a)),[x0,y0]=line[i-1],[x1,y1]=line[i],recede=(1-female)*ease(25,75,age)
 return y0+(y1-y0)*(a-x0)/(x1-x0||1)+recede*2.4*Math.exp(-(((a-26)/16)**2))+recede*.8*Math.exp(-((a/14)**2))
}
// How dense hair grows near its edge: it thins out over a finger's breadth, more unevenly than the line itself.
export const hairDensity=([x,y,z],o)=>{const angle=Math.atan2(x,z+1)*180/Math.PI,off=y-hairline(angle,o)+.42*Math.sin(angle*.31+1)+.3*Math.sin(angle*.83)+.2*Math.sin(angle*1.9+2);return ease(-.75,1.15,off)**1.5}
export const scalpShare=([x,y,z],o)=>ease(-.35,.35,y-hairline(Math.atan2(x,z+1)*180/Math.PI,o))
// length: of the top, of the sides. lift: distance from the skin. part: side of the parting. curl: size of the waves.
export const haircuts={
 bald:null,
 buzz:{top:.7,sides:.45,lift:.1,flow:.35,strands:1.5,width:.05,clump:0,part:null},
 short:{top:4.4,sides:1.7,lift:.55,flow:.85,strands:1,width:.075,clump:.35,part:2.6},
 quiff:{top:7,sides:1.1,lift:1,flow:1,strands:1,width:.075,clump:.5,part:null,back:true},
 bob:{top:21,sides:19,lift:.55,flow:1,strands:1,width:.1,clump:.45,part:1.4,level:-10.5},
 long:{top:46,sides:44,lift:.5,flow:1,strands:1.1,width:.11,clump:.55,part:.6},
 ponytail:{top:44,sides:40,lift:.35,flow:1,strands:1.1,width:.1,clump:.6,part:null,tie:[0,4.4,-11.2]},
 curly:{top:15,sides:13,lift:1.2,flow:.8,strands:.9,width:.1,clump:.75,part:1.4,curl:.8,level:-14},
 afro:{top:8.5,sides:7.5,lift:.2,flow:0,strands:1.5,width:.07,clump:.55,part:null,curl:.45}
}
// Long hair hangs beside the face and not over it.
function aside(p){
 const open=6.1*ease(7.2,3.6,p[1])*ease(1,4.5,p[2]);if(Math.abs(p[0])>=open)return p
 const s=p[0]<0?-1:1,x=s*(open+(Math.abs(p[0])/6)*.6);return [x,p[1],p[2]-(open-Math.abs(p[0]))*.35]
}
export function growHair({roots,style,length=1,curl=0,count,segments,surface,scale=1,seed=1,below=()=>.35}){
 // `roots` gives points on the skin with their direction. `surface(p)` returns the distance from the skin and its slope.
 const random=dice(seed),strands=[],guides=[],wave=Math.max(curl,style.curl||0),longest=Math.max(style.top,style.sides)
 // Long hair gets short pieces near the root, because long straight ones would cut through the round head.
 const along=i=>(i/segments)**(longest>9?1.7:1)
 const comb=(p,n)=>{
  // Away from the crown, or to both sides of the parting.
  let d
  if(style.tie)d=add(style.tie,p,-1)
  else if(style.back)d=[p[0]*.25,p[1]>7?.9:.1,-1]
  else if(style.part!==null&&style.part!==undefined&&p[1]>4)d=[(p[0]-style.part)>0?1:-1,-.3,longest>9?-.45*(p[2]>0?1:.6):p[2]>2?.75:-.35]
  else{const crown=[.6,11,-5];d=add(p,crown,-1);if(p[2]>1)d=add(d,[0,0,1],2)}
  return unit(add(d,n,-dot(d,n)))
 }
 const grow=(root,normal,total,own)=>{
  const flow=comb(root,normal)
  let p=root.slice(),d=unit(add(normal.map(x=>x*(1.15-style.flow)),flow,style.flow)),points=[p.slice()],tied=false
  for(let i=1;i<=segments;i++){
   const t=along(i),step=total*(t-along(i-1)),weight=longest<3?.02:clamp(step*.16*(style.curl&&!style.flow?.15:1),0,.6)
   if(style.tie&&!tied){const to=add(style.tie,p,-1),far=Math.hypot(...to);if(far<Math.max(1.2,step*1.05)){tied=true;d=unit([(own-.5)*.7,-.15,-1])}else d=unit(add(d,unit(to),1.6))}
   else d=unit(add(d,[0,-1,0],weight*(style.flow?1.25:.3)))
   p=add(p,d,step)
   const at=surface(p),{distance}=at,room=(style.lift*(.35+.95*own)*ease(0,Math.min(.25,1.5/total),t)+below(p))*(tied?.6:1)
   if(distance<room){const {slope}=at;p=add(p,slope,room-distance);const into=dot(d,slope);if(into<0)d=unit(add(d,slope,-into))}
   if(longest>9)p=aside(p)
   if(style.level!==undefined&&p[1]<style.level-own*1.5){for(;i<=segments;i++)points.push(p.slice());break}
   points.push(p.slice())
  }
  return points
 }
 const groups=Math.max(12,Math.round(count/22))
 for(let g=0;g<groups;g++){const {p,n,side}=roots(random);guides.push({p,points:grow(p,n,(style.top+(style.sides-style.top)*side)*length,random()),phase:random()*6.28,turn:.8+random()*.5})}
 for(let s=0;s<count;s++){
  const {p,n,side,fine=1}=roots(random),own=random(),total=(style.top+(style.sides-style.top)*side)*length*(.82+.3*random())*(longest>9&&fine<.6&&own<.45?.16:1),points=grow(p,n,total,own)
  let guide=null,best=Infinity
  for(const g of guides){const far=(g.p[0]-p[0])**2+(g.p[1]-p[1])**2+(g.p[2]-p[2])**2;if(far<best){best=far;guide=g}}
  const phase=guide.phase+(random()-.5)*.9,wild=(random()-.5)*2,frizz=(random()-.5)
  for(let i=1;i<=segments;i++){
   const t=along(i),pull=style.clump*ease(.1,.9,t)*(.85+.3*random()*0)
   for(let k=0;k<3;k++)points[i][k]+=(guide.points[i][k]-points[i][k]+(guide.p[k]===p[k]?0:(p[k]-guide.p[k])*.25*(1-t)))*pull
   if(wave){const d=unit(add(points[i],points[i-1],-1)),a=unit(cross(d,[.3,1,.2])),b=cross(d,a),turns=t*total/(1.6+wave*2.2)*guide.turn*2*Math.PI+phase,size=wave*1.15*ease(0,.3,t);points[i]=add(add(points[i],a,Math.cos(turns)*size),b,Math.sin(turns)*size)}
   points[i]=add(points[i],[wild*.12*t*Math.min(4,total)*.3,0,frizz*.12*t*Math.min(4,total)*.3])
   if(longest>9)points[i]=aside(points[i])
   for(let tries=0;tries<8;tries++){const at=surface(points[i]),room=below(points[i])*.8+.05;if(at.distance>=room-.01)break;points[i]=add(points[i],at.slope,room-at.distance)}
  }
  // Leave out hairs that an ear bent away from the head, and those that would cross the throat.
  if(longest>9&&!wave&&!style.tie&&points.some(q=>q[1]>-7&&surface(q).distance>3||q[1]<-9&&q[2]>-.5&&Math.abs(q[0])<3.8))continue
  strands.push({points,normal:n,shade:own,width:style.width*(.75+.6*random())*fine})
 }
 return strands
}
// Flat ribbons that face away from the head and narrow toward the tip. `bend` gives the direction of light on them.
export function ribbons(strands,{outward}){
 const position=[],normal=[],uv=[],index=[]
 for(const {points,width,shade} of strands){
  const first=position.length/3,n=points.length
  points.forEach((p,i)=>{
   const d=unit(add(points[Math.min(n-1,i+1)],points[Math.max(0,i-1)],-1)),out=unit(outward(p)),side=unit(cross(d,out)),half=width*.5*(1-.85*ease(.45,1,i/(n-1))),face=unit(add(out,d,-dot(out,d)))
   for(const s of [-1,1]){const q=add(p,side,s*half);position.push(...q);normal.push(...unit(add(face,side,s*.55)));uv.push(shade,i/(n-1))}
   if(i<n-1){const a=first+2*i;index.push(a,a+2,a+1,a+1,a+2,a+3)}
  })
 }
 return {position,normal,uv,index}
}
