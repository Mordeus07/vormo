# Rebuild N3 0.6

The compiler runs on Node.js 24 and bundles Three.js and the Manifold WebAssembly geometry library. Rebuild from this archive with the locked dependencies in work and work/n36.

~~~powershell
npm ci --prefix work
npm ci --prefix work/n36
node work/n36/build.cjs
Copy-Item -LiteralPath work/n36/bust.n3,work/n36/panel.n3,work/n36/enclosure.n3,work/n36/speaker.n3,work/n36/table.n3,work/n36/worklight.n3,work/n36/test.cjs,work/n36/test-booleans.cjs,work/n36/test-forms.cjs,work/n36/test-sculpt.cjs,work/n36/test-controls.cjs,work/n36/test-appearance.cjs -Destination outputs/N3-0.6
$source=Get-Content -Raw work/n36/bust.n3
$source.Split('// Retopology stage')[0].TrimEnd() | Set-Content -Encoding utf8NoBOM outputs/N3-0.6/portrait.n3
node outputs/N3-0.6/n3.cjs build outputs/N3-0.6/portrait.n3 --quality=final --lights --out=outputs/N3-0.6/reference
node outputs/N3-0.6/n3.cjs build outputs/N3-0.6/bust.n3 --quality=final --lights --out=outputs/N3-0.6/retopo
node outputs/N3-0.6/test-sculpt.cjs
node outputs/N3-0.6/test.cjs
node outputs/N3-0.6/test-booleans.cjs
node outputs/N3-0.6/test-forms.cjs
node outputs/N3-0.6/test-controls.cjs
node outputs/N3-0.6/test-appearance.cjs
~~~

The parser is in language.js. The editable cages and brushes are in sculpt.js. retopo.js projects the guide and compares the sculpt and retopologized meshes. The CLI and MCP server are in main.js. See Sculpting.md for syntax and scope.
