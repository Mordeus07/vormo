import {BufferAttribute,BufferGeometry} from 'three'

export class UnwrapError extends Error{constructor(message,details={}){super(message);this.details=details}}

// Copy a geometry so that every corner gets its own coordinates. `corner(i)` returns {key,uv} for triangle corner i.
// Corners of one vertex with the same key share a new vertex. `userData.source` maps new vertices to old ones.
function split(geometry,corner){
 const index=geometry.index,count=(index||geometry.attributes.position).count,seen=new Map(),source=[],uv=[],order=[]
 for(let i=0;i<count;i++){
  const vertex=index?index.getX(i):i,{key,uv:at}=corner(i),name=vertex+'/'+key
  if(!seen.has(name)){seen.set(name,source.length);source.push(vertex);uv.push(...at)}
  order.push(seen.get(name))
 }
 return copyCorners(geometry,source,uv,order)
}
function copyCorners(geometry,source,uv,order){
 const result=new BufferGeometry()
 for(const [name,attribute] of Object.entries(geometry.attributes)){
  if(name==='uv')continue
  const n=attribute.itemSize,from=attribute.array,array=new Float32Array(source.length*n)
  for(let i=0;i<source.length;i++)for(let k=0;k<n;k++)array[i*n+k]=from[source[i]*n+k]
  result.setAttribute(name,new BufferAttribute(array,attribute.itemSize))
 }
 result.setAttribute('uv',new BufferAttribute(Float32Array.from(uv),2))
 result.setIndex(order)
 result.userData.source=source
 return result
}
function readTriangles(geometry){
 const p=geometry.attributes.position,index=geometry.index,count=(index||p).count,points=[],normals=[],areas=[]
 for(let i=0;i<count;i++){const v=index?index.getX(i):i;points.push([p.getX(v),p.getY(v),p.getZ(v)])}
 for(let i=0;i<count;i+=3){
  const [a,b,c]=points.slice(i,i+3),u=b.map((x,k)=>x-a[k]),v=c.map((x,k)=>x-a[k])
  const n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]],length=Math.hypot(...n)
  areas.push(length/2);normals.push(length>0?n.map(x=>x/length):[0,0,1])
 }
 return {points,normals,areas}
}
// Project the image from the six sides of the part. `tile` repeats it at a real size, otherwise it fits each side.
// Every dense part comes through here, so this works on plain numbers.
export function projectUV(geometry,{tile}){
 geometry.computeBoundingBox()
 const {min,max}=geometry.boundingBox,lo=min.toArray(),size=max.toArray().map((x,k)=>Math.max(x-lo[k],1e-9)),index=geometry.index,place=geometry.attributes.position,count=(index||place).count,p=new Float64Array(3*place.count)
 for(let i=0;i<place.count;i++){p[3*i]=place.getX(i);p[3*i+1]=place.getY(i);p[3*i+2]=place.getZ(i)}
 // [across axis, sign, up axis, sign] for each side, as seen from outside with Y up.
 const sides=[[2,-1,1,1],[2,1,1,1],[0,1,2,-1],[0,1,2,1],[0,1,1,1],[0,-1,1,1]]
 const at=(value,axis,sign)=>tile?sign*(value-lo[axis]-size[axis]/2)/tile:sign>0?(value-lo[axis])/size[axis]:1-(value-lo[axis])/size[axis]
 const names=new Int32Array(6*place.count).fill(-1),source=[],uv=[],order=new Array(count)
 for(let i=0;i<count;i+=3){
  const v=[0,1,2].map(k=>index?index.getX(i+k):i+k),[a,b,c]=v.map(q=>3*q),ux=p[b]-p[a],uy=p[b+1]-p[a+1],uz=p[b+2]-p[a+2],vx=p[c]-p[a],vy=p[c+1]-p[a+1],vz=p[c+2]-p[a+2]
  let x=uy*vz-uz*vy,y=uz*vx-ux*vz,z=ux*vy-uy*vx;const length=Math.hypot(x,y,z);if(length>0){x/=length;y/=length;z/=length}else{x=y=0;z=1}
  const ax=Math.abs(x),ay=Math.abs(y),az=Math.abs(z);let axis=ay>ax+1e-6?1:0;if(az>(axis?ay:ax)+1e-6)axis=2
  const side=2*axis+((axis===0?x:axis===1?y:z)>=0?0:1),[across,s,up,t]=sides[side]
  for(let k=0;k<3;k++){
   const name=6*v[k]+side;let id=names[name]
   if(id<0){id=names[name]=source.length;source.push(v[k]);const q=3*v[k],w=at(p[q+up],up,t);uv.push(at(p[q+across],across,s)+(tile?.5:0),tile?.5-w:1-w)}
   order[i+k]=id
  }
 }
 return copyCorners(geometry,source,uv,order)
}

// Keep the direction in which a shape was made, such as around a cylinder or along a sweep, at a real size.
// Each separate piece of the surface, such as a cap, gets its own scale.
export function wrapUV(geometry,{tile}){
 const p=geometry.attributes.position,uv=geometry.attributes.uv,n=geometry.attributes.normal,index=geometry.index,count=(index||p).count,at=i=>index?index.getX(i):i
 if(!uv)return projectUV(geometry,{tile})
 const parent=Int32Array.from({length:p.count},(_,i)=>i),find=i=>{while(parent[i]!==i)i=parent[i]=parent[parent[i]];return i}
 for(let i=0;i<count;i+=3){const a=find(at(i));for(const k of [1,2])parent[find(at(i+k))]=a}
 const pieces=new Map(),point=i=>[p.getX(i),p.getY(i),p.getZ(i)]
 for(let i=0;i<count;i+=3){
  const [a,b,c]=[at(i),at(i+1),at(i+2)],id=find(a),e1=point(b).map((x,k)=>x-point(a)[k]),e2=point(c).map((x,k)=>x-point(a)[k])
  const du1=uv.getX(b)-uv.getX(a),dv1=uv.getY(b)-uv.getY(a),du2=uv.getX(c)-uv.getX(a),dv2=uv.getY(c)-uv.getY(a),det=du1*dv2-du2*dv1
  if(!pieces.has(id))pieces.set(id,{u:0,v:0,area:0,hand:0,first:new Map(),last:new Map()})
  if(Math.abs(det)<1e-14)continue
  const du=e1.map((x,k)=>(x*dv2-e2[k]*dv1)/det),dv=e1.map((x,k)=>(e2[k]*du1-x*du2)/det)
  const cross=[du[1]*dv[2]-du[2]*dv[1],du[2]*dv[0]-du[0]*dv[2],du[0]*dv[1]-du[1]*dv[0]],area=Math.abs(det),piece=pieces.get(id)
  piece.u+=Math.hypot(...du)*area;piece.v+=Math.hypot(...dv)*area;piece.area+=area
  piece.hand+=(cross[0]*n.getX(a)+cross[1]*n.getY(a)+cross[2]*n.getZ(a))*area
 }
 // A closed loop repeats the image a whole number of times, so that its ends meet.
 const {min,max}=(geometry.computeBoundingBox(),geometry.boundingBox),near=min.distanceTo(max)*1e-5
 for(let i=0;i<p.count;i++){
  const piece=pieces.get(find(i)),row=Math.round(uv.getY(i)*1e4)
  if(uv.getX(i)<1e-6)piece?.first.set(row,point(i))
  else if(uv.getX(i)>1-1e-6)piece?.last.set(row,point(i))
 }
 const out=new Float32Array(p.count*2)
 for(const piece of pieces.values()){
  const wide=piece.area?piece.u/piece.area/tile:1,tall=piece.area?piece.v/piece.area/tile:1,meets=[...piece.first].filter(([row])=>piece.last.has(row))
  const loop=meets.length>1&&meets.every(([row,q])=>Math.hypot(...q.map((x,k)=>x-piece.last.get(row)[k]))<near)
  piece.scale=[loop?Math.max(1,Math.round(wide)):wide,tall];piece.flip=piece.hand<0
 }
 for(let i=0;i<p.count;i++){
  const {scale,flip}=pieces.get(find(i))||{scale:[1,1]},u=uv.getX(i)
  out[2*i]=(flip?1-u:u)*scale[0];out[2*i+1]=(1-uv.getY(i))*scale[1]
 }
 const result=geometry.clone()
 result.userData={...geometry.userData}
 result.setAttribute('uv',new BufferAttribute(out,2))
 return result
}

const coneLimit=Math.cos(42*Math.PI/180),atlasSize=1024
// Cut the surface into nearly flat charts and pack them without overlap into one square.
export function unwrap(geometry,{margin=6}={}){
 const {points,normals,areas}=readTriangles(geometry),count=areas.length
 if(count>60000)throw new UnwrapError('Unwrapping accepts up to 60000 triangles',{triangles:count})
 geometry.computeBoundingBox()
 const {min,max}=geometry.boundingBox,scale=min.distanceTo(max)||1,names=new Map()
 const weld=points.map(p=>{const key=p.map(x=>Math.round(x/scale*1e6)).join();if(!names.has(key))names.set(key,names.size);return names.get(key)})
 const edges=new Map(),neighbors=Array.from({length:count},()=>[])
 for(let t=0;t<count;t++)for(let k=0;k<3;k++){
  const a=weld[3*t+k],b=weld[3*t+(k+1)%3],key=a<b?a+':'+b:b+':'+a
  for(const other of edges.get(key)||[]){neighbors[t].push(other);neighbors[other].push(t)}
  edges.set(key,[...(edges.get(key)||[]),t])
 }
 // Grow each chart from its largest free triangle while faces stay inside a cone around the seed.
 const chartOf=new Int32Array(count).fill(-1),charts=[],dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
 for(const seed of [...areas.keys()].sort((a,b)=>areas[b]-areas[a]||a-b)){
  if(chartOf[seed]>=0)continue
  const id=charts.length,axis=normals[seed],list=[seed]
  chartOf[seed]=id
  for(let i=0;i<list.length;i++)for(const next of neighbors[list[i]])if(chartOf[next]<0&&dot(normals[next],axis)>=coneLimit){chartOf[next]=id;list.push(next)}
  charts.push({axis,list})
 }
 // A chart that folds over itself in projection, such as a spiral, is cut in half until it lies flat.
 const flat=[]
 for(const pending=charts.slice();pending.length;){
  const chart=pending.pop(),placed=project(chart,points)
  if(chart.list.length>1&&folds(placed,chart.list.length)){
   const middle=t=>placed[t*3][chart.wide]+placed[t*3+1][chart.wide]+placed[t*3+2][chart.wide]
   const width=[0,1].map(k=>Math.max(...placed.map(p=>p[k]))-Math.min(...placed.map(p=>p[k])));chart.wide=width[0]>=width[1]?0:1
   const order=chart.list.map((t,i)=>[middle(i),t]).sort((a,b)=>a[0]-b[0]).map(([,t])=>t),half=order.length>>1
   pending.push({axis:chart.axis,list:order.slice(0,half)},{axis:chart.axis,list:order.slice(half)})
  }else flat.push({...chart,placed:tighten(placed)})
 }
 const gap=margin/atlasSize,{size,spots}=pack(flat,gap),uv=new Array(count*3),chartAt=new Array(count)
 let covered=0,stretch=1
 flat.forEach((chart,id)=>{
  const spot=spots[id]
  chart.list.forEach((t,i)=>{
   chartAt[t]=id
   for(let k=0;k<3;k++){const [x,y]=chart.placed[3*i+k];uv[3*t+k]=[spot.x+x*size,1-(spot.y+y*size)]}
   const [a,b,c]=chart.placed.slice(3*i,3*i+3),area=Math.abs((b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]))/2
   covered+=area*size*size
   if(area>0)stretch=Math.max(stretch,areas[t]/area)
  })
 })
 const result=split(geometry,i=>({key:chartAt[Math.floor(i/3)],uv:uv[i]}))
 result.userData.atlas={charts:flat.length,coverage:covered,maxStretch:stretch,marginPixels:margin,atlasPixels:atlasSize}
 return result
}
function project(chart,points){
 const [x,y,z]=chart.axis,helper=Math.abs(y)<.9?[0,1,0]:[0,0,-1]
 let u=[helper[1]*z-helper[2]*y,helper[2]*x-helper[0]*z,helper[0]*y-helper[1]*x]
 const length=Math.hypot(...u);u=u.map(n=>n/length)
 const v=[y*u[2]-z*u[1],z*u[0]-x*u[2],x*u[1]-y*u[0]]
 return chart.list.flatMap(t=>[0,1,2].map(k=>{const p=points[3*t+k];return [p[0]*u[0]+p[1]*u[1]+p[2]*u[2],p[0]*v[0]+p[1]*v[1]+p[2]*v[2]]}))
}
// True when two triangles of a projected chart cover the same spot.
export function folds(placed,count){
 const lo=[0,1].map(k=>placed.reduce((m,p)=>Math.min(m,p[k]),Infinity)),hi=[0,1].map(k=>placed.reduce((m,p)=>Math.max(m,p[k]),-Infinity))
 const cells=Math.max(1,Math.ceil(Math.sqrt(count))),step=[0,1].map(k=>(hi[k]-lo[k])/cells||1),grid=new Map()
 for(let t=0;t<count;t++){
  const p=placed.slice(3*t,3*t+3),from=[0,1].map(k=>Math.floor((Math.min(p[0][k],p[1][k],p[2][k])-lo[k])/step[k])),to=[0,1].map(k=>Math.floor((Math.max(p[0][k],p[1][k],p[2][k])-lo[k])/step[k]))
  for(let i=from[0];i<=to[0];i++)for(let j=from[1];j<=to[1];j++){
   const key=i*100003+j,list=grid.get(key)||[]
   for(const other of list)if(overlap(p,placed.slice(3*other,3*other+3)))return true
   list.push(t);grid.set(key,list)
  }
 }
 return false
}
// Separating axis test that treats shared edges and corners as separate.
function overlap(a,b){
 const extent=Math.max(...[0,1].map(k=>Math.max(...a.map(p=>p[k]),...b.map(p=>p[k]))-Math.min(...a.map(p=>p[k]),...b.map(p=>p[k]))))
 for(const t of [a,b])for(let i=0;i<3;i++){
  const p=t[i],q=t[(i+1)%3],n=[q[1]-p[1],p[0]-q[0]],length=Math.hypot(...n)
  if(length<1e-15)return false
  const along=x=>(x[0]*n[0]+x[1]*n[1])/length,x=a.map(along),y=b.map(along)
  if(Math.min(Math.max(...x),Math.max(...y))-Math.max(Math.min(...x),Math.min(...y))<=extent*1e-4)return false
 }
 return true
}
// Rotate a chart to its smallest bounding rectangle, standing on its long side.
function tighten(placed){
 let best
 for(let degrees=0;degrees<90;degrees+=5){
  const c=Math.cos(degrees*Math.PI/180),s=Math.sin(degrees*Math.PI/180)
  let x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity
  for(const [x,y] of placed){const u=x*c-y*s,v=x*s+y*c;if(u<x0)x0=u;if(u>x1)x1=u;if(v<y0)y0=v;if(v>y1)y1=v}
  const area=(x1-x0)*(y1-y0)
  if(!best||area<best.area*.999)best={area,c,s,x0,x1,y0,y1}
 }
 const {c,s,x0,x1,y0}=best,wide=x1-x0>=best.y1-y0
 return placed.map(([x,y])=>{const u=x*c-y*s-x0,v=x*s+y*c-y0;return wide?[u,v]:[v,x1-x0-u]})
}
function pack(charts,gap){
 const boxes=charts.map(({placed},id)=>({id,w:placed.reduce((m,p)=>Math.max(m,p[0]),0),h:placed.reduce((m,p)=>Math.max(m,p[1]),0)})).sort((a,b)=>b.h-a.h||b.w-a.w||a.id-b.id)
 const layout=size=>{
  const spots=[]
  let x=gap,y=gap,row=0
  for(const {id,w,h} of boxes){
   if(x+w*size+gap>1){x=gap;y+=row+gap;row=0}
   if(x+w*size+gap>1||y+h*size+gap>1)return null
   spots[id]={x,y};x+=w*size+gap;row=Math.max(row,h*size)
  }
  return spots
 }
 let low=0,high=1/Math.max(...boxes.map(b=>Math.max(b.w,b.h)),1e-12),spots=null
 for(let i=0;i<40;i++){const middle=(low+high)/2,trial=layout(middle);if(trial){low=middle;spots=trial}else high=middle}
 if(!spots)throw new UnwrapError('The charts do not fit into one atlas. Use a smaller margin or fewer faces',{charts:charts.length})
 return {size:low,spots}
}
