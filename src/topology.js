// Analyze one indexed or non-indexed triangle mesh. Weld coincident UV and normal seams
// for topology analysis only. Never modify the original vertices or the export.
export function topology(mesh,{allowInnerShells=false}={}) {
  const geometry = mesh.geometry
  const positions = geometry.attributes.position
  const index = geometry.index
  geometry.computeBoundingBox()
  const {min, max} = geometry.boundingBox
  const scale = Math.hypot(max.x-min.x,max.y-min.y,max.z-min.z) || 1
  const epsilon = scale * 1e-7
  const weld = new Int32Array(positions.count)
  const points = []
  const buckets = new Map()
  const key = (x,y,z) => x+','+y+','+z
  for(let i=0;i<positions.count;i++){
    const p = [(positions.getX(i)-min.x)/scale,(positions.getY(i)-min.y)/scale,(positions.getZ(i)-min.z)/scale]
    const cell = p.map(n=>Math.floor(n*1e7))
    let id = -1
    for(let x=-1;x<=1&&id<0;x++)for(let y=-1;y<=1&&id<0;y++)for(let z=-1;z<=1&&id<0;z++){
      const matches = buckets.get(key(cell[0]+x,cell[1]+y,cell[2]+z)) || []
      for(const candidate of matches){
        const q = points[candidate]
        if((p[0]-q[0])**2+(p[1]-q[1])**2+(p[2]-q[2])**2<=1e-14){id=candidate;break}
      }
    }
    if(id<0){
      id=points.push(p)-1
      const bucket=key(...cell)
      if(!buckets.has(bucket))buckets.set(bucket,[])
      buckets.get(bucket).push(id)
    }
    weld[i]=id
  }
  const total=(index||positions).count/3
  const faces=[],edges=new Map(),used=new Set()
  let degenerateTriangles=0,duplicateTriangles=0
  const volumes=[]
  for(let f=0;f<total;f++){
    const ids=[0,1,2].map(k=>weld[index?index.getX(f*3+k):f*3+k])
    const [a,b,c]=ids.map(i=>points[i])
    const dx=b[0]-a[0],dy=b[1]-a[1],dz=b[2]-a[2]
    const ex=c[0]-a[0],ey=c[1]-a[1],ez=c[2]-a[2]
    const nx=dy*ez-dz*ey,ny=dz*ex-dx*ez,nz=dx*ey-dy*ex
    if(Math.hypot(nx,ny,nz)<1e-14){degenerateTriangles++;continue}
    const faceKey=ids.slice().sort((u,v)=>u-v).join(',')
    if(used.has(faceKey))duplicateTriangles++
    used.add(faceKey)
    const face=faces.length
    faces.push(ids)
    volumes.push((a[0]*nx+a[1]*ny+a[2]*nz)/6)
    for(let j=0;j<3;j++){
      const a=ids[j],b=ids[(j+1)%3],id=Math.min(a,b)*points.length+Math.max(a,b)
      if(!edges.has(id))edges.set(id,[])
      edges.get(id).push([face,j,a<b])
    }
  }
  function disjoint(count){
    const parents = Int32Array.from({length:count},(_,i)=>i)
    function find(i){
      while(parents[i]!==i){parents[i]=parents[parents[i]];i=parents[i]}
      return i
    }
    return {find,join(a,b){parents[find(a)]=find(b)}}
  }
  const shells=disjoint(faces.length),fans=disjoint(faces.length*3)
  let boundaryEdges=0,nonManifoldEdges=0,windingConflicts=0
  for(const uses of edges.values()){
    if(uses.length===1){boundaryEdges++;continue}
    if(uses.length>2){nonManifoldEdges++;continue}
    const [[a,u,dirA],[b,v,dirB]]=uses
    const same=dirA===dirB
    if(same)windingConflicts++
    shells.join(a,b)
    fans.join(a*3+u,b*3+(same?v:(v+1)%3))
    fans.join(a*3+(u+1)%3,b*3+(same?(v+1)%3:v))
  }
  const seenFans=new Map(),disconnected=new Set(),byShell=new Map()
  faces.forEach((face,f)=>{
    for(let j=0;j<3;j++){
      const corner=face[j],root=fans.find(f*3+j)
      if(seenFans.has(corner)&&seenFans.get(corner)!==root)disconnected.add(corner)
      else seenFans.set(corner,root)
    }
    const shell=shells.find(f)
    byShell.set(shell,(byShell.get(shell)||0)+volumes[f])
  })
  const canMeasure=!(boundaryEdges||nonManifoldEdges||windingConflicts||disconnected.size)
  const nonPositiveShells=canMeasure?[...byShell.values()].filter(v=>v<=1e-16).length:null
  const signedVolume=[...byShell.values()].reduce((a,b)=>a+b,0)
  const orientationOK=allowInnerShells?signedVolume>1e-16:nonPositiveShells===0
  const watertight=Boolean(faces.length&&canMeasure&&!degenerateTriangles&&!duplicateTriangles&&orientationOK)
  return {
    watertight,triangles:total,weldedVertices:seenFans.size,weldToleranceM:epsilon,
    boundaryEdges,nonManifoldEdges,disconnectedVertexFans:disconnected.size,
    windingConflicts,degenerateTriangles,duplicateTriangles,shells:byShell.size,nonPositiveShells
  }
}

