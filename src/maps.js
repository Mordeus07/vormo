import {decodeJPEG} from './jpeg.js'
import {decodePNG,linear} from './images.js'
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
const fraction=x=>x-Math.floor(x)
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
 marble:{colors:['#eceae6','#6f7479'],rough:.18,size:1,relief:0,at(u,v){
  const swirl=noise(u,v,3,3)+.5*noise(u,v,7,7)+.25*noise(u,v,15,15)+.12*noise(u,v,31,31)
  const vein=1-Math.abs(Math.sin(Math.PI*(u+2*v+1.6*swirl))),thin=1-Math.abs(Math.sin(Math.PI*(3*u-v+2.6*swirl)))
  return [1-clamp(.85*vein**9*noise(u,v,5,5)*1.5+.4*thin**24),0,.95+.05*noise(u,v,4,4)]
 }},
 leather:{colors:['#6b4128','#3a2114'],rough:.55,second:.7,size:.1,relief:.012,at(u,v){
  const [a,b]=cells(u,v,22),ridge=step(0,.32,b-a)
  return [.35+.65*ridge,.85*ridge+.15*noise(u,v,90,90),.9+.1*noise(u,v,6,6)]
 }},
 hammered:{colors:['#c98f5a','#c98f5a'],rough:.28,second:.28,metal:1,size:.12,relief:.012,at(u,v){
  const [a]=cells(u,v,7)
  return [1,Math.min(1,a*a*1.6),1]
 }},
 carbon:{colors:['#2b2d31','#0c0d0f'],rough:.32,second:.32,size:.02,relief:.02,at(u,v){
  const n=8,i=Math.floor(u*n),j=Math.floor(v*n),along=((i+j)%4)<2,x=fraction(along?v*n:u*n),round=Math.sin(Math.PI*x)
  return [along?.35+.65*round:.15+.35*round,round,1]
 }}
}
const channels=hex=>[1,3,5].map(i=>linear[parseInt(hex.slice(i,i+2),16)])
const encode=x=>Math.round(255*(x<=.0031308?12.92*x:1.055*x**(1/2.4)-.055))
function drawPattern({style,color,second,size=512,rough}){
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
const file=(images,name)=>keep('file:'+name+':'+images[name].length+':'+images[name].slice(-64),()=>{const data=Buffer.from(images[name],'base64');return {data,...decodeImage(data)}})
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
export function materialMaps(settings,images){
 const {image,normal,roughness,metalness,pattern}=settings,key='maps:'+JSON.stringify([image,normal,roughness,metalness,pattern])
 return keep(key+Object.keys(images||{}).length,()=>{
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
