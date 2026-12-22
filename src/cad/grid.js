import {Vector3} from 'three'
import {hermite} from './hermite.js'
import {add,cross,dot,plane,size,sub,unit} from './surfaces.js'

const turnOf=(a,b,c)=>{const u=sub(b,a),v=sub(c,b);return Math.atan2(size(cross(u,v)),dot(u,v))}
// Places where a line of points has a corner, or changes from long to short steps, such as the start of a rounded corner.
function corners(line,closed){
 const n=line.length,out=[]
 for(let i=closed?0:1;i<(closed?n:n-1);i++){
  const a=line[(i+n-1)%n],b=line[i],c=line[(i+1)%n],p=size(sub(b,a)),q=size(sub(c,b))
  if(turnOf(a,b,c)>.44||Math.max(p,q)>2.5*Math.min(p,q))out.push(i)
 }
 return out
}
const spacing=(count,at)=>{const list=[0];for(let i=1;i<count;i++)list.push(list.at(-1)+Math.max(at(i),1e-12));return list}
// Build a solid from grids of points and flat ends. Every grid becomes smooth spline faces that pass through its points.
export function gridBrep({skins,caps}){
 const vertices=[],names=new Map(),surfaces=[],surfaceOf=[],curves=[],loops=[],sameSense=[],known=new Map()
 let lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity]
 for(const {grid} of skins)for(const row of grid)for(const p of row){lo=lo.map((x,k)=>Math.min(x,p[k]));hi=hi.map((x,k)=>Math.max(x,p[k]))}
 const scale=size(sub(hi,lo)),vertex=p=>{const key=p.map(x=>Math.round(x/scale*2e6)).join();if(!names.has(key)){names.set(key,vertices.length);vertices.push(p)}return names.get(key)}
 function edge(points,at){
  if(points.every(p=>size(sub(p,points[0]))<scale*1e-7))return null
  const path=points.map(vertex),forward=path.join(),backward=path.slice().reverse().join()
  if(known.has(forward))return {curve:known.get(forward),forward:true}
  if(known.has(backward))return {curve:known.get(backward),forward:false}
  const a=points[0],b=points.at(-1),length=size(sub(b,a)),d=length?sub(b,a).map(x=>x/length):null
  const straight=length>0&&points.every(p=>size(cross(sub(p,a),d))<=scale*1e-7)
  curves.push({path,closed:false,shape:straight?{kind:'line',a,b,d,length}:{kind:'spline',points,at}})
  known.set(forward,curves.length-1)
  return {curve:curves.length-1,forward:true}
 }
 const face=(surface,sides,natural)=>{
  const loop=sides.filter(Boolean)
  surfaces.push(surface);surfaceOf.push(surfaces.length-1);sameSense.push(natural)
  loops.push([natural?loop:loop.slice().reverse().map(({curve,forward})=>({curve,forward:!forward}))])
 }
 const outlines=[]
 for(const {grid,closed=false,ring=false,reverse=false} of skins){
  const rows=grid.length,n=grid[0].length,columns=closed?n+1:n,point=(r,c)=>grid[r][c%n],middle=grid[Math.floor(rows/2)]
  const u=spacing(columns,i=>grid.reduce((sum,row)=>sum+size(sub(row[i%n],row[i-1])),0)/rows),v=spacing(rows,r=>grid[r].reduce((sum,p,c)=>sum+size(sub(p,grid[r-1][c])),0)/n)
  const split=(count,cuts,whole)=>{
   let list=[...new Set([0,...cuts.filter(i=>i>0&&i<count-1),count-1])].sort((a,b)=>a-b)
   if(whole&&list.length<3){const half=Math.floor((count-1)/2);list=[0,half,count-1]}
   return list
  }
  const bends=new Set(corners(middle,closed))
  for(const row of [grid[0],grid.at(-1)])for(const i of corners(row,closed))bends.add(i)
  const cols=split(columns,[...bends],closed),lines=split(rows,corners(grid.map(row=>row[0]),false),ring)
  for(let k=1;k<cols.length;k++)for(let r=1;r<lines.length;r++){
   const [c0,c1,r0,r1]=[cols[k-1],cols[k],lines[r-1],lines[r]],us=u.slice(c0,c1+1),vs=v.slice(r0,r1+1)
   const net=Array.from({length:r1-r0+1},(_,j)=>Array.from({length:c1-c0+1},(_,i)=>point(r0+j,c0+i)))
   face({kind:'grid',net,us,vs},[edge(net[0],us),edge(net.map(row=>row.at(-1)),vs),edge(net.at(-1).slice().reverse(),us.map(x=>us.at(-1)+us[0]-x).reverse()),edge(net.map(row=>row[0]).reverse(),vs.map(x=>vs.at(-1)+vs[0]-x).reverse())],!reverse)
  }
  outlines.push({grid,cols,u,closed})
 }
 for(const {ring,reverse} of caps){
  // The edges of a flat end already exist on the side faces.
  const owner=outlines.find(({grid})=>grid[0]===ring||grid.at(-1)===ring),{cols,u}=owner,n=ring.length,sides=[]
  for(let k=1;k<cols.length;k++){const points=[];for(let c=cols[k-1];c<=cols[k];c++)points.push(ring[c%n]);sides.push(edge(points,u.slice(cols[k-1],cols[k]+1)))}
  let normal=[0,0,0]
  ring.forEach((p,i)=>{normal=add(normal,cross(p,ring[(i+1)%n]))})
  const z=unit(normal)
  // The outline runs counterclockwise around z. A reversed end looks the other way.
  surfaces.push(plane(ring[0],reverse?z.map(x=>-x):z));surfaceOf.push(surfaces.length-1);sameSense.push(true)
  loops.push([reverse?sides.slice().reverse().map(({curve,forward})=>({curve,forward:!forward})):sides])
 }
 const uses=new Array(curves.length).fill(0)
 for(const [loop] of loops)for(const {curve} of loop)uses[curve]++
 if(uses.some(count=>count!==2))throw Error('The faces do not close')
 return {vertices,surfaces,surfaceOf,curves,loops,sameSense,shells:[{volume:1,faces:surfaceOf.map((_,i)=>i),sample:{v:[0]}}],approximateFaces:0,exactFaces:surfaceOf.length,movedM:0,scale,contains:()=>true}
}
// Control points of a smooth surface through a net, first along each row and then across the rows.
export function netSurface({net,us,vs}){
 const rows=net.map(row=>hermite(row,false,us).control),columns=rows[0].map((_,i)=>hermite(rows.map(row=>row[i]),false,vs).control)
 const scale=list=>list.map(x=>(x-list[0])/(list.at(-1)-list[0]))
 return {grid:columns,knotsU:scale(us),knotsV:scale(vs)}
}
export const moveSkins=({skins,caps},matrix,flip)=>{
 const v=new Vector3(),kept=new Map(),row=list=>{if(!kept.has(list))kept.set(list,list.map(p=>v.fromArray(p).applyMatrix4(matrix).toArray()));return kept.get(list)}
 return {skins:skins.map(skin=>({...skin,grid:skin.grid.map(row),reverse:flip?!skin.reverse:skin.reverse})),caps:caps.map(cap=>({ring:row(cap.ring),reverse:flip?!cap.reverse:cap.reverse}))}
}
