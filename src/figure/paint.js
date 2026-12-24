import {noise} from '../pixels.js'
import {beardShare,browAt} from './details.js'
import {hairDensity,scalpShare} from './hair.js'
import {eyeCenter,lidLines,lipHeights,lipLine} from './head.js'

const colors=new Map(),linear=hex=>{if(!colors.has(hex))colors.set(hex,[1,3,5].map(i=>(parseInt(hex.slice(i,i+2),16)/255)**2.2));return colors.get(hex)},clamp=(x,a=0,b=1)=>x<a?a:x>b?b:x,ease=(a,b,x)=>{const t=clamp((x-a)/(b-a));return t*t*(3-2*t)}
const encode=c=>Math.round(255*clamp(c)**(1/2.2))
// Wrinkles as depth in centimetres. They deepen with age, and a few faint ones belong to every adult.
function creases([x,y,z],old,wave){
 const far=Math.abs(x),line=(d,width)=>Math.exp(-((d/width)**2)),front=ease(2,5,z)
 let depth=0
 if(front>0){
  if(y>2.4&&y<8.6)for(let k=0;k<5;k++)depth+=line(y-(3.5+k*1.02+.22*Math.cos(x*.75+k)+.35*wave),.085+.03*old)*ease(5.6,3.4,far+Math.abs(k-1.6)*.35)*(.003+.036*old)*front
  if(far<1.4&&y>.6&&y<3.6)depth+=line(far-(.52+.1*(y-1.8)),.09)*ease(.6,1.3,y)*ease(3.4,2.6,y)*(.002+.045*old)*front
  // Crow's feet spread from the outer corner of the eye.
  const cx=far-4.35,cy=y+.12,r=Math.hypot(cx,cy);if(cx>0&&r>.3&&r<2.6)depth+=Math.max(0,Math.cos(Math.atan2(cy,cx)*7+wave*1.5))**10*ease(.35,.75,r)*ease(2.4+.2*old,1,r)*(.001+.04*old)*ease(1.25,.8,Math.abs(Math.atan2(cy,cx)))
  if(y<-.6&&y>-2.6&&far>1.5&&far<5)for(let k=0;k<3;k++)depth+=line(y-(-1.05-.42*k-.3*Math.cos((far-3.1)*1.05)+.12*wave),.06)*ease(1.6,2.3,far)*ease(4.7,3.8,far)*(.004*(k===0)+.024*old)
  // From the wing of the nose past the corner of the mouth.
  if(y<-3.6&&y>-9.2){const t=(-4-y)/4.6,path=1.95+1.25*clamp(t,0,1.2)**.8;depth+=line(far-path,.1+.05*old)*ease(-.05,.15,t)*ease(1.05,.7,t)*(.004+.04*old)}
  if(y<-7.6&&y>-10.4)depth+=line(far-(2.75+.12*(y+9)),.1)*ease(-7.6,-8.2,y)*ease(-10.4,-9.4,y)*.035*old
 }
 if(y<-12)for(let k=0;k<3;k++)depth+=line(y-(-14-k*1.9+.25*Math.cos(x*.5)+.3*wave),.09)*(.004+.03*old)*ease(-2,1,z)
 // The cheeks of old skin sink into long bowed lines that run beside the mouth, broken by the uneven ground.
 if(old>.35&&front>0){const bow=far-.055*(y+4)**2,cheek=ease(2.9,3.8,far)*ease(7,5.6,far)*ease(-10.5,-8.6,y)*ease(-.4,-2,y);depth+=(old-.35)*.03*front*cheek*Math.max(0,Math.sin(bow*4.1+wave*6))**7*clamp(.55+wave*2.4)}
 return depth*(1+.85*ease(.4,1,old))
}
// Lay the head out around a vertical axis, with the seam at the back, and paint every pixel from its place on the face.
export function paintHead(mesh,{unplace,skin,lips,brows,beard,scalp=0,female,age,size,relief=false,strands=false,full=1,eyes=1}){
 const local=mesh.rest.map(unplace),low=-21,high=12.6,uv=[],axis=-1
 // The face gets more of the picture than the back of the head.
 for(const [x,y,z] of local){const a=Math.atan2(x,z-axis)/Math.PI,b=Math.abs(a);uv.push(.5+Math.sign(a)*(1.55*b-.55*b*b)/2,1-(y-low)/(high-low))}
 closeSeam(mesh,uv,local)
 const base=linear(skin),light=ease(.02,.4,base[1]),lip=lips?linear(lips):[base[0]*(.66+.08*light),base[1]*(.5-.12*light),base[2]*(.55-.12*light)],brow=linear(brows),old=clamp((age-35)/45),grown=ease(13,19,age)
 const near=(p,c,r)=>{const a=(Math.abs(p[0])-c[0])/r[0],b=(p[1]-c[1])/r[1],d=(p[2]-c[2])/r[2],far=a*a+b*b+d*d;return far>7?0:Math.exp(-far)}
 const lipShare=p=>{if(p[2]<5||p[1]>-5.4||p[1]<-9||Math.abs(p[0])>2.5)return 0;const {upper,lower}=lipHeights(p[0],full),y=p[1]-lipLine(p[0]);return y>0?ease(upper+.05,upper-.07,y):ease(-lower-.07,-lower+.09,y)}
 // The fold above the eye, where the lid slides below the brow.
 const lids=lidLines(eyes,{female}),fold=([x,y,z])=>{const far=(Math.abs(x)-eyeCenter(1)[0]);if(z<4||y<0||y>2.4||far<lids.inner*1.1||far>lids.outer*1.25)return 0;const t=(far-lids.inner)/(lids.outer-lids.inner);return Math.exp(-(((y-lids.upper(Math.min(lids.outer*.93,far))-.3-.12*Math.sin(clamp(t)*Math.PI))/.075)**2))*ease(-.08,.15,t)*ease(1.12,.85,t)}
 const moles=Array.from({length:7},(_,k)=>[(noise(k*.137+.01,.3,97,3)-.5)*11,noise(k*.171+.02,.7,89,3)*13-10,.05+.06*noise(k*.31,.1,71,3)])
 const color=(p,u,v)=>{
  const c=base.slice(),blend=(to,share)=>{for(let k=0;k<3;k++)c[k]+=(to[k]-c[k])*share},front=ease(1,5,p[2]),x=Math.abs(p[0]),red=[base[0]*1.02,base[1]*.66,base[2]*.6]
  blend(red,.4*near(p,[3.9,-3,6.3],[1.9,1.6,3])+.42*near(p,[.4,-4,10],[1.2,1.1,1.6])+.4*near(p,[7.8,-1.3,-.8],[.9,2.8,1.8])+.18*near(p,[0,-10.2,8],[1.6,1.2,2])+.2*near(p,[3.15,.75,8],[1.5,.4,1.4]))
  blend([base[0]*.78,base[1]*.64,base[2]*.68],(.26+.2*old)*near(p,[2.5,-1.3,7.9],[1.25,.5,1.6])+.22*near(p,[3.1,1.05,8],[1.6,.45,1.6]))
  blend([base[0]*1.05,base[1]*1.05,base[2]*.98],.3*near(p,[0,5,8],[4,2.4,3]))
  const tone=.9+.11*noise(u,v,23,19)+.1*noise(u,v,90,80)-.05*noise(u,v,300,260);for(let k=0;k<3;k++)c[k]*=tone
  // Blood below the skin is uneven, and older skin has darker spots.
  const flush=(noise(u,v,47,41)-.5)*.17+(noise(u,v,170,150)-.5)*.17;c[1]*=1-flush;c[2]*=1-flush*1.15
  if(old)blend([base[0]*.62,base[1]*.5,base[2]*.42],old*.42*ease(.74,.86,noise(u+.13,v+.4,150,130))*ease(-6,2,p[1]))
  if(relief&&front>.5)for(const [mx,my,r] of moles)if(Math.abs(p[0]-mx)<r&&Math.abs(p[1]-my)<r)blend([base[0]*.3,base[1]*.2,base[2]*.17],.75*grown*ease(r,r*.6,Math.hypot(p[0]-mx,p[1]-my)))
  const deep=creases(p,old,noise(u,v,9,13)-.5);if(deep){const k=1-Math.min(.45,deep*(relief?5:9));c[0]*=1-(1-k)*.7;c[1]*=k;c[2]*=k}
  const crease=fold(p);if(crease)blend([base[0]*.5,base[1]*.36,base[2]*.33],.55*crease)
  const mouth=lipShare(p);if(mouth)blend(lip.map(q=>q*(.9+.2*noise(u,v,700,60))),mouth*(female>.5?.92:.55)*(lips?1:.6+.4*grown))
  if(p[2]>5&&Math.abs(p[0])<2.75&&Math.abs(p[1]-lipLine(p[0]))<.3)blend([base[0]*.2,base[1]*.06,base[2]*.06],.75*Math.exp(-(((p[1]-lipLine(p[0]))/.055)**2))*ease(2.75,2.3,Math.abs(p[0])))
  // Skin between the hairs takes on their color.
  if(scalp){const share=hairDensity(p,{female,age})*(.55+.45*noise(u,v,900,60))+.35*scalpShare(p,{female,age});if(share>.01&&!(x>7.4&&p[1]<2.6))blend(brow,Math.min(1,share)*.8)}
  // Short shadow of a beard, and brows drawn as fine strokes along an arch.
  if(beard)blend([base[0]*.35,base[1]*.33,base[2]*.33],beard*.75*beardShare(p)*(.55+.45*noise(u,v,420,380))*(1-mouth))
  const t=(x-1.35)/3.35
  if(front>0&&t>-.05&&t<1.08){
   const {y,half}=browAt(t,{female:female>.5?1:0,old}),off=Math.abs(p[1]-y)/half,stroke=.62+.38*noise(u*1+p[1]*.05,v,520,190)
   blend(brow,front*ease(1.45,.35,off)*ease(-.08,.16,t)*ease(1.08,.9,t)*stroke*(strands?.38:.9))
  }
  return c
 }
 const out={uv,picture:()=>fillPicture(mesh,local,uv,size,base,color)}
 if(relief){
  const pores=(p,u,v)=>.35+.65*near(p,[.6,-3.4,9.6],[2.2,2.6,3])+.45*near(p,[3,-2.8,7],[2,2,3])
  out.relief=()=>fillRelief(mesh,local,uv,size,(p,u,v)=>{
   const mouth=lipShare(p),fine=noise(u,v,760,520),grain=noise(u+.31,v+.17,1130,790)
   let h=-creases(p,old,noise(u,v,9,13)-.5)-.05*fold(p)+.004*(noise(u,v,260,190)-.5)*(1+old)
   h-=(1-mouth)*.013*pores(p,u,v)*ease(.55,.95,fine)+(1-mouth)*.006*grain
   if(mouth)h+=mouth*(.012+.011*Math.abs(Math.sin(p[0]*7.5+noise(u,v,160,40)*3))**.7*(1+old))
   return h
  })
  // The forehead and the nose shine a little more than the cheeks, and lips are moist.
  out.gloss=()=>fillGloss(mesh,local,uv,size>>1,(p,u,v)=>{const mouth=lipShare(p),oily=near(p,[0,4.6,8],[3.2,2.6,3])+near(p,[0,-2,9.6],[1.3,3,2])+.5*near(p,[0,-10,8],[1.6,1,2]);return (.56-.13*Math.min(1,oily)+.05*old+.09*(noise(u,v,210,170)-.5))*(1-mouth)+.33*mouth})
 }
 return out
}
// Visit every pixel that a triangle covers, with its place on the figure.
function cover(mesh,local,uv,size,visit){
 const done=new Uint8Array(size*size),at=[0,0,0]
 for(let i=0;i<mesh.index.length;i+=3){
  const t=[0,1,2].map(k=>mesh.index[i+k]),[a,b,c]=t.map(v=>[uv[2*v]*size,uv[2*v+1]*size]),[p,q,r]=t.map(v=>local[v]),det=(b[0]-a[0])*(c[1]-a[1])-(c[0]-a[0])*(b[1]-a[1])
  if(Math.abs(det)<1e-9)continue
  const x0=Math.floor(Math.min(a[0],b[0],c[0])-1),x1=Math.ceil(Math.max(a[0],b[0],c[0])+1),y0=Math.max(0,Math.floor(Math.min(a[1],b[1],c[1])-1)),y1=Math.min(size-1,Math.ceil(Math.max(a[1],b[1],c[1])+1))
  for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
   const px=x+.5-a[0],py=y+.5-a[1],u=(px*(c[1]-a[1])-(c[0]-a[0])*py)/det,v=((b[0]-a[0])*py-px*(b[1]-a[1]))/det,slack=1.5/Math.sqrt(Math.abs(det))
   if(u<-slack||v<-slack||u+v>1+slack)continue
   const o=y*size+((x%size)+size)%size,sure=u>=0&&v>=0&&u+v<=1
   // Points farther out cover inner ones, such as the back of an ear.
   if(done[o]===2&&!sure)continue
   for(let k=0;k<3;k++)at[k]=p[k]+(q[k]-p[k])*u+(r[k]-p[k])*v
   visit(o,at,((x%size)+size)%size/size,y/size);done[o]=sure?2:1
  }
 }
 return done
}
export function fillPicture(mesh,local,uv,size,base,color){
 const rgb=Buffer.alloc(size*size*3),done=cover(mesh,local,uv,size,(o,p,u,v)=>{const c=color(p,u,v);for(let k=0;k<3;k++)rgb[3*o+k]=encode(c[k])})
 for(let o=0;o<size*size;o++)if(!done[o])for(let k=0;k<3;k++)rgb[3*o+k]=encode(base[k])
 return {width:size,height:size,rgb}
}
// Heights in centimetres become directions of the surface, measured with the true size of each pixel on the figure.
export function fillRelief(mesh,local,uv,size,height){
 const h=new Float32Array(size*size),place=new Float32Array(3*size*size),done=cover(mesh,local,uv,size,(o,p,u,v)=>{h[o]=height(p,u,v);place.set(p,3*o)}),rgb=Buffer.alloc(size*size*3)
 const slope=(o,a,b)=>{if(!done[a]||!done[b])return 0;const far=Math.hypot(place[3*a]-place[3*b],place[3*a+1]-place[3*b+1],place[3*a+2]-place[3*b+2]);return far>1e-6&&far<1?(h[a]-h[b])/far:0}
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  const o=y*size+x,dx=slope(o,y*size+(x+size-1)%size,y*size+(x+1)%size),dy=slope(o,Math.min(size-1,y+1)*size+x,Math.max(0,y-1)*size+x),s=127.5/Math.hypot(dx,dy,1)
  rgb[3*o]=Math.round(127.5+dx*s);rgb[3*o+1]=Math.round(127.5+dy*s);rgb[3*o+2]=Math.round(127.5+s)
 }
 return {width:size,height:size,rgb}
}
function fillGloss(mesh,local,uv,size,rough){
 const rgb=Buffer.alloc(size*size*3,140);cover(mesh,local,uv,size,(o,p,u,v)=>{rgb.fill(Math.round(255*clamp(rough(p,u,v))),3*o,3*o+3)})
 return {width:size,height:size,rgb}
}
// The back of the hand on one half of the picture and the palm on the other. `locate` gives [along, across, toward the palm].
export function paintHand(mesh,{skin,age,size,locate,knuckles}){
 const base=linear(skin),old=clamp((age-35)/45),light=ease(.02,.4,base[1]),place=mesh.rest.map(locate),out={rest:[],position:[],normal:[],index:[]},local=[],uv=[],names=new Map()
 for(let i=0;i<mesh.index.length;i+=3){
  const t=[0,1,2].map(k=>mesh.index[i+k]),own=t.reduce((sum,v)=>sum+(mesh.palm[v]),0)>0
  for(const v of t){const key=v*2+(own?1:0);if(!names.has(key)){names.set(key,out.rest.length);out.rest.push(mesh.rest[v]);out.position.push(...mesh.position.slice(3*v,3*v+3));out.normal.push(...mesh.normal.slice(3*v,3*v+3));const [l,w]=place[v];local.push([...place[v].slice(0,2),mesh.palm[v]]);uv.push((own?.75:.25)+(w/13)*.48,.02+.96*clamp((l+1.5)/22.5))}out.index.push(names.get(key))}
 }
 Object.assign(mesh,out)
 // The sides of the fingers belong to both halves, so their color depends on which way the skin faces.
 const palmAt=p=>ease(-.45,.55,p[2]),joint=p=>knuckles.reduce((sum,[k,r])=>sum+Math.exp(-(((p[0]-k[0])/(r*.62))**2+((p[1]-k[1])/(r*1.1))**2)),0),fade=l=>ease(-.6,2,l)
 const color=(p,u,v)=>{
  const c=base.slice(),blend=(to,share)=>{for(let k=0;k<3;k++)c[k]+=(to[k]-c[k])*share},f=fade(p[0]),red=[base[0]*1.01,base[1]*.68,base[2]*.62]
  const inner=palmAt(p);blend(light>.5?red:[base[0]*.7,base[1]*.62,base[2]*.6],(1-inner)*f*.42*Math.min(1,joint(p)));blend([base[0]*1.03+.03,base[1]*.93+.025,base[2]*.86+.025],inner*f*(.5+.35*(1-light)))
  blend(red,f*.3*ease(13,17,p[0]))
  const tone=1+f*((noise(u,v,60,60)-.5)*.1);for(let k=0;k<3;k++)c[k]*=tone
  if(old)blend([base[0]*.6,base[1]*.48,base[2]*.4],(1-inner)*f*old*.5*ease(.72,.85,noise(u,v,70,66)))
  return c
 }
 const height=(p,u,v)=>{
  const f=fade(p[0]),inner=palmAt(p);let h=-.006*f*ease(.5,.95,noise(u,v,420,420))-.004*f*noise(u,v,230,230)*(1+old)
  // Creases across the finger joints, and the lines of the palm.
  for(const [k,r] of knuckles){const l=p[0]-k[0],w=p[1]-k[1];if(Math.abs(l)<r&&Math.abs(w)<r*1.15&&k[2])h-=f*(inner*.028*Math.exp(-((l/.07)**2))+(1-inner)*(.011+.012*old)*Math.max(0,Math.cos(l*9+noise(u,v,60,60)*2))**4*Math.exp(-((l/(r*.42))**2)))*ease(r*1.15,r*.7,Math.abs(w))}
  if(inner>.5&&p[0]<9.5)for(const [l0,w0,bend,turn] of [[7.6,.4,.05,.12],[6.3,.2,-.03,-.18],[4.4,2.2,.17,1.4]]){const w=p[1]-w0,l=p[0]-l0,d=turn>1?w-(-.9+.17*l*l*.35):l-turn*w-bend*w*w;if(Math.abs(turn>1?l:w)<2.9)h-=.03*f*Math.exp(-((d/.08)**2))*ease(2.9,1.9,Math.abs(turn>1?l:w))}
  return h
 }
 mesh.uv=uv
 return {uv,picture:()=>fillPicture(mesh,local,uv,size,base,color),relief:()=>fillRelief(mesh,local,uv,size,height)}
}
// Triangles across the seam of a round layout would run over the whole picture. Give their far corners a place beyond the edge.
function closeSeam(mesh,uv,local){
 const extra=new Map()
 for(let i=0;i<mesh.index.length;i+=3){
  const t=[0,1,2].map(k=>mesh.index[i+k]),us=t.map(v=>uv[2*v])
  if(Math.max(...us)-Math.min(...us)<.5)continue
  t.forEach((v,k)=>{
   if(us[k]>.5)return
   if(!extra.has(v)){extra.set(v,mesh.rest.length);mesh.rest.push(mesh.rest[v]);mesh.position.push(...mesh.position.slice(3*v,3*v+3));mesh.normal.push(...mesh.normal.slice(3*v,3*v+3));uv.push(uv[2*v]+1,uv[2*v+1]);local.push(local[v])}
   mesh.index[i+k]=extra.get(v)
  })
 }
}
// A body laid out around its length axis, painted by a function of the place.
// `axis` gives the middle at a place along the length, and `along` how far a point lies along the picture.
export function paintAround(mesh,{size,axis:[x0,yAt],along=p=>p[2],paint,height=null}){
 const local=mesh.rest,uv=[],middle=typeof yAt==='function'?yAt:()=>yAt,low=local.reduce((m,p)=>Math.min(m,along(p)),Infinity)-1,high=local.reduce((m,p)=>Math.max(m,along(p)),-Infinity)+1
 // The seam runs along the belly.
 for(const p of local)uv.push(.5+Math.atan2(p[0]-x0,p[1]-middle(p))/(2*Math.PI),(along(p)-low)/(high-low))
 const same=mesh.rest;closeSeam(mesh,uv,{push(){}})
 const tools={noise,ease,linear}
 return {uv,picture:()=>fillPicture(mesh,same,uv,size,paint(local[0],tools),p=>paint(p,tools)),...(height?{relief:()=>fillRelief(mesh,same,uv,size,p=>height(p,tools))}:{})}
}
const eyes=new Map()
// The eye of an animal: the iris fills most of what is seen, the pupil is large and round, or a slit.
function animalEye(iris,size,{dark,slit,flat,white}){
 const rgb=Buffer.alloc(size*size*3),tint=linear(iris),R=.78-white
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  const px=(x+.5)/size*2-1,py=(y+.5)/size*2-1,r=Math.hypot(px,py),a=Math.atan2(py,px)/(2*Math.PI)+.5,t=r/R,fiber=.6+.7*noise(a,t*.4,90,3)*(.6+.4*noise(a,t,31,6)),lid=1-.45*ease(.1,.75,-py)
  let c=white?[.6*lid,.55*lid,.5*lid]:[.03,.022,.018];const inside=ease(R+.03,R-.03,r),disc=tint.map(q=>q*fiber*(1-.9*ease(.72,.98,t))*(1+.5*ease(.75,.45,t))*lid*(dark?.7:.8)),pupil=slit||flat?ease(1.05,.8,Math.hypot((slit?px:py)/(R*.17),(slit?py:px)/(R*.72))):ease(.56,.5,t)
  c=c.map((q,k)=>q+((disc[k]*(1-pupil)+.003*pupil)-q)*inside);for(let k=0;k<3;k++)rgb[3*(y*size+x)+k]=encode(clamp(c[k]))
 }
 return {width:size,height:size,rgb}
}
export function paintEye(iris,size=512,animal){
 const key=iris+size+JSON.stringify(animal||0);if(animal){if(!eyes.has(key))eyes.set(key,animalEye(iris,size,animal));return eyes.get(key)}
 if(eyes.has(key))return eyes.get(key)
 const rgb=Buffer.alloc(size*size*3),pure=linear(iris),gray=(pure[0]+pure[1]+pure[2])/3,tint=pure.map(x=>x*.72+gray*.28),R=.43
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  const px=(x+.5)/size*2-1,py=(y+.5)/size*2-1,r=Math.hypot(px,py),a=Math.atan2(py,px)/(2*Math.PI)+.5,vein=clamp((r-.55)*1.6)*Math.max(0,noise(a,r,46,5)-.62)*1.5
  const lid=1-.42*ease(.12,.62,-py);let c=[.74-.12*r-vein*.2,.69-.18*r-vein*1.1,.65-.18*r-vein*1.1].map(q=>q*lid)
  const inside=ease(R+.02,R-.02,r)
  if(inside>0){
   const t=r/R,fiber=.55+.75*noise(a,t*.4,90,3)*(.6+.4*noise(a,t,31,6)),ring=1-.88*ease(.74,.98,t),inner=1+.55*ease(.68,.46,t),disc=tint.map(x=>x*fiber*ring*inner*.5*lid)
   const pupil=ease(.47,.43,t);c=c.map((x,k)=>x+((disc[k]*(1-pupil)+.004*pupil)-x)*inside)
  }
  for(let k=0;k<3;k++)rgb[3*(y*size+x)+k]=encode(c[k])
 }
 const picture={width:size,height:size,rgb};eyes.set(key,picture);return picture
}

// Shades of one hair color: across the picture from strand to strand, and lighter toward the tips.
const shades=new Map()
export function hairPicture(color,size=64){
 if(shades.has(color))return shades.get(color)
 const base=linear(color),rgb=Buffer.alloc(size*size*3)
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){const own=noise(x/size,.37,size/2,3),t=y/size,k=.8+.9*own+.35*t;for(let c=0;c<3;c++)rgb[3*(y*size+x)+c]=encode(base[c]*k+(c===0?.02:c===1?.009:.003)*(.4+t))}
 const picture={width:size,height:size,rgb};shades.set(color,picture);return picture
}
