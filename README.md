# Solidra

Solidra is a small text language that lets AI agents build 3D models and check their own work. An agent writes a few lines, the compiler measures the result, and every mistake comes back with a line number and a way to fix it. The output is a standard GLB file.

| | |
| --- | --- |
| ![Toy delivery truck](docs/images/truck.jpg) | ![Trotting fox](docs/images/fox.jpg) |
| [truck.sdra](examples/truck.sdra): library parts, groups, rounded solids, image materials | [fox.sdra](examples/fox.sdra): one skin, eleven joints and a walk cycle in about 75 lines |
| ![Pop-up scanner](docs/images/popup.jpg) | ![Studio monitor](docs/images/speaker.jpg) |
| [popup.sdra](examples/popup.sdra): a mechanism whose gaps are proven for the whole clip | [speaker.sdra](examples/speaker.sdra): a parametric assembly of 56 parts |

## A first model

~~~solidra
model "Side table"
param width = 60cm
mat oak oak
mat steel brushed #41465c

box top (width,3cm,40cm) oak at (0,45cm,0) round 5mm
repeat i in 4 {
 let x = ((i%2)*2-1)*(width/2-4cm)
 let z = (floor(i/2)*2-1)*16cm
 box leg (3cm,top.bottom,3cm) steel under top offset (x,0,z)
 check touch leg top
}
check ground leg[0]
~~~

The legs reach the top at any size, because their height and position come from it.

~~~powershell
solidra check table.sdra
solidra render table.sdra width=90cm --out=preview
solidra build table.sdra --out=models
~~~

## What it does for an agent

- **Finds mistakes without being asked.** Parts that float, hide inside others, collide with their own copies or flicker on a shared plane are reported with the distance to move them.
- **Reports everything at once.** One wrong line does not hide the next one, and does not flood the report with follow-up errors.
- **Shows broken models.** `render` draws a model that has errors and marks the parts involved in magenta.
- **Knows units.** `90deg` cannot become a width, and `width/10cm` is a count.
- **Measures the triangles.** Contact, gaps, openings, seams and collisions during an animation are tested on the real surface.

## What it can build

| Task | Statements |
| --- | --- |
| Furniture, products and props | shapes, relative placement, `repeat`, `if`, `def`, `group` |
| Housings and machine parts | `subtract`, `union`, `intersect`, `fillet`, `chamfer`, `include "std/fasteners"` |
| Curved panels and trim | `sweep`, `loft`, `surface` |
| Characters and soft shapes | `blob`, `sculpt`, `retopo` |
| Movement | `rig`, `skin { auto }`, `clip`, inverse kinematics, `check clearance` |
| Finish | procedural materials, PNG images, automatic UV unwrapping, lighting |

`solidra spec` prints the whole reference in about 11 KB. `solidra spec groups` prints one topic. The [guides](docs) go deeper.

## Install

Solidra needs Node.js 22.15 or newer. Everything runs on your computer. There is no account, key or network access.

~~~powershell
npm ci
npm run build
node dist/solidra.cjs check examples/truck.sdra
~~~

Run `npm link` to get the `solidra` command that these pages use. `dist/solidra.cjs` is a single file and can be copied anywhere.

## Use it with an agent

An agent with a terminal needs only this instruction:

> Run `solidra spec` and build what I describe in Solidra. After each change run `solidra check` and `solidra render`, look at the image, and fix every error and warning.

The build also writes a skill to `dist/solidra-modeling`. It contains the compiler and a working method, and can be installed in agents that support skills.

For an MCP client, start the server with the command `node` and the arguments `dist/solidra.cjs` (as an absolute path) and `mcp`. It offers `solidra_spec`, `solidra_check`, `solidra_render`, `solidra_inspect`, `solidra_topology`, `solidra_preview` and `solidra_scene`. It never reads or writes your files. The agent passes included files and images in the `files` argument.

## Status

Solidra is at version 0.14 and the language can still change. [CHANGELOG.md](CHANGELOG.md) lists what changed and [docs/Roadmap.md](docs/Roadmap.md) what comes next. It has not yet been compared with other ways for agents to make 3D models, so this page makes no claim about that.

Work on the compiler starts with [CONTRIBUTING.md](CONTRIBUTING.md).
