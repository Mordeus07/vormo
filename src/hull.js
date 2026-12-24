// Smooth bodies from their outlines: how high the top and the bottom run and how wide the body is, along its length.
export class HullError extends Error{constructor(message,hint,details={}){super(message);this.hint=hint;this.details=details}}
const clamp=(x,a=0,b=1)=>x<a?a:x>b?b:x
// A curve through all points that never swings past them, after Fritsch and Carlson (1980).
export function throughPoints(points){
 const n=points.length,x=points.map(p=>p[0]),y=points.map(p=>p[1])
 if(n===1)return ()=>y[0]
 const d=[],m=[];for(let i=0;i<n-1;i++)d.push((y[i+1]-y[i])/(x[i+1]-x[i]))
 m[0]=d[0];m[n-1]=d[n-2];for(let i=1;i<n-1;i++)if(d[i-1]*d[i]<=0)m[i]=0;else{const a=x[i]-x[i-1],b=x[i+1]-x[i],p=2*b+a,q=b+2*a;m[i]=(p+q)/(p/d[i-1]+q/d[i])}
 return t=>{
  if(t<=x[0])return y[0];if(t>=x[n-1])return y[n-1]
  let i=0;while(t>x[i+1])i++
  const h=x[i+1]-x[i],s=(t-x[i])/h,s2=s*s,s3=s2*s;return (2*s3-3*s2+1)*y[i]+(s3-2*s2+s)*h*m[i]+(3*s2-2*s3)*y[i+1]+(s3-s2)*h*m[i+1]
 }
}
// One quarter of a rounded outline, as `count` steps of equal length from the side to the pole.
const quarters=new Map()
function quarter(power,count){
 const key=Math.round(power*50)+':'+count;if(quarters.has(key))return quarters.get(key)
 const fine=[];for(let i=0;i<=240;i++){const a=i/240*Math.PI/2;fine.push([Math.cos(a)**(2/power),Math.sin(a)**(2/power)])}
 const run=[0];for(let i=1;i<fine.length;i++)run.push(run[i-1]+Math.hypot(fine[i][0]-fine[i-1][0],fine[i][1]-fine[i-1][1]))
 const out=[];for(let k=0,i=0;k<=count;k++){const want=run.at(-1)*k/count;while(i<239&&run[i+1]<want)i++;const t=clamp((want-run[i])/(run[i+1]-run[i]||1));out.push([0,1].map(c=>fine[i][c]+(fine[i+1][c]-fine[i][c])*t))}
 quarters.set(key,out);return out
}
// The body swells around a wheel, and all of the opening comes to stand in one upright plane, as on a real car.
function raiseArch(rings,arch,f){
 const {z:cz,y:cy,radius,flare}=arch,shift=f.bend(cz),plane=arch.outside=f.width(cz)/2+flare,reach=radius*.62,ease=t=>t*t*(3-2*t)
 for(const ring of rings){
  if(Math.abs(ring[0][2]-cz)>radius+reach)continue
  const half=Math.max(...ring.map(p=>Math.abs(p[0]-shift)))
  for(const p of ring){
   const x=p[0]-shift,side=Math.sign(x),far=Math.hypot(p[2]-cz,p[1]-cy)-radius;if(far>reach||!half)continue
   const near=far<=0?1:ease(1-far/reach),share=ease(clamp((Math.abs(x)/half-.45)/.4))*near,out=plane-Math.abs(x)
   if(out>0)p[0]+=side*out*share
   // The top of the wing rises with it.
   if(p[1]>cy)p[1]+=flare*.7*share*clamp((p[1]-cy)/radius)
  }
 }
}
export function makeHull({top,bottom,width,square=[[0,.35]],belly=[[0,.45]],lean=[[0,0]],bend=[[0,0]],ends=[0,0],arches=[]},{steps=72,around=12}={}){
 for(const [name,list] of Object.entries({top,bottom,width})){
  if(!list||list.length<2)throw new HullError('The hull has no '+name,'Give '+name+' at least two points along the length, such as '+name+' [(-1m,20cm),(1m,25cm)].')
 }
 for(const [name,list] of Object.entries({top,bottom,width,square,belly,lean,bend}))for(let i=1;i<list.length;i++)if(!(list[i][0]>list[i-1][0]))throw new HullError('The points of '+name+' run backwards','List them from the smallest to the largest position along the length.',{row:name,point:i})
 const z0=Math.min(top[0][0],bottom[0][0],width[0][0]),z1=Math.max(top.at(-1)[0],bottom.at(-1)[0],width.at(-1)[0]),length=z1-z0,f=Object.fromEntries(Object.entries({top,bottom,width,square,belly,lean,bend}).map(([k,v])=>[k,throughPoints(v)]))
 if(ends[0]+ends[1]>length)throw new HullError('The rounded ends are longer than the hull','Use smaller ends.')
 // Rings stand closer together where an end closes.
 const cut=[Math.max(ends[0],length*.004),Math.max(ends[1],length*.004)],dense=Math.max(6,Math.round(steps/9)),places=[]
 for(let i=0;i<=dense;i++)places.push(z0+cut[0]*(1-Math.cos(i/dense*Math.PI/2)))
 const middle=steps-2*dense;for(let i=1;i<middle;i++)places.push(z0+cut[0]+(length-cut[0]-cut[1])*i/middle)
 for(let i=dense;i>=0;i--)places.push(z1-cut[1]*(1-Math.cos(i/dense*Math.PI/2)))
 const rings=places.map((z,i)=>{
  const shut=Math.min(1,Math.sqrt(Math.max(0,1-(1-clamp((z-z0)/cut[0]))**2)),Math.sqrt(Math.max(0,1-(1-clamp((z1-z)/cut[1]))**2))),close=Math.max(.02,shut),high=f.top(z),low=f.bottom(z),half=f.width(z)/2
  if(!(high-low>1e-7)||!(half>1e-7))throw new HullError('The hull has no height or width at '+Math.round(z*1e4)/10+'mm','top must stay above bottom, and width above zero. Use ends to close the hull at its ends.',{atM:z,topM:high,bottomM:low,widthM:half*2})
  const wide=low+(high-low)*clamp(f.belly(z),.05,.95),center=(high+low)/2,power=2+8*clamp(f.square(z))**1.6,q=quarter(power,around),slope=clamp(f.lean(z),0,.95),shift=f.bend(z),out=[]
  const put=(a,b,up,side)=>{const h=up?high-wide:wide-low,y=wide+(up?1:-1)*b*h,x=side*a*half*(up?1-slope*b**1.4:1-.12*slope*b);out.push([shift+x*close,center+(y-center)*close,z])}
  for(let k=0;k<around;k++)put(...q[k],true,1);for(let k=around;k>0;k--)put(...q[k],true,-1)
  for(let k=0;k<around;k++)put(...q[k],false,-1);for(let k=around;k>0;k--)put(...q[k],false,1)
  return out
 })
 for(const arch of arches)raiseArch(rings,arch,f)
 const n=around*4,mesh={position:[],normal:[],uv:[],index:[]},sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]],cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]
 rings.forEach((ring,i)=>ring.forEach((p,k)=>{
  const u=sub(ring[(k+1)%n],ring[(k+n-1)%n]),v=sub(rings[Math.min(rings.length-1,i+1)][k],rings[Math.max(0,i-1)][k]);let m=cross(u,v),l=Math.hypot(...m)||1;m=m.map(x=>x/l)
  if(i===0||i===rings.length-1)m=[0,0,i?1:-1]
  mesh.position.push(...p);mesh.normal.push(...m);mesh.uv.push(k/n,i/(rings.length-1))
 }))
 for(let i=0;i<rings.length-1;i++)for(let k=0;k<n;k++){const a=i*n+k,b=i*n+(k+1)%n,c=a+n,d=b+n;mesh.index.push(a,b,c,b,d,c)}
 for(const [i,turn] of [[0,-1],[rings.length-1,1]]){const ring=rings[i],o=mesh.position.length/3,mid=ring.reduce((s,p)=>s.map((x,k)=>x+p[k]/n),[0,0,0]);mesh.position.push(...mid);mesh.normal.push(0,0,turn);mesh.uv.push(.5,.5);for(let k=0;k<n;k++){const a=i*n+k,b=i*n+(k+1)%n;mesh.index.push(...(turn>0?[o,a,b]:[o,b,a]))}}
 return {mesh,length,rings:rings.length}
}
