#!/usr/bin/env node
// openworld-validator <world.owf | yaml folder> [--out world.owf] [--json] [--quiet]
import fs from "node:fs";
import path from "node:path";
import { validateFolder, validateOwf, VERSIONS } from "../src/node.js";

const args = process.argv.slice(2);
const flag = (f) => { const i = args.indexOf(f); if (i < 0) return false; args.splice(i, 1); return true; };
const option = (f) => { const i = args.indexOf(f); if (i < 0) return null; const v = args[i + 1]; args.splice(i, 2); return v; };
const json = flag("--json"), quiet = flag("--quiet"), out = option("--out");
if (flag("--version")) { console.log(JSON.parse(fs.readFileSync(new URL("../package.json", import.meta.url), "utf8")).version); process.exit(0); }
const target = args[0];
if (!target || flag("--help") || flag("-h")) {
  console.log(`usage: openworld-validator <world.owf | yaml folder> [--out world.owf] [--json] [--quiet]
Checks an OpenWorld Format world against the spec (format ${VERSIONS.join(", ")}): the JSON Schemas,
then every rule of SPEC.md §15. Errors make the exit code 1; warnings do not.
  --out FILE   from a YAML folder, also write its .owf file
  --json       print { errors, warnings } as JSON
  --quiet      print only errors and the summary`);
  process.exit(target ? 0 : 2);
}
if (!fs.existsSync(target)) { console.error(`${target}: no such file or folder`); process.exit(2); }

const folder = fs.statSync(target).isDirectory();
const r = folder ? validateFolder(target) : validateOwf(target);
if (json) console.log(JSON.stringify({ errors: r.errors, warnings: r.warnings }, null, 2));
else {
  if (folder && r.world) console.log(`${r.files} YAML files, ${r.world.objects.length} objects`);
  for (const e of r.errors) console.log(`ERROR    ${e}`);
  if (!quiet) for (const w of r.warnings) console.log(`warning  ${w}`);
  console.log(r.errors.length ? `${r.errors.length} error(s), ${r.warnings.length} warning(s)` : `OK, ${r.warnings.length} warning(s)`);
}
if (out && folder && r.world) {
  fs.writeFileSync(out, JSON.stringify(r.world, null, 2) + "\n");
  if (!json) console.log(`wrote ${path.relative(process.cwd(), path.resolve(out))}`);
}
process.exit(r.errors.length ? 1 : 0);
