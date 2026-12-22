const assert=require('node:assert/strict')
const {chromium}=require('playwright-core')
const {pathToFileURL}=require('node:url')
const path=require('node:path')

async function main(){
 const browser=await chromium.launch({executablePath:process.argv[2],args:['--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader']})
 try{
  const out=path.resolve(__dirname,'../dist')
  const page=await browser.newPage({viewport:{width:1190,height:900}})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',message=>{if(message.type()==='error')errors.push(message.text())})
  await page.goto(pathToFileURL(path.join(out,'Playback.html')).href)
  for(const [model,clip,opened] of [['fox','trot',0],['popup','deploy',2.1],['reach','trackEased',1.4],['drawer','pull',1.5],['hinge','openClose',1.3],['limb','flex',1.1],['elbow','flex',1.1]]){
   await page.click('#'+model)
   await page.waitForFunction(({clip,opened})=>document.querySelector('#clip').textContent===clip&&
    Math.abs(Number(document.querySelector('#timeline').value)-opened)<.002,{clip,opened})
   assert.equal(await page.locator('canvas').count(),1)
   await page.screenshot({path:path.join(out,model+'-viewer.png')})
   await page.locator('#timeline').fill('0')
   const before=await page.locator('canvas').screenshot()
   await page.click('#play')
   await page.waitForFunction(()=>Number(document.querySelector('#timeline').value)>.25)
   // A short clip can end by itself before the click.
   await page.evaluate(()=>{const button=document.querySelector('#play');if(button.textContent==='Pause')button.click()})
   assert.ok(await page.locator('#play').textContent()==='Play')
   const during=await page.locator('canvas').screenshot()
   assert.notDeepEqual(before,during,'Rendered canvas changed during animation')
   await page.locator('#timeline').press('End')
   await page.waitForFunction(()=>{
    const range=document.querySelector('#timeline')
    return Number(range.max)-Number(range.value)<.0001
   })
   await page.click('#play')
   await page.waitForFunction(()=>Number(document.querySelector('#timeline').value)>.02&&
    Number(document.querySelector('#timeline').value)<1)
  }
  await page.click('#reach')
  await page.waitForFunction(()=>document.querySelector('#clip').textContent==='trackEased')
  await page.locator('#timeline').fill('0.1875')
  const easedFrame=await page.locator('canvas').screenshot()
  await page.selectOption('#take','track')
  assert.equal(await page.locator('#clip').textContent(),'track')
  assert.ok(Math.abs(Number(await page.locator('#timeline').inputValue())-.1875)<.001)
  assert.notDeepEqual(easedFrame,await page.locator('canvas').screenshot(),'Linear and eased timing show different poses at the quarter key')
  await page.setViewportSize({width:390,height:748})
  await page.waitForFunction(()=>document.documentElement.scrollWidth===window.innerWidth)
  assert.deepEqual(errors,[])
  console.log(JSON.stringify({passed:true,browser:await browser.version(),checks:['offline file playback','all seven assets selected','linear and eased clip comparison','timeline scrubbing','playhead advancement','changed WebGL frames','restart','mobile viewport']},null,2))
 }finally{await browser.close()}
}
main().catch(error=>{console.error(error);process.exitCode=1})

