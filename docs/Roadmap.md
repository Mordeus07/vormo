# Solidra roadmap

Solidra is a language in which AI agents write, check and render 3D models. Each milestone adds an ability, diagnostics that an agent can act on and an example that is rebuilt and measured by the tests.

| Version | Goal | Result |
| --- | --- | --- |
| 0.4 | Housings with real holes | Boolean solids and probes |
| 0.5 | Curved shells and bodywork | Sweeps, lofts, surfaces and seam checks |
| 0.6 | Detailed natural forms | Editable cages, sculpting and guided retopology |
| 0.7 to 0.10 | Moving assemblies and characters | Rigs, skins, slides, inverse kinematics and easing |
| 0.11 | Mechanisms that share space | Clearance proven for a whole clip |
| 0.12 | Characters that bend cleanly | Corrective shapes |
| 0.13 | A language agents get right sooner | Automatic review, all errors at once, images of broken models, units, conditions, placed groups, includes, exact contact, edge rounding, blobs, automatic weights, images and unwrapping |
| 0.14 | A name of its own | Renamed from N3 to Solidra |
| next | Evidence | Comparison with Blender Python |

## Next: comparison with Blender Python

Give the same model identical briefs and follow-up edits in both workflows, with equal time and repair budgets. Include tasks that nobody tuned Solidra for. Score hidden geometry checks, human ratings of the images, elapsed time, tokens and repair attempts. Publish the failures of both sides. The result decides the order of the list below.

## Candidates after that

- Points computed in a loop, so that a definition can build a gear profile or a spiral in one piece
- Clips that play together, and a part that touches itself during a clip
- Import of GLB parts as fixed geometry
- STEP or 3MF export for manufacturing
- Inverse kinematics for longer chains and targets outside one plane
- Faster checks through reuse of unchanged parts
- An editor extension with highlighting and live errors
