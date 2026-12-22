import {Quaternion,Vector3} from 'three'
import {ensureRig,jointMotion,jointProperty,restValue} from '../joints.js'

const vec=p=>new Vector3(...p),quat=()=>new Quaternion(),radians=Math.PI/180,X=new Vector3(1,0,0),Y=new Vector3(0,1,0),Z=new Vector3(0,0,1)
const clamp=(x,a=0,b=1)=>x<a?a:x>b?b:x,ease=(a,b,x)=>{const t=clamp((x-a)/(b-a||1e-9));return t*t*(3-2*t)},lerp=(a,b,t)=>a+(b-a)*t
const turn=(x=0,y=0,z=0)=>quat().setFromAxisAngle(Y,y*radians).multiply(quat().setFromAxisAngle(X,x*radians)).multiply(quat().setFromAxisAngle(Z,z*radians))
export const frameRate=60

// One pose under construction: a value for every joint, and the world placement that follows from them.
function makePose(rig){
 const joints=new Map(rig.joints.map(joint=>[joint.id,joint])),values=new Map(),world=new Map()
 const point=new Map(rig.joints.map(joint=>[joint.id,vec(joint.point)]))
 return {joints,values,
  set(id,value){if(joints.has(id)){values.set(id,value);world.clear()}},
  // Turn a ball joint further, on top of what other actions already did.
  add(id,q){if(joints.has(id))this.set(id,quat().fromArray(values.get(id)||[0,0,0,1]).premultiply(q).toArray())},
  bend(id,angle){const joint=joints.get(id);if(joint)this.set(id,clamp((values.get(id)||0)+angle,...joint.limits))},
  dial(id,value){const joint=joints.get(id);if(joint)this.set(id,clamp(Math.max(values.get(id)||0,value),...joint.limits))},
  frame(id){
   if(!world.has(id)){
    const joint=joints.get(id),{rotation,shift}=jointMotion(joint,values.get(id)??restValue(jointProperty(joint))),own=quat().fromArray(rotation),offset=vec(shift)
    if(joint.parent){const above=this.frame(joint.parent);world.set(id,{q:above.q.clone().multiply(own),p:point.get(id).clone().sub(point.get(joint.parent)).add(offset).applyQuaternion(above.q).add(above.p)})}
    else world.set(id,{q:own,p:point.get(id).clone().add(offset)})
   }
   return world.get(id)
  },
  at(id,rest){const {q,p}=this.frame(id);return vec(rest).sub(point.get(id)).applyQuaternion(q).add(p)},
  point:id=>point.get(id)}
}
// Bend a leg so that its ankle reaches a point and its foot has a given rotation. Returns how much is missing.
function reach(pose,{upper,lower,foot},target,rotation){
 const hinge=pose.joints.get(lower),hip=pose.point(upper),knee=pose.point(lower),ankle=pose.point(foot),axis=vec(hinge.axis),{p,q}=(pose.set(upper,[0,0,0,1]),pose.frame(upper))
 const wanted=target.clone().sub(p).applyQuaternion(q.clone().invert()),far=wanted.length(),end=angle=>ankle.clone().sub(knee).applyAxisAngle(axis,angle*radians).add(knee).sub(hip)
 // The distance shrinks as the joint bends away from its straightest position.
 let straight=0,most=0
 for(let a=hinge.limits[0];a<=hinge.limits[1];a+=1){const d=end(a).length();if(d>most){most=d;straight=a}}
 const bent=Math.abs(hinge.limits[1])>=Math.abs(hinge.limits[0])?hinge.limits[1]:hinge.limits[0]
 let low=straight,high=bent
 for(let i=0;i<40;i++){const middle=(low+high)/2;if(end(middle).length()>far)low=middle;else high=middle}
 const angle=far>=most?straight:(low+high)/2,own=end(angle).normalize(),aim=wanted.clone().normalize(),swing=quat().setFromUnitVectors(own,aim)
 pose.set(upper,swing.toArray());pose.set(lower,clamp(angle,...hinge.limits))
 const shin=pose.frame(lower).q;pose.set(foot,shin.clone().invert().multiply(rotation).toArray())
 return Math.max(0,far-most)
}

// --- Walking and running -----------------------------------------------------------
// Feet are planted at fixed places on the ground. Everything else follows from them.
export function gaitOf(figure,{speed,kind='walk'}){
 const {legs}=figure,length=figure.legLength,run=kind==='run',four=legs.length===4
 const froude=speed/Math.sqrt(9.81*length),frequency=four?({walk:1.15,trot:1.9,gallop:2.1}[kind]||1.2)*Math.sqrt(.55/length)*lerp(.8,1.15,clamp(froude)):run?1.35*Math.sqrt(.9/length)*(1+.12*speed/3):1.02*Math.sqrt(.9/length)*Math.pow(Math.max(.05,froude)/.44,.5)
 // A foot cannot stay behind farther than the leg reaches, so fast steps touch the ground for a shorter time.
 const stride=speed/frequency,duty=Math.min(four?{walk:.64,trot:.48,gallop:.34}[kind]:run?clamp(.42-.03*(speed-2),.24,.42):.61,(four?.82:1.05)*length/stride)
 return {kind,speed,frequency,stride,duty,four,run,phases:legs.map(leg=>leg.phase[kind]??leg.phase.walk)}
}
export function stepFrame(figure,pose,gait,time,travel,contacts){
 const {legs,size}=figure,cycles=time*gait.frequency,move=gait.speed*time,shift=travel?0:-move
 legs.forEach((leg,index)=>{
  const phase=cycles+gait.phases[index],cycle=Math.floor(phase),t=phase-cycle,planted=t<gait.duty
  // Where the foot stands for this cycle: under the hip in the middle of the stance.
  const place=n=>(n-gait.phases[index]+gait.duty/2)*gait.stride,rest=vec(leg.ground),ankleRest=pose.point(leg.foot),ball=leg.ball?vec(leg.ball):rest,heel=leg.heel?vec(leg.heel):rest
  let z,lift=0,pitch=0,pivot
  if(planted){
   const s=t/gait.duty
   z=place(cycle)
   if(gait.four){pitch=26*ease(.72,1,s);pivot=ball}
   else if(gait.run){pitch=-8*(1-ease(0,.15,s))+42*ease(.5,1,s);pivot=s<.3?heel:ball}
   else{pitch=-15*(1-ease(0,.13,s))+47*ease(.5,1,s);pivot=s<.4?heel:ball}
  }else{
   const s=(t-gait.duty)/(1-gait.duty),e=s*s*(3-2*s),swing=gait.four?[26,-12]:gait.run?[42,-8]:[47,-15]
   z=lerp(place(cycle),place(cycle+1),e)
   lift=Math.sin(Math.PI*Math.pow(s,.8))*(gait.four?.2:gait.run?.24:.075)*size*(gait.four?clamp(gait.speed/1.5,.4,1.3):gait.run?clamp(gait.speed/3,.7,1.3):1)
   const back=gait.four?55*Math.sin(Math.PI*clamp(s*1.25)):gait.run?48*Math.sin(Math.PI*clamp(s*1.35)):16*Math.sin(Math.PI*clamp(s*1.6))
   pitch=lerp(swing[0],swing[1],ease(0,.85,s))+back;pivot=ball.clone().lerp(heel,ease(.1,.9,s))
  }
  const rotation=turn(pitch),target=ankleRest.clone().sub(pivot).applyQuaternion(rotation).add(pivot)
  target.z+=z+shift;target.y+=lift
  leg.goal={target,rotation:rotation.clone(),pitch,planted}
  // The part of the foot that touches must stay in one place. This is checked from the finished pose.
  if(contacts&&planted&&travel)contacts.push({leg:index,cycle,time,joint:leg.foot,point:pivot.toArray(),still:gait.four?t/gait.duty<.7:gait.run?t/gait.duty>.16&&t/gait.duty<.5:t/gait.duty>.14&&t/gait.duty<.98&&(t/gait.duty<.38||t/gait.duty>.42)})
 })
 return {shift:travel?move:0,cycles}
}
function walkTwo(figure,pose,gait,time,travel,contacts){
 const {size}=figure,{shift,cycles}=stepFrame(figure,pose,gait,time,travel,contacts),a=cycles*2*Math.PI,strong=clamp(gait.speed/(gait.run?3.2:1.35),.35,1.4)
 const bob=gait.run?-.045*size+.045*size*strong*Math.cos(2*(a-gait.duty*Math.PI)+Math.PI):-.022*size-.014*size*strong*Math.cos(2*a-.35),sway=(gait.run?.006:.018)*size*Math.sin(a-.3)
 pose.set('root',[sway,bob,shift]);pose.set('pelvis',turn(gait.run?7:2,5*strong*Math.cos(a-.4),(gait.run?1.5:3)*Math.sin(a-.2)).toArray())
 // Lower the hips until both feet can be reached.
 for(let round=0;round<6;round++){
  let short=0
  for(const leg of figure.legs)short=Math.max(short,reach(pose,leg,leg.goal.target,leg.goal.rotation))
  if(short<1e-5)break
  const root=pose.values.get('root');pose.set('root',[root[0],root[1]-short*1.05-1e-5,root[2]])
 }
 for(const leg of figure.legs)if(leg.toe)pose.set(leg.toe,clamp(leg.goal.planted&&leg.goal.pitch>0?leg.goal.pitch:leg.goal.pitch>0?leg.goal.pitch*.35:0,...pose.joints.get(leg.toe).limits))
 pose.set('spine',turn(gait.run?4:0,-3*strong*Math.cos(a-.4),-1.6*Math.sin(a-.2)).toArray());pose.set('chest',turn(gait.run?3:0,-6*strong*Math.cos(a-.4),-1.2*Math.sin(a-.2)).toArray());pose.set('neck',turn(gait.run?-5:0,2*strong*Math.cos(a-.4)).toArray());pose.set('head',turn(gait.run?-6:-1,2*strong*Math.cos(a-.4),.6*Math.sin(a)).toArray())
 for(const [name,s] of [['left',1],['right',-1]]){
  // Arms swing against the legs of their side.
  const swing=-s*Math.cos(a-.25)*(gait.run?34:21)*strong
  pose.add('shoulder_'+name,turn(swing*-1+(gait.run?8:0),0,s*(gait.run?5:2)));pose.set('elbow_'+name,(gait.run?72:9)+Math.max(0,swing)*(gait.run?.5:.55));pose.add('clavicle_'+name,turn(0,-s*swing*.08,0))
 }
}
function walkFour(figure,pose,gait,time,travel,contacts){
 const {size}=figure,{shift,cycles}=stepFrame(figure,pose,gait,time,travel,contacts),a=cycles*2*Math.PI,gallop=gait.kind==='gallop',strong=clamp(gait.speed/figure.legLength/4,.3,1.3)
 pose.set('root',[0,(-.02+(gallop?.05:.014)*strong*Math.cos((gallop?1:2)*a+(gallop?1.2:.4)))*size,shift]);pose.set('pelvis',turn(gallop?9*Math.sin(a+.4):0,(gallop?0:3)*Math.cos(a),(gallop?0:2.2)*Math.sin(a)).toArray())
 pose.set('spine',turn(gallop?-11*Math.sin(a+.9):0,(gallop?0:-3.5)*Math.cos(a)).toArray());pose.set('chest',turn(gallop?-8*Math.sin(a+.9):0,(gallop?0:-2.5)*Math.cos(a),(gallop?0:-1.8)*Math.sin(a)).toArray())
 for(let round=0;round<8;round++){
  let short=0
  for(const leg of figure.legs)short=Math.max(short,reach(pose,leg,leg.goal.target,leg.goal.rotation))
  if(short<1e-5)break
  const root=pose.values.get('root');pose.set('root',[root[0],root[1]-short*1.15-1e-5,root[2]])
 }
 for(const leg of figure.legs)if(leg.toe)pose.set(leg.toe,clamp(leg.goal.pitch*(leg.goal.planted?1:.5),...pose.joints.get(leg.toe).limits))
 pose.set('neck',turn((gallop?7:3.5)*Math.sin((gallop?1:2)*a+.3)).toArray());pose.set('head',turn((gallop?-5:-2.5)*Math.sin((gallop?1:2)*a+.1)).toArray())
 for(let k=1;k<=4;k++)pose.set('tail'+k,turn(3*Math.sin(2*a-k*.7)-(gallop?6:0),7*Math.sin(a-k*.8)).toArray())
}

// --- Speech ------------------------------------------------------------------------
// Mouth shapes: [jaw in degrees, wide, pucker, lips pressed, seconds]
const mouth={a:[14,.15,0,0,.11],e:[8,.5,0,0,.1],i:[4.5,.85,0,0,.09],o:[10,0,.6,0,.11],u:[5,0,1,0,.1],m:[4,0,0,1,.09],f:[4,.1,0,.55,.09],s:[2.5,.45,0,0,.08],r:[4,0,.35,0,.07],l:[6,.2,0,0,.07],h:[6,.1,0,0,.06],rest:[0,0,0,0,.09]}
const letters={}
for(const [shape,list] of Object.entries({a:'aàáâäãаәяҳ',e:'eéèêëэеє',i:'iyíìîïиіїй',o:'oóòôõöоёў',u:'uúùûüwую',m:'mbpмбп',f:'fvфв',s:'szcjxkgqdtnшщчцжзсктдгнхқғ',r:'rр',l:'lл',h:'h'}))for(const letter of list)letters[letter]=shape
export function speech(text,pace=1){
 const track=[[0,mouth.rest]]
 let at=.04
 for(const letter of text.toLowerCase()){
  const shape=letters[letter]
  if(shape){const [,,,,length]=mouth[shape];track.push([at+length*.5/pace,mouth[shape]]);at+=length/pace}
  else if(/[.,!?;:]/.test(letter)){track.push([at+.06,mouth.rest]);at+=.26/pace;track.push([at,mouth.rest])}
  else if(/\s/.test(letter))at+=.045/pace
 }
 track.push([at+.12,mouth.rest])
 const value=time=>{
  if(time<=0||time>=at+.12)return mouth.rest
  const i=Math.max(1,track.findIndex(([t])=>t>=time)),[t0,a]=track[i-1],[t1,b]=track[i],s=ease(t0,t1,time)
  return a.map((x,k)=>lerp(x,b[k],s))
 }
 return {length:at+.12,value}
}

// Eyes rest on one place, then jump to the next within a few hundredths of a second.
function glance(time){
 const pick=(k,n)=>{const x=Math.sin(k*127.1+n*311.7)*43758.5453;return x-Math.floor(x)},spot=k=>k<1?[0,0]:[(pick(k,1)-.5)*11,(pick(k,2)-.45)*6]
 let k=0,at=.9
 while(at<=time){k++;at+=.55+1.7*pick(k,3)}
 const start=at-(k?.55+1.7*pick(k,3):.9),t=k?ease(start,start+.045,time):1,[a,b]=spot(k-1),[c,d]=spot(k)
 return [lerp(a,c,t),lerp(b,d,t)]
}
// --- A whole clip --------------------------------------------------------------------
const inside=(time,{from,to},soft=.25)=>ease(from,from+Math.min(soft,(to-from)/2),time)*(1-ease(to-Math.min(soft,(to-from)/2),to,time))
export function performClip({id,rig,figure,duration,actions,line}){
 const frames=Math.max(2,Math.round(duration*frameRate)),samples=new Map(),contacts=[],go=actions.find(action=>['walk','run','trot','gallop'].includes(action.kind)),two=figure.legs.length===2
 const gait=go&&gaitOf(figure,go),spoken=actions.filter(action=>action.kind==='say').map(action=>({...action,speech:speech(action.text,action.pace)}))
 for(const action of spoken)ensureRig(action.from+action.speech.length<=duration+.35,'The words of say take longer than the clip',{sayLine:action.line,neededSeconds:Math.round((action.from+action.speech.length)*100)/100,duration})
 for(let f=0;f<=frames;f++){
  const time=duration*f/frames,pose=makePose(rig),breath=Math.sin(time*2*Math.PI/3.6)
  if(gait)(two?walkTwo:walkFour)(figure,pose,gait,time,!go.inplace,contacts)
  else{
   const jump=actions.find(action=>action.kind==='jump'&&time>=action.from&&time<=action.to)
   pose.set('root',[0,0,0])
   let crouch=.004+.002*breath,air=0,arms=0
   if(jump){
    // Crouch, push off, fly as a thrown body does, land and stand up again.
    const flight=2*Math.sqrt(2*jump.height/9.81),start=jump.from+.42,t=time-start
    if(t<0){crouch=.17*ease(-.42,-.12,t)*(1-ease(-.12,0,t));arms=-ease(-.42,-.12,t)+2.2*ease(-.12,.02,t)}
    else if(t<flight){air=9.81/2*t*(flight-t);arms=1.2*(1-ease(flight*.4,flight,t));crouch=0}
    else{crouch=.15*ease(flight,flight+.11,t)*(1-ease(flight+.14,flight+.5,t))}
   }
   // Someone who stands shifts the weight from one leg to the other.
   const shift=two&&!jump?Math.sin(time*2*Math.PI/6.8)*ease(0,1,time):0;crouch+=.004*Math.abs(shift)
   const drop=crouch*figure.size,lean=crouch*130
   pose.set('root',[shift*.0115*figure.size,air-drop,-drop*.12])
   pose.set('pelvis',turn(lean,shift*1.2,shift*1.7).toArray());pose.set('spine',turn(lean*.35+.5*breath,0,-shift*2).toArray());pose.set('chest',turn(lean*.2+.8*breath,-shift*.8,-shift*.6).toArray());pose.set('neck',turn(-lean*.5).toArray());pose.set('head',turn(-lean*.45+.7*Math.sin(time*1.13+.4)-.27,3.5*Math.sin(time*.7),shift*1.1+.6*Math.sin(time*.83)).toArray())
   for(const leg of figure.legs){
    const lift=air>0?clamp(air/figure.size*3):0,rotation=turn(38*lift),pivot=vec(leg.ball||leg.ground),target=pose.point(leg.foot).clone().sub(pivot).applyQuaternion(rotation).add(pivot);target.y+=air*.93
    reach(pose,leg,target,rotation)
    if(!air)contacts.push({leg:figure.legs.indexOf(leg),cycle:actions.filter(action=>action.kind==='jump'&&time>action.from+.5).length,time,joint:leg.foot,point:leg.ground,still:true})
   }
   if(two)for(const [name,s] of [['left',1],['right',-1]]){pose.add('shoulder_'+name,turn(-arms*62+.6*breath,0,s*1.2));pose.set('elbow_'+name,14+Math.abs(arms)*22)}
   for(let k=1;k<=4;k++)pose.set('tail'+k,turn(0,(6+k*2)*Math.sin(time*2.4-k*.5)).toArray())
  }
  // A real smile also narrows the eyes.
  let squint=0,seeing=0
  for(const action of actions){
   const on=action.to===undefined?0:inside(time,action)
   if(action.kind==='wave'&&on>0){
    const s=action.side==='left'?1:-1,name=action.side,up=pose.point('elbow_'+name).clone().sub(pose.point('shoulder_'+name)).normalize(),aim=vec([s*.78,.34,.5]).normalize(),raised=quat().setFromUnitVectors(up,aim),now=quat().fromArray(pose.values.get('shoulder_'+name)||[0,0,0,1]),shake=Math.sin((time-action.from)*2*Math.PI*1.9)
    const twist=quat().setFromAxisAngle(aim,s*(-62+20*shake)*radians)
    pose.set('shoulder_'+name,now.slerp(twist.multiply(raised),on).toArray());pose.set('elbow_'+name,lerp(pose.values.get('elbow_'+name)||0,88,on));pose.set('wrist_'+name,turn(0,0,s*10*shake*on).toArray())
    for(const finger of ['index','middle','ring','little'])for(const k of [1,2,3])pose.set(finger+k+'_'+name,-4*on)
   }else if(action.kind==='reach'&&on>0){
    const name=action.side,ids=['shoulder_','elbow_','wrist_'].map(x=>x+name),before=ids.map(id=>pose.values.get(id)??restValue(jointProperty(pose.joints.get(id)))),hold=pose.point('middle1_'+name).clone().sub(pose.point(ids[2])),toward=vec(action.point),shoulder=pose.frame(ids[0]).p,aim=toward.clone().sub(shoulder).normalize()
    // The wrist stops short of the point, so that the fingers touch it.
    const missing=reach(pose,{upper:ids[0],lower:ids[1],foot:ids[2]},toward.clone().addScaledVector(aim,-hold.length()*1.75),quat().setFromUnitVectors(hold.clone().normalize(),aim))
    if(on>.99&&missing>.02*figure.size)throw Object.assign(Error('The hand cannot reach the point'),{details:{actionLine:action.line,time:Math.round(time*100)/100,missM:missing}})
    const after=ids.map(id=>pose.values.get(id));ids.forEach((id,i)=>pose.set(id,Array.isArray(before[i])?quat().fromArray(before[i]).slerp(quat().fromArray(after[i]),on).toArray():lerp(before[i],after[i],on)))
   }else if(action.kind==='face'&&on>0){pose.dial(action.shape,action.amount*on);if(action.shape==='smile')squint=Math.max(squint,.16*action.amount*on)}
   else if(action.kind==='nod'){const t=time-action.from;if(t>0&&t<1)pose.add('head',turn(11*Math.sin(t*2*Math.PI*2)*ease(0,.15,t)*(1-ease(.75,1,t))))}
   else if(action.kind==='look'&&on>0){
    const eye=pose.at('head',rig.joints.find(joint=>joint.id==='eye_left')?.point||rig.joints.find(joint=>joint.id==='head').point),{q}=pose.frame('neck'),local=vec(action.point).sub(eye).applyQuaternion(q.clone().invert()),yaw=clamp(Math.atan2(local.x,local.z)/radians,-75,75),pitch=clamp(-Math.atan2(local.y,Math.hypot(local.x,local.z))/radians,-45,45)
    pose.set('head',quat().fromArray(pose.values.get('head')||[0,0,0,1]).slerp(turn(pitch*.7,yaw*.72),on).toArray())
    // The eyes arrive first and the head follows.
    const early=inside(time+.12,{from:action.from,to:action.to+.12},.14);seeing=early
    for(const name of ['left','right'])pose.set('eye_'+name,turn(clamp(pitch*(early-.65*on),-25,25),clamp(yaw*(early-.7*on),-32,32)).toArray())
   }
  }
  for(const {from,speech} of spoken){
   const [jaw,wide,pucker,press]=speech.value(time-from)
   if(jaw||wide||pucker||press){pose.bend('jaw',jaw);pose.dial('wide',wide*.7);pose.dial('pucker',pucker*.85);pose.dial('press',press);pose.add('head',turn(1.4*Math.sin((time-from)*5.1),1.6*Math.sin((time-from)*2.3)));pose.dial('brow_up',.25*Math.max(0,Math.sin((time-from)*2.9)))}
  }
  if(!actions.some(action=>action.kind==='stare')){
   if(two&&rig.joints.some(joint=>joint.id==='eye_left')){const [yaw,pitch]=glance(time).map(x=>x*(1-.8*seeing));for(const name of ['left','right'])pose.add('eye_'+name,turn(pitch,yaw))}
   if(squint){pose.dial('blink_left',squint);pose.dial('blink_right',squint)}
   // Blinks come at uneven intervals.
   for(let k=0,at=1.3;at<duration;k++,at+=2.3+1.9*((k*7919)%13)/13){const shut=Math.max(0,1-Math.abs(time-at)/.085);if(shut){const value=Math.min(1,Math.max(squint,shut*1.5));pose.dial('blink_left',value);pose.dial('blink_right',value)}}
  }
  for(const [joint,value] of pose.values){if(!samples.has(joint))samples.set(joint,[]);samples.get(joint)[f]=value}
 }
 const tracks=[]
 for(const joint of rig.joints){
  const list=samples.get(joint.id)
  if(!list)continue
  const property=jointProperty(joint),rest=restValue(property),keys=[],same=(a,b)=>Array.isArray(a)?a.every((x,k)=>Math.abs(x-b[k])<1e-7):Math.abs(a-b)<1e-7
  for(let f=0;f<=frames;f++){
   const value=list[f]??rest
   // A run of equal values needs only its two ends.
   if(f>0&&f<frames&&same(value,list[f-1]??rest)&&same(value,list[f+1]??rest))continue
   keys.push({time:duration*f/frames,[property]:value})
  }
  if(keys.length===2&&same(keys[0][property],keys[1][property])){if(same(keys[0][property],rest))continue;keys.pop()}
  tracks.push({joint:joint.id,keys})
 }
 ensureRig(tracks.length,'The clip does not move anything')
 return {id,rig:rig.id,duration,tracks,contacts,line,...(gait?{gait:{speed:gait.speed,strideM:gait.stride,stepsPerSecond:gait.frequency*figure.legs.length}}:{})}
}
