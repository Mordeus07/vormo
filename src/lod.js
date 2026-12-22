import {geometryKernel} from './boolean.js'
import {build,empty} from './core.js'
import {finishNormals} from './fillet.js'
import {topology} from './topology.js'

// Lighter meshes for distant views. Closed parts lose detail smaller than a share of their size.
export function simplifyFar(result,tolerance){
 const kernel=geometryKernel(),skinned=new Set((result.scene.motion?.skins||[]).map(skin=>skin.part)),surfaces=result.scene.presentation?.surfaces||{}
 for(const node of result.scene.nodes){
  // Skins keep their vertices, and pictures keep their layout.
  if(node.kind!=='mesh'||skinned.has(node.id)||surfaces[node.id]?.decal||surfaces[node.id]?.image||node.mesh.index.length<150)continue
  const model=build({...empty(),nodes:[{...node,copies:undefined}].map(({copies,uv,...rest})=>rest)}),object=model.objects.get(node.id)
  try{
   if(!topology(object,{allowInnerShells:true}).watertight)continue
   const {min,max}=object.geometry.boundingBox||(object.geometry.computeBoundingBox(),object.geometry.boundingBox),mesh=new kernel.Mesh({numProp:3,vertProperties:Float32Array.from(node.mesh.position),triVerts:Uint32Array.from(node.mesh.index)})
   mesh.merge()
   const solid=new kernel.Manifold(mesh),light=solid.status()==='NoError'?solid.simplify(min.distanceTo(max)*tolerance):null
   if(light&&!light.isEmpty()&&light.numTri()<node.mesh.index.length/3){const out=light.getMesh(),position=[];for(let i=0;i<out.vertProperties.length;i+=out.numProp)position.push(...out.vertProperties.slice(i,i+3));node.mesh=finishNormals(position,Array.from(out.triVerts))}
   light?.delete();solid.delete()
  }finally{model.dispose()}
 }
 return result
}
