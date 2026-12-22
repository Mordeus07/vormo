// A tree of boxes over triangles, split by surface area. Everything lives in flat arrays that threads can share.
const bins=16
export function buildTree(tri){
 if(!tri.length)return {bounds:Float32Array.from([1,1,1,-1,-1,-1]),links:Int32Array.from([0,1]),order:new Uint32Array(0)}
 const count=tri.length/9,order=new Uint32Array(count),lo=new Float32Array(3*count),hi=new Float32Array(3*count)
 for(let i=0;i<count;i++){
  order[i]=i
  for(let k=0;k<3;k++){
   const a=tri[9*i+k],b=tri[9*i+3+k],c=tri[9*i+6+k]
   lo[3*i+k]=Math.min(a,b,c);hi[3*i+k]=Math.max(a,b,c)
  }
 }
 // Per node: min xyz, max xyz. links: left child or first triangle, triangle count (0 for inner nodes).
 const bounds=new Float32Array(12*Math.max(1,count)),links=new Int32Array(4*Math.max(1,count))
 let used=1
 const measure=(node,start,end)=>{
  let a=Infinity,b=Infinity,c=Infinity,d=-Infinity,e=-Infinity,f=-Infinity
  for(let i=start;i<end;i++){
   const t=3*order[i]
   if(lo[t]<a)a=lo[t];if(lo[t+1]<b)b=lo[t+1];if(lo[t+2]<c)c=lo[t+2]
   if(hi[t]>d)d=hi[t];if(hi[t+1]>e)e=hi[t+1];if(hi[t+2]>f)f=hi[t+2]
  }
  bounds.set([a,b,c,d,e,f],6*node)
 }
 const area=b=>{const x=b[3]-b[0],y=b[4]-b[1],z=b[5]-b[2];return x<0?0:x*y+y*z+z*x}
 const boxes=Array.from({length:bins},()=>new Float64Array(6)),amount=new Int32Array(bins),right=new Float64Array(bins),merge=new Float64Array(6)
 const reset=b=>{b[0]=b[1]=b[2]=Infinity;b[3]=b[4]=b[5]=-Infinity}
 const grow=(b,o)=>{for(let k=0;k<3;k++){if(o[k]<b[k])b[k]=o[k];if(o[k+3]>b[k+3])b[k+3]=o[k+3]}}
 const stack=[[0,0,count]]
 measure(0,0,count)
 while(stack.length){
  const [node,start,end]=stack.pop(),size=end-start
  const leaf=()=>{links[2*node]=start;links[2*node+1]=size}
  if(size<=2){leaf();continue}
  let bestCost=Infinity,bestAxis=-1,bestSplit=0,bestLow=0,bestScale=0
  for(let axis=0;axis<3;axis++){
   let min=Infinity,max=-Infinity
   for(let i=start;i<end;i++){const t=3*order[i]+axis,c=lo[t]+hi[t];if(c<min)min=c;if(c>max)max=c}
   if(!(max>min))continue
   const scale=bins*.9999/(max-min)
   for(let k=0;k<bins;k++){reset(boxes[k]);amount[k]=0}
   for(let i=start;i<end;i++){
    const t=3*order[i],k=((lo[t+axis]+hi[t+axis]-min)*scale)|0,b=boxes[k]
    amount[k]++
    for(let d=0;d<3;d++){if(lo[t+d]<b[d])b[d]=lo[t+d];if(hi[t+d]>b[d+3])b[d+3]=hi[t+d]}
   }
   reset(merge)
   let n=0
   for(let k=bins-1;k>0;k--){grow(merge,boxes[k]);n+=amount[k];right[k]=n?n*area(merge):Infinity}
   reset(merge);n=0
   for(let k=1;k<bins;k++){
    grow(merge,boxes[k-1]);n+=amount[k-1]
    const cost=n?n*area(merge)+right[k]:Infinity
    if(cost<bestCost){bestCost=cost;bestAxis=axis;bestSplit=k;bestLow=min;bestScale=scale}
   }
  }
  const whole=area(bounds.subarray(6*node,6*node+6))
  let middle
  if(bestAxis<0||size<=4&&bestCost>=(size-1)*whole){
   if(size<=8){leaf();continue}
   middle=(start+end)>>1
  }else{
   let i=start,j=end-1
   while(i<=j){
    const t=3*order[i]+bestAxis
    if((((lo[t]+hi[t]-bestLow)*bestScale)|0)<bestSplit)i++
    else{const swap=order[i];order[i]=order[j];order[j]=swap;j--}
   }
   middle=i
   if(middle===start||middle===end)middle=(start+end)>>1
  }
  const left=used;used+=2
  links[2*node]=left;links[2*node+1]=0
  measure(left,start,middle);measure(left+1,middle,end)
  stack.push([left,start,middle],[left+1,middle,end])
 }
 return {bounds:bounds.slice(0,6*used),links:links.slice(0,2*used),order}
}
