import {Euler,Matrix4,Vector3} from 'three'
import {geometryKernel,makeSolid} from '../../boolean.js'
import {fit,makeTree} from '../../distance.js'
import {removeNeedles} from '../../cleanup.js'
import {finishNormals} from '../../fillet.js'
import {HullError,makeHull} from '../../hull.js'
import {gather,readMesh} from '../../pose.js'
import {canWrite,textOutlines} from '../../glyphs.js'
import {castRay} from '../../thickness.js'
import {topology} from '../../topology.js'

// --- hull body mat paint ends (20cm,10cm) { top [(z,y),...] / bottom [...] / width [(z,w),...] / square, belly, lean, bend / arch (z,y) radius 37cm flare 3cm }
const outlines=['top','bottom','width'],shares=['square','belly','lean']
function hullRow(s,command,editing){
 const known=[...outlines,...shares,'bend','arch']
 if(command==='arch'){
  const [z,y]=s.lengths(2),arch={z,y,radius:null,flare:null,depth:null}
  while(s.peek()){const t=s.tok(),key=s.name();if(!['radius','flare','depth'].includes(key))s.fail('CLAUSE','Unknown arch option '+key,'Use radius, flare and depth.',s.c.suggest(key,['radius','flare','depth']),t);arch[key]=s.length()}
  if(!(arch.radius>0))s.failHead('HULL','An arch needs a radius','Write arch (1.3m,34cm) radius 38cm flare 3cm: the axle, and the opening a little larger than the wheel.')
  arch.flare??=arch.radius*.08;arch.depth??=arch.radius*.85
  if(arch.flare<0||!(arch.depth>0))s.failHead('RANGE','flare and depth must not be negative','Use distances such as flare 3cm depth 30cm.')
  if(editing.arches.length>=12)s.failHead('LIMIT','Too many arches','Use at most 12.')
  editing.arches.push(arch);return
 }
 if(!known.includes(command))s.failHead('HULL','Unknown row '+command+' in a hull','Use '+known.join(', ')+'.',s.c.suggest(command,known))
 if(editing.rows[command])s.failHead('HULL','Duplicate row '+command,'Give each row once.')
 const share=shares.includes(command)
 if(share&&s.peek()!=='['){const v=s.number();editing.rows[command]=[[0,v]]}
 else editing.rows[command]=s.series(()=>{s.take('(');const z=s.length();s.take(',');const v=share?s.number():s.length();s.take(')');return [z,v]},256)
 if(share&&editing.rows[command].some(([,v])=>v<0||v>1))s.failHead('RANGE',command+' goes from 0 to 1','Use 0 for '+({square:'an oval and 1 for a box',belly:'the widest place at the bottom and 1 at the top',lean:'upright sides and .5 for sides that lean in toward the top'})[command]+'.')
}
// A part that comes along with the declared one, under a name of its own.
export function addExtra(c,node,part){c.ids.set(node.id,part);c.parts.set(node.id,part);c.nodes.set(node.id,node);c.order.push(part);c.scene.nodes.push(node)}
// Wheel wells, and a dark lining a little inside them.
function cutArches(s,id,mesh,arches){
 const kernel=geometryKernel(),made=[],keep=q=>{made.push(q);return q}
 try{
  return s.c.withModel([{kind:'mesh',id,mesh}],model=>{
   const body=keep(makeSolid(model.objects.get(id))),round=(r,from,to)=>keep(keep(kernel.Manifold.cylinder(to-from,r,r,96)).rotate([0,90,0])).translate([from,0,0]),wells=[],shells=[]
   for(const {z,y,radius,depth,outside} of arches)for(const side of [1,-1]){
    const inner=Math.max(outside*.12,outside-depth),place=q=>keep((side>0?q:keep(q.mirror([1,0,0]))).translate([0,y,z]))
    wells.push(place(keep(round(radius,inner,outside+radius))))
    const wall=Math.max(.002,radius*.02);shells.push(place(keep(keep(round(radius+wall*.2,inner-wall*.2,outside-radius*.09)).subtract(keep(round(radius-wall,inner+wall,outside+radius))))))
   }
   const plain=solid=>{const m=solid.getMesh(),position=[];for(let i=0;i<m.vertProperties.length;i+=m.numProp)position.push(m.vertProperties[i],m.vertProperties[i+1],m.vertProperties[i+2]);const clean=removeNeedles(position,Array.from(m.triVerts),{shortest:1e-6,thinnest:2e-6});return finishNormals(clean.position,clean.index)}
   const cut=keep(body.subtract(keep(kernel.Manifold.union(wells)))),liner=keep(body.intersect(keep(kernel.Manifold.union(shells))))
   if(cut.isEmpty())s.failHead('HULL','The arches cut the whole body away','Use a smaller radius or depth.')
   return {mesh:plain(cut),liner:liner.isEmpty()?null:plain(liner)}
  })
 }finally{for(let i=made.length-1;i>=0;i--)made[i].delete()}
}
// Turn and move the points of a mesh.
function moveMesh(mesh,matrix){
 if(!matrix)return mesh
 const turned=matrix.clone().setPosition(0,0,0),p=new Vector3(),run=(list,m)=>{const out=new Array(list.length);for(let i=0;i<list.length;i+=3)p.fromArray(list,i).applyMatrix4(m).toArray(out,i);return out};return {...mesh,position:run(mesh.position,matrix),normal:run(mesh.normal,turned)}
}
function hull(s){
 const {c}=s,id=c.newId(s),options={ends:[0,0],steps:72,around:12}
 let material=null,turn=null,at=null
 while(s.peek()){
  const t=s.tok(),key=s.name()
  if(key==='ends')options.ends=s.peek()==='('?s.lengths(2):Array(2).fill(s.length())
  else if(key==='steps'){options.steps=s.number();if(!Number.isInteger(options.steps)||options.steps<18||options.steps>400)s.fail('RANGE','Invalid steps','Use 18 to 400 rings along the length.',{},t)}
  else if(key==='turn')turn=s.angles(3)
  else if(key==='at')at=s.lengths(3)
  else if(key==='mat'){material=s.peek();s.find(c.materials,'material')}
  else if(c.materials.has(key))material=key
  else s.fail('CLAUSE','Unknown hull option '+key,'Use ends, steps, turn (x,y,z), at (x,y,z) or a material before {.',c.suggest(key,['ends','steps','turn','at','mat',...c.materials.keys()]),t)
 }
 if(options.ends.some(e=>e<0))s.failHead('RANGE','ends must not be negative','Use the length over which each end closes, such as ends (20cm,10cm).')
 const {rows,arches}=c.edit(s,{mode:'hull',rows:{},arches:[]})
 if(arches.length){options.steps=Math.max(options.steps,200);options.around=26}
 try{
  const {mesh:whole,length,rings}=makeHull({...rows,ends:options.ends,arches},options),{mesh:still,liner:lining}=arches.length?cutArches(s,id,whole,arches):{mesh:whole},matrix=turn||at?new Matrix4().makeRotationFromEuler(new Euler(...(turn||[0,0,0]).map(a=>a*Math.PI/180))).setPosition(...(at||[0,0,0])):null,mesh=moveMesh(still,matrix),liner=lining&&moveMesh(lining,matrix),node={kind:'mesh',id,mesh,...(c.materials.get(material)||{})}
  const {report,box}=c.withModel([node],model=>({report:topology(model.objects.get(id)),box:c.boundsOf(model.box(model.root))}))
  if(!report.watertight)s.failHead('HULL','The hull crosses itself','Keep top above bottom, and change width and bend more slowly.',{topology:report})
  c.count(s,report.triangles,'Use fewer steps.')
  c.addPart(s,node,{id,line:s.head.line,kind:'hull',lengthM:length,rings,...(arches.length?{arches:arches.map(({z,y,radius,outside})=>({at:[z,y],radiusM:radius,openingAtM:outside}))}:{}),...box});c.meshReports.set(id,report);c.paint(id,{material})
  if(liner){const inner={kind:'mesh',id:id+'_liner',mesh:liner,color:'#0c0d0f',metal:0,rough:.92},part={id:id+'_liner',line:s.head.line,kind:'overlay',on:id,...c.withModel([inner],model=>c.boundsOf(model.box(model.root)))};c.count(s,liner.index.length/3);addExtra(c,inner,part)}
 }catch(error){if(!(error instanceof HullError))throw error;s.failHead('HULL',error.message,error.hint,error.details)}
}

// --- Things that lie on a surface ------------------------------------------------------
// Outlines are drawn in the view from one side, with the coordinates of the model: (z,y) from the left or right,
// (x,y) from the front or back and (x,z) from above or below.
const views={left:{dir:[-1,0,0],u:2,v:1},right:{dir:[1,0,0],u:2,v:1},front:{dir:[0,0,1],u:0,v:1},back:{dir:[0,0,-1],u:0,v:1},top:{dir:[0,1,0],u:0,v:2},bottom:{dir:[0,-1,0],u:0,v:2}}
const viewNames=[...Object.keys(views),'sides']
export function readView(s){const t=s.tok(),name=s.name();if(!viewNames.includes(name))s.fail('CLAUSE','Unknown side '+name,'Use '+viewNames.join(', ')+'. sides means left and right.',s.c.suggest(name,viewNames),t);return name==='sides'?[views.left,views.right]:[views[name]]}
export const place=(view,u,v,w)=>{const p=[0,0,0];p[view.u]=u;p[view.v]=v;const axis=3-view.u-view.v;p[axis]=w;return p}
// A closed or open line through the points, round at every point unless it is straight.
export function flowing(points,closed,per=10){
 if(points.length<3)return points
 const n=points.length,out=[],at=i=>closed?points[(i+n)%n]:points[Math.max(0,Math.min(n-1,i))]
 for(let i=0;i<(closed?n:n-1);i++){const [a,b,c,d]=[at(i-1),at(i),at(i+1),at(i+2)];for(let k=0;k<per;k++){const t=k/per,t2=t*t,t3=t2*t;out.push([0,1].map(q=>.5*(2*b[q]+(c[q]-a[q])*t+(2*a[q]-5*b[q]+4*c[q]-d[q])*t2+(3*b[q]-a[q]-3*c[q]+d[q])*t3)))}}
 if(!closed)out.push(points[n-1]);return out
}
const area=list=>list.reduce((sum,[x,y],i)=>{const [a,b]=list[(i+1)%list.length];return sum+x*b-a*y},0)/2
// Flat polygons get rounded corners of the given radius.
export function roundCorners(list,r){
 if(!(r>0))return list
 const n=list.length,out=[];for(let i=0;i<n;i++){
  const p=list[i],a=list[(i+n-1)%n],b=list[(i+1)%n],u=[a[0]-p[0],a[1]-p[1]],v=[b[0]-p[0],b[1]-p[1]],lu=Math.hypot(...u),lv=Math.hypot(...v),cos=(u[0]*v[0]+u[1]*v[1])/(lu*lv),half=Math.acos(Math.max(-1,Math.min(1,cos)))/2
  const cut=Math.min(r/Math.tan(half),lu*.49,lv*.49);if(!(cut>1e-9)||half>1.55){out.push(p);continue}
  const from=[p[0]+u[0]/lu*cut,p[1]+u[1]/lu*cut],to=[p[0]+v[0]/lv*cut,p[1]+v[1]/lv*cut];for(let k=0;k<=5;k++){const t=k/5;out.push([0,1].map(q=>(1-t)**2*from[q]+2*t*(1-t)*p[q]+t*t*to[q]))}
 }
 return out
}
// text "VORMO" size 2cm [weight .16] [spacing .16] as outlines around the origin.
export function readText(s,more={}){
 const words=s.string('the words'),o={size:null,weight:.16,spacing:.16,...more}
 for(const letter of words)if(!canWrite(letter))s.failHead('TEXT','No sign for '+letter,'Use Latin letters, digits and . , : - + = / ! ? ( ) % & # * _ \' " < >.')
 if(!words.trim())s.failHead('TEXT','There are no words','Write something between the quotes.')
 while(Object.hasOwn(o,s.peek())){const t=s.tok(),key=s.name();o[key]=key==='size'||key==='depth'?s.length():s.number();if(!(key==='size'||key==='depth'?o[key]>0:key==='weight'?o.weight>=.04&&o.weight<=.34:o.spacing>=-.1&&o.spacing<=2))s.fail('RANGE','Invalid '+key,key==='size'||key==='depth'?'Use the height of a capital letter, such as size 2cm depth 4mm.':key==='weight'?'Use the width of the strokes as a share of the height, from .04 to .34.':'Use the gap between letters as a share of the height, from -.1 to 2.',{},t)}
 if(!o.size)s.failHead('TEXT','The text needs a size','Write size 2cm, the height of a capital letter.')
 const made=textOutlines(geometryKernel(),words,o);return {...made,size:o.size,depth:o.depth}
}
// Where a cut from one side has to begin so that it holds the whole near surface below the outline. The middle of the part is
// enough for most. A curved board or a banana lies lower in places, and so the cut begins deeper there.
export function depthOf(base,contours,view,{lo,hi},keep,seenArea){
 const kernel=geometryKernel(),axis=3-view.u-view.v,sign=view.dir[axis],thick=hi[axis]-lo[axis],e=[[0,0,0],[0,0,0],[0,0,0]];e[0][view.u]=1;e[1][view.v]=1;e[2][axis]=sign
 const seen=share=>{const shift=[0,0,0],from=sign>0?hi[axis]-thick*share:lo[axis]+thick*share;shift[axis]=from;const piece=keep(base.intersect(keep(keep(kernel.Manifold.extrude(contours,thick*(share+.1))).transform([...e[0],0,...e[1],0,...e[2],0,...shift,1])))),flat=keep(piece.transform([e[0][0],e[1][0],e[2][0],0,e[0][1],e[1][1],e[2][1],0,e[0][2],e[1][2],e[2][2],0,0,0,0,1]));return {from,area:piece.isEmpty()?0:keep(flat.project()).area()}}
 const all=seen(1.05).area;seenArea?.(all);for(const share of [.5,.62,.74,.86,.95]){const found=seen(share);if(found.area>=all*.985)return found.from}
 return sign>0?lo[axis]+thick*.05:hi[axis]-thick*.05
}
// Puts a piece of a part into `out`, with the faces of the part raised along their normals.
export function lift(piece,mark,raise,out){ 
 const m=piece.getMesh(),n=m.numProp,p=m.vertProperties,key=i=>[p[n*i],p[n*i+1],p[n*i+2]].map(x=>Math.round(x*1e7)).join(),lean=new Map(),spots=new Map(),faces=[]
 for(let r=0;r<m.runOriginalID.length;r++)if(m.runOriginalID[r]===mark)for(let i=m.runIndex[r];i<m.runIndex[r+1];i+=3){
  const [a,b,d]=[0,1,2].map(k=>m.triVerts[i+k]),A=[0,1,2].map(k=>p[n*a+k]),u=[0,1,2].map(k=>p[n*b+k]-A[k]),v=[0,1,2].map(k=>p[n*d+k]-A[k]),w=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]]
  for(const q of [a,b,d]){const at=key(q);if(!lean.has(at))lean.set(at,[0,0,0]);const l=lean.get(at);for(let k=0;k<3;k++)l[k]+=w[k]}
 }
 for(let i=0;i<m.triVerts.length;i++){const v=m.triVerts[i],at=key(v);if(!spots.has(at)){const l=lean.get(at),far=l?Math.hypot(...l)||1:1;spots.set(at,out.position.length/3);out.position.push(...[0,1,2].map(k=>p[n*v+k]+(l?l[k]/far*raise:0)))}faces.push(spots.get(at))}
 out.index.push(...faces)
}
// A panel on a part that is not closed, such as an open tube: the outline is laid over it like a cloth.
function drape(s,id,target,object,sides,contours,o,out,keep){
 const {points,index}=readMesh(object),corners=gather(points,index),tree=makeTree(corners);fit(tree,corners);const kernel=geometryKernel()
 for(const view of sides){
  const axis=3-view.u-view.v,sign=view.dir[axis],start=sign>0?target.hi[axis]+.01:target.lo[axis]-.01,all=contours.flat(),wide=Math.max(...[0,1].map(k=>Math.max(...all.map(p=>p[k]))-Math.min(...all.map(p=>p[k])))),sheet=keep(keep(kernel.Manifold.extrude(contours,1)).scale([1/wide,1/wide,.01])),m=keep(sheet.refineToLength(.03)).getMesh(),depth=new Map(),first=out.position.length/3;let missed=0,known=null
  const touch=(u,v)=>{const key=Math.round(u*1e7)+','+Math.round(v*1e7);if(!depth.has(key)){const from=place(view,u,v,start),hit=castRay(tree,...from,...view.dir.map(x=>-x));if(hit)known=from[axis]-sign*hit.distance;else missed++;depth.set(key,hit?known:null)}return depth.get(key)}
  const count=m.vertProperties.length/m.numProp;for(let i=0;i<count;i++)touch(m.vertProperties[i*m.numProp]*wide,m.vertProperties[i*m.numProp+1]*wide)
  if(known===null||missed>depth.size*.05)s.failHead('OVERLAY',id+' misses '+target.id,'From this side the outline must lie over the part.',{parts:[target.id]})
  for(let i=0;i<count;i++){const q=i*m.numProp,u=m.vertProperties[q]*wide,v=m.vertProperties[q+1]*wide,h=touch(u,v)??known,p=place(view,u,v,h+sign*(m.vertProperties[q+2]>.005?o.raise:-o.raise*.4));out.position.push(...p)}
  const right=(view.u===0&&view.v===1?1:view.u===2?-1:-1)*sign>0;for(let i=0;i<m.triVerts.length;i+=3){const [a,b,c]=[m.triVerts[i]+first,m.triVerts[i+1]+first,m.triVerts[i+2]+first];out.index.push(a,...(right?[b,c]:[c,b]))}
 }
}
// overlay window on body facing sides [(z,y),...] round 3cm raise 2mm mat glass
function overlay(s){
 const {c}=s,id=c.newId(s);s.take('on')
 const target=s.ref();s.take('facing')
 const sides=readView(s),o={raise:Math.max(target.width,target.height,target.depth)*.004,round:0,smooth:false,at:[0,0]}
 let list,material=null,words=null
 if(s.eat('text')){words=readText(s);list=words.outlines[0]}
 else if(s.peek()==='ellipse'||s.peek()==='rect'){const kind=s.name(),[w,h]=s.lengths(2);if(!(w>0&&h>0))s.failHead('DIMENSION','Non-positive dimensions on '+id,'Give a width and a height.');list=kind==='rect'?[[-w/2,-h/2],[w/2,-h/2],[w/2,h/2],[-w/2,h/2]]:Array.from({length:48},(_,i)=>[w/2*Math.cos(i/24*Math.PI),h/2*Math.sin(i/24*Math.PI)])}
 else list=s.series(()=>s.lengths(2),20000)
 while(s.peek()){
  const t=s.tok(),key=s.name()
  if(key==='raise'){o.raise=s.length();if(!(o.raise>0))s.fail('RANGE','raise must be positive','Use how far the panel stands out, such as 2mm.',{},t)}
  else if(key==='round')o.round=s.length();else if(key==='smooth')o.smooth=true;else if(key==='at')o.at=s.lengths(2)
  else if(key==='mat'){material=s.peek();s.find(c.materials,'material')}
  else if(c.materials.has(key))material=key
  else s.fail('CLAUSE','Unknown overlay option '+key,'Use at, raise, round, smooth or a material.',c.suggest(key,['at','raise','round','smooth','mat',...c.materials.keys()]),t)
 }
 if(list.length<3)s.failHead('OVERLAY','An outline needs three points','List the corners of the panel as seen from that side.')
 if(o.smooth)list=flowing(list,true);else if(o.round)list=roundCorners(list,o.round)
 // Words are read from the side that they face.
 const flip=words&&(sides[0].dir[2]<0||sides[0].dir[0]>0||sides[0].dir[1]>0)
 if(words&&sides.length>1)s.failHead('OVERLAY','Words face one side','Use left or right and lay them on twice.')
 const contours=(words?words.outlines:[list]).map(line=>line.map(([a,b])=>[a*(flip&&sides[0].v===1?-1:1)+o.at[0],(words?(b-words.size/2)*(flip&&sides[0].v===2?-1:1):b)+o.at[1]]))
 if(!words&&area(contours[0])<0)contours[0].reverse();if(flip)contours.forEach(line=>line.reverse())
 const kernel=geometryKernel(),made=[],keep=q=>{made.push(q);return q},out={position:[],index:[]}
 try{
  c.withModel([c.nodes.get(target.id)],model=>{
   const object=model.objects.get(target.id);let solid;try{solid=c.solidOf(target.id,()=>makeSolid(object))}catch{drape(s,id,target,object,sides,contours,o,out,keep);return}
   const own=solid.originalID?.()??-1,base=own<0?keep(solid.asOriginal()):solid,mark=base.originalID()
   // For both sides one piece goes through the part, so that a patch over the toe of a shoe has no gap in the middle.
   for(const view of sides.slice(-1)){
    const both=sides.length>1,axis=3-view.u-view.v,sign=view.dir[axis],mid=both?(target.lo[axis]+target.hi[axis])/2:depthOf(base,contours,view,target,keep,covered=>{if(!words)return;const full=keep(new kernel.CrossSection(contours,'NonZero')).area();if(covered<full*.97)c.warnings.push({code:'TEXT_CUT',line:s.head.line,message:'The edge of '+target.id+' cuts off '+Math.round((1-covered/full)*100)+'% of the words '+id,hint:'Move them with at, or write them smaller.',parts:[id,target.id]})}),far=(target.hi[axis]-target.lo[axis])*(both?1.5:1.1)+o.raise*4,flat=keep(kernel.Manifold.extrude(contours,far))
    // The extrusion runs along its own z. Turn it so that it starts in the middle of the part and leaves on this side.
    const e=[[0,0,0],[0,0,0],[0,0,0]];e[0][view.u]=1;e[1][view.v]=1;e[2][axis]=sign;const shift=[0,0,0];shift[axis]=both?mid-sign*far/2:mid
    const prism=keep(flat.transform([...e[0],0,...e[1],0,...e[2],0,...shift,1])),piece=keep(base.intersect(prism))
    if(piece.isEmpty())s.failHead('OVERLAY',id+' misses '+target.id,'From this side the outline must lie over the part. '+target.id+' reaches from ('+[target.lo[view.u],target.lo[view.v]].map(x=>Math.round(x*1e3)+'mm').join()+') to ('+[target.hi[view.u],target.hi[view.v]].map(x=>Math.round(x*1e3)+'mm').join()+').',{parts:[target.id]})
    lift(piece,mark,o.raise,out)
   }
  })
  const mesh=finishNormals(out.position,out.index),node={kind:'mesh',id,mesh,...(c.materials.get(material)||c.finishOf(target.id))},box=c.withModel([node],model=>c.boundsOf(model.box(model.root)))
  c.count(s,mesh.index.length/3);c.addPart(s,node,{id,line:s.head.line,kind:'overlay',on:target.id,...box});if(material)c.paint(id,{material});else c.paint(id,{source:target.id})
 }finally{for(let i=made.length-1;i>=0;i--)made[i].delete()}
}
// strip seam on body facing right [(z,y),...] width 3mm raise .3mm [smooth] [closed] [dash (3mm,2mm)] mat black
function strip(s){
 const {c}=s,id=c.newId(s);s.take('on')
 const target=s.ref();s.take('facing')
 const sides=readView(s),points=s.series(()=>s.lengths(2),20000),o={width:Math.max(target.width,target.height,target.depth)*.006,raise:null,smooth:false,closed:false,dash:null}
 let material=null
 while(s.peek()){
  const t=s.tok(),key=s.name()
  if(key==='width'||key==='raise'){o[key]=s.length();if(!(o[key]>0))s.fail('RANGE',key+' must be positive','Use a size such as 3mm.',{},t)}
  else if(key==='smooth')o.smooth=true;else if(key==='closed')o.closed=true
  else if(key==='dash'){o.dash=s.lengths(2);if(!o.dash.every(x=>x>0))s.fail('RANGE','Dashes need two positive lengths','Write dash (3mm,2mm) for the stitch and the gap.',{},t)}
  else if(key==='mat'){material=s.peek();s.find(c.materials,'material')}
  else if(c.materials.has(key))material=key
  else s.fail('CLAUSE','Unknown strip option '+key,'Use width, raise, smooth, closed, dash or a material.',c.suggest(key,['width','raise','smooth','closed','dash','mat',...c.materials.keys()]),t)
 }
 if(points.length<2)s.failHead('STRIP','A strip needs two points','List the points of the line as seen from that side.')
 o.raise??=o.width*.35
 const line=o.smooth?flowing(points,o.closed,14):o.closed?[...points,points[0]]:points;if(o.smooth&&o.closed)line.push(line[0])
 const position=[],index=[],step=o.width*.8;let missed=0,total=0
 c.withModel([c.nodes.get(target.id)],model=>{
  const {points:p,index:q}=readMesh(model.objects.get(target.id)),corners=gather(p,q),tree=makeTree(corners);fit(tree,corners)
  const reach=Math.hypot(target.width,target.height,target.depth)
  for(const view of sides){
   const axis=3-view.u-view.v,sign=view.dir[axis],start=(target.lo[axis]+target.hi[axis])/2+sign*reach
   const touch=(u,v)=>{const from=place(view,u,v,start),hit=castRay(tree,...from,...view.dir.map(x=>-x));if(!hit)return null;const o9=9*hit.triangle;from[axis]-=sign*hit.distance;return {p:from,t:o9}}
   // Walk along the line in even steps and press five points across it onto the surface.
   const path=[];let run=0
   for(let i=0;i<line.length-1;i++){const [a,b]=[line[i],line[i+1]],far=Math.hypot(b[0]-a[0],b[1]-a[1]);if(far<1e-12)continue;const n=Math.max(1,Math.ceil(far/step));for(let k=i===0||path.length===0?0:1;k<=n;k++)path.push({u:a[0]+(b[0]-a[0])*k/n,v:a[1]+(b[1]-a[1])*k/n,run:run+far*k/n});run+=far}
   const loop=o.closed&&!o.dash;if(loop)path.pop()
   const rows=path.map((at,i)=>{
    const a=path[loop?(i+path.length-1)%path.length:Math.max(0,i-1)],b=path[loop?(i+1)%path.length:Math.min(path.length-1,i+1)],l=Math.hypot(b.u-a.u,b.v-a.v)||1,nu=-(b.v-a.v)/l,nv=(b.u-a.u)/l,row=[];total++
    for(const w of [-1,-.6,0,.6,1]){const hit=touch(at.u+nu*w*o.width/2,at.v+nv*w*o.width/2);if(!hit){missed++;return null}row.push(hit.p)}
    // On a slope the strip would look wider than asked. Bring its edges back.
    const wide=Math.hypot(...[0,1,2].map(k=>row[4][k]-row[0][k]));if(wide>o.width*1.02&&wide<o.width*4){const m=row[2];for(const j of [0,1,3,4])row[j]=row[j].map((x,k)=>m[k]+(x-m[k])*o.width/wide)}
    return {row,run:at.run}
   })
   const runs=[];let now=null
   for(const r of rows){const on=r&&(!o.dash||r.run%(o.dash[0]+o.dash[1])<o.dash[0]);if(on){if(!now)runs.push(now=[]);now.push(r)}else now=null}
   for(const list of runs){
    if(list.length<2)continue
    const ring=loop&&list.length===rows.length,first=position.length/3,cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],high=[.12,.8,1,.8,.12]
    list.forEach(({row},i)=>{
     const a=list[ring?(i+list.length-1)%list.length:Math.max(0,i-1)].row[2],b=list[ring?(i+1)%list.length:Math.min(list.length-1,i+1)].row[2];let m=cross([0,1,2].map(k=>b[k]-a[k]),[0,1,2].map(k=>row[4][k]-row[0][k])),l=Math.hypot(...m)||1;if(m[axis]*sign<0)l=-l;m=m.map(x=>x/l)
     const end=!ring&&(i===0||i===list.length-1)?.35:1
     row.forEach((q,j)=>position.push(...q.map((x,k)=>x+m[k]*o.raise*high[j]*end)));for(const j of [4,0])position.push(...row[j].map((x,k)=>x-m[k]*Math.max(o.raise*.6,o.width*.08)))
    })
    const n=7,count=list.length,tri=(a,b,d)=>index.push(first+a,first+b,first+d),rowsOf=ring?count:count-1
    // Which way the ring of seven runs depends on the side. Decide once from the first quad.
    const P=i=>position.slice(3*(first+i),3*(first+i)+3),A=P(0),u=P(1).map((x,k)=>x-A[k]),v=P(n).map((x,k)=>x-A[k]),flip=cross(u,v)[axis]*sign<0
    for(let i=0;i<rowsOf;i++)for(let j=0;j<n;j++){const a=i*n+j,b=i*n+(j+1)%n,d=(i+1)%count*n+j,e=(i+1)%count*n+(j+1)%n;if(flip){tri(a,d,b);tri(b,d,e)}else{tri(a,b,d);tri(b,e,d)}}
    if(!ring)for(const [i,turn] of [[0,true],[count-1,false]])for(let j=1;j<n-1;j++){const a=i*n,b=i*n+j,d=i*n+j+1;if(turn!==flip)tri(a,d,b);else tri(a,b,d)}
   }
  }
 })
 if(!index.length)s.failHead('STRIP',id+' misses '+target.id,'From this side the line must lie over the part.',{parts:[target.id]})
 const mesh=finishNormals(position,index),node={kind:'mesh',id,mesh,...(c.materials.get(material)||c.finishOf(target.id))},box=c.withModel([node],model=>c.boundsOf(model.box(model.root)))
 c.count(s,mesh.index.length/3,'Use a wider or shorter strip.');c.addPart(s,node,{id,line:s.head.line,kind:'strip',on:target.id,...box});if(material)c.paint(id,{material});else c.paint(id,{source:target.id})
 if(missed>total*.1)c.warnings.push({code:'STRIP',line:s.head.line,message:Math.round(missed/total*100)+'% of '+id+' lies beside '+target.id,hint:'Move its points onto the part, or choose the side from which the line is visible.',parts:[id]})
}
export const rows={hull:hullRow}
export const commands={hull,overlay,strip}
