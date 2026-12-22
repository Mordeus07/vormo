import {capsule,ellipsoid} from './field.js'

// The head in centimetres. The origin lies between the eyes on the middle line of the skull, Y is up and Z to the front.
// The full height from chin to crown is 23, as in an adult of average size.
const lerp=(a,b,t)=>a+(b-a)*t
export const eyeRadius=1.34
export function headShapes({female=0,weight=.4,age=30,eyes=1,jaw=.5,nose=.5,lips=.5,cheeks=.5}={}){
 const m=1-female,out=[],fat=weight-.4,old=Math.max(0,Math.min(1,(age-35)/45)),child=Math.max(0,Math.min(1,(16-age)/12))
 const both=shape=>{for(const s of [1,-1])out.push(shape(s))},x=(s,v)=>[s*v[0],v[1],v[2]]
 const ball=(c,r,k,more)=>ellipsoid(c,r,k,{bone:'head',...more}),bar=(a,b,r1,r2,k,more)=>capsule(a,b,r1,r2,k,{bone:'head',...more})
 // --- Skull
 out.push(ball([0,3.1,-1.3],[7.35,8.3,9.1],1))
 out.push(ball([0,3.5,2.6],[lerp(6.3,6.1,female),5.7,lerp(6.05,6.25,female)],2))
 out.push(ball([0,-3.4,2.3],[lerp(5.75,5.45,female)+fat*.6,7,6.1],2.4))
 // --- Jaw and chin
 const wide=(jaw-.5)*1.2+m*.45-female*.25+fat*.5
 both(s=>bar(x(s,[4.2+wide,-6.3,.9]),x(s,[1.5+wide*.35,-10,6.7]),1.75+fat*.6,1.35+fat*.4,2))
 out.push(ball([0,-10.05-m*.25,7.15],[1.75+m*.35+(jaw-.5)*.5,1.35+m*.15,1.45],1.4))
 if(fat>0)out.push(ball([0,-9.9,3.6],[3.2+fat*2,1.6+fat*1.5,3.4],2.2))
 // --- Cheeks
 both(s=>ball(x(s,[4.1,-2.45,5.25]),[1.95,1.35,1.9],2.8,{turn:[0,s*28,s*-12]}))
 both(s=>ball(x(s,[2.9,-2.5,6.35]),[1.9,1.5,1.6],1.6))
 both(s=>ball(x(s,[3.5+(cheeks-.5)*.4,-5.5,5.3]),[2.1+fat*.8+child*.5,2.6,2.35+fat*.6+child*.4-old*.35+(cheeks-.5)*.7],2))
 // --- Brows, stronger in men
 both(s=>bar(x(s,[1.5,1.7,8.05]),x(s,[4.7,1.85,6.2]),.62+m*.16,.5+m*.1,1.7))
 out.push(ball([0,1.6,8],[1.5,.95,.7+m*.15],1.4))
 // --- Mouth mound, under the lips
 out.push(ball([0,-6.95,6.7],[3.1,2.7,2.25],2.1))
 // --- Eye sockets, then lids that lie over the eyeballs
 const er=eyeRadius*eyes
 both(s=>ball(x(s,[3.1,-.05,9.35]),[1.75*Math.sqrt(eyes),1*Math.sqrt(eyes),1.35],1.35,{carve:true}))
 both(s=>ball(x(s,[1.55,-1.05,9.1]),[.45,.8,.5],.8,{carve:true}))
 both(s=>ball(x(s,[3.15,0,6.85]),[er+.38,er+.06,er+.1],.75))
 if(old)both(s=>ball(x(s,[3.1,-1.35,7.6]),[1.1,.42,.6],.5))
 // --- Nose
 const big=1+(nose-.5)*.5+m*.06-child*.18
 out.push(bar([0,1.05,8.35],[0,-3.2*big+.2*(1-big),9.75+.55*big],.55+m*.06,.72*big,.95))
 out.push(ball([0,-2.9,8.4],[1.25*big,2.3,1.35],.9))
 out.push(ball([0,-3.7,9.65+.65*big],[.92*big,.78*big,.86*big],.55))
 both(s=>ball(x(s,[1.08*big,-4.1,9]),[.62*big,.66,1],.5,{turn:[0,s*-14,s*12]}))
 out.push(bar([0,-4.55,8.9],[0,-4.3,9.75+.35*big],.36,.34,.35))
 both(s=>ball(x(s,[.6*big,-4.78,9.55]),[.34*big,.42,.52],.14,{carve:true,turn:[24,s*18,0]}))
 // --- Lips with a cupid's bow
 const full=.75+lips*.5+female*.12-old*.25
 out.push(ball([0,-5.75,9.25],[.24,.8,.3],.45,{carve:true}))
 both(s=>bar(x(s,[2.5,-7,7.85]),x(s,[.62,-6.56,8.93]),.12,.34*full,.5,{lip:true}))
 out.push(bar([-.6,-6.6,8.95],[.6,-6.6,8.95],.31*full,.31*full,.35,{lip:true}))
 both(s=>bar(x(s,[2.4,-7.1,7.85]),x(s,[.75,-7.62,8.72]),.12,.42*full,.55,{lip:true}))
 out.push(bar([-.75,-7.63,8.74],[.75,-7.63,8.74],.42*full,.42*full,.4,{lip:true}))
 out.push(ball([0,-8.75,9.15],[1.7,.3,.4],.9,{carve:true}))
 // --- Folds from nose to mouth, deeper with age
 if(old)both(s=>bar(x(s,[1.75,-4.6,8.75]),x(s,[2.95,-7.1,7.9]),.12+.1*old,.1+.1*old,.35,{carve:true}))
 // --- Ears: a thin shell with a rolled rim, a bowl, an inner ridge and a lobe
 both(s=>ball(x(s,[7.3,-1.05,-.95]),[.4,2.7,1.55],.5,{turn:[-14,s*25,s*-10]}))
 const rim=[[7.35,-.35,.35],[7.6,.75,.1],[7.95,1.45,-.75],[8.2,1.2,-1.75],[8.25,.1,-2.3],[8.05,-1.2,-2.2],[7.7,-2.4,-1.7]]
 for(let i=1;i<rim.length;i++)both(s=>bar(x(s,rim[i-1]),x(s,rim[i]),.23,.23,.2))
 both(s=>ball(x(s,[7.95,-1.45,-.7]),[.45,.9,.7],.22,{carve:true,turn:[-14,s*25,s*-10]}))
 const ridge=[[7.85,.35,-1.35],[8,-.6,-1.65],[7.85,-1.75,-1.45],[7.6,-2.35,-.8]]
 for(let i=1;i<ridge.length;i++)both(s=>bar(x(s,ridge[i-1]),x(s,ridge[i]),.17,.17,.22))
 both(s=>ball(x(s,[7.35,-1.35,.4]),[.3,.55,.35],.3))
 both(s=>ball(x(s,[7.35,-3.2,-.6]),[.36,.75,.62],.4))
 return out
}
export function neckShapes({female=0,weight=.4,muscle=.4}={}){
 const m=1-female,r=4.55+m*.65+weight*.9+muscle*.4,out=[],bar=(a,b,r1,r2,k,more)=>out.push(capsule(a,b,r1,r2,k,{bone:'neck',...more}))
 bar([0,-7,-2.2],[0,-17.5,-3.2],r,r+.5,2.2)
 for(const s of [1,-1]){
  bar([s*5.6,-4.6,-2.3],[s*1.3,-17.2,2.4],1.05+muscle*.4,.75,1.3)
  bar([s*2.6,-7.5,-5.2],[s*6,-18,-5],1.9+muscle*.8,2.3+muscle,2.6)
 }
 if(m>.4)out.push(ellipsoid([0,-12.6,3.1-.3],[.85,1.25,.8*m],1.1,{bone:'neck'}))
 return out
}
// Lines of the eye opening in the plane in front of the eye: x runs from the nose to the temple.
export function lidLines(eyes=1,{female=0,open=1}={}){
 const inner=-1.26*eyes,outer=1.3*eyes,upper=(.45+.05*female)*eyes*open,lower=-.4*eyes*open
 const arc=(t,height,lean)=>height*Math.pow(Math.max(0,1-Math.pow(Math.abs(2*t-1),2.3)),.8)*(1+lean*(2*t-1))
 const base=t=>lerp(-.14,.1,t)*eyes
 return {inner,outer,upper:x=>{const t=(x-inner)/(outer-inner);return base(t)+arc(t,upper,-.1)},lower:x=>{const t=(x-inner)/(outer-inner);return base(t)+arc(t,lower,.12)}}
}
export const eyeCenter=side=>[side*3.15,0,6.85]

// Height of the line between the lips at a distance from the middle.
export const lipLine=x=>-7.08+.07*Math.cos(Math.min(1,Math.abs(x)/.9)*Math.PI)-.05*Math.min(1,Math.abs(x)/2.3)
export const mouthWidth=2.12
export const jawPivot=[0,-2.2,-.2]
const ease=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t)}
// How much a point of the head follows the jaw.
export function jawShare([x,y,z]){
 const far=Math.abs(x),front=ease(1.5,7.5,z),line=lipLine(x)*front+(-3.6)*(1-front)-ease(2.2,6,far)*.4
 // Sharp between the lips, soft in the cheeks.
 const beyond=Math.hypot(Math.max(0,far-mouthWidth),Math.max(0,7.2-z)*.8),soft=.03+.75*Math.min(3,beyond)
 return ease(soft,-soft,y-line)*ease(-3.4,.5,z)*(y<-13?0:1)*ease(-15,-11.5,y)
}
// Expressions as movements of the skin, for a full value of 1. The head must be at rest.
export function faceShapes({eyes=1,female=0}={}){
 const side=x=>x<0?-1:1,near=(p,c,r)=>Math.exp(-((p[0]-c[0])**2/r[0]**2+(p[1]-c[1])**2/r[1]**2+(p[2]-c[2])**2/r[2]**2))
 const lids=lidLines(eyes,{female}),er=eyeRadius*eyes
 // The upper lid slides over the eyeball until it meets the lower one.
 const lid=(s,amount)=>p=>{
  const [cx,cy,cz]=eyeCenter(s),dx=(p[0]-cx)*s,dy=p[1]-cy,dz=p[2]-cz,r=Math.hypot(dx,dy,dz)
  if(dz<0||r>er*1.9||dx<lids.inner*1.15||dx>lids.outer*1.15)return null
  const x=Math.max(lids.inner,Math.min(lids.outer,dx)),top=Math.atan2(lids.upper(x),Math.sqrt(Math.max(.01,er*er-x*x))),low=Math.atan2(lids.lower(x),Math.sqrt(Math.max(.01,er*er-x*x))),angle=Math.atan2(dy,dz),turn=(low-top)*amount
  if(angle<(top+low)/2)return amount>.3?[0,(top-low)*er*.06*ease(low-.5,low,angle),0]:null
  const share=1-ease(top+.08,top+1.05,angle),a=angle+turn*share,flat=Math.hypot(dy,dz),out=Math.max(flat,flat+.05*share)
  return [0,cy+out*Math.sin(a)-p[1],cz+out*Math.cos(a)-p[2]]
 }
 const pull=(list)=>p=>{const out=[0,0,0];for(const [c,r,v,mirror=true] of list)for(const s of mirror?[1,-1]:[1]){const w=near(p,[s*c[0],c[1],c[2]],r);if(w>.002){out[0]+=s*v[0]*w;out[1]+=v[1]*w;out[2]+=v[2]*w}}return out}
 // The two lips keep to their own side of the line between them.
 const lips=(upper,lower)=>p=>{
  const y=p[1]-lipLine(p[0]),part=ease(3.4,1.2,Math.hypot(p[0]/1.15,p[1]+7.1,(p[2]-8.6)*.7)),v=y>0?upper(p,part):lower(p,part)
  return v
 }
 return {
  blink_left:lid(1,1),blink_right:lid(-1,1),
  smile:pull([[[2.3,-7.05,7.6],[1.25,1.1,1.8],[.95,.95,-.45]],[[3.5,-4.3,6.6],[1.5,1.7,1.9],[.15,.6,.4]],[[1.2,-4.2,9],[.6,.7,1],[.16,.08,0]],[[3.2,-1.5,8],[1.5,.6,1.2],[0,.16,.05]]]),
  frown:pull([[[2.4,-7.05,7.6],[1.25,1.1,1.8],[.15,-.8,-.1]],[[1.9,-9.3,7.6],[1.4,1.1,1.5],[0,.12,.15]]]),
  pucker:pull([[[2.3,-7.1,7.8],[1.3,1.3,1.7],[-.95,0,.55]],[[0,-7.1,9],[1.3,1.1,1.3],[0,0,.62],false]]),
  wide:pull([[[2.45,-7.05,7.6],[1.2,1.05,1.6],[.62,.05,-.4]]]),
  brow_up:pull([[[3.1,2.1,7.6],[2.6,1.25,2.2],[0,.72,.05]],[[2.5,4,7.8],[3,1.5,2.4],[0,.35,0]]]),
  brow_down:pull([[[1.8,1.75,8],[1.5,1.1,1.8],[-.28,-.5,.18]],[[4,2,6.8],[1.5,1.1,1.8],[0,-.18,0]]]),
  // Shut lips while the jaw is a little open, as in m, b and p.
  press:lips((p,w)=>[0,-.12*w,0],(p,w)=>[0,.62*w,.05*w])
 }
}
