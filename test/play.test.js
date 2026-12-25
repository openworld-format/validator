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
  v.world.version = "0.16";
  assert.ok(run(v).errors.some((e) => e.includes("the log is for Brackenford 0.16")));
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
