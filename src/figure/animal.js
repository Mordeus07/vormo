import {capsule,ellipsoid,makeField} from './field.js'
import {makeSkinner} from './skinner.js'
import {paintAround} from './paint.js'

const add=(a,b,k=1)=>a.map((x,i)=>x+k*b[i]),mix=(a,b,t)=>a.map((x,i)=>x+(b[i]-x)*t),lerp=(a,b,t)=>a+(b-a)*t
const sides=[['left',1],['right',-1]]
// Proportions with the shoulder at a height of 100. `trunk` is the distance from shoulder to hip.
const dog={trunk:78,chest:[15,23,25],belly:[12.5,15,26],rump:[13,17,17],stance:10.5,neck:34,rise:48,neckR:[12.5,9],skull:[9.6,9.4,11.5],muzzle:19,snout:[6.3,4.4],drop:14,ear:{kind:'flop',size:14},tail:{length:52,r:[3.6,1.4],angle:35,curl:16},leg:1,paw:[5.6,4,7.4],hoof:false,color:'#b98a56',under:'#e9d9bd',sock:null,mask:'#4a3526',eye:'#4a2c14'}
export const animalKinds={
 dog,
 wolf:{...dog,neck:36,neckR:[15,11],rise:32,muzzle:21,ear:{kind:'point',size:12},tail:{length:54,r:[5.5,3],angle:-28,curl:-4},color:'#8b8680',under:'#d9d4c8',mask:'#5a544d',eye:'#b98a2f'},
 fox:{...dog,trunk:88,chest:[13.5,18,24],belly:[11.5,14,26],rump:[12,15,16],neck:33,neckR:[12,9],rise:36,skull:[10.6,9.8,11.5],muzzle:20,snout:[5.4,2.6],ear:{kind:'point',size:15,wide:1.25},tail:{length:92,r:[7,3.5],angle:-14,curl:-3,bush:2.1,tip:'#f1ead9'},leg:.82,paw:[4.8,3.6,6.4],color:'#c8652c',under:'#efe4cf',sock:'#33241f',mask:null,eye:'#c08a2c'},
 cat:{...dog,trunk:92,chest:[14,19,23],belly:[13.5,16,27],rump:[14,17,17],neck:26,neckR:[12.5,10.5],rise:44,skull:[14,12.6,13.2],muzzle:6.5,snout:[7.4,5],drop:8,ear:{kind:'point',size:11.5,wide:1.55},tail:{length:98,r:[3.6,2.4],angle:20,curl:20},leg:.95,paw:[6,4,7],color:'#8e8478',under:'#d8cfc0',mask:null,stripes:'#4d443b',eye:'#8aa03a'},
 horse:{...dog,trunk:80,chest:[15.5,23,26],belly:[16.5,20,27],rump:[16.5,19,19],stance:9,neck:52,rise:46,neckR:[15,9],skull:[7.6,10,11.5],muzzle:27,snout:[6.6,5],drop:40,ear:{kind:'point',size:9},tail:{length:58,r:[4,3],angle:-68,curl:-6,bush:1.6,tip:null},leg:.86,paw:[4.4,4,5],hoof:true,color:'#7a4a2b',under:null,sock:null,mask:null,mane:'#231814',eye:'#24160e'},
 cow:{...dog,trunk:94,chest:[20,27,28],belly:[23,27,32],rump:[20,23,20],stance:12,neck:36,rise:16,neckR:[17,12.5],skull:[10.5,11,13],muzzle:20,snout:[8.2,7.2],drop:32,ear:{kind:'side',size:13},tail:{length:66,r:[2.2,1.6],angle:-80,curl:0},leg:1.02,paw:[5.6,4.4,6.2],hoof:true,horns:9,color:'#f0ebe2',under:null,mask:null,spots:'#2a2421',eye:'#20140d'},
 deer:{...dog,trunk:76,chest:[12,19,22],belly:[12.5,16,25],rump:[13,16,16],stance:8,neck:50,rise:62,neckR:[10.5,6.8],skull:[7,7.8,10],muzzle:19,snout:[4.6,3.4],drop:22,ear:{kind:'side',size:15},tail:{length:15,r:[2.6,1.6],angle:-30,curl:0},leg:.64,paw:[3.2,3,3.8],hoof:true,color:'#a06a3c',under:'#e6d3b5',mask:null,spots:null,eye:'#1e130c'}
}
const degrees=Math.PI/180
function plan(k){
 const front=k.trunk*.5,back=-k.trunk*.5,q=k.stance,points={root:[0,0,0],pelvis:[0,82,back+8],spine:[0,84,-8],chest:[0,82,front-14]}
 const forward=a=>[0,Math.sin(a*degrees),Math.cos(a*degrees)],up=forward(k.rise)
 points.neck=[0,82,front+1];points.head=add(points.neck,up,k.neck);points.up=up
 const face=forward(-k.drop);points.face=face;points.nose=add(add(points.head,face,k.skull[2]*.75+k.muzzle),[0,-k.skull[1]*.35,0]);points.skull=add(points.head,add([0,k.skull[1]*.25,0],face,k.skull[2]*.35))
 let at=[0,87,back-5],angle=k.tail.angle
 for(let i=1;i<=5;i++){points['tail'+i]=at;at=add(at,[0,Math.sin(angle*degrees),-Math.cos(angle*degrees)],k.tail.length/4);angle+=k.tail.curl}
 for(const [name,s] of sides)Object.assign(points,{
  ['shoulder_'+name]:[s*q*.95,70,front-2],['elbow_'+name]:[s*q,47,front-14],['wrist_'+name]:[s*q,23,front-10],['toes_'+name]:[s*q,4,front-7.5],
  ['hip_'+name]:[s*q*.95,76,back+7],['knee_'+name]:[s*q*1.05,49,back+15],['ankle_'+name]:[s*q,25,back-7],['paw_'+name]:[s*q,4,back-2.5]})
 return points
}
function shapesOf(k,p){
 const out=[],ell=(c,r,soft,bone,more)=>out.push(ellipsoid(c,r,soft,{bone,...more})),bar=(a,b,r1,r2,soft,bone,more)=>out.push(capsule(a,b,r1,r2,soft,{bone,...more})),front=k.trunk*.5,back=-front,l=k.leg
 ell([0,75-(k.chest[1]-23)*.55,front-13],k.chest,5,'chest');ell([0,75-(k.belly[1]-15)*.3,-4],k.belly,12,'spine');ell([0,78,back+7],k.rump,9,'pelvis')
 bar([0,88,front-10],[0,86,back+8],k.chest[0]*.5,k.rump[0]*.55,9,'spine')
 bar(add(p.neck,[0,-3,-8]),p.head,k.neckR[0],k.neckR[1],8,'neck')
 // Head
 const f=p.face,h=p.head,[sx,sy,sz]=k.skull
 ell(p.skull,k.skull,4,'head',{turn:[k.drop*.6,0,0]});if(k.hoof)ell(add(p.skull,add([0,-sy*.5,0],f,sz*.12)),[sx*.74,sy*.78,sz*.62],4,'head')
 const jawAt=add(add(h,f,sz*.5),[0,-sy*.45,0]),tip=p.nose
 bar(add(p.skull,add([0,-sy*.32,0],f,sz*.45)),add(tip,f,-k.snout[1]),k.snout[0],k.snout[1],3.4,'head')
 bar(jawAt,add(tip,add([0,-k.snout[1]*.75,0],f,-k.snout[1]*1.5)),k.snout[0]*.62,k.snout[1]*.62,1.4,'jaw')
 for(const [name,s] of sides){
  ell(add(p.skull,[s*sx*.55,-sy*.35,sz*.1]),[sx*.5,sy*.6,sz*.55],4,'head')
  ell(add(p.skull,add([s*sx*.52,sy*.28,0],f,sz*.62)),[sx*.34,sy*.22,sz*.3],2,'head')
  const e=k.ear.size,base=add(p.skull,[s*sx*.62,sy*.62,-sz*.2])
  if(k.ear.kind==='point'){ell(add(base,[s*e*.16,e*.42,0]),[e*.3*(k.ear.wide||1),e*.68,e*.13],1.4,'head',{turn:[-8,s*22,s*-14]});ell(add(base,[s*e*.2,e*.45,e*.13]),[e*.17*(k.ear.wide||1),e*.5,e*.1],.8,'head',{carve:true,turn:[-8,s*22,s*-14]})}
  else if(k.ear.kind==='flop')ell(add(base,[s*e*.3,-e*.42,e*.08]),[e*.15,e*.62,e*.34],1.4,'head',{turn:[0,0,s*14]})
  else{ell(add(base,[s*e*.62,-e*.12,0]),[e*.66,e*.26,e*.14],1.6,'head',{turn:[0,s*14,s*-12]})}
  // Front leg
  const S=p['shoulder_'+name],E=p['elbow_'+name],C=p['wrist_'+name],T=p['toes_'+name]
  ell(add(mix(S,E,.18),[0,4,-3]),[6.6*l+1.5,15,9.5*l+1.5],6,'shoulder_'+name);bar(S,E,7.2*l,5*l,4,'shoulder_'+name);bar(E,C,4.9*l,3.3*l,2.6,'elbow_'+name);ell(C,[3.4*l,3.7*l,3.6*l],1.6,'wrist_'+name)
  bar(C,add(T,[0,2.5,0]),2.9*l,2.9*l,1.6,'wrist_'+name)
  // Hind leg
  const H=p['hip_'+name],K=p['knee_'+name],A=p['ankle_'+name],P=p['paw_'+name]
  ell(add(mix(H,K,.42),[0,2,-2.5]),[7.2*l+1.8,18,11.5*l+2],7,'hip_'+name);bar(H,K,8.6*l,5.6*l,5,'hip_'+name);bar(K,A,5.3*l,3.1*l,2.6,'knee_'+name);ell(add(A,[0,.6,-1]),[3*l,3.8*l,3.8*l],1.5,'ankle_'+name)
  bar(A,add(P,[0,2.5,0]),2.9*l,2.8*l,1.6,'ankle_'+name)
  if(!k.hoof)for(const [bone,at] of [['toes_'+name,T],['pawtoe_'+name,P]]){
   const [w,t,d]=k.paw
   ell([at[0],t*.92,at[2]+1.6],[w*.82,t,d*.8],1.6,bone.replace('pawtoe','ankle').replace('toes','wrist'))
   for(const i of [-1.5,-.5,.5,1.5])ell([at[0]+i*w*.42,t*.62,at[2]+d*(.88-Math.abs(i)*.09)],[w*.27,t*.62,d*.4],.7,bone)
  }
 }
 // Tail
 for(let i=1;i<=4;i++){const t0=(i-1)/4,t1=i/4,b=k.tail.bush?t=>1+(k.tail.bush-1)*Math.sin(Math.PI*Math.min(1,t*1.05))**.8:()=>1;bar(p['tail'+i],p['tail'+(i+1)],lerp(...k.tail.r,t0)*b(t0),lerp(...k.tail.r,t1)*b(t1),2.5,'tail'+i)}
 return out
}
export function makeAnimal(kernel,kind,given={},detail='standard'){
 const k={...animalKinds[kind],...given},p=plan(k),scale=given.height/100,toWorld=q=>q.map(x=>x*scale),shapes=shapesOf(k,p),joints=[],joint=(id,parent,point,more)=>joints.push({id,parent,point,axis:[0,1,0],limits:[0,120],kind:'ball',...more}),hinge=(axis,low,high)=>({kind:undefined,axis,limits:[low,high]})
 joint('root',null,p.root,{kind:'free'});joint('pelvis','root',p.pelvis);joint('spine','pelvis',p.spine);joint('chest','spine',p.chest);joint('neck','chest',p.neck);joint('head','neck',p.head,{tip:p.nose});joint('jaw','head',add(p.head,[0,-k.skull[1]*.4,k.skull[2]*.3]),{...hinge([1,0,0],0,35),tip:add(p.nose,[0,-3,0])})
 for(let i=1;i<=4;i++)joint('tail'+i,i===1?'pelvis':'tail'+(i-1),p['tail'+i],i===4?{tip:p.tail5}:{})
 for(const [name] of sides){
  joint('shoulder_'+name,'chest',p['shoulder_'+name]);joint('elbow_'+name,'shoulder_'+name,p['elbow_'+name],hinge([-1,0,0],-45,115));joint('wrist_'+name,'elbow_'+name,p['wrist_'+name]);joint('toes_'+name,'wrist_'+name,add(p['toes_'+name],[0,-1.5,2]),{...hinge([-1,0,0],-40,70),tip:add(p['toes_'+name],[0,-3,8])})
  joint('hip_'+name,'pelvis',p['hip_'+name]);joint('knee_'+name,'hip_'+name,p['knee_'+name],hinge([1,0,0],-55,110));joint('ankle_'+name,'knee_'+name,p['ankle_'+name]);joint('pawtoe_'+name,'ankle_'+name,add(p['paw_'+name],[0,-1.5,2]),{...hinge([-1,0,0],-40,70),tip:add(p['paw_'+name],[0,-3,8])})
 }
 const width=bone=>/toe/.test(bone)?2:/wrist|ankle/.test(bone)?4:/elbow|knee/.test(bone)?6:/tail/.test(bone)?5:/jaw/.test(bone)?1.5:12,work=makeSkinner(kernel,{shapes,joints,toWorld,widthOf:width,cell:6}),{field,region,trim,thinner,finish,weights,keep,push,parts}=work
 const edge={low:3.4,standard:2.1,high:1.5}[detail],half=[k.stance+k.chest[0]+k.ear.size+14,0,0]
 try{
  const back=Math.min(...[1,2,3,4,5].map(i=>p['tail'+i][2]))-12,top=Math.max(p.head[1]+k.skull[1]*1.4+k.ear.size*1.2,p.tail5[1]+8,102)+5,fine=Math.max(p.neck[2]+k.neck*.45,p.head[2]-k.skull[2]*1.1)
  // A finer head on a coarser body, joined in one plane across the neck.
  const cut=[0,0,Math.min(fine,p.head[2]-k.skull[2]*.75)],body=region(field,[-half[0],-3,back],[half[0],top,p.nose[2]+8],edge)
  const whole=thinner(trim(keep(trim(body,cut,[0,0,-1]).add(trim(region(field,[-half[0],-3,cut[2]-3],[half[0],top,p.nose[2]+8],edge*.55),cut,[0,0,1]))),[0,0,0],[0,1,0]),edge*.02)
  const mesh=finish(whole,field),picture=paintAround(mesh,{size:detail==='low'?512:1024,axis:[0,62],paint:coat(k,p)})
  mesh.uv=picture.uv;push('body',mesh,{picture:picture.picture,rough:.82},{skin:weights(mesh)})
  const eye=Math.max(1.25,k.skull[0]*.16)*(kind==='cat'?1.25:1)
  for(const [name,s] of sides){
   const side=kind==='cat'||kind==='dog'||kind==='wolf'||kind==='fox'?.55:.95;let at=add(p.skull,add([s*k.skull[0]*side,k.skull[1]*.2,0],p.face,k.skull[2]*(side<.6?.86:.5)))
   // Let a little less than half of the eye show.
   for(let i=0;i<4;i++)at=add(at,field.slope(at),-(field.distance(...at)+eye*(kind==='cat'?.5:.34)))
   work.rigid('eye_'+name,'head',[ellipsoid(at,[eye,eye,eye],.1)],{color:k.eye,rough:.05,coat:1},eye*.3,add(at,[-eye*1.4,-eye*1.4,-eye*1.4]),add(at,[eye*1.4,eye*1.4,eye*1.4]))
   if(k.horns){const a=add(p.skull,[s*k.skull[0]*.6,k.skull[1]*.75,-2]),b=add(a,[s*k.horns,k.horns*.35,0]),c=add(b,[s*k.horns*.3,k.horns*.8,3]);work.rigid('horn_'+name,'head',[capsule(a,b,2.3,1.7,1),capsule(b,c,1.7,.5,1)],{color:'#d8c9a8',rough:.4},.9,[Math.min(a[0],c[0])-4,a[1]-4,a[2]-5],[Math.max(a[0],c[0])+4,c[1]+3,c[2]+5])}
   if(k.hoof)for(const [id,at] of [['toes_',p['toes_'+name]],['pawtoe_',p['paw_'+name]]]){const w=k.paw;work.rigid('hoof_'+id.replace('_','')+'_'+name,id+name,[capsule([at[0],-1,at[2]+2.6],[at[0],4.6,at[2]+.6],w[0]*1.02,w[0]*.76,.5),ellipsoid([at[0],.6,at[2]+3.4],[w[0]*.95,2.4,w[2]*.85],1)],{color:'#2c2521',rough:.45},1,[at[0]-w[0]-1,-.01,at[2]-w[2]-1],[at[0]+w[0]+1,5.4,at[2]+w[2]*2+1],{floor:true})}
  }
  const n=k.snout[1];work.rigid('nose','head',[ellipsoid(add(p.nose,[0,n*.34,-n*.42]),[n*(k.hoof?.62:.5),n*.4,n*.42],.3)],{color:k.hoof?'#4a3a34':'#1d1716',rough:.3,coat:.5},n*.16,add(p.nose,[-n,-n*.5,-n*1.2]),add(p.nose,[n,n,n*.6]))
  if(k.mane){
   const crest=[];for(let i=0;i<=5;i++)crest.push(add(add(mix(p.neck,p.head,i/5*1.05),[0,0,-2]),[0,Math.cos(k.rise*degrees),-Math.sin(k.rise*degrees)],lerp(...k.neckR,i/5)*.95))
   const list=crest.slice(1).map((b,i)=>capsule(crest[i],b,3,3,2,{bone:'neck'}));list.push(capsule(crest[5],add(crest[5],add([0,-1,0],p.face,9)),2.8,1.6,2,{bone:'head'}));work.soft('mane',list,{color:k.mane,rough:.9},2,3)
  }
  const at=name=>toWorld(p[name]),leg=(upper,lower,foot,toe,paw,phase)=>{const g=at(paw);return {upper,lower,foot,toe,phase,ground:[g[0],0,g[2]],ball:[g[0],0,g[2]+2*scale]}}
  return {parts,joints:joints.map(j=>({...j,point:toWorld(j.point),...(j.tip?{tip:toWorld(j.tip)}:{})})),dials:[],scale,nose:toWorld(p.nose),size:given.height,legLength:given.height*.72,
   legs:[leg('hip_left','knee_left','ankle_left','pawtoe_left','paw_left',{walk:0,trot:0,gallop:0}),leg('shoulder_left','elbow_left','wrist_left','toes_left','toes_left',{walk:.25,trot:.5,gallop:.55}),leg('hip_right','knee_right','ankle_right','pawtoe_right','paw_right',{walk:.5,trot:.5,gallop:.1}),leg('shoulder_right','elbow_right','wrist_right','toes_right','toes_right',{walk:.75,trot:0,gallop:.67})]}
 }finally{work.dispose()}
}
// Colors of the coat at a point of the body.
function coat(k,p){
 return (q,{noise,ease,linear})=>{
  const c=linear(k.color).slice(),to=(hex,share)=>{if(!hex||share<=0)return;const l=linear(hex);for(let i=0;i<3;i++)c[i]+=(l[i]-c[i])*share},ragged=noise(q[0]*.05+3,q[2]*.05+7,40,40)-.5
  if(k.spots){const s=noise(q[2]*.006+.31,q[1]*.007+(q[0]>0?.2:.7),5,5)+ragged*.03;to(k.spots,ease(.55,.6,s))}
  if(k.stripes&&q[1]>22){const wave=Math.sin(q[2]*.42+Math.sin(q[1]*.12)*1.4+ragged*2);to(k.stripes,ease(.25,.75,wave)*.75*ease(40,62,q[1]))}
  const under=k.under&&(q[2]>p.head[2]-2?ease(p.skull[1]-k.skull[1]*.1,p.skull[1]-k.skull[1]*.75,q[1]):ease(68,58,q[1]+Math.abs(q[0])*.9)*ease(k.stance+4,k.stance-2,Math.abs(q[0])*(q[1]<52?1:0)))
  if(under)to(k.under,under*.92)
  if(k.mask){const d=Math.hypot(q[0],q[1]-p.nose[1],q[2]-p.nose[2]);to(k.mask,ease(k.muzzle*1.15,k.muzzle*.45,d+ragged*4))}
  if(k.sock)to(k.sock,ease(34,20,q[1]+ragged*6))
  if(k.tail.tip!==undefined&&k.tail.tip!==null){const d=Math.hypot(...q.map((x,i)=>x-p.tail5[i]));to(k.tail.tip,ease(k.tail.length*.34,k.tail.length*.22,d+ragged*4))}
  if(k.mane&&k.tail){const behind=q[2]<p.tail1[2]-1;if(behind)to(k.mane,.96);to(k.mane,ease(22,10,q[1])*.55)}
  const tone=.9+.2*noise(q[2]*.02+.5,q[1]*.02+.5,30,30)+.12*(noise(q[0]*.11+q[2]*.13+9,q[1]*.03+5,60,60)-.5);for(let i=0;i<3;i++)c[i]*=tone
  return c
 }
}
