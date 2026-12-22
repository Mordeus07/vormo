import {capsule,ellipsoid} from './field.js'

// The body of an adult of 175 cm in centimetres, standing with the arms held away from the sides.
const lerp=(a,b,t)=>a+(b-a)*t,add=(a,b,k=1)=>a.map((x,i)=>x+k*b[i]),mix=(a,b,t)=>a.map((x,i)=>x+(b[i]-x)*t)
export function bodyPoints({female=0,weight=.4,child=0}={}){
 const m=1-female,narrow=1-.17*child,arm=43*Math.PI/180,points={root:[0,0,0],pelvis:[0,95,0],spine:[0,105,-1],chest:[0,118,-1.5],neck:[0,146.5,-1.5],head:[0,154.5,1]}
 for(const [name,s] of [['left',1],['right',-1]]){
  const shoulder=[s*lerp(14.9,16.6,m)*narrow,140,-1.2],d=[s*Math.sin(arm),-Math.cos(arm),0],elbow=add(add(shoulder,d,29.5),[0,0,-1.6]),wrist=add(add(elbow,d,25.5),[0,0,2.8])
  Object.assign(points,{['clavicle_'+name]:[s*2.6,141.5,1.5],['shoulder_'+name]:shoulder,['elbow_'+name]:elbow,['wrist_'+name]:wrist,
   ['hip_'+name]:[s*9*(1-.08*child),92,0],['knee_'+name]:[s*9.3*(1-.08*child),50,.9],['ankle_'+name]:[s*8.7,8.2,-1.6],['toes_'+name]:[s*9.4,2.2,12.6]})
  // --- Hand: `along` the fingers, `across` toward the thumb, `inward` out of the palm.
  const along=d,across=[0,0,1],inward=[-s*Math.cos(arm),-Math.sin(arm),0],at=(l,c,n=0)=>add(add(add(wrist,along,l),across,c),inward,n)
  points['hand_'+name]={along,across,inward,at}
  const fingers={index:[9.3,2.95,[4.4,2.6,2.2]],middle:[9.7,.95,[4.9,3,2.3]],ring:[9.2,-1.05,[4.5,2.8,2.3]],little:[8.2,-2.85,[3.5,2,2]]}
  for(const [finger,[l,c,lengths]] of Object.entries(fingers)){
   let p=at(l,c,.1),bend=.1,fan=(c-0)*.022
   lengths.forEach((length,k)=>{points[finger+(k+1)+'_'+name]=p;const v=add(add(along.map(x=>x*Math.cos(bend)),inward,Math.sin(bend)),across,fan);p=add(p,v,length);bend+=.14})
   points[finger+'_tip_'+name]=p
  }
  let p=at(2.4,2.6,.7),spread=.78,bend=.25
  ;[4,3.1,2.6].forEach((length,k)=>{points['thumb'+(k+1)+'_'+name]=p;const v=add(add(along.map(x=>x*Math.cos(spread)),across,Math.sin(spread)),inward,bend);const n=Math.hypot(...v);p=add(p,v.map(x=>x/n),length);spread-=.18;bend-=.05})
  points['thumb_tip_'+name]=p
 }
 return points
}
export function bodyShapes(points,{female=0,weight=.4,muscle=.4,child=0}={}){
 const out=[],m=(1-female)*(1-child),fat=weight-.4,thin=Math.min(0,fat),mu=muscle,ell=(c,r,k,bone,more)=>out.push(ellipsoid(c,r,k,{bone,...more})),bar=(a,b,r1,r2,k,bone,more)=>out.push(capsule(a,b,r1,r2,k,{bone,...more}))
 // --- Trunk
 ell([0,126.5,-.8],[13.2+m*1.3+mu*.8+fat*3-child*1.6,16.5,9.4+m*.8+fat*3],3,'chest')
 bar([-10.8+child*2.6,138.6,-1.4],[10.8-child*2.6,138.6,-1.4],4.5+m*.4+mu*.6,4.5+m*.4+mu*.6,4,'chest')
 ell([0,140.2,2],[6,5,3.6],3.5,'chest')
 for(const s of [1,-1]){
  ell([s*6.8,131.5,6.4-child*2.6],[6.6+mu,5.4,2.6+mu*1.5+fat*1.5],3.2,'chest')
  if(female>.2)ell([s*7,127.4,7.6],[5.4,5.6,4.9].map(x=>x*(.78+.22*female+fat*.35)),2.8,'chest')
  ell([s*10.6,123.5,-4],[4.2+mu*1.8,11.5,4.6],4,'chest')
  bar([s*3.2,146.5,-4],[s*13,140.6,-2.8],2.8+mu*1.1,2.4+mu*.6,3.6,'chest')
 }
 ell([0,108.5,.6],[lerp(11.7,10.4,female)+fat*9+thin*2,13.5,8.1+fat*8],5,'spine')
 if(fat>0)ell([0,103,4.5],[8+fat*10,9,5+fat*9],5,'spine')
 ell([0,96,-.6],[13.6+female*1.9+fat*4.5-child*1.4,10,9.2+fat*3.5],5,'pelvis')
 for(const s of [1,-1])ell([s*6.9,90.8,-6.8+child*2.6],[6.9+female*.8+fat*1.8,7.8,6+female*.9+fat*1.8+mu*.4],3.4,'pelvis')
 for(const [name,s] of [['left',1],['right',-1]]){
  const p=key=>points[key+'_'+name],shoulder=p('shoulder'),elbow=p('elbow'),wrist=p('wrist'),hip=p('hip'),knee=p('knee'),ankle=p('ankle'),{at,across}=points['hand_'+name]
  const upper='shoulder_'+name,lower='elbow_'+name,thigh='hip_'+name,shin='knee_'+name,foot='ankle_'+name,hand='wrist_'+name
  // --- Arm
  ell(add(shoulder,[s*.2,-1.6,.1]),[3.9+mu*1.5+fat*1.2,5.2,4.5+mu*1.1+fat],3,upper)
  bar(shoulder,elbow,4.3+fat*2.2+m*.4,3.5+fat+m*.3,2.6,upper)
  bar(add(mix(shoulder,elbow,.3),[0,0,1.7]),add(mix(shoulder,elbow,.72),[0,0,1.7]),2.2+mu*1.7,2.2+mu*1.3,2.4,upper)
  bar(add(mix(shoulder,elbow,.25),[0,0,-1.7]),add(mix(shoulder,elbow,.75),[0,0,-1.4]),2.7+mu*1.3,2+mu*.8,2.4,upper)
  bar(elbow,wrist,3.4+fat*.8+m*.25,2.3+fat*.3+m*.2,2,lower)
  bar(mix(elbow,wrist,.08),mix(elbow,wrist,.42),3.1+mu*1.1+m*.2,2.7+mu*.6,2.4,lower)
  // --- Hand
  ell(at(1,0),[2.4,2.1,2.7],1.6,hand)
  for(const [finger,c,r] of [['index',2.3,1.12],['middle',.8,1.12],['ring',-.7,1.06],['little',-2,.98]]){
   bar(at(1.6,c*.8),p(finger+'1'),1.32,r,1.15,hand)
   let radius=r*.93
   for(const k of [1,2,3]){const a=p(finger+k),b=k<3?p(finger+(k+1)):p(finger+'_tip');bar(a,b,radius,radius*.9,.3,finger+k+'_'+name);radius*=.92}
  }
  ell(at(4.6,2.1,1.05),[1.9,2.6,1.7],1.6,hand);ell(at(5.2,-1.9,.8),[1.7,2.9,1.5],1.6,hand)
  bar(p('thumb1'),p('thumb2'),1.5,1.12,1.3,'thumb1_'+name);bar(p('thumb2'),p('thumb3'),1.1,1,.35,'thumb2_'+name);bar(p('thumb3'),p('thumb_tip'),1.02,.86,.3,'thumb3_'+name)
  // --- Leg
  bar(add(hip,[s*.4,-3,.4]),add(knee,[0,2,0]),8+female*.5+fat*3.2+thin*1.5,5.1+fat*1.3,3.2,thigh)
  ell(add(mix(hip,knee,.45),[s*.4,0,2.9]),[5.4+mu*1.3,15.5,4.9+mu*1.3],3,thigh)
  ell(add(mix(hip,knee,.5),[0,0,-3]),[4.9+mu*.8,14.5,4.5+mu*.7],3,thigh)
  bar([s*3.8,88,-.2],[s*7.6,64,.2],4.6+fat*2,3.6+fat,3.2,thigh)
  ell(add(knee,[0,.6,2.1]),[3.9,4.2,3.4],2.2,shin)
  bar(add(knee,[0,-2,-.6]),add(ankle,[0,3,.4]),4.5+fat*1.2,2.9+fat*.4,2.2,shin)
  ell(add(mix(knee,ankle,.3),[s*.2,0,-2.9]),[4.4+mu*1.1+fat,9.8,4.1+mu*1.1+fat*.7],3,shin)
  ell(add(ankle,[s*2.2,.6,.2]),[1.2,1.5,1.4],1.2,shin);ell(add(ankle,[-s*2.3,1,.6]),[1.2,1.5,1.4],1.2,shin)
  // --- Foot
  ell(add(ankle,[0,-4.4,-2.3]),[3.1,3.6,3.6],2,foot)
  bar(add(ankle,[0,-2.6,1.2]),[s*9.2,2.9,11.2],3.3,2.2,2.6,foot)
  ell([s*9.4,2,12.4],[4.4,1.9,3.8],2,foot)
  ;[[6.5,14.2,18.9,1.32],[8.5,14.8,18.7,.98],[10,14.5,18,.93],[11.4,13.9,17,.88],[12.7,13,15.7,.86]].forEach(([x,z1,z2,r],k)=>bar([s*(x+.2),1.55,z1],[s*x,r+.12,z2],r*1.02,r*.9,k?.35:.45,'toes_'+name))
 }
 return out
}
