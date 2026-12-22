import {brush,renderMesh,requireMesh,ringCage,splitEdge,subdivide,topologySummary} from '../../sculpt.js'
import {projectCage} from '../../retopo.js'
import {build,empty} from '../../core.js'
import {topology} from '../../topology.js'
import {geometryKernel} from '../../boolean.js'
import {BlobError,makeBlob} from '../../blob.js'
import {Diagnostic,Skipped} from '../diagnostics.js'

export const topLevel=['region','brushes']
const brushCommands=['vertex','move','inflate','smooth']

// Shared by sculpt blocks and corrective shapes.
export function brushRow(s,command){
 const region=s.find(s.c.regions,'sculpt region','Declare a region before this sculpt.')
 if(command!=='smooth'){
  s.take('by')
  return {region,value:command==='move'?s.lengths(3):s.length(),iterations:1}
 }
 s.take('strength')
 const value=s.number(),iterations=s.eat('steps')?s.number():1
 if(value<0||value>1||!Number.isInteger(iterations)||iterations<1||iterations>12)
  s.failHead('SCULPT','Invalid smoothing strength or step count','Use strength 0 to 1 and 1 to 12 steps.')
 return {region,value,iterations}
}
function region(s){
 const id=s.declare()
 s.take('at');const center=s.lengths(3)
 s.take('radius');const radius=s.lengths(3)
 if(radius.some(r=>r<=0))s.failHead('SCULPT','Region radii must be positive','Use an ellipsoid radius on each axis.')
 const mirror=s.eat('mirror')
 if(mirror)s.take('x')
 s.bind(id)
 s.c.regions.set(id,{id,center,radius,mirror})
}
function brushes(s){
 const id=s.declare(),{body}=s.row
 if(!body.length||body.length>96||body.some(edit=>![...brushCommands,'repeat','if','let'].includes(edit.tokens[0]?.v)))
  s.failHead('SCULPT','A brush group needs 1 to 96 sculpt edits','Use vertex, move, inflate or smooth rows.')
 s.bind(id)
 s.c.brushsets.set(id,body)
}
function readMaterial(s){
 if(!s.eat('mat'))return undefined
 const name=s.peek()
 s.find(s.c.materials,'material')
 return name
}
function readCage(s){
 const source=s.ref()
 if(!s.c.editable.has(source.id))s.failHead('SCULPT','Part '+source.id+' has no editable cage','Choose a cage, explicit mesh, blob or sculpt result.',{partLine:source.line})
 return source
}
const makers={
 cage(s){
  s.take('rings')
  const count=s.number(),rings=s.tuple(null,'[',']',()=>s.lengths(4)),material=readMaterial(s)
  s.end()
  return {mesh:ringCage(count,rings),material,metadata:{rings:rings.length,samplesPerRing:count}}
 },
 mesh(s){
  const material=readMaterial(s)
  s.end()
  const {mesh}=s.c.edit(s,{mode:'mesh',mesh:{vertices:[],faces:[]}})
  return {mesh,material,metadata:{}}
 },
 subdivide(s){
  const input=readCage(s)
  s.take('steps')
  const steps=s.number()
  s.end()
  requireMesh(Number.isInteger(steps)&&steps>=1&&steps<=4,'Subdivision requires 1 to 4 steps')
  let mesh=s.c.editable.get(input.id)
  for(let i=0;i<steps;i++)mesh=subdivide(mesh)
  return {mesh,input,metadata:{steps}}
 },
 sculpt(s){
  const input=readCage(s),set=s.eat('using')?s.find(s.c.brushsets,'brush group'):null,rows=set||s.row.body
  s.end()
  requireMesh(rows?.length>0&&rows.length<=96&&!(set&&s.row.body),'Use a known brush group or 1 to 96 edits in a sculpt block')
  const editing=s.c.edit(s,{mode:'sculpt',mesh:structuredClone(s.c.editable.get(input.id)),edits:[]},rows)
  return {mesh:editing.mesh,input,metadata:{edits:editing.edits}}
 },
 split(s){
  const input=readCage(s)
  s.take('edge')
  const [a,b]=s.numbers(2)
  s.end()
  const {inserted,...mesh}=splitEdge(s.c.editable.get(input.id),a,b)
  return {mesh,input,metadata:{insertedVertex:inserted}}
 },
 blob(s){
  let blend,detail,material
  while(s.peek()){
   const t=s.tok(),word=s.name()
   if(word==='blend')blend=s.length()
   else if(word==='detail')detail=s.length()
   else if(word==='mat'){material=s.peek();s.find(s.c.materials,'material')}
   else s.fail('BLOB','Unknown blob option '+word,'Use blend, detail and mat.',{},t)
  }
  if(blend!==undefined&&blend<0||detail!==undefined&&detail<=0)s.failHead('BLOB','Blend and detail must be positive','Use distances such as blend 2cm detail 5mm.')
  const {pieces}=s.c.edit(s,{mode:'blob',pieces:[]})
  if(!pieces.length||pieces.length>256)s.failHead('BLOB','A blob needs 1 to 256 pieces','Add ball and limb rows.')
  const smallest=Math.min(...pieces.flatMap(piece=>piece.radius)),{metadata,...mesh}=makeBlob(geometryKernel(),pieces,{blend:blend??smallest/2,detail})
  return {mesh,material,metadata}
 },
 retopo(s){
  const input=readCage(s)
  s.take('guide')
  const guide=readCage(s)
  requireMesh(input.id!==guide.id,'Source sculpt and retopology guide must be distinct')
  s.take('budget')
  const limit=s.number(),maxMove=s.eat('maxmove')?s.length():undefined
  requireMesh(maxMove===undefined||maxMove>=0,'Maximum guide projection distance cannot be negative')
  s.end()
  const result=projectCage(s.c.editable.get(input.id),s.c.editable.get(guide.id),limit,maxMove)
  return {mesh:result.mesh,input,guide,metadata:{guide:guide.id,...result.measurements}}
 }
}
function editableMesh(s,command){
 const id=s.c.newId(s)
 try{addEditable(s,id,makers[command](s),command)}
 catch(error){
  if(error instanceof Diagnostic||error instanceof Skipped)throw error
  if(error instanceof BlobError)s.failHead('BLOB',error.message,'Adjust blend, detail or the pieces.',error.details)
  if(!error.details)throw error
  s.failHead('SCULPT',error.message,'Inspect the input topology, region or guide.',error.details)
 }
}
// Audit an editable cage and add it as a part. An input cage is replaced and passes on its finish.
export function addEditable(s,id,{mesh,input,guide,material,metadata},command){
 const {c}=s,stats=topologySummary(mesh)
 const node={kind:'mesh',id,mesh:renderMesh(mesh),...(input?c.finishOf(input.id):c.materials.get(material)||{})}
 const measured=build({...empty(),nodes:[node]})
 try{
  const report=topology(measured.objects.get(id))
  if(!report.watertight)s.failHead('SCULPT_TOPOLOGY','Generated triangles failed the watertight audit','Inspect folded faces, winding and the selected edit.',{topology:report})
  c.count(s,report.triangles,'Use a lower sculpt or guide density.')
  c.addPart(s,node,{id,line:s.head.line,kind:command,...c.boundsOf(measured.box(measured.root)),...stats,...(input?{input:input.id}:{}),...metadata})
  c.meshReports.set(id,report);c.editable.set(id,{vertices:mesh.vertices,faces:mesh.faces})
  for(const used of [input,guide])if(used)c.consumed.add(used.id)
  c.paint(id,input?{source:input.id}:{material})
 }finally{measured.dispose()}
}
function meshRow(s,command,editing){
 if(command==='vertex')editing.mesh.vertices.push(s.lengths(3))
 else if(command==='face')editing.mesh.faces.push(s.tuple(null,'[',']',()=>s.number()))
 else s.failHead('SCULPT','Expected vertex or face in an explicit mesh','Use one vertex or face per line.')
}
function sculptRow(s,command,editing){
 if(command==='vertex'){
  const i=s.number()
  s.take('at')
  if(!Number.isInteger(i)||!editing.mesh.vertices[i])s.failHead('SCULPT','Unknown vertex ID','Inspect the input topology before moving a vertex.',{vertex:i})
  editing.mesh.vertices[i]=s.lengths(3)
  editing.edits.push({line:s.head.line,operation:'vertex',vertex:i});return
 }
 if(!brushCommands.includes(command))s.failHead('SCULPT','Unknown sculpt edit '+command,'Use vertex, move, inflate or smooth.')
 const {region,value,iterations}=brushRow(s,command)
 try{
  const result=brush(editing.mesh,region,command,value,iterations)
  editing.mesh=result.mesh
  editing.edits.push({line:s.head.line,operation:command,region:region.id,editedVertices:result.editedVertices})
 }catch(error){s.failHead('SCULPT',error.message,'Adjust the region or the source cage.',error.details)}
}
// ball (x,y,z) radius r, limb (from) (to) radius r to r2, each optionally carve and mirror x|y|z
function blobRow(s,command,editing){
 const carve=command==='carve',kind=carve?s.name():command,piece={kind,carve}
 if(kind==='ball'){
  piece.center=s.lengths(3)
  s.take('radius')
  piece.radius=s.peek()==='('&&s.tokens.slice(s.j).some((t,i,rest)=>t.v===','&&rest.slice(0,i).filter(x=>x.v==='(').length-rest.slice(0,i).filter(x=>x.v===')').length===1)?s.lengths(3):Array(3).fill(s.length())
 }else if(kind==='limb'){
  piece.from=s.lengths(3);piece.to=s.lengths(3)
  s.take('radius')
  const first=s.length()
  piece.radius=[first,s.eat('to')?s.length():first]
  const length=Math.hypot(...piece.to.map((x,k)=>x-piece.from[k]))
  if(length<=Math.abs(piece.radius[0]-piece.radius[1])+1e-9)s.failHead('BLOB','The limb is shorter than the change of its radius','Use a ball, or move the ends apart.')
 }else s.failHead('BLOB','Unknown blob piece '+kind,'Use ball, limb, carve ball or carve limb.',s.c.suggest(kind,['ball','limb','carve']))
 if(piece.radius.some(r=>r<=0))s.failHead('BLOB','Radii must be positive','Use a distance such as 2cm.')
 if(s.eat('blend'))piece.blend=s.length()
 editing.pieces.push(piece)
 if(s.eat('mirror')){
  const axis=['x','y','z'].indexOf(s.name())
  if(axis<0)s.failHead('BLOB','Unknown mirror axis','Use mirror x, mirror y or mirror z.')
  const flip=p=>p&&p.map((x,k)=>k===axis?-x:x)
  editing.pieces.push({...piece,...(kind==='ball'?{center:flip(piece.center)}:{from:flip(piece.from),to:flip(piece.to)})})
 }
}
export const rows={mesh:meshRow,sculpt:sculptRow,blob:blobRow}
export const commands={region,brushes,...Object.fromEntries(Object.keys(makers).map(name=>[name,editableMesh]))}
