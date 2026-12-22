import {Quaternion} from 'three'
import {geometryKernel} from '../../boolean.js'
import {animalKinds,makeAnimal} from '../../figure/animal.js'
import {haircuts} from '../../figure/hair.js'
import {makePerson,personOptions} from '../../figure/person.js'
import {performClip} from '../../figure/act.js'
import {makeBodies,swayClip} from '../../figure/sway.js'
import {png} from '../../pixels.js'
import {makeRig} from '../../rig.js'

// The same person or animal is built only once while a program runs, for example by an MCP client that checks again and again.
const kept=new Map()
function once(key,make){
 if(!kept.has(key)){if(kept.size>=8)kept.delete(kept.keys().next().value);kept.set(key,make())}
 return kept.get(key)
}
export const topLevel=['person','animal','act']
const lengths=['height'],plain=['female','weight','muscle','age','head','eyes','jaw','nose','lips','cheeks','sleeves','legs','beard','curl','length','skirt'],colors={skin:'skin',hair:'hair',iris:'iris',lipstick:'lipColor',shirt:'shirt',trousers:'trousers',shoes:'shoeColor',skirt_color:'skirtColor',nails:'nails'}
const ranges={height:[.3,3],female:[0,1],weight:[0,1],muscle:[0,1],age:[2,95],head:[.7,2.6],eyes:[.7,1.8],sleeves:[.1,1],legs:[.2,1],length:[.2,2],skirt:[.15,1]}
// person hero height 1.75m female 1 age 25 skin #c98f6b shirt #2a5d8f
function person(s){
 const {c}=s,id=s.scope.prefix+s.declare()+s.scope.suffix,o={},seen=new Set(),place={}
 let detail=c.density||'standard'
 if([...c.ids.keys()].some(name=>name===id||name.startsWith(id+'_')))s.failHead('DUPLICATE','Duplicate name '+id,'Change the name.')
 while(s.peek()){
  const t=s.tok(),key=s.name()
  if(seen.has(key))s.fail('CLAUSE','Duplicate '+key,'Set each option once.',{},t)
  seen.add(key)
  if(readPlace(s,key,place))continue
  if(key==='haircut'){o.haircut=s.name();if(!Object.hasOwn(haircuts,o.haircut))s.fail('CLAUSE','Unknown haircut '+o.haircut,'Use '+Object.keys(haircuts).join(', ')+'.',c.suggest(o.haircut,Object.keys(haircuts)),t);continue}
  if(key==='barefoot'){o.shoes=false;continue}
  if(key==='detail'){detail=s.name();if(!['low','standard','high'].includes(detail))s.fail('DETAIL','Unknown detail '+detail,'Use low, standard or high.',{},t);continue}
  if(Object.hasOwn(colors,key)){if(!s.peek().startsWith('#'))s.fail('COLOR',key+' needs a color','Write '+key+' #c98f6b.');o[colors[key]]=s.take().v;continue}
  const all=[...lengths,...plain,...Object.keys(colors),'detail','barefoot','haircut','at','facing']
  if(!lengths.includes(key)&&!plain.includes(key))s.fail('CLAUSE','Unknown option '+key,'Use '+all.join(', ')+'.',c.suggest(key,all),t)
  o[key==='length'?'hairLength':key]=lengths.includes(key)?s.length():s.number()
  const [low,high]=ranges[key]||[0,1]
  const given=o[key==='length'?'hairLength':key]
  if(!(given>=low&&given<=high))s.fail('RANGE','Invalid '+key,'Use '+low+' to '+high+(key==='height'?' metres':'')+'.',{value:given},t)
 }
 const made=once(JSON.stringify(['person',o,detail]),()=>makePerson(geometryKernel(),o,detail)),placed=moveFigure(made,place),dials=made.dials.map(name=>({id:name,parent:null,point:[0,0,0],axis:[0,1,0],limits:[0,1],kind:'dial'})),rig=makeRig(id,[...placed.joints,...dials])
 c.rigs.set(id,rig);s.bind(s.declared)
 for(const part of placed.parts)addFigurePart(s,id,rig,part)
 const at=name=>made.joints.find(joint=>joint.id===name).point
 const unscaled=p=>[p[0]/made.scale,p[1]/made.scale-made.sole,p[2]/made.scale]
 c.figures.set(id,{place,sway:made.sway.map(set=>({...set,room:set.kind==='skirt'?.026:.02,skin:skinOf(made,set.kind),bodies:makeBodies(set.shapes,{toLocal:unscaled,scale:made.scale})})),rig:makeRig(id,[...made.joints,...dials]),size:o.height??personOptions.height,legLength:at('hip_left')[1]-at('ankle_left')[1]*.3,legs:['left','right'].map((name,k)=>{
  const ankle=at('ankle_'+name),toes=at('toes_'+name),scale=made.scale
  return {upper:'hip_'+name,lower:'knee_'+name,foot:'ankle_'+name,toe:'toes_'+name,phase:{walk:k*.5,run:k*.5},ground:[ankle[0],0,ankle[2]],heel:[ankle[0],0,ankle[2]-5*scale],ball:[toes[0],0,toes[2]]}
 })})
}
// animal rex dog height 60cm color #b98a56
function animal(s){
 const {c}=s,id=s.scope.prefix+s.declare()+s.scope.suffix,t=s.tok(),kind=s.name(),o={},place={},kinds=Object.keys(animalKinds),usual={dog:.58,wolf:.78,fox:.38,cat:.26,horse:1.6,cow:1.4,deer:1.1}
 if(!Object.hasOwn(animalKinds,kind))s.fail('CLAUSE','Unknown animal '+kind,'Use '+kinds.join(', ')+'.',c.suggest(kind,kinds),t)
 let detail=c.density||'standard'
 while(s.peek()){
  const t=s.tok(),key=s.name()
  if(readPlace(s,key,place))continue
  if(key==='height'){o.height=s.length();if(!(o.height>=.05&&o.height<=5))s.fail('RANGE','Invalid height','Use the height of the shoulder, from 5cm to 5m.',{},t)}
  else if(key==='detail'){detail=s.name();if(!['low','standard','high'].includes(detail))s.fail('DETAIL','Unknown detail '+detail,'Use low, standard or high.',{},t)}
  else if(['color','under','eye','spots','stripes','mask','sock','mane'].includes(key)){if(s.eat('none'))o[key]=null;else if(s.peek().startsWith('#'))o[key]=s.take().v;else s.fail('COLOR',key+' needs a color','Write '+key+' #b98a56, or '+key+' none.')}
  else s.fail('CLAUSE','Unknown option '+key,'Use height, at, facing, color, under, spots, stripes, mask, sock, mane, eye or detail.',{},t)
 }
 o.height??=usual[kind]
 const made=once(JSON.stringify([kind,o,detail]),()=>makeAnimal(geometryKernel(),kind,o,detail)),placed=moveFigure(made,place),rig=makeRig(id,placed.joints)
 c.rigs.set(id,rig);s.bind(s.declared)
 for(const part of placed.parts)addFigurePart(s,id,rig,part)
 c.figures.set(id,{...made,nose:mover(place).move(made.nose),place,rig:makeRig(id,made.joints)})
}
// act hello on hero duration 4 { walk speed 1.3, wave right from 1 to 3, say "Hello" from .5, face smile .7 from 0 to 4 } with one action per line
function act(s){
 const {c}=s,id=s.declare()
 s.take('on')
 const token=s.tok(),name=s.name(),figure=c.figures.get(name)
 if(!figure){s.checkPoison(name);s.fail('UNBOUND',name+' is not a person or animal','Declare it first, such as person '+name+'.',c.suggest(name,[...c.figures.keys()]),token)}
 s.take('duration')
 const duration=s.number()
 if(!(duration>0&&duration<=60))s.failHead('RIG','Invalid duration','Use up to 60 seconds.')
 s.end()
 if(c.clips.size>=64)s.failHead('LIMIT','Clip budget exceeded','Use at most 64 clips.')
 const editing=c.edit(s,{mode:'act',figure,rig:figure.rig,duration,actions:[]})
 try{let made=performClip({id,rig:editing.rig,figure,duration,actions:editing.actions,line:s.head.line});if(figure.sway?.length)made=swayClip(editing.rig,made,figure.sway);c.clips.set(id,moveClip(made,figure.place))}
 catch(error){if(!error.details)throw error;s.failHead('RIG',error.message,'Change the actions or the duration.',error.details)}
 s.bind(id)
}
const moves=['walk','run','trot','gallop'],faces=['smile','frown','pucker','wide','brow_up','brow_down','blink_left','blink_right','press']
function actRow(s,command,editing){
 const {duration,figure}=editing,four=figure.legs.length===4,known=[...(four?['walk','trot','gallop']:['walk','run','wave','reach','say','face']),'jump','idle','nod','look','stare'],action={kind:command,line:s.head.line}
 if(!known.includes(command))s.failHead('COMMAND','Unknown action '+command,'Use '+known.join(', ')+'.',s.c.suggest(command,known))
 if(moves.includes(command)){
  if(editing.actions.some(other=>moves.includes(other.kind)||other.kind==='jump'))s.failHead('RIG','Only one way to move fits in a clip','Make two clips.')
  const usual=four?{walk:.9,trot:2.2,gallop:5}[command]*Math.sqrt(figure.legLength/.5):command==='run'?3.2:1.3
  action.speed=usual
  while(s.peek()){const t=s.tok(),key=s.name();if(key==='speed'){const q=s.expression();action.speed=q.v}else if(key==='inplace')action.inplace=true;else s.fail('CLAUSE','Unknown option '+key,'Use speed 1.3 (metres per second) or inplace.',{},t)}
  if(!(action.speed>.05&&action.speed<(four?16:9)))s.failHead('RANGE','Invalid speed','Use metres per second, such as 1.3 for a walk and 3.5 for a run.')
 }else if(command==='say'){
  action.text=s.string('the words');action.from=0;action.pace=1
  while(s.peek()){const t=s.tok(),key=s.name();if(key==='from')action.from=s.number();else if(key==='pace')action.pace=s.number();else s.fail('CLAUSE','Unknown option '+key,'Use from or pace.',{},t)}
  if(!(action.pace>=.3&&action.pace<=3)||!action.text.trim())s.failHead('RANGE','Invalid speech','Write say "Hello" from .5 pace 1.')
 }else{
  if(command==='wave'||command==='reach')action.side=['left','right'].includes(s.peek())?s.name():'right'
  if(command==='face'){const t=s.tok();action.shape=s.name();if(!faces.includes(action.shape))s.fail('RIG','Unknown expression '+action.shape,'Use '+faces.join(', ')+'.',s.c.suggest(action.shape,faces),t);action.amount=s.peek()&&s.peek()!=='from'&&s.peek()!=='to'?s.number():1}
  if(command==='look'||command==='reach'){
   // The point is given in the scene. The clip is made before the figure is moved.
   s.take('at');const world=s.lengths(3),{at=[0,0,0],facing=0}=figure.place,p=world.map((x,k)=>x-at[k])
   action.point=mover({facing:-facing}).spin(p)
  }
  action.from=0;action.to=duration
  while(s.peek()){
   const t=s.tok(),key=s.name()
   if(key==='from'||key==='at')action.from=s.number()
   else if(key==='to')action.to=s.number()
   else if(key==='height'&&command==='jump')action.height=s.length()
   else s.fail('CLAUSE','Unknown option '+key,'Use from and to in seconds'+(command==='jump'?', or height 40cm':'')+'.',{},t)
  }
  if(command==='jump'){
   action.height??=.35*figure.size/1.75;action.to=action.from+.42+2*Math.sqrt(2*action.height/9.81)+.52
   if(!(action.height>0&&action.height<figure.size))s.failHead('RANGE','Invalid jump height','Use a height such as 40cm.')
   if(action.to>duration)s.failHead('RIG','The jump does not fit into the clip','It needs '+(Math.round((action.to-action.from)*100)/100)+' seconds after its start.')
   if(editing.actions.some(other=>moves.includes(other.kind)))s.failHead('RIG','Only one way to move fits in a clip','Make two clips.')
  }
  if(!(action.from>=0&&action.to<=duration+1e-9&&action.from<action.to))s.failHead('RIG','Invalid time range','Use from and to inside the clip.',{duration})
 }
 editing.actions.push(action)
}
// Points of the hanging part, to check that they stay outside the body while a clip is made.
function skinOf(made,kind){
 const part=made.parts.find(part=>part.id===kind);if(!part?.skin)return null
 const count=part.mesh.position.length/3,every=Math.max(1,Math.floor(count/1500)),rows=[];for(let i=0;i<count;i+=every)rows.push(i)
 return {points:rows.map(i=>part.mesh.position.slice(3*i,3*i+3)),indices:rows.map(i=>part.skin.indices.slice(4*i,4*i+4)),weights:rows.map(i=>part.skin.weights.slice(4*i,4*i+4))}
}
// Where a figure stands and which way it looks. Everything is made at the origin, facing +Z, and moved afterwards.
function readPlace(s,key,place){
 if(key==='at'){place.at=s.lengths(3);return true}
 if(key==='facing'){place.facing=s.angle();return true}
 return false
}
const mover=({at=[0,0,0],facing=0})=>{const c=Math.cos(facing*Math.PI/180),n=Math.sin(facing*Math.PI/180),spin=([x,y,z])=>[c*x+n*z,y,c*z-n*x];return {still:!facing&&at.every(x=>x===0),spin,move:p=>spin(p).map((x,k)=>x+at[k]),q:[0,Math.sin(facing*Math.PI/360),0,Math.cos(facing*Math.PI/360)]}}
function moveFigure(made,place){
 const {still,spin,move}=mover(place)
 if(still)return made
 const triples=(list,run)=>{const out=new Array(list.length);for(let i=0;i<list.length;i+=3){const p=run([list[i],list[i+1],list[i+2]]);out[i]=p[0];out[i+1]=p[1];out[i+2]=p[2]}return out}
 return {...made,joints:made.joints.map(joint=>({...joint,point:move(joint.point),axis:spin(joint.axis),...(joint.tip?{tip:move(joint.tip)}:{})})),
  parts:made.parts.map(part=>({...part,mesh:{...part.mesh,position:triples(part.mesh.position,move),normal:triples(part.mesh.normal,spin)},...(part.shapes?{shapes:part.shapes.map(({id,run})=>({id,run:p=>{const d=run(p);return d&&spin(d)}}))}:{})}))}
}
// A clip is made for a figure at the origin. Turn its free movements along with the figure.
function moveClip(clip,place){
 const {still,spin,move,q}=mover(place)
 if(still)return clip
 const f=new Quaternion(...q),back=f.clone().invert()
 return {...clip,contacts:clip.contacts.map(contact=>({...contact,point:move(contact.point)})),tracks:clip.tracks.map(track=>({...track,keys:track.keys.map(key=>key.turn?{...key,turn:f.clone().multiply(new Quaternion(...key.turn)).multiply(back).toArray()}:key.offset?{...key,offset:spin(key.offset)}:key)}))}
}
const painted=new WeakMap()
const pictureOf=picture=>()=>{if(!painted.has(picture)){const {width,height,rgb}=typeof picture==='function'?picture():picture;painted.set(picture,png(width,height,rgb))}return painted.get(picture)}
export function addFigurePart(s,id,rig,{id:name,mesh,rest,shaped=rest,look,joint,skin,shapes=[]}){
 const {c}=s,key=id+'_'+name,node={kind:'mesh',id:key,mesh,color:look.picture?'#ffffff':look.color,metal:0,rough:look.rough,...(look.double?{doubleSided:true}:{})}
 c.count(s,mesh.index.length/3,'Use detail low.')
 const box=c.withModel([node],model=>c.boundsOf(model.box(model.root)))
 const part={id:key,line:s.head.line,kind:'figure',figure:id,...box}
 c.ids.set(key,part);c.parts.set(key,part);c.nodes.set(key,node);c.order.push(part);c.scene.nodes.push(node)
 const settings={...(look.coat?{coat:look.coat}:{}),...(look.scatter?{scatter:.002}:{})}
 if(look.picture){const image='figure:'+key;c.images.set(image,pictureOf(look.picture));settings.image=image;settings.fit=true}
 for(const [from,to] of [['relief','normal'],['gloss','roughness']])if(look[from]){const image='figure:'+key+':'+to;c.images.set(image,pictureOf(look[from]));settings[to]=image;if(from==='gloss')node.rough=1}
 if(Object.keys(settings).length)c.surfaceSettings[key]=settings
 if(look.scatter)c.painted[key]='skin'
 if(joint){c.attachments.set(key,{part:key,rig:id,joint,line:s.head.line});return}
 const made=shapes.map(({id:shape,run})=>makeShape(shape,run,{...mesh,rest:shaped},part)).filter(Boolean),used=new Set(skin.indices.filter((_,i)=>skin.weights[i]>0))
 c.skinBinds.set(key,{part:key,rig:id,...skin,summary:{vertices:mesh.position.length/3,mixedVertices:0,maxNormalizationError:0,usedJoints:[...used].map(i=>rig.joints[i].id),overrides:0},...(made.length?{correctives:made}:{}),line:s.head.line})
}
// Turn a movement of the skin into a shape that a dial drives. Normals follow the moved triangles.
function makeShape(id,run,mesh,part){
 const count=mesh.position.length/3,vertices=[],offsets=[],moved=Float64Array.from(mesh.position)
 let most=0
 for(let i=0;i<count;i++){
  const d=run(mesh.rest[i])
  if(!d)continue
  const size=Math.hypot(...d);if(size<1e-6)continue
  most=Math.max(most,size);vertices.push(i);offsets.push(...d);for(let k=0;k<3;k++)moved[3*i+k]+=d[k]
 }
 if(!vertices.length)return null
 const before=vertexNormals(mesh.position,mesh.index),after=vertexNormals(moved,mesh.index),normals=[]
 for(const i of vertices)for(let k=0;k<3;k++)normals.push(after[3*i+k]-before[3*i+k])
 return {id,line:part.line,driver:id,from:0,to:1,edits:[],maxDisplacementM:most,vertices,offsets,normals}
}
function vertexNormals(p,index){
 const n=new Float64Array(p.length)
 for(let i=0;i<index.length;i+=3){
  const [a,b,c]=[3*index[i],3*index[i+1],3*index[i+2]],ux=p[b]-p[a],uy=p[b+1]-p[a+1],uz=p[b+2]-p[a+2],vx=p[c]-p[a],vy=p[c+1]-p[a+1],vz=p[c+2]-p[a+2],x=uy*vz-uz*vy,y=uz*vx-ux*vz,z=ux*vy-uy*vx
  for(const o of [a,b,c]){n[o]+=x;n[o+1]+=y;n[o+2]+=z}
 }
 for(let i=0;i<n.length;i+=3){const l=Math.hypot(n[i],n[i+1],n[i+2])||1;n[i]/=l;n[i+1]/=l;n[i+2]/=l}
 return n
}
export const rows={act:actRow}
export const commands={person,animal,act}
