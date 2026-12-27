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

A play file (`*.play.json`, [PLAY.md](https://openworld.observer/spec)) is checked against its schema and, with `--world`, replayed on the `.owf` file it was written for: the title, the version and the SHA-256 of that file's bytes, then each action of the log, up to the first one that does not apply.

```sh
npx openworld-validator game.play.json --world brackenford.owf
```

```
ERROR    replay: log[3] (action 4): unknown-id: `passage` "cellar-door" is not in the game
1 error(s), 0 warning(s)
```

Without `--world`, only the schema is checked, and a warning says the log was not replayed.

Errors make the exit code 1, so it fits in CI; warnings do not. `--json` prints `{ errors, warnings }`, `--quiet` leaves out the warnings.

## Library

```js
import { validate } from "openworld-validator";            // anywhere: browsers too
const { errors, warnings } = validate(world);              // the parsed .owf document

import { validateFolder, validateOwf, validatePlayFile } from "openworld-validator/node";
const r = validateFolder("my-world");                      // { world, files, errors, warnings }
const p = validatePlayFile("game.play.json", "world.owf"); // { errors, warnings }: schema, world, replay

import { validatePlay } from "openworld-validator";        // parsed documents; `bytes` are those of the .owf file
const q = validatePlay(play, world, { bytes });            // { errors, warnings }
```

`validateFile(doc)` checks one parsed YAML file of a folder. The schemas are exported too: `openworld-validator/schema/world.schema.json`, `file.schema.json` and `play.schema.json`.

## Format versions

Version 0.14 implements OpenWorld Format 0.19 (and play files of PLAY.md 0.4; 0.1 to 0.3 are still accepted). A world declaring another version gets a warning, then the 0.19 rules, except those that depend on the version: a world keeps the meaning of the version it declares.

The schemas come from the [spec](https://openworld.observer/spec); `npm run schemas` copies them from a checkout of it next to this one.

## License

MIT. The test fixture `test/fixtures/brackenford` is the spec's example world, under its own license (see its `LICENSE.md`).
