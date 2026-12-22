import {Vector3} from 'three'
import {ensureRig,jointProperty,jointValueAt} from './rig.js'
import {targetAt} from './ik.js'

const radians=Math.PI/180
const leafSize=2
// Lengths compared by a clearance check share the 0.01 mm tolerance of the static checks.
export const clearanceTolerance=1e-5
const precision=5e-5
const limits={queries:40000,triangleTests:20000000,pairs:512,proofVisits:20000}

// --- Triangle distance -------------------------------------------------------
// Triangles are read from flat arrays. The closest points of the last improvement are kept in `hit`.
const hit=new Float64Array(6)
let best=0
function offer(d,ax,ay,az,bx,by,bz){
 if(!(d<best))return // Also ignores NaN from a collapsed triangle, whose edges are measured separately.
 best=d
 hit[0]=ax;hit[1]=ay;hit[2]=az;hit[3]=bx;hit[4]=by;hit[5]=bz
}

// Closest point on triangle t (offset o) to point p. See Ericson, Real-Time Collision Detection, 5.1.5.
function pointTriangle(px,py,pz,t,o,flip){
 const ax=t[o],ay=t[o+1],az=t[o+2]
 const abx=t[o+3]-ax,aby=t[o+4]-ay,abz=t[o+5]-az,acx=t[o+6]-ax,acy=t[o+7]-ay,acz=t[o+8]-az
 const apx=px-ax,apy=py-ay,apz=pz-az
 const d1=abx*apx+aby*apy+abz*apz,d2=acx*apx+acy*apy+acz*apz
 let v=0,w=0
 if(d1>0||d2>0){
  const bpx=apx-abx,bpy=apy-aby,bpz=apz-abz
  const d3=abx*bpx+aby*bpy+abz*bpz,d4=acx*bpx+acy*bpy+acz*bpz
  const cpx=apx-acx,cpy=apy-acy,cpz=apz-acz
  const d5=abx*cpx+aby*cpy+abz*cpz,d6=acx*cpx+acy*cpy+acz*cpz
  const vc=d1*d4-d3*d2,vb=d5*d2-d1*d6,va=d3*d6-d5*d4
  if(d3>=0&&d4<=d3)v=1
  else if(vc<=0&&d1>=0&&d3<=0)v=d1/(d1-d3)
  else if(d6>=0&&d5<=d6)w=1
  else if(vb<=0&&d2>=0&&d6<=0)w=d2/(d2-d6)
  else if(va<=0&&d4-d3>=0&&d5-d6>=0){w=(d4-d3)/(d4-d3+(d5-d6));v=1-w}
  else{const s=1/(va+vb+vc);v=vb*s;w=vc*s}
 }
 const qx=ax+abx*v+acx*w,qy=ay+aby*v+acy*w,qz=az+abz*v+acz*w
 const d=Math.sqrt((px-qx)**2+(py-qy)**2+(pz-qz)**2)
 if(flip)offer(d,qx,qy,qz,px,py,pz)
 else offer(d,px,py,pz,qx,qy,qz)
}
const clamp=x=>x<0?0:x>1?1:x
function segments(a,i,j,b,k,l){
 const px=a[i],py=a[i+1],pz=a[i+2],qx=b[k],qy=b[k+1],qz=b[k+2]
 const ux=a[j]-px,uy=a[j+1]-py,uz=a[j+2]-pz,vx=b[l]-qx,vy=b[l+1]-qy,vz=b[l+2]-qz
 const rx=px-qx,ry=py-qy,rz=pz-qz
 const uu=ux*ux+uy*uy+uz*uz,vv=vx*vx+vy*vy+vz*vz,vr=vx*rx+vy*ry+vz*rz,ur=ux*rx+uy*ry+uz*rz
 let s=0,t=0
 if(uu<=1e-30)t=vv<=1e-30?0:clamp(vr/vv)
 else if(vv<=1e-30)s=clamp(-ur/uu)
 else{
  const uv=ux*vx+uy*vy+uz*vz,den=uu*vv-uv*uv
  if(den>1e-14*uu*vv)s=clamp((uv*vr-ur*vv)/den)
  t=(uv*s+vr)/vv
  if(t<0){t=0;s=clamp(-ur/uu)}
  else if(t>1){t=1;s=clamp((uv-ur)/uu)}
 }
 const ax=px+ux*s,ay=py+uy*s,az=pz+uz*s,bx=qx+vx*t,by=qy+vy*t,bz=qz+vz*t
 offer(Math.sqrt((ax-bx)**2+(ay-by)**2+(az-bz)**2),ax,ay,az,bx,by,bz)
}
// A segment that passes through the interior of a triangle has zero distance.
function pierces(a,i,j,t,o){
 const e1x=t[o+3]-t[o],e1y=t[o+4]-t[o+1],e1z=t[o+5]-t[o+2]
 const e2x=t[o+6]-t[o],e2y=t[o+7]-t[o+1],e2z=t[o+8]-t[o+2]
 const dx=a[j]-a[i],dy=a[j+1]-a[i+1],dz=a[j+2]-a[i+2]
 const hx=dy*e2z-dz*e2y,hy=dz*e2x-dx*e2z,hz=dx*e2y-dy*e2x
 const det=e1x*hx+e1y*hy+e1z*hz
 if(det===0)return
 const sx=a[i]-t[o],sy=a[i+1]-t[o+1],sz=a[i+2]-t[o+2],u=(sx*hx+sy*hy+sz*hz)/det
 if(!(u>=0&&u<=1))return
 const qx=sy*e1z-sz*e1y,qy=sz*e1x-sx*e1z,qz=sx*e1y-sy*e1x,v=(dx*qx+dy*qy+dz*qz)/det
 if(!(v>=0&&u+v<=1))return
 const s=(e2x*qx+e2y*qy+e2z*qz)/det
 if(!(s>=0&&s<=1))return
 const x=a[i]+dx*s,y=a[i+1]+dy*s,z=a[i+2]+dz*s
 offer(0,x,y,z,x,y,z)
}
function triangles(a,i,b,j){
 for(let k=0;k<9;k+=3){
  pierces(a,i+k,i+(k+3)%9,b,j);if(best===0)return
  pierces(b,j+k,j+(k+3)%9,a,i);if(best===0)return
 }
 for(let k=0;k<9;k+=3){
  pointTriangle(a[i+k],a[i+k+1],a[i+k+2],b,j,false)
  pointTriangle(b[j+k],b[j+k+1],b[j+k+2],a,i,true)
  for(let l=0;l<9;l+=3)segments(a,i+k,i+(k+3)%9,b,j+l,j+(l+3)%9)
 }
}

// --- Bounding volume tree ----------------------------------------------------
// The tree stores triangle order once. Boxes are refitted when a skinned part changes shape.
function makeTree(corners){
 const count=corners.length/9,order=Uint32Array.from({length:count},(_,i)=>i)
 const centers=new Float64Array(count*3)
 for(let i=0;i<count;i++)for(let k=0;k<3;k++)centers[3*i+k]=corners[9*i+k]+corners[9*i+3+k]+corners[9*i+6+k]
 const nodes=[]
 function split(start,end){
  const id=nodes.length,node={start,end,left:-1,right:-1}
  nodes.push(node)
  if(end-start<=leafSize)return id
  let axis=0,widest=-1
  for(let k=0;k<3;k++){
   let lo=Infinity,hi=-Infinity
   for(let i=start;i<end;i++){const c=centers[3*order[i]+k];if(c<lo)lo=c;if(c>hi)hi=c}
   if(hi-lo>widest){widest=hi-lo;axis=k}
  }
  order.subarray(start,end).sort((a,b)=>centers[3*a+axis]-centers[3*b+axis]||a-b)
  const middle=(start+end)>>1
  node.left=split(start,middle);node.right=split(middle,end)
  return id
 }
 split(0,count)
 return {nodes,order,tri:new Float64Array(corners.length),center:new Float64Array(nodes.length*3),half:new Float64Array(nodes.length*3)}
}
function fit(tree,corners){
 const {nodes,order,tri,center,half}=tree
 for(let i=0;i<order.length;i++)for(let k=0;k<9;k++)tri[9*i+k]=corners[9*order[i]+k]
 for(let n=nodes.length-1;n>=0;n--){
  const node=nodes[n]
  for(let k=0;k<3;k++){
   let lo=Infinity,hi=-Infinity
   if(node.left<0){
    for(let i=node.start*9+k;i<node.end*9;i+=3){if(tri[i]<lo)lo=tri[i];if(tri[i]>hi)hi=tri[i]}
   }else for(const child of [node.left,node.right]){
    lo=Math.min(lo,center[3*child+k]-half[3*child+k]);hi=Math.max(hi,center[3*child+k]+half[3*child+k])
   }
   center[3*n+k]=(lo+hi)/2;half[3*n+k]=(hi-lo)/2
  }
 }
}

// Exact surface distance between two trees, with b carried into a's frame by the rigid matrix m (row-major 3x4).
const moved=new Float64Array(9*leafSize)
function moveLeaf(b,node,m){
 let n=0
 for(let s=node.start*9;s<node.end*9;s+=3){
  const x=b.tri[s],y=b.tri[s+1],z=b.tri[s+2]
  moved[n++]=m[0]*x+m[1]*y+m[2]*z+m[3]
  moved[n++]=m[4]*x+m[5]*y+m[6]*z+m[7]
  moved[n++]=m[8]*x+m[9]*y+m[10]*z+m[11]
 }
}
function boxGap(a,b,m){
 const ac=a.center,ah=a.half,bc=b.center,bh=b.half,abs=m.map(Math.abs)
 return (i,j)=>{
  let sum=0
  const x=bc[3*j],y=bc[3*j+1],z=bc[3*j+2],hx=bh[3*j],hy=bh[3*j+1],hz=bh[3*j+2]
  for(let k=0;k<3;k++){
   const r=4*k,c=m[r]*x+m[r+1]*y+m[r+2]*z+m[r+3],h=abs[r]*hx+abs[r+1]*hy+abs[r+2]*hz
   const gap=Math.abs(c-ac[3*i+k])-h-ah[3*i+k]
   if(gap>0)sum+=gap*gap
  }
  return Math.sqrt(sum)
 }
}
const boxSize=(h,n)=>h[3*n]+h[3*n+1]+h[3*n+2]
function descend(a,b,i,j){
 const p=a.nodes[i],q=b.nodes[j]
 return q.left<0||p.left>=0&&boxSize(a.half,i)>=boxSize(b.half,j)?[[p.left,j],[p.right,j]]:[[i,q.left],[i,q.right]]
}
// Returns `cutoff` when the surfaces are at least that far apart.
function treeDistance(a,b,m,cutoff,seed,work){
 const an=a.nodes,bn=b.nodes,lower=boxGap(a,b,m),ac=a.center,ah=a.half,bc=b.center,bh=b.half
 best=cutoff
 let found=null
 // The direction between the closest points so far separates most remaining triangles by at least that distance.
 // `n` is that direction in a's frame and `r` in b's frame.
 let nx=0,ny=0,nz=0,rx=0,ry=0,rz=0,shift=0,aimed=false
 function aim(){
  if(!(best>1e-9))return
  nx=(hit[3]-hit[0])/best;ny=(hit[4]-hit[1])/best;nz=(hit[5]-hit[2])/best
  rx=m[0]*nx+m[4]*ny+m[8]*nz;ry=m[1]*nx+m[5]*ny+m[9]*nz;rz=m[2]*nx+m[6]*ny+m[10]*nz
  shift=m[3]*nx+m[7]*ny+m[11]*nz;aimed=true
 }
 function separated(i,j){
  const gap=bc[3*j]*rx+bc[3*j+1]*ry+bc[3*j+2]*rz+shift-ac[3*i]*nx-ac[3*i+1]*ny-ac[3*i+2]*nz
   -bh[3*j]*Math.abs(rx)-bh[3*j+1]*Math.abs(ry)-bh[3*j+2]*Math.abs(rz)-ah[3*i]*Math.abs(nx)-ah[3*i+1]*Math.abs(ny)-ah[3*i+2]*Math.abs(nz)
  return gap>=best-1e-9
 }
 function apart(s,t){
  const p=a.tri
  const far=Math.max(p[s]*nx+p[s+1]*ny+p[s+2]*nz,p[s+3]*nx+p[s+4]*ny+p[s+5]*nz,p[s+6]*nx+p[s+7]*ny+p[s+8]*nz)
  const close=Math.min(moved[t]*nx+moved[t+1]*ny+moved[t+2]*nz,moved[t+3]*nx+moved[t+4]*ny+moved[t+5]*nz,moved[t+6]*nx+moved[t+7]*ny+moved[t+8]*nz)
  return close-far>=best-1e-9
 }
 function leaves(i,j){
  const p=an[i],q=bn[j]
  moveLeaf(b,q,m)
  for(let s=p.start;s<p.end;s++)for(let t=0;t<q.end-q.start;t++){
   if(aimed&&apart(9*s,9*t))continue
   const before=best
   work.triangleTests++
   triangles(a.tri,9*s,moved,9*t)
   if(best<before){found=[i,j];aim()}
   if(best===0)return
  }
 }
 if(seed)leaves(...seed)
 const stack=[[lower(0,0),0,0]]
 while(stack.length&&best>0){
  const [bound,i,j]=stack.pop()
  if(bound>=best||aimed&&separated(i,j))continue
  const p=an[i],q=bn[j]
  if(p.left<0&&q.left<0){leaves(i,j);continue}
  const [first,second]=descend(a,b,i,j).map(([x,y])=>[lower(x,y),x,y]).sort((x,y)=>y[0]-x[0])
  if(first[0]<best)stack.push(first)
  if(second[0]<best)stack.push(second)
 }
 return {distance:best,leaves:found,...(found?{points:Array.from(hit)}:{})}
}

// --- Bounds that hold for every value of one joint ---------------------------
// Sliding keeps the projection across the slide axis. Rotation keeps the height along the axis and the radius.
// A gap in those two coordinates therefore holds throughout the motion, for example along a drawer rail.
function invariantImage(tree,joint){
 const u=new Vector3(...joint.axis),e1=new Vector3().crossVectors(u,Math.abs(u.y)<.8?new Vector3(0,1,0):new Vector3(1,0,0)).normalize()
 const e2=new Vector3().crossVectors(u,e1),origin=joint.point,slide=joint.kind==='slide',tri=tree.tri,count=tri.length/9
 const flat=new Float64Array(tri.length),box=new Float64Array(count*4),nodes=new Float64Array(tree.nodes.length*4)
 const along=(axis,i)=>(tri[i]-origin[0])*axis.x+(tri[i+1]-origin[1])*axis.y+(tri[i+2]-origin[2])*axis.z
 for(let t=0;t<count;t++){
  let lo=[Infinity,Infinity],hi=[-Infinity,-Infinity]
  const include=(x,y)=>{lo=[Math.min(lo[0],x),Math.min(lo[1],y)];hi=[Math.max(hi[0],x),Math.max(hi[1],y)]}
  const p=[]
  for(let k=0;k<3;k++){
   const i=9*t+3*k,x=along(e1,i),y=along(e2,i)
   flat[i]=x;flat[i+1]=y;p.push([x,y])
   if(slide)include(x,y)
   else include(along(u,i),Math.hypot(x,y))
  }
  if(!slide)include(lo[0],axisRadius(p))
  box.set([...lo,...hi],4*t)
 }
 for(let n=tree.nodes.length-1;n>=0;n--){
  const node=tree.nodes[n],from=node.left<0?box:nodes
  const children=node.left<0?Array.from({length:node.end-node.start},(_,i)=>node.start+i):[node.left,node.right]
  for(let k=0;k<4;k++)nodes[4*n+k]=(k<2?Math.min:Math.max)(...children.map(c=>from[4*c+k]))
 }
 return {slide,flat,box,nodes}
}
// Smallest distance from the joint axis to a triangle seen along that axis.
function axisRadius(p){
 const turns=p.map(([x,y],i)=>x*p[(i+1)%3][1]-y*p[(i+1)%3][0])
 if(turns.every(t=>t>0)||turns.every(t=>t<0))return 0
 return Math.min(...p.map(([x,y],i)=>{
  const dx=p[(i+1)%3][0]-x,dy=p[(i+1)%3][1]-y,length=dx*dx+dy*dy,t=length>0?clamp(-(x*dx+y*dy)/length):0
  return Math.hypot(x+dx*t,y+dy*t)
 }))
}
function rectangleGap(a,i,b,j){
 const x=Math.max(0,a[4*i]-b[4*j+2],b[4*j]-a[4*i+2]),y=Math.max(0,a[4*i+1]-b[4*j+3],b[4*j+1]-a[4*i+3])
 return Math.sqrt(x*x+y*y)
}
// Try to show that every triangle pair stays `target` apart while b moves at most `slack` from pose m.
// Each pair may use the motion bound or the invariant. False means unproven, not a violation.
function proveInterval(a,b,m,slack,target,first,second,work){
 const lower=boxGap(a,b,m),stack=[[0,0]]
 for(let visits=0;stack.length;visits++){
  if(visits>limits.proofVisits)return false
  const [i,j]=stack.pop()
  if(lower(i,j)-slack>=target||rectangleGap(first.nodes,i,second.nodes,j)>=target)continue
  const p=a.nodes[i],q=b.nodes[j]
  if(p.left>=0||q.left>=0){stack.push(...descend(a,b,i,j));continue}
  moveLeaf(b,q,m)
  for(let s=p.start;s<p.end;s++)for(let t=q.start;t<q.end;t++){
   if(rectangleGap(first.box,s,second.box,t)>=target)continue
   work.triangleTests++
   best=Infinity
   if(first.slide){
    triangles(first.flat,9*s,second.flat,9*t)
    if(best>=target)continue
    best=Infinity
   }
   triangles(a.tri,9*s,moved,9*(t-q.start))
   if(best-slack<target)return false
  }
 }
 return true
}

// --- Rigid transforms, row-major 3x4 -----------------------------------------
const identity=[1,0,0,0,0,1,0,0,0,0,1,0]
function multiply(a,b){
 const out=new Array(12)
 for(let r=0;r<12;r+=4){
  for(let c=0;c<4;c++)out[r+c]=a[r]*b[c]+a[r+1]*b[4+c]+a[r+2]*b[8+c]
  out[r+3]+=a[r+3]
 }
 return out
}
const invert=m=>[
 m[0],m[4],m[8],-(m[0]*m[3]+m[4]*m[7]+m[8]*m[11]),
 m[1],m[5],m[9],-(m[1]*m[3]+m[5]*m[7]+m[9]*m[11]),
 m[2],m[6],m[10],-(m[2]*m[3]+m[6]*m[7]+m[10]*m[11])]
const transform=(m,x,y,z)=>[m[0]*x+m[1]*y+m[2]*z+m[3],m[4]*x+m[5]*y+m[6]*z+m[7],m[8]*x+m[9]*y+m[10]*z+m[11]]
const translation=([x,y,z])=>[1,0,0,x,0,1,0,y,0,0,1,z]
function rotation([x,y,z],[px,py,pz],angle){
 const c=Math.cos(angle),s=Math.sin(angle),t=1-c
 const m=[t*x*x+c,t*x*y-s*z,t*x*z+s*y,0,t*x*y+s*z,t*y*y+c,t*y*z-s*x,0,t*x*z-s*y,t*y*z+s*x,t*z*z+c,0]
 const q=transform(m,px,py,pz)
 m[3]=px-q[0];m[7]=py-q[1];m[11]=pz-q[2]
 return m
}
const span=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2])

// --- Parts in motion ---------------------------------------------------------
function readMesh(mesh){
 const p=mesh.geometry.attributes.position,index=mesh.geometry.index,v=new Vector3()
 const points=new Float64Array(p.count*3)
 for(let i=0;i<p.count;i++)points.set(v.fromBufferAttribute(p,i).applyMatrix4(mesh.matrixWorld).toArray(),3*i)
 return {points,index:index?Uint32Array.from(index.array):Uint32Array.from({length:p.count},(_,i)=>i)}
}
function gather(points,index){
 const corners=new Float64Array(index.length*3)
 for(let i=0;i<index.length;i++)for(let k=0;k<3;k++)corners[3*i+k]=points[3*index[i]+k]
 return corners
}
// One vertex per connected surface component is enough to detect an enclosed part.
function componentSamples(points,index){
 const parent=new Map(),name=i=>[0,1,2].map(k=>Math.round(points[3*i+k]*1e8)).join()
 const find=key=>{let k=key;while(parent.get(k)!==k)k=parent.get(k);parent.set(key,k);return k}
 const names=new Map(),first=new Map()
 const id=i=>{
  if(!names.has(i)){const n=name(i);names.set(i,n);if(!parent.has(n)){parent.set(n,n);first.set(n,i)}}
  return names.get(i)
 }
 for(let i=0;i<index.length;i+=3){
  const a=find(id(index[i]))
  for(const j of [index[i+1],index[i+2]]){const b=find(id(j));if(a!==b)parent.set(b,find(a))}
 }
 return [...new Set([...parent.keys()].map(find))].map(root=>first.get(root))
}
// Signed solid angle of a closed oriented surface. Inner shells subtract, so a cavity counts as empty.
function winding(corners,x,y,z){
 let sum=0
 for(let i=0;i<corners.length;i+=9){
  const ax=corners[i]-x,ay=corners[i+1]-y,az=corners[i+2]-z,bx=corners[i+3]-x,by=corners[i+4]-y,bz=corners[i+5]-z
  const cx=corners[i+6]-x,cy=corners[i+7]-y,cz=corners[i+8]-z
  const a=Math.hypot(ax,ay,az),b=Math.hypot(bx,by,bz),c=Math.hypot(cx,cy,cz)
  const det=ax*(by*cz-bz*cy)+ay*(bz*cx-bx*cz)+az*(bx*cy-by*cx)
  sum+=2*Math.atan2(det,a*b*c+(ax*bx+ay*by+az*bz)*c+(bx*cx+by*cy+bz*cz)*a+(cx*ax+cy*ay+cz*az)*b)
 }
 return sum/(4*Math.PI)
}

function makeStage(rig,clip){
 const joints=new Map(rig.joints.map(joint=>[joint.id,joint]))
 const chains=new Map(rig.joints.map(joint=>[joint.id,joint.parent?[...rigPath(joint.parent),joint.id]:[joint.id]]))
 function rigPath(id){const joint=joints.get(id);return joint.parent?[...rigPath(joint.parent),id]:[id]}
 const keyed=new Map(clip.tracks.map(track=>[track.joint,track.keys]))
 const value=(id,time)=>jointValueAt(clip,id,jointProperty(joints.get(id)),time)
 // Easing curves are monotone, so extremes over an interval occur at its ends or at an authored key.
 function change(id,start,middle,end){
  const keys=keyed.get(id)
  if(!keys)return 0
  const property=jointProperty(joints.get(id)),origin=value(id,middle)
  let result=Math.max(Math.abs(value(id,start)-origin),Math.abs(value(id,end)-origin))
  let lo=0,hi=keys.length
  while(lo<hi){const k=(lo+hi)>>1;if(keys[k].time<=start)lo=k+1;else hi=k}
  for(;lo<keys.length&&keys[lo].time<end;lo++)result=Math.max(result,Math.abs(keys[lo][property]-origin))
  return property==='angle'?result*radians:result
 }
 const extent=new Map(rig.joints.map(joint=>[joint.id,joint.kind==='slide'?
  Math.max(0,...(keyed.get(joint.id)||[]).map(key=>Math.abs(key.distance))):0]))
 let cacheTime,cache
 function pose(time){
  if(cacheTime===time)return cache
  const matrices=new Map()
  for(const joint of rig.joints){
   const amount=value(joint.id,time)
   const local=joint.kind==='slide'?translation(joint.axis.map(x=>x*amount)):rotation(joint.axis,joint.point,amount*radians)
   matrices.set(joint.id,joint.parent?multiply(matrices.get(joint.parent),local):local)
  }
  cacheTime=time;cache=matrices
  return matrices
 }
 // Farthest that points carried by `leaf` can lie from the pivot of `id`, in any pose of the clip.
 function reach(id,leaf,radius){
  if(id===leaf)return radius.axial
  const path=chains.get(leaf)
  let total=radius.pivot
  for(let i=path.indexOf(id)+1;i<path.length;i++)
   total+=span(joints.get(path[i-1]).point,joints.get(path[i]).point)+extent.get(path[i])
  return total
 }
 const moves=id=>(keyed.get(id)||[]).some(key=>key[jointProperty(joints.get(id))]!==0)
 return {joints,chains,change,pose,value,reach,moves}
}

function radiusFrom(joint,points,accept){
 let pivot=0,axial=0
 const [ux,uy,uz]=joint.axis,[px,py,pz]=joint.point
 for(let i=0;i<points.length/3;i++){
  if(accept&&!accept(i))continue
  const x=points[3*i]-px,y=points[3*i+1]-py,z=points[3*i+2]-pz,along=x*ux+y*uy+z*uz,all=x*x+y*y+z*z
  pivot=Math.max(pivot,Math.sqrt(all));axial=Math.max(axial,Math.sqrt(Math.max(0,all-along*along)))
 }
 return {pivot,axial}
}

function makePart(entry,rig,clip,stage){
 const {id,line,mesh,closed,attachment,skin,restPosition}=entry
 const {points,index}=readMesh(mesh)
 const corners=gather(points,index),tree=makeTree(corners)
 fit(tree,corners)
 const part={id,line,tree,closed,corners,samples:componentSamples(points,index),carriers:[],place:()=>identity}
 if(skin&&skin.rig===rig.id){
  // Influences share the indexing of rig.joints and the geometry vertices.
  for(const [slot,joint] of rig.joints.entries()){
   const weighted=new Set()
   for(let i=0;i<skin.weights.length;i++)if(skin.indices[i]===slot&&skin.weights[i]>0)weighted.add(i>>2)
   if(weighted.size)part.carriers.push({joint:joint.id,radius:radiusFrom(joint,points,i=>weighted.has(i))})
  }
  let current
  part.deform=time=>{
   if(current===time)return
   current=time
   const matrices=rig.joints.map(joint=>stage.pose(time).get(joint.id)),posed=new Float64Array(points.length)
   for(let i=0;i<points.length/3;i++){
    let total=0
    for(let k=4*i;k<4*i+4;k++){
     const weight=skin.weights[k]
     if(!weight)continue
     const q=transform(matrices[skin.indices[k]],points[3*i],points[3*i+1],points[3*i+2])
     for(let axis=0;axis<3;axis++)posed[3*i+axis]+=weight*q[axis]
     total+=weight
    }
    for(let axis=0;axis<3;axis++)posed[3*i+axis]/=total
   }
   part.corners=gather(posed,index)
   part.posed=posed
   fit(tree,part.corners)
  }
 }else if(attachment&&attachment.rig===rig.id){
  const joint=stage.joints.get(attachment.joint)
  part.carriers.push({joint:joint.id,radius:radiusFrom(joint,points)})
  part.place=time=>stage.pose(time).get(joint.id)
 }else{
  const chain=(rig.ik||[]).find(value=>value.marker===id),reachTrack=chain&&clip.reaches?.find(value=>value.chain===chain.id)
  if(reachTrack){
   part.place=time=>translation(targetAt(reachTrack,time).map((x,k)=>x-restPosition[k]))
   // Target segments are straight, so the farthest point from the middle is an interval end or a target.
   part.slack=(start,middle,end)=>{
    const origin=targetAt(reachTrack,middle)
    let result=Math.max(span(targetAt(reachTrack,start),origin),span(targetAt(reachTrack,end),origin))
    for(const key of reachTrack.targets)if(key.time>start&&key.time<end)result=Math.max(result,span(key.point,origin))
    return result
   }
  }
 }
 part.vertex=i=>part.posed?part.posed.subarray(3*i,3*i+3):points.subarray(3*i,3*i+3)
 return part
}

// Upper bound on how far the two parts move relative to each other between `middle` and any time in the interval.
// Ancestor joints shared by every carrier move both parts together and drop out. The remaining motion is
// measured in that shared frame, where a blended skin point moves no farther than its fastest influence.
function makeSlack(a,b,stage){
 const paths=[a,b].flatMap(part=>part.carriers.length?part.carriers.map(c=>stage.chains.get(c.joint)):[[]])
 let shared=0
 while(paths.every(path=>shared<path.length&&path[shared]===paths[0][shared]))shared++
 const motions=[a,b].map(part=>part.carriers.map(({joint,radius})=>stage.chains.get(joint).slice(shared).map(id=>
  [id,stage.joints.get(id).kind==='slide'?1:stage.reach(id,joint,radius)])))
 // With one moving joint between two rigid parts, their relative motion is that joint about its rest axis.
 const active=new Set(motions.flat(2).map(([id])=>id).filter(id=>stage.moves(id)))
 const single=active.size===1&&!a.deform&&!b.deform&&!a.slack&&!b.slack?stage.joints.get([...active][0]):null
 const slack=(start,middle,end)=>{
  const changes=new Map(),change=id=>{
   if(!changes.has(id))changes.set(id,stage.change(id,start,middle,end))
   return changes.get(id)
  }
  const farthest=carriers=>carriers.reduce((result,terms)=>Math.max(result,terms.reduce((sum,[id,factor])=>sum+factor*change(id),0)),0)
  return farthest(motions[0])+farthest(motions[1])+(a.slack?.(start,middle,end)||0)+(b.slack?.(start,middle,end)||0)
 }
 return {slack,single}
}

function makeHeap(){
 const items=[]
 return {
  get size(){return items.length},
  push(item){
   let i=items.push(item)-1
   while(i>0){const p=(i-1)>>1;if(items[p].lower<=items[i].lower)break;[items[p],items[i]]=[items[i],items[p]];i=p}
  },
  pop(){
   const top=items[0],last=items.pop()
   if(items.length){
    items[0]=last
    for(let i=0;;){
     let c=2*i+1
     if(c>=items.length)break
     if(c+1<items.length&&items[c+1].lower<items[c].lower)c++
     if(items[i].lower<=items[c].lower)break
     ;[items[c],items[i]]=[items[i],items[c]];i=c
    }
   }
   return top
  }
 }
}

export const makeClearanceBudget=()=>({queries:0,triangleTests:0})

// Bound the smallest surface distance between two part sets over a continuous time interval.
// A distance at one instant and a bound on relative motion prove a clearance for a whole interval.
// Intervals that cannot be proven are split until the minimum is known within `precision`.
export function auditClearance({rig,clip,first,second,minimum,start,end,work}){
 ensureRig(first.length*second.length<=limits.pairs,'A clearance check accepts up to '+limits.pairs+' part pairs',{pairs:first.length*second.length})
 const stage=makeStage(rig,clip),parts=new Map()
 const load=entry=>{if(!parts.has(entry.id))parts.set(entry.id,makePart(entry,rig,clip,stage));return parts.get(entry.id)}
 const required=minimum-clearanceTolerance,before=work.queries
 const spend=(details={})=>{
  if(++work.queries>limits.queries||work.triangleTests>limits.triangleTests)
   ensureRig(false,'Clearance search budget exceeded before the interval was proven',{inconclusive:true,distanceQueries:work.queries-1,...details})
 }
 const pairs=[]
 for(const x of first)for(const y of second){
  const a=load(x),b=load(y),pair={a,b,...makeSlack(a,b,stage),seed:null,attempts:24}
  pair.measure=(time,cutoff=Infinity)=>{
   spend({parts:[a.id,b.id],time})
   a.deform?.(time);b.deform?.(time)
   const world=a.place(time),relative=multiply(invert(world),b.place(time))
   const result=treeDistance(a.tree,b.tree,relative,cutoff,pair.seed,work)
   if(result.leaves)pair.seed=result.leaves
   if(!result.points)return {distance:result.distance,time}
   const p=result.points
   return {distance:result.distance,time,points:[transform(world,p[0],p[1],p[2]),transform(world,p[3],p[4],p[5])]}
  }
  pair.prove=(time,slack,target)=>{
   if(!pair.single||pair.attempts<=0)return false
   const image=part=>{
    part.images??=new Map()
    if(!part.images.has(pair.single.id))part.images.set(pair.single.id,invariantImage(part.tree,pair.single))
    return part.images.get(pair.single.id)
   }
   const relative=multiply(invert(a.place(time)),b.place(time))
   const proven=proveInterval(a.tree,b.tree,relative,slack,target,image(a),image(b),work)
   pair.attempts+=proven?4:-1
   return proven
  }
  pair.moves=pair.slack(0,clip.duration/2,clip.duration)>1e-9
  pairs.push(pair)
 }
 ensureRig(pairs.some(pair=>pair.moves),'No selected pair moves relative to the other during '+clip.id+'. Use check clear for fixed parts',
  {moving:first.map(p=>p.id),against:second.map(p=>p.id)})

 // Containment cannot change while the surfaces stay apart, so one instant decides it for the interval.
 const openParts=new Set()
 function enclosed(pair,time){
  pair.a.deform?.(time);pair.b.deform?.(time)
  for(const [inner,outer] of [[pair.a,pair.b],[pair.b,pair.a]]){
   if(!outer.closed){openParts.add(outer.id);continue}
   const m=multiply(invert(outer.place(time)),inner.place(time))
   for(const vertex of inner.samples){
    const p=transform(m,...inner.vertex(vertex))
    if(Math.abs(winding(outer.corners,...p))>.5)return {inside:inner.id,solid:outer.id,point:transform(outer.place(time),...p)}
   }
  }
  return null
 }

 let closest={distance:Infinity},proven=Infinity
 const failures=[]
 for(const pair of pairs)pair.initial=pair.measure((start+end)/2)
 pairs.sort((a,b)=>a.initial.distance-b.initial.distance)
 for(const pair of pairs){
  const names=[pair.a.id,pair.b.id]
  let local=pair.initial
  const consider=result=>{if(result.points&&result.distance<local.distance)local=result}
  const inside=local.distance>0?enclosed(pair,(start+end)/2):null
  if(inside){
   failures.push({pair,result:{...local,distance:0,points:[inside.point,inside.point]},inside})
   continue
  }
  const heap=makeHeap()
  const middle=(start+end)/2
  // The value an interval must reach to be settled.
  const target=()=>{
   const accurate=Math.min(local.distance,closest.distance)-precision
   return local.distance<required?accurate:Math.max(required,accurate)
  }
  function bounded(a,c,b,slack,result,floor){
   let lower=Math.max(floor,result.distance-slack)
   const wanted=target()
   if(lower<wanted&&result.distance>=wanted&&pair.prove(c,slack,wanted))lower=wanted
   return {start:a,end:b,lower}
  }
  heap.push(bounded(start,middle,end,pair.slack(start,middle,end),pair.initial,0))
  let lower=0
  while(heap.size){
   const interval=heap.pop()
   lower=Math.max(0,interval.lower)
   const goal=Math.min(local.distance,closest.distance)
   // Stop once the requirement is settled and the reported minimum is accurate.
   if(local.distance===0||interval.lower>=goal-precision&&(interval.lower>=required||local.distance<required))break
   const mid=(interval.start+interval.end)/2
   ensureRig(mid>interval.start&&mid<interval.end,'Clearance could not be proven at the threshold',
    {inconclusive:true,parts:names,time:mid,clearanceM:local.distance,requiredM:minimum})
   for(const [a,b] of [[interval.start,mid],[mid,interval.end]]){
    const c=(a+b)/2,slack=pair.slack(a,c,b)
    const cutoff=Math.max(goal,required)+slack
    const result=pair.measure(c,cutoff)
    consider(result)
    heap.push(bounded(a,c,b,slack,result,interval.lower))
   }
  }
  if(local.distance<required)failures.push({pair,result:local})
  else{
   proven=Math.min(proven,lower)
   if(local.distance<closest.distance)closest={...local,pair}
  }
 }

 function windows(pair){
  const steps=128,step=(end-start)/steps
  const bad=time=>pair.measure(time,minimum).distance<required
  const edge=(good,wrong)=>{for(let i=0;i<18;i++){const m=(good+wrong)/2;if(bad(m))wrong=m;else good=m}return wrong}
  const spans=[]
  let open=null,last=start
  for(let i=0;i<=steps;i++){
   const time=i===steps?end:start+i*step,wrong=bad(time)
   if(wrong&&open===null)open=i?edge(last,time):start
   if(!wrong&&open!==null){spans.push([open,edge(time,last)]);open=null}
   last=time
  }
  if(open!==null)spans.push([open,end])
  return spans
 }
 const round=x=>Math.round(x*1e7)/1e7
 const describe=({distance,time,points})=>({clearanceM:round(distance),time:round(time),points:points?.map(p=>p.map(round)),
  joints:Object.fromEntries([...stage.joints.keys()].filter(id=>clip.tracks.some(t=>t.joint===id)).map(id=>[id,round(stage.value(id,time))]))})
 const summary={requiredM:minimum,interval:[start,end],pairs:pairs.length}
 if(!failures.length)return {pass:true,...summary,parts:[closest.pair.a.id,closest.pair.b.id],partLines:[closest.pair.a.line,closest.pair.b.line],
  ...describe(closest),provenM:round(Math.min(proven,closest.distance)),distanceQueries:work.queries-before,...(openParts.size?{openParts:[...openParts]}:{})}
 failures.sort((a,b)=>a.result.distance-b.result.distance)
 const detailed=failures.slice(0,8).map(({pair,result,inside})=>{
  const spans=inside?[[start,end]]:windows(pair)
  // A brief contact can fall between scan steps. Keep the instant that proved it.
  if(!spans.some(([a,b])=>result.time>=a&&result.time<=b))spans.push([result.time,result.time])
  spans.sort((a,b)=>a[0]-b[0])
  return {parts:[pair.a.id,pair.b.id],partLines:[pair.a.line,pair.b.line],collision:result.distance===0,...describe(result),
   ...(inside?{inside:inside.inside,solid:inside.solid}:{}),shortByM:round(minimum-result.distance),
   firstViolation:round(spans[0][0]),violations:spans.slice(0,6).map(s=>s.map(round))}
 })
 detailed.sort((a,b)=>a.clearanceM-b.clearanceM||a.firstViolation-b.firstViolation)
 const [worst,...others]=detailed
 return {pass:false,...summary,failedPairs:failures.length,...worst,...(others.length?{otherFailures:others}:{}),
  distanceQueries:work.queries-before,...(openParts.size?{openParts:[...openParts]}:{})}
}
