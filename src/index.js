// OpenWorld Validator: checks an OpenWorld Format world against the spec (SPEC.md §15).
// No file system here: see "openworld-validator/node" for files and YAML folders.
import Ajv2020 from "ajv/dist/2020.js";
import worldSchema from "../schema/world.schema.json" with { type: "json" };
import fileSchema from "../schema/file.schema.json" with { type: "json" };
import playSchema from "../schema/play.schema.json" with { type: "json" };
import { replay, worldHash } from "openworld-core/play";
import { lint, VERSIONS } from "./lint.js";

export { VERSIONS, worldSchema, fileSchema, playSchema };

const ajv = new Ajv2020({ strict: false, allErrors: true });
ajv.addSchema(worldSchema, "world.schema.json");
ajv.addSchema(fileSchema, "file.schema.json");
ajv.addSchema(playSchema, "play.schema.json");
const vWorld = ajv.getSchema("world.schema.json");
const vFile = ajv.getSchema("file.schema.json");
const vPlay = ajv.getSchema("play.schema.json");

const TYPES = ["location", "passage", "mob", "loot", "clue", "npc", "trap", "fixture", "event", "encounter-table", "service", "document"];
const byType = new Map();
const typeCheck = (type) => {
  if (!byType.has(type)) byType.set(type, ajv.compile({ $ref: `world.schema.json#/$defs/${type}`, unevaluatedProperties: false }));
  return byType.get(type);
};
// the light of a location is a level or { day, night }: one message when it is neither
const LIGHT_LEVELS = "must be one of bright, dim, dark, daylight";
const LIGHT_OBJECT = "must be an object { source, bright, dim, unit, lit, fixed }";
const oneLight = (lines) => lines.filter((l) => !(l.endsWith(`.light: ${LIGHT_OBJECT}`) && lines.includes(`${l.slice(0, -LIGHT_OBJECT.length)}${LIGHT_LEVELS}`)));
// ajv's errors in a few words each, without the noise of the branches that were not taken
const say = (errs, where) => oneLight([...new Set((errs || []).map((e) => {
  const at = `${where}${e.instancePath}`.replace(/\//g, ".");
  if (e.keyword === "unevaluatedProperties" || e.keyword === "additionalProperties") return `${at}: unknown attribute "${e.params.unevaluatedProperty ?? e.params.additionalProperty}"`;
  // a light source: one message for the three ways it can lack its reach, and for a value that is no object
  if (e.keyword === "required" && at.endsWith(".light") && ["source", "bright", "dim"].includes(e.params.missingProperty)) return `${at}: needs a source, a bright or a dim`;
  if (e.keyword === "type" && at.endsWith(".light") && e.params.type === "object") return `${at}: must be an object { source, bright, dim, unit, lit, fixed }`;
  if (e.keyword === "required") return `${at}: missing "${e.params.missingProperty}"`;
  if (e.keyword === "enum") return `${at}: must be one of ${e.params.allowedValues.join(", ")}`;
  if (e.keyword === "anyOf" || e.keyword === "oneOf" || e.keyword === "if") return null;
  return `${at} ${e.message}`;
}).filter(Boolean))]);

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

// the branches of an action in the play schema, by the `do` they name: ajv's errors for a oneOf are
// those of every branch, so an action is checked against the one its `do` names
const branches = new Map();
for (const { $ref } of playSchema.$defs.action.oneOf) {
  const def = playSchema.$defs[$ref.split("/").pop()], d = def.properties?.do;
  for (const name of d?.enum ?? (d?.const ? [d.const] : [])) branches.set(name, $ref);
}
const branchCheck = (ref) => ajv.compile({ $ref: `play.schema.json${ref}` });

/** the schema errors of a play file, as lines */
function playErrors(play) {
  const out = [];
  if (!vPlay({ ...play, log: [] })) out.push(...say(vPlay.errors, "play"));
  if (!Array.isArray(play.log)) return out.length ? out : [`play.log: must be an array`];
  play.log.forEach((a, i) => {
    const at = `play.log.${i}`, ref = a && typeof a === "object" ? branches.get(a.do) : undefined;
    if (!ref) return out.push(`${at}: not an action of PLAY.md §6`);
    const v = branchCheck(ref);
    if (!v(a)) out.push(...say(v.errors, at));
  });
  return out;
}

/**
 * A play file (PLAY.md §3, the parsed `*.play.json`) -> { errors, warnings }, each a list of strings.
 * Checks it against play.schema.json; then, given its world (the parsed .owf document), that it names
 * that world (title, version) and replays the log, which stops at the first action that does not apply.
 * `options.bytes` are the bytes (or the text) of the world's .owf file: they give the SHA-256 the file
 * must name. Without them the hash is not checked, and that is a warning.
 */
export function validatePlay(play, world, options = {}) {
  const errors = [], warnings = [];
  const said = play && typeof play === "object" && !Array.isArray(play) ? playErrors(play) : ["play: not an object"];
  if (said.length) return { errors: said.map((e) => `schema: ${e}`), warnings };
  if (!world) return { errors, warnings: ["no world given: the log was not replayed"] };
  const sha256 = options.bytes !== undefined ? worldHash(options.bytes) : undefined;
  if (sha256 === undefined) warnings.push("the SHA-256 of the world was not checked: no bytes of its .owf file were given");
  const game = replay(world, play, {
    ...(sha256 !== undefined ? { sha256 } : {}),
    // an `add` follows the world schema, as the object of a world does
    validateObject: (o) => {
      if (!o || typeof o !== "object" || !TYPES.includes(o.type)) return `unknown type "${o?.type}"`;
      const v = typeCheck(o.type);
      return v(o) ? undefined : say(v.errors, o.id ?? o.type).join("; ");
    },
  });
  if (game.error) {
    const { index, where, code, reason } = game.error;
    errors.push(`replay: ${where ?? "play file"}${typeof index === "number" ? ` (action ${index + 1})` : ""}: ${code}: ${reason}`);
  }
  return { errors, warnings };
}
