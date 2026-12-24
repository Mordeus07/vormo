// What makes a picture look made by a computer, found in the model itself. The advice comes with every --photo render,
// for the parts that fill the picture. It never stops anything.
import {Box3,Vector3} from 'three'
import {build} from './core.js'
import {fit,makeTree,winding} from './distance.js'
import {castRay} from './thickness.js'
import {gather,readMesh} from './pose.js'

const grained=new Set(['walnut','oak','brushed','woven','concrete','rubber','glass','water','acrylic','frosted','ice','diamond','ruby','emerald','sapphire','amber','honey','skin','chrome','silver','gold','carpaint','porcelain'])
const cloths=new Set(['canvas','nylon','denim','linen','tweed','corduroy','felt','knit'])
const lines=new Set(['cable','rope','chain'])
const light=hex=>{const [r,g,b]=[1,3,5].map(i=>(parseInt(hex.slice(i,i+2),16)/255)**2.2);return .2126*r+.7152*g+.0722*b}
const names=list=>list.slice(0,3).join(', ')+(list.length>3?' and '+(list.length-3)+' more':'')
export function advise(result){
 const {scene,parts,stage}=result,{finishes={},surfaces={}}=scene.presentation||{},shown=scene.nodes.filter(node=>!node.hidden&&!node.copies&&!node.volume&&parts.get(node.id)),out=[],tell=(code,message,hint,list)=>out.push({code,message,hint,...(list?{parts:list.slice(0,8)}:{})})
 if(!shown.length||shown.length>3000)return out
 const model=build({...scene,nodes:scene.nodes});try{
  const found=[],whole=new Box3()
  for(const node of shown){
   const part=parts.get(node.id),object=model.objects.get(node.id);if(!object?.geometry||['terrain','road','figure','fur','liquid','smoke','plant'].includes(part.kind))continue
   const {points,index}=readMesh(object);let area=0;for(let i=0;i<index.length;i+=3){const [a,b,c]=[0,1,2].map(k=>points.subarray(3*index[i+k],3*index[i+k]+3)),u=[0,1,2].map(k=>b[k]-a[k]),v=[0,1,2].map(k=>c[k]-a[k]);area+=Math.hypot(u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0])/2}
   const box=new Box3().setFromObject(object);found.push({id:node.id,node,part,area,box,size:box.getSize(new Vector3()).length(),points,index})
  }
  // A floor or a wall of the author is the place, not the subject.
  const sizes=found.map(f=>f.size).sort((a,b)=>a-b),usual=sizes[Math.floor(sizes.length*.9)]||0,subject=found.filter(f=>!(['box','sphere'].includes(f.node.kind)&&f.size>usual*4&&found.length>4)),total=subject.reduce((sum,f)=>sum+f.area,0)||1;for(const f of subject)whole.union(f.box)
  const wide=whole.getSize(new Vector3()).length()||1,people=[...parts.values()].some(part=>part.kind==='figure')
  // One even color over much of the picture.
  const looks=new Map();for(const f of subject){const s=surfaces[f.id]||{},style=finishes[f.id];if(f.node.glow||grained.has(style)||s.pattern||s.image||s.worn||s.dirt||s.scratches||s.clear)continue;const key=f.node.color+style;if(!looks.has(key))looks.set(key,{color:f.node.color,area:0,ids:[]});const look=looks.get(key);look.area+=f.area;look.ids.push(f.id)}
  for(const {color,area,ids} of [...looks.values()].sort((a,b)=>b.area-a.area).slice(0,2))if(area>total*.18)tell('EVEN','One perfectly even color '+color+' covers '+Math.round(area/total*100)+'% of the model: '+names(ids),'Nothing real is that even. Add worn .15 dirt .15 to its mat, or use a pattern or a finish with its true size.',ids)
  // Cloth that hangs like a shell.
  const textile=subject.filter(f=>cloths.has(surfaces[f.id]?.pattern?.style)),stiff=textile.filter(f=>!f.part.folds&&!['cloth','overlay','strip','rim'].includes(f.part.kind)&&f.area>total*.05)
  if(stiff.length&&!textile.some(f=>f.part.folds))tell('STIFF','The cloth of '+names(stiff.map(f=>f.id))+' has no folds and looks like molded plastic','Make it soft before details go on: roughen bag body by 8mm size 15cm folds.',stiff.map(f=>f.id))
  // Large faces with nothing on them.
  const carried=new Map();for(const f of found)if(f.part.on)carried.set(f.part.on,(carried.get(f.part.on)||0)+1)
  const blank=subject.filter(f=>f.area>total*.2&&!['cloth','overlay'].includes(f.part.kind)&&(carried.get(f.id)||0)<3&&subject.filter(o=>o!==f&&o.size<f.size*.25&&o.box.intersectsBox(f.box)).length<8)
  if(blank.length&&!people)tell('BLANK','Large faces carry almost nothing: '+names(blank.map(f=>f.id)),'Add what the real thing has there: panel gaps and seams (strip), panels (overlay, recess), rivets or screws (rivets), vents (perforate), a label or a number (text).',blank.map(f=>f.id))
  // Black plates in place of windows.
  const black=subject.filter(f=>['overlay'].includes(f.part.kind)&&light(f.node.color)<.03&&f.node.rough<.2&&f.area>total*.004&&f.area<total*.3)
  if(black.length)tell('BLACK_GLASS',names(black.map(f=>f.id))+' look like black plates','If they are windows, hollow the body, cut them with window ... in, use a mat of glass, and put seats or a lamp behind them.',black.map(f=>f.id))
  const small=subject.filter(f=>f.size<wide*.06).length;if(small<12&&!people)tell('FEW_SMALL','There are only '+small+' small parts','Look at a photo of the real thing in your mind and add its small ones: screws, caps, rings, feet, labels, scales, cables, stitches.')
  // Cords that end in the air.
  // A long bent tube is a hose, a strap or a handle, and both of its ends belong somewhere too.
  const hose=f=>f.node.kind==='tube'&&f.node.points.length>2&&f.size>f.node.radius*18
  for(const f of subject.filter(f=>lines.has(f.part.kind)||hose(f)).slice(0,40)){
   const others=found.filter(o=>o!==f&&o.box.distanceToPoint(f.box.getCenter(new Vector3()))<f.size*2),reach=Math.min(f.size*.03,.02)+(f.part.wireM||f.node.radius||0)*1.5
   for(const [k,p] of [[0,Array.from(f.points.slice(0,3))],[1,Array.from(f.points.slice(-3))]]){
    const near=others.some(o=>{if(o.box.distanceToPoint(new Vector3(...p))>reach)return false;o.tree??=(()=>{const corners=gather(o.points,o.index),tree=makeTree(corners);fit(tree,corners);o.corners=corners;return tree})();if(Math.abs(winding(o.corners,...p))>.5)return true;for(const d of [[1,.013,.007],[-1,.013,.007],[.007,1,.013],[.007,-1,.013],[.013,.007,1],[.013,.007,-1]]){const l=Math.hypot(...d),hit=castRay(o.tree,...p,...d.map(x=>x/l));if(hit&&hit.distance<=reach)return true}return false})
    if(!near){tell('LOOSE_END',(k?'The end':'The start')+' of '+f.id+' hangs in the air at ('+p.map(x=>Math.round(x*1e3)/10+'cm').join(',')+')','Lead it into the part it belongs to, or out of the picture.',[f.id]);break}
   }
  }
  if(!stage?.setting&&!stage?.environment&&!stage?.sky&&subject.length===found.length&&!found.some(f=>f.part.kind==='terrain'))tell('NO_PLACE','The model stands in an empty studio','Add setting table, room, street, outdoor, workshop or another place, so that it has light and surroundings of its own.')
 }finally{model.dispose()}
 return out.slice(0,7)
}
