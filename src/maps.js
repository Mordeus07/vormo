import {decodeJPEG} from './jpeg.js'
import {decodePNG,linear} from './images.js'
import {recall} from './memory.js'
import {noise,png} from './pixels.js'

export function decodeImage(data){return data[0]===0xff&&data[1]===0xd8?decodeJPEG(data):decodePNG(data)}
export const mimeOf=data=>data[0]===0xff&&data[1]===0xd8?'image/jpeg':'image/png'

// --- Lookup --------------------------------------------------------------------
const plain=Float32Array.from({length:256},(_,i)=>i/255)
// A repeating image with smaller copies for distant views. `color` images are read as linear light.
export function makeMap({width,height,rgb},color){
 const table=color?linear:plain,levels=[{width,height,data:rgb,table}]
 function shrink({width,height,data,table}){
  const w=Math.max(1,width>>1),h=Math.max(1,height>>1),out=new Float32Array(w*h*3)
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
   const x0=Math.floor(x*width/w),x1=Math.max(x0+1,Math.floor((x+1)*width/w)),y0=Math.floor(y*height/h),y1=Math.max(y0+1,Math.floor((y+1)*height/h)),n=(x1-x0)*(y1-y0)
   for(let j=y0;j<y1;j++)for(let i=x0;i<x1;i++)for(let c=0;c<3;c++){const v=data[3*(j*width+i)+c];out[3*(y*w+x)+c]+=(table?table[v]:v)/n}
  }
  return {width:w,height:h,data:out,table:null}
 }
 const wrap=(n,size)=>((n%size)+size)%size
 function add(level,u,v,share,out){
  const {width,height,data,table}=level,x=u*width-.5,y=v*height-.5,i=Math.floor(x),j=Math.floor(y),fx=x-i,fy=y-j
  const i0=wrap(i,width),i1=wrap(i+1,width),j0=wrap(j,height)*width,j1=wrap(j+1,height)*width
  const a=3*(j0+i0),b=3*(j0+i1),c=3*(j1+i0),d=3*(j1+i1),wa=(1-fx)*(1-fy)*share,wb=fx*(1-fy)*share,wc=(1-fx)*fy*share,wd=fx*fy*share
  if(table)for(let k=0;k<3;k++)out[k]+=table[data[a+k]]*wa+table[data[b+k]]*wb+table[data[c+k]]*wc+table[data[d+k]]*wd
  else for(let k=0;k<3;k++)out[k]+=data[a+k]*wa+data[b+k]*wb+data[c+k]*wc+data[d+k]*wd
 }
 const level=n=>{
  while(levels.length<=n&&(levels.at(-1).width>1||levels.at(-1).height>1))levels.push(shrink(levels.at(-1)))
  return levels[Math.min(n,levels.length-1)]
 }
 // `footprint` is the width of one screen pixel in texture units.
 return {width,height,sample(u,v,footprint,out){
  const lod=Math.max(0,Math.log2(Math.max(1e-9,footprint*Math.max(width,height)))),whole=Math.floor(lod),part=lod-whole
  out[0]=out[1]=out[2]=0
  add(level(whole),u,v,1-part,out)
  if(part>.01)add(level(whole+1),u,v,part,out)
  else if(part>0)for(let k=0;k<3;k++)out[k]/=1-part
  return out
 }}
}

// --- Patterns ------------------------------------------------------------------
const clamp=x=>x<0?0:x>1?1:x,step=(a,b,x)=>{const t=clamp((x-a)/(b-a));return t*t*(3-2*t)}
const fraction=x=>x-Math.floor(x),pi=Math.PI
// Distance inside a cell to its closest border, in units of the tile.
const border=(u,v,w,h)=>Math.min(u,1-u)*w<Math.min(v,1-v)*h?Math.min(u,1-u)*w:Math.min(v,1-v)*h
function random(i,j){
 let h=Math.imul(i+17,374761393)^Math.imul(j+59,668265263)
 h=Math.imul(h^(h>>>13),1274126177)
 return ((h^(h>>>16))>>>0)/4294967296
}
// Distances to the two nearest points of a repeating, jittered grid.
function cells(u,v,n){
 const x=u*n,y=v*n,i=Math.floor(x),j=Math.floor(y)
 let first=9,second=9
 for(let b=-1;b<=1;b++)for(let a=-1;a<=1;a++){
  const ci=((i+a)%n+n)%n,cj=((j+b)%n+n)%n,d=Math.hypot(i+a+.15+.7*random(ci,cj)-x,j+b+.15+.7*random(cj+91,ci)-y)
  if(d<first){second=first;first=d}else if(d<second)second=d
 }
 return [first,second]
}
// Sawn timber with the grain along u: rings that open into arches, fine fibers and short dark pores. Repeats in both directions.
export function timber(u,v,seed=0){
 const a=u+seed*.37,b=v+seed*.61,level=noise(a,b,1,3)*11+noise(a,b,2,9)*7+noise(a,b,3,23)*1.5+noise(a,b,8,80)*.22,ring=fraction(level),late=ring<.82?(ring/.82)**2.6:(1-ring)/.18
 const fiber=noise(a,b,9,260),fine=noise(a,b,22,470),pore=step(.7,.84,noise(a+.3,b,90,480))*(.3+.7*late),tone=noise(a,b,2,3)
 return {mix:clamp(1-.44*late-.42*pore-.16*(fiber-.5)),height:.6-.5*pore-.18*late+.12*fine,shade:.86+.16*tone+.1*(fiber-.5)+.06*(fine-.5)}
}
// Each pattern returns [share of the first color, height, brightness, roughness of the second color] at a point of one tile.
// `size` is the usual real width of a tile and `relief` the height range as a part of it.
export const patterns={
 checker:{colors:['#e8e4da','#2f3136'],rough:.45,size:.2,relief:0,at:(u,v)=>[(Math.floor(2*u)+Math.floor(2*v))%2?0:1,0,1]},
 stripes:{colors:['#f0ece2','#36506e'],rough:.6,size:.1,relief:0,at:u=>[u<.5?1:0,0,1]},
 dots:{colors:['#d9473f','#f6f1e7'],rough:.6,size:.1,relief:0,at:(u,v)=>[Math.min(Math.hypot(u-.25,v-.25),Math.hypot(u-.75,v-.75))<.13?0:1,0,1]},
 bricks:{colors:['#a4553d','#c8beb0'],rough:.85,second:.95,size:.45,relief:.016,at(u,v){
  const row=Math.floor(v*6),x=fraction(u*2+(row%2)*.5),y=fraction(v*6),brick=(Math.floor(u*2+(row%2)*.5)%2+2)%2
  const wobble=(noise(u,v,40,40)-.5)*.006,edge=border(x,y,.5,1/6)-.011+wobble,body=step(0,.004,edge)
  return [body,.75*step(-.002,.009,edge)+.2*body*noise(u,v,60,60)+.05*noise(u,v,130,130),body?.72+.28*random(brick,row)+.1*(noise(u,v,50,50)-.5):.85+.15*noise(u,v,90,90)]
 }},
 tiles:{colors:['#dfe5e4','#8d8f8c'],rough:.16,second:.9,size:.4,relief:.006,at(u,v){
  const i=Math.floor(u*2),j=Math.floor(v*2),edge=border(fraction(u*2),fraction(v*2),.5,.5)-.005,body=step(0,.002,edge)
  return [body,step(-.001,.006,edge)+.03*noise(u,v,6,6),body?.92+.08*random(i,j):.9+.1*noise(u,v,120,120)]
 }},
 planks:{colors:['#b98352','#3b2616'],rough:.5,second:.9,size:.6,relief:.004,at(u,v){
  const row=Math.floor(v*4),x=fraction(u+random(row,3)),y=fraction(v*4),edge=border(x,y,1,.25)-.0015
  const shift=random(row,11),grainy=noise(u,v+shift*.25,5,96),fine=noise(u,v,14,300)
  return [step(0,.0015,edge),.85*step(-.001,.004,edge)+.1*grainy+.05*fine,.66+.2*random(row,7)+.2*grainy*(.6+.4*noise(u,v,3,24))+.08*fine]
 }},
 wood:{colors:['#b5834f','#5b3a1f'],rough:.5,second:.62,size:.45,detail:1024,relief:.0012,at(u,v){const {mix,height,shade}=timber(u,v);return [mix,height,shade]}},
 // Long boards side by side, as in a table or a deck. Every board has a grain and a tone of its own.
 boards:{colors:['#b5834f','#5b3a1f'],rough:.5,second:.62,size:.6,detail:1024,relief:.003,at(u,v){
  const row=Math.floor(v*4),y=fraction(v*4),gap=Math.min(y,1-y),body=step(.004,.012,gap),{mix,height,shade}=timber(u,v,1+row*3)
  return [mix*(.3+.7*body),(.55+.35*height)*step(0,.03,gap),shade*(.88+.2*random(row,5))*(.4+.6*body)]
 }},
 marble:{colors:['#eceae6','#6f7479'],rough:.18,size:1,relief:0,at(u,v){
  const swirl=noise(u,v,3,3)+.5*noise(u,v,7,7)+.25*noise(u,v,15,15)+.12*noise(u,v,31,31)
  const vein=1-Math.abs(Math.sin(Math.PI*(u+2*v+1.6*swirl))),thin=1-Math.abs(Math.sin(Math.PI*(3*u-v+2.6*swirl)))
  return [1-clamp(.85*vein**9*noise(u,v,5,5)*1.5+.4*thin**24),0,.95+.05*noise(u,v,4,4)]
 }},
 leather:{colors:['#6b4128','#3a2114'],rough:.52,second:.72,size:.16,relief:.0045,detail:1024,at(u,v){
  // Small pebbles of uneven size, long soft creases that cross them, and a hide that is darker here and lighter there.
  const a=u+.022*(noise(u,v,9,9)-.5),b=v+.022*(noise(v,u,9,9)-.5),[p,q]=cells(a,b,58),pebble=step(0,.42,q-p),line=(x,y,m,n,w)=>step(w,0,Math.abs(noise(x+.06*(noise(x,y,5,5)-.5),y+.06*(noise(y,x,5,5)-.5),m,n)-.5)),crease=Math.max(.75*line(u,v,4,7,.016)*step(.35,.6,noise(u,v,3,3)),.55*line(v,u,9,6,.022)*step(.45,.7,noise(v,u,4,4))),hide=.6*noise(u,v,3,3)+.4*noise(u,v,8,8)
  return [clamp(.5+.5*pebble-.6*crease),(.55+.3*pebble+.15*noise(u,v,150,150))*(1-.8*crease),.84+.28*hide+.05*pebble]
 }},
 hammered:{colors:['#c98f5a','#c98f5a'],rough:.28,second:.28,metal:1,size:.12,relief:.012,at(u,v){
  const [a]=cells(u,v,7)
  return [1,Math.min(1,a*a*1.6),1]
 }},
 knit:{colors:['#8d2f2a','#4e1714'],rough:.92,second:.97,size:.03,relief:.05,at(u,v){
  // Columns of stitches, each a pair of strands that lean together.
  const n=5,x=fraction(u*n),half=x<.5?x*2:2-x*2,y=fraction(v*n*1.25-half*.62),across=Math.sqrt(Math.max(0,1-(half*2-1.04)**2)),along=Math.max(0,Math.sin(Math.PI*y))**.55,h=across*(.45+.55*along)
  return [Math.min(1,.25+1.05*h),h,.86+.14*h+.08*(noise(u,v,90,90)-.5)]
 }},
 rust:{colors:['#8a4422','#3f1d10'],rough:.9,second:.97,size:.3,relief:.012,at(u,v){
  const n=.5*noise(u,v,5,5)+.28*noise(u,v,13,13)+.15*noise(u,v,37,37)+.07*noise(u,v,110,110),pit=step(.62,.78,noise(u,v,60,60)*.6+n*.4),warm=step(.42,.62,noise(u+.4,v+.2,9,9))
  return [clamp(1.25-1.5*n+.35*warm),n*.7+.3*(1-pit),.72+.5*n+.22*warm-.3*pit]
 }},
 patina:{colors:['#5fa08c','#7a4a2a'],rough:.8,second:.35,size:.3,relief:.004,at(u,v){
  // The edges of the stains wander, because the place that is read is itself pushed about by noise.
  const a=u+.09*(noise(u,v,5,5)-.5)+.03*(noise(u,v,19,17)-.5),b=v+.09*(noise(v,u,5,5)-.5)+.03*(noise(v,u,17,19)-.5)
  const n=.46*noise(a,b,3,4)+.26*noise(a,b,8,9)+.16*noise(a,b,21,23)+.12*noise(a,b,57,61),fine=noise(u,v,110,110),mix=step(.36,.66,n+.05*(fine-.5));return [mix,.5*n+.3*mix,.84+.22*noise(a,b,34,34)*mix+.1*n+.06*(fine-.5)]
 }},
 denim:{colors:['#35507a','#b9c2cf'],rough:.92,second:.92,size:.04,relief:.03,at(u,v){
  const n=40,i=Math.floor(u*n),j=Math.floor(v*n),x=fraction(u*n),y=fraction(v*n),warp=((i+j)%4+4)%4!==0,round=Math.sin(pi*(warp?x:y));return [warp?1-.14*random(i,3):.15,.35+.65*round*(warp?1:.55),.62+.38*round+.1*(noise(u,v,90,90)-.5)+.12*(random(i,9)-.5)]
 }},
 linen:{colors:['#d9cfba','#9c8f78'],rough:.95,second:.97,size:.05,relief:.035,at(u,v){
  const n=32,i=Math.floor(u*n),j=Math.floor(v*n),x=fraction(u*n),y=fraction(v*n),over=(i+j)%2===0,a=Math.sin(pi*(over?y:x)),b=Math.sin(pi*(over?x:y)),thick=.75+.5*random(over?j:i,over?1:2),h=a*thick*(.55+.45*b);return [clamp(.25+h),clamp(h),.78+.22*a+.16*(random(over?j:i,7)-.5)]
 }},
 wicker:{colors:['#b98d55','#4a2f17'],rough:.6,second:.8,size:.12,relief:.08,at(u,v){
  const n=8,i=Math.floor(u*n),x=fraction(u*n),y=fraction(v*n*2+(i%2)*.5),band=Math.sqrt(Math.max(0,1-(y*2-1)**2)),arch=.35+.65*Math.sin(pi*x),post=Math.exp(-(((x<.5?x:1-x)/.09)**2)),h=band*arch;return [clamp(.12+1.15*h),clamp(h+post*.25*(1-band)),.72+.36*h+.18*(noise(u,v,20,160)-.5)]
 }},
 gravel:{colors:['#9a9388','#3b3833'],rough:.9,second:1,size:.25,relief:.05,at(u,v){
  const n=17,[a,b]=cells(u,v,n),edge=step(.02,.3,b-a),i=Math.round(a*997),tone=noise(u,v,n,n);return [edge,edge*(1-a*a*.8),.55+.75*tone*edge+.12*(noise(u,v,130,130)-.5)]
 }},
 asphalt:{colors:['#4a4a4c','#1d1d1f'],rough:.88,second:.96,size:.3,relief:.012,at(u,v){
  const [a,b]=cells(u,v,46),stone=step(.05,.3,b-a),light=noise(u+.2,v+.7,46,46);return [clamp(stone*(.55+.8*light)),stone*(1-a),.75+.45*light*stone+.04*(noise(u,v,4,4)-.5)]
 }},
 terrazzo:{colors:['#e6e1d6','#a8674a'],rough:.22,second:.2,size:.4,relief:0,at(u,v){
  const [a,b]=cells(u,v,15),pick=noise(u,v,15,15),chip=step(.1,.14,b-a)*step(.4,.42,pick);return [1-chip*(.55+.45*step(.5,.7,noise(u+.3,v,15,15))),0,.92+.1*noise(u,v,60,60)-(chip?.25*noise(u+.5,v+.5,15,15):0)]
 }},
 bark:{colors:['#6d5644','#231a13'],rough:.97,second:1,size:.35,relief:.09,at(u,v){
  // Ridges run along v, up the trunk.
  const w=u+.05*(noise(u,v,3,4)-.5)+.02*(noise(u,v,7,12)-.5),x=w*9,i=Math.floor(x),y=v*3+random((i%9+9)%9,4),crack=Math.min(fraction(x),1-fraction(x)),across=Math.min(fraction(y),1-fraction(y)),h=step(.02,.3,crack)*(.55+.45*step(.01,.07,across))*(.7+.3*noise(u,v,40,60));return [clamp(h*1.15),h,.7+.5*h*noise(u,v,20,34)+.12*noise(u,v,90,90)]
 }},
 grass:{colors:['#5d7f35','#26370f'],rough:.95,second:1,size:.3,relief:.06,at(u,v){
  const s=noise(u,v,70,11)*.5+noise(u+.3,v+.2,120,17)*.5,t=noise(u+.6,v+.1,23,60),h=clamp(s*.75+t*.35),patch=noise(u,v,4,4);return [clamp(h*1.5-.25),h,.65+.5*h+.3*(patch-.5)]
 }},
 // One leaf from side to side in each of eight columns, with its rib and a tone of its own.
 leaves:{colors:['#5d7f35','#2c4219'],rough:.6,second:.7,size:.4,relief:.02,at(u,v){
  const i=Math.floor(u*8),x=Math.abs(fraction(u*8)-.5)*2,rib=Math.exp(-((x/.07)**2)),vein=Math.exp(-(((fraction(v*7-x*1.3)-.5)/.09)**2))*(1-x)*.5;return [clamp(.62+.3*noise(u,v,40,9)-.35*x*x+.35*rib+.18*vein),.5+.4*rib+.2*vein,.74+.44*random(i,3)+.16*rib]
 }},
 // One feather from side to side in each of eight columns: a shaft and slanting barbs.
 feathers:{colors:['#8a6a4a','#2e2118'],rough:.8,second:.85,size:.3,relief:.03,at(u,v){
  const i=Math.floor(u*8),x=Math.abs(fraction(u*8)-.5)*2,shaft=Math.exp(-((x/.05)**2)),barb=.5+.5*Math.sin(2*pi*(v*46-x*9)),split=step(.86,.9,noise(u*.5+.1,v,64,30))*step(.35,.7,x);return [clamp(.78-.3*x*x+.18*barb-.5*split-.25*step(.82,1,v)+.4*shaft),.4+.35*barb+.4*shaft,.7+.36*random(i,3)+.14*barb+.2*shaft]
 }},
 rays:{colors:['#c87a3a','#5a2c12'],rough:.5,second:.6,size:.1,relief:.04,at(u,v){const x=Math.abs(fraction(u*10)-.5)*2,rib=step(.35,.95,1-x);return [clamp(.45+.6*rib-.12*v),rib,.78+.3*rib+.12*(noise(u,v,30,60)-.5)]}},
 sand:{colors:['#d3b98c','#a78a5e'],rough:.97,second:1,size:.5,relief:.02,at(u,v){
  const wave=.5+.5*Math.sin(2*pi*(v*9+.55*noise(u,v,3,3)+.16*noise(u,v,9,9))),h=.75*wave**.8+.12*noise(u,v,50,50);return [clamp(.45+.6*h),h,.86+.16*wave+.16*(noise(u,v,200,200)-.5)]
 }},
 scales:{colors:['#4f7f72','#17302c'],rough:.35,second:.6,size:.12,relief:.05,at(u,v){
  let best=0,shade=0;for(const k of [0,1]){const y=v*8+k*.5,row=Math.floor(y),x=u*8+((row*2+k)%2)*.5;const a=fraction(x)-.5,b=fraction(y),d=Math.hypot(a,(b-.05)*.62),h=d<.5?1-(d/.5)**4*.7-.5*(1-b)*.6:0;if(h>best){best=h;shade=random(Math.floor(x)%8,row%8*2+k)}}return [clamp(best*1.2-.1),best,.75+.3*best+.18*(shade-.5)]
 }},
 carbon:{colors:['#2b2d31','#0c0d0f'],rough:.32,second:.32,size:.02,relief:.02,at(u,v){
  const n=8,i=Math.floor(u*n),j=Math.floor(v*n),along=((i+j)%4)<2,x=fraction(along?v*n:u*n),round=Math.sin(Math.PI*x)
  return [along?.35+.65*round:.15+.35*round,round,1]
 }},
 // Machines and nature
 solar:{colors:['#16265c','#b9c2cf'],rough:.16,second:.38,size:.32,relief:.002,detail:1024,at(u,v){
  // Dark cells with cut corners on a pale sheet, thin silver fingers across them and three wider strips along them.
  const n=2,x=fraction(u*n),y=fraction(v*n),i=Math.floor(u*n),j=Math.floor(v*n),a=Math.abs(x-.5),b=Math.abs(y-.5),cell=step(.004,0,Math.max(a,b,(a+b)*.515)-.482),strip=Math.max(step(.011,.007,Math.abs(a-.27)),step(.011,.007,a)),finger=.17*step(.3,.12,Math.abs(fraction(y*26)-.5)),crystal=noise(u,v,11,11)*.5+noise(u,v,31,31)*.5
  return [cell*(1-strip)*(1-finger),cell*.6+.4*strip*cell,cell?.74+.34*random(i,j)+.34*(crystal-.5):1]
 }},
 lava:{colors:['#ff5a0a','#120d0b'],rough:.9,second:.95,size:6,relief:.03,at(u,v){
  // Black plates of crust float on the melt, which shines through the gaps. With glow only the gaps give light.
  const warp=.05*(noise(u,v,6,6)-.5),n=6,a=(u+warp)*n,b=(v+.05*(noise(v,u,6,6)-.5))*n,I=Math.floor(a),J=Math.floor(b);let near=9,next=9;for(let j=J-1;j<=J+1;j++)for(let i=I-1;i<=I+1;i++){const p=((i%n)+n)%n,q=((j%n)+n)%n,d=Math.hypot(a-i-random(p+3,q),b-j-random(p+43,q));if(d<near){next=near;near=d}else if(d<next)next=d}
  const gap=next-near+.2*(noise(u,v,25,25)-.5)+.1*(noise(u,v,80,80)-.5),hot=step(.2,.02,gap),fine=.3*step(.62,.8,noise(u,v,40,40));return [clamp(hot+fine*step(.4,.1,gap)),.75*(1-hot)+.25*noise(u,v,60,60)*(1-hot),.55+.45*hot+.5*(noise(u,v,50,50)-.4)*(1-hot)]
 }},
 rock:{colors:['#8d857a','#4b453f'],rough:.94,size:2,relief:.05,detail:1024,at(u,v){
  // Broken natural stone: worn faces, long cracks and coarse grain.
  const a=u+.09*(noise(u,v,5,5)-.5),b=v+.09*(noise(v,u,5,5)-.5),ridge=(p,q)=>1-Math.abs(noise(a,b,p,q)*2-1),broad=noise(a,b,3,4),crack=Math.max(step(.93,.995,ridge(5,3)),.8*step(.94,.995,ridge(9,14)),.5*step(.95,1,ridge(27,21))),face=.45*ridge(4,6)+.3*ridge(11,8)+.15*noise(a,b,44,44)+.1*noise(u,v,130,130)
  return [clamp(.25+.5*broad+.7*(face-.45)-.7*crack),face*(1-.55*crack),.74+.42*face+.22*(noise(u,v,170,170)-.5)-.3*crack]
 }},
 hide:{colors:['#5f6b45','#2a2e20'],rough:.62,second:.85,size:.16,relief:.05,at(u,v){
  // The back of a reptile: rows of uneven plates, each with a keel along the middle and a dark seam around it.
  const n=10,m=8,row=Math.floor(v*n),k=((row%n)+n)%n,o=(k%2)*.5;let near=9,next=9,mid=0,id=0;for(let j=row-1;j<=row+1;j++){const q=((j%n)+n)%n,s=(q%2)*.5,x=u*m-s;for(let i=Math.floor(x)-1;i<=Math.floor(x)+1;i++){const p=((i%m)+m)%m,dx=x-i-.5-.34*(random(p,q)-.5),dy=(v*n-j-.5-.3*(random(p+21,q)-.5))*.92,d=Math.hypot(dx,dy);if(d<near){next=near;near=d;mid=Math.abs(dx);id=random(p+9,q+4)}else if(d<next)next=d}}
  const body=step(.02,.16,next-near),keel=step(.16,0,mid);return [body*(.72+.28*id),body*(.62+.38*keel),.66+.36*id+.16*keel+.2*(noise(u,v,70,70)-.5)]
 }},
 salmon:{colors:['#f08a55','#f8dcc4'],rough:.34,second:.42,size:.05,relief:.008,at(u,v){
  // The flesh of a fish: bowed layers with pale fat between them, soft on one side and sharp on the other.
  const bow=u*4+.55*Math.abs(fraction(v)*2-1)**1.6+.1*(noise(u,v,4,4)-.5)+.03*(noise(u,v,17,17)-.5),x=fraction(bow),fat=Math.max(step(.8,.97,x)*step(1,.985,x),.0),grain=noise(u,v,60,9)*.6+noise(u,v,120,30)*.4;return [1-.9*fat,.8-.5*fat+.15*grain,.88+.2*(grain-.5)+.12*noise(u,v,5,5)]
 }},
 // Building
 plaster:{colors:['#e6e0d4','#c9c1b1'],rough:.95,size:1.2,relief:.0013,at(u,v){
  const a=u+.05*(noise(u,v,4,4)-.5),b=v+.05*(noise(v,u,4,4)-.5),broad=noise(a,b,3,3),stroke=noise(a,b,22,7),grain=noise(u,v,230,230),h=.5*stroke+.2*noise(a,b,60,48)+.3*grain;return [clamp(.45+.4*broad+.25*stroke),h,.95+.05*broad+.05*(grain-.5)]
 }},
 masonry:{colors:['#9a9184','#6f695f'],rough:.92,size:1.6,relief:.05,at(u,v){
  const rows=6,j=Math.floor(v*rows),n=[4,3,5,4,3,5][((j%rows)+rows)%rows],x=u*n+.37*j,i=Math.floor(x),k=((i%n)+n)%n,wob=.012*(noise(u,v,24,24)-.5)+.006*(noise(u,v,70,70)-.5),edge=border(fraction(x),fraction(v*rows),1/n,1/rows)-.008+wob,body=step(0,.012,edge),face=noise(u,v,17,17)*.5+noise(u,v,60,60)*.3
  return [body*(.7+.3*random(k,j)),body*(.55+.25*random(k+7,j)+.3*face),body?.7+.36*random(k+3,j)+.22*(face-.4):.8+.2*noise(u,v,90,90)]
 }},
 cobbles:{colors:['#84817c','#3b3833'],rough:.8,second:.97,size:1,relief:.05,at(u,v){
  const n=8,row=Math.floor(v*n),x=u*n+(row%2)*.5,i=((Math.floor(x)%n)+n)%n,a=fraction(x)-.5+.05*(noise(u,v,20,20)-.5),b=fraction(v*n)-.5+.05*(noise(v,u,20,20)-.5),d=(Math.abs(a)**4+Math.abs(b)**4)**.25/.47,body=step(1,.9,d);return [body,body*(1-.5*clamp(d)**4)*(.85+.15*noise(u,v,40,40)),.68+.4*random(i,row)*body+.14*(noise(u,v,90,90)-.5)]
 }},
 shingles:{colors:['#6d4438','#2c1c18'],rough:.9,size:1,relief:.04,at(u,v){
  const n=8,m=6,row=Math.floor(v*n),x=u*m+(row%2)*.5,i=((Math.floor(x)%m)+m)%m,y=fraction(v*n),gap=Math.min(fraction(x),1-fraction(x))/m,body=step(.001,.005,gap)*step(0,.05,y);return [body,body*(1-.75*y)+.05*noise(u,v,120,120),.62+.42*random(i,row)+.22*(noise(u,v,120,120)-.5)]
 }},
 herringbone:{colors:['#a87a4c','#3d281a'],rough:.45,size:.8,relief:.006,detail:1024,at(u,v){
  // Blocks of 1 by 4 in steps. A block lies flat or stands, depending on the place in the group of eight.
  const n=16,x=u*n,y=v*n,i=Math.floor(x),j=Math.floor(y),k=(((i-j)%8)+8)%8,flat=k<4,along=flat?k+fraction(x):7-k+fraction(y),across=flat?fraction(y):fraction(x),key=flat?random(((i-k)%n+n)%n,(j%n+n)%n):random((i%n+n)%n+31,((j-(7-k))%n+n)%n),edge=Math.min(along,4-along,across,1-across),body=step(.012,.05,edge)
  const grain=noise(flat?u:v,flat?v:u,7,150)*.6+noise(flat?u:v,flat?v:u,19,330)*.4;return [body*(.86+.14*grain),body,.66+.42*key+.24*(grain-.5)]
 }},
 hexagons:{colors:['#e2e0da','#8b8983'],rough:.25,second:.92,size:.5,relief:.008,at(u,v){
  const m=5,n=6,x=u*m,y=v*n,row=Math.floor(y);let near=9,next=9,id=0;for(let j=row-1;j<=row+1;j++){const o=((j%2)+2)%2*.5;for(let q=Math.floor(x-o)-1;q<=Math.floor(x-o)+1;q++){const d=Math.hypot(x-o-q-.5,(y-j-.5)*.866);if(d<near){next=near;near=d;id=random(((q%m)+m)%m,((j%n)+n)%n)}else if(d<next)next=d}}
  const body=step(.03,.06,next-near);return [body,body,.9+.14*id*body+.04*(noise(u,v,70,70)-.5)]
 }},
 cracks:{colors:['#b9a582','#3a2d20'],rough:.95,size:.6,relief:.05,at(u,v){
  const n=7,a=(u+.03*(noise(u,v,9,9)-.5))*n,b=(v+.03*(noise(v,u,9,9)-.5))*n,I=Math.floor(a),J=Math.floor(b);let near=9,next=9,id=0;for(let j=J-1;j<=J+1;j++)for(let i=I-1;i<=I+1;i++){const p=((i%n)+n)%n,q=((j%n)+n)%n,d=Math.hypot(a-i-random(p,q),b-j-random(p+40,q));if(d<near){next=near;near=d;id=random(p,q+40)}else if(d<next)next=d}
  const body=step(.01,.09,next-near);return [body,body*(.8+.2*step(0,.4,next-near)),.84+.16*id+.16*(noise(u,v,60,60)-.5)]
 }},
 cork:{colors:['#c79a68','#6a4527'],rough:.93,size:.12,relief:.02,at(u,v){
  const a=u+.03*(noise(u,v,14,14)-.5),b=v+.03*(noise(v,u,14,14)-.5),n=.5*noise(a,b,22,22)+.3*noise(a,b,47,47)+.2*noise(a,b,95,95),dark=step(.66,.76,noise(a+.3,b,26,19)*.7+noise(u,v,70,70)*.3);return [1-dark*.85,.6*n+.3*(1-dark),.78+.4*n]
 }},
 // Cloth
 canvas:{colors:['#6f6a55','#4f4b3c'],rough:.95,size:.04,relief:.04,at(u,v){
  const n=32,i=Math.floor(u*n),j=Math.floor(v*n),over=(i+j)%2===0,x=fraction(u*n),y=fraction(v*n),round=Math.sin(pi*(over?x:y)),along=Math.sin(pi*(over?y:x));return [.4+.6*round,.25+.5*round+.25*along,.74+.26*round+.16*(random(over?i:j,over?1:2)-.5)+.08*(noise(u,v,120,120)-.5)]
 }},
 nylon:{colors:['#2f4a63','#1b2c3c'],rough:.62,size:.03,relief:.02,at(u,v){
  // Ripstop: a fine weave with a stronger thread every few millimeters.
  const n=48,x=fraction(u*n),y=fraction(v*n),i=Math.floor(u*n),j=Math.floor(v*n),over=(i+j)%2===0,round=Math.sin(pi*(over?x:y)),rib=i%12===0||j%12===0?1:0;return [.45+.55*round,.3*round+.6*rib,.82+.14*round+.12*rib+.06*(noise(u,v,20,20)-.5)]
 }},
 corduroy:{colors:['#8a5a34','#4a2d18'],rough:.95,size:.04,relief:.07,at(u,v){
  const x=fraction(u*12),h=Math.sin(pi*x)**.7,pile=noise(u,v,130,60);return [clamp(h*1.15),h,.62+.36*h+.2*(pile-.5)*h]
 }},
 tweed:{colors:['#7c705c','#3c3a38'],rough:.97,size:.08,relief:.035,at(u,v){
  const n=48,i=Math.floor(u*n),j=Math.floor(v*n),turn=Math.floor(u*4)%2?1:-1,over=(((i*turn+j)%4)+4)%4<2,x=fraction(u*n),y=fraction(v*n),round=Math.sin(pi*(over?x:y)),fleck=random(i+3,j+5)>.95?.35:0;return [over?.9:.12,.4+.6*round,.66+.3*round+.22*(random(i,j)-.5)+fleck]
 }},
 felt:{colors:['#7b8187','#5c6166'],rough:1,size:.1,relief:.012,at(u,v){
  const a=u+.05*(noise(u,v,13,13)-.5),b=v+.05*(noise(v,u,13,13)-.5),n=.4*noise(a,b,30,90)+.35*noise(a,b,90,30)+.25*noise(a,b,150,150);return [clamp(n*1.5-.2),n,.86+.28*(n-.5)]
 }},
 carpet:{colors:['#8c3f38','#5a2521'],rough:1,size:.12,relief:.06,at(u,v){
  const n=30,i=Math.floor(u*n),j=Math.floor(v*n),a=fraction(u*n)-.5+.3*(random(i,j)-.5),b=fraction(v*n)-.5+.3*(random(i+9,j)-.5),h=clamp(1.1-Math.hypot(a,b)*1.7);return [.35+.65*h,h,.6+.42*h+.22*(random(i,j+7)-.5)]
 }},
 // Plates and grips
 treadplate:{colors:['#b9bec4','#a2a8ae'],rough:.42,size:.12,relief:.05,at(u,v){
  const n=4,i=Math.floor(u*n*2),j=Math.floor(v*n*2),a=fraction(u*n*2)-.5,b=fraction(v*n*2)-.5,s=(i+j)%2?1:-1,l=(a+s*b)*.7071,w=(a-s*b)*.7071,h=step(1,.72,Math.hypot(l/.56,w/.17));return [.35+.65*h,h,.84+.2*h+.08*(noise(u,v,60,60)-.5)]
 }},
 knurl:{colors:['#c3c7cc','#5d6167'],rough:.36,size:.012,relief:.12,at(u,v){
  const n=8,a=fraction((u+v)*n),b=fraction((u-v)*n+n),h=Math.min(1-Math.abs(a*2-1),1-Math.abs(b*2-1));return [clamp(h*2.4),h,.72+.34*h]
 }}
}
const channels=hex=>[1,3,5].map(i=>linear[parseInt(hex.slice(i,i+2),16)])
const encode=x=>Math.round(255*(x<=.0031308?12.92*x:1.055*x**(1/2.4)-.055))
function drawPattern(given){return recall('pattern:'+JSON.stringify(given),()=>paintPattern(given))}
function paintPattern({style,color,second,size=patterns[style].detail||512,rough}){
 const {at,relief,second:roughSecond,rough:usual}=patterns[style],a=channels(color),b=channels(second),main=rough??usual,other=roughSecond??main
 const rgb=Buffer.alloc(size*size*3),surface=Buffer.alloc(size*size*3,255),height=new Float32Array(size*size)
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  const sum=[0,0,0]
  let tall=0,share=0
  for(const [dx,dy] of [[.25,.25],[.75,.25],[.25,.75],[.75,.75]]){
   const [mix,h,shade]=at((x+dx)/size,(y+dy)/size)
   tall+=h/4;share+=mix/4
   for(let c=0;c<3;c++)sum[c]+=(b[c]+(a[c]-b[c])*mix)*shade/4
  }
  const i=y*size+x
  height[i]=tall
  for(let c=0;c<3;c++)rgb[3*i+c]=encode(clamp(sum[c]))
  surface[3*i+1]=Math.round(255*(other+(main-other)*share))
 }
 const result={color:{width:size,height:size,rgb},surface:{width:size,height:size,rgb:surface}}
 if(relief){
  const bytes=Buffer.alloc(size*size*3),scale=relief*size/2
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
   // Green points up in the image, so height that grows downward tilts the normal up.
   const dx=(height[y*size+(x+size-1)%size]-height[y*size+(x+1)%size])*scale,dy=(height[(y+1)%size*size+x]-height[(y+size-1)%size*size+x])*scale,s=127.5/Math.hypot(dx,dy,1),i=3*(y*size+x)
   bytes[i]=Math.round(127.5+dx*s);bytes[i+1]=Math.round(127.5+dy*s);bytes[i+2]=Math.round(127.5+s)
  }
  result.normal={width:size,height:size,rgb:bytes}
 }
 return result
}

// --- Maps of one material ------------------------------------------------------
const kept=new Map()
function keep(key,make){
 if(kept.has(key))return kept.get(key)
 if(kept.size>=48)kept.delete(kept.keys().next().value)
 const value=make()
 kept.set(key,value)
 return value
}
// Where the pictures of a scene come from. A painted one is used as it is, without packing it into a file and unpacking it again.
const origins=new WeakMap(),drawnFiles=new WeakMap()
export const rememberOrigin=(images,map)=>origins.set(images,map)
const file=(images,name)=>{const made=origins.get(images)?.get(name);if(made?.pixels){if(!drawnFiles.has(made))drawnFiles.set(made,{...made.pixels()});return drawnFiles.get(made)}return packed(images,name)}
const packed=(images,name)=>keep('file:'+name+':'+images[name].length+':'+images[name].slice(-64),()=>{const data=Buffer.from(images[name],'base64');return {data,...decodeImage(data)}})
// glTF keeps roughness in green and metalness in blue of one image.
function packSurface(rough,metal){
 const {width,height}=rough||metal,rgb=Buffer.alloc(width*height*3,255)
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){
  const i=3*(y*width+x)
  if(rough)rgb[i+1]=rough.rgb[i+1]
  if(metal)rgb[i+2]=rough?metal.rgb[3*(Math.floor(y*metal.height/height)*metal.width+Math.floor(x*metal.width/width))]:metal.rgb[i]
 }
 return {width,height,rgb}
}
export const hasMaps=settings=>Boolean(settings&&(settings.image||settings.normal||settings.roughness||settings.metalness||settings.pattern))
// Pixels for the color, the normal and the combined roughness and metalness of a material.
const perImages=new WeakMap()
export function materialMaps(settings,images){
 const {image,normal,roughness,metalness,pattern}=settings,key='maps:'+JSON.stringify([image,normal,roughness,metalness,pattern])
 // Two models may use one name for different pictures, so the maps are kept for each set of images.
 const own=images?(perImages.has(images)||perImages.set(images,new Map()),perImages.get(images)):null,hold=own?(name,make)=>{if(!own.has(name))own.set(name,make());return own.get(name)}:keep
 return hold(key,()=>{
  const out=pattern?{...drawPattern(pattern)}:{}
  if(image)out.color=file(images,image)
  if(normal)out.normal=file(images,normal)
  if(roughness||metalness)out.surface=packSurface(roughness&&file(images,roughness),metalness&&file(images,metalness))
  return out
 })
}
const samplers=new WeakMap()
export function samplerOf(pixels,color){
 if(!pixels)return null
 if(!samplers.has(pixels))samplers.set(pixels,makeMap(pixels,color))
 return samplers.get(pixels)
}
export function encoded(pixels){
 if(pixels.data)return {data:pixels.data,mimeType:mimeOf(pixels.data)}
 pixels.data=png(pixels.width,pixels.height,pixels.rgb)
 return {data:pixels.data,mimeType:'image/png'}
}
