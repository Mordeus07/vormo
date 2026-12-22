import {Quaternion,Vector3} from 'three'
import {makeStage} from '../pose.js'
import {makeSheet} from '../cloth.js'
import {prepareShape} from './field.js'

// Long hair and skirts hang from chains of joints. While a clip plays, the chains swing like ropes, held off the body.
const invertPoint=(m,x,y,z)=>{const a=x-m[3],b=y-m[7],c=z-m[11];return [m[0]*a+m[4]*b+m[8]*c,m[1]*a+m[5]*b+m[9]*c,m[2]*a+m[6]*b+m[10]*c]}
const place=(m,p)=>[m[0]*p[0]+m[1]*p[1]+m[2]*p[2]+m[3],m[4]*p[0]+m[5]*p[1]+m[6]*p[2]+m[7],m[8]*p[0]+m[9]*p[1]+m[10]*p[2]+m[11]]
const quaternionOf=m=>{const t=m[0]+m[5]+m[10],q=new Quaternion();if(t>0){const s=.5/Math.sqrt(t+1);q.set((m[9]-m[6])*s,(m[2]-m[8])*s,(m[4]-m[1])*s,.25/s)}else if(m[0]>m[5]&&m[0]>m[10]){const s=2*Math.sqrt(1+m[0]-m[5]-m[10]);q.set(.25*s,(m[1]+m[4])/s,(m[2]+m[8])/s,(m[9]-m[6])/s)}else if(m[5]>m[10]){const s=2*Math.sqrt(1+m[5]-m[0]-m[10]);q.set((m[1]+m[4])/s,.25*s,(m[6]+m[9])/s,(m[2]-m[8])/s)}else{const s=2*Math.sqrt(1+m[10]-m[0]-m[5]);q.set((m[2]+m[8])/s,(m[6]+m[9])/s,.25*s,(m[4]-m[1])/s)}return q}
// The body as rounded shapes that move with their joints. `room` widens them a little.
export function makeBodies(shapes,{toLocal,scale}){
 const list=shapes.map(shape=>({bone:shape.bone,...prepareShape(shape)}))
 return (matrices,x,y,z,room)=>{
  let best=Infinity,owner=null
  for(const shape of list){
   const m=matrices.get(shape.bone);if(!m)continue
   const p=toLocal(invertPoint(m,x,y,z)),[cx,cy,cz]=shape.center,low=Math.hypot(p[0]-cx,p[1]-cy,p[2]-cz)-shape.reach
   if(low*scale>best)continue
   const d=shape.at(p[0],p[1],p[2])*scale
   if(d<best){best=d;owner=shape;owner.local=p}
  }
  if(best>=room||!owner)return null
  const e=.05,[a,b,c]=owner.local,g=[owner.at(a+e,b,c)-owner.at(a-e,b,c),owner.at(a,b+e,c)-owner.at(a,b-e,c),owner.at(a,b,c+e)-owner.at(a,b,c-e)],n=Math.hypot(...g)||1,m=matrices.get(owner.bone)
  return {distance:best,normal:[(m[0]*g[0]+m[1]*g[1]+m[2]*g[2])/n,(m[4]*g[0]+m[5]*g[1]+m[6]*g[2])/n,(m[8]*g[0]+m[9]*g[1]+m[10]*g[2])/n]}
 }
}
const blendPose=(a,b,t)=>t>=1?b:new Map([...b].map(([id,m])=>[id,m.map((q,k)=>a.get(id)[k]+(q-a.get(id)[k])*t)]))
// Follow a sheet or ropes through the clip. `each` receives, for every frame, where the points of the chains are.
function followSkirt({points,stage,clip,frames,parent,bodies,room},each){
 // The sheet has one more column and row between the joints, so that legs do not slip through.
 const columns=points.length,rows=points[0].length,nx=columns*2,nz=(rows-1)*2,rest=[],at=(c,r)=>{const a=points[Math.floor(c/2)%columns],b=points[Math.ceil(c/2)%columns],i=Math.floor(r/2),j=Math.ceil(r/2);return [0,1,2].map(k=>(a[i][k]+a[j][k]+b[i][k]+b[j][k])/4)}
 for(let r=0;r<=nz;r++)for(let c=0;c<=nx;c++)rest.push(...at(c%nx,r))
 const first=stage.pose(0),base0=new Map([...first]).get(parent),out=new Float64Array(4)
 let now=null,origin=[0,0,0]
 // The sheet is followed in a frame that travels with the hips, so the air moves with the body.
 const body={out,sample(x,y,z){const hit=bodies(now,x+origin[0],y+origin[1],z+origin[2],room*1.6);if(!hit)return false
  out[0]=hit.distance;out[1]=hit.normal[0];out[2]=hit.normal[1];out[3]=hit.normal[2];return true}}
 const shift=m=>{const p=place(m,[0,points[0][0][1],0]);return [p[0],0,p[2]]}
 origin=shift(base0);const begin=[];for(let i=0;i<rest.length;i+=3){const p=place(base0,rest.slice(i,i+3));begin.push(p[0]-origin[0],p[1],p[2]-origin[2])}
 const sheet=makeSheet({rest,nx,nz,pinned:new Set(Array.from({length:nx+1},(_,i)=>i)),margin:room,colliders:[body],stiff:.35,ring:true,friction:.25});sheet.x.set(begin)
 let before=new Map([...first]);const sub=9,dt=clip.duration/frames/sub
 for(let f=-45;f<=frames;f++){
  const pose=new Map([...stage.pose(clip.duration*Math.max(0,f)/frames)])
  for(let s=1;s<=sub;s++){
   now=blendPose(before,pose,s/sub);const base=now.get(parent);origin=shift(base)
   for(let i=0;i<=nx;i++){const p=place(base,rest.slice(3*i,3*i+3));sheet.x[3*i]=p[0]-origin[0];sheet.x[3*i+1]=p[1];sheet.x[3*i+2]=p[2]-origin[2]}
   sheet.step(dt,{damping:f<0?8:1.6,rub:.16,rounds:2})
  }
  before=pose;if(f<0)continue
  each(f,pose,points.map((_,c)=>points[0].map((_,r)=>{const o=3*(r*2*(nx+1)+c*2);return [sheet.x[o]+origin[0],sheet.x[o+1],sheet.x[o+2]+origin[2]]})))
 }
}
function followRopes({points,stage,clip,frames,parent,bodies,room},each){
 const x=points.map(list=>list.map(p=>p.slice())),v=points.map(list=>list.map(()=>[0,0,0])),length=points.map(list=>list.slice(1).map((p,i)=>Math.hypot(...p.map((q,k)=>q-list[i][k])))),sub=8,dt=clip.duration/frames/sub
 let before=new Map([...stage.pose(0)])
 x.forEach((list,c)=>list.forEach((p,i)=>{x[c][i]=place(before.get(parent),points[c][i])}))
 for(let f=-45;f<=frames;f++){
  const pose=new Map([...stage.pose(clip.duration*Math.max(0,f)/frames)]),move=[3,7,11].map(k=>(pose.get(parent)[k]-before.get(parent)[k])/(clip.duration/frames))
  for(let s=1;s<=sub;s++){
   const now=blendPose(before,pose,s/sub),base=now.get(parent)
   points.forEach((list,c)=>{
    x[c][0]=place(base,list[0])
    for(let i=1;i<list.length;i++){
     const p=x[c][i],w=v[c][i],home=place(base,list[i]),from=p.slice()
     for(let k=0;k<3;k++){w[k]+=((k===1?-9.81:0)+(home[k]-p[k])*34-(w[k]-move[k]*.85)*(f<0?7:3.4))*dt;p[k]+=w[k]*dt}
     const a=x[c][i-1],d=p.map((q,k)=>q-a[k]),l=Math.hypot(...d)||1e-9;for(let k=0;k<3;k++){p[k]=a[k]+d[k]/l*length[c][i-1];w[k]=(p[k]-from[k])/dt}
     for(const t of [1,.5]){const at=p.map((q,k)=>a[k]+(q-a[k])*t),hit=bodies(now,...at,room);if(hit){const into=Math.min(0,w[0]*hit.normal[0]+w[1]*hit.normal[1]+w[2]*hit.normal[2]);for(let k=0;k<3;k++){p[k]+=hit.normal[k]*(room-hit.distance);w[k]-=into*hit.normal[k]}}}
    }
   })
  }
  before=pose;if(f>=0)each(f,pose,x)
 }
}
export function swayClip(rig,clip,sets){
 const frames=Math.max(2,Math.round(clip.duration*60)),stage=makeStage(rig,clip),order=new Map(rig.joints.map(joint=>[joint.id,joint])),added=[]
 for(const {chains,bodies,room,ring,skin} of sets){
  const spot=new Map();chains.forEach((ids,c)=>ids.forEach((id,i)=>spot.set(id,[c,i])))
  const spin=(q,p)=>{const v=new Vector3(...p).applyQuaternion(q);return [v.x,v.y,v.z]}
  // Where each joint of the chains stands when its bone points along the cloth.
  const turned=(pose,x)=>{const placed=new Map();chains.forEach((ids,c)=>{let above=quaternionOf(pose.get(parentOf));ids.forEach((id,i)=>{const rest=new Vector3(...points0[c][i+1]).sub(new Vector3(...points0[c][i])).normalize(),now=new Vector3(...x[c][i+1]).sub(new Vector3(...x[c][i])).normalize().applyQuaternion(above.clone().invert());above=above.multiply(new Quaternion().setFromUnitVectors(rest,now));placed.set(id,above.clone())})});return placed}
  const points0=chains.map(ids=>[...ids.map(id=>order.get(id).point),order.get(ids.at(-1)).tip]),parentOf=order.get(chains[0][0]).parent
  // The visible surface lies between the chains. Where it still enters the body, the nearest chains are moved out.
  const clearOut=(pose,x)=>{
   if(!skin)return
   const given=x.map(list=>list.map(p=>p.slice()))
   for(let round=0;round<5;round++){
    const placed=turned(pose,x),anchors=new Map();let worst=0
    chains.forEach((ids,c)=>{let at=place(pose.get(parentOf),points0[c][0]);ids.forEach((id,i)=>{anchors.set(id,at);at=spin(placed.get(id),points0[c][i+1].map((q,k)=>q-points0[c][i][k])).map((q,k)=>q+at[k])})})
    const moves=chains.map(ids=>[...ids,0].map(()=>[0,0,0,0]))
    skin.points.forEach((p,n)=>{
     // The waistband is sewn to the body and does not move.
     if(ring&&p[1]>points0[0][0][1]-.07)return
     const q=[0,0,0];for(let k=0;k<4;k++){const w=skin.weights[n][k];if(!w)continue;const id=rig.joints[skin.indices[n][k]].id,own=spot.get(id),r=own?spin(placed.get(id),p.map((v,a)=>v-points0[own[0]][own[1]][a])).map((v,a)=>v+anchors.get(id)[a]):place(pose.get(id),p);for(let a=0;a<3;a++)q[a]+=w*r[a]}
     const hit=bodies(pose,...q,ring?.012:.001);if(!hit)return
     const depth=Math.min(.02,(ring?.012:.001)-hit.distance);worst=Math.max(worst,depth)
     for(let k=0;k<4;k++){const w=skin.weights[n][k],own=w&&spot.get(rig.joints[skin.indices[n][k]].id);if(!own)continue;for(const [row,share] of [[own[1]+1,1],[own[1],.6]]){if(!row)continue;const m=moves[own[0]][row],s=w*share;if(depth*s>m[3]){m[3]=depth*s;for(let a=0;a<3;a++)m[a]=hit.normal[a]*depth*Math.min(1.4,.5+s)}}}
    })
    if(worst<=.0005)break
    moves.forEach((list,c)=>list.forEach((m,i)=>{if(!i||!m[3])return;const off=x[c][i].map((q,a)=>q+m[a]-given[c][i][a]),far=Math.hypot(...off),most=.018+.012*i,cut=far>most?most/far:1;x[c][i]=given[c][i].map((q,a)=>q+off[a]*cut)}))
   }
  }
  const points=chains.map(ids=>[...ids.map(id=>order.get(id).point),order.get(ids.at(-1)).tip]),parent=order.get(chains[0][0]).parent,keys=new Map(chains.flat().map(id=>[id,[]]))
  ;(ring?followSkirt:followRopes)({points,stage,clip,frames,parent,bodies,room},(f,pose,raw)=>{
   const x=raw.map(list=>list.map(p=>p.slice()));clearOut(pose,x)
   // Turn every joint so that its bone points along the cloth.
   chains.forEach((ids,c)=>{
    let above=quaternionOf(pose.get(parent))
    ids.forEach((id,i)=>{
     const rest=new Vector3(...points[c][i+1]).sub(new Vector3(...points[c][i])).normalize(),now=new Vector3(...x[c][i+1]).sub(new Vector3(...x[c][i])).normalize().applyQuaternion(above.clone().invert()),own=new Quaternion().setFromUnitVectors(rest,now)
     const list=keys.get(id),value=own.toArray();if(list.length&&value.reduce((sum,q,k)=>sum+q*list.at(-1).turn[k],0)<0)for(let k=0;k<4;k++)value[k]*=-1
     list.push({time:clip.duration*f/frames,turn:value});above=above.multiply(own)
    })
   })
  })
  for(const [joint,list] of keys)added.push({joint,keys:list.filter((_,i)=>i%2===0||i===list.length-1)})
 }
 return {...clip,tracks:[...clip.tracks.filter(track=>!added.some(other=>other.joint===track.joint)),...added]}
}
