const path=require('node:path'),fs=require('node:fs')
process.chdir(__dirname)
async function main(){
 const manifold=require.resolve('manifold-3d')
 const wasm=fs.readFileSync(require.resolve('manifold-3d/manifold.wasm')).toString('base64')
 const bundle=await require('rollup').rollup({
  input:'main.js',
  external:id=>id.startsWith('node:')||id==='module',
  plugins:[{name:'local-dependencies',
   resolveId(id){
    if(id==='three')return path.resolve('../node_modules/three/build/three.module.js')
    if(id==='manifold-3d')return manifold
    if(id==='n3-manifold-wasm')return '\0n3-manifold-wasm'
   },
   load(id){if(id==='\0n3-manifold-wasm')return 'export default '+JSON.stringify(wasm)}
  }]
 })
 try{
  const code=(await bundle.generate({format:'cjs'})).output[0].code
  const dist='../../outputs/N3-0.6'
  fs.mkdirSync(dist,{recursive:true})
  const three=fs.readFileSync('../node_modules/three/LICENSE','utf8')
  const license=fs.readFileSync(path.join(path.dirname(manifold),'LICENSE'),'utf8')
  fs.writeFileSync(dist+'/n3.cjs','/* Three.js\n'+three+'\nManifold 3.3.2\n'+license+'*/\n'+code)
 }finally{await bundle.close()}
}
main().catch(error=>{console.error(error);process.exitCode=1})

