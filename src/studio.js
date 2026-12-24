import * as T from 'three'
import {build,dropHidden} from './core.js'
import {viewedFrom,withSetting} from './setting.js'
import {drawVolumes,readVolume} from './volume.js'
import {animateModel,ensureRig} from './rig.js'
import {png} from './pixels.js'
import {texture} from './surface.js'
import {physical} from './looks.js'
import {hasMaps,materialMaps,samplerOf} from './maps.js'
const vec=(...v)=>new T.Vector3(...v),clamp=v=>Math.max(0,Math.min(1,v)),pi=Math.PI
const rgb=hex=>new T.Color(hex).toArray()
const norm=a=>vec(...a).normalize()
const axis=(a,b)=>vec().crossVectors(a,b).normalize()
function basis(dir){
 const z=dir,x=axis(Math.abs(dir.y)>.99999?vec(0,0,-1):vec(0,1,0),z)
 return {x,y:axis(z,x),z}
}
function readMaps(settings,images){
 if(!hasMaps(settings))return {maps:false}
 const {color,normal,surface}=materialMaps(settings,images),{alpha,width,height}=color||{}
 return {maps:true,image:samplerOf(color,true),relief:samplerOf(normal,false),orm:samplerOf(surface,false),baked:Boolean(settings.pattern),
  // Only the parts of a decal that are painted cover what lies behind them.
  cut:alpha&&settings.decal?(u,v)=>alpha[Math.min(height-1,Math.max(0,Math.floor(v*height)))*width+Math.min(width-1,Math.max(0,Math.floor(u*width)))]<128:null}
}
// Texture units per model unit, from the areas of all triangles.
function textureDensity({pos,uv,index,N}){
 if(!uv)return 0
 let flat=0,solid=0
 const count=index?index.length:N
 for(let t=0;t<count;t+=3){
  const [a,b,c]=[0,1,2].map(k=>index?index[t+k]:t+k)
  flat+=Math.abs((uv[2*b]-uv[2*a])*(uv[2*c+1]-uv[2*a+1])-(uv[2*c]-uv[2*a])*(uv[2*b+1]-uv[2*a+1]))
  const u=[0,1,2].map(k=>pos[3*b+k]-pos[3*a+k]),v=[0,1,2].map(k=>pos[3*c+k]-pos[3*a+k])
  solid+=Math.hypot(u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0])
 }
 return solid?Math.sqrt(flat/solid):0
}
// Matrices of all copies in the scaled scene, 12 numbers each, with a sphere around each copy.
function placements(object,center,scale){
 object.geometry.computeBoundingSphere()
 const {center:middle,radius}=object.geometry.boundingSphere,count=object.count,rows=new Float32Array(12*count),balls=new Float32Array(4*count),matrix=new T.Matrix4(),p=vec()
 for(let i=0;i<count;i++){
  object.getMatrixAt(i,matrix)
  const e=matrix.elements,grow=Math.max(Math.hypot(e[0],e[1],e[2]),Math.hypot(e[4],e[5],e[6]),Math.hypot(e[8],e[9],e[10]))
  for(let r=0;r<3;r++)for(let k=0;k<4;k++)rows[12*i+4*r+k]=scale*(e[4*k+r]-(k===3?center.getComponent(r):0))
  p.copy(middle).applyMatrix4(matrix).sub(center).multiplyScalar(scale).toArray(balls,4*i);balls[4*i+3]=radius*grow*scale
 }
 return {count,rows,balls}
}
function meshData(scene,pose){
 const m=build(scene)
 let runtime
 try{
  if(pose){
   ensureRig(scene.motion?.clips.length,'This scene has no clips')
   runtime=animateModel(m,scene.motion)
   runtime.pose(pose.clip,pose.time)
   runtime.bakeSkinned()
  }
  dropHidden(m.root)
  const b=pose&&!scene.nodes.some(n=>n.copies)?new T.Box3().setFromObject(m.root,true):m.box(m.root),c=b.getCenter(vec()),scale=2/b.getSize(vec()).length()
  if(!Number.isFinite(scale))throw Error('No measurable geometry')
  const list=[],surfaces=[],volumes=[]
  m.root.traverse(o=>{
   if(!o.isMesh)return
   if(o.userData.vormoVolume){
    if(!o.userData.vormoVolume.skip){const box=new T.Box3().setFromObject(o),pos=[];for(let k=0;k<8;k++)pos.push((k&1?box.min.x:box.max.x)-c.x,(k&2?box.min.y:box.max.y)-c.y,(k&4?box.min.z:box.max.z)-c.z);volumes.push({name:o.name,pos:pos.map(q=>q*scale),screen:new Float32Array(24),...readVolume(o.userData.vormoVolume,c.toArray(),scale)})}
    return
   }
   const p=o.geometry.attributes.position,n=o.geometry.attributes.normal,u=o.geometry.attributes.uv
   const index=o.geometry.index?.array||null,N=p.count
   let pos=new Float32Array(3*N),normal=new Float32Array(3*N)
   const nm=new T.Matrix3().getNormalMatrix(o.matrixWorld),v=vec()
   const copies=o.isInstancedMesh?placements(o,c,scale):null
   for(let i=0;i<N;i++){
    // A copied mesh keeps its own coordinates. Each copy is placed while it is drawn.
    if(copies)v.fromBufferAttribute(p,i).toArray(pos,i*3)
    else v.fromBufferAttribute(p,i).applyMatrix4(o.matrixWorld).sub(c).multiplyScalar(scale).toArray(pos,i*3)
    v.fromBufferAttribute(n,i).applyNormalMatrix(nm).toArray(normal,i*3)
   }
   const mtl=o.material,style=scene.presentation?.finishes?.[o.name],id=surfaces.length
   const settings=scene.presentation?.surfaces?.[o.name]||{}
   const angle=(settings.grain_angle||0)*Math.PI/180
   surfaces.push({color:mtl.color.toArray(),metal:mtl.metalness,rough:mtl.roughness,glow:mtl.emissiveIntensity,
    ...readMaps(settings,scene.images),clear:settings.clear??physical[style]?.clear??0,
    tex:texture(style,settings),style,bump:settings.bump??1,anisotropy:settings.anisotropy??(style==='brushed'?.6:0),cos:Math.cos(angle),sin:Math.sin(angle)})
   list.push({name:o.name,pos,normal,uv:u?.array,index,N,id,doubleSided:o.userData.vormoDoubleSided,screen:new Float32Array(3*N),copies})
  })
  return {list,surfaces,volumes,floor:(b.min.y-c.y)*scale,center:c.clone(),unit:scale}
 }finally{runtime?.dispose();m.dispose()}
}
// An orthographic camera and the shadow cameras use the exact same vertex transforms.
function project(list,b){
 let left=Infinity,right=-Infinity,top=-Infinity,bottom=Infinity
 for(let {pos,screen:s,copies} of list){
  if(copies){
   const {count,balls}=copies
   for(let i=0;i<count;i++){
    const x=balls[4*i],y=balls[4*i+1],z=balls[4*i+2],r=balls[4*i+3],u=x*b.x.x+y*b.x.y+z*b.x.z,v=x*b.y.x+y*b.y.y+z*b.y.z
    if(u-r<left)left=u-r;if(u+r>right)right=u+r;if(v-r<bottom)bottom=v-r;if(v+r>top)top=v+r
   }
   continue
  }
  for(let i=0;i<s.length;i+=3){
   let x=pos[i],y=pos[i+1],z=pos[i+2],u=x*b.x.x+y*b.x.y+z*b.x.z,v=x*b.y.x+y*b.y.y+z*b.y.z
   s[i]=u;s[i+1]=v;s[i+2]=x*b.z.x+y*b.z.y+z*b.z.z
   if(u<left)left=u;if(u>right)right=u;if(v<bottom)bottom=v;if(v>top)top=v
  }
 }
 return {left,right,top,bottom}
}
// Draw every copy of a mesh. Copies outside the picture are skipped, and tiny ones become a single dot.
function rasterCopies(item,basis,w,h,ox,oy,k,depth,buf,surfaces){
 const {copies:{count,rows,balls},pos,normal,N,id}=item,placed={...item,copies:null,pos:item.placedPos??=new Float32Array(3*N),normal:item.placedNormal??=new Float32Array(3*N)},{x:bx,y:by,z:bz}=basis
 for(let i=0;i<count;i++){
  const o=12*i,cx=balls[4*i],cy=balls[4*i+1],cz=balls[4*i+2],r=balls[4*i+3]*k,u=ox+k*(cx*bx.x+cy*bx.y+cz*bx.z),v=oy-k*(cx*by.x+cy*by.y+cz*by.z)
  if(u+r<0||u-r>=w||v+r<0||v-r>=h)continue
  if(r<.6){
   const px=Math.round(u),py=Math.round(v),z=cx*bz.x+cy*bz.y+cz*bz.z,at=py*w+px
   if(px>=0&&px<w&&py>=0&&py<h&&z>depth[at]){depth[at]=z;if(buf){buf.id[at]=id;buf.nx[at]=0;buf.ny[at]=1;buf.nz[at]=0}}
   continue
  }
  const [a,b,c,d,e,f,g,q,l,m,n,t]=rows.subarray(o,o+12),P=placed.pos,M=placed.normal,s=placed.screen
  for(let j=0;j<3*N;j+=3){
   const x=pos[j],y=pos[j+1],z=pos[j+2],X=a*x+b*y+c*z+d,Y=e*x+f*y+g*z+q,Z=l*x+m*y+n*z+t
   P[j]=X;P[j+1]=Y;P[j+2]=Z;s[j]=X*bx.x+Y*bx.y+Z*bx.z;s[j+1]=X*by.x+Y*by.y+Z*by.z;s[j+2]=X*bz.x+Y*bz.y+Z*bz.z
  }
  if(buf){
   // Normals turn with the copy and lean against its stretching.
   const sx=1/(a*a+e*e+l*l),sy=1/(b*b+f*f+m*m),sz=1/(c*c+g*g+n*n)
   for(let j=0;j<3*N;j+=3){const x=normal[j]*sx,y=normal[j+1]*sy,z=normal[j+2]*sz;M[j]=a*x+b*y+c*z;M[j+1]=e*x+f*y+g*z;M[j+2]=l*x+m*y+n*z}
  }
  rasterMeshes([placed],w,h,ox,oy,k,depth,buf,surfaces)
 }
}
function raster(list,w,h,ox,oy,k,depth,buf,surfaces,basis){
 depth.fill(-Infinity)
 rasterMeshes(list.filter(item=>!item.copies),w,h,ox,oy,k,depth,buf,surfaces)
 for(const item of list)if(item.copies)rasterCopies(item,basis,w,h,ox,oy,k,depth,buf,surfaces)
}
function rasterMeshes(list,w,h,ox,oy,k,depth,buf,surfaces){
 for(const {screen:s,pos,index,N,normal:n,uv,id,doubleSided} of list){
  const cut=surfaces?.[id].cut
  for(let i=0;i<s.length;i+=3){s[i]=ox+k*s[i];s[i+1]=oy-k*s[i+1]}
  const len=index?index.length:N
  for(let t=0;t<len;t+=3){
   const a=index?index[t]*3:t*3,b=index?index[t+1]*3:a+3,c=index?index[t+2]*3:a+6
   const ax=s[a],ay=s[a+1],bx=s[b],by=s[b+1],cx=s[c],cy=s[c+1],dx=bx-ax,dy=by-ay,ex=cx-ax,ey=cy-ay
   const det=dx*ey-dy*ex
   if(Math.abs(det)<1e-8||buf&&det>0&&!doubleSided)continue
   const facing=det>0?-1:1
   const x0=Math.max(0,Math.ceil(Math.min(ax,bx,cx))),x1=Math.min(w-1,Math.floor(Math.max(ax,bx,cx)))
   const y0=Math.max(0,Math.ceil(Math.min(ay,by,cy))),y1=Math.min(h-1,Math.floor(Math.max(ay,by,cy)))
   const inv=1/det,du=ey*inv,dv=-dy*inv,ba=s[b+2]-s[a+2],ca=s[c+2]-s[a+2]
   let tx=0,ty=0,tz=0,hand=1
   const ai=a/3*2,bi=b/3*2,ci=c/3*2
   if(buf&&uv){
    const du1=uv[bi]-uv[ai],dv1=uv[bi+1]-uv[ai+1],du2=uv[ci]-uv[ai],dv2=uv[ci+1]-uv[ai+1]
    const uvDet=du1*dv2-du2*dv1
    if(Math.abs(uvDet)>1e-10){
     tx=((pos[b]-pos[a])*dv2-(pos[c]-pos[a])*dv1)/uvDet
     ty=((pos[b+1]-pos[a+1])*dv2-(pos[c+1]-pos[a+1])*dv1)/uvDet
     tz=((pos[b+2]-pos[a+2])*dv2-(pos[c+2]-pos[a+2])*dv1)/uvDet
     // 1 when the image is seen upright from outside, -1 when it is mirrored.
     hand=uvDet*facing*(dx*ey-dy*ex)>0?1:-1
    }
   }
   for(let y=y0;y<=y1;y++){
    let u=((x0-ax)*ey-(y-ay)*ex)*inv,v=((y-ay)*dx-(x0-ax)*dy)*inv
    for(let x=x0,i=y*w+x0;x<=x1;x++,i++,u+=du,v+=dv){
     if(u<-.000001||v<-.000001||u+v>1.000001)continue
     const z=s[a+2]+u*ba+v*ca
     if(z<=depth[i])continue
     if(cut&&cut((1-u-v)*uv[ai]+u*uv[bi]+v*uv[ci],(1-u-v)*uv[ai+1]+u*uv[bi+1]+v*uv[ci+1]))continue
     depth[i]=z
     if(!buf)continue
     const m=1-u-v
     buf.id[i]=id
     const vx=m*n[a]+u*n[b]+v*n[c],vy=m*n[a+1]+u*n[b+1]+v*n[c+1],vz=m*n[a+2]+u*n[b+2]+v*n[c+2],V=buf.cam?.z
     // Thin sheets such as hair carry their own direction. Turn it toward the viewer, whichever side is seen.
     const seen=doubleSided&&V?vx*V.x+vy*V.y+vz*V.z<0?-1:1:facing
     buf.nx[i]=seen*vx;buf.ny[i]=seen*vy;buf.nz[i]=seen*vz
     if(uv){
      buf.tx[i]=tx;buf.ty[i]=ty;buf.tz[i]=tz;buf.hand[i]=hand
      buf.u[i]=m*uv[ai]+u*uv[bi]+v*uv[ci];buf.v[i]=m*uv[ai+1]+u*uv[bi+1]+v*uv[ci+1]
     }
    }
   }
  }
 }
}
function camera(cam,angle){
 if(angle==='front')return vec(0,0,1)
 if(angle==='side')return vec(1,0,0)
 if(angle==='top')return vec(0,1,0)
 let [a,b]=cam.map(x=>x*pi/180)
 return vec(Math.sin(a)*Math.cos(b),Math.sin(b),Math.cos(a)*Math.cos(b))
}
function gbuffer(list,w,h,cam,floor,focus,surfaces,drawn=null,eye=null,volumes=[],room=1){
 const length=w*h,g={w,h,cam}
 for(let s of ['depth','nx','ny','nz','tx','ty','tz','hand','u','v','x','y','z','ao'])g[s]=new Float32Array(length)
 g.id=new Int16Array(length).fill(-1)
 const whole=project([...list,...volumes],cam),{left,right,top,bottom}=focus?project([...list,...volumes].filter(item=>focus.includes(item.name)),cam):whole
 let k=Math.min(w*.78/(right-left),h*.79/(top-bottom))/room,ox=w*.5-k*(left+right)*.5,oy=h*.484+k*(top+bottom)*.5
 // A camera inside the scene: the preview has no perspective, but shows what that camera sees around its target.
 if(eye){const [from,to]=eye.points;k=w/(from.distanceTo(to)*36/eye.lens);ox=w*.5-k*to.dot(cam.x);oy=h*.5+k*to.dot(cam.y)}
 g.k=k
 raster(drawn||list,w,h,ox,oy,k,g.depth,g,surfaces,cam)
 g.ox=ox;g.oy=oy
 // Extend projection rays to a matte studio floor and fading horizon.
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const i=y*w+x,p=(x-ox)/k,q=(oy-y)/k
  if(g.id[i]===-1){
   let z=cam.z.y>.001?(floor-p*cam.x.y-q*cam.y.y)/cam.z.y:-1e3
   g.ny[i]=1;g.depth[i]=z
   if(Math.abs(z)>4)g.id[i]=-2
  }
  const z=g.depth[i]
  g.x[i]=p*cam.x.x+q*cam.y.x+z*cam.z.x
  g.y[i]=p*cam.x.y+q*cam.y.y+z*cam.z.y
  g.z[i]=p*cam.x.z+q*cam.y.z+z*cam.z.z
  const inv=1/(Math.sqrt(g.nx[i]**2+g.ny[i]**2+g.nz[i]**2)||1)
  g.nx[i]*=inv;g.ny[i]*=inv;g.nz[i]*=inv
 }
 return g
}
function occlusion(g,samples){
 const {w,h,x,y,z,nx,ny,nz,id,k}=g,out=g.ao
 let kernel=[]
 for(let j=0;j<samples;j++){
  let a=j*2.399963,r=1.5+.18*k*((j+.5)/samples)**2
  kernel.push([Math.round(r*Math.cos(a)),Math.round(r*Math.sin(a))])
 }
 for(let i=0;i<id.length;i++){
  if(id[i]===-2)continue
  let sum=0
  const col=i%w
  for(let j=0;j<samples;j++){
   const [dxPixel,dyPixel]=kernel[j]
   if(col+dxPixel<0||col+dxPixel>=w)continue
   let p=i+dxPixel+dyPixel*w
   if(p<0||p>=x.length||id[p]===-2)continue
   let dx=x[p]-x[i],dy=y[p]-y[i],dz=z[p]-z[i],sq=dx*dx+dy*dy+dz*dz
   if(sq>.04||sq<1e-9)continue
   let dot=nx[i]*dx+ny[i]*dy+nz[i]*dz
   if(dot>0)sum+=Math.max(0,dot/Math.sqrt(sq)-.035)*(1-5*Math.sqrt(sq))
  }
  out[i]=Math.exp(-4.1*sum/samples)
 }
}
function blur(a,w,h,rad,g=null){
 const b=new Float32Array(a.length)
 for(let pass=0;pass<2;pass++){
  let src=pass?b:a,dst=pass?a:b,step=pass?w:1,max=pass?h:w
  for(let i=0;i<a.length;i++){
   const index=pass?Math.floor(i/w):i%w
   let sum=0,count=0
   for(let d=-Math.min(rad,index);d<=Math.min(rad,max-index-1);d++){
    const j=i+d*step
    if(g&&(g.id[j]!==g.id[i]||Math.abs(g.depth[j]-g.depth[i])>.08))continue
    sum+=src[j];count++
   }
   dst[i]=sum/count
  }
 }
}
function visibility(list,g,l,mode,samples,res){
 const {x,y,z,nx,ny,nz,id}=g,vis=new Float32Array(x.length)
 if(mode==='off'||l.power===0)return vis.fill(1)
 if(mode==='hard')samples=1
 const map=new Float32Array(res*res),k=(res-4)*.5,half=(res-1)*.5,f=1/samples
 const base=basis(l.dir)
 for(let s=0;s<samples;s++){
  let theta=s*2.399963,radius=samples===1?0:l.size*Math.sqrt((s+.5)/samples)
  const n=l.dir.clone().addScaledVector(base.x,Math.cos(theta)*radius).addScaledVector(base.y,Math.sin(theta)*radius).normalize()
  const b=basis(n),p=b.x,q=b.y
  project(list,b);raster(list,res,res,half,half,k,map,null,null,b)
  for(let i=0;i<vis.length;i++){
   if(id[i]===-2){vis[i]=1;continue}
   let ax=x[i],ay=y[i],az=z[i]
   let u=(half+.5+k*(ax*p.x+ay*p.y+az*p.z))|0,v=(half+.5-k*(ax*q.x+ay*q.y+az*q.z))|0
   if(u<0||u>=res||v<0||v>=res){vis[i]+=f;continue}
   const d=map[u+v*res]-ax*n.x-ay*n.y-az*n.z
   const dot=nx[i]*n.x+ny[i]*n.y+nz[i]*n.z
   if(d<(.52+.76*Math.sqrt(Math.max(0,1-dot*dot))/Math.max(.08,Math.abs(dot)))/k)vis[i]+=f
  }
 }
 if(samples>1)blur(vis,g.w,g.h,Math.max(1,Math.round(g.w/410)),g)
 return vis
}
export function film(v){
 v=Math.max(0,v)
 const curve=clamp((v*(2.51*v+.03))/(v*(2.43*v+.59)+.14))
 return curve<.0031308?12.92*curve:1.055*Math.pow(curve,1/2.4)-.055
}
function report(g,bytes,stage,lights,histogram){
 let count=0,dark=0,hot=0,sum=0,squared=0
 for(let i=0;i<g.id.length;i++)if(g.id[i]>=0){
  const l=(bytes[3*i]*.2126+bytes[3*i+1]*.7152+bytes[3*i+2]*.0722)/255
  count++;sum+=l;squared+=l*l;if(l<.05)dark++;if(l>.98)hot++
 }
 const suggestions=[],suggestedEdits=[]
 function percentile(q){
  let n=0
  for(let i=0;i<histogram.length;i++){
   n+=histogram[i];if(n>=q*count)return (i+.5)/4-24
  }
  return 8
 }
 function exposureEdit(stops){
  const value=Math.max(-8,Math.min(8,Math.round(stops*4)/4))
  if(value===stage.exposure)return null
  suggestedEdits.push({setting:'exposure',value})
  return value
 }
 const mean=sum/Math.max(count,1),contrast=Math.sqrt(Math.max(0,squared/Math.max(count,1)-mean*mean))
 if(!count)suggestions.push('No visible subject. Check dimensions and camera direction.')
 else{
  if(hot/count>.055){
   const value=exposureEdit(Math.min(stage.exposure-.5,Math.log2(1.65)-percentile(.95)))
   suggestions.push('Bright highlights cover more than 5.5% of the subject. '+(value===null?'Lower the key or rim power.':'Try exposure '+value+'.'))
  }else if(dark/count>.42){
   const value=exposureEdit(Math.max(stage.exposure+.5,Math.log2(.16)-percentile(.7)))
   suggestions.push('Deep shadows cover more than 42% of the subject. Raise fill power'+(value===null?'.':' or try exposure '+value+'.'))
  }
  if(contrast<.065)suggestions.push('Low luminance contrast. Try a more oblique key or a contrasting rim.')
  if(count/g.id.length<.07)suggestions.push('Subject covers less than 7% of frame. Try another camera angle.')
 }
 if(!lights.some(l=>l.power>0))suggestions.push('All direct lights are off. Try light key power 3.')
 const f=n=>Math.round(n*1000)/1000
 return {look:stage.look,shadows:stage.shadows,resolution:[g.w,g.h],subjectCoverage:f(count/g.id.length),meanLuma:f(mean),lumaStdDev:f(contrast),darkFraction:f(dark/(count||1)),highlightFraction:f(hot/(count||1)),suggestedEdits,suggestions}
}

function shade(g,surfaces,stage,lights){
 const {w,h,x,z,id,cam}=g,V=cam.z,bytes=Buffer.alloc(w*h*3)
 const ground=rgb(stage.ground),exposure=2**stage.exposure
 const backdrop={color:ground,rough:.76,metal:0,glow:0}
 const linear=[0,0,0],paint=[0,0,0],bent=[0,0,0],histogram=new Uint32Array(128)
 for(let i=0;i<w*h;i++){
  const floor=id[i]<0,m=floor?backdrop:surfaces[id[i]]
  let nx=g.nx[i],ny=g.ny[i],nz=g.nz[i],rough=m.rough,tint=1,metal=m.metal,ao=g.ao[i]
  const sx=i%w/w-.5,sy=Math.floor(i/w)/h-.5
  let tx=0,ty=0,tz=0,bx=0,by=0,bz=0
  if(m.tex||m.anisotropy||m.relief){
   tx=g.tx[i];ty=g.ty[i];tz=g.tz[i]
   const dot=tx*nx+ty*ny+tz*nz
   tx-=dot*nx;ty-=dot*ny;tz-=dot*nz
   let len=Math.hypot(tx,ty,tz)
   if(len<1e-8){
    tx=Math.abs(ny)>.9?1:nz;ty=0;tz=Math.abs(ny)>.9?0:-nx
    len=Math.hypot(tx,ty,tz)||1
   }
   tx/=len;ty/=len;tz/=len
   bx=ny*tz-nz*ty;by=nz*tx-nx*tz;bz=nx*ty-ny*tx
  }
  if(m.tex){
   const {N,slopes,texels}=m.tex,j=(((g.u[i]*N)|0)&(N-1))+N*(((g.v[i]*N)|0)&(N-1))
   tint=texels[j];rough*=1-.28*tint
   const a=slopes[j*2]*m.bump,b=slopes[j*2+1]*m.bump
   nx+=a*tx+b*bx;ny+=a*ty+b*by;nz+=a*tz+b*bz
   const inv=1/Math.hypot(nx,ny,nz)
   nx*=inv;ny*=inv;nz*=inv
  }
  let footprint=0
  if(m.maps)footprint=m.footprint/Math.sqrt(Math.max(.05,Math.abs(nx*V.x+ny*V.y+nz*V.z)))
  if(m.relief){
   m.relief.sample(g.u[i],g.v[i],footprint,bent)
   const a=(2*bent[0]-1)*m.bump,b=(2*bent[1]-1)*m.bump*g.hand[i],up=Math.max(.05,2*bent[2]-1)
   nx=nx*up+a*tx+b*bx;ny=ny*up+a*ty+b*by;nz=nz*up+a*tz+b*bz
   const inv=1/Math.hypot(nx,ny,nz)
   nx*=inv;ny*=inv;nz*=inv
  }
  if(m.orm){m.orm.sample(g.u[i],g.v[i],footprint,bent);rough=m.baked?bent[1]:rough*bent[1];metal*=bent[2]}
  if(m.image)m.image.sample(g.u[i],g.v[i],footprint,paint)
  else paint[0]=paint[1]=paint[2]=1
  for(let c=0;c<3;c++)paint[c]*=m.baked?1:m.color[c]*tint
  let ndv=Math.max(.0001,nx*V.x+ny*V.y+nz*V.z)
  const rx=2*nx*ndv-V.x,ry=2*ny*ndv-V.y,rz=2*nz*ndv-V.z
  let fres=(1-clamp(ndv))**5
  const sheen=m.style==='lacquer'||m.style==='ceramic'
  const horizon=.5+.5*ry
  const sky=.19+.75*clamp(horizon)+.57*Math.exp(-((ry-.48)**2)/.07)
  const stripes=(.33+.67*Math.abs(Math.cos(Math.atan2(rz,rx)*3.5)))**(1+4*(1-rough))
  const reflection=stage.ambient*sky*(.4+1.2*stripes)*(1-.48*rough)
  const ambient=stage.ambient*(.44+.31*ny)*ao
  for(let c=0;c<3;c++){
   const base=paint[c],f0=.04*(1-metal)+base*metal
   linear[c]=base*(ambient*(1-metal)+m.glow)+(f0+(1-f0)*fres)*reflection*ao
  }
  for(let k=0;k<lights.length;k++){
   let l=lights[k],L=l.dir,ndl=nx*L.x+ny*L.y+nz*L.z
   if(ndl<=0||l.power===0)continue
   let H=l.half,hDot=clamp(nx*H.x+ny*H.y+nz*H.z)
   const alpha2=Math.max(.0006,rough**4)+l.size*l.size*.071
   let d=alpha2/(pi*(hDot*hDot*(alpha2-1)+1)**2)
   if(m.anisotropy){
    const th=H.x*tx+H.y*ty+H.z*tz,bh=H.x*bx+H.y*by+H.z*bz
    const along=th*m.cos+bh*m.sin,across=bh*m.cos-th*m.sin
    const ab=Math.sqrt(alpha2),at=ab+(1-ab)*m.anisotropy**2
    d=1/(pi*at*ab*((along/at)**2+(across/ab)**2+hDot*hDot)**2)
   }
   const geom=(rough+1)**2*.125
   const spec=d/(4*(ndv*(1-geom)+geom)*(ndl*(1-geom)+geom))
   let coat=sheen?.065*l.size**2/((1-hDot*hDot+.08*l.size*l.size+.003)**2)*.022:0
   const radiance=l.vis[i]*l.power*ndl*(.62+.38*ao)
   const disk=(1-rough)**2*Math.exp((rx*L.x+ry*L.y+rz*L.z-1)*6/(l.size*l.size+.004))
   for(let c=0;c<3;c++){
    const albedo=paint[c],f0=.04*(1-metal)+albedo*metal
    const F=f0+(1-f0)*l.f
    const diffuse=albedo*(1-metal)*(1-F)/pi
    linear[c]+=(diffuse+F*(spec+disk*.55)+coat)*radiance*l.tint[c]
   }
  }
  if(floor){
   let away=clamp((-g.depth[i]-.65)/3),falloff=1-.28*clamp(x[i]*x[i]+z[i]*z[i])
   // Seen from almost level, the floor would end in a hard line. Let it fade into the backdrop instead.
   away=Math.max(away,clamp((.14-cam.z.y)/.1))
   const focus=.48+1.12*Math.exp(-6*((sx+.19)**2+(sy+.07)**2))
   const back=.83*focus*(stage.ambient+lights[0].power*.073+lights[1].power*.11)
   for(let c=0;c<3;c++)linear[c]=linear[c]*falloff*(1-away)+ground[c]*back*away
  }
  const vignette=1-.43*(sx*sx+sy*sy)
  if(!floor){
   const luma=(linear[0]*.2126+linear[1]*.7152+linear[2]*.0722)*vignette
   const bin=Math.max(0,Math.min(histogram.length-1,Math.floor((24+Math.log2(Math.max(2**-24,luma)))*4)))
   histogram[bin]++
  }
  const v=exposure*vignette,noise=((Math.imul(i^1234567,1597334677)>>>0)/4294967296-.5)*.96
  for(let c=0;c<3;c++)bytes[i*3+c]=Math.max(0,Math.min(255,Math.round(255*film(linear[c]*v)+noise)))
 }
 return {pixels:bytes,histogram}
}
// Glass and water are laid over the finished picture: tinted light from behind plus reflections, strongest at the rim.
function glaze(list,surfaces,g,cam,stage,lights,pixels){
 const {w,h,k,ox,oy}=g,front={depth:new Float32Array(w*h),id:new Int16Array(w*h).fill(-1)}
 for(const s of ['nx','ny','nz','tx','ty','tz','hand','u','v'])front[s]=new Float32Array(w*h)
 project(list,cam);raster(list,w,h,ox,oy,k,front.depth,front,surfaces,cam)
 const V=cam.z,exposure=2**stage.exposure
 for(let i=0;i<w*h;i++){
  if(front.id[i]<0||front.depth[i]<=g.depth[i])continue
  const m=surfaces[front.id[i]],n=1/(Math.hypot(front.nx[i],front.ny[i],front.nz[i])||1),nx=front.nx[i]*n,ny=front.ny[i]*n,nz=front.nz[i]*n
  const ndv=clamp(nx*V.x+ny*V.y+nz*V.z),fresnel=.04+.96*(1-ndv)**5,rx=2*nx*ndv-V.x,ry=2*ny*ndv-V.y,rz=2*nz*ndv-V.z
  const path=.35+.65*(1-ndv),sky=stage.ambient*(.3+.9*clamp(.5+.5*ry)+.6*Math.exp(-((ry-.48)**2)/.07))
  const shine=[0,0,0]
  for(const l of lights)if(l.power>0){const d=(1-m.rough)**2*Math.exp((rx*l.dir.x+ry*l.dir.y+rz*l.dir.z-1)*9/(l.size*l.size+.004));for(let c=0;c<3;c++)shine[c]+=d*l.power*l.tint[c]*.12}
  for(let c=0;c<3;c++){
   const behind=pixels[3*i+c]/255*(1-m.clear+m.clear*m.color[c]**(2.2*path/2.2)),front=film((sky*fresnel*2.4+shine[c]*(.5+fresnel))*exposure)
   pixels[3*i+c]=Math.max(0,Math.min(255,Math.round(255*(1-(1-behind*(1-fresnel*.8))*(1-front)))))
  }
 }
}
const levels={draft:[480,388,1,5,448,12],standard:[800,640,1,18,864,30],final:[1200,960,1.5,36,1464,48]}
export function studio(given,angle='perspective',quality='standard',overrides={},pose=null){
 const r=withSetting(given,viewedFrom(given.stage,{angle,camera:overrides.camera}));if(r.subject&&!overrides.focus&&!(given.stage.eye&&!overrides.camera))overrides={...overrides,focus:r.subject}
 if(!Object.hasOwn(levels,quality))throw Error('Choose draft, standard or final.')
 if(!['perspective','top','front','side'].includes(angle))throw Error('Unknown angle '+angle)
 const [width,height,sup,samples,res,occ]=levels[quality],w=width*sup,h=height*sup
 const stage={...r.stage,...overrides}
 const {list,surfaces,volumes,floor,center,unit}=meshData(r.scene,pose)
 const cam=basis(camera(stage.camera,angle)),solid=list.filter(item=>!(surfaces[item.id].clear>0)),g=gbuffer(list,w,h,cam,floor,overrides.focus,surfaces,solid.length<list.length?solid:null,stage.eye&&angle==='perspective'&&!overrides.focus&&!overrides.camera?{points:stage.eye.map(p=>vec(...p).sub(center).multiplyScalar(unit)),lens:stage.lens||85}:null,volumes,stage.room)
 const clearParts=list.filter(item=>surfaces[item.id].clear>0)
 for(const item of list)if(surfaces[item.id].maps)surfaces[item.id].footprint=textureDensity(item)/g.k
 const ao=stage.ao??(stage.shadows==='off'?0:1)
 if(ao>0){
  occlusion(g,occ);blur(g.ao,w,h,1,g)
  for(let i=0;i<g.ao.length;i++)g.ao[i]=1-ao*(1-g.ao[i])
 }else g.ao.fill(1)
 const lights=Object.values(stage.lights).map(l=>{
  const dir=norm(l.from),half=dir.clone().add(cam.z).normalize()
  let lamp={...l,dir,half,tint:rgb(l.color),f:(1-clamp(cam.z.dot(half)))**5}
  lamp.vis=visibility(list,g,lamp,stage.shadows,samples,res)
  return lamp
 })
 const {pixels,histogram}=shade(g,surfaces,stage,lights)
 // Clear parts one after another, the nearest last, so that tea shows inside a glass.
 if(clearParts.length){
  project(clearParts,cam);const nearest=item=>{let most=-Infinity;if(!item.copies)for(let i=2;i<item.screen.length;i+=3)if(item.screen[i]>most)most=item.screen[i];return most}
  const sorted=clearParts.map(item=>[nearest(item),item]).sort((a,b)=>a[0]-b[0]).map(([,item])=>item),layers=sorted.length>10?[sorted.slice(0,-9),...sorted.slice(-9).map(item=>[item])]:sorted.map(item=>[item])
  for(const layer of layers)glaze(layer,surfaces,g,cam,stage,lights,pixels)
 }
 if(volumes.length)drawVolumes(volumes,g,cam,stage,lights,pixels,film)
 const metrics=report(g,pixels,stage,lights,histogram)
 metrics.resolution=[width,height]
 if(pose)metrics.pose=pose
 let bytes=pixels
 if(sup===1.5){
  bytes=Buffer.alloc(width*height*3)
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
   const i=(Math.floor(y*sup)*w+Math.floor(x*sup))*3,ax=x%2+1,ay=y%2+1
   for(let c=0;c<3;c++){
    let v=i+c
    bytes[(y*width+x)*3+c]=Math.round(((3-ax)*((3-ay)*pixels[v]+ay*pixels[v+w*3])+ax*((3-ay)*pixels[v+3]+ay*pixels[v+3+w*3]))/9)
   }
  }
 }
 return {png:png(width,height,bytes),metrics}
}

