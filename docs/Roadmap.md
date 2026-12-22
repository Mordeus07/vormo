# N3 development roadmap

N3 is an AI-oriented language for authoring, checking and rendering 3D assets. Each milestone adds a modelling capability, diagnostics an agent can act on and a reference asset that can be rebuilt from source. Test fixtures should cover parameter changes, rejected inputs and the exported artifact.

| Priority | Asset goal | Capability | Acceptance milestone |
| --- | --- | --- | --- |
| 1 — N3 0.4 | Housings with real holes, recesses and cutouts | Boolean difference, union and intersection on closed solids | Compile a vented enclosure at two sizes. Validate the shell, probe every opening and the port floor, then test the actual GLB triangles. |
| 2 — N3 0.5 | More complex curved shells and vehicle bodywork | Sweeps, lofts and surface modeling | Build a curved body panel from named sections. Change its length and width while checking continuity, orientation, thickness and intersections. |
| 3 — Planned | Characters, creatures and detailed natural forms | Sculpting, editable topology and retopology | Edit an organic bust locally, rebuild its topology from guided regions and preserve the silhouette under a target face budget. |
| 4 — Planned | Animated characters and moving assemblies | Rigging, skinning and animation | Animate a hinged assembly and a deforming character limb. Validate the hierarchy, weights and motion, then play the exported animation in an independent viewer. |

## Boolean solids

Use stable operand IDs, explicit operations and diagnostics that identify failed cutters, empty results and invalid topology. The first release inherits one material per result and retains its authored operation in the source. Follow-up work can add per-face material assignment, edge selection and fillets after cutting. Keep separate checks for topological closure and the actual openings an asset needs.

## Sweeps, lofts and surfaces

N3 0.5 includes capped sweeps with transported frames and twist, solids lofted across ordered sections, and open skins with optional -Y thickness. Named boundaries support position and sampled tangent checks. Station-plane trimming and mesh intersection checks cover the reference panel. The released panel is built at two widths and lengths and the resulting GLBs are checked independently. Follow-up work includes normal-offset shells, cross-part intersection audits, adaptive tessellation and free-form trim curves.

## Sculpting and editable topology

Start with an explicit mesh representation that can carry stable vertex, edge and face IDs. Give the agent region selection, local smooth and reshape operations, and a way to preserve features. Treat sculpt detail and topology as separate representations. Start retopology with guided flow and symmetry, then validate face type, poles, boundary loops and surface deviation. Keep an editable format alongside triangulated GLB output. Avoid promising deformation-ready topology until it is verified on an actual animated asset.

## Rigging, skinning and animation

Build rigid hierarchies and joint limits first for hinges, drawers and mechanisms. Add skeleton rest poses, normalized weights, deformation tests and keyframe curves for characters. Give the agent ways to inspect poses, weight coverage and collisions through the motion. Export node and skeletal animation to GLB and verify playback, including extreme poses, in a separate runtime.

## Agent workflow across milestones

Keep N3 source as the editable design. The agent should compile a default model and a changed variant, then interpret machine-readable errors and review a render. Add isolated fixtures for failures that matter to users. Use the same brief and edit requests when comparing N3 with a Blender Python workflow. Track task success, time, model quality and repair attempts before making performance claims.

