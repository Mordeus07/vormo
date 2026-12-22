# N3 development files

Run the following commands from this source directory with Node.js 24 and npm.

~~~powershell
npm ci
node work/n3/build.cjs
Copy-Item -LiteralPath work/n3/speaker.n3,work/n3/table.n3,work/n3/test.cjs,work/n3/Guide.md -Destination outputs/N3
node outputs/N3/n3.cjs build outputs/N3/speaker.n3
node outputs/N3/n3.cjs build outputs/N3/table.n3
node work/n3/record.cjs
~~~

The shipped compiler is standalone. Install dependencies only when rebuilding. language.js contains the tokenizer, expression parser, expansion, measurement and diagnostics. main.js supplies the CLI and stdio MCP transport. core.js and preview.js reuse the earlier Nexus geometry backend, binary export and CPU rendering. The upper-level package lockfile is shared with Nexus. The build uses Rollup and Three.js. The browser test package is not used by the N3 tests.
