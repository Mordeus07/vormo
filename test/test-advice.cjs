// The advice that comes with a photo names what gives a model away, and stays silent on careful ones.
const assert=require('node:assert/strict')
const {advise,compile,initializeBooleans}=require('../dist/vormo.cjs')

const codes=source=>advise(compile(source,{},{audit:false})).map(item=>item.code)
initializeBooleans().then(()=>{
 const bare=codes('mat paint #a01010\nbox body (40cm,30cm,20cm) paint\nsphere knob (3cm) paint at (0,0,11cm)\n');for(const code of ['EVEN','BLANK','FEW_SMALL','NO_PLACE'])assert.ok(bare.includes(code),code+' in '+bare)
 // Wear, a place and small parts answer it.
 const rich=codes('setting table\nmat paint lacquer #a01010 worn .2 dirt .1\nmat steel brushed\nbox body (40cm,30cm,20cm) paint\nstrip seam on body facing front [(-18cm,10cm),(18cm,10cm)] width 2mm steel\nrecess front body facing front rect (10cm,6cm) depth 3mm\nrepeat i in 16 {\n cylinder screw (4mm,6mm) steel turn (90,0,0) at (i*2.3cm-17cm,-13cm,10cm)\n}\n');assert.deepEqual(rich,[])
 // Cloth without folds, black windows and loose cords.
 const bag='setting room\nmat cloth canvas #3b5673\nbox raw (30cm,40cm,16cm) cloth round 4cm\n';assert.ok(codes(bag).includes('STIFF'));assert.ok(!codes(bag+'roughen bag raw by 8mm size 15cm folds\n').includes('STIFF'))
 assert.ok(codes('mat dark lacquer #08090b rough .1\nmat paint #a01010 worn .2\nbox cab (1m,1m,1m) paint\noverlay pane on cab facing front rect (50cm,40cm) dark\n').includes('BLACK_GLASS'))
 const box='mat m #222222\nbox a (10cm,10cm,10cm) m at (0,5cm,0)\nbox b (10cm,10cm,10cm) m at (40cm,5cm,0)\n';assert.ok(codes(box+'cable cord (3mm) [(4cm,5cm,0),(20cm,2cm,0),(30cm,2cm,0)] m\n').includes('LOOSE_END'));assert.ok(!codes(box+'cable cord (3mm) [(4cm,5cm,0),(20cm,2cm,0),(36cm,5cm,0)] m\n').includes('LOOSE_END'))
 assert.ok(codes(box+'tube hose (4mm) [(4cm,5cm,0),(20cm,2cm,0),(30cm,9cm,0)] m cap\n').includes('LOOSE_END'));assert.ok(!codes(box+'tube hose (4mm) [(4cm,5cm,0),(20cm,2cm,0),(36cm,5cm,0)] m cap\n').includes('LOOSE_END'))
 // Words that hang over the edge are reported by every check.
 const cut=compile('box a (10cm,4cm,1cm)\noverlay w on a facing front text "VORMO" size 3cm raise .3mm\n',{},{}).summary.warnings.find(w=>w.code==='TEXT_CUT');assert.ok(cut&&/cuts off/.test(cut.message));assert.ok(!(compile('box a (30cm,4cm,1cm)\noverlay w on a facing front text "VORMO" size 3cm raise .3mm\n',{},{}).summary.warnings||[]).some(w=>w.code==='TEXT_CUT'))
 console.log(JSON.stringify({passed:true},null,2))
}).catch(error=>{console.error(error.report?JSON.stringify(error.report,null,1).slice(0,1500):error);process.exitCode=1})
