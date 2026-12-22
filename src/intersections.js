import {Triangle,Vector3} from 'three'

const projection=(v,axis)=>[v.getComponent((axis+1)%3),v.getComponent((axis+2)%3)]
const orient=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0])
const sameSign=(x,y,tol)=>(x>tol&&y>tol)||(x< -tol&&y< -tol)
const dist2=(a,b)=>(a[0]-b[0])**2+(a[1]-b[1])**2

function coplanar(a,b,normal,epsilon,shared){
 const axis=[0,1,2].sort((i,j)=>Math.abs(normal.getComponent(j))-Math.abs(normal.getComponent(i)))[0]
 const first=a.map(v=>projection(v,axis)),second=b.map(v=>projection(v,axis))
 const marked=shared.map(v=>projection(v,axis)),epsSquared=epsilon**2
 const near=(p,q)=>dist2(p,q)<=epsSquared
 const areaTol=(p,q)=>epsilon*Math.sqrt(dist2(p,q))
 function strictlyInside(p,triangle){
  const sides=triangle.map((v,i)=>orient(v,triangle[(i+1)%3],p))
  return sides.every((n,i)=>n>areaTol(triangle[i],triangle[(i+1)%3]))||
    sides.every((n,i)=>n< -areaTol(triangle[i],triangle[(i+1)%3]))
 }
 function on(p,a,b){
  return Math.abs(orient(a,b,p))<=areaTol(a,b)&&[0,1].every(i=>p[i]>=Math.min(a[i],b[i])-epsilon&&p[i]<=Math.max(a[i],b[i])+epsilon)
 }
 if(first.some(p=>strictlyInside(p,second))||second.some(p=>strictlyInside(p,first)))return true
 if(first.every(p=>marked.some(q=>near(p,q))))return true
 for(let i=0;i<3;i++)for(let j=0;j<3;j++){
  const a=first[i],b=first[(i+1)%3],c=second[j],d=second[(j+1)%3]
  if((near(a,c)&&near(b,d))||(near(a,d)&&near(b,c)))continue
  const u=orient(a,b,c),v=orient(a,b,d),x=orient(c,d,a),y=orient(c,d,b)
  if(sameSign(u,-v,areaTol(a,b))&&sameSign(x,-y,areaTol(c,d)))return true
  if([[a,c,d],[b,c,d],[c,a,b],[d,a,b]].some(([p,s,t])=>on(p,s,t)&&!marked.some(q=>near(p,q))))return true
 }
 return false
}
function crosses(a,b,epsilon){
 const shared=a.vertices.filter(p=>b.vertices.some(q=>p.distanceToSquared(q)<=epsilon**2))
 const da=a.vertices.map(p=>b.normal.dot(p)-b.offset)
 const db=b.vertices.map(p=>a.normal.dot(p)-a.offset)
 const sameSide=distances=>distances.every(d=>d>epsilon)||distances.every(d=>d< -epsilon)
 if(sameSide(da)||sameSide(db))return false
 if(da.every(d=>Math.abs(d)<=epsilon)&&db.every(d=>Math.abs(d)<=epsilon))return coplanar(a.vertices,b.vertices,a.normal,epsilon,shared)
 // Two distinct non-coplanar triangles that share an entire edge intersect only at that edge.
 if(shared.length>=2)return false
 function through(v,distances,target){
  const triangle=new Triangle(...target.vertices)
  const p=new Vector3(),bc=new Vector3()
  for(let i=0;i<3;i++){
   const j=(i+1)%3,di=distances[i],dj=distances[j]
   if(sameSign(di,dj,epsilon))continue
   if(Math.abs(di)<=epsilon&&Math.abs(dj)<=epsilon){
    for(const tip of [v[i],v[j]]){
     triangle.getBarycoord(tip,bc)
     if(Math.min(bc.x,bc.y,bc.z)>=-1e-7&&!shared.some(q=>tip.distanceToSquared(q)<=epsilon**2))return true
    }
    continue
   }
   if(Math.abs(di-dj)<1e-15)continue
   const t=di/(di-dj)
   if(t< -1e-7||t>1+1e-7)continue
   p.copy(v[i]).lerp(v[j],Math.max(0,Math.min(1,t)))
   triangle.getBarycoord(p,bc)
   if(Math.min(bc.x,bc.y,bc.z)>=-1e-7&&!shared.some(q=>p.distanceToSquared(q)<=epsilon**2))return true
  }
  return false
 }
 return through(a.vertices,da,b)||through(b.vertices,db,a)
}

// Sweep-and-prune rejects separated triangle boxes before triangle/triangle tests.
// Legitimate incidence at shared vertices and edges is allowed.
export function auditIntersections(mesh){
 const geometry=mesh.geometry,p=geometry.attributes.position,ix=geometry.index
 geometry.computeBoundingBox()
 const span=geometry.boundingBox.getSize(new Vector3()),eps=Math.max(span.length()*1e-7,1e-11)
 const axis=[0,1,2].sort((a,b)=>span.getComponent(b)-span.getComponent(a))[0]
 const source=Array.from({length:p.count},(_,i)=>new Vector3().fromBufferAttribute(p,i))
 const faces=[]
 for(let i=0;i<(ix||p).count;i+=3){
  const vertices=[0,1,2].map(k=>source[ix?ix.getX(i+k):i+k])
  const normal=Triangle.getNormal(...vertices,new Vector3())
  if(normal.lengthSq()<.5)return {clear:false,degenerateTriangle:i/3}
  const lo=[0,1,2].map(k=>Math.min(...vertices.map(v=>v.getComponent(k))))
  const hi=[0,1,2].map(k=>Math.max(...vertices.map(v=>v.getComponent(k))))
  faces.push({vertices,normal,offset:normal.dot(vertices[0]),lo,hi,id:i/3})
 }
 faces.sort((a,b)=>a.lo[axis]-b.lo[axis])
 let candidates=0
 for(let i=0;i<faces.length;i++){
  const a=faces[i]
  for(let j=i+1;j<faces.length;j++){
   const b=faces[j]
   if(b.lo[axis]>a.hi[axis]+eps)break
   if([0,1,2].some(k=>a.hi[k]+eps<b.lo[k]||b.hi[k]+eps<a.lo[k]))continue
   if(++candidates>3500000)return {clear:false,inconclusive:true,candidates}
   if(crosses(a,b,eps))return {clear:false,triangles:[a.id,b.id],candidates}
  }
 }
 return {clear:true,candidates,triangleCount:faces.length}
}

