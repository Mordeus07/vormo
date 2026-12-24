// Places in which a model stands for its picture: a table, a garage, a street. They belong to the picture only.
// Checks, GLB, STEP and the measured bounds see the model alone.
import {finishes} from './looks.js'
import {dice} from './figure/hair.js'
import {growTree} from './tree.js'
import {patterns} from './maps.js'

const lamp=(color,power,from,size)=>({color,power,from,size})
export const settings={
 table:{about:'a wooden table before a quiet wall with light from a window',color:'#a38462',camera:[24,14],lens:85,aperture:5.6,ambient:.3,lights:{key:lamp('#ffeacc',3.6,[-4,3,2.4],.6),fill:lamp('#cfe0ff',.7,[4,2,3],.9),rim:lamp('#fff2e0',1.6,[3,5,.6],.4)}},
 kitchen:{about:'a worktop before a tiled wall',color:'#e9e4da',camera:[20,12],lens:70,aperture:5.6,ambient:.42,lights:{key:lamp('#fff1dc',3.4,[-3,4,3],.6),fill:lamp('#dbe8ff',1.1,[4,2,3],.9),rim:lamp('#ffffff',1.5,[2,6,1],.4)}},
 room:{about:'a room with a wooden floor, a plain wall and daylight from the side, for furniture and people',color:'#cfc6b6',camera:[30,9],lens:50,aperture:8,ambient:.42,lights:{key:lamp('#fff0d8',3.6,[-4,3,2.6],.55),fill:lamp('#d5e2ff',.8,[4,2,3],.9),rim:lamp('#ffffff',1,[2,5,1],.4)}},
 garage:{about:'a dark hall with a polished floor and long lamps, for vehicles, robots and machines',color:'#34383e',camera:[34,8],lens:60,aperture:11,ambient:.26,lights:{key:lamp('#f2f6ff',2.8,[-3,4,3],.5),fill:lamp('#a9c4ff',.45,[4,1.5,3],.8),rim:lamp('#ffe2c4',.9,[4,5,1],.4)}},
 street:{about:'wet asphalt before a brick front with lit windows in the evening',color:'#7a4a3a',camera:[30,7],lens:50,aperture:5.6,ambient:.17,lights:{key:lamp('#ffd2a0',2.4,[-4,3,3],.4),fill:lamp('#9db8ff',.9,[3,3,3],.9),rim:lamp('#a8c0ff',1.6,[5,5,1],.4)}},
 outdoor:{about:'paving under the sun and a clear sky',color:'#8d8983',camera:[32,10],lens:50,aperture:8,ambient:.6,sky:{sun:[38,34],haze:2.6,clouds:.35},lights:{key:lamp('#fff0d6',4.6,[-3,4,3],.1),fill:lamp('#cfe2ff',1.3,[3,4,2],.9),rim:lamp('#ffffff',1.2,[3,5,1],.4)}},
 sea:{about:'open water with small waves under a sky with clouds, for boats and what floats. The water stands at height 0',color:'#0f3a4a',camera:[38,7],lens:45,aperture:11,ambient:.6,sky:{sun:[52,30],haze:2.4,clouds:.42},lights:{}},
 forest:{about:'grass between trees in the sun, for tents, animals, vehicles and people',color:'#5d7a38',camera:[28,7],lens:50,aperture:5.6,ambient:.6,sky:{sun:[48,42],haze:2.6,clouds:.25},lights:{}},
 desert:{about:'sand with dunes in low sun',color:'#cfb68e',camera:[34,8],lens:50,aperture:9,ambient:.6,sky:{sun:[58,24],haze:3.2,clouds:.12},lights:{}},
 snow:{about:'fresh snow before dark pines under a pale sky',color:'#eef2f7',camera:[30,8],lens:55,aperture:8,ambient:.6,sky:{sun:[50,22],haze:4.5,clouds:.5},lights:{}},
 moon:{about:'gray dust with craters, a black sky with stars and hard light, for spacecraft and astronauts',color:'#77746f',camera:[28,7],lens:50,aperture:11,ambient:.035,lights:{key:lamp('#fffaf0',7,[-4,2.6,2.6],.012),fill:lamp('#8fa6d0',.12,[4,1,3],.9),rim:lamp('#ffffff',0,[3,3,-3],.1)}},
 orbit:{about:'high above the Earth, whose curved horizon, clouds and seas fill the view below, with stars and hard sunlight, for satellites, stations and spacecraft in flight',color:'#000004',camera:[34,13],lens:42,aperture:16,ambient:.03,lights:{key:lamp('#fffaf2',7,[-3.4,2.6,2.6],.012),fill:lamp('#8fb4e8',0,[1,-3,1],.9),rim:lamp('#ffffff',0,[3,3,-3],.1)}},
 showroom:{about:'a bright white hall whose floor runs up into the wall, for products, cars and furniture',color:'#e4e5e7',camera:[32,9],lens:60,aperture:11,ambient:.75,lights:{key:lamp('#ffffff',3.2,[-3,4,3],.75),fill:lamp('#f2f6ff',1.4,[4,2.4,3],.95),rim:lamp('#ffffff',1.6,[2,5,-1],.6)}},
 workshop:{about:'an old workbench before a wall of boards under a warm lamp, for tools and machine parts',color:'#6b4c30',camera:[26,16],lens:75,aperture:5.6,ambient:.2,lights:{key:lamp('#ffd9a6',4.2,[-2.4,4,2.4],.35),fill:lamp('#a9c0e6',.7,[4,2,3],.8),rim:lamp('#ffe8cc',1.6,[3,3.4,-1],.35)}},
 portrait:{about:'a quiet room far behind the focus and soft window light, for people and busts. A color, as in setting portrait #6d6257, gives a plain wall',color:'#6d6257',camera:[16,3],lens:90,aperture:2.6,ambient:.2,lights:{key:lamp('#ffe6c8',4.4,[-3,1.8,2.6],.7),fill:lamp('#b8cdf2',.5,[4,1,3],.9),rim:lamp('#ffd9b0',1.8,[3.4,3,.4],.35)}},
 dark:{about:'black, with light from the edges',color:'#0d0e11',camera:[28,10],lens:85,aperture:8,ambient:.1,lights:{key:lamp('#ffffff',2.2,[-3,4,2.4],.5),fill:lamp('#9fb8ff',.35,[4,1,3],.8),rim:lamp('#dfe9ff',5,[3,3,-3],.35)}}
}
const shade=(hex,k)=>'#'+[1,3,5].map(i=>Math.max(0,Math.min(255,Math.round(parseInt(hex.slice(i,i+2),16)*k))).toString(16).padStart(2,'0')).join('')
// Leaves as single small faces around the hull of soft clouds.
function foliage(clouds,size,own,roll){
 const mesh={position:[],normal:[],uv:[],index:[]}
 for(const {at,r,leaves} of clouds)for(let i=0;i<leaves/3;i++){
  const h=roll()*2-1,a=roll()*2*Math.PI,w=Math.sqrt(1-h*h),d=[w*Math.cos(a),h,w*Math.sin(a)],far=.72+.34*roll(),p=at.map((c,k)=>c+d[k]*r[k]*far)
  const b=roll()*2*Math.PI,t=[Math.cos(b),(roll()-.6)*1.2,Math.sin(b)],l=Math.hypot(...t),u=t.map(q=>q/l*size),c=roll()*2*Math.PI,v=[Math.sin(b)*Math.cos(c),Math.sin(c),-Math.cos(b)*Math.cos(c)].map(q=>q*size*.32),first=mesh.position.length/3
  for(const [f,g] of [[-1,0],[0,-1],[1,0],[0,1]]){mesh.position.push(...p.map((q,k)=>q+u[k]*f+v[k]*g));mesh.normal.push(...d);mesh.uv.push(.5+f/2,.5+g/2)}
  mesh.index.push(first,first+1,first+2,first,first+2,first+3)
 }
 return mesh
}
// Blades of grass around the model in three tones. `spot` picks a place, `ground` gives its height and `short` how far it is cut.
function lawn(list,name,count,tall,color,roll,spot,ground,short=()=>1){
 const tones=[.72,1,1.32].map(()=>({position:[],normal:[],uv:[],index:[]}))
 for(let i=0;i<count;i++){
  const [x,z]=spot(),k=short(x,z);if(k<=0)continue;const mesh=tones[Math.floor(roll()*2.999)],h=tall*k*(.45+.8*roll()),a=roll()*2*Math.PI,w=tall*.045*(.7+.6*roll()),lean=.18+.55*roll(),c=Math.cos(a),s=Math.sin(a),b=roll()*2*Math.PI,lx=Math.cos(b)*lean*h,lz=Math.sin(b)*lean*h,y=ground(x,z)-h*.05,first=mesh.position.length/3
  for(const [t,side] of [[0,-1],[0,1],[.55,-.8],[.55,.8],[1,0]]){mesh.position.push(x+c*w*side+lx*t*t,y+h*(t-.18*lean*t*t),z+s*w*side+lz*t*t);const n=[lx/h*.4-s*.35,1,lz/h*.4+c*.35],l=Math.hypot(...n);mesh.normal.push(n[0]/l,n[1]/l,n[2]/l);mesh.uv.push(side,t)}
  mesh.index.push(first,first+1,first+3,first,first+3,first+2,first+2,first+3,first+4)
 }
 tones.forEach((mesh,k)=>{if(mesh.index.length)list.push({name:name+k,mesh,color:shade(color,[.72,1,1.32][k]),rough:.75,double:true})})
}
// Ground with bumps: a square of `size` with `cells` squares along each side, whose height comes from a function.
function heights([cx,cy,cz],size,cells,height,tile){
 const mesh={position:[],normal:[],uv:[],index:[]},step=size/cells,h=[],at=(i,j)=>h[Math.max(0,Math.min(cells,j))*(cells+1)+Math.max(0,Math.min(cells,i))]
 for(let j=0;j<=cells;j++)for(let i=0;i<=cells;i++)h.push(height((i/cells-.5)*size,(j/cells-.5)*size))
 for(let j=0;j<=cells;j++)for(let i=0;i<=cells;i++){const x=(i/cells-.5)*size,z=(j/cells-.5)*size,a=(at(i-1,j)-at(i+1,j))/(2*step),b=(at(i,j-1)-at(i,j+1))/(2*step),l=Math.hypot(a,1,b);mesh.position.push(cx+x,cy+at(i,j),cz+z);mesh.normal.push(a/l,1/l,b/l);mesh.uv.push(x/tile,-z/tile)}
 for(let j=0;j<cells;j++)for(let i=0;i<cells;i++){const a=j*(cells+1)+i,b=a+1,c=a+cells+1,d=c+1;mesh.index.push(a,c,b,b,c,d)}
 return mesh
}
const lattice=(i,j,k)=>{let h=Math.imul(i+911,374761393)^Math.imul(j+577,668265263)^Math.imul(k+3,1440662683);h=Math.imul(h^h>>>13,1274126177);return ((h^h>>>16)>>>0)/4294967296},wave=(x,y,k=0)=>{const i=Math.floor(x),j=Math.floor(y),f=t=>t*t*(3-2*t),u=f(x-i),v=f(y-j),m=(a,b,t)=>a+(b-a)*t;return m(m(lattice(i,j,k),lattice(i+1,j,k),u),m(lattice(i,j+1,k),lattice(i+1,j+1,k),u),v)},layers=(x,y,n,k=0)=>{let sum=0,s=.5,all=0;for(let o=0;o<n;o++){sum+=wave(x*2**o,y*2**o,k+o)*s;all+=s;s*=.5}return sum/all}
// A garden as it looks far behind the focus of a lens: pale sky above, soft bushes and lawn below, in small glowing fields.
// Every field takes one of the tones by chance, so that neighbouring tones run into each other.
function vista(list,[cx,cy,z],w,h,power,seed=3){
 const nx=190,ny=247,roll=dice(seed),steps=8,keys=[['#26351b',.12],['#3a4f27',.2],['#54703a',.3],['#789556',.42],['#9fb67c',.56],['#c0cda6',.74],['#d6ddd0',.95],['#dfe7ec',1.12],['#d2e1ef',1.25]],channel=(hex,k)=>parseInt(hex.slice(1+2*k,3+2*k),16)
 const ramp=[];for(let n=0;n<=(keys.length-1)*steps;n++){const a=Math.min(keys.length-2,Math.floor(n/steps)),t=n/steps-a;ramp.push(['#'+[0,1,2].map(k=>Math.round(channel(keys[a][0],k)*(1-t)+channel(keys[a+1][0],k)*t).toString(16).padStart(2,'0')).join(''),keys[a][1]*(1-t)+keys[a+1][1]*t])}
 const tones=ramp.map(()=>({position:[],normal:[],uv:[],index:[]})),spots=[];for(let k=0;k<26;k++)spots.push([roll(),.1+.62*roll(),.02+.045*roll(),.5+1.3*roll()])
 for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){
  const u=i/nx,v=j/ny,soft=layers(u*4,v*5,2,seed),edge=.56+.34*(layers(u*3.2,seed,2,seed+9)-.5),t=Math.max(0,Math.min(1,(v-edge)/.22+.5)),leaf=.3+5*Math.max(0,Math.min(1,(soft-.22)*1.7+(v<.2?(.2-v)*2.4:0))),sky=6.5+1.5*v
  // Light that comes through the leaves makes round spots, as a lens draws them.
  let spot=0;for(const [a,b,r,k] of spots){const d=Math.hypot((u-a)*w,(v-b)*h)/(r*w);if(d<1)spot=Math.max(spot,k*Math.min(1,(1-d)*4))}
  const m=tones[Math.max(0,Math.min(ramp.length-1,Math.floor((leaf+(sky-leaf)*t+spot*(1-t))*steps+roll())))],first=m.position.length/3
  for(const [a,b] of [[0,0],[1,0],[1,1],[0,1]]){m.position.push(cx+((i+a)/nx-.5)*w,cy+((j+b)/ny-.5)*h,z);m.normal.push(0,0,1);m.uv.push(a,b)}
  m.index.push(first,first+1,first+2,first,first+2,first+3)
 }
 tones.forEach((mesh,k)=>{if(mesh.index.length)list.push({name:'vista'+k,mesh,color:ramp[k][0],rough:1,glow:ramp[k][1]*power})})
}
// A lit room behind curtains, in the same way: folds of cloth at both sides, a wall with a lamp and a picture between them.
function interior(list,name,[cx,cy,z],w,h,power,seed){
 const nx=52,ny=66,roll=dice(seed),steps=22,ramp=Array.from({length:steps},(_,i)=>{const t=(i+.5)/steps;return ['#'+[[70,255],[34,214],[12,142]].map(([a,b])=>Math.round(a+(b-a)*t**.8).toString(16).padStart(2,'0')).join(''),.05+1.05*t**1.5]}),tones=ramp.map(()=>({position:[],normal:[],uv:[],index:[]})),open=.2+.16*roll(),lamp=[.38+.24*roll(),.5+.14*roll()],frame=[.36+.3*roll(),.6]
 for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){
  const u=(i+.5)/nx,v=(j+.5)/ny,side=Math.abs(u-.5),edge=open+.05*Math.sin(v*5+seed)-.05*(1-v),glow=Math.exp(-(((u-lamp[0])/.24)**2+((v-lamp[1])/.26)**2))
  let t;if(side>edge){const fold=.5+.5*Math.sin((side-edge)*(66-14*v)+Math.sin(v*4+seed));t=.3+.2*fold+.22*glow}else{t=.34+.6*glow;if(Math.abs(u-frame[0])<.09&&Math.abs(v-frame[1]-.12)<.1)t*=.55;if(v<.2)t*=.5}
  if(v>.955)t=.12
  const m=tones[Math.max(0,Math.min(steps-1,Math.floor(t*steps+roll()-.5)))],first=m.position.length/3
  for(const [a,b] of [[0,0],[1,0],[1,1],[0,1]]){m.position.push(cx+((i+a)/nx-.5)*w,cy+((j+b)/ny-.5)*h,z);m.normal.push(0,0,1);m.uv.push(a,b)}
  m.index.push(first,first+1,first+2,first,first+2,first+3)
 }
 tones.forEach((mesh,k)=>{if(mesh.index.length)list.push({name:name+'_'+k,mesh,color:ramp[k][0],rough:1,glow:ramp[k][1]*power})})
}
// Ground stays level under the model and becomes uneven away from it.
const away=(x,z,near,far)=>{const t=Math.max(0,Math.min(1,(Math.hypot(x,z)-near)/(far-near))),behind=Math.max(0,Math.min(1,(far*.5-z)/far));return t*t*(3-2*t)*(.06+.94*behind*behind)}
const grown=new Map(),treeOf=(kind,height,seed)=>{const key=kind+seed;if(!grown.has(key))grown.set(key,growTree(kind,{height:8,seed,detail:'low',leaves:1.5}));return {...grown.get(key),k:height/8}}
function plant(list,name,kind,height,seed,at){
 const {wood,leaf,k,kind:look}=treeOf(kind,height,seed),move=p=>{const out=new Array(p.length);for(let i=0;i<p.length;i++)out[i]=p[i]*k+at[i%3];return out},sum=new Float64Array(wood.position.length)
 for(let i=0;i<wood.index.length;i+=3){const [a,b,c]=[0,1,2].map(q=>3*wood.index[i+q]),p=wood.position,u=[0,1,2].map(q=>p[b+q]-p[a+q]),v=[0,1,2].map(q=>p[c+q]-p[a+q]),n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];for(const o of [a,b,c])for(let q=0;q<3;q++)sum[o+q]+=n[q]}
 const normal=[];for(let i=0;i<sum.length;i+=3){const l=Math.hypot(sum[i],sum[i+1],sum[i+2])||1;normal.push(sum[i]/l,sum[i+1]/l,sum[i+2]/l)}
 list.push({name:name+'_wood',mesh:{...wood,position:move(wood.position),normal},color:look.bark[0],rough:.95,skin:{style:kind==='birch'?'wood':'bark',color:look.bark[0],second:look.bark[1],size:512}});if(leaf.index.length)list.push({name:name+'_leaves',mesh:{...leaf,position:move(leaf.position)},color:look.color,rough:.7,double:true,skin:{style:'leaves',color:look.color,second:shade(look.color,.42),size:512}})
}
// The parts around the model, sized after it. `min` and `max` are the corners of the model.
// Every model gets a place of its own: the wood, the wall and the side of the window follow from its name.
const moods={table:[['#a38462','#b9ad97',-1],['#7d5334','#a9b0a6',1],['#b59a78','#c2b8aa',1],['#5f4230','#8f8a80',-1]],room:[['#cfc6b6','#b48a5e'],['#b9c2bd','#8c6242'],['#d9d2c8','#c2a27c'],['#a9adb5','#7a5a42']]}
function moodOf(scene,kind){const text=(scene.name||'')+(scene.nodes[0]?.id||'');let h=7;for(const letter of text)h=Math.imul(h^letter.charCodeAt(0),16777619)>>>0;const list=moods[kind];return list?.[(h>>>8)%list.length]}
function parts(kind,{min,max},color,mood,given=false){
 const wide=max[0]-min[0],high=max[1]-min[1],deep=max[2]-min[2],S=Math.max(wide,deep,high*.8,1e-3),x=(min[0]+max[0])/2,z=(min[2]+max[2])/2,y=min[1],list=[]
 const box=(name,size,at,look)=>list.push({name,size,at,...look}),pattern=(style,colors,tile,extra={})=>({pattern:{style,color:colors[0],second:colors[1]??patterns[style].colors[1],size:patterns[style].detail||512},tile,rough:patterns[style].rough,...extra}),plain=(c,rough,extra={})=>({color:c,rough,...extra}),shine=(c,glow)=>({color:c,rough:1,glow})
 // Patterns keep their true size, except around very small or very large things.
 const real=(size,low,high)=>Math.max(S*low,Math.min(S*high,size))
 if(kind==='table'||kind==='kitchen'){
  const thick=S*.12
  if(kind==='table'){
   box('top',[S*9,thick,S*5],[x,y-thick/2,z-S*.3],{...pattern('boards',[color,shade(color,.56)],4*real(.13,.26,.9),{rough:.5,coat:.05}),radius:thick*.1})
  }else box('top',[S*9,thick,S*5],[x,y-thick/2,z-S*.3],{...pattern('marble',['#e7e5e0','#8f8f92'],real(.5,.8,2.5),{rough:.16,coat:.3}),radius:thick*.12})
  if(kind==='table'){
   // A plastered wall with a picture and a skirting shelf, a window onto a garden, and a plant. The lens blurs them.
   box('wall',[S*80,S*16,S*.2],[x,y+S*3,z-S*5.2],pattern('plaster',[mood[1],shade(mood[1],.9)],S*4))
   const wx=x+mood[2]*S*3.4,wy=y+S*2.7,front=z-S*5.08;vista(list,[wx,wy,front],S*2.7,S*3.8,1)
   for(const [n,w,h,dx,dy] of [['v0',.12,3.9,-1.33,0],['v1',.09,3.7,0,0],['v2',.12,3.9,1.33,0],['h0',2.8,.12,0,1.9],['h1',2.7,.08,0,.62],['h2',3,.16,0,-1.92]])box('sash'+n,[w*S,h*S,S*.14],[wx+dx*S,wy+dy*S,front+S*.05],plain('#ded8cc',.6))
   box('frame',[S*1.7,S*2.1,S*.08],[x-mood[2]*S*2.6,y+S*3.1,z-S*5.06],plain('#3a2c20',.5));box('mount',[S*1.5,S*1.9,S*.02],[x-mood[2]*S*2.6,y+S*3.1,z-S*5.01],plain('#e9e4d8',.9));box('art',[S*1.05,S*1.35,S*.02],[x-mood[2]*S*2.6,y+S*3.15,z-S*4.995],pattern('patina',['#7f9a9c','#b58a5a'],S*1.6,{rough:.9}))
   box('pot',[S*.62,S*.6,S*.62],[x-mood[2]*S*4.5,y+S*.3,z-S*2.2],plain('#a9674a',.85,{radius:S*.1}));plant(list,'fern','bush',S*1.5,2,[x-mood[2]*S*4.5,y+S*.5,z-S*2.2])
  }
  else box('wall',[S*60,S*12,S*.2],[x,y+S*3,z-S*2.7],pattern('tiles',[color,shade(color,.72)],real(.12,.16,.6),{rough:.2,coat:.4}))
 }else if(kind==='room'){
  const back=min[2]-S*.35
  box('floor',[S*60,S*.1,S*14],[x,y-S*.05,back+S*6.9],pattern('planks',[mood[1],shade(mood[1],.42)],real(.62,.22,.9),{rough:.38,coat:.2}));box('wall',[S*60,S*7,S*.1],[x,y+S*3.4,back-S*.05],pattern('plaster',[shade(color,1.04),shade(color,.9)],real(1.6,.8,2.5)))
  box('art_frame',[S*.62,S*.8,S*.03],[x+S*1.25,y+S*1.55,back+S*.02],plain('#2f2620',.5));box('art_mount',[S*.56,S*.74,S*.012],[x+S*1.25,y+S*1.55,back+S*.04],plain('#eee9de',.9));box('art',[S*.38,S*.5,S*.012],[x+S*1.25,y+S*1.57,back+S*.046],pattern('patina',['#8fa3a6','#b98a55'],S*.6,{rough:.9}));box('pot',[S*.26,S*.26,S*.26],[x-S*1.35,y+S*.13,back+S*.4],plain('#b9b2a6',.8,{radius:S*.04}));plant(list,'fern','bush',S*.95,2,[x-S*1.35,y+S*.2,back+S*.4])
  box('skirting',[S*60,real(.1,.05,.14),S*.02],[x,y+real(.1,.05,.14)/2,back+S*.01],plain('#efebe2',.5))
 }else if(kind==='sea'){
  // A model that reaches below 0 floats at 0. One that stands on 0 sinks in a little.
  const level=min[1]<-S*.01?Math.min(0,max[1]):min[1]+high*.06,swell=(a,b)=>S*(.05*(layers(a/S*1.1+3,b/S*2.3,3)-.5)+.022*(layers(a/S*6,b/S*11,3,9)-.5))
  list.push({name:'water',mesh:heights([x,level,z-S*4],S*26,300,swell,S),color,rough:.045,coat:.6});box('deep',[S*400,S*.02,S*400],[x,level-S*.045,z-S*150],plain(color,.12,{coat:.5}))
 }else if(kind==='forest'||kind==='snow'||kind==='desert'||kind==='moon'){
  const roll=dice(11),near=Math.max(wide,deep)*.62,far=near+S*2.2
  if(kind==='desert')list.push({name:'ground',mesh:heights([x,y-S*.004,z-S*5],S*34,260,(a,b)=>{const h=layers(a/S*.32+7,(b-S*5)/S*.55,2),r=1-Math.abs(2*layers(a/S*.2,(b-S*5)/S*.42+4,2,5)-1);return away(a,b-S*5,near,far)*S*((r**2.2)*1.5+.28*h-.35)},real(.7,.18,.7)),color,rough:.97,skin:{style:'sand',color,second:shade(color,.9),size:512}})
  else if(kind==='moon'){
   const craters=Array.from({length:130},()=>{const r=S*(.05+.9*roll()**4);return [(roll()-.5)*S*24,(roll()-.6)*S*24,r]}).filter(([a,b,r])=>Math.hypot(a,b)>near+r*1.25)
   list.push({name:'ground',mesh:heights([x,y-S*.003,z-S*5],S*32,420,(a,b)=>{const u=a,v=b-S*5;let h=S*(.05*(layers(u/S*2.2,v/S*2.2,5)-.5)*(.35+.65*away(u,v,near*.8,far))+away(u,v,S*3,S*11)*1.1*(layers(u/S*.3+2,v/S*.3,3,3)-.42));for(const [p,q,r] of craters){const d=Math.hypot(u-p,v-q)/r;if(d<1.7)h+=r*(d<1?.3*(d*d-1)+.09:.09*Math.exp(-(((d-1)/.28)**2)))}return h},S),color,rough:1})
   for(let i=0;i<260;i++){const a=(roll()-.5)*S*13,b=(roll()-.72)*S*13,r=S*(.006+.05*roll()**6);if(Math.hypot(a,b)>near)list.push({name:'stone'+i,ball:[r*2.4,r*1.6,r*2],at:[x+a,y+r*.3,z+b],color:shade(color,.8+.4*roll()),rough:1})}
   box('night',[S*300,S*200,S],[x,y+S*30,z-S*70],plain('#010103',1));for(let i=0;i<240;i++){const r=S*(.018+.05*roll()**5);list.push({name:'star'+i,ball:[r*2,r*2,r*2],at:[x+(roll()-.5)*S*90,y+S*(roll()*46+2),z-S*66],color:'#ffffff',rough:1,glow:1.5+6*roll()})}
  }else{
   const snowy=kind==='snow',rise=(a,b)=>away(a,b-S*5,near,far)*S*(snowy?.34:.22)*(layers(a/S*.7+4,(b-S*5)/S*.7,4)-.45);list.push({name:'ground',mesh:heights([x,y-S*.003,z-S*5],S*34,240,rise,real(.45,.1,.6)),color,rough:snowy?.8:.97,...(snowy?{}:{skin:{style:'grass',color,second:shade(color,.46),size:512}})})
   // Real blades near the model, denser close by, and short where it stands.
   if(!snowy)lawn(list,'blade',52000,Math.max(S*.018,Math.min(S*.075,.075)),color,roll,()=>{const r=near*.2+S*3.6*roll()**.62,q=roll()*2*Math.PI;return [x+Math.cos(q)*r,z+Math.sin(q)*r]},(a,b)=>y-S*.003+rise(a-x,b-z+S*5),(a,b)=>Math.abs(a-x)<wide*.46&&Math.abs(b-z)<deep*.46?.45:1)
   // Trees keep their size beside a car or a tent, and grow with larger things.
   const tall=Math.max(S*2.1,Math.min(S*4.5,8)),kinds=snowy?['pine','pine','pine','bare']:['oak','birch','oak','pine','birch'];for(let i=0;i<(snowy?22:20);i++){const row=i%3,a=(i/(snowy?21:19)-.5)*S*15+S*.9*(roll()-.5),b=S*(3.6+2.3*row+1.2*roll());plant(list,'tree'+i,kinds[i%kinds.length],tall*(.75+.5*roll()),1+i%2,[x+a,y-S*.03,z-b])}
   if(!snowy)for(let i=0;i<9;i++)plant(list,'bush'+i,'bush',tall*(.1+.09*roll()),1,[x+(i-4)*S*1.4+S*(roll()-.5),y,z-S*(2.6+1.6*roll())])
  }
 }else if(kind==='showroom'){
  // The floor bends up into the wall without a line.
  const turn=S*1.6,back=-S*2.4,points=[];for(let i=0;i<=20;i++){const a=i/20*Math.PI/2;points.push([back-Math.sin(a)*turn,turn-Math.cos(a)*turn])}
  const line=[[S*6,0],...points,[back-turn,S*9]],half=S*16,mesh={position:[],normal:[],uv:[],index:[]};line.forEach(([q,h],i)=>{const a=line[Math.max(0,i-1)],b=line[Math.min(line.length-1,i+1)],l=Math.hypot(b[0]-a[0],b[1]-a[1]);for(const s of [-1,1]){mesh.position.push(x+s*half,y+h,z+q);mesh.normal.push(0,(a[0]-b[0])/l,(b[1]-a[1])/l);mesh.uv.push(s,i)}if(i)mesh.index.push(2*i-2,2*i-1,2*i,2*i-1,2*i+1,2*i)})
  list.push({name:'hall',mesh,color,rough:.32,coat:.12})
 }else if(kind==='workshop'){
  const thick=S*.16;box('top',[S*9,thick,S*4.4],[x,y-thick/2,z-S*.2],{...pattern('boards',[color,shade(color,.34)],4*real(.12,.3,.9),{rough:.62}),radius:thick*.1})
  box('wall',[S*60,S*12,S*.2],[x,y+S*4,z-S*3.4],pattern('boards',[shade(color,.72),shade(color,.22)],4*real(.14,.4,1),{rough:.8}));box('shelf',[S*6,S*.1,S*.6],[x-S*.6,y+S*2.1,z-S*3],{...pattern('wood',[shade(color,.9),shade(color,.3)],real(.5,.4,1.4),{rough:.6})})
  const roll=dice(5);for(let i=0;i<9;i++){const r=S*(.1+.08*roll()),h=S*(.25+.3*roll());box('tin'+i,[r*2,h,r*2],[x-S*3.1+i*S*.6,y+S*2.15+h/2,z-S*3],plain(['#8a3b2a','#2f4a5e','#b08a3c','#4c5a3e','#6d6a63'][i%5],.45,{radius:r*.35}))}
 }else if(kind==='garage'){
  box('floor',[S*60,S*.1,S*22],[x,y-S*.05,z],{style:'concrete',color:'#686b70',rough:.26,coat:.35,tile:real(1.6,.35,1.6)})
  box('back',[S*60,S*9,S*.2],[x,y+S*4,z-S*3.4],plain(color,.75));box('left',[S*.2,S*9,S*22],[x-S*5.5,y+S*4,z],plain(shade(color,.9),.75));box('ceiling',[S*60,S*.2,S*22],[x,y+Math.max(high*1.9,S*1.5),z],plain(shade(color,.55),.9))
  const top=y+Math.max(high*1.9,S*1.5)-S*.12
  for(const [i,dz] of [-1.5,0,1.5].entries())box('lamp'+i,[S*2.6,S*.04,S*.14],[x,top,z+dz*S*.9],shine('#f3f7ff',10))
  for(const [i,dx] of [-1.8,-.9,.9,1.8].entries())box('tube'+i,[S*.05,S*1.5,S*.05],[x+dx*S,y+S*.95,z-S*3.25],shine('#ffd7a8',3.2))
 }else if(kind==='street'){
  const tall=Math.max(S*7,high*3)
  box('road',[S*80,S*.1,S*8],[x,y-S*.05,z+S*2.6],pattern('asphalt',['#3c3e43','#232529'],real(.35,.05,.5),{rough:.62,coat:.16}))
  box('kerb',[S*80,S*.1,S*.12],[x,y+S*.0,z-S*1.42],plain('#77756f',.8));box('path',[S*80,S*.1,S*2.4],[x,y-S*.01,z-S*2.6],pattern('tiles',['#6f6d69','#4c4b49'],real(.3,.08,.5),{rough:.6}))
  box('front',[S*80,tall,S*.3],[x,y+tall/2,z-S*3.8],pattern('bricks',[color,'#a59a8c'],real(.45,.1,.8),{rough:.85}))
  for(let i=0;i<9;i++){const dx=(i-4)*S*1.9+S*.5;interior(list,'window'+i,[x+dx,y+S*1.35,z-S*3.62],S*.8,S*1.05,[.4,1.4,1.3,1.6,1.1,.4,1.4,1.2,.5][i],i+2);for(const s of [-1,1])box('jamb'+i+(s>0?'r':'l'),[S*.05,S*1.12,S*.1],[x+dx+s*S*.41,y+S*1.35,z-S*3.62],plain('#d9d3c6',.6));box('lintel'+i,[S*.92,S*.07,S*.12],[x+dx,y+S*1.9,z-S*3.62],plain('#a39c90',.8));box('sill'+i,[S*.96,S*.06,S*.16],[x+dx,y+S*.8,z-S*3.6],plain('#8b8479',.8));box('cross'+i,[S*.035,S*1.05,S*.05],[x+dx,y+S*1.35,z-S*3.6],plain('#d9d3c6',.6));box('bar'+i,[S*.8,S*.035,S*.05],[x+dx,y+S*1.58,z-S*3.6],plain('#d9d3c6',.6))}
 }else if(kind==='outdoor'){
  // Paving, then a lawn with a hedge and trees behind it, so that the eye has something at the horizon.
  const roll=dice(4),clouds=[]
  box('ground',[S*36,S*.1,S*36],[x,y-S*.05,z+S*4],pattern('asphalt',[color,shade(color,.7)],real(.35,.05,.5),{rough:.9}))
  // Filled joints and a drain, so that the ground is not one even field.
  const joint=real(.02,.004,.012);for(const [i,dz] of [-1.55,2.1,5.6].entries())box('joint'+i,[S*60,S*.004,joint],[x,y-S*.0012,z+S*dz],plain('#34332f',.8));for(const [i,dx] of [-3.4,2.3,7.2].entries())box('cut'+i,[joint,S*.004,S*36],[x+S*dx,y-S*.0012,z+S*4],plain('#34332f',.8))
  box('kerb',[S*60,S*.13,S*.1],[x,y-S*.02,z-S*2.42],plain('#a8a49a',.85));box('lawn',[S*90,S*.1,S*60],[x,y-S*.02,z-S*32.4],pattern('grass',['#5d7a38','#2c3d18'],real(.5,.12,.6),{rough:.97}))
  lawn(list,'blade',26000,Math.max(S*.018,Math.min(S*.07,.07)),'#5d7a38',roll,()=>[x+(roll()-.5)*S*15,z-S*(2.5+3.9*roll()**1.6)],()=>y+S*.03)
  for(let i=0;i<30;i++)clouds.push({at:[x+(i-14.5)*S*.8,y+S*.45,z-S*(6.6+.4*roll())],r:[S*.62,S*(.62+.12*roll()),S*.55],leaves:2600})
  // Grown trees stand behind the hedge.
  const tall=Math.max(S*2.4,Math.min(S*4.6,9));for(let i=0;i<9;i++)plant(list,'tree'+i,['oak','birch','oak'][i%3],tall*(.8+.4*roll()),1+i%2,[x+(i-4)*S*2.3+S*1.2*(roll()-.5),y-S*.03,z-S*(8.6+4*roll())])
  for(const [i,{at,r}] of clouds.entries())list.push({name:'shade'+i,ball:r.map(q=>q*1.5),at,color:'#1d2a13',rough:1})
  for(const [i,tone] of ['#4c6b2c','#3c5a24','#5f7d38'].entries())list.push({name:'leaves'+i,mesh:foliage(clouds,S*.05,i,roll),color:tone,rough:.85})
 }
 else if(kind==='portrait'&&given)box('wall',[S*30,S*24,S*.2],[x,y+S*.5,z-deep/2-S*1.1],plain(color,.95))
 else if(kind==='portrait'){
  // A lived-in room far behind the focus: a bright window on one side, shelves with books and a plant on the other.
  const back=z-deep/2-S*1.75,at=(a,b,c=0)=>[x+S*a,y+S*b,back+S*c],roll=dice(29),frame='#d8d2c8'
  box('wall',[S*30,S*24,S*.2],[x,y+S*.5,back-S*.1],pattern('plaster',[color,shade(color,.88)],S*1.6));box('pane',[S*.5,S*1.2,S*.02],at(-.72,.86),shine('#dce9f4',.8));for(const [i,a] of [-.98,-.72,-.46].entries())box('post'+i,[S*.028,S*1.24,S*.05],at(a,.86,.02),plain(frame,.6));for(const [i,b] of [.25,.72,1.1,1.47].entries())box('rail'+i,[S*.55,S*.028,S*.05],at(-.72,b,.02),plain(frame,.6))
  box('drape',[S*.17,S*1.5,S*.05],at(-.37,.86,.05),pattern('linen',[shade(color,1.45),shade(color,1.1)],S*.12))
  for(const [i,b] of [.42,.64,.86,1.08].entries()){box('shelf'+i,[S*.78,S*.016,S*.15],at(.56,b,.08),pattern('wood',['#8a6240','#5a3d26'],S*.3));let a=.2;while(a<.9){const w=.014+.022*roll(),h=.1+.07*roll();if(roll()<.17){a+=.05+.07*roll();continue}box('book'+i+'_'+Math.round(a*1000),[S*w,S*h,S*.11],at(a+w/2,b+.008+h/2,.08),plain(['#7a3b2e','#2f4a5c','#c9b48a','#4a5a3a','#8c8a84','#a9743a','#3a3432','#b8b2a4'][Math.floor(roll()*8)],.8));a+=w+.002}}
  plant(list,'fern','bush',S*.34,1,at(.18,.02,.42))
 }
 return list
}
// The model together with its place, and the names of the parts that the camera frames.
// `from` is the direction in degrees from which the picture is taken. Walls belong behind the model and the main lamp before it,
// so the place turns along in quarters.
export function viewedFrom(stage,{angle='perspective',camera}={}){return camera?camera[0]:angle==='side'?90:angle==='front'||angle==='top'?0:stage.eye?Math.atan2(stage.eye[0][0]-stage.eye[1][0],stage.eye[0][2]-stage.eye[1][2])*180/Math.PI:stage.camera?.[0]??0}
export function withSetting(result,from=viewedFrom(result.stage)){
 const chosen=result.stage?.setting,bounds=result.summary?.bounds
 if(!chosen||!bounds)return {...result,subject:null}
 const {kind,color,own:came=[]}=chosen,extra=[],finished={},surfaces={},quarter=((Math.round(((from%360+360)%360-20)/90)%4)+4)%4,c=[1,0,-1,0][quarter],q=[0,1,0,-1][quarter],mid=[0,2].map(k=>(bounds.min[k]+bounds.max[k])/2),half=[0,2].map(k=>(bounds.max[k]-bounds.min[k])/2),[hx,hz]=quarter%2?[half[1],half[0]]:half
 const mood=moodOf(result.scene,kind)
 const turned={min:[mid[0]-hx,bounds.min[1],mid[1]-hz],max:[mid[0]+hx,bounds.max[1],mid[1]+hz]},spin=([x,y,z])=>[mid[0]+c*(x-mid[0])+q*(z-mid[1]),y,mid[1]+c*(z-mid[1])-q*(x-mid[0])],rot=quarter?{rot:[0,quarter*90,0]}:{},moved=quarter?{...rot,pos:spin([0,0,0])}:{}
 for(const {name,size,at,mesh,ball,skin,double,pattern,tile,style,color:own,rough=.7,glow,coat,radius} of parts(kind,turned,color||mood?.[0]||settings[kind].color,mood,Boolean(color))){
  const id='setting0_'+name
  if(ball){extra.push({kind:'sphere',id,size:ball,pos:spin(at),color:own,metal:0,rough,detail:'low',...(glow?{glow}:{})});continue}
  if(mesh){extra.push({kind:'mesh',id,mesh,...moved,color:own,metal:0,rough,...(glow?{glow}:{}),...(double||name.startsWith('leaves')?{doubleSided:true}:{})});if(skin||coat)surfaces[id]={...(skin?{pattern:{...skin,rough}}:{}),...(coat?{coat}:{})};continue}
  extra.push({kind:'box',id,size,pos:spin(at),...rot,color:pattern?pattern.color:own||finishes[style][0],metal:0,rough,...(glow?{glow}:{}),...(radius?{radius}:{}),...(tile?{uv:{tile}}:{})})
  if(style){finished[id]=style;if(tile)surfaces[id]={tile}}else if(pattern)surfaces[id]={pattern:{...pattern,rough},tile}
  if(coat)surfaces[id]={...surfaces[id],coat}
 }
 const {scene}=result,shown=scene.presentation||{},closed=kind!=='dark'&&kind!=='orbit'
 let subject=scene.nodes.map(node=>node.id),room=1
 // A portrait shows the head and the shoulders, and what the person wears or holds up there.
 const heads=kind==='portrait'?subject.filter(id=>/_head$/.test(id)&&result.parts?.get(id)?.kind==='figure').map(id=>result.parts.get(id)):[]
 if(heads.length){const low=Math.min(...heads.map(part=>part.lo[1])),names=new Set(heads.map(part=>part.figure));subject=subject.filter(id=>{const part=result.parts.get(id);return part&&(part.kind==='figure'&&names.has(part.figure)?/_(head|hair|beard)$/.test(id)&&part.lo[1]>low-.12:part.kind!=='figure'&&part.lo[1]>low-.05)});room=1.2}
 // Lamps and the sun that came with the place turn with it.
 const stage={...result.stage};if(quarter&&came.length){stage.lights={...stage.lights};for(const role of came)if(role==='sky')stage.sky={...stage.sky,sun:[stage.sky.sun[0]+quarter*90,stage.sky.sun[1]]};else{const [x,y,z]=stage.lights[role].from;stage.lights[role]={...stage.lights[role],from:[c*x+q*z,y,c*z-q*x]}}}
 return {...result,subject,stage:{...stage,...(room>1?{room}:{}),...(kind==='orbit'?{orbit:true,floor:false,ground:color||settings.orbit.color}:closed?{floor:false}:{ground:color||settings.dark.color})},
  scene:{...scene,nodes:[...scene.nodes,...extra],presentation:{...shown,...stage,finishes:{...shown.finishes,...finished},surfaces:{...shown.surfaces,...surfaces}}}}
}
