# Rigging, inverse kinematics and animation curves

Open **Playback.html** to play or scrub six exported GLBs in a WebGL 2 browser. The page embeds the files and works offline. The editable examples are [reach.n3](reach.n3), [drawer.n3](drawer.n3), [hinge.n3](hinge.n3) and [limb.n3](limb.n3).

## Build and verify

```powershell
node n3.cjs check reach.n3 --verbose
node n3.cjs build reach.n3 --clip=trackEased --time=1.4
node n3.cjs check drawer.n3 --verbose
node n3.cjs build drawer.n3 --clip=pull --time=1.5
node n3.cjs build drawer.n3 travel=168mm --clip=pull --time=1.5 --out=wide
node n3.cjs check hinge.n3 --verbose
node n3.cjs build hinge.n3 --clip=openClose --time=1.3
node n3.cjs check limb.n3 --verbose
node n3.cjs build limb.n3 --clip=flex --time=1.1
node test-motion.cjs
node verify-motion.cjs
```

The pose options select a frame for the PNG. Each GLB keeps its rest pose, joint hierarchy and complete clips. The scene JSON keeps the rig declarations and weights. The runtime verification reads the exported GLBs and samples them with Three.js GLTFLoader and AnimationMixer. See [motion-results.json](motion-results.json) for measured playback.

## Set up a joint hierarchy

Declare geometry first. Put each pivot at a point in world space in the rest pose. Joint axes are rest-space directions that inherit parent rotation. Use the right-hand rule when deciding the sign of a rotation. A `joint` rotates about one axis. A `slide` travels along one axis. Each joint's limits include zero, its rest value. Declare parents before their children.

```text
rig mechanism {
 joint hinge at (0,52mm,-55mm) axis (-1,0,0) limits (0,105)
}
attach lid to mechanism.hinge

clip openClose on mechanism duration 2.6 {
 key hinge at 0 angle 0
 key hinge at 1 angle 95
 key hinge at 1.6 angle 95
 key hinge at 2.6 angle 0
}
check angle openClose hinge at .5 equals 47.5 within .001
```

Attach each part that should follow the joint. The part's authored placement is preserved at rest. A part can have one rigid attachment or one skin binding. A bound part must remain in the exported model, so bind the final Boolean or sculpt result.

## Slide a part

Declare a slide axis, signed travel limits and distance keys. Use metres or a length suffix such as `mm`. Distances are offsets from the authored pivot. A positive value goes along the axis. Child joints and attached parts follow the slide. When a slide has a rotating parent, the slide axis follows the parent's rotation.

~~~text
param travel = 145mm
rig mechanism {
 slide carriage at (0,31mm,58mm) axis (0,0,1) limits (0,travel)
 joint latch parent carriage at (0,46mm,136mm) axis (-1,0,0) limits (0,40)
}
attach tray to mechanism.carriage
attach pullTab to mechanism.latch
clip pull on mechanism duration 2 {
 key carriage at 0 distance 0
 key carriage at 1 distance travel
 key carriage at 2 distance 0
 key latch at 0 angle 0
 key latch at .25 angle 35
 key latch at 2 angle 0
}
check distance pull carriage at .5 equals travel/2 within .01mm
~~~

A clip can mix distances for slides and angles for rotating joints. A distance check measures the authored joint offset at the requested time. Use [check clearance](Clearance.md) for rail gaps and collisions.

## Reach for a moving target

Define a two-joint IK chain inside a rig. Start with a root rotation joint and its immediate rotation child. Give both joints the same axis direction. The root pivot, child pivot, rest tip and target path share a plane perpendicular to that axis. Choose `bend positive` or `bend negative` to select the bend direction. The sign refers to the solved angle between the two links around the joint axis.

~~~text
rig reachRig {
 joint shoulder at (0,75mm,0) axis (0,0,1) limits (-110,165)
 joint elbow parent shoulder at (126mm,75mm,0) axis (0,0,1) limits (0,155)
 ik grip root shoulder mid elbow tip (238mm,75mm,0) bend positive within .10mm marker cursor
}
clip track on reachRig duration 4 {
 target grip at 0 point (177mm,160mm,0)
 target grip at 1.4 point (52mm,263mm,0)
 target grip at 4 point (177mm,160mm,0)
}
check reach track grip at .7 within .12mm
~~~

Use world-space target points and at least two keys beginning at zero. N3 moves the target on straight segments. You can ease the timing along each segment. The target holds its last position until the clip ends. An optional `marker cursor` moves the origin of a previously declared standalone part along this path. Omit it if the export only needs the arm.

Attach the lower link and the tool to the child joint. Use skin weights for geometry that spans the chain. Each IK-driven joint receives its angles from the bake for that clip. The compiler reports out-of-plane and unreachable targets, segments crossing the inner reach limit, out-of-range joint angles, and conflicting manual keys.

The chain tolerance controls how closely the baked motion follows its straight target segments. N3 subdivides intervals where joint interpolation would cause too much drift. `check reach` measures the baked tip position against the requested target at a time. GLB playback uses regular animation channels and keeps the arm and optional marker synchronized.

## Bind a deforming part

```text
rig armRig {
 joint shoulder at (0,27mm,0) axis (0,0,1) limits (-15,30)
 joint elbow parent shoulder at (0,190mm,0) axis (0,0,1) limits (-10,115)
}
skin arm to armRig {
 blend shoulder elbow along y from 143mm to 238mm
 vertex 120 weights [(shoulder,.7),(elbow,.3)]
}
check weights arm
```

The blend uses the vertex's rest world position along X, Y or Z. At and below the start it assigns the first joint. At and above the end it assigns the second. Weights transition smoothly between the two stations. Inspect the final editable mesh with `node n3.cjs topology limb.n3 --part=arm --vertex=120` before overriding a vertex. Vertex IDs for editable cages follow the compiled topology. If you change subdivision or retopologize, review the IDs before reusing overrides.

A weight row can name up to four distinct joints. Weights range from zero to one and must sum to one. With explicit weights only, supply one row for every vertex. The weight check reports mixed vertices, used joints and the largest normalization error.

A skin that bends far loses volume at the joint. See [Correctives.md](Correctives.md) to restore it.

## Animate and inspect

A clip belongs to one rig and may key several of its joints. Each keyed joint starts at time zero, increases in time and holds its last angle through the clip end. Unkeyed joints stay at rest. Angles and distances interpolate linearly by default. GLB export uses quaternion rotation channels and vector translation channels. Use extra keys to shape timing or hold a pose. Current clips support forward-kinematic rotation, sliding motion and linear blend skinning.

## Ease a segment

Append `ease` and a curve name to an ending key. The curve controls the interval from the preceding key to that key. The first key has no incoming interval. A non-linear ease on the first key produces a diagnostic.

| Curve | Progress when the interval is one quarter complete | Timing |
| --- | ---: | --- |
| `linear` | 25% | Constant speed on the segment. |
| `in` | 6.25% | Starts slow and accelerates. |
| `out` | 43.75% | Starts fast and decelerates. |
| `inOut` | 15.625% | Starts slow, speeds up, then slows to a stop. |

Use this syntax on angle, sliding distance and IK target keys.

~~~text
key hinge at 1 angle 95 ease inOut
key carriage at 1.3 distance travel ease out
target grip at .75 point (140mm,233mm,0) ease inOut
~~~

An eased IK segment keeps its straight spatial path. N3 subdivides the clip where the exported interpolation would drift too far from the authored target, taking timing and joint rotation into account. The marker travels on the same sampled schedule. For directly keyed joints, the baked sampling targets .02 degrees of angular error or .02 mm of displacement error before GLB quantization. In the offline viewer, switch the inspection arm between **Linear** and **Eased** to compare the same path at the same playhead time.

Call `n3_spec` for the reference and `n3_check` with `verbose: true` for check results. Call `n3_render` with a clip ID and time in seconds to review the rest pose, articulation midpoints and extremes. Use the exported GLB for playback tests. The source angle check samples the authored keys and the source weight check measures normalization. Use [check clearance](Clearance.md) to find collisions during a clip. Review rendered poses for deformation quality.

