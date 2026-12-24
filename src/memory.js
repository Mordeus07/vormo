// Bodies, and the pictures of skin, coats and patterns, take seconds to make, and agents build the same ones again and again
// while they work on the rest of a model.
// The costly steps are kept in the folder for temporary files, under a name that stands for the exact order and this exact
// program. Any trouble with the files only means that the body is made anew. VORMO_NO_CACHE=1 turns this off.
import {createHash} from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import v8 from 'node:v8'

const folder=()=>path.join(os.tmpdir(),'vormo-cache'),most=700*1024*1024
let stamp=null
const program=()=>{if(stamp===null){try{const {size,mtimeMs}=fs.statSync(__filename);stamp=size+':'+mtimeMs}catch{stamp=''}}return stamp}
// A short name for any plain data, or null when it holds something that cannot be written down, which turns the memory off.
export function nameOf(...data){try{return createHash('sha256').update(v8.serialize(data)).digest('hex')}catch{return null}}
// One result that is made of plain data, such as a picture.
export function recall(key,run){if(key===null)return run();const memory=remember(key),made=memory.step(run);memory.close();return made}
export function remember(key){
 if(process.env.VORMO_NO_CACHE||!program())return {step:run=>run(),close(){}}
 const file=path.join(folder(),createHash('sha256').update(program()+'\n'+key).digest('hex').slice(0,40)+'.bin');let old=null
 try{old=v8.deserialize(fs.readFileSync(file));if(!Array.isArray(old))old=null;else fs.utimesSync(file,new Date(),new Date())}catch{old=null}
 const made=[];let at=0
 return {
  step(run){const i=at++;if(old)return i<old.length?old[i]:run();return made[i]=run()},
  close(){
   if(old||!made.length)return
   try{
    fs.mkdirSync(folder(),{recursive:true});const data=v8.serialize(made),part=file+'.'+process.pid+'.part';if(data.length>most/5)return;fs.writeFileSync(part,data);fs.renameSync(part,file)
    // The oldest bodies make room.
    const all=fs.readdirSync(folder()).filter(name=>name.endsWith('.bin')).map(name=>{const {size,mtimeMs}=fs.statSync(path.join(folder(),name));return {name,size,mtimeMs}}).sort((a,b)=>b.mtimeMs-a.mtimeMs);let sum=0;for(const {name,size} of all)if((sum+=size)>most)fs.unlinkSync(path.join(folder(),name))
   }catch{}
  }
 }
}
