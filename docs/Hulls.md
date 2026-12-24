# Smooth bodies, panels and seams

## A body from its outlines

~~~vormo
mat paint lacquer #a01818 rough .12 coat 1
hull boat mat paint ends (40cm,5cm) {
 top [(-2m,62cm),(0,55cm),(1.4m,64cm),(2.2m,82cm)]
 bottom [(-2m,6cm),(-1m,0),(1m,0),(2.2m,40cm)]
 width [(-2m,1.1m),(-.8m,1.5m),(.8m,1.3m),(2.2m,12cm)]
 square [(-2m,.5),(2.2m,.1)]
 belly .8
}
~~~

`hull` makes one smooth closed body from drawings that everybody knows: the side view and the plan. The length runs along Z. `top` and `bottom` give the height of the outline at places along the length, `width` the full width there. A curve goes through all points and never swings past them, so 5 to 10 points are enough. List them from the smallest Z to the largest.

| Row | Meaning |
| --- | --- |
| `square` | Cross section, from 0 for an oval to 1 for a box |
| `belly` | Height of the widest place: 0 at the bottom, 1 at the top |
| `lean` | How much the sides lean in toward the top, as in the cabin of a car |
| `bend` | Shift of the middle line to the side, as in the sole of a shoe |

| `arch` | A wheel opening, see below |

The first three take one number or a list of points. `ends (40cm,5cm)` closes both ends round over that length, and `steps` sets the number of rings. Use a `group` to turn or move the body, and `subtract` for openings.

## Wheels

~~~vormo
include "std/wheels"
mat paint lacquer #1d4f8f rough .12 coat 1
hull car mat paint ends (20cm,14cm) {
 top [(-2m,85cm),(-1.2m,1.05m),(-.3m,1.25m),(.5m,1.1m),(1.1m,86cm),(2m,66cm)]
 bottom [(-2m,32cm),(-1m,16cm),(1.2m,16cm),(2m,24cm)]
 width [(-2m,1.4m),(-1.2m,1.84m),(0,1.78m),(1.25m,1.82m),(2m,1.3m)]
 lean .35
 square .5
 arch (1.25m,32cm) radius 36cm flare 3cm
 arch (-1.2m,32cm) radius 36cm flare 3cm
}
use front_left = car_wheel(32cm,22cm,5) at (82cm,32cm,1.25m)
~~~

`arch (z,y) radius 36cm flare 3cm` stands at an axle. The body swells into a wing around it, both wheel wells are cut, and a dark lining closes them. The opening is upright and stands at half of the `width` there plus `flare`, here 91 + 3 = 94 cm from the middle. Put the outer face of the wheel about 1 cm inside it. Make the radius 3 to 4 cm larger than the wheel. `depth` is how far the well goes in.

## Panels

~~~vormo
mat paint lacquer #a01818
mat glass lacquer #0a0c0f rough .05 coat 1
hull cabin mat paint ends 8cm {
 top [(-60cm,30cm),(0,60cm),(60cm,30cm)]
 bottom [(-60cm,0),(60cm,0)]
 width [(-60cm,60cm),(60cm,60cm)]
}
overlay window on cabin facing sides [(-30cm,25cm),(-10cm,45cm),(15cm,45cm),(35cm,25cm)] round 4cm raise 3mm glass
overlay badge on cabin facing top ellipse (8cm,5cm) at (0,0) raise 2mm glass
~~~

For real glass with a cabin behind it, hollow the hull and cut a `window` as in [Makers](Makers.md#windows).

`overlay NAME on PART facing SIDE` lays a panel on a closed part and follows its surface: windows, lamps, patches of a shoe, screens, badges. Draw the outline in the coordinates of the model as you see it from that side: (z,y) from the `left`, the `right` or both `sides`, (x,y) from the `front` or the `back`, and (x,z) from the `top` or the `bottom`. `rect (w,h)` and `ellipse (w,h)` take `at` for their middle. `round` rounds the corners, `smooth` turns the outline into a flowing curve, and `raise` is how far the panel stands out.

## Lines, trims and stitches

~~~vormo
mat leather leather #6b4630
mat thread #e8dcc4 rough .8
hull bag mat leather ends 4cm {
 top [(-15cm,22cm),(15cm,22cm)]
 bottom [(-15cm,0),(15cm,0)]
 width [(-15cm,8cm),(0,11cm),(15cm,8cm)]
 square .5
}
strip seam on bag facing sides [(-12cm,3cm),(-12cm,17cm),(12cm,17cm),(12cm,3cm)] smooth width 1.2mm raise .6mm dash (4mm,2mm) thread
~~~

`strip NAME on PART facing SIDE` draws a raised line on a part. A dark one with `raise .5mm` reads as the gap between two panels, a chrome one as a trim, and one with `dash (4mm,2mm)` as a seam.

## Soft edges, buttons and laces

~~~vormo
mat hide leather #6b3a20 rough .4
mat cotton #f4f2ec rough .9
mat steel chrome
box pad (60cm,50cm,14cm) hide round 5cm at (0,30cm,0)
tuft back on pad facing front diamond (4,3) depth 3cm button 2.4cm
box shoe (10cm,8cm,24cm) hide round 2cm at (60cm,4cm,0)
box foot (6cm,8cm,9cm) round 2cm at (60cm,8cm,-5cm)
subtract upper shoe [foot]
rim collar on upper near (63cm,8cm,-5cm) width 8mm hide
laces lace on upper facing top [(62cm,7cm),(62cm,5cm),(62cm,3cm),(62cm,1cm)] width 6mm raise 2mm bow 8cm eyelets steel mat cotton
~~~

- `rim NAME on PART near (x,y,z) width 8mm` rolls a round pad along the sharp edge closest to the point: the collar of a shoe, the piping of a cushion, the lip of a bag.
- `tuft NAME on PART facing SIDE` draws buttons into a closed cushion and replaces it. `diamond (4,3)` staggers the rows, as in a Chesterfield, `grid (4,3)` does not, and a list gives your own places.
- `laces NAME on PART facing SIDE` ties two rows of holes. List those of one side from the toe upward. The other row is mirrored in the middle of the part, or follows after `to`. Give all parts below the lace in a list, such as `on [upper,tongue]`. `bow` adds a knot with two loops, and `eyelets` metal rings in that material.

[coupe.vo3](../examples/coupe.vo3) is a car and [sneaker.vo3](../examples/sneaker.vo3) a shoe made this way. `include "std/wheels"` gives `car_wheel(radius,width,spokes)`.
