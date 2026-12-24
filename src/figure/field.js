// A body as a sum of soft shapes. Distances are negative inside. Shapes are added in order and melt into the ones before.
const hypot=(x,y,z)=>Math.sqrt(x*x+y*y+z*z)
const join=(a,b,k)=>{const h=k-Math.abs(a-b);return Math.min(a,b)-(h>0?h*h/(4*k):0)}
export const ellipsoid=(c,r,k,more={})=>({kind:0,c,r,k,...more})
export const capsule=(a,b,r1,r2,k,more={})=>({kind:1,a,b,r1,r2,k,...more})
const rotate=(angles)=>{
 // Inverse of a rotation about X, then Y, then Z, in degrees.
 const [a,b,c]=angles.map(x=>x*Math.PI/180),ca=Math.cos(a),sa=Math.sin(a),cb=Math.cos(b),sb=Math.sin(b),cc=Math.cos(c),sc=Math.sin(c)
 return [cc*cb,sc*cb,-sb,cc*sb*sa-sc*ca,sc*sb*sa+cc*ca,cb*sa,cc*sb*ca+sc*sa,sc*sb*ca-cc*sa,cb*ca]
}
export {prepare as prepareShape}
function prepare(shape){
 if(shape.kind===2)return shape
 if(shape.kind===0){
  const m=shape.turn?rotate(shape.turn):null,[cx,cy,cz]=shape.c,[rx,ry,rz]=shape.r,least=Math.min(rx,ry,rz)
  const at=(x,y,z)=>{
   let px=x-cx,py=y-cy,pz=z-cz
   if(m){const a=px,b=py,c=pz;px=m[0]*a+m[1]*b+m[2]*c;py=m[3]*a+m[4]*b+m[5]*c;pz=m[6]*a+m[7]*b+m[8]*c}
   const near=hypot(px/rx,py/ry,pz/rz),slope=hypot(px/(rx*rx),py/(ry*ry),pz/(rz*rz))
   return slope<1e-9?-least:near*(near-1)/slope
  }
  return {...shape,at,center:shape.c,reach:Math.max(rx,ry,rz)}
 }
 const {a,b,r1,r2}=shape,dx=b[0]-a[0],dy=b[1]-a[1],dz=b[2]-a[2],l2=dx*dx+dy*dy+dz*dz,rr=r1-r2,a2=l2-rr*rr,il2=1/l2
 const at=(x,y,z)=>{
  const px=x-a[0],py=y-a[1],pz=z-a[2],h=px*dx+py*dy+pz*dz,k=h-l2,wx=px*l2-dx*h,wy=py*l2-dy*h,wz=pz*l2-dz*h,x2=wx*wx+wy*wy+wz*wz,y2=h*h*l2,z2=k*k*l2,c=Math.sign(rr)*rr*rr*x2
  if(Math.sign(k)*a2*z2>c)return Math.sqrt(x2+z2)*il2-r2
  if(Math.sign(h)*a2*y2<c)return Math.sqrt(x2+y2)*il2-r1
  return (Math.sqrt(x2*a2*il2)+h*rr)*il2-r1
 }
 return {...shape,at,center:a.map((p,i)=>(p+b[i])/2),reach:Math.sqrt(l2)/2+Math.max(r1,r2)}
}
// `cell` is the size of the blocks of space for which the list of nearby shapes is remembered.
export function makeField(shapes,cell=1.6,step=2e-3){
 const list=shapes.map(prepare),blocks=new Map(),half=cell*Math.sqrt(3)/2
 function sum(some,x,y,z){
  let d=1e9
  for(let i=0;i<some.length;i++){
   const s=some[i],[cx,cy,cz]=s.center,low=hypot(x-cx,y-cy,z-cz)-s.reach
   if(s.carve){if(low>s.k-d)continue;d=-join(-d,s.at(x,y,z),s.k)}
   else if(low<d+s.k)d=join(d,s.at(x,y,z),s.k)
  }
  return d
 }
 function distance(x,y,z){
  const i=Math.floor(x/cell),j=Math.floor(y/cell),k=Math.floor(z/cell),key=(i+512)*1048576+(j+512)*1024+k+512
  let some=blocks.get(key)
  if(!some){some=block(i,j,k);blocks.set(key,some)}
  return sum(some,x,y,z)
 }
 function block(i,j,k){
  const cx=(i+.5)*cell,cy=(j+.5)*cell,cz=(k+.5)*cell,d=sum(list,cx,cy,cz),some=list.filter(s=>{const low=hypot(cx-s.center[0],cy-s.center[1],cz-s.center[2])-s.reach-half;return s.carve?low<=s.k-d+half:low<=d+half+s.k})
  // Blocks that the surface surely does not cross need no more than one value.
  some.away=Math.abs(d)>half*1.6+.5?d:0
  return some
 }
 // Enough to find the surface: exact near it, and only the right sign elsewhere.
 function rough(x,y,z){
  const i=Math.floor(x/cell),j=Math.floor(y/cell),k=Math.floor(z/cell),key=(i+512)*1048576+(j+512)*1024+k+512
  let some=blocks.get(key)
  if(!some){some=block(i,j,k);blocks.set(key,some)}
  return some.away||sum(some,x,y,z)
 }
 const e=step
 function slope(p){
  // Four samples at the corners of a tetrahedron give the direction with less work than six along the axes.
  const [x,y,z]=p,a=distance(x+e,y-e,z-e),b=distance(x-e,y-e,z+e),c=distance(x-e,y+e,z-e),d=distance(x+e,y+e,z+e),gx=a-b-c+d,gy=c+d-a-b,gz=b+d-a-c,n=hypot(gx,gy,gz)
  return n?[gx/n,gy/n,gz/n]:[0,1,0]
 }
 // Share of each bone at a point, from how close the shapes of that bone are.
 function influence(x,y,z,width){
  const near=new Map()
  for(const s of list){
   if(s.carve||s.bone===undefined)continue
   const [cx,cy,cz]=s.center
   if(hypot(x-cx,y-cy,z-cz)-s.reach>width*3)continue
   const d=s.at(x,y,z)
   if(!near.has(s.bone)||near.get(s.bone)>d)near.set(s.bone,d)
  }
  return near
 }
 return {distance,slope,influence,list,rough}
}
// Only the shapes that can touch a box, for a faster field there.
export const shapesNear=(shapes,lo,hi,margin)=>shapes.filter(shape=>{
 const {center,reach}=prepare(shape),away=center.map((x,i)=>Math.max(lo[i]-x,0,x-hi[i]))
 return hypot(...away)<reach+margin+shape.k
})
// Triangles of the surface inside a box. Walls close the mesh where the box cuts the body.
export function meshField(kernel,field,lo,hi,edge){
 const solid=kernel.Manifold.levelSet(field.rough?p=>-field.rough(p[0],p[1],p[2]):p=>-field.distance(p[0],p[1],p[2]),{min:lo,max:hi},edge,0)
 if(solid.isEmpty())throw Error('Empty body region')
 return solid
}
// Even out triangles along the surface and put every vertex on it. `fixed` vertices, such as those of a cut, stay.
// The field is by far the costliest part of this, so the direction that settled a vertex also guides its next move.
export function relaxOn(field,vertices,faces,edge,rounds=2,isFixed=()=>false){
 const n=vertices.length,now=new Float64Array(3*n),next=new Float64Array(3*n),way=new Float64Array(3*n),fixed=new Uint8Array(n),e=2e-3,from=new Int32Array(n+1)
 vertices.forEach((p,i)=>{now[3*i]=p[0];now[3*i+1]=p[1];now[3*i+2]=p[2];fixed[i]=isFixed(p,i)?1:0})
 for(const [a,b,c] of faces){from[a+1]+=2;from[b+1]+=2;from[c+1]+=2}for(let i=0;i<n;i++)from[i+1]+=from[i]
 const at=from.slice(0,n),around=new Int32Array(from[n]);for(const [a,b,c] of faces){around[at[a]++]=b;around[at[a]++]=c;around[at[b]++]=a;around[at[b]++]=c;around[at[c]++]=a;around[at[c]++]=b}
 const settle=(list,i)=>{
  const o=3*i,x=list[o],y=list[o+1],z=list[o+2],d=field.distance(x,y,z);if(Math.abs(d)>edge){way[o]=way[o+1]=way[o+2]=0;return}
  let gx=field.distance(x+e,y,z)-d,gy=field.distance(x,y+e,z)-d,gz=field.distance(x,y,z+e)-d;const l=Math.sqrt(gx*gx+gy*gy+gz*gz);if(l>0){gx/=l;gy/=l;gz/=l}else{gx=gz=0;gy=1}
  way[o]=gx;way[o+1]=gy;way[o+2]=gz;list[o]=x-gx*d;list[o+1]=y-gy*d;list[o+2]=z-gz*d
 }
 for(let i=0;i<n;i++)if(!fixed[i])settle(now,i)
 for(let round=0;round<rounds;round++){
  next.set(now)
  for(let i=0;i<n;i++){
   if(fixed[i])continue
   // Every neighbor appears twice around an inner vertex, which does not change the mean.
   const o=3*i,count=from[i+1]-from[i];let mx=0,my=0,mz=0;for(let k=from[i];k<from[i+1];k++){const q=3*around[k];mx+=now[q];my+=now[q+1];mz+=now[q+2]}
   mx=mx/count-now[o];my=my/count-now[o+1];mz=mz/count-now[o+2];const gx=way[o],gy=way[o+1],gz=way[o+2],off=mx*gx+my*gy+mz*gz
   next[o]=now[o]+.55*(mx-gx*off);next[o+1]=now[o+1]+.55*(my-gy*off);next[o+2]=now[o+2]+.55*(mz-gz*off);settle(next,i)
  }
  now.set(next)
 }
 return vertices.map((_,i)=>[now[3*i],now[3*i+1],now[3*i+2]])
}
