// Classic-default + Classic map audit (Lena/Quinn, Jan 1 2027):
// Rusty made Classic 2D the default again; isometric stays
// behind the settings toggle on the same save/grid.
//
// Lena (layout): every city on the shared grid — arrival spawns
// visible/safe, door fronts + aprons clear, no unreachable
// walkable pockets, NPC starts/patrols reachable, signs and
// specials reachable-adjacent, ferry/lift arrival tiles open.
// Quinn (walkthrough): Classic SSR every city, spawn
// sanitization (door/exit/blocked/NPC tiles never strand),
// tap BFS never routes through exit/door tiles, Classic paint
// branch is canvas-only (no Blender preload/paint), idle
// repaint is iso-only, and the save migration defaults every
// pre-existing save to Classic once while respecting an
// explicit isometric toggle afterwards.
// Run: node scripts/test-classic-maps.mjs
import { execSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
let failures = 0;
const check = (name, cond, extra = "") => {
  console.log(`${cond ? "PASS" : "FAIL"} ${name}${extra ? " — " + extra : ""}`);
  if (!cond) failures++;
};

const tmp = mkdtempSync(join(tmpdir(), "mcc-classic-maps-"));
const entry = join(tmp, "entry.tsx");
writeFileSync(entry, `
import React from "react";
import { renderToString } from "react-dom/server";
import {
  Overworld, CITY_ISO_DATA, cityTileWalkable, doorFront,
  DISTRICT_ENTRY_X, districtEntry, findDistrictPath, sanitizeSpawn,
  STANCE_STONES, BRAZIERS, ASH_ROOST,
} from ${JSON.stringify(join(root, "src/Overworld.tsx"))};
import { normalizeSave } from ${JSON.stringify(join(root, "src/local-api.ts"))};

const store = {};
(globalThis as any).window = {
  localStorage: {
    getItem: (k) => store[k] ?? null,
    setItem: (k, v) => { store[k] = v; },
    removeItem: (k) => { delete store[k]; },
  },
  location: { hash: "", origin: "https://example.test", pathname: "/", search: "" },
  history: { replaceState() {} },
  matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
  addEventListener() {}, removeEventListener() {},
  innerWidth: 390, innerHeight: 800, devicePixelRatio: 2,
};
(globalThis as any).document = { querySelector: () => null, addEventListener() {}, removeEventListener() {} };
(globalThis as any).fetch = async () => { throw new Error("offline in harness"); };

const out = { cities: {}, ssr: {} };
const SPAWN = { town: [14, 10], harbor: [14, 10], stillfist: [14, 17], emberloft: [14, 17] };
// Ferry/lift arrival tiles written by local-api transitions.
const ARRIVALS = {
  harbor: [[14, 16]],           // return ferry -> Tidehaven pier
  stillfist: [[14, 17]],        // ferry departure + return lift
  emberloft: [[14, 17]],        // updraft lift
  town: [],
};

for (const city of ["town", "harbor", "stillfist", "emberloft"]) {
  const D = CITY_ISO_DATA[city];
  const W = (x, y) => cityTileWalkable(city, x, y);
  const key = (x, y) => x + "," + y;
  const [sx, sy] = SPAWN[city];
  const reach = new Set([key(sx, sy)]);
  const queue = [[sx, sy]];
  while (queue.length) {
    const [cx, cy] = queue.shift();
    for (const [dx, dy] of [[0,-1],[0,1],[-1,0],[1,0]]) {
      const nx = cx + dx, ny = cy + dy, nk = key(nx, ny);
      if (reach.has(nk) || !W(nx, ny)) continue;
      reach.add(nk); queue.push([nx, ny]);
    }
  }
  const unreachable = [];
  for (let y = 0; y < D.mapH; y++) for (let x = 0; x < D.mapW; x++) {
    if (W(x, y) && !reach.has(key(x, y))) unreachable.push(key(x, y));
  }
  const adjacentReachable = (x, y) =>
    [[0,-1],[0,1],[-1,0],[1,0]].some(([dx, dy]) => reach.has(key(x + dx, y + dy)));
  const doors = D.buildings.map((b) => {
    const front = doorFront(city, b.dest);
    return {
      dest: b.dest,
      doorWalkable: W(b.doorX, b.doorY),
      // Classic entry: step north from the front onto the door
      // tile; exit spawn is the front, facing the door.
      frontWalkable: W(front.x, front.y) && reach.has(key(front.x, front.y)),
      frontSouthOfDoor: front.x === b.doorX && front.y === b.doorY + 1,
      apronClear: [-1, 0, 1].every((dx) => W(b.doorX + dx, b.y + b.h)),
      // Sanitizing a door-tile spawn lands exactly on the front.
      doorSpawnSanitized: (() => {
        const s = sanitizeSpawn(city, { x: b.doorX, y: b.doorY, facing: "down" });
        return s.x === front.x && s.y === front.y;
      })(),
    };
  });
  const specials = city === "stillfist"
    ? Object.keys(STANCE_STONES).map((k) => k.split(",").map(Number))
    : city === "emberloft"
      ? [...Object.keys(BRAZIERS).map((k) => k.split(",").map(Number)),
         ASH_ROOST.split(",").map(Number)]
      : [];
  // Spawn sanitization: blocked tile (building interior),
  // NPC start tile, and map corner all settle safe + reachable.
  const npc0 = D.npcs[0];
  const sanitizeCases = [
    { x: D.buildings[0].x + 1, y: D.buildings[0].y + 1, facing: "down" },
    { x: npc0.start[0], y: npc0.start[1], facing: "down" },
    { x: 0, y: 0, facing: "down" },
    { x: 29, y: 20, facing: "up" },
  ].map((sp) => {
    const s = sanitizeSpawn(city, sp);
    return W(s.x, s.y) && reach.has(key(s.x, s.y))
      && !D.npcs.some((n) => n.start[0] === s.x && n.start[1] === s.y)
      && !D.buildings.some((b) => b.doorX === s.x && b.doorY === s.y)
      && !D.exits.some((e) => e.x === s.x && e.y === s.y);
  });
  out.cities[city] = {
    unreachable, doors, sanitizeCases,
    npcCount: D.npcs.length,
    npcWalkable: D.npcs.every((n) =>
      W(n.start[0], n.start[1]) && n.patrol.every(([x, y]) => W(x, y))),
    npcAdjacent: D.npcs.every((n) => adjacentReachable(n.start[0], n.start[1])),
    // Captain June (ferry/lift gate) present + reachable where
    // the transition lives.
    captainOk: city === "town" ? true : D.npcs.some((n) =>
      n.name === "Captain June" && adjacentReachable(n.start[0], n.start[1])),
    signsAdjacent: Object.keys(D.signs).every((k) => {
      const [x, y] = k.split(",").map(Number); return adjacentReachable(x, y);
    }),
    specialsOk: specials.every(([x, y]) => !W(x, y) && adjacentReachable(x, y)),
    arrivalsOk: ARRIVALS[city].every(([x, y]) => W(x, y) && reach.has(key(x, y))),
    exitsOk: D.exits.every((e) => W(e.x, e.y) && reach.has(key(e.x, e.y))),
    spawnOk: W(sx, sy) && reach.has(key(sx, sy)),
  };
}

// District exits: entry tiles open, sanitized, BFS clean.
out.exits = {};
for (const city of ["town", "harbor"]) {
  const D = CITY_ISO_DATA[city];
  const key = (x, y) => x + "," + y;
  const entryTiles = [7, 8].map((y) => ({ x: DISTRICT_ENTRY_X[city], y }));
  const exitKeys = new Set(D.exits.map((e) => key(e.x, e.y)));
  const doorKeys = new Set(D.buildings.map((b) => key(b.doorX, b.doorY)));
  const goals = city === "harbor"
    ? [[[5, 7], [4, 15]], [[5, 8], [25, 15]], [[14, 10], [14, 17]]]
    : [[[25, 7], [4, 15]], [[25, 8], [15, 6]], [[14, 10], [25, 15]]];
  out.exits[city] = {
    entryWalkable: entryTiles.every((t) => cityTileWalkable(city, t.x, t.y)),
    entryAgree: D.exits.every((e) => districtEntry(e).x === DISTRICT_ENTRY_X[e.to]),
    // Spawning ON or beside an exit settles on the entry tile,
    // never on the exit itself (Classic outward step is the
    // blocked border, so an exit-tile spawn could not leave
    // the way it came).
    exitSpawnSanitized: D.exits.every((e) => {
      const s = sanitizeSpawn(city, { x: e.x, y: e.y, facing: "left" });
      return s.x === DISTRICT_ENTRY_X[city] && s.y === e.y;
    }),
    bfsClean: goals.every(([a, b]) => {
      const path = findDistrictPath(city, a, new Set([key(b[0], b[1])]));
      return path && path.every(([x, y]) =>
        !exitKeys.has(key(x, y)) && !doorKeys.has(key(x, y)));
    }),
    bfsExitGoal: (() => {
      const e0 = D.exits[0];
      const path = findDistrictPath(city,
        [entryTiles[0].x, entryTiles[0].y], new Set([key(e0.x, e0.y)]));
      return path && path.length > 0
        && path[path.length - 1][0] === e0.x && path[path.length - 1][1] === e0.y;
    })(),
  };
}

// Save migration: Classic default for new + existing saves.
const base = { epoch: 2, flags: { story: 6 }, currency: 123, medal: true };
out.migration = {
  legacyClassic: normalizeSave(base)?.settings.townView === "classic",
  isoMigratesClassic: normalizeSave({ ...base, settings: { townView: "isometric" } })
    ?.settings.townView === "classic",
  explicitIsoPersists: normalizeSave({ ...base,
    settings: { townView: "isometric", townViewDefaultVersion: 1 } })
    ?.settings.townView === "isometric",
  explicitClassicPersists: normalizeSave({ ...base,
    settings: { townView: "classic", townViewDefaultVersion: 1 } })
    ?.settings.townView === "classic",
  junkClassic: normalizeSave({ ...base, settings: { townView: "3d" } })
    ?.settings.townView === "classic",
  progressKept: (() => {
    const s = normalizeSave({ ...base, settings: { townView: "isometric" } });
    return s.currency === 123 && s.medal === true;
  })(),
};

// SSR Classic in every city (canvas classic intact).
const noop = () => {};
const baseProps = {
  harborMedal: false, onTravel: noop, playerName: "Rusty", character: "ace",
  medal: false, memberWins: 0, storyStage: 6, giftClaimed: false,
  miloRewardUntil: 0,
  stats: { wins: 0, cards: 0, unique: 0, packs: 0, unopenedPacks: 0, coins: 0 },
  spawn: { x: 14, y: 10, facing: "down" },
  onEnter: noop, onNavigate: noop, onDuelMilo: noop, onClaimGift: noop,
  onSavePosition: noop, onTownViewChange: noop,
};
for (const city of ["town", "harbor", "stillfist", "emberloft"]) {
  try {
    out.ssr[city] = renderToString(
      <Overworld {...baseProps} city={city} townView="classic" />).length;
  } catch (e) { out.ssr[city] = "ERR " + String(e && e.message || e).slice(0, 160); }
}
console.log(JSON.stringify(out));
`);

const bundle = join(tmp, "bundle.cjs");
execSync(
  `npx esbuild ${JSON.stringify(entry)} --bundle --platform=node --format=cjs --jsx=automatic ` +
  `--loader:.css=empty --loader:.webp=file --outfile=${JSON.stringify(bundle)} --log-level=error`,
  { cwd: root, stdio: "pipe", env: { ...process.env, NODE_PATH: join(root, "node_modules") } },
);
const out = JSON.parse(
  execSync(`node ${JSON.stringify(bundle)}`, { cwd: root, encoding: "utf8" })
    .trim().split("\n").pop(),
);

for (const city of ["town", "harbor", "stillfist", "emberloft"]) {
  const c = out.cities[city];
  check(`${city}: Classic spawn open, every walkable tile reachable (no pockets)`,
    c.spawnOk && c.unreachable.length === 0, c.unreachable.slice(0, 8).join(" "));
  check(`${city}: all ${c.doors.length} doors enterable from front, aprons clear, door spawn sanitizes to front`,
    c.doors.every((d) => d.doorWalkable && d.frontWalkable && d.frontSouthOfDoor
      && d.apronClear && d.doorSpawnSanitized),
    JSON.stringify(c.doors.filter((d) => !(d.doorWalkable && d.frontWalkable
      && d.frontSouthOfDoor && d.apronClear && d.doorSpawnSanitized))));
  check(`${city}: NPCs walkable + reachable-adjacent (${c.npcCount}), Captain June reachable, signs/specials adjacent`,
    c.npcWalkable && c.npcAdjacent && c.captainOk && c.signsAdjacent && c.specialsOk);
  check(`${city}: ferry/lift arrivals + exits open and reachable`,
    c.arrivalsOk && c.exitsOk);
  check(`${city}: blocked/NPC/corner spawns sanitize to safe reachable tiles`,
    c.sanitizeCases.every(Boolean), JSON.stringify(c.sanitizeCases));
  check(`${city}: SSR Classic Overworld renders`,
    typeof out.ssr[city] === "number" && out.ssr[city] > 500, String(out.ssr[city]));
}
for (const city of ["town", "harbor"]) {
  const x = out.exits[city];
  check(`${city}: district entry open/agrees, exit-tile spawn sanitizes to entry (no border trap)`,
    x.entryWalkable && x.entryAgree && x.exitSpawnSanitized, JSON.stringify(x));
  check(`${city}: tap BFS never routes through exit/door tiles; explicit exit goal paths`,
    x.bfsClean && x.bfsExitGoal, JSON.stringify(x));
}
check("migration: legacy + pre-migration isometric + junk saves default Classic, progress kept",
  out.migration.legacyClassic && out.migration.isoMigratesClassic
    && out.migration.junkClassic && out.migration.progressKept,
  JSON.stringify(out.migration));
check("migration: explicit toggle after migration persists (iso and classic)",
  out.migration.explicitIsoPersists && out.migration.explicitClassicPersists);

// Source guards: Classic paint is canvas-only and idle-cheap.
const overworld = readFileSync(join(root, "src/Overworld.tsx"), "utf8");
check("classic: Blender preload gated to isometric only",
  /if \(isoActiveRef\.current && tierRef\.current < 2\) \{\s*\n\s*preloadBlenderForCity/.test(overworld)
    && (overworld.match(/preloadBlenderForCity/g) ?? []).length === 3); // import + mount + toggle-to-iso
check("classic: paint branch is canvas background/foreground, iso branch separate",
  overworld.includes("drawBackground(bg, w, t0,")
    && overworld.includes("drawForeground(fg, w);")
    && overworld.includes("paintIsoTown(bg, fg, scene,"));
check("classic: idle repaint timer is iso-only (Classic idle = 0 frames)",
  overworld.includes("isoActiveRef.current && !isFrozen() && tierRef.current < 2"));
check("classic: player/NPC sprites are canvas drawTrainer (no pose = no Blender sheet)",
  overworld.includes("drawTrainer(ctx, a, dir, frame);"));
const app = readFileSync(join(root, "src/App.tsx"), "utf8");
check("toggle UI: Classic labeled default, isometric labeled optional",
  app.includes("Town view — Classic (default)")
    && app.includes('"Classic (default)"')
    && app.includes('"Isometric (optional)"')
    && overworld.includes('"Classic (default)"'));

console.log(failures ? `\n${failures} FAILURES` : "\nALL PASS");
process.exit(failures ? 1 : 0);
