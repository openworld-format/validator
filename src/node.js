// OpenWorld Validator for Node: .owf files and YAML folders (SPEC.md §14).
import fs from "node:fs";
import path from "node:path";
import YAML from "yaml";
import { liftFolder } from "openworld-core";
import { validate, validateFile, validatePlay } from "./index.js";

export * from "./index.js";

/** a YAML folder -> { world, files, errors, warnings }; world is the lifted .owf document */
export function validateFolder(dir) {
  const files = [];
  const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).forEach((e) => {
    const p = path.join(d, e.name);
    if (e.isDirectory()) walk(p); else if (e.name.endsWith(".yaml")) files.push(p);
  });
  walk(dir);
  const errors = [], parsed = [];
  for (const f of files) {
    const rel = path.relative(dir, f).split(path.sep).join("/");
    let data;
    try { data = YAML.parse(fs.readFileSync(f, "utf8")); } catch (err) { errors.push(`${rel}: ${err.message}`); continue; }
    for (const e of validateFile(data)) errors.push(`${rel}: ${e}`);
    parsed.push({ path: rel, data });
  }
  const { world, problems } = liftFolder(parsed);
  errors.push(...problems);
  if (!world) return { world: null, files: files.length, errors, warnings: [] };
  const r = validate(world);
  return { world, files: files.length, errors: [...errors, ...r.errors], warnings: r.warnings };
}

/** an .owf file -> { world, errors, warnings } */
export function validateOwf(file) {
  let world;
  try { world = JSON.parse(fs.readFileSync(file, "utf8")); } catch (err) { return { world: null, errors: [`${file}: ${err.message}`], warnings: [] }; }
  return { world, ...validate(world) };
}

/** a play file and its world (an .owf file) -> { errors, warnings }; the hash is that of the world file's bytes */
export function validatePlayFile(file, worldFile) {
  let play;
  try { play = JSON.parse(fs.readFileSync(file, "utf8")); } catch (err) { return { errors: [`${file}: ${err.message}`], warnings: [] }; }
  if (worldFile === undefined || worldFile === null) return validatePlay(play, null);
  let bytes, world;
  try { bytes = fs.readFileSync(worldFile); world = JSON.parse(bytes.toString("utf8")); } catch (err) { return { errors: [`${worldFile}: ${err.message}`], warnings: [] }; }
  return validatePlay(play, world, { bytes });
}
