import {flame} from '../smoke.js'
import {crossing,makeLook,makeThick} from '../volume.js'
import {makePlanet} from './planet.js'
import {makeSampler,mix} from './sampling.js'

import {openWide} from './wide.js'
const pi=Math.PI,near=1e-5
const linear=Float32Array.from({length:256},(_,i)=>{const v=i/255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4})
const clamp=(x,a=0,b=1)=>x<a?a:x>b?b:x
const lum=(r,g,b)=>.2126*r+.7152*g+.0722*b

// --- Rough reflection (GGX) ----------------------------------------------------
const ggx=(z,a2)=>{const d=z*z*(a2-1)+1;return a2/(pi*d*d)}
const lambda=(z,a2)=>(Math.sqrt(1+a2*(1-z*z)/(z*z))-1)/2
// Visible microfacet normal for a view direction, after Heitz (2018). The result is in `m`.
const m=new Float64Array(3)
function facet(x,y,z,a,u,v){
 let hx=a*x,hy=a*y,hz=z,n=1/Math.hypot(hx,hy,hz);hx*=n;hy*=n;hz*=n
 const flat=hx*hx+hy*hy,t1x=flat>0?-hy/Math.sqrt(flat):1,t1y=flat>0?hx/Math.sqrt(flat):0,t2x=-hz*t1y,t2y=hz*t1x,t2z=hx*t1y-hy*t1x
 const r=Math.sqrt(u),phi=2*pi*v,p1=r*Math.cos(phi),s=.5*(1+hz),p2=(1-s)*Math.sqrt(1-p1*p1)+s*r*Math.sin(phi),p3=Math.sqrt(Math.max(0,1-p1*p1-p2*p2))
 const nx=p1*t1x+p2*t2x+p3*hx,ny=p1*t1y+p2*t2y+p3*hy,nz=p2*t2z+p3*hz
 n=1/Math.hypot(a*nx,a*ny,Math.max(1e-9,nz));m[0]=a*nx*n;m[1]=a*ny*n;m[2]=Math.max(1e-9,nz)*n
}
// Share of light that one bounce on a rough surface returns, split into the parts that do and do not scale with F0.
const cells=32
export function reflectionTable(){
 const scale=new Float32Array(cells*cells),bias=new Float32Array(cells*cells),average=new Float32Array(cells),n=24
 for(let r=0;r<cells;r++){
  const a=Math.max(.001,(r/(cells-1))**2),a2=a*a
  for(let c=0;c<cells;c++){
   const z=Math.max(.004,c/(cells-1)),x=Math.sqrt(1-z*z)
   let one=0,two=0
   for(let i=0;i<n;i++)for(let j=0;j<n;j++){
    facet(x,0,z,a,(i+.5)/n,(j+.5)/n)
    const vh=x*m[0]+z*m[2],lz=2*vh*m[2]-z
    if(lz<=0)continue
    const w=(1+lambda(z,a2))/(1+lambda(z,a2)+lambda(lz,a2)),f=(1-clamp(vh))**5
    one+=(1-f)*w;two+=f*w
   }
   scale[r*cells+c]=one/(n*n);bias[r*cells+c]=two/(n*n)
   average[r]+=2*z*(.04*one+two)/(n*n)/(cells-1)*(c===cells-1?.5:1)
  }
 }
 return {scale,bias,average}
}
function dielectric(cos,eta){
 // eta is the index behind the surface divided by the index in front of it.
 const s2=(1-cos*cos)/(eta*eta)
 if(s2>=1)return 1
 const t=Math.sqrt(1-s2),a=(eta*cos-t)/(eta*cos+t),b=(cos-eta*t)/(cos+eta*t)
 return (a*a+b*b)/2
}

export function makeTracer(scene){
 const {edges,tri,nor,uv,mat,bounds,links,materials,textures,lights,env,emitters,floor,backdrop,table,copies,volumes=[],air=0,limit=Infinity,maxDepth=12}=scene
 const sampler=makeSampler(),{pair}=sampler,stack=new Int32Array(128),hasTriangles=links.length>0&&bounds[0]<=bounds[3]
 const wide=scene.wide?openWide(scene.wide):null
 let hitCopy=-1,hitT=0,hitTri=-1,hitU=0,hitV=0

 // --- Rays --------------------------------------------------------------------
 // Windows, helmets and bottles let the light of a lamp straight through. What passes is kept in three colors.
 let passR=1,passG=1,passB=1
 function shine(t,dx,dy,dz){
  const o=9*t,ax=tri[o+3]-tri[o],ay=tri[o+4]-tri[o+1],az=tri[o+5]-tri[o+2],bx=tri[o+6]-tri[o],by=tri[o+7]-tri[o+1],bz=tri[o+8]-tri[o+2],x=ay*bz-az*by,y=az*bx-ax*bz,z=ax*by-ay*bx
  const {thin,absorb,closed,ior,color}=materials[mat[t]],cos=Math.max(.05,Math.min(1,Math.abs(x*dx+y*dy+z*dz)/(Math.hypot(x,y,z)*Math.hypot(dx,dy,dz)||1))),f=dielectric(cos,ior)
  if(!closed){const k=1-2*f/(1+f);passR*=k*color[0];passG*=k*color[1];passB*=k*color[2];return}
  const way=thin/2/Math.sqrt(1-(1-cos*cos)/(ior*ior)),k=1-f;passR*=k*Math.exp(-absorb[0]*way);passG*=k*Math.exp(-absorb[1]*way);passB*=k*Math.exp(-absorb[2]*way)
 }
 function opaqueAt(t,u,v){
  const {cut}=materials[mat[t]]
  if(cut<0)return true
  const {width,height,alpha}=textures[cut],w=1-u-v,o=6*t
  const x=Math.floor((w*uv[o]+u*uv[o+2]+v*uv[o+4])*width),y=Math.floor((w*uv[o+1]+u*uv[o+3]+v*uv[o+5])*height)
  return alpha[clamp(y,0,height-1)*width+clamp(x,0,width-1)]>127
 }
 // Four boxes and four triangles at a time in WebAssembly. The place on the triangle is then computed again with full precision.
 let atU=0,atV=0,atT=0
 function refine(i,ox,oy,oz,dx,dy,dz){
  const o=9*i,ax=tri[o],ay=tri[o+1],az=tri[o+2],e1x=tri[o+3]-ax,e1y=tri[o+4]-ay,e1z=tri[o+5]-az,e2x=tri[o+6]-ax,e2y=tri[o+7]-ay,e2z=tri[o+8]-az,px=dy*e2z-dz*e2y,py=dz*e2x-dx*e2z,pz=dx*e2y-dy*e2x,inv=1/(e1x*px+e1y*py+e1z*pz),sx=ox-ax,sy=oy-ay,sz=oz-az,qx=sy*e1z-sz*e1y,qy=sz*e1x-sx*e1z,qz=sx*e1y-sy*e1x
  atU=clamp((sx*px+sy*py+sz*pz)*inv);atV=Math.min(1-atU,Math.max(0,(dx*qx+dy*qy+dz*qz)*inv));atT=(e2x*qx+e2y*qy+e2z*qz)*inv
 }
 const safe=d=>d>1e-12||d<-1e-12?d:1e-12
 function shoot(ox,oy,oz,dx,dy,dz,any){
  const {cast,area,list}=wide,ax=safe(dx),ay=safe(dy),az=safe(dz);let from=1e-7
  for(let tries=0;tries<64;tries++){
   const id=cast(ox,oy,oz,ax,ay,az,from,hitT,any?1:0,area)
   if(any){
    if(id>=0)return true
    for(let k=1;k<=list[0];k++){const i=list[k];refine(i,ox,oy,oz,dx,dy,dz);if(!opaqueAt(i,atU,atV))continue;if(!materials[mat[i]].thin)return true;shine(i,dx,dy,dz)}
    return false
   }
   if(id<0)return false
   refine(id,ox,oy,oz,dx,dy,dz)
   if(!opaqueAt(id,atU,atV)){from=Math.max(atT,from)*(1+1e-6)+1e-7;continue}
   hitT=Math.max(1e-9,atT);hitTri=id;hitU=atU;hitV=atV;return false
  }
  return false
 }
 // With `any` the search stops at the first triangle closer than `far`.
 function cast(ox,oy,oz,dx,dy,dz,far,any){
  hitT=far;hitTri=-1;hitCopy=-1;if(any)passR=passG=passB=1
  if(wide){if(shoot(ox,oy,oz,dx,dy,dz,any))return true}
  else if(hasTriangles&&descend(0,0,ox,oy,oz,dx,dy,dz,any)&&any)return true
  if(copies){
   // A tree over the boxes of all copies. Inside a copy the ray moves into the coordinates of its mesh.
   const {bounds:b,links:l,roots,inverse}=copies,ix=1/dx,iy=1/dy,iz=1/dz
   let top=0,node=0
   for(;;){
    const x0=(b[6*node]-ox)*ix,x1=(b[6*node+3]-ox)*ix,y0=(b[6*node+1]-oy)*iy,y1=(b[6*node+4]-oy)*iy,z0=(b[6*node+2]-oz)*iz,z1=(b[6*node+5]-oz)*iz
    const n=Math.max(Math.min(x0,x1),Math.min(y0,y1),Math.min(z0,z1),0),f=Math.min(Math.max(x0,x1),Math.max(y0,y1),Math.max(z0,z1),hitT)
    if(n<=f*1.0000004){
     const count=l[2*node+1],first=l[2*node]
     if(!count){
      // Follow the ray: the child that lies toward its start comes first.
      const a=6*first,c=a+6,ahead=(b[a]+b[a+3]-b[c]-b[c+3])*dx+(b[a+1]+b[a+4]-b[c+1]-b[c+4])*dy+(b[a+2]+b[a+5]-b[c+2]-b[c+5])*dz>0
      if(ahead){stack[top++]=first;node=first+1}else{stack[top++]=first+1;node=first}
      continue
     }
     for(let i=first;i<first+count;i++){
      const o=12*i,before=hitTri
      hitTri=-1
      const found=descend(roots[i],top,inverse[o]*ox+inverse[o+1]*oy+inverse[o+2]*oz+inverse[o+3],inverse[o+4]*ox+inverse[o+5]*oy+inverse[o+6]*oz+inverse[o+7],inverse[o+8]*ox+inverse[o+9]*oy+inverse[o+10]*oz+inverse[o+11],
       inverse[o]*dx+inverse[o+1]*dy+inverse[o+2]*dz,inverse[o+4]*dx+inverse[o+5]*dy+inverse[o+6]*dz,inverse[o+8]*dx+inverse[o+9]*dy+inverse[o+10]*dz,any)
      if(found){hitCopy=i;if(any)return true}else hitTri=before
     }
    }
    if(!top)break
    node=stack[--top]
   }
  }
  return hitTri>=0
 }
 function descend(root,base,ox,oy,oz,dx,dy,dz,any){
  const ix=1/dx,iy=1/dy,iz=1/dz
  let top=base,node=root
  for(;;){
   const count=links[2*node+1],first=links[2*node]
   if(count){
    for(let i=first;i<first+count;i++){
     const o=9*i,ax=tri[o],ay=tri[o+1],az=tri[o+2],e1x=tri[o+3]-ax,e1y=tri[o+4]-ay,e1z=tri[o+5]-az,e2x=tri[o+6]-ax,e2y=tri[o+7]-ay,e2z=tri[o+8]-az
     const px=dy*e2z-dz*e2y,py=dz*e2x-dx*e2z,pz=dx*e2y-dy*e2x,det=e1x*px+e1y*py+e1z*pz
     if(det===0)continue
     const inv=1/det,sx=ox-ax,sy=oy-ay,sz=oz-az,u=(sx*px+sy*py+sz*pz)*inv
     if(u<0||u>1)continue
     const qx=sy*e1z-sz*e1y,qy=sz*e1x-sx*e1z,qz=sx*e1y-sy*e1x,v=(dx*qx+dy*qy+dz*qz)*inv
     if(v<0||u+v>1)continue
     const t=(e2x*qx+e2y*qy+e2z*qz)*inv
     if(t>1e-7&&t<hitT&&opaqueAt(i,u,v)){if(any&&materials[mat[i]].thin){shine(i,dx,dy,dz);continue}hitT=t;hitTri=i;hitU=u;hitV=v;if(any)return true}
    }
   }else{
    // Visit the nearer child first.
    let a=6*first,b=a+6
    const x0=(bounds[a]-ox)*ix,x1=(bounds[a+3]-ox)*ix,y0=(bounds[a+1]-oy)*iy,y1=(bounds[a+4]-oy)*iy,z0=(bounds[a+2]-oz)*iz,z1=(bounds[a+5]-oz)*iz
    const n1=Math.max(Math.min(x0,x1),Math.min(y0,y1),Math.min(z0,z1),0),f1=Math.min(Math.max(x0,x1),Math.max(y0,y1),Math.max(z0,z1),hitT)
    const u0=(bounds[b]-ox)*ix,u1=(bounds[b+3]-ox)*ix,v0=(bounds[b+1]-oy)*iy,v1=(bounds[b+4]-oy)*iy,w0=(bounds[b+2]-oz)*iz,w1=(bounds[b+5]-oz)*iz
    const n2=Math.max(Math.min(u0,u1),Math.min(v0,v1),Math.min(w0,w1),0),f2=Math.min(Math.max(u0,u1),Math.max(v0,v1),Math.max(w0,w1),hitT)
    const left=n1<=f1*1.0000004,right=n2<=f2*1.0000004
    if(left&&right){
     if(n1<=n2){stack[top++]=first+1;node=first}else{stack[top++]=first;node=first+1}
     continue
    }
    if(left){node=first;continue}
    if(right){node=first+1;continue}
   }
   if(top===base)return hitTri>=0
   node=stack[--top]
  }
 }
 const blocked=(ox,oy,oz,dx,dy,dz,far)=>floor&&dy<0&&(floor.y-oy)/dy>near&&(floor.y-oy)/dy<far||cast(ox,oy,oz,dx,dy,dz,far,true)

 // Edges and shading normal of the triangle that was hit, in the scene.
 let ex=0,ey=0,ez=0,hx=0,hy=0,hz=0,edgeNear=0
 function readHit(){
  const o=9*hitTri,w=1-hitU-hitV
  ex=tri[o+3]-tri[o];ey=tri[o+4]-tri[o+1];ez=tri[o+5]-tri[o+2];hx=tri[o+6]-tri[o];hy=tri[o+7]-tri[o+1];hz=tri[o+8]-tri[o+2]
  nx=w*nor[o]+hitU*nor[o+3]+hitV*nor[o+6];ny=w*nor[o+1]+hitU*nor[o+4]+hitV*nor[o+7];nz=w*nor[o+2]+hitU*nor[o+5]+hitV*nor[o+8]
  if(hitCopy>=0){
   const m=copies.matrices,k=12*hitCopy,a=m[k],b=m[k+1],c=m[k+2],d=m[k+4],e=m[k+5],f=m[k+6],g=m[k+8],h=m[k+9],i=m[k+10]
   let x=ex,y=ey,z=ez;ex=a*x+b*y+c*z;ey=d*x+e*y+f*z;ez=g*x+h*y+i*z
   x=hx;y=hy;z=hz;hx=a*x+b*y+c*z;hy=d*x+e*y+f*z;hz=g*x+h*y+i*z
   x=nx/(a*a+d*d+g*g);y=ny/(b*b+e*e+h*h);z=nz/(c*c+f*f+i*i);nx=a*x+b*y+c*z;ny=d*x+e*y+f*z;nz=g*x+h*y+i*z
  }
  gx=ey*hz-ez*hy;gy=ez*hx-ex*hz;gz=ex*hy-ey*hx
  const area=Math.hypot(gx,gy,gz),n=1/area;gx*=n;gy*=n;gz*=n
  edgeNear=0
  if(edges&&hitCopy<0&&edges.of[hitTri]>=0){
   // Beside a sharp edge the direction turns toward the neighbor and meets it halfway on the edge.
   const {rows}=edges,at=10*edges.of[hitTri],width=rows[at];let x=0,y=0,z=0,l=0
   for(let k=0;k<3;k++){
    const q=at+1+3*k;if(rows[q]===0&&rows[q+1]===0&&rows[q+2]===0)continue
    const long=k===0?Math.hypot(ex,ey,ez):k===1?Math.hypot(hx-ex,hy-ey,hz-ez):Math.hypot(hx,hy,hz),far=(k===0?hitV:k===1?w:hitU)*area/long;edgeNear=Math.max(edgeNear,1-far/(width*3));if(far>=width)continue
    const f=1-far/width,s=.5*f*(2-f);x+=rows[q]*s;y+=rows[q+1]*s;z+=rows[q+2]*s;l+=s
   }
   if(l){const m=1/Math.hypot(nx,ny,nz),own=Math.max(.05,1-l);nx=nx*m*own+x;ny=ny*m*own+y;nz=nz*m*own+z}
  }
 }

 // --- Lights --------------------------------------------------------------------
 const sky=new Float64Array(3)
 function lookUp(dx,dy,dz){
  const {width,height,rgb,turn}=env,x=(Math.atan2(dx,dz)+turn)/(2*pi)+.5,y=Math.acos(clamp(dy,-1,1))/pi
  const u=(x-Math.floor(x))*width-.5,v=clamp(y*height-.5,0,height-1),i=Math.floor(u),j=Math.floor(v),fx=u-i,fy=v-j
  const i0=(i+width)%width,i1=(i+1)%width,j1=Math.min(height-1,j+1),a=3*(j*width+i0),b=3*(j*width+i1),c=3*(j1*width+i0),d=3*(j1*width+i1)
  for(let k=0;k<3;k++)sky[k]=(rgb[a+k]*(1-fx)+rgb[b+k]*fx)*(1-fy)+(rgb[c+k]*(1-fx)+rgb[d+k]*fx)*fy
 }
 function skyDensity(dx,dy,dz){
  const {width,height,rows,columns,turn}=env,x=(Math.atan2(dx,dz)+turn)/(2*pi)+.5,theta=Math.acos(clamp(dy,-1,1)),i=Math.min(width-1,Math.floor((x-Math.floor(x))*width)),j=Math.min(height-1,Math.floor(theta/pi*height))
  const o=j*(width+1)+i
  return (rows[j+1]-rows[j])*(columns[o+1]-columns[o])*width*height/(2*pi*pi*Math.max(1e-6,Math.sin(theta)))
 }
 const search=(list,from,count,x)=>{
  let a=0,b=count
  while(b-a>1){const c=(a+b)>>1;if(list[from+c]<=x)a=c;else b=c}
  return a
 }
 const discTotal=lights.reduce((sum,l)=>sum+l.weight,0)

 // --- Surfaces -------------------------------------------------------------------
 // The current surface point. Directions are kept in its local frame, where z is the shading normal.
 let nx=0,ny=0,nz=0,tx=0,ty=0,tz=0,bx=0,by=0,bz=0,gx=0,gy=0,gz=0,front=true
 let cr=0,cg=0,cb=0,metal=0,alpha=0,alpha2=0,coat=0,coatRough=0,coat2=0
 let seeSpec=0,seeCoat=0,pSpec=0,pCoat=0
 const texel=new Float64Array(3),pixelAngle=2*scene.camera.halfWidth/scene.width
 // How wide the ray is on the surface, in units of the texture. Far away one pixel covers many threads or stones, and then a
 // smaller copy of the picture gives their mean. Between two copies chance decides.
 let cover=0
 function fetch(index,u,v,color){
  const picture=textures[index],{smaller}=picture,lod=smaller&&cover>0?Math.log2(cover*Math.max(picture.width,picture.height))-.4:0,level=lod>0?Math.min(smaller.length,Math.floor(lod+dice())):0
  const {width,height,rgb}=level?smaller[level-1]:picture,x=u*width-.5,y=v*height-.5,i=Math.floor(x),j=Math.floor(y),fx=x-i,fy=y-j
  const wrap=(n,size)=>((n%size)+size)%size,i0=wrap(i,width),i1=wrap(i+1,width),j0=wrap(j,height)*width,j1=wrap(j+1,height)*width
  const a=3*(j0+i0),b=3*(j0+i1),c=3*(j1+i0),d=3*(j1+i1),wa=(1-fx)*(1-fy),wb=fx*(1-fy),wc=(1-fx)*fy,wd=fx*fy
  for(let k=0;k<3;k++)texel[k]=color?linear[rgb[a+k]]*wa+linear[rgb[b+k]]*wb+linear[rgb[c+k]]*wc+linear[rgb[d+k]]*wd:(rgb[a+k]*wa+rgb[b+k]*wb+rgb[c+k]*wc+rgb[d+k]*wd)/255
 }
 function frame(){
  // An orthonormal frame around the normal, after Duff et al. (2017).
  const s=nz>=0?1:-1,a=-1/(s+nz),b=nx*ny*a
  tx=1+s*nx*nx*a;ty=s*b;tz=-s*nx;bx=b;by=s+ny*ny*a;bz=-ny
 }
 function lookup(list,r,z){
  const x=clamp(z)*(cells-1),y=clamp(r)*(cells-1),i=Math.min(cells-2,Math.floor(x)),j=Math.min(cells-2,Math.floor(y)),fx=x-i,fy=y-j,o=j*cells+i
  return (list[o]*(1-fx)+list[o+1]*fx)*(1-fy)+(list[o+cells]*(1-fx)+list[o+cells+1]*fx)*fy
 }
 let rough=0
 const returned=(z,r)=>.04*lookup(table.scale,r,z)+lookup(table.bias,r,z)
 function prepare(material,dx,dy,dz,u,v,du){
  const own=material.color;cr=own[0];cg=own[1];cb=own[2];metal=material.metal;rough=material.rough;coat=material.coat
  if(material.image>=0){fetch(material.image,u,v,true);if(material.baked){cr=texel[0];cg=texel[1];cb=texel[2]}else{cr*=texel[0];cg*=texel[1];cb*=texel[2]}}
  if(material.orm>=0){fetch(material.orm,u,v,false);rough=material.baked?texel[1]:rough*texel[1];metal*=texel[2]}
  if(material.normal>=0&&du){
   fetch(material.normal,u,v,false)
   // Tangent along the image, made perpendicular to the normal.
   let ax=du[0],ay=du[1],az=du[2],d=ax*nx+ay*ny+az*nz
   ax-=d*nx;ay-=d*ny;az-=d*nz;d=Math.hypot(ax,ay,az)
   if(d>1e-12){
    ax/=d;ay/=d;az/=d
    const cx=(ny*az-nz*ay)*du[3],cy=(nz*ax-nx*az)*du[3],cz=(nx*ay-ny*ax)*du[3],a=(2*texel[0]-1)*material.bump,b=(2*texel[1]-1)*material.bump,c=Math.max(.05,2*texel[2]-1)
    const mx=a*ax+b*cx+c*nx,my=a*ay+b*cy+c*ny,mz=a*az+b*cz+c*nz,n=1/Math.hypot(mx,my,mz)
    // Keep the bent normal visible from the ray.
    if(-(mx*dx+my*dy+mz*dz)*n>.02){nx=mx*n;ny=my*n;nz=mz*n}
   }
  }
  cr=clamp(cr);cg=clamp(cg);cb=clamp(cb);rough=clamp(rough,.03,1);alpha=rough*rough;alpha2=alpha*alpha;coatRough=material.coatRough;coat2=coatRough**4
 }
 // Probabilities of the layers for a view angle.
 function choose(z){
  seeCoat=coat?coat*returned(z,coatRough):0
  seeSpec=returned(z,rough)
  const base=lum(cr,cg,cb),s=metal*Math.max(.1,base)+(1-metal)*seeSpec,d=(1-metal)*base*(1-seeSpec),c=seeCoat,sum=s*(1-c)+d*(1-c)+c+1e-9
  pCoat=c/sum;pSpec=s*(1-c)/sum
  if(sum<1e-6){pCoat=0;pSpec=1}
 }
 let fr=0,fg=0,fb=0,density=0
 // Reflected light times cosine, and the density of picking this direction. v is the view, l the light.
 function evaluate(vx,vy,vz,lx,ly,lz){
  fr=fg=fb=density=0
  if(lz<=1e-6||vz<=1e-6)return
  let hx=vx+lx,hy=vy+ly,hz=vz+lz
  const n=1/Math.hypot(hx,hy,hz);hx*=n;hy*=n;hz*=n
  const vh=clamp(vx*hx+vy*hy+vz*hz),f5=(1-vh)**5
  const lv=lambda(vz,alpha2),ll=lambda(lz,alpha2),D=ggx(hz,alpha2),G=1/(1+lv+ll),s=D*G/(4*vz)
  const single=lookup(table.scale,rough,vz)+lookup(table.bias,rough,vz),boost=1/Math.max(.05,single)-1
  const seenL=returned(lz,rough),d=(1-metal)*(1-seeSpec)*(1-seenL)/(1-tableAverage(rough))*lz/pi
  const plain=(1-metal)*(.04+.96*f5)*(1+.04*boost),spec=c=>(plain+metal*(c+(1-c)*f5)*(1+c*boost))*s
  const under=coat?(1-seeCoat)*(1-coat*returned(lz,coatRough))/(1-coat*tableAverage(coatRough)):1
  fr=(spec(cr)+cr*d)*under;fg=(spec(cg)+cg*d)*under;fb=(spec(cb)+cb*d)*under
  density=(1-pCoat)*(pSpec/(1-pCoat+1e-12)*D/((1+lv)*4*vz)+(1-pSpec/(1-pCoat+1e-12))*lz/pi)
  if(coat){
   const cv=lambda(vz,coat2),cl=lambda(lz,coat2),cD=ggx(hz,coat2),value=coat*(.04+.96*f5)*cD/(1+cv+cl)/(4*vz)
   fr+=value;fg+=value;fb+=value;density+=pCoat*cD/((1+cv)*4*vz)
  }
 }
 const tableAverage=r=>{const x=clamp(r)*(cells-1),i=Math.min(cells-2,Math.floor(x));return table.average[i]*(1-x+i)+table.average[i+1]*(x-i)}

 // --- Smoke and fire ---------------------------------------------------------------
 const gases=volumes.map(volume=>{
  const look=makeLook(volume),{size:[nx,ny,nz],heat,cell,glow}=volume;let sums=null,total=0
  // Flames are picked by their brightness when they light other things.
  if(heat){sums=new Float64Array(heat.length+1);for(let i=0;i<heat.length;i++){total+=lum(...flame(heat[i]))*glow*cell**3;sums[i+1]=total}}
  // The color of thick smoke is the light that comes back after many turns, so that a single turn has to swallow much less.
  return {...volume,color:volume.color.map(q=>Math.min(.995,1-Math.exp(-5.09406*q+2.61188*q*q-4.31805*q**3))),look,thick:makeThick(volume),sums,total,step:cell*.6,nx,ny,nz}
 })
 // How much light passes through all smoke on the way.
 function through(ox,oy,oz,dx,dy,dz,far){
  let sum=0
  for(const gas of gases){const way=crossing(gas,ox,oy,oz,dx,dy,dz,far);if(!way)continue;const s=gas.step*1.6;for(let t=way[0]+s*dice();t<way[1];t+=s)sum+=gas.thick(ox+dx*t,oy+dy*t,oz+dz*t)*gas.sigma*s;if(sum>9)return 0}
  return Math.exp(-sum)
 }
 // The first place where smoke turns the light. The glow of flames on the way is added when they are seen directly.
 let hitGas=null
 function enter(ox,oy,oz,dx,dy,dz,far,shown,depth,tr,tg,tb){
  hitGas=null;let best=far
  for(const gas of gases){
   const way=crossing(gas,ox,oy,oz,dx,dy,dz,best);if(!way)continue
   let left=-Math.log(1-dice());const s=gas.step
   for(let t=way[0]+s*(dice()-1);t<way[1];t+=s){
    if(t<0)continue
    const x=ox+dx*t,y=oy+dy*t,z=oz+dz*t,thick=gas.thick(x,y,z)*gas.sigma*s
    if(shown&&gas.heat){const [r,g,b]=flame(gas.look(gas.heat,x,y,z)),k=gas.glow*s;if(r>1e-4)add(depth,tr*r*k,tg*g*k,tb*b*k)}
    if(thick>=left){best=t+s*left/thick;hitGas=gas;break}
    left-=thick
   }
  }
  return best
 }
 // What the camera sees through smoke, without a roll of the dice: how much passes, the glow on the way, and one place
 // that stands for all light the smoke turns toward the camera. Null where there is no smoke, or more than one kind.
 const veilAt={gas:null,clear:1,t:0}
 function veil(ox,oy,oz,dx,dy,dz,far,tr,tg,tb){
  let gas=null,way=null
  for(const one of gases){const w=crossing(one,ox,oy,oz,dx,dy,dz,far);if(!w)continue;if(gas)return null;gas=one;way=w}
  if(!gas)return null
  const s=gas.step,start=way[0]+s*dice(),{sigma,heat,glow,look,thick:thick0}=gas;let sum=0
  for(let t=start;t<way[1];t+=s){
   const x=ox+dx*t,y=oy+dy*t,z=oz+dz*t,thick=thick0(x,y,z)*sigma*s
   if(heat){const [r,g,b]=flame(look(heat,x,y,z)),k=glow*s*Math.exp(-sum-thick*.5);if(r>1e-4)add(0,tr*r*k,tg*g*k,tb*b*k)}
   sum+=thick
  }
  veilAt.gas=gas;veilAt.clear=Math.exp(-sum);if(sum<1e-4)return veilAt
  // The place is picked by how much light turns there.
  let left=-Math.log(1-dice()*(1-veilAt.clear)),t=start
  for(;t<way[1];t+=s){const thick=thick0(ox+dx*t,oy+dy*t,oz+dz*t)*sigma*s;if(thick>=left){t+=s*left/thick;break}left-=thick}
  veilAt.t=Math.min(t,way[1]);return veilAt
 }
 let state=1
 const seed=(pixel,sample)=>{state=mix(pixel,sample^0x5bd1e995)|1}
 const dice=()=>{state=Math.imul(state^state>>>15,state|1);state^=state+Math.imul(state^state>>>7,state|61);return ((state^state>>>14)>>>0)/4294967296}
 const phase=(cos,g)=>(1-g*g)/(4*pi*(1+g*g-2*g*cos)**1.5)
 let inGas=0

 // Wear, dirt and the slight unevenness of everything real, in the space of the scene.
 const cube=(i,j,k)=>{let h=Math.imul(i,374761393)^Math.imul(j,668265263)^Math.imul(k,1440662683);h=Math.imul(h^h>>>13,1274126177);return ((h^h>>>16)>>>0)/4294967296}
 function cloud(x,y,z){const i=Math.floor(x),j=Math.floor(y),k=Math.floor(z),u=(x-i)*(x-i)*(3-2*(x-i)),v=(y-j)*(y-j)*(3-2*(y-j)),w=(z-k)*(z-k)*(3-2*(z-k)),a=cube(i,j,k),b=cube(i+1,j,k),c=cube(i,j+1,k),d=cube(i+1,j+1,k),e=cube(i,j,k+1),f=cube(i+1,j,k+1),g=cube(i,j+1,k+1),h=cube(i+1,j+1,k+1),p=a+(b-a)*u,q=c+(d-c)*u,r=e+(f-e)*u,s=g+(h-g)*u,m=p+(q-p)*v,n=r+(s-r)*v;return m+(n-m)*w}
 function age(material,x,y,z){
  const s=material.uneven,broad=cloud(x*s+5,y*s+9,z*s+3),fine=cloud(x*s*5.3,y*s*5.3,z*s*5.3)*.65+cloud(x*s*13.7,y*s*13.7,z*s*13.7)*.35,room=Math.min(1,(1-Math.max(cr,cg,cb))*8),tone=1+room*(.1*(broad-.5)+.05*(fine-.5))
  cr*=tone;cg*=tone;cb*=tone;rough=clamp(rough*(1+.3*(broad-.5)+.24*(fine-.5)),.03,1)
  // Fingers and dust leave dull places on polish.
  if(coat)coatRough=material.coatRough+.09*Math.max(0,broad*.6+fine*.6-.62)
  if(material.worn&&hitTri>=0){
   let near=edgeNear;const o=9*hitTri,b=material.bend
   if(hitCopy<0)for(let k=0;k<3;k++){const p=o+3*k,q=o+3*((k+1)%3),dx=tri[q]-tri[p],dy=tri[q+1]-tri[p+1],dz=tri[q+2]-tri[p+2],mx=nor[q]-nor[p],my=nor[q+1]-nor[p+1],mz=nor[q+2]-nor[p+2],l=dx*dx+dy*dy+dz*dz;if(l>1e-14)near=Math.max(near,clamp((mx*dx+my*dy+mz*dz)/l*b*1.6-.25))}
   const own=material.wornColor
   if(own||coat>0&&material.image<0){
    // Paint comes off: the band of bare material along an edge is widest where it was touched most, and ends in small chips.
    const chips=cloud(x*s*31,y*s*31,z*s*31)*.6+cloud(x*s*71,y*s*71,z*s*71)*.4,share=clamp((near*1.7+(fine-.5)*1.1+(chips-.5)*1.15+(broad-.5)*.7-1.86+material.worn*1.05)/.22)*(.1+.9*clamp(near*3+material.worn-.6))
    if(share>0){
     const r=own?own[0]:.3,g=own?own[1]:.285,l=own?own[2]:.27;cr+=(r-cr)*share;cg+=(g-cg)*share;cb+=(l-cb)*share;coat*=1-share
     if(own)rough+=(Math.max(rough,.7)-rough)*share;else{metal+=(.85-metal)*share;rough+=(.46-rough)*share}
    }
   }else{
    // Wood, leather, stone and bare metal are the same all the way through: hands only rub their edges a little lighter.
    const share=clamp((near*1.5+(fine-.5)*.4+(broad-.5)*.7-1.2+material.worn*.7)/.8)*(.25+.45*material.worn),lift=metal>.3?1.15:1.35
    if(share>0){cr=Math.min(1,cr*(1+(lift-1)*share));cg=Math.min(1,cg*(1+(lift-1)*share));cb=Math.min(1,cb*(1+(lift-1)*share));rough*=1-(metal>.3?.35:.15)*share}
   }
  }
  if(material.dirt){
   // A short ray finds the corners in which dirt collects.
   const keep=[hitT,hitTri,hitCopy,hitU,hitV],z0=1-2*dice(),f=2*pi*dice(),q=Math.sqrt(1-z0*z0);let ax=nx+q*Math.cos(f),ay=ny+q*Math.sin(f),az=nz+z0;const l=Math.hypot(ax,ay,az)||1,shut=cast(x+gx*near*4,y+gy*near*4,z+gz*near*4,ax/l,ay/l,az/l,material.corner,false)?1-hitT/material.corner:0;[hitT,hitTri,hitCopy,hitU,hitV]=keep
   const under=floor&&floor.y>-1e8?clamp(1-(y-floor.y)/(material.corner*3)):0,share=clamp(material.dirt*(1.5*shut+.42*fine*broad*2+.5*under*fine)),[r,g,b]=material.dirtColor
   cr+=(r-cr)*share;cg+=(g-cg)*share;cb+=(b-cb)*share;metal*=1-share;coat*=1-share;rough+=(.95-rough)*share
  }
  alpha=rough*rough;alpha2=alpha*alpha;coat2=coatRough**4
 }
 // --- One path --------------------------------------------------------------------
 let R=0,G=0,B=0
 const out={r:0,g:0,b:0,ar:1,ag:1,ab:1,nx:0,ny:0,nz:0,hit:0},du=new Float64Array(4),media=new Int32Array(8)
 function add(depth,r,g,b){
  if(depth>0){const top=Math.max(r,g,b);if(top>limit){const s=limit/top;r*=s;g*=s;b*=s}}
  if(r===r&&g===g&&b===b){R+=r;G+=g;B+=b}
 }
 const planet=scene.planet&&makePlanet(scene.planet)
 function backdropAt(dy){
  // The wall of the studio meets the floor without a line and darkens toward the ceiling.
  const f=1-.5*clamp(dy*1.4)
  sky[0]=backdrop[0]*f;sky[1]=backdrop[1]*f;sky[2]=backdrop[2]*f
 }
 function background(depth,dx,dy,dz,bsdf,sharp,tr,tg,tb,direct){
  if(direct&&backdrop){backdropAt(dy);add(depth,tr*sky[0],tg*sky[1],tb*sky[2]);return}
  if(planet&&sharp)planet(dx,dy,dz,sky);else lookUp(dx,dy,dz)
  let w=1
  if(!sharp){const p=skyDensity(dx,dy,dz);w=bsdf*bsdf/(bsdf*bsdf+p*p)}
  add(depth,tr*sky[0]*w,tg*sky[1]*w,tb*sky[2]*w)
  for(const light of lights){
   if(dx*light.dir[0]+dy*light.dir[1]+dz*light.dir[2]<light.cos)continue
   // Soft boxes are not shown directly, only in reflections.
   if(direct&&!light.visible)continue
   const p=light.density*light.weight/discTotal,k=sharp?1:bsdf*bsdf/(bsdf*bsdf+p*p)
   add(depth,tr*light.radiance[0]*k,tg*light.radiance[1]*k,tb*light.radiance[2]*k)
  }
 }
 // One lamp, seen from the current surface.
 function reach(depth,px,py,pz,vx,vy,vz,tr,tg,tb,flat,lx,ly,lz,far,p,er,eg,eb){
   if(inGas){
    // Inside smoke there is no surface, and light may come from every side.
    fr=fg=fb=density=phase(vx*lx+vy*ly+vz*lz,inGas)
    if(blocked(px,py,pz,lx,ly,lz,far))return
    const w=p/(p*p+density*density)*through(px,py,pz,lx,ly,lz,far);add(depth,tr*density*er*w*passR,tg*density*eg*w*passG,tb*density*eb*w*passB);return
   }
   const side=lx*gx+ly*gy+lz*gz
   if(side<=0)return
   const z=lx*nx+ly*ny+lz*nz
   if(flat){fr=fg=fb=Math.max(0,z)/pi;density=fr}
   else evaluate(vx,vy,vz,lx*tx+ly*ty+lz*tz,lx*bx+ly*by+lz*bz,z)
   if(!density||blocked(px+gx*near,py+gy*near,pz+gz*near,lx,ly,lz,far))return
   const w=p/(p*p+density*density)*(gases.length?through(px,py,pz,lx,ly,lz,far):1)
   add(depth,tr*fr*er*w*passR,tg*fg*eg*w*passG,tb*fb*eb*w*passB)
 }
 // Light that reaches the current surface straight from a lamp or the sky.
 function gather(depth,px,py,pz,vx,vy,vz,tr,tg,tb,flat){
  if(discTotal>0){
   sampler.next()
   let pick=pair[0]*discTotal,light=lights[0]
   for(const l of lights){light=l;if(pick<l.weight)break;pick-=l.weight}
   const u=clamp(pick/light.weight),z=1-u*(1-light.cos),r=Math.sqrt(Math.max(0,1-z*z)),phi=2*pi*pair[1],a=r*Math.cos(phi),b=r*Math.sin(phi),{dir,side,top}=light
   const {radiance}=light;reach(depth,px,py,pz,vx,vy,vz,tr,tg,tb,flat,dir[0]*z+side[0]*a+top[0]*b,dir[1]*z+side[1]*a+top[1]*b,dir[2]*z+side[2]*a+top[2]*b,1e9,light.density*light.weight/discTotal,radiance[0],radiance[1],radiance[2])
  }
  if(env.total>0){
   sampler.next()
   const {width,height,rows,columns,turn}=env,j=search(rows,0,height,pair[0]),o=j*(width+1),i=search(columns,o,width,pair[1])
   const y=(j+clamp((pair[0]-rows[j])/(rows[j+1]-rows[j]||1)))/height*pi,x=((i+clamp((pair[1]-columns[o+i])/(columns[o+i+1]-columns[o+i]||1)))/width-.5)*2*pi-turn,s=Math.sin(y)
   const lx=Math.sin(x)*s,ly=Math.cos(y),lz=Math.cos(x)*s,p=skyDensity(lx,ly,lz)
   if(p>0){lookUp(lx,ly,lz);reach(depth,px,py,pz,vx,vy,vz,tr,tg,tb,flat,lx,ly,lz,1e9,p,sky[0],sky[1],sky[2])}
  }
  if(emitters){
   sampler.next()
   const {list,sums,total}=emitters,k=search(sums,0,list.length,pair[0]*total),t=list[k],o=9*t,q=Math.sqrt((pair[0]*total-sums[k])/(sums[k+1]-sums[k])||0),u=q*(1-pair[1]),v=q*pair[1],w=1-u-v
   const lx=w*tri[o]+u*tri[o+3]+v*tri[o+6]-px,ly=w*tri[o+1]+u*tri[o+4]+v*tri[o+7]-py,lz=w*tri[o+2]+u*tri[o+5]+v*tri[o+8]-pz,d=Math.hypot(lx,ly,lz)
   const {color,glow}=materials[mat[t]],p=glowDensity(t,lx/d,ly/d,lz/d,d)
   if(p>0)reach(depth,px,py,pz,vx,vy,vz,tr,tg,tb,flat,lx/d,ly/d,lz/d,d*(1-1e-4)-near,p,color[0]*glow,color[1]*glow,color[2]*glow)
  }
 }
 // Light of the flames themselves. A ray that bounced does not count them again.
 function warm(depth,px,py,pz,vx,vy,vz,tr,tg,tb,flat){
  for(const gas of gases){
   if(!gas.total)continue
   const {nx:a,ny:b,lo,cell}=gas,o=search(gas.sums,0,gas.heat.length,dice()*gas.total),lx=lo[0]+(o%a+dice())*cell-px,ly=lo[1]+(Math.floor(o/a)%b+dice())*cell-py,lz=lo[2]+(Math.floor(o/(a*b))+dice())*cell-pz,d=Math.max(cell*.7,Math.hypot(lx,ly,lz)),x=lx/d,y=ly/d,z=lz/d,own=flame(gas.heat[o]),part=gas.glow*cell**3/((gas.sums[o+1]-gas.sums[o])/gas.total)/(d*d)
   let r,g,b2
   if(inGas)r=g=b2=phase(vx*x+vy*y+vz*z,inGas)
   else{if(x*gx+y*gy+z*gz<=0)continue;const c=x*nx+y*ny+z*nz;if(c<=0)continue;if(flat)r=g=b2=c/pi;else{evaluate(vx,vy,vz,x*tx+y*ty+z*tz,x*bx+y*by+z*bz,c);r=fr;g=fg;b2=fb}}
   const s=inGas?0:near;if(!(r+g+b2>0)||blocked(px+gx*s,py+gy*s,pz+gz*s,x,y,z,d-near*2))continue
   const k=part*through(px,py,pz,x,y,z,d*.999);add(Math.max(1,depth),tr*r*own[0]*k*passR,tg*g*own[1]*k*passG,tb*b2*own[2]*k*passB)
  }
 }
 // Density of picking a point on a glowing triangle, as seen from the shaded point.
 function glowDensity(t,dx,dy,dz,d){
  if(!emitters)return 0
  const o=9*t,ax=tri[o+3]-tri[o],ay=tri[o+4]-tri[o+1],az=tri[o+5]-tri[o+2],cx=tri[o+6]-tri[o],cy=tri[o+7]-tri[o+1],cz=tri[o+8]-tri[o+2]
  const x=ay*cz-az*cy,y=az*cx-ax*cz,z=ax*cy-ay*cx,size=Math.hypot(x,y,z),cos=Math.abs(x*dx+y*dy+z*dz)/size
  const {color,glow}=materials[mat[t]]
  return cos>1e-6?lum(...color)*glow/emitters.total*d*d/cos:0
 }
 const random=()=>{sampler.next();return pair[0]}

 const turnedTo=new Float64Array(3)
 function scatterIn(g,dx,dy,dz){
  const q=(1-g*g)/(1-g+2*g*dice()),c=clamp((1+g*g-q*q)/(2*g),-1,1),a=Math.sqrt(1-c*c),f=2*pi*dice(),up=Math.abs(dx)>.7,ux=up?-dz:0,uy=up?0:dz,uz=up?dx:-dy,n=1/Math.hypot(ux,uy,uz),ax=ux*n,ay=uy*n,az=uz*n,wx=dy*az-dz*ay,wy=dz*ax-dx*az,wz=dx*ay-dy*ax,k1=a*Math.cos(f),k2=a*Math.sin(f)
  const x=dx*c+ax*k1+wx*k2,y=dy*c+ay*k1+wy*k2,z=dz*c+az*k1+wz*k2,l=1/Math.hypot(x,y,z);turnedTo[0]=x*l;turnedTo[1]=y*l;turnedTo[2]=z*l
  return phase(c,g)
 }
 // The path that starts inside smoke, and how much of the pixel the smoke covers.
 let later=null,mirror=null,mist=0,mistColor=null
 function trace(ox,oy,oz,dx,dy,dz){
  R=G=B=0;later=mirror=null;mist=0
  out.ar=out.ag=out.ab=1;out.nx=out.ny=out.nz=0;out.hit=0
  follow(ox,oy,oz,dx,dy,dz,1,1,1,0)
  if(later)follow(later[0],later[1],later[2],later[3],later[4],later[5],later[7],later[8],later[9],1)
  if(mirror)follow(mirror[0],mirror[1],mirror[2],mirror[3],mirror[4],mirror[5],mirror[6],mirror[7],mirror[8],2)
  if(mist){const [r,g,b]=mistColor;out.ar+=(r-out.ar)*mist;out.ag+=(g-out.ag)*mist;out.ab+=(b-out.ab)*mist}
  out.r=R;out.g=G;out.b=B
 }
 function follow(ox,oy,oz,dx,dy,dz,tr,tg,tb,turn){
  // A mirror shows smoke as well. Only light that was scattered once goes by chance.
  let drift=0,sharp=turn!==1,direct=!turn,bsdf=0,inside=0,seen=Boolean(turn),glassy=0,gone=0,cone=0
  for(let depth=0,step=0;step<maxDepth+24;step++){
   const found=cast(ox,oy,oz,dx,dy,dz,1e9,false),ground=floor&&dy<0?(floor.y-oy)/dy:Infinity
   const onFloor=ground>1e-6&&ground<hitT
   if(gases.length){
    const end=onFloor?ground:found?hitT:1e9
    let turned=null,t=0
    if(!turn&&sharp&&!inside&&!later){
     // What the camera sees, also through glass, goes on behind the smoke. Afterwards a second path starts inside it. Each carries its share.
     const view=veil(ox,oy,oz,dx,dy,dz,end,tr,tg,tb)
     if(view){
      const {gas,clear}=view,part=1-clear;if(!step){mist=part;mistColor=gas.color}
      if(part>1e-4){
       if(clear<.002){turned=gas;t=view.t;tr*=part;tg*=part;tb*=part}
       else{later=[ox+dx*view.t,oy+dy*view.t,oz+dz*view.t,dx,dy,dz,gas,tr*part,tg*part,tb*part];tr*=clear;tg*=clear;tb*=clear}
      }
     }else{t=enter(ox,oy,oz,dx,dy,dz,end,sharp,depth,tr,tg,tb);turned=hitGas}
    }else if(turn===1&&step===0){turned=later[6];t=0}
    else{t=enter(ox,oy,oz,dx,dy,dz,end,sharp,depth,tr,tg,tb);turned=hitGas}
    if(turned){
     const {color,forward}=turned,px=ox+dx*t,py=oy+dy*t,pz=oz+dz*t
     if(!seen&&!turn){seen=true;out.nx=-dx;out.ny=-dy;out.nz=-dz;out.hit=1;if(!mist){out.ar*=color[0];out.ag*=color[1];out.ab*=color[2]}}
     tr*=color[0]*.985;tg*=color[1]*.985;tb*=color[2]*.985;direct=false
     inGas=forward;gather(depth,px,py,pz,dx,dy,dz,tr,tg,tb,true);warm(depth,px,py,pz,dx,dy,dz,tr,tg,tb,true);inGas=0
     // Smoke turns light mostly a little, as Henyey and Greenstein described.
     bsdf=scatterIn(forward,dx,dy,dz);dx=turnedTo[0];dy=turnedTo[1];dz=turnedTo[2];ox=px;oy=py;oz=pz;sharp=false;gone=0;depth++
     if(++drift>90)break
     if(drift%3)step--
     if(depth>3){const p=Math.min(.97,Math.max(tr,tg,tb));if(!(p>0)||dice()>=p)break;tr/=p;tg/=p;tb/=p}
     continue
    }
   }
   if(!found&&!onFloor){background(depth,dx,dy,dz,bsdf,sharp,tr,tg,tb,direct);break}
   const t=onFloor?ground:hitT,px=ox+dx*t,py=oy+dy*t,pz=oz+dz*t
   let material,u=0,v=0,bend=null;cone+=t*(sharp?pixelAngle:.12);cover=0
   if(inside){
    const {absorb}=materials[media[inside-1]]
    if(absorb){tr*=Math.exp(-absorb[0]*t);tg*=Math.exp(-absorb[1]*t);tb*=Math.exp(-absorb[2]*t)}
   }
   if(air&&step===0){
    // Mist between the camera and a distant surface takes on the color of the sky near the horizon.
    const clear=Math.exp(-t/air);lookUp(dx,Math.max(.03,dy),dz);add(0,sky[0]*(1-clear),sky[1]*(1-clear),sky[2]*(1-clear));tr*=clear;tg*=clear;tb*=clear
   }
   if(onFloor){
    material=floor.material;gx=nx=0;gy=ny=1;gz=nz=0;front=true
    if(backdrop){
     const away=clamp((Math.hypot(px-floor.x,pz-floor.z)-floor.inner)/(floor.outer-floor.inner)),fade=away*away*(3-2*away)
     if(fade>0){backdropAt(0);add(depth,tr*sky[0]*fade,tg*sky[1]*fade,tb*sky[2]*fade);tr*=1-fade;tg*=1-fade;tb*=1-fade;if(fade>=.999){if(!seen)out.ar=backdrop[0],out.ag=backdrop[1],out.ab=backdrop[2];break}}
    }
   }else{
    const i=hitTri,w=1-hitU-hitV;u=hitU;v=hitV
    material=materials[mat[i]];readHit()
    const ax=ex,ay=ey,az=ez,cx=hx,cy=hy,cz=hz
    front=gx*dx+gy*dy+gz*dz<0
    const n=1/(Math.hypot(nx,ny,nz)||1);nx*=n;ny*=n;nz*=n
    if(!front){gx=-gx;gy=-gy;gz=-gz}
    if(material.double?nx*dx+ny*dy+nz*dz>0:!front){nx=-nx;ny=-ny;nz=-nz}
    // A smooth normal can point away from the ray near an edge. Use the face there.
    if(!(-(nx*dx+ny*dy+nz*dz)>.01)||nx*gx+ny*gy+nz*gz<(material.double?-.2:.05)){nx=gx;ny=gy;nz=gz}
    if(material.glow>0&&!material.mapped&&(front||material.double||!material.closed)){
     let k=1
     if(!sharp&&hitCopy<0){const p=glowDensity(i,dx,dy,dz,t+gone);k=bsdf*bsdf/(bsdf*bsdf+p*p)}
     add(depth,tr*material.color[0]*material.glow*k,tg*material.color[1]*material.glow*k,tb*material.color[2]*material.glow*k)
    }
    if(material.mapped){
     const q=6*i,x=w*uv[q]+u*uv[q+2]+v*uv[q+4],y=w*uv[q+1]+u*uv[q+3]+v*uv[q+5]
     const u1=uv[q+2]-uv[q],v1=uv[q+3]-uv[q+1],u2=uv[q+4]-uv[q],v2=uv[q+5]-uv[q+1],det=u1*v2-u2*v1,size=Math.hypot(ay*cz-az*cy,az*cx-ax*cz,ax*cy-ay*cx);if(size>0){const e=ax*ax+ay*ay+az*az,g=cx*cx+cy*cy+cz*cz,f=ax*cx+ay*cy+az*cz,s2=size*size,du2=(u1*u1*g-2*u1*u2*f+u2*u2*e)/s2,dv2=(v1*v1*g-2*v1*v2*f+v2*v2*e)/s2;cover=cone*Math.sqrt(Math.max(du2,dv2,1e-12)/Math.max(.3,Math.abs(gx*dx+gy*dy+gz*dz)))}
     if(material.normal>=0){
      if(Math.abs(det)>1e-14){du[0]=(ax*v2-cx*v1)/det;du[1]=(ay*v2-cy*v1)/det;du[2]=(az*v2-cz*v1)/det;du[3]=det>0===front?-1:1;bend=du}
     }
     u=x;v=y
    }
   }
   prepare(material,dx,dy,dz,u,v,bend);if(material.uneven)age(material,px,py,pz)
   // Where a pattern glows, its bright parts give the light and its dark ones stay dark.
   if(material.glow>0&&material.mapped)add(depth,tr*cr*material.glow,tg*cg*material.glow,tb*cb*material.glow)
   if(!seen&&(!material.clear||glassy>3)){
    seen=true;out.nx=nx;out.ny=ny;out.nz=nz;out.hit=1
    out.ar*=.04+.96*cr;out.ag*=.04+.96*cg;out.ab*=.04+.96*cb
   }
   // --- Glass and liquids
   if(material.clear>0&&(material.clear>=1||random()<material.clear)){
    glassy++;let turnedBack=false
    if(!seen&&glassy===1){out.nx=nx;out.ny=ny;out.nz=nz}
    const {ior,closed}=material
    if(!closed){
     // A single sheet has no inside. Light passes straight through and takes the color once.
     const cos=clamp(-(dx*nx+dy*ny+dz*nz)),f=dielectric(cos,ior),both=2*f/(1+f)
     // The first glass in a picture shows its reflection and what lies behind it at once, without a roll of the dice.
     if(!turn&&glassy===1&&!depth){const k=2*cos;mirror=[px+gx*near,py+gy*near,pz+gz*near,dx+k*nx,dy+k*ny,dz+k*nz,tr*both,tg*both,tb*both];tr*=cr*(1-both);tg*=cg*(1-both);tb*=cb*(1-both);gx=-gx;gy=-gy;gz=-gz}
     else if(random()<both){const k=2*cos;dx+=k*nx;dy+=k*ny;dz+=k*nz;direct=false;turnedBack=true}
     else{tr*=cr;tg*=cg;tb*=cb;gx=-gx;gy=-gy;gz=-gz}
    }else{
     const id=mat[hitTri]
     let outer=1,at=-1
     for(let k=0;k<inside;k++)if(media[k]===id)at=k
     if(front)outer=(inside?materials[media[inside-1]].ior:1)
     else{const next=at===inside-1?inside-2:inside-1;outer=next>=0?materials[media[next]].ior:1}
     const from=front?outer:ior,to=front?ior:outer,eta=to/from
     let mx=nx,my=ny,mz=nz
     frame()
     if(rough>.05){
      sampler.next()
      const vx=-(dx*tx+dy*ty+dz*tz),vy=-(dx*bx+dy*by+dz*bz),vz=Math.max(1e-4,-(dx*nx+dy*ny+dz*nz))
      facet(vx,vy,vz,alpha,pair[0],pair[1])
      mx=m[0]*tx+m[1]*bx+m[2]*nx;my=m[0]*ty+m[1]*by+m[2]*ny;mz=m[0]*tz+m[1]*bz+m[2]*nz
     }
     const cos=clamp(-(dx*mx+dy*my+dz*mz)),f=eta===1?0:dielectric(cos,eta),split=!turn&&glassy===1&&!depth&&front&&f>0&&f<1
     if(split){
      const k=2*cos,x=dx+k*mx,y=dy+k*my,z=dz+k*mz;if(x*gx+y*gy+z*gz>0)mirror=[px+gx*near,py+gy*near,pz+gz*near,x,y,z,tr*f,tg*f,tb*f];tr*=1-f;tg*=1-f;tb*=1-f
     }
     if(!split&&random()<f){
      const k=2*cos;dx+=k*mx;dy+=k*my;dz+=k*mz
      if(front||sharp)direct=false
      turnedBack=true
      if(dx*gx+dy*gy+dz*gz<=0)break
     }else{
      const k=cos/eta-Math.sqrt(Math.max(0,1-(1-cos*cos)/(eta*eta)))
      dx=dx/eta+k*mx;dy=dy/eta+k*my;dz=dz/eta+k*mz
      const n=1/Math.hypot(dx,dy,dz);dx*=n;dy*=n;dz*=n
      if(dx*gx+dy*gy+dz*gz>=0)break
      gx=-gx;gy=-gy;gz=-gz
      if(front){if(inside<8)media[inside++]=id}
      else if(at>=0){for(let q=at;q<inside-1;q++)media[q]=media[q+1];inside--}
     }
     if(rough>.05&&Math.abs(dx*nx+dy*ny+dz*nz)>1e-4)tr*=1/(1+lambda(Math.abs(dx*nx+dy*ny+dz*nz),alpha2)),tg*=1/(1+lambda(Math.abs(dx*nx+dy*ny+dz*nz),alpha2)),tb*=1/(1+lambda(Math.abs(dx*nx+dy*ny+dz*nz),alpha2))
    }
    ox=px+gx*near;oy=py+gy*near;oz=pz+gz*near
    // Light that went straight through a thin sheet was already asked for when the last surface looked for lamps.
    if(material.thin&&!turnedBack)gone+=t;else{sharp=true;gone=0}
    if(step>8){const p=Math.min(.95,Math.max(tr,tg,tb));if(random()>=p)break;tr/=p;tg/=p;tb/=p}
    continue
   }
   direct=false
   if(depth>=maxDepth)break
   frame()
   const vx=-(dx*tx+dy*ty+dz*tz),vy=-(dx*bx+dy*by+dz*bz),vz=Math.max(1e-4,-(dx*nx+dy*ny+dz*nz))
   choose(vz)
   // --- Light that wanders below the surface of skin, wax or marble
   if(material.scatter&&random()>=pSpec+pCoat){
    const under=(1-seeSpec)*(1-seeCoat)/(1-pSpec-pCoat)
    if(!wander(material,px,py,pz))break
    tr*=walk[3]*under;tg*=walk[4]*under;tb*=walk[5]*under
    gather(depth,walk[0],walk[1],walk[2],0,0,1,tr,tg,tb,true);if(gases.length)warm(depth,walk[0],walk[1],walk[2],0,0,1,tr,tg,tb,true)
    sampler.next()
    const r=Math.sqrt(pair[0]),phi=2*pi*pair[1],a=r*Math.cos(phi),b=r*Math.sin(phi),z=Math.sqrt(Math.max(0,1-r*r))
    frame()
    dx=a*tx+b*bx+z*nx;dy=a*ty+b*by+z*ny;dz=a*tz+b*bz+z*nz;bsdf=z/pi
    ox=walk[0]+gx*near;oy=walk[1]+gy*near;oz=walk[2]+gz*near
   }else{
    if(material.scatter){
     // Only the shiny layers are left here.
     const p=pSpec+pCoat;tr/=p;tg/=p;tb/=p
     const keep=[cr,cg,cb,seeSpec];cr=cg=cb=0;pCoat/=p;pSpec=1-pCoat
     gather(depth,px,py,pz,vx,vy,vz,tr,tg,tb,false);if(gases.length)warm(depth,px,py,pz,vx,vy,vz,tr,tg,tb,false)
     if(!bounce(vx,vy,vz))break
     ;[cr,cg,cb]=keep
    }else{
     gather(depth,px,py,pz,vx,vy,vz,tr,tg,tb,false);if(gases.length)warm(depth,px,py,pz,vx,vy,vz,tr,tg,tb,false)
     if(!bounce(vx,vy,vz))break
    }
    tr*=fr/density;tg*=fg/density;tb*=fb/density;bsdf=density
    dx=lx*tx+ly*bx+lz*nx;dy=lx*ty+ly*by+lz*ny;dz=lx*tz+ly*bz+lz*nz
    if(dx*gx+dy*gy+dz*gz<=0)break
    ox=px+gx*near;oy=py+gy*near;oz=pz+gz*near
   }
   sharp=false;gone=0;depth++
   if(depth>2){const p=Math.min(.95,Math.max(tr,tg,tb));if(!(p>0)||random()>=p)break;tr/=p;tg/=p;tb/=p}
  }
 }
 let lx=0,ly=0,lz=0
 function bounce(vx,vy,vz){
  sampler.next()
  let u=pair[0]
  const v=pair[1]
  if(u<pCoat+pSpec){
   const shiny=u<pCoat;u=shiny?u/pCoat:(u-pCoat)/pSpec
   facet(vx,vy,vz,shiny?coatRough*coatRough:alpha,u,v)
   const k=2*(vx*m[0]+vy*m[1]+vz*m[2]);lx=k*m[0]-vx;ly=k*m[1]-vy;lz=k*m[2]-vz
  }else{
   u=(u-pCoat-pSpec)/(1-pCoat-pSpec)
   const r=Math.sqrt(u),phi=2*pi*v;lx=r*Math.cos(phi);ly=r*Math.sin(phi);lz=Math.sqrt(Math.max(0,1-u))
  }
  if(lz<=1e-6)return false
  evaluate(vx,vy,vz,lx,ly,lz)
  return density>0
 }

 // Random walk below the surface. Colors and distances are matched to the wanted look after Chiang et al. (2016).
 const walk=new Float64Array(6)
 function wander(material,px,py,pz){
  const {scatter}=material,albedo=[cr,cg,cb].map(c=>clamp(c,.001,.999)),single=albedo.map(a=>1-Math.exp(-5.09406*a+2.61188*a*a-4.31805*a**3)),sigma=albedo.map((a,k)=>1/(scatter[k]/(1.9-a+3.5*(a-.8)**2)))
  frame();sampler.next()
  const r=Math.sqrt(pair[0]),phi=2*pi*pair[1],a=r*Math.cos(phi),b=r*Math.sin(phi),z=Math.sqrt(1-r*r)
  // Start far closer to the surface than the light travels, or the short-lived colors would be lost at once.
  const skin=Math.max(3e-7,Math.min(near,.03*Math.min(...scatter)));let dx=a*tx+b*bx-z*nx,dy=a*ty+b*by-z*ny,dz=a*tz+b*bz-z*nz,x=px-gx*skin,y=py-gy*skin,q=pz-gz*skin,wr=1,wg=1,wb=1
  for(let i=0;i<2000;i++){
   // One color picks the distance and all three share the result.
   const total=wr+wg+wb,pr=wr/total,pg=wg/total,pb=wb/total,pick=dice(),s=pick<pr?sigma[0]:pick<pr+pg?sigma[1]:sigma[2]
   const t=-Math.log(1-dice())/s,hit=cast(x,y,q,dx,dy,dz,t,false),d=hit?hitT:t
   const e0=Math.exp(-sigma[0]*d),e1=Math.exp(-sigma[1]*d),e2=Math.exp(-sigma[2]*d)
   x+=dx*d;y+=dy*d;q+=dz*d
   if(hit){
    const p=pr*e0+pg*e1+pb*e2
    wr*=e0/p;wg*=e1/p;wb*=e2/p
    readHit()
    if(gx*dx+gy*dy+gz*dz<0){gx=-gx;gy=-gy;gz=-gz}
    let n=nx*gx+ny*gy+nz*gz
    if(n<.05){nx=gx;ny=gy;nz=gz}else{n=1/Math.hypot(nx,ny,nz);nx*=n;ny*=n;nz*=n}
    walk[0]=x;walk[1]=y;walk[2]=q;walk[3]=wr;walk[4]=wg;walk[5]=wb
    return true
   }
   const p=pr*sigma[0]*e0+pg*sigma[1]*e1+pb*sigma[2]*e2
   wr*=single[0]*sigma[0]*e0/p;wg*=single[1]*sigma[1]*e1/p;wb*=single[2]*sigma[2]*e2/p
   const best=Math.max(wr,wg,wb)
   if(i>12){if(dice()>=best)return false;wr/=best;wg/=best;wb/=best}
   const c=1-2*dice(),f=2*pi*dice(),k=Math.sqrt(1-c*c)
   dx=k*Math.cos(f);dy=k*Math.sin(f);dz=c
  }
  return false
 }
 return {trace,out,sampler,seed}
}
// Render rows y0..y1 into shared pictures. Every pixel goes on from the samples it has to the number in `plan`.
export function renderRows(scene,tracer,y0,y1,{color,albedo,normal,mean,square,taken,plan}){
 const {width,height,camera,salt=1}=scene,{trace,out,sampler,seed}=tracer,{pair}=sampler,{origin,right,up,back,halfWidth,halfHeight,lens,focus}=camera
 let done=0
 for(let y=y0;y<y1;y++)for(let x=0;x<width;x++){
  const i=y*width+x,from=taken[i],to=plan[i]
  if(to<=from)continue
  let r=color[3*i]*from,g=color[3*i+1]*from,b=color[3*i+2]*from,ar=albedo[3*i]*from,ag=albedo[3*i+1]*from,ab=albedo[3*i+2]*from,nx=normal[3*i]*from,ny=normal[3*i+1]*from,nz=normal[3*i+2]*from,average=mean[i],sum=square[i]
  for(let s=from;s<to;s++){
   sampler.start(i,s,salt);seed(i^Math.imul(salt,0x3c6ef372),s);sampler.next()
   // A tent filter over two pixels softens edges.
   const tent=u=>u<.5?Math.sqrt(2*u)-1:1-Math.sqrt(2-2*u),sx=((x+.5+tent(pair[0]))/width*2-1)*halfWidth,sy=(1-(y+.5+tent(pair[1]))/height*2)*halfHeight
   let dx=right[0]*sx+up[0]*sy-back[0],dy=right[1]*sx+up[1]*sy-back[1],dz=right[2]*sx+up[2]*sy-back[2],ox=origin[0],oy=origin[1],oz=origin[2]
   if(lens>0){
    sampler.next()
    const q=lens*Math.sqrt(pair[0]),phi=2*pi*pair[1],a=q*Math.cos(phi),c=q*Math.sin(phi),mx=right[0]*a+up[0]*c,my=right[1]*a+up[1]*c,mz=right[2]*a+up[2]*c
    ox+=mx;oy+=my;oz+=mz;dx=dx*focus-mx;dy=dy*focus-my;dz=dz*focus-mz
   }
   const n=1/Math.hypot(dx,dy,dz)
   trace(ox,oy,oz,dx*n,dy*n,dz*n)
   r+=out.r;g+=out.g;b+=out.b;ar+=out.ar;ag+=out.ag;ab+=out.ab;nx+=out.nx;ny+=out.ny;nz+=out.nz
   const l=lum(out.r,out.g,out.b),delta=l-average
   average+=delta/(s+1);sum+=delta*(l-average)
  }
  const n=1/to
  color[3*i]=r*n;color[3*i+1]=g*n;color[3*i+2]=b*n;albedo[3*i]=ar*n;albedo[3*i+1]=ag*n;albedo[3*i+2]=ab*n;normal[3*i]=nx*n;normal[3*i+1]=ny*n;normal[3*i+2]=nz*n
  mean[i]=average;square[i]=sum;taken[i]=to;done+=to-from
 }
 return done
}
