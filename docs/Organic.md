# Organic shapes and characters

`blob` describes a body as a few balls and limbs. They melt into one closed skin. The complete example is [fox.sdra](../examples/fox.sdra).

~~~solidra
mat fur #d49a5b rough .8
blob dog blend 4cm mat fur {
 limb (0,42cm,18cm) (0,40cm,-18cm) radius 10cm to 9cm
 ball (0,62cm,32cm) radius (8cm,8cm,9cm)
 limb (0,46cm,18cm) (0,58cm,28cm) radius 6cm
 limb (7cm,38cm,18cm) (7cm,4cm,19cm) radius 5cm to 3cm mirror x
 limb (7cm,38cm,-18cm) (7cm,4cm,-19cm) radius 5cm to 3cm mirror x
 carve ball (0,57cm,42cm) radius 1.5cm
}
check watertight dog
~~~

- `limb` joins two balls. Give two radii for a taper.
- `ball` takes one radius or three for an ellipsoid.
- `carve` before either one removes material. The first row must add material.
- `mirror x`, `mirror y` or `mirror z` at the end of a row adds its reflection.
- `blend` sets how far neighboring pieces flow into each other. Set it for the blob, and again on rows that need a tighter joint, such as ears.
- `detail` is the size of a triangle. The default suits the size of the blob. Half the detail costs four times the triangles.

A blob is an editable cage, so `sculpt`, `subdivide` and `retopo` work on it. See [Sculpting.md](Sculpting.md).

## Give it a skeleton

~~~solidra
rig bones {
 joint spine at (0,41cm,0) axis (0,1,0) limits (-30,30) tip (0,41cm,15cm)
 joint neck parent spine at (0,46cm,18cm) axis (1,0,0) limits (-40,40) tip (0,62cm,32cm)
}
skin dog to bones {
 auto blend 5cm
}
~~~

`auto` binds each part of the skin to its nearest bone. A bone runs from a joint to its child joints. `tip` marks where a last bone ends. `blend` is the width of the bend. Limbs that lie close together do not pull on each other unless their joints are connected.

Joints in a `repeat` get the suffix of the copy, so four legs need one block. Attach eyes and other rigid details with `attach [nose,eye_*] to bones.neck`.

Joints that bend far can lose volume. See [Correctives.md](Correctives.md).
