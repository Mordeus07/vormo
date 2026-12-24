# Liquids, smoke and fire

## Liquid that stands in a vessel

~~~vormo
mat glass glass #eef6f4
mat tea water #b5541a depth 5cm
cylinder outer (4cm,11cm) glass at (0,5.5cm,0)
cylinder inner (3.7cm,11cm) at (0,6.2cm,0)
subtract cup outer [inner]
liquid drink in cup volume 200ml mat tea
check watertight drink
~~~

Vormo cuts the free space inside the vessel out of the model and finds the height at which it holds exactly the given volume. The vessel may have any shape and may be tilted, for example inside a turned group. Give `volume 200ml`, `level 5cm` above its deepest point, or `full .8` of what it holds. Volumes use `ml`, `cl` and `l`.

The report contains `volumeMl`, `capacityMl`, `levelM`, `depthM` and `belowRimM`. An error tells how much fits when the vessel is too small, and that nothing holds when it has a hole.

The liquid reaches 0.1 mm into the walls, so that a photo shows no film of air between them.

## Liquid that moves

~~~vormo
mat glass glass #eef6f4
mat tea water #b5541a depth 5cm
cylinder outer (4cm,11cm) glass at (0,5.5cm,0)
cylinder inner (3.7cm,11cm) at (0,6.2cm,0)
subtract cup outer [inner]
liquid stream pour 150ml at (1cm,24cm,0) radius 6mm seconds 1.2 over cup points 2500 clip serve duration 1.5 mat tea
~~~

| Source | |
| --- | --- |
| `pour 150ml at (x,y,z) radius 6mm seconds 1.2` | Runs out of a round opening. `speed (0,-1,0)` gives the direction, or without `seconds` also the speed in m/s. |
| `box (w,h,d) at (x,y,z)` | A block of liquid that starts to fall, as behind a breaking dam |
| `ball 2cm at (x,y,z) speed (0,-2,0)` | A drop |
| `fill 500ml` | Liquid that already stands in the vessel, for a drop to fall into |

`over` names the closed solids that hold or stop the liquid, and `floor` adds the ground. `points` sets the detail: 9,000 by default, 20,000 for finer drops. `thick 0..1` goes from water to honey.

Points carry the liquid and a grid finds the pressure in it, as in the effects of films. The drawn surface always encloses the volume that is there. The report shows the `largestVolumeError` over all frames and `lostMl` for what left the scene.

The clip has 24 frames per second. Every frame is a mesh of its own, such as `stream_12`, and the GLB shows one after the other. A second of 9,000 points takes about 10 seconds to compute and adds roughly 6 MB to the GLB. Viewers rarely show one clear thing behind another, so a colored drink is a solid color in the GLB. The pictures of Vormo show it clear.

## A stream that keeps running

~~~vormo
mat coffee water #2a1206 depth 4mm
mat jet lacquer #6b3a1a rough .1 coat 1
box tray (10cm,1cm,10cm) coffee floor
liquid pouring from (0,12cm,0) onto tray width 2.6mm mat jet
~~~

`from (x,y,z) onto PART` draws coffee from a machine, water from a tap or syrup from a spoon in one line and without a simulation. The stream gets thinner as it falls faster, begins to neck and spreads where it lands. `width` is that at the opening, and `speed (x,y,z)` lets it leave sideways, in m/s. The report gives `flowMlPerSecond` and `landsAt`. A thin stream of dark liquid looks almost black, so give it the lighter color of its foam.

## Steam

~~~vormo
cylinder cup (4cm,8cm) floor
steam vapor on cup
~~~

`steam NAME on PART` lets thin wisps rise from the top of a part, such as the liquid in a cup, and vanish on the way. The size follows the part. `density`, `height`, `width`, `wind` and `swirl` work as for `smoke`.

## Smoke, fire and clouds

~~~vormo
mat brick #6d6a66
box hearth (30cm,4cm,30cm) brick at (0,2cm,0)
smoke fire at (0,5cm,0) radius 6cm height 80cm fire 1 over hearth cells 28 seconds 2 clip burn duration .5
cloud puff (3m,1.4m,2m) at (0,3m,0)
~~~

`smoke` follows warm air that rises, swirls and flows around the solids after `over`. `at` also takes a list of places.

| Option | Meaning |
| --- | --- |
| `radius`, `height`, `width` | Size of the source and of the space that is computed |
| `fire 0..1` | Flames, which also light their surroundings in `render --photo` |
| `density 1`, `color #b9bcc2` | How thick and which color |
| `wind (x,y,z)`, `rise 1`, `swirl .5` | Air in m/s, speed of rising, amount of eddies |
| `cells 40` | Detail across the width. Without it a tall or windy box gets larger cells, so that it stays quick. 64 is fine, and slow. |
| `seconds 4` | How long it has been burning when the picture or the clip begins |
| `clip NAME duration 2` | 12 frames per second |

`cloud NAME (width,height,depth)` takes `density`, `seed`, `cells` and `color`.

Both renderers draw the real volume. In `render --photo` light scatters inside it, and it casts soft shadows.

A GLB cannot contain a volume. It gets a light stand-in of a few transparent skins. Film programs and Blender read the full volume from VDB files, one for each frame, with the grids `density` (per metre) and `temperature`:

~~~powershell
vormo export campfire.vo3 --to=vdb --out=smoke
~~~
