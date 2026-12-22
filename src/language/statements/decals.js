import {Vector3} from 'three'
import {DecalError,projectDecal} from '../../decal.js'
import {fit,makeTree} from '../../distance.js'
import {gather,readMesh} from '../../pose.js'
import {castRay} from '../../thickness.js'
import {Diagnostic} from '../diagnostics.js'

const sides={front:[0,0,1],back:[0,0,-1],right:[1,0,0],left:[-1,0,0],top:[0,1,0],bottom:[0,-1,0]}
// decal logo (8cm,3cm) label on bottle facing front [at (x,y,z)] [offset (right,up)] [spin 10] [depth 2cm]
function decal(s){
 const {c}=s,id=c.newId(s),size=s.lengths(2),material=s.peek()
 if(size.some(x=>x<=0))s.failHead('DIMENSION','Non-positive dimensions on '+id,'Give the width and height of the picture.',{values:size})
 s.find(c.materials,'material')
 s.take('on')
 const target=s.ref(),bounds=c.boundsOf({min:new Vector3(...target.lo),max:new Vector3(...target.hi)})
 let facing=null,at=null,offset=[0,0],spin=0,depth=Math.max(...size)/2
 const seen=new Set()
 while(s.peek()){
  const t=s.tok(),key=s.name()
  if(seen.has(key))s.fail('CLAUSE','Duplicate '+key,'Provide each clause once.',{},t)
  seen.add(key)
  if(key==='facing'){
   if(s.peek()==='(')facing=new Vector3(...s.directions())
   else{
    const side=s.name()
    if(!Object.hasOwn(sides,side))s.fail('CLAUSE','Unknown side '+side,'Use '+Object.keys(sides).join(', ')+' or a direction such as (1,0,1).',{},t)
    facing=new Vector3(...sides[side])
   }
   if(facing.lengthSq()<1e-12)s.fail('CLAUSE','The direction is zero','Point it away from the surface.',{},t)
  }else if(key==='at')at=new Vector3(...s.lengths(3))
  else if(key==='offset')offset=s.lengths(2)
  else if(key==='spin')spin=s.angle()
  else if(key==='depth'){depth=s.length();if(depth<=0)s.fail('CLAUSE','The depth must be positive','Use the depth of the curve that the picture covers.',{},t)}
  else s.fail('CLAUSE','Unknown decal option '+key,'Use facing, at, offset, spin or depth.',c.suggest(key,['facing','at','offset','spin','depth']),t)
 }
 facing??=new Vector3(0,0,1);facing.normalize()
 const center=new Vector3(...bounds.mid),reach=Math.hypot(bounds.width,bounds.height,bounds.depth)+1e-6
 const up=Math.abs(facing.y)>.99?new Vector3(0,0,facing.y>0?-1:1):new Vector3(0,1,0),right=new Vector3().crossVectors(up,facing).normalize(),top=new Vector3().crossVectors(facing,right)
 const aim=(at||center).clone().addScaledVector(right,offset[0]).addScaledVector(top,offset[1])
 try{
  const result=c.withModel([c.nodes.get(target.id)],model=>{
   const object=model.objects.get(target.id),{points,index}=readMesh(object),corners=gather(points,index),tree=makeTree(corners)
   fit(tree,corners)
   // Start outside the part and press the picture on along the opposite of its direction.
   const start=aim.clone().addScaledVector(facing,at?Math.max(depth,1e-4):reach),hit=castRay(tree,...start.toArray(),...facing.clone().negate().toArray())
   if(!hit)throw new DecalError('No surface lies behind the center of the decal')
   const place=start.addScaledVector(facing,-hit.distance),source=object.geometry.attributes.normal,normal=[],n=new Vector3()
   for(let i=0;i<source.count;i++)normal.push(...n.fromBufferAttribute(source,i).transformDirection(object.matrixWorld).toArray())
   return {...projectDecal({position:Array.from(points),normal,index:Array.from(index)},{at:place,facing,spin,size,depth}),place:place.toArray()}
  })
  const node={kind:'mesh',id,mesh:result.mesh,...c.materials.get(material)}
  const box=c.withModel([node],model=>c.boundsOf(model.box(model.root)))
  c.count(s,result.mesh.index.length/3)
  c.addPart(s,node,{id,line:s.head.line,kind:'decal',on:target.id,coveredShare:Math.round(result.share*1000)/1000,steepestDeg:result.steepestDeg,center:result.place,...box})
  c.paint(id,{material});c.surfaceSettings[id]={...c.surfaceSettings[id],decal:true}
  if(result.share<.6)c.warnings.push({code:'DECAL',line:s.head.line,message:id+' covers only '+Math.round(result.share*100)+'% of its picture',hint:'Move it away from the edge, make it smaller, or raise depth on a strongly curved surface.',parts:[id]})
 }catch(error){
  if(error instanceof Diagnostic||!(error instanceof DecalError))throw error
  s.failHead('DECAL',error.message,'Check facing and at. The picture is pressed onto '+target.id+' from outside.',{parts:[target.id],...error.details})
 }
}
export const commands={decal}
