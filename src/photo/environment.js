// Light from all directions as a picture in longitude and latitude, with a table to pick bright directions often.
export class EnvironmentError extends Error{}
const need=(ok,message)=>{if(!ok)throw new EnvironmentError(message)}

// Radiance .hdr files store a shared exponent for each pixel.
export function decodeHDR(data){
 let at=0
 const line=()=>{const end=data.indexOf(10,at);need(end>=0,'The HDR header is incomplete');const text=data.toString('latin1',at,end);at=end+1;return text.trim()}
 need(line().startsWith('#?'),'The file is not a Radiance HDR image')
 for(let text;(text=line())!=='';)if(text.startsWith('FORMAT='))need(text==='FORMAT=32-bit_rle_rgbe','Save the HDR image in the RGBE format')
 const size=/^-Y (\d+) \+X (\d+)$/.exec(line())
 need(size,'The HDR image must be stored from top to bottom')
 const height=Number(size[1]),width=Number(size[2])
 need(width>=8&&height>=4&&width<=8192&&height<=4096,'HDR images can be up to 8192 by 4096 pixels')
 const rgb=new Float32Array(width*height*3),row=new Uint8Array(width*4)
 for(let y=0;y<height;y++){
  need(at+4<=data.length,'The HDR data is incomplete')
  if(data[at]===2&&data[at+1]===2&&(data[at+2]<<8|data[at+3])===width){
   at+=4
   for(let c=0;c<4;c++)for(let x=0;x<width;){
    need(at+1<data.length,'The HDR data is incomplete')
    let n=data[at++]
    if(n>128){n-=128;const v=data[at++];need(x+n<=width,'The HDR data is damaged');while(n--)row[4*x+++c]=v}
    else{need(n&&x+n<=width,'The HDR data is damaged');while(n--)row[4*x+++c]=data[at++]}
   }
  }else for(let x=0;x<4*width;x++)row[x]=data[at++]
  for(let x=0;x<width;x++){
   const e=row[4*x+3],f=e?2**(e-136):0
   for(let c=0;c<3;c++)rgb[3*(y*width+x)+c]=row[4*x+c]*f
  }
 }
 return {width,height,rgb}
}

// The clear sky of Preetham, Shirley and Smits (1999) for a direction toward the sun and a turbidity (haze).
// Values are scaled so that the open sky gives about the light level of the studio.
// Below the horizon the picture fades out, or stays misty when there is no floor to cover it.
const lattice=(i,j)=>{let h=Math.imul(i+1013,374761393)^Math.imul(j+577,668265263);h=Math.imul(h^h>>>13,1274126177);return ((h^h>>>16)>>>0)/4294967296}
function drift(x,y){const i=Math.floor(x),j=Math.floor(y),u=(x-i)**2*(3-2*(x-i)),v=(y-j)**2*(3-2*(y-j)),m=(a,b,t)=>a+(b-a)*t;return m(m(lattice(i,j),lattice(i+1,j),u),m(lattice(i,j+1),lattice(i+1,j+1),u),v)}
// How thick the clouds are over a place of a flat layer. They are billowed: round on top of their edges.
function billow(x,y){let sum=0,k=.5,all=0;const wx=x+.7*drift(x*.7+9,y*.7),wy=y+.7*drift(x*.7,y*.7+5);for(let o=0;o<6;o++){const n=drift(wx*2**o+o*17,wy*2**o+o*31);sum+=(o<2?n:1-Math.abs(2*n-1))*k;all+=k;k*=.5}return sum/all}
export function makeSky(sun,haze,{width=512,height=256,misty=false,clouds=0}={}){
 const T=haze,angle=Math.acos(Math.max(-1,Math.min(1,sun[1]))),rgb=new Float32Array(width*height*3)
 const zenithY=Math.max(.05,(4.0453*T-4.971)*Math.tan((4/9-T/120)*(Math.PI-2*angle))-.2155*T+2.4192)
 const cubic=(a,b)=>[0,1,2].reduce((sum,i)=>sum+T**(2-i)*(a[i][0]*angle**3+a[i][1]*angle**2+a[i][2]*angle+a[i][3]),0)*b
 const zx=cubic([[.00166,-.00375,.00209,0],[-.02903,.06377,-.03202,.00394],[.11693,-.21196,.06052,.25886]],1)
 const zy=cubic([[.00275,-.0061,.00317,0],[-.04214,.0897,-.04153,.00516],[.15346,-.26756,.0667,.26688]],1)
 const shapes=[
  [.1787*T-1.463,-.3554*T+.4275,-.0227*T+5.3251,.1206*T-2.5771,-.067*T+.3703],
  [-.0193*T-.2592,-.0665*T+.0008,-.0004*T+.2125,-.0641*T-.8989,-.0033*T+.0452],
  [-.0167*T-.2608,-.095*T+.0092,-.0079*T+.2102,-.0441*T-1.6537,-.0109*T+.0529]]
 const shape=([a,b,c,d,e],cos,gamma,cosGamma)=>(1+a*Math.exp(b/Math.max(.01,cos)))*(1+c*Math.exp(d*gamma)+e*cosGamma*cosGamma)
 const base=shapes.map(k=>shape(k,1,angle,Math.cos(angle)))
 for(let j=0;j<height;j++){
  const theta=(j+.5)/height*Math.PI,y=Math.max(.012,Math.cos(theta)),flat=Math.sqrt(1-y*y)
  for(let i=0;i<width;i++){
   const phi=(i+.5)/width*2*Math.PI-Math.PI,dx=Math.sin(phi)*flat,dz=Math.cos(phi)*flat
   const cosGamma=Math.max(-1,Math.min(1,dx*sun[0]+y*sun[1]+dz*sun[2])),gamma=Math.acos(cosGamma)
   const Y=zenithY*shape(shapes[0],y,gamma,cosGamma)/base[0],x=zx*shape(shapes[1],y,gamma,cosGamma)/base[1],v=zy*shape(shapes[2],y,gamma,cosGamma)/base[2]
   const X=x/v*Y,Z=(1-x-v)/v*Y,o=3*(j*width+i),dim=theta>Math.PI/2?misty?1-.35*Math.min(1,(theta-Math.PI/2)*2):Math.max(0,1-(theta-Math.PI/2)*4):1
   rgb[o]=Math.max(0,3.2406*X-1.5372*Y-.4986*Z)*.055*dim;rgb[o+1]=Math.max(0,-.9689*X+1.8758*Y+.0415*Z)*.055*dim;rgb[o+2]=Math.max(0,.0557*X-.204*Y+1.057*Z)*.055*dim
  }
 }
 // Sunlight reddens and weakens as it passes through more air.
 const air=1/(Math.max(.02,sun[1])+.15*(93.885-angle*180/Math.PI)**-1.253),beta=.04608*T-.04586
 const color=[[.68,.503],[.55,.303],[.44,.05]].map(([wave,ozone],i)=>Math.exp(-.008735*air*wave**-4.08)*Math.exp(-beta*air*wave**-1.3)*Math.exp(-[.02,.09,.003][i]*.35*air)*(ozone?1:1))
 const beam=color.map(c=>c*6.2*Math.min(1,Math.max(0,sun[1]*8)))
 if(clouds)for(let j=0;j<height/2;j++){
  const theta=(j+.5)/height*Math.PI,y=Math.cos(theta),flat=Math.sqrt(1-y*y),far=1/(y+.1),fade=Math.min(1,Math.max(0,(y-.012)/.07))
  for(let i=0;i<width;i++){
   const phi=(i+.5)/width*2*Math.PI-Math.PI,dx=Math.sin(phi)*flat,dz=Math.cos(phi)*flat,u=dx*far*1.15,v=dz*far*1.15,d=billow(u,v),edge=.72-.42*clouds,t=Math.min(1,Math.max(0,(d-edge)/.16));if(!t)continue
   // The side toward the sun is bright, and thick clouds are gray below.
   const near=billow(u+sun[0]*.09,v+sun[2]*.09),slope=Math.min(1,Math.max(0,.55+(d-near)*4.2)),thick=Math.min(1,Math.max(0,(d-edge)/.34)),share=t*t*(3-2*t)*fade*.96,o=3*(j*width+i),around=(rgb[o]+rgb[o+1]+rgb[o+2])/3,toward=Math.max(0,dx*sun[0]+y*sun[1]+dz*sun[2])**12
   for(let c=0;c<3;c++){const own=beam[c]*(.05+.13*slope)*(1-.45*thick)+around*.55+beam[c]*.12*toward*(1-thick);rgb[o+c]+=(own-rgb[o+c])*share}
  }
 }
 // Clouds between the eye and the sun take away its light.
 return {width,height,rgb,sun:beam.map(c=>c*(1-.35*clouds*clouds))}
}

// Neutral studio surroundings: a soft ceiling light, a bright band for reflections and darker walls.
export function makeStudio(level,width=128,height=64){
 const rgb=new Float32Array(width*height*3),ease=(a,b,x)=>{const t=Math.min(1,Math.max(0,(x-a)/(b-a)));return t*t*(3-2*t)}
 for(let j=0;j<height;j++)for(let i=0;i<width;i++){
  const y=Math.cos((j+.5)/height*Math.PI),phi=(i+.5)/width*2*Math.PI
  const panels=.55+.45*Math.cos(phi*3+.6),v=level*(.3+.75*ease(.35,.95,y)+.85*panels*Math.exp(-((y-.42)**2)/.035)+(y<0?.05:0))
  rgb.fill(v,3*(j*width+i),3*(j*width+i)+3)
 }
 return {width,height,rgb}
}

// Cumulative tables over rows and columns. `total` is the brightness integrated over the sphere.
export function makeDistribution({width,height,rgb}){
 const rows=new Float32Array(height+1),columns=new Float32Array((width+1)*height)
 let total=0
 for(let j=0;j<height;j++){
  const sine=Math.sin((j+.5)/height*Math.PI),o=j*(width+1)
  let sum=0
  for(let i=0;i<width;i++){
   const k=3*(j*width+i)
   sum+=(rgb[k]*.2126+rgb[k+1]*.7152+rgb[k+2]*.0722)*sine+1e-9
   columns[o+i+1]=sum
  }
  for(let i=1;i<=width;i++)columns[o+i]/=sum
  total+=sum;rows[j+1]=total
 }
 for(let j=1;j<=height;j++)rows[j]/=total
 return {rows,columns,total:total*2*Math.PI*Math.PI/(width*height)}
}
