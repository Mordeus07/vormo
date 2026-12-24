// The page that build --page writes holds the whole model and asks the network for nothing.
const assert=require('node:assert/strict')
const {execFileSync}=require('node:child_process')
const fs=require('node:fs'),os=require('node:os'),path=require('node:path')

const cli=path.join(__dirname,'../dist/vormo.cjs'),folder=fs.mkdtempSync(path.join(os.tmpdir(),'vormo-page-'))
try{
 const run=(source,...options)=>{fs.writeFileSync(path.join(folder,'m.vo3'),source);const out=JSON.parse(execFileSync(process.execPath,[cli,'build',path.join(folder,'m.vo3'),'--quality=draft','--out='+path.join(folder,'out'),...options],{encoding:'utf8',stdio:['ignore','pipe','ignore']}));return out.outputs.map(name=>path.basename(name))}
 assert.ok(!run('box b (1m,1m,1m)\n').includes('m.html'))
 assert.ok(run('model "A <b>box</b>"\nsetting table #6b4226\nmat red lacquer #a02418\nbox b (10cm,10cm,10cm) red round 1cm\n','--page').includes('m.html'))
 const page=fs.readFileSync(path.join(folder,'out/m.html'),'utf8'),data=JSON.parse(page.match(/window\.VORMO=(\{.*?\})<\/script>/s)[1]),model=Buffer.from(data.model,'base64'),place=Buffer.from(data.place,'base64')
 // The same GLB as beside it, and the surroundings as one of their own.
 assert.deepEqual(model,fs.readFileSync(path.join(folder,'out/m.glb')));assert.equal(place.toString('latin1',0,4),'glTF');const names=glb=>JSON.parse(glb.toString('utf8',20,20+glb.readUInt32LE(12))).nodes.map(node=>node.name||'').join();assert.ok(!names(model).includes('setting0'));assert.ok(names(place).includes('setting0_top')&&!/(^|,)b(,|$)/.test(names(place)))
 assert.ok(page.includes('<title>A &lt;b&gt;box&lt;/b&gt;</title>'),'The title is text and not markup');assert.ok(!/\/\* (TITLE|DATA|PAGE) \*\//.test(page))
 assert.ok(!/<(script|link|img|iframe)[^>]+(src|href)=/i.test(page),'Nothing is loaded from elsewhere');assert.ok(!/fetch\("http|fetch\('http|import\("http/.test(page))
 console.log(JSON.stringify({passed:true,pageKB:Math.round(page.length/1024)}))
}finally{fs.rmSync(folder,{recursive:true,force:true})}
