import {snap} from './statement.js'

// Two parts count as joined when their surfaces are closer than this.
const joinTolerance=1e-4
const limits={pairs:6000,listed:8,triangleTests:20000000}
const round=x=>Math.round(x*1e7)/1e7

// Review a finished model for mistakes that nobody wrote a check for. Warnings never stop a build.
// Every rule here stays silent on parts that are embedded in each other on purpose.
export function audit(c,summary){
 const {contacts,warnings,allowed}=c,parts=c.scene.nodes.filter(node=>!node.hidden).map(node=>c.parts.get(node.id)).filter(part=>(!['decal','overlay','strip','rim','laces','plant','figure','fur','cloth','liquid','smoke'].includes(part.kind)||part.levelM!==undefined)&&!c.prototypes.has(part.id)),index=new Map(parts.map((part,i)=>[part.id,i]))
 const warn=(code,message,hint,details)=>warnings.push({code,...lineOf(details.parts),message,hint,...details})
 const lineOf=ids=>({line:c.parts.get(ids[0]).line})
 const moving=new Set([...c.attachments.keys(),...c.skinBinds.keys()]),markers=new Set([...c.rigs.values()].flatMap(rig=>(rig.ik||[]).map(chain=>chain.marker).filter(Boolean)))
 const parent=parts.map((_,i)=>i),find=i=>{while(parent[i]!==i)i=parent[i]=parent[parent[i]];return i}

 // --- Contacts and overlaps between nearby pairs
 const order=parts.map((_,i)=>i).sort((a,b)=>parts[a].lo[0]-parts[b].lo[0]),overlaps=[]
 let tested=0,complete=true
 for(let i=0;i<order.length&&complete;i++)for(let j=i+1;j<order.length;j++){
  const a=parts[order[i]],b=parts[order[j]]
  if(b.lo[0]>a.hi[0]+joinTolerance)break
  if([1,2].some(k=>a.lo[k]>b.hi[k]+joinTolerance||b.lo[k]>a.hi[k]+joinTolerance))continue
  if(++tested>limits.pairs||contacts.work.triangleTests>limits.triangleTests){complete=false;break}
  const relation=contacts.relate(a,b,2*joinTolerance)
  if(relation.gapM>joinTolerance)continue
  parent[find(order[i])]=find(order[j])
  if(allowed.overlap.has(a.id)&&allowed.overlap.has(b.id))continue
  if(relation.inside){
   const outer=relation.solid
   warn('HIDDEN',relation.inside+' is completely inside '+outer,'Move it to the surface, or subtract it if it should be a hole.',{parts:[relation.inside,outer]});continue
  }
  if(!relation.penetrating||relation.volumeM3===undefined)continue
  const share=relation.volumeM3/Math.min(relation.firstVolumeM3,relation.secondVolumeM3)
  // Copies made by one repeat should not run into each other. Spokes and petals may share a small center.
  const family=id=>id.replace(/_\d+(?=_|$)/g,'_#')
  if(a.id!==b.id&&family(a.id)===family(b.id)&&share>=.15)
   warn('COPIES_OVERLAP','Repeated parts '+a.id+' and '+b.id+' overlap by '+Math.round(share*100)+'% of their volume','Increase the spacing or make each copy smaller.',{parts:[a.id,b.id],share:Math.round(share*1000)/1000})
  else if(share>=.25)overlaps.push({parts:[a.id,b.id],share:Math.round(share*1000)/1000})
  coplanar(a,b)
 }

 // --- Faces that flicker because two parts share one visible plane
 function coplanar(a,b){
  const first=c.nodes.get(a.id),second=c.nodes.get(b.id)
  if((first.color||'')===(second.color||'')&&(first.rough||0)===(second.rough||0)&&c.painted[a.id]===c.painted[b.id])return
  const area=sharedPlaneArea(contacts.shape(a.id),contacts.shape(b.id),a,b)
  if(area.areaM2>Math.max(1e-6,.01*area.smallerFaceM2))
   warn('COPLANAR',a.id+' and '+b.id+' share a visible face plane, so their colors will flicker','Raise or sink one of the parts by at least .2mm.',{parts:[a.id,b.id],areaM2:round(area.areaM2),point:area.point.map(snap)})
 }

 // --- Parts that nothing holds up
 const groups=new Map()
 parts.forEach((part,i)=>{const root=find(i);if(!groups.has(root))groups.set(root,[]);groups.get(root).push(part)})
 // With missing parts, whatever they carried would look loose.
 if(complete&&groups.size>1&&!c.errors.skipped){
  const lowest=Math.min(...parts.map(part=>part.lo[1])),level=c.scene.nodes.some(node=>node.ground)||Math.abs(lowest)<joinTolerance?0:null
  const clusters=[...groups.values()],size=list=>Math.hypot(...[0,1,2].map(k=>Math.max(...list.map(p=>p.hi[k]))-Math.min(...list.map(p=>p.lo[k]))))
  // Without a floor the largest cluster is the model and the others are loose.
  const main=level===null?clusters.reduce((a,b)=>size(b)>size(a)?b:a):null
  const held=list=>list===main||level!==null&&list.some(part=>part.lo[1]<=level+joinTolerance)||list.some(part=>allowed.floating.has(part.id)||markers.has(part.id))
  const support=clusters.filter(held).flat(),distanceTo=list=>{
   let nearest={gapM:Infinity}
   for(const part of list)for(const other of support){
    const space=Math.hypot(...part.lo.map((x,k)=>Math.max(0,x-other.hi[k],other.lo[k]-part.hi[k])))
    if(space>=nearest.gapM||contacts.work.triangleTests>limits.triangleTests)continue
    const found=contacts.gap(part.id,other.id,nearest.gapM)
    if(found.points&&found.gapM<nearest.gapM)nearest={...found,from:part.id,to:other.id}
   }
   return nearest
  }
  // A mechanism needs some play. Moving parts may stop short of their support by a fiftieth of their size.
  const loose=clusters.filter(list=>!held(list)),measured=new Map()
  for(let found=true;found;){
   found=false
   for(const list of loose)if(!measured.get(list)?.held&&list.some(part=>moving.has(part.id))){
    const nearest=distanceTo(list),near=nearest.gapM<=size(list)*.02
    measured.set(list,{nearest,held:near})
    if(near){support.push(...list);found=true}
   }
  }
  for(const list of loose.filter(list=>!measured.get(list)?.held).slice(0,limits.listed)){
   const nearest=distanceTo(list)
   const ids=list.map(part=>part.id),shown=ids.slice(0,limits.listed)
   warn('FLOATING',(ids.length>1?ids.length+' parts around '+ids[0]:ids[0])+(level===null?' are separate from the rest of the model':' '+(ids.length>1?'touch':'touches')+' neither the ground nor a supported part').replace(' are ',ids.length>1?' are ':' is '),
    nearest.to?'Move '+(ids.length>1?'them':'it')+' by moveBy to meet '+nearest.to+', place it with on, under, left, right, front or behind, or write allow floating ['+ids[0]+'].':'Place it on another part.',
    {parts:shown,...(ids.length>shown.length?{partCount:ids.length}:{}),...(nearest.to?{nearest:nearest.to,gapM:round(nearest.gapM),moveBy:nearest.points[1].map((x,k)=>round(x-nearest.points[0][k]))}:{})})
  }
 }

 // --- Parts that were left white
 const plain=c.materials.size>c.libraryMaterials.size?c.scene.nodes.filter(node=>node.color===undefined).map(node=>node.id):[]
 if(plain.length)warn('NO_MATERIAL',(plain.length>1?plain.length+' parts have':plain[0]+' has')+' no material and will look white','Put a material name after the dimensions, or mat NAME after a use or group.',{parts:plain.slice(0,limits.listed),...(plain.length>limits.listed?{partCount:plain.length}:{})})

 // --- Bare numbers meant as millimetres
 const extent=Math.max(...summary.bounds.extent)
 if(extent>50&&c.bareSizes)warn('SCALE','The model is '+Math.round(extent)+' m long and uses sizes without a unit','Bare numbers are metres. Write 200mm or 20cm if that was meant.',{parts:[parts.reduce((a,b)=>Math.max(b.width,b.height,b.depth)>Math.max(a.width,a.height,a.depth)?b:a).id]})

 const rank=['FLOATING','HIDDEN','COPIES_OVERLAP','COPLANAR','NO_MATERIAL','SCALE','DECAL','SCATTER']
 warnings.sort((a,b)=>rank.indexOf(a.code)-rank.indexOf(b.code)||a.line-b.line)
 if(warnings.length>limits.listed*2){summary.moreWarnings=warnings.length-limits.listed*2;warnings.length=limits.listed*2}
 if(warnings.length)summary.warnings=warnings
 if(overlaps.length)summary.overlaps=overlaps.sort((a,b)=>b.share-a.share).slice(0,limits.listed)
 if(!complete)summary.audit='partial: too many nearby parts'
}

// Area where two meshes have faces in the same plane that look the same way.
function sharedPlaneArea(x,y,a,b){
 const lo=a.lo.map((v,k)=>Math.max(v,b.lo[k])-1e-6),hi=a.hi.map((v,k)=>Math.min(v,b.hi[k])+1e-6)
 const collect=({corners})=>{
  const faces=[]
  for(let i=0;i<corners.length;i+=9){
   let outside=false
   for(let k=0;k<3&&!outside;k++){
    const p=corners[i+k],q=corners[i+3+k],r=corners[i+6+k]
    outside=Math.min(p,q,r)>hi[k]||Math.max(p,q,r)<lo[k]
   }
   if(outside)continue
   const u=[0,1,2].map(k=>corners[i+3+k]-corners[i+k]),v=[0,1,2].map(k=>corners[i+6+k]-corners[i+k])
   const n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]],length=Math.hypot(...n)
   if(length<1e-12)continue
   for(let k=0;k<3;k++)n[k]/=length
   faces.push({n,d:n[0]*corners[i]+n[1]*corners[i+1]+n[2]*corners[i+2],area:length/2,points:[0,3,6].map(o=>[corners[i+o],corners[i+o+1],corners[i+o+2]])})
  }
  return faces
 }
 const first=collect(x),second=collect(y),result={areaM2:0,smallerFaceM2:Infinity,point:[0,0,0]}
 if(first.length*second.length>4000000)return {...result,smallerFaceM2:0}
 let widest=0
 for(const f of first)for(const g of second){
  if(f.n[0]*g.n[0]+f.n[1]*g.n[1]+f.n[2]*g.n[2]<.99999||Math.abs(f.d-g.d)>2e-6)continue
  const axis=f.n.map(Math.abs).indexOf(Math.max(...f.n.map(Math.abs))),flat=p=>[p[(axis+1)%3],p[(axis+2)%3]]
  const piece=clip(f.points.map(flat),g.points.map(flat)),area=polygonArea(piece)/Math.abs(f.n[axis])
  if(area<1e-10)continue
  result.areaM2+=area;result.smallerFaceM2=Math.min(result.smallerFaceM2,f.area,g.area)
  if(area>widest){widest=area;result.point=f.points[0].map((_,k)=>f.points.reduce((sum,p)=>sum+p[k],0)/3)}
 }
 return result
}
const polygonArea=p=>Math.abs(p.reduce((sum,[x,y],i)=>{const [u,v]=p[(i+1)%p.length];return sum+x*v-u*y},0))/2
function clip(subject,window){
 const sign=Math.sign(window.reduce((sum,[x,y],i)=>{const [u,v]=window[(i+1)%3];return sum+x*v-u*y},0))||1
 let out=subject
 for(let i=0;i<3&&out.length;i++){
  const [ax,ay]=window[i],[bx,by]=window[(i+1)%3],side=([x,y])=>sign*((bx-ax)*(y-ay)-(by-ay)*(x-ax)),next=[]
  out.forEach((p,k)=>{
   const q=out[(k+1)%out.length],s=side(p),t=side(q)
   if(s>=0)next.push(p)
   if(s>=0!==t>=0){const f=s/(s-t);next.push([p[0]+(q[0]-p[0])*f,p[1]+(q[1]-p[1])*f])}
  })
  out=next
 }
 return out
}
