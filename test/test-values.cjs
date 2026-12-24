// Lists, points as values, functions, ranges and the math of expressions.
const assert=require('node:assert/strict')
const {compile,initializeBooleans}=require('../dist/vormo.cjs')

const quiet={audit:false},make=source=>compile(source,{},quiet),near=(a,b,label='')=>assert.ok(Math.abs(a-b)<1e-6,label+' '+a+' is not '+b)
function failure(source){try{make(source)}catch(error){assert.ok(error.report,error.stack);return error.report}assert.fail('Expected an error for '+source)}
const value=(expression,before='')=>make(before+'param q = '+expression+'\nbox b (1cm,1cm,1cm)\n').params?.q??make(before+'let q = '+expression+'\nbox b (1m,q,1m)\n').parts.get('b').height
function math(){
 for(const [text,wanted] of [['clamp(5,1,3)',3],['clamp(2cm,3cm,9cm)',.03],['mix(1cm,3cm,.25)',.015],['smooth(0,2,1)',.5],['smooth(0cm,2cm,5cm)',1],['round(23mm,5mm)',.025],['floor(23mm,5mm)',.02],['ceil(21mm,5mm)',.025],['floor(.3,.1)',.3],['mod(-1,5)',4],['sign(-3cm)+2',1],['pow(2,10)',1024],['sqrt(pow(3cm,2))',.03],['exp(0)+log(1)',1],['min(4,2,7)',2],['max(1cm,5cm,2cm)',.05]])near(value(text),wanted,text)
 // Noise repeats, stays between 0 and 1, and changes slowly.
 const at=x=>value('noise('+x+',2)+1')-1;assert.equal(at(1.3),at(1.3));for(let x=0;x<6;x+=.37){assert.ok(at(x)>=0&&at(x)<=1);assert.ok(Math.abs(at(x)-at(x+.01))<.05)}
 assert.equal(failure('let a = mix(1cm,2deg,.5)\n').code,'UNITS');assert.equal(failure('let a = min()\n').code,'UNITS')
}
function lists(){
 const model=make('let sizes = [1cm,2cm,5cm]\nlet spots = [(0,0,0),(10cm,0,0),(20cm,4cm,0)]\nlet paints = [#ff0000,#00ff00,#0000ff]\nrepeat i, h in sizes {\n mat m[i] paints[i]\n}\nbox x (1cm,1cm,1cm)\n'.replace(' mat m[i] paints[i]\n',' box a (1cm,h,1cm) at spots[i]\n'))
 near(model.parts.get('a_2').height,.05);near(model.parts.get('a_1').x,.1);near(model.parts.get('a_2').y,.04)
 // Items, their number, parts of points, lists made with for, and lists in a row of points.
 near(make('let l = [i*1cm+1cm for i in 5]\nbox b (l[4],l.count*1cm,l[l.count-1])\n').parts.get('b').width,.05);near(make('let p = (3cm,4cm)\nbox b (p.x,p.y,1cm)\n').parts.get('b').height,.04)
 const line=make('let path = [(0,0,0),(0,10cm,0),(5cm,20cm,0)]\ntube t (1cm) path cap\ntube u (1cm) [path[0],path[1],(5cm,20cm,0)] cap\nlet side = [(1cm,0),(2cm,3cm)]\nlathe l [(0,0),(1cm,0),(2cm,3cm),(0,3cm)]\nlathe k [(0,0),side,(0,3cm)]\n');near(line.parts.get('t').height,line.parts.get('u').height);near(line.parts.get('k').width,line.parts.get('l').width)
 const colored=make('let paints = [#ff0000,#00ff00]\nmat a paints[1]\nmat b lacquer paints[0] rough .3\nbox x (1cm,1cm,1cm) a\nbox y (1cm,1cm,1cm) b at (5cm,0,0)\n').scene.nodes;assert.equal(colored[0].color,'#00ff00');assert.equal(colored[1].color,'#ff0000')
 // A material in a block belongs to the block, and each round can have its own.
 const mixed=make('mat m #111111\nlet paints = [#ff0000,#00ff00]\nrepeat i in 2 {\n mat m lacquer paints[i]\n box a (1cm,1cm,1cm) m at (i*2cm,0,0)\n}\nbox z (1cm,1cm,1cm) m at (9cm,0,0)\n').scene;assert.deepEqual(mixed.nodes.map(node=>node.color),['#ff0000','#00ff00','#111111']);assert.equal(mixed.presentation.finishes.a_1,'lacquer');assert.equal(mixed.presentation.finishes.z,undefined);assert.equal(failure('repeat i in 1 {\n mat k #111111\n}\nbox z (1cm,1cm,1cm) k\n').errorCount,1)
 const wrong=failure('let l = [1cm,2cm]\nbox b (l[2],1cm,1cm)\n');assert.equal(wrong.code,'INDEX');assert.match(wrong.message,/2 items/);assert.equal(failure('let l = [1cm,2cm]\nbox b (l,1cm,1cm)\n').code,'TYPE');assert.equal(failure('let p = (1cm,2cm)\nlet z = p.z\n').code,'PROPERTY');assert.equal(failure('let l = []\n').code,'LIST')
}
function loops(){
 const ids=source=>make(source).order?.map(p=>p.id)||make(source).scene.nodes.map(node=>node.id)
 assert.deepEqual(ids('repeat i in 1 to 7 step 3 {\n box a (1cm,1cm,1cm) at (i*2cm,0,0)\n}\n'),['a_1','a_4','a_7']);assert.deepEqual(ids('repeat i in 3 to 1 {\n box a (1cm,1cm,1cm) at (i*2cm,0,0)\n}\n'),['a_3','a_2','a_1'])
 const range=make('repeat x in 0cm to 50cm step 25cm {\n box a (1cm,1cm,1cm) at (x,0,0)\n}\n');near(range.parts.get('a_2').x,.5);near(make('extrude e (1cm) [(cos(a)*3cm,sin(a)*3cm) for a in 0 to 270 step 90]\n').parts.get('e').width,.06)
 near(make('let hs = [1cm,4cm]\nextrude e (1cm) [(0,0),(h,h*2) for h in hs,(0,8cm)]\n').parts.get('e').width,.04)
 assert.deepEqual(ids('repeat n in [2cm,3cm] {\n box a (n,n,n) at (n*4,0,0)\n}\n'),['a_0','a_1'])
 for(const bad of ['0','2.5','1 to 3 step 0','1 to 3 step -1'])assert.equal(failure('repeat i in '+bad+' {\n box a (1cm,1cm,1cm)\n}\n').code,'REPEAT',bad);assert.equal(failure('repeat i in 1cm to 3deg {\n box a (1cm,1cm,1cm)\n}\n').code,'UNITS')
}
function formulas(){
 near(make('let k = 2\nfn wave(x) = sin(x)*k*1cm\nbox b (1cm,wave(90),1cm)\n').parts.get('b').height,.02);near(value('fact(5)','fn fact(n) = n <= 1 ? 1 : n*fact(n-1)\n'),120)
 // A function can give a point, for places and for rows of points.
 const ring=make('fn ring(a,r) = (r*cos(a),2cm,r*sin(a))\nbox b (1cm,1cm,1cm) at ring(90,5cm)\ntube t (2mm) [ring(i*30,3cm) for i in 7]\nlet x = ring(0,4cm).x\nbox c (x,1cm,1cm)\n');near(ring.parts.get('b').z,.05);near(ring.parts.get('c').width,.04);assert.ok(ring.parts.get('t').width>.06)
 // It works inside definitions, and sees only the names above it.
 near(make('def post(h) {\n fn half(x) = x/2\n box b (1cm,half(h),1cm)\n}\nuse p = post(6cm)\n').parts.get('p_b').height,.03)
 assert.equal(failure('fn f(x) = f(x)+1\nlet y = f(1)\n').code,'LIMIT');assert.equal(failure('fn f(x) = x\nlet y = f(1,2)\n').code,'ARITY');assert.equal(failure('fn sin(x) = x\n').code,'DUPLICATE');assert.equal(failure('fn f(x) = y\nlet z = f(1)\n').code,'UNBOUND')
}
function forgiving(){
 // The result of a change may keep the name of the part. Checks and later lines find the new one.
 const kept=make('mat m #a01010\nbox cab (40cm,40cm,40cm) m\nbox hole (10cm,60cm,10cm)\nsubtract cab cab [hole]\nhollow cab cab wall 3cm\nroughen cab cab by 2mm size 5cm\noverlay o on cab facing front rect (5cm,5cm) at (12cm,0) raise 1mm\ncheck watertight cab\n');assert.deepEqual(kept.scene.nodes.map(node=>node.id),['cab','o']);assert.equal(kept.scene.nodes[0].color,'#a01010')
 assert.equal(make('repeat i in 2 {\n box a (4cm,4cm,4cm) at (i*9cm,0,0)\n fillet a a radius 3mm\n}\n').scene.nodes.length,2);assert.equal(failure('box a (1cm,1cm,1cm)\nbox a (2cm,1cm,1cm)\n').code,'DUPLICATE')
 // Points after the material, one size without brackets, and a gap with only an upper limit.
 const late=make('mat m #a01010\nlathe l m smooth [(0,0),(3cm,0),(2cm,4cm),(0,4cm)]\nextrude e (1cm) m corner 2mm [(0,0),(3cm,0),(3cm,3cm)] at (10cm,0,0)\nsphere s 2cm m at (20cm,0,0)\ntube t 5mm [(0,9cm,0),(0,15cm,0)] cap\ncheck gap e s max 20cm\ncheck gap e s max 20cm min 1cm\n');near(late.parts.get('s').width,.04);near(late.parts.get('t').height,.06);assert.equal(late.scene.nodes[0].color,'#a01010')
}
initializeBooleans().then(()=>{for(const run of [math,lists,loops,formulas,forgiving]){try{run()}catch(error){console.error(run.name);throw error}}console.log(JSON.stringify({passed:true},null,2))}).catch(error=>{console.error(error.report?JSON.stringify(error.report,null,1).slice(0,1500):error);process.exitCode=1})
