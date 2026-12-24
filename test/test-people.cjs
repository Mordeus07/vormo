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
 assert.ok(beard.length>10000);const xs=beard.map(p=>p[0]);near(xs.reduce((a,b)=>Math.max(a,b)),-xs.reduce((a,b)=>Math.min(a,b)),.012,'The beard has two sides')
 assert.ok(beard.reduce((low,p)=>Math.min(low,p[1]),9)<lips.bottom-.02)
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
// Hats and sweaters are cut to the person who wears them.
function clothes(){
 const bare=compile('person p height 1.8m age 40 haircut short sleeves 1\n',{},quiet),model=compile('person p height 1.8m age 40 haircut short sleeves 1 top rollneck shirt #20304a hat captain\n',{},quiet),head=points(nodeOf(bare,'p_head').mesh),part=id=>model.parts.get(id)
 for(const id of ['p_hat','p_hat_band','p_hat_visor','p_hat_cord','p_hat_badge','p_collar'])assert.ok(nodeOf(model,id),id)
 // The hat sits on the head: it covers the crown, leaves the eyes free, and the band is hardly wider than the skull.
 const crown=Math.max(...head.map(p=>p[1])),eye=(part('p_eye_left').lo[1]+part('p_eye_left').hi[1])/2,band=points(nodeOf(model,'p_hat_band').mesh);assert.ok(part('p_hat').hi[1]>crown+.005);assert.ok(Math.min(...band.map(p=>p[1]))>eye+.005)
 const skull=head.filter(p=>p[1]>eye+.03),wide=Math.max(...skull.map(p=>p[0]));assert.ok(part('p_hat_band').hi[0]>wide&&part('p_hat_band').hi[0]<wide+.012,'Band '+part('p_hat_band').hi[0]+' skull '+wide)
 assert.ok(part('p_hat_visor').hi[2]>Math.max(...head.map(p=>p[2])),'The visor stands out over the face')
 // No hair of a short haircut is left above the band, and the hat moves with the head.
 assert.ok(Math.max(...points(nodeOf(model,'p_hair').mesh).map(p=>p[1]))<crown);assert.equal(model.scene.motion.attachments.find(a=>a.part==='p_hat').joint,'head')
 // The collar closes around the neck below the chin and reaches into the sweater.
 const collar=part('p_collar');assert.ok(collar.hi[1]<eye-.06&&collar.lo[1]<part('p_shirt').hi[1]-.01);near((collar.lo[0]+collar.hi[0])/2,0,.004);const wideAt=(list,y)=>{const x=list.filter(p=>Math.abs(p[1]-y)<.005).map(p=>p[0]);return Math.max(...x)-Math.min(...x)}
 // Two layers of wool on each side of the neck, at every height that is seen.
 for(const down of [.01,.02,.03,.04]){const y=collar.hi[1]-down,more=wideAt(points(nodeOf(model,'p_collar').mesh),y)-wideAt(head,y);assert.ok(more>.012&&more<.04,'Collar '+more)}
 const settings=model.scene.presentation.surfaces;assert.equal(settings.p_shirt.pattern.style,'knit');assert.equal(settings.p_collar.pattern.color,'#20304a');assert.ok(nodeOf(model,'p_shirt').mesh.uv.some(x=>x))
 for(const hat of ['cap','beanie','brim','chef','hard'])assert.ok(nodeOf(compile('person p detail low hat '+hat+' hat_color #334455\n',{},quiet),'p_hat').color==='#334455',hat)
 assert.throws(()=>compile('person p hat captian\n',{},quiet),error=>/captain/.test(JSON.stringify(error.report)))
}
// Jackets, coats, vests, ties and aprons lie over the shirt and move with the body.
function outerwear(){
 const kinds=['jacket','coat','vest','chef'],model=compile(kinds.map((kind,i)=>'person '+kind+' height 1.8m detail low wear '+kind+' #304050'+(kind==='jacket'?' tie #a01c20':kind==='chef'?' apron #222222 hat chef':'')+' at ('+i*2+'m,0,0)').join('\n')+'\n',{},quiet),part=(who,id)=>model.parts.get(who+'_'+id)
 for(const kind of kinds){
  const own=part(kind,kind),shirt=part(kind,'shirt');for(const id of [kind,kind+'_trim',kind+'_buttons',kind+'_edge'])assert.ok(points(nodeOf(model,kind+'_'+id).mesh).every(p=>p.every(Number.isFinite)),kind+' '+id);assert.equal(nodeOf(model,kind+'_'+kind).color,'#304050')
  // It hangs outside the shirt in front and behind, and the trim lies on it.
  assert.ok(own.lo[2]<shirt.lo[2]&&own.hi[2]>shirt.hi[2]-.004,kind);const trim=part(kind,kind+'_buttons');assert.ok(trim.hi[2]>own.lo[2]+.1&&trim.hi[2]<own.hi[2]+.03,kind+' buttons');assert.ok(model.scene.motion.skins.some(skin=>skin.part===kind+'_'+kind),kind+' follows the bones')
 }
 // Hems: a coat reaches below the hands, a vest ends at the belt and leaves the arms to the shirt.
 assert.ok(part('coat','coat').lo[1]<.62*1.02&&part('jacket','jacket').lo[1]>.75);assert.ok(part('vest','vest').width<part('vest','shirt').width-.08);assert.ok(Math.abs(part('jacket','jacket').width-part('jacket','shirt').width)<.09)
 // The tie shows in the opening, and the apron covers the front.
 assert.ok(part('jacket','tie').width<.1&&part('jacket','tie').height>.35);assert.ok(part('jacket','shirt_collar'));const apron=part('chef','apron');assert.ok(apron.hi[2]>part('chef','chef').hi[2]&&apron.height>.7);assert.ok(part('chef','hat').hi[1]>part('chef','head').hi[1]+.08)
 assert.throws(()=>compile('person p wear jaket\n',{},quiet),error=>/jacket/.test(JSON.stringify(error.report)))
}
// Ready poses keep the feet on the ground and the bones as long as they are.
function poses(){
 const all=['stand','sit','kneel','walk','run','wave','cheer','point','hips','hold','ride'],model=compile(all.map((pose,i)=>'person '+pose+' height 1.8m detail low pose '+pose+' at ('+i*2+'m,0,0)').join('\n')+'\n',{},quiet),part=(who,id)=>model.parts.get(who+'_'+id),tops={}
 for(const [i,who] of all.entries()){
  const own=[...model.parts.values()].filter(p=>p.figure===who),low=Math.min(...own.map(p=>p.bottom));near(low,0,who==='stand'?.004:1e-6,who);tops[who]=part(who,'head').top
  for(const id of ['shirt','trousers','hand_left','shoe_right'])assert.ok(points(nodeOf(model,who+'_'+id).mesh).every(p=>p.every(Number.isFinite)),who+' '+id);near(part(who,'head').width,part('stand','head').width,.012,who+' '+i)
 }
 assert.ok(tops.sit<tops.stand-.35&&tops.sit>1.2,'Sitting '+tops.sit);assert.ok(tops.kneel<tops.stand-.3);near(tops.wave,tops.stand,.01)
 assert.ok(part('wave','hand_left').bottom>part('wave','head').lo[1]);assert.ok(part('wave','hand_right').top<1.05);assert.ok(part('cheer','hand_right').bottom>1.6);assert.ok(part('point','hand_right').hi[2]>.55);assert.ok(part('hold','hand_left').hi[2]>.35)
 // The seat lies about .27 of the height above the feet.
 const seat=points(nodeOf(model,'sit_trousers').mesh).filter(p=>p[2]<.05).reduce((m,p)=>Math.min(m,p[1]),9);near(seat/1.8,.27,.03,'Seat')
 assert.throws(()=>compile('person p detail low pose sit\nact a on p duration 1 {\n idle\n}\n',{},quiet),error=>/already holds the pose/.test(error.report.message))
 const dressed=compile('person p detail low glasses sun gloves #202020 top sweater\n',{},quiet),lens=dressed.parts.get('p_lenses'),eye=dressed.parts.get('p_eye_left');assert.ok(lens.back>eye.hi[2]-.012&&lens.bottom<eye.y&&lens.top>eye.y&&lens.hi[0]>eye.hi[0]);assert.equal(nodeOf(dressed,'p_hand_left').color,'#202020');assert.ok(dressed.parts.get('p_shirt').width>model.parts.get('stand_shirt').width+.02,'Long sleeves')
}
initializeBooleans().then(()=>{old(young());folds();clothes();outerwear();poses();console.log(JSON.stringify({passed:true},null,2))}).catch(error=>{console.error(error.report?JSON.stringify(error.report,null,1).slice(0,3000):error);process.exitCode=1})
