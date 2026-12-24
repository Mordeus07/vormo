import {build,empty} from '../../core.js'
import {makeCurve,makeLoft,makePatch,makeSweep,maxOutline,validateSection} from '../../forms.js'
import {topology} from '../../topology.js'
import {Diagnostic} from '../diagnostics.js'

const corner=6
// rect (w,h) round r and ellipse (w,h) give outlines with a fixed number of points, so that they loft together.
function readOutline(s){
 const word=s.peek()
 if(word!=='rect'&&word!=='ellipse')return s.series(()=>s.lengths(2),maxOutline)
 s.name()
 const [w,h]=s.lengths(2)
 let round=0,center=[0,0]
 while(['round','center'].includes(s.peek())){
  if(s.name()==='round')round=s.length()
  else center=s.lengths(2)
 }
 if(w<=0||h<=0||round<0||round>Math.min(w,h)/2+1e-12||word==='ellipse'&&round)s.failHead('FORM','Invalid '+word,'Use positive sizes and a corner radius up to half the shorter side.')
 if(word==='rect'&&!round)return [[-w/2,-h/2],[w/2,-h/2],[w/2,h/2],[-w/2,h/2]].map(p=>p.map((x,k)=>x+center[k]))
 const points=[],rx=word==='ellipse'?w/2:Math.min(round,w/2-w*1e-4),ry=word==='ellipse'?h/2:Math.min(round,h/2-h*1e-4)
 for(const [k,sx,sy] of [[0,1,1],[1,-1,1],[2,-1,-1],[3,1,-1]])for(let i=0;i<corner;i++){
  const angle=(k+(i+(word==='ellipse'?.5:0))/(word==='ellipse'?corner:corner-1))*Math.PI/2
  points.push([center[0]+sx*(w/2-rx)+rx*Math.cos(angle),center[1]+sy*(h/2-ry)+ry*Math.sin(angle)])
 }
 return Object.assign(points,{round:word==='ellipse'})
}
function outline(s,command){
 const {c}=s,id=s.scope.prefix+s.declare()+s.scope.suffix,kind=command==='profile'?'profiles':'sections'
 let z
 if(command==='section'){s.take('at');z=s.length()}
 const points=readOutline(s)
 if(points.length<2)s.failHead('FORM','Expected at least 2 vertices','List the points of the outline, or use rect or ellipse.')
 if(command==='profile'){
  try{validateSection(points,false)}catch(error){s.failHead('FORM',error.message,'Use a simple counterclockwise polygon.',error.details)}
 }
 if(c[kind].has(id)||c.ids.has(id))s.failHead('DUPLICATE','Duplicate name '+id,'Give each outline its own name.')
 s.bind(s.declared)
 c[kind].set(id,{id,line:s.head.line,points,round:Boolean(points.round),...(z===undefined?{}:{z})})
}
// curve sill [(x,y,z),...] or curve frame straight [...]
function curve(s){
 const {c}=s,id=s.scope.prefix+s.declare()+s.scope.suffix,straight=s.eat('straight'),points=s.series(()=>s.lengths(3),maxOutline)
 let made
 try{made=makeCurve(points,straight,{})}catch(error){s.failHead('FORM',error.message,'List distinct points in order.',error.details)}
 if(c.curves.has(id)||c.ids.has(id))s.failHead('DUPLICATE','Duplicate name '+id,'Give each curve its own name.')
 s.bind(s.declared)
 c.curves.set(id,{id,line:s.head.line,...made})
}
// scale .4 | scale (1,.4) | scale [1,1.2,.3]
function readScale(s){
 const one=()=>{const pair=s.peek()==='('?s.numbers(2):Array(2).fill(s.number());if(pair.some(x=>x<.001||x>1000))s.fail('RANGE','Scale factors must be between .001 and 1000','Use a small factor such as .01 for a point.');return pair}
 if(s.peek()!=='[')return [[1,1],one()]
 const list=s.series(one,64)
 if(!list.length)s.fail('FORM','The scale list is empty','Write scale [1,.5].')
 return list
}
function readOptions(s,command){
 const {c}=s,options={open:command==='surface'},seen=new Set()
 let material
 while(s.peek()){
  const t=s.tok(),key=s.name(),sweep=command==='sweep',patch=command==='patch',skin=patch||command==='surface'
  if(seen.has(key))s.fail('FORM','Duplicate option '+key,'Set each option once.',{},t)
  seen.add(key)
  if(key==='steps'&&patch){
   options.steps=s.peek()==='('?s.numbers(2):Array(2).fill(s.number())
   if(options.steps.some(n=>!Number.isInteger(n)||n<1||n>1000))s.fail('FORM','Invalid form steps','Use 1 to 1000, or a pair such as steps (24,16).',{},t)
  }else if(key==='steps'){
   options.steps=s.number()
   if(!Number.isInteger(options.steps)||options.steps<1||options.steps>(sweep?4000:400)||sweep&&options.steps<2)
    s.fail('FORM','Invalid form steps','Use 2–4000 for a sweep or 1–400 per loft section interval.',{},t)
  }else if(key==='mat'){
   material=s.peek();s.find(c.materials,'material')
  }else if(sweep&&key==='up')options.up=s.directions()
  else if(sweep&&key==='twist'){
   options.twist=s.angle()
   if(Math.abs(options.twist)>72000)s.fail('FORM','Excessive twist','Use an angle between -72000 and 72000 degrees.',{},t)
  }else if(sweep&&key==='uncapped')options.caps=false
  else if(sweep&&(key==='closed'||key==='straight'))options[key]=true
  else if(sweep&&key==='scale')options.scale=readScale(s)
  else if(patch&&key==='bulge')options.bulge=s.length()
  else if(skin&&key==='flip')options.flip=true
  else if(!sweep&&!patch&&key==='smooth')options.smooth=true
  else if(!sweep&&!patch&&key==='range')options.range=s.lengths(2)
  else if(command==='surface'&&key==='across'){
   options.across=s.number()
   if(!Number.isInteger(options.across)||options.across<1||options.across>12)s.fail('FORM','Invalid across sampling','Use 1–12 samples per cross-section interval.',{},t)
  }else if(skin&&key==='thickness'){
   options.thickness=s.length()
   if(s.eat('along')){s.take('normal');options.normal=true}
   if(options.thickness<=0||options.thickness>10000)s.fail('FORM','Invalid shell thickness','Use a positive thickness in metres.',{},t)
  }else if(c.materials.has(key))material=key
  else s.fail('FORM','Unknown '+command+' option '+key,'Use steps, mat and the options for this form. See spec.',{},t)
 }
 if(options.smooth&&options.steps===undefined)options.steps=10
 if(command==='surface'&&options.flip&&options.thickness&&!options.normal)s.failHead('FORM','flip needs a thickness along the normal','Write thickness 2mm along normal flip.')
 if(options.straight&&options.steps)s.failHead('FORM','A straight sweep has one ring per corner','Remove steps.')
 return {options,material}
}
function form(s,command){
 const {c}=s,id=c.newId(s)
 let input,path
 if(command==='sweep'){
  input=s.findLocal(c.profiles,'profile')[0]
  s.take('along')
  if(s.peek()==='[')path={points:s.series(()=>s.lengths(3),maxOutline)}
  else path=s.findLocal(c.curves,'curve')[0]
 }else if(command==='patch')input=s.tuple(null,'[',']',()=>s.findLocal(c.curves,'curve',true)).flat()
 else input=s.tuple(null,'[',']',()=>s.findLocal(c.sections,'section',true)).flat()
 const {options,material}=readOptions(s,command)
 let measured
 try{
  const result=command==='sweep'?makeSweep(input.points,path.points,{...options,round:input.round,straight:options.straight||path.straight}):command==='patch'?makePatch(input,options):makeLoft(input,options)
  const twoSided=!result.closedVolume
  const {source,...mesh}=result.mesh,node={kind:'mesh',id,mesh,...(c.materials.get(material)||{}),...(twoSided?{doubleSided:true}:{})}
  measured=build({...empty(),nodes:[node]})
  const report=topology(measured.objects.get(id)),{ringCount,verticesPerRing}=result.measurements
  const expected=command==='surface'||command==='patch'?2*(ringCount+verticesPerRing-2):2*verticesPerRing
  const consistent=twoSided?report.boundaryEdges===expected&&!report.degenerateTriangles&&!report.nonManifoldEdges&&!report.windingConflicts&&!report.disconnectedVertexFans&&!report.duplicateTriangles:report.watertight
  if(!consistent)s.failHead('FORM_TOPOLOGY','Generated '+command+' has unexpected topology','Check point order, sampling and collapsed faces.',{topology:report})
  c.count(s,report.triangles,'Reduce sampling.')
  const v={id,line:s.head.line,kind:command,...c.boundsOf(measured.box(measured.root)),...result.measurements,
   ...(command==='sweep'?{profile:input.id}:{[command==='patch'?'curves':'sections']:input.map(a=>a.id)}),boundaries:Object.keys(result.edges)}
  c.addPart(s,node,v)
  if(result.closedVolume)c.grids.set(id,result.mesh.source)
  c.meshReports.set(id,report);c.formBoundaries.set(id,{edges:result.edges,adjacent:result.adjacent})
  c.paint(id,{material})
 }catch(error){
  if(error instanceof Diagnostic)throw error
  s.failHead('FORM',error.message,command==='patch'?'List four curves in order around the panel, or two opposite curves.':'Check the named sections, profile orientation and path.',error.details)
 }finally{measured?.dispose()}
}
export const commands={profile:outline,section:outline,curve,sweep:form,loft:form,surface:form,patch:form}
