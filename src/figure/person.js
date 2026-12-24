import {capsule,ellipsoid,makeField} from './field.js'
import {makeSheet,sheetMesh} from '../cloth.js'
import {makeSkinner} from './skinner.js'
import {multiply,transform,turnAround} from '../pose.js'
import {Quaternion,Vector3} from 'three'
import {bodyPoints,bodyShapes} from './body.js'
import {eyeCenter,eyeRadius,faceShapes,headShapes,jawPivot,jawShare,lidLines,lipLine,mouthWidth,neckShapes} from './head.js'
import {growHair,haircuts,ribbons,hairDensity} from './hair.js'
import {faceFront,growBeard,growBrows,growLashes,makeNails} from './details.js'
import {makeApron,makeStraps,makeTie,makeTrim,opening,outerColors,shirtCollar,shirtFront,shirtSeams} from './coat.js'
import {hatColors,hatLine,layCloth,makeCollar,makeGlasses,makeHat} from './wear.js'
import {hairPicture,paintEye,paintHand,paintHead} from './paint.js'

const add=(a,b,k=1)=>a.map((x,i)=>x+k*b[i]),mix=(a,b,t)=>a.map((x,i)=>x+(b[i]-x)*t),cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],unit=a=>{const n=Math.hypot(...a)||1;return a.map(x=>x/n)}
const sides=[['left',1],['right',-1]]
const edges={low:{face:.5,head:.8,body:1.9,hand:.62,keep:.05},standard:{face:.27,head:.5,body:1.25,hand:.33,keep:.02},high:{face:.19,head:.36,body:.9,hand:.24,keep:.008}}
export const personOptions={height:1.75,female:0,weight:.4,muscle:.4,age:30,head:1.04,eyes:1,jaw:.5,nose:.5,lips:.5,cheeks:.5,sleeves:.45,legs:1}

// Joints of a person, in centimetres.
function personJoints(points,place){
 const joints=[],joint=(id,parent,point,more)=>joints.push({id,parent,point,axis:[0,1,0],limits:[0,180],kind:'ball',...more}),hinge=(axis,low,high)=>({kind:undefined,axis,limits:[low,high]})
 joint('root',null,[0,0,0],{kind:'free'});joint('pelvis','root',points.pelvis);joint('spine','pelvis',points.spine,{limits:[0,70]});joint('chest','spine',points.chest,{limits:[0,70]})
 joint('neck','chest',points.neck,{limits:[0,70]});joint('head','neck',points.head,{limits:[0,80],tip:place([0,11.5,0])});joint('jaw','head',place(jawPivot),{...hinge([1,0,0],-3,32),tip:place([0,-10,7])})
 for(const [name,s] of sides){
  const p=key=>points[key+'_'+name],{along,inward,across}=points['hand_'+name],arm=unit(add(p('elbow'),p('shoulder'),-1)),finger=unit(cross(along,inward))
  joint('eye_'+name,'head',place(eyeCenter(s)),{limits:[0,45],tip:place([s*3.15,0,9])})
  joint('clavicle_'+name,'chest',p('clavicle'),{limits:[0,45]});joint('shoulder_'+name,'clavicle_'+name,p('shoulder'))
  joint('elbow_'+name,'shoulder_'+name,p('elbow'),hinge(unit(cross(arm,[0,0,1])),0,155));joint('wrist_'+name,'elbow_'+name,p('wrist'),{limits:[0,100]})
  for(const f of ['index','middle','ring','little'])for(const k of [1,2,3])joint(f+k+'_'+name,k===1?'wrist_'+name:f+(k-1)+'_'+name,p(f+k),{...hinge(finger,k===1?-30:-5,k===2?110:92),...(k===3?{tip:p(f+'_tip')}:{})})
  const thumb=unit(add(p('thumb2'),p('thumb1'),-1)),curl=unit(cross(thumb,add(inward,across,-.9)))
  joint('thumb1_'+name,'wrist_'+name,p('thumb1'),{limits:[0,70]});joint('thumb2_'+name,'thumb1_'+name,p('thumb2'),hinge(curl,-15,70));joint('thumb3_'+name,'thumb2_'+name,p('thumb3'),{...hinge(curl,-15,85),tip:p('thumb_tip')})
  joint('hip_'+name,'pelvis',p('hip'),{limits:[0,130]});joint('knee_'+name,'hip_'+name,p('knee'),hinge([1,0,0],0,155));joint('ankle_'+name,'knee_'+name,p('ankle'),{limits:[0,70]});joint('toes_'+name,'ankle_'+name,p('toes'),{...hinge([-1,0,0],-30,65),tip:add(p('toes'),[0,-1,6])})
 }
 return joints
}
const widthOf=bone=>/index|middle|ring|little/.test(bone)?.55:/thumb/.test(bone)?.9:/wrist/.test(bone)?1.6:/toes/.test(bone)?1.5:/elbow|knee|ankle/.test(bone)?3.4:/shoulder/.test(bone)?4.6:/hip/.test(bone)?6:/neck|head/.test(bone)?3.5:7

// Where the hanging joints of a skirt and of long hair sit.
const skirtColumns=20,skirtRows=5
// Radius of the waistband in a direction: just outside the body, and wider toward the hem.
function skirtRadius(body,angle,y,t,o){
 const dx=Math.sin(angle),dz=Math.cos(angle);let low=4,high=40
 for(let i=0;i<24;i++){const r=(low+high)/2;if(body.distance(dx*r,y,dz*r)<1.9)low=r;else high=r}
 return high*lerp(1,1.3+.55*o.skirt,t)
}
function hangingJoints(o,points,place,styleLength,body){
 const joints=[],sets=[]
 if(o.skirt){
  const top=98,hem=top-(top-12)*o.skirt,chains=[]
  for(let c=0;c<skirtColumns;c++){
   const a=c/skirtColumns*2*Math.PI,at=t=>{const wide=skirtRadius(body,a,top,t,o);return [Math.sin(a)*wide,lerp(top,hem,t),Math.cos(a)*wide]},ids=[]
   for(let k=0;k<skirtRows;k++){const id='skirt'+c+'_'+k;ids.push(id);joints.push({id,parent:k?'skirt'+c+'_'+(k-1):'pelvis',point:at(k/skirtRows),axis:[0,1,0],limits:[0,180],kind:'ball',...(k===skirtRows-1?{tip:at(1)}:{})})}
   chains.push(ids)
  }
  sets.push({kind:'skirt',chains})
 }
 if(styleLength>24){
  const chains=[]
  for(const [name,x,z] of [['back',0,-7.8],['left',7.6,-3.2],['right',-7.6,-3.2]]){
   const from=place([x,-3,z]),length=Math.min(60,styleLength-1),ids=[]
   for(let k=0;k<4;k++){const id='hair_'+name+k,at=t=>{
     // The chain lies on the back and the shoulders, never inside them.
     let p=[from[0]*(1+.12*t),from[1]-length*t,from[2]];for(let i=0;i<60&&body.distance(...p)<3.2;i++)p=add(p,[name==='back'?0:Math.sign(x)*.12,0,-.45]);return p
    };ids.push(id);joints.push({id,parent:k?'hair_'+name+(k-1):'head',point:at(k/4),axis:[0,1,0],limits:[0,180],kind:'ball',...(k===3?{tip:at(1)}:{})})}
   chains.push(ids)
  }
  sets.push({kind:'hair',chains})
 }
 return {joints,sets}
}
const lerp=(a,b,t)=>a+(b-a)*t
// A body is made once and can then take any pose.
export function makePerson(kernel,given={},detail='standard'){const {pose,...body}=given;return posePerson(makeBody(kernel,body,detail),pose)}
export function posePerson(body,name){
 const {order,toWorld,scale,options}=body,parts=body.parts.map(part=>({...part,mesh:{...part.mesh}})),joints=body.joints.map(joint=>({...joint}))
 if(name!=='a')relax({parts,joints,order,toWorld,scale,pose:poses[name]})
 return {...body,parts,joints:joints.map(joint=>({...joint,point:toWorld(joint.point),...(joint.tip?{tip:toWorld(joint.tip)}:{})})),dials:['blink_left','blink_right','smile','frown','pucker','wide','brow_up','brow_down','press'],options:{...options,pose:name}}
}
export function makeBody(kernel,given={},detail='standard',memory){
 // Children have a larger head, a narrow straight body and none of the shapes that come with growing up.
 const o={...personOptions,...given},edge=edges[detail],grown=Math.max(0,Math.min(1,((given.age??30)-12)/6)),child=1-grown,body={female:o.female*grown,weight:o.weight,muscle:o.muscle*(.25+.75*grown),child}
 if(given.head===undefined)o.head=1+.42*Math.max(0,Math.min(1,(15-o.age)/11))
 // Eyes are almost full grown at birth, so they look large in a small face.
 if(given.eyes===undefined)o.eyes=1+.24*Math.max(0,Math.min(1,(15-o.age)/10))+.06*o.female
 const face={...body,female:Math.max(o.female*grown,child*.7),age:o.age,eyes:o.eyes,jaw:o.jaw,nose:o.nose,lips:o.lips,cheeks:o.cheeks}
 const points=bodyPoints(body),hs=o.head,origin=[0,152-2.4*child+11.5*hs,2],place=p=>p.map((x,i)=>origin[i]+hs*x),unplace=p=>p.map((x,i)=>(x-origin[i])/hs)
 const crown=origin[1]+11.4*hs,sole=o.shoes===false?0:2.2,scale=o.height/(crown+sole),toWorld=p=>[p[0]*scale,(p[1]+sole)*scale,p[2]*scale]
 const moved=(shape,by)=>shape.kind===0?{...shape,c:by(shape.c),r:shape.r.map(x=>x*hs),k:shape.k*hs}:{...shape,a:by(shape.a),b:by(shape.b),r1:shape.r1*hs,r2:shape.r2*hs,k:shape.k*hs}
 const trunk=bodyShapes(points,body),necks=neckShapes(body).map(shape=>({...shape,...(shape.kind===0?{c:add(shape.c,[0,163.5,2])}:{a:add(shape.a,[0,163.5,2]),b:add(shape.b,[0,163.5,2])})})),faces=headShapes(face).map(shape=>moved(shape,place))
 const style=haircuts[o.haircut??(o.age<16||o.female>.5?'bob':'short')],styleLength=style?Math.max(style.top,style.sides)*(o.hairLength??1)*(style.level!==undefined?.5:1):0,hanging=hangingJoints(o,points,place,styleLength,makeField([...trunk,...necks],3))
 if(o.skirt)o.legs=Math.min(o.legs,.3)
 const joints=[...personJoints(points,place),...hanging.joints]
 const work=makeSkinner(kernel,{shapes:[...trunk,...necks,...faces],joints,toWorld,widthOf,memory}),{field:skin,parts,order,keep,region,trim,thinner,finish,weights:plain,push,rigid}=work
 const byJaw=(p,values)=>{const q=unplace(p),share=q[1]>-15?jawShare(q):0,head=values.get('head')||0;if(share&&head){values.set('head',head*(1-share));values.set('jaw',head*share)}}
 const weights=Object.assign((mesh,{jaw=false,field}={})=>plain(mesh,{...(field?{on:field}:{}),...(jaw?{split:byJaw,rounds:0}:{})}),{order})
 try{
  // --- Head
  const low=Math.min(143,points.neck[1]-3),half=11*Math.max(1,hs)
  // The face needs finer triangles than the back of the skull. Both halves meet in one plane.
  const split=[0,0,origin[2]-4.2*hs],front=trim(region(skin,[-half,low-1.5,split[2]-1],[half,crown+1.5,origin[2]+13.5*hs],edge.face*hs),split,[0,0,1]),rear=trim(region(skin,[-half,low-1.5,origin[2]-13*hs],[half,crown+1.5,split[2]+1],edge.head*hs),split,[0,0,-1])
  let head=trim(keep(front.add(rear)),[0,low,0],[0,1,0])
  const lids=lidLines(o.eyes,body),cutters=[]
  for(const [,s] of sides){
   const [cx,cy,cz]=eyeCenter(s),line=[],n=26
   for(let i=0;i<=n;i++){const x=lids.inner+(lids.outer-lids.inner)*i/n;line.push([x,lids.lower(x)])}
   for(let i=n-1;i>0;i--){const x=lids.inner+(lids.outer-lids.inner)*i/n;line.push([x,lids.upper(x)])}
   const outline=line.map(([x,y])=>[origin[0]+hs*(cx+s*x),origin[1]+hs*(cy+y)]);if(s<0)outline.reverse()
   cutters.push(keep(keep(kernel.Manifold.extrude([outline],8*hs)).translate([0,0,origin[2]+hs*(cz+.35)])))
  }
  const lipsLine=[],steps=30
  for(let i=0;i<=steps;i++){const x=-mouthWidth+2*mouthWidth*i/steps;lipsLine.push([x,lipLine(x)-.008*Math.sqrt(Math.max(0,1-(x/mouthWidth)**2))-.004])}
  for(let i=steps;i>=0;i--){const x=-mouthWidth+2*mouthWidth*i/steps;lipsLine.push([x,lipLine(x)+.008*Math.sqrt(Math.max(0,1-(x/mouthWidth)**2))+.004])}
  cutters.push(keep(keep(kernel.Manifold.extrude([lipsLine.map(([x,y])=>[origin[0]+hs*x,origin[1]+hs*y])],9*hs)).translate([0,0,origin[2]+hs*4])))
  cutters.push(keep(keep(keep(kernel.Manifold.sphere(1,40)).scale([2.7*hs,1.65*hs,3.1*hs])).translate(place([0,-7.1,4.35]))))
  head=thinner(keep(head.subtract(keep(kernel.Manifold.union(cutters)))),edge.keep*hs)
  const [face3d,mouth]=finish(head,skin,p=>{const q=unplace(p);return Math.abs(q[0])<2.9&&q[1]<-4&&q[1]>-9.6&&q[2]>.5&&q[2]<8.75})
  const painted=paintHead(face3d,{unplace,skin:o.skin||'#d2a184',lips:o.lipColor,brows:o.hair||'#3a2a1e',beard:o.beard||0,scalp:o.haircut==='bald'?0:1,female:o.female,age:o.age,size:{low:512,standard:1024,high:2048}[detail],relief:detail!=='low',strands:detail!=='low',full:.72+o.lips*.5+o.female*.1-.22*Math.max(0,Math.min(1,(o.age-35)/45)),eyes:o.eyes})
  face3d.uv=painted.uv
  const shapes=Object.entries(faceShapes({eyes:o.eyes,female:o.female})).map(([id,run])=>({id,run:p=>{const d=run(unplace(p));return d?d.map(x=>x*hs*scale):null}}))
  push('head',face3d,{picture:painted.picture,relief:painted.relief,gloss:painted.gloss,rough:.52,scatter:true},{skin:weights(face3d,{jaw:true}),shapes})
  push('mouth',mouth,{color:'#4a1c1c',rough:.9},{skin:weights(mouth,{jaw:true}),shapes})
  comb({o,face3d,skin,place,unplace,hs,detail,toWorld,push,weights,joints})
  if(detail!=='low')groom({o,face3d,skin,place,unplace,hs,scale,detail,toWorld,push,weights,body})
  if(o.hat)for(const {id,mesh,look} of makeHat(o.hat,{distance:(x,y,z)=>skin.distance(...place([x,y,z]))/hs,color:o.hatColor||hatColors[o.hat],trim:o.trim})){const rest=mesh.rest.map(place);push(id,{rest,position:rest.flatMap(toWorld),normal:mesh.normal,uv:mesh.uv,index:mesh.index},{double:true,...look},{joint:'head'})}
  if(o.glasses)for(const {id,mesh,look} of makeGlasses(o.glasses,{distance:(x,y,z)=>skin.distance(...place([x,y,z]))/hs,color:o.glassesColor})){const rest=mesh.rest.map(place);push(id,{rest,position:rest.flatMap(toWorld),normal:mesh.normal,uv:mesh.uv,index:mesh.index},look,{joint:'head'})}
  // --- Eyes, teeth and tongue
  const er=eyeRadius*o.eyes*hs
  for(const [name,s] of sides){
   const mesh=eyeball(er,detail==='low'?16:32),c=place(eyeCenter(s))
   mesh.rest=mesh.local.map(p=>add(p,c));mesh.position=mesh.rest.flatMap(toWorld)
   push('eye_'+name,mesh,{picture:paintEye(o.iris||'#6b5a34'),rough:.04,coat:1},{joint:'eye_'+name})
  }
  const teeth=(y,flip)=>Array.from({length:12},(_,i)=>{const t=(i-5.5)/5.5,a=t*1.18,w=[.42,.36,.38,.36,.4,.5][Math.floor(Math.abs(i-5.5))];return ellipsoid([2.05*Math.sin(a),y,4.8+2.35*Math.cos(a)],[w,.52,.27],.04,{turn:[flip*6,a*57.3,0]})}).map(shape=>moved(shape,place))
  const box=(lo,hi)=>[place(lo),place(hi)]
  // The small pink corner of each eye.
  if(detail!=='low'){const cx=3.15+lids.inner+.1,cz=6.85+Math.sqrt(Math.max(.1,(eyeRadius*o.eyes)**2-lids.inner**2))+.02;rigid('eye_corners','head',sides.map(([,s])=>ellipsoid(place([s*cx,-.14*o.eyes,cz]),[.17*hs*o.eyes,.12*hs*o.eyes,.16*hs],.05)),{color:'#b8756a',rough:.2,coat:.8},.05*hs,...box([-cx-.4,-.5,cz-.4],[cx+.4,.3,cz+.4]))}
  rigid('teeth_upper','head',teeth(-6.55,1),{color:'#eee7d6',rough:.22,coat:.6},.16*hs,...box([-2.8,-7.3,5],[2.8,-5.8,8.2]))
  rigid('teeth_lower','jaw',teeth(-7.6,-1).map(shape=>({...shape,c:add(shape.c,[0,0,-.22*hs])})),{color:'#e9e1cf',rough:.22,coat:.6},.16*hs,...box([-2.8,-8.3,5],[2.8,-6.9,8]))
  rigid('tongue','jaw',[ellipsoid(place([0,-8,4.6]),[1.5*hs,.62*hs,2.5*hs],.3)],{color:'#a4525a',rough:.4},.35*hs,...box([-2,-9,1.5],[2,-7,7.6]))
  // --- Arms and hands
  const sleeve=Math.max(.12,Math.min(o.outer?1.02:.97,o.outer&&o.outer!=='vest'?1.02:o.sleeves))
  for(const [name,s] of sides){
   const p=key=>points[key+'_'+name],shoulder=p('shoulder'),elbow=p('elbow'),wrist=p('wrist'),{along}=points['hand_'+name],total=29.5+25.5,at=t=>t*total<29.5?mix(shoulder,elbow,t*total/29.5):mix(elbow,wrist,(t*total-29.5)/25.5)
   const cut=add(wrist,along,-.4),reach=points['middle_tip_'+name],lo=[0,1,2].map(k=>Math.min(cut[k],reach[k],points['thumb_tip_'+name][k])-6),hi=[0,1,2].map(k=>Math.max(cut[k],reach[k],points['thumb_tip_'+name][k])+6)
   const hand=finish(thinner(trim(region(skin,lo,hi,edge.hand),cut,along),edge.keep*.6),skin),look=o.gloves?{color:o.gloves,rough:.72}:{color:o.skin||'#d2a184',rough:.55,scatter:true}
   if(detail!=='low'&&!o.gloves)Object.assign(look,adornHand({o,name,points,wrist,hand,skin,detail,push,order,toWorld}))
   push('hand_'+name,hand,look,{skin:weights(hand)})
   const from=at(Math.max(.05,sleeve-.05)),a=[0,1,2].map(k=>Math.min(from[k],wrist[k])-7),b=[0,1,2].map(k=>Math.max(from[k],wrist[k])+7)
   {const arm=finish(thinner(trim(trim(region(skin,a,b,edge.body*.7),from,along),cut,along.map(x=>-x)),edge.keep*1.5),skin);push('arm_'+name,arm,{color:o.skin||'#d2a184',rough:.55,scatter:true},{skin:weights(arm)})}
  }
  if(o.skirt)sewSkirt({o,skin,push,order,toWorld,detail})
  clothe({o,toWorld,detail,points,trunk,necks,skin,edge,region,trim,thinner,keep,finish,weights,push,kernel})
  work.done()
  return {parts,joints,order,toWorld,scale,sole,points,options:o,
   // What long hair and skirts must not pass through.
   sway:hanging.sets.map(({kind,chains})=>({kind,chains,ring:kind==='skirt',shapes:kind==='skirt'?trunk.filter(shape=>!shape.carve&&/^(pelvis|hip|knee|ankle)/.test(shape.bone)&&!/toes/.test(shape.bone)):[...trunk.filter(shape=>/^(chest|spine)/.test(shape.bone)),...necks,...faces.filter(shape=>!shape.carve&&shape.r?.[0]>4*hs)]}))}
 }finally{work.dispose()}
}
// Hair grows from the triangles of the scalp. Long hair follows the neck and the chest below the chin.
function comb({o,face3d,skin,place,unplace,hs,detail,toWorld,push,weights,joints}){
 const style=haircuts[o.haircut??(o.age<16||o.female>.5?'bob':'short')]
 if(!style)return
 const about={female:o.female,age:o.age},areas=[],faces=[],total={sum:0}
 for(let i=0;i<face3d.index.length;i+=3){
  const t=[0,1,2].map(k=>face3d.rest[face3d.index[i+k]]),q=t.map(unplace),middle=q.reduce((s,p)=>add(s,p,1/3),[0,0,0]),share=hairDensity(middle,about)
  if(share<.012||middle[1]<-7||o.hat&&Math.max(style.top,style.sides)*(o.hairLength??1)<14&&middle[1]>hatLine(middle[2],o.hat)+.2||Math.abs(middle[0])>7.6&&middle[1]<2.6&&middle[2]>-2.6)continue
  const size=Math.hypot(...cross(add(q[1],q[0],-1),add(q[2],q[0],-1)))*share;if(!(size>0))continue
  total.sum+=size;areas.push(total.sum);faces.push(q)
 }
 const roots=random=>{
  const x=random()*total.sum;let a=0,b=areas.length-1;while(a<b){const m=(a+b)>>1;if(areas[m]<x)a=m+1;else b=m}
  const [p,q,r]=faces[a],u=Math.sqrt(random()),v=random(),at=[0,1,2].map(k=>p[k]*(1-u)+q[k]*u*(1-v)+r[k]*u*v),n=skin.slope(place(at))
  return {p:add(at,n,-.05),n,side:clamp01((4.5-at[1])/5),fine:.38+.62*hairDensity(at,about)}
 }
 const count=Math.round({low:2600,standard:9500,high:14000}[detail]*style.strands),long=Math.max(style.top,style.sides)*(o.hairLength??1),segments=Math.max(2,Math.min({low:9,standard:14,high:16}[detail],Math.round(long/(style.curl||o.curl?.9:2.2))+2))
 const strands=growHair({roots,style:{...style,width:style.width*{low:1.9,standard:1,high:.82}[detail]},length:o.hairLength??1,curl:o.curl??0,count,segments,surface:p=>{const q=place(p);return {distance:skin.distance(q[0],q[1],q[2])/hs,get slope(){return skin.slope(q)}}},
  // Keep clear of the shirt over the shoulders.
  below:p=>.12+1.75*Math.max(0,Math.min(1,(-11.5-p[1])/3))/hs})
 // Long hair lies flat under a hat and comes out below it.
 if(o.hat&&long>=14)for(const {points} of strands)for(const p of points)if(p[1]>hatLine(p[2],o.hat)-.4){const q=place(p),d=skin.distance(...q)/hs;if(d>.22){const n=skin.slope(q);for(let k=0;k<3;k++)p[k]-=n[k]*(d-.22)}}
 const center=[0,1.5,-1],mesh=ribbons(strands,{outward:p=>p[1]>-6?add(p,center,-1):[p[0],0,p[2]+1]}),rest=[]
 for(let i=0;i<mesh.position.length;i+=3)rest.push(place(mesh.position.slice(i,i+3)))
 const made={rest,position:rest.flatMap(toWorld),normal:mesh.normal,uv:mesh.uv,index:mesh.index}
 push('hair',made,{picture:hairPicture(o.hair||'#3a2a1e'),rough:.72,double:true},long<14?{joint:'head'}:{skin:hangWeights(rest,unplace,weights.order,joints,skin)})
}
const clamp01=x=>x<0?0:x>1?1:x
// Brows, lashes and beard move with the skin below their roots.
function groom({o,face3d,skin,place,unplace,hs,scale,detail,toWorld,push,weights,body}){
 const distance=(x,y,z)=>skin.distance(...place([x,y,z]))/hs,front=faceFront(distance),old=clamp01((o.age-35)/45),dark=o.hair||'#3a2a1e',child=body.child,run=faceShapes({eyes:o.eyes,female:o.female})
 const send=(id,{mesh,roots},look,bind,shapes)=>{
  const rest=[];for(let i=0;i<mesh.position.length;i+=3)rest.push(place(mesh.position.slice(i,i+3)))
  push(id,{rest,position:rest.flatMap(toWorld),normal:mesh.normal,uv:mesh.uv,index:mesh.index},{double:true,...look},{...bind,shaped:roots,shapes})
 }
 const moving=Object.entries(run).map(([id,move])=>({id,run:p=>{const d=move(p);return d?d.map(x=>x*hs*scale):null}}))
 const all=joint=>({skinOf:roots=>({skin:weights({rest:roots.map(place),index:Array.from({length:roots.length-roots.length%3},(_,i)=>i)},{jaw:joint})})})
 const brows=growBrows({front,female:o.female,old,detail});send('brows',brows,{picture:hairPicture(dark),rough:.6},all(false).skinOf(brows.roots),moving)
 const lashes=growLashes({front,eyes:o.eyes,female:o.female,detail,child}),turned=lashes.roots.map((root,i)=>{const p=lashes.mesh.position.slice(3*i,3*i+3);return [...root,...p.map((x,k)=>x-root[k])]})
 // A lash turns with the lid that it grows from.
 const tilting=Object.entries(run).map(([id,move])=>({id,run:q=>{
  const root=q.slice(0,3),d=move(root);if(!d)return null
  if(!id.startsWith('blink'))return d.map(x=>x*hs*scale)
  const [,cy,cz]=eyeCenter(1),a=Math.atan2(root[1]-cy,root[2]-cz),b=Math.atan2(root[1]+d[1]-cy,root[2]+d[2]-cz),t=(b-a)*1.25,c=Math.cos(t),n=Math.sin(t),[,y,z]=q.slice(3)
  return [d[0],d[1]+c*y+n*z-y,d[2]+c*z-n*y-z].map(x=>x*hs*scale)
 }}))
 lashes.roots=turned;send('lashes',lashes,{color:o.female>.5?'#15100d':'#2a1f18',rough:.5},all(false).skinOf(turned.map(q=>q.slice(0,3))),tilting)
 if((o.beard||0)>=.3){
  const faces=[];for(let i=0;i<face3d.index.length;i+=3)faces.push([0,1,2].map(k=>unplace(face3d.rest[face3d.index[i+k]])))
  const beard=growBeard({faces,distance:p=>distance(...p),slope:p=>skin.slope(place(p)),amount:o.beard,detail})
  if(beard.roots.length)send('beard',beard,{picture:hairPicture(dark),rough:.7},all(true).skinOf(beard.roots),moving)
 }
}
// Nails, and a picture of the skin with knuckles, creases and the lines of the palm.
function adornHand({o,name,points,wrist,hand,skin,detail,push,order,toWorld}){
 const {along,across,inward}=points['hand_'+name],p=key=>points[key+'_'+name],locate=q=>{const d=add(q,wrist,-1);return [dot(d,along),dot(d,across),dot(d,inward)]}
 hand.palm=hand.rest.map((_,i)=>dot(hand.normal.slice(3*i,3*i+3),inward))
 const radii={index:1.12,middle:1.12,ring:1.06,little:.98},knuckles=Object.entries(radii).flatMap(([f,r])=>[[...locate(p(f+'1')).slice(0,2),0],[...locate(p(f+'2')).slice(0,2),1],[...locate(p(f+'3')).slice(0,2),1]].map((k,i)=>[k,r*(i?1:1.25)])),drawn=paintHand(hand,{skin:o.skin||'#d2a184',age:o.age,size:detail==='high'?1024:512,locate,knuckles})
 const fingers=Object.entries(radii).map(([f,r])=>({from:p(f+3),tip:p(f+'_tip'),back:inward.map(x=>-x),radius:r*.86*.92*.92*.92,joint:f+'3_'+name}))
 fingers.push({from:p('thumb3'),tip:p('thumb_tip'),back:unit(add(inward.map(x=>-x),across,.9)),radius:.92,joint:'thumb3_'+name})
 const {mesh,owner}=makeNails({fingers,distance:q=>skin.distance(...q)}),rest=[];for(let i=0;i<mesh.position.length;i+=3)rest.push(mesh.position.slice(i,i+3))
 push('nails_'+name,{rest,position:rest.flatMap(toWorld),normal:mesh.normal,uv:mesh.uv,index:mesh.index},{color:nailColor(o.nails||null,o.skin||'#d2a184'),rough:o.nails?.18:.32,coat:o.nails?1:.5,double:true},{skin:{indices:owner.flatMap(joint=>[order.get(joint),0,0,0]),weights:owner.flatMap(()=>[1,0,0,0])}})
 return {picture:drawn.picture,relief:drawn.relief}
}
const nailColor=(own,skin)=>own||'#'+[1,3,5].map((i,k)=>Math.round(Math.min(255,parseInt(skin.slice(i,i+2),16)*.72+[74,54,52][k])).toString(16).padStart(2,'0')).join('')
// Hair on the skull follows the head. Below it, each hair hangs from the nearest of the swinging chains.
function hangWeights(rest,unplace,order,joints,skin){
 const indices=[],weights=[],chains=['back','left','right'].map(name=>[0,1,2,3].map(k=>joints.find(joint=>joint.id==='hair_'+name+k))).filter(list=>list[0])
 for(const p of rest){
  const y=unplace(p)[1]
  let list
  if(chains.length){
   const top=chains[0][0].point[1],step=chains[0][0].point[1]-chains[0][1].point[1],level=Math.max(-1,Math.min(3.49,(top-p[1])/step-.5)),k=Math.floor(level),f=level-k,near=chains.map(chain=>({chain,d:Math.hypot(p[0]-chain[0].point[0],p[2]-chain[0].point[2])})).sort((a,b)=>a.d-b.d),share=.5*Math.max(0,1-(near[1].d-near[0].d)/2.2),id=(chain,i)=>i<0?'head':chain[Math.min(3,i)].id
   list=[[id(near[0].chain,k),(1-f)*(1-share)],[id(near[0].chain,k+1),f*(1-share)],[id(near[1].chain,k),(1-f)*share],[id(near[1].chain,k+1),f*share]]
   // Hair that lies on the shoulders and the chest moves with them. Only what hangs free swings.
   const low=clamp01((-9.5-y)/3),lies=low&&low*Math.max(clamp01((6.5-skin.distance(...p))/3.2),clamp01((p[2]+1)/3)),same=new Map();for(const [name,w] of list)same.set(name,(same.get(name)||0)+w*(1-lies))
   if(lies)same.set('chest',lies);list=[...same].sort((a,b)=>b[1]-a[1]).slice(0,4);while(list.length<4)list.push(['spine',0])
  }else{const chest=clamp01((-9-y)/9),neck=clamp01((-2-y)/7)*(1-chest);list=[['head',1-neck-chest],['neck',neck],['chest',chest],['spine',0]]}
  const sum=list.reduce((t,[,w])=>t+w,0);for(const [name,w] of list){indices.push(order.get(name));weights.push(Math.fround(w/sum))}
 }
 return {indices,weights}
}
// A skirt is cut as a cone, sewn together at the back and dropped onto the hips.
function sewSkirt({o,skin,push,order,toWorld,detail}){
 const nx={low:44,standard:84,high:120}[detail],top=98,length=(top-12)*o.skirt,nz=Math.max(6,Math.round(length/({low:4.4,standard:2.3,high:1.6}[detail]))),rest=[],round=Array.from({length:nx+1},(_,i)=>skirtRadius(skin,i/nx*2*Math.PI+Math.PI,top,0,o))
 for(let j=0;j<=nz;j++)for(let i=0;i<=nx;i++){const t=j/nz,a=i/nx*2*Math.PI+Math.PI,wide=round[i]*lerp(1,1.3+.55*o.skirt,t),wave=1+.05*t*Math.sin(a*11);rest.push(Math.sin(a)*wide*wave/100,(top-length*t)/100,Math.cos(a)*wide*wave/100)}
 const out=new Float64Array(4),body={out,sample(x,y,z){const d=skin.distance(x*100,y*100,z*100);if(d>4)return false;const g=skin.slope([x*100,y*100,z*100]);out[0]=d/100;out[1]=g[0];out[2]=g[1];out[3]=g[2];return true}}
 const sheet=makeSheet({rest,nx,nz,pinned:new Set(Array.from({length:nx+1},(_,i)=>i)),margin:.011,colliders:[body],stiff:.45,ring:true})
 for(let k=0;k<{low:240,standard:420,high:600}[detail];k++)sheet.step(1/500,{damping:3,rub:.12})
 // Both edges of the seam become one line again.
 for(let j=0;j<=nz;j++)for(let k=0;k<3;k++){const a=3*(j*(nx+1))+k,b=3*(j*(nx+1)+nx)+k,m=(sheet.x[a]+sheet.x[b])/2;sheet.x[a]=sheet.x[b]=m}
 const mesh=sheetMesh(sheet.x,nx,nz,.003),count=(nx+1)*(nz+1),made={rest:[],position:[],normal:mesh.normal,uv:mesh.uv,index:mesh.index},indices=[],weights=[]
 for(let i=0;i<mesh.position.length;i+=3){
  const p=[0,1,2].map(k=>mesh.position[i+k]*100);made.rest.push(p);made.position.push(...toWorld(p))
  // Each point follows the two nearest columns of joints and the two levels around it.
  const own=(i/3)%count,column=own%(nx+1),row=Math.floor(own/(nx+1)),angle=((column/nx+.5)%1)*skirtColumns,c=Math.floor(angle),f=angle-c,level=Math.max(0,Math.min(skirtRows-1,row/nz*skirtRows-.5)),k=Math.floor(level),g=level-k,id=(a,b)=>'skirt'+(a%skirtColumns)+'_'+Math.min(skirtRows-1,b)
  const list=new Map();for(const [name,w] of [[id(c,k),(1-f)*(1-g)],[id(c,k+1),(1-f)*g],[id(c+1,k),f*(1-g)],[id(c+1,k+1),f*g]])list.set(name,(list.get(name)||0)+w)
  const four=[...list];while(four.length<4)four.push(['pelvis',0]);for(const [name,w] of four){indices.push(order.get(name));weights.push(Math.fround(w))}
 }
 push('skirt',made,{color:o.skirtColor||o.shirt||'#7a3b52',rough:.9},{skin:{indices,weights}})
}
// A ball with a clear bulge in front, whose picture is seen straight from the front.
export function eyeball(r,n){
 const local=[],normal=[],uv=[],index=[],rows=n
 for(let j=0;j<=rows;j++)for(let i=0;i<=n;i++){
  const a=j/rows*Math.PI,b=i/n*2*Math.PI,d=[Math.sin(a)*Math.cos(b),Math.sin(a)*Math.sin(b),Math.cos(a)],bulge=1+.045*Math.max(0,1-(a/.52)**2)
  local.push(d.map(x=>x*r*bulge));normal.push(...d);uv.push(.5+.5*d[0]*Math.min(1,Math.sin(Math.min(a,1.57))/Math.max(1e-6,Math.sin(a))),.5-.5*d[1])
 }
 for(let j=0;j<rows;j++)for(let i=0;i<n;i++){const a=j*(n+1)+i,b=a+n+1;if(j)index.push(a,b,a+1);if(j<rows-1)index.push(a+1,b,b+1)}
 return {local,normal,uv,index}
}
// Shirt, trousers and shoes are the body itself, a little larger and smoother.
// Folds only ever lift the cloth, so that it never sinks into the body. Where: knees, ankles, waist, armpits and elbows.
const bump=(x,c,w)=>Math.exp(-(((x-c)/w)**2)),crest=q=>(.5+.5*Math.sin(q))**1.6
function folded(field,lift){
 const distance=(x,y,z)=>{const d=field.distance(x,y,z);return d>2.5||d<-2.5?d:(d-lift(x,y,z))*.7},e=.03
 return {...field,close:.9,distance,rough:(x,y,z)=>{const d=field.rough(x,y,z);return d>2.5||d<-2.5?d:(d-lift(x,y,z))*.7},slope:([x,y,z])=>unit([distance(x+e,y,z)-distance(x-e,y,z),distance(x,y+e,z)-distance(x,y-e,z),distance(x,y,z+e)-distance(x,y,z-e)])}
}
// Pits and spikes of a single point, which steep folds leave behind, sink back into the cloth around them.
function iron(mesh,toWorld){
 const {rest,normal,index}=mesh,around=rest.map(()=>new Set()),at=i=>normal.slice(3*i,3*i+3);for(let i=0;i<index.length;i+=3)for(let k=0;k<3;k++){const a=index[i+k],b=index[i+(k+1)%3];around[a].add(b);around[b].add(a)}
 for(let round=0;round<6;round++){
  const moves=[];rest.forEach((p,i)=>{const list=[...around[i]];if(list.length<4)return;const n=[0,0,0],m=[0,0,0];for(const j of list){const q=at(j);for(let k=0;k<3;k++){n[k]+=q[k]/list.length;m[k]+=rest[j][k]/list.length}}
   const even=Math.hypot(...n);if(even<.72)return;const u=n.map(x=>x/even),off=dot(add(p,m,-1),u),size=Math.sqrt(list.reduce((s,j)=>s+Math.hypot(...add(rest[j],p,-1))**2,0)/list.length);if(dot(at(i),u)<.93||Math.abs(off)>size*.16)moves.push([i,add(p,u,-off*.9),unit(add(u,at(i),.15))])})
  if(!moves.length)break;for(const [i,p,n] of moves){rest[i]=p;for(let k=0;k<3;k++)normal[3*i+k]=n[k];const w=toWorld(p);for(let k=0;k<3;k++)mesh.position[3*i+k]=w[k]}
 }
 return mesh
}
const trouserFolds=(x,y,z)=>{
 // Each fold runs only part of the way around the leg, and at a slant.
 const s=x<0?-1:1,far=Math.abs(x)-9,a=Math.atan2(z,far),back=clamp01(.5-z/9),mid=clamp01(Math.abs(x)/3),wander=1.5*Math.sin(a+s*.8)+.7*Math.sin(y*.29+s*2),part=(k,p)=>clamp01(.55+.75*Math.sin(a*k+y*.21+p+s))
 return clamp01((90-y)/6)*mid*(.34*bump(y,51,6)*(.08+.92*back)*crest(y*1.35+wander+s)*part(1,0)+.55*bump(y,13,6)*crest(y*1.15+1.5*wander+s*1.7)*part(1,2)+.3*bump(y,82,7)*clamp01(z/5)*crest(y*.8+Math.abs(x)*1.1+wander)+.2*bump(y,66,14)*crest(a*2+y*.16+s))
}
const shirtFolds=points=>{
 const arms=sides.map(([name,s])=>({s,from:points['shoulder_'+name],to:points['elbow_'+name]})).map(({s,from,to})=>({s,from,d:unit(add(to,from,-1))}))
 return (x,y,z)=>{
  const s=x<0?-1:1,{from,d}=arms[s>0?0:1],q=[x-from[0],y-from[1],z-from[2]],along=dot(q,d),far=Math.abs(x),arm=clamp01(along/6)*clamp01((far-13)/3),a=Math.atan2(x,z),pit=Math.hypot(far-13,y-128),around=Math.atan2(z,dot(q,[d[1],-d[0],0]))
  const part=clamp01(.5+.8*Math.sin(2*a+y*.13+1)),trunk=.42*bump(y,98,8)*crest(y*.95+1.9*Math.sin(a+.6)+.6*Math.sin(x*.4+1))*part+.25*clamp01((120-y)/18)*crest(3*a+.05*y+.9*Math.sin(y*.13+x*.1))+.5*clamp01((far-4)/4)*bump(pit,7,6)*crest(Math.atan2(y-128,far-13)*4+s)
  return trunk*(1-arm)+arm*(.3*crest(along*.85+2.2*Math.sin(around+s))*(.25+.75*bump(along,27,8))*clamp01(.5+.8*Math.sin(around+along*.2+s))+.34*bump(along,29,5.5)*crest(along*1.15+1.1*Math.sin(around*2+s))+.26*bump(along,9,6)*crest(along*.55-around*1.3+s))
 }
}
function clothe({o,toWorld,detail,points,trunk,necks,skin,edge,region,trim,thinner,keep,finish,weights,push,kernel}){
 const loose=(shapes,by,soft)=>{const field=makeField(shapes.map(shape=>({...shape,...(shape.kind===0?{r:shape.r.map(x=>x+by)}:{r1:shape.r1+by,r2:shape.r2+by}),k:shape.k*soft})),3);return field}
 const of=(...bones)=>trunk.filter(shape=>!shape.carve&&bones.some(bone=>shape.bone===bone||shape.bone===bone+'_left'||shape.bone===bone+'_right'))
 const inside=(a,b,r1,r2)=>{const field=makeField([capsule(a,b,r1,r2,1)],3),lo=[0,1,2].map(k=>Math.min(a[k],b[k])-Math.max(r1,r2)-1),hi=[0,1,2].map(k=>Math.max(a[k],b[k])+Math.max(r1,r2)+1);return region(field,lo,hi,Math.max(.7,edge.body*.8))}
 const e=edge.body,tidy=edge.keep*2,feet=points
 // --- Trousers
 const leg=Math.max(.2,Math.min(1,o.legs)),hem=8.5+(1-leg)*84
 const straight=sides.flatMap(([name])=>{const knee=points['knee_'+name],ankle=points['ankle_'+name];return leg>.6?[capsule(add(knee,[0,-6,-1]),add(ankle,[0,2,-.4]),5.6+(o.weight-.4)*2,5.1,3,{bone:'knee_'+name})]:[]})
 const cloth=loose([...of('pelvis','hip','knee'),...trunk.filter(shape=>shape.bone==='spine')],.75,1.25),pants=makeField([...cloth.list,...straight],3)
 const smooth=detail==='low',worn=smooth?pants:folded(pants,trouserFolds)
 let trousers=trim(trim(region(worn,[-24,hem-3,-20],[24,103,20],e),[0,101,0],[0,-1,0]),[0,hem,0],[0,1,0])
 const holes=sides.map(([name])=>{const knee=points['knee_'+name],ankle=points['ankle_'+name],hip=points['hip_'+name],t=(knee[1]-hem)/(knee[1]-ankle[1]),at=t>0?mix(knee,ankle,Math.min(1,t)):mix(knee,hip,-t*41.8/42),r=t>0?4.4:6.4+(o.weight-.4)*3;return inside(add(at,[0,3,0]),add(at,[0,-6,0]),r,r)})
 trousers=thinner(keep(trousers.subtract(keep(kernel.Manifold.union(holes)))),tidy)
 const mesh=finish(trousers,worn),blue=o.trousers||'#33415c';if(!smooth)layCloth(mesh,sides.map(([name,s])=>({s,from:points['hip_'+name],d:unit(add(points['ankle_'+name],points['hip_'+name],-1))})),2.2,{on:(p,s)=>p[0]*s>0&&p[1]<84,girth:46});push('trousers',mesh,{color:blue,rough:.9,...(smooth?{}:{cloth:'denim',color:blue})},{skin:weights(mesh,{field:pants})})
 if(leg<.95)for(const [name] of sides){const shin=finish(thinner(trim(trim(region(skin,[name==='left'?1.5:-19,3,-10],[name==='left'?19:-1.5,hem+7,13],e*.8),[0,hem+5,0],[0,-1,0]),[0,6,0],[0,1,0]),tidy),skin);push('leg_'+name,shin,{color:o.skin||'#d2a184',rough:.55,scatter:true},{skin:weights(shin)})}
 // --- Shirt
 const sleeve=Math.max(.12,Math.min(.97,o.sleeves)),shirtShapes=[...of('chest','spine','pelvis','shoulder').map(shape=>shape.kind===0&&shape.bone==='spine'?{...shape,k:shape.k*1.7,r:[shape.r[0]+1.5,shape.r[1]+1.6,shape.r[2]+1.9]}:shape),...of('hip').filter(shape=>shape.kind===1),...(sleeve>.5?of('elbow'):[])],knit=o.top==='sweater'||o.top==='rollneck',shirt=loose(shirtShapes,knit?1.75:o.outer?.9:1.15,knit?1.7:1.4+.15*o.female),crumple=shirtFolds(points)
 const draped=smooth?shirt:folded(shirt,(x,y,z)=>(knit?1.7:o.outer?.35:1.85)*crumple(x*.9,y,z))
 let top=trim(region(draped,[-68,86,-22],[68,152,20],e),[0,89,0],[0,1,0])
 const cuts=[]
 for(const [name] of sides){
  const p=key=>points[key+'_'+name],total=55,along=points['hand_'+name].along,end=sleeve*total<29.5?mix(p('shoulder'),p('elbow'),sleeve*total/29.5):mix(p('elbow'),p('wrist'),(sleeve*total-29.5)/25.5)
  // Cut the sleeve only near the arm, not the whole shirt.
  const u=unit(cross(along,[0,0,1])),v=[0,0,1],w=along,corner=add(add(end,u,-13),v,-13),block=keep(keep(kernel.Manifold.cube([26,26,60])).transform([...u,0,...v,0,...w,0,...corner,1]))
  top=keep(top.subtract(block))
  const r=skin.distance(...end),room=-r+.55
  cuts.push(inside(add(end,along,-2.6),add(end,along,6),room,room))
 }
 // Neck opening
 if(knit)cuts.push(region(makeField(necks.filter(shape=>!shape.carve).map(shape=>({...shape,...(shape.kind===0?{r:shape.r.map(x=>x+.5)}:{r1:shape.r1+.5,r2:shape.r2+.5})})),3),[-12,143,-12],[12,160,13],.8))
 else cuts.push(region(makeField([ellipsoid([0,150.5,.4],[6.9+o.muscle*.8,5,6.6],1),ellipsoid([0,147.2,4],[4.2,3,4.4],2)],3),[-11,140,-9],[11,158,11],.8))
 const hemHole=makeField(pants.list,3);cuts.push(region({...hemHole,rough:null,distance:(x,y,z)=>hemHole.distance(x,y,z)-.25,slope:hemHole.slope},[-24,86,-20],[24,92,20],e))
 top=thinner(keep(top.subtract(keep(kernel.Manifold.union(cuts)))),tidy)
 const cover=smooth?finish(top,draped):iron(finish(top,draped),toWorld),wool={color:o.shirt||(knit?'#2b3347':o.outer||o.tie?'#e6e8ea':'#c9c3b8'),rough:.9,...(knit?{cloth:'knit'}:smooth?{}:{cloth:'linen'})}
 if(knit||!smooth)layCloth(cover,sides.map(([name,s])=>({s,from:points['shoulder_'+name],d:unit(add(points['elbow_'+name],points['shoulder_'+name],-1))})),knit?3:1.6)
 push('shirt',cover,wool,{skin:weights(cover,{field:shirt})})
 if(knit){const chin=points.neck[1]+2.9,made=makeCollar({distance:skin.distance,chin,back:chin+3.4,roll:o.top==='rollneck'}),mesh={...made,position:made.rest.flatMap(toWorld)};push('collar',mesh,{...wool,double:true},{skin:weights(mesh,{field:skin})})}
 // --- Over the shirt
 const neck=148.4,waist=104,put=(id,mesh,look,field)=>{const full={...mesh,position:mesh.rest.flatMap(toWorld)};push(id,full,{...look,double:true},{skin:weights(full,{field})})}
 if(!knit&&o.outer!=='chef'&&(o.top!=='tshirt'||o.tie||o.outer)){
  put('shirt_collar',shirtCollar(skin.distance,draped.distance,neck),wool,shirt)
  if(!o.tie){const made=shirtFront(draped.distance,neck,90);put('shirt_front',made.cloth,wool,shirt);put('shirt_buttons',made.buttons,{color:'#f1efe9',rough:.3},shirt)}
 }
 if(!knit&&!smooth){
  const along=(name,t)=>{const p=key=>points[key+'_'+name];return t<29.5?mix(p('shoulder'),p('elbow'),t/29.5):mix(p('elbow'),p('wrist'),(t-29.5)/25.5)},made=shirtSeams({shirt:draped.distance,sleeve,hem:89,rolled:sleeve>.5&&sleeve<.93,under:Boolean(o.outer),arms:sides.map(([name])=>({place:t=>along(name,t),upper:t=>along(name,t)}))}),dark='#'+[1,3,5].map(i=>Math.round(parseInt(wool.color.slice(i,i+2),16)*.72).toString(16).padStart(2,'0')).join('')
  put('shirt_bands',made.cloth,wool,shirt);put('shirt_seams',made.seams,{color:dark,rough:.95},shirt)
 }
 if(o.tie)put('tie',makeTie(draped.distance,neck,waist+(o.outer?3:1),Boolean(o.outer)),{color:o.tie,rough:.55},shirt)
 let body=draped
 if(o.outer){
  const kind=o.outer,hem={jacket:81,coat:50,vest:94,chef:82}[kind],long=kind==='coat',tail=long?sides.map(([name,s])=>capsule([s*6.4,94,-.6],[s*8.6,46,-.4],9.6+(o.weight-.4)*3,11.6+(o.weight-.4)*2,4,{bone:'hip_'+name})):[],by=long?2.2:kind==='vest'?1.55:1.6
  const wide=makeField([...loose([...shirtShapes,...(sleeve>.5?[]:of('elbow'))].map(shape=>/^(pelvis|hip)/.test(shape.bone)?{...shape,...(shape.kind===0?{r:shape.r.map(x=>x+.9)}:{r1:shape.r1+.9,r2:shape.r2+.9})}:shape),by+(kind==='vest'?0:.25),1.35).list,...tail],3),cloth=smooth?wide:folded(wide,(x,y,z)=>1.5*crumple(x*.85,y*.96+3,z)),end=1
  let jacket=trim(region(cloth,[-69,hem-3,-25],[69,154,25],e),[0,hem,0],[0,1,0]);const away=[]
  for(const [name] of sides){
   const p=key=>points[key+'_'+name],along=points['hand_'+name].along,at=kind==='vest'?add(p('shoulder'),unit(add(p('elbow'),p('shoulder'),-1)),.5):mix(p('elbow'),p('wrist'),(end*55-29.5)/25.5),u=unit(cross(along,[0,0,1])),v=[0,0,1],corner=add(add(at,u,-17),v,-17)
   if(kind==='vest'){const d=unit(add(p('elbow'),p('shoulder'),-1));away.push(inside(add(at,d,-1.5),add(at,d,70),9.2,19));continue}
   jacket=keep(jacket.subtract(keep(keep(kernel.Manifold.cube([34,34,70])).transform([...u,0,...v,0,...along,0,...corner,1]))));const room=-skin.distance(...at)+1.5;away.push(inside(add(at,along,-3),add(at,along,6),room,room))
  }
  // The neck, and the opening in front that shows the shirt.
  away.push(region(makeField(kind==='chef'?[ellipsoid([0,151,.4],[7.4+o.muscle*.8,5.4,7],1)]:[ellipsoid([0,151,.2],[8.1+o.muscle*.8,5.6,7.6],1)],3),[-12,140,-11],[12,160,12],.8))
  const {wedge}=opening(kind,{neck,waist});if(wedge){const prism=keep(kernel.Manifold.extrude([wedge],40));away.push(keep(prism.translate([0,0,1])))}
  const legs=makeField(pants.list,3);away.push(region({...legs,rough:null,distance:(x,y,z)=>legs.distance(x,y,z)-.5,slope:legs.slope},[-26,hem-6,-22],[26,hem+5,22],e))
  jacket=thinner(keep(jacket.subtract(keep(kernel.Manifold.union(away)))),tidy)
  const over=finish(jacket,cloth),tone=o.outerColor||outerColors[kind],stuff={color:tone,rough:.92,...(smooth?{}:{cloth:kind==='chef'?'linen':'felt'})};layCloth(over,sides.map(([name,s])=>({s,from:points['shoulder_'+name],d:unit(add(points['elbow_'+name],points['shoulder_'+name],-1))})),2.4)
  push(kind,over,stuff,{skin:weights(over,{field:wide})})
  const made=makeTrim(kind,{outer:cloth.distance,skin:skin.distance,neck,waist,hem});put(kind+'_trim',made.cloth,stuff,wide);put(kind+'_buttons',made.buttons,{color:kind==='chef'?'#f7f6f2':'#1d1a17',rough:.35},wide);put(kind+'_edge',made.line,{color:'#0c0c0e',rough:.95},wide);body=cloth
 }
 if(o.apron){
  const base=makeField([...(o.outer?loose(shirtShapes,2.3,1.7).list:shirt.list),...pants.list],3),field=o.outer?{distance:(x,y,z)=>Math.min(body.distance(x,y,z),base.distance(x,y,z))}:{distance:(x,y,z)=>Math.min(draped.distance(x,y,z),base.distance(x,y,z))},made=makeApron({body:field.distance,waist:waist+1,chest:131,hem:54,lift:o.outer==='chef'?.55:o.outer?.3:0}),look={color:o.apron,rough:.95,...(smooth?{}:{cloth:'linen'})}
  put('apron',made.cloth,look,base);put('apron_band',made.band,look,base);put('apron_strap',makeStraps({body:field.distance,skin:skin.distance,chest:131,neck,lift:o.outer?.3:0}),look,base)
 }
 // --- Shoes with a sole
 if(o.shoes===false){for(const [name,s] of sides){const foot=finish(thinner(trim(region(skin,s>0?[1,0,-9]:[-17,0,-9],s>0?[17,13,22]:[-1,13,22],edge.hand*1.4),[0,11,0],[0,-1,0]),edge.keep),skin);push('foot_'+name,foot,{color:o.skin||'#d2a184',rough:.55,scatter:true},{skin:weights(foot)})}return}
 for(const [name,s] of sides){
  const ankle=points['ankle_'+name],upper=makeField([ellipsoid([s*8.8,3.6,-3.8],[4.1,4.9,4.6],2,{bone:'ankle_'+name}),capsule([s*8.8,5.2,-1],[s*9.3,3.3,10.6],4.5,3.4,3,{bone:'ankle_'+name}),ellipsoid([s*9.5,1.7,13.6],[4.7,3.1,5.6],3,{bone:'toes_'+name}),capsule(add(ankle,[0,-1,-.4]),add(ankle,[0,4,-.8]),4.4,4.5,2,{bone:'ankle_'+name})],3)
  let shoe=trim(trim(region(upper,s>0?[2,-3,-11]:[-17,-3,-11],s>0?[17,14,23]:[-2,14,23],edge.hand*1.5),[0,-.4,0],[0,1,0]),add(ankle,[0,2.6,0]),[0,-1,-.12])
  shoe=thinner(keep(shoe.subtract(inside(add(ankle,[0,0,-.6]),add(ankle,[0,8,-1]),3.7,3.8))),edge.keep*.3)
  const made=finish(shoe,upper);push('shoe_'+name,made,{color:o.shoeColor||'#26282d',rough:.5},{skin:weights(made,{field:upper})})
  const print=Array.from({length:40},(_,i)=>{const a=i/40*2*Math.PI,z=Math.cos(a),x=Math.sin(a),t=(z+1)/2,half=3.2+1.55*Math.sin(Math.min(1,t*1.25)*Math.PI*.62);return [s*9.1+s*(t-.4)*1+x*half*Math.sqrt(1),-(5.3+z*13.9)]})
  const block=keep(keep(kernel.Manifold.extrude([print],2.5)).rotate([-90,0,0])),flat=trim(keep(block.translate([0,-2.2,0])),[0,-2.2,0],[0,1,0]),field={distance:()=>9,slope:()=>[0,1,0]}
  const base=finish(flat,field);push('sole_'+name,base,{color:o.soleColor||'#e6e2d8',rough:.8},{skin:weights({...base,rest:base.rest},{field:upper})})
  const sock=finish(thinner(trim(trim(region(skin,s>0?[1.5,2,-9]:[-17,2,-9],s>0?[17,19,8]:[-1.5,19,8],1),[0,4.5,0],[0,1,0]),[0,17,0],[0,-1,0]),tidy),skin);push('sock_'+name,sock,{color:'#d8d6cf',rough:.95},{skin:weights(sock)})
 }
}

// Ready poses, as turns in degrees around X, Y and Z of the scene for the left side. The right side is the mirror image,
// unless it has turns of its own. A leg or an arm swings forward with a negative X, and a body leans forward with a positive one.
export const poses={
 stand:{},
 sit:{both:{hip:[-86,0,7],knee:[84,0,0],shoulder:[-24,0,4],elbow:[-50,-26,0]},curl:.6},
 kneel:{left:{hip:[-88,0,4],knee:[88,0,0]},right:{hip:[4,0,-3],knee:[88,0,0],ankle:[52,0,0]},both:{shoulder:[-18,0,5],elbow:[-48,-22,0]}},
 walk:{left:{hip:[-24,0,0],knee:[6,0,0],shoulder:[20,0,0],elbow:[-16,0,0]},right:{hip:[17,0,0],knee:[24,0,0],ankle:[14,0,0],shoulder:[-24,0,0],elbow:[-28,0,0]}},
 run:{left:{hip:[-66,0,0],knee:[82,0,0],shoulder:[46,0,4],elbow:[-94,0,0]},right:{hip:[24,0,0],knee:[34,0,0],ankle:[26,0,0],shoulder:[-46,0,-4],elbow:[-96,0,0]},middle:{spine:[7,0,0],chest:[6,0,0],head:[-9,0,0]},curl:2.4},
 wave:{left:{shoulder:[0,0,112],elbow:[-10,0,52]}},
 cheer:{both:{shoulder:[-8,0,128],elbow:[0,0,14]},curl:.4,middle:{head:[-8,0,0]}},
 point:{right:{shoulder:[-84,8,0],elbow:[8,0,0]},pointing:'right'},
 hips:{both:{shoulder:[18,0,40],elbow:[-8,0,-98]},curl:1.6},
 hold:{both:{shoulder:[-10,0,5],elbow:[-80,-24,0]},curl:2.2},
 ride:{both:{hip:[-74,0,15],knee:[66,0,0],shoulder:[-48,0,10],elbow:[-22,-14,0]},middle:{spine:[9,0,0],chest:[7,0,0],head:[-14,0,0]},curl:3.4}
}
// Lower the arms from the pose in which the body was made to a natural stance, and make that the new rest pose.
function relax({parts,joints,order,toWorld,pose={}}){
 const turns=new Map(),euler=(x,y,z)=>new Quaternion().setFromAxisAngle(new Vector3(0,0,1),z*Math.PI/180).multiply(new Quaternion().setFromAxisAngle(new Vector3(0,1,0),y*Math.PI/180)).multiply(new Quaternion().setFromAxisAngle(new Vector3(1,0,0),x*Math.PI/180)).toArray()
 for(const [name,s] of sides){
  turns.set('shoulder_'+name,euler(4,s*8,s*-33));turns.set('clavicle_'+name,euler(0,0,s*-3))
  for(const f of ['index','middle','ring','little'])for(const k of [1,2,3]){const joint=joints.find(j=>j.id===f+k+'_'+name);turns.set(joint.id,new Quaternion().setFromAxisAngle(new Vector3(...joint.axis),({index:9,middle:12,ring:14,little:16})[f]*(k===1?.8:1)*(pose.pointing===name?f==='index'?.2:4.6:pose.curl||1)*Math.PI/180).toArray())}
  const elbow=joints.find(j=>j.id==='elbow_'+name);turns.set(elbow.id,new Quaternion().setFromAxisAngle(new Vector3(...elbow.axis),12*Math.PI/180).toArray())
 }
 const more=(id,[x,y,z],s)=>{const own=new Quaternion(...euler(x,s*y,s*z));if(turns.has(id))own.multiply(new Quaternion(...turns.get(id)));turns.set(id,own.toArray())}
 for(const [name,s] of sides)for(const [joint,angles] of Object.entries({...pose.both,...pose[name]}))more(joint+'_'+name,angles,s)
 for(const [joint,angles] of Object.entries(pose.middle||{}))more(joint,angles,1)
 const still=[1,0,0,0,0,1,0,0,0,0,1,0],matrices=[]
 joints.forEach((joint,i)=>{const above=joint.parent===null?still:matrices[order.get(joint.parent)],own=turns.get(joint.id);matrices[i]=own?multiply(above,turnAround(own,joint.point)):above})
 const spin=(m,[x,y,z])=>[m[0]*x+m[1]*y+m[2]*z,m[4]*x+m[5]*y+m[6]*z,m[8]*x+m[9]*y+m[10]*z]
 for(const part of parts){
  const {rest,mesh,skin}=part,position=[],normal=[]
  part.shaped??=part.rest
  part.rest=rest.map((p,i)=>{
   const n=mesh.normal.slice(3*i,3*i+3)
   let q=[0,0,0],m=[0,0,0]
   if(skin)for(let k=4*i;k<4*i+4;k++){const w=skin.weights[k];if(!w)continue;const matrix=matrices[skin.indices[k]];q=add(q,transform(matrix,...p),w);m=add(m,spin(matrix,n),w)}
   else{const matrix=matrices[order.get(part.joint)];q=transform(matrix,...p);m=spin(matrix,n)}
   position.push(...toWorld(q));normal.push(...unit(m));return q
  })
  mesh.position=position;mesh.normal=normal
 }
 // A joint moves with its parent, and its axis turns with its own new rest pose.
 joints.forEach((joint,i)=>{
  const above=joint.parent===null?still:matrices[order.get(joint.parent)]
  if(joint.kind===undefined)joint.axis=unit(spin(above,joint.axis))
  if(joint.tip)joint.tip=transform(matrices[i],...joint.tip)
  joint.moved=transform(above,...joint.point)
 })
 for(const joint of joints)joint.point=joint.moved
 // Whatever the pose, the lowest point stands on the ground.
 if(Object.keys(pose).length){
  let low=Infinity;for(const part of parts)for(const p of part.rest)if(p[1]<low)low=p[1];const drop=toWorld([0,low,0])[1],by=[0,1].map(k=>toWorld([0,k,0])[1]),cm=drop/(by[1]-by[0])
  for(const part of parts){part.rest=part.rest.map(p=>[p[0],p[1]-cm,p[2]]);for(let i=1;i<part.mesh.position.length;i+=3)part.mesh.position[i]-=drop}
  for(const joint of joints){joint.point=[joint.point[0],joint.point[1]-cm,joint.point[2]];if(joint.tip)joint.tip=[joint.tip[0],joint.tip[1]-cm,joint.tip[2]]}
 }
}
