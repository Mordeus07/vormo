import {add,size,sub} from './surfaces.js'

// A smooth cubic curve through points, as control points and knots.
export function hermite(points,closed,given){
 const n=points.length,at=given?given.map(x=>x-given[0]):[0]
 if(!given)for(let i=1;i<n;i++)at.push(at.at(-1)+size(sub(points[i],points[i-1])))
 const total=at.at(-1),knots=at.map(x=>x/total),slope=(a,b)=>sub(points[b],points[a]).map(x=>x/(at[b]-at[a]))
 const tangents=points.map((_,i)=>{
  if(n===2)return slope(0,1)
  let before,after,left,right
  if(i===0||i===n-1){
   if(!closed){
    // End of an open curve: continue the bend of the first two spans.
    const [a,b,c]=i?[n-1,n-2,n-3]:[0,1,2],one=slope(Math.min(a,b),Math.max(a,b)),two=slope(Math.min(b,c),Math.max(b,c)),h1=Math.abs(at[b]-at[a]),h2=Math.abs(at[c]-at[b])
    return one.map((x,k)=>x+(x-two[k])*h1/(h1+h2))
   }
   before=slope(n-2,n-1);after=slope(0,1);left=at[n-1]-at[n-2];right=at[1]
  }else{before=slope(i-1,i);after=slope(i,i+1);left=at[i]-at[i-1];right=at[i+1]-at[i]}
  return before.map((x,k)=>(x*right+after[k]*left)/(left+right))
 })
 const control=[points[0]]
 for(let i=0;i<n-1;i++){const h=(at[i+1]-at[i])/3;control.push(add(points[i],tangents[i],h),add(points[i+1],tangents[i+1],-h))}
 control.push(points[n-1])
 return {control,knots}
}
