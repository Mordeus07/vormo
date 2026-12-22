const path=require('path'),fs=require('fs')
process.chdir(__dirname)
;(async()=>{
 const b=await require('rollup').rollup({input:'main.js',external:id=>id.startsWith('node:'),plugins:[{name:'local',resolveId(id){if(id==='three')return path.resolve('../node_modules/three/build/three.module.js')}}]})
 const src=(await b.generate({format:'cjs'})).output[0].code
 fs.mkdirSync('../../outputs/N3-0.3',{recursive:true})
 fs.writeFileSync('../../outputs/N3-0.3/n3.cjs','/*'+fs.readFileSync('../node_modules/three/LICENSE','utf8')+'*/\n'+src)
})()


