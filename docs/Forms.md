# Sweeps, lofts and surfaces

Vormo builds solids and skin panels from editable cross-sections and curves.

## Define the form

A profile is a closed, counterclockwise list of XY points. The first point also defines the UV seam. Include it once. Supply a world-space path for a sweep. The first frame uses the supplied up direction and the frames are transported along the path. A twist is distributed along the path length. Sweeps are capped by default. Use uncapped for an open shell.

~~~text
profile rail [(-8mm,-4mm),(8mm,-4mm),(8mm,4mm),(-8mm,4mm)]
sweep bar rail along [(0,0,0),(0,0,12cm),(4cm,2cm,26cm)] up (0,1,0) twist 25deg steps 28
check watertight bar
check intersections bar
~~~

Sections are named XY cross-sections at world Z stations. Give corresponding points the same index and use the same point count in each section. For a solid loft, use counterclockwise outlines. For a surface, use open paths. With a thickness along the normal the path may turn back on itself, as in a fender or a channel. The outside lies to the left of the direction in which the points run, and `flip` swaps the sides. Choose smooth for shape-preserving cubic interpolation between the authored stations. Otherwise, the interpolation is linear. Steps sets the number of intervals per pair of sections. For a surface, across adds smooth samples between points of each cross-section. Use the same across value on panels that share a station.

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

- **surface** exports a double-sided skin when you omit thickness. `thickness 2mm along normal` adds a second layer at the same distance everywhere, also around bends and sharp folds. Plain `thickness 2mm` moves the layer straight down (−Y). That suits nearly flat panels which share a station, but the wall gets thinner where the panel is steep.
- **loft** joins closed profiles and caps the ends to form a solid. Sweeps and lofted solids can be used in Boolean operations when their topology passes the solid checks.
- **range (startZ,endZ)** trims a loft or surface at two station planes inside the declared section span. A closed solid receives new caps at these planes. Use Boolean cuts on thickened panels for openings. Free-form trim curves on open surfaces are outside this release.
- **mat name** applies an existing material declared earlier in the source. Form control points are in world metres. Angles in source are degrees.

## Compute points

A list item followed by `for i in n` is repeated with i from 0. A nested list repeats several points at a time. This works in every list of points.

~~~vormo
extrude gear (8mm) [[(26mm*cos(i*20-5),26mm*sin(i*20-5)),(30mm*cos(i*20-3),30mm*sin(i*20-3)),(30mm*cos(i*20+3),30mm*sin(i*20+3)),(26mm*cos(i*20+5),26mm*sin(i*20+5))] for i in 18]
~~~

## Panels between curves

~~~vormo
curve sill [(0,0,0),(30cm,-1cm,3cm),(60cm,0,0)]
curve pillar [(60cm,0,0),(62cm,25cm,4cm),(55cm,50cm,-4cm)]
curve belt [(5cm,48cm,-4cm),(30cm,51cm,-2cm),(55cm,50cm,-4cm)]
curve hinge [(0,0,0),(-2cm,24cm,4cm),(5cm,48cm,-4cm)]
patch door [sill,pillar,belt,hinge] steps (30,24) bulge 3cm thickness 1.2mm
check watertight door
check thickness door min 1.2mm
~~~

`curve` passes smoothly through its points. `curve name straight [...]` keeps the corners. `patch` fills the loop of four curves. List them in order around the panel, counterclockwise as seen from outside. The direction in which each curve was drawn does not matter. Two curves give a ruled panel. `bulge` pushes the middle outward and leaves the edges in place. The edges are called start, right, end and left, in the order of the list.

## Sweeps along corners and with changing size

~~~vormo
profile molding [(-1cm,-1cm),(1cm,-1cm),(1cm,1cm),(0,1.6cm),(-1cm,1cm)]
sweep frame molding along [(0,0,0),(40cm,0,0),(40cm,30cm,0),(0,30cm,0)] straight closed up (0,0,1)
profile disc ellipse (4cm,4cm)
sweep horn disc along [(60cm,0,0),(65cm,15cm,0),(80cm,20cm,0)] scale [1,.7,.02] steps 40
~~~

`straight` keeps the corners of the path and cuts the outline there like a picture frame. `closed` joins the end to the start. `scale` changes the size along the path: one factor, a pair (x,y), or a list spread evenly over the length. A sweep can also follow a named curve: `sweep trim molding along sill`.

## Inspect and validate

| Command | Measurement |
| --- | --- |
| inspect panel.vo3 --part=hood | Named sections, sample counts, range, thickness axis and boundaries |
| check seam a end b start within .1mm | Maximum distance between corresponding vertices. Reversed vertex order is accepted. |
| check seam a end b start within .1mm angle 30deg | Also checks transverse tangent angle using the adjacent sampled rows. This measures the discrete mesh, including any intentional crease. |
| check watertight a | Mesh closure and orientation for a capped or thickened result |
| check thickness a min 2mm | Smallest wall of a closed part, measured straight inward from points over the whole surface |
| check intersections a | Triangle intersection audit on the sampled mesh. It ignores legitimate shared vertices and edges. It reports a candidate limit as inconclusive. |

All forms expose start and end. Surfaces also expose left and right. Seam checks compare the authored skin boundary, and the released panel test also compares both exported layers. Use matching sample counts and reuse section names where parts should meet. The current seam check measures alignment and angle. It does not weld separate parts or establish curvature continuity. Intersection audits run independently on each selected mesh, with floating-point tolerances.

## Reproduce the panel milestone

~~~sh
vormo check panel.vo3 --verbose
vormo build panel.vo3 --quality=standard --out=default
vormo build panel.vo3 width=1680mm length=1440mm shell=4.5mm --quality=standard --out=wide
~~~

The tests read actual GLB positions. They compare the mating vertices, trace thickness at sampled points, check closed edge incidence and measure a known 90° twist. The compiler also reports a crossing sweep and a deliberately mismatched seam.  For MCP, call vormo_spec and vormo_check with verbose, followed by vormo_render as needed.

