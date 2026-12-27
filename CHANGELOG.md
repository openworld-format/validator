# Changelog

## 0.14.1 — 2026-12-27

- A trap with `fail` and no `save` is an error: the schema is the spec's again (`dependentRequired`, rule 29).

## 0.14.0 — 2026-12-27

Implements OWF 0.19 and play 0.4.0 (PLAY.md). Needs openworld-core 0.16.

- Rules 26 to 29 and warning 11 are core's `checkStructure`, called by `lint`: the structure of 0.19 and the object form of `light` under an older version, ids and types of conditions, effects, triggers and targets, attributes that fit, `fail` next to a `check`, targets in the place, unique action names, an effect that can never apply.
- Rules 3 and 23: a `loot` with no parent (one that is gone, after a `remove`) is allowed only in a game's copy, and only from 0.19; a world as prepared, or a copy of 0.18 or before, gets "has no parent". The message names what a copy may leave at large.
- Play files of 0.4: `cause` on any action, `ext` on `add-character` and `remove` of a loot are checked against `play.schema.json` (copied from the spec) and replayed with core. Plays of 0.3, 0.2 and 0.1 are still accepted.
- The light of a location that is neither a level nor `{ day, night }` gets one message, not two.
- 0.19 is the version this checker implements; a world declaring another gets the warning. The fixtures are the spec's 0.19 examples (brackenford, morgansfort, crypt), which validate clean; the 0.18 ones are kept in `test/fixtures/old`.

## 0.13.0 — 2026-12-25

Implements play 0.3.0 (PLAY.md). Needs openworld-core 0.15. The format stays 0.18.

- Play files of 0.3: the action `forget` (`target`, `side`?) is checked against `play.schema.json` (copied from the spec) and replayed with core (a `side` on what is not a passage, nothing known of the target, the party's current place). Play 0.3, 0.2 and 0.1 are accepted.

## 0.12.0 — 2026-12-25

Implements OWF 0.18 and play 0.2.0 (PLAY.md). Needs openworld-core 0.14 (unreleased).

- Rule 25: `conscious` on a mob or an npc needs version 0.18; the schema checks it is a boolean. The schemas are those of the spec's 0.18 branch.
- Play files of 0.2: `add-character` takes `party`, and `remove-character`, `knock-out` and `wake` are actions; they are checked against `play.schema.json` and replayed with core (a party not formed, a character that left, an id reused).
- 0.18 is the version this checker implements; a world declaring another gets the warning. The test fixtures are the spec's 0.18 examples.

## 0.11.0 — 2026-12-25

Implements OWF 0.17 and the play layer (PLAY.md 0.1.0). Needs openworld-core 0.13 (`openworld-core/play`).

- Play files: `validatePlay(play, world, { bytes })` (library), `validatePlayFile(file, worldFile)` (`openworld-validator/node`) and `openworld-validator game.play.json --world world.owf` (CLI). The file is checked against `play.schema.json` (one message per fault, only the branch its `do` names; an unknown `do` is "not an action of PLAY.md §6"), then, given the world, replayed with core's `replay`: title, version and the SHA-256 of the world file's bytes must be those the file names, and the first action that does not apply is reported with its place in the log (`log[3] (action 4)`), its code and the reason. An `add` is checked against the world schema. Without the world, only the schema is checked (a warning says so); without the bytes of the file the hash is not checked (a warning says so).
- `play.schema.json` is copied from the spec with the other schemas and exported (`openworld-validator/schema/play.schema.json`).
- Rule 22: `world.day` has `dawn` before `dusk`, once the defaults (06:00, 18:00) are applied.
- Rule 23: `game` is on the world, not on an object, and `game.of.sha256` is 64 lowercase hexadecimal digits. Rule 3 updated: a mob or an npc without a parent is an error, unless the world has `game` (a game's copy).
- Rule 24: `taken`, `alive`, `captured`, `happened`, `used`, `day`, `game`, `attitude` on a mob, and the attitudes `wary` and `allied` need version 0.17. The `used` of an encounter table is only in `sequence` mode, has no index twice and none outside its entries (once `from` is resolved).
- 0.17 is the version this checker implements; a world declaring another gets the warning.

## 0.10.0 — 2026-12-22

Implements OWF 0.16. Needs openworld-core 0.12.

- A `legend` value may be a list of at least two different ids (several things in one cell, §8.2), checked against the schema; a list in a world declaring a version before 0.16 is an error. Rules 7 and 8 work on each id of a list: it exists, is a passage of the location or an object inside it, and appears at most once within one list (see the third bullet for an id named by several keys). "Passage not in the legend" warnings see the ids of lists.
- Warning 10: two passages of one legend list on the same side of the same cell, named with the side in compass form (`e`, read through core).
- An id may be named by several keys when at least one of the values is a list (rule 7 of 0.16); two plain keys for one id is still an error.
- 0.16 is the version this checker implements; a world declaring another gets the warning.

## 0.9.0 — 2026-12-21

Implements OWF 0.15. Works with the published openworld-core 0.8 (the chance is checked here, not through core).

- `travel` on an encounter table (`{ hours, chance? }`) is checked against the schema and needs 0.15.
- Rule 20: in `travel.chance`, 1 <= n <= m. The schema checks the form; a table and its template are reported once, on the table that says it.
- `light` on a location (how lit it is) and on a fixture or loot (a light source: `{ source?, bright?, dim?, unit?, lit?, fixed? }`) is checked against the schema and needs 0.15. A wrong value gets one message, not one per branch of the schema: `light: "sunny"`, `light: {}` and an unknown `source`.
- Rule 21: once the usual reaches of `source` are applied, `dim` is at least `bright`; compared in one unit (the usual reaches are in feet, `unit` is that of the reaches written, 1 ft = 0.3048 m). The message gives both numbers, in both units when `unit` is `m`, and says which is written and which is the usual of the source. Reported once for a template.
- Warning 9: two or more encounter tables with `travel` (after `from`) in one place; they are named, and the first counts.

## 0.8.0 — 2026-12-20

Implements OWF 0.14. Needs openworld-core 0.8.

- Rule 19, maps that join up with themselves (`surface`): what is drawn on a cylinder or a sphere is in hexes, fits it, and covers no cell twice. Neighbours, overlaps and the directions of passages are read across the joins.

## 0.7.0 — 2026-12-16

Implements OWF 0.13. Needs openworld-core 0.6.

- A passage's `length` (free text) needs 0.13.

## 0.6.0 — 2026-12-16

Implements OWF 0.12. Needs openworld-core 0.6.

- Rule 18, groups: a location with `group: true` has no plan, no origin and no footprint of its own, and is drawn through its parts, which are placed on the map of the place the group is in. A group's parts may be groups.
- Warning 8: a place with no name that is not a part of a named group.
- `footprint`: only on a site with an origin and no plan; cells and spaces only, its shifted rows marked, in one piece, and on the cells of its parent's map like a plan.
- Origins, overlaps and passages across a shared edge are checked on the map a place is drawn on, through groups.
- `group` and `footprint` need 0.12.

## 0.5.0 — 2026-12-16

Implements OWF 0.11. Needs openworld-core 0.5.

- Rule 17, kinds of ground: every `ground` and `terrain` value is a built-in kind or one declared in `world.kinds`, and a declared new kind says how it `moves`. A world before 0.11 keeps the closed lists of 0.10, and `world.kinds` needs 0.11.
- The schemas take any well-formed kind name in `ground` and `terrain`, and check `world.kinds`: `moves` one of `open`, `difficult`, `wade`, `swim`, `impassable`, and `color` as `#rrggbb`.

## 0.4.0 — 2026-12-15

Implements OWF 0.10.

- `bounded` and `ground` on a location, and `impassable` terrain, are checked against the schema and need version 0.10.
- Rule 15: a place is also reached when it is the neighbour of a reached place on open ground (`bounded: false`), from neighbour to neighbour.
- Needs openworld-core 0.4.

## 0.3.0 — 2026-12-11

Implements OWF 0.9.

- `entry` must name a location within the place, not a template (rule 16).
- `site` takes one of the site kinds of SPEC §7.4.
- A site may have an `origin` without a `shape` from 0.9: it stands on one cell of its parent's grid, counts as that cell for overlaps, and keeps a grid of its own.
- Needs openworld-core 0.3.

## 0.2.0 — 2026-12-10

- **OpenWorld Format 0.8: levels.** Checks `levels` and `level` (§8.6): keys used once, a level on every placed room of a place that has levels and on no other room, `levels` present when two placed rooms are joined by stairs or anything else going up or down, and stairs going up to a level that is not lower. Placed rooms may overlap when they are on different levels.
- **An unreachable room is an error** in a world of version 0.8 (§15.2, rule 15); it stays a warning in earlier versions.
- Uses openworld-core 0.2.

## 0.1.1 — 2026-12-09

- **The repository moved** to the [openworld-format](https://github.com/openworld-format) organisation on GitHub. The old address redirects. Nothing else changes.

## 0.1.0 — 2026-12-09

- First version, taken out of the spec's reference linter (`scripts/check.mjs`): the JSON Schemas and the rules of SPEC §15 for OpenWorld Format 0.7, on an `.owf` file or a YAML folder. A command (`openworld-validator`) and a library (`validate`, `validateFile`, and `validateFolder`, `validateOwf` for Node). Schema errors now name the object and the attribute.
