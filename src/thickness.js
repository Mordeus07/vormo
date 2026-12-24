import {fit,makeTree} from './distance.js'
import {gather,readMesh} from './pose.js'

// Nearest hit of a ray with the triangles of a tree, beyond `from`.
export function castRay(tree,ox,oy,oz,dx,dy,dz,from=0,limit=Infinity){
 // A ray along an axis would divide by zero and find every box in its way.
 dx||=1e-30;dy||=1e-30;dz||=1e-30
 const {nodes,center,half,tri}=tree,ix=1/dx,iy=1/dy,iz=1/dz,stack=[0]
 let best=limit,triangle=-1
 const enter=n=>{
  const cx=(center[3*n]-ox)*ix,cy=(center[3*n+1]-oy)*iy,cz=(center[3*n+2]-oz)*iz
  // A little slack keeps rays that run exactly along the side of a box.
  const hx=Math.abs((half[3*n]+1e-9)*ix),hy=Math.abs((half[3*n+1]+1e-9)*iy),hz=Math.abs((half[3*n+2]+1e-9)*iz)
  // A ray inside a slab gives NaN or infinities, which these comparisons treat as open.
  let near=-Infinity,far=Infinity
  if(cx-hx>near)near=cx-hx;if(cx+hx<far)far=cx+hx
  if(cy-hy>near)near=cy-hy;if(cy+hy<far)far=cy+hy
  if(cz-hz>near)near=cz-hz;if(cz+hz<far)far=cz+hz
  return far<0||near>far+1e-12?Infinity:near
 }
 while(stack.length){
  const id=stack.pop(),node=nodes[id]
  if(enter(id)>=best)continue
  // The nearer half comes first, so that most of the other half is never looked at.
  if(node.left>=0){if(enter(node.left)<enter(node.right))stack.push(node.right,node.left);else stack.push(node.left,node.right);continue}
  for(let i=node.start;i<node.end;i++){
   const o=9*i,ax=tri[o],ay=tri[o+1],az=tri[o+2]
   const e1x=tri[o+3]-ax,e1y=tri[o+4]-ay,e1z=tri[o+5]-az,e2x=tri[o+6]-ax,e2y=tri[o+7]-ay,e2z=tri[o+8]-az
   const px=dy*e2z-dz*e2y,py=dz*e2x-dx*e2z,pz=dx*e2y-dy*e2x,det=e1x*px+e1y*py+e1z*pz
   if(det===0)continue
   const sx=ox-ax,sy=oy-ay,sz=oz-az,u=(sx*px+sy*py+sz*pz)/det
   if(u<-1e-9||u>1+1e-9)continue
   const qx=sy*e1z-sz*e1y,qy=sz*e1x-sx*e1z,qz=sx*e1y-sy*e1x,v=(dx*qx+dy*qy+dz*qz)/det
   if(v<-1e-9||u+v>1+1e-9)continue
   const t=(e2x*qx+e2y*qy+e2z*qz)/det
   if(t>from&&t<best){best=t;triangle=node.start<=i?tree.order[i]:-1}
  }
 }
 return triangle<0?null:{distance:best,triangle}
}

// Wall thickness of a closed part, measured straight inward from points spread over its whole surface.
export function wallThickness(mesh,samples=12000){
 const {points,index}=readMesh(mesh),corners=gather(points,index),tree=makeTree(corners),count=corners.length/9,areas=[],normals=[]
 fit(tree,corners)
 let total=0,scale=0
 for(const x of corners)scale=Math.max(scale,Math.abs(x))
 for(let i=0;i<count;i++){
  const [a,b,c]=[0,3,6].map(k=>corners.subarray(9*i+k,9*i+k+3)),u=[0,1,2].map(k=>b[k]-a[k]),v=[0,1,2].map(k=>c[k]-a[k])
  const n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]],length=Math.hypot(...n)
  areas.push(length/2);normals.push(length?n.map(x=>x/length):null);total+=length/2
 }
 const found=[],skip=scale*1e-7
 let minimum={thicknessM:Infinity}
 for(let i=0;i<count;i++){
  const n=normals[i]
  if(!n)continue
  // Every face gets its middle. Larger faces get a regular pattern.
  const rows=Math.max(1,Math.min(64,Math.round(Math.sqrt(areas[i]/total*samples))))
  for(let r=0;r<rows;r++)for(let k=0;k<=2*r;k++){
   const down=k%2,x=(r+(down?1/3:2/3))/rows,along=((k-down)/2+(down?2/3:1/3))/rows,w=[1-x,x-along,along]
   const p=[0,1,2].map(d=>w[0]*corners[9*i+d]+w[1]*corners[9*i+3+d]+w[2]*corners[9*i+6+d])
   const hit=castRay(tree,...p,-n[0],-n[1],-n[2],skip)
   if(!hit)continue
   found.push([hit.distance,areas[i]/(rows*rows)])
   if(hit.distance<minimum.thicknessM)minimum={thicknessM:hit.distance,point:p}
  }
 }
 found.sort((a,b)=>a[0]-b[0])
 const half=found.reduce((sum,[,area])=>sum+area,0)/2
 let sum=0
 const typical=found.find(([,area])=>(sum+=area)>=half)
 return {minimumM:minimum.thicknessM,typicalM:typical?.[0]??Infinity,point:minimum.point,samples:found.length}
}
