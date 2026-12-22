# Rebuild N3 0.2

The distribution includes a standalone compiler. No package install is needed to use it. To rebuild from this source archive, extract it and run these commands from the archive root with Node.js 24 and npm.

~~~powershell
npm ci
node work/n32/build.cjs
Copy-Item -LiteralPath work/n32/Guide.md,work/n32/Appearance.md,work/n32/speaker.n3,work/n32/table.n3,work/n32/test.cjs,work/n32/test-appearance.cjs -Destination outputs/N3-0.2
node outputs/N3-0.2/n3.cjs build outputs/N3-0.2/speaker.n3 --quality=final --lights
node outputs/N3-0.2/n3.cjs build outputs/N3-0.2/table.n3
node outputs/N3-0.2/test.cjs
node outputs/N3-0.2/test-appearance.cjs
~~~

The parser in language.js produces validated geometry and optional presentation metadata. looks.js defines the presets. studio.js renders materials and lighting on the CPU. surface.js creates the procedural texture data and packages it into GLB. core.js provides the mesh primitives and raw GLB export. main.js supplies the CLI and MCP transport. Three.js is included under its MIT license.
