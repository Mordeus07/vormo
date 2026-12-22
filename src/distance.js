// Exact distance between triangle meshes, and the tests that decide whether a point lies inside one.
export const leafSize=2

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
export const clamp=x=>x<0?0:x>1?1:x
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
export function makeTree(corners){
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
export function fit(tree,corners){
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
export const moved=new Float64Array(9*leafSize)
export function moveLeaf(b,node,m){
 let n=0
 for(let s=node.start*9;s<node.end*9;s+=3){
  const x=b.tri[s],y=b.tri[s+1],z=b.tri[s+2]
  moved[n++]=m[0]*x+m[1]*y+m[2]*z+m[3]
  moved[n++]=m[4]*x+m[5]*y+m[6]*z+m[7]
  moved[n++]=m[8]*x+m[9]*y+m[10]*z+m[11]
 }
}
export function boxGap(a,b,m){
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
export function descend(a,b,i,j){
 const p=a.nodes[i],q=b.nodes[j]
 return q.left<0||p.left>=0&&boxSize(a.half,i)>=boxSize(b.half,j)?[[p.left,j],[p.right,j]]:[[i,q.left],[i,q.right]]
}
// Returns `cutoff` when the surfaces are at least that far apart.
export function treeDistance(a,b,m,cutoff,seed,work){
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

// Distance between triangle i of a and triangle j of b, given as offsets into flat corner arrays.
export function triangleGap(a,i,b,j){
 best=Infinity
 triangles(a,i,b,j)
 return best
}

// One vertex per connected surface component is enough to detect an enclosed part.
export function componentSamples(points,index){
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
export function winding(corners,x,y,z){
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
