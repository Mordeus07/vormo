import {mixValue,valueGap} from './values.js'

const curves={
 linear:{sample:t=>t,curvature:0},
 in:{sample:t=>t*t,curvature:2},
 out:{sample:t=>t*(2-t),curvature:2},
 inOut:{sample:t=>t*t*(3-2*t),curvature:6}
}
export const easings=Object.keys(curves)
export const easeProgress=(ease,t)=>curves[ease||'linear'].sample(t)
export const easeCurvature=ease=>curves[ease||'linear'].curvature

export function bakeEasedKeys(keys,property,maxSamples){
 const tolerance=property==='angle'||property==='turn'?.02:property==='value'?.002:.00002
 const samples=[keys[0]]
 for(let i=1;i<keys.length;i++){
  const start=keys[i-1],end=keys[i]
  const curvature=valueGap(property,start[property],end[property])*easeCurvature(end.ease)
  // Chord interpolation error is bounded by curvature * interval² / 8.
  const count=Math.max(1,Math.ceil(Math.sqrt(curvature/(8*tolerance))))
  if(samples.length+count>maxSamples)return null
  for(let j=1;j<count;j++){
   const t=j/count
   samples.push({time:start.time+(end.time-start.time)*t,[property]:mixValue(property,start[property],end[property],easeProgress(end.ease,t))})
  }
  samples.push(end)
 }
 return samples
}

