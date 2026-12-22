# Sculpting and guided retopology in N3 0.6

N3 0.6 keeps an editable polygon cage and renders its triangulated copy. Start with `bust.n3` for a complete model. `portrait.n3` is the reference sculpt program up to the retopology step, with the same lighting and material.

## Edit the cage

`cage name rings 22 [(y,xRadius,zRadius,zCenter),...] mat clay` builds a closed, vertically ordered cage. Ring vertices begin at the front and advance toward +X. Ring heights must increase. `mesh` builds an explicit closed cage from outward-wound triangles and quads. Each vertex and face ID is its zero-based index. Vertices declared earlier have lower IDs.

~~~text
mesh base {
 vertex (0,0,0)
 vertex (.1,0,0)
 vertex (0,.1,0)
 vertex (0,0,.1)
 face [0,2,1]
 face [0,1,3]
 face [0,3,2]
 face [1,2,3]
}
split edited base edge (0,1)
sculpt moved edited {
 vertex 4 at (.045,-.003,0)
}
check watertight moved
~~~

Edge IDs are the sorted pair of vertex IDs. Splitting inserts a midpoint vertex and triangulates the two incident polygons. Unaffected vertices and faces keep their IDs. The first replacement uses the old face ID and additional faces are appended. Subdivision regenerates face loops. Reinspect them before using IDs in a later edit.

`subdivide result base steps 2` applies Catmull–Clark to a closed cage. Use an ellipsoid to select a local brush area. Movement uses world axes, inflation follows vertex normals, and smoothing blends a vertex toward the mean of its neighbors. Mirrored regions reflect their center and the X component of movement.

~~~text
region cheeks at (25mm,35mm,16mm) radius (28mm,24mm,26mm) mirror x
sculpt adjusted subdivided {
 move cheeks by (2mm,0,4mm)
 inflate cheeks by .5mm
 smooth cheeks strength .2 steps 2
}
~~~

A `brushes name { ... }` block saves the same edit list for multiple cages. Apply it with `sculpt result input using name`. Use coordinate-based regions when reusing edits at different densities. A vertex ID indexes a specific cage. The portrait uses the same facial brushes on a coarse guide and the higher-density sculpt before projection. This follows features such as the nose and ears more closely than projecting an undeformed guide.

## Fit the guide and check the result

~~~text
retopo bust portrait guide fitted budget 2150 maxmove 14mm
check faces bust atmost 2150
check watertight bust
check intersections bust
check deviation bust portrait within 4mm
check silhouette bust portrait min .98
~~~

Retopology uses the supplied guide's edge layout. It applies as many whole subdivision levels as fit the polygon budget, up to four, then projects the guide vertices onto triangles of the sculpt. An input guide already over budget is rejected. `maxmove` optionally flags a guide vertex whose projection is too far. Refine the guide around features when fitting fails. Editable closed meshes and subdivision stages are capped at 60,000 polygons and 60,000 vertices.

The face budget counts editable polygons. GLB uses two triangles for each quad. `check deviation` measures surface distance at vertices and triangle centers in both directions, and reports the worst sampled point. `check silhouette` reports the intersection-over-union of four orthographic masks. These are sampled checks. They do not establish exact maximum surface error, UV quality or how a face will deform.

This release supports closed cages and guided retopology. It does not infer a deformation-ready facial edge layout, sculpt with an interactive brush UI or unwrap production UVs. The guide and its regions are part of the authored N3 source.

## Inspect and deliver

~~~sh
node n3.cjs check bust.n3 --verbose
node n3.cjs topology bust.n3 --part=bust --face=720
node n3.cjs topology bust.n3 --part=bust --vertex=180
node n3.cjs build portrait.n3 --quality=final --lights --out=reference
node n3.cjs build bust.n3 --quality=final --lights --out=retopo
node test-sculpt.cjs
~~~

A build emits a lit PNG and triangulated GLB. Editable meshes also export polygon OBJ and topology JSON. The OBJ contains the editable parts and preserves the quad loops. Keep the N3 source when you need the construction and edit history. With MCP, use `n3_topology` with a part ID and optional vertex or face index, `n3_check` with verbose for error details, and `n3_render` to review the result.

The reference has 8,272 quads. The lower-density model has 2,068 quads under a 2,150-face budget, retains a closed oriented shell and passes the 4 mm sampled distance limit. The test independently reads both GLB files and checks edge incidence, the exported faces, silhouettes and the seven sampled landmark depths. See sculpt-results.json for measured results.
