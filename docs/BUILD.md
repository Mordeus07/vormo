# Rebuild N3 0.5

The distribution's standalone compiler runs on Node.js 24. It bundles Three.js and Manifold WebAssembly. Rebuilding uses the locked dependencies in work and work/n35.

~~~powershell
npm ci --prefix work
npm ci --prefix work/n35
node work/n35/build.cjs
Copy-Item -LiteralPath work/n35/panel.n3,work/n35/enclosure.n3,work/n35/speaker.n3,work/n35/table.n3,work/n35/worklight.n3,work/n35/test.cjs,work/n35/test-booleans.cjs,work/n35/test-forms.cjs,work/n35/test-controls.cjs,work/n35/test-appearance.cjs -Destination outputs/N3-0.5
node outputs/N3-0.5/n3.cjs build outputs/N3-0.5/panel.n3 --out=outputs/N3-0.5/default --lights
node outputs/N3-0.5/n3.cjs build outputs/N3-0.5/panel.n3 width=1680mm length=1440mm shell=4.5mm --out=outputs/N3-0.5/wide --lights
node outputs/N3-0.5/test-forms.cjs
node outputs/N3-0.5/test-booleans.cjs
node outputs/N3-0.5/test.cjs
node outputs/N3-0.5/test-controls.cjs
node outputs/N3-0.5/test-appearance.cjs
~~~

language.js parses and evaluates source. forms.js builds the sampled form meshes and boundaries. intersections.js checks sampled triangles. main.js serves the CLI and MCP tools. See Forms.md for the public grammar and limitations.
