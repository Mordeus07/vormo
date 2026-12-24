import {Euler,Quaternion,Vector3} from 'three'
import {makeRibbon} from '../../forms.js'
import {nameOf,recall} from '../../memory.js'
import {png} from '../../pixels.js'
import {alongLine,fieldMesh,heightAt,makeField,paintField,pointOn,shapes,thinField,slopeAt,smoothLine} from '../../terrain.js'

export const topLevel=['terrain','road','stream','place','scatter']
const maxCopies=3000000

// --- Ground ----------------------------------------------------------------------
const flatPoints=s=>s.series(()=>s.lengths(2),256)
// Which options a row of a terrain block takes, and what they are when left out.
const rowOptions={
 noise:{height:null,size:null,detail:5,seed:1},ridges:{height:null,size:null,detail:6,seed:1},hill:{radius:null,height:null},ridge:{width:null,height:null},river:{width:null,depth:null},
 path:{width:null,blend:null},flat:{size:null,level:undefined,blend:null},erode:{drops:null,seed:1},cover:{slope:undefined,above:undefined,below:undefined,blend:undefined,along:undefined,width:undefined}
}
const readers={detail:s=>s.number(),seed:s=>s.number(),drops:s=>s.number(),slope:s=>s.angle(),along:s=>smoothLine(flatPoints(s))}
function terrainRow(s,command,editing){
 const options=rowOptions[command]
 if(!options)s.failHead('COMMAND','Unknown terrain row '+command,'Use '+Object.keys(rowOptions).join(', ')+', repeat, if or let.',s.c.suggest(command,Object.keys(rowOptions)))
 const row={...options}
 if(command==='cover'){if(!s.peek().startsWith('#'))s.fail('COLOR','A cover starts with its color','Write cover #5f7d3a slope 30.');row.color=s.take().v}
 else if(command==='hill'||command==='flat')row.at=s.lengths(2)
 else if(['ridge','river','path'].includes(command)){
  row.line=smoothLine(flatPoints(s))
  if(row.line.length<2)s.failHead('TERRAIN','A '+command+' needs at least two points','List points on the ground as (x,z).')
 }
 while(s.peek()){
  const t=s.tok(),key=s.name()
  if(!Object.hasOwn(options,key))s.fail('CLAUSE','Unknown option '+key+' for '+command,'Use '+Object.keys(options).join(', ')+'.',s.c.suggest(key,Object.keys(options)),t)
  row[key]=key==='size'&&command==='flat'?s.lengths(2):readers[key]?readers[key](s):s.length()
 }
 const missing=Object.keys(options).filter(key=>row[key]===null)
 if(missing.length)s.failHead('TERRAIN',command+' needs '+missing.join(' and '),'Add '+missing.map(key=>key+(key==='drops'?' 40000':' 10m')).join(' ')+'.')
 for(const key of ['size','radius','width','blend','detail'])if(typeof row[key]==='number'&&row[key]<=0)s.failHead('RANGE',key+' must be positive','Use a positive value.')
 if(command==='erode'&&(!Number.isInteger(row.drops)||row.drops<1||row.drops>400000))s.failHead('RANGE','Invalid number of drops','Use 1000 to 400000 drops. About one per cell works well.')
 if(row.detail!==undefined&&(!Number.isInteger(row.detail)||row.detail>10))s.failHead('RANGE','Invalid detail','Use 1 to 10 layers.')
 if(command==='cover'){
  if(row.along){if(!row.width)s.failHead('TERRAIN','A cover along a line needs its width','Add width 6m.');row.line=row.along}
  row.blend??=editing.field.width*.01
  editing.covers.push(row)
 }else if(command==='erode')editing.field.heights.set(recall(nameOf('erode',editing.field.heights,editing.field.nx,editing.field.nz,editing.field.step,row.drops,row.seed),()=>{shapes.erode(editing.field,row);return editing.field.heights}))
 else shapes[command](editing.field,row)
}
function terrain(s){
 const {c}=s,id=c.newId(s),size=s.lengths(2)
 let cells=160,base=null,material=null
 if(size.some(x=>x<=0))s.failHead('DIMENSION','Non-positive dimensions on '+id,'Give the width (X) and depth (Z) of the ground.',{values:size})
 if(c.materials.has(s.peek()))material=s.take().v
 while(s.peek()){
  const t=s.tok(),key=s.name()
  if(key==='cells'){cells=s.number();if(!Number.isInteger(cells)||cells<8||cells>640)s.fail('RANGE','Invalid number of cells','Use 8 to 640 cells along the longer side.',{},t)}
  else if(key==='base'){base=s.length();if(base<=0)s.fail('RANGE','The base must be positive','It is the depth of solid ground below the lowest point.',{},t)}
  else if(key==='mat'){material=s.peek();s.find(c.materials,'material')}
  else if(c.materials.has(key))material=key
  else s.fail('CLAUSE','Unknown terrain option '+key,'Use a material, cells or base.',{},t)
 }
 const editing={mode:'terrain',field:makeField(size,cells),covers:[]}
 c.edit(s,editing)
 const {field,covers}=editing,low=field.heights.reduce((m,x)=>Math.min(m,x),Infinity),coarse=c.options.far?{low:2,far:4}[c.options.far]:1,mesh=fieldMesh(coarse>1?thinField(field,coarse):field,base===null?null:low-base)
 if(!mesh.position.every(Number.isFinite))s.failHead('TERRAIN','The ground has no height somewhere','Check divisions in its rows.')
 const node={kind:'mesh',id,mesh,...(material?c.materials.get(material):{color:'#ffffff',metal:0,rough:.95}),...(base===null?{doubleSided:true}:{})}
 c.count(s,mesh.index.length/3,'Use fewer cells.')
 const box=c.withModel([node],model=>c.boundsOf(model.box(model.root))),v={id,line:s.head.line,kind:'terrain',cells:[field.nx,field.nz],steepestDeg:0,...box}
 for(let j=1;j<field.nz;j++)for(let i=1;i<field.nx;i++)v.steepestDeg=Math.max(v.steepestDeg,slopeAt(field,field.x0+i*field.step[0],field.z0+j*field.step[1]).angle)
 Object.defineProperty(v,'field',{value:field})
 c.addPart(s,node,v)
 if(material)c.paint(id,{material})
 // Covers paint the ground, and the material then only says how it feels.
 if(!material||covers.length){
  const name='terrain:'+id,list=covers.length?covers:[{color:'#6f8248'}],picture=recall(nameOf('ground',field.heights,field.nx,field.nz,field.step,list),()=>paintField(field,list))
  c.images.set(name,png(picture.width,picture.height,picture.rgb));c.images.set(name+':relief',png(picture.width,picture.height,picture.relief));if(material){node.color='#ffffff';node.metal=0;c.painted&&delete c.painted[id]}c.surfaceSettings[id]={image:name,normal:name+':relief',fit:true}
 }
}
export function groundOf(s,part,token){
 if(!part?.field)s.fail('TYPE',(part?.id||'This')+' is not a terrain','Name a terrain.',{},token)
 return part.field
}

// --- Roads -----------------------------------------------------------------------
// road main [(x,z),...] width 8m on land lift 3cm mat asphalt dash (3m,6m)
// With level the strip is flat from side to side, as the water of a river is.
function road(s){
 const {c}=s,id=c.newId(s),points=flatPoints(s)
 let width=null,lift=.03,thickness=.1,dash=null,closed=false,field=null,material=null,sharp=false,level=false
 while(s.peek()){
  const t=s.tok(),key=s.name()
  if(key==='width')width=s.length()
  else if(key==='on'){const token=s.tok();field=groundOf(s,s.ref(),token)}
  else if(key==='lift')lift=s.length()
  else if(key==='thickness')thickness=s.length()
  else if(key==='closed')closed=true
  else if(key==='level')level=true
  else if(key==='straight')sharp=true
  else if(key==='dash')dash=s.lengths(2)
  else if(key==='mat'){material=s.peek();s.find(c.materials,'material')}
  else if(c.materials.has(key))material=key
  else s.fail('CLAUSE','Unknown road option '+key,'Use width, on, lift, thickness, dash, level, closed, straight or mat.',{},t)
 }
 if(points.length<2)s.failHead('ROAD','A road needs at least two points','List points on the ground as (x,z).')
 if(!(width>0)||thickness<=0||dash?.some(x=>x<=0))s.failHead('ROAD','A road needs a positive width','Add width 8m.')
 const line=sharp?closed?[...points,points[0]]:points:smoothLine(points,closed),{length}=alongLine(line,...line[0]),ground=(x,z)=>(field?heightAt(field,x,z):0)+lift
 const spacing=Math.max(length/1500,field?Math.min(...field.step)*.6:length/200),runs=dash?Array.from({length:Math.min(4000,Math.ceil(length/(dash[0]+dash[1])))},(_,k)=>[k*(dash[0]+dash[1]),Math.min(length,k*(dash[0]+dash[1])+dash[0])]).filter(([a,b])=>b-a>1e-6):[[0,length]]
 const across=Math.max(1,Math.min(12,Math.ceil(width/spacing))),strips=runs.map(([from,to])=>{
  const count=Math.max(1,Math.ceil((to-from)/spacing)),rows=[]
  for(let k=0;k<=count;k++){
   const at=from+(to-from)*k/count,[x,z]=pointOn(line,at),e=Math.min(spacing,length/4),wrap=closed&&!dash
   const [ax,az]=pointOn(line,wrap?(at-e+length)%length:Math.max(0,at-e)),[bx,bz]=pointOn(line,wrap?(at+e)%length:Math.min(length,at+e)),l=Math.hypot(bx-ax,bz-az)||1,dx=(bx-ax)/l,dz=(bz-az)/l
   rows.push(Array.from({length:across+1},(_,i)=>{const side=(i/across-.5)*width,px=x+dz*side,pz=z-dx*side;return [px,level?ground(x,z):ground(px,pz),pz]}))
  }
  return rows
 })
 const mesh=makeRibbon(strips,thickness),node={kind:'mesh',id,mesh,...(c.materials.get(material)||{color:'#3d3f42',metal:0,rough:.92})}
 c.count(s,mesh.index.length/3,'Use fewer points.')
 const box=c.withModel([node],model=>c.boundsOf(model.box(model.root))),v={id,line:s.head.line,kind:'road',lengthM:length,...box}
 Object.defineProperty(v,'track',{value:{line,width}})
 c.addPart(s,node,v);c.paint(id,{material})
}

// --- Copies ----------------------------------------------------------------------
// A source is a part or a group. It is drawn only where it is copied.
function readSources(s){
 s.take('of')
 const one=()=>{
  const t=s.tok(),source=s.ref({group:true}),parts=source.group?s.c.visibleMembers(source):[source]
  if(!parts.length)s.fail('TYPE',source.id+' has no parts','Add a shape to its block.',{},t)
  return {id:source.id,parts,radius:Math.max(...[0,2].map(k=>Math.max(Math.abs(source.lo[k]),Math.abs(source.hi[k])))),lo:source.lo,hi:source.hi}
 }
 return s.peek()==='['?s.tuple(null,'[',']',one):[one()]
}
function register(s,id,sources,items){
 const {c}=s
 if((c.copyCount=(c.copyCount||0)+items.length)>maxCopies)s.failHead('LIMIT','Too many copies','Use at most '+maxCopies+' copies in one model.')
 const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity],corner=new Vector3(),turn=new Quaternion()
 items.forEach(item=>{
  const {lo:a,hi:b}=sources[item.source]
  turn.fromArray(item.turn)
  for(let k=0;k<8;k++){
   corner.set(k&1?a[0]:b[0],k&2?a[1]:b[1],k&4?a[2]:b[2]).multiply(new Vector3(...item.scale)).applyQuaternion(turn)
   item.at.forEach((x,i)=>{const p=x+corner.getComponent(i);if(p<lo[i])lo[i]=p;if(p>hi[i])hi[i]=p})
  }
 })
 sources.forEach((source,k)=>{
  const own=items.filter(item=>item.source===k)
  for(const part of source.parts){if(!c.prototypes.has(part.id))c.prototypes.set(part.id,[]);c.prototypes.get(part.id).push(...own)}
 })
 const mid=lo.map((x,i)=>(x+hi[i])/2),v={id,line:s.head.line,kind:'copies',copies:true,count:items.length,of:sources.map(source=>source.id),
  ...(items.length?c.boundsOf({min:new Vector3(...lo),max:new Vector3(...hi)}):{mid})}
 Object.defineProperty(v,'items',{value:items.map(item=>({at:item.at,radius:sources[item.source].radius*Math.max(item.scale[0],item.scale[2])}))})
 s.bind(s.declared,v);c.ids.set(id,v);c.copySets.push(v)
}
const upward=angle=>{const half=angle*Math.PI/360;return [0,Math.sin(half),0,Math.cos(half)]}
function copyId(s){
 const id=s.scope.prefix+s.declare()+s.scope.suffix
 if(s.c.ids.has(id))s.failHead('DUPLICATE','Duplicate name '+id,'Change the name.')
 return id
}
// copy at (x,y,z) turn 30 scale (1,2,1) from oak
function copyRow(s,command,editing){
 if(command!=='copy')s.failHead('COMMAND','Unknown row '+command,'Use copy at (x,y,z), repeat, if or let.')
 const item={at:null,turn:[0,0,0,1],scale:[1,1,1],source:0}
 while(s.peek()){
  const t=s.tok(),key=s.name()
  if(key==='at')item.at=s.lengths(3)
  else if(key==='turn'){
   if(s.peek()==='('){const q=new Quaternion().setFromEuler(new Euler(...s.angles(3).map(a=>a*Math.PI/180)));item.turn=q.toArray()}
   else item.turn=upward(s.angle())
  }else if(key==='scale'){item.scale=s.peek()==='('?s.numbers(3):Array(3).fill(s.number());if(item.scale.some(x=>!(x>0)))s.fail('RANGE','Scale must be positive','Use a factor such as .8.',{},t)}
  else if(key==='from'){
   const name=s.name(),k=editing.sources.findIndex(source=>source.id===name)
   if(k<0)s.fail('UNBOUND',name+' is not a source of this block','List it after of: place '+editing.id+' of ['+[...editing.sources.map(source=>source.id),name].join(',')+'] {',{},t)
   item.source=k
  }else s.fail('CLAUSE','Unknown option '+key,'Use at, turn, scale or from.',{},t)
 }
 if(!item.at)s.failHead('PLACEMENT','A copy needs a position','Write copy at (x,y,z).')
 if(editing.items.push(item)>maxCopies)s.failHead('LIMIT','Too many copies','Use at most '+maxCopies+' copies.')
}
function place(s){
 const {c}=s,id=copyId(s),sources=readSources(s)
 s.end()
 const editing={mode:'place',id,sources,items:[]}
 c.edit(s,editing)
 if(!editing.items.length)s.failHead('EMPTY','No copies','Add copy at (x,y,z) rows.')
 register(s,id,sources,editing.items)
}
// scatter forest of [pine,oak] on land count 4000 seed 2 spacing 3m scale (.7,1.3) slope 30 above 2m avoid [main,houses] by 2m
function scatter(s){
 const {c}=s,id=copyId(s),sources=readSources(s)
 let field=null,ground=null,count=null,seed=1,spacing=0,scale=[1,1],slope=90,above=-Infinity,below=Infinity,region=null,away=0,lean=0,sink=0
 const obstacles=[]
 while(s.peek()){
  const t=s.tok(),key=s.name()
  if(key==='on'){ground=s.ref();field=ground.field}
  else if(key==='count')count=s.number()
  else if(key==='seed')seed=s.number()
  else if(key==='spacing')spacing=s.length()
  else if(key==='scale'){scale=s.peek()==='('?s.numbers(2):Array(2).fill(s.number());if(!(scale[0]>0)||scale[1]<scale[0])s.fail('RANGE','Invalid scale range','Write the smallest and the largest factor, such as scale (.7,1.3).',{},t)}
  else if(key==='slope')slope=s.angle()
  else if(key==='above')above=s.length()
  else if(key==='below')below=s.length()
  else if(key==='sink')sink=s.length()
  else if(key==='lean'){lean=s.number();if(lean<0||lean>1)s.fail('RANGE','Invalid lean','Use 0 for upright and 1 to follow the ground.',{},t)}
  else if(key==='inside')region=[s.lengths(2),s.lengths(2)]
  else if(key==='avoid'){
   const list=s.peek()==='['?s.tuple(null,'[',']',()=>s.ref({group:true,copies:true})):[s.ref({group:true,copies:true})]
   if(s.eat('by'))away=s.length()
   for(const item of list)obstacles.push(item)
  }else s.fail('CLAUSE','Unknown scatter option '+key,'Use on, count, seed, spacing, scale, slope, above, below, inside, avoid, lean or sink.',c.suggest(key,['on','count','seed','spacing','scale','slope','above','below','inside','avoid','lean','sink']),t)
 }
 if(!ground)s.failHead('SCATTER','Scatter needs a surface','Add on land, or on the top of another part.')
 if(!Number.isInteger(count)||count<1||count>maxCopies)s.failHead('SCATTER','Scatter needs a count','Add count 500, up to '+maxCopies+'.')
 const [x0,z0,x1,z1]=region?[Math.min(region[0][0],region[1][0]),Math.min(region[0][1],region[1][1]),Math.max(region[0][0],region[1][0]),Math.max(region[0][1],region[1][1])]:[ground.left,ground.back,ground.right,ground.front]
 // Obstacles and earlier copies are looked up by cell.
 const cell=Math.max(spacing,...sources.map(source=>source.radius),...obstacles.flatMap(o=>o.items?[Math.max(...o.items.map(i=>i.radius))]:[]),1e-6)*2+away,taken=new Map(),tracks=obstacles.filter(o=>o.track).map(o=>o.track),boxes=obstacles.filter(o=>!o.track&&!o.items)
 const put=(x,z,r)=>{const key=Math.floor(x/cell)+','+Math.floor(z/cell);if(!taken.has(key))taken.set(key,[]);taken.get(key).push([x,z,r])}
 for(const {items} of obstacles)for(const {at,radius} of items||[])put(at[0],at[2],radius+away-spacing/2)
 let state=Math.imul(seed+1,0x9e3779b1)|0
 const random=()=>{state=state+0x6d2b79f5|0;let t=Math.imul(state^state>>>15,1|state);t=t+Math.imul(t^t>>>7,61|t)^t;return ((t^t>>>14)>>>0)/4294967296}
 const items=[],up=new Vector3(0,1,0),tilt=new Quaternion(),spin=new Quaternion()
 for(let tries=0;items.length<count&&tries<count*30+1000;tries++){
  const x=x0+random()*(x1-x0),z=z0+random()*(z1-z0),source=Math.floor(random()*sources.length),size=scale[0]+random()*(scale[1]-scale[0]),angle=random()*Math.PI*2,radius=sources[source].radius*size
  const y=field?heightAt(field,x,z):ground.top
  if(y<above||y>below)continue
  const {angle:steep,normal}=field?slopeAt(field,x,z):{angle:0,normal:[0,1,0]}
  if(steep>slope||tracks.some(({line,width})=>alongLine(line,x,z).distance<width/2+away+radius*.6)||boxes.some(b=>x>b.left-away-radius&&x<b.right+away+radius&&z>b.back-away-radius&&z<b.front+away+radius))continue
  const ci=Math.floor(x/cell),cj=Math.floor(z/cell),own=spacing/2
  let free=true
  for(let a=-1;a<=1&&free;a++)for(let b=-1;b<=1&&free;b++)for(const [px,pz,r] of taken.get((ci+a)+','+(cj+b))||[])if((px-x)**2+(pz-z)**2<(r+own)**2){free=false;break}
  if(!free)continue
  if(spacing)put(x,z,own)
  spin.setFromAxisAngle(up,angle)
  if(lean)spin.premultiply(tilt.setFromUnitVectors(up,new Vector3(normal[0]*lean,1,normal[2]*lean).normalize()))
  items.push({at:[x,y-sink,z],turn:spin.toArray(),scale:[size,size,size],source})
 }
 if(!items.length)s.failHead('SCATTER','No place fits these rules','Check above, below, slope, inside and avoid against the bounds of '+ground.id+'.',{parts:[ground.id],bounds:{left:ground.left,right:ground.right,back:ground.back,front:ground.front,bottom:ground.bottom,top:ground.top}})
 if(items.length<count)c.warnings.push({code:'SCATTER',line:s.head.line,message:'Only '+items.length+' of '+count+' copies fit for '+id,hint:'Use a smaller spacing, a lower count or a wider range of heights and slopes.',parts:[ground.id]})
 register(s,id,sources,items)
}
export const rows={terrain:terrainRow,place:copyRow}
// stream lava on land from (0,200m) width 40m [length 2km] [thickness 5m] mat melt
// Lava, water, mud or ice that finds its own way downhill. It fills the hollows it runs through and widens toward its end.
function stream(s){
 const {c}=s,id=c.newId(s);let field=null,material=null,from=null,width=null,far=Infinity,thick=null,seed=1
 while(s.peek()){
  const t=s.tok(),key=s.name()
  if(key==='on'){const token=s.tok();field=groundOf(s,s.ref(),token)}else if(key==='from')from=s.lengths(2);else if(key==='width')width=s.length();else if(key==='length')far=s.length();else if(key==='thickness')thick=s.length();else if(key==='seed')seed=s.number()
  else if(key==='mat'){material=s.peek();s.find(c.materials,'material')}else if(c.materials.has(key))material=key
  else s.fail('CLAUSE','Unknown stream option '+key,'Use on, from, width, length, thickness, seed or mat.',c.suggest(key,['on','from','width','length','thickness','seed','mat']),t)
 }
 if(!field||!from||!(width>0))s.failHead('ROAD','A stream needs its ground, its source and a width','Write stream '+id+' on land from (0,200m) width 40m mat melt.');thick??=width*.12
 const cell=Math.min(...field.step),reach=Math.max(cell*1.2,width*.35),half=[field.width/2,field.depth/2],inside=(x,z)=>Math.abs(x)<half[0]-cell&&Math.abs(z)<half[1]-cell
 if(!inside(...from))s.failHead('ROAD','The source lies outside the ground','Use a point on the terrain.')
 // Downhill over a patch as wide as the stream, with some of the way it already goes. A shallow hollow is filled and passed.
 const mean=(x,z)=>(heightAt(field,x,z)*2+heightAt(field,x+reach,z)+heightAt(field,x-reach,z)+heightAt(field,x,z+reach)+heightAt(field,x,z-reach))/6,step=Math.max(cell*.8,width*.3),line=[from];let [x,z]=from,dx=0,dz=0,run=0,low=mean(x,z),stuck=0
 while(run<far&&line.length<3000){
  const gx=mean(x+reach,z)-mean(x-reach,z),gz=mean(x,z+reach)-mean(x,z-reach),l=Math.hypot(gx,gz)||1;dx=dx*.72-gx/l*.42;dz=dz*.72-gz/l*.42;const n=Math.hypot(dx,dz)||1;dx/=n;dz/=n;x+=dx*step;z+=dz*step;if(!inside(x,z))break
  const h=mean(x,z);stuck=h<low-1e-6?0:stuck+1;low=Math.min(low,h);if(stuck>6||h>low+thick*2.5+cell*.1)break;run+=step;line.push([x,z])
 }
 if(line.length-stuck>4)line.length-=stuck;if(line.length<4)s.failHead('ROAD','Nothing runs downhill from there','Start on a slope, or higher up.')
 for(let pass=0;pass<3;pass++)for(let i=1;i<line.length-1;i++)line[i]=[0,1].map(k=>(line[i-1][k]+2*line[i][k]+line[i+1][k])/4)
 const across=12,mesh={position:[],normal:[],uv:[],index:[]},count=line.length,wave=(at,k)=>{const i=Math.floor(at),f=at-i,q=j=>{const v=Math.sin((j+k*17.3+seed*5.1)*127.1)*43758.5453;return v-Math.floor(v)},u=f*f*(3-2*f);return q(i)+(q(i+1)-q(i))*u};let length=0
 line.forEach(([px,pz],i)=>{
  const [ax,az]=line[Math.max(0,i-1)],[bx,bz]=line[Math.min(count-1,i+1)],l=Math.hypot(bx-ax,bz-az)||1,ex=(bx-ax)/l,ez=(bz-az)/l,share=i/(count-1);if(i)length+=Math.hypot(px-line[i-1][0],pz-line[i-1][1])
  const end=Math.sqrt(Math.max(0,1-Math.max(0,1-(1-share)*count*step/(width*1.1))**2)),middle=heightAt(field,px,pz)
  for(let k=0;k<=across;k++){
   const side=k/across*2-1,edge=width/2*(.8+.55*share)*(.72+.56*wave(length/width*.55,side<0?1:2))*Math.max(.06,end),qx=px+ez*side*edge,qz=pz-ex*side*edge,ground=heightAt(field,qx,qz),dome=Math.sqrt(Math.max(0,1-side*side))
   mesh.position.push(qx,Math.max(ground,ground+(middle-ground)*.55*dome)+thick*(1.25*dome*Math.max(.2,end)-.35),qz);mesh.normal.push(0,1,0);mesh.uv.push(length,side)
  }
 })
 const w=across+1;for(let i=0;i<count-1;i++)for(let k=0;k<across;k++){const a=i*w+k;mesh.index.push(a,a+w,a+1,a+1,a+w,a+w+1)}
 // Directions of the faces, summed at the corners.
 const p=mesh.position,sum=new Float64Array(p.length);for(let i=0;i<mesh.index.length;i+=3){const [a,b,d]=[0,1,2].map(k=>3*mesh.index[i+k]),u=[0,1,2].map(k=>p[b+k]-p[a+k]),v=[0,1,2].map(k=>p[d+k]-p[a+k]),n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];for(const o of [a,b,d])for(let k=0;k<3;k++)sum[o+k]+=n[k]}
 let up=0;for(let i=1;i<sum.length;i+=3)up+=sum[i];if(up<0){for(let i=0;i<sum.length;i++)sum[i]*=-1;for(let i=0;i<mesh.index.length;i+=3)[mesh.index[i+1],mesh.index[i+2]]=[mesh.index[i+2],mesh.index[i+1]]}
 for(let i=0;i<sum.length;i+=3){const l=Math.hypot(sum[i],sum[i+1],sum[i+2])||1;for(let k=0;k<3;k++)mesh.normal[i+k]=sum[i+k]/l}
 const node={kind:'mesh',id,mesh,...(c.materials.get(material)||{color:'#3b6f86',metal:0,rough:.08}),doubleSided:true};c.count(s,mesh.index.length/3,'Use a shorter stream.')
 const box=c.withModel([node],model=>c.boundsOf(model.box(model.root))),v={id,line:s.head.line,kind:'road',lengthM:length,...box};Object.defineProperty(v,'track',{value:{line,width}});c.addPart(s,node,v);c.paint(id,{material})
}
export const commands={terrain,road,stream,place,scatter}
