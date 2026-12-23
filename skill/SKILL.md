---
name: vormo-modeling
description: Build, revise, check, render, animate and export 3D models with the Vormo language. Use when the user asks for Vormo, a .vo3 file, a GLB model described in words, a realistic 3D picture, furniture, products, machine parts, mechanisms, vehicles, interiors, landscapes or cities, people or animals that walk and talk, hair, fur or cloth, liquids, smoke or fire, rigs and animation clips, STEP, 3MF or STL files, or proof that moving parts do not collide.
---

# Model in Vormo

Deliver the `.vo3` source and the files the user asked for. The [compiler](scripts/vormo.cjs) runs offline with Node.js 22.15 or newer. Below, `vormo` stands for `node "<skill-dir>/scripts/vormo.cjs"`. Run it from the user's project folder and keep their files there.

## Read the syntax

Run `vormo spec` before the first model of a session. It prints the core of the language. Read another topic with `vormo spec TOPIC` when the brief needs it. Several topics are normal: a drink on a table needs `solids`, `fluids` and `appearance`.

| The brief needs | Topic |
| --- | --- |
| Holes, pockets, rounded or bevelled edges | `solids` |
| Curved panels, rails, hulls | `forms` |
| People, animals, walking, talking | `figures` |
| Fur, grass, tablecloths, flags, dresses, swinging hair | `soft` |
| Drinks, pouring, splashes, smoke, fire, clouds | `fluids` |
| Soft or hand-shaped parts, creatures of your own | `organic` |
| Hinges, drawers, arms, walking, any clip | `motion` |
| Pictures, patterns, wood boards, labels, painting | `textures` |
| Terrain, roads, forests, cities, anything repeated more than 30 times | `world` |
| STEP, 3D printing, laser cutting, fits | `manufacture` |
| A command or an option of `render` | `commands` |
| Light, camera, finishes, glass, realistic pictures | `appearance` |

## Use what is built in

Do not model by hand what one line makes: `person`, `animal`, `haircut`, `fur`, `cloth`, `liquid`, `smoke`, `cloud`, `terrain`, `scatter`, `include "std/city"`, `include "std/nature"`, `include "std/fasteners"` and `include "std/wheels"`. Give `person` and `animal` `detail low` while you work, in crowds and for games. The usual detail is for close pictures and takes about 15 seconds for each person.

## Work in rounds

1. Turn the brief into dimensions and a few named parts. Write lengths with units. Make a `param` only of what the user is likely to change.
2. Build the main volumes with relative placement, so that parts follow each other when a size changes. Use `group` or `def` with `turn` and `mirror` for anything that repeats or is tilted. Do not calculate each part by hand.
3. Run `vormo check model.vo3`. It lists every independent error. Fix them all, then every entry in `warnings`. Use `allow` only for something intended.
4. Run `vormo render model.vo3 --quality=draft --out=preview` and look at the image. It also works while the model has errors and shows the parts involved in magenta. Compare silhouette, proportions, contact and contrast with the brief. Render a second view if something is hidden. For a clip, render the start, the extremes and a midpoint.
5. Add detail once the volumes are right. Add checks that express the brief, such as `check touch`, `check gap`, `check void` or `check clearance`.
6. Check a second set of parameters, for example `vormo check model.vo3 width=90cm`.
7. Run `vormo build model.vo3 --out=models` for the GLB, and `vormo export model.vo3 --to=step,3mf,stl,vdb` for the formats that the user needs. Report the files, the checks that ran and anything the model only approximates.

## Make it realistic

When the user wants a realistic result, the plain `render` is only for working. Finish with `vormo render model.vo3 --photo`, which follows real light.

~~~vormo
look studio
camera (24,10) lens 85 aperture 8 focus body
mat steel brushed #c9ccd0 rough .24
mat enamel lacquer #8f2a22 rough .16
mat top planks tile 20cm
box table (90cm,3cm,60cm) top round 4mm floor
box body (24cm,20cm,18cm) enamel round 12mm on table
cylinder knob (14mm,16mm) steel turn (90,0,0) front body
~~~

- **Edges.** Real things have no sharp edges. Give boxes `round`, and cylinders and cut parts a `fillet` or `chamfer`. A radius of 1 to 3 mm catches the light.
- **Three sizes of detail.** After the main volumes add the middle ones, such as panels, feet, handles and lids, then the small ones: screws, seams, vents, labels, buttons, cables, rubber feet.
- **Materials.** Give each real material its own `mat`, with a finish or pattern and a believable `rough`. Patterns need the true size in `tile`. Vary roughness between neighboring parts. Glass is hollow and closed, and `liquid` fills it.
- **Setting.** Stand the subject on a table, floor or ground that suits it. A single object in empty space looks like a test. Choose colors that separate the subject from the background.
- **Light.** `look studio` suits products, `look dusk` a mood, `sky (40,32) haze 3` anything outdoors, and `environment "file.hdr"` a real place. Lamps, screens and flames glow by themselves. Correct brightness with `exposure`.
- **Camera.** `lens 85` for products and faces, `lens 28` to `35` for rooms and streets with `camera from (x,y,z) to (x,y,z)`. Keep `elevation` between 5 and 20 for things that people see from the front.
- **Look at it.** Try `--photo --quality=draft` early, because glass, metal and light differ from the plain preview. Render a close view with `--focus=part`. Name three things that still look artificial, fix them and render again. Then make the final picture with `--photo`, or `--photo --quality=final` if the user can wait several minutes. Run long renders in the background.

A GLB takes its light from the program that shows it. Deliver the `--photo` picture with it when looks matter. People come out like good film or game characters, not like photographs. Say so if the user expects more.

`overlaps` in the output is information. Embedded details such as knobs share volume with the part that holds them.

If the Vormo MCP server is connected, use `vormo_check` and `vormo_render` for the rounds and pass included files and images in `files`. `vormo_render` with `photo` true gives the realistic picture. Use the command line to write files.
