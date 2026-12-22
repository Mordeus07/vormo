// A decoder for baseline and progressive JPEG images with 8-bit samples, following ITU-T T.81.
export class JpegError extends Error{}
const need=(ok,message)=>{if(!ok)throw new JpegError(message)}
const zigzag=Uint8Array.from([0,1,8,16,9,2,3,10,17,24,32,25,18,11,4,5,12,19,26,33,40,48,41,34,27,20,13,6,7,14,21,28,35,42,49,56,57,50,43,36,29,22,15,23,30,37,44,51,58,59,52,45,38,31,39,46,53,60,61,54,47,55,62,63])

// Codes of each length are consecutive, so a table of first codes is enough to decode.
function huffman(counts,symbols){
 const first=new Int32Array(17),offset=new Int32Array(17)
 let code=0,k=0
 for(let length=1;length<=16;length++){
  first[length]=code;offset[length]=k
  code+=counts[length-1];k+=counts[length-1];code<<=1
 }
 return {first,offset,counts,symbols}
}
function bitReader(data,start){
 let at=start,bits=0,held=0
 function bit(){
  if(!held){
   let byte=data[at++]
   if(byte===0xff){
    const next=data[at]
    if(next===0)at++
    else{at--;byte=0} // A marker ends the data. Zeros follow, as in a cut file.
   }
   bits=byte??0;held=8
  }
  return bits>>--held&1
 }
 return {
  bit,
  read(n){let v=0;while(n--)v=v<<1|bit();return v},
  signed(n){if(!n)return 0;let v=0;for(let k=n;k--;)v=v<<1|bit();return v<1<<n-1?v-(1<<n)+1:v},
  symbol({first,offset,counts,symbols}){
   let code=0
   for(let length=1;length<=16;length++){
    code=code<<1|bit()
    const index=code-first[length]
    if(index<counts[length-1])return symbols[offset[length]+index]
   }
   throw new JpegError('The JPEG data is damaged')
  },
  // Skip to the byte after the next restart marker.
  restart(){
   held=0
   while(at<data.length-1&&!(data[at]===0xff&&data[at+1]>=0xd0&&data[at+1]<=0xd7)){if(data[at]===0xff&&data[at+1]!==0&&data[at+1]!==0xff)return;at++}
   at+=2
  },
  end(){
   held=0
   while(at<data.length-1&&!(data[at]===0xff&&data[at+1]!==0&&data[at+1]!==0xff&&!(data[at+1]>=0xd0&&data[at+1]<=0xd7)))at++
   return at
  }
 }
}
function decodeScan(data,at,frame,parts,{from,to,high,low},interval){
 const bits=bitReader(data,at),{progressive}=frame
 let run=0
 // Each function decodes one 8x8 block into `c` at offset `o`.
 const baseline=(part,c,o)=>{
  c[o]=part.previous+=bits.signed(bits.symbol(part.dc))
  for(let k=1;k<64;){
   const s=bits.symbol(part.ac),size=s&15,skip=s>>4
   if(!size){if(skip<15)break;k+=16;continue}
   k+=skip
   if(k>63)break
   c[o+zigzag[k++]]=bits.signed(size)
  }
 }
 const dcFirst=(part,c,o)=>{c[o]=(part.previous+=bits.signed(bits.symbol(part.dc)))*(1<<low)}
 const dcNext=(part,c,o)=>{c[o]|=bits.bit()<<low}
 const acFirst=(part,c,o)=>{
  if(run){run--;return}
  for(let k=from;k<=to;){
   const s=bits.symbol(part.ac),size=s&15,skip=s>>4
   if(!size){
    if(skip<15){run=(1<<skip)-1+(skip?bits.read(skip):0);break}
    k+=16;continue
   }
   k+=skip
   if(k>63)break
   c[o+zigzag[k++]]=bits.signed(size)*(1<<low)
  }
 }
 const acNext=(part,c,o)=>{
  const step=1<<low
  let k=from
  const refine=i=>{if(bits.bit()&&!(Math.abs(c[i])&step))c[i]+=c[i]<0?-step:step}
  if(!run)for(;k<=to;k++){
   const s=bits.symbol(part.ac),size=s&15
   let skip=s>>4,value=0
   if(size)value=bits.bit()?step:-step
   else if(skip<15){run=(1<<skip)+(skip?bits.read(skip):0);break}
   for(;k<=to;k++){
    const i=o+zigzag[k]
    if(c[i])refine(i)
    else if(skip--===0){if(value)c[i]=value;break}
   }
  }
  if(run){
   for(;k<=to;k++){const i=o+zigzag[k];if(c[i])refine(i)}
   run--
  }
 }
 const block=!progressive?baseline:from===0?(high?dcNext:dcFirst):high?acNext:acFirst
 const single=parts.length===1,[only]=parts
 const total=single?Math.ceil(Math.ceil(frame.width*only.h/frame.h)/8)*Math.ceil(Math.ceil(frame.height*only.v/frame.v)/8):frame.across*frame.down
 const wide=single?Math.ceil(Math.ceil(frame.width*only.h/frame.h)/8):frame.across
 for(const part of parts)part.previous=0
 for(let unit=0;unit<total;unit++){
  if(interval&&unit&&unit%interval===0){bits.restart();run=0;for(const part of parts)part.previous=0}
  const x=unit%wide,y=Math.floor(unit/wide)
  if(single)block(only,only.coefficients,64*(y*only.stride+x))
  else for(const part of parts)for(let v=0;v<part.v;v++)for(let h=0;h<part.h;h++)
   block(part,part.coefficients,64*((y*part.v+v)*part.stride+x*part.h+h))
 }
 return bits.end()
}
const cosines=Float32Array.from({length:64},(_,i)=>{const x=i>>3,u=i&7;return Math.cos((2*x+1)*u*Math.PI/16)*(u?.5:Math.SQRT1_2/2)})
function samplesOf(part,table){
 const {coefficients,stride,rows}=part,width=stride*8,out=new Uint8ClampedArray(width*rows*8),middle=new Float32Array(64)
 for(let by=0;by<rows;by++)for(let bx=0;bx<stride;bx++){
  const o=64*(by*stride+bx)
  for(let v=0;v<8;v++)for(let x=0;x<8;x++){
   let sum=0
   for(let u=0;u<8;u++){const c=coefficients[o+8*v+u];if(c)sum+=c*table[8*v+u]*cosines[8*x+u]}
   middle[8*v+x]=sum
  }
  for(let x=0;x<8;x++)for(let y=0;y<8;y++){
   let sum=128
   for(let v=0;v<8;v++)sum+=middle[8*v+x]*cosines[8*y+v]
   out[(by*8+y)*width+bx*8+x]=sum
  }
 }
 return {data:out,width}
}
export function decodeJPEG(data,limit=4096){
 need(data[0]===0xff&&data[1]===0xd8,'The file is not a JPEG image')
 const tables=[],dc=[],ac=[]
 let at=2,frame,interval=0,adobe,scans=0
 while(at<data.length){
  if(data[at]!==0xff){at++;continue}
  const marker=data[at+1]
  if(marker===0xff){at++;continue}
  at+=2
  if(marker===0xd9)break
  if(marker===0||marker>=0xd0&&marker<=0xd8||marker===1)continue
  const size=data[at]<<8|data[at+1],end=at+size
  need(size>=2&&end<=data.length,'The JPEG data is incomplete')
  let p=at+2
  if(marker===0xdb)while(p<end){
   const info=data[p++],table=tables[info&15]=new Float32Array(64)
   for(let i=0;i<64;i++){table[zigzag[i]]=info>>4?data[p]<<8|data[p+1]:data[p];p+=info>>4?2:1}
  }else if(marker===0xc4)while(p<end){
   const info=data[p++],counts=data.subarray(p,p+16),total=counts.reduce((a,b)=>a+b,0)
   p+=16;(info>>4?ac:dc)[info&15]=huffman(counts,data.subarray(p,p+total));p+=total
  }else if(marker===0xdd)interval=data[p]<<8|data[p+1]
  else if(marker===0xee&&data.toString('latin1',p,p+5)==='Adobe')adobe=data[p+11]
  else if(marker>=0xc0&&marker<=0xc2){
   need(!frame,'The JPEG has more than one frame')
   need(data[p]===8,'Save the image as an 8-bit JPEG')
   const height=data[p+1]<<8|data[p+2],width=data[p+3]<<8|data[p+4],count=data[p+5],parts=[]
   need(width>0&&height>0&&width<=limit&&height<=limit,'Images can be up to '+limit+' pixels on a side')
   need(count===1||count===3,'Save the JPEG in RGB or grayscale')
   for(let i=0;i<count;i++){const o=p+6+3*i;parts.push({id:data[o],h:data[o+1]>>4,v:data[o+1]&15,table:data[o+2]})}
   need(parts.every(part=>part.h>=1&&part.h<=4&&part.v>=1&&part.v<=4),'The JPEG data is damaged')
   const h=Math.max(...parts.map(part=>part.h)),v=Math.max(...parts.map(part=>part.v)),across=Math.ceil(width/8/h),down=Math.ceil(height/8/v)
   for(const part of parts){part.stride=across*part.h;part.rows=down*part.v;part.coefficients=new Int32Array(64*part.stride*part.rows)}
   frame={width,height,h,v,across,down,parts,progressive:marker===0xc2}
  }else if(marker>=0xc3&&marker<=0xcf&&marker!==0xc8&&marker!==0xcc)need(false,'This kind of JPEG is not supported. Save it as a baseline or progressive JPEG')
  else if(marker===0xda){
   need(frame&&++scans<=200,'The JPEG data is damaged')
   const parts=[]
   for(let n=data[p++];n--;p+=2){
    const part=frame.parts.find(item=>item.id===data[p])
    need(part,'The JPEG data is damaged')
    part.dc=dc[data[p+1]>>4];part.ac=ac[data[p+1]&15];parts.push(part)
   }
   const scan={from:data[p],to:data[p+1],high:data[p+2]>>4,low:data[p+2]&15}
   need(parts.length&&scan.from<=scan.to&&scan.to<64,'The JPEG data is damaged')
   need(parts.every(part=>(scan.from>0||scan.high||part.dc)&&(scan.to===0||part.ac)),'The JPEG data is damaged')
   at=decodeScan(data,end,frame,parts,scan,interval);continue
  }
  at=end
 }
 need(frame&&scans,'The JPEG has no image data')
 const {width,height,parts}=frame,rgb=Buffer.alloc(width*height*3)
 const planes=parts.map(part=>{need(tables[part.table],'The JPEG data is damaged');return {...samplesOf(part,tables[part.table]),sx:part.h/frame.h,sy:part.v/frame.v}})
 // Color is stored at a lower resolution. Blend between its samples.
 const read=({data,width:stride,sx,sy},x,y)=>{
  if(sx===1&&sy===1)return data[y*stride+x]
  const rows=data.length/stride,u=Math.max(0,(x+.5)*sx-.5),v=Math.max(0,(y+.5)*sy-.5),i=Math.floor(u),j=Math.floor(v),fx=u-i,fy=v-j
  const i1=Math.min(Math.ceil(width*sx)-1,i+1),j1=Math.min(Math.ceil(height*sy)-1,rows-1,j+1),a=j*stride,b=j1*stride
  return (data[a+i]*(1-fx)+data[a+i1]*fx)*(1-fy)+(data[b+i]*(1-fx)+data[b+i1]*fx)*fy
 }
 const byte=x=>x<0?0:x>255?255:Math.round(x),direct=adobe===0
 for(let y=0,k=0;y<height;y++)for(let x=0;x<width;x++,k+=3){
  const first=read(planes[0],x,y)
  if(planes.length===1){rgb[k]=rgb[k+1]=rgb[k+2]=byte(first);continue}
  const cb=read(planes[1],x,y),cr=read(planes[2],x,y)
  if(direct){rgb[k]=byte(first);rgb[k+1]=byte(cb);rgb[k+2]=byte(cr);continue}
  rgb[k]=byte(first+1.402*(cr-128));rgb[k+1]=byte(first-.344136*(cb-128)-.714136*(cr-128));rgb[k+2]=byte(first+1.772*(cb-128))
 }
 return {width,height,rgb}
}
