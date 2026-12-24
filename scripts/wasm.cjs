// Turn src/photo/cast.wat into src/photo/cast.wasm.js. Needs the package wabt, which is not a dependency: npm i --no-save wabt
const fs=require('node:fs'),path=require('node:path'),at=name=>path.join(__dirname,'../src/photo',name)
require('wabt')().then(wabt=>{
 const features={simd:true,threads:true},module=wabt.parseWat('cast.wat',fs.readFileSync(at('cast.wat'),'utf8'),features);module.resolveNames();module.validate(features)
 const {buffer}=module.toBinary({});fs.writeFileSync(at('cast.wasm.js'),'// Made by scripts/wasm.cjs from cast.wat.\nexport default "'+Buffer.from(buffer).toString('base64')+'"\n');console.log(buffer.length+' bytes')
}).catch(error=>{console.error(error.message);process.exitCode=1})
