import * as T from 'three'
import {RoundedBoxGeometry} from '../node_modules/three/examples/jsm/geometries/RoundedBoxGeometry.js'
import {GLTFExporter} from '../node_modules/three/examples/jsm/exporters/GLTFExporter.js'
export const kinds=['group','box','cylinder','sphere','torus','lathe','extrude','tube']
const check=(ok,msg)=>{if(!ok)throw Error(msg)}
const num=(n,a=-1e4,b=1e4)=>Number.isFinite(n)&&n>=a&&n<=b
const vec=(p,d=3,min)=>Array.isArray(p)&&p.length===d&&p.every(v=>num(v,min))
const round=n=>Math.round(n*1e6)/1e6, arr=v=>v.toArray().map(round)
const obj=x=>x&&typeof x==='object'&&!Array.isArray(x)
export const empty=(name='Untitled')=>({format:'nexus/1',name,units:'m',nodes:[]})
export const defaults={pos:[0,0,0],rot:[0,0,0],scale:[1,1,1],size:[1,1,1],color:'#dbe2ed',metal:.2,rough:.4,glow:0,radius:0}
export function validate(s){
 check(obj(s)&&s.format==='nexus/1'&&s.units==='m'&&typeof s.name==='string'&&s.name.length<100&&Array.isArray(s.nodes),'Expected a nexus/1 scene in metres')
 check(s.nodes.length<=1600,'Limit 1600 objects')
 let map=new Map(),cost=0
 for(let n of s.nodes){
 check(obj(n)&&typeof n.id==='string'&&/^[a-zA-Z][a-zA-Z0-9_-]{0,69}$/.test(n.id),'Use a short ID starting with a letter')
 let id=n.id,ok=(c,msg)=>check(c,id+' — '+msg)
 ok(!map.has(id),'duplicate ID');map.set(id,n)
 for(let key of Object.keys(n))ok([...Object.keys(defaults),'id','label','kind','parent','points','ground','avoid'].includes(key),'unknown field '+key)
 ok(kinds.includes(n.kind),'choose '+kinds.join(', '))
 ok(n.label===undefined||typeof n.label==='string'&&n.label.length<100,'invalid label')
 for(let key of ['pos','rot','scale','size'])if(key in n)ok(vec(n[key],3,['size','scale'].includes(key)?.00001:-10000),key+' needs three finite values, dimensions and scales must be positive')
 if('color'in n)ok(typeof n.color==='string'&&/^#[\da-f]{6}$/i.test(n.color),'use #rrggbb')
 for(let key of ['metal','rough','glow','radius'])if(key in n)ok(num(n[key],0,key==='glow'?10:key==='radius'?10000:1),'invalid '+key)
 if('parent'in n)ok(typeof n.parent==='string','invalid parent')
 if('ground'in n)ok(typeof n.ground==='boolean','ground must be boolean')
 if('avoid'in n)ok(Array.isArray(n.avoid)&&n.avoid.length<=64,'avoid must be an array (max 64 IDs)')
 if(['extrude','lathe','tube'].includes(n.kind)){
 let dim=n.kind==='tube'?3:2
 ok(Array.isArray(n.points)&&n.points.length>=(n.kind==='extrude'?3:2)&&n.points.length<=96&&n.points.every(p=>vec(p,dim)),'provide 2–96 profile points (3+ for extrude)')
 if(n.kind==='lathe')ok(n.points.every(p=>p[0]>=0),'negative distance from axis')
 cost+=n.points.length*112
 }else {ok(!('points'in n),'points only apply to lathe, tube and extrude');cost+=({group:0,box:n.radius?300:12,torus:1536,cylinder:192,sphere:960})[n.kind]}
 }
 check(cost<1500000,'Geometry budget exceeded')
 for(let n of s.nodes){
 let p=n,depth=0
 while(p.parent!==undefined){p=map.get(p.parent);check(p,n.id+' — missing parent');check(++depth<=24,'Cycle or hierarchy deeper than 24 levels');check(p.kind==='group','Parent must be a group')}
 for(let id of n.avoid||[])check(id!==n.id&&map.has(id),n.id+' — invalid avoid target')
 }
 return s
}
function geometry(n){
 let [x,y,z]=n.size||defaults.size,r=n.radius||0,g
 switch(n.kind){
 case 'box':return r?new RoundedBoxGeometry(x,y,z,r>.065?3:1,r):new T.BoxGeometry(x,y,z)
 case 'sphere':return new T.SphereGeometry(1,32,18).scale(x/2,y/2,z/2)
 case 'cylinder':return new T.CylinderGeometry(1,1,y,48).scale(x/2,1,z/2)
 case 'torus':return new T.TorusGeometry(x/2,r||x*.07,16,48)
 case 'lathe':g=new T.LatheGeometry(n.points.map(p=>new T.Vector2(...p)),48);break
 case 'extrude':{let shape=new T.Shape(n.points.map(p=>new T.Vector2(...p)));shape.closePath();g=new T.ExtrudeGeometry(shape,{depth:z,bevelEnabled:!!r,bevelSegments:3,bevelSize:r,bevelThickness:r});break}
 case 'tube':return new T.TubeGeometry(new T.CatmullRomCurve3(n.points.map(p=>new T.Vector3(...p))),Math.max(20,n.points.length*4),r||.04,12,false)
 }
 return g.center()
}
export function build(s){
 validate(s)
 let root=new T.Group(),objects=new Map(),mats=new Map(),shapes=new Map(),count=0
 root.name=s.name
 for(let n of s.nodes){
 let o
 if(n.kind==='group')o=new T.Group()
 else{
 const p={...defaults,...n},key=[p.color,p.metal,p.rough,p.glow].join(),k=JSON.stringify([n.kind,n.size,n.radius,n.points])
 if(!mats.has(key))mats.set(key,new T.MeshStandardMaterial({color:p.color,roughness:p.rough,metalness:p.metal,emissive:p.color,emissiveIntensity:p.glow}))
 if(!shapes.has(k))shapes.set(k,geometry(n))
 let g=shapes.get(k)
 count+=(g.index||g.attributes.position).count/3
 check(count<=1500000,'Too many triangles')
 o=new T.Mesh(g,mats.get(key));o.receiveShadow=o.castShadow=true
 }
 o.name=n.id;o.userData.id=n.id
 if(n.pos)o.position.fromArray(n.pos)
 if(n.rot)o.rotation.set(...n.rot.map(T.MathUtils.degToRad))
 if(n.scale)o.scale.fromArray(n.scale)
 objects.set(n.id,o)
 }
 for(let n of s.nodes)(n.parent?objects.get(n.parent):root).add(objects.get(n.id))
 root.updateMatrixWorld(true)
 let bounds=new Map()
 function box(o){
 if(bounds.has(o))return bounds.get(o)
 let a=new T.Box3()
 if(o.isMesh){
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
 const summary={name:s.name,units:'m',objects:objects.size,meshes:s.nodes.filter(n=>n.kind!=='group').length,triangles:count,materials:mats.size,bounds:info(all),tests,issues}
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
 try{return await new GLTFExporter().parseAsync(m.root,{binary:true,onlyVisible:false})}finally{m.dispose()}
}

