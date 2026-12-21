// OpenWorld Validator: checks an OpenWorld Format world against the spec (SPEC.md §15).
// No file system here: see "openworld-validator/node" for files and YAML folders.
import Ajv2020 from "ajv/dist/2020.js";
import worldSchema from "../schema/world.schema.json" with { type: "json" };
import fileSchema from "../schema/file.schema.json" with { type: "json" };
import { lint, VERSIONS } from "./lint.js";

export { VERSIONS, worldSchema, fileSchema };

const ajv = new Ajv2020({ strict: false, allErrors: true });
ajv.addSchema(worldSchema, "world.schema.json");
ajv.addSchema(fileSchema, "file.schema.json");
const vWorld = ajv.getSchema("world.schema.json");
const vFile = ajv.getSchema("file.schema.json");

const TYPES = ["location", "passage", "mob", "loot", "clue", "npc", "trap", "fixture", "event", "encounter-table", "service", "document"];
const byType = new Map();
const typeCheck = (type) => {
  if (!byType.has(type)) byType.set(type, ajv.compile({ $ref: `world.schema.json#/$defs/${type}`, unevaluatedProperties: false }));
  return byType.get(type);
};
// ajv's errors in a few words each, without the noise of the branches that were not taken
const say = (errs, where) => [...new Set((errs || []).map((e) => {
  const at = `${where}${e.instancePath}`.replace(/\//g, ".");
  if (e.keyword === "unevaluatedProperties" || e.keyword === "additionalProperties") return `${at}: unknown attribute "${e.params.unevaluatedProperty ?? e.params.additionalProperty}"`;
  // a light source: one message for the three ways it can lack its reach, and for a value that is no object
  if (e.keyword === "required" && at.endsWith(".light") && ["source", "bright", "dim"].includes(e.params.missingProperty)) return `${at}: needs a source, a bright or a dim`;
  if (e.keyword === "type" && at.endsWith(".light") && e.params.type === "object") return `${at}: must be an object { source, bright, dim, unit, lit, fixed }`;
  if (e.keyword === "required") return `${at}: missing "${e.params.missingProperty}"`;
  if (e.keyword === "enum") return `${at}: must be one of ${e.params.allowedValues.join(", ")}`;
  if (e.keyword === "anyOf" || e.keyword === "oneOf" || e.keyword === "if") return null;
  return `${at} ${e.message}`;
}).filter(Boolean))];

/** schema errors of a whole world, one object at a time */
function schemaErrors(world) {
  if (!world || typeof world !== "object" || !Array.isArray(world.objects)) return say(vWorld.errors, "world");
  const out = [];
  if (!vWorld({ ...world, objects: [] })) out.push(...say(vWorld.errors, "world"));
  world.objects.forEach((o, i) => {
    const name = o && typeof o.id === "string" ? o.id : `objects[${i}]`;
    if (!o || typeof o !== "object") return out.push(`${name}: not an object`);
    if (!TYPES.includes(o.type)) return out.push(`${name}: unknown type "${o.type}"`);
    const v = typeCheck(o.type);
    if (!v(o)) out.push(...say(v.errors, name));
  });
  return out.length ? out : say(vWorld.errors, "world");
}

/** an .owf world (the parsed document) -> { errors, warnings }, each a list of strings */
export function validate(world) {
  const errors = [], warnings = [];
  if (!vWorld(world)) errors.push(...schemaErrors(world).map((e) => `schema: ${e}`));
  // the rules need objects with ids; a world the schema rejects is still linted as far as it goes
  if (world && Array.isArray(world.objects)) {
    try { lint(world, (m) => errors.push(m), (m) => warnings.push(m)); }
    catch (err) { errors.push(`could not check the rules: ${err.message}`); }
  }
  return { errors, warnings };
}

/** one YAML file of a folder (the parsed document: world.yaml or one object with its contents)
 *  -> a list of schema errors */
export function validateFile(doc) {
  return vFile(doc) ? [] : [ajv.errorsText(vFile.errors)];
}
