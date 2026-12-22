import {Euler,Matrix4,Quaternion,Vector3} from 'three'
import {moveSkins} from '../cad/grid.js'
import {moveSurface,primitiveSurfaces} from '../cad/surfaces.js'
import {renderMesh} from '../sculpt.js'
import {snap} from './statement.js'

const planes={on:[1,1],under:[1,-1],left:[0,-1],right:[0,1],front:[2,1],behind:[2,-1]}
const axes={x:0,y:1,z:2}
const radians=Math.PI/180

// Read placement clauses for a shape or a group. `extra` handles options that belong to one shape only.
export function readPlacement(s,extra=()=>false){
 const place={kind:'',at:[0,0,0],gap:0,offset:[0,0,0],turn:null,mirror:null},seen=new Set()
 while(s.peek()){
  const t=s.tok()
  let option=s.name()
  if(option==='bevel')option='round'
  if(seen.has(option))s.fail('CLAUSE','Duplicate '+option,'Provide each clause once.',{},t)
  seen.add(option)
  if(option==='turn')place.turn=s.angles(3)
  else if(option==='offset')place.offset=s.lengths(3)
  else if(option==='gap')place.gap=s.length()
  else if(['floor','at','center'].includes(option)||Object.hasOwn(planes,option)){
   if(place.kind)s.fail('PLACEMENT','Multiple placements','Choose one placement and use offset for adjustments.',{},t)
   place.kind=option
   if(option==='at')place.at=s.lengths(3)
   else if(option!=='floor')place.target=s.ref({group:true})
  }else if(!extra(option,t,place))
   s.fail('CLAUSE','Unknown material or clause '+option,'Declare the material before use. Put it directly after shape dimensions.',s.c.suggest(option,['turn','offset','gap','floor','at','center','round','bevel','detail',...Object.keys(planes),...s.c.materials.keys()]),t)
 }
 if(seen.has('gap')&&place.kind!=='floor'&&!Object.hasOwn(planes,place.kind))s.failHead('PLACEMENT','Gap requires a face','Choose floor, on, under, left, right, front or behind.')
 return place
}
// World position for the center of a measured box.
export function centerFor(place,box){
 const at=place.at.slice(),{kind,gap,target}=place
 if(kind==='floor')at[1]=box.height/2+gap
 else if(target){
  target.mid.forEach((x,i)=>{at[i]=x})
  if(kind!=='center'){
   const [axis,sign]=planes[kind]
   at[axis]=(sign>0?target.hi:target.lo)[axis]+sign*((box.hi[axis]-box.lo[axis])/2+gap)
  }
 }
 return at
}
const boundKeys={lo:3,hi:3,mid:3,left:0,right:0,x:0,top:1,bottom:1,y:1,front:2,back:2,z:2}
export function shiftBounds(v,by){
 for(const [key,axis] of Object.entries(boundKeys))v[key]=axis===3?v[key].map((x,i)=>x+by[i]):v[key]+by[axis]
}
export function setBounds(v,bounds){Object.assign(v,bounds)}
export function unionBounds(list){
 const lo=[0,1,2].map(k=>Math.min(...list.map(v=>v.lo[k]))),hi=[0,1,2].map(k=>Math.max(...list.map(v=>v.hi[k])))
 const mid=lo.map((x,k)=>(x+hi[k])/2)
 return {lo,hi,mid,x:mid[0],y:mid[1],z:mid[2],left:lo[0],right:hi[0],bottom:lo[1],top:hi[1],back:lo[2],front:hi[2],width:hi[0]-lo[0],height:hi[1]-lo[1],depth:hi[2]-lo[2]}
}

const quaternionOf=rot=>new Quaternion().setFromEuler(new Euler(...(rot||[0,0,0]).map(x=>x*radians)))
const symmetric=new Set(['box','cylinder','sphere','torus'])
function transformMesh(mesh,matrix,flip){
 const position=[],normal=[],index=mesh.index.slice(),v=new Vector3(),turn=matrix.clone().setPosition(0,0,0)
 for(let i=0;i<mesh.position.length;i+=3){
  position.push(...v.fromArray(mesh.position,i).applyMatrix4(matrix).toArray())
  normal.push(...v.fromArray(mesh.normal,i).applyMatrix4(turn).toArray())
 }
 if(flip)for(let i=0;i<index.length;i+=3)[index[i+1],index[i+2]]=[index[i+2],index[i+1]]
 return {...mesh,position,normal,index}
}
// Move parts as one rigid unit. Shapes keep their primitive form. Derived meshes move their vertices, which
// keeps cage coordinates, seams and probes in world space.
function moveParts(c,parts,matrix,flip,axis){
 const turn=new Quaternion(),shift=new Vector3(),point=new Vector3()
 if(!flip)matrix.decompose(shift,turn,new Vector3())
 for(const v of parts){
  const node=c.nodes.get(v.id),exact=c.exact.get(v.id)
  if(c.grids.has(v.id))c.grids.set(v.id,moveSkins(c.grids.get(v.id),matrix,flip))
  if(exact)c.exact.set(v.id,exact.map(surface=>moveSurface(surface,matrix)))
  else if(flip&&node.kind!=='mesh'&&!symmetric.has(node.kind)){const surfaces=primitiveSurfaces(node,v.authored);if(surfaces)c.exact.set(v.id,surfaces.map(surface=>moveSurface(surface,matrix)))}
  c.probes.delete(v.id)
  delete node.ground
  if(node.kind==='mesh'){
   const cage=c.editable.get(v.id)
   if(cage){
    cage.vertices=cage.vertices.map(p=>point.fromArray(p).applyMatrix4(matrix).toArray())
    if(flip)cage.faces=cage.faces.map(face=>[face[0],...face.slice(1).reverse()])
    node.mesh=renderMesh(cage)
   }else node.mesh=transformMesh(node.mesh,matrix,flip)
   const form=c.formBoundaries.get(v.id)
   if(form)for(const set of [form.edges,form.adjacent])for(const key of Object.keys(set))set[key]=set[key].map(p=>point.fromArray(p).applyMatrix4(matrix).toArray())
  }else if(!flip||symmetric.has(node.kind)){
   // A mirrored symmetric shape equals the same shape under a proper rotation.
   let rotation
   if(flip){
    const local=new Matrix4().makeRotationFromQuaternion(quaternionOf(node.rot)),reflect=new Matrix4().makeScale(-1,1,1)
    rotation=new Quaternion().setFromRotationMatrix(matrix.clone().setPosition(0,0,0).multiply(local).multiply(reflect))
   }else rotation=turn.clone().multiply(quaternionOf(node.rot))
   const euler=new Euler().setFromQuaternion(rotation),rot=[euler.x,euler.y,euler.z].map(x=>snap(x/radians))
   node.pos=point.fromArray(node.pos||[0,0,0]).applyMatrix4(matrix).toArray().map(snap)
   if(rot.some(x=>x!==0))node.rot=rot
   else delete node.rot
  }else c.withModel([node],model=>{
   const object=model.objects.get(v.id),geometry=object.geometry,count=geometry.attributes.position.count
   const mesh={position:Array.from(geometry.attributes.position.array),normal:Array.from(geometry.attributes.normal.array),uv:Array.from(geometry.attributes.uv?.array||new Float32Array(count*2)),
    index:geometry.index?Array.from(geometry.index.array):Array.from({length:count},(_,i)=>i)}
   const {color,rough,metal,glow}=node,next={kind:'mesh',id:v.id,mesh:transformMesh(mesh,matrix.clone().multiply(object.matrixWorld),true)}
   for(const key of Object.keys(node))delete node[key]
   Object.assign(node,next,Object.fromEntries(Object.entries({color,rough,metal,glow}).filter(([,x])=>x!==undefined)))
  })
 }
}
// Place a finished block. `turn` and `mirror` act about its own origin. `at` puts that origin somewhere.
// The other placements use the measured bounds, as they do for a single shape.
export function placeGroup(c,s,group,place,start){
 const parts=c.order.slice(start.parts),{at,offset}=place
 const visible=()=>c.visibleMembers(group)
 if(!visible().length)s.failHead('GROUP','The group has no visible parts','Add a shape to its block.')
 const measure=()=>setBounds(group,unionBounds(visible()))
 const remeasure=()=>{for(const v of parts)c.withModel([c.nodes.get(v.id)],model=>setBounds(v,c.boundsOf(model.box(model.root))))}
 const matrix=new Matrix4()
 const flip=place.mirror!==null
 if(flip){const scale=[1,1,1];scale[axes[place.mirror]]=-1;matrix.makeScale(...scale)}
 if(place.turn)matrix.premultiply(new Matrix4().makeRotationFromQuaternion(quaternionOf(place.turn)))
 if(flip||place.turn){moveParts(c,parts,matrix,flip);remeasure()}
 measure()
 let shift=[0,0,0]
 if(place.kind==='at')shift=at
 else if(place.kind==='floor')shift=[0,place.gap-group.bottom,0]
 else if(place.target)shift=centerFor(place,group).map((x,i)=>x-group.mid[i])
 shift=shift.map((x,i)=>x+offset[i])
 if(shift.some(x=>x!==0)){
  moveParts(c,parts,new Matrix4().makeTranslation(...shift),false)
  for(const v of parts)shiftBounds(v,shift)
  matrix.premultiply(new Matrix4().makeTranslation(...shift))
  measure()
 }
 for(const v of parts)if(!c.consumed.has(v.id)&&Math.abs(v.bottom)<1e-9&&place.kind==='floor')c.nodes.get(v.id).ground=true
 // Inner groups moved too. Checks inside the block keep their points in the frame of the group.
 for(const inner of c.groups.slice(start.groups))if(inner!==group&&c.visibleMembers(inner).length)setBounds(inner,unionBounds(c.visibleMembers(inner)))
 for(const entry of c.deferred.slice(start.deferred))entry.frame=entry.frame?matrix.clone().multiply(entry.frame):matrix.clone()
}
