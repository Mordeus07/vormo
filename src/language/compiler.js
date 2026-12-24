import {rememberOrigin} from '../maps.js'
import {rig as makeStage} from '../looks.js'
import {textureKey} from '../surface.js'
import {hasMaps} from '../maps.js'
import {topology} from '../topology.js'
import {meshProbe} from '../probes.js'
import {build,empty} from '../core.js'
import {makeClearanceBudget} from '../clearance.js'
import {makeContacts} from '../contact.js'
import {Diagnostic,Skipped,makeErrorList,problem} from './diagnostics.js'
import {loadRows} from './lexer.js'
import {describe,isBare,parseNumber,quantity,shared} from './quantities.js'
import {Statement} from './statement.js'
import {editors,handlers,topLevelOnly} from './statements/index.js'
import {audit} from './audit.js'
import library from 'vormo-library'

// Commands whose first argument introduces a name.
const replacing=new Set(['subtract','union','intersect','fillet','chamfer','hollow','recess','bend','twist','taper','roughen','perforate','tuft'])
const declaring=new Set(['param','let','fn','mat','def','use','group','profile','section','region','brushes','rig','clip','correct','attach','unwrap',
 'box','cylinder','sphere','ellipsoid','ring','lathe','extrude','tube','text','spring','cable','chain','thread','rope','dial','zip','gem','wing','roof','flower','tree','bird','fish','sweep','loft','surface','curve','patch','hull','overlay','strip','rim','laces','tuft','decal','terrain','road','place','scatter','person','animal','act','fur','cloth','liquid','smoke','steam','cloud','subtract','union','intersect','fillet','chamfer','bend','twist','taper','roughen','perforate','hollow','recess',
 'cage','mesh','subdivide','sculpt','split','retopo','blob','joint','slide','ik'])

export class CompileError extends Diagnostic{
 constructor(report,partial){
  super(report.code,report.line,report.column,report.message,report.hint)
  this.report=report;this.partial=partial
 }
}

export function boundsOf(box){
 const min=box.min.toArray(),max=box.max.toArray(),center=min.map((x,i)=>(x+max[i])/2)
 return {lo:min,hi:max,mid:center,x:center[0],y:center[1],z:center[2],left:min[0],right:max[0],bottom:min[1],top:max[1],back:min[2],front:max[2],
  width:max[0]-min[0],height:max[1]-min[1],depth:max[2]-min[2]}
}
function distance(a,b){
 let row=Array.from({length:b.length+1},(_,i)=>i)
 for(let i=1;i<=a.length;i++){
  const next=[i]
  for(let j=1;j<=b.length;j++)next.push(Math.min(row[j]+1,next[j-1]+1,row[j-1]+(a[i-1]===b[j-1]?0:1)))
  row=next
 }
 return row.at(-1)
}

export class Compiler{
 constructor(settings,options){
  this.options=options
  this.errors=makeErrorList();this.scene=empty('Vormo model')
  this.materials=new Map();this.defs=new Map();this.params=new Map();this.checks=[];this.warnings=[]
  // ids maps every generated ID to a part or a group. order lists parts as they were made.
  this.groups=[];this.boundsOf=boundsOf;this.figures=new Map();this.prototypes=new Map();this.libraryMaterials=new Set();this.copySets=[];this.exact=new Map();this.grids=new Map()
  this.ids=new Map();this.parts=new Map();this.nodes=new Map();this.order=[];this.consumed=new Set();this.poisoned=new Set()
  this.configured=new Set();this.styles=new Map();this.painted=Object.create(null)
  this.callDepth=0;this.materialSettings=new Map();this.surfaceSettings=Object.create(null);this.images=new Map()
  this.atlases=new Map();this.meshReports=new Map();this.probes=new Map();this.solids=new Map();this.intersectionReports=new Map();this.comparisons=new Map()
  this.profiles=new Map();this.sections=new Map();this.curves=new Map();this.formBoundaries=new Map()
  this.editable=new Map();this.regions=new Map();this.brushsets=new Map()
  this.rigs=new Map();this.clips=new Map();this.attachments=new Map();this.skinBinds=new Map()
  this.deferred=[];this.clearanceWork=makeClearanceBudget();this.poseChecks=0;this.probeCount=0
  this.allowed={floating:new Set(),overlap:new Set()}
  this.contacts=makeContacts(id=>{
   const model=build({...empty(),nodes:[this.nodes.get(id)]})
   return {model,mesh:model.objects.get(id),inner:this.parts.get(id).kind==='boolean'}
  })
  this.stage=makeStage('studio');this.steps=0;this.triangles=0;this.booleanOperands=0
  this.rootNames=new Set();this.usedOverrides=new Set()
  this.overrides=new Map(Object.entries(settings))
 }

 // --- Running rows ----------------------------------------------------------
 // One failed row does not stop the rest. Rows that depend on it are skipped without a message.
 run(rows,scope){
  // A material that is declared in a block belongs to that block. Each round of a repeat can mix its own.
  if(scope.depth&&rows.some(row=>row.tokens[0].v==='mat')){
   const kept=['materials','styles','materialSettings'].map(key=>[key,this[key]]);for(const [key,map] of kept)this[key]=new Map(map)
   try{this.runRows(rows,scope)}finally{for(const [key,map] of kept)this[key]=map}
   return
  }
  this.runRows(rows,scope)
 }
 runRows(rows,scope){
  for(const row of rows){
   const s=new Statement(this,row,scope)
   try{
    s.paint()
    if(++this.steps>(scope.editing?.mode==='place'?6000000:400000)||scope.depth>24){
     const {report}=this.caught(()=>s.failHead('LIMIT','Expansion budget exceeded','Reduce repeat counts or remove recursive definitions.'))
     throw Object.assign(new Diagnostic(report.code,report.line,report.column,report.message,report.hint),{fatal:true})
    }
    if(row.bad)throw new Skipped()
    this.reuse(s)
    this.execute(s)
   }catch(error){
    if(error.fatal)throw error
    if(error instanceof Skipped)this.errors.skip()
    else if(error instanceof Diagnostic)this.errors.add(error.report)
    else throw error
    this.poison(s)
    if(scope.editing)scope.editing.failed=true
   }
  }
 }
 caught(run){try{run()}catch(error){return error}}
 execute(s){
  const {scope}=s,command=s.command=s.name()
  if(scope.editing&&!['repeat','if','let'].includes(command)){
   editors[scope.editing.mode](s,command,scope.editing)
   s.end();return
  }
  if(scope.depth&&topLevelOnly.has(command))s.failHead('SCOPE',command+' belongs at the top level','Move this declaration outside the block.')
  const handler=handlers.get(command)
  if(!handler)s.failHead('COMMAND','Unknown statement '+command,'Use a declaration, shape, repeat, if, use, assert or check.',this.suggest(command,[...handlers.keys()]))
  handler(s,command)
  s.end()
 }
 // Names from a failed row, including everything its block would have made.
 poison(s){
  const {prefix}=s.scope
  if(s.declared)this.poisoned.add(prefix+s.declared)
  const collect=row=>{
   const [head,name]=row.tokens
   if(head&&name&&declaring.has(head.v))this.poisoned.add(prefix+name.v)
   for(const inner of row.body||[])collect(inner)
   if(row.otherwise)collect(row.otherwise)
  }
  collect(s.row)
 }
 isPoisoned(name,prefix=''){
  for(const bad of this.poisoned)for(const full of prefix?[prefix+name,name]:[name])if(full===bad||full.startsWith(bad+'_')||bad.startsWith(full)&&full.endsWith('_'))return true
  return false
 }
 suggest(name,known){
  const near=known.map(key=>[distance(name,key),key]).filter(([d])=>d>0&&d<=Math.max(1,Math.floor(name.length/2.5))).sort((a,b)=>a[0]-b[0]).slice(0,3).map(([,key])=>key)
  return near.length?{didYouMean:near}:{}
 }
 // A block whose rows edit one object. The object is dropped if any row failed.
 edit(s,editing,rows=s.row.body){
  this.run(rows,{env:new Map(s.scope.env),local:new Set(),prefix:s.scope.prefix,suffix:s.scope.suffix,depth:s.scope.depth+1,editing})
  if(editing.failed)throw new Skipped()
  return editing
 }
 // Parts whose geometry must be final are tested after the whole source has run.
 defer(s,run){this.deferred.push({s,run,frame:null})}

 // --- Parts -----------------------------------------------------------------
 // hollow cab cab wall 3cm, or subtract hood hood [vent]: the result may keep the name of the part that it replaces.
 reuse(s){
  const [verb,out,...rest]=s.tokens;if(!out||!replacing.has(verb.v)||!rest.some(t=>t.v===out.v))return
  const {prefix,suffix,env,local,depth}=s.scope,id=prefix+out.v+suffix,part=this.parts.get(id);if(!part||this.consumed.has(id)||!this.nodes.has(id))return
  let n=1;while(this.ids.has(prefix+out.v+'__'+n+suffix))n++;const name=out.v+'__'+n,next=prefix+name+suffix,node=this.nodes.get(id)
  for(const map of [this.ids,this.parts,this.nodes,this.meshReports,this.solids])if(map.has(id)){const value=map.get(id);map.delete(id);map.set(next,value)}
  for(const table of [this.painted,this.surfaceSettings])if(Object.hasOwn(table,id)){table[next]=table[id];delete table[id]}
  part.id=next;node.id=next;local.delete(out.v);env.delete(out.v);if(!depth)this.rootNames.delete(out.v);env.set(name,part);for(const other of this.parts.values())if(other.on===id)other.on=id
  s.tokens=[verb,out,...rest.map(t=>t.v===out.v?{...t,v:name}:t)]
 }
 newId(s){
  const id=s.scope.prefix+s.declare()+s.scope.suffix
  if(this.ids.has(id))s.failHead('DUPLICATE','Duplicate part '+id,'Change the name or instance prefix.')
  if(this.order.length>=30000)s.failHead('LIMIT','Too many parts','Use at most 30000 parts. Repeat a part with place or scatter instead of building it again.')
  return id
 }
 addPart(s,node,v){
  s.bind(s.declared,v)
  this.ids.set(node.id,v);this.parts.set(node.id,v);this.nodes.set(node.id,node);this.order.push(v);this.scene.nodes.push(node)
 }
 count(s,triangles,hint='Reduce array counts or detail.'){
  this.triangles+=triangles
  if(this.triangles>5000000)s.failHead('LIMIT','Triangle budget exceeded',hint)
 }
 // The solid of a part that several panels lie on, kept as long as the part stays the same.
 solidOf(id,make){
  const node=this.nodes.get(id),key=node.mesh||node,place=JSON.stringify([node.pos,node.rot]),found=this.solids.get(id);if(found&&found.key===key&&found.place===place)return found.solid
  found?.solid.delete();this.solids.delete(id);const solid=make();this.solids.set(id,{key,place,solid});return solid
 }
 // Build some nodes, pass the model to `use` and release it.
 withModel(nodes,use){
  const model=build({...empty(),nodes})
  try{return use(model)}finally{model.dispose()}
 }
 // Give a derived part the finish of its source part or of a named material.
 paint(id,{material,source}={}){
  if(source){
   if(Object.hasOwn(this.painted,source))this.painted[id]=this.painted[source]
   if(Object.hasOwn(this.surfaceSettings,source))this.surfaceSettings[id]=this.surfaceSettings[source]
  }else if(material){
   if(this.styles.has(material))this.painted[id]=this.styles.get(material)
   if(this.materialSettings.has(material))this.surfaceSettings[id]=this.materialSettings.get(material)
  }
 }
 finishOf(id){
  const node=this.nodes.get(id)
  return Object.fromEntries(['color','rough','metal','glow'].filter(key=>Object.hasOwn(node,key)).map(key=>[key,node[key]]))
 }
 report(part,needProbe=false){
  if(!this.meshReports.has(part.id)||needProbe&&!this.probes.has(part.id))this.withModel([this.nodes.get(part.id)],model=>{
   const mesh=model.objects.get(part.id),result=topology(mesh,{allowInnerShells:part.kind==='boolean'})
   this.meshReports.set(part.id,result)
   if(needProbe&&result.watertight)this.probes.set(part.id,meshProbe(mesh))
  })
  return this.meshReports.get(part.id)
 }
 visibleMembers(group){return group.members.filter(part=>!this.consumed.has(part.id))}

 // --- Parameters ------------------------------------------------------------
 parameter(s,name,initial){
  if(!this.overrides.has(name))return initial
  this.usedOverrides.add(name)
  const given=this.overrides.get(name)
  let value
  if(typeof given==='number')value=isBare(initial)?quantity(given):{...initial,v:given}
  else if(typeof given==='string'&&/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?(?:mm|cm|m|deg)?$/.test(given)){
   value=parseNumber(given.replace(/^\+/,''))
   if(isBare(value)&&!isBare(initial))value={...initial,v:value.v}
  }
  if(!value||!Number.isFinite(value.v))s.fail('PARAM','Invalid override '+name,'Use a finite number, with a unit if needed, such as 168mm.')
  if(!shared(initial,value))s.fail('UNITS','Parameter '+name+' is '+describe(initial)+', got '+describe(value),'Give the override the same unit as the default.')
  return value
 }

 // --- Whole compilation -----------------------------------------------------
 compile(source){
  try{
   const rows=loadRows(source,this.errors,(name,from)=>this.readFile(name,from))
   const env=new Map([['pi',quantity(Math.PI)]])
   this.run(rows,{env,local:new Set(),prefix:'',suffix:'',depth:0,editing:null})
  }catch(error){
   if(!(error instanceof Diagnostic))throw error
   this.errors.add(error.report)
  }
  for(const {s,run,frame} of this.deferred)this.guard(()=>run(frame))
  this.checks.sort((a,b)=>(a.file||'').localeCompare(b.file||'')||a.line-b.line)
  for(const name of this.overrides.keys())if(!this.usedOverrides.has(name)&&!this.isPoisoned(name))
   this.guard(()=>problem(null,'PARAM','Unknown parameter '+name,'Choose '+[...this.params.keys()].join(', ')+'.',this.suggest(name,[...this.params.keys()])))
  return this.finish()
 }
 guard(run){
  try{return run()}catch(error){
   if(error instanceof Diagnostic)this.errors.add(error.report)
   else if(error instanceof Skipped)this.errors.skip()
   else throw error
  }
 }
 readFile(name,from){
  if(name.startsWith('std/')){
   const key=name.replace(/\.vo3$/,'')
   return Object.hasOwn(library,key)?{id:key,text:library[key]}:null
  }
  return this.options.readFile?.(name,from)||null
 }
 finish(){
  for(const {solid} of this.solids.values())solid.delete();this.solids.clear()
  const {scene,consumed,errors}=this
  scene.nodes=scene.nodes.filter(node=>!consumed.has(node.id))
  if(!scene.nodes.length&&!errors.size)this.guard(()=>problem(null,'EMPTY','No geometry','Declare at least one shape.'))
  this.finishCopies()
  this.finishMotion()
  this.finishAppearance()
  let summary
  if(scene.nodes.length)this.guard(()=>{
   let model
   try{model=build(scene)}
   catch(error){problem({line:this.parts.get(error.message.split(' ')[0])?.line},'GEOMETRY',error.message,'Check the affected part or reduce model size.')}
   summary=this.summarize(model)
   model.dispose()
  })
  if(summary&&!this.options.cad&&this.triangleBudget&&summary.triangles>this.triangleBudget.value)
   this.guard(()=>problem(this.triangleBudget.token,'TRIANGLE_BUDGET','Triangle budget exceeded','Use detail low or simplify repeated parts, then recompile.',{limit:this.triangleBudget.value,triangles:summary.triangles}))
  if(summary&&this.options.audit!==false)audit(this,summary)
  this.contacts.dispose()
  const result={scene,summary,checks:this.checks,parts:this.parts,nodes:this.nodes,stage:this.stage,editable:this.editable,warnings:this.warnings,compiler:this}
  if(!errors.size)return result
  const report=errors.report()
  if(this.warnings.length)report.warnings=this.warnings
  throw new CompileError(report,result)
 }
 // Parts that were copied are drawn at every place of a copy, and not where they were built.
 finishCopies(){
  for(const node of this.scene.nodes){
   const part=this.parts.get(node.id),items=this.prototypes.get(node.id)||part.kind==='decal'&&this.prototypes.get(part.on)
   if(!items)continue
   if(!this.prototypes.has(node.id))this.prototypes.set(node.id,items)
   const data=new Float32Array(items.length*10)
   items.forEach(({at,turn,scale},i)=>data.set([...at,...turn,...scale],10*i))
   node.copies={count:items.length,data:Buffer.from(data.buffer).toString('base64')}
   delete node.ground
  }
 }
 // A decal moves with the part it was pressed onto.
 followTargets(){
  for(const node of this.scene.nodes){
   const {kind,on,line}=this.parts.get(node.id)
   if(kind!=='decal'||this.attachments.has(node.id)||this.skinBinds.has(node.id))continue
   const holder=this.attachments.get(on)
   if(holder)this.attachments.set(node.id,{...holder,...(Object.hasOwn(holder,'part')?{part:node.id}:{}),...(Object.hasOwn(holder,'id')?{id:node.id}:{}),line})
   else if(this.skinBinds.has(on))this.guard(()=>problem({line},'DECAL',node.id+' lies on '+on+', which bends with a rig','Bind the decal too, with skin '+node.id+' to the same rig { auto }.',{parts:[node.id,on]}))
  }
 }
 finishMotion(){
  const {rigs,clips,attachments,skinBinds,scene}=this
  if(!rigs.size)return
  this.followTargets()
  const visible=new Set(scene.nodes.map(node=>node.id))
  for(const [id,bind] of [...attachments,...skinBinds])this.guard(()=>{
   if(visible.has(id))return
   attachments.delete(id);skinBinds.delete(id)
   problem({line:bind.line},'RIG','Bound part '+id+' was consumed by another operation','Bind the final visible part.',{part:id})
  })
  const markers=new Set()
  for(const rig of rigs.values())for(const chain of rig.ik||[])this.guard(()=>{
   const {marker}=chain
   if(!marker)return
   if(!visible.has(marker)||attachments.has(marker)||skinBinds.has(marker)||markers.has(marker)){
    delete chain.marker
    problem({line:chain.line},'RIG','IK marker must be a unique visible part without another motion binding','Choose a separate marker part.',{part:marker,chain:chain.id})
   }
   markers.add(marker)
  })
  scene.motion={rigs:[...rigs.values()],clips:[...clips.values()],attachments:[...attachments.values()],skins:[...skinBinds.values()]}
 }
 follows(node){return node.kind!=='mesh'||['sweep','loft','surface','patch','road','cloth'].includes(this.parts.get(node.id).kind)}
 finishAppearance(){
  this.placeSetting?.()
  const {scene,consumed,painted,surfaceSettings}=this,variants=new Map()
  for(const {id} of scene.nodes){
   const options=surfaceSettings[id]||{},key=textureKey(painted[id],options)
   if(key)variants.set(key,(options.texture||512)**2)
  }
  if([...variants.values()].reduce((sum,n)=>sum+n,0)>12*1024**2)
   this.guard(()=>problem(null,'TEXTURE_BUDGET','Procedural texture budget exceeded','Reduce texture resolution or reuse material definitions.'))
  for(const id of consumed){delete painted[id];delete surfaceSettings[id]}
  // Texture coordinates come last. Until here vertex numbers match the authored cages.
  for(const node of scene.nodes){
   const settings=surfaceSettings[node.id]||{},atlas=this.atlases.get(node.id)
   if(['decal','terrain','figure','fur','cloth','import'].includes(this.parts.get(node.id).kind)&&settings.image)continue // The picture is already in place.
   if(atlas)node.uv={atlas:atlas.margin}
   else if(settings.fit&&hasMaps(settings))node.uv={fit:true}
   // Results of cuts and blobs have no direction of their own. They keep the projection from six sides.
   else if(settings.tile)node.uv={tile:settings.tile,...(settings.wrap&&this.follows(node)?{wrap:true}:{})}
  }
  if(this.configured.size||this.styles.size||this.materialSettings.size||Object.keys(painted).length||Object.keys(surfaceSettings).length)scene.presentation={...this.stage,finishes:painted,surfaces:surfaceSettings}
  // Pictures that Vormo paints itself are made when a render or an export asks for them, and not for a check.
  if(this.images.size){scene.images={};for(const [name,data] of this.images){let text=typeof data==='function'?null:data.toString('base64');Object.defineProperty(scene.images,name,{enumerable:true,configurable:true,get:()=>text??=data().toString('base64')})}rememberOrigin(scene.images,this.images)}
 }
 summarize(model){
  const {rigs,clips,attachments,skinBinds,scene}=this
  const summary={ok:true,model:scene.name,parameters:Object.fromEntries(this.params),parts:scene.nodes.filter(node=>!node.hidden).length,triangles:model.summary.triangles,bounds:model.summary.bounds,checks:this.checks.length}
  if(this.copySets.length)Object.assign(summary,{copies:Object.fromEntries(this.copySets.map(set=>[set.id,set.count])),drawnTriangles:model.summary.drawn})
  if(!scene.motion)return summary
  const total=read=>[...rigs.values()].reduce((sum,rig)=>sum+read(rig),0)
  summary.motion={rigs:rigs.size,joints:total(rig=>rig.joints.length),clips:[...clips.values()].map(({id,rig,duration})=>({id,rig,duration})),attachments:attachments.size,skins:skinBinds.size}
  const correctives=[...skinBinds.values()].reduce((sum,skin)=>sum+(skin.correctives?.length||0),0),chains=total(rig=>rig.ik?.length||0)
  if(correctives)summary.motion.correctives=correctives
  if(chains)summary.motion.ikChains=chains
  return summary
 }
}

// options.readFile(name, from) returns {id, text} for an included file. options.audit false turns off warnings.
export function compile(source,settings={},options={}){
 return new Compiler(settings,options).compile(source)
}
