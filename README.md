# Vormo

[![Test](https://github.com/Mordeus07/vormo/actions/workflows/ci.yml/badge.svg)](https://github.com/Mordeus07/vormo/actions/workflows/ci.yml)

Vormo is a small text language that lets AI agents build 3D models and check their own work. An agent writes a few lines, the compiler measures the result, and every mistake comes back with a line number and a way to fix it. The output is a standard GLB file.

![Burger, donut, fruit, a kettle and a toaster](docs/images/kitchen.jpg)

[kitchen.vo3](examples/kitchen.vo3): twenty lines, one for each thing, from the [built-in libraries](docs/Library.md)

## One sentence to an agent

"Make a realistic old copper samovar with Vormo." Claude Opus 5.5 had this sentence and the Vormo skill, nothing else, and worked for 10 to 13 minutes on each. The pictures come from the sources below, untouched by hand.

| | |
| --- | --- |
| ![Copper samovar](docs/images/samovar.jpg) | ![Racing bicycle in the evening](docs/images/bicycle.jpg) |
| [samovar.vo3](examples/agents/samovar.vo3) | [bicycle.vo3](examples/agents/bicycle.vo3) |
| ![Tractor](docs/images/tractor.jpg) | ![Old typewriter](docs/images/typewriter.jpg) |
| [tractor.vo3](examples/agents/tractor.vo3) | [typewriter.vo3](examples/agents/typewriter.vo3) |

## More examples

| | |
| --- | --- |
| ![Toy delivery truck](docs/images/truck.jpg) | ![Trotting fox](docs/images/fox.jpg) |
| [truck.vo3](examples/truck.vo3): library parts, groups, rounded solids, image materials | [fox.vo3](examples/fox.vo3): one skin, eleven joints and a walk cycle in about 75 lines |
| ![Pop-up scanner](docs/images/popup.jpg) | ![Studio monitor](docs/images/speaker.jpg) |
| [popup.vo3](examples/popup.vo3): a mechanism whose gaps are proven for the whole clip | [speaker.vo3](examples/speaker.vo3): a parametric assembly of 56 parts |
| ![Olive oil bottle](docs/images/bottle.jpg) | ![Front fender](docs/images/fender.jpg) |
| [bottle.vo3](examples/bottle.vo3): hollow glass, oil and a printed label, drawn with `render --photo` | [fender.vo3](examples/fender.vo3): one wrapped skin whose wall is measured everywhere |
| ![Two people](docs/images/people.jpg) | ![Dress, fur and cloth](docs/images/breeze.jpg) |
| [family.vo3](examples/family.vo3): two people with wrinkles, lashes and hair, from 20 lines | [breeze.vo3](examples/breeze.vo3): a swinging dress, fur, a tablecloth and a flag |
| ![Campfire](docs/images/campfire.jpg) | ![Juice runs into a glass](docs/images/pour.jpg) |
| [campfire.vo3](examples/campfire.vo3): fire and smoke that light the scene, 180 ml of tea | [pour.vo3](examples/pour.vo3): a simulated liquid that keeps its volume |

![Town in a valley](docs/images/city.jpg)

[city.vo3](examples/city.vo3): 88,000 houses, trees and tufts of grass in a 10 MB file, drawn with `render --photo`

## A first model

~~~vormo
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
vormo check table.vo3
vormo render table.vo3 width=90cm --out=preview
vormo build table.vo3 --out=models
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
| Everyday things in one line | more than 100 in [libraries](docs/Library.md): `include "std/furniture"`, food, appliances, tools, instruments, vehicles |
| Furniture, products and props | shapes, relative placement, `repeat`, `if`, `def`, `group` |
| Cars, shoes, boats, bags | `hull`, `window`, `overlay`, `strip`, `rim`, `laces`, `zip`, `roughen ... folds` |
| Details | `text`, `dial`, `spring`, `thread`, `chain`, `rope`, `rivets`, `perforate`, `recess` |
| Housings and machine parts | `subtract`, `union`, `intersect`, `fillet`, `chamfer`, `include "std/fasteners"` |
| Curved panels and trim | `sweep`, `loft`, `surface`, `patch` |
| People and animals | `person`, `animal`, `act`, `check feet` |
| Hair, fur and cloth | `haircut`, `skirt`, `fur`, `cloth` |
| Liquids, smoke and fire | `liquid`, `smoke`, `cloud` |
| Soft shapes | `blob`, `sculpt`, `retopo` |
| Plants and wild animals | `tree`, `flower`, `bird`, `fish`, `animal` |
| Landscapes and cities | `terrain`, `road`, `place`, `scatter`, `include "std/city"` |
| Movement | `rig`, `skin { auto }`, `clip`, inverse kinematics, `check clearance` |
| Finish | patterns, PNG and JPG images with relief, `decal`, glass, automatic UV unwrapping |
| Models of other programs | `import chair "chair.glb"`, also STL and OBJ |
| Files for making | exact STEP, 3MF, STL, VDB, and DXF drawings of a cut |
| Pictures | a fast preview, and `render --photo` with traced light |
| Pages | `build --page`: one HTML file that shows the model in any browser, to turn, light and play |

`vormo spec` prints the core of the language in about 9 KB and lists the other topics. `vormo spec world` prints one of them, `vormo spec all` everything. The [guides](docs) go deeper.

## Install

Vormo needs Node.js 22.15 or newer. Everything runs on your computer. There is no account, key or network access.

~~~powershell
npm install -g vormo
vormo spec
~~~

To work on the compiler itself, build it from the source:

~~~powershell
git clone https://github.com/Mordeus07/vormo.git
cd vormo
npm ci
npm run build
node dist/vormo.cjs check examples/truck.vo3
~~~

`dist/vormo.cjs` is a single file and can be copied anywhere.

## Use it with an agent

An agent with a terminal needs only this instruction:

> Run `vormo spec` and build what I describe in Vormo. After each change run `vormo check` and `vormo render`, look at the image, and fix every error and warning.

The package also contains a skill, in `dist/vormo-modeling`. It holds the compiler and a working method, and can be installed in agents that support skills.

For an MCP client, start the server with the command `npx` and the arguments `-y`, `vormo` and `mcp`. It offers `vormo_spec`, `vormo_check`, `vormo_render`, `vormo_inspect`, `vormo_topology`, `vormo_preview` and `vormo_scene`. It never reads or writes your files. The agent passes included files and images in the `files` argument.

## In an editor

[editors/vscode](editors/vscode) is an extension for Visual Studio Code with colors, live errors and the model beside the text. Run `npx @vscode/vsce package` in that folder and install the file that it makes.

## Status

Vormo is at version 0.17 and the language can still change. [CHANGELOG.md](CHANGELOG.md) lists what changed and [docs/Roadmap.md](docs/Roadmap.md) what comes next. It has not yet been compared with other ways for agents to make 3D models, so this page makes no claim about that.

Work on the compiler starts with [CONTRIBUTING.md](CONTRIBUTING.md).

## License

[Apache License 2.0](LICENSE). Models that you make with Vormo are yours. [NOTICE](NOTICE) names the bundled software.
