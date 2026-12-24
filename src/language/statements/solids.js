import {build,empty} from '../../core.js'
import {booleanMesh,geometryKernel} from '../../boolean.js'
import {removeNeedles} from '../../cleanup.js'
import {edgeWords,finishNormals,roundEdges} from '../../fillet.js'
import {topology} from '../../topology.js'
import {Diagnostic} from '../diagnostics.js'

// base [cutters] and base[0] [cutters] are both valid. Brackets after the base are an index only if another list follows.
function readBase(s){
 let depth=0,k=1
 if(s.peek(1)==='[')for(;s.peek(k);k++){
  if(s.peek(k)==='[')depth++
  if(s.peek(k)===']'&&--depth===0)break
 }
 return s.ref({index:s.peek(k+1)==='['})
}
function boolean(s,command){
 const {c}=s,id=c.newId(s),base=command==='subtract'?[readBase(s)]:[],operands=base.concat(s.partList())
 if(operands.length<2||operands.length>1000||new Set(operands.map(a=>a.id)).size!==operands.length)
  s.failHead('BOOLEAN','Expected 2 to 1000 distinct operands','Use distinct closed parts and avoid overlapping prefix selectors.')
 if((c.booleanOperands+=operands.length)>10000)s.failHead('LIMIT','Boolean operand budget exceeded','Reduce the number of Boolean features.')
 s.end()
 const [first]=operands
 let assembly
 try{
  assembly=build({...empty(),nodes:operands.map(a=>c.nodes.get(a.id))})
  const result=booleanMesh(command,operands.map(a=>assembly.objects.get(a.id)))
  finishSolid(s,id,result.mesh,first,{operation:command,operands:operands.map(a=>a.id),volumeM3:result.volumeM3,volumeBeforeM3:result.volumeBeforeM3,cuts:result.cuts},operands)
 }catch(error){
  if(error instanceof Diagnostic)throw error
  const details=error.details||{},operand=operands.find(a=>a.id===details.operand)
  s.failHead('BOOLEAN',error.message,'Check operand winding, overlap and cutter depth.',{...details,...(operand?{operandLine:operand.line}:{})})
 }finally{assembly?.dispose()}
}
// Audit a solid from the Manifold kernel and add it as a part that replaces its inputs.
export function finishSolid(s,id,mesh,source,fields,inputs){
 const {c}=s,node={kind:'mesh',id,mesh,...c.finishOf(source.id)}
 const audit=()=>c.withModel([node],model=>({report:topology(model.objects.get(id),{allowInnerShells:true}),bounds:c.boundsOf(model.box(model.root))}))
 let {report,bounds}=audit()
 if(report.degenerateTriangles){
  // Cuts through a corner or along a seam can leave needle triangles. Rebuild the surface without them.
  const scale=Math.hypot(bounds.width,bounds.height,bounds.depth)*(c.options.cad?.05:1),clean=removeNeedles(mesh.position,mesh.index,{shortest:scale*1e-6,thinnest:scale*2e-6})
  node.mesh=finishNormals(clean.position,clean.index)
  ;({report,bounds}=audit())
 }
 if(!report.watertight)s.failHead('BOOLEAN_TOPOLOGY','The generated triangles failed the watertight check','Move near-coincident surfaces apart or simplify the operands.',{topology:report})
 c.count(s,report.triangles,'Reduce tessellation or Boolean steps.')
 c.addPart(s,node,{id,line:s.head.line,kind:'boolean',...(source.folds?{folds:true}:{}),...fields,...bounds})
 c.meshReports.set(id,report)
 for(const input of inputs)c.consumed.add(input.id)
 c.paint(id,{source:source.id})
}
// fillet out part radius 3mm edges top convex near (x,y,z) radius 2cm
function rounding(s,command){
 const {c}=s,id=c.newId(s),input=s.ref(),chamfer=command==='chamfer'
 s.take(chamfer?'size':'radius')
 const amount=s.length(),words=[]
 let near=null,segments=6
 if(amount<=0)s.failHead('FILLET','The '+(chamfer?'size':'radius')+' must be positive','Use a distance such as 2mm.')
 while(s.peek()){
  const t=s.tok(),word=s.name()
  if(word==='edges'){
   while(edgeWords.includes(s.peek()))words.push(s.name())
   if(!words.length&&s.peek()!=='near')s.fail('FILLET','Expected edges to select','Use '+edgeWords.join(', ')+' or near (x,y,z) radius r.',c.suggest(s.peek(),edgeWords))
  }else if(word==='near'){
   const center=s.lengths(3)
   s.take('radius');near={center,radius:s.length()}
  }else if(word==='steps'&&!chamfer){
   segments=s.number()
   if(!Number.isInteger(segments)||segments<2||segments>24)s.fail('FILLET','Invalid fillet steps','Use 2 to 24 steps per quarter turn.',{},t)
  }else s.fail('FILLET','Unknown option '+word,'Use edges, near'+(chamfer?'':' or steps')+'.',{},t)
 }
 if(!words.length)words.push('all')
 try{
  const mesh=c.withModel([c.nodes.get(input.id)],model=>{
   const {geometry,matrixWorld}=model.objects.get(input.id),moved=geometry.clone().applyMatrix4(matrixWorld),count=moved.attributes.position.count
   const result={position:Array.from(moved.attributes.position.array),index:moved.index?Array.from(moved.index.array):Array.from({length:count},(_,i)=>i)}
   moved.dispose()
   return result
  })
  if(!c.report(input).watertight)s.failHead('FILLET','Edge rounding needs a closed solid','Run check watertight on the input.',{parts:[input.id]})
  // Exact surfaces need a fine arc to be recognized.
  if(c.options.cad&&!chamfer)segments=Math.max(segments,12)
  const {mesh:rounded,surfaces,...details}=roundEdges(geometryKernel(),mesh,{words,near,amount,chamfer,segments,fine:Boolean(c.options.cad)})
  finishSolid(s,id,rounded,input,{operation:command,input:input.id,[chamfer?'sizeM':'radiusM']:amount,...details},[input])
  c.exact.set(id,surfaces)
 }catch(error){
  if(error instanceof Diagnostic||!error.details)throw error
  s.failHead('FILLET',error.message,'Use a smaller value, or select fewer edges with words such as top, vertical, convex or near.',{parts:[input.id],...error.details})
 }
}
export const commands={subtract:boolean,union:boolean,intersect:boolean,fillet:rounding,chamfer:rounding}
