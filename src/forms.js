import {BufferGeometry,CatmullRomCurve3,Float32BufferAttribute,Quaternion,ShapeUtils,Vector2,Vector3} from 'three'

const epsilon=1e-7
const v3=p=>new Vector3(...p)
const distance=(a,b)=>Math.hypot(...a.map((value,i)=>value-b[i]))
export class FormError extends Error{
 constructor(message,details={}){super(message);this.details=details}
}
function ensure(condition,message,details){if(!condition)throw new FormError(message,details)}
function cross(a,b,c){return (b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0])}
function intersects(a,b,c,d){
 const boundsOverlap=[0,1].every(i=>Math.min(a[i],b[i])<=Math.max(c[i],d[i])+epsilon&&Math.min(c[i],d[i])<=Math.max(a[i],b[i])+epsilon)
 if(!boundsOverlap)return false
 const ab=cross(a,b,c),ab2=cross(a,b,d),cd=cross(c,d,a),cd2=cross(c,d,b)
 const tol=epsilon*Math.max(distance(a,b),distance(c,d))
 const same=(x,y)=>(x>tol&&y>tol)||(x< -tol&&y< -tol)
 return !same(ab,ab2)&&!same(cd,cd2)
}
export const maxOutline=512
// `open` is false for a closed outline, true for a strip with increasing X and 'free' for any strip that does not cross itself.
export function validateSection(points,open,details={}){
 ensure(points.length>=(open?2:3)&&points.length<=maxOutline,'Use '+(open?'2':'3')+' to '+maxOutline+' distinct vertices per profile',details)
 ensure(points.every(p=>p.every(value=>Math.abs(value)<=10000)),'Profile coordinates are out of range',details)
 const n=points.length,edges=open?n-1:n
 for(let i=0;i<edges;i++){
  const next=(i+1)%n
  ensure(distance(points[i],points[next])>epsilon,'Profile contains a collapsed edge',{...details,edge:i})
  if(open===true)ensure(points[next][0]-points[i][0]>epsilon,'A section with vertical thickness must run left to right with increasing X. Write thickness 2mm along normal for a panel that wraps around',{...details,edge:i})
 }
 if(open===true)return
 const crossing=findCrossing(points,edges)
 if(open){ensure(!crossing,'The section crosses itself',{...details,edges:crossing});return}
 const area=points.reduce((sum,a,i)=>{
  const b=points[(i+1)%n]
  return sum+a[0]*b[1]-b[0]*a[1]
 },0)
 ensure(!crossing,'Closed profile has intersecting edges',{...details,edges:crossing})
 ensure(Math.abs(area)>epsilon**2,'Closed profile has zero area',details)
 ensure(area>0,'Closed profile points must be counterclockwise',{...details,signedAreaM2:area/2})
}
// The first pair of edges that touch without being neighbors. Edges are visited from left to right.
function findCrossing(points,edges){
 const n=points.length,list=[]
 for(let i=0;i<edges;i++){const a=points[i],b=points[(i+1)%n];list.push({i,a,b,lo:Math.min(a[0],b[0]),hi:Math.max(a[0],b[0])})}
 list.sort((a,b)=>a.lo-b.lo||a.i-b.i)
 for(let k=0;k<list.length;k++)for(let m=k+1;m<list.length&&list[m].lo<=list[k].hi+epsilon;m++){
  const i=Math.min(list[k].i,list[m].i),j=Math.max(list[k].i,list[m].i)
  if(j-i<2||edges===n&&i===0&&j===n-1)continue
  if(intersects(points[i],points[(i+1)%n],points[j],points[(j+1)%n]))return [i,j]
 }
 return null
}
function sectionSlopes(values,station){
 const secants=station.slice(1).map((z,i)=>(values[i+1]-values[i])/(z-station[i]))
 return values.map((_,i)=>{
  if(i===0)return secants[0]
  if(i===values.length-1)return secants.at(-1)
  const a=secants[i-1],b=secants[i]
  if(a*b<=0)return 0
  const widthA=station[i]-station[i-1],widthB=station[i+1]-station[i]
  const w1=2*widthB+widthA,w2=widthB+2*widthA
  return (w1+w2)/(w1/a+w2/b)
 })
}
function interpolate(a,b,ma,mb,step,t){
 const t2=t*t,t3=t2*t
 return (2*t3-3*t2+1)*a+(t3-2*t2+t)*step*ma+(-2*t3+3*t2)*b+(t3-t2)*step*mb
}

// Keep normals continuous along a strip, while splitting the solid caps and wall creases.
function meshBuilder(){
 const position=[],uv=[],index=[],seams=[],source={skins:[],caps:[]}
 // breaks and rowBreaks list the columns and rows where the surface has a sharp edge.
 function strip(rings,{closed=false,ring=false,reverse=false,breaks=[],rowBreaks=[]}={}){
  const n=rings[0].length,m=n+Number(closed),rows=rings.length
  source.skins.push({grid:rings,closed,ring,reverse})
  const u=[0],distanceAlong=[0]
  for(let i=1;i<m;i++)u.push(u.at(-1)+distance(rings[0][i-1],rings[0][i%n]))
  for(let s=1;s<rows;s++)distanceAlong.push(distanceAlong.at(-1)+distance(rings[s][0],rings[s-1][0]))
  const runs=(count,cuts)=>{
   const at=[0,...cuts.filter(k=>k>0&&k<count-1),count-1]
   return at.slice(1).map((end,i)=>[at[i],end])
  }
  const columns=runs(m,breaks),lines=runs(rows,rowBreaks),starts=lines.map(()=>[])
  lines.forEach(([top,bottom],r)=>columns.forEach(([from,to])=>{
   const first=position.length/3,wide=to-from+1
   starts[r].push({first,wide})
   for(let s=top;s<=bottom;s++)for(let i=from;i<=to;i++){
    position.push(...rings[s][i%n]);uv.push(u[i]/u.at(-1),distanceAlong[s]/distanceAlong.at(-1))
   }
   for(let s=0;s<bottom-top;s++)for(let i=0;i<wide-1;i++){
    const a=first+s*wide+i,b=a+1,c=a+wide+1,d=a+wide
    if(reverse)index.push(a,c,b,a,d,c)
    else index.push(a,b,c,a,c,d)
   }
  }))
  // The first and last columns, and the first and last rows of a ring, are one smooth line cut only for its texture.
  if(closed&&!breaks.includes(0))lines.forEach(([top,bottom],r)=>{
   const a=starts[r][0],b=starts[r].at(-1)
   for(let s=0;s<=bottom-top;s++)seams.push([a.first+s*a.wide,b.first+(s+1)*b.wide-1])
  })
  if(ring&&!rowBreaks.includes(0))columns.forEach((_,k)=>{
   const a=starts[0][k],b=starts.at(-1)[k],last=lines.at(-1)[1]-lines.at(-1)[0]
   for(let i=0;i<a.wide;i++)seams.push([a.first+i,b.first+last*b.wide+i])
  })
 }
 function cap(ring,shape,reverse){
  source.caps.push({ring,reverse})
  const first=position.length/3
  const metrics=[0,1].map(axis=>shape.map(p=>p[axis]))
  const lows=metrics.map(values=>Math.min(...values)),highs=metrics.map(values=>Math.max(...values))
  ring.forEach((p,i)=>{
   position.push(...p)
   uv.push(...shape[i].map((value,axis)=>(value-lows[axis])/Math.max(epsilon,highs[axis]-lows[axis])))
  })
  function boundaryChain(a,b){
   const start=shape[a],end=shape[b],dx=end[0]-start[0],dy=end[1]-start[1]
   const length=Math.hypot(dx,dy),chain=[a]
   let last=0
   for(let i=(a+1)%shape.length;i!==b;i=(i+1)%shape.length){
    const p=shape[i],at=((p[0]-start[0])*dx+(p[1]-start[1])*dy)/length
    if(at<=last||at>=length||Math.abs(cross(start,end,p))>epsilon*length)return null
    chain.push(i);last=at
   }
   return chain.length>1?[...chain,b]:null
  }
  const pending=ShapeUtils.triangulateShape(shape.map(p=>new Vector2(...p)),[])
  while(pending.length){
   const [a,b,c]=pending.pop()
   const order=cross(shape[a],shape[b],shape[c])<0?[c,b,a]:[a,b,c]
   let split=false
   for(let k=0;k<3;k++){
    const chain=boundaryChain(order[k],order[(k+1)%3])
    if(!chain)continue
    for(let i=1;i<chain.length;i++)pending.push([chain[i-1],chain[i],order[(k+2)%3]])
    split=true;break
   }
   if(!split){
    if(reverse)order.reverse()
    index.push(...order.map(i=>i+first))
   }
  }
 }
 function build(){
  const geometry=new BufferGeometry()
  try{
   geometry.setAttribute('position',new Float32BufferAttribute(position,3))
   geometry.setIndex(index)
   geometry.computeVertexNormals()
   const attr=geometry.attributes.normal,vec=new Vector3(),other=new Vector3()
   for(const [a,b] of seams){
    vec.fromBufferAttribute(attr,a).add(other.fromBufferAttribute(attr,b)).normalize()
    attr.setXYZ(a,vec.x,vec.y,vec.z);attr.setXYZ(b,vec.x,vec.y,vec.z)
   }
   return {position,uv,index,normal:Array.from(attr.array),source}
  }finally{geometry.dispose()}
 }
 return {strip,cap,build}
}
const creaseAngle=50*Math.PI/180
// Columns of an outline where it turns sharply. Several outlines of one loft are averaged.
function sharpColumns(outlines,open){
 const n=outlines[0].length,out=[]
 for(let i=open?1:0;i<(open?n-1:n);i++){
  const turn=outlines.reduce((sum,p)=>{
   const a=p[(i+n-1)%n],b=p[i],c=p[(i+1)%n]
   return sum+Math.abs(Math.atan2(cross(a,b,c),(b[0]-a[0])*(c[0]-b[0])+(b[1]-a[1])*(c[1]-b[1])))
  },0)/outlines.length
  if(turn>creaseAngle)out.push(i)
 }
 return out
}
function closedForm(rings,start,end,caps,options={}){
 const builder=meshBuilder()
 builder.strip(rings,{closed:true,...options})
 if(caps){builder.cap(rings[0],start,true);builder.cap(rings.at(-1),end,false)}
 return builder.build()
}
// Move every grid point inward so that each neighboring face keeps the full thickness.
function offsetGrid(rings,thickness){
 const rows=rings.length,columns=rings[0].length,facing=(p,q,r)=>{const a=v3(p);return v3(q).sub(a).cross(v3(r).sub(a)).normalize()}
 const normals=Array.from({length:rows-1},(_,s)=>Array.from({length:columns-1},(_,i)=>{
  const a=rings[s][i],b=rings[s][i+1],c=rings[s+1][i+1],d=rings[s+1][i]
  return [facing(a,c,b),facing(a,d,c)]
 }))
 return rings.map((ring,s)=>ring.map((p,i)=>{
  // Least squares for o with o.n = -thickness on every face around the point.
  const near=[]
  for(const [r,k] of [[s-1,i-1],[s-1,i],[s,i-1],[s,i]])if(normals[r]?.[k])near.push(...normals[r][k].filter(n=>n.lengthSq()>.5))
  const m=[1e-9,0,0,1e-9,0,1e-9],right=[0,0,0]
  for(const {x,y,z} of near){
   m[0]+=x*x;m[1]+=x*y;m[2]+=x*z;m[3]+=y*y;m[4]+=y*z;m[5]+=z*z
   right[0]-=x*thickness;right[1]-=y*thickness;right[2]-=z*thickness
  }
  const [a,b,c,d,e,f]=m,A=d*f-e*e,B=c*e-b*f,C=b*e-c*d,det=a*A+b*B+c*C
  const o=[(A*right[0]+B*right[1]+C*right[2])/det,(B*right[0]+(a*f-c*c)*right[1]+(b*c-a*e)*right[2])/det,(C*right[0]+(b*c-a*e)*right[1]+(a*d-b*b)*right[2])/det]
  const length=Math.hypot(...o)
  ensure(length>0&&length<=thickness*4,'The panel folds too sharply for this thickness',{near:p})
  return p.map((x,k)=>x+o[k])
 }))
}
function checkOffset(rings,inner,thickness){
 for(let s=0;s<rings.length-1;s++)for(let i=0;i<rings[0].length-1;i++){
  const area=grid=>{const a=v3(grid[s][i]);return new Vector3().crossVectors(v3(grid[s+1][i+1]).sub(a),v3(grid[s][i+1]).sub(v3(grid[s+1][i])))}
  ensure(area(rings).dot(area(inner))>0,'The panel curves more tightly than its thickness of '+thickness*1000+' mm allows',{near:rings[s][i]})
 }
}
function openForm(rings,{thickness=0,normal=false,breaks=[]}={}){
 const builder=meshBuilder()
 builder.strip(rings,{reverse:true,breaks})
 if(thickness>0){
  const bottom=normal?offsetGrid(rings,thickness):rings.map(ring=>ring.map(([x,y,z])=>[x,y-thickness,z]))
  if(normal)checkOffset(rings,bottom,thickness)
  builder.strip(bottom,{breaks})
  builder.strip(rings.map((ring,i)=>[ring[0],bottom[i][0]]))
  builder.strip(rings.map((ring,i)=>[bottom[i].at(-1),ring.at(-1)]))
  builder.strip([bottom[0],rings[0]],{reverse:true,breaks})
  builder.strip([bottom.at(-1),rings.at(-1)],{breaks})
 }
 return builder.build()
}
// Strips of road or ribbon, each a grid of points, joined into one mesh with the same thickness downward.
export function makeRibbon(strips,thickness){
 const out={position:[],normal:[],uv:[],index:[]}
 for(const rings of strips){
  const mesh=openForm(rings,{thickness}),first=out.position.length/3
  for(const key of ['position','normal','uv'])for(const x of mesh[key])out[key].push(x)
  for(const i of mesh.index)out.index.push(i+first)
 }
 return out
}
function boundaries(rings,open,closedVolume=false){
 const edges={start:rings[0],end:rings.at(-1)}
 const adjacent={start:rings[1],end:rings.at(-2)}
 if(open){
  edges.left=rings.map(row=>row[0]);edges.right=rings.map(row=>row.at(-1))
  adjacent.left=rings.map(row=>row[1]);adjacent.right=rings.map(row=>row.at(-2))
 }
 return {edges,adjacent,closedVolume}
}
export function makeLoft(sections,{smooth=false,steps=1,open=false,thickness=0,normal=false,flip=false,range,across=1}={}){
 const kind=open&&(normal||!thickness)?'free':open,wraps=kind==='free'&&sections.some(({points})=>points.some((p,i)=>i&&p[0]-points[i-1][0]<=epsilon))
 ensure(sections.length>=2&&sections.length<=24,'Loft requires 2 to 24 sections')
 const n=sections[0].points.length
 for(let i=0;i<sections.length;i++){
  const {id,line,z,points}=sections[i],where={section:id,sectionLine:line}
  ensure(Math.abs(z)<=10000,'Section station is out of range',where)
  ensure(points.length===n,'All sections must have the same number of vertices',{...where,expected:n,actual:points.length})
  ensure(!i||z-sections[i-1].z>epsilon,'Section stations must increase along +Z',where)
  validateSection(points,kind,where)
 }
 const count=(sections.length-1)*steps,verticesPerRing=open?1+(n-1)*across:n
 ensure(count*verticesPerRing<=60000,'Loft sampling budget exceeded',{rings:count+1,verticesPerRing})
 const station=sections.map(section=>section.z)
 const slopes=smooth?Array.from({length:n},(_,i)=>[0,1].map(axis=>sectionSlopes(sections.map(s=>s.points[i][axis]),station))):null
 function rowAt(s,z){
  const a=sections[s],b=sections[s+1],span=b.z-a.z,t=(z-a.z)/span
  const xy=t===0?a.points:t===1?b.points:a.points.map((p,i)=>p.map((value,axis)=>smooth?
   interpolate(value,b.points[i][axis],slopes[i][axis][s],slopes[i][axis][s+1],span,t):
   value+(b.points[i][axis]-value)*t))
  if(t!==0&&t!==1)validateSection(xy,kind,{between:[a.id,b.id],fraction:t})
  if(across===1)return xy.map(p=>[...p,z])
  if(wraps)return refine(xy,across).map(p=>[...p,z])
  const x=xy.map(point=>point[0]),y=xy.map(point=>point[1]),crossSlopes=sectionSlopes(y,x),out=[]
  for(let i=0;i<xy.length-1;i++){
   const span=x[i+1]-x[i]
   for(let k=0;k<across;k++){
    const t=k/across
    out.push([x[i]+span*t,interpolate(y[i],y[i+1],crossSlopes[i],crossSlopes[i+1],span,t),z])
   }
  }
  out.push([...xy.at(-1),z])
  return out
 }
 const [start,end]=range||[station[0],station.at(-1)]
 ensure(start>=station[0]&&end<=station.at(-1)&&end-start>epsilon,'Loft range must increase inside the section stations',
  {range:[start,end],stations:[station[0],station.at(-1)]})
 const interval=z=>Math.min(sections.length-2,station.findLastIndex(value=>value<=z))
 const rings=[rowAt(interval(start),start)]
 for(let s=0;s<sections.length-1;s++){
  const a=sections[s],b=sections[s+1]
  for(let k=0;k<steps;k++){
   const z=a.z+(b.z-a.z)*k/steps
   if(z-start>epsilon&&end-z>epsilon)rings.push(rowAt(s,z))
  }
 }
 rings.push(rowAt(interval(end),end))
 const flat=[rings[0],rings.at(-1)],breaks=sections.every(section=>section.round)?[]:sharpColumns(flat,open)
 const mesh=open?openForm(flip?rings.map(ring=>ring.slice().reverse()):rings,{thickness,normal,breaks:flip?breaks.map(i=>verticesPerRing-1-i).reverse():breaks}):
  closedForm(rings,rings[0].map(p=>p.slice(0,2)),rings.at(-1).map(p=>p.slice(0,2)),true,{breaks})
 return {mesh,...boundaries(rings,open,!open||thickness>0),
  measurements:{stationCount:sections.length,ringCount:rings.length,verticesPerRing,across,interpolation:smooth?'smooth':'linear',rangeM:[start,end],...(thickness>0?{thicknessM:thickness,thicknessAxis:normal?'normal':'Y'}:{})}}
}
// Smooth samples between the points of a section that may turn back on itself.
function refine(points,across){
 const at=[0]
 for(let i=1;i<points.length;i++)at.push(at.at(-1)+Math.sqrt(distance(points[i],points[i-1])))
 const last=points.length-1,slope=points.map((p,i)=>[0,1].map(k=>{
  const a=Math.max(0,i-1),b=Math.min(last,i+1)
  if(b-a<2)return (points[b][k]-points[a][k])/(at[b]-at[a])
  const left=(p[k]-points[a][k])/(at[i]-at[a]),right=(points[b][k]-p[k])/(at[b]-at[i])
  return (left*(at[b]-at[i])+right*(at[i]-at[a]))/(at[b]-at[a])
 })),out=[]
 for(let i=0;i<last;i++)for(let j=0;j<across;j++)
  out.push([0,1].map(k=>interpolate(points[i][k],points[i+1][k],slope[i][k],slope[i+1][k],at[i+1]-at[i],j/across)))
 return [...out,points.at(-1)]
}


// Scale factors spread evenly over the length, with a smooth change between them.
function scaleAlong(list){
 if(!list)return ()=>[1,1]
 if(list.length===1)return ()=>list[0]
 const at=list.map((_,i)=>i/(list.length-1)),slopes=[0,1].map(k=>sectionSlopes(list.map(p=>p[k]),at))
 return t=>{
  const i=Math.min(list.length-2,Math.floor(t*(list.length-1)))
  return [0,1].map(k=>interpolate(list[i][k],list[i+1][k],slopes[k][i],slopes[k][i+1],at[i+1]-at[i],(t-at[i])/(at[i+1]-at[i])))
 }
}
function startFrame(tangent,up){
 const vertical=v3(up||[0,1,0])
 vertical.addScaledVector(tangent,-vertical.dot(tangent))
 if(!up&&vertical.lengthSq()<1e-6){
  vertical.set(0,0,-1);vertical.addScaledVector(tangent,-vertical.dot(tangent))
 }
 ensure(vertical.lengthSq()>1e-12,'Sweep up vector is parallel to the starting tangent')
 return vertical.normalize()
}
export function makeSweep(points,path,{steps=24,twist=0,up,caps=true,scale,closed=false,straight=false,round=false}={}){
 validateSection(points,false)
 ensure(path.length>=(closed?3:2)&&path.length<=maxOutline,'Sweep path needs '+(closed?3:2)+' to '+maxOutline+' points')
 ensure(path.every(p=>p.every(value=>Math.abs(value)<=10000)),'Path coordinates are out of range')
 if(closed&&distance(path[0],path.at(-1))<=epsilon)path=path.slice(0,-1)
 for(let i=1;i<path.length;i++)ensure(distance(path[i],path[i-1])>epsilon,'Sweep path contains a collapsed segment',{pathPoint:i})
 ensure(!closed||Math.abs(twist%360)<1e-9,'A closed sweep needs a twist of 0 or whole turns',{twist})
 const factor=scaleAlong(scale)
 if(closed&&scale)ensure(distance(factor(0),factor(1))<1e-9,'A closed sweep must end with the scale it starts with')
 const sized=(rings,length)=>({mesh:closedForm(rings.list,scaled(points,factor(0)),scaled(points,factor(1)),caps&&!closed,{ring:closed,breaks:round?[]:sharpColumns([points],false),rowBreaks:rings.breaks}),
  ...boundaries(rings.list,false,caps||closed),...(closed?{edges:{},adjacent:{}}:{}),
  measurements:{ringCount:rings.list.length,verticesPerRing:points.length,pathLengthM:length,twistDegrees:twist,capped:caps&&!closed,...(closed?{closedPath:true}:{})}})
 if(straight){
  ensure(!twist,'A straight sweep cannot twist')
  return sized(...miteredRings(points,path,{up,closed,factor}))
 }
 ensure(steps*points.length<=60000,'Sweep sampling budget exceeded',{rings:steps+1,verticesPerRing:points.length})
 const curve=new CatmullRomCurve3(path.map(v3),closed,'centripetal')
 curve.arcLengthDivisions=Math.max(256,steps*8)
 const length=curve.getLength(),rings=[],frames=[],transport=new Quaternion()
 ensure(Number.isFinite(length)&&length>epsilon,'Sweep path length is invalid')
 let tangent=curve.getTangentAt(0).normalize()
 const vertical=startFrame(tangent,up)
 for(let s=0;s<=steps;s++){
  const t=s/steps,center=curve.getPointAt(closed&&s===steps?0:t),next=curve.getTangentAt(closed&&s===steps?0:t).normalize()
  ensure(next.lengthSq()>.9&&tangent.dot(next)>-.995,'Sweep tangent stalled or reversed',{ring:s})
  transport.setFromUnitVectors(tangent,next)
  vertical.applyQuaternion(transport).addScaledVector(next,-vertical.dot(next)).normalize()
  tangent=next
  frames.push({center,tangent:next.clone(),vertical:vertical.clone()})
 }
 // Carried once around a closed path, the frame comes back turned. Spread that angle over the whole length.
 const [first,last]=[frames[0],frames.at(-1)],back=closed?Math.atan2(new Vector3().crossVectors(last.vertical,first.vertical).dot(first.tangent),last.vertical.dot(first.vertical)):0
 frames.forEach(({center,tangent,vertical},s)=>{
  const t=s/steps,horizontal=new Vector3().crossVectors(vertical,tangent).normalize(),angle=twist*t*Math.PI/180+back*t,[sx,sy]=factor(t)
  const u=horizontal.clone().multiplyScalar(Math.cos(angle)).addScaledVector(vertical,Math.sin(angle))
  const v=vertical.clone().multiplyScalar(Math.cos(angle)).addScaledVector(horizontal,-Math.sin(angle))
  rings.push(points.map(([x,y])=>center.clone().addScaledVector(u,x*sx).addScaledVector(v,y*sy).toArray()))
 })
 if(closed)rings[steps]=rings[0]
 return sized({list:rings,breaks:[]},length)
}
const scaled=(points,[x,y])=>points.map(p=>[p[0]*x,p[1]*y])
// Rings at the corners of a polyline, cut on the plane halfway between both directions like a picture frame.
function miteredRings(points,path,{up,closed,factor}){
 const corners=path.map(v3),n=corners.length,lengths=[0]
 for(let i=1;i<n+Number(closed);i++)lengths.push(lengths.at(-1)+corners[i%n].distanceTo(corners[i-1]))
 const total=lengths.at(-1),direction=i=>corners[(i+1)%n].clone().sub(corners[(i+n)%n]).normalize()
 const incoming=i=>i>0?direction(i-1):closed?direction(n-1):direction(0),leaving=i=>i<n-1||closed?direction(i%n):direction(n-2)
 let along=closed?incoming(0):leaving(0)
 const vertical=startFrame(along,up),turn=new Quaternion(),list=[],breaks=[]
 for(let i=0;i<lengths.length;i++){
  const a=i===lengths.length-1&&closed?direction(n-1):incoming(i),b=leaving(i%n===i?i:0),center=corners[i%n],[sx,sy]=factor(lengths[i]/total)
  ensure(a.dot(b)>-.97,'The sweep path turns back too sharply for a mitered corner',{pathPoint:i%n})
  // Bring the frame to the incoming direction, slide the outline to the corner plane, then turn it with the path.
  vertical.applyQuaternion(turn.setFromUnitVectors(along,a)).normalize()
  const side=new Vector3().crossVectors(vertical,a).normalize(),plane=a.clone().add(b).normalize()
  list.push(points.map(([x,y])=>{
   const offset=side.clone().multiplyScalar(x*sx).addScaledVector(vertical,y*sy)
   return offset.addScaledVector(a,-offset.dot(plane)/a.dot(plane)).add(center).toArray()
  }))
  if(a.dot(b)<Math.cos(creaseAngle*.6))breaks.push(i)
  vertical.applyQuaternion(turn.setFromUnitVectors(a,b)).normalize();along=b
 }
 if(closed){
  // The last ring is the first one again, so its frame has to agree.
  const gap=Math.max(...list[0].map((p,k)=>distance(p,list.at(-1)[k])))
  ensure(gap<=1e-6+total*1e-6,'A straight closed path must lie in one plane, or the outline comes back turned',{gapM:gap})
  list[list.length-1]=list[0]
 }
 ensure(list.length*points.length<=60000,'Sweep sampling budget exceeded',{rings:list.length,verticesPerRing:points.length})
 for(let i=1;i<list.length;i++){
  const along=corners[i%n].clone().sub(corners[i-1])
  points.forEach((_,k)=>ensure(v3(list[i][k]).sub(v3(list[i-1][k])).dot(along)>0,'The outline is too wide for a path segment, so two corners cross',{pathPoint:i%n,segmentLengthM:along.length()}))
 }
 return [{list,breaks},total]
}

// --- Panels between curves -----------------------------------------------------
// Evenly spaced points of a curve. The corners of a straight curve are kept.
function sampleCurve({points,straight},steps){
 if(!straight){
  const curve=new CatmullRomCurve3(points.map(v3),false,'centripetal')
  curve.arcLengthDivisions=Math.max(256,steps*8)
  return Array.from({length:steps+1},(_,i)=>i===0?points[0]:i===steps?points.at(-1):curve.getPointAt(i/steps).toArray())
 }
 const at=[0]
 for(let i=1;i<points.length;i++)at.push(at.at(-1)+distance(points[i],points[i-1]))
 const place=t=>{
  const k=Math.min(points.length-2,at.findLastIndex(x=>x<=t)),f=(t-at[k])/(at[k+1]-at[k])
  return points[k].map((x,i)=>x+(points[k+1][i]-x)*f)
 }
 const out=Array.from({length:steps+1},(_,i)=>i===steps?points.at(-1):place(at.at(-1)*i/steps)),taken=new Set([0,steps])
 points.slice(1,-1).forEach((p,i)=>{
  const k=Math.round(at[i+1]/at.at(-1)*steps)
  ensure(!taken.has(k),'A straight curve has more corners than the panel has steps',{steps});taken.add(k);out[k]=p
 })
 return out
}
export function makeCurve(points,straight,details){
 ensure(points.length>=2&&points.length<=maxOutline,'A curve needs 2 to '+maxOutline+' points',details)
 ensure(points.every(p=>p.every(x=>Math.abs(x)<=10000)),'Curve coordinates are out of range',details)
 for(let i=1;i<points.length;i++)ensure(distance(points[i],points[i-1])>epsilon,'The curve contains two equal points',{...details,point:i})
 return {points,straight}
}
const joinGap=1e-4
// A Coons panel between four curves that form a loop, or a ruled panel between two curves.
export function makePatch(curves,{steps=[24,16],bulge=0,thickness=0,flip=false}={}){
 ensure(curves.length===2||curves.length===4,'A patch needs two or four curves',{curves:curves.length})
 const [n,m]=steps,flipped=line=>line.slice().reverse()
 ensure((n+1)*(m+1)<=60000,'Patch sampling budget exceeded',{steps})
 let bottom=sampleCurve(curves[0],n),top,left,right
 if(curves.length===2){
  top=sampleCurve(curves[1],n)
  if(distance(bottom[0],top.at(-1))+distance(bottom.at(-1),top[0])<distance(bottom[0],top[0])+distance(bottom.at(-1),top.at(-1)))top=flipped(top)
  const between=(a,b)=>Array.from({length:m+1},(_,j)=>a.map((x,k)=>x+(b[k]-x)*j/m))
  left=between(bottom[0],top[0]);right=between(bottom.at(-1),top.at(-1))
 }else{
  const names=curves.map(curve=>curve.id),lines=[bottom,sampleCurve(curves[1],m),sampleCurve(curves[2],n),sampleCurve(curves[3],m)]
  const ends=(p,line)=>Math.min(distance(p,line[0]),distance(p,line.at(-1)))
  if(ends(lines[0].at(-1),lines[1])>ends(lines[0][0],lines[1]))lines[0]=flipped(lines[0])
  for(let i=1;i<4;i++)if(distance(lines[i-1].at(-1),lines[i][0])>distance(lines[i-1].at(-1),lines[i].at(-1)))lines[i]=flipped(lines[i])
  for(let i=0;i<4;i++){
   const next=(i+1)%4,gap=distance(lines[i].at(-1),lines[next][0])
   ensure(gap<=joinGap,'The curves '+names[i]+' and '+names[next]+' do not meet',{gapM:gap,ends:[lines[i].at(-1),lines[next][0]]})
   lines[next][0]=lines[i].at(-1)
  }
  bottom=lines[0];right=lines[1];top=flipped(lines[2]);left=flipped(lines[3])
 }
 const grid=Array.from({length:m+1},(_,j)=>Array.from({length:n+1},(_,i)=>{
  if(j===0)return bottom[i]
  if(j===m)return top[i]
  if(i===0)return left[j]
  if(i===n)return right[j]
  const u=i/n,v=j/m
  return [0,1,2].map(k=>(1-v)*bottom[i][k]+v*top[i][k]+(1-u)*left[j][k]+u*right[j][k]
   -(1-u)*(1-v)*bottom[0][k]-u*(1-v)*bottom[n][k]-(1-u)*v*top[0][k]-u*v*top[n][k])
 }))
 if(bulge){
  const normals=grid.map((row,j)=>row.map((_,i)=>{
   const du=v3(grid[j][Math.min(n,i+1)]).sub(v3(grid[j][Math.max(0,i-1)])),dv=v3(grid[Math.min(m,j+1)][i]).sub(v3(grid[Math.max(0,j-1)][i]))
   return du.cross(dv).normalize()
  }))
  grid.forEach((row,j)=>row.forEach((p,i)=>{
   const u=i/n,v=j/m,amount=bulge*16*u*(1-u)*v*(1-v)*(flip?-1:1)
   if(amount)row[i]=v3(p).addScaledVector(normals[j][i],amount).toArray()
  }))
 }
 // openForm expects columns that run the other way around when the outside faces the viewer.
 const rings=flip?grid:grid.map(flipped)
 const row=j=>grid[j],column=i=>grid.map(line=>line[i])
 return {mesh:openForm(rings,{thickness,normal:true}),closedVolume:thickness>0,
  edges:{start:row(0),right:column(n),end:row(m),left:column(0)},adjacent:{start:row(1),right:column(n-1),end:row(m-1),left:column(1)},
  measurements:{ringCount:m+1,verticesPerRing:n+1,...(bulge?{bulgeM:bulge}:{}),...(thickness>0?{thicknessM:thickness,thicknessAxis:'normal'}:{})}}
}
export function compareSeams(a,b,nextA,nextB){
 if(a.length!==b.length)return {sameCount:false,samples:[a.length,b.length]}
 const score=sample=>Math.max(...a.map((p,i)=>distance(p,sample[i])))
 const forward=score(b),backward=score(b.slice().reverse()),reversed=backward<forward
 const result={sameCount:true,samples:[a.length,b.length],maxGapM:Math.min(forward,backward),reversed}
 if(!nextA||!nextB)return result
 const angles=a.map((p,i)=>{
  const j=reversed?b.length-1-i:i
  const axis=v3(a[Math.min(i+1,a.length-1)]).sub(v3(a[Math.max(i-1,0)])).normalize()
  const u=v3(nextA[i]).sub(v3(p)),v=v3(nextB[j]).sub(v3(b[j]))
  u.addScaledVector(axis,-u.dot(axis));v.addScaledVector(axis,-v.dot(axis))
  if(u.lengthSq()<epsilon**2||v.lengthSq()<epsilon**2)return null
  return Math.acos(Math.max(-1,Math.min(1,-u.normalize().dot(v.normalize()))))*180/Math.PI
 })
 return {...result,maxTangentAngleDeg:angles.some(n=>n===null)?null:Math.max(...angles)}
}

