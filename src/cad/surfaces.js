import {Euler,Quaternion,Vector3} from 'three'

// The exact surfaces that a part was made from: planes, cylinders, cones, spheres and rings.
// `o` is a point on the axis (or the middle), `z` the axis and `x` the direction where angles start.
export const add=(a,b,k=1)=>[a[0]+k*b[0],a[1]+k*b[1],a[2]+k*b[2]]
export const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]]
export const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
export const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]
export const size=a=>Math.sqrt(a[0]*a[0]+a[1]*a[1]+a[2]*a[2])
export const unit=a=>{const n=size(a)||1;return [a[0]/n,a[1]/n,a[2]/n]}
export const sideways=z=>unit(cross(Math.abs(z[1])<.9?[0,1,0]:[1,0,0],z))

export const plane=(o,z)=>({kind:'plane',o,z:unit(z)})
export const cylinder=(o,z,r,x)=>({kind:'cylinder',o,z:unit(z),r,x:x?unit(x):sideways(unit(z))})
// r is the radius at o, and it grows by `slope` per unit along z.
export const cone=(o,z,r,slope,x)=>({kind:'cone',o,z:unit(z),r,slope,x:x?unit(x):sideways(unit(z))})
export const sphere=(o,r,z=[0,1,0],x)=>({kind:'sphere',o,z:unit(z),r,x:x?unit(x):sideways(unit(z))})
export const torus=(o,z,major,r,x)=>({kind:'torus',o,z:unit(z),major,r,x:x?unit(x):sideways(unit(z))})

// Signed distance from a surface and its direction.
export function measure(s,p){
 const d=sub(p,s.o)
 if(s.kind==='plane')return {d:dot(d,s.z),n:s.z}
 if(s.kind==='sphere'){const r=size(d);return {d:r-s.r,n:r?d.map(x=>x/r):s.z}}
 const h=dot(d,s.z),flat=add(d,s.z,-h),q=size(flat),out=q>1e-15?flat.map(x=>x/q):s.x
 if(s.kind==='cylinder')return {d:q-s.r,n:out}
 if(s.kind==='cone'){const c=1/Math.hypot(1,s.slope);return {d:(q-s.r-s.slope*h)*c,n:unit(add(out,s.z,-s.slope))}}
 const a=q-s.major,r=Math.hypot(a,h);return {d:r-s.r,n:r?add(out.map(x=>x*a/r),s.z,h/r):s.z}
}
// Angle around the axis, and around the tube of a ring.
export function angles(s,p){
 const d=sub(p,s.o),y=cross(s.z,s.x),h=dot(d,s.z),u=Math.atan2(dot(d,y),dot(d,s.x))
 return s.kind==='torus'?[u,Math.atan2(h,size(add(d,s.z,-h))-s.major)]:[u]
}
// Radius of the bend near a point, which limits how far a flat triangle can lie inside the surface.
export const curvature=(s,p)=>s.kind==='plane'?Infinity:s.kind==='cone'?Math.max(1e-7,s.r+s.slope*dot(sub(p,s.o),s.z)):s.r
export function moveSurface(s,matrix){
 const point=p=>new Vector3(...p).applyMatrix4(matrix).toArray(),zero=point([0,0,0]),direction=v=>unit(sub(point(v),zero))
 return {...s,o:point(s.o),z:direction(s.z),...(s.x?{x:direction(s.x)}:{})}
}
const turned=(rot,v)=>new Vector3(...v).applyQuaternion(new Quaternion().setFromEuler(new Euler(...(rot||[0,0,0]).map(a=>a*Math.PI/180)))).toArray()

// Surfaces of a primitive. `authored` is the middle of the points that a lathe or extrusion was written with.
export function primitiveSurfaces(node,authored=[0,0,0]){
 const list=[],size3=node.size||[1,1,1],[w,h,d]=size3,r=node.radius||0,X=[1,0,0],Y=[0,1,0],Z=[0,0,1]
 if(node.kind==='box'){
  const half=[w/2,h/2,d/2],axes=[X,Y,Z]
  axes.forEach((n,k)=>{for(const s of [1,-1])list.push(plane(n.map(v=>v*s*half[k]),n.map(v=>v*s)))})
  if(r){
   const inner=half.map(v=>v-r)
   axes.forEach((n,k)=>{const [a,b]=[(k+1)%3,(k+2)%3];for(const s of [1,-1])for(const t of [1,-1]){const o=[0,0,0];o[a]=s*inner[a];o[b]=t*inner[b];list.push(cylinder(o,n,r,axes[a]))}})
   for(const a of [1,-1])for(const b of [1,-1])for(const c of [1,-1])list.push(sphere([a*inner[0],b*inner[1],c*inner[2]],r,Y,X))
  }
 }else if(node.kind==='cylinder'){
  list.push(plane([0,h/2,0],Y),plane([0,-h/2,0],[0,-1,0]))
  if(Math.abs(w-d)<1e-12){list.push(cylinder([0,0,0],Y,w/2,Z));if(r)for(const s of [1,-1])list.push(w/2-r>1e-9?torus([0,s*(h/2-r),0],Y,w/2-r,r,Z):sphere([0,s*(h/2-r),0],r,Y,X))}
  else return null
 }else if(node.kind==='sphere'){
  if(Math.max(w,h,d)-Math.min(w,h,d)>1e-12)return null
  list.push(sphere([0,0,0],w/2,Y,X))
 }else if(node.kind==='torus')list.push(torus([0,0,0],Z,w/2,r||w*.07,X))
 else if(node.kind==='lathe'){
  const shift=p=>[0,p-authored[1],0]
  node.points.forEach((p,i)=>{
   if(!i)return
   const q=node.points[i-1],dr=p[0]-q[0],dy=p[1]-q[1]
   if(Math.abs(dy)<1e-12){if(Math.abs(dr)>1e-12)list.push(plane(shift(p[1]),Y))}
   else if(Math.abs(dr)<1e-12){if(p[0]>1e-12)list.push(cylinder(shift(p[1]),Y,p[0],Z))}
   else list.push(cone(shift(q[1]),Y,q[0],dr/dy,Z))
  })
 }else if(node.kind==='extrude'){
  const n=node.points.length,area=node.points.reduce((sum,[x,y],i)=>{const [u,v]=node.points[(i+1)%n];return sum+x*v-u*y},0),sign=Math.sign(area)||1,half=d/2
  list.push(plane([0,0,half+r],Z),plane([0,0,-half-r],[0,0,-1]))
  node.points.forEach(([x,y],i)=>{
   const [u,v]=node.points[(i+1)%n],length=Math.hypot(u-x,v-y)
   if(length<1e-12)return
   const out=[(v-y)/length*sign,-(u-x)/length*sign,0],at=[x-authored[0],y-authored[1],0]
   list.push(plane(add(at,out,r),out))
   if(r)for(const s of [1,-1])list.push(cylinder([at[0],at[1],s*half],[(u-x)/length,(v-y)/length,0],r,out))
  })
 }else return null
 const pos=node.pos||[0,0,0]
 return list.map(s=>({...s,o:add(turned(node.rot,s.o),pos),z:unit(turned(node.rot,s.z)),...(s.x?{x:unit(turned(node.rot,s.x))}:{})}))
}
// All surfaces a finished part can have, collected from the parts it was cut or joined from.
export function partSurfaces(compiler,id,seen=new Set()){
 if(seen.has(id))return {list:[],free:false}
 seen.add(id)
 const part=compiler.parts.get(id),node=compiler.nodes.get(id),own=compiler.exact.get(id),result={list:[...(own||[])],free:false}
 if(own&&!part.operands&&!part.input)return result
 for(const input of [...(part.operands||[]),...(part.input?[part.input]:[])]){const inner=partSurfaces(compiler,input,seen);result.list.push(...inner.list);result.free||=inner.free}
 if(!part.operands&&!part.input){
  const made=node.kind==='mesh'?null:primitiveSurfaces(node,part.authored)
  if(made)result.list.push(...made)
  else result.free=true
 }
 return result
}
