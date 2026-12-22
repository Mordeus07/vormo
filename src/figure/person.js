import {capsule,ellipsoid,makeField} from './field.js'
import {makeSkinner} from './skinner.js'
import {multiply,transform,turnAround} from '../pose.js'
import {Quaternion,Vector3} from 'three'
import {bodyPoints,bodyShapes} from './body.js'
import {eyeCenter,eyeRadius,faceShapes,headShapes,jawPivot,jawShare,lidLines,lipLine,mouthWidth,neckShapes} from './head.js'
import {paintEye,paintHead} from './paint.js'

const add=(a,b,k=1)=>a.map((x,i)=>x+k*b[i]),mix=(a,b,t)=>a.map((x,i)=>x+(b[i]-x)*t),cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],unit=a=>{const n=Math.hypot(...a)||1;return a.map(x=>x/n)}
const sides=[['left',1],['right',-1]]
const edges={low:{face:.5,head:.8,body:1.9,hand:.62,keep:.05},standard:{face:.27,head:.5,body:1.25,hand:.42,keep:.02},high:{face:.19,head:.36,body:.9,hand:.3,keep:.008}}
export const personOptions={height:1.75,female:0,weight:.4,muscle:.4,age:30,head:1,eyes:1,jaw:.5,nose:.5,lips:.5,cheeks:.5,sleeves:.45,legs:1}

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

export function makePerson(kernel,given={},detail='standard'){
 // Children have a larger head, a narrow straight body and none of the shapes that come with growing up.
 const o={...personOptions,...given},edge=edges[detail],grown=Math.max(0,Math.min(1,((given.age??30)-12)/6)),child=1-grown,body={female:o.female*grown,weight:o.weight,muscle:o.muscle*(.25+.75*grown),child}
 if(given.head===undefined)o.head=1+.42*Math.max(0,Math.min(1,(15-o.age)/11))
 const face={...body,female:Math.max(o.female*grown,child*.7),age:o.age,eyes:o.eyes,jaw:o.jaw,nose:o.nose,lips:o.lips,cheeks:o.cheeks}
 const points=bodyPoints(body),hs=o.head,origin=[0,152+11.5*hs,2],place=p=>p.map((x,i)=>origin[i]+hs*x),unplace=p=>p.map((x,i)=>(x-origin[i])/hs)
 const crown=origin[1]+11.4*hs,sole=o.shoes===false?0:2.2,scale=o.height/(crown+sole),toWorld=p=>[p[0]*scale,(p[1]+sole)*scale,p[2]*scale]
 const moved=(shape,by)=>shape.kind===0?{...shape,c:by(shape.c),r:shape.r.map(x=>x*hs),k:shape.k*hs}:{...shape,a:by(shape.a),b:by(shape.b),r1:shape.r1*hs,r2:shape.r2*hs,k:shape.k*hs}
 const trunk=bodyShapes(points,body),necks=neckShapes(body).map(shape=>({...shape,...(shape.kind===0?{c:add(shape.c,[0,163.5,2])}:{a:add(shape.a,[0,163.5,2]),b:add(shape.b,[0,163.5,2])})})),faces=headShapes(face).map(shape=>moved(shape,place))
 const joints=personJoints(points,place)
 const work=makeSkinner(kernel,{shapes:[...trunk,...necks,...faces],joints,toWorld,widthOf}),{field:skin,parts,order,keep,region,trim,thinner,finish,weights:plain,push,rigid}=work
 const byJaw=(p,values)=>{const q=unplace(p),share=q[1]>-15?jawShare(q):0,head=values.get('head')||0;if(share&&head){values.set('head',head*(1-share));values.set('jaw',head*share)}}
 const weights=(mesh,{jaw=false,field}={})=>plain(mesh,{...(field?{on:field}:{}),...(jaw?{split:byJaw,rounds:0}:{})})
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
  for(let i=0;i<=steps;i++){const x=-mouthWidth+2*mouthWidth*i/steps;lipsLine.push([x,lipLine(x)-.03*Math.sqrt(Math.max(0,1-(x/mouthWidth)**2))-.004])}
  for(let i=steps;i>=0;i--){const x=-mouthWidth+2*mouthWidth*i/steps;lipsLine.push([x,lipLine(x)+.03*Math.sqrt(Math.max(0,1-(x/mouthWidth)**2))+.004])}
  cutters.push(keep(keep(kernel.Manifold.extrude([lipsLine.map(([x,y])=>[origin[0]+hs*x,origin[1]+hs*y])],9*hs)).translate([0,0,origin[2]+hs*4])))
  cutters.push(keep(keep(keep(kernel.Manifold.sphere(1,40)).scale([2.45*hs,1.65*hs,3.1*hs])).translate(place([0,-7.1,4.35]))))
  head=thinner(keep(head.subtract(keep(kernel.Manifold.union(cutters)))),edge.keep*hs)
  const [face3d,mouth]=finish(head,skin,p=>{const q=unplace(p);return Math.abs(q[0])<2.7&&q[1]<-4&&q[1]>-9.6&&q[2]>.5&&q[2]<8.75})
  const painted=paintHead(face3d,{unplace,skin:o.skin||'#d2a184',lips:o.lipColor,brows:o.hair||'#3a2a1e',beard:o.beard||0,female:o.female,age:o.age,size:detail==='low'?512:1024,distanceToLips:makeField(headShapes(face).filter(shape=>shape.lip),1.2).distance})
  face3d.uv=painted.uv
  const shapes=Object.entries(faceShapes({eyes:o.eyes,female:o.female})).map(([id,run])=>({id,run:p=>{const d=run(unplace(p));return d?d.map(x=>x*hs*scale):null}}))
  push('head',face3d,{picture:painted.picture,rough:.52,scatter:true},{skin:weights(face3d,{jaw:true}),shapes})
  push('mouth',mouth,{color:'#5b2323',rough:.45},{skin:weights(mouth,{jaw:true}),shapes})
  // --- Eyes, teeth and tongue
  const er=eyeRadius*o.eyes*hs
  for(const [name,s] of sides){
   const mesh=eyeball(er,detail==='low'?16:32),c=place(eyeCenter(s))
   mesh.rest=mesh.local.map(p=>add(p,c));mesh.position=mesh.rest.flatMap(toWorld)
   push('eye_'+name,mesh,{picture:paintEye(o.iris||'#5b7a3a'),rough:.04,coat:1},{joint:'eye_'+name})
  }
  const teeth=(y,flip)=>Array.from({length:12},(_,i)=>{const t=(i-5.5)/5.5,a=t*1.18,w=[.42,.36,.38,.36,.4,.5][Math.floor(Math.abs(i-5.5))];return ellipsoid([2.05*Math.sin(a),y,5.15+2.35*Math.cos(a)],[w,.52,.27],.04,{turn:[flip*6,a*57.3,0]})}).map(shape=>moved(shape,place))
  const box=(lo,hi)=>[place(lo),place(hi)]
  rigid('teeth_upper','head',teeth(-6.55,1),{color:'#eee7d6',rough:.22,coat:.6},.16*hs,...box([-2.8,-7.3,5],[2.8,-5.8,8.2]))
  rigid('teeth_lower','jaw',teeth(-7.6,-1).map(shape=>({...shape,c:add(shape.c,[0,0,-.22*hs])})),{color:'#e9e1cf',rough:.22,coat:.6},.16*hs,...box([-2.8,-8.3,5],[2.8,-6.9,8]))
  rigid('tongue','jaw',[ellipsoid(place([0,-8,4.6]),[1.5*hs,.62*hs,2.5*hs],.3)],{color:'#a4525a',rough:.4},.35*hs,...box([-2,-9,1.5],[2,-7,7.6]))
  // --- Arms and hands
  const sleeve=Math.max(.12,Math.min(.97,o.sleeves))
  for(const [name,s] of sides){
   const p=key=>points[key+'_'+name],shoulder=p('shoulder'),elbow=p('elbow'),wrist=p('wrist'),{along}=points['hand_'+name],total=29.5+25.5,at=t=>t*total<29.5?mix(shoulder,elbow,t*total/29.5):mix(elbow,wrist,(t*total-29.5)/25.5)
   const cut=add(wrist,along,-.4),reach=points['middle_tip_'+name],lo=[0,1,2].map(k=>Math.min(cut[k],reach[k],points['thumb_tip_'+name][k])-6),hi=[0,1,2].map(k=>Math.max(cut[k],reach[k],points['thumb_tip_'+name][k])+6)
   const hand=finish(thinner(trim(region(skin,lo,hi,edge.hand),cut,along),edge.keep*.6),skin);push('hand_'+name,hand,{color:o.skin||'#d2a184',rough:.55,scatter:true},{skin:weights(hand)})
   const from=at(Math.max(.05,sleeve-.05)),a=[0,1,2].map(k=>Math.min(from[k],wrist[k])-7),b=[0,1,2].map(k=>Math.max(from[k],wrist[k])+7)
   if(sleeve<.93){const arm=finish(thinner(trim(trim(region(skin,a,b,edge.body*.7),from,along),cut,along.map(x=>-x)),edge.keep*1.5),skin);push('arm_'+name,arm,{color:o.skin||'#d2a184',rough:.55,scatter:true},{skin:weights(arm)})}
  }
  clothe({o,points,trunk,necks,skin,edge,region,trim,thinner,keep,finish,weights,push,kernel})
  if(o.pose!=='a')relax({parts,joints,order,toWorld,scale})
  return {parts,joints:joints.map(joint=>({...joint,point:toWorld(joint.point),...(joint.tip?{tip:toWorld(joint.tip)}:{})})),dials:['blink_left','blink_right','smile','frown','pucker','wide','brow_up','brow_down','press'],scale,sole,points,toWorld,options:o}
 }finally{work.dispose()}
}
// A ball with a clear bulge in front, whose picture is seen straight from the front.
function eyeball(r,n){
 const local=[],normal=[],uv=[],index=[],rows=n
 for(let j=0;j<=rows;j++)for(let i=0;i<=n;i++){
  const a=j/rows*Math.PI,b=i/n*2*Math.PI,d=[Math.sin(a)*Math.cos(b),Math.sin(a)*Math.sin(b),Math.cos(a)],bulge=1+.045*Math.max(0,1-(a/.52)**2)
  local.push(d.map(x=>x*r*bulge));normal.push(...d);uv.push(.5+.5*d[0]*Math.min(1,Math.sin(Math.min(a,1.57))/Math.max(1e-6,Math.sin(a))),.5-.5*d[1])
 }
 for(let j=0;j<rows;j++)for(let i=0;i<n;i++){const a=j*(n+1)+i,b=a+n+1;if(j)index.push(a,b,a+1);if(j<rows-1)index.push(a+1,b,b+1)}
 return {local,normal,uv,index}
}
// Shirt, trousers and shoes are the body itself, a little larger and smoother.
function clothe({o,points,trunk,necks,skin,edge,region,trim,thinner,keep,finish,weights,push,kernel}){
 const loose=(shapes,by,soft)=>{const field=makeField(shapes.map(shape=>({...shape,...(shape.kind===0?{r:shape.r.map(x=>x+by)}:{r1:shape.r1+by,r2:shape.r2+by}),k:shape.k*soft})),3);return field}
 const of=(...bones)=>trunk.filter(shape=>!shape.carve&&bones.some(bone=>shape.bone===bone||shape.bone===bone+'_left'||shape.bone===bone+'_right'))
 const inside=(a,b,r1,r2)=>{const field=makeField([capsule(a,b,r1,r2,1)],3),lo=[0,1,2].map(k=>Math.min(a[k],b[k])-Math.max(r1,r2)-1),hi=[0,1,2].map(k=>Math.max(a[k],b[k])+Math.max(r1,r2)+1);return region(field,lo,hi,Math.max(.7,edge.body*.8))}
 const e=edge.body,tidy=edge.keep*2,feet=points
 // --- Trousers
 const leg=Math.max(.2,Math.min(1,o.legs)),hem=8.5+(1-leg)*84
 const straight=sides.flatMap(([name])=>{const knee=points['knee_'+name],ankle=points['ankle_'+name];return leg>.6?[capsule(add(knee,[0,-6,-1]),add(ankle,[0,2,-.4]),5.6+(o.weight-.4)*2,5.1,3,{bone:'knee_'+name})]:[]})
 const cloth=loose([...of('pelvis','hip','knee'),...trunk.filter(shape=>shape.bone==='spine')],.75,1.25),pants=makeField([...cloth.list,...straight],3)
 let trousers=trim(trim(region(pants,[-24,hem-3,-20],[24,103,20],e),[0,101,0],[0,-1,0]),[0,hem,0],[0,1,0])
 const holes=sides.map(([name])=>{const knee=points['knee_'+name],ankle=points['ankle_'+name],hip=points['hip_'+name],t=(knee[1]-hem)/(knee[1]-ankle[1]),at=t>0?mix(knee,ankle,Math.min(1,t)):mix(knee,hip,-t*41.8/42),r=t>0?4.4:6.4+(o.weight-.4)*3;return inside(add(at,[0,3,0]),add(at,[0,-6,0]),r,r)})
 trousers=thinner(keep(trousers.subtract(keep(kernel.Manifold.union(holes)))),tidy)
 const mesh=finish(trousers,pants);push('trousers',mesh,{color:o.trousers||'#33415c',rough:.88},{skin:weights(mesh,{field:pants})})
 if(leg<.95)for(const [name] of sides){const shin=finish(thinner(trim(trim(region(skin,[name==='left'?1.5:-19,3,-10],[name==='left'?19:-1.5,hem+7,13],e*.8),[0,hem+5,0],[0,-1,0]),[0,6,0],[0,1,0]),tidy),skin);push('leg_'+name,shin,{color:o.skin||'#d2a184',rough:.55,scatter:true},{skin:weights(shin)})}
 // --- Shirt
 const sleeve=Math.max(.12,Math.min(.97,o.sleeves)),shirtShapes=[...of('chest','spine','pelvis','shoulder'),...of('hip').filter(shape=>shape.kind===1),...(sleeve>.5?of('elbow'):[])],shirt=loose(shirtShapes,1.05,1.35)
 let top=trim(region(shirt,[-68,86,-22],[68,152,20],e),[0,89,0],[0,1,0])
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
 cuts.push(region(makeField([ellipsoid([0,150.5,.4],[6.9+o.muscle*.8,5,6.6],1),ellipsoid([0,147.2,4],[4.2,3,4.4],2)],3),[-11,140,-9],[11,158,11],.8))
 const hemHole=makeField(pants.list,3);cuts.push(region({...hemHole,distance:(x,y,z)=>hemHole.distance(x,y,z)-.25,slope:hemHole.slope},[-24,86,-20],[24,92,20],e))
 top=thinner(keep(top.subtract(keep(kernel.Manifold.union(cuts)))),tidy)
 const cover=finish(top,shirt);push('shirt',cover,{color:o.shirt||'#c9c3b8',rough:.9},{skin:weights(cover,{field:shirt})})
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

// Lower the arms from the pose in which the body was made to a natural stance, and make that the new rest pose.
function relax({parts,joints,order,toWorld}){
 const turns=new Map(),euler=(x,y,z)=>new Quaternion().setFromAxisAngle(new Vector3(0,0,1),z*Math.PI/180).multiply(new Quaternion().setFromAxisAngle(new Vector3(0,1,0),y*Math.PI/180)).multiply(new Quaternion().setFromAxisAngle(new Vector3(1,0,0),x*Math.PI/180)).toArray()
 for(const [name,s] of sides){
  turns.set('shoulder_'+name,euler(4,s*8,s*-33));turns.set('clavicle_'+name,euler(0,0,s*-3))
  for(const f of ['index','middle','ring','little'])for(const k of [1,2,3]){const joint=joints.find(j=>j.id===f+k+'_'+name);turns.set(joint.id,new Quaternion().setFromAxisAngle(new Vector3(...joint.axis),({index:9,middle:12,ring:14,little:16})[f]*(k===1?.8:1)*Math.PI/180).toArray())}
  const elbow=joints.find(j=>j.id==='elbow_'+name);turns.set(elbow.id,new Quaternion().setFromAxisAngle(new Vector3(...elbow.axis),12*Math.PI/180).toArray())
 }
 const still=[1,0,0,0,0,1,0,0,0,0,1,0],matrices=[]
 joints.forEach((joint,i)=>{const above=joint.parent===null?still:matrices[order.get(joint.parent)],own=turns.get(joint.id);matrices[i]=own?multiply(above,turnAround(own,joint.point)):above})
 const spin=(m,[x,y,z])=>[m[0]*x+m[1]*y+m[2]*z,m[4]*x+m[5]*y+m[6]*z,m[8]*x+m[9]*y+m[10]*z]
 for(const part of parts){
  const {rest,mesh,skin}=part,position=[],normal=[]
  part.shaped=part.rest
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
}
