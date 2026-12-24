import {makeField,meshField,relaxOn} from './field.js'

const add=(a,b,k=1)=>a.map((x,i)=>x+k*b[i]),cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],unit=a=>{const n=Math.hypot(...a)||1;return a.map(x=>x/n)}
// Tools that turn soft shapes into triangle meshes with skin weights. Lengths are those of the figure, before scaling.
export function makeSkinner(kernel,{shapes,joints,toWorld,widthOf,cell=2.2,step=2e-3,memory={step:run=>run(),close(){}}}){
 const field=makeField(shapes,cell,step),known=new Map(joints.map(joint=>[joint.id,joint])),order=new Map(joints.map((joint,i)=>[joint.id,i]))
 const near=new Map(joints.map(({id})=>[id,new Set([id,known.get(id).parent,...joints.filter(joint=>joint.parent===id).map(joint=>joint.id)])]))
 const allocated=[],keep=solid=>{allocated.push(solid);return solid},parts=[]
 const arrays=solid=>{const mesh=solid.getMesh(),v=[],f=[],n=mesh.numProp;for(let i=0;i<mesh.vertProperties.length;i+=n)v.push([mesh.vertProperties[i],mesh.vertProperties[i+1],mesh.vertProperties[i+2]]);for(let i=0;i<mesh.triVerts.length;i+=3)f.push([mesh.triVerts[i],mesh.triVerts[i+1],mesh.triVerts[i+2]]);return {v,f}}
 const toSolid=({v,f})=>keep(new kernel.Manifold(new kernel.Mesh({numProp:3,vertProperties:Float32Array.from(v.flat()),triVerts:Uint32Array.from(f.flat())})))
 // Steps whose results are remembered between runs. They go through flat lists of numbers.
 const flat=(list,Type)=>{const out=new Type(list.length*3);list.forEach((p,i)=>{out[3*i]=p[0];out[3*i+1]=p[1];out[3*i+2]=p[2]});return out},rows=list=>{const out=new Array(list.length/3);for(let i=0;i<out.length;i++)out[i]=[list[3*i],list[3*i+1],list[3*i+2]];return out}
 const solidStep=run=>{const {v,f}=memory.step(()=>{const {v,f}=run();return {v:flat(v,Float64Array),f:flat(f,Uint32Array)}});return keep(new kernel.Manifold(new kernel.Mesh({numProp:3,vertProperties:Float32Array.from(v),triVerts:f})))}
 const region=(field,lo,hi,e)=>solidStep(()=>{const {v,f}=arrays(keep(meshField(kernel,field,lo,hi,e)));return {v:relaxOn(field,v,f,e,2,p=>p.some((x,k)=>x<lo[k]+1e-4||x>hi[k]-1e-4)),f}})
 // Keep the side of a plane that `n` points to.
 const trim=(solid,p,n)=>keep(solid.trimByPlane(n,dot(p,n))),thinner=(solid,tolerance)=>solidStep(()=>arrays(keep(solid.simplify(tolerance))))
 // Smooth normals come from the exact surface. Cut faces are flat and keep their own vertices.
 const packed=mesh=>({rest:flat(mesh.rest,Float64Array),position:Float64Array.from(mesh.position),normal:Float64Array.from(mesh.normal),index:Uint32Array.from(mesh.index)}),opened=mesh=>({rest:rows(mesh.rest),position:Array.from(mesh.position),normal:Array.from(mesh.normal),index:Array.from(mesh.index)})
 function finish(solid,on=field,pick){
  const made=memory.step(()=>{const out=smoothMesh(solid,on,pick);return pick?out.map(packed):packed(out)});return pick?made.map(opened):opened(made)
 }
 function smoothMesh(solid,on,pick){
  const {v,f}=arrays(solid),grad=new Map(),empty=()=>({position:[],normal:[],index:[],rest:[]}),out=empty(),names=new Map(),apart=pick?empty():null,other=new Map(),close=on.close??step*30
  const smooth=i=>{if(!grad.has(i))grad.set(i,Math.abs(on.distance(...v[i]))<close?on.slope(v[i]):null);return grad.get(i)}
  for(const t of f){
   const [a,b,c]=t.map(i=>v[i]),n=unit(cross(add(b,a,-1),add(c,a,-1))),own=t.every(i=>smooth(i)&&dot(smooth(i),n)>.35),target=!own&&pick?.([a,b,c].reduce((s,p)=>add(s,p,1/3),[0,0,0]))?[apart,other]:[out,names]
   for(const i of t){
    const normal=own?smooth(i):n,key=i+':'+(own?'':normal.map(x=>Math.round(x*50)).join()),[mesh,map]=target
    if(!map.has(key)){map.set(key,mesh.rest.length);mesh.rest.push(v[i]);mesh.position.push(...toWorld(v[i]));mesh.normal.push(...normal)}
    mesh.index.push(map.get(key))
   }
  }
  return pick?[out,apart]:out
 }
 // Skin weights from the shapes that surround each point, evened out along the surface. `split` may divide a share further.
 function weights(mesh,more={}){const {indices,values}=memory.step(()=>{const made=bindWeights(mesh,more);return {indices:Uint16Array.from(made.indices),values:Float32Array.from(made.weights)}});return {indices:Array.from(indices),weights:Array.from(values)}}
 function bindWeights(mesh,{on=field,split,rounds=3,fallback='chest'}={}){
  const count=mesh.rest.length,reach=Math.max(...joints.map(({id})=>widthOf(id)))
  const list=mesh.rest.map(p=>{
   const close=on.influence(...p,reach)
   let bone=fallback,least=Infinity
   for(const [id,d] of close)if(d<least){least=d;bone=id}
   const allowed=near.get(bone),width=widthOf(bone),values=new Map()
   for(const [id,d] of close)if(allowed.has(id)){const w=Math.max(0,1-(d-least)/width)**2;if(w>0)values.set(id,w)}
   if(!values.size)values.set(bone,1)
   split?.(p,values)
   const total=[...values.values()].reduce((a,b)=>a+b,0);for(const [id,w] of values)values.set(id,w/total)
   return values
  })
  if(rounds){
   const same=new Map(),id=mesh.rest.map(p=>{const key=p.map(x=>Math.round(x*200)).join();if(!same.has(key))same.set(key,same.size);return same.get(key)}),around=Array.from({length:same.size},()=>new Set())
   let now=new Array(same.size);list.forEach((w,i)=>{now[id[i]]=w})
   for(let i=0;i<mesh.index.length;i++){const a=id[mesh.index[i]],b=id[mesh.index[i-i%3+(i+1)%3]];around[a].add(b);around[b].add(a)}
   for(let round=0;round<rounds;round++)now=now.map((w,i)=>{const sum=new Map();for(const [k,x] of w)sum.set(k,x*.5);const share=.5/around[i].size;for(const j of around[i])for(const [k,x] of now[j])sum.set(k,(sum.get(k)||0)+x*share);return sum})
   list.forEach((_,i)=>{list[i]=now[id[i]]})
  }
  const indices=new Array(count*4).fill(0),values=new Array(count*4).fill(0)
  list.forEach((w,i)=>{
   const best=[...w].filter(([,x])=>x>.004).sort((a,b)=>b[1]-a[1]).slice(0,4),total=best.reduce((s,[,x])=>s+x,0)
   best.forEach(([id,x],k)=>{indices[4*i+k]=order.get(id);values[4*i+k]=Math.fround(x/total)})
  })
  return {indices,weights:values}
 }
 const push=(id,mesh,look,bind)=>parts.push({id,mesh:{position:mesh.position,normal:mesh.normal,uv:mesh.uv||new Array(mesh.position.length/3*2).fill(0),index:mesh.index},rest:mesh.rest,look,...bind})
 return {field,parts,order,keep,region,trim,thinner,finish,weights,push,arrays,toSolid,
  // A small part that moves with one joint.
  rigid(id,joint,list,look,e,lo,hi,{floor=false}={}){const on=makeField(list,Math.max(1.2,e*4),step);let solid=region(on,lo,hi,e);if(floor)solid=trim(solid,[0,0,0],[0,1,0]);const mesh=finish(thinner(solid,e*.05),on);push(id,mesh,look,{joint})},
  // A soft part that bends with the joints of its shapes.
  soft(id,list,look,e,margin){const on=makeField(list,cell,step),lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];for(const s of list)for(const p of s.kind===1?[s.a,s.b]:[s.c])for(let k=0;k<3;k++){const r=s.kind!==1?s.turn?Math.max(...s.r):s.r[k]:Math.max(s.r1,s.r2);lo[k]=Math.min(lo[k],p[k]-r-margin);hi[k]=Math.max(hi[k],p[k]+r+margin)}const mesh=finish(thinner(region(on,lo,hi,e),e*.05),on);push(id,mesh,look,{skin:weights(mesh,{on})})},
  done(){memory.close()},dispose(){for(const solid of allocated.reverse())solid.delete()}}
}
