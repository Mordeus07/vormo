import {weldCorners} from './topology.js'
// Remove needle triangles without moving the surface. Such a triangle has its middle corner on its longest side.
// Turning that side toward the neighbor gives both triangles real area. Very short sides are collapsed.
export function removeNeedles(position,index,{shortest,thinnest}){
 const count=position.length/3,{weld,points:flat,count:kept}=weldCorners(position,count,shortest)
 // Most meshes have no needles at all. They are only welded.
 const tidy=[];let narrow=false
 for(let i=0;i<index.length;i+=3){
  const a=weld[index[i]],b=weld[index[i+1]],c=weld[index[i+2]];if(a===b||b===c||a===c)continue;tidy.push(a,b,c)
  const ux=flat[3*b]-flat[3*a],uy=flat[3*b+1]-flat[3*a+1],uz=flat[3*b+2]-flat[3*a+2],vx=flat[3*c]-flat[3*a],vy=flat[3*c+1]-flat[3*a+1],vz=flat[3*c+2]-flat[3*a+2],wx=vx-ux,wy=vy-uy,wz=vz-uz,x=uy*vz-uz*vy,y=uz*vx-ux*vz,z=ux*vy-uy*vx;if(Math.sqrt(x*x+y*y+z*z)<thinnest*Math.sqrt(Math.max(ux*ux+uy*uy+uz*uz,vx*vx+vy*vy+vz*vz,wx*wx+wy*wy+wz*wz)))narrow=true
 }
 if(!narrow)return {position:Array.from(flat),index:tidy}
 const points=Array.from({length:kept},(_,i)=>[flat[3*i],flat[3*i+1],flat[3*i+2]])
 let faces=[]
 for(let i=0;i<index.length;i+=3){const f=[weld[index[i]],weld[index[i+1]],weld[index[i+2]]];if(new Set(f).size===3)faces.push(f)}
 const sub=(a,b)=>a.map((x,k)=>x-b[k]),length=(a,b)=>Math.hypot(...sub(points[a],points[b]))
 const height=f=>{
  const u=sub(points[f[1]],points[f[0]]),v=sub(points[f[2]],points[f[0]])
  const area=Math.hypot(u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0])
  return area/Math.max(length(f[0],f[1]),length(f[1],f[2]),length(f[2],f[0]))
 }
 for(let round=0;round<12;round++){
  const edges=new Map()
  faces.forEach((f,i)=>f.forEach((a,k)=>edges.set(a+':'+f[(k+1)%3],i)))
  const touched=new Set()
  let changed=0
  faces.forEach((f,i)=>{
   if(touched.has(i)||height(f)>=thinnest)return
   const k=[0,1,2].reduce((best,j)=>length(f[j],f[(j+1)%3])>length(f[best],f[(best+1)%3])?j:best,0),a=f[k],b=f[(k+1)%3],c=f[(k+2)%3]
   const j=edges.get(b+':'+a)
   if(j===undefined||touched.has(j)||j===i)return
   const d=faces[j].find(v=>v!==a&&v!==b)
   if(d===c||edges.has(c+':'+d)||edges.has(d+':'+c))return
   const first=[c,a,d],second=[d,b,c]
   if(Math.min(height(first),height(second))<=Math.min(height(f),height(faces[j])))return
   faces[i]=first;faces[j]=second;touched.add(i).add(j);changed++
   // Edges around the pair are stale now, so their triangles wait for the next round.
   for(const v of [first,second])v.forEach((p,n)=>{const other=edges.get(v[(n+1)%3]+':'+p);if(other!==undefined)touched.add(other)})
  })
  if(!changed)break
 }
 return {position:points.flat(),index:faces.flat()}
}
