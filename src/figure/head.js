import {capsule,ellipsoid} from './field.js'

// The head in centimetres. The origin lies between the eyes on the middle line of the skull, Y is up and Z to the front.
// The full height from chin to crown is 23, as in an adult of average size.
const lerp=(a,b,t)=>a+(b-a)*t
export const eyeRadius=1.45
export function headShapes({female=0,weight=.4,age=30,eyes=1,jaw=.5,nose=.5,lips=.5,cheeks=.5}={}){
 const m=1-female,out=[],fat=weight-.4,old=Math.max(0,Math.min(1,(age-35)/45)),child=Math.max(0,Math.min(1,(16-age)/12))
 const both=shape=>{for(const s of [1,-1])out.push(shape(s))},x=(s,v)=>[s*v[0],v[1],v[2]]
 const ball=(c,r,k,more)=>ellipsoid(c,r,k,{bone:'head',...more}),bar=(a,b,r1,r2,k,more)=>capsule(a,b,r1,r2,k,{bone:'head',...more})
 // --- Skull
 out.push(ball([0,3.1,-1.3],[7.35,8.3,9.1],1))
 out.push(ball([0,3.5,2.6],[lerp(6.3,6.1,female)+.35*child,5.7+.5*child,lerp(6.05,6.25,female)+.3*child],2))
 out.push(ball([0,-3.4,2.3],[lerp(5.7,5.15,female)+fat*.6+.25*child,7-.7*child,6.1],2.4))
 // --- Jaw and chin
 const wide=(jaw-.5)*1.4+m*.4-female*.75+fat*.6-child*.75
 both(s=>bar(x(s,[4.1+wide,-6+female*.35,.9]),x(s,[1.35+wide*.35,-10+.95*child,6.7-.3*child]),1.7+fat*.6,1.3+fat*.4-female*.12-.12*child,2))
 out.push(ball([0,-10.05-m*.25+.95*child,7.15-.35*child],[1.45+m*.6+(jaw-.5)*.5-.2*child,1.3+m*.2-.2*child,1.4-.2*child],1.4))
 if(fat>0)out.push(ball([0,-9.9,3.6],[3.2+fat*2,1.6+fat*1.5,3.4],2.2))
 // --- Cheeks
 both(s=>ball(x(s,[4.15,-2.4+female*.15,5.3+female*.12]),[1.95,1.35+female*.1,1.95],2.8,{turn:[0,s*28,s*-12]}))
 both(s=>ball(x(s,[2.9,-2.5,6.35]),[1.9,1.5,1.6],1.6))
 both(s=>ball(x(s,[3.5+(cheeks-.5)*.4-child*.15,-5.5+child*.9,5.3]),[2.1+fat*.8+child*.5,2.6-child*.3,2.35+fat*.6+child*.55-old*.35+(cheeks-.5)*.7],2))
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
 const big=1+(nose-.5)*.5+m*.06-child*.3-.09*female,up=.45*child
 out.push(bar([0,1.05,8.35],[0,-3.15*big+.2*(1-big),9.72+.55*big-.25*child],.6+m*.08-female*.04-.08*child,.72*big,.95))
 out.push(ball([0,-2.9,8.4],[1.25*big,2.3,1.35],.9))
 out.push(ball([0,-3.7+up,9.65+.65*big-.2*child],[(.92+.2*child)*big,.78*big,.86*big],.55))
 both(s=>ball(x(s,[1.16*big,-4.1+up,8.95]),[.66*big,.68,1.02],.5,{turn:[0,s*-14,s*12]}))
 out.push(bar([0,-4.55+up,8.9],[0,-4.3+up,9.75+.35*big-.2*child],.36,.34,.35))
 both(s=>ball(x(s,[.66*big,-4.86+up,9.5-.1*child]),[.36*big*(1-.35*child),.44*(1-.4*child),.6*(1-.3*child)],.3,{carve:true,turn:[24,s*18,0]}))
 // --- Lips with a cupid's bow
 const full=.72+lips*.5+female*.1-old*.22
 out.push(ball([0,-5.75,9.25],[.24,.8,.3],.45,{carve:true}))
 both(s=>bar(x(s,[2.75,-7.02,7.55]),x(s,[1.5,-6.8,8.5]),.13,.24*full,.4,{lip:true}))
 both(s=>bar(x(s,[1.5,-6.8,8.5]),x(s,[.5,-6.62,8.86]),.24*full,.3*full,.4,{lip:true}))
 out.push(bar([-.5,-6.66,8.86],[.5,-6.66,8.86],.27*full,.27*full,.35,{lip:true}))
 both(s=>bar(x(s,[2.65,-7.1,7.55]),x(s,[1.4,-7.42,8.42]),.13,.3*full,.45,{lip:true}))
 both(s=>bar(x(s,[1.4,-7.42,8.42]),x(s,[.45,-7.52,8.68]),.3*full,.39*full,.45,{lip:true}))
 out.push(bar([-.45,-7.52,8.68],[.45,-7.52,8.68],.39*full,.39*full,.4,{lip:true}))
 out.push(ball([0,-8.75,9.15],[1.7,.3,.4],.9,{carve:true}))
 // --- Folds from nose to mouth, deeper with age
 if(old)both(s=>bar(x(s,[2.05,-4.5,8.95]),x(s,[3.3,-7.6,7.95]),.16,.12,.55+.55*old,{carve:true}))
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
export function neckShapes({female=0,weight=.4,muscle=.4,child=0}={}){
 const m=(1-female)*(1-child),r=3.95-.55*child+m*1.25+weight*.9+muscle*.4,out=[],bar=(a,b,r1,r2,k,more)=>out.push(capsule(a,b,r1,r2,k,{bone:'neck',...more}))
 bar([0,-7,-2.2],[0,-17.5,-3.2],r,r+.5,2.2)
 for(const s of [1,-1]){
  bar([s*5.4,-4.6,-2.3],[s*1.5,-17.6,1.9],.8+m*.25+muscle*.4,.55+m*.2,1.9)
  bar([s*(2.2+m*.4),-7.5,-5.2],[s*(5+m),-18,-5],1.45+m*.45+muscle*.8,1.8+m*.5+muscle,2.6)
 }
 if(m>.4)out.push(ellipsoid([0,-12.6,3.1-.3],[.85,1.25,.8*m],1.1,{bone:'neck'}))
 return out
}
// Lines of the eye opening in the plane in front of the eye: x runs from the nose to the temple.
export function lidLines(eyes=1,{female=0,open=1}={}){
 const inner=-1.38*eyes,outer=1.42*eyes,upper=(.45+.08*female)*eyes*open,lower=-.44*eyes*open
 const arc=(t,height,lean)=>height*Math.pow(Math.max(0,1-Math.pow(Math.abs(2*t-1),2.3)),.8)*(1+lean*(2*t-1))
 const base=t=>lerp(-.16,.12,t)*eyes
 return {inner,outer,upper:x=>{const t=(x-inner)/(outer-inner);return base(t)+arc(t,upper,-.1)},lower:x=>{const t=(x-inner)/(outer-inner);return base(t)+arc(t,lower,.12)}}
}
export const eyeCenter=side=>[side*3.15,0,6.85]

// Height of the line between the lips at a distance from the middle.
export const lipLine=x=>-7.08+.07*Math.cos(Math.min(1,Math.abs(x)/.9)*Math.PI)+.07*Math.min(1,Math.abs(x)/2.3)**2
export const mouthWidth=2.4
// How far the red of the lips reaches above and below that line.
export function lipHeights(x,full=1){
 const far=Math.abs(x),t=Math.min(1,far/(mouthWidth+.06)),round=(1-t*t)
 return {upper:full*(.6*round**.72*(1-.2*Math.exp(-((x/.3)**2)))+.09*Math.exp(-(((far-.55)/.38)**2))*round),lower:full*.8*round**.85}
}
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
  const share=(1-ease(top+.08,top+.95,angle))*ease(er*1.7,er*1.2,r)*ease(lids.inner*1.15,lids.inner*.98,dx)*ease(lids.outer*1.15,lids.outer*.98,dx),a=angle+turn*share,flat=Math.hypot(dy,dz),out=Math.max(flat,flat+.05*share)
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
