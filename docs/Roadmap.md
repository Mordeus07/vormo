# N3 development roadmap

N3 is an AI-oriented language for authoring, checking and rendering 3D assets. Each milestone adds a modelling capability, diagnostics an agent can act on and a reference asset that can be rebuilt from source. Test fixtures should cover parameter changes, rejected inputs and the exported artifact.

| Priority | Asset goal | Capability | Acceptance milestone |
| --- | --- | --- | --- |
| 1 — N3 0.4 | Housings with real holes, recesses and cutouts | Boolean difference, union and intersection on closed solids | Compile a vented enclosure at two sizes. Validate the shell, probe every opening and the port floor, then test the actual GLB triangles. |
| 2 — N3 0.5 | More complex curved shells and vehicle bodywork | Sweeps, lofts and surface modeling | Build a curved body panel from named sections. Change its length and width while checking continuity, orientation, thickness and intersections. |
| 3 — N3 0.6 | Characters, creatures and detailed natural forms | Sculpting, editable topology and retopology | Edit an organic bust locally, rebuild its topology from guided regions and preserve the silhouette under a target face budget. |
| 4 — N3 0.7 | Animated characters and moving assemblies | Rigging, skinning and animation | Animate a hinged assembly and a deforming character limb. Validate the hierarchy, weights and motion, then play the exported animation in an independent viewer. |
| 5 — N3 0.8 | Drawers, sliding doors and telescoping mechanisms | Linear joint tracks | Play the same drawer clip with 145 mm and 168 mm of travel. Check the nested latch, end stops and stationary housing in the exported animations. |
| 6 — N3 0.9 | Arms and other planar mechanisms that follow a target | Two-joint inverse kinematics | Author a moving target, bake the solved motion and measure the tool-tip error in the exported GLB. |
| 7 — N3 0.10 | Mechanisms and characters with controlled timing | Animation curve easing | Export linear and eased clips for the same IK target path. Measure acceleration, deceleration and tracking error from GLB playback. |
| 8 — N3 0.11 | Mechanisms whose moving parts share space | Clearance and collision checks across a clip | Prove the gaps of a pop-up scanner at two sizes for the whole clip, reject a lid that closes too early, and compare the reported gaps with an independent measurement of the exported GLBs. |
| 9 — N3 0.12 | Characters that bend cleanly | Corrective deformation | Restore the volume of the character arm at full flex for two arm sizes. Keep the rest shape, export the correction in the GLB and measure the improvement in an independent player. |
| 10 — next | Evidence that N3 helps agents | Comparison with Blender Python | Give the same model identical briefs and follow-up edits in both workflows. Score hidden geometry checks, appearance, time, tokens and repair attempts, and publish the failures of both. |

## Boolean solids

Use stable operand IDs, explicit operations and diagnostics that identify failed cutters, empty results and invalid topology. The first release inherits one material per result and retains its authored operation in the source. Follow-up work can add per-face material assignment, edge selection and fillets after cutting. Keep separate checks for topological closure and the actual openings an asset needs.

## Sweeps, lofts and surfaces

N3 0.5 includes capped sweeps with transported frames and twist, solids lofted across ordered sections, and open skins with optional -Y thickness. Named boundaries support position and sampled tangent checks. Station-plane trimming and mesh intersection checks cover the reference panel. The released panel is built at two widths and lengths and the resulting GLBs are checked independently. Follow-up work includes normal-offset shells, cross-part intersection audits, adaptive tessellation and free-form trim curves.

## Sculpting and editable topology

N3 0.6 introduces explicit closed triangle and quad cages, stable IDs within each edit, local and mirrored brushes, Catmull–Clark subdivision and guide-projected retopology. The portrait test exports OBJ polygons and GLBs, checks topology, and measures area overlap and surface deviation at a 2,150-face budget. Future work includes deformation-oriented layouts around facial features, adaptive guide density, open cages, quad-loop tools and UV unwrapping. Deformation quality can be established with the animation milestone.

## Rigging, skinning and animation

N3 0.7 adds single-axis joint hierarchies, rigid attachments, normalized skin weights, linear keyframe clips and posed renders. The enclosure and character arm play in an independent GLB importer. N3 0.8 adds linear joint tracks with travel limits and distance checks. The same clip can rotate one joint and slide another. The drawer is rebuilt at two travel lengths and both exports are sampled in a separate runtime. N3 0.9 solves planar two-joint reaches, bakes joint rotation tracks and exports an optional animated target marker. N3 0.10 adds easing for rotation, sliding distance and IK target keys. An independent runtime checks the timing and tool-tip tracking for both versions of the reach. N3 0.11 adds clearance checks for rigid, skinned and marker parts. They cover the time between keys and samples. N3 0.12 adds corrective shapes driven by a joint and exported as morph targets, with checks for volume, compressed triangles and self-intersection in a pose. Self-contact between checked poses and clips that play at the same time are not covered yet.

## Agent workflow across milestones

Keep N3 source as the editable design. The agent should compile a default model and a changed variant, then interpret machine-readable errors and review a render. Add isolated fixtures for failures that matter to users. Use the same brief and edit requests when comparing N3 with a Blender Python workflow. Track task success, time, model quality and repair attempts before making performance claims.

