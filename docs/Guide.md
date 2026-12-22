# N3 0.12

See [Correctives.md](Correctives.md) for skin shapes that respond to a joint and checks on a bent part.

See [Clearance.md](Clearance.md) for collision and clearance checks across an animation clip.

See [Animation.md](Animation.md) for joint rigs, sliding joints, inverse kinematics, eased keys, skin weights and offline GLB playback.

See [Sculpting.md](Sculpting.md) for editable topology, local sculpting and guided retopology.

See [Forms.md](Forms.md) for sweeps, lofts, skins and seam checks.

See [Booleans.md](Booleans.md) for solid operations, mesh checks and the resizable enclosure. See [Roadmap.md](Roadmap.md) for future development.

See [Controls.md](Controls.md) for detail levels, triangle budgets, watertight checks and the new material parameters.

See [Appearance.md](Appearance.md) for the lighting, shaders, shadows and rendering commands.

N3 is a small text language for AI agents that build parametric 3D assemblies. Write the relationships once, change a dimension, then recompile the assembly. N3 resolves placement and checks the result locally. The language and compiler are new. The mesh primitives and GLB exporter use Three.js. No Blender installation, network connection, hosted inference or API key is needed. Node.js 24 is the tested runtime.

## Run it

Extract the archive and open a terminal in the N3 folder.

~~~powershell
node n3.cjs check speaker.n3
node n3.cjs inspect speaker.n3 --part=bass_bolt_2
node n3.cjs build speaker.n3 width=36cm height=62cm screws=12 --out=larger
node n3.cjs render speaker.n3 --look=neon --out=neon
node n3.cjs build table.n3 width=2m depth=90cm --out=wide
node n3.cjs build popup.n3 --clip=deploy --time=2.1
node n3.cjs check popup.n3 closeAt=3.2
node n3.cjs build reach.n3 --clip=trackEased --time=1.4
node n3.cjs build drawer.n3 --clip=pull --time=1.5
node n3.cjs build drawer.n3 travel=168mm --clip=pull --time=1.5 --out=wide
node n3.cjs render limb.n3 --clip=flex --time=1.1
node n3.cjs build elbow.n3 --clip=flex --time=1.1
node n3.cjs spec
node test.cjs
node test-motion.cjs
node verify-motion.cjs
node test-clearance.cjs
node verify-clearance.cjs
node test-corrective.cjs
node verify-corrective.cjs
~~~

Build creates a .glb file, an editable .nexus.json scene and a lit CPU-rendered .png in the selected directory. Without --out it replaces the generated outputs of the same name beside the source. Keep the .n3 file as the source of truth. Rebuild after changing it. A failed compilation stops before writing. Use --view=front, side, top or perspective to choose the PNG camera. The earlier Nexus viewer can open compatible .nexus.json files. Scenes using the new per-part detail or cap fields are best opened as GLB in a compatible viewer. Browser edits do not propagate back to source.

Check emits JSON on stdout. Use --verbose to see every passing assertion. The first failure produces a diagnostic on stderr and a nonzero exit code. Inspect without --part lists the expanded IDs. No arguments are needed beyond the source path.

## A first model

~~~text
model "Pedestal"
param height = 70cm
mat steel #718194 metal .7 rough .3
box foot (40cm,4cm,40cm) steel floor
cylinder column (4cm,height-8cm) steel on foot
box cap (40cm,4cm,40cm) steel on column
check touch cap column
check ground foot
assert cap.top == height
~~~

The column height changes with the parameter. Its lower edge touches the top of the foot. The cap follows the column. There are no absolute center heights to recalculate.

## Language rules

Write one statement per line and use // for comments. Names are case-sensitive, start with a letter and can contain digits and underscores. References resolve in source order. Choose names distinct from syntax keywords. Use double quotes around titles. No generated JavaScript runs from the input.

- **param** declares an overridable scalar. **let** binds a computed value. Bare lengths are metres. The mm, cm and m suffixes convert to metres. Angles use degrees. Scalars do not carry dimension types.
- Use +, -, *, /, %, parentheses, pi, sin, cos, sqrt, floor, ceil, abs, min(a,b) and max(a,b). Trigonometric functions take degrees.
- **mat** defines a reusable #rrggbb surface. Optional metal and rough are 0 through 1. Glow is 0 through 10. Emission does not illuminate nearby geometry.
- **repeat i in n {** opens an indexed block. The index starts at zero. Each iteration appends _0, _1 and so on to generated IDs. Nested blocks append another suffix. A closing brace must appear on its own line.
- **def driver(a,y) {** declares a reusable block with scalar arguments. **use bass = driver(10cm,0)** expands its geometry under the bass_ prefix. Definitions may refer to the enclosing scene. Each instance produces individual parts. Use their generated IDs to reference them afterward. See speaker.n3.
- Shape declarations use shape, ID, dimensions, optional material name and placement clauses, in that order. Place the material before the clauses.

| Shape | Arguments |
| --- | --- |
| box | (width,height,depth) with optional round radius |
| cylinder | (radius,height) along Y |
| sphere | (radius) |
| ellipsoid | (width,height,depth) |
| ring | (majorRadius,tubeRadius) in the XY plane |
| lathe | [(radius,y),...] revolved around Y |
| extrude | (depth) [(x,y),...] along Z, optional round bevel |
| tube | (radius) [(x,y,z),...] smooth path |

Use simple polygons and distinct consecutive path points. There is no automatic check for self-intersections or watertight surfaces.

### Placement

Y points up. Positive Z is the front. The compiler measures the actual vertex bounds after XYZ rotation. **turn (x,y,z)** is applied before placement even if it is written last. Placement centers the measured bounds rather than assuming a pivot.

- **floor** puts the lowest point at Y=0. **at (x,y,z)** sets the center. With neither, the default center is the origin.
- **on**, **under**, **left**, **right**, **front** and **behind** take a target ID and align the two corresponding faces. They center the other two coordinates. **center** matches the target center.
- **gap d** separates the placed part from the specified face. A negative gap permits overlap. **offset (x,y,z)** adds a final world translation.
- A previously built part exposes .width, .height, .depth, .x, .y, .z, .left, .right, .top, .bottom, .front and .back. Each is a measured number.

### Assertions and recovery

Use **assert** with ==, !=, <, >, <= or >=. The equality tolerance is 0.00001, equivalent to 0.01 mm for lengths. Strict inequalities use ordinary numeric comparison.

| Geometry check | Test |
| --- | --- |
| check ground a | Lower Y bound is zero |
| check touch a b | Bounds meet without a gap or penetration beyond tolerance |
| check clear a b | No positive-volume overlap beyond tolerance. Touching is allowed |
| check inside a b | First bounds fit entirely within the second |

For parts that move, `check clearance clip [a] [b] min 2mm` measures the triangles through a whole clip. See [Clearance.md](Clearance.md).

These are axis-aligned bounding-box checks. Contact at an edge or corner qualifies. Curved, hollow or rotated objects can have touching or overlapping bounds without any surface contact. The checks do not solve arbitrary constraints, simulate physics or prove mechanical fit.

Try replacing **under top** with **under top gap 2mm** in a copy of table.n3. The compiler returns a diagnostic for the gap. The reported line identifies the failed check. The partLines point to the shape declarations. A positive axisGaps value means separation on that axis. moveFirstBy is a local repair suggestion expressed in world metres. Prefer fixing the source relationship over adding a compensating offset. Recompile to check the other constraints. A null move means that translation alone is insufficient.

## Using a coding agent

Give the agent this directory and this task.

> Read the output of node n3.cjs spec and table.n3. Author a new .n3 model of a shelving unit with width, height and shelf count as parameters. Use repeat for equally spaced shelves. Add contact and clearance checks. Run check for multiple sizes, build the default variant, inspect the PNG and report any failures. Leave the source, GLB and preview together.

The CLI works directly from a coding agent with terminal access. For agents that use MCP, launch the local stdio server with executable **node** and two arguments, the absolute path of **n3.cjs** and **mcp**. No client settings are installed or changed automatically.

1. Call n3_spec for syntax.
2. Call n3_check with source text and optional params containing numeric values in base units.
3. Call n3_inspect with source and optional id for measurements or an ID list.
4. Call n3_preview with source and optional angle for a quick image. Call n3_render for a full render with image diagnostics.
5. Call n3_scene to obtain editable scene JSON. The server does not read or write project files. Use the CLI build command for disk output.

The compiler limits expansion to 1,600 parts, 512 repetitions per block and 18,000 executed statements. Additional limits apply to triangle counts, input size, nesting and profile detail. Treat the source language as a procedural assembly tool. See Animation.md for current joint and skin constraints.

## Test results and next experiment

The included test.cjs script builds 100 table sizes, 24 speaker configurations and an extra rotated profile/path assembly. It decodes vertex data and node transforms from exported GLB files to check placements independently. It also exercises invalid inputs and the six stdio tools. Run test.cjs, test-appearance.cjs and test-controls.cjs for measured counts. Source byte counts describe these examples only. They are not model-token counts.

A fair comparison against Blender would give the same model identical briefs, asset access, time and repair budgets. Compare direct Blender Python with N3 on unseen tasks and subsequent dimension changes. Score valid exports, hidden geometry checks, human ratings of appearance, tool calls, elapsed time and model tokens. Keep the failures in both groups. Such a comparison has not been run.
