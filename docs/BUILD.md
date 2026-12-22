# Rebuild N3 0.3

The distribution includes a standalone compiler. Run the following from the extracted source archive with Node.js 24 and npm to rebuild it.

~~~powershell
npm ci
node work/n33/build.cjs
Copy-Item -LiteralPath work/n33/Guide.md,work/n33/Controls.md,work/n33/Appearance.md,work/n33/worklight.n3,work/n33/speaker.n3,work/n33/table.n3,work/n33/test.cjs,work/n33/test-appearance.cjs,work/n33/test-controls.cjs -Destination outputs/N3-0.3
node outputs/N3-0.3/n3.cjs build outputs/N3-0.3/worklight.n3 --quality=final --lights
node outputs/N3-0.3/test.cjs
node outputs/N3-0.3/test-appearance.cjs
node outputs/N3-0.3/test-controls.cjs
~~~

The compiler uses Three.js under its MIT license. The parser and diagnostics live in language.js. The primitive generators are in core.js and the mesh checks are in topology.js. For material appearance, see surface.js, looks.js and studio.js. The CLI and MCP server are in main.js.
