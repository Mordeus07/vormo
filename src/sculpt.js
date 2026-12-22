import {BufferGeometry,Float32BufferAttribute,Vector3} from 'three'

export const maxFaces=60000
export class SculptError extends Error{
 constructor(message,details={}){super(message);this.details=details}
}
export function requireMesh(condition,message,details){
 if(!condition)throw new SculptError(message,details)
}
const point=v=>new Vector3(...v)
const edgeId=(a,b)=>a<b?a+':'+b:b+':'+a
const mid=(a,b)=>a.map((x,i)=>(x+b[i])/2)
const zero=()=>[0,0,0]
function mean(points){
 const out=zero()
 for(const p of points)for(let a=0;a<3;a++)out[a]+=p[a]
 return out.map(v=>v/points.length)
}
export function connect(mesh){
 const vertices=mesh.vertices,faces=mesh.faces
 requireMesh(vertices.length>=4&&vertices.length<=maxFaces&&faces.length>=4&&faces.length<=maxFaces,'Editable mesh exceeds vertex or polygon limits')
 requireMesh(vertices.every(p=>p.length===3&&p.every(x=>Number.isFinite(x)&&Math.abs(x)<=10000)),'Editable mesh has invalid coordinates')
 const edges=new Map(),neighbors=vertices.map(()=>new Set()),incident=vertices.map(()=>[])
 faces.forEach((face,id)=>{
  requireMesh([3,4].includes(face.length)&&new Set(face).size===face.length&&face.every(v=>Number.isInteger(v)&&v>=0&&v<vertices.length),
   'Faces need three or four distinct, valid vertex IDs',{face:id})
  face.forEach((a,i)=>{
   const b=face[(i+1)%face.length],key=edgeId(a,b)
   if(!edges.has(key))edges.set(key,{a:Math.min(a,b),b:Math.max(a,b),uses:[]})
   edges.get(key).uses.push({face:id,direction:a<b?1:-1})
   neighbors[a].add(b);neighbors[b].add(a);incident[a].push(id)
  })
 })
 let boundary=0,nonManifold=0,winding=0
 for(const e of edges.values()){
  if(e.uses.length===1)boundary++
  else if(e.uses.length!==2)nonManifold++
  else if(e.uses[0].direction===e.uses[1].direction)winding++
 }
 const unused=incident.filter(f=>!f.length).length
 requireMesh(!boundary&&!nonManifold&&!winding&&!unused,'Editable meshes require closed, consistently wound face loops',{boundaryEdges:boundary,nonManifoldEdges:nonManifold,windingConflicts:winding,unusedVertices:unused})
 return {edges,neighbors,incident}
}
export function topologySummary(mesh){
 const adjacency=connect(mesh)
 const quads=mesh.faces.filter(f=>f.length===4).length
 const poles=adjacency.neighbors.filter(v=>v.size!==4).length
 return {vertices:mesh.vertices.length,edges:adjacency.edges.size,faces:mesh.faces.length,quads,triangleFaces:mesh.faces.length-quads,poles}
}
export function topologyData(mesh){
 const {edges}=connect(mesh)
 return {vertices:mesh.vertices,faces:mesh.faces,edges:[...edges.values()].map(e=>({id:edgeId(e.a,e.b),vertices:[e.a,e.b],faces:e.uses.map(u=>u.face)}))}
}
export function ringCage(count,rings){
 requireMesh(Number.isInteger(count)&&count>=6&&count<=128,'Cage requires 6 to 128 samples around each ring')
 requireMesh(rings.length>=2&&rings.length<=96,'Cage requires 2 to 96 rings')
 const vertices=[],faces=[]
 for(let j=0;j<rings.length;j++){
  const [y,rx,rz,z]=rings[j]
  requireMesh(rx>0&&rz>0&&(!j||y>rings[j-1][0]),'Cage ring heights must increase and radii must be positive',{ring:j})
  for(let i=0;i<count;i++){
   const a=i/count*2*Math.PI
   vertices.push([rx*Math.sin(a),y,z+rz*Math.cos(a)])
  }
 }
 const bottom=vertices.push([0,rings[0][0],rings[0][3]])-1
 const top=vertices.push([0,rings.at(-1)[0],rings.at(-1)[3]])-1
 for(let j=0;j<rings.length-1;j++)for(let i=0;i<count;i++){
  const a=j*count+i,b=j*count+(i+1)%count
  faces.push([a,b,b+count,a+count])
 }
 for(let i=0;i<count;i++){
  const k=(i+1)%count,upper=(rings.length-1)*count
  faces.push([bottom,k,i],[top,upper+i,upper+k])
 }
 return {vertices,faces}
}
export function subdivide(mesh){
 const {edges,neighbors,incident}=connect(mesh)
 const {vertices,faces}=mesh
 const nextCount=faces.reduce((sum,f)=>sum+f.length,0)
 requireMesh(nextCount<=maxFaces,'Subdivision exceeds polygon limit',{faces:nextCount,limit:maxFaces})
 const centers=faces.map(f=>mean(f.map(i=>vertices[i])))
 const moved=vertices.map((p,i)=>{
  const around=[...neighbors[i]],n=around.length
  const f=mean(incident[i].map(index=>centers[index]))
  const r=mean(around.map(j=>mid(vertices[j],p)))
  return p.map((x,a)=>(f[a]+2*r[a]+(n-3)*x)/n)
 })
 for(const e of edges.values())e.index=moved.push(mean([vertices[e.a],vertices[e.b],...e.uses.map(u=>centers[u.face])]))-1
 const firstCenter=moved.length
 moved.push(...centers)
 const out=[]
 faces.forEach((face,id)=>face.forEach((v,i)=>{
  const prev=face[(i+face.length-1)%face.length],next=face[(i+1)%face.length]
  out.push([v,edges.get(edgeId(v,next)).index,firstCenter+id,edges.get(edgeId(prev,v)).index])
 }))
 return {vertices:moved,faces:out}
}
export function splitEdge(mesh,a,b){
 const topology=connect(mesh),edge=topology.edges.get(edgeId(a,b))
 requireMesh(Number.isInteger(a)&&Number.isInteger(b)&&edge,'Selected IDs do not form a mesh edge',{edge:[a,b]})
 const vertices=mesh.vertices.map(p=>p.slice()),faces=mesh.faces.map(p=>p.slice())
 const inserted=vertices.push(mid(vertices[a],vertices[b]))-1
 for(const use of edge.uses){
  const face=faces[use.face]
  const first=face.findIndex((id,i)=>edgeId(id,face[(i+1)%face.length])===edgeId(a,b))
  const ring=face.slice(first+1).concat(face.slice(0,first+1))
  const triangles=ring.slice(0,-1).map((v,i)=>[inserted,v,ring[i+1]])
  faces[use.face]=triangles[0]
  faces.push(...triangles.slice(1))
 }
 return {vertices,faces,inserted}
}
export function triangulate(mesh){
 const indices=[]
 for(const f of mesh.faces){
  indices.push(f[0],f[1],f[2])
  if(f.length===4)indices.push(f[0],f[2],f[3])
 }
 return indices
}
export function renderMesh(mesh){
 const position=mesh.vertices.flat(),index=triangulate(mesh),uv=[]
 const min=[Infinity,Infinity],max=[-Infinity,-Infinity]
 for(const p of mesh.vertices)for(let i=0;i<2;i++){
  min[i]=Math.min(min[i],p[i]);max[i]=Math.max(max[i],p[i])
 }
 for(const p of mesh.vertices)for(let i=0;i<2;i++)uv.push((p[i]-min[i])/(max[i]-min[i]||1))
 const g=new BufferGeometry()
 try{
  g.setAttribute('position',new Float32BufferAttribute(position,3))
  g.setIndex(index)
  g.computeVertexNormals()
  return {position,index,uv,normal:Array.from(g.attributes.normal.array)}
 }finally{g.dispose()}
}
function weights(vertex,region){
 const weight=center=>{
  const squared=vertex.reduce((sum,n,i)=>sum+((n-center[i])/region.radius[i])**2,0)
  return squared>=1?0:(1-squared)**2
 }
 const positive=weight(region.center)
 if(!region.mirror)return {amount:positive,reflected:false}
 const negative=weight([-region.center[0],region.center[1],region.center[2]])
 if(Math.abs(positive-negative)<1e-12)return {amount:positive,reflected:false,tie:true}
 return {amount:Math.max(positive,negative),reflected:negative>positive}
}
// `reference` selects vertices by their position in another pose of the same mesh.
export function brush(mesh,region,operation,value,iterations=1,reference=mesh.vertices){
 const topology=connect(mesh)
 const selection=reference.map(p=>weights(p,region))
 const editedVertices=selection.filter(s=>s.amount>0).length
 requireMesh(editedVertices>0,'Sculpt region did not contain any vertices',{region:region.id})
 let vertices=mesh.vertices
 for(let k=0;k<iterations;k++){
  if(operation==='smooth'){
   vertices=vertices.map((p,i)=>{
    const w=selection[i].amount*value
    if(!w)return p
    const average=mean([...topology.neighbors[i]].map(j=>vertices[j]))
    return p.map((x,a)=>x+(average[a]-x)*w)
   })
   continue
  }
  const normals=operation==='inflate'?renderMesh({vertices,faces:mesh.faces}).normal:null
  vertices=vertices.map((p,i)=>{
   const {amount,reflected,tie}=selection[i]
   if(!amount)return p
   if(operation==='inflate')return p.map((x,a)=>x+normals[3*i+a]*value*amount)
   return p.map((x,a)=>x+value[a]*amount*(a===0?(tie?0:reflected?-1:1):1))
  })
 }
 return {mesh:{vertices,faces:mesh.faces},editedVertices}
}

