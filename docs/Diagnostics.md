# Errors, warnings and images of broken models

`solidra check` prints JSON. The exit code is 0 for a correct model and 1 for a model with errors. Both reports go to standard output. Only a problem with the command itself, such as an unknown option, goes to standard error.

## Errors

~~~json
{
  "ok": false,
  "code": "CLAUSE", "line": 8, "message": "Unknown material or clause stel",
  "errorCount": 3,
  "skippedStatements": 2,
  "errors": [
    {"code": "CLAUSE", "line": 8, "column": 28, "message": "Unknown material or clause stel", "didYouMean": ["steel"], "hint": "..."},
    {"code": "CONSTRAINT", "line": 9, "message": "touch leg_0 top failed", "gapM": 0.02, "moveFirstBy": [0, 0.02, 0], "hint": "..."}
  ]
}
~~~

`errors` lists up to 25 independent problems in the order of the source. The first one is repeated at the top level. `skippedStatements` counts lines that were not run because they depend on a failed one. They are not mistakes themselves. An error inside a `repeat` appears once with `occurrences`. An error in an included file has `file`.

## Warnings

The compiler reviews every model after it is built. Warnings do not stop a build.

| Code | Meaning | What to do |
| --- | --- | --- |
| FLOATING | A part or cluster touches neither the ground nor anything that is held up | Move it by `moveBy`, or place it with `on`, `under` or another face |
| HIDDEN | A part is completely inside another solid | Move it out, or subtract it |
| COPIES_OVERLAP | Copies from one `repeat` cut into each other | Increase the spacing |
| COPLANAR | Two materials lie on one visible plane, which flickers | Raise one of them by .2mm |
| NO_MATERIAL | A part has no material while others do | Add one after the dimensions, or `mat NAME` after a `use` |
| SCALE | The model is very large and has sizes without a unit | Write `200mm` instead of `200` |

Moving parts may stop short of their support by a fiftieth of their size, because mechanisms need play. Warnings about loose parts are left out while statements are skipped. A model that does not stand on the ground is compared with its largest cluster instead.

Accept a warning that describes something intended:

~~~solidra
allow floating [moon]
allow overlap [petal_*]
~~~

`overlaps` lists other pairs that share at least a quarter of the smaller part. This is normal for a knob sunk into a panel. Add `check clear` if the parts should not meet.

Use `--no-audit` to skip the review.

## Images of models with errors

`solidra render` draws every part that could be built, even if the model has errors. The parts named by the errors are magenta and listed in `marked`. The exit code stays 1. `solidra build` writes nothing until the model is correct.
