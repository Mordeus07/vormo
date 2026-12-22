# Clearance and collision checks across a clip

A pose can look right at every key while two parts pass through each other in between. `check clearance` measures the smallest distance between the surfaces of moving parts for a whole clip. It fails compilation if the gap drops below the distance you require.

The reference model is [popup.n3](popup.n3). A lid and a rising scanner share one opening, so their timing decides whether they meet.

## Write a check

~~~text
check clearance deploy [cap,turret,battery_*] [lid,lidInset] min 3mm
check clearance deploy [eye] [battery_*,front] min 2mm from 1.7 to 3.3
~~~

Name the clip, then two lists of parts, then the required distance. Every part in the first list is compared with every part in the second. `battery_*` expands generated IDs. Add `from` and `to` in seconds to check part of the clip.

- The check can come before or after the `attach` and `skin` lines. It uses the finished rig.
- The minimum must be positive. Use a small value such as `min .2mm` to test for collisions only.
- Leave out pairs that are meant to touch, such as a turret and the platform that carries it.
- At least one listed pair must move relative to the other during the clip. Use `check clear` for fixed parts.
- Attached parts, skinned parts with their corrective shapes, and IK markers are supported. Joints from another rig stay at rest.

## Read a failure

Close the lid too early and the compiler rejects the model, even though the first and last poses are fine.

~~~powershell
node n3.cjs check popup.n3 closeAt=3.2
~~~

| Field | Meaning |
| --- | --- |
| parts, partLines | The pair with the smallest gap and its source lines |
| collision | True when the surfaces cross or one part is inside a solid |
| clearanceM, shortByM | Measured gap and how much is missing, in metres |
| time, joints | The moment of that measurement and the joint values at that time |
| points | Closest points on the two parts in world space |
| firstViolation, violations | When the gap first becomes too small, and the time ranges |
| otherFailures | Up to seven more failing pairs |

Move the key times so the parts pass at different moments, or resize a part. To see the pose, comment out the check and render the clip at the reported time. Violation ranges come from a scan of 128 steps with refined edges, so very short additional contacts may be missing from that list. The pass or fail result does not depend on the scan.

## What a pass means

The passing result with `--verbose` reports `clearanceM`, the closest approach found, and `provenM`, a lower bound for the entire interval. The two normally agree within 0.05 mm.

The compiler measures the exact distance between the triangles at one moment. It also calculates how far the parts could move in the time around it. If the gap is larger than that movement, the whole interval is safe. Otherwise the interval is split and measured again. For a single sliding or rotating joint it also uses the gap that the motion cannot change, such as the space beside a drawer rail.

Comparisons allow 0.01 mm. Eased tracks in the GLB can differ from the authored curve by .02 degrees or .02 mm, so leave more margin than that on long parts.

Compilation stops with `inconclusive: true` if a check uses up its search budget. That is not a collision. Lower the requirement slightly below the nominal gap, shorten the time range or list fewer parts.

## Limits

- One clip is checked at a time. Clips that play together are not combined.
- A skinned part is not checked against itself over time. Use `check intersections part in clip at seconds` for single poses.
- `openParts` lists parts without a closed surface. Their surfaces are measured, but a part hidden inside them cannot be detected.
- The check covers the authored geometry and motion. It does not simulate force, flex or manufacturing tolerance.

## Verify the exported files

~~~powershell
node test-clearance.cjs
node verify-clearance.cjs
~~~

The first script uses cases with known answers, including a block that crosses a thin plate in two milliseconds. The second plays the exported GLBs in Three.js and measures the gaps with Manifold. See [clearance-results.json](clearance-results.json).
