const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const {compile, studio, finishGLB, glb} = require('../dist/solidra.cjs')
const source = fs.readFileSync(path.join(__dirname,'../examples/speaker.sdra'), 'utf8')
function unpack(data) {
  assert.equal(data.toString('ascii', 0, 4), 'glTF')
  assert.equal(data.readUInt32LE(8), data.length)
  const jsonEnd = 20 + data.readUInt32LE(12)
  const json = JSON.parse(data.toString('utf8', 20, jsonEnd))
  const bin = data.subarray(jsonEnd + 8)
  assert.equal(bin.length, json.buffers[0].byteLength)
  return {json, bin}
}
function reject(code, declarations) {
  assert.throws(
    () => compile(declarations + '\nbox a (1,1,1) floor'),
    e => e.report?.code === code && e.report.line > 0
  )
}
;(async () => {
  const scene = compile(source)
  const plain = compile(source.replace('look studio', 'look neon'))
  assert.deepEqual(plain.scene.nodes, scene.scene.nodes)
  const normal = studio(scene, 'perspective', 'draft')
  const neon = studio(plain, 'perspective', 'draft')
  assert.notDeepEqual(normal.png, neon.png)
  assert.equal(normal.metrics.subjectCoverage, neon.metrics.subjectCoverage)
  assert.deepEqual(normal.png, studio(scene, 'perspective', 'draft').png)
  assert.equal(normal.metrics.resolution.join('x'), '480x388')
  const withoutShadows = studio(compile(source.replace('shadows soft', 'shadows off')), 'perspective', 'draft')
  const hard = studio(compile(source.replace('shadows soft', 'shadows hard')), 'perspective', 'draft')
  assert.notDeepEqual(normal.png, withoutShadows.png)
  assert.notDeepEqual(normal.png, hard.png)
  assert.notDeepEqual(hard.png, withoutShadows.png)
  const tooDark = studio(compile(source + '\nexposure -8'), 'perspective', 'draft')
  assert(tooDark.metrics.darkFraction > .42)
  assert(tooDark.metrics.suggestions.some(x => x.includes('Raise fill power')))
  const exposure = tooDark.metrics.suggestedEdits.find(edit => edit.setting === 'exposure')?.value
  assert(Number.isFinite(exposure) && exposure > -8)
  const recovered = studio(compile(source + '\nexposure ' + exposure), 'perspective', 'draft')
  assert(recovered.metrics.darkFraction < .42)
  for (const look of ['daylight', 'dusk']) {
    const rendered = studio(compile(source.replace('look studio', 'look ' + look)), 'perspective', 'draft')
    assert.notDeepEqual(rendered.png, normal.png)
    assert.equal(rendered.metrics.look, look)
  }
  reject('LOOK', 'look nope')
  reject('RANGE', 'light key size 12')
  reject('LIGHT', 'light rim from (0,0,0)')
  reject('ORDER', 'exposure 0\nlook studio')
  reject('SHADOW', 'shadows medium')

  const raw = await glb(scene.scene)
  const {json, bin} = unpack(finishGLB(raw, scene.scene, scene.stage, true))
  const original = unpack(Buffer.from(raw))
  assert(bin.subarray(0, original.bin.length).equals(original.bin))
  const m = json.materials[json.meshes[json.nodes.find(n => n.name === 'cabinet').mesh].primitives[0].material]
  assert.equal(m.name, 'walnut')
  for (const tex of [m.pbrMetallicRoughness.baseColorTexture, m.pbrMetallicRoughness.metallicRoughnessTexture, m.normalTexture]) {
    const image = json.images[json.textures[tex.index].source]
    const v = json.bufferViews[image.bufferView]
    assert.equal(image.mimeType, 'image/png')
    assert.equal(v.byteOffset % 4, 0)
    assert.equal(bin.subarray(v.byteOffset + 1, v.byteOffset + 4).toString('ascii'), 'PNG')
    assert.equal(bin.readUInt32BE(v.byteOffset + 16), 512)
    assert(v.byteOffset + v.byteLength <= bin.length)
  }
  assert.equal(json.extensions.KHR_lights_punctual.lights.length, 3)
  assert.equal(json.nodes.filter(n => n.extensions?.KHR_lights_punctual).length, 3)
  assert.equal(json.scenes[0].extras.solidra.shadows, 'soft')
  const unlit = unpack(finishGLB(raw, scene.scene, scene.stage))
  assert.equal(unlit.json.extensions?.KHR_lights_punctual, undefined)
  assert.equal(unlit.json.images.length, json.images.length)
  console.log(JSON.stringify({
    passed: true, presets: 4, shadowModes: 3, invalidCases: 5,
    embeddedPNGTextures: json.images.length, optionalLights: 3,
    verifiedVertexBufferUnchanged: true,
    renderDiagnostics: {studio: normal.metrics, lowExposure: tooDark.metrics}
  }, null, 2))
})().catch(error => { console.error(error); process.exitCode = 1 })

