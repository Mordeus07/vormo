import {build,empty} from '../../core.js'
import {booleanMesh} from '../../boolean.js'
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
 if(operands.length<2||operands.length>96||new Set(operands.map(a=>a.id)).size!==operands.length)
  s.failHead('BOOLEAN','Expected 2 to 96 distinct operands','Use distinct closed parts and avoid overlapping prefix selectors.')
 if((c.booleanOperands+=operands.length)>512)s.failHead('LIMIT','Boolean operand budget exceeded','Reduce the number of Boolean features.')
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
 const {report,bounds}=c.withModel([node],model=>({report:topology(model.objects.get(id),{allowInnerShells:true}),bounds:c.boundsOf(model.box(model.root))}))
 if(!report.watertight)s.failHead('BOOLEAN_TOPOLOGY','The generated triangles failed the watertight check','Move near-coincident surfaces apart or simplify the operands.',{topology:report})
 c.count(s,report.triangles,'Reduce tessellation or Boolean steps.')
 c.addPart(s,node,{id,line:s.head.line,kind:'boolean',...fields,...bounds})
 c.meshReports.set(id,report)
 for(const input of inputs)c.consumed.add(input.id)
 c.paint(id,{source:source.id})
}
export const commands={subtract:boolean,union:boolean,intersect:boolean}
