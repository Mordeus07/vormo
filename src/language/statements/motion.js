import {Euler,Quaternion} from 'three'
import {makeClip,makeRig,makeSkin} from '../../rig.js'
import {easings} from '../../easing.js'
import {makeCorrective,maxCorrectives} from '../../corrective.js'
import {Diagnostic,Skipped} from '../diagnostics.js'
import {brushRow} from './sculpting.js'

export const topLevel=['rig','clip','skin','correct']

const guarded=run=>(s,command)=>{
 try{return run(s,command)}catch(error){
  if(error instanceof Diagnostic||error instanceof Skipped||!error.details)throw error
  s.failHead('RIG',error.message,'Inspect the joint hierarchy, clip keys or skin weights.',error.details)
 }
}
export function readEase(s){
 if(!s.eat('ease'))return {}
 const ease=s.name()
 if(!easings.includes(ease))s.failHead('RIG','Unknown animation easing '+ease,'Use linear, in, out or inOut.')
 return ease==='linear'?{}:{ease}
}
const readRig=s=>s.find(s.c.rigs,'rig','Declare the rig first.')
const readJoint=(s,rig)=>s.suffixed(s.name(),id=>rig.joints.some(joint=>joint.id===id))

function rig(s){
 const id=s.declare(),{c}=s
 s.end()
 if(c.rigs.size>=32)s.failHead('LIMIT','Rig budget exceeded','Use at most 32 rigs.')
 const editing=c.edit(s,{mode:'rig',joints:[],chains:[]}),value=makeRig(id,editing.joints,editing.chains)
 s.bind(id)
 c.rigs.set(id,value)
}
function rigRow(s,command,editing){
 const known=id=>editing.joints.some(joint=>joint.id===id),{suffix}=s.scope,{line}=s.head
 if(command==='ik'){
  const id=s.declare()+suffix
  s.take('root');const root=s.suffixed(s.name(),known)
  s.take('mid');const mid=s.suffixed(s.name(),known)
  s.take('tip');const tip=s.lengths(3)
  s.take('bend');const bend=s.name(),tolerance=s.eat('within')?s.length():.0001
  const marker=s.eat('marker')?s.ref().id:null
  editing.chains.push({id,root,mid,tip,bend,tolerance,marker,line});return
 }
 if(command==='chain'){
  // chain arm from shoulder to wrist tip (x,y,z) within 1mm
  const id=s.declare()+suffix;s.take('from');const first=s.suffixed(s.name(),known);s.take('to');const last=s.suffixed(s.name(),known);s.take('tip')
  const tip=s.lengths(3),tolerance=s.eat('within')?s.length():.001
  editing.chains.push({id,first,last,tip,tolerance,line});return
 }
 if(command==='dial'){
  // A dial moves nothing by itself. It drives shapes, such as a smile.
  const id=s.declare()+suffix,limits=s.eat('limits')?s.numbers(2):[0,1]
  editing.joints.push({id,parent:null,point:[0,0,0],axis:[0,1,0],limits,line,kind:'dial'});return
 }
 if(command!=='joint'&&command!=='slide')s.failHead('RIG','Expected a joint, slide, dial or IK row','Declare a joint or define a two-joint IK chain.')
 const id=s.declare()+suffix,parent=s.eat('parent')?s.suffixed(s.name(),known):null
 s.take('at');const point=s.lengths(3)
 if(command==='joint'&&(s.peek()==='ball'||s.peek()==='free')){
  const kind=s.name(),limit=s.eat('limit')?s.angle():180,tip=s.eat('tip')?s.lengths(3):null
  editing.joints.push({id,parent,point,axis:[0,1,0],limits:[0,limit],line,kind,...(tip?{tip}:{})});return
 }
 s.take('axis');const axis=s.directions()
 s.take('limits');const limits=command==='slide'?s.lengths(2):s.angles(2)
 const tip=s.eat('tip')?s.lengths(3):null
 editing.joints.push({id,parent,point,axis,limits,line,...(command==='slide'?{kind:'slide'}:{}),...(tip?{tip}:{})})
}
function clip(s){
 const id=s.declare(),{c}=s
 s.take('on')
 const target=readRig(s)
 s.take('duration')
 const duration=s.number()
 s.end()
 if(c.clips.size>=512)s.failHead('LIMIT','Clip budget exceeded','Use at most 512 clips.')
 const editing=c.edit(s,{mode:'clip',rig:target,keys:[],targets:[]}),value=makeClip(id,target,duration,editing.keys,editing.targets)
 s.bind(id)
 c.clips.set(id,value)
}
function clipRow(s,command,editing){
 const {line}=s.head
 if(command==='target'){
  const chain=s.suffixed(s.name(),id=>[...(editing.rig.ik||[]),...(editing.rig.chains||[])].some(value=>value.id===id))
  s.take('at');const time=s.number()
  s.take('point');const point=s.lengths(3)
  editing.targets.push({chain,time,point,line,...readEase(s)});return
 }
 if(command!=='key')s.failHead('RIG','Expected a key or target row','Key a joint angle, distance or IK target.')
 const joint=readJoint(s,editing.rig)
 s.take('at')
 const time=s.number(),property=s.name()
 const read={angle:()=>s.angle(),distance:()=>s.length(),value:()=>s.number(),offset:()=>s.lengths(3),turn:()=>new Quaternion().setFromEuler(new Euler(...s.angles(3).map(a=>a*Math.PI/180))).toArray()}[property]
 if(!read)s.failHead('RIG','Unknown key value '+property,'Use angle for a joint, distance for a slide, turn (x,y,z) for a ball, offset (x,y,z) for a free joint and value for a dial.')
 editing.keys.push({joint,time,[property]:read(),line,...readEase(s)})
}
function ensureFree(s,part){
 if(s.c.attachments.has(part.id)||s.c.skinBinds.has(part.id))s.failHead('RIG','Part already has a motion binding','Use a rigid attachment or one skin binding for each part.',{part:part.id})
}
function attach(s){
 const {c}=s,target=s.peek()==='['?s.partList():[s.ref({group:true})].flatMap(part=>part.group?c.visibleMembers(part):part)
 for(const part of target)ensureFree(s,part)
 s.take('to')
 const to=readRig(s)
 s.take('.')
 const joint=readJoint(s,to)
 s.end()
 if(!to.joints.some(j=>j.id===joint))s.failHead('RIG','Unknown joint '+joint,'Use a joint ID from the selected rig.',c.suggest(joint,to.joints.map(j=>j.id)))
 for(const part of target)c.attachments.set(part.id,{part:part.id,rig:to.id,joint,line:s.head.line})
}
function skin(s){
 const {c}=s,part=s.ref()
 ensureFree(s,part)
 s.take('to')
 const to=readRig(s)
 s.end()
 const editing=c.edit(s,{mode:'skin',rig:to,blend:null,overrides:[]})
 c.withModel([c.nodes.get(part.id)],model=>c.skinBinds.set(part.id,{...makeSkin(part.id,to,model.objects.get(part.id),editing.blend,editing.overrides),line:s.head.line}))
}
function skinRow(s,command,editing){
 const {line}=s.head
 if(command==='blend'){
  if(editing.blend)s.failHead('RIG','Duplicate blend row','Use one default blend per skin.')
  const a=readJoint(s,editing.rig),b=readJoint(s,editing.rig)
  s.take('along');const axis=s.name()
  s.take('from');const start=s.length()
  s.take('to');const end=s.length()
  editing.blend={a,b,axis,start,end,line}
 }else if(command==='auto'){
  if(editing.blend)s.failHead('RIG','Duplicate blend row','Use one default blend per skin.')
  s.take('blend')
  editing.blend={auto:s.length(),line}
 }else if(command==='vertex'){
  const vertex=s.number()
  s.take('weights')
  const influences=s.tuple(null,'[',']',()=>{
   s.take('(')
   const joint=readJoint(s,editing.rig)
   s.take(',')
   const weight=s.number()
   s.take(')')
   return [joint,weight]
  })
  editing.overrides.push({vertex,influences,line})
 }else s.failHead('RIG','Expected an auto, blend or vertex weight row','Use auto or blend for the default weights and vertex for an override.')
}
function correct(s){
 const {c}=s,id=s.declare()
 s.take('on')
 const part=s.ref(),bound=c.skinBinds.get(part.id)
 if(!bound){
  s.checkPoison(part.id)
  s.failHead('RIG','Part has no skin to correct','Bind the part with skin first.',{part:part.id})
 }
 const to=c.rigs.get(bound.rig)
 s.take('drive');const driver=readJoint(s,to),kind=to.joints.find(joint=>joint.id===driver)?.kind,value=()=>kind==='slide'?s.length():kind==='dial'?s.number():s.angle()
 s.take('from');const from=value()
 s.take('to');const end=value(),{ease}=readEase(s)
 s.end()
 const list=bound.correctives||[]
 if(list.length>=maxCorrectives)s.failHead('LIMIT','Corrective budget exceeded','Use at most '+maxCorrectives+' corrective shapes per part.')
 const {edits}=c.edit(s,{mode:'correct',edits:[]})
 c.withModel([c.nodes.get(part.id)],model=>{
  const shape=makeCorrective({id,rig:to,skin:bound,mesh:model.objects.get(part.id),faces:c.editable.get(part.id)?.faces,driver,from,to:end,ease:ease||null,edits,line:s.head.line})
  s.bind(id)
  bound.correctives=[...list,shape]
 })
}
function correctRow(s,command,editing){
 const edit={operation:command,line:s.head.line}
 if(command==='preserve'){s.take('volume');edit.value=s.eat('strength')?s.number():1}
 else if(['move','inflate','smooth'].includes(command))Object.assign(edit,brushRow(s,command))
 else s.failHead('RIG','Unknown corrective edit '+command,'Use preserve volume, move, inflate or smooth.')
 editing.edits.push(edit)
}
export const rows={rig:rigRow,clip:clipRow,skin:skinRow,correct:correctRow}
export const commands=Object.fromEntries(Object.entries({rig,clip,attach,skin,correct}).map(([name,run])=>[name,guarded(run)]))
