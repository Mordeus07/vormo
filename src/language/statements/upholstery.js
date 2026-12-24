// Soft work: rolled edges, buttons that are drawn into a cushion, and laces.
import {geometryKernel,makeSolid} from '../../boolean.js'
import {fit,makeTree} from '../../distance.js'
import {finishNormals,sharpEdges} from '../../fillet.js'
import {gather,readMesh} from '../../pose.js'
import {castRay} from '../../thickness.js'
import {topology} from '../../topology.js'
import {addExtra,place,readView} from './hull.js'

const add=(a,b,k=1)=>[a[0]+k*b[0],a[1]+k*b[1],a[2]+k*b[2]],sub=(a,b)=>add(a,b,-1),dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],size=a=>Math.hypot(a[0],a[1],a[2]),unit=a=>{const n=size(a)||1;return [a[0]/n,a[1]/n,a[2]/n]},clamp=(x,a=0,b=1)=>x<a?a:x>b?b:x
const mm=x=>Math.round(x*1e3)+'mm'

// Read `key value` options and a material, in any order.
function options(s,known,rest={}){
 const {c}=s,o={material:null}
 while(s.peek()){
  const t=s.tok(),key=s.name()
  if(known.includes(key)){o[key]=s.length();if(!(o[key]>0))s.fail('RANGE',key+' must be positive','Use a size such as 6mm.',{},t)}
  else if(rest[key])o[key]=rest[key](t)
  else if(key==='mat'){o.material=s.peek();s.find(c.materials,'material')}
  else if(c.materials.has(key))o.material=key
  else s.fail('CLAUSE','Unknown option '+key,'Use '+[...known,...Object.keys(rest)].join(', ')+' or a material.',c.suggest(key,[...known,...Object.keys(rest),'mat',...c.materials.keys()]),t)
 }
 return o
}
function finish(s,id,mesh,fields,material,source,extra=false){
 const {c}=s,node={kind:'mesh',id,mesh,...(material?c.materials.get(material):c.finishOf(source))},box=c.withModel([node],model=>c.boundsOf(model.box(model.root)))
 c.count(s,mesh.index.length/3,'Use fewer or larger pieces.')
 const part={id,line:s.head.line,...fields,...box};if(extra)addExtra(c,node,part);else c.addPart(s,node,part)
 c.paint(id,material?{material}:{source})
}
// A bar with the given sections along a line. `section(i)` returns the corners as [across, up].
function bar(out,line,frames,section,closed){
 const first=out.position.length/3,rows=line.map((p,i)=>section(i).map(([a,b])=>add(add(p,frames[i].side,a),frames[i].up,b))),n=rows[0].length,count=rows.length
 for(const row of rows)for(const p of row)out.position.push(...p)
 for(let i=0;i<(closed?count:count-1);i++)for(let j=0;j<n;j++){const a=first+i*n+j,b=first+i*n+(j+1)%n,d=first+(i+1)%count*n+j,e=first+(i+1)%count*n+(j+1)%n;out.index.push(a,b,d,b,e,d)}
 if(!closed)for(let j=1;j<n-1;j++){out.index.push(first,first+j+1,first+j);const l=first+(count-1)*n;out.index.push(l,l+j,l+j+1)}
}
// Turn a closed surface the right way out.
function outward({position,index},from=0){
 let volume=0;for(let i=from;i<index.length;i+=3){const [a,b,c]=[0,1,2].map(k=>position.slice(3*index[i+k],3*index[i+k]+3));volume+=dot(a,cross(b,c))}
 if(volume<0)for(let i=from;i<index.length;i+=3)[index[i+1],index[i+2]]=[index[i+2],index[i+1]]
}
const oval=(w,h,n=10,power=2)=>Array.from({length:n},(_,i)=>{const a=(i+.5)/n*2*Math.PI,x=Math.cos(a),y=Math.sin(a);return [Math.sign(x)*Math.abs(x)**(2/power)*w/2,Math.sign(y)*Math.abs(y)**(2/power)*h/2]})
function evenly(points,closed,step){
 const list=closed?[...points,points[0]]:points,run=[0];for(let i=1;i<list.length;i++)run.push(run[i-1]+size(sub(list[i],list[i-1])))
 const total=run.at(-1),count=Math.max(closed?12:4,Math.round(total/step)),out=[];for(let k=0,i=0;k<(closed?count:count+1);k++){const want=total*k/count;while(i<list.length-2&&run[i+1]<want)i++;out.push(add(list[i],sub(list[i+1],list[i]),clamp((want-run[i])/(run[i+1]-run[i]||1))))}
 return {points:out,length:total}
}
function soften(points,closed,rounds){
 let now=points;const n=points.length
 for(let r=0;r<rounds;r++)now=now.map((p,i)=>!closed&&(i===0||i===n-1)?p:[0,1,2].map(k=>.5*p[k]+.25*(now[(i+n-1)%n][k]+now[(i+1)%n][k])))
 return now
}

// rim collar on upper near (0,9cm,-6cm) width 14mm mat lining
function rim(s){
 const {c}=s,id=c.newId(s);s.take('on');const target=s.ref()
 s.take('near');const near=s.lengths(3),o=options(s,['width'])
 const scale=Math.max(target.width,target.height,target.depth),width=o.width??scale*.02
 const shape=c.withModel([c.nodes.get(target.id)],model=>{const {geometry,matrixWorld}=model.objects.get(target.id),g=geometry.clone().applyMatrix4(matrixWorld),position=Array.from(g.attributes.position.array),index=g.index?Array.from(g.index.array):position.slice(0,position.length/3).map((_,i)=>i);g.dispose();return sharpEdges({position,index})}),{points,edges}=shape
 if(!edges.length)s.failHead('RIM',target.id+' has no sharp edge','A rim follows an edge, such as that of an opening made by subtract.',{parts:[target.id]})
 const gap=({a,b})=>{const A=points[a],d=sub(points[b],A),t=clamp(dot(sub(near,A),d)/(dot(d,d)||1));return size(sub(near,add(A,d,t)))}
 let first=edges[0],best=Infinity;for(const edge of edges){const d=gap(edge);if(d<best){best=d;first=edge}}
 const at=new Map();for(const edge of edges)for(const v of [edge.a,edge.b]){if(!at.has(v))at.set(v,[]);at.get(v).push(edge)}
 // Follow the edge both ways. Where several meet, go on as straight as possible.
 const used=new Set([first]),walk=(from,to)=>{const chain=[to];let before=from,here=to;for(;;){const d=unit(sub(points[here],points[before]));let next=null,turn=.35;for(const edge of at.get(here)){if(used.has(edge))continue;const v=edge.a===here?edge.b:edge.a,k=dot(d,unit(sub(points[v],points[here])));if(k>turn){turn=k;next={edge,v}}}if(!next)return chain;used.add(next.edge);chain.push(next.v);before=here;here=next.v;if(here===from)return chain}}
 const ahead=walk(first.a,first.b),closed=ahead.at(-1)===first.a,line=closed?ahead:[...walk(first.b,first.a).reverse(),...ahead]
 const even=evenly(line.map(v=>points[v]),closed,width*.4);if(even.length<width*3)s.failHead('RIM','The edge near this point is too short for the width','Give a point on the edge that the rim should follow.',{edgeM:even.length})
 const path=soften(even.points,closed,closed?6:3),n=path.length,out={position:[],index:[]},frames=[]
 let up=null
 for(let i=0;i<n;i++){const d=unit(sub(path[closed?(i+1)%n:Math.min(n-1,i+1)],path[closed?(i+n-1)%n:Math.max(0,i-1)]));up??=Math.abs(d[1])<.9?[0,1,0]:[1,0,0];up=unit(add(up,d,-dot(up,d)));frames.push({up,side:cross(up,d)})}
 bar(out,path,frames,i=>oval(width*(closed||i&&i<n-1?1:.6),width*(closed||i&&i<n-1?1:.6),12),false===closed?false:true);outward(out)
 const mesh=finishNormals(out.position,out.index);finish(s,id,mesh,{kind:'rim',on:target.id,lengthM:even.length,closed},o.material,target.id)
 if(best>scale*.15)c.warnings.push({code:'RIM',line:s.head.line,message:id+' follows an edge that is '+mm(best)+' away from the given point',hint:'Give a point closer to the wanted edge.',parts:[id]})
}

// The surfaces of some parts as heights seen from one side.
function heights(c,ids,view,use){
 return c.withModel(ids.map(id=>c.nodes.get(id)),model=>{
  const axis=3-view.u-view.v,sign=view.dir[axis],trees=ids.map(id=>{const {points,index}=readMesh(model.objects.get(id)),corners=gather(points,index),tree=makeTree(corners);fit(tree,corners);return tree}),parts=ids.map(id=>c.parts.get(id))
  const start=sign>0?Math.max(...parts.map(p=>p.hi[axis]))+.01:Math.min(...parts.map(p=>p.lo[axis]))-.01
  const height=(u,v)=>{const from=place(view,u,v,start);let best=null;for(const tree of trees){const hit=castRay(tree,...from,...view.dir.map(x=>-x));if(hit&&(best===null||hit.distance<best))best=hit.distance}return best===null?null:sign*start-best}
  // Heights grow toward the viewer. `at` turns them back into a point.
  return use({height,at:(u,v,h)=>place(view,u,v,h*sign),axis,sign})
 })
}
// laces lace on [upper,tongue] facing top [(x,z),...] width 7mm raise 2mm bow 8cm eyelets steel mat white
function laces(s){
 const {c}=s,id=c.newId(s);s.take('on');const targets=s.peek()==='['?s.partList():[s.ref()];s.take('facing')
 const views=readView(s);if(views.length>1)s.failHead('CLAUSE','Laces are seen from one side','Use top, front, back, left, right or bottom.')
 const [view]=views,right=s.series(()=>s.lengths(2),40)
 let left=null
 const o=options(s,['width','raise','bow'],{eyelets:()=>{const name=s.peek();s.find(c.materials,'material');return name},to:()=>{left=s.series(()=>s.lengths(2),40);return true}})
 const [first]=targets;if(right.length<2)s.failHead('LACES','Laces need two pairs of holes','List the holes of one side, from the toe to the ankle. The other side is mirrored.')
 // The other row lies opposite, mirrored in the middle of the part.
 const middle=(first.lo[view.u]+first.hi[view.u])/2;left??=right.map(([u,v])=>[2*middle-u,v])
 if(left.length!==right.length)s.failHead('LACES','Both rows need the same number of holes','List as many points after to as in the first row.')
 const spacing=Math.hypot(right[1][0]-right[0][0],right[1][1]-right[0][1]),width=o.width??spacing*.45,thick=o.raise??width*.32,out={position:[],index:[]},rings={position:[],index:[]}
 heights(c,targets.map(t=>t.id),view,({height,at,axis,sign})=>{
  const ground=(u,v)=>{const h=height(u,v);if(h!==null)return h;for(let k=1;k<=6;k++){const near=[[1,0],[-1,0],[0,1],[0,-1]].map(([a,b])=>height(u+a*k*width*.6,v+b*k*width*.6)).filter(x=>x!==null);if(near.length)return Math.max(...near)-k*k*width*.12}return null}
  for(const [u,v] of [...left,...right])if(height(u,v)===null)s.failHead('LACES','A hole at ('+mm(u)+','+mm(v)+') lies beside the part','Move the hole onto '+targets.map(t=>t.id).join(' or ')+'.',{parts:targets.map(t=>t.id)})
  const normal=(u,v)=>{const e=width*.8,h=(a,b)=>ground(a,b)??ground(u,v),du=(h(u+e,v)-h(u-e,v))/(2*e),dv=(h(u,v+e)-h(u,v-e))/(2*e),p=[0,0,0];p[view.u]=-du;p[view.v]=-dv;p[axis]=sign;return unit(p)}
  // A lace lies on what is below it and spans the hollows. `lift` raises it where it crosses another one.
  const ribbon=(line,lift,{taut=true,ends=true,w=width}={})=>{
   const n=line.length,run=[0];for(let i=1;i<n;i++)run.push(run[i-1]+Math.hypot(line[i][0]-line[i-1][0],line[i][1]-line[i-1][1]))
   let last=null;const h=line.map(([u,v],i)=>{const g=ground(u,v);if(g===null)return last-=width*.25;return last=g})
   if(taut){const hull=[];for(let i=0;i<n;i++){while(hull.length>1){const [a,b]=hull.slice(-2);if((h[b]-h[a])*(run[i]-run[a])<=(h[i]-h[a])*(run[b]-run[a]))hull.pop();else break}hull.push(i)}for(let k=0;k<hull.length-1;k++)for(let i=hull[k]+1;i<hull[k+1];i++)h[i]=h[hull[k]]+(h[hull[k+1]]-h[hull[k]])*(run[i]-run[hull[k]])/(run[hull[k+1]]-run[hull[k]])}
   let p=line.map(([u,v],i)=>at(u,v,h[i]+thick*.5+lift(i/(n-1))-(ends&&(i===0||i===n-1)?thick*1.3:0)))
   p=soften(p,false,2)
   const frames=p.map((_,i)=>{const d=unit(sub(p[Math.min(n-1,i+1)],p[Math.max(0,i-1)])),m=normal(...line[i]),side=unit(cross(m,d));return {side,up:cross(d,side)}}),from=out.index.length
   bar(out,p,frames,i=>{const k=ends?Math.min(1,.55+Math.min(i,n-1-i)*.25):1;return oval(w*k,thick,12,3)},false);outward(out,from)
  }
  const straight=(a,b,n=26)=>Array.from({length:n+1},(_,i)=>[a[0]+(b[0]-a[0])*i/n,a[1]+(b[1]-a[1])*i/n]),hump=t=>Math.sin(Math.PI*t)
  ribbon(straight(left[0],right[0]),()=>0)
  for(let i=0;i<right.length-1;i++){const over=thick*1.15;ribbon(straight(left[i],right[i+1]),i%2?t=>over*hump(t)**.7:()=>0);ribbon(straight(right[i],left[i+1]),i%2?()=>0:t=>over*hump(t)**.7)}
  if(o.bow){
   // Two loops and two ends that leave a knot between the last holes.
   const a=left.at(-1),b=right.at(-1),l=Math.hypot(b[0]-a[0],b[1]-a[1]),p=right.at(-2),up=[(a[0]+b[0])/2-(left.at(-2)[0]+p[0])/2,(a[1]+b[1])/2-(left.at(-2)[1]+p[1])/2],f=Math.hypot(...up),e=[(b[0]-a[0])/l,(b[1]-a[1])/l],g=[-up[0]/f,-up[1]/f],m=[(a[0]+b[0])/2,(a[1]+b[1])/2],L=o.bow/2,go=(x,y)=>[m[0]+e[0]*x+g[0]*y,m[1]+e[1]*x+g[1]*y]
   ribbon(straight(a,b),()=>thick*1.6,{})
   for(const k of [1,-1]){
    const loop=Array.from({length:49},(_,i)=>{const t=i/48,q=Math.sin(Math.PI*t);return go(k*L*(q**.85),L*(.3*q+.27*Math.sin(2*Math.PI*t)*q**.4))});ribbon(loop,t=>thick*2+L*.2*hump(t)**.8*(1.25-.5*Math.abs(2*t-1)),{taut:false,ends:false,w:width*.92})
    const end=Array.from({length:29},(_,i)=>{const t=i/28;return go(k*L*(.62*t+.16*Math.sin(3*t)),L*(1.02*t**1.15))});ribbon(end,t=>thick*(2.2-1.4*t)+L*.05*hump(t),{taut:false,ends:false,w:width*.92})
   }
   const h=ground(...m),knot=[];for(let i=0;i<=12;i++){const t=i/12*2-1;knot.push([t,Math.sqrt(Math.max(.03,1-t*t*.92))])}
   const n=normal(...m),d=(()=>{const q=[0,0,0];q[view.u]=e[0];q[view.v]=e[1];return unit(add(q,n,-dot(q,n)))})(),center=add(at(...m,h),n,thick*2.4),from=out.index.length;bar(out,knot.map(([t])=>add(center,d,t*width*.72)),knot.map(()=>({side:unit(cross(n,d)),up:n})),i=>oval(width*1.25*knot[i][1],thick*3.1*knot[i][1],14,2.4),false);outward(out,from)
  }
  for(const [u,v] of o.eyelets?[...left,...right]:[]){
   const n=normal(u,v),c0=add(at(u,v,height(u,v)),n,width*.03),a=unit(cross(n,Math.abs(n[0])<.8?[1,0,0]:[0,0,1])),b=cross(n,a),R=width*.56,line=Array.from({length:24},(_,i)=>{const t=i/24*2*Math.PI;return add(add(c0,a,Math.cos(t)*R),b,Math.sin(t)*R)}),from=rings.index.length
   bar(rings,line,line.map(p=>({side:unit(sub(p,c0)),up:n})),()=>oval(width*.3,width*.2,8),true);outward(rings,from)
  }
 })
 finish(s,id,finishNormals(out.position,out.index),{kind:'laces',on:first.id},o.material,first.id)
 if(o.eyelets)finish(s,id+'_eyelets',finishNormals(rings.position,rings.index),{kind:'laces',on:first.id},o.eyelets,first.id,true)
}

// tuft back on pad facing front grid (4,3) depth 2cm button 2.4cm mat leather
function tuft(s){
 const {c}=s,id=c.newId(s);s.take('on');const target=s.ref();s.take('facing')
 const views=readView(s);if(views.length>1)s.failHead('CLAUSE','Buttons are pressed in from one side','Use front, back, top, bottom, left or right.')
 const [view]=views,axis=3-view.u-view.v,sign=view.dir[axis],lo=[target.lo[view.u],target.lo[view.v]],hi=[target.hi[view.u],target.hi[view.v]],wide=[hi[0]-lo[0],hi[1]-lo[1]]
 let at,links=null
 if(['grid','diamond'].includes(s.peek())){
  const diamond=s.name()==='diamond',[nu,nv]=s.numbers(2);if(![nu,nv].every(n=>Number.isInteger(n)&&n>=1&&n<=20))s.failHead('RANGE','Invalid number of buttons','Use grid (4,3) or diamond (5,3) with 1 to 20 columns and rows.')
  at=[];links=[];for(let j=0;j<nv;j++){const count=diamond&&j%2?nu-1:nu;for(let i=0;i<count;i++){
   // A diamond is folded along its slants, a grid along its rows and columns.
   const own=at.length;if(diamond){const above=own-i-(j%2?nu:nu-1);if(j)for(const k of j%2?[i,i+1]:[i-1,i])if(k>=0&&k<(j%2?nu:nu-1))links.push([above+k,own])}else{if(i)links.push([own-1,own]);if(j)links.push([own-nu,own])}
   at.push([lo[0]+wide[0]*(i+.5+(diamond&&j%2?.5:0))/nu,lo[1]+wide[1]*(j+.5)/nv])}}
 }else at=s.series(()=>s.lengths(2),200)
 if(!at.length)s.failHead('TUFT','There are no buttons','Use grid (4,3), diamond (5,3) or a list of places.')
 const o=options(s,['depth','button']),far=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]),nearest=at.length>1?Math.min(...at.flatMap((p,i)=>at.slice(i+1).map(q=>far(p,q)))):Math.min(...wide)*.6
 if(!(nearest>Math.max(...wide)*.005))s.failHead('TUFT','Two buttons share a place','Keep the buttons apart.')
 const depth=o.depth??Math.min(nearest*.16,(target.hi[axis]-target.lo[axis])*.3),button=o.button??nearest*.17
 if(depth>(target.hi[axis]-target.lo[axis])*.8)s.failHead('RANGE','The buttons go through the part','Use a depth below '+mm((target.hi[axis]-target.lo[axis])*.5)+'.')
 // Folds run between neighboring buttons, and from the outer ones toward the border.
 const folds=links?links.map(([a,b])=>[at[a],at[b]]):[];if(!links)at.forEach((p,i)=>at.slice(i+1).forEach(q=>{if(far(p,q)<nearest*1.3)folds.push([p,q])}))
 const fold=nearest*.075,pit=nearest*.2,press=(u,v)=>{
  let near=Infinity,line=Infinity;for(const p of at)near=Math.min(near,far(p,[u,v]))
  if(near<nearest*2)for(const [p,q] of folds){const d=[q[0]-p[0],q[1]-p[1]],t=clamp(((u-p[0])*d[0]+(v-p[1])*d[1])/(d[0]**2+d[1]**2));line=Math.min(line,Math.hypot(u-p[0]-d[0]*t,v-p[1]-d[1]*t))}
  // Sharp at the bottom and round at the top, like cloth that is pulled over a filling.
  return depth*Math.max(Math.exp(-near/pit)*1.04,(folds.length?.55:0)*Math.exp(-line/fold))-depth*.3*(1-Math.exp(-((Math.min(near,line*1.6)/(nearest*.3))**2)))*(near<nearest*.95?1:Math.exp(-(((near-nearest*.95)/(nearest*.35))**2)))
 }
 const made=[],keep=q=>{made.push(q);return q}
 try{
  const {position,index}=c.withModel([c.nodes.get(target.id)],model=>{
   let solid;try{solid=keep(makeSolid(model.objects.get(target.id)))}catch{s.failHead('TUFT',target.id+' is not a closed solid','Use a closed cushion, such as a hull, a rounded box or a cloth body.',{parts:[target.id]})}
   let fine=Math.max(nearest*.045,Math.max(...wide)/220),dense;for(;;){dense=keep(solid.refineToLength(fine));if(dense.numTri()<160000)break;fine*=1.4}
   const m=dense.getMesh(),position=[],n=m.numProp;for(let i=0;i<m.vertProperties.length;i+=n)position.push(m.vertProperties[i],m.vertProperties[i+1],m.vertProperties[i+2]);return {position,index:Array.from(m.triVerts)}
  })
  // Only the side that looks at the viewer moves. It fades out where the cushion turns away.
  const key=i=>[0,1,2].map(k=>Math.round(position[3*i+k]*1e6)).join(),normals=new Map();for(let i=0;i<index.length;i+=3){const [a,b,d]=[0,1,2].map(k=>position.slice(3*index[i+k],3*index[i+k]+3)),n=cross(sub(b,a),sub(d,a));for(let k=0;k<3;k++){const at=key(index[i+k]),sum=normals.get(at);if(sum)for(let q=0;q<3;q++)sum[q]+=n[q];else normals.set(at,n.slice())}}
  const middle=(target.lo[axis]+target.hi[axis])/2,moved=position.slice()
  for(let i=0;i<position.length/3;i++){const n=unit(normals.get(key(i))),face=clamp((n[axis]*sign-.35)/.4),h=(position[3*i+axis]-middle)*sign;if(!face||h<-(target.hi[axis]-target.lo[axis])*.2)continue;moved[3*i+axis]-=sign*face*press(position[3*i+view.u],position[3*i+view.v])}
  const mesh=finishNormals(moved,index),node={kind:'mesh',id,mesh,...(o.material?c.materials.get(o.material):c.finishOf(target.id))},{report,box}=c.withModel([node],model=>({report:topology(model.objects.get(id)),box:c.boundsOf(model.box(model.root))}))
  if(!report.watertight)s.failHead('TUFT','The cushion folds over itself','Use a smaller depth.',{topology:report})
  c.count(s,report.triangles);c.addPart(s,node,{id,line:s.head.line,kind:'boolean',operation:'tuft',operands:[target.id],buttons:at.length,...box});c.meshReports.set(id,report);c.consumed.add(target.id);c.paint(id,o.material?{material:o.material}:{source:target.id})
  const out={position:[],index:[]}
  heights(c,[id],view,({height,at:back})=>{for(const [u,v] of at){const h=height(u,v);if(h===null)continue;const n=view.dir,a=[0,0,0],b=[0,0,0];a[view.u]=1;b[view.v]=1;const steps=[[-.5,.2],[-.3,.82],[0,1],[.32,.93],[.6,.72],[.8,.42],[.86,.05]],from=out.index.length,base=back(u,v,h+button*.02);bar(out,steps.map(([y])=>add(base,n,y*button*.24)),steps.map(()=>({side:a,up:b})),i=>oval(button*steps[i][1],button*steps[i][1],20),false);outward(out,from)}})
  if(out.index.length)finish(s,id+'_buttons',finishNormals(out.position,out.index),{kind:'overlay',on:id},o.material,target.id,true)
 }finally{for(let i=made.length-1;i>=0;i--)made[i].delete()}
}
export const commands={rim,laces,tuft}
