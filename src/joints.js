import {easeProgress} from './easing.js'

export class RigError extends Error{
 constructor(message,details={}){super(message);this.details=details}
}
export function ensureRig(condition,message,details={}){
 if(!condition)throw new RigError(message,details)
}
export const jointProperty=joint=>joint.kind==='slide'?'distance':'angle'

export function jointValueAt(clip,joint,property,time){
 const track=clip.tracks.find(track=>track.joint===joint)?.keys
 if(!track)return 0
 for(let i=1;i<track.length;i++){
  const a=track[i-1],b=track[i]
  if(time<=b.time)return a[property]+(b[property]-a[property])*easeProgress(b.ease,(time-a.time)/(b.time-a.time))
 }
 return track.at(-1)[property]
}
