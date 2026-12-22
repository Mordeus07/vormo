import {netSurface} from './grid.js'
import {hermite} from './hermite.js'
import {add,cross,dot,size,sub,unit} from './surfaces.js'

// Write solids as an ISO 10303-21 file (STEP AP214) in millimetres with Z up.
const number=x=>{
 const v=Math.abs(x)<1e-12?0:x,text=String(Number(v.toPrecision(15)))
 return /[.]/.test(text)?text.replace('e','E'):text.includes('e')?text.replace('e','.E'):text+'.'
}
const string=text=>"'"+text.replace(/[^\x20-\x7e]/g,c=>'\\X2\\'+c.charCodeAt(0).toString(16).toUpperCase().padStart(4,'0')+'\\X0\\').replaceAll("'","''")+"'"
const upright=([x,y,z])=>[x,-z,y]
const linear=[1,3,5]

export function writeStep(name,bodies,{version='',time=new Date()}={}){
 const lines=[],put=text=>{lines.push('#'+(lines.length+1)+'='+text+';');return '#'+lines.length},ref=list=>'('+list.join(',')+')'
 const point=p=>put("CARTESIAN_POINT('',"+ref(upright(p).map(x=>number(x*1000)))+')'),direction=v=>put("DIRECTION('',"+ref(upright(unit(v)).map(number))+')')
 const axes=(o,z,x)=>put("AXIS2_PLACEMENT_3D('',"+[point(o),direction(z),direction(x)].join(',')+')')
 const sideOf=z=>unit(cross(Math.abs(z[1])<.9?[0,1,0]:[1,0,0],z))
 const surface=s=>{
  if(s.kind==='grid')return spline(netSurface(s))
  const x=s.x||sideOf(s.z)
  if(s.kind==='plane')return put("PLANE('',"+axes(s.o,s.z,x)+')')
  if(s.kind==='cylinder')return put("CYLINDRICAL_SURFACE('',"+axes(s.o,s.z,x)+','+number(s.r*1000)+')')
  if(s.kind==='sphere')return put("SPHERICAL_SURFACE('',"+axes(s.o,s.z,x)+','+number(s.r*1000)+')')
  if(s.kind==='torus')return put("TOROIDAL_SURFACE('',"+axes(s.o,s.z,x)+','+number(s.major*1000)+','+number(s.r*1000)+')')
  if(s.kind==='cone'){
   // The axis has to point to the wider end, and the radius there may not be negative.
   const z=s.slope>0?s.z:s.z.map(v=>-v),slope=Math.abs(s.slope),shift=s.r<=0?-s.r/slope+1e-4:0
   return put("CONICAL_SURFACE('',"+axes(add(s.o,z,shift),z,x)+','+number((s.r+slope*shift)*1000)+','+number(Math.atan(slope))+')')
  }

 }
 const knots=(count,step)=>{const list=[4];for(let i=1;i<count;i++)list.push(step);return [...list,4]}
 function spline({grid,knotsU,knotsV}){
  return put("B_SPLINE_SURFACE_WITH_KNOTS('',3,3,"+ref(grid.map(row=>ref(row.map(point))))+',.UNSPECIFIED.,.F.,.F.,.F.,'+ref(knots(knotsU.length-1,2))+','+ref(knots(knotsV.length-1,2))+','+ref(knotsU.map(number))+','+ref(knotsV.map(number))+',.UNSPECIFIED.)')
 }
 const curve=(shape,closed)=>{
  if(shape.kind==='line')return put("LINE('',"+point(shape.a)+','+put("VECTOR('',"+direction(shape.d)+',1.)')+')')
  if(shape.kind==='circle')return put("CIRCLE('',"+axes(shape.center,shape.z,shape.x)+','+number(shape.radius*1000)+')')
  const {control,knots:at}=hermite(shape.points,closed,shape.at)
  return put("B_SPLINE_CURVE_WITH_KNOTS('',3,"+ref(control.map(point))+',.UNSPECIFIED.,'+(closed?'.T.':'.F.')+',.F.,'+ref(knots(at.length-1,2))+','+ref(at.map(number))+',.UNSPECIFIED.)')
 }
 const context=(()=>{
  const mm=put('(LENGTH_UNIT()NAMED_UNIT(*)SI_UNIT(.MILLI.,.METRE.))'),radian=put('(NAMED_UNIT(*)PLANE_ANGLE_UNIT()SI_UNIT($,.RADIAN.))'),solid=put('(NAMED_UNIT(*)SI_UNIT($,.STERADIAN.)SOLID_ANGLE_UNIT())')
  const accuracy=put('UNCERTAINTY_MEASURE_WITH_UNIT(LENGTH_MEASURE('+number(Math.max(1e-5,...bodies.map(b=>b.brep.scale*2e-3)))+'),'+mm+",'distance_accuracy_value','')")
  return put("(GEOMETRIC_REPRESENTATION_CONTEXT(3)GLOBAL_UNCERTAINTY_ASSIGNED_CONTEXT(("+accuracy+'))GLOBAL_UNIT_ASSIGNED_CONTEXT(('+[mm,radian,solid].join(',')+"))REPRESENTATION_CONTEXT('Context','3D'))")
 })()
 const solids=[],styles=[]
 for(const {id,brep,color} of bodies){
  const vertices=new Map(),vertex=v=>{if(!vertices.has(v))vertices.set(v,put("VERTEX_POINT('',"+point(brep.vertices[v])+')'));return vertices.get(v)}
  const edges=brep.curves.map(({path,shape,closed})=>put("EDGE_CURVE('',"+vertex(path[0])+','+vertex(path.at(-1))+','+curve(shape,closed)+',.T.)'))
  const faces=brep.surfaceOf.map((s,group)=>{
   const loops=brep.loops[group].map(loop=>put("EDGE_LOOP('',"+ref(loop.map(({curve,forward})=>put("ORIENTED_EDGE('',*,*,"+edges[curve]+','+(forward?'.T.':'.F.')+')')))+')'))
   const bounds=loops.length?loops.map((loop,i)=>put((i===outer(brep,group)?'FACE_OUTER_BOUND':'FACE_BOUND')+"('',"+loop+',.T.)')):[]
   return put("ADVANCED_FACE('',"+ref(bounds)+','+surface(brep.surfaces[s])+','+(brep.sameSense[group]?'.T.':'.F.')+')')
  })
  const shell=({faces:list})=>put("CLOSED_SHELL('',"+ref(list.map(group=>faces[group]))+')')
  const outside=brep.shells.filter(s=>s.volume>0),hollow=brep.shells.filter(s=>s.volume<=0)
  outside.forEach((body,i)=>{
   const holes=hollow.filter(s=>outside.length===1||brep.contains(body,brep.vertices[s.sample.v[0]])),label=string(outside.length>1?id+' '+(i+1):id)
   const item=holes.length?put('BREP_WITH_VOIDS('+label+','+shell(body)+','+ref(holes.map(s=>put("ORIENTED_CLOSED_SHELL('',*,"+shell(s)+',.T.)')))+')'):put('MANIFOLD_SOLID_BREP('+label+','+shell(body)+')')
   solids.push(item)
   if(color){
    const paint=put("COLOUR_RGB('',"+linear.map(k=>number(parseInt(color.slice(k,k+2),16)/255)).join(',')+')')
    const style=put('PRESENTATION_STYLE_ASSIGNMENT(('+put("SURFACE_STYLE_USAGE(.BOTH.,"+put("SURFACE_SIDE_STYLE('',("+put('SURFACE_STYLE_FILL_AREA('+put("FILL_AREA_STYLE('',("+put("FILL_AREA_STYLE_COLOUR('',"+paint+')')+'))')+')')+'))')+')')+'))')
    styles.push(put("STYLED_ITEM('color',("+style+'),'+item+')'))
   }
  })
 }
 const shape=put('ADVANCED_BREP_SHAPE_REPRESENTATION('+string(name)+','+ref([put("AXIS2_PLACEMENT_3D('',"+[put("CARTESIAN_POINT('',(0.,0.,0.))"),put("DIRECTION('',(0.,0.,1.))"),put("DIRECTION('',(1.,0.,0.))")].join(',')+')'),...solids])+','+context+')')
 const application=put("APPLICATION_CONTEXT('automotive design')")
 put("APPLICATION_PROTOCOL_DEFINITION('international standard','automotive_design',2000,"+application+')')
 const product=put('PRODUCT('+string(name)+','+string(name)+",'',("+put("PRODUCT_CONTEXT('',"+application+",'mechanical')")+'))')
 put("PRODUCT_RELATED_PRODUCT_CATEGORY('part',$,("+product+'))')
 const definition=put("PRODUCT_DEFINITION('design','',"+put("PRODUCT_DEFINITION_FORMATION('','',"+product+')')+','+put("PRODUCT_DEFINITION_CONTEXT('part definition',"+application+",'design')")+')')
 put('SHAPE_DEFINITION_REPRESENTATION('+put("PRODUCT_DEFINITION_SHAPE('','',"+definition+')')+','+shape+')')
 if(styles.length)put("MECHANICAL_DESIGN_GEOMETRIC_PRESENTATION_REPRESENTATION('',"+ref(styles)+','+context+')')
 const stamp=time.toISOString().slice(0,19)
 return ['ISO-10303-21;','HEADER;',"FILE_DESCRIPTION(('Vormo model'),'2;1');",'FILE_NAME('+string(name+'.step')+",'"+stamp+"',(''),(''),'Vormo "+version+"','Vormo','');","FILE_SCHEMA(('AUTOMOTIVE_DESIGN { 1 0 10303 214 1 1 1 1 }'));",'ENDSEC;','DATA;',...lines,'ENDSEC;','END-ISO-10303-21;',''].join('\n')
}
// The loop with the longest outline is the outer one.
function outer(brep,group){
 let best=0,longest=-1
 brep.loops[group].forEach((loop,i)=>{
  const length=loop.reduce((sum,{curve})=>{const {path}=brep.curves[curve];return sum+path.slice(1).reduce((s,v,k)=>s+size(sub(brep.vertices[v],brep.vertices[path[k]])),0)},0)
  if(length>longest){longest=length;best=i}
 })
 return best
}
