# Changelog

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
