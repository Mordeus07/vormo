import {Euler,Matrix4,Vector3} from 'three'
import {moveSkins} from '../../cad/grid.js'
import {build,detailLevels,empty} from '../../core.js'
import {centerFor,readPlacement,shiftBounds} from '../placement.js'
import {snap} from '../statement.js'
import {flowing,readText,roundCorners} from './hull.js'
import {madeMesh,meshMakers} from './makers.js'
import {geometryKernel} from '../../boolean.js'
import {finishNormals} from '../../fillet.js'

const sizes={cylinder:2,box:3,sphere:1,ellipsoid:3,extrude:1,tube:1,ring:2}

// text logo "VORMO" size 3cm depth 4mm gold on box: solid letters in the XY plane that look to the front.
function letters(s,node){
 const {outlines,size,depth=size*.2}=readText(s,{depth:undefined})
 const kernel=geometryKernel(),solid=kernel.Manifold.extrude(outlines,depth,0,0,[1,1],false);try{const m=solid.getMesh(),position=[];for(let i=0;i<m.vertProperties.length;i+=m.numProp)position.push(m.vertProperties[i],m.vertProperties[i+1]-size/2,m.vertProperties[i+2]-depth/2);node.kind='mesh';node.mesh=finishNormals(position,Array.from(m.triVerts))}finally{solid.delete()}
}
function shape(s,command){
 const {c}=s,id=c.newId(s),node={id,kind:command},made=Object.hasOwn(meshMakers,command)?madeMesh(s,command):null
 let args
 const own=made||command==='text';if(made){node.kind='mesh';node.mesh=made.mesh}
 else if(command==='text')letters(s,node)
 else if(command!=='lathe'){
  args=s.lengths(sizes[command])
  if(args.some(x=>x<=0))s.failHead('DIMENSION','Non-positive dimensions on '+id,'All shape dimensions must be positive.',{values:args})
 }
 if(['lathe','extrude','tube'].includes(command)){
  // The points may also stand after the material and the other clauses.
  if(s.peek()!=='['&&!s.scope.env.get(s.peek())?.list){const all=s.tokens,from=all.findIndex((t,i)=>i>s.j&&t.v==='['&&['(','['].includes(all[i+1]?.v));if(from>0){let to=from,depth=0;do{const {v}=all[to++];if(v==='[')depth++;else if(v===']')depth--}while(depth&&to<all.length);s.tokens=[...all.slice(0,s.j),...all.slice(from,to),...all.slice(s.j,from),...all.slice(to)]}}
  node.points=s.series(()=>s.lengths(command==='tube'?3:2))
  if(command==='tube')node.radius=args[0]
  if(command==='extrude')node.size=[1,1,args[0]]
 }else if(command==='ring'){node.kind='torus';node.size=Array(3).fill(args[0]*2);node.radius=args[1]}
 else if(own||command==='lathe');
 else if(command==='cylinder')node.size=[args[0]*2,args[1],args[0]*2]
 else if(command==='sphere')node.size=Array(3).fill(args[0]*2)
 else{node.kind=command==='box'?'box':'sphere';node.size=args}
 if(!own&&c.density&&c.density!=='standard')node.detail=c.density
 // Exact export and distant versions of a model choose the sampling themselves.
 const forced=c.options.cad?'cad':c.options.far
 if(forced&&!own)node.detail=forced
 let painted=false
 const wear=t=>{if(painted)s.fail('CLAUSE','Two materials','Give a part one material.',{},t);const material=s.take().v;painted=true;Object.assign(node,c.materials.get(material));c.paint(id,{material})}
 if(s.peek()==='mat'&&c.materials.has(s.peek(1)))s.take('mat')
 if(c.materials.has(s.peek()))wear(s.tok())
 else s.checkPoison(s.peek()||' ')
 const place=readPlacement(s,(option,t)=>{
  if(option==='detail'){
   const value=s.name()
   if(value==='cad'||value==='far'||!Object.hasOwn(detailLevels,value))s.fail('DETAIL','Unknown detail '+value,'Use low, standard or high.',{},t)
   if(forced)return true
   if(value==='standard')delete node.detail
   else node.detail=value
  }else if(option==='cap'&&command==='tube')node.cap=true
  // The material may also follow the other clauses.
  else if(option==='mat'&&c.materials.has(s.peek()))wear(t)
  else if(c.materials.has(option)){s.j--;wear(t)}
  else if(option==='smooth'&&(command==='lathe'||command==='extrude')){
   // A flowing outline through the given points. The profile of a lathe keeps its two ends.
   if(node.points.length<3)s.fail('CLAUSE','A smooth outline needs three points','List more points.',{},t)
   const sampled=flowing(node.points,command==='extrude',forced==='far'?3:node.detail==='high'||forced==='cad'?14:8)
   node.points=command==='lathe'?sampled.map(([r,y])=>[Math.max(0,r),y]):sampled
  }else if(option==='corner'&&command==='extrude'){const r=s.length();if(!(r>0))s.fail('RANGE','corner must be positive','Use the radius of the corners of the outline, such as corner 1cm.',{},t);node.points=roundCorners(node.points,r)}
  else if(option==='round'&&['box','extrude','cylinder'].includes(command)){
   node.radius=s.length()
   if(node.radius<0||command!=='extrude'&&node.radius>Math.min(...node.size)/2+1e-10)s.fail('ROUND','Invalid corner radius','Keep the radius between zero and half the shortest side.',{},t)
  }else return false
  return true
 })
 if(place.turn)node.rot=place.turn
 let solo,box,authored=null,middle,tube
 try{
  solo=build({...empty(),nodes:[node]})
  box=c.boundsOf(solo.box(solo.root))
  // Points of a lathe, tube or extrusion stay where they were written unless a placement moves them.
  const object=solo.objects.get(id),center=command==='tube'?[0,0,0]:object.geometry.userData.authored
  middle=object.geometry.userData.authored
  if(made?.stay&&!place.kind)authored=[0,0,0]
  // Words stand by the middle of their capitals, so that those with a g or a p keep the same line.
  if((command==='text'||made?.center)&&(!place.kind||place.kind==='at'))authored=place.at.slice()
  if(c.options.cad&&command==='tube'&&node.cap)tube=tubeGrid(object.geometry)
  if(center&&!place.kind)authored=new Vector3(center[0],center[1],command==='extrude'?0:center[2]).applyQuaternion(object.quaternion).toArray()
 }catch(error){s.failHead('GEOMETRY',error.message,'Check dimensions, profile points and transforms.')}
 finally{solo?.dispose()}
 c.count(s,solo.summary.triangles)
 const at=authored||centerFor(place,box)
 node.pos=at.map((x,i)=>snap(x-(authored?0:box.mid[i])+place.offset[i]))
 if(place.kind==='floor'&&place.gap===0&&place.offset[1]===0)node.ground=true
 const v={id,line:s.head.line,kind:command,placement:place.kind||'at',target:place.target?.id,...made?.details,...box}
 if(middle)Object.defineProperty(v,'authored',{value:middle}) // Only the CAD export needs it.
 shiftBounds(v,node.pos)
 if(own){
  // Free meshes carry their place in their vertices, as those of cuts and sweeps do, so that groups can turn them.
  const matrix=new Matrix4().makeRotationFromEuler(new Euler(...(node.rot||[0,0,0]).map(a=>a*Math.PI/180))).setPosition(...node.pos),turned=matrix.clone().setPosition(0,0,0),p=new Vector3(),move=(list,m)=>{const out=new Array(list.length);for(let i=0;i<list.length;i+=3)p.fromArray(list,i).applyMatrix4(m).toArray(out,i);return out}
  node.mesh={...node.mesh,position:move(node.mesh.position,matrix),normal:move(node.mesh.normal,turned)};delete node.pos;delete node.rot
 }
 c.addPart(s,node,v)
 if(tube)c.grids.set(id,moveSkins(tube,new Matrix4().makeRotationFromEuler(new Euler(...(node.rot||[0,0,0]).map(a=>a*Math.PI/180))).setPosition(...node.pos),false))
}
// Rings of a closed tube, for the CAD export.
function tubeGrid(geometry){
 const {radialSegments:n,tubularSegments:rows}=geometry.parameters,at=geometry.attributes.position,skin=[]
 for(let r=0;r<=rows;r++)skin.push(Array.from({length:n},(_,i)=>{const k=r*(n+1)+i;return [at.getX(k),at.getY(k),at.getZ(k)]}))
 // Points of a tube run clockwise around its path.
 const grid=skin.map(ring=>ring.slice().reverse())
 return {skins:[{grid,closed:true}],caps:[{ring:grid[0],reverse:true},{ring:grid.at(-1),reverse:false}]}
}
export const commands=Object.fromEntries(['box','cylinder','sphere','ellipsoid','ring','lathe','extrude','tube','text',...Object.keys(meshMakers)].map(name=>[name,shape]))
