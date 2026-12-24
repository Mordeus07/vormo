// The tree with four children per node that cast.wat reads, in memory that all threads share.
import code from './cast.wasm.js'

const areaSize=24576,threads=66
export function buildWide({bounds,links},tri,flagged){
 const count=Math.floor(tri.length/9);if(!count||typeof WebAssembly!=='object')return null
 // How many triangles lie below each node of the binary tree, and where they start.
 const total=links.length/2,amount=new Int32Array(total),first=new Int32Array(total);for(let i=total-1;i>=0;i--){if(links[2*i+1]){amount[i]=links[2*i+1];first[i]=links[2*i]}else if(links[2*i]){const l=links[2*i];amount[i]=amount[l]+amount[l+1];first[i]=Math.min(first[l],first[l+1])}}
 const nodes=[],packs=[],area=i=>{const b=6*i,x=bounds[b+3]-bounds[b],y=bounds[b+4]-bounds[b+1],z=bounds[b+5]-bounds[b+2];return x*y+y*z+z*x},leaf=i=>amount[i]<=4||links[2*i+1]>0
 const pack=i=>{const at=packs.length;for(let k=0;k<amount[i];k+=4)packs.push([first[i]+k,Math.min(4,amount[i]-k)]);return [at,packs.length-at]}
 // Open the largest children until there are four.
 const open=root=>{const list=leaf(root)?[root]:[links[2*root],links[2*root]+1];while(list.length<4){let best=-1,most=-1;list.forEach((n,k)=>{if(!leaf(n)&&area(n)>most){most=area(n);best=k}});if(best<0)break;const n=list[best];list.splice(best,1,links[2*n],links[2*n]+1)}return list}
 nodes.push(open(0));const table=[]
 for(let i=0;i<nodes.length;i++){const row=[];for(const n of nodes[i])if(leaf(n))row.push(n,...pack(n));else{row.push(n,nodes.length,0);nodes.push(open(n))}table.push(row)}
 const start=areaSize*threads+128,packAt=start+128*table.length,bytes=packAt+176*packs.length,pages=Math.ceil(bytes/65536);if(pages>65000)return null
 let memory;try{memory=new WebAssembly.Memory({initial:pages,maximum:pages,shared:true})}catch{return null}
 const f=new Float32Array(memory.buffer),n=new Int32Array(memory.buffer)
 table.forEach((row,i)=>{const o=(start+128*i)/4;for(let k=0;k<4;k++){const child=row[3*k];for(let c=0;c<3;c++){f[o+4*c+k]=child===undefined?1:bounds[6*child+c];f[o+12+4*c+k]=child===undefined?-1:bounds[6*child+3+c]}n[o+24+k]=row[3*k+1]??0;n[o+28+k]=child===undefined?-1:row[3*k+2]}})
 packs.forEach(([from,size],i)=>{const o=(packAt+176*i)/4;for(let k=0;k<4;k++){const has=k<size,t=9*(from+k);for(let c=0;c<3;c++){f[o+4*c+k]=has?tri[t+c]:0;f[o+12+4*c+k]=has?tri[t+3+c]-tri[t+c]:0;f[o+24+4*c+k]=has?tri[t+6+c]-tri[t+c]:0}n[o+36+k]=has?from+k:-1;n[o+40+k]=has&&flagged(from+k)?1:0}})
 return {memory,start,packAt}
}
let module
// Each thread takes a part of the memory of its own to work in.
export function openWide({memory,start,packAt}){
 module??=new WebAssembly.Module(Buffer.from(code,'base64'));const {exports:{init,cast}}=new WebAssembly.Instance(module,{m:{mem:memory}}),words=new Int32Array(memory.buffer),slot=Atomics.add(words,0,1);if(slot>=threads)return null
 init(start,packAt);const area=128+areaSize*slot;return {cast,area,list:words.subarray(area/4+16,area/4+16+256)}
}
