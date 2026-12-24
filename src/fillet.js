import {BufferAttribute,BufferGeometry} from 'three'
import {cone,cylinder,plane,sphere as ballSurface,torus} from './cad/surfaces.js'
import {removeNeedles} from './cleanup.js'
import {weldCorners} from './topology.js'
import {projectUV} from './uv.js'

export class FilletError extends Error{constructor(message,details={}){super(message);this.details=details}}
const need=(ok,message,details)=>{if(!ok)throw new FilletError(message,details)}
const add=(a,b,k=1)=>[a[0]+k*b[0],a[1]+k*b[1],a[2]+k*b[2]]
const sub=(a,b)=>add(a,b,-1)
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]
const size=a=>Math.hypot(...a)
const unit=a=>{const n=size(a);return a.map(x=>x/n)}
const sharp=Math.cos(28*Math.PI/180)
// Faces thinner than this share of the part are leftovers of earlier cuts. Their own direction means nothing.
const thin=5e-5
// Give each thin face the direction of the wider face across its longest side.
function steadyNormals(triangles,normals,scale){
 const across=new Map(),height=[],longest=[]
 triangles.forEach(({v,p},i)=>{
  const sides=[0,1,2].map(k=>size(sub(p[(k+1)%3],p[k]))),k=sides.indexOf(Math.max(...sides))
  height.push(size(cross(sub(p[1],p[0]),sub(p[2],p[0])))/(sides[k]||1));longest.push([v[k],v[(k+1)%3]])
  v.forEach((a,j)=>across.set(a+':'+v[(j+1)%3],i))
 })
 return normals.map((n,i)=>{
  for(let step=0,at=i;step<8;step++){
   if(height[at]>=thin*scale)return normals[at]
   const [a,b]=longest[at],next=across.get(b+':'+a)
   if(next===undefined||next===i)break
   at=next
  }
  return n
 })
}

// Find sharp edges of a closed triangle mesh. Each has the two faces beside it and tells whether it sticks out.
export function sharpEdges({position,index}){
 const lo=[0,1,2].map(k=>position.reduce((m,x,i)=>i%3===k?Math.min(m,x):m,Infinity)),hi=[0,1,2].map(k=>position.reduce((m,x,i)=>i%3===k?Math.max(m,x):m,-Infinity))
 const scale=size(sub(hi,lo)),names=new Map(),points=[],weld=[]
 for(let i=0;i<position.length;i+=3){
  const p=position.slice(i,i+3),key=p.map(x=>Math.round(x/scale*2e6)).join()
  if(!names.has(key)){names.set(key,points.length);points.push(p)}
  weld.push(names.get(key))
 }
 const faces=[],edges=new Map(),around=points.map(()=>[])
 for(let i=0;i<index.length;i+=3){
  const v=[0,1,2].map(k=>weld[index[i+k]]),n=cross(sub(points[v[1]],points[v[0]]),sub(points[v[2]],points[v[0]]))
  if(new Set(v).size<3||size(n)<1e-14*scale*scale)continue
  const face=faces.push({v,n:unit(n),p:v.map(id=>points[id])})-1
  v.forEach((a,k)=>{
   const b=v[(k+1)%3],key=a<b?a+':'+b:b+':'+a
   around[a].push(face)
   if(!edges.has(key))edges.set(key,{a:Math.min(a,b),b:Math.max(a,b),faces:[],opposite:[]})
   edges.get(key).faces.push(face);edges.get(key).opposite.push(v[(k+2)%3])
  })
 }
 const steady=steadyNormals(faces,faces.map(face=>face.n),scale)
 faces.forEach((face,i)=>{face.n=steady[i]})
 const found=[]
 for(const edge of edges.values()){
  if(edge.faces.length!==2)continue
  const [f,g]=edge.faces.map(i=>faces[i].n)
  if(dot(f,g)>sharp)continue
  const along=unit(sub(points[edge.b],points[edge.a])),convex=dot(f,sub(points[edge.opposite[1]],points[edge.a]))<0
  // Directions inside each face, pointing away from the edge.
  const inward=edge.opposite.map(p=>{const d=sub(points[p],points[edge.a]);return unit(add(d,along,-dot(d,along)))})
  found.push({a:edge.a,b:edge.b,along,convex,normals:[f,g],inward,faces:edge.faces})
 }
 return {points,faces,around,edges:found,lo,hi,scale}
}
const planes={top:[1,1],bottom:[1,-1],right:[0,1],left:[0,-1],front:[2,1],back:[2,-1]}
export const edgeWords=['all',...Object.keys(planes),'vertical','horizontal','convex','concave']
// Every word narrows the selection. `near` keeps edges with both ends inside a ball.
function select(shape,words,near){
 const {points,edges,lo,hi,scale}=shape
 return edges.filter(edge=>words.every(word=>{
  if(word==='all')return true
  if(word==='convex'||word==='concave')return edge.convex===(word==='convex')
  if(word==='vertical')return Math.abs(edge.along[1])>.999
  if(word==='horizontal')return Math.abs(edge.along[1])<.001
  const [axis,sign]=planes[word],limit=(sign>0?hi:lo)[axis]
  return [edge.a,edge.b].every(v=>Math.abs(points[v][axis]-limit)<scale*1e-5)
 })&&(!near||[edge.a,edge.b].every(v=>size(sub(points[v],near.center))<=near.radius)))
}

// Round or bevel edges. Each edge gets a straight tool with the exact cross-section between the wall faces and the
// arc. Outer edges lose that material and inner edges gain it. Outer corners of three edges are rounded by a sphere.
export function roundEdges(kernel,mesh,options){
 const {words}=options,kinds=new Set(select(sharpEdges(mesh),words,options.near).map(edge=>edge.convex))
 if(kinds.size<2)return roundOnce(kernel,mesh,options)
 // Where inner and outer edges meet, the outer edge has to follow the finished inner curve.
 const inner=roundOnce(kernel,mesh,{...options,words:[...words,'concave']}),outer=roundOnce(kernel,inner.mesh,{...options,words:[...words,'convex']})
 return {...outer,surfaces:[...inner.surfaces,...outer.surfaces],edges:inner.edges+outer.convexEdges,concaveEdges:inner.concaveEdges,addedM3:inner.addedM3}
}
// `fine` keeps every facet of round holes in place, which the CAD export needs to recognize them.
function roundOnce(kernel,mesh,{words,near,amount,chamfer=false,segments=6,fine=false}){
 const shape=sharpEdges(mesh),{points,faces,around,scale}=shape,chosen=select(shape,words,near)
 need(chosen.length,'No sharp edges match the selection',{sharpEdges:shape.edges.length})
 need(chosen.length<=1200,'Too many edges selected',{edges:chosen.length,limit:1200})
 const at=points.map(()=>[])
 chosen.forEach(edge=>{at[edge.a].push(edge);at[edge.b].push(edge)})
 const allocated=[],keep=solid=>{allocated.push(solid);return solid},slack=amount*(fine?2e-5:2e-4),surfaces=[]
 // Follow each wall away from the middle of the edge. The rounding must end before the wall does,
 // and before the rounding of an edge on the far side begins.
 function checkRoom(){
  const round=x=>Math.round(x*1e7)/1e7,picked=new Set(chosen)
  for(const edge of chosen){
   const middle=points[edge.a].map((x,k)=>(x+points[edge.b][k])/2)
   edge.normals.forEach((n,side)=>{
    const direction=edge.inward[side],level=dot(n,middle)
    for(const other of shape.edges){
     if(other===edge||!other.normals.some(m=>dot(m,n)>.9999)||[other.a,other.b].some(v=>Math.abs(dot(n,points[v])-level)>scale*2e-6))continue
     // Intersect the ray with the other edge inside the plane of the wall.
     const p=sub(points[other.a],middle),q=sub(points[other.b],middle),u=dot(p,edge.along),v=dot(q,edge.along)
     if(u*v>0||Math.abs(u-v)<1e-12)continue
     const t=u/(u-v),room=dot(p,direction)*(1-t)+dot(q,direction)*t
     if(room<=scale*1e-6)continue
     const needed=edge.setback+(picked.has(other)&&other.convex===edge.convex?other.setback:0)
     need(needed<=room*1.0001,(chamfer?'Size':'Radius')+' is too large for the wall beside an edge',{roomM:round(room),neededM:round(needed),largestM:round(amount*room/needed),
      edge:[edge.a,edge.b].map(i=>points[i].map(round))})
    }
   })
  }
 }
 // Skin a run of matching cross-sections. A closed run has no ends.
 const make=(rings,label,closed=false)=>{
  const n=rings[0].length,vertices=rings.flat(),tri=[],spans=closed?rings.length:rings.length-1,last=n*(rings.length-1)
  if(!closed)for(let i=1;i<n-1;i++)tri.push(0,i,i+1,last,last+i+1,last+i)
  for(let r=0;r<spans;r++)for(let i=0;i<n;i++){
   const j=(i+1)%n,here=r*n,next=((r+1)%rings.length)*n
   tri.push(here+i,next+i,next+j,here+i,next+j,here+j)
  }
  let volume=0
  for(let i=0;i<tri.length;i+=3)volume+=dot(vertices[tri[i]],cross(vertices[tri[i+1]],vertices[tri[i+2]]))/6
  if(volume<0)for(let i=0;i<tri.length;i+=3)[tri[i+1],tri[i+2]]=[tri[i+2],tri[i+1]]
  const solid=keep(new kernel.Manifold(new kernel.Mesh({numProp:3,vertProperties:Float32Array.from(vertices.flat()),triVerts:Uint32Array.from(tri)})))
  need(solid.status()==='NoError'&&!solid.isEmpty(),'The '+label+' does not fit these edges',{kernelStatus:solid.status()})
  return solid
 }
 try{
  const cutters=[],fillers=[]
  let expectedCut=0,expectedFill=0
  for(const edge of chosen){
   const {normals,inward,along,convex}=edge,angle=Math.acos(Math.max(-1,Math.min(1,dot(...inward)))),setback=chamfer?amount:amount/Math.tan(angle/2)
   edge.setback=setback
   // The tool reaches slightly past the walls so that no thin film is left behind.
   const out=convex?1:-1,tips=inward.map(t=>t.map(x=>x*setback)),profile=[normals[0].map((x,k)=>out*slack*2*(x+normals[1][k]))]
   profile.push(add(tips[0],normals[0],out*slack),tips[0])
   if(!chamfer){
    const middle=unit(add(...inward)),center=middle.map(x=>x*amount/Math.sin(angle/2)),from=unit(sub(tips[0],center)),to=unit(sub(tips[1],center)),sweep=Math.acos(Math.max(-1,Math.min(1,dot(from,to))))
    const count=Math.max(2,Math.ceil(segments*sweep/(Math.PI/2)-1e-3))
    for(let i=1;i<count;i++){
     const t=i/count,p=Math.sin((1-t)*sweep)/Math.sin(sweep),q=Math.sin(t*sweep)/Math.sin(sweep)
     profile.push(center.map((x,k)=>x+amount*(p*from[k]+q*to[k])))
    }
   }
   profile.push(tips[1],add(tips[1],normals[1],out*slack))
   const endAt=(vertex,sign,joined)=>{
    const origin=points[vertex],direction=along.map(x=>x*sign),others=at[vertex].filter(other=>other!==edge)
    let normal=direction,reach=0
    if(others.length===1&&others[0].convex===convex){
     // Two selected edges meet in the plane between them.
     const other=others[0],away=other.a===vertex?other.along:other.along.map(x=>-x),bisector=add(direction,away)
     if(size(bisector)>1e-6)normal=unit(bisector)
     if(dot(normal,direction)<.17)normal=direction
     reach=joined?0:slack
    }else{
     // Run past the end only where the solid ends too. Stop at a wall.
     const beyond=around[vertex].filter(face=>!edge.faces.includes(face)&&Math.abs(dot(faces[face].n,normals[0]))<.999&&Math.abs(dot(faces[face].n,normals[1]))<.999).map(face=>dot(faces[face].n,direction))
     if(convex?beyond.every(x=>x>-.01):beyond.every(x=>x<.01)){
      const least=Math.min(1,...beyond.map(Math.abs).filter(x=>x>.05))
      reach=convex?Math.min(3*setback,setback*Math.sqrt(1-least*least)/least)+slack:slack
     }
    }
    return profile.map(p=>{
     const start=add(origin,p),t=(dot(sub(origin,start),normal)+reach*Math.max(.17,dot(normal,direction)))/dot(direction,normal)
     return add(start,direction,t)
    })
   }
   edge.tips=tips
   edge.endAt=joined=>vertex=>endAt(vertex,vertex===edge.a?-1:1,joined)
   const tip=setback*setback*Math.sin(angle)/2,area=chamfer?tip:setback*amount-amount*amount*(Math.PI-angle)/2,volume=area*size(sub(points[edge.b],points[edge.a]))
   if(convex)expectedCut+=volume
   else expectedFill+=volume
  }
  checkRoom()
  // Edges that meet with the same cross-section become one continuous tool, which leaves a clean surface.
  const turned=ring=>[ring[0],...ring.slice(1).reverse()],links=new Map()
  at.forEach((edges,vertex)=>{
   if(edges.length!==2||edges[0].convex!==edges[1].convex)return
   const [e,f]=edges,first=e.endAt(true)(vertex),second=f.endAt(true)(vertex)
   for(const flip of [false,true]){
    const other=flip?turned(second):second
    if(first.length!==other.length||first.some((p,i)=>size(sub(p,other[i]))>amount*2e-3))continue
    links.set(vertex,{flip,edge:e,ring:first.map((p,i)=>p.map((x,k)=>(x+other[i][k])/2))});return
   }
  })
  const used=new Set()
  for(const seed of chosen){
   if(used.has(seed))continue
   // Walk to one end of the run, or once around a loop.
   let edge=seed,from=seed.a
   for(let guard=0;links.has(from)&&guard<=chosen.length;guard++){
    const next=at[from].find(other=>other!==edge)
    if(next===seed)break
    edge=next;from=edge.a===from?edge.b:edge.a
   }
   const closed=links.has(from),rings=[],path=[],run=[],begin=from
   let flipped=false
   if(!closed)rings.push(edge.endAt(false)(from))
   for(;;){
    used.add(edge)
    const to=edge.a===from?edge.b:edge.a,link=links.get(to)
    run.push(edge);path.push({along:unit(sub(points[to],points[from])),points:[points[from],points[to]]})
    if(!link){const ring=edge.endAt(false)(to);rings.push(flipped?turned(ring):ring);break}
    // The stored ring follows the profile of link.edge. Bring it into the direction of this run.
    const own=edge!==link.edge&&link.flip?turned(link.ring):link.ring
    rings.push(flipped?turned(own):own)
    if(link.flip)flipped=!flipped
    if(to===begin)break
    edge=at[to].find(other=>other!==edge);from=to
   }
   // A cross-section that runs backwards along its edge has no room between its neighbors.
   for(let r=0;r<path.length;r++){
    const next=rings[(r+1)%rings.length],here=rings[r],{along,points:[start,end]}=path[r]
    const length=size(sub(end,start)),least=Math.min(...here.map((p,i)=>dot(sub(next[i],p),along)))
    need(least>-scale*1e-7,(chamfer?'Size':'Radius')+' is too large for a short or tightly curved edge',{largestM:Math.floor(amount*length/(length-least)*1e7)/1e7,edge:[start,end].map(p=>p.map(x=>Math.round(x*1e6)/1e6)),advice:'Round inner edges before outer ones'})
   }
   surfaces.push(...runSurfaces(run,path,closed,amount,chamfer))
   ;(seed.convex?cutters:fillers).push(make(rings,chamfer?'chamfer':'fillet',closed))
  }
  if(!chamfer)at.forEach((edges,vertex)=>{
   if(edges.length!==3||edges.some(edge=>!edge.convex))return
   const walls=[]
   for(const {normals} of edges)for(const n of normals)if(!walls.some(w=>dot(w,n)>.999))walls.push(n)
   if(walls.length!==3)return
   const [a,b,c]=walls,volume=dot(a,cross(b,c))
   if(Math.abs(volume)<.05)return
   // The ball touches all three walls. Everything between it and the corner is removed.
   const corner=points[vertex],inside=[cross(b,c),cross(c,a),cross(a,b)].reduce((sum,x)=>add(sum,x,-amount/volume),[0,0,0]),center=add(corner,inside)
   const hull=[add(corner,unit(inside),-slack*4),center]
   for(const wall of walls)hull.push(add(center,wall,amount),add(center,wall,amount+slack))
   for(const edge of edges){
    const away=edge.a===vertex?edge.along:edge.along.map(x=>-x),foot=add(corner,away,dot(inside,away))
    hull.push(foot,add(foot,unit(add(...edge.normals)),slack*2))
   }
   // On a square corner the ball shares its vertices with the three arcs, so no seam shows.
   const square=[dot(a,b),dot(b,c),dot(c,a)].every(x=>Math.abs(x)<1e-5),right=volume>0?[a,b,c]:[b,a,c]
   const sphere=keep(kernel.Manifold.sphere(amount,4*(square?Math.max(2,segments):Math.max(4,segments*2))))
   const ball=square?keep(sphere.transform([...right[0],0,...right[1],0,...right[2],0,...center,1])):keep(sphere.translate(center)),block=keep(kernel.Manifold.hull(hull))
   cutters.push(keep(block.subtract(ball)));surfaces.push(ballSurface(center,amount,walls[1],walls[0]))
  })
  let solid=keep(new kernel.Manifold(weldMesh(kernel,mesh)))
  need(solid.status()==='NoError','The part is not a valid solid',{kernelStatus:solid.status()})
  // Crumbs and pinholes far below a visible size do not count as pieces.
  const pieces=whole=>{const list=whole.decompose().map(keep),limit=Math.abs(whole.volume())*1e-5;return {list,large:list.filter(piece=>Math.abs(piece.volume())>limit)}}
  const shells=pieces(solid).large.length,start=solid.volume()
  if(cutters.length)solid=keep(solid.subtract(cutters.length>1?keep(kernel.Manifold.union(cutters)):cutters[0]))
  const cut=start-solid.volume()
  if(fillers.length)solid=keep(solid.add(fillers.length>1?keep(kernel.Manifold.union(fillers)):fillers[0]))
  const filled=solid.volume()-start+cut
  const {list,large}=pieces(solid)
  need(!solid.isEmpty()&&solid.status()==='NoError','The '+(chamfer?'chamfer':'fillet')+' removed the whole part')
  const fits=(actual,expected)=>expected===0||actual/expected>.55&&actual/expected<1.35
  need(large.length===shells&&fits(cut,expectedCut)&&fits(filled,expectedFill),
   (chamfer?'Size':'Radius')+' is too large for the selected edges',{expectedVolumeM3:expectedCut+expectedFill,actualVolumeM3:cut+filled,edges:chosen.length})
  if(large.length<list.length&&large.every(piece=>piece.volume()>0))solid=large.length>1?keep(kernel.Manifold.compose(large)):large[0]
  // Remove slivers left where neighboring tools meet.
  solid=keep(keep(solid.asOriginal()).simplify(fine?slack*2:Math.max(slack*2,scale*1e-5)))
  const output=solid.getMesh(),position=[]
  for(let i=0;i<output.vertProperties.length;i+=output.numProp)position.push(...output.vertProperties.slice(i,i+3))
  const clean=removeNeedles(position,Array.from(output.triVerts),fine?{shortest:slack*2,thinnest:slack*4}:{shortest:scale*2e-6,thinnest:scale*2e-5})
  return {surfaces,mesh:finishNormals(clean.position,clean.index),edges:chosen.length,convexEdges:cutters.length?chosen.filter(e=>e.convex).length:0,concaveEdges:chosen.filter(e=>!e.convex).length,removedM3:cut,addedM3:filled,volumeM3:solid.volume()}
 }finally{for(const solid of allocated.reverse())solid.delete()}
}
// The exact surface that a rounded or bevelled edge stands for: a cylinder or plane along straight edges,
// and a ring or cone along the edge of a round hole, whose circle is stored as many short edges.
function runSurfaces(run,path,closed,amount,chamfer){
 // A run can turn a corner between straight and round stretches. Look at each stretch by itself.
 const sharp=path.map(({along},i)=>(i||closed)&&dot(along,path[(i+path.length-1)%path.length].along)<.8?i:-1).filter(i=>i>=0)
 if(sharp.length&&!(sharp.length===1&&sharp[0]===0&&!closed)){
  const first=closed?sharp[0]:0,turn=list=>[...list.slice(first),...list.slice(0,first)],edges=turn(run),steps=turn(path),cuts=closed?sharp.map(i=>i-first):[0,...sharp.filter(i=>i>0)]
  return cuts.flatMap((from,k)=>runSurfaces(edges.slice(from,cuts[k+1]??edges.length),steps.slice(from,cuts[k+1]??steps.length),false,amount,chamfer))
 }
 const straight=()=>run.map(({along,inward,tips},i)=>{
  const at=path[i].points[0]
  if(chamfer)return plane(add(at,tips[0]),cross(along,sub(tips[1],tips[0])))
  const middle=unit(add(...inward)),center=middle.map(x=>x*amount/Math.sqrt((1-dot(...inward))/2))
  return cylinder(add(at,center),along,amount,sub(tips[0],center))
 })
 if(run.length<4)return straight()
 // The two ends of an open arc may lie anywhere on the last facet, so the circle comes from the points between them.
 const all=[path[0].points[0],...path.map(step=>step.points[1])],p=closed||all.length<6?all:all.slice(1,-1),n=p.length-(closed?1:0),a=p[0],b=p[Math.floor(n/3)],c=p[closed?Math.floor(2*n/3):n-1],u=sub(b,a),v=sub(c,a),w=cross(u,v),ww=dot(w,w)
 if(ww<1e-30)return straight()
 const middle=add(a,add(cross(w,u).map(x=>x*dot(v,v)),cross(v,w),dot(u,u)).map(x=>x/(2*ww))),z=unit(w),radius=size(sub(a,middle)),off=radius*1e-4+amount*1e-3
 if(!p.every(q=>Math.abs(size(sub(q,middle))-radius)<off&&Math.abs(dot(sub(q,middle),z))<off))return straight()
 const inner=closed||all.length<6?0:1,{inward,tips}=run[inner],half=path[inner].points[0].map((x,k)=>(x+path[inner].points[1][k])/2),out=unit(sub(half,middle)),place=t=>[radius+dot(t,out),dot(t,z)],first=unit(sub(a,middle)) // Angles start at a corner of the edge, where triangles end
 if(chamfer){
  const [[r1,h1],[r2,h2]]=tips.map(place)
  if(Math.abs(h2-h1)<1e-9)return [plane(add(middle,z,h1),z)]
  return [Math.abs(r2-r1)<1e-9?cylinder(add(middle,z,h1),z,r1,first):cone(add(middle,z,h1),z,r1,(r2-r1)/(h2-h1),first)]
 }
 const direction=unit(add(...inward)),[major,height]=place(direction.map(x=>x*amount/Math.sqrt((1-dot(...inward))/2)))
 return [Math.abs(major)<1e-9?ballSurface(add(middle,z,height),amount,z,first):torus(add(middle,z,height),z,major,amount,first)]
}
function weldMesh(kernel,{position,index}){
 const mesh=new kernel.Mesh({numProp:3,vertProperties:Float32Array.from(position),triVerts:Uint32Array.from(index)})
 mesh.merge()
 return mesh
}
// Shade across small angles and keep larger ones crisp. Large faces dominate, so flat walls stay flat.
export function finishNormals(position,index){
 const vertices=position.length/3,total=index.length/3;let scale=0
 for(let i=0;i<position.length;i++){const x=position[i]<0?-position[i]:position[i];if(x>scale)scale=x}
 const near=new Float64Array(position.length);for(let i=0;i<near.length;i++)near[i]=position[i]/(scale||1)
 const {weld,count}=weldCorners(near,vertices,1.3e-7),face=new Float64Array(3*total),area=new Float64Array(total);let narrow=false
 for(let f=0;f<total;f++){
  const a=3*index[3*f],b=3*index[3*f+1],c=3*index[3*f+2],ux=position[b]-position[a],uy=position[b+1]-position[a+1],uz=position[b+2]-position[a+2],vx=position[c]-position[a],vy=position[c+1]-position[a+1],vz=position[c+2]-position[a+2],x=uy*vz-uz*vy,y=uz*vx-ux*vz,z=ux*vy-uy*vx,l=Math.sqrt(x*x+y*y+z*z),wx=vx-ux,wy=vy-uy,wz=vz-uz,longest=Math.sqrt(Math.max(ux*ux+uy*uy+uz*uz,vx*vx+vy*vy+vz*vz,wx*wx+wy*wy+wz*wz));area[f]=l
  if(l){face[3*f]=x/l;face[3*f+1]=y/l;face[3*f+2]=z/l}else face[3*f+1]=1
  if(l/(longest||1)<thin*scale)narrow=true
 }
 if(narrow){const at=i=>[position[3*i],position[3*i+1],position[3*i+2]],triangles=[],normals=[];for(let f=0;f<total;f++){const t=[index[3*f],index[3*f+1],index[3*f+2]];triangles.push({v:t.map(i=>weld[i]),p:t.map(at)});normals.push([face[3*f],face[3*f+1],face[3*f+2]])}steadyNormals(triangles,normals,scale).forEach((n,f)=>{face[3*f]=n[0];face[3*f+1]=n[1];face[3*f+2]=n[2]})}
 // The faces around every corner, one after the other.
 const from=new Int32Array(count+1),around=new Int32Array(index.length);for(let i=0;i<index.length;i++)from[weld[index[i]]+1]++
 for(let i=0;i<count;i++)from[i+1]+=from[i];const fill=from.slice(0,count);for(let i=0;i<index.length;i++)around[fill[weld[index[i]]]++]=Math.floor(i/3)
 const crease=Math.cos(32*Math.PI/180),geometry=new BufferGeometry(),order=new Array(index.length),outP=[],outN=[],size2=2**Math.ceil(Math.log2(Math.max(16,index.length*2))),mask=size2-1,slots=new Int32Array(size2).fill(-1),kept=[]
 for(let i=0;i<index.length;i++){
  const f=3*Math.floor(i/3),v=weld[index[i]],ox=face[f],oy=face[f+1],oz=face[f+2];let x=0,y=0,z=0
  for(let k=from[v];k<from[v+1];k++){const g=3*around[k],nx=face[g],ny=face[g+1],nz=face[g+2];if(nx*ox+ny*oy+nz*oz>=crease){const a=area[around[k]];x+=nx*a;y+=ny*a;z+=nz*a}}
  const l=Math.sqrt(x*x+y*y+z*z);if(l>0){x/=l;y/=l;z/=l}else{x=ox;y=oy;z=oz}
  // Corners with equal place and direction are shared again.
  const a=Math.round(x*1e4),b=Math.round(y*1e4),c=Math.round(z*1e4);let h=Math.imul(v,73856093)^Math.imul(a,19349663)^Math.imul(b,83492791)^Math.imul(c,1274126177);h=(h^h>>>15)&mask
  for(;;h=h+1&mask){const id=slots[h];if(id<0){const next=kept.length/4;slots[h]=next;kept.push(v,a,b,c);const q=3*index[i];outP.push(position[q],position[q+1],position[q+2]);outN.push(x,y,z);order[i]=next;break}if(kept[4*id]===v&&kept[4*id+1]===a&&kept[4*id+2]===b&&kept[4*id+3]===c){order[i]=id;break}}
 }
 geometry.setAttribute('position',new BufferAttribute(Float32Array.from(outP),3));geometry.setAttribute('normal',new BufferAttribute(Float32Array.from(outN),3));geometry.setIndex(order)
 const result=projectUV(geometry,{fit:true}),read=name=>Array.from(result.attributes[name].array)
 const mesh={position:read('position'),normal:read('normal'),uv:read('uv'),index:Array.from(result.index.array)}
 geometry.dispose();result.dispose()
 return mesh
}
