// Cloth as points held together by threads, after the XPBD method of Macklin, Müller and Chentanez (2016).
// Solid parts become a grid of distances, so that every point quickly knows how far it is from them.
const clamp=(x,a,b)=>x<a?a:x>b?b:x
function pointTriangle(px,py,pz,t,o){
 const ax=t[o],ay=t[o+1],az=t[o+2],abx=t[o+3]-ax,aby=t[o+4]-ay,abz=t[o+5]-az,acx=t[o+6]-ax,acy=t[o+7]-ay,acz=t[o+8]-az,apx=px-ax,apy=py-ay,apz=pz-az
 const d1=abx*apx+aby*apy+abz*apz,d2=acx*apx+acy*apy+acz*apz
 let v=0,w=0
 if(d1>0||d2>0){
  const bpx=apx-abx,bpy=apy-aby,bpz=apz-abz,d3=abx*bpx+aby*bpy+abz*bpz,d4=acx*bpx+acy*bpy+acz*bpz,cpx=apx-acx,cpy=apy-acy,cpz=apz-acz,d5=abx*cpx+aby*cpy+abz*cpz,d6=acx*cpx+acy*cpy+acz*cpz,vc=d1*d4-d3*d2,vb=d5*d2-d1*d6,va=d3*d6-d5*d4
  if(d3>=0&&d4<=d3)v=1
  else if(vc<=0&&d1>=0&&d3<=0)v=d1/(d1-d3)
  else if(d6>=0&&d5<=d6)w=1
  else if(vb<=0&&d2>=0&&d6<=0)w=d2/(d2-d6)
  else if(va<=0&&d4-d3>=0&&d5-d6>=0){w=(d4-d3)/(d4-d3+(d5-d6));v=1-w}
  else{const s=1/(va+vb+vc);v=vb*s;w=vc*s}
 }
 return Math.sqrt((apx-abx*v-acx*w)**2+(apy-aby*v-acy*w)**2+(apz-abz*v-acz*w)**2)
}
// `corners` holds nine numbers per triangle of closed bodies.
export function makeCollider(corners,lo,hi,h){
 const size=[0,1,2].map(k=>Math.max(2,Math.ceil((hi[k]-lo[k])/h)+1)),[nx,ny,nz]=size,band=3*h,field=new Float32Array(nx*ny*nz).fill(band),crossings=new Map()
 for(let o=0;o<corners.length;o+=9){
  const a=[0,1,2].map(k=>Math.min(corners[o+k],corners[o+3+k],corners[o+6+k])),b=[0,1,2].map(k=>Math.max(corners[o+k],corners[o+3+k],corners[o+6+k]))
  const from=[0,1,2].map(k=>Math.max(0,Math.ceil((a[k]-band-lo[k])/h))),to=[0,1,2].map(k=>Math.min(size[k]-1,Math.floor((b[k]+band-lo[k])/h)))
  for(let z=from[2];z<=to[2];z++)for(let y=from[1];y<=to[1];y++)for(let x=from[0];x<=to[0];x++){const i=(z*ny+y)*nx+x,d=pointTriangle(lo[0]+x*h,lo[1]+y*h,lo[2]+z*h,corners,o);if(d<field[i])field[i]=d}
  // Where rows along X pass through this triangle, to tell inside from outside. Rows are shifted a little off the grid.
  const ay=corners[o+1],az=corners[o+2],by=corners[o+4],bz=corners[o+5],cy=corners[o+7],cz=corners[o+8],det=(by-ay)*(cz-az)-(cy-ay)*(bz-az)
  if(Math.abs(det)<1e-18)continue
  for(let z=Math.max(0,Math.floor((a[2]-lo[2])/h));z<=Math.min(nz-1,Math.ceil((b[2]-lo[2])/h));z++)for(let y=Math.max(0,Math.floor((a[1]-lo[1])/h));y<=Math.min(ny-1,Math.ceil((b[1]-lo[1])/h));y++){
   const py=lo[1]+y*h+h*1.37e-4,pz=lo[2]+z*h+h*2.71e-4,u=((py-ay)*(cz-az)-(cy-ay)*(pz-az))/det,v=((by-ay)*(pz-az)-(py-ay)*(bz-az))/det
   if(u<0||v<0||u+v>1)continue
   const key=z*ny+y;if(!crossings.has(key))crossings.set(key,[]);crossings.get(key).push([corners[o]+(corners[o+3]-corners[o])*u+(corners[o+6]-corners[o])*v,det>0?1:-1])
  }
 }
 for(const [key,list] of crossings){list.sort((a,b)=>a[0]-b[0]);let k=0,depth=0;for(let x=0;x<nx;x++){const at=lo[0]+x*h;while(k<list.length&&list[k][0]<=at)depth+=list[k++][1];if(depth!==0)field[key*nx+x]*=-1}}
 const out=new Float64Array(4)
 // Distance and its slope at a point, between the grid points. Far away it returns false.
 function sample(px,py,pz){
  const x=(px-lo[0])/h,y=(py-lo[1])/h,z=(pz-lo[2])/h
  if(x<0||y<0||z<0||x>=nx-1||y>=ny-1||z>=nz-1)return false
  const i=Math.floor(x),j=Math.floor(y),k=Math.floor(z),fx=x-i,fy=y-j,fz=z-k,o=(k*ny+j)*nx+i,a=field[o],b=field[o+1],c=field[o+nx],d=field[o+nx+1],q=nx*ny,e=field[o+q],f=field[o+q+1],g=field[o+q+nx],m=field[o+q+nx+1]
  const x00=a+(b-a)*fx,x10=c+(d-c)*fx,x01=e+(f-e)*fx,x11=g+(m-g)*fx,y0=x00+(x10-x00)*fy,y1=x01+(x11-x01)*fy
  out[0]=y0+(y1-y0)*fz
  if(out[0]>=band*.98)return false
  const gx=((b-a)*(1-fy)+(d-c)*fy)*(1-fz)+((f-e)*(1-fy)+(m-g)*fy)*fz,gy=(x10-x00)*(1-fz)+(x11-x01)*fz,gz=y1-y0,n=Math.sqrt(gx*gx+gy*gy+gz*gz)||1
  out[1]=gx/n;out[2]=gy/n;out[3]=gz/n
  return true
 }
 return {sample,out,h}
}
// A rectangular sheet of (nx+1) by (nz+1) points. `rest` gives their first places, `pinned` those that never move.
export function makeSheet({rest,nx,nz,pinned,stiff=.3,margin,colliders=[],floor=null,friction=.5,ring=false}){
 const count=rest.length/3,x=Float64Array.from(rest),before=Float64Array.from(rest),v=new Float64Array(3*count),free=new Uint8Array(count).fill(1),links=[]
 for(const i of pinned)free[i]=0
 const id=(i,j)=>j*(nx+1)+i,far=(a,b)=>Math.hypot(rest[3*a]-rest[3*b],rest[3*a+1]-rest[3*b+1],rest[3*a+2]-rest[3*b+2]),link=(a,b,soft)=>links.push([a,b,far(a,b),soft])
 for(let j=0;j<=nz;j++)for(let i=0;i<=nx;i++){
  if(i<nx)link(id(i,j),id(i+1,j),2e-8);if(j<nz)link(id(i,j),id(i,j+1),2e-8)
  if(i<nx&&j<nz){link(id(i,j),id(i+1,j+1),1e-6);link(id(i+1,j),id(i,j+1),1e-6)}
  const bend=10**(-2.2-3.2*stiff);if(i<nx-1)link(id(i,j),id(i+2,j),bend);if(j<nz-1)link(id(i,j),id(i,j+2),bend)
 }
 // A skirt is a sheet whose two sides are sewn together.
 if(ring)for(let j=0;j<=nz;j++){links.push([id(0,j),id(nx,j),1e-9,1e-9]);links.push([id(1,j),id(nx-1,j),far(id(0,j),id(1,j))*2,1e-4])}
 const A=Int32Array.from(links,l=>l[0]),B=Int32Array.from(links,l=>l[1]),L=Float64Array.from(links,l=>l[2]),S=Float64Array.from(links,l=>l[3]),n=links.length
 // Middles of the cells are held away from solids too, otherwise a sharp edge would show between the points.
 const probes=[];for(let j=0;j<nz;j++)for(let i=0;i<nx;i++){probes.push([id(i,j),id(i+1,j)],[id(i,j),id(i,j+1)],[id(i+1,j),id(i,j+1)],[id(i,j),id(i+1,j+1)])}
 function push(a,b,px,py,pz){
  const hit=(d,gx,gy,gz)=>{
   const depth=margin-d,wa=free[a],wb=b<0?0:free[b],w=wa+wb;if(depth<=0||!w)return
   const k=b<0?depth:depth*2/w
   for(const [i,share] of b<0?[[a,wa]]:[[a,wa],[b,wb]]){
    if(!share)continue
    // Pushing a point out must not throw it away: only its speed into the solid is lost, and friction slows the rest.
    const o=3*i,into=v[o]*gx+v[o+1]*gy+v[o+2]*gz;x[o]+=gx*k;x[o+1]+=gy*k;x[o+2]+=gz*k
    if(into<0){v[o]-=into*gx;v[o+1]-=into*gy;v[o+2]-=into*gz}
    const slide=Math.sqrt(v[o]*v[o]+v[o+1]*v[o+1]+v[o+2]*v[o+2]),stay=slide>0?Math.max(0,1-(friction*Math.max(0,-into)*2+friction*.02)/slide):0;v[o]*=stay;v[o+1]*=stay;v[o+2]*=stay
   }
  }
  for(const {sample,out} of colliders)if(sample(px,py,pz))hit(out[0],out[1],out[2],out[3])
  if(floor!==null&&py-floor<margin)hit(py-floor,0,1,0)
 }
 function step(dt,{gravity=-9.81,wind=null,time=0,damping=.4,rounds=1,rub=.06}={}){
  const keep=Math.max(0,1-damping*dt)
  if(wind){
   // Air pushes on each cell by how much it faces the wind, with gusts that travel along it.
   for(let j=0;j<nz;j++)for(let i=0;i<nx;i++){
    const a=3*id(i,j),b=3*id(i+1,j),c=3*id(i,j+1),d=3*id(i+1,j+1),ux=x[d]-x[a],uy=x[d+1]-x[a+1],uz=x[d+2]-x[a+2],wx=x[c]-x[b],wy=x[c+1]-x[b+1],wz=x[c+2]-x[b+2],qx=(uy*wz-uz*wy)/2,qy=(uz*wx-ux*wz)/2,qz=(ux*wy-uy*wx)/2,area=Math.sqrt(qx*qx+qy*qy+qz*qz)||1e-12
    const gust=.75+.35*Math.sin(time*5.3+x[a]*7+x[a+1]*3)+.2*Math.sin(time*11.7-x[a+2]*9+x[a+1]*5),rx=wind[0]*gust-v[a],ry=wind[1]*gust+Math.sin(time*7.1+x[a]*6)*Math.hypot(...wind)*.12-v[a+1],rz=wind[2]*gust+Math.sin(time*6.3+x[a]*8+1.7)*Math.hypot(...wind)*.2-v[a+2],press=(rx*qx+ry*qy+rz*qz)/area*2.4*dt/(L[0]*L[0])*L[0]*L[0]
    for(const o of [a,b,c,d]){v[o]+=qx/area*press;v[o+1]+=qy/area*press;v[o+2]+=qz/area*press}
   }
  }
  for(let i=0;i<count;i++){const o=3*i;before[o]=x[o];before[o+1]=x[o+1];before[o+2]=x[o+2];if(!free[i])continue;v[o+1]+=gravity*dt;x[o]+=v[o]*dt;x[o+1]+=v[o+1]*dt;x[o+2]+=v[o+2]*dt}
  const inv=1/(dt*dt)
  for(let round=0;round<rounds;round++)for(let k=0;k<n;k++){
   const a=3*A[k],b=3*B[k],wa=free[A[k]],wb=free[B[k]],w=wa+wb;if(!w)continue
   const dx=x[a]-x[b],dy=x[a+1]-x[b+1],dz=x[a+2]-x[b+2],l=Math.sqrt(dx*dx+dy*dy+dz*dz)||1e-12,s=(l-L[k])/(w+S[k]*inv)/l
   x[a]-=wa*s*dx;x[a+1]-=wa*s*dy;x[a+2]-=wa*s*dz;x[b]+=wb*s*dx;x[b+1]+=wb*s*dy;x[b+2]+=wb*s*dz
  }
  for(let i=0;i<count;i++){const o=3*i,f=free[i]?keep/dt:0;v[o]=(x[o]-before[o])*f;v[o+1]=(x[o+1]-before[o+1])*f;v[o+2]=(x[o+2]-before[o+2])*f}
  // Threads rub against each other. Neighbors share their speed, which calms trembling but not the fall of the whole sheet.
  for(let k=0;k<n;k++)if(S[k]===2e-8){const a=3*A[k],b=3*B[k],wa=free[A[k]],wb=free[B[k]];for(let q=0;q<3;q++){const d=(v[b+q]-v[a+q])*rub;v[a+q]+=wa*d;v[b+q]-=wb*d}}
  for(let i=0;i<count;i++)push(i,-1,x[3*i],x[3*i+1],x[3*i+2])
  for(const [a,b] of probes)push(a,b,(x[3*a]+x[3*b])/2,(x[3*a+1]+x[3*b+1])/2,(x[3*a+2]+x[3*b+2])/2)
 }
 // Points of the same sheet that come too close push each other away.
 function separate(gap){
  const cell=gap*1.01,grid=new Map(),key=(i,j,k)=>i*73856093^j*19349663^k*83492791
  for(let i=0;i<count;i++){const k=key(Math.floor(x[3*i]/cell),Math.floor(x[3*i+1]/cell),Math.floor(x[3*i+2]/cell));if(!grid.has(k))grid.set(k,[]);grid.get(k).push(i)}
  for(let i=0;i<count;i++){
   const a=3*i,ci=Math.floor(x[a]/cell),cj=Math.floor(x[a+1]/cell),ck=Math.floor(x[a+2]/cell),ix=i%(nx+1),iz=Math.floor(i/(nx+1))
   for(let p=-1;p<=1;p++)for(let q=-1;q<=1;q++)for(let r=-1;r<=1;r++)for(const j of grid.get(key(ci+p,cj+q,ck+r))||[]){
    if(j<=i||Math.abs(j%(nx+1)-ix)<3&&Math.abs(Math.floor(j/(nx+1))-iz)<3)continue
    const b=3*j,dx=x[a]-x[b],dy=x[a+1]-x[b+1],dz=x[a+2]-x[b+2],l=Math.sqrt(dx*dx+dy*dy+dz*dz),w=free[i]+free[j];if(l>=gap||l<1e-12||!w)continue
    const s=(gap-l)/l/w*.6;x[a]+=free[i]*dx*s;x[a+1]+=free[i]*dy*s;x[a+2]+=free[i]*dz*s;x[b]-=free[j]*dx*s;x[b+1]-=free[j]*dy*s;x[b+2]-=free[j]*dz*s
   }
  }
 }
 const speed=()=>{let most=0;for(let i=0;i<3*count;i+=3)most=Math.max(most,Math.hypot(v[i],v[i+1],v[i+2]));return most}
 // How much the threads are stretched on average and at most.
 const stretch=()=>{let sum=0,most=0,m=0;for(let k=0;k<n;k++)if(S[k]===2e-8){const a=3*A[k],b=3*B[k],e=Math.abs(Math.hypot(x[a]-x[b],x[a+1]-x[b+1],x[a+2]-x[b+2])/L[k]-1);sum+=e;m++;most=Math.max(most,e)}return {average:sum/m,most}}
 return {x,v,step,separate,speed,stretch,count,push}
}
// The sheet as a closed skin with a front, a back and a rim.
export function sheetMesh(x,nx,nz,thickness){
 const count=(nx+1)*(nz+1),id=(i,j)=>j*(nx+1)+i,normal=new Float64Array(3*count),out={position:[],normal:[],uv:[],index:[]}
 for(let j=0;j<nz;j++)for(let i=0;i<nx;i++)for(const [a,b,c] of [[id(i,j),id(i,j+1),id(i+1,j)],[id(i+1,j),id(i,j+1),id(i+1,j+1)]]){
  const u=[0,1,2].map(k=>x[3*b+k]-x[3*a+k]),v=[0,1,2].map(k=>x[3*c+k]-x[3*a+k]),m=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];for(const o of [a,b,c])for(let k=0;k<3;k++)normal[3*o+k]+=m[k]
 }
 for(let i=0;i<count;i++){const l=Math.hypot(normal[3*i],normal[3*i+1],normal[3*i+2])||1;for(let k=0;k<3;k++)normal[3*i+k]/=l}
 for(const s of [1,-1])for(let j=0;j<=nz;j++)for(let i=0;i<=nx;i++){const o=3*id(i,j);for(let k=0;k<3;k++)out.position.push(x[o+k]+s*normal[o+k]*thickness/2);for(let k=0;k<3;k++)out.normal.push(s*normal[o+k]);out.uv.push(i/nx,1-j/nz)}
 for(let j=0;j<nz;j++)for(let i=0;i<nx;i++){const a=id(i,j),b=id(i+1,j),c=id(i,j+1),d=id(i+1,j+1),q=count;out.index.push(a,c,b,b,c,d,a+q,b+q,c+q,b+q,d+q,c+q)}
 const rim=[];for(let i=0;i<nx;i++)rim.push(id(i,0));for(let j=0;j<nz;j++)rim.push(id(nx,j));for(let i=nx;i>0;i--)rim.push(id(i,nz));for(let j=nz;j>0;j--)rim.push(id(0,j))
 rim.forEach((a,k)=>{const b=rim[(k+1)%rim.length];out.index.push(a,b,a+count,b,b+count,a+count)})
 return out
}
