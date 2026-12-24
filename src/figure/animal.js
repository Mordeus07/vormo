import {capsule,ellipsoid,makeField} from './field.js'
import {makeSkinner} from './skinner.js'
import {growWhiskers} from './details.js'
import {paintAround,paintEye} from './paint.js'
import {eyeball} from './person.js'

const add=(a,b,k=1)=>a.map((x,i)=>x+k*b[i]),unit=a=>{const l=Math.hypot(...a)||1;return a.map(x=>x/l)},cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],mix=(a,b,t)=>a.map((x,i)=>x+(b[i]-x)*t),lerp=(a,b,t)=>a+(b-a)*t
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
const {cat,horse,cow,deer}=animalKinds
Object.assign(animalKinds,{
 lion:{...cat,trunk:90,chest:[16,22,26],belly:[14,17,28],rump:[15,19,19],neck:30,rise:30,neckR:[14.5,12],skull:[12.6,12.2,16.5],muzzle:16,snout:[8.6,6.6],drop:14,ear:{kind:'round',size:9},tail:{length:88,r:[3.2,1.8],angle:-32,curl:12,tip:'#4a3220'},leg:1.22,paw:[7.6,4.6,9],color:'#c2985d',under:'#dcc49b',stripes:null,ruff:'#6e4526',eye:'#b98a2f'},
 tiger:{...cat,trunk:98,chest:[16,22,26],belly:[15,18,30],rump:[15.5,19,20],neck:29,rise:24,neckR:[14.5,12.5],skull:[14.5,13.5,16],muzzle:12,snout:[8.6,6.2],drop:10,ear:{kind:'round',size:9},tail:{length:92,r:[3.6,2.4],angle:-34,curl:14},leg:1.25,paw:[8,4.8,9.4],color:'#c9742f',under:'#efe6d6',stripes:'#1d1713',bold:.95,eye:'#c2a030'},
 bear:{...dog,trunk:86,chest:[21,27,28],belly:[22,24,31],rump:[20.5,24,22],stance:13,neck:25,rise:8,neckR:[18.5,14],skull:[14.5,13,15],muzzle:15,snout:[8,5.4],drop:12,ear:{kind:'round',size:8},tail:{length:9,r:[4,3.4],angle:-34,curl:0},leg:1.7,paw:[9.4,5.4,11.5],color:'#573c28',under:null,mask:'#80624a',sock:'#33231a',eye:'#1c120c'},
 zebra:{...horse,trunk:82,neck:44,color:'#ece7dc',mane:'#1c1917',stripes:'#1a1714',bold:1.2},
 sheep:{...dog,trunk:78,chest:[21,25,27],belly:[22,23,31],rump:[20,23,22],stance:10,neck:25,rise:36,neckR:[14.5,10],skull:[8.6,9.6,11.5],muzzle:14,snout:[5.8,4.4],drop:26,ear:{kind:'side',size:12},tail:{length:12,r:[4,3.4],angle:-70,curl:0},leg:.86,paw:[3.8,3.2,4.4],hoof:true,color:'#e6decb',under:null,mask:'#3a322c',sock:'#4a4038',eye:'#7a6a38'},
 goat:{...deer,trunk:78,chest:[14.5,21,24],belly:[16,19,28],rump:[14,18,18],neck:36,rise:50,neckR:[10.5,7.4],skull:[7.6,8.4,10.5],muzzle:17,snout:[5.2,4],leg:.76,horns:7,beard:true,color:'#d8cdbb',under:'#efe9dc',sock:'#5a4a3c',eye:'#b59a3a'},
 pig:{...dog,trunk:92,chest:[21,25,28],belly:[23,25,33],rump:[21,24,23],stance:10.5,neck:18,rise:0,neckR:[18,14.5],skull:[12.5,12,13.5],muzzle:16,snout:[7.4,6.2],drop:16,ear:{kind:'point',size:12,wide:1.5},tail:{length:15,r:[1.6,1],angle:20,curl:58},leg:1,paw:[4.6,3.4,5],hoof:true,color:'#d99e8e',under:'#e8b9aa',mask:null,eye:'#2a1c18'},
 elephant:{...dog,trunk:80,chest:[27,33,31],belly:[30,33,37],rump:[26,31,27],stance:15,neck:22,rise:24,neckR:[23,20],skull:[17.5,20,18],muzzle:5,snout:[10,8],drop:26,ear:{kind:'fan',size:36},tail:{length:50,r:[2.6,1.5],angle:-82,curl:0,tip:'#2c2826'},leg:2.35,paw:[10.5,5,9.5],proboscis:true,tusks:22,color:'#8a847e',under:null,mask:null,eye:'#2a1e16'},
 rhino:{...dog,trunk:92,chest:[27,31,31],belly:[29,30,37],rump:[26,29,25],stance:14,neck:26,rise:-6,neckR:[23,17],skull:[13.5,14,17],muzzle:24,snout:[9.4,7.6],drop:34,ear:{kind:'round',size:9},tail:{length:36,r:[2.4,1.6],angle:-84,curl:0},leg:2,paw:[9.5,5,9],nosehorn:26,color:'#7d766e',under:null,mask:null,eye:'#1e1612'},
 giraffe:{...deer,trunk:62,chest:[14,24,24],belly:[14,18,24],rump:[14,18,17],stance:9,neck:112,rise:64,neckR:[14,7.6],skull:[7.6,8.4,12],muzzle:24,snout:[5.6,4.4],drop:34,ear:{kind:'side',size:14},tail:{length:44,r:[2,1.4],angle:-82,curl:0,tip:'#3a2416'},leg:.9,paw:[4.6,4,5.4],knobs:true,patches:'#8f5226',color:'#e0c08c',under:null,mane:'#7d4a26',crest:.5,eye:'#1e130c'},
 camel:{...horse,trunk:78,chest:[17,24,25],belly:[17,20,27],rump:[15,19,18],neck:62,rise:34,neckR:[13,8.6],skull:[7.6,9,12],muzzle:20,snout:[6.4,5.2],drop:20,ear:{kind:'point',size:7},tail:{length:42,r:[2.6,2],angle:-80,curl:0,tip:'#5a3f26'},leg:.98,paw:[6.6,3.8,7],hump:true,mane:null,color:'#b78c59',under:null,eye:'#20150e'}
})
// Heads of hunters. `look` is how far the eyes stand from the middle as a share of the skull, and `hair` the usual length of the
// coat for a shoulder height of 100. Skin without hair is folded.
const family={cat:'feline',lion:'feline',tiger:'feline',dog:'canine',wolf:'canine',fox:'canine',bear:'ursine'},look={cat:.47,lion:.38,tiger:.38,dog:.5,wolf:.47,fox:.48,bear:.36}
export const hair={dog:3.2,wolf:6,fox:7,cat:6,lion:2.7,tiger:2.6,bear:6.5,horse:.9,zebra:1,cow:1.3,deer:2,sheep:7,goat:5.5,pig:1.2,camel:3.6,giraffe:.6}
// Thick bare skin: a net of cracks, deep folds around the joints and the neck, and small warts. `deep` is 1 for an elephant.
const folds={elephant:1,rhino:1.15,pig:.22}
const hide=deep=>([x,y,z],{noise,ease})=>{
 const a=x*.013+.5,b=y*.013+.3,c=z*.013+.5,wander=noise(a,c,9,9)-.5,line=(u,v,m,n,sharp)=>(1-Math.abs(2*noise(u,v,m,n)-1))**sharp,side=Math.abs(x)>9?1:.4
 const net=line(c+.03*wander,b+a*.4,26,34,7)*.5+line(b-c*.5+.04*wander,a+c*.7,30,24,7)*.45+line(c*.7+b,b*.8-c*.6,55,60,5)*.25,limb=ease(58,40,y),rings=line(b+.05*wander+a*.08,c*.3+a*.4,46,7,6)*limb*1.1
 return -deep*(.42*net*side+.62*rings)+deep*.1*noise(c,b+a,120,120)
}
const degrees=Math.PI/180,darker=(hex,share)=>'#'+[1,3,5].map(i=>Math.round(parseInt(hex.slice(i,i+2),16)*share).toString(16).padStart(2,'0')).join('')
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
 const kin=k.family,n=k.snout[1],down=[0,-Math.cos(k.drop*degrees),-Math.sin(k.drop*degrees)]
 if(kin==='feline'){
  // A short broad face: the bridge of the nose, two full pads for the whiskers, a firm chin and wide cheek bones.
  const root=add(p.skull,add([0,-sy*.02,0],f,sz*.72));bar(root,add(add(tip,f,-n*.9),down,-n*.12),n*.78,n*.56,3,'head')
  bar(add(p.skull,add([0,-sy*.42,0],f,sz*.4)),add(add(tip,f,-n*1.3),down,n*.35),k.snout[0]*.98,n*.86,3.2,'head')
  for(const s of [1,-1]){ell(add(add(add(tip,f,-n*.86),down,n*.42),[s,0,0],n*.44),[n*.56,n*.5,n*.78],2.4,'head',{turn:[k.drop,s*14,0]});ell(add(p.skull,add([s*sx*.7,-sy*.3,0],f,sz*.3)),[sx*.36,sy*.42,sz*.44],3.4,'head')}
  ell(add(add(tip,f,-n*1.05),down,n*1.12),[n*.62,n*.46,n*.66],1.1,'jaw')
 }else if(kin==='canine'){
  // A clear step between the forehead and a long muzzle that ends square, with lips that hang a little.
  bar(add(p.skull,add([0,-sy*.3,0],f,sz*.55)),add(add(tip,f,-n*.9),down,-n*.08),k.snout[0]*.82,n*.72,2.6,'head')
  for(const s of [1,-1])bar(add(add(p.skull,add([s*k.snout[0]*.42,-sy*.42,0],f,sz*.7)),down,n*.2),add(add(add(tip,f,-n*.95),down,n*.5),[s,0,0],n*.36),k.snout[0]*.5,n*.5,1.8,'head')
  ell(add(p.skull,add([0,sy*.3,0],f,sz*.55)),[sx*.62,sy*.42,sz*.34],3,'head')
 }else bar(add(p.skull,add([0,-sy*.32,0],f,sz*.45)),add(tip,f,-k.snout[1]),k.snout[0],k.snout[1],3.4,'head')
 if(kin!=='feline')bar(jawAt,add(tip,add([0,-k.snout[1]*.75,0],f,-k.snout[1]*1.5)),k.snout[0]*.62,k.snout[1]*.62,1.4,'jaw')
 for(const [name,s] of sides){
  ell(add(p.skull,[s*sx*.55,-sy*.35,sz*.1]),[sx*.5,sy*.6,sz*.55],4,'head')
  ell(add(p.skull,add([s*sx*.52,sy*.28,0],f,sz*.62)),[sx*.34,sy*.22,sz*.3],2,'head')
  const e=k.ear.size,base=add(p.skull,[s*sx*.62,sy*.62,-sz*.2])
  if(k.ear.kind==='point'){ell(add(base,[s*e*.16,e*.42,0]),[e*.3*(k.ear.wide||1),e*.68,e*.13],1.4,'head',{turn:[-8,s*22,s*-14]});ell(add(base,[s*e*.2,e*.45,e*.13]),[e*.17*(k.ear.wide||1),e*.5,e*.1],.8,'head',{carve:true,turn:[-8,s*22,s*-14]})}
  else if(k.ear.kind==='round'){ell(add(base,[s*e*.2,e*.18,0]),[e*.56,e*.56,e*.2],1.8,'head',{turn:[-6,s*24,s*-10]});ell(add(base,[s*e*.24,e*.2,e*.2]),[e*.34,e*.34,e*.14],.9,'head',{carve:true,turn:[-6,s*24,s*-10]})}
  else if(k.ear.kind==='fan')ell(add(base,[s*e*.42,-e*.34,-e*.12]),[e*.62,e*.74,e*.085],3,'head',{turn:[0,s*38,s*8]})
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
 if(k.hump)ell([0,103,-7],[10,24,19],11,'spine')
 if(k.beard)bar(add(p.nose,add([0,-k.snout[1]*1.6,0],f,-9)),add(p.nose,add([0,-k.snout[1]*1.6-11,0],f,-9)),2.4,.8,1.6,'jaw')
 if(k.knobs)for(const s of [1,-1])bar(add(p.skull,[s*2.8,sy*.7,-1]),add(p.skull,[s*3.2,sy*.7+8,-2]),1.6,2,1,'head')
 // The trunk of an elephant hangs from the face and turns up a little at its end.
 if(k.proboscis){const line=[add(p.nose,[0,2,-4]),add(p.nose,[0,-12,3]),add(p.nose,[0,-30,3]),add(p.nose,[0,-48,-1]),add(p.nose,[0,-62,1]),add(p.nose,[0,-68,9])];line.slice(1).forEach((b,i)=>bar(line[i],b,8.6-i*1.25,8.6-(i+1)*1.25,2.6,'head'))}
 // Tail
 for(let i=1;i<=4;i++){const t0=(i-1)/4,t1=i/4,b=k.tail.bush?t=>1+(k.tail.bush-1)*Math.sin(Math.PI*Math.min(1,t*1.05))**.8:()=>1;bar(p['tail'+i],p['tail'+(i+1)],lerp(...k.tail.r,t0)*b(t0),lerp(...k.tail.r,t1)*b(t1),2.5,'tail'+i)}
 return out
}
// The space in front of the cut that holds the head. The chest reaches into it on animals that hang their heads.
function headBox(k,p,cut,half,top){
 const chest=k.trunk*.5-13+k.chest[2]+4>cut||k.proboscis||k.ear.kind==='fan'||k.neck>60,side=Math.min(half,k.skull[0]*1.3+(k.ear.kind==='flop'?k.ear.size*.6:k.ear.size*1.35)+4),low=chest?-3:Math.min(p.nose[1],p.head[1])-k.snout[1]*3.4-k.neckR[0]*1.2-(k.beard?14:0)
 return [[-(chest?half:side),low,cut-3],[chest?half:side,top,p.nose[2]+(k.proboscis?22:8)]]
}
export function makeAnimal(kernel,kind,given={},detail='standard',memory){
 const eyesAt=[],k={...animalKinds[kind],...given,family:family[kind],kind},p=plan(k),scale=given.height/100,toWorld=q=>q.map(x=>x*scale),shapes=shapesOf(k,p),joints=[],joint=(id,parent,point,more)=>joints.push({id,parent,point,axis:[0,1,0],limits:[0,120],kind:'ball',...more}),hinge=(axis,low,high)=>({kind:undefined,axis,limits:[low,high]})
 joint('root',null,p.root,{kind:'free'});joint('pelvis','root',p.pelvis);joint('spine','pelvis',p.spine);joint('chest','spine',p.chest);joint('neck','chest',p.neck);joint('head','neck',p.head,{tip:p.nose});joint('jaw','head',add(p.head,[0,-k.skull[1]*.4,k.skull[2]*.3]),{...hinge([1,0,0],0,35),tip:add(p.nose,[0,-3,0])})
 for(let i=1;i<=4;i++)joint('tail'+i,i===1?'pelvis':'tail'+(i-1),p['tail'+i],i===4?{tip:p.tail5}:{})
 for(const [name] of sides){
  joint('shoulder_'+name,'chest',p['shoulder_'+name]);joint('elbow_'+name,'shoulder_'+name,p['elbow_'+name],hinge([-1,0,0],-45,115));joint('wrist_'+name,'elbow_'+name,p['wrist_'+name]);joint('toes_'+name,'wrist_'+name,add(p['toes_'+name],[0,-1.5,2]),{...hinge([-1,0,0],-40,70),tip:add(p['toes_'+name],[0,-3,8])})
  joint('hip_'+name,'pelvis',p['hip_'+name]);joint('knee_'+name,'hip_'+name,p['knee_'+name],hinge([1,0,0],-55,110));joint('ankle_'+name,'knee_'+name,p['ankle_'+name]);joint('pawtoe_'+name,'ankle_'+name,add(p['paw_'+name],[0,-1.5,2]),{...hinge([-1,0,0],-40,70),tip:add(p['paw_'+name],[0,-3,8])})
 }
 const width=bone=>/toe/.test(bone)?2:/wrist|ankle/.test(bone)?4:/elbow|knee/.test(bone)?6:/tail/.test(bone)?5:/jaw/.test(bone)?1.5:12,work=makeSkinner(kernel,{shapes,joints,toWorld,widthOf:width,cell:6,memory}),{field,region,trim,thinner,finish,weights,keep,push,parts}=work
 const edge={low:3.4,standard:2.1,high:1.5}[detail],half=[k.stance+k.chest[0]+k.ear.size+(k.tusks||0)*.4+14,0,0]
 try{
  const back=Math.min(...[1,2,3,4,5].map(i=>p['tail'+i][2]))-12,top=Math.max(p.head[1]+k.skull[1]*1.4+k.ear.size*1.2,p.tail5[1]+8,k.hump?128:102)+(k.knobs?12:5),fine=Math.max(p.neck[2]+k.neck*.45,p.head[2]-k.skull[2]*1.1)
  // A finer head on a coarser body, joined in one plane across the neck.
  const cut=[0,0,Math.min(fine,p.head[2]-k.skull[2]*.75)],body=region(field,[-half[0],-3,back],[half[0],top,p.nose[2]+(k.proboscis?22:8)],edge)
  const whole=thinner(trim(keep(trim(body,cut,[0,0,-1]).add(trim(region(field,...headBox(k,p,cut[2],half[0],top),edge*(k.family?.34:.42)),cut,[0,0,1]))),[0,0,0],[0,1,0]),edge*.02)
  const mesh=finish(whole,field),headAt=p.head[2]-k.skull[2]*.7,headY=lerp(p.skull[1],p.nose[1],.55)-k.skull[1]*.15,
   // The middle climbs from the body to the head. The head takes twice its share of the picture, and the front of the face opens like a fan.
   rise=z=>{const t=Math.max(0,Math.min(1,(z-(k.trunk*.5-14))/Math.max(6,headAt-k.trunk*.5+14)));return lerp(62,headY,t*t*(3-2*t))},wide=Math.max(k.skull[0],k.skull[1])*1.1,picture=paintAround(mesh,{size:detail==='low'?512:k.family||folds[kind]?2048:1024,axis:[0,q=>rise(q[2])],along:q=>{const t=Math.max(0,Math.min(1,(q[2]-headAt)/(k.skull[2]*.8)));return q[2]+Math.max(0,q[2]-headAt)*1.2+t*1.5*Math.max(0,wide-Math.hypot(q[0],q[1]-rise(q[2])))},paint:coat(k,p,eyesAt),height:folds[kind]?hide(folds[kind]):null})
  mesh.uv=picture.uv;push('body',mesh,{picture:picture.picture,...(picture.relief&&detail!=='low'?{relief:picture.relief}:{}),rough:.82},{skin:weights(mesh)})
  const eye=Math.max(1.25,k.skull[0]*(k.family?kind==='cat'?.2:kind==='bear'?.075:kind==='fox'?.15:kind==='dog'||kind==='wolf'?.155:.115:k.skull[0]>12?.105:.16)),pads=[],rounded=(id,at,r,way,picture)=>{
   // An eyeball that looks along `way`, with its iris painted on.
   const z=way,x=unit(cross([0,1,0],z)),y=cross(z,x),ball=eyeball(r,detail==='low'?14:26),turn=q=>[0,1,2].map(a=>x[a]*q[0]+y[a]*q[1]+z[a]*q[2]),rest=ball.local.map(q=>add(at,turn(q))),normal=[];for(let i=0;i<ball.normal.length;i+=3)normal.push(...turn(ball.normal.slice(i,i+3)))
   push(id,{rest,position:rest.flatMap(toWorld),normal,uv:ball.uv,index:ball.index},{picture,rough:.04,coat:1},{joint:'head'})
  }
  k.rim=eye
  for(const [name,s] of sides){
   const side=k.family?look[kind]:.95;let at=add(p.skull,add([s*k.skull[0]*side,k.skull[1]*(k.family==='feline'?.16:.2),0],p.face,k.skull[2]*(k.family?.92:.5)))
   // Let a little less than half of the eye show.
   for(let i=0;i<5;i++)at=add(at,field.slope(at),-(field.distance(...at)+eye*(kind==='cat'?.5:.42)))
   const out=field.slope(at),way=unit(add(out.map(x=>x*(k.family?.75:1)),p.face,k.family?1:.12));eyesAt.push(at);rounded('eye_'+name,at,eye,way,paintEye(k.eye,detail==='low'?128:256,{dark:/^#[0-3]/.test(k.eye),slit:kind==='cat'||kind==='fox',white:kind==='dog'?.25:0}))
   // The upper lid hangs over the eye, or the animal would stare in surprise.
   if(detail!=='low'){const c=add(add(at,[0,1,0],eye*.66),way,eye*.3),x=[Math.abs(way[2]),0,-Math.sign(way[2])*way[0]];work.rigid('lid_'+name,'head',[ellipsoid(c,[eye*1.3,eye*.52,eye*.86],.1,{turn:[0,Math.atan2(way[0],way[2])*180/Math.PI,s*(k.family==='feline'?14:8)]})],{color:k.family==='feline'?'#1c130d':darker(k.mask||k.color,.4),rough:.8},eye*.16,add(c,[-eye*1.7,-eye*1.2,-eye*1.7]),add(c,[eye*1.7,eye*1.2,eye*1.7]))}
   if(k.family==='feline'||k.family==='canine'){const n=k.snout[1];let q=add(add(add(p.nose,p.face,-n*.9),[0,-n*.4,0]),[s*n*.95,0,0]);for(let i=0;i<3;i++)q=add(q,field.slope(q),-field.distance(...q));pads.push({at:q,out:p.face,side:unit([s,.05,.1]),wide:n})}
   if(k.horns){const a=add(p.skull,[s*k.skull[0]*.6,k.skull[1]*.75,-2]),b=add(a,[s*k.horns,k.horns*.35,0]),c=add(b,[s*k.horns*.3,k.horns*.8,3]);work.rigid('horn_'+name,'head',[capsule(a,b,2.3,1.7,1),capsule(b,c,1.7,.5,1)],{color:'#d8c9a8',rough:.4},.9,[Math.min(a[0],c[0])-4,a[1]-4,a[2]-5],[Math.max(a[0],c[0])+4,c[1]+3,c[2]+5])}
   if(k.hoof)for(const [id,at] of [['toes_',p['toes_'+name]],['pawtoe_',p['paw_'+name]]]){const w=k.paw;work.rigid('hoof_'+id.replace('_','')+'_'+name,id+name,[capsule([at[0],-1,at[2]+2.6],[at[0],4.6,at[2]+.6],w[0]*1.02,w[0]*.76,.5),ellipsoid([at[0],.6,at[2]+3.4],[w[0]*.95,2.4,w[2]*.85],1)],{color:'#2c2521',rough:.45},1,[at[0]-w[0]-1,-.01,at[2]-w[2]-1],[at[0]+w[0]+1,5.4,at[2]+w[2]*2+1],{floor:true})}
  }
  if(k.tusks)for(const [name,s] of sides){const a=add(p.nose,[s*7.6,1,-6]),b=add(a,[s*2.4,-k.tusks*.5,k.tusks*.55]),c=add(b,[s*-.6,-k.tusks*.08,k.tusks*.55]);work.rigid('tusk_'+name,'head',[capsule(a,b,2.7,2.2,1),capsule(b,c,2.2,.6,1)],{color:'#e8dfc8',rough:.35,coat:.3},.9,[Math.min(a[0],b[0],c[0])-4,c[1]-4,a[2]-4],[Math.max(a[0],b[0],c[0])+4,a[1]+4,c[2]+3])}
  if(k.nosehorn){const a=add(p.nose,[0,k.snout[1]*.5,-9]),b=add(a,[0,k.nosehorn*.5,2]),c=add(b,[0,k.nosehorn*.5,-3]),e=add(a,add([0,3,0],p.face,-14)),f=add(e,[0,k.nosehorn*.42,0]);work.rigid('horns','head',[capsule(a,b,4.6,2.8,1),capsule(b,c,2.8,.5,1),capsule(e,f,3.4,.7,1)],{color:'#5e564c',rough:.55},1,[-7,Math.min(a[1],e[1])-6,e[2]-6],[7,c[1]+3,a[2]+8])}
  // The mane of a lion lies around the neck and leaves the face free.
  if(k.ruff){const list=[],along=add(p.head,p.neck,-1),side=[1,0,0],up=[0,p.up[2],-p.up[1]];for(let ring=0;ring<4;ring++)for(let i=0;i<14;i++){const a=(i+ring*.5)/14*2*Math.PI,t=1.02-ring*.24,r=lerp(k.neckR[0],k.neckR[1],t)*(1.02+.1*(ring%2)),mid=add(p.neck,along,t),q=add(add(mid,side,Math.sin(a)*r),up,Math.cos(a)*r);list.push(capsule(q,add(add(q,[Math.sin(a)*4,Math.cos(a)*2-5,-5]),p.up,-4),5.4,2.4,3.4,{bone:t>.6?'head':'neck'}))}work.soft('ruff',list,{color:k.ruff,rough:.95},1.7,4)}
  const n=k.snout[1];if(!k.proboscis){
   // The nose lies on the tip of the snout, however the head is held, with a dark line down to the mouth.
   let q=add(p.nose,[0,n*.34,-n*.3]);const w=n*(k.hoof?.62:.5);for(let i=0;i<5;i++)q=add(q,field.slope(q),-(field.distance(...q)+n*.16));work.rigid('nose','head',[ellipsoid(q,[w,n*.42,n*.36],.3),...(k.hoof?[]:[capsule(add(q,[0,-n*.3,n*.05]),add(q,[0,-n*.86,-n*.04]),n*.09,n*.08,.4)])],{color:k.hoof?'#4a3a34':'#1d1716',rough:.3,coat:.5},n*.12,add(q,[-n,-n*1.1,-n]),add(q,[n,n,n]))
  }
  if(k.mane){
   const crest=[];for(let i=0;i<=5;i++)crest.push(add(add(mix(p.neck,p.head,i/5*1.05),[0,0,-2]),[0,Math.cos(k.rise*degrees),-Math.sin(k.rise*degrees)],lerp(...k.neckR,i/5)*(k.crest?.9:.95)))
   const list=crest.slice(1).map((b,i)=>capsule(crest[i],b,k.crest?2:3,k.crest?2:3,2,{bone:'neck'}));list.push(capsule(crest[5],add(crest[5],add([0,-1,0],p.face,9)),2.8,1.6,2,{bone:'head'}));work.soft('mane',list,{color:k.mane,rough:.9},2,3)
  }
  if(pads.length&&detail!=='low'){const {mesh:w,roots}=growWhiskers({pads,length:k.snout[1]*(k.family==='feline'?2.5:1.1),count:k.family==='feline'?14:8}),rest=[];for(let i=0;i<w.position.length;i+=3)rest.push(w.position.slice(i,i+3));push('whiskers',{rest,position:rest.flatMap(toWorld),normal:w.normal,uv:w.uv,index:w.index},{color:k.family==='feline'?'#e9e5dc':'#2a2420',rough:.5,double:true},{joint:'head'})}
  const at=name=>toWorld(p[name]),leg=(upper,lower,foot,toe,paw,phase)=>{const g=at(paw);return {upper,lower,foot,toe,phase,ground:[g[0],0,g[2]],ball:[g[0],0,g[2]+2*scale]}}
  return {parts,joints:joints.map(j=>({...j,point:toWorld(j.point),...(j.tip?{tip:toWorld(j.tip)}:{})})),dials:[],scale,nose:toWorld(p.nose),size:given.height,legLength:given.height*.72,
   legs:[leg('hip_left','knee_left','ankle_left','pawtoe_left','paw_left',{walk:0,trot:0,gallop:0}),leg('shoulder_left','elbow_left','wrist_left','toes_left','toes_left',{walk:.25,trot:.5,gallop:.55}),leg('hip_right','knee_right','ankle_right','pawtoe_right','paw_right',{walk:.5,trot:.5,gallop:.1}),leg('shoulder_right','elbow_right','wrist_right','toes_right','toes_right',{walk:.75,trot:0,gallop:.67})]}
 }finally{work.done();work.dispose()}
}
// Colors of the coat at a point of the body.
function coat(k,p,eyesAt=[]){
 return (q,{noise,ease,linear})=>{
  const c=linear(k.color).slice(),to=(hex,share)=>{if(!hex||share<=0)return;const l=linear(hex);for(let i=0;i<3;i++)c[i]+=(l[i]-c[i])*share},ragged=noise(q[0]*.05+3,q[2]*.05+7,40,40)-.5
  if(k.spots){const s=noise(q[2]*.006+.31,q[1]*.007+(q[0]>0?.2:.7),5,5)+ragged*.03;to(k.spots,ease(.55,.6,s))}
  if(k.stripes&&q[1]>22){const wave=Math.sin(q[2]*.42+Math.sin(q[1]*.12)*1.4+ragged*2);to(k.stripes,ease(.25,.75,wave)*(k.bold?Math.min(1,k.bold)*ease(k.bold>1?14:30,k.bold>1?20:46,q[1]):.75*ease(40,62,q[1])))}
  if(k.patches&&q[1]>24){
   // Large plates with light gaps between them, smaller toward the head and the feet.
   const m=q[1]>95?.1:.068,g=q.map((x,i)=>x*m*(i===1?.85:1)),c0=g.map(Math.floor),spot=(i,j,l,n)=>{let h=Math.imul(i+91,374761393)^Math.imul(j+57,668265263)^Math.imul(l+33,1440662683)^Math.imul(n+7,1274126177);h=Math.imul(h^h>>>13,1274126177);return ((h^h>>>16)>>>0)/4294967296};let a=9,b=9;for(let x=-1;x<=1;x++)for(let y=-1;y<=1;y++)for(let z=-1;z<=1;z++){const [i,j,l]=[c0[0]+x,c0[1]+y,c0[2]+z],d=Math.hypot(i+.1+.8*spot(i,j,l,0)-g[0],j+.1+.8*spot(i,j,l,1)-g[1],l+.1+.8*spot(i,j,l,2)-g[2]);if(d<a){b=a;a=d}else if(d<b)b=d}to(k.patches,ease(.07,.16,b-a+ragged*.06)*.95*ease(24,40,q[1]))
  }
  const under=k.under&&(q[2]>p.head[2]-2?ease(p.skull[1]-k.skull[1]*.1,p.skull[1]-k.skull[1]*.75,q[1]):ease(68,58,q[1]+Math.abs(q[0])*.9)*ease(k.stance+4,k.stance-2,Math.abs(q[0])*(q[1]<52?1:0)))
  if(under)to(k.under,under*.92)
  if(k.mask){const d=Math.hypot(q[0],q[1]-p.nose[1],q[2]-p.nose[2]);to(k.mask,ease(k.muzzle*1.15,k.muzzle*.45,d+ragged*4))}
  if(k.sock)to(k.sock,ease(34,20,q[1]+ragged*6))
  if(k.tail.tip!==undefined&&k.tail.tip!==null){const d=Math.hypot(...q.map((x,i)=>x-p.tail5[i]));to(k.tail.tip,ease(k.tail.length*.34,k.tail.length*.22,d+ragged*4))}
  if(k.mane&&k.tail){const behind=q[2]<p.tail1[2]-1;if(behind)to(k.mane,.96);to(k.mane,ease(22,10,q[1])*.55)}
  if(k.family&&q[2]>p.skull[2]-k.skull[2]*.6){
   // The face: light above the eyes, on the pads and the cheeks, dark rims around the eyes, and the marks of a tiger or a tabby.
   const [sx,sy,sz]=k.skull,far=Math.abs(q[0])/sx,h=(q[1]-p.skull[1])/sy,f=(q[2]-p.skull[2])/sz,front=ease(.05,.45,f),blob=(a,b,ra,rb)=>Math.exp(-(((far-a)/ra)**2)-(((h-b)/rb)**2)),n=k.snout[1],nose=Math.hypot(q[0],(q[1]-p.nose[1])*1.1,q[2]-p.nose[2])
   if(k.under){to(k.under,front*.9*Math.min(1,blob(look[k.kind]*1.1,.52,.17,.13)+(k.family==='feline'?.95:.35)*blob(.86,-.45,.2,.3)));const bridge=ease(n*.34,n*.6,Math.abs(q[0]));to(k.under,.94*ease(n*1.75,n*1.15,nose)*ease(p.nose[1]+n*.5,p.nose[1]+n*.05,q[1])*Math.max(bridge,ease(p.nose[1]-n*.1,p.nose[1]-n*.4,q[1])))}
   if(k.stripes){const line=Math.sin(h*19-far*far*9+ragged*1.6),up=front*ease(.34,.5,h)*ease(1.1,.8,far)*ease(.03,.09,far+Math.abs(line)*.02);to(k.stripes,up*ease(.2,.6,line)*.95);const ring=Math.sin(Math.hypot(far*1.05,(h+.1)*.8)*27+ragged*1.8);to(k.stripes,ease(.55,.7,far)*ease(.5,.25,h)*ease(-1,-.6,h)*ease(.25,.65,ring)*.95)}
   for(const e of eyesAt){const d=Math.hypot(...q.map((x,i)=>x-e[i])),r=k.rim;to('#120d0a',ease(r*1.75,r*1.25,d)*.95);const inner=Math.abs(q[0])<Math.abs(e[0])&&q[1]<e[1]&&Math.sign(q[0])===Math.sign(e[0])?Math.exp(-(((Math.abs(q[0])-Math.abs(e[0])+(e[1]-q[1])*.55)/(r*.3))**2))*ease(r*3.4,r*1.6,d):0;to('#120d0a',inner*(k.family==='feline'?.9:.4))}
   if(k.family==='feline')for(let row=0;row<3;row++){const w=q[1]-(p.nose[1]-n*(.28+.24*row));to('#2a201a',.75*Math.exp(-((w/(n*.045))**2))*ease(n*.35,n*.6,Math.abs(q[0]))*ease(n*1.35,n*.95,Math.abs(q[0]))*ease(-.4,.2,q[2]-p.nose[2]+n*1.6)*(.5+.5*Math.sin(Math.abs(q[0])/n*26)))}
  }
  const tone=.9+.2*noise(q[2]*.02+.5,q[1]*.02+.5,30,30)+.12*(noise(q[0]*.11+q[2]*.13+9,q[1]*.03+5,60,60)-.5);for(let i=0;i<3;i++)c[i]*=tone
  return c
 }
}
