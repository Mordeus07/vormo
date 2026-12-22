# Work on Vormo

Issues and pull requests are welcome. Contributions are accepted under the [Apache License 2.0](LICENSE). For a larger change, open an issue first.

~~~powershell
npm ci
npm run build
npm run examples
npm test
~~~

`npm run build` writes the compiler to `dist/vormo.cjs`. `npm run examples` exports every example to `dist/examples`, which the verifiers read. Add `-- --quick` for draft images. `npm test -- forms` runs the suites whose names contain a word.

To check the playback page in a browser, build it first. The second command takes the path of a Chromium browser.

~~~powershell
node scripts/build.cjs --playback
npm run test:browser -- "C:/Program Files/Google/Chrome/Application/chrome.exe"
~~~

## Where things are

| Path | Content |
| --- | --- |
| `src/language/lexer.js`, `statement.js`, `quantities.js` | Rows and blocks, the reader for one statement, units |
| `src/language/compiler.js` | Runs rows, recovers after errors, finishes the scene |
| `src/language/statements/` | One file for each family of statements |
| `src/language/placement.js` | Placement of shapes and groups |
| `src/language/audit.js`, `src/contact.js`, `src/distance.js` | Automatic review and exact distances |
| `src/language/reference.js` | The text of `vormo spec` |
| `src/boolean.js`, `fillet.js`, `blob.js`, `forms.js`, `sculpt.js`, `uv.js` | Geometry |
| `src/rig.js`, `ik.js`, `corrective.js`, `clearance.js` | Movement |
| `src/studio.js`, `surface.js`, `images.js` | Renderer, materials and images |
| `library/` | Files behind `include "std/..."` |
| `skill/` | Instructions for agents, bundled with the compiler |
| `test/`, `test/verify/` | Suites, and verifiers that play the exported GLB files in other software |

## Add a statement

1. Write a handler in a file of `src/language/statements/` and add it to `commands`. Commands that open a block also go into `blockCommands` in the lexer. Commands that introduce a name go into `declaring` in the compiler.
2. Read names with `s.declare()`, `s.ref()` or `s.find()`. They skip the statement quietly when an earlier error is the cause.
3. Read values with `s.length()`, `s.angle()` or `s.number()`, so that wrong units are caught.
4. Report problems with `s.fail(code, message, hint, details)`. Say in the hint what to change. Put part IDs in `details.parts`, which also marks them in the image.
5. Test geometry in `c.defer(...)`. It then runs on the finished model.
6. Describe the statement in `reference.js` and add tests for the result and for each error.

Prefer a test with a known answer, such as a volume with a formula, or a measurement by independent code.
