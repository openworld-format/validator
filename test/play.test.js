// Play files: the schema, the world they name, and the log replayed on it (PLAY.md).
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { execFileSync, spawnSync } from "node:child_process";
import { validatePlay } from "../src/index.js";
import { validatePlayFile } from "../src/node.js";

const dir = new URL("./fixtures/", import.meta.url);
const path = (f) => new URL(f, dir).pathname;
const bytes = fs.readFileSync(path("brackenford.owf"));
const world = JSON.parse(bytes);
const play = () => JSON.parse(fs.readFileSync(path("brackenford.play.json"), "utf8"));
const run = (p, w = world, b = bytes) => validatePlay(p, w, { bytes: b });

test("the brackenford play file is valid", () => {
  assert.deepEqual(run(play()), { errors: [], warnings: [] });
  assert.deepEqual(validatePlayFile(path("brackenford.play.json"), path("brackenford.owf")), { errors: [], warnings: [] });
});

test("without the world, only the schema is checked, with a warning", () => {
  const r = validatePlay(play(), null);
  assert.deepEqual(r.errors, []);
  assert.equal(r.warnings.length, 1);
  assert.ok(validatePlay(play(), world).warnings.some((w) => w.includes("SHA-256 of the world was not checked")));
});

test("a bad schema", () => {
  const p = play();
  p.log[0] = { do: "teleport", party: "company" };
  assert.deepEqual(run(p).errors, ["schema: play.log.0: not an action of PLAY.md §6"]);
  assert.ok(run({ format: "openworld-play" }).errors.some((e) => e.includes('missing "world"')));
  const q = play();
  q.log.push({ do: "set-attitude", party: "company", target: "x", attitude: "cross" });
  assert.ok(run(q).errors.some((e) => e.includes("play.log.") && e.includes("attitude") && e.includes("must be one of")), run(q).errors.join("\n"));
  assert.ok(run(q).errors.length <= 2, run(q).errors.join("\n"));
});

test("a wrong hash, title or version", () => {
  const p = play();
  p.world.sha256 = "0".repeat(64);
  assert.ok(run(p).errors.some((e) => e.startsWith("replay: ") && e.includes("world:") && e.includes("SHA-256")), run(p).errors.join("\n"));
  // other bytes of the same world
  assert.ok(run(play(), world, Buffer.from(`${bytes}\n`)).errors.some((e) => e.includes("SHA-256")));
  const t = play();
  t.world.title = "Elsewhere";
  assert.ok(run(t).errors.some((e) => e.includes("the log is for Elsewhere")));
  const v = play();
  v.world.version = "0.17";
  assert.ok(run(v).errors.some((e) => e.includes("the log is for Brackenford 0.17")));
});

test("the first action that does not apply is named", () => {
  const p = play();
  p.log.splice(2, 0, { do: "open", party: "company", passage: "no-such-passage" });
  const { errors } = run(p);
  assert.equal(errors.length, 1);
  assert.match(errors[0], /^replay: log\[2\] \(action 3\): [a-z-]+: /);
  const q = play();
  q.log[1] = { do: "go", party: "nobody", to: "bf-cave-pool", minutes: 15 };
  assert.match(run(q).errors[0], /^replay: log\[1\] \(action 2\)/);
});

test("an added object follows the world schema", () => {
  const p = play();
  const at = p.log.findIndex((a) => a.do === "form") + 1;
  p.log.splice(at, 0, { do: "add", party: "company", object: { id: "loot-new", type: "loot", parent: "bf-cave-mouth", items: [{ name: "coin" }] } });
  assert.deepEqual(run(p).errors, []);
  p.log[at] = { do: "add", party: "company", object: { id: "loot-new", type: "loot", parent: "bf-cave-mouth", items: [{ name: "coin" }], colour: "red" } };
  const { errors } = run(p);
  assert.ok(errors.some((e) => e.startsWith("schema:") && e.includes('unknown attribute "colour"')), errors.join("\n"));
});

test("the actions of play 0.2", () => {
  const at = (p) => p.log.findIndex((a) => a.do === "wait") + 1;
  const withLog = (...actions) => { const p = play(); p.log.splice(at(p), 0, ...actions); return p; };
  // add-character with a party, knock-out and wake
  const ok = withLog(
    { do: "add-character", character: "pia", name: "Pia Marsh", party: "company" },
    { do: "knock-out", party: "company", target: "bf-pool-ooze" },
    { do: "wake", party: "company", target: "bf-pool-ooze" },
    { do: "remove-character", character: "pia" },
  );
  assert.deepEqual(run(ok).errors, []);
  // the schema: party is not for set-characteristics, remove-character takes a character and a note only
  const bad = withLog({ do: "remove-character", character: "pia", party: "company" });
  assert.ok(run(bad).errors.some((e) => e.startsWith("schema:") && e.includes("play.log.") && e.includes('unknown attribute "party"')), run(bad).errors.join("\n"));
  assert.ok(run(withLog({ do: "knock-out", party: "company" })).errors.some((e) => e.startsWith("schema:") && e.includes('missing "target"')));
  // the replay: a party not formed, a character that left, wake of what is not a creature
  assert.match(run(withLog({ do: "add-character", character: "pia", name: "Pia", party: "nobody" })).errors[0], /^replay: log\[\d+\] \(action \d+\)/);
  assert.match(run(withLog({ do: "add-character", character: "pia", name: "Pia", party: "company" }, { do: "remove-character", character: "pia" }, { do: "add-character", character: "pia", name: "Pia again" })).errors[0], /^replay: log\[\d+\]/);
  assert.match(run(withLog({ do: "remove-character", character: "nobody" })).errors[0], /^replay: log\[\d+\]/);
  assert.match(run(withLog({ do: "wake", party: "company", target: "bf-cave-mouth" })).errors[0], /^replay: log\[\d+\]/);
});

test("the forget action of play 0.3", () => {
  const at = (p) => p.log.findIndex((a) => a.do === "wait") + 1;
  const withLog = (...actions) => { const p = play(); p.log.splice(at(p), 0, ...actions); return p; };
  const visited = play().log.find((a) => a.do === "go")?.to;
  assert.ok(visited);
  // a place the party visited, and the forget of it once it has left
  const ok = withLog({ do: "forget", party: "company", target: visited });
  assert.deepEqual(run(ok).errors, []);
  // the schema: target is required, side is a or b, nothing else
  assert.ok(run(withLog({ do: "forget", party: "company" })).errors.some((e) => e.startsWith("schema:") && e.includes('missing "target"')));
  assert.ok(run(withLog({ do: "forget", party: "company", target: visited, side: "c" })).errors.some((e) => e.startsWith("schema:")));
  assert.ok(run(withLog({ do: "forget", party: "company", target: visited, colour: "red" })).errors.some((e) => e.startsWith("schema:") && e.includes('unknown attribute "colour"')));
  // the replay: the party knows nothing of it, or it is a place, with a side
  assert.match(run(withLog({ do: "forget", party: "company", target: "nothing-of-the-kind" })).errors[0], /^replay: log\[\d+\] \(action \d+\)/);
  assert.match(run(withLog({ do: "forget", party: "company", target: "bf-cave-mouth", side: "a" })).errors[0], /^replay: log\[\d+\]/);
});

test("the play versions 0.1, 0.2 and 0.3", () => {
  for (const v of ["0.1", "0.2", "0.3"]) {
    const p = play();
    p.play = v;
    const { errors } = run(p);
    assert.ok(!errors.some((e) => e.includes("play.play") || e.includes('"play"')), `${v}: ${errors.join("\n")}`);
  }
});

test("the command line", () => {
  const cli = new URL("../bin/openworld-validator.js", import.meta.url).pathname;
  const out = execFileSync("node", [cli, path("brackenford.play.json"), "--world", path("brackenford.owf")], { encoding: "utf8" });
  assert.match(out, /^OK, 0 warning\(s\)/);
  const tmp = fs.mkdtempSync(new URL("./", import.meta.url).pathname + "tmp-");
  try {
    const p = play();
    p.world.sha256 = "f".repeat(64);
    const file = `${tmp}/bad.play.json`;
    fs.writeFileSync(file, JSON.stringify(p));
    const r = spawnSync("node", [cli, file, "--world", path("brackenford.owf")], { encoding: "utf8" });
    assert.equal(r.status, 1);
    assert.match(r.stdout, /ERROR    replay: play file: world: the SHA-256/);
    const j = spawnSync("node", [cli, file, "--json"], { encoding: "utf8" });
    assert.equal(j.status, 0);
    assert.equal(JSON.parse(j.stdout).warnings.length, 1);
  } finally { fs.rmSync(tmp, { recursive: true }); }
});

test("the actions of play 0.4: cause, ext, remove of a loot", () => {
  const p = play();
  p.play = "0.4";
  p.characters[0].ext = { "l-auberge": { sheet: 12 } };
  const at = p.log.findIndex((a) => a.do === "form") + 1;
  p.log.splice(at, 0,
    { do: "add-character", party: "company", character: "mira", name: "Mira", ext: { "l-auberge": { sheet: 7 } } },
    { do: "wait", party: "company", minutes: 5, cause: { chain: "c1", by: "bf-cave-mouth" } },
    { do: "remove", party: "company", object: "bf-guards-purse", cause: { chain: "c1", by: "bf-cave-mouth" }, note: "spent" });
  assert.deepEqual(run(p).errors, []);
  // a bad cause, a bad ext and an unknown key on remove are schema errors
  const bad = (a) => { const q = play(); q.log.splice(at, 0, a); return run(q).errors; };
  assert.ok(bad({ do: "wait", party: "company", minutes: 5, cause: { chain: "c1" } }).some((e) => e.startsWith("schema:") && e.includes('missing "by"')));
  assert.ok(bad({ do: "remove", party: "company", object: "bf-guards-purse", cause: { chain: "c1", by: "x", why: "y" } }).some((e) => e.includes('unknown attribute "why"')));
  assert.ok(bad({ do: "remove", party: "company", object: "bf-guards-purse", colour: "red" }).some((e) => e.includes('unknown attribute "colour"')));
  assert.ok(bad({ do: "add-character", party: "company", character: "mira", name: "Mira", ext: { Bad: {} } }).some((e) => e.startsWith("schema:")));
  // what is not a mob, an npc or a loot cannot be removed
  const room = play();
  room.log.splice(at, 0, { do: "remove", party: "company", object: "bf-cave-pool" });
  assert.ok(run(room).errors.some((e) => e.startsWith("replay: ")), run(room).errors.join("\n"));
});

test("old plays of 0.2 and 0.1 still validate", () => {
  assert.equal(play().play, "0.4"); // the spec's example
  assert.deepEqual(run(play()), { errors: [], warnings: [] });
  const old = JSON.parse(fs.readFileSync(path("old/brackenford.play.json"), "utf8")); // 0.2, with the deprecated characteristics
  const oldBytes = fs.readFileSync(path("old/brackenford.owf"));
  assert.equal(old.play, "0.2");
  assert.deepEqual(run(old, JSON.parse(oldBytes), oldBytes), { errors: [], warnings: [] });
  for (const v of ["0.1", "0.3"]) assert.deepEqual(run({ ...old, play: v }, JSON.parse(oldBytes), oldBytes).errors.filter((e) => e.startsWith("schema")), []);
});
