import {makeSolid,overlapSolids} from './boolean.js'
import {componentSamples,fit,makeTree,treeDistance,winding} from './distance.js'
import {gather,identity,readMesh} from './pose.js'
import {topology} from './topology.js'

export const contactTolerance=1e-5

// Exact relations between parts at rest. Geometry is prepared once per part.
export function makeContacts(build){
 const shapes=new Map(),work={triangleTests:0}
 function shape(id){
  if(!shapes.has(id)){
   const {model,mesh,inner}=build(id),{points,index}=readMesh(mesh),corners=gather(points,index),tree=makeTree(corners)
   fit(tree,corners)
   shapes.set(id,{id,model,mesh,points,corners,tree,closed:topology(mesh,{allowInnerShells:inner}).watertight,samples:componentSamples(points,index)})
  }
  return shapes.get(id)
 }
 const solid=x=>x.solid===undefined?x.solid=makeSolid(x.mesh):x.solid
 function gap(a,b,cutoff=Infinity){
  const result=treeDistance(shape(a).tree,shape(b).tree,identity,cutoff,null,work),p=result.points
  return {gapM:result.distance,...(p?{points:[p.slice(0,3),p.slice(3)]}:{})}
 }
 // A part whose surface touches nothing can still sit inside the solid of the other.
 function enclosed(a,b){
  for(const [inner,outer] of [[a,b],[b,a]]){
   const x=shape(inner),y=shape(outer)
   if(!y.closed)continue
   for(const vertex of x.samples)if(Math.abs(winding(y.corners,...x.points.subarray(3*vertex,3*vertex+3)))>.5)return {inside:inner,solid:outer}
  }
  return null
 }
 const boundsGap=(a,b)=>Math.max(...a.lo.map((x,i)=>Math.max(x-b.hi[i],b.lo[i]-a.hi[i])))
 // Parts are values with an id and world bounds. `cutoff` limits how far an exact gap is searched for.
 function relate(a,b,cutoff=Infinity){
  const space=boundsGap(a,b)
  if(space>=cutoff)return {gapM:cutoff,penetrating:false}
  const found=gap(a.id,b.id,cutoff)
  if(found.gapM>contactTolerance){
   const within=space>0?null:enclosed(a.id,b.id)
   return within?{...found,gapM:0,penetrating:true,...within}:{...found,penetrating:false}
  }
  const x=shape(a.id),y=shape(b.id)
  if(space>=-contactTolerance)return {...found,penetrating:false}
  const shared=x.closed&&y.closed?overlapSolids(solid(x),solid(y)):null
  // Open surfaces have no inside. Their bounds decide, as they did before exact contact tests.
  if(!shared)return {...found,penetrating:true,method:'bounds'}
  return {...found,penetrating:shared.thicknessM>contactTolerance,...shared}
 }
 return {gap,relate,shape,work,dispose(){for(const {model,solid} of shapes.values()){model.dispose();solid?.delete()}shapes.clear()}}
}
