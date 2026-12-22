---
name: solidra-modeling
description: Build, revise, check, render, animate and export 3D models with the Solidra language. Use when the user asks for Solidra, an .sdra file, a GLB model described in words, furniture, props, housings, mechanisms, toys, vehicles, simple characters or animals, rigs and animation clips, or proof that moving parts do not collide.
---

# Model in Solidra

Deliver the `.sdra` source and the files the user asked for. The [compiler](scripts/solidra.cjs) runs offline with Node.js 22.15 or newer. Below, `solidra` stands for `node "<skill-dir>/scripts/solidra.cjs"`. Run it from the user's project folder and keep their files there.

## Read the syntax

Run `solidra spec basics`, `solidra spec shapes`, `solidra spec logic`, `solidra spec groups` and `solidra spec checks` before the first model of a session. Read other topics when the brief needs them:

| The brief needs | Topic |
| --- | --- |
| Holes, pockets, rounded or bevelled edges | `solids` |
| Curved panels, rails, hulls | `forms` |
| Animals, characters, soft or hand-shaped parts | `organic` |
| Hinges, drawers, arms, walking, any clip | `motion` |
| Pictures, wood boards, labels, painting | `textures` |
| Light, camera, finishes | `appearance` |

## Work in rounds

1. Turn the brief into dimensions and a few named parts. Write lengths with units. Make a `param` only of what the user is likely to change.
2. Build the main volumes with relative placement, so that parts follow each other when a size changes. Use `group` or `def` with `turn` and `mirror` for anything that repeats or is tilted. Do not calculate each part by hand.
3. Run `solidra check model.sdra`. It lists every independent error. Fix them all, then every entry in `warnings`. Use `allow` only for something intended.
4. Run `solidra render model.sdra --quality=draft --out=preview` and look at the image. It also works while the model has errors and shows the parts involved in magenta. Compare silhouette, proportions, contact and contrast with the brief. Render a second view if something is hidden. For a clip, render the start, the extremes and a midpoint.
5. Add detail once the volumes are right. Add checks that express the brief, such as `check touch`, `check gap`, `check void` or `check clearance`.
6. Check a second set of parameters, for example `solidra check model.sdra width=90cm`.
7. Run `solidra build model.sdra --out=models` and report the files, the checks that ran and anything the model only approximates.

`overlaps` in the output is information. Embedded details such as knobs share volume with the part that holds them.

If the Solidra MCP server is connected, use `solidra_check` and `solidra_render` for the rounds and pass included files and images in `files`. Use the command line to write files.
