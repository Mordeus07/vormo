import {noise} from '../pixels.js'
import {scalpShare} from './hair.js'

const colors=new Map(),linear=hex=>{if(!colors.has(hex))colors.set(hex,[1,3,5].map(i=>(parseInt(hex.slice(i,i+2),16)/255)**2.2));return colors.get(hex)},clamp=(x,a=0,b=1)=>x<a?a:x>b?b:x,ease=(a,b,x)=>{const t=clamp((x-a)/(b-a));return t*t*(3-2*t)}
const encode=c=>Math.round(255*clamp(c)**(1/2.2))
// Lay the head out around a vertical axis, with the seam at the back, and paint every pixel from its place on the face.
export function paintHead(mesh,{unplace,skin,lips,brows,beard,scalp=0,female,age,size,distanceToLips}){
 const local=mesh.rest.map(unplace),low=-21,high=12.6,uv=[],axis=-1
 for(const [x,y,z] of local)uv.push(.5+Math.atan2(x,z-axis)/(2*Math.PI),1-(y-low)/(high-low))
 closeSeam(mesh,uv,local)
 const base=linear(skin),lip=lips?linear(lips):[base[0]*.72,base[1]*.42,base[2]*.42],brow=linear(brows),old=clamp((age-35)/45)
 const near=(p,c,r)=>Math.exp(-(((Math.abs(p[0])-c[0])/r[0])**2+((p[1]-c[1])/r[1])**2+((p[2]-c[2])/r[2])**2))
 const color=(p,u,v)=>{
  const c=base.slice(),blend=(to,share)=>{for(let k=0;k<3;k++)c[k]+=(to[k]-c[k])*share},front=ease(1,5,p[2]),x=Math.abs(p[0]),red=[base[0]*1.03,base[1]*.72,base[2]*.68]
  blend(red,.42*near(p,[3.7,-3.2,6.5],[2.1,1.7,3])+.45*near(p,[.4,-4,10],[1.2,1.1,1.6])+.4*near(p,[7.8,-1.3,-.8],[.9,2.8,1.8])+.18*near(p,[0,-10.2,8],[1.6,1.2,2]))
  blend([base[0]*.8,base[1]*.66,base[2]*.66],.3*near(p,[2.6,-1.35,7.9],[1.3,.55,1.6])+.25*near(p,[3.1,1.05,8],[1.6,.45,1.6]))
  const tone=.93+.1*noise(u,v,23,19)+.05*noise(u,v,90,80)-.02*noise(u,v,300,260);for(let k=0;k<3;k++)c[k]*=tone
  if(p[2]>5&&p[1]<-5.4&&p[1]>-9){const d=distanceToLips(...p);blend(lip,ease(.1,-.06,d)*(female>.5?.95:.7))}
  // Skin between the hairs takes on their color.
  if(scalp){const share=scalpShare(p,{female,age});if(share&&!(x>7.4&&p[1]<2.6))blend(brow,share*.86)}
  // Short shadow of a beard, and brows drawn as fine strokes along an arch.
  if(beard)blend([base[0]*.35,base[1]*.33,base[2]*.33],beard*.75*ease(-3.6,-6.2,p[1]+x*.25)*ease(-14.5,-11.8,p[1])*ease(-1,2.5,p[2])*(.55+.45*noise(u,v,420,380))*(1-ease(.35,-.05,p[1]<-5&&p[1]>-9.2&&p[2]>5?distanceToLips(...p):1)))
  const t=(x-1.35)/3.35
  if(front>0&&t>-.05&&t<1.08){
   const arch=1.72+.62*Math.sin(clamp(t)*2.05)-.42*clamp(t-.62)/.38,half=(female>.5?.2:.3)*(1-.65*ease(.45,1.05,t))*(1+old*.15),off=Math.abs(p[1]-arch)/half,stroke=.62+.38*noise(u*1+p[1]*.05,v,520,190)
   blend(brow,front*ease(1.15,.55,off)*ease(-.05,.06,t)*ease(1.08,.92,t)*stroke*.92)
  }
  return c
 }
 return {uv,picture:fillPicture(mesh,local,uv,size,base,color)}
}
// Paint every pixel that a triangle covers from its place on the figure.
function fillPicture(mesh,local,uv,size,base,color){
 const rgb=Buffer.alloc(size*size*3),done=new Uint8Array(size*size)
 const at=new Float32Array(3)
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
   const c3=color([at[0],at[1],at[2]],((x%size)+size)%size/size,y/size);for(let k=0;k<3;k++)rgb[3*o+k]=encode(c3[k]);done[o]=sure?2:1
  }
 }
 for(let o=0;o<size*size;o++)if(!done[o])for(let k=0;k<3;k++)rgb[3*o+k]=encode(base[k])
 return {width:size,height:size,rgb}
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
export function paintAround(mesh,{size,axis:[x0,y0],paint}){
 const local=mesh.rest,uv=[],low=local.reduce((m,p)=>Math.min(m,p[2]),Infinity)-1,high=local.reduce((m,p)=>Math.max(m,p[2]),-Infinity)+1
 // The seam runs along the belly.
 for(const [x,y,z] of local)uv.push(.5+Math.atan2(x-x0,y-y0)/(2*Math.PI),(z-low)/(high-low))
 const same=mesh.rest;closeSeam(mesh,uv,{push(){}})
 const tools={noise,ease,linear}
 return {uv,picture:fillPicture(mesh,same,uv,size,paint(local[0],tools),p=>paint(p,tools))}
}
const eyes=new Map()
export function paintEye(iris,size=512){
 const key=iris+size
 if(eyes.has(key))return eyes.get(key)
 const rgb=Buffer.alloc(size*size*3),tint=linear(iris),R=.43
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  const px=(x+.5)/size*2-1,py=(y+.5)/size*2-1,r=Math.hypot(px,py),a=Math.atan2(py,px)/(2*Math.PI)+.5,vein=clamp((r-.55)*1.6)*Math.max(0,noise(a,r,46,5)-.62)*1.5
  let c=[.86-.1*r-vein*.2,.83-.17*r-vein*1.1,.8-.17*r-vein*1.1]
  const inside=ease(R+.02,R-.02,r)
  if(inside>0){
   const t=r/R,fiber=.55+.75*noise(a,t*.4,90,3)*(.6+.4*noise(a,t,31,6)),ring=1-.75*ease(.8,1,t),inner=1+.7*ease(.62,.4,t),disc=tint.map(x=>x*fiber*ring*inner*1.25)
   const pupil=ease(.4,.36,t);c=c.map((x,k)=>x+((disc[k]*(1-pupil)+.004*pupil)-x)*inside)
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
