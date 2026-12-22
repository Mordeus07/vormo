import {inflateSync} from 'node:zlib'

export class ImageError extends Error{}
const need=(ok,message)=>{if(!ok)throw new ImageError(message)}

// Decode an 8-bit PNG into RGB bytes. Transparent pixels are blended over white.
export function decodePNG(data){
 need(data.length>33&&data.toString('latin1',1,4)==='PNG','The file is not a PNG image')
 let at=8,header,palette,alphas
 const parts=[]
 while(at+8<=data.length){
  const size=data.readUInt32BE(at),name=data.toString('latin1',at+4,at+8),body=data.subarray(at+8,at+8+size)
  if(name==='IHDR')header={width:body.readUInt32BE(0),height:body.readUInt32BE(4),depth:body[8],type:body[9],interlace:body[12]}
  else if(name==='PLTE')palette=body
  else if(name==='tRNS')alphas=body
  else if(name==='IDAT')parts.push(body)
  else if(name==='IEND')break
  at+=size+12
 }
 need(header&&parts.length,'The PNG has no image data')
 const {width,height,depth,type,interlace}=header,channels={0:1,2:3,3:1,4:2,6:4}[type]
 need(depth===8&&channels&&!interlace,'Save the image as an 8-bit PNG without interlacing')
 need(width>0&&height>0&&width<=4096&&height<=4096,'Images can be up to 4096 pixels on a side')
 const stride=width*channels
 let raw
 try{raw=inflateSync(Buffer.concat(parts),{maxOutputLength:(stride+1)*height})}catch{throw new ImageError('The PNG data is damaged')}
 need(raw.length===(stride+1)*height,'The PNG data is incomplete')
 const bytes=Buffer.alloc(stride*height),rgb=Buffer.alloc(width*height*3)
 for(let y=0;y<height;y++){
  const filter=raw[y*(stride+1)],row=y*stride,source=y*(stride+1)+1
  need(filter<=4,'The PNG data is damaged')
  for(let x=0;x<stride;x++){
   const left=x>=channels?bytes[row+x-channels]:0,up=y?bytes[row+x-stride]:0,corner=y&&x>=channels?bytes[row+x-stride-channels]:0
   let guess=0
   if(filter===1)guess=left
   else if(filter===2)guess=up
   else if(filter===3)guess=(left+up)>>1
   else if(filter===4){
    const p=left+up-corner,a=Math.abs(p-left),b=Math.abs(p-up),c=Math.abs(p-corner)
    guess=a<=b&&a<=c?left:b<=c?up:corner
   }
   bytes[row+x]=raw[source+x]+guess
  }
 }
 for(let i=0;i<width*height;i++){
  const k=i*channels
  let color,alpha=255
  if(type===3){
   const entry=bytes[k]
   need(palette&&entry*3+2<palette.length,'The PNG palette is incomplete')
   color=[palette[entry*3],palette[entry*3+1],palette[entry*3+2]];alpha=alphas?.[entry]??255
  }else if(type===0||type===4){color=[bytes[k],bytes[k],bytes[k]];if(type===4)alpha=bytes[k+1]}
  else{color=[bytes[k],bytes[k+1],bytes[k+2]];if(type===6)alpha=bytes[k+3]}
  for(let c=0;c<3;c++)rgb[3*i+c]=Math.round(color[c]*alpha/255+255-alpha)
 }
 return {width,height,rgb}
}
const linear=Float32Array.from({length:256},(_,i)=>{const v=i/255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4})
const decoded=new Map()
// Repeating bilinear lookup in linear color. v runs down the image, as in glTF.
export function imageSampler(base64){
 if(!decoded.has(base64)){
  if(decoded.size>=16)decoded.delete(decoded.keys().next().value)
  decoded.set(base64,decodePNG(Buffer.from(base64,'base64')))
 }
 const {width,height,rgb}=decoded.get(base64),wrap=(n,size)=>((n%size)+size)%size
 return (u,v,out)=>{
  const x=u*width-.5,y=v*height-.5,i=Math.floor(x),j=Math.floor(y),fx=x-i,fy=y-j
  const a=3*(wrap(j,height)*width+wrap(i,width)),b=3*(wrap(j,height)*width+wrap(i+1,width))
  const c=3*(wrap(j+1,height)*width+wrap(i,width)),d=3*(wrap(j+1,height)*width+wrap(i+1,width))
  for(let k=0;k<3;k++)out[k]=(linear[rgb[a+k]]*(1-fx)+linear[rgb[b+k]]*fx)*(1-fy)+(linear[rgb[c+k]]*(1-fx)+linear[rgb[d+k]]*fx)*fy
 }
}
// Read the file named by an image field and keep one copy per model.
export function readImage(s){
 const t=s.tok(),name=s.string('an image path'),{c}=s,found=c.options.readBytes?.(name,t.file)
 if(!found)s.fail('IMAGE','Cannot find '+name,'Put the PNG beside the source, or pass it in files when using MCP.',{},t)
 if(!c.images.has(found.id)){
  if(found.data.length>8*1024*1024||c.images.size>=16)s.fail('LIMIT','Image budget exceeded','Use at most 16 images of up to 8 MB.',{},t)
  try{decodePNG(found.data)}catch(error){
   if(!(error instanceof ImageError))throw error
   s.fail('IMAGE',error.message+' in '+name,'Export the picture again as a plain 8-bit PNG.',{},t)
  }
  c.images.set(found.id,found.data)
 }
 return found.id
}
