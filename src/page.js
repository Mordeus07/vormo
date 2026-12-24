// A web page with the model in it. It works without a network and can be sent as one file.
import {gunzipSync} from 'node:zlib'
import packed from 'vormo-page'
import {glb} from './core.js'
import {withSetting} from './setting.js'
import {finishGLB} from './surface.js'

const escape=text=>text.replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'})[c])
export async function makePage(result,model,name){
 const placed=withSetting(result);let place=null
 // The surroundings are a model of their own, so that the page can hide them.
 if(placed.subject){const scene={...placed.scene,nodes:placed.scene.nodes.filter(node=>node.id.startsWith('setting0_'))};delete scene.motion;if(scene.nodes.length)place=finishGLB(await glb(scene),scene,placed.stage)}
 const {stage}=result,data={name,model:model.toString('base64'),place:place?.toString('base64')??null,stage:{exposure:stage.exposure,ambient:stage.ambient,lights:stage.lights,sky:stage.sky||null,camera:stage.camera,ground:/^#/.test(stage.ground)?stage.ground:null}}
 return gunzipSync(Buffer.from(packed,'base64')).toString('utf8').replaceAll('/* TITLE */',()=>escape(result.scene.name)).replace('/* DATA */',()=>JSON.stringify(data).replaceAll('<','\\u003c'))
}
