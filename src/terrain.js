import {noise as grain} from './pixels.js'

const clamp=(x,a=0,b=1)=>x<a?a:x>b?b:x,ease=t=>{t=clamp(t);return t*t*(3-2*t)}
function hash(i,j,seed){
 let h=Math.imul(i^Math.imul(seed+11,0x9e3779b1),374761393)^Math.imul(j,668265263)
 h=Math.imul(h^h>>>13,1274126177)
 return ((h^h>>>16)>>>0)/4294967296
}
// Smooth noise between -1 and 1 with slopes that vanish at the grid points, so that hills have no creases.
function waves(x,z,seed){
 const i=Math.floor(x),j=Math.floor(z),fx=x-i,fz=z-j,u=fx*fx*fx*(fx*(fx*6-15)+10),v=fz*fz*fz*(fz*(fz*6-15)+10)
 const slope=(a,b)=>{const angle=2*Math.PI*hash(i+a,j+b,seed);return Math.cos(angle)*(fx-a)+Math.sin(angle)*(fz-b)}
 return 1.5*((slope(0,0)*(1-u)+slope(1,0)*u)*(1-v)+(slope(0,1)*(1-u)+slope(1,1)*u)*v)
}
export function rough(x,z,size,detail,seed){
 let sum=0,share=1,total=0
 for(let k=0;k<detail;k++){sum+=share*waves(x/size*2**k+k*17.3,z/size*2**k-k*9.1,seed+k);total+=share;share*=.5}
 return sum/total*1.6
}
// Distance from a point to a polyline, and how far along it the closest point lies.
const lengths=new WeakMap()
export function alongLine(line,x,z){
 if(!lengths.has(line))lengths.set(line,line.slice(1).map(([bx,bz],i)=>Math.hypot(bx-line[i][0],bz-line[i][1])))
 const steps=lengths.get(line)
 let best=Infinity,at=0,passed=0
 for(let i=1;i<line.length;i++){
  const a=line[i-1],b=line[i],l=steps[i-1],dx=b[0]-a[0],dz=b[1]-a[1],px=x-a[0],pz=z-a[1],t=l?clamp((px*dx+pz*dz)/(l*l)):0,ex=px-t*dx,ez=pz-t*dz,d=ex*ex+ez*ez
  if(d<best){best=d;at=passed+t*l}
  passed+=l
 }
 return {distance:Math.sqrt(best),at,length:passed}
}
// A field of heights over a rectangle around the origin. Rows run from back to front (-Z to +Z).
export function makeField([width,depth],cells){
 const nx=width>=depth?cells:Math.max(2,Math.round(cells*width/depth)),nz=depth>=width?cells:Math.max(2,Math.round(cells*depth/width))
 const field={width,depth,nx,nz,x0:-width/2,z0:-depth/2,heights:new Float64Array((nx+1)*(nz+1)),water:null}
 field.step=[width/nx,depth/nz]
 return field
}
// The same ground with fewer cells, for distant views.
export function thinField(field,every){
 const thin=makeField([field.width,field.depth],Math.max(8,Math.round(Math.max(field.nx,field.nz)/every)))
 each(thin,(_,x,z)=>heightAt(field,x,z))
 return thin
}
export function heightAt(field,x,z){
 const {nx,nz,x0,z0,step,heights}=field,u=clamp((x-x0)/step[0],0,nx),v=clamp((z-z0)/step[1],0,nz),i=Math.min(nx-1,Math.floor(u)),j=Math.min(nz-1,Math.floor(v)),fx=u-i,fz=v-j,o=j*(nx+1)+i
 const a=heights[o],b=heights[o+1],c=heights[o+nx+1],d=heights[o+nx+2]
 // Exactly the two triangles that the mesh has in this cell.
 return fx+fz<=1?a+(b-a)*fx+(c-a)*fz:d+(c-d)*(1-fx)+(b-d)*(1-fz)
}
export function slopeAt(field,x,z){
 const e=Math.max(...field.step),dx=(heightAt(field,x+e,z)-heightAt(field,x-e,z))/(2*e),dz=(heightAt(field,x,z+e)-heightAt(field,x,z-e))/(2*e)
 return {angle:Math.atan(Math.hypot(dx,dz))*180/Math.PI,normal:[-dx,1,-dz].map(v=>v/Math.hypot(dx,1,dz))}
}
const each=(field,run)=>{for(let j=0,o=0;j<=field.nz;j++)for(let i=0;i<=field.nx;i++,o++)field.heights[o]=run(field.heights[o],field.x0+i*field.step[0],field.z0+j*field.step[1],o)}
export const shapes={
 noise:(field,{height,size,detail,seed})=>each(field,(h,x,z)=>h+height*rough(x,z,size,detail,seed)),
 // Sharp crests like those of high mountains.
 ridges:(field,{height,size,detail,seed})=>each(field,(h,x,z)=>{
  let sum=0,share=.55,weight=1
  for(let k=0;k<detail;k++){const n=(1-Math.abs(waves(x/size*2**k+k*31.7,z/size*2**k+k*11.9,seed+k)))**2*weight;sum+=share*n;weight=clamp(n*1.6);share*=.5}
  return h+height*sum
 }),
 hill:(field,{at:[a,b],radius,height})=>each(field,(h,x,z)=>h+height*ease(1-Math.hypot(x-a,z-b)/radius)),
 ridge:(field,{line,width,height})=>each(field,(h,x,z)=>h+height*ease(1-alongLine(line,x,z).distance/width)),
 // Level ground for buildings, with a soft slope around it.
 flat:(field,{at:[a,b],size:[w,d],level,blend})=>{const wanted=level??heightAt(field,a,b);each(field,(h,x,z)=>{const away=Math.hypot(Math.max(0,Math.abs(x-a)-w/2),Math.max(0,Math.abs(z-b)-d/2));return h+(wanted-h)*ease(1-away/blend)})},
 // A riverbed that never runs uphill.
 river:(field,{line,width,depth})=>{
  const count=Math.max(8,line.length*8),levels=[],{length}=alongLine(line,...line[0])
  let low=Infinity
  for(let k=0;k<=count;k++){const [x,z]=pointOn(line,length*k/count);low=Math.min(low,heightAt(field,x,z));levels.push(low)}
  const level=at=>{const u=clamp(at/length)*count,i=Math.min(count-1,Math.floor(u));return levels[i]+(levels[i+1]-levels[i])*(u-i)}
  each(field,(h,x,z)=>{
   const {distance,at}=alongLine(line,x,z),bed=level(at)-depth
   if(distance<width/2)return Math.min(h,bed+depth*.75*(distance/width*2)**2)
   return h+(Math.min(h,level(at)-depth*.25)-h)*ease(1-(distance-width/2)/(width*1.5))
  })
 },
 // Ground for a road: the height changes along it, but not across it.
 path:(field,{line,width,blend})=>{
  const {length}=alongLine(line,...line[0]),count=Math.max(4,Math.ceil(length/Math.max(...field.step)/2)),levels=Array.from({length:count+1},(_,k)=>heightAt(field,...pointOn(line,length*k/count)))
  for(let pass=0;pass<Math.ceil(count/8);pass++)for(let k=1;k<count;k++)levels[k]=(levels[k-1]+2*levels[k]+levels[k+1])/4
  const level=at=>{const u=clamp(at/length)*count,i=Math.min(count-1,Math.floor(u));return levels[i]+(levels[i+1]-levels[i])*(u-i)}
  each(field,(h,x,z)=>{const {distance,at}=alongLine(line,x,z);return h+(level(at)-h)*ease(1-Math.max(0,distance-width/2)/blend)})
 },
 // Rain that carries soil downhill and drops it where the water slows down, after Beyer (2015).
 erode:(field,{drops,seed})=>{
  const {nx,nz,heights:h,step}=field,unit=(step[0]+step[1])/2,w=nx+1,brush=[];let whole=0
  for(let r=-2;r<=2;r++)for(let c=-2;c<=2;c++){const share=Math.max(0,2.5-Math.hypot(r,c));brush.push(share);whole+=share}
  for(let d=0;d<drops;d++){
   let x=hash(d,1,seed)*(nx-1),z=hash(d,2,seed)*(nz-1),dx=0,dz=0,speed=1,water=1,soil=0
   for(let life=0;life<48;life++){
    const i=Math.floor(x),j=Math.floor(z),fx=x-i,fz=z-j,o=j*w+i
    const gx=((h[o+1]-h[o])*(1-fz)+(h[o+w+1]-h[o+w])*fz)/unit,gz=((h[o+w]-h[o])*(1-fx)+(h[o+w+1]-h[o+1])*fx)/unit,here=(h[o]*(1-fx)+h[o+1]*fx)*(1-fz)+(h[o+w]*(1-fx)+h[o+w+1]*fx)*fz
    dx=dx*.1-gx*.9;dz=dz*.1-gz*.9
    const l=Math.hypot(dx,dz)
    if(l<1e-9)break
    dx/=l;dz/=l
    const nextX=x+dx,nextZ=z+dz
    if(nextX<0||nextZ<0||nextX>=nx-1||nextZ>=nz-1)break
    const a=Math.floor(nextX),b=Math.floor(nextZ),ux=nextX-a,uz=nextZ-b,q=b*w+a,there=(h[q]*(1-ux)+h[q+1]*ux)*(1-uz)+(h[q+w]*(1-ux)+h[q+w+1]*ux)*uz,drop=(there-here)/unit
    const room=Math.max(-drop,.01)*speed*water*4
    if(soil>room||drop>0){const fall=drop>0?Math.min(soil,drop):(soil-room)*.3;soil-=fall;const amount=fall*unit;h[o]+=amount*(1-fx)*(1-fz);h[o+1]+=amount*fx*(1-fz);h[o+w]+=amount*(1-fx)*fz;h[o+w+1]+=amount*fx*fz}
    else{
     const take=Math.min((room-soil)*.3,-drop);soil+=take
     // Take from a wider patch than one cell, otherwise deep needles appear. Water never digs below its next step.
     let total=whole
     if(j<2||i<2||j+2>nz||i+2>nx){total=0;for(let r=-2,q=0;r<=2;r++)for(let c=-2;c<=2;c++,q++)if(j+r>=0&&j+r<=nz&&i+c>=0&&i+c<=nx)total+=brush[q]}
     for(let r=-2,q=0;r<=2;r++){
      if(j+r<0||j+r>nz){q+=5;continue}
      for(let c=-2;c<=2;c++,q++){if(i+c<0||i+c>nx)continue;const k=o+r*w+c,now=h[k],low=now-take*unit*brush[q]/total,top=now<there?now:there;h[k]=top>low?top:low}
     }
    }
    speed=Math.min(3,Math.sqrt(Math.max(0,speed*speed-drop*4)));water*=.985;x=nextX;z=nextZ
   }
  }
 }
}
export function pointOn(line,at){
 for(let i=1;i<line.length;i++){
  const [ax,az]=line[i-1],[bx,bz]=line[i],l=Math.hypot(bx-ax,bz-az)
  if(at<=l||i===line.length-1){const t=l?Math.min(1,at/l):0;return [ax+(bx-ax)*t,az+(bz-az)*t]}
  at-=l
 }
}
// A smooth line through points on the ground.
export function smoothLine(points,closed=false){
 if(points.length<3)return points
 const n=points.length,out=[],p=i=>closed?points[(i+n)%n]:points[clamp(i,0,n-1)]
 for(let i=0;i<(closed?n:n-1);i++)for(let k=0;k<8;k++){
  const t=k/8,[a,b,c,d]=[p(i-1),p(i),p(i+1),p(i+2)]
  out.push([0,1].map(q=>.5*(2*b[q]+(c[q]-a[q])*t+(2*a[q]-5*b[q]+4*c[q]-d[q])*t*t+(3*b[q]-a[q]-3*c[q]+d[q])*t**3)))
 }
 out.push(closed?points[0]:points[n-1])
 return out
}
export function fieldMesh(field,base){
 const {nx,nz,x0,z0,step,heights}=field,w=nx+1,position=[],normal=[],uv=[],index=[]
 for(let j=0,o=0;j<=nz;j++)for(let i=0;i<=nx;i++,o++){
  const l=heights[o-(i>0?1:0)],r=heights[o+(i<nx?1:0)],b=heights[o-(j>0?w:0)],f=heights[o+(j<nz?w:0)]
  const dx=(r-l)/(step[0]*((i>0)+(i<nx))),dz=(f-b)/(step[1]*((j>0)+(j<nz))),n=1/Math.hypot(dx,1,dz)
  position.push(x0+i*step[0],heights[o],z0+j*step[1]);normal.push(-dx*n,n,-dz*n);uv.push(i/nx,j/nz)
 }
 for(let j=0;j<nz;j++)for(let i=0;i<nx;i++){const a=j*w+i;index.push(a,a+w,a+1,a+1,a+w,a+w+1)}
 if(base!==null){
  // Walls down to a flat underside make the ground a closed solid.
  const wall=(line,n)=>{
   const first=position.length/3
   line.forEach((o,k)=>{const p=position.slice(3*o,3*o+3);position.push(...p,p[0],base,p[2]);normal.push(...n,...n);uv.push(uv[2*o],uv[2*o+1],uv[2*o],uv[2*o+1])})
   for(let k=0;k<line.length-1;k++){const a=first+2*k;index.push(a,a+1,a+2,a+2,a+1,a+3)}
  }
  wall(Array.from({length:w},(_,i)=>nz*w+i),[0,0,1]);wall(Array.from({length:w},(_,i)=>w-1-i),[0,0,-1])
  wall(Array.from({length:nz+1},(_,j)=>j*w),[-1,0,0]);wall(Array.from({length:nz+1},(_,j)=>(nz-j)*w+nx),[1,0,0])
  // The underside keeps the border points of the walls, so that no gap opens.
  const border=[...Array.from({length:nx},(_,i)=>i),...Array.from({length:nz},(_,j)=>j*w+nx),...Array.from({length:nx},(_,i)=>nz*w+nx-i),...Array.from({length:nz},(_,j)=>(nz-j)*w)],first=position.length/3
  for(const o of border){position.push(position[3*o],base,position[3*o+2]);normal.push(0,-1,0);uv.push(0,0)}
  position.push(0,base,0);normal.push(0,-1,0);uv.push(.5,.5)
  const middle=position.length/3-1
  border.forEach((_,k)=>index.push(middle,first+k,first+(k+1)%border.length))
 }
 return {position,normal,uv,index}
}
// Paint the ground from above. Later covers lie over earlier ones, with ragged borders.
export function paintField(field,covers,size=field.nx*field.nz>40000?1536:1024){
 // Ridges are worn pale and gullies collect dark, wet soil. Both are read from how far the ground lies above its surroundings.
 const w=field.nx+1,high=field.nz+1,blur=(from,r)=>{const mid=new Float64Array(from.length),out=new Float64Array(from.length);for(let j=0;j<high;j++)for(let i=0;i<w;i++){let sum=0;for(let k=-r;k<=r;k++)sum+=from[j*w+clamp(i+k,0,w-1)];mid[j*w+i]=sum/(2*r+1)}for(let j=0;j<high;j++)for(let i=0;i<w;i++){let sum=0;for(let k=-r;k<=r;k++)sum+=mid[clamp(j+k,0,high-1)*w+i];out[j*w+i]=sum/(2*r+1)}return out},cell=(field.step[0]+field.step[1])/2
 const stand=[1,4].map(r=>{const mean=blur(field.heights,r);return {...field,heights:mean.map((m,o)=>(field.heights[o]-m)/(cell*(r===1?.32:.9)))}})
 const rgb=Buffer.alloc(size*size*3),fine=new Float32Array(size*size),linear=covers.map(({color})=>[1,3,5].map(i=>(parseInt(color.slice(i,i+2),16)/255)**2.2)),unit=Math.max(field.width,field.depth)
 for(let j=0;j<size;j++)for(let i=0;i<size;i++){
  const x=field.x0+(i+.5)/size*field.width,z=field.z0+(j+.5)/size*field.depth,h=heightAt(field,x,z),{angle}=slopeAt(field,x,z)
  const ragged=grain(i/size,j/size,37,37)*.6+grain(i/size,j/size,113,113)*.4-.5,color=[0,0,0]
  const lift=clamp(.5*heightAt(stand[0],x,z)+.5*heightAt(stand[1],x,z),-1,1),relief=1+.34*lift
  covers.forEach((cover,k)=>{
   let share=1
   if(cover.above!==undefined)share*=ease((h-cover.above+ragged*cover.blend*2)/cover.blend+.5)
   if(cover.below!==undefined)share*=ease((cover.below-h+ragged*cover.blend*2)/cover.blend+.5)
   if(cover.slope!==undefined)share*=ease((angle-cover.slope+ragged*14)/8+.5)
   if(cover.line)share*=ease((cover.width/2-alongLine(cover.line,x,z).distance)/Math.max(cover.width*.12,unit/size*1.5)+.5)
   // Growth is never one color: tufts, dry places and lush ones. Bare ground has stones and dust instead.
   const [red,green,blue]=linear[k],lush=clamp((green-Math.max(red,blue))/(green+1e-3)*3),tuft=grain(i/size,j/size,size*.37|0,size*.35|0)*.5+grain(i/size,j/size,size*.17|0,size*.19|0)*.5,wide=grain(i/size,j/size,17+k,19)*.5+grain(i/size,j/size,53,47+k)*.5,tone=(.66+.34*wide+.34*grain(i/size,j/size,211+k,197))*(1+(.5+.45*lush)*(tuft-.5)),dry=lush*clamp((wide-.52)*3.4)
   fine[j*size+i]+=(tuft*(.6+.6*lush)-fine[j*size+i])*share
   for(let c=0;c<3;c++)color[c]+=(linear[k][c]*tone*(1+dry*[.55,.12,-.1][c])-color[c])*share
  })
  for(let c=0;c<3;c++)rgb[3*(j*size+i)+c]=Math.round(255*clamp(color[c]*relief)**(1/2.2))
 }
 // The same tufts and stones as a relief, for light that falls on them from the side.
 const relief=Buffer.alloc(size*size*3),row=j=>clamp(j,0,size-1)*size;for(let j=0;j<size;j++)for(let i=0;i<size;i++){const a=(fine[row(j)+clamp(i-1,0,size-1)]-fine[row(j)+clamp(i+1,0,size-1)])*.9,b=(fine[row(j-1)+i]-fine[row(j+1)+i])*-.9,l=127.5/Math.hypot(a,b,1),o=3*(j*size+i);relief[o]=Math.round(127.5+a*l);relief[o+1]=Math.round(127.5+b*l);relief[o+2]=Math.round(127.5+l)}
 return {width:size,height:size,rgb,relief}
}
