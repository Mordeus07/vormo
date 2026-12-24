// Every complete example in the documentation must compile, and every library definition must build without warnings.
const assert=require('node:assert/strict')
const fs=require('node:fs')
const path=require('node:path')
const {compile,initializeBooleans,specification,words}=require('../dist/vormo.cjs')

const root=path.join(__dirname,'..'),examples=path.join(root,'examples')
const options={readBytes:name=>({id:name,data:fs.readFileSync(path.join(examples,name))})}
// Pages continue one model over several blocks, and some blocks need parts that the text describes.
const setup={'Diagnostics.md':'sphere moon (1cm)\nrepeat i in 2 {\n box petal (1cm,1cm,1cm) at (i*5mm,0,0)\n}\n','Textures.md#1':'box body (1cm,1cm,1cm)\n','Textures.md#0':'box plain (1cm,1cm,1cm)\n'}
const build=(source,label)=>{
 try{return compile(source,{},options)}catch(error){throw Error(label+': '+JSON.stringify(error.report?.errors||error.stack))}
}
async function main(){
 await initializeBooleans()
 let blocks=0
 const pages=['README.md','skill/SKILL.md',...fs.readdirSync(path.join(root,'docs')).filter(name=>name.endsWith('.md')).map(name=>'docs/'+name)]
 for(const page of pages){
  const text=fs.readFileSync(path.join(root,page),'utf8'),name=path.basename(page)
  let before=''
  for(const [index,match] of [...text.matchAll(/^~~~vormo\n([^]*?)^~~~$/gm)].entries()){
   const source=(setup[name+'#'+index]??(index?'':setup[name]||''))+match[1]
   // A block either stands alone or adds to the one before it.
   let result
   try{result=compile(source,{},options)}catch{result=build(before+source,page+' block '+(index+1))}
   assert.ok(result.summary.parts>0);before+=source;blocks++
  }
  // The links of the skill point into its built folder.
  if(!page.startsWith('skill/'))for(const [,target] of text.matchAll(/\]\(([^)#:]+)(?:#[^)]*)?\)/g))assert.ok(fs.existsSync(path.join(root,path.dirname(page),target)),page+' links to missing '+target)
 }
 assert.ok(blocks>=7)
 // The highlighting of the editor knows every statement, finish and pattern. Run node scripts/grammar.cjs after adding one.
 const grammar=fs.readFileSync(path.join(root,'editors/vscode/syntaxes/vormo.tmLanguage.json'),'utf8'),listed=new Set(grammar.match(/[a-z_]+/g));for(const word of [...words.commands,...words.finishes,...words.patterns])assert.ok(listed.has(word),word+' is missing in the editor grammar');assert.equal(JSON.parse(fs.readFileSync(path.join(root,'editors/vscode/package.json'),'utf8')).version,require('../package.json').version)
 const uses={fasteners:['hex_bolt(8mm,30mm)','hex_nut(8mm)','washer(8mm)','cap_screw(6mm,20mm)'],wheels:['wheel(30cm,8cm,7)','car_wheel(33cm,23cm,5)','gear(4cm,1cm,24,5mm)'],
  furniture:['chair()','stool(66cm)','table(1.6m,85cm,75cm)','desk(1.4m)','armchair()','sofa(2.1m)','bed(1.6m)','nightstand()','shelf(90cm,1.9m,5)','cabinet(80cm,1m)','floor_lamp(1.6m)','table_lamp(46cm)'],tableware:['cup(8cm)','saucer(15cm)','plate(26cm)','bowl(16cm)','tumbler(11cm)','wine_glass(21cm)','bottle(30cm)','fork()','knife()','spoon()','pot(22cm)'],
  electronics:['laptop(110)','phone()','monitor(60cm)','tv(1.2m)','keyboard(36cm)','mouse()','speaker(30cm)'],decor:['vase(28cm)','book(15cm,22cm,3cm)','books(9)','picture(50cm,70cm)','clock(30cm,10,9)','plant(70cm)','candle(14cm)','rug(2m,1.4m)'],building:['window(1.2m,1.4m)','door(85cm,2.05m)','stairs(95cm,2.7m,15)','column(20cm,3m)','fence(2m,1.1m)','radiator(80cm)'],
  vehicles:['car_seat()','steering()','sedan()','van()','rowboat()','plane()'],
  food:['apple()','pear()','orange()','lemon()','bananas(5)','loaf()','burger()','pizza(30cm)','cake()','donut()','egg()','cheese()','ice_cream()'],
  tools:['hammer()','screwdriver()','wrench(17mm)','pliers()','saw()','tape_measure(20cm)','drill()','toolbox(45cm)','ladder(2.4m)'],
  street:['bench(1.6m)','litter_bin()','hydrant()','traffic_light()','stop_sign()','street_lamp()','mailbox()','traffic_cone()','planter(60cm)','bus_stop()'],
  appliances:['fridge(1.8m)','stove()','washing_machine()','microwave()','kettle()','toaster()','iron()'],
  bathroom:['toilet()','tap()','washbasin(80cm)','bathtub()','shower()','mirror(60cm)','towel_rail()'],
  instruments:['guitar()','drum(36cm,20cm)','cymbal(40cm,1m)','drum_kit()','piano()','trumpet()'],
  sport:['football()','basketball()','tennis_ball()','dumbbell(10)','barbell()','skateboard()','hoop()'],
  nature:['pine(8m)','tree(7m)','bush(1.5m)','grass(40cm)','rock(1m)'],city:['house(9m,8m,2)','tower(16m,14m,6)','lamp(5m)','car()']}
 for(const file of fs.readdirSync(path.join(root,'library'))){
  const name=path.parse(file).name,defined=[...fs.readFileSync(path.join(root,'library',file),'utf8').matchAll(/^def (\w+)/gm)].map(match=>match[1])
  assert.deepEqual(uses[name].map(call=>call.split('(')[0]).sort(),defined.sort(),'Add a test call for each definition')
  for(const call of uses[name]){
   const result=build('include "std/'+name+'"\nuse part = '+call+' turn (0,30,0) floor\ncheck ground part\n',call)
   assert.deepEqual(result.summary.warnings||[],[],call)
   for(const node of result.scene.nodes)assert.ok(result.parts.get(node.id))
  }
 }
 // The reference names every command, check and option family that the compiler accepts.
 const spec=specification('all'),files=fs.readdirSync(path.join(root,'src/language/statements')).map(name=>fs.readFileSync(path.join(root,'src/language/statements',name),'utf8')).join('\n')
 const verbs=/const verbs=\{([^}]*)\}/.exec(files)[1].match(/\b[a-z]+(?=[:,]|$)/gm).filter(word=>!['jointValue','pose','probe','contact','compareShapes'].includes(word))
 for(const verb of new Set(verbs))assert.match(spec,new RegExp('check '+verb+'\\b'),'The reference does not mention check '+verb)
 for(const command of ['param','let','if','repeat','def','use','group','include','allow','fillet','chamfer','blob','unwrap','attach','skin','correct','sweep','loft','surface','cage','subdivide','split','retopo'])assert.match(spec,new RegExp('\\b'+command+'\\b'))
 console.log(JSON.stringify({passed:true,documentedExamples:blocks,libraryDefinitions:Object.values(uses).flat().length},null,2))
}
main().catch(error=>{console.error(error);process.exitCode=1})
