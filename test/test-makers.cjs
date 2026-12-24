// Letters, springs, cables, chains, holes, changed solids, trees, patterns and the outlines of simple shapes.
const assert=require('node:assert/strict')
const {compile,exportCad,initializeBooleans,prepare}=require('../dist/vormo.cjs')

const quiet={audit:false},near=(a,b,tolerance,label='')=>assert.ok(Math.abs(a-b)<=tolerance,label+' '+a+' is not '+b)
function failure(source){try{compile(source,{},quiet)}catch(error){assert.ok(error.report,error.stack);return error.report}assert.fail('Expected an error for '+source)}
const make=source=>compile(source,{},quiet),meshOf=(model,id)=>model.scene.nodes.find(node=>node.id===id).mesh,points=({position:p})=>Array.from({length:p.length/3},(_,i)=>p.slice(3*i,3*i+3))
function volume({position:p,index}){let sum=0;for(let i=0;i<index.length;i+=3){const [a,b,c]=[3*index[i],3*index[i+1],3*index[i+2]];sum+=p[a]*(p[b+1]*p[c+2]-p[b+2]*p[c+1])+p[a+1]*(p[b+2]*p[c]-p[b]*p[c+2])+p[a+2]*(p[b]*p[c+1]-p[b+1]*p[c])}return sum/6}
function pieces({position,index}){const group=Array.from({length:position.length/3},(_,i)=>i),find=i=>{while(group[i]!==i)i=group[i]=group[group[i]];return i},spot=new Map();points({position}).forEach((p,i)=>{const key=p.map(x=>Math.round(x*1e6)).join();if(spot.has(key))group[find(i)]=find(spot.get(key));else spot.set(key,i)});for(let i=0;i<index.length;i+=3){group[find(index[i])]=find(index[i+1]);group[find(index[i+2])]=find(index[i+1])}return new Set(group.map((_,i)=>find(i))).size}
function letters(){
 const model=make('text t "HIL" size 2cm depth 4mm\ncheck watertight t\n'),t=model.parts.get('t');near(t.height,.02,1e-6);near(t.depth,.004,1e-9);near(t.x,0,1e-6);assert.equal(pieces(meshOf(model,'t')),3)
 // An I is a bar as wide as the weight. A heavier one holds more.
 near(volume(meshOf(make('text t "I" size 1m depth 1m weight .2'),'t')),.2,1e-3);assert.ok(volume(meshOf(make('text t "S" size 1m depth 1m weight .24'),'t'))>volume(meshOf(make('text t "S" size 1m depth 1m weight .1'),'t'))*1.7)
 // Every sign can be drawn, closed and in one piece where it should be.
 for(const sign of 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghklmnopqrstuvwxyz0123456789+-/&#*'){const m=make('text t "'+sign+'" size 1m depth 10cm\ncheck watertight t\n');assert.equal(pieces(meshOf(m,'t')),1,sign);assert.ok(volume(meshOf(m,'t'))>.005,sign)}
 for(const sign of 'ij:=!?%')assert.ok(pieces(meshOf(make('text t "'+sign+'" size 1m depth 10cm'),'t'))>=2,sign)
 assert.ok(make('text t "gpqy" size 1m depth 1cm').parts.get('t').lo[1]<make('text t "abc" size 1m depth 1cm').parts.get('t').lo[1])
 assert.equal(failure('text t "Ж" size 1cm').code,'TEXT');assert.equal(failure('text t "A"').code,'TEXT');assert.equal(failure('text t "A" size 1cm weight .9').code,'RANGE')
 // Words on a curved part follow it. From behind they still read from left to right.
 const ball='sphere s (10cm) at (0,10cm,0) detail high\n',front=make(ball+'overlay o on s facing front text "L" size 4cm at (0,10cm) raise 1mm\ncheck watertight o\n'),back=make(ball+'overlay o on s facing back text "L" size 4cm at (0,10cm) raise 1mm\n'),side=make(ball+'overlay o on s facing right text "L" size 4cm at (0,10cm) raise 1mm\n')
 const tall=(model,axis,sign)=>{const all=points(meshOf(model,'o')).filter(p=>p[1]>.105);return sign*all.reduce((s,p)=>s+p[axis],0)/all.length}
 assert.ok(tall(front,0,1)<-.005);assert.ok(tall(back,0,-1)<-.005,'From behind');assert.ok(tall(side,2,-1)<-.005,'From the right');near(Math.max(...points(meshOf(front,'o')).map(p=>Math.hypot(p[0],p[1]-.1,p[2]))),.101,2e-4)
}
function wires(){
 // A spring holds as much metal as its wire is long.
 const spring=make('spring s radius 2cm height 8cm turns 8 wire 2mm\ncheck watertight s\n'),long=8*Math.hypot(2*Math.PI*.02,.01),round=10/2*Math.sin(2*Math.PI/10);near(volume(meshOf(spring,'s')),long*round*.002**2,long*round*.002**2*.03,'Wire');near(spring.parts.get('s').width,.044,3e-4);assert.equal(failure('spring s radius 2cm height 1cm turns 8 wire 2mm').code,'RANGE')
 near(make('cable c (2mm) [(0,1m,0),(1m,1m,0)] sag 20cm\ncheck watertight c\n').parts.get('c').lo[1],.798,1e-3)
 const chain=make('chain c (2mm) [(0,0,0),(40cm,0,0)] link 2cm\ncheck watertight c\ncheck intersections c\n'),part=chain.parts.get('c');assert.equal(pieces(meshOf(chain,'c')),part.links);near(part.width,.4,.012);assert.ok(part.links>28&&part.links<38)
 assert.equal(failure('chain c (2mm) [(0,0,0),(1m,0,0)] link 12mm').code,'RANGE')
}
function holes(){
 const plate='box p (10cm,10cm,1cm) at (0,5cm,0)\n',model=make(plate+'perforate g p facing front square 5mm pitch 1cm\ncheck watertight g\n'),g=model.parts.get('g');near(volume(meshOf(model,'g')),1e-4-g.holes*2.5e-7,1e-9,'Square holes');assert.equal(g.holes,81)
 // Closed holes leave the back untouched, and a round area holds fewer than a square one.
 const blind=make(plate+'perforate g p facing front square 5mm pitch 1cm depth 4mm\n');near(volume(meshOf(blind,'g')),1e-4-81*25e-6*.004,1e-9,'Depth')
 const count=area=>make(plate+'perforate g p facing front round 3mm pitch 5mm inside '+area+' at (0,5cm)\n').parts.get('g').holes;assert.ok(count('ellipse (8cm,8cm)')<count('rect (8cm,8cm)')*.9);assert.ok(count('[(-4cm,1cm),(4cm,1cm),(0,9cm)]')<count('rect (8cm,8cm)')*.6)
 assert.equal(failure(plate+'perforate g p facing front round 5mm pitch 4mm').code,'RANGE');assert.match(JSON.stringify(failure(plate+'perforate g p facing front hexx 5mm')),/hex/)
}
function changes(){
 const bar='box b (20cm,1cm,2cm) at (0,5mm,0)\n',bent=make(bar+'bend h b angle 180deg toward up\ncheck watertight h\n'),h=bent.parts.get('h');near(volume(meshOf(bent,'h')),4e-5,8e-7,'Volume stays');near(h.height,.2/Math.PI*2+.01,1.5e-3,'Half a circle')
 assert.equal(failure('box b (4cm,4cm,1cm)\nbend h b angle 180deg along x toward up').code,'RANGE');assert.equal(failure(bar+'bend h b angle 30deg along x toward left').code,'CLAUSE')
 const rod='box r (2cm,10cm,2cm) at (0,5cm,0)\n',twisted=make(rod+'twist t r angle 90deg\ncheck watertight t\n');near(volume(meshOf(twisted,'t')),4e-5,1.2e-6);near(Math.max(...points(meshOf(twisted,'t')).filter(p=>Math.abs(p[1]-.05)<.003).map(p=>p[0])),.01*Math.SQRT2,4e-4,'Turned by an eighth')
 const slim=make(rod+'taper t r to .5\ncheck watertight t\n');near(volume(meshOf(slim,'t')),4e-4*.1*(1+.5+.25)/3,2e-7,'Frustum');assert.ok(!slim.scene.nodes.some(node=>node.id==='r'))
 const ball='sphere s (10cm)\n',same=make(ball+'roughen r s by 1cm size 6cm rock seed 2\ncheck watertight r\n'),again=make(ball+'roughen r s by 1cm size 6cm rock seed 2\n'),other=make(ball+'roughen r s by 1cm size 6cm rock seed 3\n'),far=points(meshOf(same,'r')).map(p=>Math.hypot(...p));assert.ok(Math.max(...far)-Math.min(...far)>.006&&Math.max(...far)<.122);assert.deepEqual(meshOf(same,'r'),meshOf(again,'r'));assert.notDeepEqual(meshOf(same,'r').position.slice(0,300),meshOf(other,'r').position.slice(0,300))
 assert.equal(failure(ball+'roughen r s by 30cm size 6cm').code,'RANGE')
 // Folds round the edges of a box and leave a soft, closed surface. Crumpled paper has edges.
 const sack=make('box b (30cm,40cm,16cm)\nroughen r b by 1cm size 15cm folds\nroughen q b by 1cm size 8cm crumple\ncheck watertight r\n'),skin=meshOf(sack,'r');assert.equal(new Set(points(skin).map(p=>p.map(x=>Math.round(x*1e5)).join())).size*2-4,skin.index.length/3);assert.ok(volume(skin)>.016&&volume(skin)<.022)
}
function craft(){
 // A thread holds more than its core and less than its outer cylinder, and turns the other way when asked.
 const stud=make('thread t radius 1cm length 6cm pitch 3mm depth 2mm\ncheck watertight t\n'),v=volume(meshOf(stud,'t'));assert.ok(v>Math.PI*.008**2*.06&&v<Math.PI*.01**2*.06,'Thread '+v);near(stud.parts.get('t').width,.02,2e-4);assert.equal(failure('thread t radius 1cm length 6cm pitch .01mm').code,'RANGE')
 const at=(model,y)=>points(meshOf(model,'t')).filter(p=>Math.abs(p[1]-y)<2e-4&&Math.hypot(p[0],p[2])>.0098).reduce((s,p)=>s+Math.atan2(p[0],p[2]),0),right=make('thread t radius 1cm length 6cm pitch 6mm\n'),left=make('thread t radius 1cm length 6cm pitch 6mm left_hand\n');near(at(right,.0005),-at(left,.0005),.6)
 const rope=make('rope r (1cm) [(0,0,0),(1m,0,0)] strands 3\ncheck watertight r\n');assert.equal(pieces(meshOf(rope,'r')),3);near(rope.parts.get('r').height,.02,6e-4);near(rope.parts.get('r').width,1,.008)
 // A clock face has sixty marks and twelve numbers.
 const clock=make('dial d radius 4cm from 90deg to -270deg ticks 60 major 5 numbers 0 to 12 size 4mm\ncheck watertight d\n');assert.equal(pieces(meshOf(clock,'d')),60+15);near(clock.parts.get('d').width,.08,3e-4);const gauge=make('dial d radius 4cm from 180deg to 0deg ticks 10 major 5\n');assert.equal(pieces(meshOf(gauge,'d')),11);assert.ok(gauge.parts.get('d').lo[1]>-.001)
 // A wall of even thickness: the volume between two spheres and between two boxes.
 const ball=make('sphere s (5cm) detail high\nhollow h s wall 5mm\ncheck watertight h\n');near(volume(meshOf(ball,'h')),4/3*Math.PI*(.05**3-.045**3),4e-6,'Shell');const box=make('box b (10cm,6cm,8cm)\nhollow h b wall 5mm\ncheck thickness h min 4.6mm\n');near(volume(meshOf(box,'h')),.1*.06*.08-.09*.05*.07,4e-6,'Box');near(box.parts.get('h').width,.1,1e-6)
 const open=make('cylinder c (4cm,10cm)\nhollow h c wall 3mm open top\ncheck void h from (0,9cm,0) to (0,-4cm,0) radius 3cm\n');assert.ok(open.parts.get('h').height>.0999);assert.equal(failure('box b (10cm,1cm,8cm)\nhollow h b wall 6mm').code,'RANGE')
 const sunk=make('box b (10cm,10cm,2cm)\nrecess r b facing front rect (6cm,4cm) at (0,0) depth 3mm\ncheck watertight r\n');near(volume(meshOf(sunk,'r')),2e-4-.06*.04*.003,1e-9,'Recess');assert.ok(volume(meshOf(make('box b (10cm,10cm,2cm)\nrecess r b facing front text "AB" size 4cm depth 3mm\n'),'r'))<1.99e-4);assert.equal(failure('box b (10cm,10cm,2cm)\nrecess r b facing front rect (6cm,4cm) at (1m,0) depth 3mm').code,'RECESS')
 const zip=make('box b (20cm,10cm,4cm) round 1cm\nzip z on b facing front [(-8cm,0),(8cm,0)] width 6mm\ncheck watertight z\ncheck watertight z_tape\n'),teeth=pieces(meshOf(zip,'z'));assert.ok(teeth>60&&teeth<90,'Teeth '+teeth);assert.ok(zip.parts.get('z').back>.019);near(zip.parts.get('z_tape').width,.16,.004)
}
function plants(){
 for(const kind of ['oak','birch','pine','willow','cypress','palm','bush','bare']){const model=make('tree t '+kind+' height 5m detail low at (2m,0,0)\n'),wood=model.parts.get('t_wood');near(wood.bottom,0,.09,kind);assert.ok(wood.top>(kind==='bush'?1.2:3.5)&&wood.top<7.5,kind+' '+wood.top);assert.equal(Boolean(model.parts.get('t_leaves')),kind!=='bare');near(wood.x,2,1.6)}
 assert.deepEqual(make('tree t oak height 5m detail low seed 4').summary.bounds,make('tree t oak height 5m detail low seed 4').summary.bounds);assert.notDeepEqual(make('tree t oak height 5m detail low seed 4').summary.bounds,make('tree t oak height 5m detail low seed 5').summary.bounds)
 assert.equal(make('tree t bush height 1m detail low\nplace all of t {\n repeat i in 3 {\n  copy at (i*2m,0,0)\n }\n}\n').summary.ok,true);assert.match(JSON.stringify(failure('tree t oka height 5m')),/oak/)
}
function creatures(){
 for(const kind of ['sparrow','parrot','eagle','owl','duck','chicken','penguin','flamingo']){const model=make('bird b '+kind+' length 50cm detail low\n'),part=id=>model.parts.get('b_'+id);assert.ok(part('beak')&&part('legs')&&part('wings')&&part('tail'),kind);near(part('claws').bottom,0,.012,kind+' stands');near(part('eye_left').x,-part('eye_right').x,1e-3);assert.ok(part('beak').z>part('tail').z,kind+' looks ahead');assert.ok(part('wings').width<.4,kind+' '+part('wings').width);for(const node of model.scene.nodes)assert.ok(node.mesh.position.every(Number.isFinite),node.id)}
 const wide=make('bird b eagle length 50cm spread 1 detail low\n').parts.get('b_wings').width,shut=make('bird b eagle length 50cm detail low\n').parts.get('b_wings').width;assert.ok(wide>shut*2.5,'Wings '+shut+' '+wide);assert.equal(make('bird b parrot length 50cm wing #123456 detail low\n').scene.nodes.find(n=>n.id==='b_wings').color,'#123456')
 for(const kind of ['trout','goldfish','shark','clownfish','tuna','angelfish']){const model=make('fish f '+kind+' length 40cm bend 0 detail low\n'),all=[...model.parts.values()];near(Math.max(...all.map(p=>p.front))-Math.min(...all.map(p=>p.back)),.4,1e-6,kind);assert.ok(model.parts.get('f_eye_left').z>model.parts.get('f_fins').z);near(model.parts.get('f_body').x,0,1e-3)}
 assert.match(JSON.stringify(failure('bird b parot length 30cm')),/parrot/);assert.equal(failure('fish f trout length 30cm bend 4').code,'RANGE')
}
function shapes(){
 const wing=make('wing w span 3m root 1m tip 1m thick .12 curve 0\ncheck watertight w\n'),w=wing.parts.get('w');near(w.width,3,1e-6);near(w.height,.12,.002,'Thickness');near(w.depth,1,.003);near(volume(meshOf(wing,'w')),3*.0822,.006,'Section of a NACA 0012');assert.ok(make('wing w span 3m root 1m sweep 30deg\n').parts.get('w').back<-2.3);assert.equal(failure('wing w span 3m').code,'RANGE')
 const roof=make('roof r (10m,8m) rise 3m thick 10cm\ncheck watertight r\n').parts.get('r');near(roof.bottom,0,1e-6);near(roof.top,3+.1*Math.hypot(1,.75),1e-3);near(roof.width,10,1e-3);const hip=make('roof r (10m,8m) rise 3m thick 10cm hip over 1m\ncheck watertight r\n').parts.get('r');near(hip.bottom,-.75,1e-3);assert.ok(hip.width>11.9)
 for(const cut of ['brilliant','emerald','princess','hexagon','cabochon']){const gem=make('gem g '+cut+' width 1cm\ncheck watertight g\n').parts.get('g');near(Math.max(gem.width,gem.depth),.01,4e-4,cut);assert.ok(gem.height>.003&&gem.height<.007)}
 const long=make('gem g emerald width (12mm,8mm)\n').parts.get('g');near(long.width,.012,1e-6);near(long.depth,.00792,1e-4)
 for(const kind of ['rose','tulip','daisy','sunflower','lily','poppy']){const model=make('flower f '+kind+' height 40cm\n'),part=id=>model.parts.get('f_'+id);assert.ok(part('petals').top>.33&&part('petals').top<.5,kind+' '+part('petals').top);near(part('stem').bottom,0,.004)}
 const wide=open=>make('flower f tulip height 40cm open '+open+'\n').parts.get('f_petals').width;assert.ok(wide(1)>wide(0)*1.1);assert.match(JSON.stringify(failure('flower f rosse height 40cm')),/rose/)
}
function names(){
 // Colors with names, also from outside, chosen by a condition, and handed to a definition.
 const source='param paint = #a3141a\nparam night = 1\nlet trim = night == 1 ? #101010 : #fafafa\nmat body lacquer paint rough .2\nmat edge trim\ndef lamp(tint) {\n mat glowing tint glow 2\n box b (1cm,1cm,1cm) glowing\n}\nbox a (1cm,1cm,1cm) body\nbox c (1cm,1cm,1cm) edge at (5cm,0,0)\n',color=(model,id)=>model.scene.nodes.find(node=>node.id===id).color
 const usual=make(source);assert.equal(color(usual,'a'),'#a3141a');assert.equal(color(usual,'c'),'#101010');const other=compile(source,{paint:'#00ff00',night:0},quiet);assert.equal(color(other,'a'),'#00ff00');assert.equal(color(other,'c'),'#fafafa');assert.throws(()=>compile(source,{paint:'red'},quiet),error=>error.report.code==='PARAM')
 const lamps=make('mat plain #808080\ndef flag(tint) {\n flower f rose height 40cm color tint\n}\nuse a = flag(#112233)\nuse b = flag(#445566) at (1m,0,0)\n');assert.equal(color(lamps,'a_f_petals'),'#112233');assert.equal(color(lamps,'b_f_petals'),'#445566')
 // A group of one part can be named like the part, and a hull can be turned where it is made.
 const model=make('group g at (10cm,0,0) {\n sphere s (5cm)\n}\noverlay o on g facing front ellipse (2cm,2cm) at (10cm,0)\n');assert.ok(model.parts.get('o').x>.09);assert.match(JSON.stringify(failure('group g {\n sphere s (5cm)\n sphere t (2cm) at (1m,0,0)\n}\noverlay o on g facing front ellipse (2cm,2cm) at (0,0)')),/g_s, g_t/)
 const hull=make('hull h turn (0,90,0) at (0,1m,0) {\n top [(-1m,20cm),(1m,20cm)]\n bottom [(-1m,0),(1m,0)]\n width [(-1m,30cm),(1m,30cm)]\n}\ncheck watertight h\n').parts.get('h');near(hull.width,2,1e-6);near(hull.depth,.3,1e-6);near(hull.bottom,1,1e-6)
}
function outlines(){
 const drum=make('cylinder c (3cm,8cm) round 1cm\ncheck watertight c\n'),part=drum.parts.get('c');near(part.width,.06,1e-7);near(part.height,.08,1e-7);assert.equal(failure('cylinder c (3cm,1cm) round 1cm').code,'ROUND')
 // The STEP file holds the true rounding: two rings of 1 cm around a circle of 2 cm.
 assert.match(exportCad(compile('cylinder c (3cm,8cm) round 1cm\n',{},{...quiet,cad:true}),'step').data.toString(),/TOROIDAL_SURFACE\([^)]*20\.?0*,10\.?0*\)/)
 const square='[(0,0),(4cm,0),(4cm,4cm),(0,4cm)]';
 assert.ok(make('extrude e (1cm) '+square+' corner 1cm\ncheck watertight e\n').parts.get('e').width<.0401);assert.ok(make('lathe l [(0,0),(3cm,0),(2cm,4cm),(3cm,8cm),(0,8cm)] smooth\ncheck watertight l\n').parts.get('l').height>.079)
 // A material may come last, and only once.
 assert.equal(make('mat red #ff0000\nbox b (1cm,1cm,1cm) round 1mm at (0,0,0) red').scene.nodes[0].color,'#ff0000');assert.equal(failure('mat red #ff0000\nmat blue #0000ff\nbox b (1cm,1cm,1cm) red blue').code,'CLAUSE')
}
function edges(){
 // Light sees the sharp edges of a box as rounded, and those of a ball not at all.
 const box=prepare(make('box b (10cm,10cm,10cm)'),{width:32,height:24,samples:1});assert.ok(box.edges);assert.equal(Array.from(box.edges.of).filter(i=>i>=0).length,12);const [width]=box.edges.rows;assert.ok(width>0)
 // Twelve triangles share twelve sharp edges, so every triangle has two of them.
 for(let t=0;t<12;t++){let sharp=0;for(let k=0;k<3;k++)if(Math.hypot(...box.edges.rows.slice(10*t+1+3*k,10*t+4+3*k))>.5)sharp++;assert.equal(sharp,2)}
 assert.equal(prepare(make('sphere s (5cm)'),{width:32,height:24,samples:1}).edges,null)
}
function windows(){
 const text='mat pane glass\nmat gum rubber\nbox block (60cm,40cm,30cm) round 5cm\nhollow shell block wall 2cm\n',one=make(text+'window w in shell facing front rect (20cm,10cm) round 1cm pane frame 1cm gum\nwindow side in shell facing sides ellipse (12cm,12cm) pane sink 5mm\n')
 // The shell keeps its name and loses the wall behind the panes. The panes are closed and thin.
 assert.deepEqual(['shell','w','w_frame','side'].filter(id=>!one.parts.has(id)),[]);const before=volume(meshOf(make(text),'shell')),after=volume(meshOf(one,'shell'));near(before-after,.2*.1*.02+2*Math.PI*.06**2*.02,.0003);assert.ok(one.parts.get('w').depth<.02);assert.ok(volume(meshOf(one,'w'))>0)
 make(text+'window w in shell facing front rect (20cm,10cm) pane\ncheck watertight shell\ncheck watertight w\n');near(one.parts.get('side').width,.59,.006)
 // Closed parts with nothing inside, and outlines beside the part, get advice.
 assert.match(failure('mat pane glass\nbox block (60cm,40cm,30cm)\nwindow w in block facing front rect (20cm,10cm) pane\n').hint,/hollow/);assert.match(failure(text+'window w in shell facing front rect (20cm,10cm) at (2m,0) pane\n').message,/misses/);assert.match(failure(text+'window w in shell facing front rect (20cm,10cm)\n').hint,/glass/)
}
function rows(){
 const ball='sphere s (20cm) detail high\n',row=make(ball+'rivets r on s facing front [(-10cm,0),(10cm,0)] every 2cm radius 4mm\ncheck watertight r\n'),mesh=meshOf(row,'r');assert.equal(pieces(mesh),11);assert.ok(volume(mesh)>0)
 // Heads stand on the surface: none lies deeper than its foot or higher than its height.
 for(const p of points(mesh)){const d=Math.hypot(...p);assert.ok(d>.1975&&d<.2026,'at '+d)}
 for(const kind of ['round','flat','hex','socket','cone'])assert.equal(pieces(meshOf(make(ball+'rivets r on s facing sides [(-5cm,5cm),(5cm,5cm),(0,-6cm)] radius 5mm '+kind+'\ncheck watertight r\n'),'r')),6,kind)
 assert.equal(pieces(meshOf(make('box b (20cm,20cm,2cm)\nrivets r on b facing front [(-8cm,-8cm),(8cm,-8cm),(8cm,8cm),(-8cm,8cm)] closed every 4cm radius 3mm\n'),'r')),16)
 assert.match(failure(ball+'rivets r on s facing front [(1m,0),(2m,0)] every 5cm radius 4mm\n').message,/misses/);assert.equal(failure(ball+'rivets r on s facing front [(0,0),(1cm,0)] every -1cm\n').code,'RANGE')
}
function finishes(){
 // Every named material compiles, stays in range, and clear ones let light through.
 const {words}=require('../dist/vormo.cjs');assert.ok(words.finishes.length>=45);for(const name of words.finishes){const model=make('mat m '+name+'\nsphere s (3cm) m\n'),scene=prepare(model,{width:32,height:24,samples:1}),[m]=scene.materials;assert.ok(m.color.every(x=>x>=0&&x<=1)&&m.metal<=1&&m.rough>=0&&m.rough<=1,name);if(['glass','acrylic','ice','diamond','ruby','amber','frosted','honey'].includes(name))assert.ok(m.clear===1&&m.ior>1.2,name);if(['gold','silver','copper','steel','bronze'].includes(name))assert.equal(m.metal,1)}
}
function patterns(){
 for(const name of ['wood','boards','knit','denim','linen','wicker','rust','patina','terrazzo','scales','bark','leaves','feathers','rays','grass','gravel','asphalt','sand','plaster','masonry','cobbles','shingles','herringbone','hexagons','cracks','cork','canvas','nylon','corduroy','tweed','felt','carpet','treadplate','knurl']){const model=make('mat m '+name+'\nbox b (20cm,20cm,20cm) m\n');const scene=prepare(model,{width:32,height:24,samples:1}),[{rgb,width,height}]=scene.textures;let low=255,high=0;for(let i=0;i<rgb.length;i+=3){low=Math.min(low,rgb[i]);high=Math.max(high,rgb[i])}assert.ok(high-low>(name==='plaster'||name==='nylon'?6:25),name+' is plain '+(high-low));
  // The left and the right border fit together, and so do the top and the bottom.
  const at=(x,y)=>rgb[3*(y*width+x)+1],jump=(a,b)=>{let s=0;for(let i=0;i<width;i++)s+=Math.abs(a(i)-b(i));return s/width};assert.ok(jump(i=>at(0,i),i=>at(width-1,i))<jump(i=>at(width>>1,i),i=>at((width>>1)-1,i))*2+14,name+' has a seam from side to side');assert.ok(jump(i=>at(i,0),i=>at(i,height-1))<jump(i=>at(i,height>>1),i=>at(i,(height>>1)-1))*2+14,name+' has a seam from top to bottom')}
}
initializeBooleans().then(()=>{for(const run of [letters,wires,holes,changes,craft,plants,creatures,shapes,names,outlines,edges,windows,rows,finishes,patterns]){try{run()}catch(error){console.error(run.name);throw error}}console.log(JSON.stringify({passed:true},null,2))}).catch(error=>{console.error(error.report?JSON.stringify(error.report,null,1).slice(0,3000):error);process.exitCode=1})
