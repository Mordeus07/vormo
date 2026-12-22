import {Quaternion,Vector3} from 'three'
import {easeProgress} from './easing.js'
import {mixValue,restValue,valueGap} from './values.js'

export {mixValue,restValue,valueGap}

export class RigError extends Error{
 constructor(message,details={}){super(message);this.details=details}
}
export function ensureRig(condition,message,details={}){
 if(!condition)throw new RigError(message,details)
}
// What a key of each joint kind holds: an angle around its axis, a distance along it, a free rotation as a quaternion,
// a free movement, or a plain value that only drives shapes.
const properties={slide:'distance',ball:'turn',free:'offset',dial:'value'}
export const jointProperty=joint=>properties[joint.kind]||'angle'
export function jointValueAt(clip,joint,property,time){
 const track=clip.tracks.find(track=>track.joint===joint)?.keys
 if(!track)return restValue(property)
 let lo=1,hi=track.length
 while(lo<hi){const middle=(lo+hi)>>1;if(time<=track[middle].time)hi=middle;else lo=middle+1}
 if(lo<track.length){const from=track[lo-1],to=track[lo];return mixValue(property,from[property],to[property],easeProgress(to.ease,(time-from.time)/(to.time-from.time)))}
 return track.at(-1)[property]
}
const turn=new Quaternion(),axis=new Vector3()
// Local rotation and translation of a joint for a value.
export function jointMotion(joint,value){
 const property=jointProperty(joint)
 if(property==='angle')return {rotation:turn.setFromAxisAngle(axis.fromArray(joint.axis),value*Math.PI/180).toArray(),shift:[0,0,0]}
 if(property==='turn')return {rotation:value,shift:[0,0,0]}
 return {rotation:[0,0,0,1],shift:property==='distance'?joint.axis.map(x=>x*value):property==='offset'?value:[0,0,0]}
}
