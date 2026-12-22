// Smoke, fire and clouds as grids of density and heat. Lengths are in metres, and arrays run along x, then y, then z.
import {noise} from './pixels.js'
const clamp=(x,a=0,b=1)=>x<a?a:x>b?b:x,ease=(a,b,x)=>{const t=clamp((x-a)/(b-a));return t*t*(3-2*t)}

// Moving air on a grid, after Stam's stable fluids (1999) with the vorticity confinement of Fedkiw and others (2001).
export function makeSmoke({size:[nx,ny,nz],lo,cell,sources,wind=[0,0,0],swirl=.5,solid=null,closedFloor=false,cooling=.55,fade=.12,lift=1}){
 const total=nx*ny*nz,sy=nx,sz=nx*ny,make=()=>new Float32Array(total),u=make(),v=make(),w=make(),density=make(),heat=make(),p=make(),div=make(),a=make(),b=make(),c=make(),spare=[make(),make(),make(),make(),make()],shut=new Uint8Array(total)
 const id=(i,j,k)=>k*sz+j*sy+i,at=(i,j,k)=>[lo[0]+(i+.5)*cell,lo[1]+(j+.5)*cell,lo[2]+(k+.5)*cell]
 if(solid)for(let k=0;k<nz;k++)for(let j=0;j<ny;j++)for(let i=0;i<nx;i++)if(solid(...at(i,j,k)))shut[id(i,j,k)]=1
 // Values live in the middle of the cells. Outside the box the air is still and clear.
 function look(f,x,y,z){
  if(x<0)x=0;else if(x>nx-1.001)x=nx-1.001;if(y<0)y=0;else if(y>ny-1.001)y=ny-1.001;if(z<0)z=0;else if(z>nz-1.001)z=nz-1.001
  const i=x|0,j=y|0,k=z|0,d=x-i,e=y-j,g=z-k,o=k*sz+j*sy+i,l00=f[o]+(f[o+1]-f[o])*d,l10=f[o+sy]+(f[o+sy+1]-f[o+sy])*d,l01=f[o+sz]+(f[o+sz+1]-f[o+sz])*d,l11=f[o+sz+sy]+(f[o+sz+sy+1]-f[o+sz+sy])*d,m=l00+(l10-l00)*e
  return m+(l01+(l11-l01)*e-m)*g
 }
 let time=0
 function step(dt){
  time+=dt
  const s=dt/cell
  // --- Sources, rising heat and wind
  for(const {at:[px,py,pz],radius,power=1,flicker=.35}of sources){
   const reach=Math.ceil(radius/cell)+1,ci=Math.floor((px-lo[0])/cell),cj=Math.floor((py-lo[1])/cell),ck=Math.floor((pz-lo[2])/cell)
   for(let k=Math.max(0,ck-reach);k<=Math.min(nz-1,ck+reach);k++)for(let j=Math.max(0,cj-reach);j<=Math.min(ny-1,cj+reach);j++)for(let i=Math.max(0,ci-reach);i<=Math.min(nx-1,ci+reach);i++){
    const [x,y,z]=at(i,j,k),d=Math.hypot(x-px,(y-py)*1.6,z-pz)/radius;if(d>=1)continue
    const o=id(i,j,k),lump=1-flicker+2*flicker*noise((x-px)/radius*.23+.5+time*.31,(z-pz)/radius*.23+.5+time*.17,7,7),grow=ease(1,.35,d)*lump*power
    density[o]=Math.max(density[o],Math.min(1.2,grow));heat[o]=Math.max(heat[o],Math.min(1.3,grow))
   }
  }
  const soft=1-Math.exp(-dt*.9)
  for(let o=0;o<total;o++){v[o]+=dt*lift*heat[o];if(wind[0]||wind[2]){const t=soft*.6;u[o]+=(wind[0]-u[o])*t;w[o]+=(wind[2]-w[o])*t}}
  // --- Swirls that the coarse grid would lose are given back.
  if(swirl>0){
   for(let k=1;k<nz-1;k++)for(let j=1;j<ny-1;j++)for(let i=1;i<nx-1;i++){const o=id(i,j,k);a[o]=(w[o+sy]-w[o-sy]-v[o+sz]+v[o-sz])*.5;b[o]=(u[o+sz]-u[o-sz]-w[o+1]+w[o-1])*.5;c[o]=(v[o+1]-v[o-1]-u[o+sy]+u[o-sy])*.5;div[o]=Math.sqrt(a[o]*a[o]+b[o]*b[o]+c[o]*c[o])}
   const force=swirl*dt/cell*.9*cell*18
   for(let k=2;k<nz-2;k++)for(let j=2;j<ny-2;j++)for(let i=2;i<nx-2;i++){const o=id(i,j,k);if(density[o]<.002&&heat[o]<.002)continue;const x=div[o+1]-div[o-1],y=div[o+sy]-div[o-sy],z=div[o+sz]-div[o-sz],n=1/(Math.sqrt(x*x+y*y+z*z)+1e-9);u[o]+=force*(y*c[o]-z*b[o])*n;v[o]+=force*(z*a[o]-x*c[o])*n;w[o]+=force*(x*b[o]-y*a[o])*n}
  }
  // --- Pressure keeps the air from piling up. The box is open, except where the ground closes it.
  for(let k=0;k<nz;k++)for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){
   const o=id(i,j,k);if(shut[o]){div[o]=0;p[o]=0;continue}
   const get=(f,on,q)=>on?shut[q]?0:f[q]:f[o]
   div[o]=.5*(get(u,i<nx-1,o+1)-get(u,i>0,o-1)+get(v,j<ny-1,o+sy)-(j>0?shut[o-sy]?0:v[o-sy]:closedFloor?0:v[o])+get(w,k<nz-1,o+sz)-get(w,k>0,o-sz))
  }
  for(let round=0;round<26;round++)for(let color=0;color<2;color++)for(let k=0;k<nz;k++)for(let j=0;j<ny;j++)for(let i=(j+k+color)%2;i<nx;i+=2){
   const o=id(i,j,k);if(shut[o])continue
   let sum=0,n=6
   if(i>0){if(shut[o-1])n--;else sum+=p[o-1]}if(i<nx-1){if(shut[o+1])n--;else sum+=p[o+1]}
   if(j>0){if(shut[o-sy])n--;else sum+=p[o-sy]}else if(closedFloor)n--
   if(j<ny-1){if(shut[o+sy])n--;else sum+=p[o+sy]}if(k>0){if(shut[o-sz])n--;else sum+=p[o-sz]}if(k<nz-1){if(shut[o+sz])n--;else sum+=p[o+sz]}
   if(n)p[o]+=1.7*((sum-div[o])/n-p[o])
  }
  for(let k=0;k<nz;k++)for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){
   const o=id(i,j,k);if(shut[o]){u[o]=v[o]=w[o]=0;continue}
   const get=(on,q)=>on?shut[q]?p[o]:p[q]:0
   u[o]-=.5*(get(i<nx-1,o+1)-get(i>0,o-1));v[o]-=.5*(get(j<ny-1,o+sy)-(j>0?shut[o-sy]?p[o]:p[o-sy]:closedFloor?p[o]:0));w[o]-=.5*(get(k<nz-1,o+sz)-get(k>0,o-sz))
   if(closedFloor&&j===0&&v[o]<0)v[o]=0
  }
  // --- The air carries everything along. A step back and forth keeps edges sharp.
  const fields=[u,v,w,density,heat],cool=Math.exp(-dt/cooling),thin=Math.exp(-dt*fade)
  for(let k=0;k<nz;k++)for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){
   const o=id(i,j,k);if(shut[o]){for(const f of spare)f[o]=0;continue}
   const mx=i-s*.5*u[o],my=j-s*.5*v[o],mz=k-s*.5*w[o],x=i-s*look(u,mx,my,mz),y=j-s*look(v,mx,my,mz),z=k-s*look(w,mx,my,mz)
   for(let f=0;f<3;f++)spare[f][o]=look(fields[f],x,y,z)
   const gone=x<-.5||y<-.5||z<-.5||x>nx-.5||y>ny-.5||z>nz-.5
   spare[3][o]=gone?0:look(density,x,y,z);spare[4][o]=gone?0:look(heat,x,y,z)
  }
  for(const f of [3,4]){
   const now=spare[f],old=fields[f],next=f===3?a:b
   for(let k=0;k<nz;k++)for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){
    const o=id(i,j,k);if(now[o]<1e-5&&old[o]<1e-5){next[o]=now[o];continue}
    const back=look(now,i+s*u[o],j+s*v[o],k+s*w[o]);let q=now[o]+.5*(old[o]-back)
    // Never leave the range of the values that arrived here.
    const x=clamp(i-s*u[o],0,nx-1.001),y=clamp(j-s*v[o],0,ny-1.001),z=clamp(k-s*w[o],0,nz-1.001),e=id(x|0,y|0,z|0);let least=Infinity,most=-Infinity;for(const t of [e,e+1,e+sy,e+sy+1,e+sz,e+sz+1,e+sz+sy,e+sz+sy+1]){if(old[t]<least)least=old[t];if(old[t]>most)most=old[t]}
    next[o]=q<least?least:q>most?most:q
   }
   const rate=f===3?thin:cool;for(let o=0;o<total;o++)old[o]=shut[o]?0:next[o]*rate
  }
  const calm=Math.exp(-dt*.25);for(let o=0;o<total;o++){u[o]=spare[0][o]*calm;v[o]=spare[1][o]*calm;w[o]=spare[2][o]*calm}
 }
 // The smoke thins out near the sides, so that the box itself is never seen.
 const picture=()=>{const out={density:make(),heat:make()},near=(q,n)=>ease(0,3.5,Math.min(q,n-1-q));for(let k=0;k<nz;k++)for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){const o=id(i,j,k),t=near(i,nx)*near(k,nz)*ease(0,5,ny-1-j);out.density[o]=density[o]*t;out.heat[o]=heat[o]*t}return out}
 return {step,picture,run(time,dt){for(let left=time;left>1e-9;left-=dt)step(Math.min(dt,left))}}
}

// A cloud from layers of noise in a soft ellipsoid with a flat base.
export function makeCloud({size:[nx,ny,nz],seed=1}){
 const density=new Float32Array(nx*ny*nz),grid=new Map(),value=(x,y,z,n)=>{
  const i=Math.floor(x),j=Math.floor(y),k=Math.floor(z),s=t=>t*t*(3-2*t),a=s(x-i),b=s(y-j),c=s(z-k),h=(p,q,r)=>{const key=((p&255)<<16|(q&255)<<8|r&255)+n*2**24;let t=grid.get(key);if(t===undefined){let m=Math.imul(p,374761393)^Math.imul(q,668265263)^Math.imul(r,1440662683)^Math.imul(n+seed*17,1274126177);m=Math.imul(m^m>>>13,1274126177);t=((m^m>>>16)>>>0)/4294967296;grid.set(key,t)}return t},l=(p,q,t)=>p+(q-p)*t
  return l(l(l(h(i,j,k),h(i+1,j,k),a),l(h(i,j+1,k),h(i+1,j+1,k),a),b),l(l(h(i,j,k+1),h(i+1,j,k+1),a),l(h(i,j+1,k+1),h(i+1,j+1,k+1),a),b),c)
 },most=Math.max(nx,ny,nz)
 for(let k=0,o=0;k<nz;k++)for(let j=0;j<ny;j++)for(let i=0;i<nx;i++,o++){
  const x=(i+.5)/nx*2-1,y=(j+.5)/ny*2-1,z=(k+.5)/nz*2-1,base=y<-.35?(y+.35)*2.6:(y+.35)*.75,far=Math.sqrt(x*x+base*base+z*z);if(far>1.02)continue
  let sum=0,size=1,scale=6/most,all=0
  // Billows: round heaps with sharp folds between them.
  for(let n=0;n<5;n++){sum+=size*(1-Math.abs(2*value(i*scale+n*7.3,j*scale*1.15+3.1,k*scale+n*2.7,n)-1));all+=size;size*=.55;scale*=2.05}
  density[o]=ease(.02,.3,sum/all*1.15-far**1.7*.92+.06)*ease(-.62,-.48,y)*ease(1.02,.9,far)
 }
 return {density,heat:null}
}
// The color of glowing gas at a heat from 0 to 1, as light per metre.
export const flame=t=>{const q=clamp(t,0,1.2);return [1.1*q**2.2,.42*q**3.2,.09*q**5]}

// Numbers from 0 to 1 as bytes. `peak` is the value of a full byte.
export function pack(values){let peak=0;for(const q of values)if(q>peak)peak=q;const out=Buffer.alloc(values.length);if(peak>0)for(let i=0;i<values.length;i++)out[i]=Math.round(255*values[i]/peak);return {peak,data:out.toString('base64')}}
export function unpack({peak,data}){const bytes=Buffer.from(data,'base64'),out=new Float32Array(bytes.length),k=peak/255;for(let i=0;i<out.length;i++)out[i]=bytes[i]*k;return out}
// Cut away the empty border of a grid.
export function crop({density,heat},[nx,ny,nz],lo,cell){
 const a=[nx,ny,nz],b=[-1,-1,-1];for(let k=0,o=0;k<nz;k++)for(let j=0;j<ny;j++)for(let i=0;i<nx;i++,o++)if(density[o]>.004||heat&&heat[o]>.02)[i,j,k].forEach((q,n)=>{if(q<a[n])a[n]=q;if(q>b[n])b[n]=q})
 if(b[0]<0)return null
 for(let n=0;n<3;n++){a[n]=Math.max(0,a[n]-1);b[n]=Math.min([nx,ny,nz][n]-1,b[n]+1)}
 const size=a.map((q,n)=>b[n]-q+1),cut=f=>{const out=new Float32Array(size[0]*size[1]*size[2]);for(let k=0,o=0;k<size[2];k++)for(let j=0;j<size[1];j++)for(let i=0;i<size[0];i++,o++)out[o]=f[((k+a[2])*ny+j+a[1])*nx+i+a[0]];return out}
 return {size,lo:lo.map((q,n)=>q+a[n]*cell),density:cut(density),heat:heat?cut(heat):null}
}
