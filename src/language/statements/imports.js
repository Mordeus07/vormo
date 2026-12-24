// Parts that come from files of other programs.
import {ImportError,readModel} from '../../import.js'
import {finishNormals} from '../../fillet.js'
import {decodeImage} from '../../maps.js'
import {png} from '../../pixels.js'
import {addExtra} from './hull.js'
import {runGroup} from './flow.js'

const clean=text=>text.replace(/[^A-Za-z0-9_]+/g,'_').replace(/^_+|_+$/g,'').toLowerCase().slice(0,40)
// The mean direction of the faces around each point, for files that bring no directions but have a picture on them.
function round(position,index){
 const sums=new Map(),key=i=>position.slice(3*i,3*i+3).map(x=>Math.round(x*1e6)).join(),keys=Array.from({length:position.length/3},(_,i)=>key(i)),out=new Array(position.length)
 for(let i=0;i<index.length;i+=3){const [a,b,c]=[0,1,2].map(k=>3*index[i+k]),u=[0,1,2].map(k=>position[b+k]-position[a+k]),v=[0,1,2].map(k=>position[c+k]-position[a+k]),n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];for(let k=0;k<3;k++){const m=sums.get(keys[index[i+k]]);if(m)for(let q=0;q<3;q++)m[q]+=n[q];else sums.set(keys[index[i+k]],n.slice())}}
 keys.forEach((k,i)=>{const n=sums.get(k)||[0,1,0],l=Math.hypot(...n)||1;for(let q=0;q<3;q++)out[3*i+q]=n[q]/l});return out
}
// import chair "chair.glb" [height 90cm | width 60cm | depth 60cm | scale .01] [upright] [centered] [mat oak] at (1m,0,0)
function load(s){
 const {c}=s,name=s.declare(),t=s.tok(),file=s.string('the path of a file')
 if(!/\.(glb|stl|obj)$/i.test(file))s.fail('IMPORT','Cannot read '+file,'Use a .glb, .stl or .obj file. Most programs export GLB.',{},t)
 const found=c.options.readBytes?.(file,t.file);if(!found)s.fail('IMPORT','Cannot find '+file,'Put the file beside the source, or pass it in files when using MCP.',{},t)
 if(found.data.length>256*1024*1024)s.fail('LIMIT','The file is too large','Use a file of up to 256 MB.',{},t)
 let list;try{list=readModel(file,found.data)}catch(error){if(!(error instanceof ImportError))throw error;s.fail('IMPORT',error.message,error.hint,{},t)}
 const o={size:null,scale:null,upright:false,center:false},read=(key,t)=>{
  if(['height','width','depth'].includes(key)){const v=s.length();if(!(v>0))s.fail('RANGE',key+' must be positive','Use the true size, such as height 90cm.',{},t);o.size=[key,v]}
  else if(key==='scale'){o.scale=s.number();if(!(o.scale>0))s.fail('RANGE','scale must be positive','Use scale .01 for a file in centimetres.',{},t)}
  else if(key==='upright')o.upright=true;else if(key==='centered')o.center=true;else return false
  return true
 }
 runGroup(s,name,(prefix,suffix)=>{
  // A file with Z up lies on its back. `upright` turns it.
  if(o.upright)for(const g of list)for(const p of [g.position,g.normal])for(let i=0;i<p.length;i+=3){const y=p[i+1];p[i+1]=p[i+2];p[i+2]=-y}
  const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];for(const {position:p} of list)for(let i=0;i<p.length;i++){const k=i%3;if(p[i]<lo[k])lo[k]=p[i];if(p[i]>hi[k])hi[k]=p[i]}
  const axis=o.size?{width:0,height:1,depth:2}[o.size[0]]:0,long=hi[axis]-lo[axis];if(o.size&&!(long>1e-9))s.failHead('IMPORT','The file is flat along its '+o.size[0],'Give another side.')
  const k=o.size?o.size[1]/long:o.scale??1,shift=o.center?[-(lo[0]+hi[0])/2,-lo[1],-(lo[2]+hi[2])/2]:[0,0,0],names=new Set()
  list.forEach((g,i)=>{
   let id=clean(g.name)||(list.length>1?'part'+i:'mesh');while(names.has(id))id+='_b';names.add(id);id=prefix+id+suffix;if(c.ids.has(id))s.failHead('DUPLICATE','Duplicate part '+id,'Change the name.')
   const position=g.position.map((x,q)=>(x+shift[q%3])*k),mesh=g.bare&&!g.image?finishNormals(position,g.index):{position,normal:g.bare?round(position,g.index):g.normal,uv:g.uv,index:g.index}
   for(let q=0;q<mesh.normal.length;q+=3)if(!(Math.hypot(mesh.normal[q],mesh.normal[q+1],mesh.normal[q+2])>.5)){mesh.normal[q]=0;mesh.normal[q+1]=1;mesh.normal[q+2]=0}
   c.count(s,mesh.index.length/3,'Reduce the mesh before the export.')
   const node={kind:'mesh',id,mesh,color:g.color,metal:g.metal,rough:g.rough,...(g.glow?{glow:g.glow}:{}),...(g.double?{doubleSided:true}:{})};addExtra(c,node,{id,line:s.head.line,kind:'import',...c.withModel([node],model=>c.boundsOf(model.box(model.root)))})
   const settings={};for(const [slot,picture] of [['image',g.image],['normal',g.relief]]){if(!picture||picture.data.length>32*1024*1024)continue;try{decodeImage(picture.data)}catch{continue}const key=found.id+'#'+slot+i;c.images.set(key,picture.data);settings[slot]=key}
   // One picture of a GLB holds the roughness in green and the metal in blue.
   if(g.surface&&g.surface.data.length<=32*1024*1024)try{
    const {width,height,rgb}=decodeImage(g.surface.data),metal=Buffer.alloc(rgb.length);for(let q=0;q<rgb.length;q+=3)metal[q]=metal[q+1]=metal[q+2]=rgb[q+2]
    settings.roughness=found.id+'#rough'+i;settings.metalness=found.id+'#metal'+i;c.images.set(settings.roughness,g.surface.data);c.images.set(settings.metalness,png(width,height,metal))
   }catch{}
   if(Object.keys(settings).length)c.surfaceSettings[id]=settings
   if(g.clear)c.painted[id]='glass'
  })
 },null,read)
}
export const commands={import:load}
