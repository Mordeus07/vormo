# People and animals

~~~vormo
person ada height 1.68m female 1 age 30 skin #b57a55 hair #1c1512 iris #6b4a2a shirt #2a5d8f detail low
act hello on ada duration 4 {
 walk speed 1.3
 wave right from .5 to 3
 say "Hello there" from .8
 face smile .8
}
check feet hello within 3mm
~~~

`person` builds a dressed figure with a face, hands, a skeleton of 56 joints and nine expressions. The parts are named after it: `ada_head`, `ada_hand_left`, `ada_shirt` and so on.

| Option | Values |
| --- | --- |
| `height` | Including the shoes, 30 cm to 3 m |
| `female`, `weight`, `muscle` | 0 to 1 |
| `age` | 2 to 95. Children get a larger head and a narrow, straight body, older people deeper folds. |
| `head`, `eyes` | Size, 1 is lifelike. `head 1.6 eyes 1.3` gives a cartoon character. |
| `jaw`, `nose`, `lips`, `cheeks` | 0 to 1, usually .5 |
| `skin`, `hair`, `iris`, `lipstick`, `shirt`, `trousers`, `shoes` | Colors. `beard 0..1` darkens the chin, and from .3 on grows hair on it. `nails` paints the nails. |
| `sleeves`, `legs` | Length of the clothes: `sleeves .45` ends above the elbow, `legs .4` gives shorts |
| `haircut`, `length`, `curl`, `skirt`, `skirt_color` | See [hair, fur and cloth](Soft.md) |
| `top` | `shirt` with a collar and buttons (the usual one), `tshirt`, `sweater` or `rollneck`. The last two are knitted. All take the color of `shirt` |
| `wear` | `jacket`, `coat`, `vest` or `chef` (a cook's jacket with two rows of buttons), with an optional color: `wear jacket #2a3142` |
| `tie`, `apron` | A color. The tie comes with a shirt collar, the apron goes over everything: `apron #2b2d31` |
| `hat`, `hat_color`, `trim` | `captain`, `cap`, `beanie`, `brim`, `chef` or `hard` (a site helmet). It fits the head by itself. `trim` colors the cord, the visor or the ribbon |
| `glasses`, `glasses_color` | `round`, `square` or `sun` |
| `gloves` | Color of gloves |
| `pose` | `stand`, `sit`, `kneel`, `walk`, `run`, `wave`, `cheer`, `point`, `hips` (hands on the hips), `hold` (both arms forward) or `ride` |
| `barefoot`, `detail low` or `standard` or `high` | |
| `at (x,y,z)`, `facing 30` | Where the figure stands and which way it looks. Without them it stands at the origin and looks to +Z. |

A `pose` is for a still picture. The lowest point always stands on the ground, so a sitting person needs a seat about .27 of its height above the feet. A person that plays an `act` starts standing and takes no pose. The same person in several poses is built only once.

~~~vormo
person guest height 1.75m pose sit glasses round detail low
box stool (40cm,46cm,36cm) at (0,23cm,-6cm)
allow overlap [stool,guest_trousers]
~~~

`animal rex crocodile length 3.5m` builds a reptile, a frog or a dinosaur: `crocodile`, `lizard`, `snake`, `turtle`, `frog`, `trex`, `longneck`, `triceratops`, `stegosaurus`. The length runs from the nose to the tip of the tail, and from the nose to the rump of a frog. Scales, claws, teeth, horns, plates and the shell come by themselves, and `color`, `under`, `mark` and `eye` change their colors:

~~~vormo
setting desert
animal rex triceratops length 8m color #7b6a4c mark #4a3b29 detail low
~~~

Four-legged ones walk with `act` like every other animal. A snake and a `trex` have joints for clips of your own, such as `rex.neck` and `rex.tail2`.

`eye left 1.2cm iris #8aa03a slit lid #5a6b3a at (3cm,20cm,9cm) toward (.5,0,1)` is a living, painted eye for a creature that you shape yourself.

`animal rex dog height 60cm` builds an animal: `dog`, `wolf`, `fox`, `cat`, `lion`, `tiger`, `bear`, `horse`, `zebra`, `cow`, `deer`, `sheep`, `goat`, `pig`, `camel`, `giraffe`, `elephant` or `rhino`. The height is that of the shoulder, and each has a usual one. Colors: `color`, `under`, `spots`, `stripes`, `mask`, `sock`, `mane`, `patches` and `eye`, each with a color or `none`.

~~~vormo
animal leo lion height 1.1m detail low
mat hair #5a3519 rough .9
fur mane on leo_ruff length 9cm count 8000 comb (0,-1,-.5) hair
~~~

Animals wear the coat of their kind by themselves, with whiskers and a face of their own. `fur 5cm` makes it longer and `fur none` leaves the skin bare. A `fur` line on `leo_body`, `leo_ruff` or `leo_mane` takes the place of the usual one. With `detail low` they stay bare and light, for herds and the far distance.

~~~vormo
bird polly parrot length 80cm detail low at (0,1.2m,0)
bird freedom eagle length 85cm spread 1 detail low at (2m,2m,0) turn (0,30,0)
fish nemo clownfish length 10cm bend .4 detail low at (4m,1m,0)
~~~

`bird NAME KIND` makes a `sparrow`, `parrot`, `eagle`, `owl`, `duck`, `chicken`, `penguin` or `flamingo` with single feathers. `length` runs from the beak to the end of the tail. `spread` opens the wings from 0 to 1 and levels the body for flight. The feet stand at the height of the origin, and a long tail may hang below it from a branch. `back`, `belly`, `head`, `cheek`, `wing`, `tail`, `beak`, `legs` and `eye` take a color. `fish NAME KIND` makes a `trout`, `goldfish`, `shark`, `clownfish`, `tuna` or `angelfish` that swims toward +Z. `bend` curves its body, and `body`, `belly`, `fin` and `eye` take a color. Birds and fish are groups of parts without a skeleton.

### Lifelike people

`detail standard`, which is the default, adds what a close picture needs:

- Skin with pores, uneven color, moles, folds and moist lips, as color, relief and gloss pictures of 1024 pixels. `detail high` uses 2048.
- Wrinkles on the forehead, around the eyes, beside the mouth and on the neck. They follow `age` and start at about 35.
- Eyebrows, lashes and beard from single hairs that move with the face, a pink inner corner of the eye, and nails.
- Folds in the shirt and the trousers.

`detail low` leaves all of this out. Choose it for games, crowds and small figures. It also compiles in a third of the time.

~~~powershell
vormo render family.vo3 --photo --clip=chat --time=1.7
~~~

`render --photo` lets light travel below the skin. A camera such as `camera from (12cm,1.62m,1.62m) to (12cm,1.52m,0) lens 70 aperture 5.6 focus nina_head` makes a portrait. See [family.vo3](../examples/family.vo3).

These people look like good characters from an animated film or a game. At a close look they are not photographs of real people. Children below about seven still look older than they are.

## Acting

`act` makes one clip from several actions at once. Times are in seconds.

| Action | |
| --- | --- |
| `walk speed 1.3`, `run speed 3.4` | Travels in the direction the figure faces. `inplace` keeps the figure on the spot, for games. |
| `walk`, `trot`, `gallop` | The same for animals |
| `jump at .2 height 40cm` | The flight follows gravity |
| `wave right from 1 to 3`, `nod at 2` | |
| `reach left at (30cm,1.2m,45cm) from 1 to 2` | The hand goes to a point. An error tells when it is too far. |
| `look at (x,y,z)` | Head and eyes |
| `say "Hello" from .5 pace 1` | Mouth shapes from the letters, Latin or Cyrillic |
| `face smile .8 from 0 to 2` | smile, frown, pucker, wide, press, brow_up, brow_down, blink_left, blink_right |

The figure also breathes, blinks, glances around and, while it stands, shifts its weight. `idle` alone gives a clip of someone standing. `stare` keeps the eyes still and open.

The feet are planned first and the legs follow by inverse kinematics. `check feet CLIP within 3mm` measures, from the finished pose, how far a standing foot slides, also between keys.

## Your own rigs

~~~vormo
blob arm blend 2cm {
 limb (0,0,0) (0,100cm,0) radius 6cm to 2cm
}
region end at (0,100cm,0) radius (5cm,8cm,5cm)
rig r {
 joint base at (0,0,0) ball limit 80
 joint middle parent base at (0,35cm,0) ball limit 80
 joint top parent middle at (0,70cm,0) ball limit 80
 dial swell
 chain grip from base to top tip (0,100cm,0) within 2mm
}
skin arm to r {
 auto blend 8cm
}
correct fat on arm drive swell from 0 to 1 {
 inflate end by 2cm
}
clip follow on r duration 2 {
 target grip at 0 point (5cm,98cm,0)
 target grip at 2 point (50cm,50cm,30cm) ease inOut
 key swell at 0 value 0
 key swell at 2 value 1
}
check reach follow grip at 1.3 within 5mm
~~~

- `ball` turns freely up to its limit: `key hip at 1 turn (20,0,10)`.
- `free` also moves: `key base at 1 offset (1m,0,0)`.
- `dial` moves nothing. It drives a `correct` shape, for expressions and other blends.
- `chain` reaches a point with any number of joints, balls and hinges mixed. `ik` stays the exact solution for two hinges.

Clearance proofs need joints with one axis.
