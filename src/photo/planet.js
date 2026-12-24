// The Earth as it looks from a low orbit: a curved horizon under a thin blue line of air, sea, land and clouds, and stars.
// Everything is worked out per ray from the direction alone, so that it stays sharp at every lens. No picture is stored.
const pi=Math.PI,clamp=(x,a=0,b=1)=>x<a?a:x>b?b:x,ease=(a,b,x)=>{const t=clamp((x-a)/(b-a));return t*t*(3-2*t)}
const corner=(i,j,k)=>{let h=Math.imul(i+1013,374761393)^Math.imul(j+577,668265263)^Math.imul(k+211,1440662683);h=Math.imul(h^h>>>13,1274126177);return ((h^h>>>16)>>>0)/4294967296}
function cloud(x,y,z){
 const i=Math.floor(x),j=Math.floor(y),k=Math.floor(z),a=x-i,b=y-j,c=z-k,u=a*a*(3-2*a),v=b*b*(3-2*b),w=c*c*(3-2*c),l=(p,q,t)=>p+(q-p)*t
 return l(l(l(corner(i,j,k),corner(i+1,j,k),u),l(corner(i,j+1,k),corner(i+1,j+1,k),u),v),l(l(corner(i,j,k+1),corner(i+1,j,k+1),u),l(corner(i,j+1,k+1),corner(i+1,j+1,k+1),u),v),w)
}
function layers(x,y,z,n){let sum=0,k=.5,all=0;for(let o=0;o<n;o++){sum+=k*cloud(x,y,z);all+=k;k*=.52;const t=x*1.6+y*1.2;y=y*1.6-x*1.2+7.1;x=t+3.7;z=z*2+1.3}return sum/all}
// `height` is the distance of the eye above the ground in radii of the planet, .063 for 400 km. `sun` is a direction and `light` what
// arrives from there. The returned function writes the radiance along a direction into `out`.
export function makePlanet({sun,light,height=.063,turn=[2.12,.55]}){
 const H=1+height,low=-Math.sqrt(1-1/(H*H)),[ca,sa,cb,sb]=[Math.cos(turn[0]),Math.sin(turn[0]),Math.cos(turn[1]),Math.sin(turn[1])]
 // Clouds gather in bands and curls, and leave wide clear places.
 const cover=(x,y,z)=>{const p=cloud(x*9,y*9,z*9)-.5,q=cloud(x*9+5,y*9+9,z*9+2)-.5,a=x+p*.09,b=y+q*.09,c=z-p*.07,wide=layers(a*7+2,b*7,c*7,3),fine=layers(a*34,b*34,c*34,6);return ease(.5,.68,wide*.62+fine*.44)}
 return (dx,dy,dz,out,fine=true)=>{
  // Where the ray meets the ground, or how close it comes.
  const b=H*dy,disc=b*b-(H*H-1)
  if(dy<0&&disc>=0){
   const t=-b-Math.sqrt(disc),nx=t*dx,ny=H+t*dy,nz=t*dz,day=nx*sun[0]+ny*sun[1]+nz*sun[2],lit=ease(-.08,.2,day)*Math.max(.02,day),slant=Math.max(.03,-(dx*nx+dy*ny+dz*nz))
   // The same place in the frame of the planet, turned so that a coast lies ahead.
   const x0=ca*nx+sa*nz,z0=ca*nz-sa*nx,x=x0,y=cb*ny-sb*z0,z=cb*z0+sb*ny
   const mass=layers(x*3.1+4,y*3.1,z*3.1,fine?9:4),land=ease(.5,.512,mass),shelf=ease(.462,.5,mass)
   const dry=layers(x*6+9,y*6,z*6,4),rough=fine?layers(x*90,y*90,z*90,4):.5,hill=ease(.55,.68,mass+.1*(rough-.5)),forest=ease(.55,.42,dry+.2*(rough-.5))
   let r=.007+.012*shelf,g=.022+.05*shelf,l=.075+.055*shelf
   const lr=(.24-.17*forest)*(.7+.6*rough)+.06*hill,lg=(.17-.075*forest)*(.7+.6*rough)+.045*hill,lb=(.095-.06*forest)*(.7+.6*rough)+.035*hill
   r+=(lr-r)*land;g+=(lg-g)*land;l+=(lb-l)*land
   const white=cover(x,y,z),sx=ca*sun[0]+sa*sun[2],sz0=ca*sun[2]-sa*sun[0],sy=cb*sun[1]-sb*sz0,sz=cb*sz0+sb*sun[1],shade=fine?1-.6*cover(x+sx*.004,y+sy*.004,z+sz*.004)*(1-white*.6):.8
   // The sun glitters on open water.
   const hx=sun[0]-dx,hy=sun[1]-dy,hz=sun[2]-dz,hl=Math.hypot(hx,hy,hz)||1,shine=(1-land)*(1-white)*.55*Math.max(0,(hx*nx+hy*ny+hz*nz)/hl)**90
   const tone=.62+.38*(fine?layers(x*120,y*120,z*120,3):.5)*1.4,k=lit/pi
   r=(r*shade*(1-white)+.78*tone*white)*k+shine*lit;g=(g*shade*(1-white)+.79*tone*white)*k+shine*lit;l=(l*shade*(1-white)+.82*tone*white)*k+shine*lit
   // Air scatters blue light, most of all where one looks through it at a flat angle.
   const path=1/(slant+.035),fr=1-Math.exp(-.012*path),fg=1-Math.exp(-.028*path),fb=1-Math.exp(-.062*path),glow=.21*ease(-.12,.25,day)*Math.max(.05,Math.min(1,day+.25))
   out[0]=(r*(1-fr)+glow*fr*.62)*light[0];out[1]=(g*(1-fg)+glow*fg*.88)*light[1];out[2]=(l*(1-fb)+glow*fb*1.15)*light[2]
   return
  }
  out[0]=out[1]=out[2]=0
  // Past the edge: how high above the ground the ray passes at its closest.
  const high=dy<0?H*Math.sqrt(Math.max(0,1-dy*dy))-1:1
  if(high<.03){
   const l=Math.hypot(dx,dz)||1,day=dx/l*sun[0]+dz/l*sun[2]*1+sun[1]*.35,lit=.21*ease(-.3,.35,day+.25),a=Math.exp(-high/.0016),b2=Math.exp(-high/.0042),c=Math.exp(-high/.0075)
   out[0]=light[0]*lit*(.62*a+.05*b2);out[1]=light[1]*lit*(.8*a+.26*b2+.03*c);out[2]=light[2]*lit*(.75*a+.62*b2+.2*c)
  }
  if(fine&&dy>low){
   // Stars: at most one in each small cell of the sky.
   const u=Math.atan2(dx,dz)*110,v=Math.asin(clamp(dy,-1,1))*110,i=Math.floor(u),j=Math.floor(v),h=corner(i,j,5)
   if(h>.972){const px=i+.2+.6*corner(i,j,6),py=j+.2+.6*corner(i,j,7),d=Math.hypot((u-px)*Math.sqrt(1-dy*dy),v-py),s=((h-.972)/.028)**5,k=Math.exp(-((d/(.045+.03*s))**2))*(.12+2.4*s);out[0]+=k;out[1]+=k*.97;out[2]+=k}
  }
 }
}
// The same view as a small picture all around, which lights the model.
export function planetSky(order,width=256,height=128){
 const see=makePlanet(order),rgb=new Float32Array(3*width*height),out=[0,0,0]
 for(let j=0;j<height;j++)for(let i=0;i<width;i++){const a=(j+.5)/height*pi,b=(i+.5)/width*2*pi-pi;see(Math.sin(b)*Math.sin(a),Math.cos(a),Math.cos(b)*Math.sin(a),out,false);rgb.set(out,3*(j*width+i))}
 return {width,height,rgb}
}
