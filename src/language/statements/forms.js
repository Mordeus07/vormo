import {build,empty} from '../../core.js'
import {makeLoft,makeSweep,validateSection} from '../../forms.js'
import {topology} from '../../topology.js'
import {Diagnostic} from '../diagnostics.js'

export const topLevel=['profile','section']

function outline(s,command){
 const {c}=s,id=s.declare()
 let z
 if(command==='section'){s.take('at');z=s.length()}
 const points=s.tuple(null,'[',']',()=>s.lengths(2))
 if(points.length<2||points.length>64)s.failHead('FORM','Expected 2 to 64 vertices','Use a short explicit section.')
 if(command==='profile'){
  try{validateSection(points,false)}catch(error){s.failHead('FORM',error.message,'Use a simple counterclockwise polygon.',error.details)}
 }
 s.bind(id)
 c[command==='profile'?'profiles':'sections'].set(id,{id,line:s.head.line,points,...(z===undefined?{}:{z})})
}
function readOptions(s,command){
 const {c}=s,options={open:command==='surface'},seen=new Set()
 let material
 while(s.peek()){
  const t=s.tok(),key=s.name(),sweep=command==='sweep'
  if(seen.has(key))s.fail('FORM','Duplicate option '+key,'Set each option once.',{},t)
  seen.add(key)
  if(key==='steps'){
   options.steps=s.number()
   if(!Number.isInteger(options.steps)||options.steps<1||options.steps>(sweep?256:48)||sweep&&options.steps<2)
    s.fail('FORM','Invalid form steps','Use 2–256 for a sweep or 1–48 per loft section interval.',{},t)
  }else if(key==='mat'){
   material=s.peek();s.find(c.materials,'material')
  }else if(sweep&&key==='up')options.up=s.directions()
  else if(sweep&&key==='twist'){
   options.twist=s.angle()
   if(Math.abs(options.twist)>720)s.fail('FORM','Excessive twist','Use an angle between -720 and 720 degrees.',{},t)
  }else if(sweep&&key==='uncapped')options.caps=false
  else if(!sweep&&key==='smooth')options.smooth=true
  else if(!sweep&&key==='range')options.range=s.lengths(2)
  else if(command==='surface'&&key==='across'){
   options.across=s.number()
   if(!Number.isInteger(options.across)||options.across<1||options.across>12)s.fail('FORM','Invalid across sampling','Use 1–12 samples per cross-section interval.',{},t)
  }else if(command==='surface'&&key==='thickness'){
   options.thickness=s.length()
   if(options.thickness<=0||options.thickness>10000)s.fail('FORM','Invalid shell thickness','Use a positive thickness in metres.',{},t)
  }else s.fail('FORM','Unknown '+command+' option '+key,'Use steps, mat and the options for this form. See spec.',{},t)
 }
 if(options.smooth&&options.steps===undefined)options.steps=10
 return {options,material}
}
function form(s,command){
 const {c}=s,id=c.newId(s)
 let input,path
 if(command==='sweep'){
  input=s.find(c.profiles,'profile')
  s.take('along');path=s.tuple(null,'[',']',()=>s.lengths(3))
 }else input=s.tuple(null,'[',']',()=>s.find(c.sections,'section'))
 const {options,material}=readOptions(s,command)
 let measured
 try{
  const result=command==='sweep'?makeSweep(input.points,path,options):makeLoft(input,options)
  const twoSided=!result.closedVolume
  const node={kind:'mesh',id,mesh:result.mesh,...(c.materials.get(material)||{}),...(twoSided?{doubleSided:true}:{})}
  measured=build({...empty(),nodes:[node]})
  const report=topology(measured.objects.get(id)),{ringCount,verticesPerRing}=result.measurements
  const expected=command==='surface'?2*(ringCount+verticesPerRing-2):2*verticesPerRing
  const consistent=twoSided?report.boundaryEdges===expected&&!report.degenerateTriangles&&!report.nonManifoldEdges&&!report.windingConflicts&&!report.disconnectedVertexFans&&!report.duplicateTriangles:report.watertight
  if(!consistent)s.failHead('FORM_TOPOLOGY','Generated '+command+' has unexpected topology','Check point order, sampling and collapsed faces.',{topology:report})
  c.count(s,report.triangles,'Reduce sampling.')
  const v={id,line:s.head.line,kind:command,...c.boundsOf(measured.box(measured.root)),...result.measurements,
   ...(command==='sweep'?{profile:input.id}:{sections:input.map(a=>a.id)}),boundaries:Object.keys(result.edges)}
  c.addPart(s,node,v)
  c.meshReports.set(id,report);c.formBoundaries.set(id,{edges:result.edges,adjacent:result.adjacent})
  c.paint(id,{material})
 }catch(error){
  if(error instanceof Diagnostic)throw error
  s.failHead('FORM',error.message,'Check the named sections, profile orientation and path.',error.details)
 }finally{measured?.dispose()}
}
export const commands={profile:outline,section:outline,sweep:form,loft:form,surface:form}
