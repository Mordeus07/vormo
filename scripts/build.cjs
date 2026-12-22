const path=require('node:path')
const fs=require('node:fs')
const {rollup}=require('rollup')
process.chdir(__dirname)

const dist=path.resolve('../../outputs/N3-0.12')
const threeRoot=path.resolve('../node_modules/three')
const manifold=require.resolve('manifold-3d')
const threeLicense=fs.readFileSync(path.join(threeRoot,'LICENSE'),'utf8')
const manifoldLicense=fs.readFileSync(path.join(path.dirname(manifold),'LICENSE'),'utf8')

async function bundle(input,format){
 const output=await rollup({
  input,external:id=>id.startsWith('node:')||id==='module',
  plugins:[{name:'local-dependencies',
   resolveId(id){
    if(id==='three')return path.join(threeRoot,'build/three.module.js')
    if(id.startsWith('three/addons/'))return path.join(threeRoot,'examples/jsm',id.slice(13))
    if(id==='manifold-3d')return manifold
    if(id==='n3-manifold-wasm')return '\0n3-manifold-wasm'
   },
   load(id){
    if(id==='\0n3-manifold-wasm'){
     const wasm=fs.readFileSync(require.resolve('manifold-3d/manifold.wasm')).toString('base64')
     return 'export default '+JSON.stringify(wasm)
    }
   }
  }]
 })
 try{return (await output.generate({format})).output[0].code}
 finally{await output.close()}
}

async function main(){
 fs.mkdirSync(dist,{recursive:true})
 const license='/* Three.js\n'+threeLicense+'*/\n'
 if(process.argv.includes('--playback')){
  const bundleCode=(await bundle('playback.js','iife')).replace(/<\/script/gi,'<\\/script')
  const models=Object.fromEntries(['hinge','limb','drawer','reach','popup','elbow'].map(name=>[name,fs.readFileSync(path.join(dist,name+'.glb')).toString('base64')]))
  const page=fs.readFileSync('playback.html','utf8').replace('/* MODELS */',JSON.stringify(models)).replace('/* PLAYER */',()=>bundleCode)
  fs.writeFileSync(path.join(dist,'Playback.html'),page.replace('<!-- LICENSE -->',()=>'<template>'+threeLicense+'</template>'))
  return
 }
 const compiler=await bundle('main.js','cjs')
 fs.writeFileSync(path.join(dist,'n3.cjs'),license+'/* Manifold 3.3.2\n'+manifoldLicense+'*/\n'+compiler)
 fs.writeFileSync(path.join(dist,'verify-motion.cjs'),license+await bundle('verify-motion.js','cjs'))
 for(const name of ['verify-clearance','verify-corrective']){
  fs.writeFileSync(path.join(dist,name+'.cjs'),license+'/* Manifold 3.3.2\n'+manifoldLicense+'*/\n'+await bundle(name+'.js','cjs'))
 }
}
main().catch(error=>{console.error(error);process.exitCode=1})

