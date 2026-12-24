// No real thing has perfectly sharp edges. Where two faces meet at an angle, light sees a narrow rounding.
// Only the direction of the surface bends there, so shapes, exports and measurements stay exact.
const cosSharp=Math.cos(26*Math.PI/180)
// Width of the rounding in metres: up to 2 mm, and less on small and thin parts.
export const softness=least=>Math.min(.002,.05*least)
// For triangles beside a sharp outer edge: the width, then the direction of the neighbor across each of the three sides.
export function findEdges(tri,nor,pieces){
 const count=tri.length/9,edgeOf=new Int32Array(count).fill(-1),rows=[]
 let left=700000
 for(const {from,to,width} of pieces){
  const n=to-from;if(!(width>0)||n>150000||n>left)continue
  left-=n
  const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity]
  for(let i=9*from;i<9*to;i++){const k=i%3,x=tri[i];if(x<lo[k])lo[k]=x;if(x>hi[k])hi[k]=x}
  // Corners at the same place count as one, whatever their direction.
  const scale=131071/Math.max(hi[0]-lo[0],hi[1]-lo[1],hi[2]-lo[2],1e-12),names=new Map(),id=new Int32Array(3*n)
  for(let i=0;i<3*n;i++){const o=9*from+3*i,key=(Math.round((tri[o]-lo[0])*scale)*131072+Math.round((tri[o+1]-lo[1])*scale))*131072+Math.round((tri[o+2]-lo[2])*scale);let v=names.get(key);if(v===undefined){v=names.size;names.set(key,v)}id[i]=v}
  const face=t=>{const o=9*t,ax=tri[o+3]-tri[o],ay=tri[o+4]-tri[o+1],az=tri[o+5]-tri[o+2],bx=tri[o+6]-tri[o],by=tri[o+7]-tri[o+1],bz=tri[o+8]-tri[o+2],x=ay*bz-az*by,y=az*bx-ax*bz,z=ax*by-ay*bx,l=Math.hypot(x,y,z)||1;return [x/l,y/l,z/l]}
  const open=new Map(),total=names.size
  const row=t=>{if(edgeOf[t]<0){edgeOf[t]=rows.length/10;rows.push(width,0,0,0,0,0,0,0,0,0)}return 10*edgeOf[t]}
  for(let i=0;i<n;i++)for(let k=0;k<3;k++){
   const a=id[3*i+k],b=id[3*i+(k+1)%3];if(a===b)continue
   const key=a<b?a*total+b:b*total+a,other=open.get(key);if(other===undefined){open.set(key,3*i+k);continue}
   open.delete(key)
   const t=from+i,s=from+Math.floor(other/3),j=other%3,m=face(t),q=face(s);if(m[0]*q[0]+m[1]*q[1]+m[2]*q[2]>cosSharp)continue
   // Outer edges only: the far corner of the neighbor lies behind this face.
   const c=9*s+3*((j+2)%3),e=9*t+3*k;if((tri[c]-tri[e])*m[0]+(tri[c+1]-tri[e+1])*m[1]+(tri[c+2]-tri[e+2])*m[2]>0)continue
   const across=(t,k)=>{const o=9*t+3*k,p=9*t+3*((k+1)%3),v=[nor[o]+nor[p],nor[o+1]+nor[p+1],nor[o+2]+nor[p+2]],l=Math.hypot(...v)||1;return v.map(x=>x/l)},u=across(t,k),v=across(s,j)
   if(u[0]*v[0]+u[1]*v[1]+u[2]*v[2]>.95)continue
   const x=row(t),y=row(s);for(let c=0;c<3;c++){rows[x+1+3*k+c]=v[c];rows[y+1+3*j+c]=u[c]}
  }
 }
 return rows.length?{edgeOf,rows}:null
}
