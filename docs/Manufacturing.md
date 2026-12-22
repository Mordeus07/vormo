# Files for CAD, 3D printing and laser cutting

~~~powershell
vormo export bracket.vo3 --to=step,3mf,stl --out=parts
vormo section bracket.vo3 --at=y=6mm --out=parts
~~~

All files are in millimetres with Z up, as these programs expect. Only closed parts can be exported. Give a `surface` a thickness and a `tube` the word cap.

## STEP

A STEP file contains the shape itself and not a net of triangles. A hole of 16 mm arrives in the CAD program as a cylinder with a radius of exactly 8 mm, and can be measured and changed there.

| Vormo | In the STEP file |
| --- | --- |
| box, cylinder, sphere, ring, lathe, extrude | planes, cylinders, spheres, rings and cones |
| subtract, union, intersect | the same surfaces, cut along their true intersections |
| fillet, chamfer | cylinders, rings, spheres, cones and planes |
| sweep, loft, tube, surface, patch | smooth splines through the computed points |
| blob, sculpt, mesh, and free forms after a cut | small flat faces |

The report names every part with `flatFaces`. Such a part is still a correct closed solid, but its curves are made of flat pieces. This also happens when several large fillets run into each other on a curved edge.

## 3MF and STL

3MF keeps the parts separate, with their names and colors. STL contains triangles only.

~~~vormo
box foot (3cm,1cm,3cm) floor
lathe cup [(0,0),(1cm,0),(3cm,3cm),(0,3cm)] on foot offset (0,-.1mm,0)
check overhang cup atmost 45deg
check thickness foot min 1.2mm
~~~

`overhang` measures the angle from the vertical of all faces that look down. Faces above the limit need supports.

## Fits and tolerances

~~~vormo
param play = .1mm
cylinder shaft (8mm,6cm)
box block (4cm,3cm,4cm)
cylinder bore (8mm+play,5cm)
subtract bearing block [bore]
check gap shaft bearing min .05mm max .15mm
assert abs(bearing.width-40mm) <= .1mm
~~~

Checks run on the model with flat facets, which lie up to 0.2% of the radius inside a round shape. Use `detail high` when a fit is that tight. The STEP file has the exact radius.

## Drawings of a cut

`section` cuts the model at a plane such as `x=0`, `y=6mm` or `z=-2cm`. The DXF has one layer per part, and circles and arcs stay circles and arcs. The SVG shows the outer dimensions and hole diameters. The report adds the area of each part.

## How it is tested

The tests read the STEP file with a separate small parser. Every edge must join two faces in opposite directions, and every corner must lie on the surfaces that meet there. During development the files were also opened with OpenCascade, the kernel of FreeCAD. It accepted the solids of the examples and found, for a union of two crossing cylinders, 13354.286 mm³. The formula gives 13354.288.
