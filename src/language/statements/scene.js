import {finishes,looks,rig} from '../../looks.js'
import {detailLevels} from '../../core.js'
import {readEnvironment,readImage} from '../images.js'
import {patterns} from '../../maps.js'
import {settings} from '../../setting.js'
import {UnwrapError} from '../../uv.js'

export const topLevel=['detail','budget','look','light','shadows','ground','camera','ambient','exposure','ao','sky','environment','setting']

function once(s,key){
 const {configured}=s.c
 if(configured.has(key))s.failHead('DUPLICATE','Duplicate '+key,'Specify this setting only once.')
 configured.add(key)
}
function range(s,value,low,high){
 if(value<low||value>high)s.failHead('RANGE',s.command+' value outside range','Use '+low+' to '+high+'.',{value})
 return value
}
function look(s){
 if(s.c.configured.size)s.failHead('ORDER','Preset after lighting settings','Place look before the other appearance settings.')
 once(s,'look')
 const key=s.name()
 if(!Object.hasOwn(looks,key))s.failHead('LOOK','Unknown look '+key,'Try '+Object.keys(looks).join(', '))
 s.c.stage=rig(key)
}
function light(s){
 const role=s.name(),{stage}=s.c
 if(!Object.hasOwn(stage.lights,role))s.failHead('LIGHT','Unknown role '+role,'Use key, fill or rim.')
 once(s,'light '+role)
 const lamp=stage.lights[role]
 let any=false
 if(s.peek().startsWith('#')){lamp.color=s.take().v;any=true}
 while(s.peek()){
  const key=s.name()
  once(s,role+' '+key);any=true
  if(key==='power')lamp.power=range(s,s.number(),0,30)
  else if(key==='size')lamp.size=range(s,s.number(),.01,1.5)
  else if(key==='from'){
   lamp.from=s.directions()
   if(Math.hypot(...lamp.from)<1e-8||lamp.from.some(x=>Math.abs(x)>1e6))s.failHead('LIGHT','Invalid direction','Supply a nonzero vector of reasonable length, e.g. (-3,4,2).')
  }else s.failHead('LIGHT','Unknown modifier '+key,'Use power, size or from.')
 }
 if(!any)s.failHead('LIGHT','Missing light settings','Give a tint, power, size or direction.')
}
// setting garage or setting table #6b4226: a place for the picture. What the model sets itself has priority.
function setting(s){
 once(s,'setting')
 const {c}=s,kind=s.name()
 if(!Object.hasOwn(settings,kind))s.failHead('SETTING','Unknown setting '+kind,'Use '+Object.keys(settings).join(', ')+'.',c.suggest(kind,Object.keys(settings)))
 const color=s.peek()?.startsWith('#')?s.take().v:null,usual=settings[kind]
 c.placeSetting=()=>{
  const {stage,configured}=c,free=key=>!configured.has(key),own=[]
  if(free('camera')){stage.camera=[...usual.camera];stage.lens=usual.lens;stage.aperture=usual.aperture}
  // A camera of its own keeps the soft background of the place, sharp on what stands in the middle of the picture.
  else if(stage.aperture===undefined&&usual.aperture<8){stage.aperture=usual.aperture;stage.sharpFront=true}
  if(kind==='portrait'&&!stage.focusOn)stage.sharpFront=true
  if(free('ambient'))stage.ambient=usual.ambient
  for(const [role,lamp] of Object.entries(usual.lights))if(free('light '+role)&&free('sky')&&free('environment')){stage.lights[role]={...stage.lights[role],...lamp,from:[...lamp.from]};own.push(role)}
  if(usual.sky&&free('sky')&&free('environment')&&!['key','fill','rim'].some(role=>configured.has('light '+role))){stage.sky={...usual.sky};own.push('sky')}
  stage.setting={kind,...(color?{color}:{}),own}
 }
}
function shadows(s){
 once(s,'shadows')
 const key=s.name()
 if(!['soft','hard','off'].includes(key))s.failHead('SHADOW','Unknown shadow mode','Use soft, hard or off.')
 s.c.stage.shadows=key
}
// camera (30,16) lens 50 aperture 2.8 focus label
function camera(s){
 once(s,'camera')
 const {stage}=s.c
 if(s.eat('from')){
  // A camera at a place in the scene, for streets and rooms.
  const from=s.lengths(3);s.take('to')
  const to=s.lengths(3),d=from.map((x,i)=>x-to[i]),far=Math.hypot(...d)
  if(far<1e-6)s.failHead('CAMERA','The camera looks at itself','Give two different points.')
  stage.eye=[from,to];stage.camera=[Math.atan2(d[0],d[2])*180/Math.PI,Math.max(0,Math.asin(d[1]/far)*180/Math.PI)]
 }else{
  const [azimuth,elevation]=s.angles(2)
  stage.camera=[range(s,azimuth,-360,360),range(s,elevation,0,90)]
 }
 while(s.peek()){
  const t=s.tok(),key=s.name()
  if(key==='lens'){const q=s.expression();stage.lens=range(s,q.l===1?q.v*1000:q.v,12,600)}
  else if(key==='aperture')stage.aperture=range(s,s.number(),.7,64)
  else if(key==='focus'){
   // The part may come later in the source.
   const name=s.name(),index=s.index()
   s.c.defer(s,()=>{const part=s.c.ids.get(name+index);if(!part||part.group)s.fail('CAMERA','Unknown part '+name+index,'Focus on one part.',s.c.suggest(name+index,[...s.c.parts.keys()]),t);stage.focusOn=part.id})
  }else s.fail('CAMERA','Unknown camera option '+key,'Use lens 50, aperture 2.8 or focus part.',{},t)
 }
}
// sky (azimuth,elevation) haze 3 replaces the studio lights by the sun and a clear sky.
function sky(s){
 once(s,'sky')
 const [azimuth,elevation]=s.angles(2)
 let haze=2.5
 let air,clouds
 while(s.peek()){
  const t=s.tok(),key=s.name()
  if(key==='clouds')clouds=range(s,s.number(),0,1)
  else if(key==='haze')haze=range(s,s.number(),2,10)
  else if(key==='air')air=range(s,s.length(),.1,1e6)
  else s.fail('LIGHT','Unknown sky option '+key,'Use haze 3, clouds .4, or air 2000m for mist in the distance.',{},t)
 }
 s.c.stage.sky={sun:[range(s,azimuth,-360,360),range(s,elevation,1,90)],haze,...(clouds?{clouds}:{}),...(air?{air}:{})}
}
// environment "studio.hdr" turn 90 power 1
function environment(s){
 once(s,'environment')
 const setting={image:readEnvironment(s)}
 while(s.peek()){
  const t=s.tok(),key=s.name()
  if(key==='turn')setting.turn=s.angle()
  else if(key==='power')setting.power=range(s,s.number(),0,100)
  else s.fail('LIGHT','Unknown environment option '+key,'Use turn or power.',{},t)
 }
 s.c.stage.environment=setting
}
function ground(s){
 once(s,'ground')
 if(s.eat('none')){s.c.stage.floor=false;return}
 if(!s.peek().startsWith('#'))s.fail('COLOR','Missing ground color','Use ground #rrggbb, or ground none for a landscape without a studio floor.')
 s.c.stage.ground=s.take().v
}
const level=(key,low,high)=>s=>{once(s,key);s.c.stage[key]=range(s,s.number(),low,high)}
function detail(s){
 const {c}=s
 if(c.density!==undefined||c.scene.nodes.length)s.failHead('DETAIL','Set model detail once, before shapes','Per-shape detail is allowed after dimensions.')
 const density=s.name()
 if(density==='cad'||density==='far'||!Object.hasOwn(detailLevels,density))s.failHead('DETAIL','Unknown detail '+density,'Use low, standard or high.')
 c.density=density
}
function budget(s){
 if(s.c.triangleBudget)s.failHead('BUDGET','Duplicate triangle budget','Specify it only once.')
 s.take('triangles')
 const value=s.number()
 if(!Number.isInteger(value)||value<1||value>5000000)s.failHead('BUDGET','Invalid triangle budget','Choose an integer from 1 to 5000000.')
 s.c.triangleBudget={value,token:s.head}
}

const materialRanges={metal:[0,1],rough:[0,1],gloss:[0,1],glow:[0,10],bump:[0,4],scratches:[0,1],anisotropy:[0,1],grain_angle:[-360,360],texture:[256,1024],clear:[0,1],ior:[1,2.6],coat:[0,1],worn:[0,1],dirt:[0,1]}
const lengthFields=['depth','scatter']
const mapFields=['image','normal','roughness','metalness']
const materialFields=[...Object.keys(materialRanges),...lengthFields,...mapFields,'tile','fit','wrap']
const ownDetail=['walnut','oak','brushed','woven','concrete','rubber']
function material(s){
 const {c}=s,given=s.peek(),library=Boolean(s.head.file?.startsWith('std/'))
 // Materials of the built-in libraries can be replaced, before or after the include.
 if(library&&c.materials.has(given)){s.j=s.tokens.length;return}
 if(!library&&c.libraryMaterials.delete(given)){c.rootNames.delete(given);s.scope.local.delete(given);c.styles.delete(given);c.materialSettings.delete(given)}
 if(library)c.libraryMaterials.add(given)
 const name=s.declare(),values={},settings={},used=new Set()
 if(Object.hasOwn(finishes,s.peek())){
  const style=s.take().v
  ;[values.color,values.metal,values.rough]=finishes[style]
  c.styles.set(name,style)
 }else if(Object.hasOwn(patterns,s.peek())){
  const style=s.take().v,{colors,rough,metal=0,size}=patterns[style],picked=colors.map(color=>s.peek().startsWith('#')?s.take().v:color)
  // One given color also sets the second one of a pattern that is a single material.
  if(colors[0]===colors[1])picked[1]=picked[0]
  ;[values.color]=picked;values.metal=metal;values.rough=rough
  settings.pattern={style,color:picked[0],second:picked[1]};settings.tile=size
 }
 if(s.peek().startsWith('#')&&!settings.pattern)values.color=s.take().v
 if(!values.color&&mapFields.includes(s.peek()))values.color='#ffffff'
 if(!values.color)s.fail('COLOR','Expected a color or finish','Use #rrggbb, '+[...Object.keys(finishes),...Object.keys(patterns)].join(', ')+' or image "file.png".',c.suggest(s.peek(),[...Object.keys(finishes),...Object.keys(patterns)]))
 while(s.peek()){
  const t=s.tok(),key=s.name()
  if(!materialFields.includes(key)||used.has(key))s.failHead('MATERIAL','Unexpected material field '+key,'Choose '+materialFields.join(', ')+'.',c.suggest(key,materialFields))
  if(key==='gloss'&&used.has('rough')||key==='rough'&&used.has('gloss'))s.failHead('MATERIAL','Use rough or gloss once','Roughness is 1 minus gloss.')
  if(key==='tile'&&used.has('fit')||key==='fit'&&used.has('tile'))s.failHead('MATERIAL','Use tile or fit once','tile repeats the image at a real size. fit stretches it over each face.')
  used.add(key)
  if(mapFields.includes(key)){settings[key]=readImage(s,t);continue}
  if(lengthFields.includes(key)){
   settings[key]=s.length()
   if(settings[key]<=0||settings[key]>1000)s.failHead('RANGE','Invalid '+key,key==='depth'?'Use the thickness at which the material shows its full color, such as depth 2cm.':'Use how far light spreads under the surface, such as scatter 3mm.',{value:settings[key]})
   continue
  }
  if(key==='wrap'){settings.wrap=true;continue}
  if(key==='fit'){settings.fit=true;continue}
  if(key==='tile'){
   settings.tile=s.length()
   if(settings.tile<=0||settings.tile>10000)s.failHead('RANGE','Invalid tile size','Use the real width of one image, such as tile 40cm.',{value:settings.tile})
   continue
  }
  const value=key==='grain_angle'?s.angle():s.number(),[low,high]=materialRanges[key]
  if(value<low||value>high||key==='texture'&&![256,512,1024].includes(value))
   s.failHead('RANGE','Invalid '+key+' value','Use '+(key==='texture'?'256, 512 or 1024':low+' to '+high)+'.',{value})
  if(key==='gloss')values.rough=1-value
  else if(['metal','rough','glow'].includes(key))values[key]=value
  else settings[key]=value
  // What shows below worn paint, and the color of the dirt.
  if((key==='worn'||key==='dirt')&&s.peek()?.startsWith('#'))settings[key+'Color']=s.take().v
 }
 const style=c.styles.get(name),mapped=mapFields.some(key=>settings[key])
 if(settings.pattern){
  if(mapped)s.failHead('MATERIAL','A pattern cannot be combined with images','Use the pattern or the image files.')
  if(settings.scratches)s.failHead('MATERIAL','A pattern cannot have scratches','Remove scratches.')
  if(settings.fit)delete settings.tile
  settings.pattern.rough=values.rough;settings.pattern.size=settings.texture||patterns[settings.pattern.style].detail||512
 }else if((settings.tile||settings.fit||settings.wrap)&&!mapped&&!ownDetail.includes(style)&&!settings.scratches)
  s.failHead('MATERIAL','tile, fit and wrap need an image or a pattern','Add image "file.png", or use a pattern such as bricks or a finish such as oak.')
 // Maps give the roughness and metalness themselves unless a factor is written.
 if(settings.roughness&&!used.has('rough')&&!used.has('gloss'))values.rough=1
 if(settings.metalness&&!used.has('metal'))values.metal=1
 if(mapped&&(settings.scratches||ownDetail.includes(style)))
  s.failHead('MATERIAL','An image replaces the procedural pattern','Use the image with a plain color or the matte finish.')
 if((mapped||settings.wrap)&&!settings.fit)settings.tile??=1
 if(Object.keys(settings).length)c.materialSettings.set(name,settings)
 s.bind(name)
 c.materials.set(name,values)
}
// Accept something that the automatic review would report.
function allow(s){
 const kind=s.name(),{allowed}=s.c
 if(!Object.hasOwn(allowed,kind))s.failHead('ALLOW','Unknown exception '+kind,'Use allow floating [parts] or allow overlap [parts].',s.c.suggest(kind,Object.keys(allowed)))
 for(const part of s.partList())allowed[kind].add(part.id)
}
// Give parts texture coordinates that never overlap, ready for painting or baking.
function unwrap(s){
 const {c}=s,parts=s.peek()==='['?s.partList():[s.ref({group:true})].flatMap(part=>part.group?c.visibleMembers(part):part)
 const margin=s.eat('margin')?s.number():6
 if(!Number.isInteger(margin)||margin<1||margin>64)s.failHead('RANGE','Invalid margin','Use 1 to 64 pixels of a 1024 pixel atlas.',{value:margin})
 for(const part of parts)c.atlases.set(part.id,{margin})
 c.defer(s,()=>{
  for(const part of parts){
   if(c.consumed.has(part.id))s.failHead('UNWRAP','Part '+part.id+' was consumed by another operation','Unwrap the final visible part.',{parts:[part.id]})
   try{
    const {charts,coverage,maxStretch}=c.withModel([{...c.nodes.get(part.id),uv:{atlas:margin}}],model=>model.objects.get(part.id).geometry.userData.atlas)
    s.record(true,'unwrap '+part.id,{charts,coverage:Math.round(coverage*1000)/1000,maxStretch:Math.round(maxStretch*1000)/1000})
   }catch(error){
    if(!(error instanceof UnwrapError))throw error
    s.failHead('UNWRAP',error.message,'Reduce the detail of the part or its margin.',{parts:[part.id],...error.details})
   }
  }
 })
}
export const commands={setting,sky,environment,unwrap,look,light,shadows,camera,ground,detail,budget,mat:material,allow,
 ambient:level('ambient',0,3),exposure:level('exposure',-8,8),ao:level('ao',0,1)}
