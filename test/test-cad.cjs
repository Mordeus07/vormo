const assert=require('node:assert/strict')
const {inflateRawSync}=require('node:zlib')
const {compile,exportCad,exportSection,parsePlane,initializeBooleans}=require('../dist/vormo.cjs')

const near=(a,b,tolerance,label='')=>assert.ok(Math.abs(a-b)<=tolerance,label+' '+a+' is not '+b)
const model=source=>compile(source,{},{audit:false,cad:true})
// A small STEP reader that knows nothing about the writer.
function parse(text){
 const items=new Map(),data=text.slice(text.indexOf('DATA;')+5,text.lastIndexOf('ENDSEC;'))
 function values(s,at){
  const out=[]
  for(let i=at+1;;){
   const c=s[i]
   if(c===')')return [out,i+1]
   if(c===','){i++;continue}
   if(c==='('){const [v,n]=values(s,i);out.push(v);i=n;continue}
   if(c==="'"){let j=i+1;while(s[j]!=="'"||s[j+1]==="'")j+=s[j]==="'"?2:1;out.push(s.slice(i+1,j));i=j+1;continue}
   const hit=/^[^,()]+/.exec(s.slice(i,i+60))[0];out.push(hit[0]==='#'?{ref:Number(hit.slice(1))}:/^[-+.\d]/.test(hit)&&!/^\.[A-Z]/.test(hit)?Number(hit):hit);i+=hit.length
  }
 }
 for(const [,id,name,rest] of data.matchAll(/#(\d+)=([A-Z_0-9]+)(\(.*\));/g))items.set(Number(id),{name,args:values(rest,0)[0]})
 const get=x=>items.get(x.ref),point=x=>get(x).args[1]
 return {items,get,point,all:name=>[...items.values()].filter(item=>item.name===name)}
}
const sub=(a,b)=>a.map((x,i)=>x-b[i]),dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0),size=a=>Math.hypot(...a)
// Every edge joins two faces in opposite directions, and every corner lies on the surfaces around it.
function inspect(text){
 const step=parse(text),uses=new Map(),kinds={}
 let worst=0
 for(const face of step.all('ADVANCED_FACE')){
  const surface=step.get(face.args[2]);kinds[surface.name]=(kinds[surface.name]||0)+1
  const distance=p=>{
   if(surface.name==='B_SPLINE_SURFACE_WITH_KNOTS')return 0
   const [,place,...size1]=surface.args,[,o,z]=step.get(place).args,axis=step.point(z),d=sub(p,step.point(o)),h=dot(d,axis),q=size(sub(d,axis.map(x=>x*h)))
   if(surface.name==='PLANE')return h
   if(surface.name==='CYLINDRICAL_SURFACE')return q-size1[0]
   if(surface.name==='CONICAL_SURFACE')return (q-size1[0]-h*Math.tan(size1[1]))*Math.cos(size1[1])
   if(surface.name==='SPHERICAL_SURFACE')return size(d)-size1[0]
   return Math.hypot(q-size1[0],h)-size1[1]
  }
  for(const bound of face.args[1])for(const oriented of step.get(step.get(bound).args[1]).args[1]){
   const {args}=step.get(oriented),edge=step.get(args[3]);uses.set(args[3].ref,[...(uses.get(args[3].ref)||[]),args[4]])
   for(const end of [edge.args[1],edge.args[2]])worst=Math.max(worst,Math.abs(distance(step.point(step.get(end).args[1]))))
  }
 }
 for(const directions of uses.values())assert.deepEqual(directions.sort(),['.F.','.T.'])
 const vertices=step.all('VERTEX_POINT').length,solids=step.all('MANIFOLD_SOLID_BREP').length+step.all('BREP_WITH_VOIDS').length
 return {kinds,worst,edges:uses.size,vertices,faces:step.all('ADVANCED_FACE').length,solids,step}
}
function step(){
 const only=source=>inspect(exportCad(model(source),'step',new Date(0)).data)
 const box=only('box a (4cm,3cm,2cm)\n');assert.deepEqual([box.faces,box.edges,box.vertices],[6,12,8]);assert.deepEqual(box.kinds,{PLANE:6})
 const cylinder=only('cylinder a (1cm,3cm) turn (20,0,40)\n');assert.deepEqual(cylinder.kinds,{CYLINDRICAL_SURFACE:2,PLANE:2});near(cylinder.step.all('CYLINDRICAL_SURFACE')[0].args[2],10,1e-9)
 assert.deepEqual(only('sphere a (1cm)\n').kinds,{SPHERICAL_SURFACE:2});assert.deepEqual(only('ring a (2cm,5mm)\n').kinds,{TOROIDAL_SURFACE:4})
 assert.deepEqual(only('box a (4cm,3cm,2cm) round 4mm\n').kinds,{SPHERICAL_SURFACE:8,CYLINDRICAL_SURFACE:12,PLANE:6})
 const cone=only('lathe a [(0,0),(1cm,0),(5mm,2cm),(0,3cm)]\n');assert.deepEqual(cone.kinds,{PLANE:1,CONICAL_SURFACE:4})
 // Boolean results keep the surfaces of their parts. Rounding a hole gives a ring, bevelling it a cone.
 const source='box b (4cm,2cm,4cm)\ncylinder c (8mm,3cm)\nsubtract d b [c]\nfillet e d radius 2mm edges top\nchamfer f e size 1mm edges bottom\n',part=only(source)
 assert.equal(part.kinds.TOROIDAL_SURFACE,2);assert.equal(part.kinds.CONICAL_SURFACE,2);assert.ok(!part.kinds.B_SPLINE_SURFACE_WITH_KNOTS);assert.ok(part.faces<30)
 near(part.step.all('TOROIDAL_SURFACE')[0].args[2],10,1e-5);near(part.step.all('TOROIDAL_SURFACE')[0].args[3],2,1e-9)
 const hollow=only('box m (4cm,2cm,4cm)\nsphere v (6mm)\nsubtract h m [v]\n');assert.equal(hollow.step.all('BREP_WITH_VOIDS').length,1)
 const cross=only('cylinder a (8mm,4cm)\ncylinder b (8mm,4cm) turn (90,0,0)\nunion t [a,b]\n');assert.equal(cross.kinds.CYLINDRICAL_SURFACE>=8,true)
 for(const result of [box,cylinder,cone,part,hollow,cross])near(result.worst,0,2e-6,'Corners lie on their surfaces')
 // A mirrored group moves its exact surfaces too.
 const moved=only('group g mirror x turn (0,30,0) at (5cm,1cm,2cm) {\n box b (4cm,2cm,4cm)\n cylinder c (8mm,3cm) at (5mm,0,0)\n subtract d b [c]\n fillet e d radius 2mm edges top\n}\n');assert.deepEqual([moved.kinds.TOROIDAL_SURFACE,moved.kinds.B_SPLINE_SURFACE_WITH_KNOTS],[2,undefined]);near(moved.worst,0,2e-6)
 // Free forms become splines and close with their flat ends.
 const profile='profile p rect (2cm,3cm) round 5mm\n'
 const sweep=only(profile+'sweep s p along [(0,0,0),(0,10cm,0),(5cm,20cm,0)]\n');assert.equal(sweep.kinds.PLANE,2);assert.ok(sweep.kinds.B_SPLINE_SURFACE_WITH_KNOTS>=8)
 assert.equal(only('tube t (1cm) [(0,0,0),(0,10cm,0),(4cm,14cm,0)] cap\n').kinds.PLANE,2)
 const report=exportCad(model('blob b blend 1cm {\n ball (0,0,0) radius 3cm\n}\n'),'step').report
 assert.equal(report.exact,false);assert.ok(report.parts[0].flatFaces>100&&report.note.includes('b'))
 assert.throws(()=>exportCad(model('tube t (1cm) [(0,0,0),(0,10cm,0)]\n'),'step'),error=>error.report.code==='EXPORT'&&error.report.parts[0]==='t')
 return part.kinds
}
function printing(){
 const result=model('mat red #ff0000\nbox a (4cm,3cm,2cm) red floor\nsphere b (1cm) at (6cm,1cm,0)\n')
 const stl=exportCad(result,'stl').data,count=stl.readUInt32LE(80);assert.equal(stl.length,84+50*count)
 let volume=0,low=Infinity
 for(let i=0;i<count;i++){const p=[1,2,3].map(k=>[0,1,2].map(c=>stl.readFloatLE(84+50*i+12*k+4*c)));low=Math.min(low,...p.map(q=>q[2]));volume+=dot(p[0],[p[1][1]*p[2][2]-p[1][2]*p[2][1],p[1][2]*p[2][0]-p[1][0]*p[2][2],p[1][0]*p[2][1]-p[1][1]*p[2][0]])/6}
 near(volume,24000+4/3*Math.PI*1000,25,'STL volume');near(low,0,1e-5)
 const zip=exportCad(result,'3mf').data,files={}
 for(let at=0;zip.readUInt32LE(at)===0x04034b50;){const n=zip.readUInt32LE(at+18),name=zip.readUInt16LE(at+26);files[zip.toString('utf8',at+30,at+30+name)]=inflateRawSync(zip.subarray(at+30+name,at+30+name+n)).toString();at+=30+name+n}
 const text=files['3D/3dmodel.model'];assert.ok(files['[Content_Types].xml']&&files['_rels/.rels']);assert.match(text,/unit="millimeter"/);assert.match(text,/name="a" pid="1" pindex="0"/);assert.match(text,/displaycolor="#FF0000"/)
 const vertices=(text.match(/<vertex /g)||[]).length,triangles=(text.match(/<triangle /g)||[]).length;assert.equal(vertices,triangles/2+4) // Two closed bodies.
}
function drawings(){
 const result=model('box b (8cm,2cm,5cm) round 3mm\ncylinder c (8mm,3cm) at (1cm,0,5mm)\nsubtract d b [c]\n')
 const top=exportSection(result,parsePlane('y=0')).report
 assert.deepEqual(top.size,[80,50]);assert.deepEqual(top.parts[0].circles,[{diameterMm:16,centerMm:[10,-5]}])
 near(top.parts[0].areaMm2,80*50-(4-Math.PI)*9-Math.PI*64,.5)
 const {dxf}=exportSection(result,parsePlane('y=0'));assert.equal((dxf.match(/\nCIRCLE\n/g)||[]).length,1);assert.equal((dxf.match(/\nLINE\n/g)||[]).length,4);assert.equal((dxf.match(/\nARC\n/g)||[]).length,4)
 assert.deepEqual(exportSection(result,parsePlane('x=1cm')).report.size,[50,20])
 assert.throws(()=>exportSection(result,parsePlane('z=9cm')),error=>error.report.code==='EXPORT');assert.throws(()=>parsePlane('w=1'))
 // Overhangs: a table top needs support, a cone that opens at 40 degrees does not.
 const check=source=>compile(source,{},{audit:false})
 assert.throws(()=>check('box a (1cm,4cm,1cm) floor\nbox b (6cm,5mm,1cm) on a\nunion t [a,b]\ncheck overhang t atmost 45deg\n'),error=>Math.abs(error.report.errors[0].areaM2-5e-4)<1e-9&&error.report.errors[0].steepestDeg===90)
 check('lathe c [(0,0),(1cm,0),(3cm,3cm),(0,3cm)]\ncheck overhang c atmost 45deg\n')
}
initializeBooleans().then(()=>{const faces=step();printing();drawings();console.log(JSON.stringify({passed:true,faces}))}).catch(error=>{console.error(error.report?JSON.stringify(error.report,null,1):error);process.exitCode=1})
