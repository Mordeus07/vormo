// Liquids: how high a volume stands in a vessel, and how a poured or thrown liquid moves.
// Lengths are in metres.
import {geometryKernel,makeSolid} from './boolean.js'
import {makeCollider} from './cloth.js'
import {isosurface,volumeOf} from './isosurface.js'

const clamp=(x,a,b)=>x<a?a:x>b?b:x
export class FluidError extends Error{constructor(message,hint,details={}){super(message);this.hint=hint;this.details=details}}

// --- Still liquid in a vessel --------------------------------------------------------
// The space around the vessel is cut out of a box. A pool is a piece of it that touches the water line and no side of the box.
export function fillVessel(meshes,want){
 const kernel=geometryKernel(),made=[],keep=solid=>{made.push(solid);return solid}
 try{
  const parts=meshes.map(mesh=>keep(makeSolid(mesh))),vessel=parts.length>1?keep(kernel.Manifold.union(parts)):parts[0],{min:lo,max:hi}=vessel.boundingBox(),pad=Math.max(...hi.map((x,k)=>x-lo[k]))*.05
  const box=keep(keep(kernel.Manifold.cube([hi[0]-lo[0]+2*pad,hi[1]-lo[1]+2*pad,hi[2]-lo[2]+2*pad])).translate(lo.map(x=>x-pad))),space=keep(box.subtract(vessel)),height=hi[1]-lo[1],near=height*1e-5
  const pools=(level,within)=>{
   const below=keep(space.trimByPlane([0,-1,0],-level)),found=[]
   for(const piece of below.decompose()){
    keep(piece);const {min,max}=piece.boundingBox()
    if(min[0]<=lo[0]-pad*.5||max[0]>=hi[0]+pad*.5||min[2]<=lo[2]-pad*.5||max[2]>=hi[2]+pad*.5||min[1]<=lo[1]-pad*.5||max[1]<level-near)continue
    if(within&&[0,1,2].some(k=>min[k]<within.min[k]-near||max[k]>within.max[k]+near))continue
    found.push({piece,volume:piece.volume(),min,max})
   }
   return found
  }
  // The rim is the highest water line that still holds.
  let rim=null,best=null
  for(let k=1;k<=60&&rim===null;k++){const y=hi[1]-height*(k-.5)/60,list=pools(y);if(list.length){rim=y;best=list.reduce((a,b)=>b.volume>a.volume?b:a)}}
  if(rim===null)throw new FluidError('Nothing here can hold a liquid','The vessel must be open at the top and closed below, for example an outer body with subtract. A hole lets the liquid run out.')
  for(let a=rim,b=Math.min(hi[1],rim+height/60),i=0;i<22;i++){const m=(a+b)/2,list=pools(m,{min:best.min.map(x=>x-height),max:best.max.map(x=>x+height)}).filter(pool=>pool.volume>=best.volume*.999);if(list.length){a=rim=m;best=list.reduce((p,q)=>q.volume>p.volume?q:p)}else b=m}
  const capacity=best.volume,bottom=best.min[1],within={min:best.min,max:[best.max[0],rim,best.max[2]]},at=level=>pools(level,within),sum=list=>list.reduce((total,pool)=>total+pool.volume,0)
  let level
  if(want.level!==undefined){level=bottom+want.level;if(level>rim)throw new FluidError('The liquid would run over the rim','Use a level of at most '+Math.round((rim-bottom)*1e4)/10+'mm.',{rimM:rim-bottom})}
  else{
   const volume=want.volume??capacity*want.share
   if(volume>capacity*(1+1e-9))throw new FluidError('The vessel holds only '+Math.round(capacity*1e7)/10+'ml','Use a smaller volume or a larger vessel.',{capacityMl:capacity*1e6,wantedMl:volume*1e6})
   let a=bottom,b=rim;for(let i=0;i<40&&b-a>height*1e-9;i++){const m=(a+b)/2;if(sum(at(m))<volume)a=m;else b=m}
   level=b
  }
  const list=at(level);if(!list.length)throw new FluidError('The level is too low to measure','Use a larger volume.')
  return {mesh:poolMesh(list,level,height),volume:sum(list),capacity,level,depth:level-bottom,rim}
 }finally{for(let i=made.length-1;i>=0;i--)made[i].delete()}
}
// The walls of the liquid reach a hair into the vessel, so that no film of air stays between them. The surface stays flat.
function poolMesh(list,level,height,overlap=1e-4){
 const out={position:[],normal:[],uv:[],index:[]},near=height*1e-6+1e-9
 for(const {piece} of list){
  const {vertProperties:p,numProp:n,triVerts:t}=piece.getMesh(),same=new Map(),push=[],names=new Map(),id=i=>[p[i*n],p[i*n+1],p[i*n+2]].map(x=>Math.round(x*1e8)).join()
  const corner=i=>[p[i*n],p[i*n+1],p[i*n+2]],face=([a,b,c])=>{const [x,y,z]=[a,b,c].map(corner),u=y.map((q,k)=>q-x[k]),v=z.map((q,k)=>q-x[k]);return [u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]]}
  for(let i=0;i<t.length;i+=3){
   const tri=[t[i],t[i+1],t[i+2]],normal=face(tri),size=Math.hypot(...normal),top=normal[1]>0&&tri.every(v=>Math.abs(p[v*n+1]-level)<near)
   for(const v of tri){const key=id(v);if(!same.has(key)){same.set(key,push.length);push.push({sum:[0,0,0],rim:false})}const one=push[same.get(key)];if(top)one.rim=true;else if(size)for(let k=0;k<3;k++)one.sum[k]+=normal[k]}
  }
  for(let i=0;i<t.length;i+=3){
   const tri=[t[i],t[i+1],t[i+2]],normal=face(tri),size=Math.hypot(...normal)||1,flat=normal.map(x=>x/size),top=flat[1]>0&&tri.every(v=>Math.abs(p[v*n+1]-level)<near)
   for(const v of tri){
    const {sum,rim}=push[same.get(id(v))],away=rim?[sum[0],0,sum[2]]:sum,far=Math.hypot(...away)||1
    // Shading is smooth where faces meet at a small angle.
    const mean=Math.hypot(...sum)||1,own=top?[0,1,0]:(flat[0]*sum[0]+flat[1]*sum[1]+flat[2]*sum[2])/mean>.8?sum.map(x=>x/mean):flat,q=corner(v).map((x,k)=>x+away[k]/far*overlap),key=same.get(id(v))+(top?'t':':'+own.map(x=>Math.round(x*40)).join())
    if(!names.has(key)){names.set(key,out.position.length/3);out.position.push(...q);out.normal.push(...own);out.uv.push(0,0)}
    out.index.push(names.get(key))
   }
  }
 }
 return out
}

// --- A thin stream that keeps running ------------------------------------------------
// Falling liquid gets faster and therefore thinner. On the way it begins to neck, as Rayleigh and Plateau described,
// and where it lands it spreads into a small foot.
export function streamMesh({from,speed,width,bottom,around=16}){
 const g=9.81,drop=from[1]-bottom,time=(speed[1]+Math.sqrt(speed[1]**2+2*g*drop))/g,start=Math.hypot(...speed),at=t=>[from[0]+speed[0]*t,from[1]+speed[1]*t-g*t*t/2,from[2]+speed[2]*t],quick=t=>Math.hypot(speed[0],speed[1]-g*t,speed[2]),r0=width/2,wave=width*4.6
 let far=0;for(let i=0,a=at(0);i<200;i++){const b=at(time*(i+1)/200);far+=Math.hypot(b[0]-a[0],b[1]-a[1],b[2]-a[2]);a=b}
 const rings=Math.max(24,Math.min(400,Math.round(far/(width*.32)))),out={position:[],normal:[],uv:[],index:[]},rows=[]
 let run=0,last=at(0)
 for(let i=0;i<=rings;i++){
  // Rings are spaced by length and not by time.
  const t=time*Math.sqrt(i/rings)*(start<.05?1:1-.5*(1-Math.sqrt(i/rings))),p=at(t);run+=Math.hypot(p[0]-last[0],p[1]-last[1],p[2]-last[2]);last=p
  const share=run/far,left=Math.max(0,far-run),neck=Math.min(.16,.015+.15*share**2)*Math.sin(run/wave*2*Math.PI+.9*Math.sin(run/wave*1.3)),foot=.9*Math.exp(-left/(width*.55)),r=r0*Math.sqrt(Math.max(start,.12)/Math.max(quick(t),.12))*(1+neck+foot),sway=width*.12*share
  rows.push({c:[p[0]+sway*Math.sin(run/wave*2.1),p[1],p[2]+sway*Math.cos(run/wave*1.7)],r,d:[speed[0],speed[1]-g*t,speed[2]]})
 }
 const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],unit=a=>{const l=Math.hypot(...a)||1;return a.map(q=>q/l)}
 rows.forEach(({c,r,d},i)=>{const w=unit(d[0]||d[1]||d[2]?d:[0,-1,0]),u=unit(cross(w,Math.abs(w[2])<.9?[0,0,1]:[1,0,0])),v=cross(w,u);for(let k=0;k<=around;k++){const a=k%around/around*2*Math.PI,n=u.map((q,m)=>q*Math.cos(a)+v[m]*Math.sin(a));out.position.push(...c.map((q,m)=>q+n[m]*r));out.normal.push(...n);out.uv.push(k/around,i/rings)}})
 const n=around+1;for(let i=0;i<rings;i++)for(let k=0;k<around;k++){const a=i*n+k;out.index.push(a,a+1,a+n,a+1,a+n+1,a+n)}
 for(const [row,turn] of [[0,1],[rings,-1]]){const {c,d}=rows[row],w=unit(d[0]||d[1]||d[2]?d:[0,-1,0]).map(q=>-q*turn),middle=out.position.length/3;out.position.push(...c);out.normal.push(...w);out.uv.push(.5,.5);for(let k=0;k<around;k++){out.position.push(...out.position.slice(3*(row*n+k),3*(row*n+k)+3));out.normal.push(...w);out.uv.push(0,0)}for(let k=0;k<around;k++){const a=middle+1+k,b=middle+1+(k+1)%around;out.index.push(...(turn>0?[middle,b,a]:[middle,a,b]))}}
 return {mesh:out,flow:Math.PI*r0*r0*Math.max(start,.12),landingSpeed:quick(time),end:at(time),lastWidth:2*rows.at(-1).r}
}

// --- Moving liquid ------------------------------------------------------------------
// Points carry the liquid. In every step they pass their motion to a grid, where a pressure is found that keeps
// the liquid from being squeezed, and take it back. This is the affine particle-in-cell method of Jiang and others (2015).
export function makeLiquid({spacing,colliders=[],floor=null,thick=.05,bounds}){
 const most=60000,h=spacing*2,x=new Float64Array(3*most),v=new Float64Array(3*most),C=new Float64Array(9*most),lo=bounds.lo.map(q=>q-3*h)
 const [nx,ny,nz]=[0,1,2].map(k=>Math.ceil((bounds.hi[k]+3*h-lo[k])/h)),total=nx*ny*nz,stride=[1,nx,nx*ny],wall=spacing*.45
 if(total>5e6)throw new FluidError('The scene is too large for liquid of this detail','Use more liquid, fewer points, or move the source closer to the vessel.')
 const near=(px,py,pz)=>{let d=Infinity;for(const {sample,out} of colliders)if(sample(px,py,pz)&&out[0]<d)d=out[0];return floor!==null?Math.min(d,py-floor):d}
 // The open share of each face between two cells, from nine samples.
 const thirds=[-1/3,0,1/3],solid=(px,py,pz)=>near(px,py,pz)<0,open=[0,1,2].map(axis=>{
  const list=new Float32Array(total),[u,w]=[0,1,2].filter(k=>k!==axis)
  for(let k=0,o=0;k<nz;k++)for(let j=0;j<ny;j++)for(let i=0;i<nx;i++,o++){
   if(i<1||j<1||k<1)continue
   const p=[lo[0]+(i+(axis===0?0:.5))*h,lo[1]+(j+(axis===1?0:.5))*h,lo[2]+(k+(axis===2?0:.5))*h]
   // Far from solids one look is enough.
   if(near(...p)>h*1.3){list[o]=1;continue}
   let free=0
   for(const a of thirds)for(const b of thirds){
    const q=p.slice();q[u]+=a*h;q[w]+=b*h;if(!solid(...q))free++
   }
   list[o]=free/9
  }
  return list
 })
 // The share of each cell that is not solid.
 const room=new Float32Array(total).fill(1);for(let k=0,o=0;k<nz;k++)for(let j=0;j<ny;j++)for(let i=0;i<nx;i++,o++){const p=[lo[0]+(i+.5)*h,lo[1]+(j+.5)*h,lo[2]+(k+.5)*h];if(near(...p)>h)continue;let free=0;for(const a of thirds)for(const b of thirds)for(const c of thirds)if(!solid(p[0]+a*h,p[1]+b*h,p[2]+c*h))free++;room[o]=free/27}
 const shut=[0,1,2].map(()=>new Uint8Array(total)),middle=new Float64Array(3*total)
 const grid=[0,1,2].map(()=>new Float64Array(total)),weight=[0,1,2].map(()=>new Float64Array(total)),mark=new Int32Array(total).fill(-1),fill=new Uint16Array(total),pressure=new Float64Array(total)
 // Nothing falls or splashes faster than from twice the height of the scene.
 let fastest=2+Math.sqrt(2*9.81*2*(bounds.hi[1]-bounds.lo[1]))
 let count=0,lost=0,cells=new Int32Array(0),used=[]
 function add(px,py,pz,vx,vy,vz){if(count>=most)return false;const o=3*count;fastest=Math.max(fastest,1.5*Math.hypot(vx,vy,vz));x[o]=px;x[o+1]=py;x[o+2]=pz;v[o]=vx;v[o+1]=vy;v[o+2]=vz;C.fill(0,9*count,9*count+9);count++;return true}
 // The eight grid values around a point, for the faces across one axis.
 const at=new Int32Array(8),part=new Float64Array(8),off=new Float64Array(24)
 function around(axis,px,py,pz){
  const a=(px-lo[0])/h-(axis===0?0:.5),b=(py-lo[1])/h-(axis===1?0:.5),c=(pz-lo[2])/h-(axis===2?0:.5),i=Math.floor(a),j=Math.floor(b),k=Math.floor(c),fa=a-i,fb=b-j,fc=c-k,o=(k*ny+j)*nx+i
  for(let n=0;n<8;n++){const di=n&1,dj=n>>1&1,dk=n>>2;at[n]=o+di+dj*nx+dk*nx*ny;part[n]=(di?fa:1-fa)*(dj?fb:1-fb)*(dk?fc:1-fc);off[3*n]=(di-fa)*h;off[3*n+1]=(dj-fb)*h;off[3*n+2]=(dk-fc)*h}
  return [fa,fb,fc]
 }
 function step(dt){
  for(const o of used)for(let axis=0;axis<3;axis++){grid[axis][o]=0;weight[axis][o]=0;shut[axis][o]=0}
  for(const o of cells){mark[o]=-1;fill[o]=0;middle[3*o]=middle[3*o+1]=middle[3*o+2]=0}
  // --- Points to grid
  const touched=new Set(),list=[]
  for(let n=0;n<count;n++){
   const o=3*n,px=x[o],py=x[o+1],pz=x[o+2],cell=(Math.floor((pz-lo[2])/h)*ny+Math.floor((py-lo[1])/h))*nx+Math.floor((px-lo[0])/h)
   if(!fill[cell]++){mark[cell]=list.length;list.push(cell)}
   middle[3*cell]+=px;middle[3*cell+1]+=py;middle[3*cell+2]+=pz
   for(let axis=0;axis<3;axis++){
    around(axis,px,py,pz);const U=grid[axis],W=weight[axis],q=9*n+3*axis,own=v[o+axis],a=C[q],b=C[q+1],c=C[q+2]
    for(let m=0;m<8;m++){const g=at[m],w=part[m];U[g]+=w*(own+a*off[3*m]+b*off[3*m+1]+c*off[3*m+2]);W[g]+=w}
   }
  }
  cells=Int32Array.from(list)
  for(const o of cells)for(let dk=-2;dk<=2;dk++)for(let dj=-2;dj<=2;dj++)for(let di=-2;di<=2;di++)touched.add(o+di+dj*nx+dk*nx*ny)
  used=Int32Array.from(touched)
  for(let axis=0;axis<3;axis++){const U=grid[axis],W=weight[axis];for(const o of used)if(W[o]>1e-9){U[o]/=W[o];if(axis===1)U[o]-=9.81*dt}else W[o]=0}
  // Thick liquids share their motion with the neighbors.
  for(let round=0,rounds=Math.round(thick*12);round<rounds;round++)for(let axis=0;axis<3;axis++){const U=grid[axis],W=weight[axis],next=new Float64Array(used.length);used.forEach((o,i)=>{if(!W[o])return;let sum=0,n=0;for(const q of stride)for(const g of [o-q,o+q])if(W[g]){sum+=U[g];n++}next[i]=n?U[o]+.5*(sum/n-U[o]):U[o]});used.forEach((o,i)=>{if(W[o])U[o]=next[i]})}
  // A wall can be thinner than a cell. From the middle of the liquid in a cell, look whether a solid stands in the way.
  for(const o of cells){
   const m=[0,1,2].map(k=>middle[3*o+k]/fill[o]);if(near(...m)>h*1.2)continue
   for(let axis=0;axis<3;axis++)for(const side of [-1,1]){
    const g=side>0?o+stride[axis]:o;if(shut[axis][g]||!open[axis][g])continue
    for(let t=1;t<=6;t++){const q=m.slice();q[axis]+=side*t/6*h*.85;if(solid(...q)){shut[axis][g]=1;break}}
   }
  }
  // --- Pressure, by conjugate gradients on the cells that hold liquid
  const N=cells.length,b=new Float64Array(N),d=new Float64Array(N),p=new Float64Array(N),r=new Float64Array(N),z=new Float64Array(N),s=new Float64Array(N),q=new Float64Array(N),links=new Int32Array(6*N).fill(-1),share=new Float64Array(6*N)
  for(let i=0;i<N;i++){
   const o=cells[i];let div=0,sum=0,air=false
   for(let axis=0;axis<3;axis++){
    const e=stride[axis],back=shut[axis][o]?0:open[axis][o],front=shut[axis][o+e]?0:open[axis][o+e];div+=front*grid[axis][o+e]-back*grid[axis][o];sum+=back+front
    share[6*i+2*axis]=back;share[6*i+2*axis+1]=front;if(back){links[6*i+2*axis]=mark[o-e];if(mark[o-e]<0)air=true}if(front){links[6*i+2*axis+1]=mark[o+e];if(mark[o+e]<0)air=true}
   }
   // Crowded cells push their points apart slowly, and thin ones in the middle of the liquid close up, so that the volume stays.
   const crowd=fill[o]/(8*Math.max(.12,room[o]))-1;// A pocket without any air has no exact answer. The liquid gives in by a thousandth there.
   d[i]=sum*1.001+1e-4;b[i]=-div+(crowd>0?Math.min(crowd,1.5)*room[o]*h/.06:air?0:Math.max(crowd,-.6)*room[o]*h/.06);p[i]=pressure[o]*.9
  }
  const apply=(from,to)=>{for(let i=0;i<N;i++){let sum=d[i]*from[i];for(let k=6*i;k<6*i+6;k++)if(links[k]>=0)sum-=share[k]*from[links[k]];to[i]=sum}}
  apply(p,q);let rz=0,start=0;for(let i=0;i<N;i++){r[i]=b[i]-q[i];z[i]=r[i]/d[i];s[i]=z[i];rz+=r[i]*z[i];start+=b[i]*b[i]}
  for(let round=0;round<200&&rz>1e-7*(start+1e-9);round++){
   apply(s,q);let sq=0;for(let i=0;i<N;i++)sq+=s[i]*q[i];if(!(sq>0))break
   const alpha=rz/sq;let next=0;for(let i=0;i<N;i++){p[i]+=alpha*s[i];r[i]-=alpha*q[i];z[i]=r[i]/d[i];next+=r[i]*z[i]}
   const beta=next/rz;rz=next;for(let i=0;i<N;i++)s[i]=z[i]+beta*s[i]
  }
  pressure.fill(0);for(let i=0;i<N;i++)pressure[cells[i]]=p[i]
  for(let axis=0;axis<3;axis++){const e=stride[axis],U=grid[axis],W=weight[axis],B=open[axis];for(const o of used){if(!B[o]||shut[axis][o]){W[o]=0;continue}if(mark[o]>=0||mark[o-e]>=0){U[o]-=pressure[o]-pressure[o-e];W[o]=1}else W[o]=0}}
  // The motion continues a little into the air, for points at the surface.
  for(let round=0;round<2;round++)for(let axis=0;axis<3;axis++){const U=grid[axis],W=weight[axis],found=[];for(const o of used)if(!W[o]){let sum=0,n=0;for(const e of stride)for(const g of [o-e,o+e])if(W[g]>0){sum+=U[g];n++}if(n)found.push([o,sum/n])}for(const [o,value] of found){U[o]=value;W[o]=1}}
  // --- Grid to points, then move them around the solids
  for(let n=0;n<count;n++){
   const o=3*n,px=x[o],py=x[o+1],pz=x[o+2]
   for(let axis=0;axis<3;axis++){
    const [fa,fb,fc]=around(axis,px,py,pz),U=grid[axis],q=9*n+3*axis;let sum=0,a=0,b=0,c=0
    for(let m=0;m<8;m++){const u=U[at[m]],di=m&1,dj=m>>1&1,dk=m>>2;sum+=part[m]*u;a+=(di?1:-1)*(dj?fb:1-fb)*(dk?fc:1-fc)*u;b+=(dj?1:-1)*(di?fa:1-fa)*(dk?fc:1-fc)*u;c+=(dk?1:-1)*(di?fa:1-fa)*(dj?fb:1-fb)*u}
    v[o+axis]=sum;C[q]=a/h;C[q+1]=b/h;C[q+2]=c/h
   }
   let left=dt,quick=Math.hypot(v[o],v[o+1],v[o+2]);if(!(quick<fastest)){const cut=quick<1e9?fastest/quick:0;v[o]=v[o]*cut||0;v[o+1]=v[o+1]*cut||0;v[o+2]=v[o+2]*cut||0;C.fill(0,9*n,9*n+9);quick=cut?fastest:0}
   const turns=Math.max(1,Math.ceil(quick*dt/(spacing*.35)));left=dt/turns
   for(let t=0;t<turns;t++){
    for(let k=0;k<3;k++)x[o+k]+=v[o+k]*left
    for(const {sample,out} of colliders)if(sample(x[o],x[o+1],x[o+2])&&out[0]<wall){const deep=wall-out[0],into=Math.min(0,v[o]*out[1]+v[o+1]*out[2]+v[o+2]*out[3]);for(let k=0;k<3;k++){x[o+k]+=out[1+k]*deep;v[o+k]-=into*out[1+k]}}
    if(floor!==null&&x[o+1]<floor+wall){x[o+1]=floor+wall;if(v[o+1]<0)v[o+1]=0}
   }
  }
  for(let i=count-1;i>=0;i--){const o=3*i;if([0,1,2].some(k=>!(x[o+k]>bounds.lo[k]&&x[o+k]<bounds.hi[k]))){const l=--count;for(let k=0;k<3;k++){x[o+k]=x[3*l+k];v[o+k]=v[3*l+k]}for(let k=0;k<9;k++)C[9*i+k]=C[9*l+k];lost++}}
 }
 const quickest=()=>{let most=0;for(let o=0;o<3*count;o+=3)most=Math.max(most,v[o]*v[o]+v[o+1]*v[o+1]+v[o+2]*v[o+2]);return Math.sqrt(most)}
 function run(time,feed){let left=time;while(left>1e-9){const dt=Math.min(left,clamp(1.4*h/(quickest()+.2),1/1500,1/120));feed?.(dt);if(count)step(dt);left-=dt}}
 return {x,v,add,run,quickest,get count(){return count},get lost(){return lost}}
}
// The skin around the points with exactly the wanted volume, cut off at the walls.
export function liquidSkin({x,count},{spacing,colliders=[],floor=null,volume,fine=1}){
 const kernel=geometryKernel(),cell=spacing*.8/fine,reach=spacing*2,lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity]
 for(let i=0;i<count;i++)for(let k=0;k<3;k++){const q=x[3*i+k];if(q<lo[k])lo[k]=q;if(q>hi[k])hi[k]=q}
 for(let k=0;k<3;k++){lo[k]-=reach*1.3;hi[k]+=reach*1.3}
 const [nx,ny,nz]=[0,1,2].map(k=>Math.ceil((hi[k]-lo[k])/cell)+1),total=nx*ny*nz
 if(total>6e6)throw new FluidError('The liquid spreads too far for its detail','Use fewer cells, a shorter clip or a vessel that keeps it together.')
 const weight=new Float32Array(total),sx=new Float32Array(total),sy=new Float32Array(total),sz=new Float32Array(total),r2=reach*reach,span=Math.ceil(reach/cell)
 for(let n=0;n<count;n++){
  const a=x[3*n],b=x[3*n+1],c=x[3*n+2],ci=Math.round((a-lo[0])/cell),cj=Math.round((b-lo[1])/cell),ck=Math.round((c-lo[2])/cell)
  for(let k=Math.max(0,ck-span);k<=Math.min(nz-1,ck+span);k++)for(let j=Math.max(0,cj-span);j<=Math.min(ny-1,cj+span);j++)for(let i=Math.max(0,ci-span);i<=Math.min(nx-1,ci+span);i++){
   const d2=(lo[0]+i*cell-a)**2+(lo[1]+j*cell-b)**2+(lo[2]+k*cell-c)**2;if(d2>=r2)continue
   const w=(1-d2/r2)**3,o=(k*ny+j)*nx+i;weight[o]+=w;sx[o]+=w*a;sy[o]+=w*b;sz[o]+=w*c
  }
 }
 let field=new Float32Array(total)
 for(let k=0,o=0;k<nz;k++)for(let j=0;j<ny;j++)for(let i=0;i<nx;i++,o++){const w=weight[o];field[o]=w>1e-6?Math.hypot(lo[0]+i*cell-sx[o]/w,lo[1]+j*cell-sy[o]/w,lo[2]+k*cell-sz[o]/w)-spacing*.62+(w<.35?(.35-w)*spacing:0):spacing*1.4}
 // Two passes of smoothing take away the bumps of single points.
 const steps=[1,nx,nx*ny]
 for(const step of [...steps,...steps]){const next=field.slice();for(let o=step;o<total-step;o++)next[o]=.25*(field[o-step]+2*field[o]+field[o+step]);field=next}
 // Deep inside, the field becomes the true distance to the surface, so that the surface can also move inward.
 const deep=[];for(let k=1,o;k<nz-1;k++)for(let j=1;j<ny-1;j++)for(let i=1;i<nx-1;i++){o=(k*ny+j)*nx+i;if(field[o]<0&&steps.every(step=>field[o-step]<0&&field[o+step]<0)){deep.push(o);field[o]=-1e3}}
 const ways=[];for(let k=-1;k<=1;k++)for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++)if(k*9+j*3+i<0)ways.push([i+j*nx+k*nx*ny,Math.hypot(i,j,k)*cell])
 for(const o of deep){let d=-1e3;for(const [q,w] of ways)d=Math.max(d,Math.min(0,field[o+q])-w);field[o]=Math.max(field[o],d)}
 for(let n=deep.length-1;n>=0;n--){const o=deep[n];let d=field[o];for(const [q,w] of ways)d=Math.max(d,Math.min(0,field[o-q])-w);field[o]=d}
 const at=(px,py,pz)=>{const a=(px-lo[0])/cell,b=(py-lo[1])/cell,c=(pz-lo[2])/cell,i=clamp(Math.floor(a),0,nx-2),j=clamp(Math.floor(b),0,ny-2),k=clamp(Math.floor(c),0,nz-2),u=clamp(a-i,0,1),w=clamp(b-j,0,1),s=clamp(c-k,0,1),o=(k*ny+j)*nx+i,q=nx*ny
  const l=(e,f,t)=>e+(f-e)*t;return l(l(l(field[o],field[o+1],u),l(field[o+nx],field[o+nx+1],u),w),l(l(field[o+q],field[o+q+1],u),l(field[o+q+nx],field[o+q+nx+1],u),w),s)}
 const overlap=1.5e-4,walls=(px,py,pz)=>{let d=-Infinity;for(const {sample,out} of colliders)if(sample(px,py,pz))d=Math.max(d,-out[0]-overlap);if(floor!==null)d=Math.max(d,floor-py);return d}
 const wall=new Float32Array(total);for(let k=0,o=0;k<nz;k++)for(let j=0;j<ny;j++)for(let i=0;i<nx;i++,o++)wall[o]=field[o]<spacing*1.2?walls(lo[0]+i*cell,lo[1]+j*cell,lo[2]+k*cell):-1
 // The surface moves in or out until it encloses exactly the wanted volume.
 const mixed=new Float32Array(total),surface=iso=>{for(let o=0;o<total;o++){const d=Math.max(field[o]-iso,wall[o]);mixed[o]=Math.abs(d)<cell*1e-4?cell*1e-4:d}return isosurface(mixed,[nx,ny,nz],lo,cell)}
 let a=-spacing*4,b=spacing*1.35,iso=0,made=null,measured=0
 for(let tries=0;tries<22;tries++){
  made=surface(iso);measured=volumeOf(made);if(Math.abs(measured/volume-1)<.002)break
  if(measured<volume)a=iso;else b=iso
  // Newton steps from the area of the surface, kept between the two bounds.
  let area=0;const {points:p,triangles:t}=made;for(let i=0;i<t.length;i+=3){const [x,y,z]=[3*t[i],3*t[i+1],3*t[i+2]],u=[0,1,2].map(k=>p[y+k]-p[x+k]),v=[0,1,2].map(k=>p[z+k]-p[x+k]);area+=Math.hypot(u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0])/2}
  const next=iso+(volume-measured)/Math.max(area*.7,1e-12);iso=tries<8&&next>a&&next<b?next:(a+b)/2
 }
 if(!made.triangles.length)throw new FluidError('The liquid is too thin to draw','Use more points.')
 let mesh={numProp:3,vertProperties:made.points,triVerts:made.triangles}
 try{const solid=new kernel.Manifold(new kernel.Mesh({numProp:3,vertProperties:Float32Array.from(made.points),triVerts:made.triangles}));if(solid.status()==='NoError'&&!solid.isEmpty()){const light=solid.simplify(cell*.03);mesh=light.getMesh();measured=light.volume();light.delete()}solid.delete()}catch{}
 const n=mesh.numProp,out={position:[],normal:[],uv:[],index:Array.from(mesh.triVerts)}
 const slope=(px,py,pz)=>{const e=cell*.5,f=(q,r,s)=>Math.max(at(q,r,s)-iso,walls(q,r,s)),g=[f(px+e,py,pz)-f(px-e,py,pz),f(px,py+e,pz)-f(px,py-e,pz),f(px,py,pz+e)-f(px,py,pz-e)],l=Math.hypot(...g);return l?g.map(q=>q/l):[0,1,0]}
 for(let i=0;i<mesh.vertProperties.length;i+=n){const q=[mesh.vertProperties[i],mesh.vertProperties[i+1],mesh.vertProperties[i+2]];out.position.push(...q);out.normal.push(...slope(...q));out.uv.push(0,0)}
 return {mesh:out,volume:measured}
}
// Distances around closed bodies, fine enough for thin walls.
export function solidField(corners,lo,hi,spacing){
 const size=hi.map((x,k)=>x-lo[k]),h=Math.max(spacing*.3,Math.cbrt(size[0]*size[1]*size[2]/2.5e6))
 return makeCollider(corners,lo,hi,h)
}
