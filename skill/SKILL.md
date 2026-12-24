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
| Everyday things around the subject: furniture, food, tableware, appliances, tools, instruments, sports things, bathroom, street, vehicles | `library` |
| Holes, pockets, rounded or bevelled edges | `solids` |
| Bodies of cars, shoes, tools and anything with a flowing outline, wheel arches, panels, seams, stitches, laces, piping, tufted cushions | `hulls` |
| Letters, logos, dials with numbers, springs, threads, chains, ropes, zips, speaker grilles and vents, hollow parts, recesses, bent or twisted bars, rocks, wings and rotor blades, roofs, gems, trees, flowers | `makers` |
| Curved panels, rails, pipes | `forms` |
| People, their suits, coats, hats, sweaters and aprons, animals, birds, fish, walking, talking | `figures` |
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

Do not model by hand what one line makes: `person`, `animal`, `bird`, `fish`, `haircut`, `fur`, `cloth`, `liquid`, `steam`, `smoke`, `cloud`, `terrain`, `scatter`, `tree`, `flower`, `text`, `dial`, `spring`, `thread`, `chain`, `rope`, `zip`, `perforate`, `hollow`, and the libraries `std/furniture`, `std/tableware`, `std/electronics`, `std/decor`, `std/building`, `std/vehicles`, `std/city`, `std/nature`, `std/fasteners` and `std/wheels` (`include "std/furniture"`, then `use a = armchair()`). Fill the surroundings of a scene with them. Build the object that the user asked for yourself. Give `person` and `animal` `detail low` while you work, in crowds and for games. The usual detail is for close pictures and takes about 15 seconds for each person.

## Work in rounds

1. Write every demand of the brief into the first comment of the model, one per line: the object, each adjective, material, color, number and place, in the user's own words with their meaning. "A realistic leather armchair" has three: armchair, leather, realistic. Then turn it into dimensions and a few named parts. Write lengths with units. Make a `param` only of what the user is likely to change.
2. Build the main volumes, a `hull` where the outline flows, with relative placement, so that parts follow each other when a size changes. Use `group` or `def` with `turn` and `mirror` for anything that repeats or is tilted. Do not calculate each part by hand.
3. Run `vormo check model.vo3`. It lists every independent error. Fix them all, then every entry in `warnings`. Use `allow` only for something intended.
4. Run `vormo render model.vo3 --quality=draft --out=preview` and look at the image. It also works while the model has errors and shows the parts involved in magenta. Compare silhouette, proportions, contact and contrast with the brief. Render a second view if something is hidden. For a clip, render the start, the extremes and a midpoint.
5. Add detail once the volumes are right. Add checks that express the brief, such as `check touch`, `check gap`, `check void` or `check clearance`.
6. Check a second set of parameters, for example `vormo check model.vo3 width=90cm`.
7. Run `vormo build model.vo3 --page --out=models` for the GLB and a page that shows the model in any browser. Tell the user to open that page to turn the model around. Run `vormo export model.vo3 --to=step,3mf,stl,vdb` for the formats that the user needs. Report the files, the checks that ran and anything the model only approximates.

## Make it realistic

When the user wants a realistic result, the plain `render` is only for working. Finish with `vormo render model.vo3 --photo`, which follows real light.

~~~vormo
setting table
mat steel brushed #c9ccd0 rough .24
mat enamel lacquer #8f2a22 rough .16
mat seam rubber #141416
hull kettle mat enamel ends (3cm,3cm) {
 top [(-11cm,9cm),(-4cm,17cm),(4cm,17cm),(11cm,9cm)]
 bottom [(-11cm,1cm),(-7cm,0),(7cm,0),(11cm,1cm)]
 width [(-11cm,9cm),(0,17cm),(11cm,9cm)]
 square .25
}
strip belt on kettle facing sides [(-9cm,4cm),(9cm,4cm)] width 3mm raise .4mm seam
overlay badge on kettle facing right ellipse (4cm,2cm) at (0,9cm) raise 1mm steel
~~~

**Form decides first.** Boxes and cylinders stuck together look like a toy, whatever the material.

- Anything with a flowing outline is one `hull`: cars, shoes, boats, helmets, guitars, tools, appliances, seats. Write down how high its top and bottom run and how wide it is, at 5 to 10 places along the length, from the true proportions of the real thing. `square`, `lean` and `belly` shape the cross section.
- Lamps, panels, patches and grilles are an `overlay` on that body, and seams, piping, trims and stitches a `strip`. They follow the surface by themselves.
- Windows are real: `hollow` the body, cut each `window` with glass and a rubber frame, and put seats, a dashboard or a lamp behind them. Black panes look like a toy.
- Wheels stand in an `arch` of the hull, which gives the body its wings and a dark wheel well. Other openings are cut with `subtract`.
- Bags, sacks, cushions and blankets are never smooth shells: `roughen bag body by 8mm size 15cm folds` gives them the folds of cloth, before straps, pockets and zips go on.
- Soft things need soft edges: `rim` rolls a padded collar or piping along an edge, `tuft` draws buttons into a cushion, `laces` ties a shoe. For people use `wear`, `tie`, `apron`, `hat`, `top`, `glasses`, `gloves` and `pose`, which fit by themselves.
- Hard things get `round`, `fillet` or `chamfer` on every visible edge. 1 to 3 mm catches the light.

**Then three sizes of detail**: the main volumes, the middle parts such as panels, handles and lids, and the small ones: screws and `rivets`, seams, vents, stitches, labels, cables, rubber feet, and words: brands, scales, numbers on a dial or a plate with `text`. Something the user can name on the real thing and cannot find on the model is missing.

No plate, dial, screen or label stays blank, and no flat black patch stands for a grille or a vent: use `text`, `perforate`, slats and depth. Every part touches or enters the one that holds it, as it would in reality. Cords, hoses, straps and strings run from inside one part to inside another, hinged parts sit on their hinge, and nothing hovers or balances on an edge. Words stay within the plate they are on.

**Materials**: each real material gets its own `mat`, with a finish or pattern, a believable `rough` and the true size in `tile`. Metals have names: gold, silver, copper, bronze, steel, aluminium, iron, gunmetal. So have carpaint, porcelain, enamel, terracotta, paper, foam, frosted glass, ice and gems. Use plastic or wax for matte plastic, canvas or nylon for bags and tents, linen, denim, knit, tweed, corduroy or felt for other textile, leather for leather, wood for solid timber, boards for a table top, rust and patina for age. Things that are used get `worn .2 dirt .2` on their materials, old ones `.5`. Only what is brand new stays clean. Glass is hollow and closed, and `liquid` fills it.

**Place and light**: `setting table`, `kitchen`, `room` (furniture), `garage`, `street`, `outdoor`, `showroom`, `workshop`, `sea`, `forest`, `snow`, `desert`, `moon`, `portrait` or `dark` builds surroundings, light and camera around the model for the picture only. Never deliver an object in empty space. For a whole interior or a scene of your own set `camera from (x,y,z) to (x,y,z) lens 28` and lights instead. The subject fills most of the frame.

## Do not stop at the first good picture

A first version is never the result. Work through this list, and only then report:

1. Render `--photo --quality=draft` and look at the picture. Render a second view, and a close view with `--focus=part`. The answer also holds `advice`, a list of what gives the model away: even paint, stiff cloth, blank faces, black plates for windows, loose cords. Clear it, item by item.
2. Compare it with the real thing in your mind and give 0 to 5 points each for form, material, detail, light and framing. Be strict: 5 means that a person would take it for a product photo.
3. Write down the three worst flaws, for example "the roof looks like a lid", "the lamps are flat ovals", "no door seams".
4. Fix all three in the model, and render again.
5. Repeat until every item has at least 4 points and no flaw is left that you know how to fix. That usually takes three to six rounds.
6. Read the user's message again, word by word, beside the picture and the comment at the top of the model. Each demand must be visible: a leather chair is made of leather. If one is missing, the work is not finished, however good the picture is.

What strict judges of such pictures named most often, so look for these first:

- Proportions: a head too small for the shoulders, a bucket or a wheel of the wrong size. Take the true measurements of the real thing and check them with `check` or in the output.
- Boxy arms, frames and housings. Real ones taper, have ribs, flanges, bolts and rounded welds.
- A zip, strap, seam or trim that stops in the middle of a face. It runs to an edge, a seam or a buckle.
- Lenses and lamps as flat discs. They are a dark barrel, a ring, a curved glass and something behind it.
- Things that balance on an edge. Heavy parts rest on a foot, a bracket or a face.
- A picture that is too dark, or in which the subject is small.

Do not hand over a list of flaws that you could have fixed, and do not offer them as a next step. Name only what the language cannot do. If the user asked for something quick or simple, one round is enough.

Then make the final picture with plain `--photo`. It takes half a minute to 2 minutes, so start it in the foreground with a timeout of 5 minutes and wait for it once, instead of looking for it again and again. `--quality=final` is four times as large and takes 5 to 15 minutes. Use it only when the user wants a large picture, and in the background. Never end your work with a render that is still running.

A GLB takes its light from the program that shows it. Deliver the `--photo` picture with it when looks matter. People come out like good film or game characters, not like photographs. Say so if the user expects more.

`overlaps` in the output is information. Embedded details such as knobs share volume with the part that holds them.

If the Vormo MCP server is connected, use `vormo_check` and `vormo_render` for the rounds and pass included files and images in `files`. `vormo_render` with `photo` true gives the realistic picture. Use the command line to write files.
