const {spawn}=require('node:child_process')
const os=require('node:os')

// Run node processes a few at a time. Each result keeps its full output.
module.exports=async function pool(jobs,limit=Math.max(1,Math.min(4,Math.floor(os.cpus().length/2)))){
 const results=[],queue=[...jobs.entries()]
 async function worker(){
  for(let next;(next=queue.shift());){
   const [index,job]=next,start=Date.now()
   results[index]=await new Promise(resolve=>{
    const child=spawn(process.execPath,job.args,{stdio:['ignore','pipe','pipe']})
    let out='',err=''
    child.stdout.on('data',data=>out+=data);child.stderr.on('data',data=>err+=data)
    child.on('close',code=>resolve({...job,code,out,err,seconds:(Date.now()-start)/1000}))
   })
   const {code,seconds,err}=results[index]
   console.log((code?'FAIL':'ok  ')+' '+job.name+' '+seconds.toFixed(1)+'s'+(code?'\n'+err.trim().slice(0,3000):''))
  }
 }
 await Promise.all(Array.from({length:Math.min(limit,jobs.length)},worker))
 return results
}
