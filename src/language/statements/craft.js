// Threads, ropes, dials and zips, and two ways to take material away: hollow and recess.
import {nameOf,recall} from '../../memory.js'
import {geometryKernel,makeSolid} from '../../boolean.js'
import {removeNeedles} from '../../cleanup.js'
import {fit,makeTree} from '../../distance.js'
import {finishNormals} from '../../fillet.js'
import {textOutlines} from '../../glyphs.js'
import {buildTree} from '../../photo/bvh.js'
import {gather,readMesh} from '../../pose.js'
import {castRay} from '../../thickness.js'
import {topology} from '../../topology.js'
import {addExtra,depthOf,flowing,lift,place,readText,readView,roundCorners} from './hull.js'

const add=(a,b,k=1)=>[a[0]+k*b[0],a[1]+k*b[1],a[2]+k*b[2]],sub=(a,b)=>add(a,b,-1),dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],size=a=>Math.hypot(a[0],a[1],a[2]),unit=a=>{const n=size(a)||1;return [a[0]/n,a[1]/n,a[2]/n]},clamp=(x,a=0,b=1)=>x<a?a:x>b?b:x
function need(s,ok,message,hint){if(!ok)s.failHead('RANGE',message,hint)}

// --- Meshes that the shape statement places and paints ----------------------------------
export const craftMakers={
 // thread stud radius 4mm length 3cm pitch 1.25mm [depth .7mm] [left]
 thread(s){
  const o={radius:null,length:null,pitch:null,depth:null};let hand=1;while(Object.hasOwn(o,s.peek())||s.peek()==='left_hand'){const key=s.name();if(key==='left_hand')hand=-1;else o[key]=s.length()}
  need(s,o.radius>0&&o.length>0,'A thread needs a radius and a length','Write thread stud radius 4mm length 3cm pitch 1.25mm.');const {radius:r,length:l}=o,pitch=o.pitch??r*.32,depth=o.depth??pitch*.61
  need(s,pitch>0&&depth>0&&depth<r*.6&&l/pitch<=400,'Invalid thread','Use a pitch from '+Math.ceil(l/400*1e5)/100+'mm, and a depth below '+Math.floor(r*6e4)/100+'mm.')
  // The ridge climbs once around per pitch and fades out at both ends.
  const around=48,rows=Math.ceil(l/pitch*8),out={position:[],index:[]},wave=t=>{const q=t-Math.floor(t);return clamp(Math.abs(q-.5)*2*1.24-.12)}
  for(let j=0;j<=rows;j++)for(let i=0;i<around;i++){const y=(j/rows-.5)*l,a=i/around*2*Math.PI,end=Math.min(y+l/2,l/2-y)/pitch,cut=wave(y/pitch-hand*i/around)*clamp(end*1.1),q=r-depth*cut-(end<.7?depth*.9*(1-end/.7):0);out.position.push(Math.sin(a)*q,y,Math.cos(a)*q)}
  for(let j=0;j<rows;j++)for(let i=0;i<around;i++){const a=j*around+i,b=j*around+(i+1)%around,c=a+around,d=b+around;out.index.push(a,b,d,a,d,c)}
  for(const [row,up] of [[0,-1],[rows,1]]){const o=out.position.length/3;out.position.push(0,(row/rows-.5)*l,0);for(let i=0;i<around;i++){const a=row*around+i,b=row*around+(i+1)%around;out.index.push(o,...(up>0?[a,b]:[b,a]))}}
  return {mesh:out}
 },
 // rope line (8mm) [(x,y,z),...] [strands 3] [lay 6cm] [sag 10cm]
 rope(s){
  const r=s.lengths(1)[0],points=s.series(()=>s.lengths(3),400),o={strands:3,lay:null,sag:0};while(Object.hasOwn(o,s.peek())){const key=s.name();o[key]=key==='strands'?s.number():s.length()}
  need(s,r>0&&points.length>1&&Number.isInteger(o.strands)&&o.strands>=2&&o.strands<=8,'Invalid rope','Write rope line (8mm) [(0,1m,0),(1m,1m,0)] strands 3 sag 10cm, with 2 to 8 strands.')
  const line=[];if(o.sag)for(let i=0;i<points.length-1;i++)for(let k=i?1:0;k<=30;k++){const t=k/30,p=add(points[i],sub(points[i+1],points[i]),t);p[1]-=o.sag*4*t*(1-t);line.push(p)}else if(points.length===2)line.push(...points);else for(let i=0;i<points.length-1;i++){const at=k=>points[clamp(k,0,points.length-1)],[a,b,c,d]=[at(i-1),at(i),at(i+1),at(i+2)];for(let k=0;k<14;k++){const t=k/14,t2=t*t,t3=t2*t;line.push([0,1,2].map(q=>.5*(2*b[q]+(c[q]-a[q])*t+(2*a[q]-5*b[q]+4*c[q]-d[q])*t2+(3*b[q]-a[q]-3*c[q]+d[q])*t3)))}}
  if(!o.sag&&points.length>2)line.push(points.at(-1));const run=[0];for(let i=1;i<line.length;i++)run.push(run[i-1]+size(sub(line[i],line[i-1])));const total=run.at(-1),lay=o.lay??r*7,steps=Math.min(2600,Math.ceil(total/lay*14)),n=o.strands,own=r/(1+1/Math.sin(Math.PI/n)),out={position:[],index:[]},spine=[];need(s,total>0&&lay>r,'Invalid rope','Give two different points and a lay longer than the radius.')
  let up=null;for(let k=0,i=0;k<=steps;k++){const want=total*k/steps;while(i<line.length-2&&run[i+1]<want)i++;const d=unit(sub(line[i+1],line[i])),p=add(line[i],sub(line[i+1],line[i]),clamp((want-run[i])/(run[i+1]-run[i]||1)));up??=Math.abs(d[1])<.9?[0,1,0]:[1,0,0];up=unit(add(up,d,-dot(up,d)));spine.push({p,up,side:cross(up,d),a:want/lay*2*Math.PI})}
  for(let q=0;q<n;q++){
   const path=spine.map(({p,up,side,a})=>{const t=a+q/n*2*Math.PI;return add(add(p,side,Math.cos(t)*(r-own)),up,Math.sin(t)*(r-own))}),first=out.position.length/3,around=8;let u=null
   path.forEach((p,i)=>{const d=unit(sub(path[Math.min(steps,i+1)],path[Math.max(0,i-1)]));u??=Math.abs(d[1])<.9?[0,1,0]:[1,0,0];u=unit(add(u,d,-dot(u,d)));const v=cross(u,d);for(let k=0;k<around;k++){const t=k/around*2*Math.PI;out.position.push(...add(add(p,v,Math.cos(t)*own*.995),u,Math.sin(t)*own*.995))}})
   for(let i=0;i<steps;i++)for(let k=0;k<around;k++){const a=first+i*around+k,b=first+i*around+(k+1)%around,c=a+around,d=b+around;out.index.push(a,b,c,b,d,c)}
   for(let k=1;k<around-1;k++){const l=first+steps*around;out.index.push(first,first+k+1,first+k,l,l+k,l+k+1)}
  }
  return {mesh:out,stay:true}
 },
 // gem stone brilliant width 8mm: cut stones with flat facets. The point looks down, the table up.
 gem(s){
  const cuts=['brilliant','emerald','princess','cabochon','hexagon'],t=s.tok(),cut=s.name();if(!cuts.includes(cut))s.fail('CLAUSE','Unknown cut '+cut,'Use '+cuts.join(', ')+'.',s.c.suggest(cut,cuts),t);s.take('width');const w=s.peek()==='('?s.lengths(2):Array(2).fill(s.length()),height=s.eat('height')?s.length():null;need(s,w.every(x=>x>0)&&(height===null||height>0),'A gem needs a width','Write gem stone brilliant width 8mm, or width (12mm,8mm) for a long one.')
  const kernel=geometryKernel(),points=[],r=.5,ring=(n,radius,y,turn=0)=>{for(let i=0;i<n;i++){const a=(i+turn)/n*2*Math.PI;points.push([Math.sin(a)*radius,y,Math.cos(a)*radius])}},corners=(x,z,c,y)=>{for(const [a,b] of [[1,1],[1,-1],[-1,-1],[-1,1]])points.push([a*x,y,b*(z-c)],[a*(x-c),y,b*z])}
  if(cut==='brilliant'){ring(8,r*.56,.155);ring(8,r*.79,.108,.5);ring(16,r,.016,.5);ring(16,r,-.012,.5);ring(8,r*.42,-.29,.5);points.push([0,-.435,0])}
  else if(cut==='emerald'){for(const [k,y] of [[.62,.14],[.8,.1],[1,.02],[1,-.015],[.8,-.17],[.52,-.3],[.12,-.42]])corners(r*k,r*k*.99,r*k*.3,y)}
  else if(cut==='princess'){for(const [k,y] of [[.66,.11],[.85,.075],[1,.015],[1,-.015],[.62,-.24]])corners(r*k,r*k,r*k*.03,y);points.push([0,-.45,0])}
  else if(cut==='hexagon'){ring(6,r*.6,.14);ring(6,r,.02);ring(6,r,-.02);ring(6,r*.5,-.28);ring(6,r*.08,-.4)}
  else{for(let j=0;j<=10;j++){const a=j/10*Math.PI/2;ring(40,Math.max(.002,r*Math.cos(a)),.36*Math.sin(a))}ring(40,r*.96,-.05)}
  const low=Math.min(...points.map(p=>p[1])),high=Math.max(...points.map(p=>p[1])),ky=height?height/(high-low):Math.min(...w),solid=kernel.Manifold.hull(points.map(([x,y,z])=>[x*w[0],y*ky,z*w[1]]))
  // Every facet keeps its own flat shading.
  try{const m=solid.getMesh(),position=[],index=[];for(let i=0;i<m.triVerts.length;i++){const v=m.triVerts[i]*m.numProp;position.push(m.vertProperties[v],m.vertProperties[v+1],m.vertProperties[v+2]);index.push(i)}return {mesh:{position,index},flat:cut!=='cabochon'}}finally{solid.delete()}
 },
 // wing right span 3m root 1.2m tip 50cm [sweep 25deg] [rise 5deg] [twist -3deg] [thick .12] [curve .03]
 wing(s){
  const o={span:null,root:null,tip:null,sweep:0,rise:0,twist:0,thick:.12,curve:.02,round:true},words=['span','root','tip','sweep','rise','twist','thick','curve'];while(words.includes(s.peek())){const key=s.name();o[key]=['span','root','tip'].includes(key)?s.length():['thick','curve'].includes(key)?s.number():s.angle()}
  o.tip??=o.root;need(s,o.span>0&&o.root>0&&o.tip>0&&o.thick>.005&&o.thick<=.6&&Math.abs(o.curve)<=.2&&Math.abs(o.sweep)<80&&Math.abs(o.rise)<89,'Invalid wing','Write wing right span 3m root 1.2m tip 50cm sweep 25deg thick .12. thick and curve are shares of the depth.')
  // The section of the four-digit series: round nose toward +Z, sharp tail. The span runs along +X from the origin.
  const n=26,half=x=>5*o.thick*(.2969*Math.sqrt(x)-.126*x-.3516*x*x+.2843*x**3-.1036*x**4),camber=x=>x<.4?o.curve/.16*(.8*x-x*x):o.curve/.36*(.2+.8*x-x*x),line=[];for(let i=0;i<=n;i++){const x=(1+Math.cos(i/n*Math.PI))/2;line.push([x,camber(x)+half(x)])}for(let i=1;i<n;i++){const x=(1-Math.cos(i/n*Math.PI))/2;line.push([x,camber(x)-half(x)])}
  const out={position:[],index:[]},rows=[],m=line.length;for(let i=0;i<=22;i++)rows.push(i/22*.96);for(let i=1;i<=7;i++)rows.push(.96+.04*Math.sin(i/7*Math.PI/2));const tan=q=>Math.tan(q*Math.PI/180)
  rows.forEach(t=>{const near=t>.96?Math.sqrt(Math.max(.0004,1-((t-.96)/.04)**2)):1,depth=(o.root+(o.tip-o.root)*t)*(.55+.45*near),a=o.twist*t*Math.PI/180,c=Math.cos(a),q=Math.sin(a);for(const [x,y] of line){const z=(.25-x)*depth,h=y*depth*near;out.position.push(o.span*t,h*c+z*q+o.span*t*tan(o.rise),z*c-h*q-o.span*t*tan(o.sweep))}})
  for(let j=0;j<rows.length-1;j++)for(let i=0;i<m;i++){const a=j*m+i,b=j*m+(i+1)%m,c=a+m,d=b+m;out.index.push(a,c,b,b,c,d)}
  for(const [row,flip] of [[0,false],[rows.length-1,true]])for(let i=0;i<n;i++){const a=row*m+i,b=row*m+i+1,c=row*m+(m-i)%m,d=row*m+(m-i-1)%m;const push=(x,y,z)=>{if(x!==y&&y!==z&&x!==z)out.index.push(...(flip?[x,z,y]:[x,y,z]))};push(a,b,c);push(b,d,c)}
  for(let i=0;i<out.index.length;i+=3)[out.index[i+1],out.index[i+2]]=[out.index[i+2],out.index[i+1]]
  return {mesh:out,stay:true}
 },
 // roof cover (10m,8m) rise 3m [hip] [over 50cm] [thick 12cm]: the ridge runs along X, the eaves lie at the height of its placement
 roof(s){
  const [w,d]=s.lengths(2),o={rise:null,over:0,thick:null};let hip=false;while(s.peek()==='hip'||Object.hasOwn(o,s.peek())){const key=s.name();if(key==='hip')hip=true;else o[key]=s.length()}
  need(s,w>0&&d>0&&o.rise>0&&o.over>=0,'Invalid roof','Write roof cover (10m,8m) rise 3m over 50cm. The size is that of the house below.');const slope=o.rise/(d/2),x=w/2+o.over,z=d/2+o.over,low=-o.over*slope,t=o.thick??Math.min(d*.02,.16),cut=hip?Math.min(x*.98,z):0,kernel=geometryKernel(),up=Math.hypot(1,slope)*t
  const top=[[x,low,z],[x,low,-z],[-x,low,-z],[-x,low,z],[x-cut,o.rise,0],[cut-x,o.rise,0]],solid=(list,h)=>{const m=kernel.Manifold.hull(list.flatMap(p=>[[p[0],p[1]+h,p[2]],[p[0],low-1,p[2]]]));return m},outer=solid(top,up),inner=solid(top,0),lower=kernel.Manifold.cube([4*x,2,4*z],true).translate([0,low-1,0]);let shell,out
  try{shell=outer.subtract(inner);out=shell.subtract(lower);const m=out.getMesh(),position=[];for(let i=0;i<m.vertProperties.length;i+=m.numProp)position.push(m.vertProperties[i],m.vertProperties[i+1],m.vertProperties[i+2]);return {mesh:{position,index:Array.from(m.triVerts)},stay:true,center:true}}finally{for(const q of [outer,inner,lower,shell,out])q?.delete()}
 },
 // dial scale radius 4cm [from 120deg to -120deg] ticks 40 [major 5] [length 4mm] [numbers 0 to 200 size 5mm] [raise .4mm]
 dial(s){
  const o={radius:null,from:90,to:-270,ticks:null,major:5,length:null,width:null,raise:null,size:null,numbers:null,weight:.15}
  while(s.peek()&&Object.hasOwn(o,s.peek())&&s.peek()!=='to'){
   const key=s.name();if(key==='from'){o.from=s.angle();s.take('to');o.to=s.angle()}else if(key==='numbers'){const a=s.number();s.take('to');o.numbers=[a,s.number()]}else if(['ticks','major','weight'].includes(key))o[key]=s.number();else o[key]=s.length()
  }
  need(s,o.radius>0&&Number.isInteger(o.ticks)&&o.ticks>=1&&o.ticks<=2000&&Number.isInteger(o.major)&&o.major>=1&&o.from!==o.to,'Invalid dial','Write dial scale radius 4cm from 120deg to -120deg ticks 40 major 5 numbers 0 to 200 size 5mm. ticks is the number of steps.')
  const r=o.radius,long=o.length??r*.1,wide=o.width??Math.max(r*.006,Math.min(r*.02,Math.abs(o.to-o.from)*Math.PI/180*r/o.ticks*.24)),high=o.raise??r*.01,full=Math.abs(Math.abs(o.to-o.from)-360)<1e-6,kernel=geometryKernel(),made=[],keep=q=>{made.push(q);return q}
  try{
   const shapes=[],tall=o.size??r*.13
   for(let i=0;i<=o.ticks-(full?1:0);i++){const a=(o.from+(o.to-o.from)*i/o.ticks)*Math.PI/180,big=i%o.major===0,l=big?long:long*.55,w=(big?wide*1.7:wide)/2,c=Math.cos(a),q=Math.sin(a),at=(u,v)=>[c*u-q*v,q*u+c*v];shapes.push(keep(new kernel.CrossSection([[at(r-l,-w),at(r,-w),at(r,w),at(r-l,w)]])))
    if(o.numbers&&big){const t=i/o.ticks,value=o.numbers[0]+(o.numbers[1]-o.numbers[0])*t,words=String(Math.round(value*1000)/1000),{outlines,width}=textOutlines(kernel,full&&i===0&&o.numbers[1]>o.numbers[0]&&o.numbers[0]===0?String(o.numbers[1]):words,{size:tall,weight:o.weight}),far=r-long-tall*.62-Math.abs(c)*width*.36;shapes.push(keep(keep(new kernel.CrossSection(outlines)).translate([c*far,q*far-tall/2])))}
   }
   const solid=keep(kernel.Manifold.extrude(keep(kernel.CrossSection.union(shapes)).toPolygons(),high)),m=solid.getMesh(),position=[];for(let i=0;i<m.vertProperties.length;i+=m.numProp)position.push(m.vertProperties[i],m.vertProperties[i+1],m.vertProperties[i+2]-high/2);return {mesh:{position,index:Array.from(m.triVerts)},center:true}
  }finally{for(let i=made.length-1;i>=0;i--)made[i].delete()}
 }
}

// --- Changes to a finished part ---------------------------------------------------------
const plain=solid=>{const m=solid.getMesh(),position=[],n=m.numProp;for(let i=0;i<m.vertProperties.length;i+=n)position.push(m.vertProperties[i],m.vertProperties[i+1],m.vertProperties[i+2]);const clean=removeNeedles(position,Array.from(m.triVerts),{shortest:1e-6,thinnest:1e-6});return finishNormals(clean.position,clean.index)}
function solidOf(s,model,target,keep){try{return s.c.solidOf(target.id,()=>makeSolid(model.objects.get(target.id)))}catch{s.failHead('SOLID',target.id+' is not a closed solid','Use a closed part.',{parts:[target.id]})}}
function finish(s,id,target,mesh,fields){
 const {c}=s,node={kind:'mesh',id,mesh,...c.finishOf(target.id)},{report,box}=c.withModel([node],model=>({report:topology(model.objects.get(id),{allowInnerShells:true}),box:c.boundsOf(model.box(model.root))}))
 if(!report.watertight)s.failHead('SOLID','The result is not closed','Use a slightly different size or depth.',{topology:report})
 c.count(s,report.triangles);c.addPart(s,node,{id,line:s.head.line,kind:'boolean',operands:[target.id],...(target.folds?{folds:true}:{}),...fields,...box});c.meshReports.set(id,report);c.consumed.add(target.id);c.paint(id,{source:target.id})
}
// Distance to the surface of a closed mesh, negative inside.
function signedDistance(corners){
 const {bounds,links,order}=buildTree(Float32Array.from(corners)),stack=new Int32Array(128);let lx=0,ly=0,lz=0,last=Infinity
 return (x,y,z)=>{
  // The surface cannot be farther than at the point asked before, plus the way from there.
  let best=((last+Math.hypot(x-lx,y-ly,z-lz))*1.00001+1e-9)**2,sign=1,sure=0,top=0,node=0
  const gap=n=>{const o=6*n,a=Math.max(bounds[o]-x,0,x-bounds[o+3]),b=Math.max(bounds[o+1]-y,0,y-bounds[o+4]),c=Math.max(bounds[o+2]-z,0,z-bounds[o+5]);return a*a+b*b+c*c}
  for(;;){
   if(gap(node)<=best*1.0000001){
    const count=links[2*node+1],first=links[2*node]
    if(count)for(let i=first;i<first+count;i++){
     const o=9*order[i],ax=corners[o],ay=corners[o+1],az=corners[o+2],ux=corners[o+3]-ax,uy=corners[o+4]-ay,uz=corners[o+5]-az,vx=corners[o+6]-ax,vy=corners[o+7]-ay,vz=corners[o+8]-az,px=x-ax,py=y-ay,pz=z-az,d1=ux*px+uy*py+uz*pz,d2=vx*px+vy*py+vz*pz,a=ux*ux+uy*uy+uz*uz,b=ux*vx+uy*vy+uz*vz,c=vx*vx+vy*vy+vz*vz,det=a*c-b*b;if(!(det>0))continue
     let s=(c*d1-b*d2)/det,t=(a*d2-b*d1)/det
     if(s<0||t<0||s+t>1){
      // The closest point lies on one of the three sides.
      const on=[[clamp(d1/a),0],[0,clamp(d2/c)]],k=clamp((c-b-d2+d1)/(a-2*b+c));on.push([k,1-k]);let near=Infinity;for(const [p,q] of on){const dx=px-ux*p-vx*q,dy=py-uy*p-vy*q,dz=pz-uz*p-vz*q,e=dx*dx+dy*dy+dz*dz;if(e<near){near=e;s=p;t=q}}
     }
     const dx=px-ux*s-vx*t,dy=py-uy*s-vy*t,dz=pz-uz*s-vz*t,e=dx*dx+dy*dy+dz*dz,nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx,side=(nx*dx+ny*dy+nz*dz)/Math.sqrt(nx*nx+ny*ny+nz*nz)
     // Where several faces are equally close, the one that is seen most directly decides about inside and outside.
     if(e<best*.999999||e<=best*1.000001&&Math.abs(side)>sure){best=Math.min(best,e);sure=Math.abs(side);sign=side<0?-1:1}
    }else{const a=gap(first),b=gap(first+1);if(a<b){stack[top++]=first+1;node=first}else{stack[top++]=first;node=first+1}continue}
   }
   if(!top){lx=x;ly=y;lz=z;last=Math.sqrt(best);return sign*last}
   node=stack[--top]
  }
 }
}
const headings={right:[1,0,0],left:[-1,0,0],top:[0,1,0],bottom:[0,-1,0],front:[0,0,1],back:[0,0,-1]}
// hollow jar body wall 3mm [open top] [fine 2mm]
function hollow(s){
 const {c}=s,id=c.newId(s),target=s.ref();s.take('wall');const wall=s.length(),open=[];let fine=null;need(s,wall>0,'The wall must be positive','Write hollow jar body wall 3mm open top.')
 while(s.peek()){const t=s.tok(),key=s.name();if(key==='open'){const side=s.name();if(!headings[side])s.fail('CLAUSE','Unknown side '+side,'Use '+Object.keys(headings).join(', ')+'.',c.suggest(side,Object.keys(headings)),t);open.push([side,s.peek()&&/^[\d.(]/.test(s.peek())?s.length():null])}else if(key==='fine')fine=s.length();else s.fail('CLAUSE','Unknown option '+key,'Use open top, open top 2cm for a wider mouth, or fine 2mm for the size of the triangles inside.',{},t)}
 const wide=[target.width,target.height,target.depth];need(s,wall<Math.min(...wide)*.49,'The wall is thicker than the part','Use a wall below '+Math.floor(Math.min(...wide)*490)+'mm.')
 const made=[],keep=q=>{made.push(q);return q}
 try{
  const mesh=recall(nameOf('hollow',c.nodes.get(target.id),wall,open,fine,target.lo,target.hi),()=>c.withModel([c.nodes.get(target.id)],model=>{
   const solid=solidOf(s,model,target,keep),{points,index}=readMesh(model.objects.get(target.id)),far=signedDistance(gather(points,index)),edge=Math.max(fine??Math.max(wall*.9,Math.cbrt(wide[0]*wide[1]*wide[2])/36),Math.max(...wide)/200),kernel=geometryKernel(),min=target.lo.map(x=>x-edge),max=target.hi.map(x=>x+edge)
   let inner=keep(kernel.Manifold.levelSet(p=>-far(p[0],p[1],p[2])-wall,{min,max},edge,0,edge*.05));if(inner.isEmpty())s.failHead('SOLID','Nothing is hollow at this wall','Use a thinner wall.');inner=keep(inner.simplify(edge*.04))
   // An open side: the outline of the inside at a certain depth goes on through the wall.
   const whole=inner;for(const [side,given] of open){
    const w=headings[side],u=[w[1],w[2],w[0]],v=cross(w,u),axis=w.findIndex(x=>x),face=w[axis]>0?target.hi[axis]:-target.lo[axis],turned=keep(whole.transform([u[0],v[0],w[0],0,u[1],v[1],w[1],0,u[2],v[2],w[2],0,0,0,0,1])),top=turned.boundingBox().max[2],level=given!==null?face-given:top-wall*.35,slice=keep(turned.slice(level));if(slice.isEmpty())s.failHead('SOLID','The part cannot open at '+side,'Give the depth of the cut below that side, such as open '+side+' 2cm.')
    const plug=keep(keep(kernel.Manifold.extrude(keep(slice.offset(wall*.06,'Miter',2)).toPolygons(),face-level+wall)).translate([0,0,level]));inner=keep(inner.add(keep(plug.transform([...u,0,...v,0,...w,0,0,0,0,1]))))
   }
   let out=keep(solid.subtract(inner));if(out.isEmpty())s.failHead('SOLID','Nothing is left','Use a thicker wall.')
   // Crumbs where the opening only just touches the inside are dropped.
   const pieces=out.decompose();for(const q of pieces)keep(q);if(pieces.length>1){const most=Math.max(...pieces.map(q=>Math.abs(q.volume()))),kept=pieces.filter(q=>Math.abs(q.volume())>most*1e-4);if(kept.length<pieces.length)out=keep(kernel.Manifold.compose(kept))}
   return plain(out)
  }))
  finish(s,id,target,mesh,{operation:'hollow',wallM:wall})
 }finally{for(let i=made.length-1;i>=0;i--)made[i].delete()}
}
// recess plate body facing front rect (6cm,3cm) at (0,5cm) round 4mm depth 2mm, or an outline, an ellipse or text "WORDS" size 1cm
function recess(s){
 const {c}=s,id=c.newId(s),target=s.ref();s.take('facing');const views=readView(s);if(views.length>1)s.failHead('CLAUSE','A recess goes in from one side','Use front, back, top, bottom, left or right.')
 const [view]=views,axis=3-view.u-view.v,sign=view.dir[axis];let list,words=null,at=[0,0],round=0,smooth=false,depth=null
 if(s.eat('text')){words=readText(s);list=words.outlines}
 else if(s.peek()==='rect'||s.peek()==='ellipse'){const kind=s.name(),[w,h]=s.lengths(2);need(s,w>0&&h>0,'Non-positive dimensions','Give a width and a height.');list=[kind==='rect'?[[-w/2,-h/2],[w/2,-h/2],[w/2,h/2],[-w/2,h/2]]:Array.from({length:64},(_,i)=>[w/2*Math.cos(i/32*Math.PI),h/2*Math.sin(i/32*Math.PI)])]}
 else list=[s.series(()=>s.lengths(2),20000)]
 while(s.peek()){const t=s.tok(),key=s.name();if(key==='at')at=s.lengths(2);else if(key==='depth')depth=s.length();else if(key==='round')round=s.length();else if(key==='smooth')smooth=true;else s.fail('CLAUSE','Unknown option '+key,'Use at, depth, round and smooth.',c.suggest(key,['at','depth','round','smooth']),t)}
 need(s,depth>0,'A recess needs a depth','Add depth 2mm.');if(!words){if(list[0].length<3)s.failHead('RECESS','An outline needs three points','List the corners as seen from that side.');if(smooth)list=[flowing(list[0],true)];else if(round)list=[roundCorners(list[0],round)]}
 const flip=words&&(view.dir[2]<0||view.dir[0]>0||view.dir[1]>0),area=l=>l.reduce((sum,[x,y],i)=>{const [a,b]=l[(i+1)%l.length];return sum+x*b-a*y},0);list=list.map(l=>l.map(([a,b])=>[a*(flip&&view.v===1?-1:1)+at[0],(words?(b-words.size/2)*(flip&&view.v===2?-1:1):b)+at[1]]));if(!words&&area(list[0])<0)list[0].reverse();if(flip)list.forEach(l=>l.reverse())
 const made=[],keep=q=>{made.push(q);return q}
 try{
  const mesh=c.withModel([c.nodes.get(target.id)],model=>{
   const solid=solidOf(s,model,target,keep),kernel=geometryKernel(),thick=target.hi[axis]-target.lo[axis],long=thick*1.1+depth*2,e=[[0,0,0],[0,0,0],[0,0,0]];e[0][view.u]=1;e[1][view.v]=1;e[2][axis]=sign;const shift=[0,0,0];shift[axis]=depthOf(solid,list,view,target,keep)
   const prism=keep(keep(kernel.Manifold.extrude(list,long)).transform([...e[0],0,...e[1],0,...e[2],0,...shift,1])),sunk=[0,0,0];sunk[axis]=-sign*depth
   // What lies less than the depth below the surface, seen from that side.
   const skin=keep(keep(solid.intersect(prism)).subtract(keep(solid.translate(sunk))));if(skin.isEmpty())s.failHead('RECESS',id+' misses '+target.id,'From this side the outline must lie over the part.',{parts:[target.id]})
   return plain(keep(solid.subtract(skin)))
  })
  finish(s,id,target,mesh,{operation:'recess',depthM:depth})
 }finally{for(let i=made.length-1;i>=0;i--)made[i].delete()}
}
// window pane in shell facing sides [(z,y),...] round 3cm glass [thick 5mm] [frame 1cm rubber] [sink 3mm]
// Cuts the opening out of the part, which keeps its name, and puts a pane into it that follows the surface.
function window(s){
 const {c}=s,id=c.newId(s);s.take('in');const target=s.ref();s.take('facing');const views=readView(s),size=Math.max(target.width,target.height,target.depth),o={thick:null,round:0,sink:0,frame:0};let list,at=[0,0],smooth=false,material=null,rim=null
 if(s.peek()==='rect'||s.peek()==='ellipse'){const kind=s.name(),[w,h]=s.lengths(2);need(s,w>0&&h>0,'Non-positive dimensions','Give a width and a height.');list=kind==='rect'?[[-w/2,-h/2],[w/2,-h/2],[w/2,h/2],[-w/2,h/2]]:Array.from({length:64},(_,i)=>[w/2*Math.cos(i/32*Math.PI),h/2*Math.sin(i/32*Math.PI)])}
 else list=s.series(()=>s.lengths(2),20000)
 while(s.peek()){
  const t=s.tok(),key=s.name()
  if(key==='at')at=s.lengths(2);else if(key==='smooth')smooth=true
  else if(Object.hasOwn(o,key)){o[key]=s.length();if(!(o[key]>=0))s.fail('RANGE',key+' must not be negative','Use a size such as 5mm.',{},t);if(key==='frame'){if(s.peek()==='mat')s.take('mat');rim=s.peek();s.find(c.materials,'material')}}
  else if(key==='mat'){material=s.peek();s.find(c.materials,'material')}
  else if(c.materials.has(key))material=key
  else s.fail('CLAUSE','Unknown window option '+key,'Use a material of glass, at, round, smooth, thick, sink and frame 1cm MATERIAL.',c.suggest(key,['at','round','smooth','thick','sink','frame','mat',...c.materials.keys()]),t)
 }
 need(s,list.length>2,'A window needs three points','List the corners as seen from that side.');need(s,material,'A window needs a material','Declare one with mat pane glass, and name it at the end.')
 if(smooth)list=flowing(list,true);else if(o.round)list=roundCorners(list,o.round);list=list.map(([a,b])=>[a+at[0],b+at[1]]);if(list.reduce((sum,[x,y],i)=>{const [a,b]=list[(i+1)%list.length];return sum+x*b-a*y},0)<0)list.reverse()
 const made=[],keep=q=>{made.push(q);return q},pane={position:[],index:[]},frame={position:[],index:[]},thick=o.thick||Math.min(.006,size*.004),kernel=geometryKernel()
 try{
  const mesh=c.withModel([c.nodes.get(target.id)],model=>{
   const solid=solidOf(s,model,target,keep),own=solid.originalID?.()??-1,base=own<0?keep(solid.asOriginal()):solid,mark=base.originalID(),flat=keep(new kernel.CrossSection([list],'Positive'));let rest=base
   for(const view of views){
    const axis=3-view.u-view.v,sign=view.dir[axis],mid=depthOf(base,[list],view,target,keep),far=(target.hi[axis]-target.lo[axis])*1.1+size*.02,e=[[0,0,0],[0,0,0],[0,0,0]];e[0][view.u]=1;e[1][view.v]=1;e[2][axis]=sign
    const prism=section=>{const shift=[0,0,0];shift[axis]=mid;return keep(keep(kernel.Manifold.extrude(section.toPolygons(),far)).transform([...e[0],0,...e[1],0,...e[2],0,...shift,1]))},moved=(part,by)=>{const v=[0,0,0];v[axis]=-sign*by;return keep(part.translate(v))}
    const hole=prism(flat),piece=keep(base.intersect(hole));if(piece.isEmpty())s.failHead('WINDOW',id+' misses '+target.id,'From this side the outline must lie over the part. '+target.id+' reaches from ('+[target.lo[view.u],target.lo[view.v]].map(x=>Math.round(x*1e3)+'mm').join()+') to ('+[target.hi[view.u],target.hi[view.v]].map(x=>Math.round(x*1e3)+'mm').join()+').',{parts:[target.id]})
    if(piece.volume()>flat.area()*(target.hi[axis]-target.lo[axis])*.3)s.failHead('WINDOW',target.id+' is solid behind '+id,'Make the inside empty first: hollow shell BODY wall 3cm, then cut windows into shell.',{parts:[target.id]})
    rest=keep(rest.subtract(hole));const glass=keep(piece.subtract(moved(base,thick)));if(glass.isEmpty())s.failHead('WINDOW',id+' is empty','Use a thicker pane.')
    lift(o.sink?moved(glass,o.sink):glass,-1,0,pane)
    if(o.frame){const ring=keep(keep(flat.offset(o.frame*.55,'Round',2,24)).subtract(keep(flat.offset(-o.frame*.45,'Round',2,24)))),strip=keep(keep(base.intersect(prism(ring))).subtract(moved(base,Math.max(thick*1.5,o.sink+thick*1.2))));if(!strip.isEmpty())lift(strip,mark,o.frame*.18,frame)}
   }
   return plain(rest)
  })
  const add=(name,out,look)=>{const mesh=finishNormals(out.position,out.index),node={kind:'mesh',id:name,mesh,...c.materials.get(look)},box=c.withModel([node],model=>c.boundsOf(model.box(model.root)));return [node,{id:name,line:s.head.line,kind:'window',on:target.id,...box},mesh.index.length/3]}
  // The part keeps its name, so that further windows and panels find it.
  const old=c.nodes.get(target.id),node={kind:'mesh',id:target.id,mesh,...c.finishOf(target.id)},report=c.withModel([node],model=>topology(model.objects.get(target.id),{allowInnerShells:true}));if(!report.watertight)s.failHead('SOLID','The part does not stay closed around '+id,'Move the outline a little, away from the edge of the part.',{topology:report})
  c.nodes.set(target.id,node);const place=c.scene.nodes.indexOf(old);if(place>=0)c.scene.nodes[place]=node;c.meshReports.set(target.id,report)
  const [glass,part,count]=add(id,pane,material);c.count(s,count);c.addPart(s,glass,part);c.paint(id,{material})
  if(o.frame&&frame.index.length){const [node,extra,n]=add(id+'_frame',frame,rim);c.count(s,n);addExtra(c,node,extra);c.paint(node.id,{material:rim})}
 }finally{for(let i=made.length-1;i>=0;i--)made[i].delete()}
}
// zip closure on bag facing front [(x,y),...] [smooth] [width 6mm] [open .3] mat brass tape black
function zip(s){
 const {c}=s,id=c.newId(s);s.take('on');const target=s.ref();s.take('facing');const views=readView(s);if(views.length>1)s.failHead('CLAUSE','A zip lies on one side','Use front, back, top, bottom, left or right.')
 const [view]=views,points=s.series(()=>s.lengths(2),2000),o={width:Math.max(target.width,target.height,target.depth)*.02};let smooth=false,material=null,tape=null
 while(s.peek()){const t=s.tok(),key=s.name();if(key==='width')o.width=s.length();else if(key==='smooth')smooth=true;else if(key==='mat'){material=s.peek();s.find(c.materials,'material')}else if(key==='tape'){tape=s.peek();s.find(c.materials,'material')}else if(c.materials.has(key))material=key;else s.fail('CLAUSE','Unknown option '+key,'Use width, smooth, mat and tape.',c.suggest(key,['width','smooth','mat','tape',...c.materials.keys()]),t)}
 need(s,o.width>0&&points.length>1,'A zip needs a line and a width','Write zip closure on bag facing front [(-10cm,20cm),(10cm,20cm)] width 6mm mat brass tape black.')
 const line=smooth?flowing(points,false,14):points,w=o.width,axis=3-view.u-view.v,sign=view.dir[axis],teeth={position:[],index:[]},cloth={position:[],index:[]}
 c.withModel([c.nodes.get(target.id)],model=>{
  const {points:p,index:q}=readMesh(model.objects.get(target.id)),corners=gather(p,q),tree=makeTree(corners);fit(tree,corners);const start=sign>0?target.hi[axis]+.01:target.lo[axis]-.01,touch=(u,v)=>{const from=place(view,u,v,start),hit=castRay(tree,...from,...view.dir.map(x=>-x));if(!hit)return null;from[axis]-=sign*hit.distance;return from}
  const run=[0];for(let i=1;i<line.length;i++)run.push(run[i-1]+Math.hypot(line[i][0]-line[i-1][0],line[i][1]-line[i-1][1]));const total=run.at(-1),step=w*.36,count=Math.min(6000,Math.floor(total/step)),frames=[]
  for(let k=0,i=0;k<=count;k++){
   const want=total*k/count;while(i<line.length-2&&run[i+1]<want)i++;const t=clamp((want-run[i])/(run[i+1]-run[i]||1)),u=line[i][0]+(line[i+1][0]-line[i][0])*t,v=line[i][1]+(line[i+1][1]-line[i][1])*t,l=Math.hypot(line[i+1][0]-line[i][0],line[i+1][1]-line[i][1])||1,du=(line[i+1][0]-line[i][0])/l,dv=(line[i+1][1]-line[i][1])/l
   const m=touch(u,v),a=touch(u-dv*w,v+du*w),b=touch(u+dv*w,v-du*w),f=touch(u+du*step,v+dv*step)||touch(u-du*step,v-dv*step);if(!m||!a||!b||!f){frames.push(null);continue}
   const side=unit(sub(b,a));let along=place(view,du,dv,0);along=unit(add(along,side,-dot(along,side)));let n=unit(cross(along,side));if(n[axis]*sign<0)n=n.map(x=>-x);along=unit(cross(side,n));if(dot(along,place(view,du,dv,0))<0)along=along.map(x=>-x);frames.push({m,a,b,side,along,n})
  }
  const box=(out,at,x,y,z,[l,h,t],round=.75)=>{const first=out.position.length/3;for(const e of [-1,1])for(const [i,j] of [[-1,-1],[1,-1],[1,1],[-1,1]])out.position.push(...add(add(add(at,x,i*l/2*(e>0?round:1)),z,j*t/2*(e>0?round:1)),y,(e+1)/2*h));const right=dot(cross(x,z),y)>0,quad=(a,b,c,d)=>out.index.push(...(right?[a,b,c,a,c,d]:[a,c,b,a,d,c]).map(k=>k+first));quad(3,2,1,0);quad(4,5,6,7);for(let i=0;i<4;i++)quad(i,(i+1)%4,4+(i+1)%4,4+i)}
  frames.forEach((f,k)=>{if(!f)return;const s=k%2?1:-1;box(teeth,add(add(f.m,f.side,s*w*.17),f.n,w*.06),f.side,f.n,f.along,[w*.62,w*.36,step*.62])})
  // The cloth on both sides follows the surface.
  let row=null;const rows=[];for(const f of frames){if(!f){row=null;continue}if(!row)rows.push(row=[]);row.push([-1,-.98,0,.98,1].map((x,i)=>{const p=x<0?add(f.m,sub(f.a,f.m),-x*1.25):add(f.m,sub(f.b,f.m),x*1.25);return add(p,f.n,i===0||i===4?-w*.05:w*.07)}))}
  for(const list of rows){if(list.length<2)continue;const first=cloth.position.length/3,wide=5;for(const r of list)for(const p of r)cloth.position.push(...p);for(const r of list)for(const p of r)cloth.position.push(...add(p,frames.find(f=>f).n,-w*.1));const total=list.length*wide
   const probe=frames.find(f=>f),face=(a,b,d,flip)=>cloth.index.push(...(flip?[a,d,b]:[a,b,d]).map(k=>k+first)),P=i=>cloth.position.slice(3*(first+i),3*(first+i)+3),flip=dot(cross(sub(P(1),P(0)),sub(P(wide),P(0))),probe.n)<0
   for(let i=0;i<list.length-1;i++)for(let j=0;j<wide-1;j++){const a=i*wide+j,b=a+1,d=a+wide,e=d+1;face(a,b,d,flip);face(b,e,d,flip);face(total+a,total+d,total+b,flip);face(total+b,total+d,total+e,flip)}
   for(let i=0;i<list.length-1;i++)for(const [j,turn] of [[0,false],[wide-1,true]]){const a=i*wide+j,d=a+wide;face(a,d,total+a,turn!==flip);face(d,total+d,total+a,turn!==flip)}
   for(let j=0;j<wide-1;j++)for(const [i,turn] of [[0,true],[list.length-1,false]]){const a=i*wide+j,b=a+1;face(a,b,total+a,turn===flip?false:true);face(b,total+b,total+a,turn===flip?false:true)}
  }
  // The slider sits near the end, with its pull hanging along the line.
  const f=frames.slice().reverse().find((x,k)=>x&&k>=Math.min(4,count-1));if(f){box(teeth,add(f.m,f.n,w*.2),f.side,f.n,f.along,[w*1.25,w*.42,w*1.7],.8);box(teeth,add(add(f.m,f.n,w*.56),f.along,-w*.2),f.side,f.n,f.along,[w*.36,w*.32,w*.9],.8);box(teeth,add(add(f.m,f.n,w*.5),f.along,-w*1.9),f.side,f.n,f.along,[w*.62,w*.2,w*2.7],.9)}
 })
 if(!teeth.index.length)s.failHead('ZIP',id+' misses '+target.id,'From this side the line must lie over the part.',{parts:[target.id]})
 const put=(name,mesh,mat,extra)=>{const node={kind:'mesh',id:name,mesh:finishNormals(mesh.position,mesh.index),...(mat?c.materials.get(mat):{color:'#c9ccd0',metal:.9,rough:.3})},part={id:name,line:s.head.line,kind:'strip',on:target.id,...c.withModel([node],model=>c.boundsOf(model.box(model.root)))};c.count(s,node.mesh.index.length/3,'Use a wider zip.');if(extra)addExtra(c,node,part);else c.addPart(s,node,part);if(mat)c.paint(name,{material:mat})}
 put(id,teeth,material);if(cloth.index.length){if(tape)put(id+'_tape',cloth,tape,true);else{put(id+'_tape',cloth,null,true);Object.assign(c.nodes.get(id+'_tape'),{color:'#1b1c1f',metal:0,rough:.95})}}
}
// Heads of rivets and bolts as rings of points: [share of the radius, share of the height, follows a hexagon].
const heads={
 round:[[1,-.35],[1,.12],[.94,.38],[.78,.66],[.54,.87],[.27,.97],[0,1]],
 flat:[[1,-.35],[1,.82],[.93,1],[0,1]],
 hex:[[1,-.35,1],[1,.86,1],[.9,1,0],[0,1]],
 socket:[[1,-.35],[1,.86],[.9,1],[.56,1,1],[.52,.35,1],[0,.35]],
 cone:[[1,-.2],[.98,.05],[.05,1],[0,1]]
}
// rivets seam on hull facing sides [(z,y),...] every 3cm radius 3mm [height 1.5mm] [round|flat|hex|socket|cone] [smooth] [closed] mat steel
// A row of heads along a line on the surface, or one at every point of the list without `every`. Each stands upright on the surface.
function rivets(s){
 const {c}=s,id=c.newId(s);s.take('on');const target=s.ref();s.take('facing');const views=readView(s),points=s.series(()=>s.lengths(2),20000),o={every:null,radius:Math.max(target.width,target.height,target.depth)*.006,height:null};let kind='round',smooth=false,closed=false,material=null
 while(s.peek()){
  const t=s.tok(),key=s.name()
  if(Object.hasOwn(o,key)){o[key]=s.length();if(!(o[key]>0))s.fail('RANGE',key+' must be positive','Use a size such as 3mm.',{},t)}
  else if(Object.hasOwn(heads,key))kind=key;else if(key==='smooth')smooth=true;else if(key==='closed')closed=true
  else if(key==='mat'){material=s.peek();s.find(c.materials,'material')}
  else if(c.materials.has(key))material=key
  else s.fail('CLAUSE','Unknown option '+key,'Use every, radius, height, '+Object.keys(heads).join(', ')+', smooth, closed and a material.',c.suggest(key,['every','radius','height','smooth','closed','mat',...Object.keys(heads),...c.materials.keys()]),t)
 }
 let spots=points
 if(o.every){
  need(s,points.length>1,'A row needs two points','List the corners of the line, or leave out every for single heads.')
  let line=smooth?flowing(points,closed,14):points;if(closed)line=[...line,line[0]];const run=[0];for(let i=1;i<line.length;i++)run.push(run[i-1]+Math.hypot(line[i][0]-line[i-1][0],line[i][1]-line[i-1][1]))
  const total=run.at(-1),count=Math.max(1,Math.round(total/o.every));need(s,count<=5000,'Too many heads in one row','Use a larger distance after every.');spots=[];for(let k=0,i=0;k<(closed?count:count+1);k++){const want=total*k/count;while(i<line.length-2&&run[i+1]<want)i++;const t=clamp((want-run[i])/(run[i+1]-run[i]||1));spots.push([0,1].map(q=>line[i][q]+(line[i+1][q]-line[i][q])*t))}
 }
 const r=o.radius,h=o.height??r*(kind==='round'?.6:kind==='cone'?1.8:.7),out={position:[],index:[]},profile=heads[kind],sides=kind==='hex'?6:kind==='socket'?24:16,shape=a=>{const t=((a%(Math.PI/3))+Math.PI/3)%(Math.PI/3)-Math.PI/6;return Math.cos(Math.PI/6)/Math.cos(t)};let missed=0
 c.withModel([c.nodes.get(target.id)],model=>{
  const {points:p,index:q}=readMesh(model.objects.get(target.id)),corners=gather(p,q),tree=makeTree(corners);fit(tree,corners)
  for(const view of views){
   const axis=3-view.u-view.v,sign=view.dir[axis],start=sign>0?target.hi[axis]+.01:target.lo[axis]-.01,touch=(u,v)=>{const from=place(view,u,v,start),hit=castRay(tree,...from,...view.dir.map(x=>-x));if(!hit)return null;from[axis]-=sign*hit.distance;return from}
   spots.forEach(([u,v],k)=>{
    const m=touch(u,v),near=[[r*.6,0],[-r*.6,0],[0,r*.6],[0,-r*.6]].map(([a,b])=>touch(u+a,v+b));if(!m){missed++;return}
    const x=near[0]&&near[1]?sub(near[0],near[1]):place(view,1,0,0),y=near[2]&&near[3]?sub(near[2],near[3]):place(view,0,1,0);let n=unit(cross(x,y));if(n[axis]*sign<0)n=n.map(q=>-q);if(Math.abs(n[axis])<.12)n=view.dir.slice()
    const a=unit(add(x,n,-dot(x,n))),b=cross(n,a),turn=kind==='hex'||kind==='socket'?k*.9:0,first=out.position.length/3
    out.position.push(...add(m,n,profile[0][1]*h));for(const [w,y0,hex] of profile.slice(0,-1))for(let i=0;i<sides;i++){const t=turn+i/sides*2*Math.PI,l=r*w*(hex&&sides>6?shape(t-turn):1);out.position.push(...add(add(add(m,n,y0*h),a,Math.cos(t)*l),b,Math.sin(t)*l))}
    const rings=profile.length-1,last=first+1+rings*sides;out.position.push(...add(m,n,profile.at(-1)[1]*h))
    for(let i=0;i<sides;i++){const j=(i+1)%sides;out.index.push(first,first+1+j,first+1+i);for(let k=0;k<rings-1;k++){const e=first+1+k*sides;out.index.push(e+i,e+j,e+sides+j,e+i,e+sides+j,e+sides+i)}const e=first+1+(rings-1)*sides;out.index.push(e+i,e+j,last)}
   })
  }
 })
 if(!out.index.length||missed>spots.length*views.length*.5)s.failHead('RIVETS',id+' misses '+target.id,'From this side the line must lie over the part.',{parts:[target.id]})
 const mesh=finishNormals(out.position,out.index),node={kind:'mesh',id,mesh,...(material?c.materials.get(material):{color:'#b4b9be',metal:.9,rough:.35})};c.count(s,mesh.index.length/3,'Use a larger distance after every.')
 c.addPart(s,node,{id,line:s.head.line,kind:'strip',on:target.id,...c.withModel([node],model=>c.boundsOf(model.box(model.root)))});if(material)c.paint(id,{material})
}
export const commands={hollow,recess,window,zip,rivets}
