import {Vector3} from 'three'

export class DecalError extends Error{constructor(message,details={}){super(message);this.details=details}}
const mix=(a,b,t)=>a.map((x,k)=>x+(b[k]-x)*t)
// Keep the part of a polygon where sign*p[axis] <= limit. Points carry [x, y, depth, position, normal].
function clip(polygon,axis,sign,limit){
 const out=[]
 polygon.forEach((a,i)=>{
  const b=polygon[(i+1)%polygon.length],da=limit-sign*a[axis],db=limit-sign*b[axis]
  if(da>=0)out.push(a)
  if(da>0!==db>0&&da!==db){const t=da/(da-db);out.push([0,1,2].map(k=>a[k]+(b[k]-a[k])*t).concat([mix(a[3],b[3],t),mix(a[4],b[4],t)]))}
 })
 return out
}
// Cut out the part of a surface that a rectangle covers when it is pressed on along -facing, and raise it slightly.
export function projectDecal({position,normal,index},{at,facing,spin,size:[width,height],depth}){
 const f=facing.clone().normalize(),up=Math.abs(f.y)>.99?new Vector3(0,0,f.y>0?-1:1):new Vector3(0,1,0)
 const right=new Vector3().crossVectors(up,f).normalize(),top=new Vector3().crossVectors(f,right)
 if(spin){right.applyAxisAngle(f,spin*Math.PI/180);top.applyAxisAngle(f,spin*Math.PI/180)}
 const lift=Math.max(2e-5,Math.min(width,height)*1.5e-3),mesh={position:[],normal:[],uv:[],index:[]},p=new Vector3(),n=new Vector3()
 let covered=0,steepest=1
 for(let i=0;i<index.length;i+=3){
  const corners=[0,1,2].map(k=>{
   const v=index[i+k],q=position.slice(3*v,3*v+3)
   p.fromArray(q).sub(at)
   return [p.dot(right),p.dot(top),p.dot(f),Array.from(q),Array.from(normal.slice(3*v,3*v+3))]
  })
  const [a,b,c]=corners,flat=((b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]))/2
  if(flat<=0)continue
  p.fromArray(b[3]).sub(n.fromArray(a[3]));const face=new Vector3().fromArray(c[3]).sub(n).negate().cross(p).normalize(),slope=face.dot(f)
  if(slope<.12)continue
  let polygon=corners
  for(const [axis,sign,limit] of [[0,1,width/2],[0,-1,width/2],[1,1,height/2],[1,-1,height/2],[2,1,depth],[2,-1,depth]])if(polygon.length)polygon=clip(polygon,axis,sign,limit)
  if(polygon.length<3)continue
  const first=mesh.position.length/3
  for(const [x,y,,q,m] of polygon){
   n.fromArray(m).normalize()
   mesh.position.push(...q.map((v,k)=>v+n.getComponent(k)*lift));mesh.normal.push(n.x,n.y,n.z);mesh.uv.push(x/width+.5,.5-y/height)
  }
  for(let k=1;k<polygon.length-1;k++){
   const area=Math.abs((polygon[k][0]-polygon[0][0])*(polygon[k+1][1]-polygon[0][1])-(polygon[k][1]-polygon[0][1])*(polygon[k+1][0]-polygon[0][0]))/2
   if(area<width*height*1e-10)continue
   mesh.index.push(first,first+k,first+k+1);covered+=area;steepest=Math.min(steepest,slope)
  }
 }
 const share=covered/(width*height)
 if(!mesh.index.length)throw new DecalError('The decal does not reach the surface')
 return {mesh,share,steepestDeg:Math.acos(Math.min(1,steepest))*180/Math.PI,liftM:lift}
}
