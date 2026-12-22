import {looks,finishes,rig,lookSpec} from './looks.js'
import {textureKey} from './surface.js'
import {topology} from './topology.js'
import {booleanMesh} from './boolean.js'
import {makeLoft,makeSweep,compareSeams,validateSection} from './forms.js'
import {auditIntersections} from './intersections.js'
import {meshProbe} from './probes.js'
import {jointProperty,jointValueAt,makeRig,makeClip,makeSkin,measureReach} from './rig.js'
import {easings} from './easing.js'
import {auditClearance,makeClearanceBudget} from './clearance.js'
import {BufferGeometry,Float32BufferAttribute} from 'three'
import {makeCorrective,maxCorrectives,measureSkin} from './corrective.js'
import {brush,renderMesh,ringCage,splitEdge,subdivide,topologySummary,requireMesh} from './sculpt.js'
import {projectCage,deviation,silhouette} from './retopo.js'
import {build,empty,detailLevels} from './core.js'

export const reference = `N3 v0.12. Each line is one statement. // comment. Coordinates are right-handed XYZ with Y up, Z front. Lengths in m by default, or use mm, cm, m. Angles and sin/cos use degrees. Numbers are untyped. Earlier names are visible to later lines.
model "Name"
param length = 80cm
let half = length / 2
mat shell #ff8031 metal 0.3 rough 0.4 glow 0
box base (length, 4cm, 30cm) shell round 1cm floor
cylinder stem (4cm, half) shell on base
check touch stem base
assert stem.bottom == base.top
Shapes: box (X,Y,Z), sphere (radius) or ellipsoid (X,Y,Z), cylinder (radius,height) axis Y, ring (majorRadius,tubeRadius) plane XY, lathe [(radius,y),...] axis Y, extrude (depth) [(x,y),...], tube (radius) [(x,y,z),...]. Shape, ID, dimensions and optional material, then optional clauses. Placement: floor, at (x,y,z), on|under|left|right|front|behind|center TARGET. Face placements center the other two axes. gap distance adds separation along placement direction. offset (dx,dy,dz) is then applied in world axes. turn (x,y,z) rotates XYZ degrees before measurement. round r on boxes/extrusions. With no placement the center is at origin. Tube points are local and their bounds are centered by placement.
Properties: id.x/y/z for center, width/height/depth, left/right/bottom/top/back/front. Arithmetic + - * / %, pi, sqrt, abs, sin, cos, min, max, floor, ceil. repeat i in count { opens a block, i starts at 0. Close with } on its own line. def name(a,b) { defines a reusable block. Call with use prefix = name(expr,expr). Repeated IDs end in _0, _1 etc. Call IDs start with prefix_. check touch A B, check clear A B, check inside A B, check ground A use measured world axis-aligned bounds with 0.01 mm tolerance. assert a == b, !=, <, <=, >, >=. Use one command per line. No eval, imports or host code.
Mesh: detail low|standard|high sets model defaults before shapes. A shape can override with detail low|standard|high. bevel is an alias for round on box and extrude. cap closes both ends of a tube. budget triangles N sets a triangle ceiling. check watertight ID measures welded-position topology for one shape and reports boundary edges, winding and other faults. This is not a self-intersection or printability check.\nBoolean: subtract out base [cavity,vent_*,screw_*], union out [a,b], intersect out [a,b]. Prefix* expands earlier generated part IDs in declaration order. Operands are consumed for export but remain available by ID. Use closed oriented solids. A subtract cutter must remove measurable volume. First operand provides the material.\nChecks: check void out from (x,y,z) to (x,y,z) radius r (optional radius samples center plus 8 rays); check solid out at (x,y,z); check watertight out. Void and solid probe actual triangles. Sampled clearance does not certify an entire volume.\nForms: profile outline [(x,y),...] is a CCW closed cross-section. section name at z [(x,y),...] declares a named XY station. sweep rail outline along [(x,y,z),...] steps 32 up (0,1,0) twist 25 mat steel; capped by default, use uncapped to leave ends open. loft solid [a,b,c] smooth steps 10 mat steel creates a capped solid from equal CCW sections ordered in +Z. surface skin [a,b,c] smooth steps 10 across 3 thickness 2mm mat coat uses sections strictly increasing in X; omit thickness for a two-sided surface. Thickness is along -Y. Loft and surface accept range (startZ,endZ) to trim at station planes. check intersections part tests the generated triangles. check seam a end b start within .1mm angle 15deg compares corresponding boundary vertices and optionally the sampled tangent angle. Surface boundaries are start, end, left and right.
Sculpting: cage base rings 20 [(y,xRadius,zRadius,zCenter),...] mat clay. mesh part mat clay { opens an explicit editable cage, with vertex (x,y,z) and face [vertexIDs] rows, zero-based IDs, three or four vertices per face, outward winding. subdivide fine base steps 2 uses Catmull–Clark. split edited fine edge (v0,v1) splits the selected edge. region cheek at (x,y,z) radius (rx,ry,rz) mirror x defines a brush volume. sculpt edited fine { uses move cheek by (dx,dy,dz), inflate cheek by d, smooth cheek strength s steps n, or vertex ID at (x,y,z) rows. Close blocks with } on its own line. brushes name { stores reusable edits; sculpt result base using name applies them to another cage. retopo game edited guide base budget 1400 maxmove 20mm fits a guide to a sculpt; maxmove is optional. Cooked inputs are consumed for export and still available by ID. check faces game atmost 1400. check deviation game edited within 4mm measures sampled bidirectional surface distance. check silhouette game edited min .97 compares four orthographic masks. Use node n3.cjs topology source.n3 --part=game to get editable face loops and stable local IDs.
Motion: rig name { declares joint id [parent id] at (worldX,worldY,worldZ) axis (x,y,z) limits (min,max). Use slide id with the same fields for a linear joint with distance limits in metres. attach part to rig.joint preserves its rest transform. skin part to rig { accepts blend jointA jointB along y from a to b and optional vertex ID weights [(joint,weight),...]. Blend uses rest-world X, Y or Z and smooth interpolation. Up to four influences per vertex. clip name on rig duration seconds { accepts key joint at seconds angle degrees for a rotating joint or key slideId at seconds distance length for a sliding joint. Keys must start at 0 per joint and increase in time. check weights part checks normalization. check angle clip joint at seconds equals degrees within toleranceDeg. Use check distance for a sliding joint. Build exports glTF node animation and skinning. Render with --clip=name --time=seconds.\nIK: inside a rig, declare ik grip root shoulder mid elbow tip (x,y,z) bend positive [within .1mm] [marker cursor]. The root and its immediate rotation child must share a plane and axis. In a clip, write target grip at seconds point (x,y,z). Use two or more target keys starting at zero. Target segments interpolate in a straight line, respecting link reach and baked joint limits. check reach clip grip at seconds within .1mm measures tip tracking. Marker parts follow the same target in the GLB. Append ease linear|in|out|inOut to the ending key or target of a segment to change its timing. Use linear (default) on the first key. Curves export as sampled rotation or translation channels.\nCorrective shapes: correct name on part drive joint from 0 to 100 ease in { reshapes a skin as a joint turns. It has no effect at from and before it, and full effect at to. Rows describe the surface with the driver at its to value and other joints at rest: preserve volume [strength 0..1] restores the volume lost at a rotating joint, and move|inflate|smooth region use the sculpt syntax with regions placed on the rest shape. The GLB stores them as morph targets with animated weights. check volume part in clip at seconds min .98 and check area part in clip at seconds min .2 compare the posed skin with its rest shape. check intersections part in clip at seconds finds a skin passing through itself.\nClearance over time: check clearance clip [partA,prefix_*] [partB] min 2mm [from seconds to seconds] bounds the smallest surface distance between every listed pair for the whole clip or time range, including between keys. It uses the actual triangles, rigid attachments, IK markers and skin weights. A failure lists the parts, closest points, joint values, clearance and violation time ranges. The passing result reports the closest approach and provenM, the proven lower bound.\n`+lookSpec
const tiny=1e-5
const fns=new Map(Object.entries({
 sin:[1,x=>Math.sin(x*Math.PI/180)],cos:[1,x=>Math.cos(x*Math.PI/180)],
 sqrt:[1,Math.sqrt],abs:[1,Math.abs],ceil:[1,Math.ceil],floor:[1,Math.floor],
 min:[2,Math.min],max:[2,Math.max]
}))
const planes={on:[1,1],under:[1,-1],left:[0,-1],right:[0,1],front:[2,1],behind:[2,-1]}
const shapes=['box','cylinder','sphere','ellipsoid','ring','lathe','extrude','tube']
const prec={'+':1,'-':1,'*':2,'/':2,'%':2}
const vector=(a,b,k)=>a.map((v,i)=>v+k*b[i])
const snap=v=>Math.round(v*1e9)/1e9
export class Diagnostic extends Error{
 constructor(code,line,column,message,hint,details={}){
  super(message);this.report={ok:false,code,line,column,message,hint,...details}
 }
}
function problem(t,code,msg,hint,more){throw new Diagnostic(code,t?.line||1,t?.col||1,msg,hint,more)}
function lex(text){
 if(typeof text!=='string'||text.length>250000)problem(null,'SOURCE','Invalid source or source over 250000 characters','Pass N3 source text.')
 let root=[],blocks=[root],open=[]
 const re=/\s+|\/\/.*|#[0-9a-fA-F]{6}|"(?:[^"\\]|\\.)*"|(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?(?:mm|cm|m|deg)?|[a-zA-Z][a-zA-Z0-9_]*|==|!=|<=|>=|[+\-*/%=<>(){},.\[\]]/y
 for(const [i,line] of text.split(/\r?\n/).entries()){
  let tokens=[]
  for(let pos=0;pos<line.length;){
   re.lastIndex=pos;const hit=re.exec(line)
   if(!hit)problem({line:i+1,col:pos+1},'TOKEN','Unexpected character '+JSON.stringify(line[pos]),'Use simple names, #rrggbb colors and // comments.')
   let v=hit[0]
   if(v.startsWith('//'))break
   if(v.trim())tokens.push({v,line:i+1,col:pos+1})
   pos=re.lastIndex
  }
  if(!tokens.length)continue
  const t=tokens[0]
  if(t.v==='}'){
   if(tokens.length!==1||blocks.length===1)problem(t,'BLOCK','Unexpected }','Close each block on a separate line.')
   blocks.pop();open.pop();continue
  }
  if(tokens.length>1500)problem(t,'LIMIT','Statement too long','Use fewer profile points.')
  const row={tokens}
  blocks.at(-1).push(row)
  if(['repeat','def','mesh','brushes','rig','skin','clip','correct'].includes(t.v)||(t.v==='sculpt'&&tokens.at(-1).v==='{')){
   if(tokens.at(-1).v!=='{')problem(t,'BLOCK','Missing {','End the header with { and put } on a separate line.')
   if(blocks.length>=15)problem(t,'LIMIT','Too many nested blocks','Use at most 14 nested blocks.')
   tokens.pop();row.body=[];open.push(t);blocks.push(row.body)
  }
 }
 if(open.length)problem(open.at(-1),'BLOCK','Unclosed block','Add a matching } on its own line.')
 return root
}
function bounds(box){
 const min=box.min.toArray(),max=box.max.toArray(),center=min.map((x,i)=>(x+max[i])/2)
 return {lo:min,hi:max,mid:center,x:center[0],y:center[1],z:center[2],left:min[0],right:max[0],bottom:min[1],top:max[1],back:min[2],front:max[2],width:max[0]-min[0],height:max[1]-min[1],depth:max[2]-min[2]}
}
export function compile(source,settings={}){
 const scene=empty('N3 model'),rows=lex(source),materials=new Map(),defs=new Map(),ids=new Map(),params=new Map(),checks=[],parts=new Map()
 const configured=new Set(),styles=new Map(),painted=Object.create(null)
 const materialSettings=new Map(),surfaceSettings=Object.create(null),nodes=new Map(),meshReports=new Map()
 const consumed=new Set(),probes=new Map()
 const profiles=new Map(),sections=new Map(),formBoundaries=new Map(),intersectionReports=new Map()
 const editable=new Map(),regions=new Map(),comparisons=new Map(),brushsets=new Map()
 const rigs=new Map(),clips=new Map(),attachments=new Map(),skinBinds=new Map()
 const deferred=[],clearanceWork=makeClearanceBudget()
 let density,triangleBudget,booleanOperands=0,probeCount=0
 let stage=rig('studio')
 let steps=0,tri=0,rootNames=new Set(),usedOverrides=new Set()
 const overrides=new Map(Object.entries(settings))
 function block(rows,env,prefix='',suffix='',depth=0,editing=null){
  const local=new Set()
  for(let row of rows){
   let tokens=row.tokens,j=0
   const head=tokens[0],eol={v:'',line:head.line,col:tokens.at(-1).col+tokens.at(-1).v.length}
   const tok=()=>tokens[j]||eol,peek=()=>tok().v
   const fail=(code,msg,hint,extra,t=tok())=>problem(t,code,msg,hint,{...(prefix||suffix?{instance:prefix+suffix}:{}),...extra})
   if(++steps>18000||depth>16)fail('LIMIT','Expansion budget exceeded','Reduce repeat counts or remove recursive definitions.')
   function take(v){let t=tok();if(!t.v||v&&t.v!==v)fail('SYNTAX','Expected '+(v||'a value')+', got '+(t.v||'end of line'),'Check delimiters and argument counts.');j++;return t}
   const eat=v=>peek()===v?(j++,true):false
   function name(){let t=take();if(!/^[a-zA-Z][a-zA-Z0-9_]*$/.test(t.v))fail('NAME','Invalid name','Start a name with a letter. Use only letters, digits and underscores.',{},t);return t.v}
   function end(){if(peek())fail('EXTRA','Unexpected '+peek(),'Use one statement per line.')}
   function bind(k,v,global=false){
    if(local.has(k)||k==='pi'||(!depth&&rootNames.has(k)))fail('DUPLICATE','Duplicate name '+k,'Give each declaration a distinct name.',{},head)
    local.add(k);if(!depth)rootNames.add(k)
    if(!global)env.set(k,v)
   }
   function resolve(k,t){let v=env.get(k)??ids.get(k);if(v===undefined)fail('UNBOUND','Unknown name '+k,'Declare it earlier. Check spelling and generated instance IDs.',{name:k},t);return v}
   function ref(){let t=tok(),k=name(),v=resolve(k,t);if(typeof v!=='object')fail('TYPE',k+' is not a part','Use an existing part as the placement target.',{},t);return v}
   function tuple(n=null,start='(',stop=')',one=()=>expr()){
    take(start);const a=[]
    if(!eat(stop)){do{a.push(one())}while(eat(','));take(stop)}
    if(n!==null&&a.length!==n)fail('ARITY','Expected '+n+' values, got '+a.length,'Use comma-separated arguments.')
    return a
   }
   // [part, prefix_*] expands generated IDs in declaration order.
   function partList(){
    return tuple(null,'[',']',()=>{
     const t=tok(),k=name()
     if(eat('*')){
      const list=[...ids.values()].filter(value=>value.id.startsWith(k))
      if(!list.length)fail('UNBOUND','No parts match '+k+'*','Check the generated IDs and declaration order.',{},t)
      return list
     }
     const result=resolve(k,t)
     if(typeof result!=='object')fail('TYPE',k+' is not a part','Use a part ID.',{},t)
     return result
    }).flat()
   }
   // Shared by sculpt blocks and corrective shapes.
   function brushRow(cmd){
    const region=name(),volume=regions.get(region)
    if(!volume)fail('UNBOUND','Unknown sculpt region '+region,'Declare a region before this sculpt.',{},head)
    let value,iterations=1
    if(cmd==='smooth'){
     take('strength');value=expr()
     if(eat('steps'))iterations=expr()
     if(value<0||value>1||!Number.isInteger(iterations)||iterations<1||iterations>12)
      fail('SCULPT','Invalid smoothing strength or step count','Use strength 0 to 1 and 1 to 12 steps.',{},head)
    }else{
     take('by');value=cmd==='move'?tuple(3):expr()
    }
    return {region:volume,value,iterations}
   }
   let nested=0
   function expr(min=0){
    if(++nested>50)fail('LIMIT','Expression too deep','Split into let declarations.')
    const t=tok();let a
    if(eat('-'))a=-expr(3)
    else if(eat('+'))a=expr(3)
    else if(eat('(')){a=expr();take(')')}
    else if(/^(?:\d|\.\d)/.test(peek())){
     let lit=take().v;a=parseFloat(lit)*(lit.endsWith('mm')?.001:lit.endsWith('cm')?.01:1)
    }else{
     const key=name()
     if(peek()==='('){
      const fn=fns.get(key);if(!fn)fail('FUNCTION','Unknown function '+key,'Choose '+[...fns.keys()].join(', '),{},t)
      a=fn[1](...tuple(fn[0]))
     }else{
      let v=resolve(key,t)
      if(typeof v==='number')a=v
      else{
       take('.');let prop=name()
       if(!Object.hasOwn(v,prop)||typeof v[prop]!=='number')fail('PROPERTY','Unknown numeric property '+prop,'Try width, height, depth, left, right, bottom, top, back, front, x, y or z.',{},t)
       a=v[prop]
      }
     }
    }
    while(Object.hasOwn(prec,peek())&&prec[peek()]>min){
     let op=take().v,b=expr(prec[op])
     if((op==='/'||op==='%')&&b===0)fail('MATH','Division by zero','Check parameters and denominators.',{},t)
     a=op==='+'?a+b:op==='-'?a-b:op==='*'?a*b:op==='/'?a/b:a%b
    }
    if(!Number.isFinite(a))fail('MATH','Non-finite result','Check square roots, units and denominators.',{},t)
    nested--;return a
   }
   function check(ok,what,details,hint){
    if(!ok)fail('CONSTRAINT',what+' failed',hint,details,head)
    checks.push({line:head.line,what,...details})
   }
   function measurePart(a,needProbe=false){
    if(!meshReports.has(a.id)||needProbe&&!probes.has(a.id)){
     const m=build({...empty(),nodes:[nodes.get(a.id)]})
     try{
      const mesh=m.objects.get(a.id)
      const result=topology(mesh,{allowInnerShells:a.kind==='boolean'})
      meshReports.set(a.id,result)
      if(needProbe&&result.watertight)probes.set(a.id,meshProbe(mesh))
     }finally{m.dispose()}
    }
    return meshReports.get(a.id)
   }
   let cmd=name()
   if(editing){
    const mode=editing.mode
    if(mode==='rig'){
     if(cmd==='ik'){
      const id=name();take('root');const root=name();take('mid');const mid=name();take('tip');const tip=tuple(3)
      take('bend');const bend=name(),tolerance=eat('within')?expr():.0001
      const marker=eat('marker')?ref().id:null
      editing.chains.push({id,root,mid,tip,bend,tolerance,marker,line:head.line})
      end();continue
     }
     if(cmd!=='joint'&&cmd!=='slide')fail('RIG','Expected a joint, slide or IK row','Declare a joint or define a two-joint IK chain.',{},head)
     const id=name(),parent=eat('parent')?name():null
     take('at');const point=tuple(3);take('axis');const axis=tuple(3);take('limits');const limits=tuple(2)
     editing.joints.push({id,parent,point,axis,limits,line:head.line,...(cmd==='slide'?{kind:'slide'}:{})})
    }else if(mode==='clip'){
     const readEase=()=>{
      if(!eat('ease'))return {}
      const ease=name()
      if(!easings.includes(ease))fail('RIG','Unknown animation easing '+ease,'Use linear, in, out or inOut.',{},head)
      return ease==='linear'?{}:{ease}
     }
     if(cmd==='target'){
      const chain=name();take('at');const time=expr();take('point');const point=tuple(3)
      editing.targets.push({chain,time,point,line:head.line,...readEase()})
      end();continue
     }
     if(cmd!=='key')fail('RIG','Expected a key or target row','Key a joint angle, distance or IK target.',{},head)
     const joint=name();take('at');const time=expr(),property=name()
     if(property!=='angle'&&property!=='distance')fail('RIG','Expected angle or distance','Use angle for a joint and distance for a slide.',{},head)
     const value=expr()
     editing.keys.push({joint,time,[property]:value,line:head.line,...readEase()})
    }else if(mode==='skin'){
     if(cmd==='blend'){
      if(editing.blend)fail('RIG','Duplicate blend row','Use one default blend per skin.',{},head)
      const a=name(),b=name();take('along');const axis=name()
      take('from');const start=expr();take('to');const end=expr()
      editing.blend={a,b,axis,start,end,line:head.line}
     }else if(cmd==='vertex'){
      const vertex=expr();take('weights')
      const influences=tuple(null,'[',']',()=>{
       take('(');const joint=name();take(',');const weight=expr();take(')')
       return [joint,weight]
      })
      editing.overrides.push({vertex,influences,line:head.line})
     }else fail('RIG','Expected a blend or vertex weight row','Use blend for the default weights or vertex for an override.',{},head)
    }else if(mode==='correct'){
     const edit={operation:cmd,line:head.line}
     if(cmd==='preserve'){take('volume');edit.value=eat('strength')?expr():1}
     else if(['move','inflate','smooth'].includes(cmd))Object.assign(edit,brushRow(cmd))
     else fail('RIG','Unknown corrective edit '+cmd,'Use preserve volume, move, inflate or smooth.',{},head)
     editing.edits.push(edit)
    }else if(mode==='explicit'){
     if(cmd==='vertex')editing.mesh.vertices.push(tuple(3))
     else if(cmd==='face')editing.mesh.faces.push(tuple(null,'[',']'))
     else fail('SCULPT','Expected vertex or face in an explicit mesh','Use one vertex or face per line.',{},head)
    }else if(cmd==='vertex'){
     const i=expr();take('at')
     if(!Number.isInteger(i)||!editing.mesh.vertices[i])fail('SCULPT','Unknown vertex ID','Inspect the input topology before moving a vertex.',{vertex:i},head)
     editing.mesh.vertices[i]=tuple(3)
     editing.edits.push({line:head.line,operation:'vertex',vertex:i})
    }else if(['move','inflate','smooth'].includes(cmd)){
     const {region:volume,value,iterations}=brushRow(cmd),region=volume.id
     try{
      const result=brush(editing.mesh,volume,cmd,value,iterations)
      editing.mesh=result.mesh
      editing.edits.push({line:head.line,operation:cmd,region,editedVertices:result.editedVertices})
     }catch(error){fail('SCULPT',error.message,'Adjust the region or the source cage.',error.details||{},head)}
    }else fail('SCULPT','Unknown sculpt edit '+cmd,'Use vertex, move, inflate or smooth.',{},head)
    end();continue
   }
   const visual=['look','light','shadows','ground','camera','ambient','exposure','ao'].includes(cmd)
   if(depth&&(visual||['param','model','mat','def','detail','budget','profile','section','region','brushes','rig','skin','attach','clip','correct'].includes(cmd)))fail('SCOPE',cmd+' belongs at the top level','Move this declaration outside the block.',{},head)
   if(visual){
    const unique=k=>{if(configured.has(k))fail('DUPLICATE','Duplicate '+k,'Specify this setting only once.',{},head);configured.add(k)}
    function range(value,a,b){
     if(value<a||value>b)fail('RANGE',cmd+' value outside range','Use '+a+' to '+b+'.',{value},head)
     return value
    }
    if(cmd==='light'){
     const role=name()
     if(!Object.hasOwn(stage.lights,role))fail('LIGHT','Unknown role '+role,'Use key, fill or rim.',{},head)
     unique('light '+role)
     let l=stage.lights[role],any=false
     if(peek().startsWith('#')){l.color=take().v;any=true}
     while(peek()){
      const k=name();unique(role+' '+k);any=true
      if(k==='power')l.power=range(expr(),0,30)
      else if(k==='size')l.size=range(expr(),.01,1.5)
      else if(k==='from'){
       l.from=tuple(3)
       if(Math.hypot(...l.from)<1e-8||l.from.some(x=>Math.abs(x)>1e6))fail('LIGHT','Invalid direction','Supply a nonzero vector of reasonable length, e.g. (-3,4,2).',{},head)
      }else fail('LIGHT','Unknown modifier '+k,'Use power, size or from.',{},head)
     }
     if(!any)fail('LIGHT','Missing light settings','Give a tint, power, size or direction.',{},head)
    }else{
     if(cmd==='look'&&configured.size)fail('ORDER','Preset after lighting settings','Place look before the other appearance settings.',{},head)
     unique(cmd)
     if(cmd==='look'){
      let key=name();if(!Object.hasOwn(looks,key))fail('LOOK','Unknown look '+key,'Try '+Object.keys(looks).join(', '),{},head)
      stage=rig(key)
     }else if(cmd==='shadows'){
      let key=name();if(!['soft','hard','off'].includes(key))fail('SHADOW','Unknown shadow mode','Use soft, hard or off.',{},head)
      stage.shadows=key
     }else if(cmd==='camera'){
      let [az,el]=tuple(2);stage.camera=[range(az,-360,360),range(el,0,90)]
     }else if(cmd==='ground'){
      if(!peek().startsWith('#'))fail('COLOR','Missing ground color','Use ground #rrggbb.')
      stage.ground=take().v
     }else if(cmd==='exposure')stage.exposure=range(expr(),-8,8)
     else if(cmd==='ao')stage.ao=range(expr(),0,1)
     else stage.ambient=range(expr(),0,3)
    }
   }else if(cmd==='detail'){
    if(density!==undefined||scene.nodes.length)fail('DETAIL','Set model detail once, before shapes','Per-shape detail is allowed after dimensions.',{},head)
    density=name()
    if(!Object.hasOwn(detailLevels,density))fail('DETAIL','Unknown detail '+density,'Use low, standard or high.',{},head)
   }else if(cmd==='budget'){
    if(triangleBudget)fail('BUDGET','Duplicate triangle budget','Specify it only once.',{},head)
    take('triangles');const value=expr()
    if(!Number.isInteger(value)||value<1||value>1500000)fail('BUDGET','Invalid triangle budget','Choose an integer from 1 to 1500000.',{},head)
    triangleBudget={value,t:head}
   }else if(cmd==='model'){
    const t=take()
    try{if(!t.v.startsWith('"'))throw Error();scene.name=JSON.parse(t.v)}catch{fail('SYNTAX','Invalid title','Use double quotes around the model title.',{},t)}
    if(!scene.name.length||scene.name.length>96)fail('NAME','Invalid title length','Use 1–96 characters.')
   }else if(cmd==='param'||cmd==='let'){
    const k=name();take('=');let v=expr()
    if(cmd==='param'){
     if(overrides.has(k)){v=overrides.get(k);usedOverrides.add(k);if(!Number.isFinite(v))fail('PARAM','Invalid override '+k,'Use a finite numeric value in metres.')}
     params.set(k,v)
    }
    bind(k,v)
   }else if(cmd==='mat'){
    let k=name(),m={},style
    if(Object.hasOwn(finishes,peek())){
      style=take().v
      const [color,metal,rough]=finishes[style];m={color,metal,rough}
      styles.set(k,style)
    }
    if(peek().startsWith('#'))m.color=take().v
    if(!m.color)fail('COLOR','Expected a color or finish','Use #rrggbb or '+Object.keys(finishes).join(', ')+'.')
    const used=new Set(),settings={}
    while(peek()){
     const key=name()
     const limits={metal:[0,1],rough:[0,1],gloss:[0,1],glow:[0,10],bump:[0,4],scratches:[0,1],anisotropy:[0,1],grain_angle:[-360,360],texture:[256,1024]}
     if(!Object.hasOwn(limits,key)||used.has(key))fail('MATERIAL','Unexpected material field '+key,'Choose '+Object.keys(limits).join(', ')+'.',{},head)
     if((key==='gloss'&&used.has('rough'))||(key==='rough'&&used.has('gloss')))fail('MATERIAL','Use rough or gloss once','Roughness is 1 minus gloss.',{},head)
     used.add(key)
     const v=expr(),[min,max]=limits[key]
     if(v<min||v>max||key==='texture'&&![256,512,1024].includes(v))fail('RANGE','Invalid '+key+' value','Use '+(key==='texture'?'256, 512 or 1024':min+' to '+max)+'.',{value:v},head)
     if(key==='gloss')m.rough=1-v
     else if(['metal','rough','glow'].includes(key))m[key]=v
     else settings[key]=v
    }
    if(Object.keys(settings).length)materialSettings.set(k,settings)
    bind(k,m,true);materials.set(k,m)
   }else if(cmd==='def'){
    let k=name(),args=tuple(null,'(',')',name)
    if(!row.body.length||new Set(args).size!==args.length||args.includes('pi'))fail('DEF','Invalid definition','Use distinct parameters and a nonempty body.',{},head)
    bind(k,null,true);defs.set(k,{args,body:row.body})
   }else if(cmd==='use'){
    let id=name();take('=');let k=name(),def=defs.get(k)
    if(!def)fail('UNBOUND','Unknown definition '+k,'Define this block before calling it.',{},head)
    let values=tuple(def.args.length);end();bind(id,null,true)
    let next=new Map(env);def.args.forEach((v,i)=>next.set(v,values[i]))
    block(def.body,next,prefix+id+'_',suffix,depth+1)
   }else if(cmd==='repeat'){
    let k=name();take('in');let count=expr();end()
    if(!row.body.length||k==='pi'||!Number.isInteger(count)||count<1||count>512)fail('REPEAT','Invalid repeat','Supply an integer count from 1 to 512 and a nonempty body.',{},head)
    for(let i=0;i<count;i++)block(row.body,new Map(env).set(k,i),prefix,suffix+'_'+i,depth+1)
   }else if(cmd==='assert'){
    const lhs=expr(),op=take().v,rhs=expr()
    const ops=new Map([['==',Math.abs(lhs-rhs)<=tiny],['!=',Math.abs(lhs-rhs)>tiny],['<=',lhs<=rhs+tiny],['>=',lhs>=rhs-tiny],['<',lhs<rhs],['>',lhs>rhs]])
    if(!ops.has(op))fail('OPERATOR','Expected a comparison','Use ==, !=, <, >, <= or >=.',{},head)
    check(ops.get(op),'assert '+op,{left:snap(lhs),right:snap(rhs),delta:snap(lhs-rhs)},'Adjust an input or placement. Delta is left minus right.')
   }else if(['rig','clip','skin','attach','correct'].includes(cmd)){
    function readRig(){
     const id=name(),rig=rigs.get(id)
     if(!rig)fail('UNBOUND','Unknown rig '+id,'Declare the rig first.',{},head)
     return rig
    }
    function ensureFresh(part){
     if(attachments.has(part.id)||skinBinds.has(part.id))fail('RIG','Part already has a motion binding','Use a rigid attachment or one skin binding for each part.',{part:part.id},head)
    }
    try{
     if(cmd==='rig'){
      const id=name();end()
      if(rigs.size>=32)fail('LIMIT','Rig budget exceeded','Use at most 32 rigs.',{},head)
      const editing={mode:'rig',joints:[],chains:[]}
      block(row.body,new Map(env),prefix,suffix,depth+1,editing)
      const value=makeRig(id,editing.joints,editing.chains)
      bind(id,null,true);rigs.set(id,value)
     }else if(cmd==='clip'){
      const id=name();take('on');const rig=readRig();take('duration');const duration=expr();end()
      if(clips.size>=64)fail('LIMIT','Clip budget exceeded','Use at most 64 clips.',{},head)
      const editing={mode:'clip',keys:[],targets:[]}
      block(row.body,new Map(env),prefix,suffix,depth+1,editing)
      const value=makeClip(id,rig,duration,editing.keys,editing.targets)
      bind(id,null,true);clips.set(id,value)
     }else if(cmd==='correct'){
      const id=name();take('on');const part=ref(),skin=skinBinds.get(part.id)
      if(!skin)fail('RIG','Part has no skin to correct','Bind the part with skin first.',{part:part.id},head)
      take('drive');const driver=name();take('from');const from=expr();take('to');const to=expr()
      const ease=eat('ease')?name():'linear'
      if(!easings.includes(ease))fail('RIG','Unknown animation easing '+ease,'Use linear, in, out or inOut.',{},head)
      end()
      const list=skin.correctives||[]
      if(list.length>=maxCorrectives)fail('LIMIT','Corrective budget exceeded','Use at most '+maxCorrectives+' corrective shapes per part.',{},head)
      const editing={mode:'correct',edits:[]}
      block(row.body,new Map(env),prefix,suffix,depth+1,editing)
      const m=build({...empty(),nodes:[nodes.get(part.id)]})
      try{
       const value=makeCorrective({id,rig:rigs.get(skin.rig),skin,mesh:m.objects.get(part.id),faces:editable.get(part.id)?.faces,
        driver,from,to,ease:ease==='linear'?null:ease,edits:editing.edits,line:head.line})
       bind(id,null,true);skin.correctives=[...list,value]
      }finally{m.dispose()}
     }else{
      const part=ref();ensureFresh(part);take('to');const rig=readRig()
      if(cmd==='attach'){
       take('.');const joint=name();end()
       if(!rig.joints.some(j=>j.id===joint))fail('RIG','Unknown joint '+joint,'Use a joint ID from the selected rig.',{},head)
       attachments.set(part.id,{part:part.id,rig:rig.id,joint,line:head.line})
      }else{
       end()
       const editing={mode:'skin',blend:null,overrides:[]}
       block(row.body,new Map(env),prefix,suffix,depth+1,editing)
       const m=build({...empty(),nodes:[nodes.get(part.id)]})
       try{skinBinds.set(part.id,{...makeSkin(part.id,rig,m.objects.get(part.id),editing.blend,editing.overrides),line:head.line})}
       finally{m.dispose()}
      }
     }
    }catch(error){
     if(error instanceof Diagnostic)throw error
     fail('RIG',error.message,'Inspect the joint hierarchy, clip keys or skin weights.',error.details||{},head)
    }
   }else if(cmd==='brushes'){
    const id=name()
    if(!row.body.length||row.body.length>96||row.body.some(edit=>!['vertex','move','inflate','smooth'].includes(edit.tokens[0].v)))
     fail('SCULPT','A brush group needs 1 to 96 sculpt edits','Use vertex, move, inflate or smooth rows.',{},head)
    bind(id,null,true);brushsets.set(id,row.body)
   }else if(cmd==='region'){
    const id=name();take('at');const center=tuple(3);take('radius');const radius=tuple(3)
    if(radius.some(r=>r<=0))fail('SCULPT','Region radii must be positive','Use an ellipsoid radius on each axis.',{},head)
    const mirror=eat('mirror')
    if(mirror)take('x')
    bind(id,null,true);regions.set(id,{id,center,radius,mirror})
   }else if(['cage','mesh','subdivide','sculpt','split','retopo'].includes(cmd)){
    const key=name(),id=prefix+key+suffix
    if(ids.has(id))fail('DUPLICATE','Duplicate part '+id,'Choose a unique result ID.',{},head)
    if(scene.nodes.length>=1600)fail('LIMIT','Too many parts','Use fewer than 1601 part declarations.',{},head)
    let input,guide,mesh,material,measured
    let metadata={}
    const readMaterial=()=>{
     const k=name()
     if(!materials.has(k))fail('UNBOUND','Unknown material '+k,'Declare it earlier.',{},head)
     return k
    }
    function readCage(){
     const source=ref(),geometry=editable.get(source.id)
     if(!geometry)fail('SCULPT','Part '+source.id+' has no editable cage','Choose a cage, explicit mesh or sculpt result.',{partLine:source.line},head)
     return source
    }
    try{
     if(cmd==='cage'){
      take('rings');const count=expr(),rings=tuple(null,'[',']',()=>tuple(4))
      if(eat('mat'))material=readMaterial()
      end();mesh=ringCage(count,rings);metadata={rings:rings.length,samplesPerRing:count}
     }else if(cmd==='mesh'){
      if(eat('mat'))material=readMaterial()
      end()
      const editing={mode:'explicit',mesh:{vertices:[],faces:[]}}
      block(row.body,new Map(env),prefix,suffix,depth+1,editing)
      mesh=editing.mesh
     }else{
      input=readCage();metadata={input:input.id}
      mesh=editable.get(input.id)
      if(cmd==='subdivide'){
       take('steps');const count=expr();end()
       requireMesh(Number.isInteger(count)&&count>=1&&count<=4,'Subdivision requires 1 to 4 steps')
       for(let i=0;i<count;i++)mesh=subdivide(mesh)
       metadata.steps=count
      }else if(cmd==='sculpt'){
       const brushset=eat('using')?name():null,edits=brushset?brushsets.get(brushset):row.body
       end()
       requireMesh(edits?.length>0&&edits.length<=96&&!(brushset&&row.body),'Use a known brush group or 1 to 96 edits in a sculpt block')
       const editing={mode:'sculpt',mesh:structuredClone(mesh),edits:[]}
       block(edits,new Map(env),prefix,suffix,depth+1,editing)
       mesh=editing.mesh;metadata.edits=editing.edits
      }else if(cmd==='split'){
       take('edge');const [a,b]=tuple(2);end()
       const result=splitEdge(mesh,a,b)
       mesh=result;metadata.insertedVertex=result.inserted
      }else{
       take('guide');guide=readCage()
       requireMesh(input.id!==guide.id,'Source sculpt and retopology guide must be distinct')
       take('budget');const limit=expr()
       const maxMove=eat('maxmove')?expr():undefined
       requireMesh(maxMove===undefined||maxMove>=0,'Maximum guide projection distance cannot be negative')
       end()
       const result=projectCage(mesh,editable.get(guide.id),limit,maxMove)
       mesh=result.mesh;metadata={...metadata,guide:guide.id,...result.measurements}
      }
     }
     const stats=topologySummary(mesh),source=input?nodes.get(input.id):null
     const finish=source?Object.fromEntries(['color','rough','metal','glow'].filter(k=>Object.hasOwn(source,k)).map(k=>[k,source[k]])):materials.get(material)||{}
     const n={kind:'mesh',id,mesh:renderMesh(mesh),...finish}
     measured=build({...empty(),nodes:[n]})
     const report=topology(measured.objects.get(id))
     if(!report.watertight)fail('SCULPT_TOPOLOGY','Generated triangles failed the watertight audit','Inspect folded faces, winding and the selected edit.',{topology:report},head)
     tri+=report.triangles
     if(tri>1500000)fail('LIMIT','Triangle budget exceeded','Use a lower sculpt or guide density.',{},head)
     const v={id,line:head.line,kind:cmd,...bounds(measured.box(measured.root)),...stats,...metadata}
     bind(key,v);ids.set(id,v);parts.set(id,v);nodes.set(id,n);scene.nodes.push(n)
     meshReports.set(id,report);editable.set(id,{vertices:mesh.vertices,faces:mesh.faces})
     if(input)consumed.add(input.id)
     if(guide)consumed.add(guide.id)
     if(input?Object.hasOwn(painted,input.id):styles.has(material))painted[id]=input?painted[input.id]:styles.get(material)
     if(input?Object.hasOwn(surfaceSettings,input.id):materialSettings.has(material))surfaceSettings[id]=input?surfaceSettings[input.id]:materialSettings.get(material)
    }catch(error){
     if(error instanceof Diagnostic)throw error
     fail('SCULPT',error.message,'Inspect the input topology, region or guide.',error.details||{},head)
    }finally{measured?.dispose()}
   }else if(cmd==='profile'||cmd==='section'){
    const id=name()
    let z
    if(cmd==='section'){take('at');z=expr()}
    const points=tuple(null,'[',']',()=>tuple(2))
    if(points.length<2||points.length>64)fail('FORM','Expected 2 to 64 vertices','Use a short explicit section.',{},head)
    if(cmd==='profile'){
     try{validateSection(points,false)}catch(error){fail('FORM',error.message,'Use a simple counterclockwise polygon.',error.details,head)}
    }
    bind(id,null,true)
    const value={id,line:head.line,points,...(z===undefined?{}:{z})}
    if(cmd==='profile')profiles.set(id,value)
    else sections.set(id,value)
   }else if(['sweep','loft','surface'].includes(cmd)){
    const key=name(),id=prefix+key+suffix
    if(ids.has(id))fail('DUPLICATE','Duplicate part '+id,'Choose a unique result ID.',{},head)
    if(scene.nodes.length>=1600)fail('LIMIT','Too many parts','Use fewer than 1601 part declarations.',{},head)
    let input,path,material
    const options={open:cmd==='surface'},seen=new Set()
    function lookup(map,word){
     const t=tok(),k=name(),ref=map.get(k)
     if(!ref)fail('UNBOUND','Unknown '+word+' '+k,'Declare the '+word+' on an earlier line.',{},t)
     return ref
    }
    if(cmd==='sweep'){
     input=lookup(profiles,'profile')
     take('along');path=tuple(null,'[',']',()=>tuple(3))
    }else input=tuple(null,'[',']',()=>lookup(sections,'section'))
    while(peek()){
     const t=tok(),k=name()
     if(seen.has(k))fail('FORM','Duplicate option '+k,'Set each option once.',{},t)
     seen.add(k)
     if(k==='steps'){
      options.steps=expr()
      if(!Number.isInteger(options.steps)||options.steps<1||options.steps>(cmd==='sweep'?256:48)||cmd==='sweep'&&options.steps<2)
       fail('FORM','Invalid form steps','Use 2–256 for a sweep or 1–48 per loft section interval.',{},t)
     }else if(k==='mat'){
      lookup(materials,'material')
      material=tokens[j-1].v
     }
     else if(cmd==='sweep'&&k==='up')options.up=tuple(3)
     else if(cmd==='sweep'&&k==='twist'){
      options.twist=expr()
      if(Math.abs(options.twist)>720)fail('FORM','Excessive twist','Use an angle between -720 and 720 degrees.',{},t)
     }else if(cmd==='sweep'&&k==='uncapped')options.caps=false
     else if(cmd!=='sweep'&&k==='smooth')options.smooth=true
     else if(cmd!=='sweep'&&k==='range')options.range=tuple(2)
     else if(cmd==='surface'&&k==='across'){
      options.across=expr()
      if(!Number.isInteger(options.across)||options.across<1||options.across>12)
       fail('FORM','Invalid across sampling','Use 1–12 samples per cross-section interval.',{},t)
     }else if(cmd==='surface'&&k==='thickness'){
      options.thickness=expr()
      if(options.thickness<=0||options.thickness>10000)fail('FORM','Invalid shell thickness','Use a positive thickness in metres.',{},t)
     }else fail('FORM','Unknown '+cmd+' option '+k,'Use steps, mat and the options for this form. See spec.',{},t)
    }
    if(options.smooth&&options.steps===undefined)options.steps=10
    let result,measured,report
    try{
     result=cmd==='sweep'?makeSweep(input.points,path,options):makeLoft(input,options)
     const twoSided=!result.closedVolume
     const node={kind:'mesh',id,mesh:result.mesh,...(materials.get(material)||{}),...(twoSided?{doubleSided:true}:{})}
     measured=build({...empty(),nodes:[node]})
     report=topology(measured.objects.get(id))
     const {ringCount,verticesPerRing}=result.measurements
     const expected=cmd==='surface'?2*(ringCount+verticesPerRing-2):2*verticesPerRing
     const consistent=twoSided?report.boundaryEdges===expected&&!report.degenerateTriangles&&!report.nonManifoldEdges&&!report.windingConflicts&&!report.disconnectedVertexFans&&!report.duplicateTriangles:report.watertight
     if(!consistent)fail('FORM_TOPOLOGY','Generated '+cmd+' has unexpected topology','Check point order, sampling and collapsed faces.',{topology:report},head)
     tri+=report.triangles
     if(tri>1500000)fail('LIMIT','Triangle budget exceeded','Reduce sampling.',{},head)
     const v={id,line:head.line,kind:cmd,...bounds(measured.box(measured.root)),...result.measurements,
      ...(cmd==='sweep'?{profile:input.id}:{sections:input.map(a=>a.id)}),boundaries:Object.keys(result.edges)}
     bind(key,v);ids.set(id,v);parts.set(id,v);nodes.set(id,node);scene.nodes.push(node)
     meshReports.set(id,report);formBoundaries.set(id,{edges:result.edges,adjacent:result.adjacent})
     if(styles.has(material))painted[id]=styles.get(material)
     if(materialSettings.has(material))surfaceSettings[id]=materialSettings.get(material)
    }catch(error){
     if(error instanceof Diagnostic)throw error
     fail('FORM',error.message,'Check the named sections, profile orientation and path.',error.details||{},head)
    }finally{measured?.dispose()}
   }else if(['subtract','union','intersect'].includes(cmd)){
    const key=name(),id=prefix+key+suffix
    if(ids.has(id))fail('DUPLICATE','Duplicate part '+id,'Choose a unique result ID.',{},head)
    if(scene.nodes.length>=1600)fail('LIMIT','Too many parts','Use fewer than 1601 part declarations.',{},head)
    const base=cmd==='subtract'?[ref()]:[]
    const operands=base.concat(partList())
    if(operands.length<2||operands.length>96||new Set(operands.map(a=>a.id)).size!==operands.length)fail('BOOLEAN','Expected 2 to 96 distinct operands','Use distinct closed parts and avoid overlapping prefix selectors.',{},head)
    if((booleanOperands+=operands.length)>512)fail('LIMIT','Boolean operand budget exceeded','Reduce the number of Boolean features.',{},head)
    end()
    let result,assembly,derived,outputBounds,report
    const first=nodes.get(operands[0].id)
    const finish=Object.fromEntries(['color','metal','rough','glow'].filter(k=>Object.hasOwn(first,k)).map(k=>[k,first[k]]))
    try{
     assembly=build({...empty(),nodes:operands.map(a=>nodes.get(a.id))})
     result=booleanMesh(cmd,operands.map(a=>assembly.objects.get(a.id)))
     const outputNode={kind:'mesh',id,mesh:result.mesh,...finish}
     derived=build({...empty(),nodes:[outputNode]})
     outputBounds=bounds(derived.box(derived.root))
     report=topology(derived.objects.get(id),{allowInnerShells:true})
     if(!report.watertight)fail('BOOLEAN_TOPOLOGY','The generated triangles failed the watertight check','Move near-coincident surfaces apart or simplify the operands.',{topology:report},head)
    }catch(error){
     if(error instanceof Diagnostic)throw error
     const details=error.details||{}
     const operand=operands.find(a=>a.id===details.operand)
     fail('BOOLEAN',error.message,'Check operand winding, overlap and cutter depth.',{...details,...(operand?{operandLine:operand.line}:{})},head)
    }finally{derived?.dispose();assembly?.dispose()}
    tri+=report.triangles
    if(tri>1500000)fail('LIMIT','Triangle budget exceeded','Reduce tessellation or Boolean steps.',{},head)
    const v={id,line:head.line,kind:'boolean',operation:cmd,operands:operands.map(a=>a.id),
     volumeM3:result.volumeM3,volumeBeforeM3:result.volumeBeforeM3,cuts:result.cuts,...outputBounds}
    bind(key,v);ids.set(id,v);parts.set(id,v);meshReports.set(id,report)
    const node={kind:'mesh',id,mesh:result.mesh,...finish}
    nodes.set(id,node);scene.nodes.push(node)
    for(const a of operands)consumed.add(a.id)
    if(Object.hasOwn(painted,first.id))painted[id]=painted[first.id]
    if(Object.hasOwn(surfaceSettings,first.id))surfaceSettings[id]=surfaceSettings[first.id]
   }else if(cmd==='check'){
    const verb=name()
    if(verb==='reach'){
     const key=name(),clip=clips.get(key),id=name(),reach=clip?.reaches?.find(value=>value.chain===id)
     if(!reach)fail('RIG','Unknown IK target track','Use a clip and a driven IK chain in that clip.',{},head)
     const chain=rigs.get(clip.rig).ik.find(value=>value.id===id)
     take('at');const time=expr();take('within');const tolerance=expr()
     if(time<0||time>clip.duration||tolerance<0)fail('RIG','Invalid reach time or tolerance','Use a clip time and a nonnegative distance.',{},head)
     const measured=measureReach(clip,chain,reach,time)
     check(measured.errorM<=tolerance,'reach '+key+'.'+id,{time,tolerance,...measured},'Use a reachable target and reduce the IK bake tolerance if necessary.')
     end();continue
    }
    if(verb==='clearance'){
     const key=name(),clip=clips.get(key)
     if(!clip)fail('RIG','Unknown clip '+key,'Declare the clip before its clearance check.',{},head)
     const first=partList(),second=partList()
     take('min');const minimum=expr()
     let start=0,finish=clip.duration
     if(eat('from')){start=expr();take('to');finish=expr()}
     end()
     const all=[...first,...second],count=new Set(all.map(part=>part.id)).size
     if(!first.length||!second.length||count!==all.length)fail('CLEARANCE','Clearance needs two part lists without repeated parts','List the moving parts first and the parts to avoid second.',{},head)
     if(minimum<=0||minimum>10000)fail('CLEARANCE','Clearance must be a positive distance','Use a small distance such as .2mm to test for collisions only.',{minimum},head)
     if(start<0||finish>clip.duration||start>=finish)fail('CLEARANCE','Invalid clearance interval','Use increasing times within the clip.',{duration:clip.duration},head)
     if(deferred.length>=64)fail('LIMIT','Clearance check budget exceeded','Use at most 64 clearance checks. Group parts in lists.',{},head)
     // Attachments can follow this line, so the motion is measured after the whole source is read.
     deferred.push(()=>{
      const hidden=all.find(part=>consumed.has(part.id))
      if(hidden)fail('CLEARANCE','Part '+hidden.id+' was consumed by another operation','Check the final visible part.',{part:hidden.id},head)
      const model=build({...empty(),nodes:all.map(part=>nodes.get(part.id))})
      const entry=part=>({id:part.id,line:part.line,mesh:model.objects.get(part.id),closed:measurePart(part).watertight,
       attachment:attachments.get(part.id),skin:skinBinds.get(part.id),restPosition:nodes.get(part.id).pos||[0,0,0]})
      let result
      try{
       result=auditClearance({rig:rigs.get(clip.rig),clip,first:first.map(entry),second:second.map(entry),minimum,start,end:finish,work:clearanceWork})
      }catch(error){
       if(error instanceof Diagnostic)throw error
       fail('CLEARANCE',error.message,error.details?.inconclusive?
        'Lower the required clearance slightly below the nominal gap, check a shorter time range, or list fewer parts.':'Check the clip, the attachments and the part lists.',error.details||{},head)
      }finally{model.dispose()}
      const {pass,...details}=result
      check(pass,'clearance '+key,details,'Change the key times so the parts pass at different moments, or resize the parts. To see the pose, comment out this check and render the clip at the reported time. Points and distances are in world metres.')
     })
     continue
    }
    if(verb==='angle'||verb==='distance'){
     const key=name(),clip=clips.get(key),id=name()
     const joint=clip&&rigs.get(clip.rig).joints.find(j=>j.id===id)
     if(!joint)fail('RIG','Unknown clip or joint','Use a clip and one of its rig joint IDs.',{},head)
     if(verb!==jointProperty(joint))fail('RIG','Joint requires a '+jointProperty(joint)+' check','Match the check to the joint type.',{joint:id},head)
     take('at');const time=expr();take('equals');const expected=expr()
     const tolerance=eat('within')?expr():.00001
     if(time<0||time>clip.duration||tolerance<0)fail('RIG','Invalid pose time or tolerance','Use a clip time and a nonnegative tolerance.',{},head)
     const actual=jointValueAt(clip,id,verb,time)
     check(Math.abs(actual-expected)<=tolerance,verb+' '+key+'.'+id,{time,expected,actual,tolerance},'Inspect the key values around the requested time.')
     end();continue
    }
    if(verb==='volume'||verb==='area'||verb==='intersections'&&tokens[j+1]?.v==='in'){
     const part=ref()
     take('in')
     const key=name(),clip=clips.get(key)
     if(!clip)fail('RIG','Unknown clip '+key,'Use a clip that moves this part.',{},head)
     take('at');const time=expr()
     let minimum
     if(verb!=='intersections'){take('min');minimum=expr()}
     end()
     if(time<0||time>clip.duration||minimum<=0)fail('RIG','Invalid pose time or minimum ratio','Use a clip time and a positive ratio such as .98.',{duration:clip.duration},head)
     const skin=skinBinds.get(part.id)
     if(skin?.rig!==clip.rig)fail('RIG','Part is not skinned to the rig of this clip','Bind the part with skin first.',{part:part.id},head)
     if(deferred.length>=64)fail('LIMIT','Pose check budget exceeded','Use at most 64 clearance and pose checks.',{},head)
     // Corrective shapes can follow this line.
     deferred.push(()=>{
      if(verb==='volume'&&!measurePart(part).watertight)fail('RIG','Volume needs a closed part','Run check watertight first.',{partLine:part.line},head)
      const model=build({...empty(),nodes:[nodes.get(part.id)]})
      let result
      try{result=measureSkin({mesh:model.objects.get(part.id),skin,rig:rigs.get(clip.rig),clip,time})}finally{model.dispose()}
      const {posed,index,volumeRatio,minAreaRatio,triangle,trianglePoint}=result,what=verb+' '+key+'.'+part.id
      if(verb==='volume')check(volumeRatio>=minimum,what,{time,volumeRatio,minimum,partLine:part.line},'Add preserve volume to a correct block, or inflate the region that collapses.')
      else if(verb==='area')check(minAreaRatio>=minimum,what,{time,minAreaRatio,minimum,triangle,point:trianglePoint,partLine:part.line},'Smooth the crease in a correct block or widen the skin blend.')
      else{
       const geometry=new BufferGeometry()
       try{
        geometry.setAttribute('position',new Float32BufferAttribute(posed,3));geometry.setIndex(Array.from(index))
        const audit=auditIntersections({geometry})
        const point=audit.triangles&&[0,1,2].map(k=>[0,1,2].reduce((sum,i)=>sum+posed[3*index[3*audit.triangles[0]+i]+k],0)/3)
        check(audit.clear,what,{time,...audit,...(point?{point}:{}),partLine:part.line},audit.inconclusive?'Reduce the density of the skinned part.':'The skin passes through itself near this point. Smooth or move the crease in a correct block, or reduce the joint angle.')
       }finally{geometry.dispose()}
      }
     })
     continue
    }
    const a=ref()
    if(verb==='weights'){
     const bind=skinBinds.get(a.id)
     if(!bind)fail('RIG','Part has no skin weights','Bind the part with skin first.',{},head)
     check(bind.summary.maxNormalizationError<=2e-7,'weights '+a.id,bind.summary,'Normalize the vertex influences.')
    }else if(verb==='faces'){
     const mesh=editable.get(a.id);take('atmost');const limit=expr()
     if(!mesh||!Number.isInteger(limit)||limit<1)fail('SCULPT','Face check requires an editable mesh and a positive integer budget','Use check faces part atmost N.',{},head)
     check(mesh.faces.length<=limit,'faces '+a.id,{faces:mesh.faces.length,limit,partLine:a.line},'Use a coarser guide or revise the polygon budget.')
    }else if(verb==='deviation'||verb==='silhouette'){
     const b=ref(),first=editable.get(a.id),second=editable.get(b.id)
     if(!first||!second)fail('SCULPT','Shape comparison requires two editable meshes','Use the sculpt and its lower-density result.',{},head)
     take(verb==='deviation'?'within':'min');const limit=expr()
     if(limit<0||verb==='silhouette'&&limit>1)fail('SCULPT','Invalid shape comparison threshold','Use a nonnegative distance or a silhouette overlap from 0 to 1.',{},head)
     const key=verb+' '+a.id+' '+b.id
     if(!comparisons.has(key)){
      if(comparisons.size>=16)fail('LIMIT','Shape comparison budget exceeded','Use at most 16 separate shape comparisons.',{},head)
      comparisons.set(key,verb==='deviation'?deviation(first,second):silhouette(first,second))
     }
     const result=comparisons.get(key)
     const pass=verb==='deviation'?result.sampledMaxM<=limit:result.minimumIoU>=limit
     check(pass,key,{...result,threshold:limit,partLines:[a.line,b.line]},'Increase guide density where the shape differs or adjust the guide to follow that feature.')
    }else if(verb==='seam'){
     const edge1=name(),b=ref(),edge2=name()
     const formA=formBoundaries.get(a.id),formB=formBoundaries.get(b.id)
     const first=formA?.edges[edge1],second=formB?.edges[edge2]
     if(!first||!second)fail('SEAM','Unknown form boundary','Inspect the surfaces or use an available start, end, left or right boundary.',{parts:[a.id,b.id],boundaries:[a.boundaries,b.boundaries]},head)
     const tolerance=eat('within')?expr():.00001
     if(tolerance<0||tolerance>10000)fail('SEAM','Invalid seam tolerance','Use a nonnegative distance.',{},head)
     const angleLimit=eat('angle')?expr():undefined
     if(angleLimit!==undefined&&(angleLimit<0||angleLimit>180))fail('SEAM','Invalid angle tolerance','Use 0 to 180 degrees.',{},head)
     const result=compareSeams(first,second,formA.adjacent[edge1],formB.adjacent[edge2])
     const tangentOK=angleLimit===undefined||result.maxTangentAngleDeg!==null&&result.maxTangentAngleDeg<=angleLimit+1e-8
     check(result.sameCount&&result.maxGapM<=tolerance&&tangentOK,'seam '+a.id+'.'+edge1+' '+b.id+'.'+edge2,
      {...result,toleranceM:tolerance,...(angleLimit===undefined?{}:{angleLimitDeg:angleLimit}),partLines:[a.line,b.line]},'Reuse a named section and align the nearby sections if the seam angle is too large.')
    }else if(verb==='intersections'){
     if(!intersectionReports.has(a.id)){
      if(intersectionReports.size>=24)fail('LIMIT','Intersection audit budget exceeded','Check up to 24 separate meshes per compilation.',{},head)
      const m=build({...empty(),nodes:[nodes.get(a.id)]})
      try{intersectionReports.set(a.id,auditIntersections(m.objects.get(a.id)))}finally{m.dispose()}
     }
     const result=intersectionReports.get(a.id)
     check(result.clear,'intersections '+a.id,{...result,partLine:a.line},result.inconclusive?'Reduce the sampling density for the intersection audit.':'Inspect crossing sections or a sweep that bends back through itself.')
    }else if(['void','solid'].includes(verb)){
     if(++probeCount>256)fail('LIMIT','Probe budget exceeded','Use at most 256 clearance and solid checks.',{},head)
     const topology=measurePart(a,true)
     if(!topology.watertight)fail('PROBE','Probes require a closed oriented part','Run check watertight first.',{partLine:a.line,topology},head)
     const probe=probes.get(a.id)
     if(verb==='solid'){
      take('at');const point=tuple(3)
      if(point.some(x=>Math.abs(x)>10000))fail('PROBE','Probe coordinates out of range','Use coordinates within ±10000 metres.',{},head)
      const {pass,...details}=probe.solid(point)
      check(pass,'solid '+a.id,{partLine:a.line,...details},'Move the probe away from a face or restore material at this point.')
     }else{
      take('from');const start=tuple(3);take('to');const endPoint=tuple(3)
      const radius=eat('radius')?expr():0
      if([...start,...endPoint].some(x=>Math.abs(x)>10000)||radius<0||radius>10000||Math.hypot(...endPoint.map((n,i)=>n-start[i]))<1e-6)fail('PROBE','Invalid clearance segment','Use distinct endpoints and a nonnegative radius in metres.',{},head)
      const {pass,...details}=probe.clearance(start,endPoint,radius)
      check(pass,'void '+a.id,{partLine:a.line,start,end:endPoint,radius,...details},'Start and end in empty space. Move or enlarge the cutter if the intended opening is blocked.')
     }
    }else if(verb==='watertight'){
     const report=measurePart(a)
     const hint=a.kind==='tube'&&report.boundaryEdges&&!nodes.get(a.id).cap?'Add cap to close both ends of the tube.':'Inspect the profile for open ends, reversed winding or collapsed faces. This check cannot repair the mesh.'
     check(report.watertight,'watertight '+a.id,{partLine:a.line,...report},hint)
    }else if(verb==='ground')check(Math.abs(a.bottom)<=tiny,'ground '+a.id,{gap:snap(a.bottom),partLines:[a.line],moveFirstBy:[0,snap(-a.bottom),0]},'Place with floor or translate Y by '+snap(-a.bottom)+' m.')
    else{
     let b=ref()
     if(!['inside','touch','clear'].includes(verb)||b===a)fail('CHECK','Invalid check','Choose inside, touch or clear and two different parts.',{},head)
     let gaps=a.lo.map((x,i)=>Math.max(x-b.hi[i],b.lo[i]-a.hi[i]))
     let space=Math.max(...gaps),margin=Math.min(...a.lo.map((x,i)=>Math.min(x-b.lo[i],b.hi[i]-a.hi[i])))
     let move=[0,0,0]
     if(verb==='inside'){
      if(a.lo.some((x,i)=>a.hi[i]-x>b.hi[i]-b.lo[i]+tiny))move=null
      else move=a.lo.map((x,i)=>Math.max(0,b.lo[i]-x)+Math.min(0,b.hi[i]-a.hi[i]))
     }else if(space>0&&verb==='touch'){
      move=a.lo.map((x,i)=>Math.max(0,b.lo[i]-a.hi[i])+Math.min(0,b.hi[i]-x))
     }else{
      let axis=gaps.indexOf(space)
      move[axis]=a.mid[axis]<=b.mid[axis]?b.lo[axis]-a.hi[axis]:b.hi[axis]-a.lo[axis]
     }
     check(verb==='inside'?margin>=-tiny:verb==='touch'?Math.abs(space)<=tiny:space>=-tiny,verb+' '+a.id+' '+b.id,{partLines:[a.line,b.line],axisGaps:gaps.map(snap),moveFirstBy:move?.map(snap)||null,...(verb==='inside'?{margin:snap(margin)}:{})},move?'Add moveFirstBy to the first part offset in metres, or correct its placement rule. Recheck all constraints.':'The first part is too large. Resize it before moving.')
    }
   }else if(shapes.includes(cmd)){
    let key=name(),id=prefix+key+suffix
    if(ids.has(id))fail('DUPLICATE','Duplicate part '+id,'Change the name or instance prefix.',{},head)
    if(scene.nodes.length>=1600)fail('LIMIT','Too many parts','Use fewer than 1601 parts.',{},head)
    let n={id,kind:cmd},args
    if(cmd!=='lathe'){
     args=tuple(({cylinder:2,box:3,sphere:1,ellipsoid:3,extrude:1,tube:1,ring:2})[cmd])
     if(args.some(x=>x<=0))fail('DIMENSION','Non-positive dimensions on '+id,'All shape dimensions must be positive.',{values:args},head)
    }
    if(['lathe','extrude','tube'].includes(cmd)){
     n.points=tuple(null,'[',']',()=>tuple(cmd==='tube'?3:2))
     if(cmd==='tube')n.radius=args[0]
     if(cmd==='extrude')n.size=[1,1,args[0]]
    }else if(cmd==='ring'){n.kind='torus';n.size=Array(3).fill(args[0]*2);n.radius=args[1]}
    else if(cmd==='cylinder')n.size=[args[0]*2,args[1],args[0]*2]
    else if(cmd==='sphere')n.size=Array(3).fill(args[0]*2)
    else{n.kind=cmd==='box'?'box':'sphere';n.size=args}
    if(density&&density!=='standard')n.detail=density
    if(materials.has(peek())){
     const k=take().v;Object.assign(n,materials.get(k))
     if(styles.has(k))painted[id]=styles.get(k)
     if(materialSettings.has(k))surfaceSettings[id]=materialSettings.get(k)
    }
    let place='',target,at=[0,0,0],delta=[0,0,0],gap=0,clauses=new Set()
    while(peek()){
     const t=tok();let opt=name()
     if(opt==='bevel')opt='round'
     if(clauses.has(opt))fail('CLAUSE','Duplicate '+opt,'Provide each clause once.',{},t)
     clauses.add(opt)
     if(opt==='detail'){
      const value=name()
      if(!Object.hasOwn(detailLevels,value))fail('DETAIL','Unknown detail '+value,'Use low, standard or high.',{},t)
      if(value==='standard')delete n.detail
      else n.detail=value
     }else if(opt==='cap'&&cmd==='tube')n.cap=true
     else if(opt==='turn')n.rot=tuple(3)
     else if(opt==='offset')delta=tuple(3)
     else if(opt==='gap')gap=expr()
     else if(opt==='round'&&(cmd==='box'||cmd==='extrude')){
      n.radius=expr()
      if(n.radius<0||cmd==='box'&&n.radius>Math.min(...args)/2+1e-10)fail('ROUND','Invalid corner radius','Keep the radius between zero and half the shortest box side.',{},t)
     }else if(['floor','at','center'].includes(opt)||Object.hasOwn(planes,opt)){
      if(place)fail('PLACEMENT','Multiple placements','Choose one placement and use offset for adjustments.',{},t)
      place=opt
      if(opt==='at')at=tuple(3)
      else if(opt!=='floor')target=ref()
     }else fail('CLAUSE','Unknown material or clause '+opt,'Declare the material before use. Put it directly after shape dimensions.',{},t)
    }
    if(clauses.has('gap')&&place!=='floor'&&!Object.hasOwn(planes,place))fail('PLACEMENT','Gap requires a face','Choose floor, on, under, left, right, front or behind.',{},head)
    let solo,box
    try{
     solo=build({...empty(),nodes:[n]});box=bounds(solo.box(solo.root));tri+=solo.summary.triangles
    }catch(e){fail('GEOMETRY',e.message,'Check dimensions, profile points and transforms.',{},head)}
    finally{solo?.dispose()}
    if(tri>1500000)fail('LIMIT','Triangle budget exceeded','Reduce array counts or detail.',{},head)
    if(place==='floor')at[1]=box.height/2+gap
    else if(target){
     at=target.mid.slice()
     if(place!=='center'){
      let [axis,sign]=planes[place]
      at[axis]=(sign>0?target.hi:target.lo)[axis]+sign*((box.hi[axis]-box.lo[axis])/2+gap)
     }
    }
    n.pos=vector(vector(at,box.mid,-1),delta,1).map(snap)
    if(place==='floor'&&gap===0&&delta[1]===0)n.ground=true
    const v={id,line:head.line,kind:cmd,placement:place||'at',target:target?.id}
    for(let k of Object.keys(box)){
     let i=['left','right','x'].includes(k)?0:['top','bottom','y'].includes(k)?1:2
     v[k]=Array.isArray(box[k])?vector(box[k],n.pos,1):box[k]+(['width','height','depth'].includes(k)?0:n.pos[i])
    }
    bind(key,v);ids.set(id,v);parts.set(id,v);nodes.set(id,n);scene.nodes.push(n)
   }else fail('COMMAND','Unknown statement '+cmd,'Use a declaration, shape, repeat, use, assert or check.',{},head)
   end()
  }
 }
 block(rows,new Map([['pi',Math.PI]]))
 for(const run of deferred)run()
 if(deferred.length)checks.sort((a,b)=>a.line-b.line)
 for(let k of overrides.keys())if(!usedOverrides.has(k))problem(null,'PARAM','Unknown parameter '+k,'Choose '+[...params.keys()].join(', '))
 scene.nodes=scene.nodes.filter(n=>!consumed.has(n.id))
 if(!scene.nodes.length)problem(null,'EMPTY','No geometry','Declare at least one shape.')
 if(rigs.size){
  const visible=new Set(scene.nodes.map(n=>n.id))
  for(const bind of [...attachments.values(),...skinBinds.values()]){
   if(!visible.has(bind.part))problem({line:bind.line},'RIG','Bound part '+bind.part+' was consumed by another operation','Bind the final visible part.',{part:bind.part})
  }
  const markers=new Set()
  for(const rig of rigs.values())for(const chain of rig.ik||[]){
   const marker=chain.marker
   if(!marker)continue
   if(!visible.has(marker)||attachments.has(marker)||skinBinds.has(marker)||markers.has(marker))
    problem({line:chain.line},'RIG','IK marker must be a unique visible part without another motion binding','Choose a separate marker part.',{part:marker,chain:chain.id})
   markers.add(marker)
  }
  scene.motion={rigs:[...rigs.values()],clips:[...clips.values()],attachments:[...attachments.values()],skins:[...skinBinds.values()]}
 }
 const textureVariants=new Map()
 for(const {id} of scene.nodes){
  const options=surfaceSettings[id]||{},key=textureKey(painted[id],options)
  if(key)textureVariants.set(key,(options.texture||512)**2)
 }
 if([...textureVariants.values()].reduce((sum,n)=>sum+n,0)>12*1024**2)problem(null,'TEXTURE_BUDGET','Procedural texture budget exceeded','Reduce texture resolution or reuse material definitions.')
 for(const id of consumed){delete painted[id];delete surfaceSettings[id]}
 if(configured.size||styles.size||materialSettings.size)scene.presentation={...stage,finishes:painted,surfaces:surfaceSettings}
 let m
 try{m=build(scene)}
 catch(e){problem({line:parts.get(e.message.split(' ')[0])?.line},'GEOMETRY',e.message,'Check the affected part or reduce model size.')}
 const summary={ok:true,model:scene.name,parameters:Object.fromEntries(params),parts:scene.nodes.length,triangles:m.summary.triangles,bounds:m.summary.bounds,checks:checks.length}
 m.dispose()
 if(scene.motion)summary.motion={rigs:rigs.size,joints:[...rigs.values()].reduce((total,rig)=>total+rig.joints.length,0),
  clips:[...clips.values()].map(({id,rig,duration})=>({id,rig,duration})),attachments:attachments.size,skins:skinBinds.size}
 const reachCount=[...rigs.values()].reduce((total,rig)=>total+(rig.ik?.length||0),0)
 const shapeCount=[...skinBinds.values()].reduce((total,skin)=>total+(skin.correctives?.length||0),0)
 if(shapeCount)summary.motion.correctives=shapeCount
 if(reachCount)summary.motion.ikChains=reachCount
 if(triangleBudget&&summary.triangles>triangleBudget.value)problem(triangleBudget.t,'TRIANGLE_BUDGET','Triangle budget exceeded','Use detail low or simplify repeated parts, then recompile.',{limit:triangleBudget.value,triangles:summary.triangles})
 return {scene,summary,checks,parts,nodes,stage,editable}
}

