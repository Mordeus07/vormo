import {Box3,Triangle,Vector3} from 'three'
import {maxFaces,requireMesh,subdivide,triangulate} from './sculpt.js'

function triangleList(mesh){
 const positions=mesh.vertices.map(p=>new Vector3(...p)),index=triangulate(mesh),triangles=[]
 for(let i=0;i<index.length;i+=3)triangles.push(new Triangle(positions[index[i]],positions[index[i+1]],positions[index[i+2]]))
 return {positions,triangles}
}

function acceleration(triangles){
 const centroid=new Vector3()
 const keys=triangles.map(tri=>({
  tri,centroid:tri.getMidpoint(centroid).clone(),
  box:new Box3().setFromPoints([tri.a,tri.b,tri.c])
 }))
 function partition(items){
  const box=new Box3()
  for(const item of items)box.union(item.box)
  if(items.length<=8)return {box,items}
  const size=box.getSize(new Vector3())
  const axis=size.x>=size.y&&size.x>=size.z?'x':size.y>=size.z?'y':'z'
  items.sort((a,b)=>a.centroid[axis]-b.centroid[axis])
  const middle=Math.floor(items.length/2)
  return {box,left:partition(items.slice(0,middle)),right:partition(items.slice(middle))}
 }
 const tree=partition(keys),scratch=new Vector3(),bestPoint=new Vector3(),clamped=new Vector3()
 function between(box,p){return box.clampPoint(p,clamped).distanceToSquared(p)}
 function nearest(p){
  let best=Infinity
  function visit(node){
   if(node.items){
    for(const {tri} of node.items){
     const sq=tri.closestPointToPoint(p,scratch).distanceToSquared(p)
     if(sq<best){best=sq;bestPoint.copy(scratch)}
    }
    return
   }
   const left=between(node.left.box,p),right=between(node.right.box,p)
   if(left<right){
    if(left<best)visit(node.left)
    if(right<best)visit(node.right)
   }else{
    if(right<best)visit(node.right)
    if(left<best)visit(node.left)
   }
  }
  visit(tree)
  return {distance:Math.sqrt(best),position:bestPoint.toArray()}
 }
 return {nearest}
}

export function projectCage(source,guide,budget,maxMove){
 requireMesh(Number.isInteger(budget)&&budget>=4&&budget<=maxFaces,'Retopology needs a polygon budget from 4 to 60000',{budget})
 requireMesh(guide.faces.length<=budget,'Guide exceeds the requested polygon budget',{guideFaces:guide.faces.length,budget})
 let result=guide,levels=0
 while(levels<4&&result.faces.reduce((sum,face)=>sum+face.length,0)<=budget){
  result=subdivide(result)
  levels++
 }
 const accel=acceleration(triangleList(source).triangles)
 let furthest=0,furthestId=0
 const vertices=result.vertices.map((p,id)=>{
  const hit=accel.nearest(new Vector3(...p))
  if(hit.distance>furthest){furthest=hit.distance;furthestId=id}
  return hit.position
 })
 if(maxMove!==undefined)requireMesh(furthest<=maxMove+1e-9,'A guide vertex exceeds the allowed projection distance',
  {vertex:furthestId,maxMoveM:maxMove,measuredM:furthest})
 return {mesh:{vertices,faces:result.faces},measurements:{faceBudget:budget,guideFaces:guide.faces.length,guideSubdivisions:levels,maximumProjectionM:furthest}}
}

function directionalDistance(from,to){
 const tree=acceleration(to.triangles),mid=new Vector3()
 let maximum=0,squares=0,samples=0,worstPoint=null
 function collect(p){
  const distance=tree.nearest(p).distance
  if(distance>maximum){maximum=distance;worstPoint=p.toArray()}
  squares+=distance*distance;samples++
 }
 for(const p of from.positions)collect(p)
 // Include face interiors as well as vertices. Low-poly vertices projected onto the
 // original surface can give a misleading zero distance when checked by themselves.
 for(const tri of from.triangles)collect(tri.getMidpoint(mid))
 return {maxM:maximum,rmsM:Math.sqrt(squares/samples),samples,worstPointM:worstPoint}
}
export function deviation(a,b){
 const first=triangleList(a),second=triangleList(b)
 const resultToSource=directionalDistance(first,second),sourceToResult=directionalDistance(second,first)
 return {sampledMaxM:Math.max(resultToSource.maxM,sourceToResult.maxM),resultToSource,sourceToResult}
}
function mask(triangles,project,size){
 const visible=new Uint8Array(size*size)
 for(const tri of triangles){
  const [a,b,c]=[tri.a,tri.b,tri.c].map(project)
  const minX=Math.max(0,Math.ceil(Math.min(a[0],b[0],c[0]))),maxX=Math.min(size-1,Math.floor(Math.max(a[0],b[0],c[0])))
  const minY=Math.max(0,Math.ceil(Math.min(a[1],b[1],c[1]))),maxY=Math.min(size-1,Math.floor(Math.max(a[1],b[1],c[1])))
  const dx=b[0]-a[0],dy=b[1]-a[1],ex=c[0]-a[0],ey=c[1]-a[1],det=dx*ey-dy*ex
  if(Math.abs(det)<1e-10)continue
  for(let y=minY;y<=maxY;y++)for(let x=minX;x<=maxX;x++){
   const p=x-a[0],q=y-a[1],u=(p*ey-q*ex)/det,v=(dx*q-dy*p)/det
   if(u>=-1e-8&&v>=-1e-8&&u+v<=1+1e-8)visible[y*size+x]=1
  }
 }
 return visible
}
export function silhouette(a,b){
 const first=triangleList(a),second=triangleList(b),size=224,views={}
 const all=first.positions.concat(second.positions)
 for(const [label,angle] of [['front',0],['side',90],['threeQuarter',38],['oppositeQuarter',-38]]){
  const x=Math.cos(angle*Math.PI/180),z=-Math.sin(angle*Math.PI/180),horizontal=p=>p.x*x+p.z*z
  let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity
  for(const p of all){
   const h=horizontal(p)
   minX=Math.min(minX,h);maxX=Math.max(maxX,h);minY=Math.min(minY,p.y);maxY=Math.max(maxY,p.y)
  }
  const scale=(size-10)/Math.max(maxX-minX,maxY-minY)
  const project=p=>[5+(horizontal(p)-minX)*scale,5+(p.y-minY)*scale]
  const one=mask(first.triangles,project,size),two=mask(second.triangles,project,size)
  let intersection=0,union=0
  for(let i=0;i<one.length;i++){
   intersection+=one[i]&two[i];union+=one[i]|two[i]
  }
  views[label]=union?intersection/union:0
 }
 return {minimumIoU:Math.min(...Object.values(views)),resolution:[size,size],views}
}

