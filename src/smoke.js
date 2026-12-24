// Smoke, fire and clouds as grids of density and heat. Lengths are in metres, and arrays run along x, then y, then z.
import {noise} from './pixels.js'
const clamp=(x,a=0,b=1)=>x<a?a:x>b?b:x,ease=(a,b,x)=>{const t=clamp((x-a)/(b-a));return t*t*(3-2*t)}

// Moving air on a grid, after Stam's stable fluids (1999) with the vorticity confinement of Fedkiw and others (2001).
// Only the part of the box that smoke has reached is computed. The air around it moves with the wind.
export function makeSmoke({size:[nx,ny,nz],lo,cell,sources,wind=[0,0,0],swirl=.5,solid=null,closedFloor=false,cooling=.55,fade=.12,lift=1}){
 const total=nx*ny*nz,sy=nx,sz=nx*ny,make=()=>new Float32Array(total),u=make().fill(wind[0]),v=make(),w=make().fill(wind[2]),density=make(),heat=make(),p=make(),div=make(),a=make(),b=make(),c=make(),spare=[make(),make(),make(),make(),make()],shut=new Uint8Array(total),beside=new Uint8Array(total)
 const id=(i,j,k)=>k*sz+j*sy+i,at=(i,j,k)=>[lo[0]+(i+.5)*cell,lo[1]+(j+.5)*cell,lo[2]+(k+.5)*cell],pad=7
 if(solid)for(let k=0;k<nz;k++)for(let j=0;j<ny;j++)for(let i=0;i<nx;i++)if(solid(...at(i,j,k))){const o=id(i,j,k);shut[o]=1;u[o]=w[o]=0;for(const q of [o,o-1,o+1,o-sy,o+sy,o-sz,o+sz])if(q>=0&&q<total)beside[q]=1}
 // The cells in use, from i0 to i1 and so on. They grow with the smoke.
 let i0=nx,j0=ny,k0=nz,i1=-1,j1=-1,k1=-1
 const cover=(a0,b0,c0,a1,b1,c1)=>{i0=Math.min(i0,Math.max(0,a0));j0=Math.min(j0,Math.max(0,b0));k0=Math.min(k0,Math.max(0,c0));i1=Math.max(i1,Math.min(nx-1,a1));j1=Math.max(j1,Math.min(ny-1,b1));k1=Math.max(k1,Math.min(nz-1,c1))}
 for(const {at:q,radius} of sources){const reach=Math.ceil(radius/cell)+pad,m=q.map((x,n)=>Math.floor((x-lo[n])/cell));cover(m[0]-reach,m[1]-reach,m[2]-reach,m[0]+reach,m[1]+reach,m[2]+reach)}
 function grow(){
  // Look at the shell of the region. Where smoke comes near, the region moves outward.
  let a0=nx,b0=ny,c0=nz,a1=-1,b1=-1,c1=-1
  for(let k=k0;k<=k1;k++)for(let j=j0;j<=j1;j++)for(let i=i0,o=id(i0,j,k);i<=i1;i++,o++)if(density[o]>1e-3||heat[o]>1e-3){if(i<a0)a0=i;if(i>a1)a1=i;if(j<b0)b0=j;if(j>b1)b1=j;if(k<c0)c0=k;if(k>c1)c1=k}
  if(a1>=0)cover(a0-pad,b0-pad,c0-pad,a1+pad,b1+pad,c1+pad)
 }
 // Blend the eight values around a place. `o` is the lowest corner and d, e, g the way toward the next ones.
 const blend=(f,o,d,e,g)=>{
  const l00=f[o]+(f[o+1]-f[o])*d,l10=f[o+sy]+(f[o+sy+1]-f[o+sy])*d,l01=f[o+sz]+(f[o+sz+1]-f[o+sz])*d,l11=f[o+sz+sy]+(f[o+sz+sy+1]-f[o+sz+sy])*d,m=l00+(l10-l00)*e
  return m+(l01+(l11-l01)*e-m)*g
 }
 const mx1=nx-1.001,my1=ny-1.001,mz1=nz-1.001
 let time=0
 function step(dt){
  time+=dt
  const s=dt/cell
  // --- Sources, rising heat and wind
  for(const {at:[px,py,pz],radius,power=1,flicker=.35,wisps=false}of sources){
   const reach=Math.ceil(radius/cell)+1,ci=Math.floor((px-lo[0])/cell),cj=Math.floor((py-lo[1])/cell),ck=Math.floor((pz-lo[2])/cell)
   for(let k=Math.max(0,ck-reach);k<=Math.min(nz-1,ck+reach);k++)for(let j=Math.max(0,cj-reach);j<=Math.min(ny-1,cj+reach);j++)for(let i=Math.max(0,ci-reach);i<=Math.min(nx-1,ci+reach);i++){
    const [x,y,z]=at(i,j,k),d=Math.hypot(x-px,(y-py)*1.6,z-pz)/radius;if(d>=1)continue
    const o=id(i,j,k);if(shut[o])continue
    const lump=wisps?ease(.42,.72,noise((x-px)/radius*.2+.5+time*.13,(z-pz)/radius*.2+.5-time*.09,11,11)*.65+.35*noise((x-px)/radius*.2+.5,(z-pz)/radius*.2+.5+time*.4,23,23)):1-flicker+2*flicker*noise((x-px)/radius*.23+.5+time*.31,(z-pz)/radius*.23+.5+time*.17,7,7),strong=ease(1,.35,d)*lump*power
    density[o]=Math.max(density[o],Math.min(1.2,strong));heat[o]=Math.max(heat[o],Math.min(1.3,strong))
   }
  }
  grow()
  const soft=(1-Math.exp(-dt*.9))*.6,windy=wind[0]||wind[2]
  for(let k=k0;k<=k1;k++)for(let j=j0;j<=j1;j++)for(let i=i0,o=id(i0,j,k);i<=i1;i++,o++){v[o]+=dt*lift*heat[o];if(windy){u[o]+=(wind[0]-u[o])*soft;w[o]+=(wind[2]-w[o])*soft}}
  // --- Swirls that the coarse grid would lose are given back.
  if(swirl>0){
   for(let k=Math.max(1,k0);k<=Math.min(nz-2,k1);k++)for(let j=Math.max(1,j0);j<=Math.min(ny-2,j1);j++)for(let i=Math.max(1,i0),o=id(i,j,k);i<=Math.min(nx-2,i1);i++,o++){a[o]=(w[o+sy]-w[o-sy]-v[o+sz]+v[o-sz])*.5;b[o]=(u[o+sz]-u[o-sz]-w[o+1]+w[o-1])*.5;c[o]=(v[o+1]-v[o-1]-u[o+sy]+u[o-sy])*.5;div[o]=Math.sqrt(a[o]*a[o]+b[o]*b[o]+c[o]*c[o])}
   const force=swirl*dt*16.2
   for(let k=Math.max(2,k0+1);k<=Math.min(nz-3,k1-1);k++)for(let j=Math.max(2,j0+1);j<=Math.min(ny-3,j1-1);j++)for(let i=Math.max(2,i0+1),o=id(i,j,k);i<=Math.min(nx-3,i1-1);i++,o++){if(density[o]<.002&&heat[o]<.002)continue;const x=div[o+1]-div[o-1],y=div[o+sy]-div[o-sy],z=div[o+sz]-div[o-sz],n=1/(Math.sqrt(x*x+y*y+z*z)+1e-9);u[o]+=force*(y*c[o]-z*b[o])*n;v[o]+=force*(z*a[o]-x*c[o])*n;w[o]+=force*(x*b[o]-y*a[o])*n}
  }
  // --- Pressure keeps the air from piling up. The region is open, except where the ground closes it.
  const ground=closedFloor&&j0===0
  for(let k=k0;k<=k1;k++)for(let j=j0;j<=j1;j++)for(let i=i0,o=id(i0,j,k);i<=i1;i++,o++){
   if(shut[o]){div[o]=0;p[o]=0;continue}
   const x1=i<i1?shut[o+1]?0:u[o+1]:u[o],x0=i>i0?shut[o-1]?0:u[o-1]:u[o],y1=j<j1?shut[o+sy]?0:v[o+sy]:v[o],y0=j>j0?shut[o-sy]?0:v[o-sy]:ground?0:v[o],z1=k<k1?shut[o+sz]?0:w[o+sz]:w[o],z0=k>k0?shut[o-sz]?0:w[o-sz]:w[o]
   div[o]=.5*(x1-x0+y1-y0+z1-z0)
  }
  // The last pressure is a good first guess, so a few rounds are enough.
  for(let round=0;round<12;round++)for(let color=0;color<2;color++)for(let k=k0;k<=k1;k++)for(let j=j0;j<=j1;j++){
   // Away from edges and solids the six neighbors simply add up.
   const inner=k>k0&&k<k1&&j>j0&&j<j1
   for(let i=i0+(i0+j+k+color)%2,o=id(i,j,k);i<=i1;i+=2,o+=2){
    if(inner&&i>i0&&i<i1&&!beside[o]){p[o]+=1.7*((p[o-1]+p[o+1]+p[o-sy]+p[o+sy]+p[o-sz]+p[o+sz]-div[o])/6-p[o]);continue}
    if(shut[o])continue
    let sum=0,n=6
    if(i>i0){if(shut[o-1])n--;else sum+=p[o-1]}if(i<i1){if(shut[o+1])n--;else sum+=p[o+1]}
    if(j>j0){if(shut[o-sy])n--;else sum+=p[o-sy]}else if(ground)n--
    if(j<j1){if(shut[o+sy])n--;else sum+=p[o+sy]}if(k>k0){if(shut[o-sz])n--;else sum+=p[o-sz]}if(k<k1){if(shut[o+sz])n--;else sum+=p[o+sz]}
    if(n)p[o]+=1.7*((sum-div[o])/n-p[o])
   }
  }
  for(let k=k0;k<=k1;k++)for(let j=j0;j<=j1;j++)for(let i=i0,o=id(i0,j,k);i<=i1;i++,o++){
   if(shut[o]){u[o]=v[o]=w[o]=0;continue}
   const q=p[o],x1=i<i1?shut[o+1]?q:p[o+1]:0,x0=i>i0?shut[o-1]?q:p[o-1]:0,y1=j<j1?shut[o+sy]?q:p[o+sy]:0,y0=j>j0?shut[o-sy]?q:p[o-sy]:ground?q:0,z1=k<k1?shut[o+sz]?q:p[o+sz]:0,z0=k>k0?shut[o-sz]?q:p[o-sz]:0
   u[o]-=.5*(x1-x0);v[o]-=.5*(y1-y0);w[o]-=.5*(z1-z0)
   if(ground&&j===0&&v[o]<0)v[o]=0
  }
  // --- The air carries everything along. A step back and forth keeps edges sharp.
  const cool=Math.exp(-dt/cooling),thin=Math.exp(-dt*fade),[su,sv,sw,sd,sh]=spare
  for(let k=k0;k<=k1;k++)for(let j=j0;j<=j1;j++)for(let i=i0,o=id(i0,j,k);i<=i1;i++,o++){
   if(shut[o]){su[o]=sv[o]=sw[o]=sd[o]=sh[o]=0;continue}
   let x=i-s*.5*u[o],y=j-s*.5*v[o],z=k-s*.5*w[o];if(x<0)x=0;else if(x>mx1)x=mx1;if(y<0)y=0;else if(y>my1)y=my1;if(z<0)z=0;else if(z>mz1)z=mz1
   let ci=x|0,cj=y|0,ck=z|0,q=ck*sz+cj*sy+ci,d=x-ci,e=y-cj,g=z-ck
   x=i-s*blend(u,q,d,e,g);y=j-s*blend(v,q,d,e,g);z=k-s*blend(w,q,d,e,g)
   const gone=x<-.5||y<-.5||z<-.5||x>nx-.5||y>ny-.5||z>nz-.5
   if(x<0)x=0;else if(x>mx1)x=mx1;if(y<0)y=0;else if(y>my1)y=my1;if(z<0)z=0;else if(z>mz1)z=mz1
   ci=x|0;cj=y|0;ck=z|0;q=ck*sz+cj*sy+ci;d=x-ci;e=y-cj;g=z-ck
   su[o]=blend(u,q,d,e,g);sv[o]=blend(v,q,d,e,g);sw[o]=blend(w,q,d,e,g);sd[o]=gone?0:blend(density,q,d,e,g);sh[o]=gone?0:blend(heat,q,d,e,g)
  }
  for(let f=0;f<2;f++){
   const now=f?sh:sd,old=f?heat:density,next=f?b:a,rate=f?cool:thin
   for(let k=k0;k<=k1;k++)for(let j=j0;j<=j1;j++)for(let i=i0,o=id(i0,j,k);i<=i1;i++,o++){
    if(now[o]<1e-5&&old[o]<1e-5){next[o]=now[o];continue}
    let x=i+s*u[o],y=j+s*v[o],z=k+s*w[o];if(x<0)x=0;else if(x>mx1)x=mx1;if(y<0)y=0;else if(y>my1)y=my1;if(z<0)z=0;else if(z>mz1)z=mz1
    let ci=x|0,cj=y|0,ck=z|0;const back=blend(now,ck*sz+cj*sy+ci,x-ci,y-cj,z-ck),value=now[o]+.5*(old[o]-back)
    // Never leave the range of the values that arrived here.
    x=i-s*u[o];y=j-s*v[o];z=k-s*w[o];if(x<0)x=0;else if(x>mx1)x=mx1;if(y<0)y=0;else if(y>my1)y=my1;if(z<0)z=0;else if(z>mz1)z=mz1
    const t=(z|0)*sz+(y|0)*sy+(x|0);let least=Infinity,most=-Infinity
    for(let n=0;n<8;n++){const r=old[t+(n&1)+(n&2?sy:0)+(n&4?sz:0)];if(r<least)least=r;if(r>most)most=r}
    next[o]=value<least?least:value>most?most:value
   }
   for(let k=k0;k<=k1;k++)for(let j=j0;j<=j1;j++)for(let i=i0,o=id(i0,j,k);i<=i1;i++,o++)old[o]=shut[o]?0:next[o]*rate
  }
  const calm=Math.exp(-dt*.25)
  for(let k=k0;k<=k1;k++)for(let j=j0;j<=j1;j++)for(let i=i0,o=id(i0,j,k);i<=i1;i++,o++){u[o]=wind[0]+(su[o]-wind[0])*calm;v[o]=sv[o]*calm;w[o]=wind[2]+(sw[o]-wind[2])*calm}
 }
 // The smoke thins out near the sides, so that the box itself is never seen.
 const picture=({rises=0}={})=>{const out={density:make(),heat:make()},near=(q,n)=>ease(0,3.5,Math.min(q,n-1-q));for(let k=0;k<nz;k++)for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){const o=id(i,j,k),t=near(i,nx)*near(k,nz)*ease(0,5,ny-1-j)*(rises?Math.max(0,1-(j+.5)/ny)**rises:1);out.density[o]=density[o]*t;out.heat[o]=heat[o]*t}return out}
 // Go on from the state of a coarser grid of the same box.
 function load(from){
  const [fx,fy,fz]=from.size,k=from.cell/cell,read=(f,x,y,z)=>{x=clamp(x,0,fx-1.001);y=clamp(y,0,fy-1.001);z=clamp(z,0,fz-1.001);const i=x|0,j=y|0,l=z|0,d=x-i,e=y-j,g=z-l,o=l*fx*fy+j*fx+i,m=(a,b,t)=>a+(b-a)*t;return m(m(m(f[o],f[o+1],d),m(f[o+fx],f[o+fx+1],d),e),m(m(f[o+fx*fy],f[o+fx*fy+1],d),m(f[o+fx*fy+fx],f[o+fx*fy+fx+1],d),e),g)}
  time=from.time;const [a0,b0,c0,a1,b1,c1]=from.used;cover(Math.floor(a0*k),Math.floor(b0*k),Math.floor(c0*k),Math.ceil((a1+1)*k),Math.ceil((b1+1)*k),Math.ceil((c1+1)*k))
  for(let z=k0;z<=k1;z++)for(let y=j0;y<=j1;y++)for(let x=i0,o=id(i0,y,z);x<=i1;x++,o++){if(shut[o])continue;const p=(x+.5)/k-.5,q=(y+.5)/k-.5,r=(z+.5)/k-.5;[u,v,w,density,heat].forEach((f,n)=>{f[o]=read(from.fields[n],p,q,r)})}
 }
 return {step,picture,load,cell,size:[nx,ny,nz],fields:[u,v,w,density,heat],get time(){return time},run(time,dt){for(let left=time;left>1e-9;left-=dt)step(Math.min(dt,left))},get used(){return [i0,j0,k0,i1,j1,k1]}}
}

// A cloud from layers of noise in a soft ellipsoid with a flat base.
export function makeCloud({size:[nx,ny,nz],seed=1}){
 const h=(p,q,r,own)=>{let m=Math.imul(p,374761393)^Math.imul(q,668265263)^Math.imul(r,1440662683)^own;m=Math.imul(m^m>>>13,1274126177);return ((m^m>>>16)>>>0)/4294967296}
 const density=new Float32Array(nx*ny*nz),value=(x,y,z,n)=>{
  const i=Math.floor(x),j=Math.floor(y),k=Math.floor(z),e=x-i,f=y-j,g=z-k,a=e*e*(3-2*e),b=f*f*(3-2*f),c=g*g*(3-2*g),own=Math.imul(n+seed*17,1274126177)
  const l=(p,q,t)=>p+(q-p)*t
  return l(l(l(h(i,j,k,own),h(i+1,j,k,own),a),l(h(i,j+1,k,own),h(i+1,j+1,k,own),a),b),l(l(h(i,j,k+1,own),h(i+1,j,k+1,own),a),l(h(i,j+1,k+1,own),h(i+1,j+1,k+1,own),a),b),c)
 },most=Math.max(nx,ny,nz)
 for(let k=0,o=0;k<nz;k++)for(let j=0;j<ny;j++)for(let i=0;i<nx;i++,o++){
  const x=(i+.5)/nx*2-1,y=(j+.5)/ny*2-1,z=(k+.5)/nz*2-1,base=y<-.35?(y+.35)*2.6:(y+.35)*.75,far=Math.sqrt(x*x+base*base+z*z);if(far>1.02||y<=-.62)continue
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
