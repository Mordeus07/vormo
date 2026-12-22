// Skin, lashes, brows, beard, nails, folds and the small movements that make a person look alive.
const assert=require('node:assert/strict')
const {compile,initializeBooleans,studio}=require('../dist/vormo.cjs')
const {inflateSync}=require('node:zlib')

const quiet={audit:false},near=(a,b,tolerance,label='')=>assert.ok(Math.abs(a-b)<=tolerance,label+' '+a+' is not '+b)
const nodeOf=(model,id)=>model.scene.nodes.find(node=>node.id===id),points=mesh=>Array.from({length:mesh.position.length/3},(_,i)=>mesh.position.slice(3*i,3*i+3))
// Pixels of a PNG without row filters, as Vormo writes them.
function pixels(base64){
 const data=Buffer.from(base64,'base64'),width=data.readUInt32BE(16),height=data.readUInt32BE(20),parts=[];let at=8
 while(at<data.length){const size=data.readUInt32BE(at),name=data.toString('latin1',at+4,at+8);if(name==='IDAT')parts.push(data.subarray(at+8,at+8+size));at+=12+size}
 const raw=inflateSync(Buffer.concat(parts));return {width,height,at:(x,y)=>[0,1,2].map(k=>raw[y*(3*width+1)+1+3*x+k])}
}
// How much the relief of a picture tilts, on average over the front of the face.
function roughness(model,id){
 const p=pixels(model.scene.images['figure:'+id+':normal']);let sum=0,n=0
 for(let y=Math.round(p.height*.12);y<p.height*.6;y+=3)for(let x=Math.round(p.width*.36);x<p.width*.64;x+=3){const [a,b,c]=p.at(x,y).map(v=>v/127.5-1);assert.ok(c>.3);sum+=Math.hypot(a,b);n++}
 return {average:sum/n,size:p.width}
}
const act=`act calm on p duration 7 {
 idle
 face smile 1 from 3 to 6.5
}
check feet calm within 1mm
`
function young(){
 const model=compile('person p height 1.7m age 26 female 1 haircut bob nails #8a1f3a\n'+act,{},quiet)
 for(const id of ['p_brows','p_lashes','p_nails_left','p_eye_corners'])assert.ok(nodeOf(model,id),id)
 assert.equal(nodeOf(model,'p_beard'),undefined);assert.equal(nodeOf(model,'p_nails_left').color,'#8a1f3a')
 // Every lash starts at an eye, and nails lie on the finger tips.
 const lashes=points(nodeOf(model,'p_lashes').mesh),eyes=['p_eye_left','p_eye_right'].map(id=>model.parts.get(id))
 for(let i=0;i<lashes.length;i+=12){const far=Math.min(...eyes.map(eye=>Math.hypot(lashes[i][0]-eye.x,lashes[i][1]-eye.y,lashes[i][2]-eye.z)));assert.ok(far>.009&&far<.021,'Lash at '+far)}
 const hand=model.parts.get('p_hand_left'),nails=model.parts.get('p_nails_left');assert.ok(nails.bottom<hand.bottom+.005&&nails.bottom>hand.bottom-.006)
 // The rig carries them: a blink lowers the upper lashes.
 const skin=model.scene.motion.skins.find(skin=>skin.part==='p_lashes'),blink=skin.correctives.find(shape=>shape.driver==='blink_left');assert.ok(blink.maxDisplacementM>.006&&blink.maxDisplacementM<.03)
 const clip=model.scene.motion.clips[0],track=id=>clip.tracks.find(track=>track.joint===id)
 assert.ok(new Set(track('eye_left').keys.map(key=>(key.turn||[]).map(x=>x.toFixed(3)).join())).size>4,'The eyes rest on several places')
 assert.ok(track('root').keys.some(key=>Math.abs(key.offset[0])>.01),'The weight moves from leg to leg')
 assert.ok(track('blink_left').keys.some(key=>key.value>.12&&key.value<.2),'A smile narrows the eyes')
 return model
}
function old(young){
 const model=compile('person p height 1.7m age 78 beard .6 haircut short detail standard\n',{},quiet),beard=points(nodeOf(model,'p_beard').mesh),lips=model.parts.get('p_mouth')
 assert.ok(beard.length>10000);const xs=beard.map(p=>p[0]);near(Math.max(...xs),-Math.min(...xs),.012,'The beard has two sides')
 assert.ok(Math.min(...beard.map(p=>p[1]))<lips.bottom-.02)
 const a=roughness(young,'p_head'),b=roughness(model,'p_head');assert.equal(a.size,1024);assert.ok(a.average>.03&&a.average<.3,'Pores '+a.average);assert.ok(b.average>a.average*1.25,'Wrinkles '+b.average+' against '+a.average)
}
function folds(){
 // Folds lift the shirt and never sink it below the plain cut. Light figures stay plain and quick.
 const plain=compile('person p height 1.7m haircut bald detail low',{},quiet);assert.equal(nodeOf(plain,'p_brows'),undefined);assert.equal(nodeOf(plain,'p_nails_left'),undefined);assert.equal(plain.scene.images['figure:p_head:normal'],undefined)
 // Skin continues below the edge of a long sleeve.
 const long=compile('person p height 1.7m sleeves .95 haircut bald detail low',{},quiet),arm=long.parts.get('p_arm_left'),hand=long.parts.get('p_hand_left'),shirt=long.parts.get('p_shirt');assert.ok(arm.bottom<=hand.top+.004);assert.ok(arm.top>shirt.bottom)
 // A camera inside the scene also frames the fast preview.
 const wide=studio(plain,'perspective','draft').metrics,close=studio(compile('camera from (0,1.6m,1.2m) to (0,1.6m,0) lens 85\nperson p height 1.7m haircut bald detail low',{},quiet),'perspective','draft').metrics
 assert.ok(close.coverage===undefined||close.coverage>wide.coverage*.8)
}
initializeBooleans().then(()=>{old(young());folds();console.log(JSON.stringify({passed:true},null,2))}).catch(error=>{console.error(error.report?JSON.stringify(error.report,null,1).slice(0,3000):error);process.exitCode=1})
