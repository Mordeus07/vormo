// A tree of boxes over triangles, split by surface area. Everything lives in flat arrays that threads can share.
const bins=16
export function buildTree(tri){
 if(!tri.length)return {bounds:Float32Array.from([1,1,1,-1,-1,-1]),links:Int32Array.from([0,1]),order:new Uint32Array(0)}
 const count=tri.length/9,order=new Uint32Array(count),all=new Float32Array(6*count)
 for(let i=0;i<count;i++){
  order[i]=i
  for(let k=0;k<3;k++){
   const a=tri[9*i+k],b=tri[9*i+3+k],c=tri[9*i+6+k]
   all[6*i+k]=Math.min(a,b,c);all[6*i+3+k]=Math.max(a,b,c)
  }
 }
 // Per node: min xyz, max xyz. links: left child or first triangle, triangle count (0 for inner nodes).
 const bounds=new Float32Array(12*Math.max(1,count)),links=new Int32Array(4*Math.max(1,count))
 let used=1
 const measure=(node,start,end)=>{
  let a=Infinity,b=Infinity,c=Infinity,d=-Infinity,e=-Infinity,f=-Infinity
  for(let i=start;i<end;i++){
   const t=6*i
   if(all[t]<a)a=all[t];if(all[t+1]<b)b=all[t+1];if(all[t+2]<c)c=all[t+2]
   if(all[t+3]>d)d=all[t+3];if(all[t+4]>e)e=all[t+4];if(all[t+5]>f)f=all[t+5]
  }
  bounds.set([a,b,c,d,e,f],6*node)
 }
 const area=b=>{const x=b[3]-b[0],y=b[4]-b[1],z=b[5]-b[2];return x<0?0:x*y+y*z+z*x}
 // Bins of all three axes stand in one flat list: minimum and maximum of each, and how many triangles they hold.
 const box=new Float64Array(6*3*bins),amount=new Int32Array(3*bins),right=new Float64Array(bins),least=new Float64Array(3),most=new Float64Array(3),scale=new Float64Array(3)
 const stack=[[0,0,count]]
 measure(0,0,count)
 while(stack.length){
  const [node,start,end]=stack.pop(),size=end-start
  const leaf=()=>{links[2*node]=start;links[2*node+1]=size}
  if(size<=2){leaf();continue}
  let bestCost=Infinity,bestAxis=-1,bestSplit=0,bestLow=0,bestScale=0
  // Small groups need few bins, and there are very many of them.
  const nb=size<=5?3:size<=20?6:size<=160?10:bins
  least.fill(Infinity);most.fill(-Infinity)
  for(let i=start;i<end;i++){const t=6*i;for(let axis=0;axis<3;axis++){const c=all[t+axis]+all[t+3+axis];if(c<least[axis])least[axis]=c;if(c>most[axis])most[axis]=c}}
  for(let q=0;q<18*nb;q+=6){box[q]=box[q+1]=box[q+2]=Infinity;box[q+3]=box[q+4]=box[q+5]=-Infinity}
  for(let k=0;k<3*nb;k++)amount[k]=0
  for(let axis=0;axis<3;axis++)scale[axis]=most[axis]>least[axis]?nb*.9999/(most[axis]-least[axis]):0
  for(let i=start;i<end;i++){
   const t=6*i,a=all[t],b=all[t+1],c=all[t+2],d=all[t+3],e=all[t+4],f=all[t+5]
   for(let axis=0;axis<3;axis++){
    if(!scale[axis])continue
    const k=axis*nb+(((all[t+axis]+all[t+3+axis]-least[axis])*scale[axis])|0),q=6*k;amount[k]++
    if(a<box[q])box[q]=a;if(b<box[q+1])box[q+1]=b;if(c<box[q+2])box[q+2]=c;if(d>box[q+3])box[q+3]=d;if(e>box[q+4])box[q+4]=e;if(f>box[q+5])box[q+5]=f
   }
  }
  for(let axis=0;axis<3;axis++){
   if(!scale[axis])continue
   let n=0,a=Infinity,b=Infinity,c=Infinity,d=-Infinity,e=-Infinity,f=-Infinity
   for(let k=nb-1;k>0;k--){
    const m=axis*nb+k,q=6*m;if(amount[m]){if(box[q]<a)a=box[q];if(box[q+1]<b)b=box[q+1];if(box[q+2]<c)c=box[q+2];if(box[q+3]>d)d=box[q+3];if(box[q+4]>e)e=box[q+4];if(box[q+5]>f)f=box[q+5];n+=amount[m]}
    right[k]=n?n*((d-a)*(e-b)+(e-b)*(f-c)+(f-c)*(d-a)):Infinity
   }
   n=0;a=b=c=Infinity;d=e=f=-Infinity
   for(let k=1;k<nb;k++){
    const m=axis*nb+k-1,q=6*m;if(amount[m]){if(box[q]<a)a=box[q];if(box[q+1]<b)b=box[q+1];if(box[q+2]<c)c=box[q+2];if(box[q+3]>d)d=box[q+3];if(box[q+4]>e)e=box[q+4];if(box[q+5]>f)f=box[q+5];n+=amount[m]}
    const cost=n?n*((d-a)*(e-b)+(e-b)*(f-c)+(f-c)*(d-a))+right[k]:Infinity;if(cost<bestCost){bestCost=cost;bestAxis=axis;bestSplit=k;bestLow=least[axis];bestScale=scale[axis]}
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
    const t=6*i+bestAxis
    if((((all[t]+all[t+3]-bestLow)*bestScale)|0)<bestSplit)i++
    else{
     // The boxes move along with their triangles, so that every later pass reads them in a row.
     const swap=order[i];order[i]=order[j];order[j]=swap;for(let k=0,a=6*i,b=6*j;k<6;k++){const x=all[a+k];all[a+k]=all[b+k];all[b+k]=x}j--
    }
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
