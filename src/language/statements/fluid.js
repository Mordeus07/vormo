import {FluidError,fillVessel,liquidSkin,makeLiquid,solidField,streamMesh} from '../../fluid.js'
import {finishes} from '../../looks.js'
import {nameOf,recall} from '../../memory.js'
import {makeRig} from '../../rig.js'

export const topLevel=['liquid']
const vesselParts=s=>(s.peek()==='['?s.partList():[s.ref({group:true})]).flatMap(part=>part.group?s.c.visibleMembers(part):part)
const filled=(c,vessel,want)=>{const nodes=vessel.map(part=>c.nodes.get(part.id));return recall(nameOf('fill',nodes,want),()=>c.withModel(nodes,model=>fillVessel(vessel.map(part=>model.objects.get(part.id)),want)))}
const milli=x=>Math.round(x*1e8)/100
// liquid tea in cup volume 200ml mat tea
// liquid wave box (20cm,30cm,10cm) at (0,15cm,0) over tank clip dam duration 2
// liquid stream pour 250ml at (0,30cm,0) radius 6mm speed (0,-.8,0) seconds 1.5 over glass clip serve duration 3
// liquid jet from (0,12cm,0) onto coffee width 2.5mm mat coffee
function liquid(s){
 const {c}=s,id=c.newId(s),o={sources:[],solids:[],speed:null,floor:null,points:9000,thick:.05,clip:null,fill:null},words=['in','from','onto','width','volume','level','full','box','ball','pour','at','radius','speed','seconds','over','fill','floor','points','thick','clip','mat']
 let material=null,vessel=null,want=null,jet=null
 const source=t=>o.sources.at(-1)||s.fail('LIQUID','Name the liquid first','Write box (w,h,d), ball r or pour 250ml before its place and speed.',{},t)
 while(s.peek()){
  const t=s.tok(),key=s.name()
  if(key==='in')vessel=vesselParts(s)
  else if(key==='from')jet={from:s.lengths(3),speed:[0,-.15,0],width:.0025}
  else if(jet&&key==='onto'){const part=s.ref();jet.bottom=part.top;jet.onto=part.id}
  else if(jet&&key==='width')jet.width=s.length()
  else if(jet&&key==='speed')jet.speed=s.tuple(3)
  else if(key==='volume')want={volume:s.volume()}
  else if(key==='level')want={level:s.length()}
  else if(key==='full')want={share:s.number()}
  else if(key==='box')o.sources.push({kind:'box',size:s.lengths(3)})
  else if(key==='ball')o.sources.push({kind:'ball',radius:s.length()})
  else if(key==='pour')o.sources.push({kind:'pour',volume:s.volume(),radius:.006,seconds:null})
  else if(key==='at')source(t).at=s.lengths(3)
  else if(key==='radius')source(t).radius=s.length()
  else if(key==='speed')source(t).speed=s.tuple(3)
  else if(key==='seconds')source(t).seconds=s.number()
  else if(key==='over')o.solids.push(...vesselParts(s))
  else if(key==='fill')o.fill=s.volume()
  else if(key==='floor')o.floor=0
  else if(key==='points'){o.points=s.number();if(!Number.isInteger(o.points)||o.points<500||o.points>40000)s.fail('RANGE','Invalid number of points','Use 500 to 40000. 9000 is usual, 20000 shows finer drops.',{},t)}
  else if(key==='thick'){o.thick=s.number();if(!(o.thick>=0&&o.thick<=1))s.fail('RANGE','Invalid thick','Use 0 for water to 1 for honey.',{},t)}
  else if(key==='clip'){o.clip={id:s.name(),duration:0};s.take('duration');o.clip.duration=s.number();if(!(o.clip.duration>=.2&&o.clip.duration<=8))s.fail('RANGE','Invalid clip duration','Use .2 to 8 seconds.',{},t)}
  else if(key==='mat'){material=s.peek();s.find(c.materials,'material')}
  else if(c.materials.has(key))material=key
  else s.fail('CLAUSE','Unknown liquid option '+key,'Use '+words.join(', ')+'.',c.suggest(key,words),t)
 }
 const look=material?c.materials.get(material):{color:finishes.water[0],metal:finishes.water[1],rough:finishes.water[2]},closed=parts=>{for(const part of parts)if(!c.report(part).watertight)s.failHead('LIQUID','A vessel must be a closed solid',part.id+' is an open surface. Give it a thickness.',{parts:[part.id]})}
 const add=(name,mesh,extra)=>{
  const node={kind:'mesh',id:name,mesh,...look,...(extra.hidden?{hidden:true}:{})};c.count(s,mesh.index.length/3,'Use fewer points or a shorter clip.')
  const box=c.withModel([{...node,hidden:false}],model=>c.boundsOf(model.box(model.root))),part={id:name,line:s.head.line,kind:'liquid',...extra,...box}
  if(name===id)c.addPart(s,node,part);else{c.ids.set(name,part);c.parts.set(name,part);c.nodes.set(name,node);c.order.push(part);c.scene.nodes.push(node)}
  if(material)c.paint(name,{material});else c.painted[name]='water'
  c.surfaceSettings[name]={...c.surfaceSettings[name],liquid:true}
  return part
 }
 try{
  if(jet){
   // A stream that runs on and on, such as coffee into a cup or water from a tap. It needs no simulation.
   if(vessel||o.sources.length||o.clip)s.failHead('LIQUID','from ... onto draws one steady stream','Use pour ... clip for liquid that moves, and in for liquid that stands.')
   if(jet.bottom===undefined)s.failHead('LIQUID','Where the stream lands is missing','Add onto and the part below, such as onto coffee.')
   if(!(jet.width>=.0002&&jet.width<=1))s.failHead('RANGE','Invalid width','Use the width where the stream leaves, such as 2.5mm.')
   if(!(jet.from[1]-jet.bottom>jet.width))s.failHead('LIQUID','The stream starts below its target','Start it above '+jet.onto+', whose top is at '+Math.round(jet.bottom*1e4)/10+'mm.',{topM:jet.bottom})
   const {mesh,flow,landingSpeed,end,lastWidth}=streamMesh({...jet,bottom:jet.bottom-Math.min(.0008,jet.width*.4)})
   add(id,mesh,{flowMlPerSecond:Math.round(flow*1e8)/100,landsAt:end,landingSpeed:Math.round(landingSpeed*100)/100,footWidthM:lastWidth});return
  }
  if(vessel){
   if(o.sources.length||o.clip)s.failHead('LIQUID','in is for liquid that stands still','For moving liquid write over '+vessel[0].id+' instead of in.')
   if(!want)s.failHead('LIQUID','How much liquid is missing','Add volume 200ml, level 5cm or full .8.')
   if(!((want.volume??want.level??want.share)>0)||want.share>1)s.failHead('RANGE','Invalid amount of liquid','Use a positive volume or level, or full with a share up to 1.')
   closed(vessel)
   const {mesh,volume,capacity,level,depth,rim}=filled(c,vessel,want)
   add(id,mesh,{volumeMl:milli(volume),capacityMl:milli(capacity),levelM:level,depthM:depth,belowRimM:rim-level});return
  }
  if(!o.sources.length)s.failHead('LIQUID','No liquid','Write in cup volume 200ml for still liquid, or box, ball or pour for moving liquid.')
  if(!o.clip)s.failHead('LIQUID','Moving liquid needs a clip','Add clip NAME duration 2.')
  if(c.clips.has(o.clip.id)||c.rigs.has(id))s.failHead('DUPLICATE','Duplicate clip '+o.clip.id,'Change the name.')
  closed(o.solids);flow(s,id,o,add)
 }catch(error){if(!(error instanceof FluidError))throw error;s.failHead('LIQUID',error.message,error.hint,error.details)}
}
const frameRate=24
function flow(s,id,o,add){
 const {c}=s,sizes=o.sources.map(source=>source.kind==='box'?source.size[0]*source.size[1]*source.size[2]:source.kind==='ball'?4/3*Math.PI*source.radius**3:source.volume)
 for(const source of o.sources){
  if(!source.at)s.failHead('LIQUID','The liquid has no place','Add at (x,y,z).')
  if(source.kind==='box'?!source.size.every(x=>x>0):!(source.radius>0)||source.kind==='pour'&&!(source.volume>0))s.failHead('RANGE','Invalid size of liquid','Use positive sizes.')
  source.speed??=source.kind==='pour'?[0,-.6,0]:[0,0,0]
  // The opening and the time set how fast the liquid leaves. Then speed only gives the direction.
  if(source.kind==='pour'&&source.seconds){const far=Math.hypot(...source.speed)||1,quick=source.volume/source.seconds/(Math.PI*source.radius**2);source.speed=source.speed.map(x=>x/far*quick)
   if(!(quick<8))s.failHead('RANGE','The liquid would leave at '+Math.round(quick*10)/10+' m/s','Use a wider radius or more seconds.')}
 }
 let pool=null
 if(o.fill){if(!o.solids.length)s.failHead('LIQUID','fill needs a vessel','Add over with the parts of the vessel.');pool=filled(c,o.solids,{volume:o.fill})}
 const total=sizes.reduce((a,b)=>a+b,0)+(pool?.volume||0),spacing=Math.cbrt(total/o.points)
 const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity],reach=(p,r)=>{for(let k=0;k<3;k++){lo[k]=Math.min(lo[k],p[k]-r[k]);hi[k]=Math.max(hi[k],p[k]+r[k])}}
 for(const part of o.solids)reach([0,1,2].map(k=>(part.lo[k]+part.hi[k])/2),[0,1,2].map(k=>(part.hi[k]-part.lo[k])/2))
 for(const source of o.sources)reach(source.at,source.kind==='box'?source.size.map(x=>x/2):[source.radius,source.radius,source.radius])
 const size=Math.max(...hi.map((x,k)=>x-lo[k])),bounds={lo:lo.map((x,k)=>x-size*(k===1?.12:.5)),hi:hi.map(x=>x+size*.5)},colliders=[]
 if(o.solids.length){const a=[0,1,2].map(k=>Math.min(...o.solids.map(part=>part.lo[k]))-spacing*4),b=[0,1,2].map(k=>Math.max(...o.solids.map(part=>part.hi[k]))+spacing*4);colliders.push(solidField(o.solids.flatMap(part=>Array.from(c.contacts.shape(part.id).corners)),a,b,spacing))}
 const liquid=makeLiquid({spacing,colliders,floor:o.floor,thick:o.thick,bounds}),free=(x,y,z)=>colliders.every(({sample,out})=>!sample(x,y,z)||out[0]>spacing*.45)&&(o.floor===null||y>o.floor+spacing*.45)
 // Points start on a grid that is slightly disturbed, so that no straight rows remain.
 const grid=(from,to,inside,speed)=>{let k=0;for(let y=from[1]+spacing/2;y<to[1];y+=spacing)for(let z=from[2]+spacing/2;z<to[2];z+=spacing)for(let x=from[0]+spacing/2;x<to[0];x+=spacing){const j=()=>(Math.sin(++k*12.9898)*43758.5453%1)*spacing*.08,p=[x+j(),y+j(),z+j()];if(inside(...p)&&free(...p))liquid.add(...p,...speed)}}
 let given=pool?.volume||0
 if(pool){const box=pool.mesh.position,a=[Infinity,Infinity,Infinity],b=[-Infinity,-Infinity,-Infinity];for(let i=0;i<box.length;i++){a[i%3]=Math.min(a[i%3],box[i]);b[i%3]=Math.max(b[i%3],box[i])}
  grid(a,b,insideOf(pool.mesh),[0,0,0])}
 const pours=[]
 o.sources.forEach((source,i)=>{
  const {at}=source
  if(source.kind==='box'){grid(at.map((x,k)=>x-source.size[k]/2),at.map((x,k)=>x+source.size[k]/2),()=>true,source.speed);given+=sizes[i]}
  else if(source.kind==='ball'){const r=source.radius;grid(at.map(x=>x-r),at.map(x=>x+r),(x,y,z)=>Math.hypot(x-at[0],y-at[1],z-at[2])<r,source.speed);given+=sizes[i]}
  else{const quick=Math.hypot(...source.speed)||.6,rate=source.seconds?source.volume/source.seconds:Math.PI*source.radius**2*quick;// Points leave in discs, evenly spread, one behind the other.
   const area=Math.PI*source.radius**2,ring=Math.max(1,Math.round(area/spacing**2)),along=source.speed.map(x=>x/quick),side=Math.abs(along[1])<.9?[along[2],0,-along[0]]:[1,0,0],n=Math.hypot(...side),u=side.map(x=>x/n)
   pours.push({...source,rate,quick,ring,along,u,w:[along[1]*u[2]-along[2]*u[1],along[2]*u[0]-along[0]*u[2],along[0]*u[1]-along[1]*u[0]],left:source.volume,owed:0,turn:0})}
 })
 if(!liquid.count&&!pours.length)s.failHead('LIQUID','The liquid starts inside a solid','Move it to free space.')
 const unit=spacing**3,feed=dt=>{for(const pour of pours){
  if(pour.left<=0)continue
  const amount=Math.min(pour.left,pour.rate*dt);pour.left-=amount;pour.owed+=amount;given+=amount
  while(pour.owed>=unit*pour.ring){
   pour.owed-=unit*pour.ring;pour.turn+=1.1;const back=pour.owed/pour.rate*pour.quick
   for(let i=0;i<pour.ring;i++){const r=(pour.radius-spacing*.35)*Math.sqrt((i+.5)/pour.ring),a=pour.turn+i*2.399963;liquid.add(...pour.at.map((x,k)=>x+pour.u[k]*r*Math.cos(a)+pour.w[k]*r*Math.sin(a)+pour.along[k]*back),...pour.speed,Math.min(.04,spacing*2.2/pour.quick))}
  }
 }}
 // A resting pool settles before the clip begins.
 if(pool&&!o.sources.some(source=>source.kind!=='pour'))liquid.run(.25)
 const count=Math.max(4,Math.min(96,Math.round(o.clip.duration*frameRate))),step=o.clip.duration/count,shows=[],volumes=[]
 let first=null,worst=0,points=0
 for(let f=0;f<count;f++){
  if(f===0)for(let t=0;!liquid.count&&t<.5;t+=.004)liquid.run(.004,feed);else liquid.run(step,feed)
  points=liquid.count
  if(!liquid.count)s.failHead('LIQUID','All of the liquid has left the scene','Put a vessel or floor below it.')
  const held=given*(liquid.count/(liquid.count+liquid.lost)),skin=liquidSkin(liquid,{spacing,colliders,floor:o.floor,volume:Math.max(unit*3,held)}),name=f?id+'_'+f:id
  if(c.ids.has(name)&&f)s.failHead('DUPLICATE','Duplicate part '+name,'Change the name of the liquid.')
  if(held>total*.05)worst=Math.max(worst,Math.abs(skin.volume/held-1));volumes.push(skin.volume)
  const part=add(name,skin.mesh,f?{hidden:true,frame:f}:{});first??=part
  shows.push({part:name,from:f*step,to:f===count-1?o.clip.duration:(f+1)*step})
 }
 Object.assign(first,{frames:count,points,volumeMl:milli(volumes[0]),lastVolumeMl:milli(volumes.at(-1)),largestVolumeError:Math.round(worst*1e4)/1e4,...(liquid.lost?{lostMl:milli(given*liquid.lost/(liquid.count+liquid.lost))}:{})})
 const rig=makeRig(id,[{id:'flow',parent:null,point:[0,0,0],axis:[0,1,0],limits:[0,1],kind:'dial'}])
 c.rigs.set(id,rig);c.rootNames.add(o.clip.id)
 c.clips.set(o.clip.id,{id:o.clip.id,rig:id,duration:o.clip.duration,line:s.head.line,shows,tracks:[{joint:'flow',keys:[{time:0,value:0},{time:o.clip.duration,value:1}]}]})
}
// Whether a point lies in a closed mesh, by counting the walls above it.
function insideOf({position:p,index}){
 return (x,y,z)=>{
  let turns=0
  for(let i=0;i<index.length;i+=3){
   const [a,b,c]=[3*index[i],3*index[i+1],3*index[i+2]],ax=p[a]-x,az=p[a+2]-z,bx=p[b]-x,bz=p[b+2]-z,cx=p[c]-x,cz=p[c+2]-z
   if(Math.min(ax,bx,cx)>0||Math.max(ax,bx,cx)<0||Math.min(az,bz,cz)>0||Math.max(az,bz,cz)<0)continue
   const area=(bx-ax)*(cz-az)-(cx-ax)*(bz-az);if(!area)continue
   const u=(bx*cz-cx*bz)/area,v=(cx*az-ax*cz)/area,w=1-u-v;if(u<0||v<0||w<0)continue
   if(u*p[a+1]+v*p[b+1]+w*p[c+1]>y)turns+=area>0?1:-1
  }
  return turns!==0
 }
}
export const commands={liquid}
