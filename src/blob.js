export class BlobError extends Error{constructor(message,details={}){super(message);this.details=details}}
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
const clamp=x=>Math.max(0,Math.min(1,x))

// Signed distances, negative inside.
function ball({center,radius}){
 const [rx,ry,rz]=radius
 return (x,y,z)=>{
  const px=x-center[0],py=y-center[1],pz=z-center[2]
  if(rx===ry&&ry===rz)return Math.sqrt(px*px+py*py+pz*pz)-rx
  const near=Math.sqrt((px/rx)**2+(py/ry)**2+(pz/rz)**2),slope=Math.sqrt((px/rx/rx)**2+(py/ry/ry)**2+(pz/rz/rz)**2)
  return slope<1e-12?-Math.min(rx,ry,rz):near*(near-1)/slope
 }
}
// A tapered capsule between two balls, after Inigo Quilez.
function limb({from,to,radius}){
 const axis=to.map((x,k)=>x-from[k]),[r1,r2]=radius,l2=dot(axis,axis),rr=r1-r2,a2=l2-rr*rr,il2=1/l2
 return (x,y,z)=>{
  const pa=[x-from[0],y-from[1],z-from[2]],h=dot(pa,axis),k=h-l2,w0=pa[0]*l2-axis[0]*h,w1=pa[1]*l2-axis[1]*h,w2=pa[2]*l2-axis[2]*h
  const x2=w0*w0+w1*w1+w2*w2,y2=h*h*l2,z2=k*k*l2,c=Math.sign(rr)*rr*rr*x2
  if(Math.sign(k)*a2*z2>c)return Math.sqrt(x2+z2)*il2-r2
  if(Math.sign(h)*a2*y2<c)return Math.sqrt(x2+y2)*il2-r1
  return (Math.sqrt(x2*a2*il2)+h*rr)*il2-r1
 }
}
const join=(a,b,k)=>{const h=Math.max(k-Math.abs(a-b),0)/k;return Math.min(a,b)-h*h*k/4}
const cut=(a,b,k)=>-join(-a,b,k)

// Merge balls and limbs into one closed skin. `pieces` are listed in order and each can carve instead of add.
export function makeBlob(kernel,pieces,{blend,detail}){
 const solid=pieces.filter(piece=>!piece.carve)
 if(!solid.length||pieces[0].carve)throw new BlobError('A blob starts with a ball or limb')
 const lo=[Infinity,Infinity,Infinity],hi=lo.map(x=>-x)
 for(const piece of solid)for(const [p,r] of piece.kind==='ball'?[[piece.center,piece.radius]]:[[piece.from,Array(3).fill(piece.radius[0])],[piece.to,Array(3).fill(piece.radius[1])]])
  for(let k=0;k<3;k++){lo[k]=Math.min(lo[k],p[k]-r[k]);hi[k]=Math.max(hi[k],p[k]+r[k])}
 const extent=hi.map((x,k)=>x-lo[k]),edge=detail??Math.max(...extent)/56,pad=edge*2+blend/4
 const cells=extent.reduce((product,x)=>product*(x+2*pad)/edge,1)
 if(cells>4000000)throw new BlobError('Detail is too fine for this size',{cells:Math.round(cells),limit:4000000,suggestedDetailM:edge*Math.cbrt(cells/3000000)})
 const fields=pieces.map(piece=>({carve:piece.carve,k:Math.max(piece.blend??(piece.carve?blend/2:blend),1e-7),field:piece.kind==='ball'?ball(piece):limb(piece)}))
 const distance=(x,y,z)=>{
  let d=fields[0].field(x,y,z)
  for(let i=1;i<fields.length;i++){const {field,carve,k}=fields[i];d=carve?cut(d,field(x,y,z),k):join(d,field(x,y,z),k)}
  return d
 }
 const manifold=kernel.Manifold.levelSet(p=>-distance(...p),{min:lo.map(x=>x-pad),max:hi.map(x=>x+pad)},edge,0)
 try{
  if(manifold.isEmpty()||manifold.status()!=='NoError')throw new BlobError('The blob has no surface at this detail',{detailM:edge})
  const pieceCount=manifold.decompose().map(part=>part.delete()).length
  const mesh=manifold.getMesh(),vertices=[],faces=[]
  for(let i=0;i<mesh.vertProperties.length;i+=mesh.numProp)vertices.push(Array.from(mesh.vertProperties.slice(i,i+3)))
  for(let i=0;i<mesh.triVerts.length;i+=3)faces.push(Array.from(mesh.triVerts.slice(i,i+3)))
  if(faces.length>600000)throw new BlobError('The blob has too many faces',{faces:faces.length,limit:600000,suggestedDetailM:edge*Math.sqrt(faces.length/50000)})
  return {vertices:relax(vertices,faces,distance,edge),faces,metadata:{detailM:edge,blendM:blend,pieces:pieces.length,shells:pieceCount}}
 }finally{manifold.delete()}
}
// Even out the triangles along the surface, then put every vertex back on it.
function relax(vertices,faces,distance,edge){
 const neighbors=vertices.map(()=>new Set())
 for(const [a,b,c] of faces){neighbors[a].add(b).add(c);neighbors[b].add(a).add(c);neighbors[c].add(a).add(b)}
 const h=edge*.02,slope=([x,y,z])=>[distance(x+h,y,z)-distance(x-h,y,z),distance(x,y+h,z)-distance(x,y-h,z),distance(x,y,z+h)-distance(x,y,z-h)].map(d=>d/(2*h))
 const settle=p=>{
  for(let i=0;i<2;i++){
   const g=slope(p),length=dot(g,g)
   if(length<.04)return p
   const step=Math.max(-edge/2,Math.min(edge/2,distance(...p)/Math.sqrt(length)))/Math.sqrt(length)
   p=p.map((x,k)=>x-g[k]*step)
  }
  return p
 }
 let current=vertices.map(settle)
 for(let round=0;round<4;round++)current=current.map((p,i)=>{
  const list=[...neighbors[i]],g=slope(p),length=dot(g,g)||1,mean=[0,1,2].map(k=>list.reduce((sum,j)=>sum+current[j][k],0)/list.length),move=mean.map((x,k)=>x-p[k]),off=dot(move,g)/length
  return settle(p.map((x,k)=>x+.6*(move[k]-g[k]*off)))
 })
 return current
}

// Blend weights from the distance to each bone. Only joints next to the closest one take part, so that a limb
// does not pull on a neighbor that merely lies close to it.
export function boneWeights(joints,points,index,width){
 const byId=new Map(joints.map((joint,i)=>[joint.id,i])),children=joints.map(()=>[])
 joints.forEach((joint,i)=>{if(joint.parent)children[byId.get(joint.parent)].push(i)})
 const bones=joints.map((joint,i)=>{
  const ends=children[i].map(child=>joints[child].point).filter(p=>p.some((x,k)=>Math.abs(x-joint.point[k])>1e-9))
  if(joint.tip)ends.push(joint.tip)
  // A last joint without a tip continues in the direction of its parent bone.
  if(!ends.length)ends.push(joint.parent?joint.point.map((x,k)=>2*x-joints[byId.get(joint.parent)].point[k]):joint.point)
  return ends.map(end=>[joint.point,end])
 })
 const distance=(p,[a,b])=>{
  const ab=b.map((x,k)=>x-a[k]),ap=p.map((x,k)=>x-a[k]),t=clamp(dot(ap,ab)/(dot(ab,ab)||1))
  return Math.hypot(...ap.map((x,k)=>x-t*ab[k]))
 }
 const start=points.map(p=>{
  const d=bones.map(list=>Math.min(...list.map(bone=>distance(p,bone))))
  let nearest=0
  d.forEach((x,i)=>{if(x<d[nearest]-1e-12)nearest=i})
  const parent=joints[nearest].parent,linked=[nearest,...(parent?[byId.get(parent)]:[]),...children[nearest]]
  const list=linked.map(i=>[i,Math.max(0,1-(d[i]-d[nearest])/width)**2]),total=list.reduce((sum,[,w])=>sum+w,0)
  return list.map(([i,w])=>[i,w/total])
 })
 return spread(start,joints.length,points,index,width)
}
// Between limbs that share no joint the closest bone changes abruptly. Diffusion along the skin removes the step.
function spread(start,joints,points,index,width){
 const names=new Map(),id=points.map(p=>{const key=p.map(x=>Math.round(x*1e7)).join();if(!names.has(key))names.set(key,names.size);return names.get(key)})
 const count=names.size,neighbors=Array.from({length:count},()=>new Set())
 let length=0
 for(let i=0;i<index.length;i++){
  const a=index[i],b=index[i-i%3+(i+1)%3]
  neighbors[id[a]].add(id[b]);neighbors[id[b]].add(id[a]);length+=Math.hypot(...points[a].map((x,k)=>x-points[b][k]))
 }
 let now=new Float32Array(count*joints),next=new Float32Array(count*joints)
 start.forEach((list,vertex)=>{now.fill(0,id[vertex]*joints,(id[vertex]+1)*joints);for(const [i,w] of list)now[id[vertex]*joints+i]+=w})
 const rounds=Math.min(60,Math.ceil((width/2/(length/index.length))**2))
 for(let round=0;round<rounds;round++){
  for(let v=0;v<count;v++){
   const around=neighbors[v],share=.5/(around.size||1)
   for(let j=0;j<joints;j++){
    let sum=now[v*joints+j]*.5
    for(const other of around)sum+=now[other*joints+j]*share
    next[v*joints+j]=sum
   }
  }
  [now,next]=[next,now]
 }
 return points.map((_,vertex)=>{
  const list=[],base=id[vertex]*joints
  for(let j=0;j<joints;j++)if(now[base+j]>.002)list.push([j,now[base+j]])
  list.sort((a,b)=>b[1]-a[1]).splice(4)
  const total=list.reduce((sum,[,w])=>sum+w,0)
  return list.map(([j,w])=>[j,w/total])
 })
}
