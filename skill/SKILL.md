---
name: vormo-modeling
description: Build, revise, check, render, animate and export 3D models with the Vormo language. Use when the user asks for Vormo, a .vo3 file, a GLB model described in words, furniture, props, housings, mechanisms, toys, vehicles, simple characters or animals, rigs and animation clips, or proof that moving parts do not collide.
---

# Model in Vormo

Deliver the `.vo3` source and the files the user asked for. The [compiler](scripts/vormo.cjs) runs offline with Node.js 22.15 or newer. Below, `vormo` stands for `node "<skill-dir>/scripts/vormo.cjs"`. Run it from the user's project folder and keep their files there.

## Read the syntax

Run `vormo spec` before the first model of a session. It prints the core of the language. Read another topic with `vormo spec TOPIC` when the brief needs it:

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
| Light, camera, finishes, glass, realistic pictures | `appearance` |

## Work in rounds

1. Turn the brief into dimensions and a few named parts. Write lengths with units. Make a `param` only of what the user is likely to change.
2. Build the main volumes with relative placement, so that parts follow each other when a size changes. Use `group` or `def` with `turn` and `mirror` for anything that repeats or is tilted. Do not calculate each part by hand.
3. Run `vormo check model.vo3`. It lists every independent error. Fix them all, then every entry in `warnings`. Use `allow` only for something intended.
4. Run `vormo render model.vo3 --quality=draft --out=preview` and look at the image. It also works while the model has errors and shows the parts involved in magenta. Compare silhouette, proportions, contact and contrast with the brief. Render a second view if something is hidden. For a clip, render the start, the extremes and a midpoint.
5. Add detail once the volumes are right. Add checks that express the brief, such as `check touch`, `check gap`, `check void` or `check clearance`.
6. Check a second set of parameters, for example `vormo check model.vo3 width=90cm`.
7. Run `vormo build model.vo3 --out=models` and report the files, the checks that ran and anything the model only approximates.

`overlaps` in the output is information. Embedded details such as knobs share volume with the part that holds them.

If the Vormo MCP server is connected, use `vormo_check` and `vormo_render` for the rounds and pass included files and images in `files`. Use the command line to write files.
