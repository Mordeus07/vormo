# Corrective shapes for bent skin

Linear skinning blends the positions of two joints. The blend cuts across the arc between them, so a bent elbow loses volume and its outer point flattens. A `correct` block reshapes the skin as the joint turns. The straight pose stays exactly as modelled.

The reference model is [elbow.n3](elbow.n3). It is the arm from [limb.n3](limb.n3) with one corrective.

| Arm at 100 degrees | Volume compared with rest | Most compressed triangle |
| --- | ---: | ---: |
| limb.n3, skinning only | 96.4% | 17% of its rest area |
| elbow.n3, corrected | 100.8% | 29% |

The extra 0.8% is the flexed biceps and the sharper elbow added in the source.

## Write a corrective

Declare the skin first, then the regions and the corrective.

~~~text
region elbowTip at (31mm,190mm,1mm) radius (20mm,24mm,24mm)
region biceps at (-34mm,122mm,2mm) radius (30mm,34mm,30mm)
correct elbowBend on arm drive elbow from 0 to 100 ease in {
 preserve volume
 move elbowTip by (3mm,3mm,0)
 inflate biceps by 3mm
}
~~~

The driver is a joint or slide of the skin's rig. The shape has no effect at the `from` value and full effect at the `to` value. It holds at full effect beyond `to`. Start at zero or beyond it, so the rest pose never changes. Use `to` below `from` with negative values for a joint that bends the other way.

Edits apply in order to the surface as it looks with the driver at its `to` value and every other joint at rest.

| Edit | Effect |
| --- | --- |
| `preserve volume [strength 0..1]` | Moves blended vertices back onto the arc around the driver joint. Needs a rotating driver. |
| `move region by (x,y,z)` | Moves the bent surface along world axes. |
| `inflate region by distance` | Moves it along the normals of the bent surface. |
| `smooth region strength s [steps n]` | Relaxes it toward neighboring vertices. |

Place regions on the straight shape. A region selects the same vertices no matter how far the joint turns. Region edits need an editable cage, such as a `cage`, `sculpt` or `retopo` result. `preserve volume` works on any skinned part.

Start with `preserve volume` alone and render the bent pose. The volume loss grows roughly with the square of the angle, so `ease in` usually suits it best. Add region edits for muscles or a sharper joint. Smoothing can shrink triangles in a crease, so check the area after using it.

A part can have up to eight correctives. Their changes add together, including when they share a driver. One corrective cannot span an angle close to 180 degrees, because the blended joint matrix collapses there. The compiler reports this and asks for a smaller range.

## Check a bent pose

~~~text
check volume arm in flex at 1.1 min .99
check area arm in flex at 1.1 min .25
check intersections arm in flex at 1.1
~~~

- **volume** compares the enclosed volume with the rest shape. It needs a closed part.
- **area** finds the triangle that shrank most. A low ratio points to a pinched crease. The diagnostic gives its position.
- **intersections** tests whether the skin passes through itself.

Each check covers one moment. Test the extremes and a pose in between. `check clearance` includes corrective shapes and covers the whole clip against other parts.

## Export

Each corrective becomes a glTF morph target with positions and normals. Every clip that moves the driver also animates the weights. Players that support skinning and morph targets show the correction without N3. The baked weights are sampled to stay within .02 mm of the authored response. If another application drives the joints itself, it must also set the morph weights.

## Verify

~~~powershell
node test-corrective.cjs
node verify-corrective.cjs
~~~

The first script includes a bar whose corrected shape has a closed form. The second plays both arm sizes in Three.js, measures volume with Manifold and compares the rest shape with the uncorrected arm. See [corrective-results.json](corrective-results.json).
