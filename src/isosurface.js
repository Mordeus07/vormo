// The surface where a field on a regular grid passes through zero, as a closed mesh. Values below zero are inside.
// Each cube is split into six tetrahedra. Neighbors split their shared face in the same way, so no gap can appear.
const orders=[[1,2,4],[1,4,2],[2,1,4],[2,4,1],[4,1,2],[4,2,1]]
const parity=list=>{let n=0;for(let i=0;i<list.length;i++)for(let j=i+1;j<list.length;j++)if(list[i]>list[j])n++;return n%2?-1:1}
const tetrahedra=orders.map(([a,b,c])=>({corners:[0,a,a+b,7],sign:parity([a,b,c])}))
let slots=new Int32Array(0)
export function isosurface(field,[nx,ny,nz],lo,cell){
 const total=nx*ny*nz,step=[0,1,nx,nx+1,nx*ny,nx*ny+1,nx*ny+nx,nx*ny+nx+1],points=[],triangles=[]
 if(slots.length<total*8)slots=new Int32Array(total*8)
 slots.fill(-1,0,total*8)
 const place=o=>[o%nx,Math.floor(o/nx)%ny,Math.floor(o/(nx*ny))]
 const cut=(o,a,b)=>{
  // Every edge runs from a lower corner to a higher one, so both cubes beside it find the same point.
  if(a>b){const c=a;a=b;b=c}
  const from=o+step[a],slot=8*from+(b-a);if(slots[slot]>=0)return slots[slot]
  const p=field[from],q=field[o+step[b]],t=Math.min(.999,Math.max(.001,p/(p-q))),[i,j,k]=place(from),d=b-a
  points.push(lo[0]+(i+(d&1?t:0))*cell,lo[1]+(j+(d&2?t:0))*cell,lo[2]+(k+(d&4?t:0))*cell);return slots[slot]=points.length/3-1
 }
 for(let k=0;k<nz-1;k++)for(let j=0;j<ny-1;j++)for(let i=0;i<nx-1;i++){
  const o=(k*ny+j)*nx+i;let below=0;for(let c=0;c<8;c++)if(field[o+step[c]]<0)below++
  if(!below||below===8)continue
  for(const {corners,sign} of tetrahedra){
   const inside=[],outside=[];for(let c=0;c<4;c++)(field[o+step[corners[c]]]<0?inside:outside).push(c)
   if(!inside.length||!outside.length)continue
   const e=(a,b)=>cut(o,corners[a],corners[b]),turn=sign*parity([...inside,...outside]),face=(a,b,c)=>{if(turn>0)triangles.push(a,b,c);else triangles.push(a,c,b)}
   if(inside.length===1)face(e(inside[0],outside[0]),e(inside[0],outside[1]),e(inside[0],outside[2]))
   else if(inside.length===3)face(e(inside[0],outside[0]),e(inside[1],outside[0]),e(inside[2],outside[0]))
   else{const a=e(inside[0],outside[0]),b=e(inside[0],outside[1]),c=e(inside[1],outside[1]),d=e(inside[1],outside[0]);face(a,b,c);face(a,c,d)}
  }
 }
 return {points:Float64Array.from(points),triangles:Uint32Array.from(triangles)}
}
export function volumeOf({points:p,triangles:t}){
 let sum=0
 for(let i=0;i<t.length;i+=3){const [a,b,c]=[3*t[i],3*t[i+1],3*t[i+2]];sum+=p[a]*(p[b+1]*p[c+2]-p[b+2]*p[c+1])+p[a+1]*(p[b+2]*p[c]-p[b]*p[c+2])+p[a+2]*(p[b]*p[c+1]-p[b+1]*p[c])}
 return sum/6
}
