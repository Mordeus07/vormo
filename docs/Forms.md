# Sweeps, lofts and surfaces in N3 0.5

N3 builds solids and skin panels from editable cross-sections. The release includes the source and two GLB builds of a vehicle nose panel study. Run the 0.5 compiler locally with Node.js 24.

## Define the form

A profile is a closed, counterclockwise list of XY points. The first point also defines the UV seam. Include it once. Supply a world-space path for a sweep. The first frame uses the supplied up direction and the frames are transported along the path. A twist is distributed along the path length. Sweeps are capped by default. Use uncapped for an open shell.

~~~text
profile rail [(-8mm,-4mm),(8mm,-4mm),(8mm,4mm),(-8mm,4mm)]
sweep bar rail along [(0,0,0),(0,0,12cm),(4cm,2cm,26cm)] up (0,1,0) twist 25deg steps 28
check watertight bar
check intersections bar
~~~

Sections are named XY cross-sections at world Z stations. Give corresponding points the same index and use the same point count in each section. For a solid loft, use counterclockwise outlines. For a surface, use open paths in increasing X order. Choose smooth for shape-preserving cubic interpolation between the authored stations. Otherwise, the interpolation is linear. Steps sets the number of intervals per pair of sections. For a surface, across adds smooth samples between points of each cross-section. Use the same across value on panels that share a station.

~~~text
model "Matched panels"
section rear at -30cm [(-20cm,0),(0,5cm),(20cm,0)]
section join at 0 [(-25cm,0),(0,7cm),(25cm,0)]
section nose at 35cm [(-19cm,0),(0,5cm),(19cm,0)]
mat paint lacquer #426d80 rough .28
surface main [rear,join] smooth steps 10 across 3 thickness 2mm mat paint
surface front [join,nose] steps 10 across 3 thickness 2mm mat paint
check seam main end front start within .05mm angle 25deg
check watertight main
check intersections main
~~~

- **surface** exports a double-sided skin when you omit thickness. A positive thickness adds a lower layer along world −Y, sidewalls and end caps. It is a vertical offset, so thickness measured perpendicular to a steep surface will differ.
- **loft** joins closed profiles and caps the ends to form a solid. Sweeps and lofted solids can be used in Boolean operations when their topology passes the solid checks.
- **range (startZ,endZ)** trims a loft or surface at two station planes inside the declared section span. A closed solid receives new caps at these planes. Use Boolean cuts on thickened panels for openings. Free-form trim curves on open surfaces are outside this release.
- **mat name** applies an existing material declared earlier in the source. Form control points are in world metres. Angles in source are degrees.

## Inspect and validate

| Command | Measurement |
| --- | --- |
| inspect panel.n3 --part=hood | Named sections, sample counts, range, thickness axis and boundaries |
| check seam a end b start within .1mm | Maximum distance between corresponding vertices. Reversed vertex order is accepted. |
| check seam a end b start within .1mm angle 30deg | Also checks transverse tangent angle using the adjacent sampled rows. This measures the discrete mesh, including any intentional crease. |
| check watertight a | Mesh closure and orientation for a capped or thickened result |
| check intersections a | Triangle intersection audit on the sampled mesh. It ignores legitimate shared vertices and edges. It reports a candidate limit as inconclusive. |

All forms expose start and end. Surfaces also expose left and right. Seam checks compare the authored skin boundary, and the released panel test also compares both exported layers. Use matching sample counts and reuse section names where parts should meet. The current seam check measures alignment and angle. It does not weld separate parts or establish curvature continuity. Intersection audits run independently on each selected mesh, with floating-point tolerances.

## Reproduce the panel milestone

~~~sh
node n3.cjs check panel.n3 --verbose
node n3.cjs build panel.n3 --quality=standard --out=default
node n3.cjs build panel.n3 width=1680mm length=1440mm shell=4.5mm --quality=standard --out=wide
node test-forms.cjs
~~~

The tests read actual GLB positions. They compare the mating vertices, trace thickness at sampled points, check closed edge incidence and measure a known 90° twist. The compiler also reports a crossing sweep and a deliberately mismatched seam. The release uses the same CLI and MCP commands as N3 0.4. Earlier Nexus viewers require GLB interchange for these meshes. For MCP, call n3_spec and n3_check with verbose, followed by n3_render as needed.

