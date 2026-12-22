import {add,angles,cross,curvature,dot,measure,plane,size,sub,unit} from './surfaces.js'

const round=(x,step)=>Math.round(x/step)
// Turn a closed triangle mesh into solids with exact faces. `surfaces` are the surfaces it may lie on.
// Triangles that lie on none of them become flat faces and are counted.
export function makeBrep(position,index,surfaces){
 let lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity]
 for(let i=0;i<position.length;i++){lo[i%3]=Math.min(lo[i%3],position[i]);hi[i%3]=Math.max(hi[i%3],position[i])}
 const scale=size(sub(hi,lo)),names=new Map(),points=[],weld=[]
 for(let i=0;i<position.length;i+=3){
  const p=[position[i],position[i+1],position[i+2]],key=p.map(x=>round(x,scale*2e-7)).join()
  if(!names.has(key)){names.set(key,points.length);points.push(p)}
  weld.push(names.get(key))
 }
 const faces=[]
 for(let i=0;i<index.length;i+=3){
  const v=[weld[index[i]],weld[index[i+1]],weld[index[i+2]]]
  if(v[0]===v[1]||v[1]===v[2]||v[2]===v[0])continue
  const n=cross(sub(points[v[1]],points[v[0]]),sub(points[v[2]],points[v[0]])),area=size(n)
  faces.push({v,n:area>0?n.map(x=>x/area):null,area,surface:-1,group:-1})
 }
 // --- Which surface does each triangle lie on?
 const list=distinct(surfaces,scale),flats=list.map((s,i)=>[s,i]).filter(([s])=>s.kind==='plane'),curved=list.map((s,i)=>[s,i]).filter(([s])=>s.kind!=='plane')
 const height=face=>{const [a,b,c]=face.v.map(i=>points[i]);return face.area/Math.max(size(sub(b,a)),size(sub(c,b)),size(sub(a,c)))}
 for(const face of faces){
  if(!face.n)continue
  const p=face.v.map(i=>points[i]),thin=height(face)<scale*1e-5
  let best=Infinity
  for(const [s,i] of flats){
   const off=Math.max(...p.map(q=>Math.abs(measure(s,q).d)))
   if(off<scale*1.2e-5&&(thin||Math.abs(dot(s.z,face.n))>.99995)&&off<best){best=off;face.surface=i}
  }
  if(face.surface>=0)continue
  const middle=p[0].map((x,k)=>(x+p[1][k]+p[2][k])/3)
  for(const [s,i] of curved){
   const reach=Math.min(curvature(s,middle),scale)*(s.kind==='sphere'||s.kind==='torus'?5e-3:3e-3)+scale*1.2e-5
   if(p.some(q=>Math.abs(measure(s,q).d)>reach))continue
   const turn=Math.acos(Math.min(1,Math.abs(dot(measure(s,middle).n,face.n)))),score=turn+p.reduce((sum,q)=>sum+Math.abs(measure(s,q).d),0)/reach*.02
   if((turn<.14||thin)&&score<best){best=score;face.surface=i}
  }
 }
 const edges=new Map()
 faces.forEach((face,f)=>face.v.forEach((a,k)=>{
  const b=face.v[(k+1)%3],key=a<b?a+':'+b:b+':'+a
  if(!edges.has(key))edges.set(key,[])
  edges.get(key).push({f,a,b})
 }))
 for(const [key,sides] of edges)if(sides.length!==2)throw Error('The surface is not closed at edge '+key)
 // A sliver without a clear direction joins the neighbor across its longest side.
 for(let pass=0;pass<4;pass++)faces.forEach((face,f)=>{
  if(face.surface>=0||height(face)>scale*1e-5)return
  let longest=0
  face.v.forEach((a,k)=>{const b=face.v[(k+1)%3],length=size(sub(points[a],points[b]));if(length<=longest)return;const other=edges.get(a<b?a+':'+b:b+':'+a).find(side=>side.f!==f);if(other&&faces[other.f].surface>=0){longest=length;face.surface=faces[other.f].surface}})
 })
 // What is left becomes flat faces of its own.
 let approximate=0
 const across=(f,visit)=>faces[f].v.forEach((a,k)=>{const b=faces[f].v[(k+1)%3];for(const side of edges.get(a<b?a+':'+b:b+':'+a))if(side.f!==f)visit(side.f)})
 faces.forEach((face,f)=>{
  if(face.surface>=0)return
  const n=face.n||[0,1,0],s=plane(points[face.v[0]],n),id=list.push(s)-1,queue=[f]
  approximate++;face.surface=id
  while(queue.length)across(queue.pop(),g=>{const other=faces[g];if(other.surface<0&&other.n&&dot(other.n,n)>.9999999&&other.v.every(v=>Math.abs(measure(s,points[v]).d)<scale*1e-7)){other.surface=id;queue.push(g)}})
 })

 // --- Connected faces. Round ones that close on themselves are cut in halves, which every CAD program understands.
 const component=(same,assign)=>{
  let count=0
  faces.forEach((face,f)=>{
   if(face.group>=0)return
   const id=count++,queue=[f];face.group=id
   while(queue.length)across(queue.pop(),g=>{if(faces[g].group<0&&same(faces[f],faces[g])){faces[g].group=id;queue.push(g)}})
  })
  return count
 }
 faces.forEach(face=>{face.half=0})
 let count=component((a,b)=>a.surface===b.surface)
 const members=Array.from({length:count},()=>[])
 faces.forEach((face,f)=>members[face.group].push(f))
 for(const group of members){
  const s=list[faces[group[0]].surface]
  if(s.kind==='plane')continue
  const turns=group.map(f=>angles(s,faces[f].v.map(i=>points[i]).reduce((sum,p)=>add(sum,p,1/3),[0,0,0])))
  for(let k=0;k<turns[0].length;k++){
   const bins=new Uint8Array(24)
   for(const face of group)for(const v of faces[face].v){const a=angles(s,points[v])[k];if(s.kind==='torus'||size(add(sub(points[v],s.o),s.z,-dot(sub(points[v],s.o),s.z)))>scale*1e-6)bins[Math.min(23,Math.floor((a/(2*Math.PI)+.5)*24))]=1}
   for(const t of turns)bins[Math.min(23,Math.floor((t[k]/(2*Math.PI)+.5)*24))]=1
   let gap=0,run=0
   for(let i=0;i<48;i++){run=bins[i%24]?0:run+1;gap=Math.max(gap,run)}
   if(gap<=3)group.forEach((f,i)=>{faces[f].half+=(turns[i][k]>=0?1:2)*(k?4:1)})
  }
 }
 faces.forEach(face=>{face.group=-1})
 count=component((a,b)=>a.surface===b.surface&&a.half===b.half)

 // --- Edges between faces, as chains that end where three faces meet
 const at=points.map(()=>[]),chains=[]
 for(const sides of edges.values()){
  const [s,t]=sides
  if(faces[s.f].group===faces[t.f].group)continue
  const seam=faces[s.f].surface===faces[t.f].surface,surface=list[faces[s.f].surface]
  let cut=null
  if(seam){
   // The edge lies where the two halves meet. Remember on which side of the axis, or of the tube.
   const middle=points[s.a].map((x,k)=>(x+points[s.b][k])/2),[u,v]=angles(surface,middle),around=faces[s.f].half%4!==faces[t.f].half%4
   cut=around?{k:0,at:Math.abs(u)<Math.PI/2?0:Math.PI}:{k:1,at:Math.abs(v)<Math.PI/2?0:Math.PI}
  }
  // `left` is the face whose triangles run from a to b.
  const edge={a:s.a,b:s.b,left:faces[s.f].group,right:faces[t.f].group,cut,used:false}
  edge.key=[Math.min(edge.left,edge.right),Math.max(edge.left,edge.right),cut?cut.k+':'+cut.at:''].join()
  at[edge.a].push(edge);at[edge.b].push(edge);chains.push(edge)
 }
 const direction=(edge,from)=>unit(sub(points[edge.a===from?edge.b:edge.a],points[from]))
 const corner=v=>at[v].length!==2||at[v][0].key!==at[v][1].key||dot(direction(at[v][0],v),direction(at[v][1],v))>-.8
 const curves=[],constraints=new Map()
 const follow=(edge,from)=>{
  const path=[from],start=edge
  let v=from
  for(;;){
   edge.used=true;v=edge.a===v?edge.b:edge.a;path.push(v)
   if(corner(v)||v===from)break
   edge=at[v].find(other=>other!==edge)
  }
  const forward=start.a===from
  curves.push({path,left:forward?start.left:start.right,right:forward?start.right:start.left,cut:start.cut,closed:v===from})
 }
 points.forEach((_,v)=>{if(at[v].length&&corner(v))for(const edge of at[v])if(!edge.used)follow(edge,v)})
 for(const edge of chains)if(!edge.used)follow(edge,edge.a)

 // --- Move the points of all edges onto the exact surfaces
 const surfaceOf=[]
 faces.forEach(face=>{surfaceOf[face.group]=face.surface})
 for(const curve of curves)for(const v of curve.path){
  if(!constraints.has(v))constraints.set(v,new Map())
  const map=constraints.get(v)
  for(const group of [curve.left,curve.right])map.set(surfaceOf[group],list[surfaceOf[group]])
  if(curve.cut){
   const s=list[surfaceOf[curve.left]],y=cross(s.z,s.x)
   if(curve.cut.k===0)map.set('cut'+surfaceOf[curve.left],plane(s.o,y))
   else map.set('ring'+surfaceOf[curve.left],plane(s.o,s.z))
  }
 }
 const exact=points.map(p=>p.slice())
 let moved=0
 for(const [v,map] of constraints){exact[v]=settle(points[v],[...map.values()]);moved=Math.max(moved,size(sub(exact[v],points[v])))}

 // --- Geometry of each edge
 const tolerance=scale*2e-6
 for(const curve of curves){
  const p=curve.path.map(v=>exact[v])
  curve.shape=lineThrough(p,tolerance)||circleThrough(p,curve.closed,tolerance)||{kind:'spline',points:p}
 }
 // --- Loops around each face
 const loops=Array.from({length:count},()=>[])
 const outgoing=new Map()
 curves.forEach((curve,i)=>{
  for(const [group,forward] of [[curve.left,true],[curve.right,false]]){
   const start=forward?curve.path[0]:curve.path.at(-1),key=group+':'+start
   if(!outgoing.has(key))outgoing.set(key,[])
   outgoing.get(key).push({curve:i,forward,group,start,end:forward?curve.path.at(-1):curve.path[0],used:false})
  }
 })
 for(const starts of outgoing.values())for(const first of starts){
  if(first.used)continue
  const loop=[]
  let step=first
  for(let guard=0;guard<100000;guard++){
   step.used=true;loop.push({curve:step.curve,forward:step.forward})
   if(step.end===first.start)break
   const next=(outgoing.get(step.group+':'+step.end)||[]).filter(other=>!other.used)
   if(!next.length)throw Error('A face has an open outline')
   step=next[0]
  }
  loops[first.group].push(loop)
 }
 const area=new Float64Array(count),sense=new Float64Array(count)
 faces.forEach(face=>{
  area[face.group]+=face.area/2
  if(face.n){const middle=face.v.map(i=>points[i]).reduce((sum,p)=>add(sum,p,1/3),[0,0,0]);sense[face.group]+=dot(measure(list[face.surface],middle).n,face.n)*face.area}
 })
 // --- Separate bodies and the hollows inside them
 const parent=Array.from({length:count},(_,i)=>i),find=i=>{while(parent[i]!==i)i=parent[i]=parent[parent[i]];return i}
 for(const curve of curves)parent[find(curve.left)]=find(curve.right)
 const shells=new Map()
 faces.forEach(face=>{
  const id=find(face.group),[a,b,c]=face.v.map(i=>points[i])
  if(!shells.has(id))shells.set(id,{faces:new Set(),volume:0,sample:face})
  const shell=shells.get(id);shell.faces.add(face.group);shell.volume+=dot(a,cross(b,c))/6
 })
 return {vertices:exact,surfaces:list,surfaceOf,curves,loops,sameSense:Array.from(sense,x=>x>=0),area:Array.from(area),shells:[...shells.values()].map(shell=>({...shell,faces:[...shell.faces]})),
  approximateFaces:approximate,exactFaces:count-approximate,movedM:moved,scale,contains:(shell,p)=>inside(faces.filter(face=>shell.faces.includes(face.group)),points,p)}
}
function inside(faces,points,p){
 let sum=0
 for(const {v} of faces){
  const [a,b,c]=v.map(i=>sub(points[i],p)),x=size(a),y=size(b),z=size(c)
  sum+=2*Math.atan2(dot(a,cross(b,c)),x*y*z+dot(a,b)*z+dot(b,c)*x+dot(c,a)*y)
 }
 return Math.abs(sum/(4*Math.PI))>.5
}
// Equal surfaces of different parts become one, so that faces in one plane join.
function distinct(surfaces,scale){
 const list=[],tolerance=scale*1e-7
 for(const s of surfaces){
  const same=list.some(other=>{
   if(other.kind!==s.kind)return false
   if(s.kind==='plane')return Math.abs(dot(s.z,other.z))>1-1e-12&&Math.abs(measure(other,s.o).d)<tolerance
   if(Math.abs(other.r-s.r)>tolerance&&s.kind!=='cone')return false
   if(s.kind==='sphere')return size(sub(s.o,other.o))<tolerance
   if(Math.abs(dot(s.z,other.z))<1-1e-12)return false
   const d=sub(s.o,other.o),off=size(add(d,other.z,-dot(d,other.z)))
   if(s.kind==='cylinder')return off<tolerance
   if(s.kind==='torus')return size(d)<tolerance&&Math.abs(s.major-other.major)<tolerance
   const flip=Math.sign(dot(s.z,other.z)),h=dot(d,other.z)
   return off<tolerance&&Math.abs(s.slope*flip-other.slope)<1e-9&&Math.abs(other.r+other.slope*h-s.r)<tolerance
  })
  if(!same)list.push(s)
 }
 return list
}
// Closest point that lies on all given surfaces. Nearly parallel surfaces share one step.
function settle(start,surfaces){
 let p=start.slice()
 for(let round=0;round<12;round++){
  const rows=surfaces.map(s=>measure(s,p))
  if(rows.every(r=>Math.abs(r.d)<1e-13))break
  // Solve in the space of the normals with a small damping: x = J^T (J J^T + e)^-1 (-d)
  const n=rows.length,a=rows.map((r,i)=>[...rows.map((q,j)=>dot(r.n,q.n)+(i===j?1e-7:0)),-r.d])
  for(let i=0;i<n;i++){
   let best=i
   for(let j=i+1;j<n;j++)if(Math.abs(a[j][i])>Math.abs(a[best][i]))best=j
   ;[a[i],a[best]]=[a[best],a[i]]
   for(let j=0;j<n;j++)if(j!==i){const f=a[j][i]/a[i][i];for(let k=i;k<=n;k++)a[j][k]-=f*a[i][k]}
  }
  const step=rows.reduce((sum,r,i)=>add(sum,r.n,a[i][n]/a[i][i]),[0,0,0])
  p=add(p,step)
  if(size(step)<1e-14)break
 }
 return size(sub(p,start))<1?p:start
}
function lineThrough(p,tolerance){
 const a=p[0],b=p.at(-1),length=size(sub(b,a))
 if(length<1e-12)return null
 const d=sub(b,a).map(x=>x/length)
 return p.every(q=>size(cross(sub(q,a),d))<=tolerance)?{kind:'line',a,b,d,length}:null
}
export function circleThrough(p,closed,tolerance){
 const n=closed?p.length-1:p.length
 if(n<3)return null
 const a=p[0],b=p[Math.floor(n/3)||1],c=p[closed?Math.floor(2*n/3):n-1],u=sub(b,a),v=sub(c,a),w=cross(u,v),ww=dot(w,w)
 if(ww<1e-30)return null
 const k=add(cross(w,u).map(x=>x*dot(v,v)),cross(v,w),dot(u,u)).map(x=>x/(2*ww)),center=add(a,k),radius=size(k),z=unit(w)
 if(radius>1e5||!p.every(q=>Math.abs(size(sub(q,center))-radius)<=tolerance&&Math.abs(dot(sub(q,center),z))<=tolerance))return null
 return {kind:'circle',center,radius,z,x:unit(sub(a,center))}
}
