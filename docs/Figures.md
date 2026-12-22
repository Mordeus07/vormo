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
| `skin`, `hair`, `iris`, `lipstick`, `shirt`, `trousers`, `shoes` | Colors. `beard 0..1` darkens the chin. |
| `sleeves`, `legs` | Length of the clothes: `sleeves .45` ends above the elbow, `legs .4` gives shorts |
| `haircut`, `length`, `curl`, `skirt`, `skirt_color` | See [hair, fur and cloth](Soft.md) |
| `barefoot`, `detail low` or `standard` or `high` | |
| `at (x,y,z)`, `facing 30` | Where the figure stands and which way it looks. Without them it stands at the origin and looks to +Z. |

`animal rex dog height 60cm` builds a dog, wolf, fox, cat, horse, cow or deer. The height is that of the shoulder. Colors: `color`, `under`, `spots`, `stripes`, `mask`, `sock`, `mane` and `eye`, each with a color or `none`.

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

The figure also breathes and blinks. `stare` stops the blinking.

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
