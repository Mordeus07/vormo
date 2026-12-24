# Landscapes and cities

## Ground

~~~vormo
terrain land (400m,300m) cells 200 base 5m {
 ridges height 60m size 220m seed 4
 noise height 5m size 50m seed 2
 hill (80m,-60m) radius 40m height 12m
 flat (0,0) size (60m,40m) level 14m blend 20m
 river [(-200m,90m),(-60m,70m),(40m,95m),(200m,80m)] width 10m depth 3m
 path [(-200m,-20m),(0,0),(200m,-30m)] width 9m blend 8m
 erode drops 40000
 cover #5f7a3c
 cover #7d766a slope 34
 cover #eef2f6 above 50m blend 5m
}
~~~

Rows change the ground from top to bottom, so level a building site after the mountains and not before. The size is the width (X) and depth (Z) around the origin.

| Row | Effect |
| --- | --- |
| `noise`, `ridges` | Rolling hills, or mountains with sharp crests. `size` is the width of the largest hill. Another `seed` gives another landscape. |
| `hill (x,z)`, `ridge [(x,z),...]` | One hill, or a long one along a line |
| `flat (x,z) size (w,d)` | Level ground with a soft edge. Without `level` it keeps the height of its middle. |
| `river [...]` | A bed that never runs uphill |
| `path [...]` | Ground for a road: level from side to side |
| `erode drops n` | Rain that carves valleys and fills hollows. About one drop per cell. |
| `cover #color` | Paint: `slope 30` for steep places, `above`, `below`, or `along [...] width 6m` |

`height(land,x,z)` is the level of the ground at a place and `slope(land,x,z)` its steepness. Both work in every expression. `base` adds solid ground below, for a model that stands on a table.

## Roads and water

~~~text
road main [(-200m,-20m),(0,0),(200m,-30m)] width 7m on land mat asphalt
road line [(-200m,-20m),(0,0),(200m,-30m)] width 15cm lift 5cm dash (3m,5m) on land mat white
road water [(-200m,90m),(-60m,70m),(40m,95m),(200m,80m)] width 12m lift 1.5m level on land mat stream
~~~

A road follows the ground at the height `lift`. `level` keeps it flat from side to side, as water is. `straight` keeps corners and `closed` joins the ends.

## Copies

A house that stands 500 times is stored once. Build it at the origin and say where the copies go. The original itself is not drawn.

~~~vormo
include "std/city"
include "std/nature"
terrain land (200m,200m) cells 80 {
 noise height 4m size 60m
}
use cottage = house(9m,8m,1)
use fir = pine(9m)
use oak = tree(7m)
place homes of cottage {
 repeat i in 8 {
  let x = i*16m-56m
  copy at (x,height(land,x,0),0) turn 180 scale (1,.9+.3*random(i),1)
 }
}
scatter forest of [fir,oak] on land count 900 seed 2 spacing 2.5m scale (.6,1.3) slope 32 avoid homes by 3m sink 10cm
assert forest.count > 500
~~~

`place` takes `copy` rows, with `repeat`, `if` and `let` around them. With several sources, `from villa` picks one. `scatter` finds the places itself: `spacing` between copies, `above` and `below` a height, `inside (x,z) (x,z)`, `avoid` roads, parts and earlier copies, `lean 1` to follow the ground. `random(i)` and `random(i,j)` give a number from 0 to 1 that is always the same for the same values.

A model can have 3,000,000 copies. The built-in libraries `std/nature` (pine, tree, bush, grass, rock) and `std/city` (house, tower, lamp, car) are light enough for that. Declare a material such as `mat std_leaves #a0522d` in your own file to change their colors.

Checks work on single parts. Check the source before it is copied.

## Pictures and files

~~~text
sky (-50,30) haze 3 air 1500m
ground none
camera from (-120m,46m,150m) to (30m,12m,-20m) lens 35
~~~

`camera from ... to ...` stands inside the scene. `air` is the distance at which mist hides most of the view. `ground none` removes the studio floor. The mist and the missing floor need `render --photo`. The fast preview shows the same part of the scene without perspective.

The GLB uses the extension EXT_mesh_gpu_instancing for copies. three.js, Babylon.js and Godot read it. A program without it shows each source once. `vormo build --lod` also writes `name.lod1.glb` and `name.lod2.glb` with fewer triangles for distant views.
