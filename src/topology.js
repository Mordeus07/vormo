// Corners at the same place become one, however many seams of texture or shading meet there. Tables of plain numbers keep
// this quick for meshes of a million triangles. `reach` is how far apart two corners may be.
export function weldCorners(points,count,reach){
 const cell=reach*4,size=2**Math.ceil(Math.log2(Math.max(16,count*2))),mask=size-1,heads=new Int32Array(size).fill(-1),next=new Int32Array(count),weld=new Int32Array(count),kept=new Float64Array(3*count),far=reach*reach;let total=0
 const hash=(x,y,z)=>{let h=Math.imul(x|0,73856093)^Math.imul(y|0,19349663)^Math.imul(z|0,83492791);h^=h>>>15;h=Math.imul(h,0x2c1b3c6d);return (h^h>>>13)&mask}
 for(let i=0;i<count;i++){
  const x=points[3*i],y=points[3*i+1],z=points[3*i+2],x0=Math.floor((x-reach)/cell),x1=Math.floor((x+reach)/cell),y0=Math.floor((y-reach)/cell),y1=Math.floor((y+reach)/cell),z0=Math.floor((z-reach)/cell),z1=Math.floor((z+reach)/cell);let id=-1
  search:for(let a=x0;a<=x1;a++)for(let b=y0;b<=y1;b++)for(let c=z0;c<=z1;c++)for(let k=heads[hash(a,b,c)];k>=0;k=next[k]){const dx=x-kept[3*k],dy=y-kept[3*k+1],dz=z-kept[3*k+2];if(dx*dx+dy*dy+dz*dz<=far){id=k;break search}}
  if(id<0){id=total++;kept[3*id]=x;kept[3*id+1]=y;kept[3*id+2]=z;const h=hash(Math.floor(x/cell),Math.floor(y/cell),Math.floor(z/cell));next[id]=heads[h];heads[h]=id}
  weld[i]=id
 }
 return {weld,points:kept.subarray(0,3*total),count:total}
}
function groups(count){
 const parents=new Int32Array(count);for(let i=0;i<count;i++)parents[i]=i
 const find=i=>{while(parents[i]!==i){parents[i]=parents[parents[i]];i=parents[i]}return i}
 return {find,join(a,b){parents[find(a)]=find(b)}}
}
// Analyze one indexed or non-indexed triangle mesh for topology only. The original vertices and the export never change.
export function topology(mesh,{allowInnerShells=false}={}){
 const {geometry}=mesh,positions=geometry.attributes.position,index=geometry.index;geometry.computeBoundingBox()
 const {min,max}=geometry.boundingBox,scale=Math.hypot(max.x-min.x,max.y-min.y,max.z-min.z)||1,own=new Float64Array(3*positions.count)
 for(let i=0;i<positions.count;i++){own[3*i]=(positions.getX(i)-min.x)/scale;own[3*i+1]=(positions.getY(i)-min.y)/scale;own[3*i+2]=(positions.getZ(i)-min.z)/scale}
 const {weld,points:p,count:corners}=weldCorners(own,positions.count,1e-7),total=(index||positions).count/3
 const faces=new Int32Array(3*total),volumes=new Float64Array(total),size=2**Math.ceil(Math.log2(Math.max(16,total*4))),mask=size-1,mix=h=>{h^=h>>>16;h=Math.imul(h,0x45d9f3b);return (h^h>>>15)&mask}
 // Every edge remembers its first two faces and how many it has.
 const slots=new Int32Array(size).fill(-1),low=new Int32Array(3*total),high=new Int32Array(3*total),uses=new Int32Array(3*total),first=new Int32Array(3*total),second=new Int32Array(3*total),same=new Int32Array(size).fill(-1)
 let count=0,edges=0,degenerateTriangles=0,duplicateTriangles=0
 for(let f=0;f<total;f++){
  const a=weld[index?index.getX(f*3):f*3],b=weld[index?index.getX(f*3+1):f*3+1],c=weld[index?index.getX(f*3+2):f*3+2],ax=p[3*a],ay=p[3*a+1],az=p[3*a+2],dx=p[3*b]-ax,dy=p[3*b+1]-ay,dz=p[3*b+2]-az,ex=p[3*c]-ax,ey=p[3*c+1]-ay,ez=p[3*c+2]-az,nx=dy*ez-dz*ey,ny=dz*ex-dx*ez,nz=dx*ey-dy*ex
  if(Math.sqrt(nx*nx+ny*ny+nz*nz)<1e-14){degenerateTriangles++;continue}
  const s=Math.min(a,b,c),t=Math.max(a,b,c),m=a+b+c-s-t;let h=mix(Math.imul(s,73856093)^Math.imul(m,19349663)^Math.imul(t,83492791));let twin=false
  for(;same[h]>=0;h=h+1&mask){const o=3*same[h],x=faces[o],y=faces[o+1],z=faces[o+2],l=Math.min(x,y,z),g=Math.max(x,y,z);if(l===s&&g===t&&x+y+z-l-g===m){twin=true;break}}
  if(twin)duplicateTriangles++;else same[h]=count
  faces[3*count]=a;faces[3*count+1]=b;faces[3*count+2]=c;volumes[count]=(ax*nx+ay*ny+az*nz)/6
  for(let j=0;j<3;j++){
   const u=faces[3*count+j],v=faces[3*count+(j+1)%3],l=u<v?u:v,g=u<v?v:u;let k=mix(Math.imul(l,73856093)^Math.imul(g,19349663))
   while(slots[k]>=0&&(low[slots[k]]!==l||high[slots[k]]!==g))k=k+1&mask
   if(slots[k]<0){slots[k]=edges;low[edges]=l;high[edges]=g;edges++}
   const e=slots[k],use=3*count+j;if(uses[e]===0)first[e]=use;else if(uses[e]===1)second[e]=use;uses[e]++
  }
  count++
 }
 const shells=groups(count),fans=groups(count*3);let boundaryEdges=0,nonManifoldEdges=0,windingConflicts=0
 for(let e=0;e<edges;e++){
  if(uses[e]===1){boundaryEdges++;continue}
  if(uses[e]>2){nonManifoldEdges++;continue}
  const a=Math.floor(first[e]/3),u=first[e]%3,b=Math.floor(second[e]/3),v=second[e]%3,alike=faces[first[e]]===faces[second[e]]
  if(alike)windingConflicts++
  shells.join(a,b);fans.join(a*3+u,b*3+(alike?v:(v+1)%3));fans.join(a*3+(u+1)%3,b*3+(alike?(v+1)%3:v))
 }
 const fanOf=new Int32Array(corners).fill(-1),split=new Uint8Array(corners),byShell=new Map();let weldedVertices=0,disconnected=0
 for(let f=0;f<count;f++){
  for(let j=0;j<3;j++){const corner=faces[3*f+j],root=fans.find(3*f+j);if(fanOf[corner]<0){fanOf[corner]=root;weldedVertices++}else if(fanOf[corner]!==root){if(!split[corner]){split[corner]=1;disconnected++}else fanOf[corner]=root}}
  const shell=shells.find(f);byShell.set(shell,(byShell.get(shell)||0)+volumes[f])
 }
 const canMeasure=!(boundaryEdges||nonManifoldEdges||windingConflicts||disconnected),nonPositiveShells=canMeasure?[...byShell.values()].filter(v=>v<=1e-16).length:null,signedVolume=[...byShell.values()].reduce((a,b)=>a+b,0)
 const orientationOK=allowInnerShells?signedVolume>1e-16:nonPositiveShells===0
 return {watertight:Boolean(count&&canMeasure&&!degenerateTriangles&&!duplicateTriangles&&orientationOK),triangles:total,weldedVertices,weldToleranceM:scale*1e-7,
  boundaryEdges,nonManifoldEdges,disconnectedVertexFans:disconnected,windingConflicts,degenerateTriangles,duplicateTriangles,shells:byShell.size,nonPositiveShells}
}
