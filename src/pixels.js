// PNG output and the repeating noise behind every procedural surface.
import {crc32,deflateSync} from 'node:zlib'
const word=x=>{const b=Buffer.alloc(4);b.writeUInt32BE(x);return b}
function chunk(name,data){
 const item=Buffer.concat([Buffer.from(name),data])
 return Buffer.concat([word(data.length),item,word(crc32(item))])
}
export function png(w,h,bytes){
 const stride=3*w+1,rows=Buffer.alloc(stride*h)
 for(let i=0;i<h;i++)rows.set(bytes.subarray(i*w*3,(i+1)*w*3),i*stride+1)
 return Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),chunk('IHDR',Buffer.concat([word(w),word(h),Buffer.from([8,2,0,0,0])])),chunk('IDAT',deflateSync(rows)),chunk('IEND',Buffer.alloc(0))])
}
export function hash(i,j){
 let h=Math.imul(i,374761393)^Math.imul(j,668265263)
 h=Math.imul(h^(h>>>13),1274126177)
 return ((h^(h>>>16))>>>0)/4294967296
}
const smooth=x=>x*x*(3-2*x)
export function noise(u,v,a,b){
 let x=(u-Math.floor(u))*a,y=(v-Math.floor(v))*b,i=Math.floor(x),j=Math.floor(y)
 x=smooth(x-i);y=smooth(y-j)
 let f=(i+1)%a,g=(j+1)%b
 return (hash(i,j)*(1-x)+hash(f,j)*x)*(1-y)+(hash(i,g)*(1-x)+hash(f,g)*x)*y
}
