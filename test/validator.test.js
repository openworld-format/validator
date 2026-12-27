// The schemas reject known bad files and accept good ones; the rules catch broken worlds.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { validate, validateFile } from "../src/index.js";
import { validateFolder } from "../src/node.js";

const bad = {
  "unknown key": { id: "x", type: "location", colour: "red" },
  "nested parent": { id: "x", type: "location", contents: [{ id: "y", type: "clue", content: "c", parent: "x" }] },
  "location nested": { id: "x", type: "location", contents: [{ id: "y", type: "location" }] },
  "bad direction": { id: "p", type: "passage", a: "a", b: "b", side_a: { direction: "north" } },
  "bad id": { id: "Salle A", type: "location" },
  "mob without creatures": { id: "m", type: "mob", parent: "x" },
  "bad check": { id: "c", type: "clue", content: "c", discovery: { skill: "Perception" } },
  "unknown type": { id: "x", type: "room" },
  "passage missing b": { id: "p", type: "passage", a: "a" },
  "side unknown key": { id: "p", type: "passage", a: "a", b: "b", side_b: { dir: "n" } },
  "legend with built-in glyph": { id: "x", type: "location", shape: "#.#", legend: { ".": "y" } },
  "legend with long key": { id: "x", type: "location", shape: "#ab#", legend: { ab: "y" } },
  "tab in shape": { id: "x", type: "location", shape: "#\t#" },
  "negative origin": { id: "x", type: "location", origin: { x: -1, y: 0 } },
  "bad orientation": { id: "x", type: "location", orientation: { up: "ne" } },
  "grid without unit": { id: "x", type: "location", grid: { size: 5 } },
  "legend with > glyph": { id: "x", type: "location", shape: ".>.", legend: { ">": "y" } },
  "level key not an id": { id: "x", type: "location", levels: [{ key: "Ground floor", name: "Ground floor" }] },
  "level without name": { id: "x", type: "location", levels: [{ key: "ground" }] },
  "empty levels": { id: "x", type: "location", levels: [] },
  "a quest": { id: "q", type: "quest" },
  "a node": { id: "n", type: "node", parent: "q" },
  "clue with leads_to": { id: "c", type: "clue", content: "c", parent: "x", leads_to: ["n"] },
  "clue with node": { id: "c", type: "clue", content: "c", parent: "x", node: "n" },
  "roll table without die": { id: "t", type: "encounter-table", parent: "x", entries: [{ range: 1, text: "a" }] },
  "document with an image": { id: "d", type: "document", parent: "x", image: "map.png" },
  "badly named terrain kind": { id: "x", type: "location", shape: ".~.", terrain: { "~": "Lava Field" } },
  "terrain with a built-in glyph": { id: "x", type: "location", shape: "...", terrain: { ".": "difficult" } },
  "unknown site": { id: "x", type: "location", site: "hamlet" },
  "entry not an id": { id: "x", type: "location", entry: "Common room" },
};

for (const [name, doc] of Object.entries(bad)) test(`schema rejects: ${name}`, () => assert.ok(validateFile(doc).length));

const good = {
  "sequence table": { id: "t", type: "encounter-table", parent: "x", mode: "sequence", entries: [{ text: "a" }, { text: "b" }] },
  "shape": { id: "x", type: "location", shape: "#a#\n#.#", legend: { a: "p" }, origin: { x: 0, y: 2 }, grid: { size: 5, unit: "ft" }, orientation: { up: "e" } },
  "event contents": { id: "e", type: "event", parent: "x", trigger: "t", contents: [{ id: "m", type: "mob", creatures: [{ name: "rat" }] }] },
  "where and item notes": { id: "l", type: "loot", parent: "x", where: "alcove", items: [{ name: "key", notes: "opens 20" }] },
  "key and revealed_by": { id: "p", type: "passage", a: "a", b: "b", key: ["l"], side_a: { visibility: "hidden", revealed_by: "other-side" } },
  "document with clues": { id: "d", type: "document", parent: "x", form: "letter", text: "Meet me at dawn.", contents: [{ id: "c", type: "clue", content: "c", targets: ["n"] }] },
  "document without text": { id: "d", type: "document", parent: "x", form: "map" },
  "terrain": { id: "x", type: "location", shape: ".~=\n::a", legend: { a: "p" }, terrain: { "~": "shallow-water", "=": "deep-water", ":": "difficult" } },
  "opening": { id: "p", type: "passage", a: "a", b: "b", nature: "opening" },
  "site and entry": { id: "x", type: "location", site: "village", entry: "x-square" },
  "mob carrying loot, a document and a clue": { id: "m", type: "mob", parent: "x", creatures: [{ name: "bandit", count: 3 }], contents: [
    { id: "l", type: "loot", coins: { gp: 12 } },
    { id: "d", type: "document", form: "letter", contents: [{ id: "c1", type: "clue", content: "c" }] },
    { id: "c2", type: "clue", content: "who hired them" },
  ] },
};

for (const [name, doc] of Object.entries(good)) test(`schema accepts: ${name}`, () => assert.deepEqual(validateFile(doc), []));

const world = (objects, version = "0.19") => ({ format: "openworld", version, world: { title: "t" }, objects });
const room = { id: "r", type: "location" };

test("a correct world", () => {
  const r = validate(world([{ ...room, name: "R" }, { id: "hall", type: "location", name: "Hall", parent: "r", shape: "...\n.D.", legend: { D: "d" } },
    { id: "d", type: "passage", nature: "door", a: "r", b: "hall", side_a: { direction: "n" } }]));
  assert.deepEqual(r, { errors: [], warnings: [] });
});

test("rules: broken references, two roots, a direction the plan contradicts", () => {
  const r = validate(world([room, { id: "r2", type: "location" }, { id: "m", type: "mob", parent: "nowhere", creatures: [{ name: "rat" }] },
    { id: "hall", type: "location", parent: "r", shape: "...\n.D.", legend: { D: "d" } },
    { id: "d", type: "passage", a: "r", b: "hall", side_a: { direction: "n" }, side_b: { direction: "w" } }]));
  assert.ok(r.errors.some((e) => e.includes("unknown id nowhere")));
  assert.ok(r.errors.some((e) => e.includes("one root")));
  assert.ok(r.errors.some((e) => e.includes("direction w but the shape of hall gives")));
});

test("stairs against a wall may go down (0.6)", () => {
  const r = validate(world([room, { id: "c", type: "location", parent: "r" }, { id: "hall", type: "location", parent: "r", shape: "..\n.S", legend: { S: "s" } },
    { id: "s", type: "passage", nature: "stairs", a: "hall", b: "c", side_a: { direction: "down" }, side_b: { direction: "up" } }]));
  assert.deepEqual(r.errors, []);
});

test("an older version is reported", () => {
  assert.ok(validate(world([room], "0.6")).warnings.some((w) => w.includes("implements 0.19")));
});

test("the example world, as an .owf file and as a YAML folder", () => {
  const owf = JSON.parse(fs.readFileSync(new URL("./fixtures/brackenford.owf", import.meta.url), "utf8"));
  assert.deepEqual(validate(owf), { errors: [], warnings: [] });
  const r = validateFolder(new URL("./fixtures/brackenford", import.meta.url).pathname);
  assert.deepEqual([r.errors, r.warnings], [[], []]);
  assert.deepEqual(r.world, owf);
});

test("schema errors name the object and the attribute", () => {
  const { errors } = validate(world([{ id: "r", type: "location", colour: "red" }, { id: "x", type: "room", parent: "r" },
    { id: "p", type: "passage", a: "r", b: "r", side_a: { direction: "north" } }]));
  assert.ok(errors.includes('schema: r: unknown attribute "colour"'));
  assert.ok(errors.includes('schema: x: unknown type "room"'));
  assert.ok(errors.some((e) => e.startsWith("schema: p.side_a.direction: must be one of")));
});

// the inn of SPEC §8.6: the common room below, the hallway above, on one grid
const inn = (innExtra = {}, more = []) => world([
  { id: "village", type: "location" },
  { id: "inn", type: "location", parent: "village", access: "passages", ...innExtra },
  { id: "common", type: "location", parent: "inn", origin: { x: 0, y: 0 }, shape: ".F.\n.S.", legend: { F: "front", S: "st" }, level: "ground" },
  { id: "hallway", type: "location", parent: "inn", origin: { x: 0, y: 0 }, shape: "...\n.S.", legend: { S: "st" }, level: "upper" },
  { id: "front", type: "passage", nature: "door", a: "village", b: "common", side_a: { direction: "s" } },
  { id: "st", type: "passage", nature: "stairs", a: "common", b: "hallway", side_a: { direction: "up" }, side_b: { direction: "down" } },
  ...more,
]);
const LEVELS = { levels: [{ key: "ground", name: "Ground floor" }, { key: "upper", name: "Upstairs" }] };

test("levels (0.8): rooms may overlap across levels, not within one", () => {
  assert.deepEqual(validate(inn(LEVELS)).errors, []);
  const same = inn(LEVELS);
  same.objects[3].level = "ground";
  const e = validate(same).errors;
  assert.ok(e.some((x) => x.includes("common and hallway overlap") || x.includes("hallway and common overlap")), e.join("\n"));
});

test("levels (0.8): needed, named and in the right order", () => {
  const without = inn();
  for (const o of without.objects) delete o.level;
  assert.ok(validate(without).errors.some((x) => x.includes("st goes up from common to hallway") && x.includes("has no levels")));
  const unknown = inn(LEVELS);
  unknown.objects[3].level = "attic";
  assert.ok(validate(unknown).errors.some((x) => x.includes("level attic is not one of inn's")));
  const missing = inn(LEVELS);
  delete missing.objects[2].level;
  assert.ok(validate(missing).errors.some((x) => x.includes("common: no level")));
  const twice = inn({ levels: [{ key: "ground", name: "A" }, { key: "ground", name: "B" }, { key: "upper", name: "C" }] });
  assert.ok(validate(twice).errors.some((x) => x.includes("the key ground is there twice")));
  const upside = inn({ levels: [{ key: "upper", name: "Upstairs" }, { key: "ground", name: "Ground floor" }] });
  assert.ok(validate(upside).errors.some((x) => x.includes("st: goes up from common (level ground) to hallway, on a lower level")));
  const stray = inn(LEVELS);
  stray.objects[0].level = "ground";
  stray.objects[1].level = "ground";
  assert.ok(validate(stray).errors.some((x) => x.includes("inn: level without origin")));
});

test("levels (0.8): a portal joins any two levels", () => {
  const portal = { id: "pt", type: "passage", nature: "portal", a: "hallway", b: "common", side_a: { direction: "in" }, side_b: { direction: "in" } };
  assert.deepEqual(validate(inn(LEVELS, [portal])).errors, []);
});

test("an unreachable room is an error from 0.8, a warning before", () => {
  const lost = { id: "lost", type: "location", parent: "inn", origin: { x: 5, y: 0 }, shape: "..", level: "ground" };
  assert.ok(validate(inn(LEVELS, [lost])).errors.some((x) => x.includes("lost: no passage reaches it")));
  const old = world([{ id: "v", type: "location" }, { id: "inn", type: "location", parent: "v", access: "passages" }, { id: "lost", type: "location", parent: "inn" }], "0.7");
  const r = validate(old);
  assert.ok(r.warnings.some((x) => x.includes("lost: no passage reaches it")));
  assert.ok(!r.errors.some((x) => x.includes("lost: no passage reaches it")));
});

test("entry and site (0.9)", () => {
  assert.deepEqual(validate(inn({ ...LEVELS, entry: "common", site: "castle" })).errors, []);
  const e = validate(inn({ ...LEVELS, entry: "village" })).errors;
  assert.ok(e.some((x) => x.includes("inn.entry: village is not a location within inn")), e.join("\n"));
  assert.ok(validate(inn({ ...LEVELS, entry: "nowhere" })).errors.some((x) => x.includes("inn.entry -> unknown id nowhere")));
  const old = inn({ ...LEVELS, site: "village" });
  old.version = "0.8";
  assert.ok(validate(old).errors.some((x) => x.includes("site needs version 0.9")));
});

test("a site on one cell (0.9): an origin without shape, its own grid, one cell for overlap", () => {
  const vale = (town) => world([
    { id: "vale", type: "location", grid: { size: 1, unit: "mi" } },
    { id: "road", type: "location", parent: "vale", origin: { x: 0, y: 0 }, shape: "..A\n>...", legend: { A: "gate" } },
    { id: "town", type: "location", parent: "vale", site: "village", grid: { size: 5, unit: "ft" }, entry: "street", ...town },
    { id: "street", type: "location", parent: "town", origin: { x: 0, y: 0 }, shape: "...." },
    { id: "gate", type: "passage", nature: "road", a: "road", b: "street", side_b: { direction: "w" } },
  ]);
  assert.deepEqual(validate(vale({ origin: { x: 3, y: 0 } })).errors, []);
  const e = validate(vale({ origin: { x: 1, y: 1 } })).errors;
  assert.ok(e.some((x) => x.includes("overlap at 1,1")), e.join("\n"));
  const old = vale({ origin: { x: 3, y: 0 } });
  old.version = "0.8";
  assert.ok(validate(old).errors.some((x) => x.includes("town: origin without shape")));
});

test("unbounded places (0.10): reached from neighbour to neighbour", () => {
  const fields = (vale = {}) => world([
    { id: "vale", type: "location", access: "passages", bounded: false, ...vale },
    { id: "gate", type: "location", parent: "vale", origin: { x: 0, y: 4 }, shape: ".\n>" },
    { id: "a", type: "location", parent: "vale", origin: { x: 0, y: 0 }, shape: "..\n>.." },
    { id: "b", type: "location", parent: "vale", origin: { x: 2, y: 0 }, shape: "..\n>..", ground: "forest" },
    { id: "c", type: "location", parent: "vale", origin: { x: 4, y: 0 }, shape: ".:\n>..", terrain: { ":": "impassable" }, ground: "hills" },
    { id: "road", type: "passage", nature: "road", a: "gate", b: "a", side_a: { direction: "n" }, side_b: { direction: "s" } },
  ], "0.10");
  assert.deepEqual(validate(fields()).errors, []);
  // bounded, b and c are no longer reached
  const e = validate(fields({ bounded: true })).errors;
  assert.ok(e.some((x) => x.includes("b: no passage reaches it")), e.join("\n"));
  assert.ok(e.some((x) => x.includes("c: no passage reaches it")), e.join("\n"));
  // the attributes and the terrain need 0.10
  const old = fields();
  old.version = "0.9";
  const oe = validate(old).errors;
  assert.ok(oe.some((x) => x.includes("bounded needs version 0.10")), oe.join("\n"));
  assert.ok(oe.some((x) => x.includes("ground needs version 0.10")), oe.join("\n"));
  assert.ok(oe.some((x) => x.includes("impassable terrain needs version 0.10")), oe.join("\n"));
  assert.ok(validate(world([{ id: "x", type: "location", ground: "lava" }], "0.10")).errors.length);
});

test("kinds of ground (0.11)", () => {
  const w = (kinds, objects, version = "0.19") => ({ format: "openworld", version, world: { title: "t", kinds }, objects });
  const root = (extra) => ({ id: "root", type: "location", name: "Root", ...extra });
  const ok = validate(w({ "ice-shelf": { name: "Ice shelf", moves: "difficult", color: "#dfeef5" }, forest: { moves: "impassable" } },
    [root({ ground: "ice-shelf" }), { id: "wood", type: "location", name: "Wood", parent: "root", ground: "forest" }]));
  assert.deepEqual(ok.errors, []);
  // an unknown kind, in ground or terrain
  const unknown = validate(w(undefined, [root({ ground: "lava" })])).errors;
  assert.ok(unknown.some((x) => x.includes("lava is not a kind of ground of this world")), unknown.join("\n"));
  const cell = validate(w({ lava: { moves: "impassable" } }, [root({ shape: "..L\n", terrain: { L: "lava" } }), ])).errors;
  assert.deepEqual(cell, []);
  const cell2 = validate(w(undefined, [root({ shape: "..L\n", terrain: { L: "lava" } })])).errors;
  assert.ok(cell2.some((x) => x.includes("terrain.L: lava")), cell2.join("\n"));
  // a new kind says how it moves; a built-in one need not
  const nomoves = validate(w({ lava: { name: "Lava" }, forest: { color: "#113311" } }, [root()])).errors;
  assert.ok(nomoves.some((x) => x.includes("world.kinds.lava")), nomoves.join("\n"));
  assert.ok(!nomoves.some((x) => x.includes("world.kinds.forest")), nomoves.join("\n"));
  // a bad colour or way of moving fails the schema
  assert.ok(validate(w({ lava: { moves: "fly" } }, [root()])).errors.length);
  assert.ok(validate(w({ lava: { moves: "open", color: "red" } }, [root()])).errors.length);
  // kinds need 0.11; a 0.10 world keeps the closed lists
  assert.ok(validate(w({ lava: { moves: "open" } }, [root()], "0.10")).errors.some((x) => x.includes("world.kinds needs version 0.11")));
  assert.ok(validate(w(undefined, [root({ ground: "forest" })], "0.10")).errors.length === 0);
  assert.ok(validate(w(undefined, [root({ ground: "deep-water" })], "0.10")).errors.some((x) => x.includes("of version 0.10")));
});

test("a passage's length (0.13)", () => {
  const r = { id: "r", type: "location", name: "R" };
  const a = { id: "a", type: "location", name: "A", parent: "r" }, b = { id: "b", type: "location", name: "B", parent: "r" };
  const p = { id: "p", type: "passage", a: "a", b: "b", length: "1½ miles", side_a: { direction: "in" }, side_b: { direction: "out" } };
  assert.deepEqual(validate(world([r, a, b, p])).errors, []);
  assert.ok(validate(world([r, a, b, p], "0.12")).errors.some((e) => e.includes("length needs version 0.13")));
});

test("groups, footprints and unnamed places (0.12)", () => {
  const vale = { id: "vale", type: "location", name: "Vale", bounded: false, shape: "....\n>....\n....\n>....\n" };
  const wood = { id: "wood", type: "location", name: "The Wood", parent: "vale", group: true, ground: "forest" };
  const w1 = { id: "w1", type: "location", parent: "wood", shape: "..\n>", origin: { x: 0, y: 0 } };
  const w2 = { id: "w2", type: "location", parent: "wood", shape: ">..", origin: { x: 0, y: 1 } };
  const town = { id: "town", type: "location", name: "Town", parent: "vale", site: "town", origin: { x: 2, y: 2 }, footprint: "..\n>.", bounded: true };
  const ok = validate(world([vale, wood, w1, w2, town]));
  assert.deepEqual(ok.errors, []);
  assert.deepEqual(ok.warnings, []);
  // parts of a group are on the map: they overlap what else is placed there
  const field = { id: "field", type: "location", name: "Field", parent: "vale", shape: ".", origin: { x: 1, y: 0 } };
  assert.ok(validate(world([vale, wood, w1, w2, field])).errors.some((e) => e.includes("overlap")));
  // a group has no shape or origin, and at least one part
  assert.ok(validate(world([vale, { ...wood, shape: "." }, w1])).errors.some((e) => e.includes("a group has no shape")));
  assert.ok(validate(world([vale, wood])).errors.some((e) => e.includes("at least one part")));
  // a footprint in one piece, of "." only, on a site with an origin
  assert.ok(validate(world([vale, { ...town, footprint: ".\n>\n." }])).errors.some((e) => e.includes("not in one piece")));
  assert.ok(validate(world([vale, { ...town, footprint: "x." }])).errors.some((e) => e.includes("only \".\"")));
  assert.ok(validate(world([vale, { ...town, site: undefined }])).errors.some((e) => e.includes("footprint needs a site")));
  // an unnamed place outside a named group is a warning
  assert.ok(validate(world([vale, { ...field, name: undefined }])).warnings.some((w) => w.includes("field: no name")));
  // groups and footprints need 0.12
  assert.ok(validate(world([vale, wood, w1], "0.11")).errors.some((e) => e.includes("group needs version 0.12")));
});

test("maps that join up with themselves (0.14)", () => {
  const root = (surface, more = {}) => ({ id: "w", type: "location", name: "W", bounded: false, surface, ...more });
  const at = (id, x, y, shape) => ({ id, type: "location", name: id, parent: "w", origin: { x, y }, shape });
  const errs = (objects, version) => validate(world(objects, version)).errors;
  const round = { form: "cylinder", width: 6 }, ball = { form: "sphere", divisions: 2 };
  const row = "...\n>";
  assert.deepEqual(errs([root(round), at("a", 0, 0, row), at("b", 3, 0, row)]), []);
  assert.deepEqual(errs([root(round), at("a", 5, 0, row)]), [], "a place across the join is written in one piece");
  assert.ok(errs([root(round), at("a", 0, 0, row), at("b", 5, 0, row)]).some((e) => e.includes("overlap")));
  assert.ok(errs([root(round), at("a", 0, 0, "........\n>")]).some((e) => e.includes("drawn twice")));
  assert.ok(errs([root(round), at("a", 0, 0, "...")]).some((e) => e.includes("not drawn in hexes")));
  assert.deepEqual(errs([root(ball), at("pole", 1, 0, ".\n>"), at("ring", 0, 1, ">. . . . .")]), []);
  assert.ok(errs([root(ball), at("a", 0, 0, row)]).some((e) => e.includes("no cell at 0,0 2,0")));
  assert.ok(errs([root(ball, { orientation: { up: "e" } }), at("pole", 1, 0, ".\n>")]).some((e) => e.includes("north is up")));
  assert.ok(errs([root(round), at("a", 0, 0, row)], "0.13").some((e) => e.includes("surface needs version 0.14")));
  for (const s of [{ form: "cylinder" }, { form: "sphere", width: 4 }, { form: "torus" }, { form: "sphere", divisions: 0 }]) assert.ok(errs([root(s)]).some((e) => e.startsWith("schema")), JSON.stringify(s));
});

test("encounters on a journey (0.15)", () => {
  const root = { id: "root", type: "location", name: "Root" };
  const table = (id, travel, more = {}) => ({ id, type: "encounter-table", parent: "root", die: "d6", entries: [{ range: 1, text: "a" }], ...(travel === undefined ? {} : { travel }), ...more });
  const run = (objects, version) => validate(world([root, ...objects], version));
  const errs = (objects, version) => run(objects, version).errors;
  const clean = { errors: [], warnings: [] };
  assert.deepEqual(run([table("t", { hours: 4, chance: "1 in 6" })]), clean);
  assert.deepEqual(run([table("t", { hours: 0.5 })]), clean, "without chance");
  assert.deepEqual(run([table("t", { hours: 2, chance: "6 in 6" }, { mode: "sequence", die: undefined })]), clean, "in sequence mode");
  // rule 20
  assert.deepEqual(errs([table("t", { hours: 4, chance: "7 in 6" })]), ['t.travel.chance: "7 in 6" needs 1 <= n <= m']);
  // the schema: the form, hours above 0, unknown keys
  for (const t of [{ hours: 4, chance: "one in six" }, { hours: 4, chance: "1 in 0" }, { hours: 4, chance: "0 in 6" }, { hours: 0 }, { hours: -1 }, { chance: "1 in 6" }, { hours: 4, days: 1 }])
    assert.ok(errs([table("t", t)]).some((e) => e.startsWith("schema")), JSON.stringify(t));
  // through from: one error for the template, none more for its instances; the instance inherits travel
  const tpl = { id: "tpl", type: "encounter-table", template: true, die: "d6", entries: [{ range: 1, text: "a" }], travel: { hours: 4, chance: "5 in 4" } };
  const inst = { id: "t", type: "encounter-table", parent: "root", from: "tpl" };
  assert.deepEqual(errs([tpl, inst]), ['tpl.travel.chance: "5 in 4" needs 1 <= n <= m']);
  assert.deepEqual(run([{ ...tpl, travel: { hours: 4, chance: "1 in 6" } }, inst]), clean);
  // warning 9: two tables with travel in one place, one inherited through from, one written
  const two = run([{ ...tpl, travel: { hours: 4 } }, inst, table("u", { hours: 2 })]);
  assert.deepEqual(two.errors, []);
  assert.deepEqual(two.warnings, ["root: 2 encounter tables with travel (t, u); the first, t, counts"]);
  assert.deepEqual(run([table("t", { hours: 4 }), table("u")]).warnings, [], "one with travel, one without");
  assert.deepEqual(run([table("t", { hours: 4 }), { ...table("u", { hours: 4 }), parent: "r2" }, { id: "r2", type: "location", name: "R2", parent: "root" }]).warnings, [], "tables in two places");
  // an older version
  assert.ok(errs([table("t", { hours: 4 })], "0.14").some((e) => e.includes("t: travel needs version 0.15, the world says 0.14")));
  assert.ok(validate(world([root], "0.14")).warnings.some((w) => w.includes("implements 0.19")));
});

const example = (f) => JSON.parse(fs.readFileSync(new URL(`./fixtures/${f}.owf`, import.meta.url), "utf8"));

test("the crypt validates clean (0.19)", () => {
  const owf = example("crypt");
  assert.equal(owf.version, "0.19");
  assert.deepEqual(validate(owf), { errors: [], warnings: [] });
});

test("the other examples are at 0.19 too", () => {
  for (const f of ["brackenford", "morgansfort"]) {
    const owf = example(f);
    assert.equal(owf.version, "0.19");
    assert.deepEqual(validate(owf), { errors: [], warnings: [] }, f);
  }
  // the 0.18 versions are kept: no error, and the version warning
  const old = JSON.parse(fs.readFileSync(new URL("./fixtures/old/brackenford.owf", import.meta.url), "utf8"));
  assert.deepEqual(validate(old), { errors: [], warnings: ["version 0.18: this checker implements 0.19"] });
});

test("light (0.15)", () => {
  const root = { id: "root", type: "location", name: "Root" };
  const src = (light, type = "fixture", more = {}) => ({ id: "f", type, parent: "root", ...(type === "fixture" ? {} : { items: [{ name: "x" }] }), light, ...more });
  const run = (objects, version) => validate(world([root, ...objects], version));
  const errs = (objects, version) => run(objects, version).errors;
  const clean = { errors: [], warnings: [] };
  for (const l of [{ source: "candle" }, { bright: 5 }, { dim: 20 }, { source: "lamp", dim: 60, unit: "m", lit: false, fixed: true }, { source: "torch", bright: 20, dim: 20 }]) {
    assert.deepEqual(run([src(l)]), clean, JSON.stringify(l));
    assert.deepEqual(run([src(l, "loot")]), clean, `loot ${JSON.stringify(l)}`);
  }
  assert.deepEqual(validate(world([{ ...root, light: "dim" }])), clean, "a location says how lit it is");
  // rule 21, with the usual reaches
  assert.deepEqual(errs([src({ source: "candle", bright: 30 })]), ["f.light: dim 10 ft (the usual dim of a candle) is less than bright 30 ft (written); dim is at least bright"]);
  assert.deepEqual(errs([src({ bright: 30, dim: 10 }, "loot")]), ["f.light: dim 10 ft (written) is less than bright 30 ft (written); dim is at least bright"]);
  assert.deepEqual(errs([src({ source: "lamp", dim: 10 })]), ["f.light: dim 10 ft (written) is less than bright 15 ft (the usual bright of a lamp); dim is at least bright"]);
  assert.deepEqual(errs([src({ dim: 10 })]), [], "without source, bright is 0");
  // in metres: the usual reaches are in feet, the reaches written are in the unit
  assert.deepEqual(errs([src({ source: "torch", bright: 15, unit: "m" })]), ["f.light: dim 12.2 m (40 ft) (the usual dim of a torch) is less than bright 15 m (49.2 ft) (written); dim is at least bright"]);
  assert.deepEqual(errs([src({ source: "torch", bright: 10, unit: "m" })]), [], "10 m is 32.8 ft");
  assert.deepEqual(errs([src({ source: "torch", bright: 12.192, unit: "m" })]), [], "40 ft in metres, rounding tolerated");
  assert.deepEqual(errs([src({ bright: 10, dim: 6, unit: "m" })]), ["f.light: dim 6 m (19.7 ft) (written) is less than bright 10 m (32.8 ft) (written); dim is at least bright"]);
  assert.deepEqual(errs([src({ bright: 6, dim: 10, unit: "m" })]), []);
  // a template is reported once, not once per instance
  const tpl = { id: "tpl", type: "fixture", template: true, light: { source: "candle", bright: 30 } };
  assert.deepEqual(errs([tpl, { id: "a", type: "fixture", parent: "root", from: "tpl" }, { id: "b", type: "fixture", parent: "root", from: "tpl" }]),
    ["tpl.light: dim 10 ft (the usual dim of a candle) is less than bright 30 ft (written); dim is at least bright"]);
  // a wrong value: one clear message
  assert.deepEqual(errs([src("sunny")]), ["schema: f.light: must be an object { source, bright, dim, unit, lit, fixed }"]);
  assert.deepEqual(errs([src({})]), ["schema: f.light: needs a source, a bright or a dim"]);
  assert.deepEqual(errs([src({ source: "sun" })]), ["schema: f.light.source: must be one of candle, torch, lamp, lantern, brazier, fireplace, campfire"]);
  assert.deepEqual(validate(world([{ ...root, light: "sunny" }])).errors, ["schema: root.light: must be one of bright, dim, dark, daylight"]);
  for (const l of [{ source: "candle", colour: "red" }, { bright: -1 }, { bright: "5" }, { source: "candle", lit: "yes" }]) assert.ok(errs([src(l)]).some((e) => e.startsWith("schema")), JSON.stringify(l));
  // older versions
  assert.ok(errs([src({ source: "candle" })], "0.14").some((e) => e.includes("f: light needs version 0.15, the world says 0.14")));
  assert.ok(validate(world([{ ...root, light: "dim" }], "0.14")).errors.some((e) => e.includes("root: light needs version 0.15, the world says 0.14")));
});

test("several things in one cell (0.16)", () => {
  const root = { id: "root", type: "location", name: "Root" };
  const room = (legend, shape = "...\n..X", extra = {}) => ({ id: "room", type: "location", name: "Room", parent: "root", shape, legend, ...extra });
  const east = { id: "east-door", type: "passage", a: "room", b: "root", side_a: { direction: "e" }, side_b: { direction: "w" } };
  const south = { id: "south-door", type: "passage", a: "room", b: "root", side_a: { direction: "s" }, side_b: { direction: "n" } };
  const pit = { id: "pit", type: "fixture", name: "Pit", parent: "room" };
  const run = (objects, version) => validate(world([root, ...objects], version));
  const errs = (objects, version) => run(objects, version).errors;

  // a list of two exits in one corner, and a trap in a door's cell: valid
  assert.deepEqual(run([room({ X: ["east-door", "south-door"] }), east, south]), { errors: [], warnings: [] });
  assert.deepEqual(run([room({ X: ["east-door", "pit"] }), east, pit]).errors, []);

  // rule 7: an id under two keys, twice in one list, in a list of one
  assert.ok(errs([room({ A: "pit", B: "pit" }, "...\n.AB"), pit]).includes("room: two glyphs stand for pit"));
  // from 0.16 an id may be under several keys when one of the values is a list
  assert.deepEqual(errs([room({ P: "pit", X: ["east-door", "pit"] }, "..P\n.PX"), east, pit]), []);
  assert.deepEqual(errs([room({ X: ["east-door", "pit"], Y: ["pit", "south-door"] }, "..X\n.YX"), east, south, pit]), []);
  assert.ok(errs([room({ P: "pit", X: ["east-door", "pit"] }, "..P\n.PX"), east, pit], "0.15").some((e) => e.includes("is a list")));
  assert.ok(errs([room({ X: ["pit", "pit"] }), pit]).some((e) => e === 'room: legend "X" names pit twice'));
  assert.ok(errs([room({ X: ["pit"] }), pit]).some((e) => e.includes("fewer than two ids")));
  // rule 8: each id of a list
  assert.ok(errs([room({ X: ["pit", "nowhere"] }), pit]).some((e) => e.includes("unknown id nowhere")));
  assert.ok(errs([room({ X: ["pit", "root"] }), pit]).some((e) => e.includes("legend \"X\" -> root, which is neither")));
  const far = { id: "far", type: "passage", a: "root", b: "root2" };
  assert.ok(errs([room({ X: ["pit", "far"] }), pit, far, { id: "root2", type: "location", parent: "root" }]).some((e) => e.includes("legend \"X\" -> far, which is neither")));
  // a passage seen in a list is in the legend
  assert.deepEqual(run([room({ X: ["east-door", "south-door"] }), east, south]).warnings, []);
  assert.ok(run([room({ X: "pit" }), pit, east]).warnings.some((w) => w.includes("passage east-door is not in the legend")));

  // before 0.16, no list
  assert.ok(errs([room({ X: ["east-door", "pit"] }), east, pit], "0.15").some((e) => e === 'room: legend "X" is a list, which needs version 0.16, the world says 0.15'));
  assert.deepEqual(errs([room({ X: "pit" }), pit], "0.15"), []);

  // warning 10: two passages of one list on the same side of the same cell
  const north2 = { ...south, side_a: { direction: "e" } };
  assert.ok(run([room({ X: ["east-door", "south-door"] }), east, north2]).warnings.some((w) => w.includes("east-door and south-door are on the same side (e) of the same cell")));
  assert.deepEqual(run([room({ X: ["east-door", "pit"] }), east, pit]).warnings, []);
});

test("the spec's room 23: a door and its trap in one cell (0.16)", () => {
  const owf = JSON.parse(fs.readFileSync(new URL("./fixtures/morgansfort.owf", import.meta.url), "utf8"));
  const room = owf.objects.find((o) => o.id === "nd-23");
  assert.deepEqual(room.legend, { D: ["nd-23-door", "nd-23-door-trap"] });
  assert.deepEqual(validate(owf), { errors: [], warnings: [] });
});

test("the day (0.17, rule 22)", () => {
  const w = (day, version) => ({ ...world([{ ...room, name: "R" }], version), world: { title: "t", day } });
  assert.deepEqual(validate(w({ dawn: "05:30", dusk: "21:30" })), { errors: [], warnings: [] });
  assert.deepEqual(validate(w({ dusk: "07:00" })).errors, []);
  assert.ok(validate(w({ dawn: "19:00" })).errors.some((e) => e.includes("world.day: dawn 19:00 is not before dusk 18:00")));
  assert.ok(validate(w({ dawn: "06:00", dusk: "06:00" })).errors.some((e) => e.includes("is not before dusk")));
  assert.ok(validate(w({ dawn: "6am" })).errors.some((e) => e.startsWith("schema:")));
  assert.ok(validate(w({ dawn: "05:00" }, "0.16")).errors.some((e) => e === "world.day needs version 0.17, the world says 0.16"));
});

test("a game's copy (0.17, rule 23 and rule 3)", () => {
  const sha = "a".repeat(64);
  const game = (of = { title: "t", version: "0.17", sha256: sha }) => ({ of, applied: 0 });
  const w = (objects, g) => ({ ...world(objects), world: { title: "t", ...(g ? { game: g } : {}) } });
  const root = { ...room, name: "R" };
  const goblin = { id: "g", type: "mob", creatures: [{ name: "goblin", count: 2 }] };
  // at large only in a game's copy
  assert.deepEqual(validate(w([root, goblin, { id: "n", type: "npc", name: "N" }], game())), { errors: [], warnings: [] });
  const e = validate(w([root, goblin])).errors;
  assert.ok(e.some((x) => x.startsWith("g has no parent")), e.join("\n"));
  // a loot that is gone (rules 3 and 23, from 0.19): in a game's copy, never in a world as prepared
  const gone = { id: "l", type: "loot", items: [{ name: "x" }] };
  assert.deepEqual(validate(w([root, gone], game())), { errors: [], warnings: [] });
  assert.ok(validate(w([root, gone])).errors.some((x) => x.startsWith("l has no parent")));
  assert.ok(validate({ ...w([root, gone], game()), version: "0.18" }).errors.some((x) => x.startsWith("l has no parent")));
  // game on a location, a bad hash
  assert.ok(validate(w([{ ...root, game: game() }])).errors.some((x) => x.includes("r: game belongs on the world, not on a location")));
  assert.ok(validate(w([root], game({ title: "t", version: "0.17", sha256: "ABC" }))).errors.some((x) => x.includes("world.game.of.sha256 is 64 lowercase hexadecimal digits")));
  assert.ok(validate({ ...w([root], game()), version: "0.16" }).errors.some((x) => x === "world.game needs version 0.17, the world says 0.16"));
});

test("the attributes of 0.17 need 0.17 (rule 24)", () => {
  const root = { ...room, name: "R" };
  const things = [
    ["taken", { id: "l", type: "loot", parent: "r", items: [{ name: "x" }], taken: true }],
    ["alive", { id: "m", type: "mob", parent: "r", creatures: [{ name: "rat" }], alive: false }],
    ["captured", { id: "m", type: "mob", parent: "r", creatures: [{ name: "rat" }], captured: true }],
    ["happened", { id: "e", type: "event", parent: "r", trigger: "t", repeat: "once", happened: true }],
    ["used", { id: "t", type: "encounter-table", parent: "r", mode: "sequence", entries: [{ text: "a" }], used: [0] }],
  ];
  for (const [k, o] of things) {
    assert.deepEqual(validate(world([root, o])).errors, [], k);
    assert.ok(validate(world([root, o], "0.16")).errors.some((e) => e === `${o.id}: ${k} needs version 0.17, the world says 0.16`), k);
  }
  const mob = (attitude) => ({ id: "m", type: "mob", parent: "r", creatures: [{ name: "rat" }], attitude });
  assert.ok(validate(world([root, mob("hostile")], "0.16")).errors.some((e) => e === "m: attitude on a mob needs version 0.17, the world says 0.16"));
  const npc = (attitude) => ({ id: "n", type: "npc", parent: "r", name: "N", attitude });
  assert.deepEqual(validate(world([root, npc("friendly")], "0.16")).errors, []);
  assert.ok(validate(world([root, npc("allied")], "0.16")).errors.some((e) => e === "n: attitude allied needs version 0.17, the world says 0.16"));
  assert.ok(validate(world([root, npc("wary")], "0.16")).errors.some((e) => e.includes("attitude wary needs version 0.17")));
});

test("conscious needs 0.18 (rule 25)", () => {
  const root = { ...room, name: "R" };
  const things = [
    { id: "m", type: "mob", parent: "r", creatures: [{ name: "rat" }], conscious: false },
    { id: "n", type: "npc", parent: "r", name: "N", conscious: false },
  ];
  for (const o of things) {
    assert.deepEqual(validate(world([root, o])).errors, [], o.id);
    for (const v of ["0.17", "0.16"]) assert.ok(validate(world([root, o], v)).errors.some((e) => e === `${o.id}: conscious needs version 0.18, the world says ${v}`), `${o.id} ${v}`);
  }
  assert.ok(validate(world([root, { ...things[0], conscious: "no" }])).errors.length > 0);
  assert.ok(validate(world([root, { id: "l", type: "loot", parent: "r", items: [{ name: "x" }], conscious: true }])).errors.length > 0);
});

test("used entries of a sequence table (0.17, rule 24)", () => {
  const root = { ...room, name: "R" };
  const table = (used, more = {}) => ({ id: "t", type: "encounter-table", parent: "r", mode: "sequence", entries: [{ text: "a" }, { text: "b" }], used, ...more });
  const errs = (objects) => validate(world([root, ...objects])).errors;
  assert.deepEqual(errs([table([0, 1])]), []);
  assert.deepEqual(errs([table([])]), []);
  assert.ok(errs([table([0, 0])]).some((e) => e === "t.used: index 0 is there twice"));
  assert.ok(errs([table([2])]).some((e) => e === "t.used: index 2 is out of range, the table has 2 entries"));
  assert.ok(errs([table([0], { mode: "roll", die: "d6", entries: [{ range: 1, text: "a" }] })]).some((e) => e === "t.used: only a table in sequence mode has used entries"));
  // entries come from the template once `from` is resolved
  const tpl = { id: "tpl", type: "encounter-table", template: true, mode: "sequence", entries: [{ text: "a" }, { text: "b" }] };
  assert.deepEqual(errs([tpl, { id: "t", type: "encounter-table", parent: "r", from: "tpl", used: [1] }]), []);
  assert.ok(errs([tpl, { id: "t", type: "encounter-table", parent: "r", from: "tpl", used: [2] }]).some((e) => e.includes("t.used: index 2 is out of range")));
});

// rules 26 to 29 and warning 11 are core's `checkStructure`, called by `lint`; one failing world each
test("the structure of 0.19 (rules 26 to 29, warning 11)", () => {
  const crypt = () => example("crypt");
  const change = (id, f, version) => { const w = crypt(); f(w.objects.find((o) => o.id === id)); if (version) w.version = version; return validate(w); };
  const has = (r, part) => assert.ok(r.errors.some((e) => e.includes(part)), `${part}: ${r.errors.join(" | ")}`);
  // 26: the structure of 0.19 under an older version
  has(change("crypt-groan", () => {}, "0.18"), "crypt-groan: uses the structure of 0.19 under version 0.18");
  // 27: ids and types of what a condition, an effect, a trigger and a target name
  has(change("crypt-groan", (o) => { o.if = { first_visit: "nowhere" }; }), "nowhere, which does not exist");
  has(change("crypt-groan", (o) => { o.then = [{ do: "open", passage: "ogre" }]; }), "ogre, a mob, where a passage is needed");
  // 28: an attribute that the type of the object does not have
  has(change("crypt-groan", (o) => { o.if = { object: "brazier", alive: false }; }), "brazier is a fixture, which has no alive");
  const again = crypt();
  again.objects.find((o) => o.id === "altars-curse").repeat = "each";
  again.objects.find((o) => o.id === "crypt-groan").if = { object: "altars-curse", happened: true };
  has(validate(again), "altars-curse can happen again");
  // 29: a fail without a check, a target outside the place, an action named twice
  has(change("crypt-groan", (o) => { o.fail = [{ do: "show", text: "x" }]; }), "a fail without a check");
  has(change("hall", (o) => { o.on.listen[0].target = "vault"; }), "is not in the place");
  has(change("lever", (o) => { o.actions.push({ ...o.actions[0] }); }), "two actions named Pull the lever");
  // warning 11: an effect that can never apply
  const w = crypt();
  w.objects.find((o) => o.id === "ossuary-arch").nature = "opening";
  w.objects.find((o) => o.id === "crypt-groan").then = [{ do: "close", passage: "ossuary-arch" }];
  const r = validate(w);
  assert.deepEqual(r.errors, []);
  assert.ok(r.warnings.some((x) => x.startsWith("crypt-groan:")), r.warnings.join(" | "));
});

test("a trap's fail needs a save (rule 29)", () => {
  const root = { ...room, name: "R" };
  const trap = { id: "t", type: "trap", parent: "r", trigger: "a step", effect: "a snare", fail: [{ do: "show", text: "x" }] };
  assert.ok(validate(world([root, trap])).errors.length > 0);
  assert.deepEqual(validate(world([root, { ...trap, save: { skill: "Dexterity", dc: 12 } }])).errors, []);
});
