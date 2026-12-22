// OpenVDB files, the format in which film programs and Blender exchange smoke. Only blocks that hold something are stored.
// Lengths are metres with Z up. Grids are 32-bit fog volumes without compression, in file version 224.
const u32=x=>{const b=Buffer.alloc(4);b.writeUInt32LE(x>>>0);return b},i64=x=>{const b=Buffer.alloc(8);b.writeBigInt64LE(BigInt(x));return b},f64=(...list)=>{const b=Buffer.alloc(8*list.length);list.forEach((x,i)=>b.writeDoubleLE(x,8*i));return b},text=s=>Buffer.concat([u32(Buffer.byteLength(s)),Buffer.from(s)])
const entry=(name,type,value)=>Buffer.concat([text(name),text(type),u32(value.length),value]),meta=list=>Buffer.concat([u32(list.length),...list])
const bits=(count,on)=>{const b=Buffer.alloc(count/8);for(const i of on)b[i>>3]|=1<<(i&7);return b}
const all=Buffer.from([6]) // every value follows, without a mask
function tree(value,[nx,ny,nz]){
 // Leaves of 8 cells, in nodes of 16 leaves, in nodes of 32 nodes, in a list of roots.
 const roots=new Map(),place=(map,key,make)=>{if(!map.has(key))map.set(key,make());return map.get(key)}
 for(let x=0;x<nx;x+=8)for(let y=0;y<ny;y+=8)for(let z=0;z<nz;z+=8){
  const data=Buffer.alloc(2048),on=[]
  for(let a=0;a<8;a++)for(let b=0;b<8;b++)for(let c=0;c<8;c++)if(x+a<nx&&y+b<ny&&z+c<nz){const q=value(x+a,y+b,z+c);if(q>0){const i=a*64+b*8+c;data.writeFloatLE(q,4*i);on.push(i)}}
  if(!on.length)continue
  const root=place(roots,[x>>12,y>>12,z>>12].join(),()=>({origin:[x>>12<<12,y>>12<<12,z>>12<<12],children:new Map()})),upper=((x>>7&31)<<10)+((y>>7&31)<<5)+(z>>7&31),node=place(root.children,upper,()=>new Map());node.set(((x>>3&15)<<8)+((y>>3&15)<<4)+(z>>3&15),{mask:bits(512,on),data})
 }
 const inOrder=map=>[...map].sort((a,b)=>a[0]-b[0]).map(([,node])=>node),shape=[u32(1),Buffer.alloc(4),u32(0),u32(roots.size)],values=[]
 for(const {origin,children} of roots.values()){
  const o=Buffer.alloc(12);origin.forEach((q,k)=>o.writeInt32LE(q,4*k));shape.push(o,bits(32768,children.keys()),Buffer.alloc(4096),all,Buffer.alloc(4*32768))
  for(const node of inOrder(children)){shape.push(bits(4096,node.keys()),Buffer.alloc(512),all,Buffer.alloc(4*4096));for(const leaf of inOrder(node)){shape.push(leaf.mask);values.push(leaf.mask,all,leaf.data)}}
 }
 return {shape:Buffer.concat(shape),values:Buffer.concat(values)}
}
// `grids` are {name, values}, all with the same `size`, `lo` and `cell` as in a scene with Y up.
export function vdb(grids,{size:[nx,ny,nz],lo,cell}){
 const head=[i64(0x56444220),u32(224),u32(10),u32(0),Buffer.from([1]),Buffer.from('7f0b2c4e-51d8-4c1e-9a63-0a5e9d4b7c11'),meta([entry('creator','string',Buffer.from('Vormo'))]),u32(grids.length)]
 let at=head.reduce((sum,b)=>sum+b.length,0);const out=[...head]
 for(const {name,values} of grids){
  // Turn Y up into Z up: the new second axis runs against the old third one.
  const {shape,values:blocks}=tree((x,y,z)=>values[((nz-1-y)*ny+z)*nx+x],[nx,nz,ny]),start=[lo[0]+cell/2,-(lo[2]+(nz-.5)*cell),lo[1]+cell/2]
  const label=Buffer.concat([text(name),text('Tree_float_5_4_3'),text('')]),each=x=>[x,x,x],body=Buffer.concat([u32(0),
   meta([entry('class','string',Buffer.from('fog volume')),entry('is_saved_as_half_float','bool',Buffer.from([0])),entry('name','string',Buffer.from(name))]),
   text('UniformScaleTranslateMap'),f64(...start,...each(cell),...each(cell),...each(1/cell),...each(1/cell**2),...each(.5/cell)),shape]),from=at+label.length+24
  out.push(label,i64(from),i64(from+body.length),i64(from+body.length+blocks.length),body,blocks);at=from+body.length+blocks.length
 }
 return Buffer.concat(out)
}
