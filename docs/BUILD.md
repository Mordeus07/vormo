# Rebuild N3 0.4

The release compiler bundles Three.js and the Manifold WebAssembly runtime. It works with Node.js 24 without an npm install. Rebuilding from this source archive needs the package locks in both build folders.

~~~powershell
npm ci --prefix work
npm ci --prefix work/n34
node work/n34/build.cjs
Copy-Item -LiteralPath work/n34/enclosure.n3,work/n34/Roadmap.md,work/n34/Booleans.md,work/n34/Guide.md,work/n34/Appearance.md,work/n34/Controls.md,work/n34/speaker.n3,work/n34/table.n3,work/n34/worklight.n3,work/n34/test.cjs,work/n34/test-controls.cjs,work/n34/test-appearance.cjs,work/n34/test-booleans.cjs -Destination outputs/N3-0.4
node outputs/N3-0.4/n3.cjs build outputs/N3-0.4/enclosure.n3 --out=outputs/N3-0.4/default --lights
node outputs/N3-0.4/n3.cjs build outputs/N3-0.4/enclosure.n3 width=224mm depth=148mm height=67mm wall=8mm screw_radius=3mm --out=outputs/N3-0.4/wide --lights
node outputs/N3-0.4/test-booleans.cjs
node outputs/N3-0.4/test.cjs
node outputs/N3-0.4/test-controls.cjs
node outputs/N3-0.4/test-appearance.cjs
~~~

The parser and feature diagnostics are in language.js. boolean.js adapts N3 meshes to Manifold. probes.js checks material occupancy and clearance against generated triangles. topology.js audits the edge and vertex structure. main.js serves the CLI and MCP interface. To use the bundled compiler as a Node library, await initializeBooleans() before compiling Boolean source. The CLI and MCP initialize the runtime automatically.

