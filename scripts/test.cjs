// Runs the suites, then the verifiers that read exported GLBs. Pass names to run a subset.
const fs=require('node:fs')
const path=require('node:path')
const pool=require('./pool.cjs')

const root=path.resolve(__dirname,'..'),wanted=process.argv.slice(2)
const pick=name=>!wanted.length||wanted.some(word=>name.includes(word))
const suites=fs.readdirSync(path.join(root,'test')).filter(name=>name.endsWith('.cjs')&&pick(name)).map(name=>({name:name.slice(0,-4),args:[path.join(root,'test',name)]}))
const verifiers=fs.readdirSync(path.join(root,'test/verify')).map(name=>name.replace(/\.js$/,'')).filter(pick)
 .map(name=>({name,args:[path.join(root,'dist/verify',name+'.cjs'),path.join(root,'dist/examples')]}))
// Long suites first, so that the last worker does not wait on one of them.
const slow=['test-sculpt','test-clearance','verify-clearance','test-corrective']
pool([...suites,...verifiers].sort((a,b)=>(slow.includes(b.name)?1:0)-(slow.includes(a.name)?1:0))).then(results=>{
 const failed=results.filter(result=>result.code)
 console.log(failed.length?failed.length+' of '+results.length+' failed':'All '+results.length+' passed')
 if(failed.length)process.exitCode=1
})
