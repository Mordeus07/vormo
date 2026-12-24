# Libraries

A library holds finished things in true sizes, one line each. They fill rooms, tables and streets around your subject, or become parts of your own model.

~~~vormo
include "std/food"
include "std/tableware"
include "std/appliances"
setting kitchen
use dish = plate(26cm) at (0,0,8cm)
use lunch = burger() at (0,12mm,8cm)
use tea = kettle() at (-30cm,0,-12cm)
use bread = toaster() turn (0,20,0) at (31cm,0,-14cm)
allow floating [*]
~~~

`use NAME = THING(...)` builds one, with `turn`, `mirror` and any placement. Everything stands on the ground at the origin and looks toward +Z. Its parts are called `NAME_part`, so a `check`, a joint or a `liquid` can use them.

To change a color, declare the material of the library again in your own file: `mat std_body lacquer #1f5f3a rough .12 coat 1` paints the car of `std/vehicles` green.

| Library | Things |
| --- | --- |
| `std/furniture` | `chair()`, `stool(tall)`, `table(width,depth,tall)`, `desk(width)`, `armchair()`, `sofa(width)`, `bed(width)`, `nightstand()`, `shelf(width,tall,rows)`, `cabinet(width,tall)`, `floor_lamp(tall)`, `table_lamp(tall)` |
| `std/decor` | `vase(tall)`, `book(width,depth,thick)`, `books(count)`, `picture(width,tall)`, `clock(wide,hours,minutes)`, `plant(tall)`, `candle(tall)`, `rug(width,depth)` |
| `std/tableware` | `cup(tall)`, `saucer(wide)`, `plate(wide)`, `bowl(wide)`, `tumbler(tall)`, `wine_glass(tall)`, `bottle(tall)`, `fork()`, `knife()`, `spoon()`, `pot(wide)` |
| `std/food` | `apple()`, `pear()`, `orange()`, `lemon()`, `bananas(count)`, `loaf()`, `burger()`, `pizza(wide)`, `cake()`, `donut()`, `egg()`, `cheese()`, `ice_cream()` |
| `std/appliances` | `fridge(tall)`, `stove()`, `washing_machine()`, `microwave()`, `kettle()`, `toaster()`, `iron()` |
| `std/electronics` | `laptop(angle)`, `phone()`, `monitor(width)`, `tv(width)`, `keyboard(width)`, `mouse()`, `speaker(tall)` |
| `std/bathroom` | `toilet()`, `tap()`, `washbasin(width)`, `bathtub()`, `shower()`, `mirror(wide)`, `towel_rail()` |
| `std/instruments` | `guitar()`, `drum(wide,tall)`, `cymbal(wide,tall)`, `drum_kit()`, `piano()`, `trumpet()` |
| `std/sport` | `football()`, `basketball()`, `tennis_ball()`, `dumbbell(kilos)`, `barbell()`, `skateboard()`, `hoop()` |
| `std/tools` | `hammer()`, `screwdriver()`, `wrench(size)`, `pliers()`, `saw()`, `tape_measure(out)`, `drill()`, `toolbox(width)`, `ladder(tall)` |
| `std/fasteners` | `hex_bolt(d,length)`, `hex_nut(d)`, `washer(d)`, `cap_screw(d,length)` |
| `std/vehicles` | `car_seat()`, `steering()`, `sedan()`, `van()`, `rowboat()`, `plane()` |
| `std/wheels` | `wheel(radius,width,spokes)`, `car_wheel(radius,width,spokes)`, `gear(size,width,teeth,bore)` |
| `std/building` | `window(width,tall)`, `door(width,tall)`, `stairs(width,rise,steps)`, `column(radius,tall)`, `fence(width,tall)`, `radiator(width)` |
| `std/street` | `bench(width)`, `litter_bin()`, `hydrant()`, `traffic_light()`, `stop_sign()`, `street_lamp()`, `mailbox()`, `traffic_cone()`, `planter(width)`, `bus_stop()` |
| `std/city` | `house(width,depth,floors)`, `tower(width,depth,floors)`, `lamp(tall)`, `car()` |
| `std/nature` | `pine(tall)`, `tree(tall)`, `bush(size)`, `grass(tall)`, `rock(size)` |

## Files of other programs

`import chair "chair.glb" height 90cm turn (0,30,0) at (1m,0,0)` brings a GLB, STL or OBJ file into the model. It becomes a group with one part for each material: `chair_wood`, `chair_seat`. Colors, pictures, bumps, glow and glass of a GLB come along.

- `height`, `width` or `depth` sets the true size, and `scale .01` turns centimetres into metres. STL files count as millimetres with Z up.
- `upright` turns a GLB or OBJ that lies on its back, and `centered` puts it on the ground at the origin.
- `mat steel` paints all of it. Checks, joints, `scatter` and photos treat it like any other group. Cuts need a closed mesh.

Animations and skins of the file stay behind: the model comes in its resting pose. Compressed files (Draco, Meshopt) have to be exported without compression.

`vormo spec library` prints the same list. A library of your own is a file with `def` blocks, and `include "parts/legs.vo3"` loads it.
