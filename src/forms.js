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
export function validateSection(points,open,details={}){
 ensure(points.length>=(open?2:3)&&points.length<=64,'Use '+(open?'2':'3')+' to 64 distinct vertices per profile',details)
 ensure(points.every(p=>p.every(value=>Math.abs(value)<=10000)),'Profile coordinates are out of range',details)
 const n=points.length,edges=open?n-1:n
 for(let i=0;i<edges;i++){
  const next=(i+1)%n
  ensure(distance(points[i],points[next])>epsilon,'Profile contains a collapsed edge',{...details,edge:i})
  if(open)ensure(points[next][0]-points[i][0]>epsilon,'An open loft section must run left to right with strictly increasing X',{...details,edge:i})
 }
 if(open)return
 const area=points.reduce((sum,a,i)=>{
  const b=points[(i+1)%n]
  return sum+a[0]*b[1]-b[0]*a[1]
 },0)
 for(let i=0;i<n;i++)for(let j=i+2;j<n;j++){
  if(i===0&&j===n-1)continue
  ensure(!intersects(points[i],points[(i+1)%n],points[j],points[(j+1)%n]),
   'Closed profile has intersecting edges',{...details,edges:[i,j]})
 }
 ensure(Math.abs(area)>epsilon**2,'Closed profile has zero area',details)
 ensure(area>0,'Closed profile points must be counterclockwise',{...details,signedAreaM2:area/2})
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
 const position=[],uv=[],index=[],seams=[]
 function strip(rings,{closed=false,reverse=false}={}){
  const n=rings[0].length,m=n+Number(closed),first=position.length/3
  const u=[0]
  for(let i=1;i<m;i++)u.push(u.at(-1)+distance(rings[0][i-1],rings[0][i%n]))
  const distanceAlong=[0]
  for(let s=1;s<rings.length;s++)distanceAlong.push(distanceAlong.at(-1)+distance(rings[s][0],rings[s-1][0]))
  for(let s=0;s<rings.length;s++){
   for(let i=0;i<m;i++){
    position.push(...rings[s][i%n]);uv.push(u[i]/u.at(-1),distanceAlong[s]/distanceAlong.at(-1))
   }
   if(closed)seams.push([first+s*m,first+s*m+n])
  }
  for(let s=0;s<rings.length-1;s++)for(let i=0;i<m-1;i++){
   const a=first+s*m+i,b=a+1,c=a+m+1,d=a+m
   if(reverse)index.push(a,c,b,a,d,c)
   else index.push(a,b,c,a,c,d)
  }
 }
 function cap(ring,shape,reverse){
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
   return {position,uv,index,normal:Array.from(attr.array)}
  }finally{geometry.dispose()}
 }
 return {strip,cap,build}
}
function closedForm(rings,start,end,caps){
 const builder=meshBuilder()
 builder.strip(rings,{closed:true})
 if(caps){builder.cap(rings[0],start,true);builder.cap(rings.at(-1),end,false)}
 return builder.build()
}
function openForm(rings,thickness){
 const builder=meshBuilder()
 builder.strip(rings,{reverse:true})
 if(thickness>0){
  const bottom=rings.map(ring=>ring.map(([x,y,z])=>[x,y-thickness,z]))
  builder.strip(bottom)
  builder.strip(rings.map((ring,i)=>[ring[0],bottom[i][0]]))
  builder.strip(rings.map((ring,i)=>[bottom[i].at(-1),ring.at(-1)]))
  builder.strip([bottom[0],rings[0]],{reverse:true})
  builder.strip([bottom.at(-1),rings.at(-1)])
 }
 return builder.build()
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
export function makeLoft(sections,{smooth=false,steps=1,open=false,thickness=0,range,across=1}={}){
 ensure(sections.length>=2&&sections.length<=24,'Loft requires 2 to 24 sections')
 const n=sections[0].points.length
 for(let i=0;i<sections.length;i++){
  const {id,line,z,points}=sections[i],where={section:id,sectionLine:line}
  ensure(Math.abs(z)<=10000,'Section station is out of range',where)
  ensure(points.length===n,'All sections must have the same number of vertices',{...where,expected:n,actual:points.length})
  ensure(!i||z-sections[i-1].z>epsilon,'Section stations must increase along +Z',where)
  validateSection(points,open,where)
 }
 const count=(sections.length-1)*steps,verticesPerRing=open?1+(n-1)*across:n
 ensure(count*verticesPerRing<=12000,'Loft sampling budget exceeded',{rings:count+1,verticesPerRing})
 const station=sections.map(section=>section.z)
 const slopes=smooth?Array.from({length:n},(_,i)=>[0,1].map(axis=>sectionSlopes(sections.map(s=>s.points[i][axis]),station))):null
 function rowAt(s,z){
  const a=sections[s],b=sections[s+1],span=b.z-a.z,t=(z-a.z)/span
  const xy=t===0?a.points:t===1?b.points:a.points.map((p,i)=>p.map((value,axis)=>smooth?
   interpolate(value,b.points[i][axis],slopes[i][axis][s],slopes[i][axis][s+1],span,t):
   value+(b.points[i][axis]-value)*t))
  if(t!==0&&t!==1)validateSection(xy,open,{between:[a.id,b.id],fraction:t})
  if(across===1)return xy.map(p=>[...p,z])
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
 const mesh=open?openForm(rings,thickness):closedForm(rings,rings[0].map(p=>p.slice(0,2)),rings.at(-1).map(p=>p.slice(0,2)),true)
 return {mesh,...boundaries(rings,open,!open||thickness>0),
  measurements:{stationCount:sections.length,ringCount:rings.length,verticesPerRing,across,interpolation:smooth?'smooth':'linear',rangeM:[start,end],...(thickness>0?{thicknessM:thickness,thicknessAxis:'Y'}:{})}}
}

export function makeSweep(points,path,{steps=24,twist=0,up,caps=true}={}){
 validateSection(points,false)
 ensure(path.length>=2&&path.length<=64,'Sweep path needs 2 to 64 points')
 ensure(path.every(p=>p.every(value=>Math.abs(value)<=10000)),'Path coordinates are out of range')
 for(let i=1;i<path.length;i++)ensure(distance(path[i],path[i-1])>epsilon,'Sweep path contains a collapsed segment',{pathPoint:i})
 ensure(steps*points.length<=12000,'Sweep sampling budget exceeded',{rings:steps+1,verticesPerRing:points.length})
 const curve=new CatmullRomCurve3(path.map(v3),false,'centripetal')
 curve.arcLengthDivisions=Math.max(256,steps*8)
 const length=curve.getLength(),rings=[],transport=new Quaternion()
 ensure(Number.isFinite(length)&&length>epsilon,'Sweep path length is invalid')
 let tangent=curve.getTangentAt(0).normalize(),vertical=v3(up||[0,1,0])
 vertical.addScaledVector(tangent,-vertical.dot(tangent))
 if(!up&&vertical.lengthSq()<1e-6){
  vertical.set(0,0,-1);vertical.addScaledVector(tangent,-vertical.dot(tangent))
 }
 ensure(vertical.lengthSq()>1e-12,'Sweep up vector is parallel to the starting tangent')
 vertical.normalize()
 for(let s=0;s<=steps;s++){
  const t=s/steps,center=curve.getPointAt(t),next=curve.getTangentAt(t).normalize()
  ensure(next.lengthSq()>.9&&tangent.dot(next)>-.995,'Sweep tangent stalled or reversed',{ring:s})
  transport.setFromUnitVectors(tangent,next)
  vertical.applyQuaternion(transport).addScaledVector(next,-vertical.dot(next)).normalize()
  tangent=next
  const horizontal=new Vector3().crossVectors(vertical,tangent).normalize(),angle=twist*t*Math.PI/180
  const u=horizontal.clone().multiplyScalar(Math.cos(angle)).addScaledVector(vertical,Math.sin(angle))
  const v=vertical.clone().multiplyScalar(Math.cos(angle)).addScaledVector(horizontal,-Math.sin(angle))
  rings.push(points.map(([x,y])=>center.clone().addScaledVector(u,x).addScaledVector(v,y).toArray()))
 }
 return {mesh:closedForm(rings,points,points,caps),...boundaries(rings,false,caps),
  measurements:{ringCount:rings.length,verticesPerRing:points.length,pathLengthM:length,twistDegrees:twist,capped:caps}}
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

