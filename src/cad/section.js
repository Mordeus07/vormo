import {circleThrough} from './brep.js'
import {size,sub} from './surfaces.js'

const axes={x:0,y:1,z:2}
// Drawing plane of each cut, seen from its positive side: [axis, sign] for across and for up.
const views={x:[[2,-1],[1,1]],y:[[0,1],[2,-1]],z:[[0,1],[1,1]]}
export function parsePlane(text){
 const hit=/^([xyz])=(-?(?:\d+(?:\.\d*)?|\.\d+))(mm|cm|m)?$/.exec(text)
 if(!hit)throw Error('Write the plane as x=0, y=12mm or z=-3cm')
 return {axis:hit[1],at:Number(hit[2])*({mm:.001,cm:.01,m:1}[hit[3]||'m'])}
}
// Outlines of one solid in a plane, as closed loops of drawing coordinates in metres.
function outlines({position,index},{axis,at}){
 const k=axes[axis],[[across,sx],[up,sy]]=views[axis],segments=[],names=new Map()
 let lo=Infinity,hi=-Infinity
 for(const x of position){if(x<lo)lo=x;if(x>hi)hi=x}
 const scale=hi-lo
 // A plane that runs exactly along a face would find nothing definite, so vertices on it count as just above it.
 const side=v=>position[3*v+k]-at>=0
 const crossing=(a,b)=>{
  if(a>b)[a,b]=[b,a]
  const key=a+':'+b
  if(!names.has(key)){
   const da=position[3*a+k]-at,db=position[3*b+k]-at,t=da/(da-db),p=[0,1,2].map(i=>position[3*a+i]+(position[3*b+i]-position[3*a+i])*t)
   names.set(key,[p[across]*sx,p[up]*sy,0])
  }
  return names.get(key)
 }
 for(let i=0;i<index.length;i+=3){
  const v=[index[i],index[i+1],index[i+2]],s=v.map(side)
  if(s[0]===s[1]&&s[1]===s[2])continue
  const lone=s[0]===s[1]?2:s[0]===s[2]?1:0,a=v[lone],b=v[(lone+1)%3],c=v[(lone+2)%3],p=crossing(a,b),q=crossing(a,c)
  segments.push(s[lone]?[p,q]:[q,p])
 }
 // Join segments by position, because neighboring triangles can use different vertex numbers for one point.
 const key=p=>Math.round(p[0]/scale*1e7)+','+Math.round(p[1]/scale*1e7),from=new Map()
 for(const segment of segments){
  if(size(sub(segment[1],segment[0]))<scale*1e-9)continue
  const id=key(segment[0]);if(!from.has(id))from.set(id,[]);from.get(id).push(segment)
 }
 const loops=[]
 for(const starts of from.values())while(starts.length){
  const first=starts.pop(),loop=[first[0]];let end=first[1]
  for(let guard=0;guard<1e6&&key(end)!==key(first[0]);guard++){
   const next=from.get(key(end))?.pop()
   if(!next)break
   loop.push(end);end=next[1]
  }
  if(key(end)===key(first[0])&&loop.length>2)loops.push(loop)
 }
 return loops.map(loop=>{
  // Points inside a flat facet say nothing new, and they lie beside the circle that the corners share.
  const kept=[]
  for(const p of loop){while(kept.length>1&&distanceToLine(kept.at(-1),kept.at(-2),p)<scale*3e-7)kept.pop();kept.push(p)}
  while(kept.length>3&&distanceToLine(kept.at(-1),kept.at(-2),kept[0])<scale*3e-7)kept.pop()
  while(kept.length>3&&distanceToLine(kept[0],kept.at(-1),kept[1])<scale*3e-7)kept.shift()
  return simplify(kept,scale*2e-6)
 })
}
const area=loop=>loop.reduce((sum,p,i)=>{const q=loop[(i+1)%loop.length];return sum+p[0]*q[1]-q[0]*p[1]},0)/2
// Replace runs of short segments by lines and arcs. A piece is {a, b} or {a, b, center, radius, sweep}.
function simplify(loop,tolerance){
 const whole=circleThrough([...loop,loop[0]],true,tolerance*4)
 if(whole&&loop.length>=12)return {circle:{center:whole.center,radius:whole.radius},area:Math.sign(area(loop))*Math.PI*whole.radius**2,points:loop}
 // Begin where the longest segment starts, so that no arc is cut in two.
 const n=loop.length,step=i=>size(sub(loop[(i+1)%n],loop[i]))
 let first=0
 for(let i=1;i<n;i++)if(step(i)>step(first)*(1+1e-9))first=i
 const p=[...loop.slice(first),...loop.slice(0,first),loop[first]],pieces=[]
 for(let i=0;i<n;){
  let j=i+1,k=i+3,arc=null
  while(j<n&&p.slice(i+1,j+1).every(q=>distanceToLine(q,p[i],p[j+1])<=tolerance))j++
  while(k<=n){
   const steps=p.slice(i,k+1),found=circleThrough(steps,false,tolerance*4)
   // The corners of a rectangle share a circle too. An arc turns a little at every step, and its steps are alike.
   const lengths=steps.slice(1).map((q,m)=>size(sub(q,steps[m]))),usual=lengths.slice().sort((x,y)=>x-y)[lengths.length>>1]
   if(!found||lengths.some(x=>x>usual*1.6)||steps.some((q,m)=>m&&m<steps.length-1&&turnAt(steps[m-1],q,steps[m+1])>.3))break
   arc={found,end:k};k++
  }
  if(arc&&arc.end>j+1){
   const {center,radius}=arc.found,a=p[i],b=p[arc.end],mid=p[i+Math.floor((arc.end-i)/2)],angle=q=>Math.atan2(q[1]-center[1],q[0]-center[0]),left=(mid[0]-a[0])*(b[1]-a[1])-(mid[1]-a[1])*(b[0]-a[0])>0
   let sweep=angle(b)-angle(a)
   if(left)while(sweep<=0)sweep+=2*Math.PI
   else while(sweep>=0)sweep-=2*Math.PI
   pieces.push({a,b,center,radius,sweep});i=arc.end
  }else{pieces.push({a:p[i],b:p[j]});i=j}
 }
 return {pieces,area:area(loop),points:loop}
}
const turnAt=(a,b,c)=>{const u=sub(b,a),v=sub(c,b);return Math.abs(Math.atan2(u[0]*v[1]-u[1]*v[0],u[0]*v[0]+u[1]*v[1]))}
function distanceToLine(p,a,b){
 const u=sub(b,a),l=size(u),v=sub(p,a),t=(v[0]*u[0]+v[1]*u[1])/(l*l)
 return l<1e-15?size(v):t<0||t>1?Infinity:Math.abs(u[0]*v[1]-u[1]*v[0])/l
}
export function section(solids,plane){
 const parts=solids.map(solid=>({id:solid.id,color:solid.color,loops:outlines(solid,plane)})).filter(part=>part.loops.length)
 const all=parts.flatMap(part=>part.loops.flatMap(loop=>loop.circle?[-1,1].map(s=>[loop.circle.center[0]+s*loop.circle.radius,loop.circle.center[1]+s*loop.circle.radius]):loop.points))
 if(!all.length)return {parts,bounds:null}
 const bounds=[0,1].map(k=>[Math.min(...all.map(p=>p[k])),Math.max(...all.map(p=>p[k]))])
 return {parts,bounds}
}
const mm=x=>Math.round(x*1e6)/1e3
export const describeSection=({parts,bounds})=>({size:bounds?bounds.map(([a,b])=>mm(b-a)):null,parts:parts.map(({id,loops})=>({part:id,areaMm2:Math.round(Math.abs(loops.reduce((sum,loop)=>sum+loop.area,0))*1e9)/1e3,outlines:loops.length,
 ...(loops.some(loop=>loop.circle)?{circles:loops.filter(loop=>loop.circle).map(({circle})=>({diameterMm:mm(2*circle.radius),centerMm:circle.center.slice(0,2).map(mm)}))}:{})}))})
// A DXF drawing in millimetres. Every part has its own layer, and circles and arcs stay circles and arcs.
export function sectionDxf({parts}){
 const out=['0','SECTION','2','HEADER','9','$INSUNITS','70','4','0','ENDSEC','0','SECTION','2','ENTITIES'],put=(...items)=>out.push(...items.map(String))
 for(const {id,loops} of parts)for(const {circle,pieces} of loops){
  if(circle)put(0,'CIRCLE',8,id,10,mm(circle.center[0]),20,mm(circle.center[1]),30,0,40,mm(circle.radius))
  else for(const {a,b,center,radius,sweep} of pieces){
   if(!center){put(0,'LINE',8,id,10,mm(a[0]),20,mm(a[1]),30,0,11,mm(b[0]),21,mm(b[1]),31,0);continue}
   const degrees=q=>((Math.atan2(q[1]-center[1],q[0]-center[0])*180/Math.PI)+360)%360,[from,to]=sweep>0?[a,b]:[b,a]
   put(0,'ARC',8,id,10,mm(center[0]),20,mm(center[1]),30,0,40,mm(radius),50,degrees(from).toFixed(6),51,degrees(to).toFixed(6))
  }
 }
 put(0,'ENDSEC',0,'EOF')
 return out.join('\n')+'\n'
}
// A readable drawing with the outer dimensions and the diameters of round holes.
export function sectionSvg({parts,bounds},title){
 const [[x0,x1],[y0,y1]]=bounds.map(range=>range.map(x=>x*1000)),w=x1-x0,h=y1-y0,font=Math.max(w,h)*.028,pad=font*5,f=x=>Number(x.toFixed(4)),X=x=>f(x*1000-x0+pad),Y=y=>f(y1-y*1000+pad)
 const escape=text=>text.replace(/[<>&"]/g,c=>'&#'+c.charCodeAt(0)+';'),line=font*.07,shapes=[],labels=[]
 for(const {id,color,loops} of parts){
  const path=loops.map(({circle,pieces})=>{
   if(circle){const {center:[a,b],radius:r}=circle;return 'M'+X(a-r)+' '+Y(b)+'A'+f(r*1000)+' '+f(r*1000)+' 0 1 0 '+X(a+r)+' '+Y(b)+'A'+f(r*1000)+' '+f(r*1000)+' 0 1 0 '+X(a-r)+' '+Y(b)+'Z'}
   return 'M'+X(pieces[0].a[0])+' '+Y(pieces[0].a[1])+pieces.map(({b,radius,sweep})=>radius?'A'+f(radius*1000)+' '+f(radius*1000)+' 0 '+(Math.abs(sweep)>Math.PI?1:0)+' '+(sweep>0?0:1)+' '+X(b[0])+' '+Y(b[1]):'L'+X(b[0])+' '+Y(b[1])).join('')+'Z'
  }).join('')
  shapes.push('<path d="'+path+'" fill="'+(color||'#c9d0d8')+'" fill-opacity=".45" fill-rule="evenodd" stroke="#111" stroke-width="'+f(line)+'"><title>'+escape(id)+'</title></path>')
  for(const {circle} of loops)if(circle&&circle.radius*2000>font*1.5)labels.push('<text x="'+X(circle.center[0])+'" y="'+f(Y(circle.center[1])+font*.35)+'" text-anchor="middle">⌀'+mm(2*circle.radius)+'</text>')
 }
 const right=pad+w,bottom=pad+h,off=font*1.8,arrow=(a,b,c,d)=>'<path d="M'+f(a)+' '+f(b)+'L'+f(c)+' '+f(d)+'" stroke="#1d4ed8" stroke-width="'+f(line*.7)+'" marker-start="url(#t)" marker-end="url(#t)"/>'
 return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 '+f(w+2*pad)+' '+f(h+2*pad)+'" width="'+f(w+2*pad)+'mm" height="'+f(h+2*pad)+'mm" font-family="sans-serif" font-size="'+f(font)+'"><rect width="100%" height="100%" fill="#fff"/><defs><marker id="t" markerWidth="8" markerHeight="8" refX="4" refY="4" orient="auto"><path d="M1 7L7 1" stroke="#1d4ed8"/></marker></defs>'+
  shapes.join('')+labels.join('')+'<g fill="#1d4ed8">'+arrow(pad,bottom+off,right,bottom+off)+'<text x="'+f(pad+w/2)+'" y="'+f(bottom+off+font*1.2)+'" text-anchor="middle">'+f(Math.round(w*1000)/1000)+'</text>'+arrow(right+off,pad,right+off,bottom)+'<text transform="translate('+f(right+off+font*1.2)+' '+f(pad+h/2)+') rotate(-90)" text-anchor="middle">'+f(Math.round(h*1000)/1000)+'</text></g><text x="'+f(pad)+'" y="'+f(font*1.6)+'">'+escape(title)+' (mm)</text></svg>\n'
}
