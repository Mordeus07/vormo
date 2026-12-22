// Bundles the compiler, the agent skill, the GLB verifiers and the playback page into dist.
const fs=require('node:fs')
const path=require('node:path')
const {rollup}=require('rollup')

const root=path.resolve(__dirname,'..'),dist=path.join(root,'dist'),at=(...parts)=>path.join(root,...parts)
const threeRoot=at('node_modules/three'),manifold=require.resolve('manifold-3d')
const threeLicense=fs.readFileSync(path.join(threeRoot,'LICENSE'),'utf8')
const manifoldLicense=fs.readFileSync(path.join(path.dirname(manifold),'LICENSE'),'utf8')
const licenses='/* Three.js\n'+threeLicense+'*/\n/* Manifold\n'+manifoldLicense+'*/\n'

async function bundle(input,format){
 const output=await rollup({
  input:at(input),external:id=>id.startsWith('node:')||id==='module',
  plugins:[{name:'local-dependencies',
   resolveId(id){
    if(id==='three')return path.join(threeRoot,'build/three.module.js')
    if(id.startsWith('three/addons/'))return path.join(threeRoot,'examples/jsm',id.slice(13))
    if(id==='manifold-3d')return manifold
    if(id==='solidra-manifold-wasm')return '\0solidra-manifold-wasm'
    if(id==='solidra-library')return '\0solidra-library'
    if(id==='solidra-version')return '\0solidra-version'
   },
   load(id){
    if(id==='\0solidra-manifold-wasm')return 'export default '+JSON.stringify(fs.readFileSync(require.resolve('manifold-3d/manifold.wasm')).toString('base64'))
    if(id==='\0solidra-version')return 'export default '+JSON.stringify(require(at('package.json')).version)
    if(id==='\0solidra-library'){
     const files=fs.existsSync(at('library'))?fs.readdirSync(at('library')).filter(name=>name.endsWith('.sdra')):[]
     return 'export default '+JSON.stringify(Object.fromEntries(files.map(name=>['std/'+path.parse(name).name,fs.readFileSync(at('library',name),'utf8')])))
    }
   }
  }]
 })
 try{return (await output.generate({format,exports:'auto'})).output[0].code}
 finally{await output.close()}
}
function write(file,text){
 fs.mkdirSync(path.dirname(path.join(dist,file)),{recursive:true})
 fs.writeFileSync(path.join(dist,file),text)
}
async function compiler(){
 write('solidra.cjs','#!/usr/bin/env node\n'+licenses+await bundle('src/main.js','cjs'))
 write('solidra-modeling/SKILL.md',fs.readFileSync(at('skill/SKILL.md'),'utf8'))
 fs.mkdirSync(path.join(dist,'solidra-modeling/scripts'),{recursive:true});fs.copyFileSync(path.join(dist,'solidra.cjs'),path.join(dist,'solidra-modeling/scripts/solidra.cjs'))
 for(const name of fs.readdirSync(at('test/verify')))write('verify/'+name.replace(/\.js$/,'.cjs'),licenses+await bundle('test/verify/'+name,'cjs'))
}
async function playback(){
 const code=(await bundle('viewer/playback.js','iife')).replace(/<\/script/gi,'<\\/script')
 const names=[...code.matchAll(/\bfile: ?["']([a-z-]+)["']/g)].map(match=>match[1])
 const models=Object.fromEntries(names.map(name=>[name,fs.readFileSync(path.join(dist,'examples',name+'.glb')).toString('base64')]))
 const page=fs.readFileSync(at('viewer/playback.html'),'utf8').replace('/* MODELS */',()=>JSON.stringify(models)).replace('/* PLAYER */',()=>code)
  .replaceAll('/* VERSION */',require(at('package.json')).version)
 write('Playback.html',page.replace('<!-- LICENSE -->',()=>'<template>'+threeLicense+'</template>'))
}
module.exports={compiler,playback}
if(require.main===module)(process.argv.includes('--playback')?playback():compiler()).catch(error=>{console.error(error);process.exitCode=1})
