import * as T from 'three'
import {deflateSync,crc32} from 'node:zlib'
// Small deterministic CPU rasterizer for agents without a browser or GPU.
export function render(m,view='perspective'){
const w=640,h=500,rgba=Buffer.alloc((w*3+1)*h),depth=new Float32Array(w*h).fill(Infinity)
for(let y=0;y<h;y++)for(let x=0;x<w;x++){
let p=(w*3+1)*y+x*3+1,g=22+Math.round(21*y/h);rgba[p]=g;rgba[p+1]=g+4;rgba[p+2]=g+11
}
let box=m.box(m.root),center=box.getCenter(new T.Vector3()),size=box.getSize(new T.Vector3()).length()||1
let cam=new T.OrthographicCamera(-size*.69,size*.69,size*.54,-size*.54,.001,size*10+.1)
const axis=({front:[0,0,1],side:[1,0,0],top:[0,1,.00001],perspective:[.73,.49,1]})[view]||[.73,.49,1]
cam.position.set(...axis).multiplyScalar(size*2+.01).add(center);cam.lookAt(center);cam.updateMatrixWorld()
const vp=new T.Matrix4().multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse)
m.root.traverse(o=>{
if(!o.isMesh)return
let p=o.geometry.attributes.position,ix=o.geometry.index,mat=o.material,world=new T.Matrix4().multiplyMatrices(vp,o.matrixWorld)
let verts=Array.from({length:p.count},(_,i)=>{let v=new T.Vector3().fromBufferAttribute(p,i).applyMatrix4(world);v.x=(v.x+1)*w*.5;v.y=(1-v.y)*h*.5;return v})
let col=mat.color.clone().convertLinearToSRGB().toArray().map(x=>255*x)
for(let j=0;j<(ix||p).count;j+=3){
 let a=verts[ix?ix.getX(j):j],b=verts[ix?ix.getX(j+1):j+1],c=verts[ix?ix.getX(j+2):j+2]
 let dx=b.x-a.x,dy=b.y-a.y,sx=c.x-a.x,sy=c.y-a.y,det=dx*sy-dy*sx
 if(det>=-1e-8)continue
 let low=Math.max(0,Math.floor(Math.min(a.y,b.y,c.y))),high=Math.min(h-1,Math.ceil(Math.max(a.y,b.y,c.y)))
 let l=Math.max(0,Math.floor(Math.min(a.x,b.x,c.x))),r=Math.min(w-1,Math.ceil(Math.max(a.x,b.x,c.x)))
 const nx=(dy*(c.z-a.z)-sy*(b.z-a.z))*w*3.5,ny=(sx*(b.z-a.z)-dx*(c.z-a.z))*w*3.5
 let light=.52+.64*Math.max(0,(-nx*.36-ny*.68-det*.64)/Math.hypot(nx,ny,det))+mat.emissiveIntensity*.36
 for(let y=low;y<=high;y++)for(let x=l;x<=r;x++){
 const v=((x-a.x)*sy-(y-a.y)*sx)/det,u=((y-a.y)*dx-(x-a.x)*dy)/det
 if(u<0||v<0||u+v>1)continue
 const z=a.z+v*(b.z-a.z)+u*(c.z-a.z),k=y*w+x
 if(depth[k]<=z)continue
 depth[k]=z
 for(let t=0;t<3;t++)rgba[3*k+y+1+t]=Math.min(255,col[t]*light)
 }
}
})
const word=x=>{const a=Buffer.alloc(4);a.writeUInt32BE(x);return a}
function chunk(tag,data){const p=Buffer.concat([Buffer.from(tag),data]);return Buffer.concat([word(data.length),p,word(crc32(p))])}
return Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),chunk('IHDR',Buffer.concat([word(w),word(h),Buffer.from([8,2,0,0,0])])),chunk('IDAT',deflateSync(rgba)),chunk('IEND',Buffer.alloc(0))])
}
