# Changelog

## 0.17.0

### Quicker and cleaner pictures
- `render --photo` spends its rays where the picture is noisy. A detailed product scene takes about half the time, and `--quality=final` 10 to 15 minutes instead of most of an hour.
- Rays run through WebAssembly, four boxes and four triangles at a time. Every picture is made 1.6 to 1.9 times faster than the same picture before, with the same result.
- The noise filter no longer washes out edges, reflections and blurred backgrounds. Half the rays now give a more exact picture than before.
- Smoke and steam look smooth, also behind glass. They were grainy.
- Long renders report their progress and the remaining time on stderr.

### Reptiles, dinosaurs and other worlds
- `animal rex crocodile length 3.5m`, and `lizard`, `snake`, `turtle`, `frog`, `trex`, `longneck`, `triceratops`, `stegosaurus`: scales, claws, teeth, horns, plates and shells, with a skeleton.
- `eye` for creatures of your own, and `roughen ... scales`.
- `setting orbit`: the curved horizon of the Earth with its air, clouds, seas and stars, worked out per ray.
- `stream lava on land from (0,200m) width 40m mat melt` finds its own way downhill.
- Patterns `rock`, `solar`, `lava`, `hide` and `salmon`. A pattern with `glow` shines only in its bright parts, in photos and in the GLB.
- Painted ground has tufts, dry patches, pale ridges and dark gullies, with a relief. `cover` now also paints a terrain that names a material, which used to hide it.
- Smoke and clouds have billows finer than their grid, thick smoke keeps its color, and tall columns rise to their full height.
- Portraits stand before a quiet room out of focus, and hairlines and brows end softly.
- Wood, leather, stone and bare metal are rubbed at the edges instead of chipped.

### Quick second looks
- Eroded ground, smoke, liquids, hollow and rough parts, painted skin and patterns are remembered between runs. Checking or drawing a changed model again takes a fraction of the first time.

### Smooth bodies and places
- `hull` makes a smooth body from its side view and its plan, for cars, shoes, boats and tools.
- `overlay` lays windows, lamps and patches on a part, and `strip` draws panel gaps, trims and stitches. Both follow the surface.
- `car_wheel` in `std/wheels`, with tire, rim, brake disc and caliper.
- `arch` in a hull makes the wing, the wheel well and its lining around a wheel.
- `rim` rolls padding and piping along an edge, `tuft` draws buttons into a cushion, and `laces` ties a shoe.
- Animals look alive: coats that grow by themselves, whiskers, painted eyes with lids, heads that differ between cats, dogs and bears, and the markings of a tiger's face. `fur 5cm` or `fur none` changes the coat.
- People and animals that were built once are remembered in the folder for temporary files. The second check of the same person takes about a third of the time. `VORMO_NO_CACHE=1` turns it off.
- Shirts hang loose, with seams, a hem, cuffs or turned-up sleeves and deeper folds. Aprons fall in pipes. Beards are finer and thin out into the skin, and old cheeks have bowed lines in place of a net.
- Arms and hands have the color of the face again in wide surroundings.
- A `shirt` has a collar, a button strip and a pocket, and `top tshirt` is the plain one. Skin shows more of its own variation, eyes have wider pupils and a shaded lid.
- `leather` has fine pebbles, long creases and lighter and darker places.
- People wear a `jacket`, a `coat`, a `vest` or a cook's jacket with lapels, buttons and pockets, a `tie` over a shirt collar and an `apron`.
- People wear a `hat` (captain, cap, beanie, brim, chef, hard), a knitted `top` (sweater, rollneck), `glasses` and `gloves`, which fit by themselves. Shirts and trousers are made of cloth with visible threads.
- `bird` makes a sparrow, parrot, eagle, owl, duck, chicken, penguin or flamingo with single feathers and wings that open. `fish` makes a trout, goldfish, shark, clownfish, tuna or angelfish.
- Eleven more animals: lion, tiger, bear, zebra, sheep, goat, pig, camel, giraffe, elephant and rhino.
- `pose` puts a person into one of eleven positions, such as `sit`, `run` or `wave`. A person that appears several times is built once.
- Arms and hands have the color of the face in `--photo` pictures. From far away they were orange.
- `setting table`, `kitchen`, `room`, `garage`, `showroom`, `workshop`, `street`, `outdoor`, `sea`, `forest`, `desert`, `snow`, `moon`, `portrait` and `dark` give the picture surroundings, light and a camera.
- The skill asks the agent to grade its own picture, to fix the worst flaws and to compare the result with every word of the request before it reports.

### Surroundings
- Real blades of grass around the model in `forest` and on the lawn of `outdoor`.
- `setting table` and `setting room` have plastered walls, a window onto a blurred garden, a picture and a plant, and wood, asphalt and stone in their true size.

### The language itself
- Lists of numbers, colors and points: `let sizes = [1cm,2cm,5cm]`, `sizes[i]`, `sizes.count`, `repeat s in sizes {`. A named point or list of points stands wherever one is written out.
- Functions: `fn wave(x) = sin(x*4)*2cm`, and functions that give points: `fn ring(a) = (3cm*cos(a),3cm*sin(a))`.
- Ranges: `repeat i in 1 to 9 step 2 {`, also with units.
- `clamp`, `mix`, `smooth`, `pow`, `exp`, `log`, `sign`, `mod`, `noise`, rounding to a multiple, and `min` and `max` of any number of values.

### Clean cloth and stone in photos
- Patterns are read at the size in which a pixel sees them. Cloth, leather, grass, brick and stone at a distance no longer look like felt or grain.
- The garden behind the window is smooth.

### Advice
- `render --photo` looks at the model as a critic would and adds `advice`: one even color over much of the model, cloth without folds, large blank faces, black plates in place of windows, too few small parts, cords that end in the air, no surroundings.
- Every check reports words that the edge of a part cuts off.
- More forgiving: the result of a change may keep the name of its part (`hollow cab cab wall 3cm`), the points of a shape may follow its material, one size needs no brackets, and `check gap a b max 2mm` works alone.

### In the editor
- An extension for Visual Studio Code, in `editors/vscode`: colors for `.vo3` files, errors and warnings on every save, and the model beside the text.

### A page for every model
- `vormo build model.vo3 --page` writes one HTML file that shows the model in any browser without a network: turn it, change the light, hide the surroundings, play its clips, save a picture or the GLB.

### Letters, springs, trees and more
- Thirteen libraries of finished things in true sizes, more than ninety in all: `std/furniture`, `std/tableware`, `std/food`, `std/appliances`, `std/electronics`, `std/bathroom`, `std/decor`, `std/building`, `std/street`, `std/vehicles`, `std/instruments`, `std/sport` and `std/tools`. `vormo spec library` lists them, and so does the page [Libraries](docs/Library.md).
- `text` makes solid letters and lays words on curved parts. The letters are Vormo's own, so no font is needed.
- `spring`, `cable` and `chain`. `perforate` drills thousands of holes at once.
- `roughen ... folds` lays the folds of cloth over bags, cushions and blankets, and `crumple` presses paper or foil together.
- `import NAME "file.glb"` brings models of other programs into a scene: GLB with colors, pictures and glass, STL and OBJ.
- `rivets` sets rows of rivets, bolts, socket screws or studs upright on any surface.
- `window` cuts a real opening into a hollow part and sets glass with a rubber frame into it. The cars and the plane of `std/vehicles` have cabins with seats behind their windows.
- `overlay`, `window` and `recess` cover curved boards and shells from end to end, also where these lie lower than half their height.
- `overlay` also lies on open parts, such as a tube or a lampshade.
- `thread`, `rope`, `zip` and `dial` with marks and numbers. `hollow` leaves an even wall, and `recess` sinks a panel into a surface.
- `bend`, `twist`, `taper` and `roughen` change a finished solid.
- `wing` with a true section for aircraft, rotors and propellers, `roof`, `gem` with five cuts, and `flower` with six kinds.
- `tree` grows oaks, birches, pines, willows, cypresses, palms, bushes and bare trees with single leaves.
- `round` works on cylinders. `smooth` and `corner` shape the outline of a lathe or an extrusion.
- Twenty-nine new finishes by name: gold, silver, copper, bronze, steel, aluminium, titanium, iron and gunmetal; diamond, ruby, emerald, sapphire, amber, ice, acrylic, frosted, honey, jade and pearl; porcelain, enamel, carpaint, terracotta, silicone, satin, paper, cardboard and foam.
- Thirty-three new patterns: wood, boards, herringbone, bark, cork and leaves; knit, denim, linen, canvas, nylon, corduroy, tweed, felt and carpet; plaster, masonry, cobbles, shingles, hexagons, terrazzo and cracks; rust, patina, knurl and treadplate; wicker, scales, feathers, grass, gravel, asphalt and sand. Walnut and oak have real grain.
- `worn` and `dirt` age a material, and `--photo` gives every surface a slight unevenness.
- `sky ... clouds .4`.
- Light passes straight through windows, helmets and bottles. What stands behind thin glass is no longer grainy.
- The limits are three to twenty times higher: 5 million triangles, 30,000 parts, 10,000 repeats, 1,000 cutters at once, 3 million copies.
- Models with many triangles are checked up to three times faster.
- `--photo` shows every sharp edge finely rounded, so that it catches the light. The model stays exact.
- Colors can have names: `param paint = #a3141a`, `let trim = night ? #20242c : #e8e4da`, and as arguments of a `def`. `hull` takes `turn` and `at`.
- A material may stand anywhere among the clauses of a shape.

### Steam and streams
- `steam NAME on PART` for hot drinks and food.
- `liquid NAME from (x,y,z) onto PART width 2.5mm` draws a steady thin stream that gets thinner as it falls.
- Smoke is computed only where it is. A cup of steam compiles in 2 to 7 seconds instead of 30 to 50.
- The review knows that a still liquid carries what floats on it.

## 0.16.1

- The agent skill covers everything new in 0.16 and explains how to reach a realistic picture: edges, detail, materials, setting, light, camera and `--photo`. The compiler is unchanged.

## 0.16.0

### Panels and textures
- Computed points in every list: `[(r*cos(i*5),r*sin(i*5)) for i in 72]`.
- `surface ... thickness 2mm along normal` keeps the same wall everywhere, and its sections may wrap around.
- `curve` and `patch`: a panel between two or four curves, with `bulge`.
- `sweep` with `closed`, `straight` (mitered corners), `scale`, or a named curve as its path.
- `check thickness part min 2mm` measures the wall of a closed part.
- JPG images, and `normal`, `roughness` and `metalness` images.
- Ten patterns with a real size: checker, stripes, dots, bricks, tiles, planks, marble, leather, hammered, carbon. Older finishes accept `tile`.
- `wrap` lets an image follow a cylinder, tube or sweep.
- `decal` presses a picture onto a curved part.
- Sharp corners of sweeps, lofts and surfaces are shaded as corners.
- `build` writes `name.scene.json` instead of `name.nexus.json`.

### Realistic pictures
- `render --photo` follows light rays on all processor cores: soft shadows, reflections, glass, liquids, light under skin and wax, glowing parts and depth of field.
- Finishes glass, water, plastic, wax and skin. Material fields `clear`, `ior`, `depth`, `coat` and `scatter`.
- `camera ... lens 85 aperture 4 focus part`, `sky (azimuth,elevation) haze 3` and `environment "file.hdr"`.
- The GLB describes glass, liquids and varnish with the standard material extensions. The fast preview shows glass as glass.

### Manufacturing
- `vormo export --to=step,3mf,stl`. STEP files contain exact planes, cylinders, cones, spheres, rings and fillets, and smooth splines for sweeps, tubes and panels.
- `vormo section --at=y=6mm` draws a cut as DXF and SVG with dimensions and hole diameters.
- `check overhang part atmost 45deg` finds faces that a 3D printer has to support.

### Landscapes and cities
- `terrain` with hills, mountains, rivers, building sites, erosion and painted covers. `height(land,x,z)` and `slope(land,x,z)` read the ground.
- `road` follows the ground, also for road markings and water.
- `place` and `scatter` draw a part or group up to 400,000 times from one stored mesh. The GLB uses EXT_mesh_gpu_instancing.
- `random(i,j)`, `std/nature`, `std/city`, replaceable library materials.
- `camera from ... to ...`, `ground none`, mist with `sky ... air 1500m`, and `build --lod`.

### People and animals
- `person` and `animal` build complete figures with skin, skeleton and colors. People have hands, clothes and nine expressions.
- `act` combines walking, running, jumping, waving, reaching, looking, speech and expressions in one clip. `check feet` measures sliding feet.
- Joints that turn freely (`ball`), move freely (`free`) or only drive shapes (`dial`), and `chain` for inverse kinematics in space with any number of joints.

### Hair, fur and cloth
- Nine haircuts for `person`, with `length` and `curl`. Hair consists of strands that grow from the scalp.
- `skirt` sews a skirt or dress. Skirts and long hair swing in every clip, and `check clothes` measures them against the moving body.
- `fur` grows fur or grass on any part and follows the skeleton of an animal.
- `cloth` lets a sheet fall onto solids or hang in the wind, as a closed part or as a clip that repeats.

### Lifelike people
- Skin of `person` has pores, wrinkles that follow `age`, uneven color and moist lips. Lashes, eyebrows and beard are single hairs that move with the face. Nails, lid folds and folds in the clothes.
- New proportions of women's and men's faces and necks, and separate fingers.
- People shift their weight, glance around, breathe and narrow their eyes when they smile. The eyes lead when the head turns. A walk rises and falls as little as a real one.
- Vormo paints skin pictures only for a render or an export, so `check` stays quick.
- The fast preview follows `camera from ... to ...`.

### Liquids, smoke and fire
- `liquid ... in cup volume 200ml` fills a vessel of any shape to the exact height. New units `ml`, `cl` and `l`.
- `liquid ... pour`, `box` and `ball` simulate pouring and splashing as a clip that keeps its volume.
- `smoke` with `fire`, and `cloud`. Both renderers draw real volumes, and flames light their surroundings.
- `vormo export --to=vdb` writes OpenVDB files. The GLB shows liquid frame by frame and smoke as transparent skins.

### Project

- The Apache License 2.0, a security policy and issue forms.
- The package needs no other packages at run time.
- Rollup 2.80 for builds. Rollup 5 drops the code of `mirror` on groups, so do not update it without running the tests.

## 0.15.0

The language was called N3 until 0.13. That name and the `.n3` extension already belong to [Notation3](https://www.w3.org/TeamSubmission/n3/). Version 0.14 briefly used the name Solidra.

### Changed
- The language is Vormo, source files end in `.vo3` and the command is `vormo`. The syntax is the same, so an older model only needs the new file extension.
- `include` finds `.vo3` files.
- The MCP tools are named `vormo_check`, `vormo_render` and so on.
- Joint nodes in a GLB start with `__vormo_`.

## 0.13.0

### Added
- All independent errors in one report, with suggestions for misspelled names. Statements that depend on a failed one are skipped quietly.
- `render` draws models that have errors and marks the parts involved. `--no-mark` keeps their colors.
- Automatic warnings: `FLOATING`, `HIDDEN`, `COPIES_OVERLAP`, `COPLANAR`, `NO_MATERIAL` and `SCALE`. `allow floating` and `allow overlap` accept them.
- Units. Lengths, angles and plain numbers no longer mix by accident.
- `if`, `else if`, `else`, `condition ? a : b`, `and`, `or`, `not`.
- `group`, and placement, `turn`, `mirror` and `mat` for whole groups and `use`.
- `include`, with the libraries `std/fasteners` and `std/wheels`.
- `post[i]` refers to parts of a `repeat`. `repeat`, `if` and `let` work inside rig, clip, skin, mesh, blob, sculpt and correct blocks.
- `fillet` and `chamfer` on finished solids.
- `blob` for organic shapes and `auto` skin weights. Joints accept `tip`.
- PNG images in materials with `tile` or `fit`, and `unwrap` for texture coordinates without overlap.
- `rect` and `ellipse` outlines. `profile` and `section` work inside `repeat`, `def` and `group`, and `loft body [s_*]` takes all copies.
- `render --camera=azimuth,elevation` and `--focus=part`.
- `check gap` and `check apart`. Functions `tan`, `asin`, `acos`, `atan`, `atan2`, `hypot` and `round`.
- `attach` accepts lists and groups, and works inside a `repeat`.

### Changed
- `check touch` and `check clear` measure the triangles. They used bounding boxes before, which could pass parts that were far apart and reject round parts that did not meet. Use `assert a.top == b.bottom` to compare bounds.
- A lathe, tube or extrusion without a placement keeps the coordinates of its points. It was moved to the origin before.
- Reports about models with errors go to standard output. The exit code is still 1.
- Clearance checks of mechanisms with several joints are several times faster.
- Geometry checks run on the finished model and their results are sorted by line.
- An unknown clip, rig or region reports `UNBOUND`.
- Boolean results with needle triangles are repaired instead of rejected.
- The hinge pin of `popup.vo3` floated 3 mm behind the case. The new review found it.

### Internal
- The compiler moved from one function of 900 lines to a module for each family of statements.

Earlier versions are in the Git history, tagged `v0.1` to `v0.12`.
