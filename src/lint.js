// The rules of SPEC.md §15.2 (errors) and §15.3 (warnings), on a whole world.
import { readWorld, older, DMShape, BUILTIN_KINDS, checkStructure } from "openworld-core";

// the versions this validator implements, and what each one added (§16.1)
export const VERSIONS = ["0.19"];
const SINCE = { document: "0.2" };
const PARENT_SINCE = { mob: "0.3" }; // a parent type allowed later than its children
const ATTR_SINCE = { terrain: "0.4", levels: "0.8", level: "0.8", entry: "0.9", site: "0.9", bounded: "0.10", ground: "0.10", group: "0.12", footprint: "0.12", length: "0.13", surface: "0.14", travel: "0.15", light: "0.15" };
// attributes of 0.17 (rule 24): on an object, whatever its type; `attitude` is checked on its own
const ATTR_017 = ["taken", "alive", "captured", "happened", "used"];
const NEW_ATTITUDES = ["wary", "allied"];
// what a game's copy may leave without a parent: an npc or a mob (from 0.17), a loot that is gone (from 0.19)
const AT_LARGE = ["npc", "mob", "loot"];
const atLarge = (o, version) => AT_LARGE.includes(o.type) && !(o.type === "loot" && older(version, "0.19"));
const noParentWhy = (o) => o.type === "loot" ? ": a loot may be gone (no parent) only in a game's copy (world.game) from 0.19 (§5.3)" : AT_LARGE.includes(o.type) ? `: only a game's copy (world.game) has a ${o.type} at large (§5.3)` : "";
const minutesOfDay = (t) => { const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(t); return m ? Number(m[1]) * 60 + Number(m[2]) : null; }; // attributes added later

export function lint(world, error, warn) {
  if (!VERSIONS.includes(world.version)) warn(`version ${world.version}: this checker implements ${VERSIONS.join(" and ")}`);
  for (const o of world.objects) if (SINCE[o.type] && older(world.version, SINCE[o.type])) error(`${o.id}: a ${o.type} needs version ${SINCE[o.type]}, the world says ${world.version}`);
  for (const o of world.objects) for (const [k, v] of Object.entries(ATTR_SINCE)) if (o[k] !== undefined && older(world.version, v)) error(`${o.id}: ${k} needs version ${v}, the world says ${world.version}`);
  const raw = new Map();
  for (const o of world.objects) { if (raw.has(o.id)) error(`duplicate id ${o.id}`); raw.set(o.id, o); }
  const game = world.world?.game;
  checkStructure(world, error, warn); // rules 26 to 29 and warning 11, in core
  // the attributes of 0.17 (§15.2 rule 24): not in a world that declares an earlier version
  if (older(world.version, "0.17")) {
    for (const k of ["day", "game"]) if (world.world?.[k] !== undefined) error(`world.${k} needs version 0.17, the world says ${world.version}`);
    for (const o of raw.values()) {
      for (const k of ATTR_017) if (o[k] !== undefined) error(`${o.id}: ${k} needs version 0.17, the world says ${world.version}`);
      if (o.attitude !== undefined && o.type === "mob") error(`${o.id}: attitude on a mob needs version 0.17, the world says ${world.version}`);
      else if (NEW_ATTITUDES.includes(o.attitude)) error(`${o.id}: attitude ${o.attitude} needs version 0.17, the world says ${world.version}`);
    }
  }
  // `conscious` (§10.1, §10.4, rule 25): not in a world that declares a version before 0.18
  if (older(world.version, "0.18")) for (const o of raw.values()) if (o.conscious !== undefined) error(`${o.id}: conscious needs version 0.18, the world says ${world.version}`);
  // the day (§5.2, rule 22): dawn before dusk, once the defaults are applied
  const day = world.world?.day;
  if (day && typeof day === "object") {
    const dawn = minutesOfDay(day.dawn ?? "06:00"), dusk = minutesOfDay(day.dusk ?? "18:00");
    if (dawn !== null && dusk !== null && dawn >= dusk) error(`world.day: dawn ${day.dawn ?? "06:00"} is not before dusk ${day.dusk ?? "18:00"}`);
  }
  // the game's copy (§5.3, rule 23): `game` only on the world, and with it parentless npcs and mobs
  for (const o of raw.values()) if (o.game !== undefined) error(`${o.id}: game belongs on the world, not on a ${o.type}`);
  if (game !== undefined && game?.of && typeof game.of === "object" && !/^[0-9a-f]{64}$/.test(game.of.sha256 ?? "")) error("world.game.of.sha256 is 64 lowercase hexadecimal digits");
  // template instances take their template's attributes (§11)
  const W = readWorld(world);
  const byId = W.byId;
  const get = W.get;
  const ref = (o, field, id) => { if (!byId.has(id)) error(`${o.id}.${field} -> unknown id ${id}`); return byId.get(id); };
  const { within, inherit } = W;

  // kinds of ground (§7.6, §15.2 rule 17): before 0.11, the closed lists of 0.10; from 0.11, a
  // built-in kind or one the world declares, and a declared new kind says how it moves
  const GROUNDS_010 = ["grassland", "farmland", "heath", "scrub", "forest", "hills", "mountains", "marsh", "desert", "snow", "water", "paved"];
  const TERRAIN_010 = ["difficult", "shallow-water", "deep-water", "impassable"];
  const kinds = world.world?.kinds;
  if (kinds !== undefined && older(world.version, "0.11")) error(`world.kinds needs version 0.11, the world says ${world.version}`);
  else for (const [k, d] of Object.entries(kinds || {})) if (!Object.hasOwn(BUILTIN_KINDS, k) && !d?.moves) error(`world.kinds.${k}: a new kind of ground says how it moves`);
  const kindOk = (k, old) => (older(world.version, "0.11") ? old.includes(k) : !!W.kind(k));
  for (const o of byId.values()) {
    if (o.type !== "location") continue;
    if (o.ground !== undefined && !kindOk(o.ground, GROUNDS_010)) error(`${o.id}.ground: ${o.ground} is not a kind of ground${older(world.version, "0.11") ? ` of version ${world.version}` : " of this world"}`);
    for (const [g, k] of Object.entries(o.terrain || {})) if (!kindOk(k, TERRAIN_010)) error(`${o.id}.terrain.${g}: ${k} is not a kind of ground${older(world.version, "0.11") ? ` of version ${world.version}` : " of this world"}`);
  }
  const same = (x, y) => JSON.stringify(x ?? null) === JSON.stringify(y ?? null);

  const PARENTS = {
    location: ["location"], npc: ["location", "passage"],
    other: ["location", "passage", "npc", "fixture", "loot", "event"],
  };
  PARENTS.loot = PARENTS.document = [...PARENTS.other, "mob"];
  PARENTS.clue = [...PARENTS.other, "mob", "document"];
  const roots = [];
  for (const o of byId.values()) {
    if (o.parent) ref(o, "parent", o.parent);
    if (o.from) { const t = ref(o, "from", o.from); if (t && (!t.template || t.type !== o.type)) error(`${o.id}.from is not a ${o.type} template`); }
    (o.targets || []).forEach((t) => ref(o, "targets", t));
    (o.entries || []).forEach((e) => e.mob && ref(o, "entries.mob", e.mob));
    if (o.template) { if (o.parent || raw.get(o.id).from) error(`template ${o.id} has a parent or from`); continue; }
    const p = get(o.parent);
    if (o.type === "passage") {
      if (o.parent) error(`passage ${o.id} has a parent`);
      [o.a, o.b].forEach((x) => { if (ref(o, "a/b", x) && get(x).type !== "location") error(`${o.id}: end ${x} is not a location`); });
      if (o.a === o.b) error(`${o.id}: a and b are the same`);
      (o.key || []).forEach((k) => ref(o, "key", k));
      if (o.nature === "opening" && ((o.closure && o.closure !== "open") || o.lock || o.key)) warn(`${o.id}: an opening has nothing to close or lock (§9.4)`);
      for (const s of ["side_a", "side_b"]) {
        const rb = o[s]?.revealed_by;
        if (rb && rb !== "other-side" && ref(o, `${s}.revealed_by`, rb) && get(rb).type !== "event") error(`${o.id}.${s}.revealed_by is not an event`);
      }
    } else if (!o.parent) {
      if (o.type === "location") roots.push(o.id);
      else if (game !== undefined && atLarge(o, world.version)) continue; // at large (or gone), in a game's copy (§5.3)
      else error(`${o.id} has no parent${noParentWhy(o)}`);
    } else if (p) {
      const ok = PARENTS[o.type] || PARENTS.other;
      if (!ok.includes(p.type)) error(`${o.id}: a ${o.type} cannot sit in a ${p.type}`);
      else if (PARENT_SINCE[p.type] && older(world.version, PARENT_SINCE[p.type])) error(`${o.id}: a ${o.type} in a ${p.type} needs version ${PARENT_SINCE[p.type]}, the world says ${world.version}`);
    }
    if (o.type === "encounter-table" && (o.mode || "roll") === "roll") {
      if (!o.die) error(`${o.id}: a roll table needs a die`);
      (o.entries || []).forEach((e, i) => { if (e.range === undefined) error(`${o.id}: entry ${i + 1} has no range`); });
    }
  }
  if (roots.length !== 1) error(`expected one root location, found ${roots.length}: ${roots.join(", ")}`);
  for (const o of byId.values()) {
    if (o.parent && !o.template) {
      const seen = new Set();
      for (let x = o; x; x = x.parent ? get(x.parent) : null) { if (seen.has(x.id)) { error(`${o.id}: parent chain loops`); break; } seen.add(x.id); }
    }
  }

  // shapes (§8)
  const passages = [...byId.values()].filter((o) => o.type === "passage" && !o.template);
  const shapes = new Map();
  for (const loc of byId.values()) {
    if (loc.type !== "location" || loc.template) continue;
    if (loc.legend && !loc.shape) error(`${loc.id}: legend without shape`);
    if (loc.terrain && !loc.shape) error(`${loc.id}: terrain without shape`);
    // a site may stand on one cell of its parent's grid, with an origin and no shape (§7.4, from 0.9)
    const siteMark = !loc.shape && loc.origin && loc.site && !older(world.version, "0.9");
    if (loc.origin && !loc.shape && !siteMark) error(`${loc.id}: origin without shape`);
    if (loc.footprint !== undefined && (!siteMark || older(world.version, "0.12"))) error(`${loc.id}: footprint needs a site with an origin and no shape (§7.4)`);
    if (siteMark) {
      shapes.set(loc.id, W.shapeOf(loc.id));
      if (!get(loc.parent)) error(`${loc.id}: origin on a location without parent`);
      // a footprint: the cells the site covers on its map, in one piece (§7.4, from 0.12)
      if (typeof loc.footprint === "string") {
        const sh = W.shapeOf(loc.id);
        const bad = [...new Set(sh.rows.join(""))].filter((g) => g !== "." && g !== " ");
        if (bad.length) error(`${loc.id}.footprint: only "." and spaces mark its cells, not ${bad.map((g) => `"${g}"`).join(", ")}`);
        if (sh.hex) sh.rows.forEach((r, y) => { if (/\S/.test(r) && sh.marked[y] !== sh.shifted(y)) error(`${loc.id}.footprint: hex row ${y + 1} should ${sh.shifted(y) ? "" : "not "}start with ">"`); });
        if (sh.hex && sh.shifted(0) !== (loc.origin.y % 2 === 1)) error(`${loc.id}: origin.y ${loc.origin.y} puts the footprint's shifted rows on even rows of the map (odd rows are shifted)`);
        const cells = [];
        sh.rows.forEach((r, y) => [...r].forEach((g, x) => { if (sh.inside(x, y)) cells.push(`${x},${y}`); }));
        if (!cells.length) error(`${loc.id}.footprint: covers no cell`);
        else {
          const seen = new Set([cells[0]]), queue = [cells[0]];
          while (queue.length) { const [x, y] = queue.pop().split(",").map(Number); for (const d of sh.dirs) { const [nx, ny] = sh.step(x, y, d), k = `${nx},${ny}`; if (sh.inside(nx, ny) && !seen.has(k)) { seen.add(k); queue.push(k); } } }
          if (seen.size !== cells.length) error(`${loc.id}.footprint: its cells are not in one piece`);
        }
      }
      continue;
    }
    if (!loc.shape) continue;
    const sh = W.shapeOf(loc.id);
    shapes.set(loc.id, sh);
    const legend = loc.legend || {};
    const terrain = loc.terrain || {};
    // from 0.5, "_" is a road cell (§8.2)
    const road = !older(world.version, "0.5");
    const builtIn = (g) => DMShape.BUILT_IN.has(g) || (road && g === DMShape.ROAD);
    const used = new Set(sh.rows.join(""));
    for (const g of used) {
      if (g === DMShape.SHIFT) error(`${loc.id}: "${g}" may only start a row (a shifted hex row)`);
      else if (!builtIn(g) && !(g in legend) && !(g in terrain)) error(`${loc.id}: glyph "${g}" is not in the legend or the terrain`);
    }
    // hex rows alternate: shifted, plain, shifted…
    if (sh.hex) sh.rows.forEach((r, y) => {
      if (/\S/.test(r) && sh.marked[y] !== sh.shifted(y)) error(`${loc.id}: hex row ${y + 1} should ${sh.shifted(y) ? "" : "not "}start with ">" (shifted and plain rows alternate)`);
    });
    const ids = new Set();
    const plain = new Set(); // ids named by a plain key: from 0.16 another key may name one of them in a list (§8.2)
    for (const [g, value] of Object.entries(legend)) {
      if ([...g].length !== 1 || builtIn(g)) error(`${loc.id}: legend key "${g}" must be one character other than . # ${road ? "_ " : ""}and space`);
      if (!used.has(g)) error(`${loc.id}: legend glyph "${g}" is not drawn`);
      // from 0.16 a value may be a list of at least two different ids (§8.2, §15.2 rule 7)
      if (Array.isArray(value)) {
        if (older(world.version, "0.16")) error(`${loc.id}: legend "${g}" is a list, which needs version 0.16, the world says ${world.version}`);
        else if (value.length < 2) error(`${loc.id}: legend "${g}" is a list of fewer than two ids`);
      }
      const listed = new Set();
      for (const id of DMShape.legendIds(value)) {
        if (listed.has(id)) error(`${loc.id}: legend "${g}" names ${id} twice`);
        else if (!Array.isArray(value) && plain.has(id)) error(`${loc.id}: two glyphs stand for ${id}`);
        listed.add(id);
        if (!Array.isArray(value)) plain.add(id);
        ids.add(id);
        const t = ref(loc, `legend.${g}`, id);
        if (!t) continue;
        const ok = t.type === "passage" ? t.a === loc.id || t.b === loc.id : t.type !== "location" && within(id, loc.id);
        if (!ok) error(`${loc.id}: legend "${g}" -> ${id}, which is neither one of its passages nor inside it`);
      }
    }
    for (const g of Object.keys(terrain)) {
      if ([...g].length !== 1 || builtIn(g) || g === DMShape.SHIFT) error(`${loc.id}: terrain key "${g}" must be one character other than . # > ${road ? "_ " : ""}and space`);
      if (!used.has(g)) error(`${loc.id}: terrain glyph "${g}" is not drawn`);
      if (g in legend) error(`${loc.id}: "${g}" is in both the legend and the terrain`);
      if (terrain[g] === "impassable" && older(world.version, "0.10")) error(`${loc.id}: impassable terrain needs version 0.10, the world says ${world.version}`);
    }
    for (const p of passages) if ((p.a === loc.id || p.b === loc.id) && !ids.has(p.id)) warn(`${loc.id}: passage ${p.id} is not in the legend`);
    if (loc.origin) {
      // through groups, the grid is that of the map (§7.7, §8.6)
      const par = get(W.mapOf(loc.id));
      if (!par) error(`${loc.id}: origin on a location without parent`);
      else {
        if (!same(inherit(loc.id, "grid"), inherit(par.id, "grid"))) error(`${loc.id}: origin needs the same grid as ${par.id}`);
        if (!same(inherit(loc.id, "orientation"), inherit(par.id, "orientation"))) error(`${loc.id}: origin needs the same orientation as ${par.id}`);
        // on a parent's hex grid the odd rows are the shifted ones
        if (sh.hex && sh.shifted(0) !== (loc.origin.y % 2 === 1)) error(`${loc.id}: origin.y ${loc.origin.y} puts its shifted rows on even rows of ${par.id} (odd rows are shifted)`);
      }
    }
  }

  // maps that join up with themselves (from 0.14, §8.10, §15.2 rule 19)
  if (!older(world.version, "0.14")) for (const P of byId.values()) {
    if (P.type !== "location" || P.surface === undefined) continue;
    if (P.group) error(`${P.id}: a group has no surface; the map its parts are on does`);
    if (P.shape && P.origin) error(`${P.id}: a location with a surface has a shape or an origin, not both`);
    const sf = W.surfaceOf(P.id);
    if (!sf) continue;
    if (sf.form === "sphere" && (inherit(P.id, "orientation")?.up ?? "n") !== "n") error(`${P.id}: the north is up on a sphere`);
    for (const o of [...W.placedOn(P.id), ...(P.shape && !P.origin ? [P] : [])]) {
      const sh = shapes.get(o.id);
      if (!sh) continue;
      if (!sh.hex) { error(`${o.id}: not drawn in hexes, and the map of ${P.id} is a ${sf.form}`); continue; }
      const at = o === P ? { x: 0, y: 0 } : o.origin, missing = [], twice = [], own = new Set();
      sh.rows.forEach((r, y) => [...r].forEach((g, x) => {
        if (!sh.inside(x, y)) return;
        const c = sf.cell(at.x + x, at.y + y);
        if (!c) missing.push(`${at.x + x},${at.y + y}`);
        else if (own.has(c.join())) twice.push(c.join()); else own.add(c.join());
      }));
      const some = (l) => `${l.slice(0, 3).join(" ")}${l.length > 3 ? ` and ${l.length - 3} more` : ""}`;
      if (missing.length) error(`${o.id}: there is no cell at ${some(missing)} on the ${sf.form} of ${P.id}`);
      if (twice.length) error(`${o.id}: the same cell of the ${sf.form} of ${P.id} is drawn twice: ${some(twice)}`);
    }
  }

  // directions (§8.7): a corner door is settled by the other end's cell when both are placed
  for (const p of passages) {
    for (const end of ["a", "b"]) {
      const side = p[`side_${end}`] || {};
      const loc = get(p[end]);
      const sh = shapes.get(p[end]);
      const d = sh ? W.derive(p, end) : { direction: null, reason: "absent" };
      if (!side.direction && !d.direction) error(`${p.id}.side_${end}: no direction, and none can be derived (${sh ? d.reason : "no shape"})`);
      else if (side.direction && d.direction && side.direction !== d.direction && !["up", "down"].includes(side.direction))
        error(`${p.id}.side_${end}: direction ${side.direction} but the shape of ${loc.id} gives ${d.direction}`);
    }
  }

  // two passages of one legend list on the same side of the same cell (from 0.16, §15.3 warning 10)
  if (!older(world.version, "0.16")) for (const [id, sh] of shapes) {
    const loc = get(id);
    for (const [g, value] of Object.entries(loc.legend || {})) {
      if (!Array.isArray(value)) continue;
      const sides = new Map();
      for (const pid of DMShape.legendIds(value)) {
        const p = passages.find((x) => x.id === pid);
        if (!p || (p.a !== id && p.b !== id)) continue;
        const end = p.a === id ? "a" : "b";
        const edge = W.wallEdge(p, end);
        if (!edge) continue;
        const cell = DMShape.cellsOfId(sh, loc.legend, pid)[0];
        const side = W.compassOf(id, ...cell, edge);
        if (!sides.has(side)) sides.set(side, []);
        sides.get(side).push(pid);
      }
      for (const [side, list] of sides) if (list.length > 1) warn(`${id}: legend "${g}": ${list.join(" and ")} are on the same side (${side}) of the same cell`);
    }
  }

  // siblings placed on one grid do not overlap (§8.6); from 0.8, only those on one level
  const byParent = new Map();
  for (const [id, sh] of shapes) {
    const loc = get(id);
    if (!loc.origin) continue;
    const map = W.mapOf(id);
    if (!byParent.has(map)) byParent.set(map, []);
    byParent.get(map).push({ loc, sh });
  }
  for (const [parent, list] of byParent) {
    // one kind of grid under one parent, all levels together
    const kinds = new Set(list.map(({ sh }) => sh.hex));
    if (shapes.get(parent) && !W.isSiteMark(get(parent))) kinds.add(shapes.get(parent).hex); // a site's one cell is on its parent's grid
    if (kinds.size > 1) error(`${parent}: its placed rooms mix square and hex grids`);
    const owner = new Map();
    for (const { loc, sh } of list) sh.rows.forEach((r, y) => [...r].forEach((g, x) => {
      if (!sh.inside(x, y)) return;
      const c = sh.mapCell ? sh.mapCell(x, y) : [loc.origin.x + x, loc.origin.y + y];
      if (!c || (sh.mapCell && owner.get(`${loc.level ?? ""}|${c}`) === loc.id)) return; // said above
      const k = `${loc.level ?? ""}|${c}`;
      const at = k.split("|")[1];
      if (owner.has(k)) error(`${loc.id} and ${owner.get(k)} overlap at ${at}${loc.level ? ` (level ${loc.level})` : ""}`); else owner.set(k, loc.id);
    }));
  }

  // levels stacked on one grid (§8.6, from 0.8)
  if (!older(world.version, "0.8")) {
    for (const P of byId.values()) {
      if (P.type !== "location" || P.template) continue;
      const placed = W.level(P.id);
      const keys = Array.isArray(P.levels) ? P.levels.map((l) => l.key) : null;
      if (keys) {
        const seen = new Set();
        for (const k of keys) { if (seen.has(k)) error(`${P.id}.levels: the key ${k} is there twice`); seen.add(k); }
        for (const o of placed) {
          if (o.level === undefined) error(`${o.id}: no level, and ${P.id} has levels (${keys.join(", ")})`);
          else if (!keys.includes(o.level)) error(`${o.id}: level ${o.level} is not one of ${P.id}'s (${keys.join(", ")})`);
        }
      }
      for (const o of W.children(P.id)) {
        if (o.type !== "location" || o.level === undefined) continue;
        if (!o.origin) error(`${o.id}: level without origin`);
        else if (!keys) error(`${o.id}: level ${o.level}, but ${P.id} has no levels`);
      }
      // stairs between two of its placed rooms: levels are needed, and must agree
      const ids = new Set(placed.map((o) => o.id));
      for (const p of passages) {
        if (!ids.has(p.a) || !ids.has(p.b)) continue;
        const v = W.vertical(p, "a");
        if (!v) continue;
        if (!keys) { error(`${P.id}: ${p.id} goes ${v} from ${p.a} to ${p.b}, both placed in ${P.id}, which has no levels`); continue; }
        const [ia, ib] = [W.levelIndex(p.a), W.levelIndex(p.b)];
        if (ia === null || ib === null) continue;
        if ((v === "up" && ib < ia) || (v === "down" && ib > ia))
          error(`${p.id}: goes ${v} from ${p.a} (level ${get(p.a).level}) to ${p.b}, on a ${v === "up" ? "lower" : "higher"} level (${get(p.b).level})`);
      }
    }
  }

  // groups and their parts (from 0.12, §7.7, §15.2 rule 18), and places with no name (§15.3, warning 8)
  if (!older(world.version, "0.12")) for (const loc of byId.values()) {
    if (loc.type !== "location" || loc.template) continue;
    if (W.isGroup(loc)) {
      if (!loc.parent) error(`${loc.id}: a group has a parent, whose map its parts are on`);
      for (const k of ["shape", "origin", "site"]) if (loc[k] !== undefined) error(`${loc.id}: a group has no ${k}; its parts are placed on the map`);
      if (!W.placedOn(loc.id).length) error(`${loc.id}: a group has at least one part, a location with an origin`);
    }
    if (loc.name === undefined || loc.name === "") {
      let named = false;
      for (let g = W.groupOf(loc.id); g && !named; g = W.groupOf(g)) named = !!get(g).name;
      if (!named) warn(`${loc.id}: no name, and not a part of a named group: it can only be shown as "Location"`);
    }
  }

  // encounters on a journey (from 0.15, §10.8, §15.2 rule 20, §15.3 warning 9)
  const tables = [...byId.values()].filter((o) => o.type === "encounter-table");
  for (const o of tables) {
    const chance = raw.get(o.id).travel?.chance; // what the table itself says: one error, not one per instance
    const m = typeof chance === "string" ? /^([1-9]\d*) in ([1-9]\d*)$/.exec(chance) : null;
    if (m && Number(m[1]) > Number(m[2])) error(`${o.id}.travel.chance: "${chance}" needs 1 <= n <= m`);
  }
  const travelling = new Map();
  for (const o of tables) {
    if (o.template || !o.parent || o.travel === undefined) continue;
    if (!travelling.has(o.parent)) travelling.set(o.parent, []);
    travelling.get(o.parent).push(o.id);
  }
  for (const [place, ids] of travelling) if (ids.length > 1) warn(`${place}: ${ids.length} encounter tables with travel (${ids.join(", ")}); the first, ${ids[0]}, counts`);

  // what happened in an encounter table that is read in sequence (from 0.17, §10.8, rule 24)
  for (const o of tables) {
    const used = raw.get(o.id).used;
    if (!Array.isArray(used)) continue;
    if ((o.mode || "roll") !== "sequence") { error(`${o.id}.used: only a table in sequence mode has used entries`); continue; }
    const n = (o.entries || []).length, seen = new Set();
    for (const i of used) {
      if (!Number.isInteger(i)) continue; // the schema says so
      if (seen.has(i)) error(`${o.id}.used: index ${i} is there twice`);
      else if (i < 0 || i >= n) error(`${o.id}.used: index ${i} is out of range, the table has ${n} entr${n === 1 ? "y" : "ies"}`);
      seen.add(i);
    }
  }

  // light sources (from 0.15, §10.11, §15.2 rule 21): once the usual reaches of `source` are applied, dim >= bright.
  // What the object itself says: one error for a template, not one per instance
  const USUAL = { candle: [5, 10], lamp: [15, 45], lantern: [30, 60], torch: [20, 40], brazier: [20, 40], fireplace: [20, 40], campfire: [20, 40] };
  for (const o of byId.values()) {
    const l = raw.get(o.id).light;
    if (!["fixture", "loot"].includes(o.type) || !l || typeof l !== "object" || Array.isArray(l)) continue;
    // the usual reaches are in feet, `unit` is that of the reaches written: compare in feet (1 ft = 0.3048 m)
    const usual = USUAL[l.source], metres = l.unit === "m";
    const reach = (key, i, fallback) => {
      if (typeof l[key] === "number") return { ft: metres ? l[key] / 0.3048 : l[key], note: "written" };
      if (l[key] !== undefined) return null;
      return usual ? { ft: usual[i], note: `the usual ${key} of a ${l.source}` } : fallback;
    };
    const bright = reach("bright", 0, { ft: 0, note: "the default" });
    const dim = reach("dim", 1, bright && { ft: bright.ft, note: "the same as bright" });
    if (!bright || !dim || dim.ft >= bright.ft - 1e-9) continue;
    const num = (ft) => { const v = metres ? ft * 0.3048 : ft; return `${Math.round(v * 10) / 10}`; };
    const say = (r) => `${num(r.ft)} ${metres ? `m (${Math.round(r.ft * 10) / 10} ft)` : "ft"} (${r.note})`;
    error(`${o.id}.light: dim ${say(dim)} is less than bright ${say(bright)}; dim is at least bright`);
  }

  // entry (from 0.9, §15.2 rule 16): a location within this one, not a template
  for (const loc of byId.values()) {
    if (loc.type !== "location" || loc.entry === undefined) continue;
    const e = ref(loc, "entry", loc.entry);
    if (!e) continue;
    if (e.type !== "location" || e.template || e.id === loc.id || !within(e.id, loc.id))
      error(`${loc.id}.entry: ${loc.entry} is not a location within ${loc.id}`);
  }

  // reachability (an error from 0.8) and the other warnings. From 0.10 a place is also reached
  // when it is the neighbour of one that is, from neighbour to neighbour (§15.2, rule 15)
  const reached = new Set();
  const reach = (id) => {
    const queue = [id];
    while (queue.length) {
      const x = queue.pop();
      if (reached.has(x)) continue;
      reached.add(x);
      for (const n of W.neighbours(x)) queue.push(n.id);
    }
  };
  for (const loc of byId.values()) {
    if (loc.type === "location" && !loc.template && passages.some((p) => p.a === loc.id || p.b === loc.id || within(p.a, loc.id) || within(p.b, loc.id))) reach(loc.id);
  }
  for (const loc of byId.values()) {
    if (loc.type !== "location" || loc.template || !loc.parent) continue;
    if (get(loc.parent)?.access === "passages" && !reached.has(loc.id))
      // an error from 0.8 (§15.2, rule 15), a warning before
      (older(world.version, "0.8") ? warn : error)(`${loc.id}: no passage reaches it, and ${loc.parent} is entered only through passages`);
  }
}
