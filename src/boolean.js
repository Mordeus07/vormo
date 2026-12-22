import * as T from 'three'
import ManifoldModule from 'manifold-3d'
import embeddedWasm from 'solidra-manifold-wasm'
import {topology} from './topology.js'

let kernel,loading
export function initializeBooleans(){
  if(!loading)loading=ManifoldModule({wasmBinary:Buffer.from(embeddedWasm,'base64')}).then(module=>{
    module.setup()
    kernel=module
  })
  return loading
}

export function geometryKernel(){
  if(!kernel)throw new BooleanError('Load the geometry kernel first with await initializeBooleans()')
  return kernel
}

export class BooleanError extends Error{
  constructor(message,details={}){
    super(message)
    this.details=details
  }
}

function toSolid(mesh){
  const geometry=mesh.geometry
  // A Boolean result can include the inward-facing surface of an enclosed void.
  const report=topology(mesh,{allowInnerShells:mesh.userData.solidraBoolean===true})
  if(!report.watertight)throw new BooleanError('Operand '+mesh.name+' is not a closed oriented solid',{operand:mesh.name,topology:report})

  const positions=geometry.attributes.position,normals=geometry.attributes.normal,uvs=geometry.attributes.uv
  const properties=new Float32Array(positions.count*8)
  const normalMatrix=new T.Matrix3().getNormalMatrix(mesh.matrixWorld)
  const v=new T.Vector3(),normal=new T.Vector3()
  for(let i=0;i<positions.count;i++){
    v.fromBufferAttribute(positions,i).applyMatrix4(mesh.matrixWorld)
    normal.fromBufferAttribute(normals,i).applyNormalMatrix(normalMatrix)
    properties.set([v.x,v.y,v.z,normal.x,normal.y,normal.z,uvs?.getX(i)??0,uvs?.getY(i)??0],i*8)
  }
  const triVerts=geometry.index?Uint32Array.from(geometry.index.array):Uint32Array.from({length:positions.count},(_,i)=>i)
  const input=new kernel.Mesh({numProp:8,vertProperties:properties,triVerts})
  input.merge()
  const solid=new kernel.Manifold(input)
  const status=solid.status()
  if(status!=='NoError'||solid.isEmpty()){
    solid.delete()
    throw new BooleanError('Manifold rejected operand '+mesh.name,{operand:mesh.name,kernelStatus:status})
  }
  return solid
}

export function booleanMesh(operation,meshes){
  if(!kernel)throw new BooleanError('Initialize the Boolean kernel with await initializeBooleans()')
  const allocated=[]
  const keep=solid=>{allocated.push(solid);return solid}
  const cuts=[]
  try{
    let result=keep(toSolid(meshes[0]))
    const volumeBefore=result.volume()
    if(operation==='subtract'){
      for(const mesh of meshes.slice(1)){
        const before=result.volume()
        const next=keep(result.subtract(keep(toSolid(mesh))))
        verify(next,{operand:mesh.name})
        const removed=before-next.volume()
        if(removed<=Math.max(1e-21,before*1e-10))throw new BooleanError('Cutter '+mesh.name+' did not remove measurable volume',{operand:mesh.name,removedM3:removed})
        cuts.push({operand:mesh.name,removedM3:removed})
        result=next
      }
    }else{
      const solids=[result,...meshes.slice(1).map(mesh=>keep(toSolid(mesh)))]
      result=keep(operation==='union'?kernel.Manifold.union(solids):kernel.Manifold.intersection(solids))
      verify(result)
    }
    if(result.numTri()>200000)throw new BooleanError('Boolean result exceeds 200000 triangles',{triangles:result.numTri()})
    const output=result.getMesh(0)
    const position=[],normal=[],uv=[]
    for(let i=0;i<output.vertProperties.length;i+=output.numProp){
      const p=output.vertProperties
      if(!Array.from(p.subarray(i,i+8)).every(Number.isFinite))throw new BooleanError('Non-finite output vertex properties',{vertex:i/output.numProp,stride:output.numProp,properties:Array.from(p.subarray(i,i+8))})
      position.push(p[i],p[i+1],p[i+2])
      normal.push(p[i+3],p[i+4],p[i+5])
      uv.push(p[i+6],p[i+7])
    }
    return {mesh:{position,normal,uv,index:Array.from(output.triVerts)},volumeM3:result.volume(),volumeBeforeM3:volumeBefore,cuts}
  }finally{
    for(let i=allocated.length-1;i>=0;i--)allocated[i].delete()
  }
}

function verify(solid,details={}){
  const status=solid.status()
  if(status!=='NoError'||solid.isEmpty()||solid.volume()<=0){
    throw new BooleanError('Boolean operation returned no valid solid',{...details,kernelStatus:status,empty:solid.isEmpty()})
  }
}

// Volume and thickness of the space shared by two closed meshes. Null when the kernel is not loaded.
// A flat contact with rounding noise has almost no thickness, even if its area is large.
// Callers keep the solids from makeSolid and delete them when done.
export const makeSolid=mesh=>kernel?toSolid(mesh):null
export function overlapSolids(a,b){
  if(!a||!b)return null
  const allocated=[],keep=solid=>{allocated.push(solid);return solid}
  try{
    const shared=keep(a.intersect(b))
    if(shared.isEmpty())return {volumeM3:0,thicknessM:0}
    let thicknessM=0,volumeM3=0
    for(const piece of shared.decompose()){
      keep(piece)
      const volume=Math.abs(piece.volume()),area=piece.surfaceArea()
      volumeM3+=volume
      if(area>0)thicknessM=Math.max(thicknessM,2*volume/area)
    }
    return {volumeM3,thicknessM,firstVolumeM3:Math.abs(a.volume()),secondVolumeM3:Math.abs(b.volume())}
  }finally{
    for(let i=allocated.length-1;i>=0;i--)allocated[i].delete()
  }
}
