import {Euler,Matrix4,Vector3} from 'three'
import {moveSkins} from '../../cad/grid.js'
import {build,detailLevels,empty} from '../../core.js'
import {centerFor,readPlacement,shiftBounds} from '../placement.js'
import {snap} from '../statement.js'

const sizes={cylinder:2,box:3,sphere:1,ellipsoid:3,extrude:1,tube:1,ring:2}

function shape(s,command){
 const {c}=s,id=c.newId(s),node={id,kind:command}
 let args
 if(command!=='lathe'){
  args=s.lengths(sizes[command])
  if(args.some(x=>x<=0))s.failHead('DIMENSION','Non-positive dimensions on '+id,'All shape dimensions must be positive.',{values:args})
 }
 if(['lathe','extrude','tube'].includes(command)){
  node.points=s.series(()=>s.lengths(command==='tube'?3:2))
  if(command==='tube')node.radius=args[0]
  if(command==='extrude')node.size=[1,1,args[0]]
 }else if(command==='ring'){node.kind='torus';node.size=Array(3).fill(args[0]*2);node.radius=args[1]}
 else if(command==='cylinder')node.size=[args[0]*2,args[1],args[0]*2]
 else if(command==='sphere')node.size=Array(3).fill(args[0]*2)
 else{node.kind=command==='box'?'box':'sphere';node.size=args}
 if(c.density&&c.density!=='standard')node.detail=c.density
 // Exact export and distant versions of a model choose the sampling themselves.
 const forced=c.options.cad?'cad':c.options.far
 if(forced)node.detail=forced
 if(c.materials.has(s.peek())){
  const material=s.take().v
  Object.assign(node,c.materials.get(material));c.paint(id,{material})
 }else s.checkPoison(s.peek()||' ')
 const place=readPlacement(s,(option,t)=>{
  if(option==='detail'){
   const value=s.name()
   if(value==='cad'||value==='far'||!Object.hasOwn(detailLevels,value))s.fail('DETAIL','Unknown detail '+value,'Use low, standard or high.',{},t)
   if(forced)return true
   if(value==='standard')delete node.detail
   else node.detail=value
  }else if(option==='cap'&&command==='tube')node.cap=true
  else if(option==='round'&&(command==='box'||command==='extrude')){
   node.radius=s.length()
   if(node.radius<0||command==='box'&&node.radius>Math.min(...args)/2+1e-10)s.fail('ROUND','Invalid corner radius','Keep the radius between zero and half the shortest box side.',{},t)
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
  if(c.options.cad&&command==='tube'&&node.cap)tube=tubeGrid(object.geometry)
  if(center&&!place.kind)authored=new Vector3(center[0],center[1],command==='extrude'?0:center[2]).applyQuaternion(object.quaternion).toArray()
 }catch(error){s.failHead('GEOMETRY',error.message,'Check dimensions, profile points and transforms.')}
 finally{solo?.dispose()}
 c.count(s,solo.summary.triangles)
 const at=authored||centerFor(place,box)
 node.pos=at.map((x,i)=>snap(x-(authored?0:box.mid[i])+place.offset[i]))
 if(place.kind==='floor'&&place.gap===0&&place.offset[1]===0)node.ground=true
 const v={id,line:s.head.line,kind:command,placement:place.kind||'at',target:place.target?.id,...box}
 if(middle)Object.defineProperty(v,'authored',{value:middle}) // Only the CAD export needs it.
 shiftBounds(v,node.pos)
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
export const commands=Object.fromEntries(['box','cylinder','sphere','ellipsoid','ring','lathe','extrude','tube'].map(name=>[name,shape]))
