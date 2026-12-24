// Hats and collars that are cut to the head and the neck of the person who wears them. Lengths are in centimetres.
const clamp=(x,a=0,b=1)=>x<a?a:x>b?b:x,ease=(a,b,x)=>{const t=clamp((x-a)/(b-a));return t*t*(3-2*t)},mix=(a,b,t)=>a+(b-a)*t,sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]],cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],unit=a=>{const n=Math.hypot(...a)||1;return a.map(x=>x/n)}
export const tops=['shirt','tshirt','sweater','rollneck'],hats=['captain','cap','beanie','brim','chef','hard']
export const hatColors={captain:'#171b26',cap:'#2c4a6e',beanie:'#7a2f2a',brim:'#8a7454',chef:'#f4f3ef',hard:'#e8b21a'}
// How far the surface is from a point on an axis, in a direction.
export function reach(distance,from,d,most){let a=0,b=most;for(let i=0;i<22;i++){const m=(a+b)/2;if(distance(from[0]+d[0]*m,from[1]+d[1]*m,from[2]+d[2]*m)<0)a=m;else b=m}return b}

// Rows of points around an axis become one surface. A row of a single point closes it.
export function shell(rows,{ring=true,uv=(i,j)=>[i,j]}={}){
 const n=rows.find(row=>row.length>1).length,points=[],uvs=[],index=[],wide=ring?n+1:n
 rows.forEach((row,j)=>{for(let i=0;i<wide;i++){points.push(row.length>1?row[i%n]:row[0]);uvs.push(...uv(i/n,j))}})
 for(let j=0;j<rows.length-1;j++)for(let i=0;i<wide-1;i++){const a=j*wide+i,b=a+1,c=a+wide,d=c+1;if(rows[j].length>1)index.push(a,c,b);if(rows[j+1].length>1)index.push(b,c,d)}
 return {points,uv:uvs,index}
}
// Smooth normals. Points at the same place share theirs, so that seams of the layout stay invisible.
export function shade({points,uv,index}){
 const names=new Map(),id=points.map(p=>{const key=p.map(x=>Math.round(x*2e3)).join();if(!names.has(key))names.set(key,names.size);return names.get(key)}),sum=Array.from({length:names.size},()=>[0,0,0])
 for(let i=0;i<index.length;i+=3){const [a,b,c]=[0,1,2].map(k=>index[i+k]),n=cross(sub(points[b],points[a]),sub(points[c],points[a]));for(const v of [a,b,c])for(let k=0;k<3;k++)sum[id[v]][k]+=n[k]}
 return {rest:points,normal:id.flatMap(v=>unit(sum[v])),uv,index}
}
export const join=list=>{const out={points:[],uv:[],index:[]};for(const part of list){const first=out.points.length;out.points.push(...part.points);out.uv.push(...part.uv);out.index.push(...part.index.map(i=>i+first))}return out}
export function ball(c,r,n=20){const rows=[];for(let j=0;j<=n/2;j++){const a=j/(n/2)*Math.PI,s=Math.sin(a);rows.push(j&&j<n/2?Array.from({length:n},(_,i)=>{const b=i/n*2*Math.PI;return [c[0]+r[0]*s*Math.sin(b),c[1]+r[1]*Math.cos(a),c[2]+r[2]*s*Math.cos(b)]}):[[c[0],c[1]+r[1]*(j?-1:1),c[2]]])}return shell(rows)}
export function rope(line,r){return shell(line.map((p,i)=>{const d=unit(sub(line[Math.min(line.length-1,i+1)],line[Math.max(0,i-1)])),a=unit(cross(d,Math.abs(d[1])<.9?[0,1,0]:[1,0,0])),b=cross(d,a);return Array.from({length:8},(_,k)=>{const t=-k/8*2*Math.PI;return [0,1,2].map(q=>p[q]+r*(a[q]*Math.cos(t)+b[q]*Math.sin(t)))})}))}

// The lower edge of a hat: above the brows in front, above the ears, and low at the back.
export const hatLine=(z,kind)=>(kind==='beanie'?2.7:3.2)+.14*(z+1)
const N=112
// Pieces of a hat in the space of the head. `distance` measures from the skin.
export function makeHat(kind,{distance,color,trim}){
 const axis=-1,angles=Array.from({length:N},(_,i)=>i/N*2*Math.PI),dirs=angles.map(a=>[Math.sin(a),0,Math.cos(a)]),room=kind==='beanie'?.45:.55
 // The band follows the widest line of the skull at its height. Its outline is evened out, because cloth spans hollows.
 const at=(a,y)=>reach(distance,[0,y,axis],[Math.sin(a),0,Math.cos(a)],16)
 let base=angles.map(a=>{let y=3;for(let k=0;k<4;k++)y=hatLine(axis+Math.cos(a)*at(a,y),kind);return {y,r:Math.max(at(a,y),at(a,y+1.4),at(a,y+2.8))+room}})
 for(let k=0;k<10;k++)base=base.map((p,i)=>{const a=base[(i+N-1)%N],b=base[(i+1)%N];return {y:.5*p.y+.25*(a.y+b.y),r:Math.max(p.r*.6+.4*(.5*p.r+.25*(a.r+b.r)),.5*p.r+.25*(a.r+b.r))}})
 const p0=()=>base.reduce((sum,p)=>sum+p.y,0)/N,front=angles.map(a=>Math.cos(a)),row=run=>base.map((p,i)=>{const [r,y]=run(p,front[i],angles[i]);return [dirs[i][0]*r,y,axis+dirs[i][2]*r]}),tile=(u,j)=>[u*20,j*.45],pieces=[]
 const put=(id,mesh,look)=>pieces.push({id,mesh:shade(mesh),look}),cloth={color,rough:.92},inside=[p=>[p.r-.28,p.y+.05],p=>[p.r-.3,p.y+2.6]]
 // Points along the band in front, for cords and visors.
 const edge=(a,out,up)=>{const x=((a/(2*Math.PI))%1+1)%1*N,i=Math.floor(x)%N,f=x-Math.floor(x),p=base[i],q=base[(i+1)%N],r=mix(p.r,q.r,f)+out;return [Math.sin(a)*r,mix(p.y,q.y,f)+up,axis+Math.cos(a)*r]}
 const visor=(length,drop,half,curve)=>{
  const m=44,n=9,rows=[],thick=.16,at=(i,j,lift)=>{const t=i/m*2-1,a=t*half,far=length*Math.pow(Math.max(0,1-Math.abs(t)**2.6),.62)*j/n,p=edge(a,-.15,.12),s=Math.sin(a)*.55,c=Math.sqrt(1-s*s);return [p[0]+s*far,p[1]-drop*far-curve*(p[0]/8)**2*far/length*1.6-.012*far*far+lift,p[2]+c*far]}
  for(let j=0;j<=n;j++)rows.push(Array.from({length:m+1},(_,i)=>at(i,j,thick)))
  for(let j=n;j>=0;j--)rows.push(Array.from({length:m+1},(_,i)=>at(i,j,-thick)))
  return shell(rows,{ring:false})
 }
 if(kind==='captain'){
  const tall=3.5,wide=2.3
  put('hat',shell([[[0,8.4+tall,axis]],...[.35,.62,.84,.95].map((k,j)=>row((p,f)=>[(p.r+wide)*k,p.y+tall+2.9+.9*f-[-.55,-.3,-.05,.1][j]*-1-.0*k])),
   ...[[1,2.55],[1.012,2.05],[.99,1.55]].map(([k,h])=>row((p,f)=>[(p.r+wide)*k,p.y+tall+h+.9*f])),row((p,f)=>[p.r+wide*.55,p.y+tall+.75+.45*f]),row(p=>[p.r+.16,p.y+tall+.1]),row(p=>[p.r+.1,p.y+tall-.15]),row(p=>[p.r+.1,p.y+.1]),row(p=>[p.r-.05,p.y]),...inside.map(row)],{uv:tile}),cloth)
  put('hat_band',shell([row(p=>[p.r+.05,p.y+tall-.35]),row(p=>[p.r+.2,p.y+tall-.45]),row(p=>[p.r+.2,p.y+.35]),row(p=>[p.r+.05,p.y+.25])],{uv:tile}),{color:'#0d0e12',rough:.7})
  put('hat_visor',visor(5.4,.5,1.12,.5),{color:'#08090b',rough:.12,coat:1})
  const cord=Array.from({length:61},(_,i)=>{const t=i/60*2-1;return edge(t*1.22,.42,.55+.35*(1-t*t)*-1+.35)})
  put('hat_cord',join([rope(cord,.2),rope(cord.map(p=>[p[0]*1.004,p[1]+.42,p[2]+.02]),.2),...[-1.24,1.24].map(a=>ball(edge(a,.45,.78),[.48,.48,.48]))]),{color:trim||'#c9a04a',rough:.3,metal:.9})
  const c=edge(0,.28,2.15);put('hat_badge',join([ball(c,[1.25,1.05,.36]),...Array.from({length:11},(_,i)=>{const a=(i/10-.5)*4.4+Math.PI;return ball([c[0]+1.85*Math.sin(a),c[1]+.1+1.35*Math.cos(a),c[2]-.06],[.36,.3,.22],10)}),ball([c[0],c[1]+1.75,c[2]-.05],[.7,.45,.26],12)]),{color:trim||'#c9a04a',rough:.32,metal:.9})
  put('hat_mark',join([rope([[c[0],c[1]+.6,c[2]+.36],[c[0],c[1]-.55,c[2]+.36]],.1),rope(Array.from({length:9},(_,i)=>{const a=(i/8-.5)*2.3+Math.PI;return [c[0]+.58*Math.sin(a),c[1]+.02+.6*Math.cos(a),c[2]+.31]}),.1),rope([[c[0]-.32,c[1]+.34,c[2]+.36],[c[0]+.32,c[1]+.34,c[2]+.36]],.09)]),{color:'#1c2233',rough:.4})
 }else if(kind==='beanie'){
  const dome=(p,a,t)=>{const q=t*Math.PI/2;return [(p.r+.35)*Math.cos(q)**.62+.12*Math.sin(a*3+t*6)*t*(1-t)*2,mix(p.y,14.2,Math.sin(q))+.2*Math.sin(a*2+1)*t*(1-t)*2]}
  put('hat',shell([[[0,14.2,axis]],...Array.from({length:20},(_,j)=>{const t=1-(j+1)/21;return row((p,f,a)=>{const [r,y]=dome(p,a,t);return [r,y]})}),row(p=>[p.r+.3,p.y+3]),row(p=>[p.r+.3,p.y]),...inside.map(row)],{uv:(u,j)=>[u*20,-j*.3]}),{...cloth,cloth:'knit'})
  put('hat_brim',shell([row(p=>[p.r+.35,p.y+4.6]),row(p=>[p.r+.85,p.y+4.75]),row(p=>[p.r+1.15,p.y+4.3]),row(p=>[p.r+1.25,p.y+2.4]),row(p=>[p.r+1.15,p.y+.2]),row(p=>[p.r+.75,p.y-.25]),row(p=>[p.r-.1,p.y]),row(p=>[p.r-.2,p.y+2])],{uv:(u,j)=>[u*20,-[0,.1,.3,1,1.7,1.9,2.1,2.8][j]]}),{...cloth,cloth:'knit'})
 }else if(kind==='chef'){
  // A high band and a soft crown with pleats.
  const pleat=(a,t)=>.42*t*Math.cos(a*22)+.5*t*Math.sin(a*3+1),puff=[[.05,7.4],[1.5,8.4],[2.9,10.4],[3.5,12.6],[2.9,14.6],[.6,15.9]]
  put('hat',shell([[[0,p0()+15.6,axis]],...[.35,.62,.84].map((k,j)=>row((p,f,a)=>[(p.r+.6)*k+pleat(a,.6*k),p.y+16.1-.25*j+.35*Math.sin(a*2+j)])),...puff.slice().reverse().map(([o,h],j)=>row((p,f,a)=>[p.r+o+pleat(a,Math.min(1,o/2)),p.y+h+.3*Math.sin(a*2+1)*(o/3.5)])),row(p=>[p.r-.1,p.y+7]),...inside.map(row)],{uv:(u,j)=>[u*20,-j*.5]}),cloth)
  put('hat_band',shell([row(p=>[p.r+.05,p.y+7.5]),row(p=>[p.r+.35,p.y+7.5]),row(p=>[p.r+.4,p.y+3.6]),row(p=>[p.r+.35,p.y-.1]),row(p=>[p.r+.02,p.y-.1])],{uv:tile}),cloth)
 }else if(kind==='hard'){
  // A helmet for building sites: a smooth dome with three ribs and a short brim all around.
  const rib=a=>{const x=Math.sin(a);return .32*(Math.exp(-((x/.09)**2))+.7*Math.exp(-(((Math.abs(x)-.34)/.07)**2)))},dome=(p,a,t)=>{const q=t*Math.PI/2;return [(p.r+1.5)*Math.cos(q)**.82+rib(a)*(1-t),mix(p.y+.4,16.2,Math.sin(q))+rib(a)*t]}
  put('hat',shell([[[0,16.5,axis]],...Array.from({length:22},(_,j)=>{const t=1-(j+1)/23;return row((p,f,a)=>dome(p,a,t))}),row((p,f)=>[p.r+1.75,p.y+.2]),row((p,f)=>[p.r+2.4+2.6*Math.max(0,f)**2,p.y-.25-.5*Math.max(0,f)]),row((p,f)=>[p.r+2.35+2.6*Math.max(0,f)**2,p.y-.5-.5*Math.max(0,f)]),row(p=>[p.r+1.2,p.y-.05]),...inside.map(row)],{uv:tile}),{color,rough:.22,coat:.6})
 }else if(kind==='cap'){
  const crown=(p,f,a,t)=>{const y=mix(p.y,12.7,Math.sin(t*Math.PI/2)),seam=Math.exp(-(((((a+Math.PI/6)%(Math.PI/3))-Math.PI/6)/.022)**2));return [(p.r+.12)*Math.cos(t*Math.PI/2)**.72*(1-.012*seam),y+.5*f*Math.sin(t*Math.PI)*.6]}
  put('hat',shell([[[0,12.7,axis]],...Array.from({length:22},(_,j)=>row((p,f,a)=>crown(p,f,a,1-(j+1)/23))),row(p=>[p.r+.12,p.y]),row(p=>[p.r-.05,p.y-.08]),...inside.map(row)],{uv:tile}),cloth)
  put('hat_visor',visor(7.2,.16,1.02,1.5),{color:trim||color,rough:.9});put('hat_button',ball([0,12.75,axis],[.75,.35,.75]),{color:trim||color,rough:.8})
 }else{
  const tall=10.2,width=6.2,pinch=(a,t)=>.9*t*(Math.exp(-(((a-.55)/.35)**2))+Math.exp(-(((a-2*Math.PI+.55)/.35)**2))),brim=(p,f,k)=>[p.r+width*k,p.y+.1-.9*Math.sin(k*2.2)*.5*f+1.5*k*k*(f<0?-f:0)+.35*k*k*Math.abs(Math.sin(Math.acos(clamp(f,-1,1))))]
  put('hat',shell([[[0,tall+1.2,axis]],...[[.3,.05],[.6,.5],[.82,1.05],[.93,1]].map(([k,h])=>row((p,f,a)=>[(p.r-1.1)*k-pinch(a,1),p.y+tall-1.7+h*1.1+.5*f])),...[.95,.8,.55,.3,.1].map(t=>row((p,f,a)=>[p.r+.12-1.2*t*t-pinch(a,t*t),p.y+(tall-1.5)*t+.5*f*t])),
   ...[0,.2,.45,.7,.9,1].map(k=>row((p,f)=>brim(p,f,k))),...[1,.8,.4,0].map(k=>row((p,f)=>{const [r,y]=brim(p,f,k);return [r-(k?0:.25),y-.22]})),row(p=>[p.r-.3,p.y+2.6])],{uv:tile}),{color,rough:.86})
  put('hat_band',shell([row(p=>[p.r+.1,p.y+3.1]),row(p=>[p.r+.3,p.y+3]),row(p=>[p.r+.34,p.y+.45]),row(p=>[p.r+.1,p.y+.4])],{uv:tile}),{color:trim||'#2a211b',rough:.55})
 }
 return pieces
}
export const glassesKinds=['round','square','sun']
// Frames sit on the nose before the eyes and reach back over the ears.
export function makeGlasses(kind,{distance,color}){
 const pieces=[],half=kind==='round'?2.25:2.75,tall=kind==='round'?2.2:kind==='sun'?2.25:1.9,power=kind==='round'?2:3.4,cx=3.35,cy=kind==='sun'?-.35:-.25,front=(x,y)=>{let z=13;while(z>3&&distance(x,y,z)>.02)z-=.05;return z}
 const depth=Math.max(front(0,.3)+.1,front(3.1,.1)+1.15,front(cx,cy+tall*.8)+.35,front(cx,cy-tall)+.3),bow=x=>depth-.032*x*x,loop=s=>Array.from({length:56},(_,i)=>{const a=i/56*2*Math.PI,c=Math.cos(a),q=Math.sin(a),x=s*(cx+Math.sign(c)*Math.abs(c)**(2/power)*half),y=cy+Math.sign(q)*Math.abs(q)**(2/power)*tall;return [x,y,bow(x)]})
 const ring=(line,r)=>shell([...line,line[0]].map((p,i)=>{const n=line.length,d=unit(sub(line[(i+1)%n],line[(i+n-1)%n])),a=[0,0,1],b=unit(cross(d,a));return Array.from({length:8},(_,k)=>{const t=-k/8*2*Math.PI;return [0,1,2].map(q=>p[q]+r*(a[q]*Math.cos(t)*1.3+b[q]*Math.sin(t)))})})),frame=[],lens=[]
 for(const s of [1,-1]){
  const line=loop(s);frame.push(ring(line,kind==='round'?.11:.2));const middle=[s*cx,cy,bow(cx)+.08],n=line.length;lens.push({points:[middle,...line,[s*cx,cy,bow(cx)-.02],...line.map(p=>[p[0],p[1],p[2]-.1])],uv:Array(4*(n+1)).fill(0),index:line.flatMap((_,i)=>{const a=1+i,b=1+(i+1)%n,o=n+1,f=s>0?[0,a,b]:[0,b,a],g=s>0?[o,o+b,o+a]:[o,o+a,o+b];return [...f,...g]})})
  // The arm runs beside the temple and bends down behind the ear.
  const ear=[s*8.15,.75,-2.1],start=[s*(cx+half),cy+tall*.45,bow(cx+half)],mid=[s*8.05,.95,3.2];frame.push(rope([start,[s*7.75,cy+tall*.45,bow(cx+half)-.9],mid,ear,[s*8,-.6,-3.1],[s*7.7,-1.7,-3.4]],kind==='round'?.1:.17))
 }
 frame.push(rope(Array.from({length:9},(_,i)=>{const t=i/8*2-1;return [t*(cx-half+.1),cy+tall*.25+.32*(1-t*t),bow(0)+.02]}),kind==='round'?.11:.2))
 pieces.push({id:'glasses',mesh:shade(join(frame)),look:{color:color||(kind==='round'?'#b08d4c':'#17181b'),rough:.25,metal:kind==='round'?.9:0,coat:kind==='round'?0:.6}})
 pieces.push({id:'lenses',mesh:shade(join(lens)),look:kind==='sun'?{color:'#0b0d10',rough:.04,coat:1}:{color:'#f4f8fa',rough:.03,clear:true}})
 return pieces
}
// The collar of a sweater, in the space of the body. `roll` folds a high one over.
export function makeCollar({distance,chin,back,roll}){
 const middle=y=>{let a=-3,b=2;const step=.25;for(let k=0;k<40&&distance(0,y,a)<0;k++)a-=step;for(let k=0;k<40&&distance(0,y,b)<0;k++)b+=step;return (a+b)/2}
 const n=96,angles=Array.from({length:n},(_,i)=>i/n*2*Math.PI),low=roll?6.6:3.1,skin=new Map()
 const radius=(i,y)=>{const key=i+':'+Math.round(y*8);if(!skin.has(key)){const Y=Math.round(y*8)/8;skin.set(key,Math.min(8.8,reach(distance,[0,Y,middle(Y)],[Math.sin(angles[i]),0,Math.cos(angles[i])],12)))}return skin.get(key)}
 const row=run=>{let list=angles.map((a,i)=>{const f=Math.cos(a),top=mix(back,chin,(f+1)/2)-(roll?0:3.4),[out,y]=run(top,a),h=top+y;return {a,h,r:radius(i,h)+out+(roll?.09*Math.sin(a*5+y*1.7)+.06*Math.sin(a*11-y*2):.035*Math.cos(a*48))}});for(let k=0;k<5;k++)list=list.map((p,i)=>({...p,r:.5*p.r+.25*(list[(i+n-1)%n].r+list[(i+1)%n].r)}));return list.map(({a,h,r})=>[Math.sin(a)*r,h,middle(h)+Math.cos(a)*r])}
 const rows=roll?[[.2,-3.2],[.28,-.5],[.55,-.05],[.95,.02],[1.35,-.35],[1.62,-1.3],[1.72,-2.3],[1.64,-3.2],[1.4,-3.8],[1.02,-3.9],[.8,-3.6],[.8,-4.6],[1,-low]]:[[.25,-1.8],[.35,-.3],[.6,0],[.95,-.15],[1.12,-.8],[1.15,-1.7],[1.05,-2.4],[.9,-low]]
 let run=0;const lengths=rows.map((p,i)=>run+=i?Math.hypot(p[0]-rows[i-1][0],p[1]-rows[i-1][1]):0)
 return shade(shell(rows.map(([out,y])=>row(()=>[out,y])),{uv:(u,j)=>[u*Math.round(42/3),-lengths[j]/3]}))
}
// Lay cloth out for a repeating pattern: around the body and around each arm or leg. `size` is the width of one tile,
// `on` tells which places belong to a limb.
export function layCloth(mesh,arms,size,{on=(p,s,along)=>p[0]*s>14&&along>3,girth=38}={}){
 const out={rest:[],position:[],normal:[],index:[]},uv=[],names=new Map(),charts=arms.map(({from,d})=>{const side=unit(cross(d,[0,0,1]));return p=>{const q=sub(p,from),along=q[0]*d[0]+q[1]*d[1]+q[2]*d[2],x=q[0]*side[0]+q[1]*side[1]+q[2]*side[2];return {along,a:Math.atan2(x,q[2]),r:Math.round(girth/size)/(2*Math.PI),v:along/size}}}),trunk=p=>({a:Math.atan2(p[0],p[2]),r:Math.round(96/size)/(2*Math.PI),v:-p[1]/size})
 for(let i=0;i<mesh.index.length;i+=3){
  const t=[0,1,2].map(k=>mesh.index[i+k]),middle=[0,1,2].map(k=>(mesh.rest[t[0]][k]+mesh.rest[t[1]][k]+mesh.rest[t[2]][k])/3),arm=arms.findIndex(({s},k)=>on(middle,s,charts[k](middle).along)),chart=arm<0?trunk:charts[arm];let first=null
  for(const v of t){
   const q=chart(mesh.rest[v]);let turn=0;if(first===null)first=q.a;else{while(q.a+turn-first>Math.PI)turn-=2*Math.PI;while(q.a+turn-first<-Math.PI)turn+=2*Math.PI}
   const key=v+':'+arm+':'+Math.round(turn);if(!names.has(key)){names.set(key,out.rest.length);out.rest.push(mesh.rest[v]);out.position.push(...mesh.position.slice(3*v,3*v+3));out.normal.push(...mesh.normal.slice(3*v,3*v+3));uv.push((q.a+turn)*q.r,q.v)}
   out.index.push(names.get(key))
  }
 }
 return Object.assign(mesh,out,{uv})
}
