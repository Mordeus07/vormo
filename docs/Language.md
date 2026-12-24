# The language

A model is a text of one statement per line. Every statement can use the names above it, and a block in braces groups the lines that belong together. `vormo spec` prints the whole reference. This page shows how values work.

## Values and units

~~~vormo
param width = 60cm        // can be set from outside: vormo check shelf.vo3 width=90cm
param paint = #a3141a     // so can a color
let half = width/2
let count = floor(width/10cm)
let point = (half,2cm,0)
let sizes = [2cm,3cm,5cm]
let colors = [#a3141a,#14304f,#d8a427]
mat board paint
box shelf (width,2cm,20cm) board at (0,-1cm,0)
box corner (1cm,sizes[0],point.y) board at (half,1cm,0)
~~~

Lengths, angles, areas and plain numbers do not mix: `width/10cm` is a count, `width+45deg` an error. A bare number is metres where a length is expected, and degrees where an angle is expected.

## Loops

~~~vormo
let heights = [6cm,9cm,4cm,12cm]
let colors = [#a3141a,#14304f,#d8a427]
repeat i, h in heights {
 mat paint matte colors[i%colors.count]
 box bar (3cm,h,3cm) paint at (i*4cm,h/2,0)
}
repeat i in 1 to 9 step 2 {
 box post (1cm,4cm,1cm) at (i*2cm-2cm,2cm,-6cm)
}
allow floating [*]
~~~

`repeat i in 4` counts 0, 1, 2, 3. A range goes from the first to the last value, also with units: `repeat x in 0cm to 50cm step 10cm`. A list gives its items, and with two names the number of each item too. The copies are called `bar_0`, `bar_1`, and `post_1`, `post_3` for a range of whole numbers.

A list of points is made the same way, with `for`:

~~~vormo
let ring = [(3cm*cos(i*10),3cm*sin(i*10)) for i in 36]
extrude plate (1cm) ring
let path = [(0,0,0),(0,10cm,0),(4cm,16cm,0)]
tube handle (6mm) path cap
tube branch (4mm) [path[1],(-5cm,14cm,0)] cap
~~~

## Functions

~~~vormo
fn wave(x) = 1cm*sin(x*20)
fn spiral(i) = ((2cm+i*1mm)*cos(i*30),i*3mm,(2cm+i*1mm)*sin(i*30))
extrude ribbon (4cm) [[(i*5mm,wave(i)) for i in 40],[(195mm-i*5mm,wave(39-i)-2mm) for i in 40]]
tube coil (3mm) [spiral(i) for i in 60] cap at (10cm,9cm,10cm)
allow floating [*]
~~~

`fn` gives a formula a name. It returns a number or a point, sees the names above it, and may call itself behind a condition: `fn fact(n) = n <= 1 ? 1 : n*fact(n-1)`.

| Function | Gives |
| --- | --- |
| `sin cos tan asin acos atan atan2(y,x)` | Trigonometry in degrees |
| `min max` | The smallest or largest of any number of values |
| `floor ceil round` | A whole number, or a multiple: `round(width,5mm)` |
| `clamp(x,low,high)` | x, kept between two values |
| `mix(a,b,t)` | From a to b as t goes from 0 to 1 |
| `smooth(from,to,x)` | How far x is on the way, 0 to 1, with a soft start and end |
| `random(i)`, `random(i,j)` | A number from 0 to 1 that never changes for the same i |
| `noise(x)`, `noise(x,y)`, `noise(x,y,z)` | Smooth hills between 0 and 1 |
| `abs sign mod sqrt pow exp log hypot` | As usual. `mod(-1,5)` is 4 |

## Blocks

`def leg(h) { ... }` is a block with values of its own, and `use a = leg(70cm) at (30cm,0,0)` builds it. Its parts are called `a_...`. `group arm { ... }` makes one in place. `include "parts/legs.vo3"` brings the blocks of another file, and [libraries](Library.md) more than a hundred finished things.
