import {createHash} from 'node:crypto'
import * as T from 'three'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
import {animateModel} from './rig.js'
import {projectUV,unwrap,wrapUV} from './uv.js'
import {GLTFExporter} from 'three/addons/exporters/GLTFExporter.js'
export const kinds=['group','box','cylinder','sphere','torus','lathe','extrude','tube','mesh']
// `cad` is used only while a model is converted to exact surfaces.
export const detailLevels={far:{circle:6,sphere:[6,4],torus:[4,8],tube:[4,4,1],box:1,bevel:1},cad:{circle:96,sphere:[64,32],torus:[32,96],tube:[96,24,8],box:8,bevel:12},low:{circle:12,sphere:[12,8],torus:[8,16],tube:[10,6,2],box:1,bevel:1},standard:{circle:48,sphere:[32,18],torus:[16,48],tube:[20,12,4],bevel:3},high:{circle:96,sphere:[64,40],torus:[24,96],tube:[48,24,8],box:4,bevel:6}}
const check=(ok,msg)=>{if(!ok)throw Error(msg)}
const num=(n,a=-1e4,b=1e4)=>Number.isFinite(n)&&n>=a&&n<=b
const vec=(p,d=3,min)=>Array.isArray(p)&&p.length===d&&p.every(v=>num(v,min))
const round=n=>Math.round(n*1e6)/1e6, arr=v=>v.toArray().map(round)
const obj=x=>x&&typeof x==='object'&&!Array.isArray(x)
export const empty=(name='Untitled')=>({format:'vormo/1',name,units:'m',nodes:[]})
export const defaults={pos:[0,0,0],rot:[0,0,0],scale:[1,1,1],size:[1,1,1],color:'#dbe2ed',metal:.2,rough:.4,glow:0,radius:0}
export function validate(s){
 check(obj(s)&&s.format==='vormo/1'&&s.units==='m'&&typeof s.name==='string'&&s.name.length<100&&Array.isArray(s.nodes),'Expected a vormo/1 scene in metres')
 check(s.nodes.length<=30000,'Limit 30000 objects')
 let map=new Map(),cost=0
 for(let n of s.nodes){
 check(obj(n)&&typeof n.id==='string'&&/^[a-zA-Z][a-zA-Z0-9_-]{0,69}$/.test(n.id),'Use a short ID starting with a letter')
 let id=n.id,ok=(c,msg)=>check(c,id+' — '+msg)
 ok(!map.has(id),'duplicate ID');map.set(id,n)
 for(let key of Object.keys(n))ok([...Object.keys(defaults),'id','label','kind','parent','points','ground','avoid','detail','cap','mesh','doubleSided','uv','copies','hidden','volume'].includes(key),'unknown field '+key)
 if('copies'in n)ok(obj(n.copies)&&Number.isInteger(n.copies.count)&&n.copies.count>0&&typeof n.copies.data==='string'&&n.kind!=='group'&&n.parent===undefined,'copies need a count and their placements')
 if('uv'in n)ok(obj(n.uv)&&(num(n.uv.tile,1e-5)||n.uv.fit===true||num(n.uv.atlas,0,64)),'uv needs tile, fit or atlas')
 ok(kinds.includes(n.kind),'choose '+kinds.join(', '))
 if('doubleSided'in n)ok(n.kind==='mesh'&&typeof n.doubleSided==='boolean','doubleSided is only valid on derived surfaces')
 if('detail'in n)ok(Object.hasOwn(detailLevels,n.detail),'detail must be low, standard or high')
 if('cap'in n)ok(n.kind==='tube'&&typeof n.cap==='boolean','cap applies to tubes')
 ok(n.label===undefined||typeof n.label==='string'&&n.label.length<100,'invalid label')
 for(let key of ['pos','rot','scale','size'])if(key in n)ok(vec(n[key],3,['size','scale'].includes(key)?.00001:-10000),key+' needs three finite values, dimensions and scales must be positive')
 if('color'in n)ok(typeof n.color==='string'&&/^#[\da-f]{6}$/i.test(n.color),'use #rrggbb')
 for(let key of ['metal','rough','glow','radius'])if(key in n)ok(num(n[key],0,key==='glow'?10:key==='radius'?10000:1),'invalid '+key)
 if(n.kind==='mesh'){
  const data=n.mesh
  ok(obj(data)&&Array.isArray(data.position)&&Array.isArray(data.normal)&&Array.isArray(data.uv)&&Array.isArray(data.index),'invalid derived mesh')
  const count=data.position.length/3
  ok(Number.isInteger(count)&&count>2&&count<=3000000&&data.normal.length===3*count&&data.uv.length===2*count&&data.index.length>0&&data.index.length%3===0&&data.index.length<=15000000,'invalid derived mesh dimensions')
  ok(data.position.every(Number.isFinite)&&data.normal.every(Number.isFinite)&&data.uv.every(Number.isFinite)&&data.index.every(i=>Number.isInteger(i)&&i>=0&&i<count),'invalid mesh data')
 }else ok(!('mesh'in n),'mesh data applies only to derived meshes')
 if('parent'in n)ok(typeof n.parent==='string','invalid parent')
 if('ground'in n)ok(typeof n.ground==='boolean','ground must be boolean')
 if('avoid'in n)ok(Array.isArray(n.avoid)&&n.avoid.length<=64,'avoid must be an array (max 64 IDs)')
 if(['extrude','lathe','tube'].includes(n.kind)){
 let dim=n.kind==='tube'?3:2
 ok(Array.isArray(n.points)&&n.points.length>=(n.kind==='extrude'?3:2)&&n.points.length<=1024&&n.points.every(p=>vec(p,dim)),'provide 2–1024 profile points (3+ for extrude)')
 if(n.kind==='lathe')ok(n.points.every(p=>p[0]>=0),'negative distance from axis')
 }else ok(!('points'in n),'points only apply to lathe, tube and extrude')
 cost+=triangleEstimate(n)
 }
 check(cost<5000000,'Geometry budget exceeded')
 for(let n of s.nodes){
 let p=n,depth=0
 while(p.parent!==undefined){p=map.get(p.parent);check(p,n.id+' — missing parent');check(++depth<=24,'Cycle or hierarchy deeper than 24 levels');check(p.kind==='group','Parent must be a group')}
 for(let id of n.avoid||[])check(id!==n.id&&map.has(id),n.id+' — invalid avoid target')
 }
 return s
}
function triangleEstimate(n){
 const d=detailLevels[n.detail||'standard']
 switch(n.kind){
 case 'mesh':return n.mesh.index.length/3
 case 'group':return 0
 case 'box':return n.radius?12*(2*(d.box||(n.radius>.065?3:1))+1)**2:12
 case 'sphere':return 2*d.sphere[0]*(d.sphere[1]-1)
 case 'cylinder':return 4*d.circle*(n.radius?1+2*d.bevel:1)
 case 'torus':return 2*d.torus[0]*d.torus[1]
 case 'lathe':return 2*d.circle*(n.points.length-1)
 case 'extrude':return 2*n.points.length*(2+2*(n.radius?d.bevel:0))
 case 'tube':return 2*d.tube[1]*(Math.max(d.tube[0],n.points.length*d.tube[2])+(n.cap?1:0))
 }
}
function closeTube(g,radius,segments,radial){
 const position=Array.from(g.attributes.position.array),normal=Array.from(g.attributes.normal.array)
 const uv=Array.from(g.attributes.uv.array),indices=Array.from(g.index.array)
 for(const end of [0,1]){
  const ring=end*segments,offset=ring*(radial+1),start=position.length/3
  const tangent=g.tangents[ring].clone().multiplyScalar(end?1:-1)
  const center=new T.Vector3(),p=new T.Vector3()
  for(let i=0;i<radial;i++){
   p.fromArray(position,3*(offset+i));center.add(p)
   position.push(...p);normal.push(...tangent)
   const a=i*2*Math.PI/radial
   uv.push(.5+.5*Math.cos(a),.5+.5*Math.sin(a))
  }
  center.multiplyScalar(1/radial)
  position.push(...center);normal.push(...tangent);uv.push(.5,.5)
  for(let i=0;i<radial;i++){
   const a=start+i,b=start+(i+1)%radial
   indices.push(start+radial,end?b:a,end?a:b)
  }
 }
 g.setAttribute('position',new T.Float32BufferAttribute(position,3))
 g.setAttribute('normal',new T.Float32BufferAttribute(normal,3))
 g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
 g.setIndex(indices)
 return g
}
function removeLathePoles(g,points){
 const index=g.index.array,keep=[]
 for(let i=0;i<index.length;i+=6){
  const p=i/6%(points.length-1)
  if(points[p][0]!==0)keep.push(index[i],index[i+1],index[i+2])
  if(points[p+1][0]!==0)keep.push(index[i+3],index[i+4],index[i+5])
 }
 g.setIndex(keep)
 return g
}
// A cylinder whose two edges are quarter circles. The flat ends keep the layout of a plain cylinder.
function roundCylinder(x,y,z,r,{circle,bevel}){
 const position=[],normal=[],uv=[],index=[],a=x/2,b=z/2,h=y/2,rows=[]
 for(const s of [1,-1]){
  const first=position.length/3,ra=a-r,rb=b-r;position.push(0,s*h,0);normal.push(0,s,0);uv.push(.5,.5)
  if(ra<1e-9||rb<1e-9)continue
  for(let i=0;i<circle;i++){const t=i/circle*2*Math.PI,p=Math.sin(t),q=Math.cos(t);position.push(p*ra,s*h,q*rb);normal.push(0,s,0);uv.push(.5+.5*q*ra/a,.5+.5*p*s*rb/b);const u=first+1+i,v=first+1+(i+1)%circle;index.push(first,...(s>0?[u,v]:[v,u]))}
 }
 for(const s of [1,-1])for(let k=0;k<=bevel;k++){const t=(s>0?k:bevel-k)/bevel*Math.PI/2;rows.push([r*(1-Math.sin(t)),s*(h-r+r*Math.cos(t)),Math.sin(t),s*Math.cos(t)])}
 const start=position.length/3
 for(const [inset,at,side,up] of rows)for(let i=0;i<=circle;i++){const t=i/circle*2*Math.PI,p=Math.sin(t),q=Math.cos(t),nx=p/(a||1),nz=q/(b||1),l=Math.hypot(nx,nz)||1;position.push(p*(a-inset),at,q*(b-inset));normal.push(nx/l*side,up,nz/l*side);uv.push(i/circle,.5+at/y)}
 for(let j=0;j<rows.length-1;j++){if(rows[j][1]-rows[j+1][1]<1e-12)continue;for(let i=0;i<circle;i++){const u=start+j*(circle+1)+i,v=u+circle+1;if(a-rows[j][0]>1e-9)index.push(u,v,u+1);if(a-rows[j+1][0]>1e-9)index.push(v,v+1,u+1)}}
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(position,3));g.setAttribute('normal',new T.Float32BufferAttribute(normal,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(index);return g
}
function geometry(n){
 let [x,y,z]=n.size||defaults.size,r=n.radius||0,g
 const d=detailLevels[n.detail||'standard']
 switch(n.kind){
 case 'mesh':{
  const mesh=new T.BufferGeometry()
  for(const [name,count] of [['position',3],['normal',3],['uv',2]])
   mesh.setAttribute(name,new T.Float32BufferAttribute(n.mesh[name],count))
  mesh.setIndex(n.mesh.index)
  return mesh
 }
 case 'box':return r?new RoundedBoxGeometry(x,y,z,d.box||(r>.065?3:1),r):new T.BoxGeometry(x,y,z)
 case 'sphere':return new T.SphereGeometry(1,...d.sphere).scale(x/2,y/2,z/2)
 case 'cylinder':if(r)return roundCylinder(x,y,z,Math.min(r,x/2,y/2,z/2),d);return new T.CylinderGeometry(1,1,y,d.circle).scale(x/2,1,z/2)
 case 'torus':return new T.TorusGeometry(x/2,r||x*.07,...d.torus)
 case 'lathe':g=removeLathePoles(new T.LatheGeometry(n.points.map(p=>new T.Vector2(...p)),d.circle),n.points);break
 case 'extrude':{let shape=new T.Shape(n.points.map(p=>new T.Vector2(...p)));shape.closePath();g=new T.ExtrudeGeometry(shape,{depth:z,bevelEnabled:!!r,bevelSegments:d.bevel,bevelSize:r,bevelThickness:r});break}
 case 'tube':{
  const [minimum,radial,factor]=d.tube,segments=Math.max(minimum,n.points.length*factor)
  const tube=new T.TubeGeometry(new T.CatmullRomCurve3(n.points.map(p=>new T.Vector3(...p))),segments,r||.04,radial,false)
  return n.cap?closeTube(tube,r,segments,radial):tube
 }
 }
 // Shapes are stored around their center. `authored` remembers where the points were written.
 g.computeBoundingBox()
 const authored=g.boundingBox.getCenter(new T.Vector3()).toArray()
 g.center()
 g.userData.authored=authored
 return g
}
// Unwrapping is slow and a model is built several times, so the last layouts are kept.
const layouts=new Map()
function mapped(n,plain){
 if(n.uv.atlas===undefined){const result=n.uv.wrap?wrapUV(plain,n.uv):projectUV(plain,n.uv);plain.dispose();return result}
 const hash=createHash('sha1')
 for(const attribute of [plain.attributes.position,plain.index])if(attribute)hash.update(Buffer.from(attribute.array.buffer,attribute.array.byteOffset,attribute.array.byteLength))
 const key=hash.digest('hex')+n.uv.atlas
 if(!layouts.has(key)){
  if(layouts.size>=32)layouts.delete(layouts.keys().next().value)
  layouts.set(key,unwrap(plain,{margin:n.uv.atlas}))
 }
 plain.dispose()
 const kept=layouts.get(key),copy=kept.clone()
 copy.userData={...kept.userData}
 return copy
}
// One mesh drawn at many places. Its own position and rotation move into the vertices, so that each copy is a plain placement.
export function readCopies({count,data}){
 const bytes=Buffer.from(data,'base64'),values=new Float32Array(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+count*40))
 return {count,values}
}
function copied(n,geometry,material,shapes){
 const local=new T.Matrix4().compose(new T.Vector3(...(n.pos||[0,0,0])),new T.Quaternion().setFromEuler(new T.Euler(...(n.rot||[0,0,0]).map(T.MathUtils.degToRad))),new T.Vector3(...(n.scale||[1,1,1])))
 const own=geometry.clone().applyMatrix4(local),{count,values}=readCopies(n.copies),mesh=new T.InstancedMesh(own,material,count),matrix=new T.Matrix4(),p=new T.Vector3(),q=new T.Quaternion(),k=new T.Vector3()
 shapes.set(n,own)
 for(let i=0;i<count;i++)mesh.setMatrixAt(i,matrix.compose(p.fromArray(values,10*i),q.fromArray(values,10*i+3),k.fromArray(values,10*i+7)))
 return mesh
}
// Leave only what is seen, before a picture is drawn.
export function dropHidden(root){const gone=[];root.traverse(o=>{if(!o.visible)gone.push(o)});for(const o of gone)o.removeFromParent()}
export function build(s){
 validate(s)
 let root=new T.Group(),objects=new Map(),mats=new Map(),shapes=new Map(),count=0,drawn=0
 root.name=s.name
 for(let n of s.nodes){
 let o
 if(n.kind==='group')o=new T.Group()
 else{
 const p={...defaults,...n},key=[p.color,p.metal,p.rough,p.glow,!!p.doubleSided].join()
 const k=n.kind==='mesh'?n.uv?n:n.mesh:JSON.stringify([n.kind,n.size,n.radius,n.points,n.detail,n.cap,n.uv])
 if(!mats.has(key))mats.set(key,new T.MeshStandardMaterial({color:p.color,roughness:p.rough,metalness:p.metal,emissive:p.color,emissiveIntensity:p.glow,side:p.doubleSided?T.DoubleSide:T.FrontSide}))
 if(!shapes.has(k)){
 let made=geometry(n)
 if(n.uv)made=mapped(n,made)
 shapes.set(k,made)
 }
 let g=shapes.get(k)
 const triangles=(g.index||g.attributes.position).count/3
 count+=triangles;if(!n.hidden)drawn+=triangles*(n.copies?.count||1)
 check(count<=5000000,'Too many triangles')
 o=n.copies?copied(n,g,mats.get(key),shapes):new T.Mesh(g,mats.get(key));o.receiveShadow=o.castShadow=true
 }
 o.name=n.id;o.userData.id=n.id
 if(n.doubleSided)o.userData.vormoDoubleSided=true
 if(n.kind==='mesh')o.userData.vormoBoolean=true
 if(!n.copies){
 if(n.pos)o.position.fromArray(n.pos)
 if(n.rot)o.rotation.set(...n.rot.map(T.MathUtils.degToRad))
 if(n.scale)o.scale.fromArray(n.scale)
 }
 // Frames of a simulated clip exist from the start, but only one of them has a size at a time.
 if(n.hidden){o.scale.setScalar(0);o.visible=false}
 if(n.volume)o.userData.vormoVolume=n.volume
 objects.set(n.id,o)
 }
 for(let n of s.nodes)(n.parent?objects.get(n.parent):root).add(objects.get(n.id))
 root.updateMatrixWorld(true)
 let bounds=new Map()
 function box(o){
 if(bounds.has(o))return bounds.get(o)
 let a=new T.Box3()
 if(!o.visible)return a
 if(o.isInstancedMesh){
 o.geometry.computeBoundingBox()
 const v=new T.Vector3(),matrix=new T.Matrix4(),{min,max}=o.geometry.boundingBox
 for(let i=0;i<o.count;i++){o.getMatrixAt(i,matrix);for(let k=0;k<8;k++)a.expandByPoint(v.set(k&1?min.x:max.x,k&2?min.y:max.y,k&4?min.z:max.z).applyMatrix4(matrix))}
 }else if(o.isMesh){
 const p=o.geometry.attributes.position,v=new T.Vector3()
 for(let i=0;i<p.count;i++)a.expandByPoint(v.fromBufferAttribute(p,i).applyMatrix4(o.matrixWorld))
 }else for(let ch of o.children)a.union(box(ch))
 if(!a.isEmpty())check([...a.min,...a.max].every(v=>num(v,-1e7,1e7)),'Non-finite or excessive world bounds')
 bounds.set(o,a);return a
 }
 let all=box(root)
 const info=b=>b.isEmpty()?null:{min:arr(b.min),max:arr(b.max),extent:arr(b.getSize(new T.Vector3()))}
 let issues=[],tests=0
 for(let n of s.nodes){
 let o=objects.get(n.id),a=box(o)
 if(a.isEmpty())continue
 if(n.ground){
 tests++
 if(Math.abs(a.min.y)>.0001){
 const delta=round(-a.min.y)
 issues.push({id:n.id,code:delta<0?'above_floor':'below_floor',gap:round(a.min.y),suggested:{op:'ground',id:n.id}})
 }}
 for(let id of n.avoid||[]){
 tests++
 let b=box(objects.get(id)),i=a.clone().intersect(b)
 if(!i.isEmpty()&&arr(i.getSize(new T.Vector3())).every(x=>x>.0001))issues.push({id:n.id,code:'bounds_overlap',other:id,region:info(i)})
 }
 }
 const summary={name:s.name,units:'m',objects:objects.size,meshes:s.nodes.filter(n=>n.kind!=='group').length,triangles:count,drawn,materials:mats.size,bounds:info(all),tests,issues}
 return {root,objects,summary,box,inspect(id){
 if(!id)return {...summary,roots:s.nodes.filter(n=>!n.parent).map(n=>n.id)}
 const node=s.nodes.find(n=>n.id===id),o=objects.get(id);check(o,'Unknown object '+id)
 return {node,worldBounds:info(box(o)),children:o.children.map(c=>c.name),issues:issues.filter(i=>i.id===id||i.other===id)}
 },dispose(){mats.forEach(m=>m.dispose());shapes.forEach(g=>g.dispose())}}
}
export function apply(s,ops){
 check(Array.isArray(ops)&&ops.length>0&&ops.length<=1600,'Send an array of 1–1600 operations')
 const d=structuredClone(s)
 let groundCount=0
 for(const q of ops){
 check(obj(q),'Expected an operation')
 const id=q.id, n=d.nodes.find(v=>v.id===id)
 if(q.op==='add'){check(obj(q.node),'Missing node');d.nodes.push(structuredClone(q.node));continue}
 if(q.op==='rename'){d.name=q.name;continue}
 check(n,'Unknown object '+id)
 const descendants=()=>{let group=new Set([id]),size=0;while(size!==group.size){size=group.size;for(let v of d.nodes)if(group.has(v.parent))group.add(v.id)}return group}
 switch(q.op){
 case 'update':check(obj(q.set)&&!('id'in q.set)&&!Object.hasOwn(q.set,'__proto__')&&Object.keys(q.set).length,'Use set with mutable fields');Object.assign(n,structuredClone(q.set));break
 case 'remove':{let ids=descendants();d.nodes=d.nodes.filter(v=>!ids.has(v.id));for(let v of d.nodes)if(v.avoid)v.avoid=v.avoid.filter(x=>!ids.has(x));break}
 case 'move':check(vec(q.by),'move requires by [x,y,z]');n.pos=(n.pos||defaults.pos).map((x,i)=>round(x+q.by[i]));break
 case 'paint':{let ids=descendants();for(let v of d.nodes)if(ids.has(v.id)&&v.kind!=='group')v.color=q.color;break}
 case 'copy':{
 let ids=descendants(),sub=d.nodes.filter(i=>ids.has(i.id))
 check(d.nodes.length+sub.length<=1600&&typeof q.as==='string','copy needs as and space for its nodes')
 let key=k=>k===id?q.as:q.as+'_'+k
 for(let v of sub){
 let c=structuredClone(v);c.id=key(v.id);if(ids.has(v.parent))c.parent=key(v.parent)
 if(v.avoid)c.avoid=v.avoid.map(t=>ids.has(t)?key(t):t)
 if(v.id===id&&q.by){check(vec(q.by),'copy by requires an offset');c.pos=(v.pos||defaults.pos).map((x,i)=>round(x+q.by[i]))}
 d.nodes.push(c)
 }break}
 case 'ground':{
 check(++groundCount<=24,'Up to 24 ground actions per batch')
 let temp=build(d)
 try{const o=temp.objects.get(id),b=temp.box(o);check(!b.isEmpty(),'Cannot ground an empty group')
 const w=o.getWorldPosition(new T.Vector3());w.y-=b.min.y
 n.pos=arr(o.parent.worldToLocal(w))
 }finally{temp.dispose()}
 break}
 default:throw Error('Unknown operation '+q.op)
 }}
 const t=build(d);t.dispose()
 return d
}
export async function glb(s){
 const m=build(s)
 let runtime
 try{
  runtime=animateModel(m,s.motion)
  return await new GLTFExporter().parseAsync(m.root,{binary:true,onlyVisible:false,animations:runtime.animations})
 }finally{runtime?.dispose();m.dispose()}
}

