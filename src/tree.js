// Trees and plants that grow: a trunk divides into branches, and leaves sit on the outer twigs.
import {dice} from './figure/hair.js'

const add=(a,b,k=1)=>[a[0]+k*b[0],a[1]+k*b[1],a[2]+k*b[2]],sub=(a,b)=>add(a,b,-1),dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],size=a=>Math.hypot(a[0],a[1],a[2]),unit=a=>{const n=size(a)||1;return [a[0]/n,a[1]/n,a[2]/n]}
// clear: share of the trunk without branches. spread: angle of the branches. rise: pull toward the light, below 0 the branches hang.
export const treeKinds={
 oak:{clear:.26,trunk:.035,branches:11,spread:62,rise:.16,crook:.34,reach:.52,depth:3,leaf:[.034,.022],leaves:85,bark:['#6a5746','#241b14'],color:'#4d6a2c'},
 birch:{clear:.3,trunk:.017,branches:16,spread:44,rise:.02,crook:.18,reach:.34,depth:3,leaf:[.026,.019],leaves:60,bark:['#dfdbd0','#3a3733'],color:'#7c9a42'},
 pine:{clear:.1,trunk:.019,branches:74,spread:94,rise:.09,crook:.06,reach:.27,depth:2,cone:true,leaf:[.04,.006],leaves:105,bark:['#6e4f3a','#2a1b12'],color:'#2f4a2a'},
 willow:{clear:.24,trunk:.036,branches:13,spread:52,rise:.14,crook:.24,reach:.5,depth:3,leaf:[.034,.007],leaves:120,bark:['#6f6250','#2c241b'],color:'#839a4e'},
 cypress:{clear:.03,trunk:.02,branches:60,spread:24,rise:.3,crook:.08,reach:.16,depth:2,leaf:[.024,.01],leaves:70,bark:['#6e5a48','#2b2019'],color:'#2c4426'},
 palm:{trunk:.022,fronds:19,bark:['#8a7358','#40311f'],color:'#4f7a34'},
 bush:{clear:0,trunk:.03,branches:16,spread:58,rise:.12,crook:.3,reach:.62,depth:2,leaf:[.062,.04],leaves:55,bark:['#5f4d3c','#241a12'],color:'#4a6a30'},
 bare:{clear:.24,trunk:.034,branches:12,spread:58,rise:.12,crook:.36,reach:.52,depth:4,leaf:[0,0],leaves:0,bark:['#6a5b4e','#2a221b'],color:'#4d6a2c'}
}
export function growTree(kind,{height,seed=1,leaves:share=1,leafSize=1,detail='standard'}){
 const o=treeKinds[kind],random=dice(seed*7919+3),wood={position:[],index:[],uv:[]},leaf={position:[],normal:[],uv:[],index:[]},rough={low:.45,standard:1,high:1.5}[detail],girth=o.trunk*height
 // One branch as a tapering bar. The bark runs along it.
 const limb=(line,r0,r1,around)=>{
  const first=wood.position.length/3,n=line.length;let up=null,run=0
  line.forEach((p,i)=>{
   const d=unit(sub(line[Math.min(n-1,i+1)],line[Math.max(0,i-1)]));up??=Math.abs(d[1])<.9?[0,1,0]:[1,0,0];up=unit(add(up,d,-dot(up,d)));const side=cross(up,d),r=r0+(r1-r0)*(i/(n-1))**.8;if(i)run+=size(sub(p,line[i-1]))
   for(let k=0;k<=around;k++){const a=k/around*2*Math.PI,flare=line===trunkLine&&i<3?1+[.55,.22,.07][i]*(1+.35*Math.sin(a*5+seed)):1;wood.position.push(...add(add(p,side,Math.cos(a)*r*flare),up,Math.sin(a)*r*flare));wood.uv.push(k/around*Math.max(1,Math.round(2*Math.PI*r0/(height*.05))),run/(height*.05))}
  })
  const wide=around+1;for(let i=0;i<n-1;i++)for(let k=0;k<around;k++){const a=first+i*wide+k,b=a+1,c=a+wide,d=c+1;wood.index.push(a,b,c,b,d,c)}
  for(let k=1;k<around-1;k++){const l=first+(n-1)*wide;wood.index.push(first,first+k+1,first+k,l,l+k,l+k+1)}
 }
 const blade=(p,d,face,long,wide,bend=.25)=>{
  // Two folded halves with a point.
  const side=unit(cross(d,face)),n=unit(cross(side,d)),first=leaf.position.length/3,cell=Math.floor(random()*8),at=(t,s,h)=>add(add(add(p,d,long*t),side,wide*s),n,h*wide-bend*long*t*t)
  for(const [t,s,h] of [[0,0,0],[.35,.5,.16],[.35,0,0],[.35,-.5,.16],[1,0,0]]){leaf.position.push(...at(t,s,h));leaf.normal.push(...unit(add(n,side,s*.5)));leaf.uv.push((cell+.5+s*.94)/8,t)}
  leaf.index.push(first,first+1,first+2,first,first+2,first+3,first+1,first+4,first+2,first+2,first+4,first+3)
 }
 const walk=(from,d,length,crook,rise,steps)=>{const line=[from];let p=from;for(let i=0;i<steps;i++){d=unit(add(add(d,[random()-.5,random()-.5,random()-.5],crook*1.3/Math.sqrt(steps)*1.6),[0,1,0],rise*2.2/steps));const q=add(p,d,length/steps);if(q[1]<height*.03&&from[1]>0){if(line.length>2)break;q[1]=Math.max(q[1],height*.012)}p=q;line.push(p)}return line}
 const around=(d,angle,turn)=>{const a=unit(cross(d,Math.abs(d[1])<.95?[0,1,0]:[1,0,0])),b=cross(d,a),s=Math.sin(angle*Math.PI/180);return unit(add(add(d.map(x=>x*Math.cos(angle*Math.PI/180)),a,Math.cos(turn)*s),b,Math.sin(turn)*s))}
 const dress=(line,count)=>{for(let i=0;i<count*share*rough;i++){const t=.15+.85*random(),x=t*(line.length-1),k=Math.min(line.length-2,Math.floor(x)),p=add(add(line[k],sub(line[k+1],line[k]),x-k),[random()-.5,random()-.5,random()-.5],o.cone?0:height*.035),d=unit(sub(line[k+1],line[k])),out=around(d,o.cone?42+25*random():35+50*random(),random()*6.283),s=(.7+.6*random())*leafSize/Math.sqrt(rough);blade(p,unit(add(out,[0,1,0],kind==='willow'?-.9:.1)),unit([random()-.5,1.1,random()-.5]),o.leaf[0]*Math.min(height,o.cone?height:7)*(height>7?.75:1)*s,o.leaf[1]*Math.min(height,7)*(height>7?.75:1)*s)}}
 let trunkLine
 const split=(line,length,radius,level)=>{
  const count=level===1?5:4
  for(let i=0;i<count;i++){
   const t=.25+.7*(i+random()*.7)/count,x=t*(line.length-1),k=Math.min(line.length-2,Math.floor(x)),from=add(line[k],sub(line[k+1],line[k]),x-k),d=unit(sub(line[k+1],line[k])),hang=kind==='willow'&&level===o.depth-1,own=length*(.62-.25*t)*(.8+.4*random())*(hang?2.6:1),r=Math.max(radius*(1-t*.6)*.55,height*.0006),next=walk(from,hang?unit([(random()-.5)*.5,-1,(random()-.5)*.5]):around(d,38+22*random(),random()*6.283),own,hang?.06:o.crook,hang?-.3:kind==='willow'?.1:o.rise*.7,level<o.depth-1?5:4)
   limb(next,r,r*.35,level<2?6:4);if(level<o.depth-1)split(next,own,r,level+1);else if(o.leaves)dress(next,o.leaves)
  }
 }
 if(kind==='palm'){
  trunkLine=walk([0,0,0],unit([.12*(random()-.5),1,.12*(random()-.5)]),height*.86,.1,.02,22);limb(trunkLine,girth,girth*.62,14)
  const top=trunkLine.at(-1);for(let i=0;i<Math.round(o.fronds*Math.sqrt(share));i++){
   const a=i*2.39996+random()*.3,level=i/o.fronds,d=unit([Math.sin(a),1.25-1.7*level,Math.cos(a)]),long=height*(.36+.06*random()),line=[top];let p=top,e=d;for(let k=0;k<14;k++){e=unit(add(e,[0,-1,0],.115+.05*level));p=add(p,e,long/14);line.push(p)}
   limb(line,girth*.11,girth*.02,5);const n=Math.round(46*rough);for(let k=3;k<n;k++)for(const s of [1,-1]){const x=k/n*13.9,j=Math.min(12,Math.floor(x)),q=add(line[j],sub(line[j+1],line[j]),x-j),f=unit(sub(line[j+1],line[j])),side=unit(cross(f,[0,1,0])).map(v=>v*s);blade(q,unit(add(add(side,f,.75),[0,-1,0],.35)),[0,1,0],long*.24*leafSize*Math.sin(Math.PI*Math.min(1,.12+k/n*.86))**.6,long*.018*leafSize,.32)}
  }
 }else{
  trunkLine=walk([0,-height*.004,0],[0,1,0],height*(kind==='bush'?.35:.94),o.crook*.35,.25,o.cone?16:12);limb(trunkLine,girth,girth*(o.cone?.12:.2),detail==='low'?8:16)
  const count=Math.round(o.branches*(detail==='low'?.6:1));for(let i=0;i<count;i++){
   const t=o.clear+(.97-o.clear)*(i+.3+.5*random())/count,x=t*(trunkLine.length-1),k=Math.min(trunkLine.length-2,Math.floor(x)),from=add(trunkLine[k],sub(trunkLine[k+1],trunkLine[k]),x-k),shape=o.cone?1-t*.93:kind==='cypress'?Math.sin(Math.PI*Math.min(1,.2+t*.8))*.9+.1:Math.sin(Math.PI*(.28+.6*(t-o.clear)/(1-o.clear)))**.8
   const length=height*o.reach*shape*(.82+.36*random()),r=girth*(1-t*.72)*(o.cone?.24:.5),line=walk(from,around([0,1,0],o.spread*(1-.35*t)+10*(random()-.5),i*2.39996+random()*.4),length,o.crook,o.rise,8);limb(line,r,r*.22,o.cone?5:8);if(o.cone){dress(line,o.leaves)};split(line,length,r,1)
  }
 }
 return {wood,leaf,kind:o}
}

// Flowers: a stem, a few leaves, and petals that are curved sheets around a heart.
export const flowerKinds={
 rose:{petals:[[3,.1,86,.9,1.25],[5,.17,74,.8,1.3],[5,.25,58,.62,1.3],[6,.33,40,.45,1.3],[7,.42,22,.2,1.25]],long:.105,wide:.115,cup:.75,color:'#b01c2e',heart:null,leaf:[.17,.085],leaves:5,thorns:true},
 tulip:{petals:[[3,.32,80,.55,1],[3,.36,76,.5,1]],long:.16,wide:.105,cup:.85,color:'#e0531f',heart:'#2a2418',leaf:[.5,.075],leaves:3,low:true},
 daisy:{petals:[[21,.42,4,-.06,1],[21,.4,12,-.08,1]],long:.1,wide:.026,cup:.12,color:'#f6f4ec',heart:'#e8b21c',size:.042,leaf:[.14,.035],leaves:5},
 sunflower:{petals:[[24,.5,8,.05,1],[24,.48,22,.1,1],[20,.46,34,.2,1]],long:.12,wide:.034,cup:.2,color:'#f0b21a',heart:'#3a2412',size:.09,leaf:[.24,.17],leaves:7},
 lily:{petals:[[3,.1,38,-.75,1],[3,.12,46,-.7,1]],long:.2,wide:.062,cup:.45,color:'#f4e9ee',heart:null,threads:'#a8551c',leaf:[.2,.03],leaves:9},
 poppy:{petals:[[2,.2,42,.35,1.2],[2,.24,34,.3,1.2]],long:.13,wide:.17,cup:.55,color:'#cf2a1c',heart:'#1c1a1f',size:.026,threads:'#1c1a1f',leaf:[.16,.05],leaves:3}
}
export function growFlower(kind,{height,seed=1,open=1,nod=null}){
 const o=flowerKinds[kind],random=dice(seed*911+5),H=height,stem=[],make=()=>({position:[],normal:[],uv:[],index:[]}),petals=make(),green=make(),heart=make(),threads=make();let p=[0,0,0],d=[0,1,0];const lean=[(random()-.5)*.35,0,(random()-.5)*.35]
 for(let i=0;i<=18;i++){stem.push(p);d=unit(add(d,lean,.06));p=add(p,d,H*.92/18)}
 const top=stem.at(-1),bar=(line,r0,r1,out,around=8)=>{const first=out.position.length/3;let up=null;line.forEach((q,i)=>{const e=unit(sub(line[Math.min(line.length-1,i+1)],line[Math.max(0,i-1)]));up??=Math.abs(e[1])<.9?[0,1,0]:[1,0,0];up=unit(add(up,e,-dot(up,e)));const side=cross(up,e),r=r0+(r1-r0)*i/(line.length-1);for(let k=0;k<around;k++){const a=k/around*2*Math.PI,n=add(side.map(x=>x*Math.cos(a)),up,Math.sin(a));out.position.push(...add(q,n,r));out.normal.push(...n);out.uv.push(.06,i*.05)}});for(let i=0;i<line.length-1;i++)for(let k=0;k<around;k++){const a=first+i*around+k,b=first+i*around+(k+1)%around;out.index.push(a,b,a+around,b,b+around,a+around)}for(let k=1;k<around-1;k++){const l=first+(line.length-1)*around;out.index.push(first,first+k+1,first+k,l,l+k,l+k+1)}}
 bar(stem,H*.0085,H*.0065,green)
 // A sheet from its root outward. `rise` is the angle at the root, `curl` bends it back, `cup` hollows it.
 const sheet=(out,root,a,rise,long,wide,curl,cup,point,cell,wave=0)=>{
  const rows=9,cols=6,first=out.position.length/3,grid=[],out2=[Math.sin(a),0,Math.cos(a)],side=[Math.cos(a),0,-Math.sin(a)];let q=root,angle=rise*Math.PI/180;const spine=[q];for(let i=1;i<=rows;i++){angle-=(curl<0?curl*-1.5:-curl*1.1)/rows*1.2*(i/rows)*2;q=add(q,add(out2.map(x=>x*Math.cos(angle)),[0,1,0],Math.sin(angle)),long/rows);spine.push(q)}
  for(let i=0;i<=rows;i++){const t=i/rows,e=unit(sub(spine[Math.min(rows,i+1)],spine[Math.max(0,i-1)])),n=unit(cross(e,side)),w=wide/2*Math.sin(Math.PI*Math.min(1,.12+t*.88)**(point>1?1.5:1))**.62+(i===rows?wide*.02:0);for(let j=0;j<=cols;j++){const v=j/cols*2-1;grid.push(add(add(spine[i],side,v*w*(1-.12*cup*v*v)),n,(-cup*w*.75*v*v)+wave*Math.sin(v*5+t*6+a*3)*w*.16*t))}}
  const at=(i,j)=>grid[Math.max(0,Math.min(rows,i))*(cols+1)+Math.max(0,Math.min(cols,j))];for(let i=0;i<=rows;i++)for(let j=0;j<=cols;j++){out.position.push(...at(i,j));out.normal.push(...unit(cross(sub(at(i+1,j),at(i-1,j)),sub(at(i,j+1),at(i,j-1)))));out.uv.push((cell+.04+.92*j/cols)/8,i/rows)}
  for(let i=0;i<rows;i++)for(let j=0;j<cols;j++){const s=first+i*(cols+1)+j;out.index.push(s,s+cols+1,s+1,s+1,s+cols+1,s+cols+2)}
 }
 o.petals.forEach(([count,from,rise,curl,wide],ring)=>{for(let i=0;i<count;i++){const a=(i+ring*.5+.12*(random()-.5))/count*2*Math.PI,r=(o.size?o.size*.86:.012+.02*ring/o.petals.length)*H,angle=88-(88-rise)*open;sheet(petals,add(top,[Math.sin(a)*r,(o.size?.004:.012-ring*.0025)*H,Math.cos(a)*r]),a,angle+6*(random()-.5),o.long*H*(.72+.28*(ring+1)/o.petals.length)*(.94+.12*random()),o.wide*H*wide*(.7+.3*(ring+1)/o.petals.length),curl*open,o.cup,1,Math.floor(random()*8),kind==='rose'||kind==='poppy'?1:.3)}void from})
 if(o.heart){const r=(o.size||.014)*H;for(let j=0;j<=8;j++)for(let i=0;i<=20;i++){const a=j/8*Math.PI/2,b=i/20*2*Math.PI,n=[Math.sin(a)*Math.sin(b),Math.cos(a),Math.sin(a)*Math.cos(b)];heart.position.push(top[0]+n[0]*r,top[1]+n[1]*r*(kind==='daisy'?.55:kind==='sunflower'?.3:1.1),top[2]+n[2]*r);heart.normal.push(...n);heart.uv.push(n[0]*2,n[2]*2)}for(let j=0;j<8;j++)for(let i=0;i<20;i++){const a=j*21+i,b=a+21;if(j)heart.index.push(a,b,a+1);heart.index.push(a+1,b,b+1)}}
 if(o.threads)for(let i=0;i<(kind==='poppy'?34:7);i++){const a=i*2.39996,l=H*(kind==='poppy'?.042:.12)*(.85+.3*random()),t=[Math.sin(a),0,Math.cos(a)],line=[0,1,2,3,4].map(j=>add(add(top,t,l*(.12+.42*(j/4)**1.5)),[0,1,0],l*j/4));bar(line,H*.0022,H*.0018,threads,5);bar([add(line[4],t,-H*.006),add(line[4],t,H*.006)],H*.0042,H*.0036,threads,6)}
 for(let i=0;i<o.leaves;i++){const t=o.low?.03+.05*i:.16+.62*(i+.4*random())/o.leaves,x=t*18,k=Math.min(17,Math.floor(x)),root=add(stem[k],sub(stem[k+1],stem[k]),x-k),a=i*2.39996+random()*.5;sheet(green,root,a,o.low?80:48,o.leaf[0]*H*(.8+.4*random()),o.leaf[1]*H,o.low?-.35:-.55,.35,2,1+Math.floor(random()*7),.4)}
 if(o.thorns)for(let i=0;i<9;i++){const k=2+Math.floor(random()*13),a=random()*6.28,q=stem[k];bar([q,add(q,[Math.sin(a)*H*.02,-H*.004,Math.cos(a)*H*.02])],H*.005,H*.0004,green,5)}
 // The head turns toward the front.
 const turn=(nod??({daisy:38,sunflower:64,lily:48,poppy:16,rose:14})[kind]??0)*Math.PI/180;if(turn){const c=Math.cos(turn),q=Math.sin(turn),spin=([x,y,z])=>[x,c*y-q*z,q*y+c*z];for(const out of [petals,heart,threads])for(let i=0;i<out.position.length;i+=3){const a=add(top,spin(sub(out.position.slice(i,i+3),top))),b=spin(out.normal.slice(i,i+3));for(let k=0;k<3;k++){out.position[i+k]=a[k];out.normal[i+k]=b[k]}}}
 return {petals,green,heart,threads,kind:o}
}
