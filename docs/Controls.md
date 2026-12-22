# Solidra modeling controls

See [Booleans.md](Booleans.md) to check and probe the result of a solid operation.

Solidra turns appearance and mesh requirements into commands an agent can test. The portable inspection lamp is a complete example. It uses beveled corners, a capped handle, independent ambient occlusion and multiple PBR finishes.

~~~text
model "Handle study"
detail low
budget triangles 3000
look studio
shadows soft
ao .8

mat trim brushed #aab6c3 gloss .72 anisotropy .65 grain_angle 20 scratches .18 bump .8 texture 512
box base (45cm,3cm,16cm) trim floor bevel 2mm
tube grip (9mm) [(-14cm,0,0),(-14cm,5cm,0),(0,8cm,0),(14cm,5cm,0),(14cm,0,0)] trim cap detail high on base

check watertight grip
check touch grip base
~~~

## Geometry

- **detail low, standard or high** controls primitive tessellation. Standard preserves the existing segment counts. Set a model default before the first shape. An individual part can override it. Higher detail gives smoother curves and bevels. It does not perform subdivision surface editing, add ornament, or replace a game performance budget.
- **budget triangles 3000** reports the actual triangle count and fails if the model exceeds its limit. The budget counts generated triangles before export.
- **bevel 2mm** is a synonym for the existing rounded bevel on boxes and extrusions. Keep the radius below half the shortest box side to avoid zero-area faces. A straight single-facet chamfer is a separate operation.
- **cap** adds flat end caps to a tube. A lathe can close on its axis with radius-zero profile endpoints. Closed shells with reversed orientation are reported if checked.
- **check watertight part** tests one generated part. It welds coincident positions for analysis, counts boundary and nonmanifold edges, checks vertex fans and winding, and rejects degenerate or duplicate faces and shells with nonpositive signed volume. It does not modify the underlying UVs, normals or triangles. Its weld tolerance is one ten-millionth of the local bounding-box diagonal. Passing checks do not establish self-intersection freedom, mechanical fit, printability or watertightness of a whole assembly. Use check touch or check clear separately for placement.
- **Hard-surface** and **organic** are modeling goals. Use explicit shapes and dimensions for mechanical forms, and lathe profiles and curved tubes for forms they can describe. Retopology, sculpting, subdivision surfaces and rigs need separate geometry tools.

GLB exports from Solidra use triangles. Editable quad topology would require explicit face loops and an editable format that carries them. It should be a separate operation with its own validation. [Khronos glTF 2.0 primitive topology](https://registry.khronos.org/glTF/specs/2.0/glTF-2.0.html#mesh-primitive-mode)

## Surfaces and light

| Clause | What it controls |
| --- | --- |
| gloss .72 | Sets roughness to .28. Choose rough or gloss for each material. |
| metal .9 | Sets the PBR metallic factor. It can be combined with the existing base color and finishes. |
| bump .8 | Scales a generated normal map. Use 0 to omit the map in GLB. Surface relief remains optical. |
| scratches .18 | Adds procedural surface scuffs in UV space, with matching texture variation. It does not track convex edges or recesses. |
| anisotropy .65 | Sets directional highlights. Brushed uses .6 by default. |
| grain_angle 20 | Rotates the anisotropic highlight direction in UV coordinates by 20 degrees. |
| texture 512 | Selects 256, 512 or 1024 pixels per side for a procedural map. Choose based on how close the surface appears in the image. |
| ao .8 | Sets screen-space ambient occlusion strength from 0 to 1, separately from direct shadows. Zero disables it. |

Solidra's texture generator supplies surface data without painted-in lighting. Textured finishes and the scratches option create base-color, roughness and normal maps. Brushed highlights depend on the tangent direction of the surface UVs. GLB exports store anisotropy when the mesh has UVs. The destination renderer must support the extension. [Khronos KHR_materials_anisotropy](https://github.com/KhronosGroup/glTF/tree/main/extensions/2.0/Khronos/KHR_materials_anisotropy)

Studio lighting, the matte stage and procedural materials are already built in. Use the solidra_render response for image diagnostics. AO and the rest of the studio rig affect the PNG. Other viewers light the GLB in their own environment. The local renderer does not yet support SSS or true displacement. Dust in recesses, edge wear, patina and rust would benefit from spatial masks so they follow the shape. Larger maps cannot provide missing surface detail.

~~~powershell
solidra check worklight.sdra --verbose
solidra build worklight.sdra --quality=final --lights --out=studio
~~~

Nexus 0.1 predates the new per-part detail and cap fields. Use GLB to view the new features in compatible 3D software. Keep the .sdra source for edits and regeneration.

