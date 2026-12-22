# Hair, fur and cloth

## Hair and dresses

~~~vormo
person eva height 1.7m female 1 weight .35 haircut long hair #2a1710 shirt #8a2f4a skirt .62 sleeves .3 detail low
act stroll on eva duration 1.6 {
 walk speed 1.4
}
check clothes stroll within 1cm
~~~

`haircut` is `bald`, `buzz`, `short`, `quiff`, `bob`, `long`, `ponytail`, `curly` or `afro`. `length .7` cuts it shorter and `curl .5` adds waves. Every hair grows from the scalp, follows the head and hangs down, so it also fits a head of another shape. `detail low` uses 2,600 wide strands for games, `standard` 9,500 and `high` 14,000 thinner ones.

`skirt .62` sews a skirt that reaches just below the knee. 1 reaches the ankle. `skirt_color` gives it a color of its own, otherwise it takes that of the shirt.

Skirts and long hair swing in every clip. Vormo follows the cloth through the motion and stores the result as joints, so the GLB plays it in any program. `check clothes CLIP within 1cm` measures the posed skirt and hair against the posed body in every frame and reports the deepest point. Stand the person at the origin for this check.

A run is harder than a walk: between the raised legs a skirt can reach a few centimeters into the thigh. The check reports it. A shorter or wider skirt helps.

## Fur and grass

~~~vormo
animal rex fox height 38cm detail low
fur coat on rex_body length 2.4cm count 12000
mat grass #5f8f3a metal 0 rough .9
box turf (30cm,3cm,30cm) grass at (-60cm,1.5cm,0)
fur lawn on turf length 5cm count 4000 lean .15 mat grass
~~~

`fur NAME on PART length L` covers any part with hairs that take the color of the surface below them. On an animal they follow the skeleton, stay short on the face and legs and grow long on the tail.

| Option | Meaning |
| --- | --- |
| `count` | Number of hairs, up to 150,000 |
| `comb (x,y,z)` | Direction in which the hairs lie. Animals are combed toward the tail. |
| `lean 0..1` | 0 stands up, 1 lies flat |
| `curl`, `vary` | 0 to 1: waves, and differences in length |
| `width`, `seed`, `mat` | Thickness of a hair, another random order, its own material |

## Cloth

~~~vormo
mat linen checker #e9e4d8 #a83a3a tile 14cm metal 0 rough .95 wrap
mat silk #2f5f8f metal 0 rough .6
cylinder top (38cm,3cm) at (0,70.5cm,0)
cylinder leg (4cm,69cm) at (0,34.5cm,0)
cloth cover (1.2m,1.2m) at (0,78cm,0) over [top,leg] mat linen cells 48
cylinder pole (1.6cm,2.3m) at (1.5m,1.15m,0)
cloth flag (80cm,52cm) at (1.916m,1.98m,0) turn (90,0,0) pin left wind (6,0,1) mat silk clip wave duration 2 cells 30
check clear cover top
check watertight flag
~~~

`cloth NAME (width,depth)` starts as a flat sheet at `at` and `turn`, then falls for `seconds 3.2`. It lands on the closed solids named after `over`, and on the ground with `floor`. `pin back|front|left|right|corners` holds an edge. `wind (x,y,z)` is a speed in m/s. With `clip NAME duration 2` the moving cloth becomes a clip that repeats without a jump.

`cells` counts the squares along the longer side: 56 by default, 100 for fine folds. `stiff 0..1` ranges from silk to felt, `friction 0..1` from slippery to rough, and `thickness 1.5mm` closes the sheet, so it can be printed or measured. The report shows `averageStretch`, and `restSpeed` tells whether the cloth had come to rest.
