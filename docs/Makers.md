# Letters, springs, threads, dials, grilles and trees

Things that would take a page of calculation, in one line each.

## Letters

~~~vormo
mat enamel lacquer #14304f
mat brass brass
box plate (12cm,5cm,8mm) enamel round 2mm
text name "VORMO" size 2cm depth 2mm brass on plate offset (0,-3.5cm,5mm)
ellipsoid helmet (22cm,16cm,26cm) enamel at (40cm,8cm,0)
overlay logo on helmet facing front text "No. 27" size 3cm weight .2 at (40cm,9cm) raise .6mm brass
~~~

`text NAME "WORDS" size 2cm depth 3mm` makes solid letters that look to the front. `size` is the height of a capital. `weight` is the width of the strokes as a share of it, from .04 to .34, and `spacing` the gap between the letters. Turn and place them like any other shape. `overlay ... text "WORDS" size 2cm` lays words on a curved part, and `subtract out part [name]` cuts them in. Latin letters, digits and common signs are built in, so no font has to be installed.

## Springs, cables and chains

~~~vormo
mat steel brushed
mat rubber rubber
spring coil radius 1.5cm height 7cm turns 7 wire 1.5mm ground steel at (0,3.5cm,0)
cable cord (3mm) [(10cm,30cm,0),(40cm,30cm,0),(60cm,20cm,0)] sag 6cm rubber
chain links (2mm) [(10cm,40cm,0),(60cm,40cm,0)] link 2.4cm sag 12cm steel
~~~

`spring` winds around Y and is centered at its placement. `radius 2cm to 1cm` makes a cone, `ground` flattens both ends, and `wire` is the radius of the wire. `cable` and `chain` keep the coordinates of their points. `sag` lets every span hang by that much in its middle. Without it a cable flows smoothly through the points. The links of a chain reach into each other and never touch the wrong way.

## Threads, ropes and zips

~~~vormo
mat steel brushed
mat hemp #b99a68 rough .95
mat canvas linen #2f4a6b
mat brass brass
thread stud radius 4mm length 3cm pitch 1.25mm steel at (0,1.5cm,0)
rope line (8mm) [(5cm,1cm,0),(20cm,3cm,0),(35cm,1cm,0)] strands 3 hemp
box bag (20cm,16cm,8cm) canvas round 3cm at (60cm,8cm,0)
zip closure on bag facing front [(52cm,11cm),(68cm,11cm)] width 6mm brass
~~~

`thread` is a real screw thread around Y with run-outs at both ends. `depth` and `left_hand` change it. `rope` lays 2 to 8 strands around each other along a line, and `lay` is the length of one turn. `zip` puts teeth, tape and a slider on the surface of a part. `tape NAME` gives the cloth beside the teeth a material.

## Dials

~~~vormo
mat face ceramic
mat ink #17181b
cylinder gauge (4cm,1.4cm) face round 3mm turn (90,0,0) at (0,4cm,0)
dial scale radius 3.4cm from 225deg to -45deg ticks 40 major 5 numbers 0 to 160 size 5mm ink at (0,4cm,7.2mm)
~~~

`dial` draws marks on a circle in the XY plane, facing the front: clocks, gauges, knobs, camera lenses. Angles count from the right, against the clock. `ticks` is the number of steps and every `major` one is longer. `numbers 0 to 160` writes at the long ones. A clock is `from 90deg to -270deg ticks 60 major 5 numbers 0 to 12`.

## Hollow parts and recesses

~~~vormo
mat clay ceramic
sphere ball (6cm) clay at (0,6cm,0)
hollow bowl ball wall 5mm open top 4cm
box radio (20cm,12cm,6cm) clay round 1.4cm at (25cm,6cm,0)
recess front radio facing front rect (16cm,6cm) at (25cm,7cm) round 8mm depth 2mm
~~~

`hollow OUT PART wall 3mm` leaves a wall of the same thickness everywhere, whatever the shape. `open top` opens it, and `open top 4cm` cuts the mouth 4 cm below that side. `recess OUT PART facing SIDE` sinks a panel, a pocket or `text "WORDS" size 1cm` into the surface by `depth`. The floor of the recess follows the surface.

## Rivets and bolts

~~~vormo
mat olive lacquer #4c5a3a rough .5 worn .15
mat steel brushed
hull tank mat olive ends (20cm,20cm) {
 top [(-60cm,50cm),(60cm,50cm)]
 bottom [(-60cm,0),(60cm,0)]
 width [(-60cm,50cm),(60cm,50cm)]
}
rivets seam on tank facing sides [(-45cm,34cm),(45cm,34cm)] every 5cm radius 7mm steel
rivets corners on tank facing top [(-10cm,-20cm),(10cm,-20cm),(10cm,20cm),(-10cm,20cm)] radius 9mm hex steel
~~~

`rivets NAME on PART facing SIDE [points] every 3cm radius 3mm` sets heads along a line. Without `every` there is one at each point. They stand upright on the surface, however it curves. The heads are `round`, `flat`, `hex`, `socket` or `cone`. `smooth` and `closed` shape the line as in `strip`. Plates, tanks, engines, aircraft skins, shields, belts and bags look real with them.

## Windows

~~~vormo
mat paint lacquer #a3141a rough .14 coat 1
mat pane glass
mat gum rubber #101113
box cabin (1.6m,1.2m,2m) paint round 20cm at (0,60cm,0)
hollow shell cabin wall 4cm
window front in shell facing front rect (1.1m,45cm) at (0,80cm) round 8cm pane frame 2cm gum
window sides in shell facing sides rect (1.3m,45cm) at (0,80cm) round 8cm pane frame 2cm gum
~~~

`window NAME in PART facing SIDE` cuts an opening through the wall of a hollow part and sets a pane into it that follows the surface. The part keeps its name, so further windows, panels and strips find it. The outline is written as for `overlay`: a list of corners, `rect` or `ellipse`, with `at`, `round` and `smooth`. `thick 5mm` is the thickness of the pane, `sink 3mm` sets it back, and `frame 2cm gum` adds a rubber around it as `NAME_frame`. Put seats, a dashboard or a lamp inside, because they can be seen. On a part that has to stay solid, use `overlay` with a dark glossy material instead.

## Many holes

~~~vormo
mat shell rubber #1b1c1f
box speaker (16cm,10cm,1cm) shell round 3mm
perforate grille speaker facing front hex 4mm pitch 6mm inside ellipse (14cm,8cm)
~~~

`perforate OUT PART facing SIDE` drills up to 8000 holes at once and replaces the part. Holes are `round 3mm`, `hex 4mm`, `square 4mm` or `slot (20mm,3mm)`. `pitch` is the distance from hole to hole, one number or two. `inside` takes `rect (w,h)`, `ellipse (w,h)` or an outline, with `at` for its middle. Every hole lies completely inside. `depth` stops the holes before they come out at the back.

## Bend, twist and taper

~~~vormo
mat steel brushed
box bar (30cm,8mm,2cm) steel round 2mm
bend hook bar angle 150deg toward up
box rod (2cm,40cm,2cm) steel at (40cm,20cm,0)
twist screw rod angle 270deg
cylinder leg (3cm,40cm) steel at (60cm,20cm,0)
taper slim leg to .5
~~~

They change a finished solid and replace it. `bend` keeps the lower end of the longest side in place and turns the rest `toward` a direction. `along x|y|z` picks another side. `twist` and `taper` work along Y unless told otherwise, and `taper` gives the size of the far end as a share, or two shares.

## Wings and roofs

~~~vormo
mat skin brushed
mat clay tiles #a4553d #6d3322 tile 40cm
wing right span 3m root 1.2m tip 50cm sweep 25deg rise 5deg skin
wing left span 3m root 1.2m tip 50cm sweep 25deg rise 5deg skin at (0,0,-4m)
roof cover (6m,5m) rise 2m over 40cm clay at (10m,3m,0)
~~~

`wing` is the wing of an aircraft with a true section: round in front, sharp behind. It starts at the origin and reaches along +X, with the front toward +Z. `sweep` and `rise` lean it back and up, `twist` turns the tip, `thick .12` and `curve .02` shape the section. Put it into a group with `mirror x` for the other side. Rotor blades, propellers, fins, rudders and keels are wings as well.

`roof NAME (width,depth) rise 2m` covers a house of that size. The ridge runs along X, `hip` slopes the ends too, and `over` lets it hang over the walls. Place it at the height of the top of the walls.

## Gems

~~~vormo
mat ice glass #f4f9ff ior 2.4 depth 20cm
mat green glass #35b06f ior 1.6 depth 3cm
gem stone brilliant width 8mm ice
gem drop emerald width (12mm,9mm) green at (2cm,0,0)
~~~

Cuts are `brilliant`, `emerald`, `princess`, `hexagon` and the smooth `cabochon`. `height` makes a stone deeper or flatter. Diamond has `ior 2.4`, ruby and sapphire 1.77, emerald 1.58.

## Rough surfaces

~~~vormo
mat stone concrete #8d8a84
sphere ball (10cm) stone
roughen boulder ball by 2cm size 12cm rock seed 4
~~~

`roughen OUT PART by 1cm size 8cm` moves the surface in and out. `rock` breaks it into ridges, `dents` presses round marks into metal, `bark` draws ridges along Y, `folds` lays soft folds into cloth for bags, cushions, blankets and tents, `crumple` presses paper or foil together, and without a word it is an even roughness. `size` is the width of the largest bumps and `detail` the number of finer layers on top.

## Trees

~~~vormo
tree old oak height 7m seed 3
tree young birch height 5m at (6m,0,0)
tree hedge bush height 1.2m leaves 1.5 color #51702f at (10m,0,0)
~~~

`oak`, `birch`, `pine`, `willow`, `cypress`, `palm`, `bush` and `bare` grow from a trunk into branches, twigs and single leaves. Every `seed` is another tree. `leaves` thins or thickens the crown, `leaf_size`, `color` and `bark` change the look. A tree is a group of its wood and its leaves. For a forest use `detail low` and [scatter](Landscape.md).

## Flowers

~~~vormo
flower red rose height 45cm
flower bud tulip height 35cm open .3 color #c93a7a at (20cm,0,0)
flower sun sunflower height 1.6m at (60cm,0,0)
~~~

`rose`, `tulip`, `daisy`, `sunflower`, `lily` and `poppy` have single petals, leaves and a heart. `open` runs from 0 for a bud to 1. `nod 40deg` leans the head toward the front. Use a `repeat` with another `seed` each time for a bunch.
