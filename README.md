# openworld-validator

Checks [OpenWorld Format](https://openworld.observer) (`.owf`) worlds against the spec: the JSON Schemas, then every validation rule and warning of SPEC §15, for an `.owf` file or a YAML folder.

Use it whatever made the world: a home-grown builder, a script, a text editor. It reads worlds with [openworld-core](https://github.com/openworld-format/core), as the reference viewer and editor do.

## Command line

```sh
npx openworld-validator world.owf
npx openworld-validator my-world/ --out my-world.owf   # a YAML folder; also write its .owf file
```

```
ERROR    schema: cellar-door: unknown attribute "colour"
ERROR    hall: glyph "x" is not in the legend or the terrain
warning  crypt: no passage reaches it, and manor is entered only through passages
2 error(s), 1 warning(s)
```

Errors make the exit code 1, so it fits in CI; warnings do not. `--json` prints `{ errors, warnings }`, `--quiet` leaves out the warnings.

## Library

```js
import { validate } from "openworld-validator";            // anywhere: browsers too
const { errors, warnings } = validate(world);              // the parsed .owf document

import { validateFolder, validateOwf } from "openworld-validator/node";
const r = validateFolder("my-world");                      // { world, files, errors, warnings }
```

`validateFile(doc)` checks one parsed YAML file of a folder. The schemas are exported too: `openworld-validator/schema/world.schema.json` and `file.schema.json`.

## Format versions

Version 0.10 implements OpenWorld Format 0.16. A world declaring another version gets a warning, then the 0.16 rules, except those that depend on the version: a world keeps the meaning of the version it declares.

The schemas come from the [spec](https://openworld.observer/spec); `npm run schemas` copies them from a checkout of it next to this one.

## License

MIT. The test fixture `test/fixtures/brackenford` is the spec's example world, under its own license (see its `LICENSE.md`).
