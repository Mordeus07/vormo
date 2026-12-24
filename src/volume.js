// Grids of smoke and fire as the renderers use them.
import {flame,unpack} from './smoke.js'
const linear=hex=>[1,3,5].map(i=>{const q=parseInt(hex.slice(i,i+2),16)/255;return q<=.04045?q/12.92:((q+.055)/1.055)**2.4})
const kept=new WeakMap()
// The same grid moved and scaled into the space of a picture.
export function readVolume(volume,middle,unit){
 if(!kept.has(volume))kept.set(volume,{density:unpack(volume.density),heat:volume.heat?unpack(volume.heat):null})
 const {density,heat}=kept.get(volume),lo=volume.lo.map((q,k)=>(q-middle[k])*unit),cell=volume.cell*unit
 return {size:volume.size,lo,hi:lo.map((q,k)=>q+volume.size[k]*cell),cell,density,heat,sigma:volume.sigma/unit,glow:(volume.glow||0)/unit,color:linear(volume.color),forward:volume.forward??.35}
}
export function makeLook({size:[nx,ny,nz],lo,cell}){
 const sy=nx,sz=nx*ny
 return (f,px,py,pz)=>{
  let x=(px-lo[0])/cell-.5,y=(py-lo[1])/cell-.5,z=(pz-lo[2])/cell-.5
  if(x<0)x=0;else if(x>nx-1.001)x=nx-1.001;if(y<0)y=0;else if(y>ny-1.001)y=ny-1.001;if(z<0)z=0;else if(z>nz-1.001)z=nz-1.001
  const i=x|0,j=y|0,k=z|0,d=x-i,e=y-j,g=z-k,o=k*sz+j*sy+i,a=f[o]+(f[o+1]-f[o])*d,b=f[o+sy]+(f[o+sy+1]-f[o+sy])*d,c=f[o+sz]+(f[o+sz+1]-f[o+sz])*d,h=f[o+sz+sy]+(f[o+sz+sy+1]-f[o+sz+sy])*d,m=a+(b-a)*e
  return m+(c+(h-c)*e-m)*g
 }
}
// The density with detail that is finer than the grid: small billows eat into the soft border and leave the core alone.
const speck=(i,j,k)=>{let h=Math.imul(i+91,374761393)^Math.imul(j+57,668265263)^Math.imul(k+33,1440662683);h=Math.imul(h^h>>>13,1274126177);return ((h^h>>>16)>>>0)/4294967296}
function lumps(x,y,z){const i=Math.floor(x),j=Math.floor(y),k=Math.floor(z),a=x-i,b=y-j,c=z-k,u=a*a*(3-2*a),v=b*b*(3-2*b),w=c*c*(3-2*c),l=(p,q,t)=>p+(q-p)*t;return l(l(l(speck(i,j,k),speck(i+1,j,k),u),l(speck(i,j+1,k),speck(i+1,j+1,k),u),v),l(l(speck(i,j,k+1),speck(i+1,j,k+1),u),l(speck(i,j+1,k+1),speck(i+1,j+1,k+1),u),v),w)}
export function makeThick(volume){
 const look=makeLook(volume),{density,lo,cell}=volume,a=.42/cell,b=1.13/cell,c=2.7/cell;let peak=0;for(const q of density)if(q>peak)peak=q
 return (x,y,z)=>{
  const own=look(density,x,y,z)/(peak||1);if(own<.004||own>.96)return own*peak
  const px=x-lo[0],py=y-lo[1],pz=z-lo[2],eat=(.5*Math.abs(2*lumps(px*a,py*a,pz*a)-1)+.32*Math.abs(2*lumps(px*b+7,py*b,pz*b)-1)+.18*lumps(px*c,py*c+3,pz*c))*1.15*(1-own)
  return own<=eat?0:(own-eat)/(1-eat)*peak
 }
}
// Where a ray enters and leaves the box of a grid.
export function crossing({lo,hi},ox,oy,oz,dx,dy,dz,far){
 let a=0,b=far
 for(const [o,d,k] of [[ox,dx,0],[oy,dy,1],[oz,dz,2]]){
  if(Math.abs(d)<1e-12){if(o<lo[k]||o>hi[k])return null;continue}
  let s=(lo[k]-o)/d,t=(hi[k]-o)/d;if(s>t){const q=s;s=t;t=q}
  if(s>a)a=s;if(t<b)b=t;if(a>=b)return null
 }
 return [a,b]
}
// The fast preview: smoke lit by the strongest lamp and the room, in front of the finished picture.
export function drawVolumes(volumes,g,cam,stage,lights,pixels,film){
 const {w,h,k,ox,oy}=g,exposure=2**stage.exposure
 for(const volume of volumes){
  const {size:[nx,ny,nz],lo,hi,cell,density,heat,sigma,glow,color}=volume,look=makeLook(volume),lit=new Float32Array(density.length).fill(1),lamp=lights.filter(l=>l.power>0).sort((a,b)=>b.power-a.power)[0]
  if(lamp)for(let c=0,o=0;c<nz;c++)for(let b=0;b<ny;b++)for(let a=0;a<nx;a++,o++){
   if(density[o]<.002)continue
   let x=lo[0]+(a+.5)*cell,y=lo[1]+(b+.5)*cell,z=lo[2]+(c+.5)*cell,sum=0;const s=cell*1.5
   for(let n=0;n<60;n++){x+=lamp.dir.x*s;y+=lamp.dir.y*s;z+=lamp.dir.z*s;if(x<lo[0]||y<lo[1]||z<lo[2]||x>hi[0]||y>hi[1]||z>hi[2])break;sum+=look(density,x,y,z)}
   lit[o]=Math.exp(-sum*s*sigma*.6)
  }
  const room=stage.ambient*1.1,d=[-cam.z.x,-cam.z.y,-cam.z.z],far=1e4
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
   const i=y*w+x,p=(x-ox)/k,q=(oy-y)/k,sx=p*cam.x.x+q*cam.y.x-far*d[0],sy=p*cam.x.y+q*cam.y.y-far*d[1],sz=p*cam.x.z+q*cam.y.z-far*d[2],end=g.id[i]===-2?2*far:far-g.depth[i],way=crossing(volume,sx,sy,sz,...d,end)
   if(!way)continue
   let clear=1,r=0,gr=0,b=0,er=0,eg=0,eb=0;const step=cell*.8,jitter=((x*7+y*13)%16)/16
   for(let t=way[0]+step*jitter;t<way[1]&&clear>.01;t+=step){
    const a=sx+d[0]*t,c=sy+d[1]*t,e=sz+d[2]*t,thick=look(density,a,c,e)*sigma*step
    if(heat&&glow){const f=flame(look(heat,a,c,e)),m=clear*glow*step*.32;er+=f[0]*m;eg+=f[1]*m;eb+=f[2]*m}
    if(thick<1e-4)continue
    const stop=clear*(1-Math.exp(-thick)),light=lamp?look(lit,a,c,e)*lamp.power*.3:0
    r+=stop*color[0]*(room+light*(lamp?lamp.tint[0]:0));gr+=stop*color[1]*(room+light*(lamp?lamp.tint[1]:0));b+=stop*color[2]*(room+light*(lamp?lamp.tint[2]:0));clear*=Math.exp(-thick)
   }
   const cover=1-clear;if(cover<.002&&er<.002)continue
   ;[[r,er],[gr,eg],[b,eb]].forEach(([own,fire],n)=>{const body=cover>1e-3?film(own/cover*exposure)*cover:0,behind=pixels[3*i+n]/255*clear+body;pixels[3*i+n]=Math.max(0,Math.min(255,Math.round(255*(1-(1-behind)*(1-film(fire*exposure))))))})
  }
 }
}
