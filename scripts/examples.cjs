// Builds every example, and the variants the verifiers read, into dist/examples.
const path=require('node:path')
const pool=require('./pool.cjs')

const root=path.resolve(__dirname,'..'),out=path.join(root,'dist/examples')
const quick=process.argv.includes('--quick')
const posed={popup:['deploy',2.1],reach:['trackEased',1.4],drawer:['pull',1.5],hinge:['openClose',1.3],limb:['flex',1.1],elbow:['flex',1.1],fox:['trot',0],friends:['greet',1.2],breeze:['stroll',.5],family:['chat',1.7],campfire:['burn',1],pour:['serve',1.3]}
const still=['table','speaker','worklight','enclosure','panel','bust','truck','fender','bottle','bracket','city','coupe','sneaker','kitchen','music']
const variants=[['popup','tall','payload=84mm'],['drawer','wide','travel=168mm'],['elbow','thick','girth=1.15']]
const job=(name,folder='',params=[])=>{
 const [clip,time]=posed[name]||[]
 return {name:(folder?folder+'/':'')+name,args:[path.join(root,'dist/vormo.cjs'),'build',path.join(root,'examples',name+'.vo3'),...params,
  ...(clip?['--clip='+clip,'--time='+time]:[]),'--quality='+(quick?'draft':'standard'),'--out='+path.join(out,folder)]}
}
pool([...Object.keys(posed),...still].map(name=>job(name)).concat(variants.map(([name,folder,param])=>job(name,folder,[param])))).then(results=>{
 if(results.some(result=>result.code))process.exitCode=1
})
