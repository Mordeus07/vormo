// Models of other programs: the own GLB comes back unchanged, and STL and OBJ files are read.
const assert=require('node:assert/strict')
const {compile,finishGLB,glb,initializeBooleans}=require('../dist/vormo.cjs')

const near=(a,b,tolerance,label='')=>assert.ok(Math.abs(a-b)<=tolerance,label+' '+a+' is not '+b)
const files={},options={audit:false,readBytes:name=>files[name]&&{id:name,data:files[name]}},make=source=>compile(source,{},options)
function failure(source){try{make(source)}catch(error){assert.ok(error.report,error.stack);return error.report}assert.fail('Expected an error for '+source)}
async function main(){
 await initializeBooleans()
 const source='mat paint #a3141a rough .3\nmat steel brushed\nmat tiles bricks #a4553d #c8beb0 tile 20cm\nmat pane glass\nmat lit #ffd9a0 glow 2\nbox seat (40cm,4cm,40cm) paint at (0,45cm,0)\ncylinder leg (3cm,43cm) steel under seat\nbox wall (1m,1m,10cm) tiles at (0,50cm,-40cm)\nsphere ball (8cm) pane at (0,60cm,0)\nsphere lamp (3cm) lit at (30cm,70cm,0)\n',first=make(source)
 files['chair.glb']=Buffer.from(finishGLB(await glb(first.scene),first.scene,first.stage,false));const back=make('import c "chair.glb"\nbox other (1cm,1cm,1cm)\n'),ids=back.scene.nodes.map(node=>node.id).filter(id=>id.startsWith('c_'));assert.ok(ids.length>=5,ids.join())
 // Sizes, colors, light and glass survive, and the pictures of the pattern come along.
 const all=ids.map(id=>back.parts.get(id)),lo=[0,1,2].map(k=>Math.min(...all.map(p=>p.lo[k]))),hi=[0,1,2].map(k=>Math.max(...all.map(p=>p.hi[k])));for(let k=0;k<3;k++){near(lo[k],first.summary.bounds.min[k],1e-5);near(hi[k],first.summary.bounds.max[k],1e-5)}
 const nodes=back.scene.nodes.filter(node=>node.id.startsWith('c_'));assert.ok(nodes.some(node=>node.color==='#a3141a'));assert.ok(nodes.some(node=>node.glow>1));assert.ok(Object.values(back.scene.presentation.finishes).includes('glass'));assert.ok(Object.keys(back.scene.images).length>=1)
 const triangles=model=>model.scene.nodes.filter(node=>node.id.startsWith('c_')).reduce((sum,node)=>sum+node.mesh.index.length/3,0);assert.equal(triangles(back),first.summary.triangles)
 // Sizes, turns and one material for all.
 const sized=make('mat gold brass\nimport c "chair.glb" height 2m centered turn (0,90,0) at (3m,0,0) mat gold\n'),b=sized.summary.bounds;near(b.max[1]-b.min[1],2,1e-5);near(b.min[1],0,1e-6);assert.ok(sized.scene.nodes.every(node=>node.color===sized.scene.nodes[0].color))
 // STL: a tetrahedron in millimetres with Z up. OBJ: a square with two materials.
 const corners=[[0,0,0],[10,0,0],[0,10,0],[0,0,20]],faces=[[0,2,1],[0,1,3],[1,2,3],[0,3,2]],stl=Buffer.alloc(84+50*4);stl.writeUInt32LE(4,80);faces.forEach((f,i)=>f.forEach((v,k)=>corners[v].forEach((x,q)=>stl.writeFloatLE(x,84+50*i+12+12*k+4*q))));files['t.stl']=stl
 const solid=make('import t "t.stl"\ncheck watertight t_mesh\n').parts.get('t_mesh');near(solid.height,.02,1e-7);near(solid.width,.01,1e-7)
 files['t2.stl']=Buffer.from('solid a\n'+faces.map(f=>'facet normal 0 0 0\nouter loop\n'+f.map(v=>'vertex '+corners[v].join(' ')).join('\n')+'\nendloop\nendfacet').join('\n')+'\nendsolid');near(make('import t "t2.stl"\n').parts.get('t_mesh').height,.02,1e-7)
 files['s.obj']=Buffer.from('v 0 0 0\nv 1 0 0\nv 1 1 0\nv 0 1 0\nusemtl Red Paint\nf 1 2 3\nusemtl blue\nf -4 -2 -1\n');const flat=make('import s "s.obj" scale .5\n');near(flat.parts.get('s_red').width,.5,1e-9);assert.ok(flat.parts.has('s_blue'))
 // Errors say what to do.
 assert.equal(failure('import c "none.glb"\n').code,'IMPORT');files['bad.glb']=Buffer.from('not a model at all, sorry');assert.match(failure('import c "bad.glb"\n').message,/not a GLB/);files['cut.glb']=files['chair.glb'].subarray(0,files['chair.glb'].length>>1);assert.equal(failure('import c "cut.glb"\n').code,'IMPORT');assert.match(failure('import c "c.fbx"\n').hint,/glb/)
 console.log(JSON.stringify({passed:true,triangles:triangles(back)},null,2))
}
main().catch(error=>{console.error(error.report?JSON.stringify(error.report,null,1).slice(0,2000):error);process.exitCode=1})
