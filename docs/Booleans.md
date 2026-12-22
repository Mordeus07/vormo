# Boolean modeling in Solidra

Solidra uses the [Manifold geometry library](https://manifoldcad.org/docs/jsapi/documents/Using_Manifold.html) to subtract, unite and intersect closed triangulated solids. Its WebAssembly runtime is embedded in the compiler. The supplied CLI runs offline with Node.js 24. The examples work in Solidra 0.4 and later.

~~~text
model "Drilled plate"
mat steel brushed #8698aa rough .42
box blank (70mm,8mm,45mm) steel floor bevel 1mm
cylinder drill (4mm,12mm) at (0,4mm,0)
subtract plate blank [drill]
check watertight plate
check void plate from (0,-1mm,0) to (0,9mm,0) radius 3mm
check solid plate at (10mm,4mm,0)
~~~

## Operations

- **subtract result base [cutter_a, cutter_b]** subtracts each cutter in list order. Each must remove measurable volume. A missed cut, an already removed region and a cutter that erases the whole remaining part are errors.
- **union result [a, b]** keeps the combined volume. Disconnected solids can form a multi-shell result. Overlap the parts when the intent is one connected piece.
- **intersect result [a, b]** keeps the common volume. An empty intersection is an error.
- **vent_*** expands earlier IDs beginning with vent_ in declaration order. This makes a repeated set of tools easy to select. Use explicit names when another part shares that prefix. Each operand must be unique in its list.
- Operands are consumed for export, including the base. Earlier IDs remain available for measurements and further operations. Use the result ID as the next base for a sequence of edits.
- The first operand supplies the material and finish. The current release keeps one material per result. Input UVs and normals travel through the operation. Check surface appearance at cut edges when UV layout matters.

Start with closed primitives. Use cap for Boolean tubes and close lathe profiles where intended. Extend a through-cutter beyond the surfaces it must cut. Give a recess an explicit depth and reserve wall thickness behind it. Build near the origin in metres to preserve precision in the exported vertex coordinates. Current limits include 96 operands per result, 512 Boolean operand uses per source and 200,000 triangles per Boolean result. A user triangle budget applies to the final exported scene.

## Check the actual output

| Check | What the compiler measures |
| --- | --- |
| check watertight part | Position-welded adjacency, edge orientation, vertex fans, degenerate faces and volume orientation. For a generated Boolean result, enclosed cavity surfaces are allowed. |
| check void part from (x,y,z) to (x,y,z) | The segment starts in empty space and encounters no triangle before its endpoint. |
| check void part from (…) to (…) radius r | The center ray and eight offset rays are clear. Use additional probes along elongated slots. |
| check solid part at (x,y,z) | An off-surface test point is classified as inside the generated solid. Use it behind a blind pocket and between nearby slots. |

Probes use mesh triangles and are sampled tests. They do not prove that a whole cylinder fits, certify mechanical tolerances or establish printability. Place endpoints and material probes away from a boundary. A blocked probe reports the first obstruction distance along the failing ray. An invalid cutter error names the operand and its source line when available. Use **inspect --part=enclosure** for operation inputs, measured bounds and removed volumes without printing every vertex.

## Try the enclosure milestone

Run these commands in the release directory.

~~~sh
solidra check enclosure.sdra --verbose
solidra build enclosure.sdra --out=default --lights
solidra build enclosure.sdra width=224mm depth=148mm height=67mm wall=8mm screw_radius=3mm --out=wide --lights
~~~

The enclosure has an open underside, seven through-vents, four screw bores and a 4 mm blind port recess. The reference test reads the binary GLBs and independently measures edge incidence, passage through the vents and bores, and remaining material behind the recess. It also tests union, intersection, chained subtraction and rejected inputs. Use the same approach when adding an opening to a new asset.

From an MCP session, call solidra_spec for syntax, solidra_check with verbose to see probe results and solidra_render to inspect the shape. The CLI writes the GLB. The compiled Nexus JSON includes derived triangle meshes that the previous Nexus viewer cannot open. Use GLB as the interchange file and keep the Solidra source for editing.

An agent can start from this brief:

> Build a 180 mm vented enclosure with an underside cavity, seven vents, four screw holes and a 4 mm recessed port. Parameterize the case dimensions and hole radius. Subtract the tools from a bevelled blank. Probe each opening and verify solid material behind the port. Build the default and a 224 mm variant, and report any failed checks.

## Round or bevel the edges

`fillet` and `chamfer` work on a finished solid. They are the way to soften edges after a cut, because `round` only applies to a plain box or extrusion.

~~~solidra
box block (12cm,4cm,8cm) floor
box step (5cm,2cm,10cm) at (3.5cm,4cm,0)
subtract raw block [step]
fillet soft raw radius 4mm edges all
box plate (8cm,1cm,8cm) at (20cm,5mm,0)
chamfer plate_cut plate size 2mm edges top
check watertight soft
~~~

Choose edges with words that narrow the selection together: `all`, `top`, `bottom`, `left`, `right`, `front`, `back`, `vertical`, `horizontal`, `convex` for outer edges and `concave` for inner corners. Add `near (x,y,z) radius r` to keep only edges in a small area. `steps n` sets the number of segments in a quarter turn.

Edges sharper than about 28 degrees count. Smooth walls of a cylinder do not. Where inner and outer edges meet, `edges all` rounds the inner ones first. Do the same if you round them in separate statements. If a radius does not fit, the error reports `largestM`, the largest value for that edge.
