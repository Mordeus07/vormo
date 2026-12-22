# N3 0.3 appearance

See [Controls.md](Controls.md) for new material and AO settings.

The studio render and exported asset in this release are built from worklight.n3. Use the included speaker.n3 to compare custom appearances against the earlier release.

## Start with a look

Use one preset, then override the settings you need. A new scene defaults to studio lighting and soft shadows. Set look before other appearance statements. Use the presets to explore different images without changing the geometry.

~~~text
model "Pedestal"
look studio
shadows soft
camera (30, 16)
light key #fff1df power 3.4 from (-3,4,3) size .55

mat top walnut
mat foot brushed #75828c
box platform (50cm,3cm,35cm) top round 5mm
box base (45cm,4cm,30cm) foot under platform round 5mm
check touch base platform
~~~

| Statement | Setting |
| --- | --- |
| look studio | Warm key and cool fill, with a neutral stage |
| look daylight | Bright, warm key with cooler fill |
| look dusk | Warm key and a blue rim |
| look neon | Cyan key and magenta rim |
| shadows soft | Sample light directions to produce a penumbra |
| shadows hard | Use a single direction per light |
| shadows off | Disable shadows and screen-space ambient occlusion |
| light key #fff1df power 3.4 from (-3,4,3) size .55 | Override any subset of tint, intensity, direction and angular spread for key, fill or rim |
| ambient .37 | Set simulated environmental illumination and reflections |
| exposure 0 | Adjust image brightness in stops from -8 to 8 |
| camera (30,16) | Set orthographic azimuth and elevation in degrees |
| ground #858999 | Set the matte stage color. The stage is placed below the model at its lowest point |

Light powers are relative from 0 to 30. Power 0 disables a light. The nonzero direction points from the subject toward the light. Light size runs from .01 to 1.5 and mainly affects shadow softness and highlight spread. The camera uses +Z as its forward viewing position at azimuth 0. Elevation runs from 0 to 90.

Put a material name after the shape declaration. The material definition can use a hex color by itself or select a finish and optionally tint it. The metal, rough and glow settings override the finish defaults.

- **walnut, oak** use procedural wood grain.
- **brushed** uses streaks along the surface to suggest worked metal.
- **rubber, woven, concrete** use procedural surface variation and texture.
- **matte, chrome, brass, ceramic, lacquer** set material parameters. The renderer adds a highlight layer for ceramic and lacquer.

## Use from the terminal

Node.js 24 is the tested runtime. The compiler, preview and rendering run locally on the CPU from the same executable.

~~~powershell
node n3.cjs render speaker.n3 --quality=draft
node n3.cjs render speaker.n3 --look=neon --out=neon
node n3.cjs build speaker.n3 --quality=final --lights --out=studio
node test.cjs
node test-appearance.cjs
~~~

Render writes a PNG and prints image diagnostics as JSON. Build also writes editable Nexus JSON and a GLB. Choose draft, standard or final for 480×388, 800×640 or 1200×960. Use flat for the older raster preview. Use view with front, side or top to override the authored camera. Use look at the command line to replace the scene rig and exposure while keeping its camera and finishes.

Each render reports subject coverage, luminance, contrast, dark area and bright highlights. When exposure needs adjustment, suggestedEdits can supply a numeric setting and value. Use that as a candidate and render again. This measures exposure and framing. Review the resulting image for style and realism.

For MCP, use the same stdio setup as the compiler guide. The **n3_render** tool takes source with optional params, angle, quality and look. It returns a JSON diagnostic and a PNG image in the same response. **n3_preview** still returns a single PNG. An agent can render at draft quality, inspect the image and the diagnostic, then edit its source and rerender.

## What travels with a model

Built GLBs embed base-color, roughness and normal maps for the textured finishes. The optional lights flag includes three directional lights where enabled. GLB renders depend on the destination tool. N3 passes its rig settings in extras. Other renderers usually apply their own shadows, ambient illumination, camera, stage and exposure. N3's procedural reflections and highlight layer are specific to its PNG renderer. Scene JSON preserves the rig and finish names in presentation metadata. The original Nexus viewer reads geometry and base materials for compatible scenes. Use GLB for scenes with newer geometry controls.

The renderer uses a CPU rasterizer, sampled directional shadow maps and screen-space ambient occlusion. Indirect illumination and reflections are approximations. Transparent glass, global illumination and arbitrary shader code are outside the current version. The appearance tests verify that the presets and shadow modes change the output, that the exposure diagnostic catches a dark render and that the GLB keeps the original geometry alongside valid embedded PNGs.

