// Isometric all-cities tests (Quinn walkthrough, Dec 31 full
// iso integration): every city renders iso on the exact classic
// grid, with Blender buildings/characters/props and canvas
// fallback.
//
// - Lena layout audit per city: every walkable tile reachable
//   from spawn (no sealed pockets), 2 vertex-disjoint routes to
//   every door front, south door aprons 3-wide clear, no sign or
//   solid prop on a path tile, NPC starts/patrols walkable,
//   signs/exits/stance stones/braziers/Ash Roost reachable.
// - Door approach depth samples per building per city (sprite
//   in front of every overlapped slice; north/west unboosted).
// - Blender registry: every building has a versioned CDN sprite
//   + open-door variant at the expected prefix, anchor on the
//   footprint south corner, door-axis offset = tile geometry,
//   footprint diamond ratio sane; winter town set; harbor center
//   reuses town sprite; every player + overworld NPC id maps to
//   a chars-v1 slug (Ace town-v1); props/filler URL patterns.
// - Render smoke: iso ground+foreground paint per city at Full
//   and Lite tiers (canvas fallback), winter town, and SSR
//   Overworld in iso for all four cities + classic harbor.
// Run: node scripts/test-iso-cities.mjs
import { execSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
let failures = 0;
const check = (name, cond, extra = "") => {
  console.log(`${cond ? "PASS" : "FAIL"} ${name}${extra ? " — " + extra : ""}`);
  if (!cond) failures++;
};

const tmp = mkdtempSync(join(tmpdir(), "mcc-iso-cities-"));
const entry = join(tmp, "entry.tsx");
writeFileSync(entry, `
import React from "react";
import { renderToString } from "react-dom/server";
import {
  isoProject, isoBuildingSlices, isoCharacterDepth, isoEntityDepth,
  isoInDoorFrontZone, isoCamera,
} from ${JSON.stringify(join(root, "src/iso.ts"))};
import {
  drawIsoGround, drawIsoForeground, paintIsoTown,
} from ${JSON.stringify(join(root, "src/iso-town.ts"))};
import {
  Overworld, CITY_ISO_DATA, cityTileWalkable, doorFront,
  DISTRICT_ENTRY_X, districtEntry, isoExitTrigger, exitArmDistance,
  findDistrictPath,
  STANCE_STONES, BRAZIERS, ASH_ROOST,
} from ${JSON.stringify(join(root, "src/Overworld.tsx"))};
import { CHARACTERS, characterById } from ${JSON.stringify(join(root, "src/sprites.tsx"))};
import {
  BLENDER_CITY_BUILDINGS, BLENDER_WINTER_BUILDINGS, BLENDER_PROPS,
  BLENDER_FILLERS, NPC_SHEET_SLUGS, PLAYER_SHEET_SLUGS,
  blenderBuildingMeta, blenderBuildingRect, characterSheetUrl,
  sheetSlugForCharacter,
} from ${JSON.stringify(join(root, "src/blender-sprites.ts"))};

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

const out = { cities: {} };
const SPAWN = { town: [14, 10], harbor: [14, 10], stillfist: [14, 17], emberloft: [14, 17] };

for (const city of ["town", "harbor", "stillfist", "emberloft"]) {
  const D = CITY_ISO_DATA[city];
  const W = (x, y) => cityTileWalkable(city, x, y);
  const key = (x, y) => x + "," + y;
  const [sx, sy] = SPAWN[city];
  // BFS reachability from spawn.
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
  // Vertex-disjoint routes (node-split max-flow, capped at 2).
  const disjointPaths = (start, goal) => {
    if (start[0] === goal[0] && start[1] === goal[1]) return 2;
    const id = (x, y, half) => ((y * D.mapW + x) * 2 + half);
    const N = D.mapW * D.mapH * 2;
    const adj = Array.from({ length: N }, () => []);
    const addEdge = (u, v, cap) => {
      adj[u].push({ to: v, cap, rev: adj[v].length });
      adj[v].push({ to: u, cap: 0, rev: adj[u].length - 1 });
    };
    for (let y = 0; y < D.mapH; y++) for (let x = 0; x < D.mapW; x++) {
      if (!W(x, y)) continue;
      const cap = (x === start[0] && y === start[1]) || (x === goal[0] && y === goal[1]) ? 2 : 1;
      addEdge(id(x, y, 0), id(x, y, 1), cap);
      for (const [dx, dy] of [[0,-1],[0,1],[-1,0],[1,0]]) {
        const nx = x + dx, ny = y + dy;
        if (W(nx, ny)) addEdge(id(x, y, 1), id(nx, ny, 0), 2);
      }
    }
    const src = id(start[0], start[1], 1), sink = id(goal[0], goal[1], 0);
    let flow = 0;
    while (flow < 2) {
      const prev = new Array(N).fill(null);
      const q = [src]; prev[src] = { from: -1, edge: -1 };
      while (q.length && !prev[sink]) {
        const u = q.shift();
        adj[u].forEach((e, i) => {
          if (e.cap > 0 && !prev[e.to]) { prev[e.to] = { from: u, edge: i }; q.push(e.to); }
        });
      }
      if (!prev[sink]) break;
      let v = sink;
      while (v !== src) {
        const { from, edge } = prev[v];
        const e = adj[from][edge];
        e.cap -= 1; adj[v][e.rev].cap += 1;
        v = from;
      }
      flow++;
    }
    return flow;
  };
  const doors = D.buildings.map((b) => {
    const front = doorFront(city, b.dest);
    return {
      dest: b.dest,
      doorWalkable: W(b.doorX, b.doorY),
      frontWalkable: W(front.x, front.y) && reach.has(key(front.x, front.y)),
      disjoint: disjointPaths([sx, sy], [front.x, front.y]),
      // South apron row (y = b.y + b.h), door column +-1 clear.
      apronClear: [-1, 0, 1].every((dx) => W(b.doorX + dx, b.y + b.h)),
    };
  });
  const adjacentReachable = (x, y) =>
    [[0,-1],[0,1],[-1,0],[1,0]].some(([dx, dy]) => reach.has(key(x + dx, y + dy)));
  const specials = city === "stillfist"
    ? Object.keys(STANCE_STONES).map((k) => k.split(",").map(Number))
    : city === "emberloft"
      ? [...Object.keys(BRAZIERS).map((k) => k.split(",").map(Number)),
         ASH_ROOST.split(",").map(Number)]
      : [];
  out.cities[city] = {
    unreachable,
    doors,
    npcWalkable: D.npcs.every((n) =>
      W(n.start[0], n.start[1]) && n.patrol.every(([x, y]) => W(x, y))),
    npcAdjacent: D.npcs.every((n) => adjacentReachable(n.start[0], n.start[1])),
    signsOffPaths: Object.keys(D.signs).every((k) => !D.terrain.path.has(k)),
    signsAdjacent: Object.keys(D.signs).every((k) => {
      const [x, y] = k.split(",").map(Number); return adjacentReachable(x, y);
    }),
    exitsOk: D.exits.every((e) => W(e.x, e.y) && reach.has(key(e.x, e.y))),
    specialsOk: specials.every(([x, y]) => !W(x, y) && adjacentReachable(x, y)),
    fencesBlocked: [...D.terrain.fences].every((k) => {
      const [x, y] = k.split(",").map(Number); return !W(x, y);
    }),
    propsOffPaths: D.props.every((pr) => !D.terrain.path.has(key(pr.x, pr.y))),
    propsBlocked: D.props.every((pr) => !W(pr.x, pr.y)),
    buildingCount: D.buildings.length,
    npcCount: D.npcs.length,
  };
  // Door approach depth samples (fractional free movement).
  let frontBad = 0, behindBad = 0, sampled = 0;
  for (const b of D.buildings) {
    const slices = isoBuildingSlices(b);
    const samples = [];
    for (let py = b.y + b.h - 0.45; py <= b.y + b.h + 2.01; py += 0.25)
      for (let px = b.x - 1; px <= b.x + b.w + 0.01; px += 0.25) samples.push([px, py]);
    for (let px = b.x + b.w - 0.45; px <= b.x + b.w + 2.01; px += 0.25)
      for (let py = b.y - 1; py <= b.y + b.h + 0.01; py += 0.25) samples.push([px, py]);
    for (const [px, py] of samples) {
      sampled++;
      const depth = isoCharacterDepth(px, py, D.buildings);
      const cx = isoProject(px + 0.5, py + 0.5).x;
      for (const sl of slices) {
        if (cx + 16 >= sl.x0 && cx - 16 < sl.x1 && depth <= sl.depth) frontBad++;
      }
    }
    for (let px = b.x; px < b.x + b.w - 0.5; px += 0.5) {
      if (isoInDoorFrontZone(px, b.y - 1, b)
        || isoCharacterDepth(px, b.y - 1, [b]) !== isoEntityDepth(px, b.y - 1)) behindBad++;
    }
    for (let py = b.y; py < b.y + b.h - 0.5; py += 0.5) {
      if (isoInDoorFrontZone(b.x - 1, py, b)
        || isoCharacterDepth(b.x - 1, py, [b]) !== isoEntityDepth(b.x - 1, py)) behindBad++;
    }
  }
  out.cities[city].depth = { frontBad, behindBad, sampled };
}

// Blender registry audit.
out.blender = {};
for (const city of ["town", "harbor", "stillfist", "emberloft"]) {
  const D = CITY_ISO_DATA[city];
  out.blender[city] = D.buildings.map((b) => {
    const meta = blenderBuildingMeta(city, b.dest);
    const rect = blenderBuildingRect(b, city);
    if (!meta || !rect) return { dest: b.dest, ok: false };
    const south = isoProject(b.x + b.w, b.y + b.h);
    const anchorErr = Math.hypot(
      rect.x0 + meta.anchorFx * rect.w - south.x,
      rect.y0 + meta.anchorFy * rect.h - south.y);
    const diamondRatio = ((b.w + b.h) * 22) / rect.w;
    // Door axis: door tile center offset from the south corner
    // must land inside the sprite, west of the anchor.
    const doorDx = ((b.doorX + 0.5) - (b.x + b.w)) * 22;
    const doorAxisX = rect.x0 + meta.anchorFx * rect.w + doorDx;
    return {
      dest: b.dest, ok: true, src: meta.src, openSrc: meta.openSrc,
      anchorErr, diamondRatio, doorDx,
      doorInside: doorAxisX > rect.x0 + 20 && doorAxisX < rect.x0 + rect.w - 20,
      w: Math.round(rect.w), h: Math.round(rect.h),
    };
  });
}
out.winter = Object.entries(BLENDER_WINTER_BUILDINGS).map(([dest, meta]) => ({
  dest, src: meta.src, openSrc: meta.openSrc,
  rect: (() => {
    const b = CITY_ISO_DATA.town.buildings.find((bb) => bb.dest === dest);
    const r = blenderBuildingRect(b, "town", "winter");
    return r ? { w: Math.round(r.w), h: Math.round(r.h) } : null;
  })(),
}));
out.harborCenterReuse =
  BLENDER_CITY_BUILDINGS.harbor.center.src === BLENDER_CITY_BUILDINGS.town.center.src;
out.charSheets = {
  players: CHARACTERS.map((c) => ({
    id: c.id, slug: sheetSlugForCharacter("player:" + c.id),
    url: characterSheetUrl(PLAYER_SHEET_SLUGS[c.id] ?? "?"),
  })),
  npcs: Object.values(CITY_ISO_DATA).flatMap((D) => D.npcs.map((n) => ({
    id: n.id, slug: NPC_SHEET_SLUGS[n.id] ?? null,
  }))),
};
out.propUrls = Object.entries(BLENDER_PROPS).map(([kind, m]) => ({ kind, src: m.src }));
out.fillerUrls = Object.entries(BLENDER_FILLERS).map(([kind, m]) => ({ kind, src: m.src }));

// Exit/entry hardening + harbor redesign audit (Quinn/Rusty
// Dec 31: Oreholm Harbour walk teleported back to town; entry spawn
// hidden behind the old cottage).
out.exits = {};
const key = (x, y) => x + "," + y;
for (const city of ["town", "harbor"]) {
  const D = CITY_ISO_DATA[city];
  const entryTiles = [7, 8].map((y) => ({ x: DISTRICT_ENTRY_X[city], y }));
  // districtEntry agrees: town exit -> harbor entry, harbor exit -> town entry.
  const entryAgree = D.exits.every((e) => districtEntry(e).x === DISTRICT_ENTRY_X[e.to]);
  // Entry visible: no building slice that overlaps the sprite
  // (center +-16px) paints over it, and entry is >=2.5 tiles
  // from every exit (armed immediately, no bounce).
  const entryVisible = entryTiles.every((t) => {
    const depth = isoCharacterDepth(t.x, t.y, D.buildings);
    const cx = isoProject(t.x + 0.5, t.y + 0.5).x;
    return D.buildings.every((b) => {
      // Only buildings whose footprint diamond actually overlaps
      // the sprite horizontally can occlude it (outer slices are
      // infinite strips for sign overhang).
      const xs = [[b.x, b.y], [b.x + b.w, b.y], [b.x + b.w, b.y + b.h], [b.x, b.y + b.h]]
        .map(([x, y]) => isoProject(x, y).x);
      if (cx + 16 < Math.min(...xs) || cx - 16 > Math.max(...xs)) return true;
      return isoBuildingSlices(b).every((sl) =>
        !(cx + 16 >= sl.x0 && cx - 16 < sl.x1) || depth > sl.depth);
    });
  });
  // Harbor entry is far from exits (armed at once); town entry
  // is adjacent (shop sprite blocks x24-26) but starts UNARMED,
  // so arrival can never bounce back.
  const entryFar = entryTiles.every((t) => cityTileWalkable(city, t.x, t.y)
    && (city === "harbor"
      ? exitArmDistance(t.x + 0.5, t.y + 0.5, D.exits) > 2.5
      : exitArmDistance(t.x + 0.5, t.y + 0.5, D.exits) <= 2.5));
  // Trigger math: graze (tile center) never fires; outer third
  // fires only when armed.
  const e0 = D.exits[0];
  const outerCx = e0.x <= 1 ? 1.32 : 28.68;
  const trigger = {
    graze: isoExitTrigger(e0.x + 0.5, e0.y + 0.5, D.exits, true) === undefined,
    outerArmed: isoExitTrigger(outerCx, e0.y + 0.5, D.exits, true)?.to === e0.to,
    outerUnarmed: isoExitTrigger(outerCx, e0.y + 0.5, D.exits, false) === undefined,
    wrongRow: isoExitTrigger(outerCx, e0.y + 2.5, D.exits, true) === undefined,
  };
  // BFS: paths between in-district goals never cross an exit
  // (or door) tile; explicit exit goal still paths there.
  const exitKeys = new Set(D.exits.map((e) => key(e.x, e.y)));
  const doorKeys = new Set(D.buildings.map((b) => key(b.doorX, b.doorY)));
  const goals = city === "harbor"
    ? [[[5, 7], [4, 15]], [[5, 8], [25, 15]], [[14, 10], [14, 17]], [[25, 7], [4, 5]]]
    : [[[25, 7], [4, 15]], [[25, 8], [15, 6]], [[14, 10], [25, 15]]];
  const bfsClean = goals.every(([a, b]) => {
    const path = findDistrictPath(city, a, new Set([key(b[0], b[1])]));
    return path && path.every(([x, y]) =>
      !exitKeys.has(key(x, y)) && !doorKeys.has(key(x, y)));
  });
  const bfsExitGoal = (() => {
    const path = findDistrictPath(city, entryTiles[0] && [entryTiles[0].x, entryTiles[0].y],
      new Set([key(e0.x, e0.y)]));
    return path && path.length > 0
      && path[path.length - 1][0] === e0.x && path[path.length - 1][1] === e0.y;
  })();
  out.exits[city] = { entryVisible: entryVisible && entryAgree, entryFar, trigger, bfsClean, bfsExitGoal,
    entryX: DISTRICT_ENTRY_X[city] };
}
out.harborLayout = (() => {
  const D = CITY_ISO_DATA.harbor;
  const byDest = Object.fromEntries(D.buildings.map((b) => [b.dest, b]));
  return {
    cottageSouth: byDest.cottage.y === 11 && byDest.cottage.doorY === 14,
    lighthouseOffStreet: byDest.lighthouse.y === 10 && byDest.lighthouse.doorY === 14,
    noBuildingOnStreet: D.buildings.every((b) => b.y + b.h <= 7 || b.y >= 10),
    noDuplicateClubSign: !Object.values(D.signs).some((sg) => sg.title === "Oreholm Tide Club"),
    plazaPath: D.terrain.path.has("14,10") && D.terrain.path.has("5,7"),
    pierWalkable: cityTileWalkable("harbor", 14, 17) && cityTileWalkable("harbor", 15, 19),
    seaBlocked: !cityTileWalkable("harbor", 14, 20) && !cityTileWalkable("harbor", 5, 18),
  };
})();

// Render smoke per city (fake recording ctx, canvas fallback
// since no images load in node) at Full + Lite, plus winter.
const grad = { addColorStop() {} };
const mkCtx = (calls) => new Proxy({}, {
  get: (_t, prop) => {
    if (prop === "createLinearGradient") return () => grad;
    if (typeof prop === "string") return (...args) => { calls.push(prop); };
    return undefined;
  },
  set: () => true,
});
out.paint = {};
for (const city of ["town", "harbor", "stillfist", "emberloft"]) {
  const D = CITY_ISO_DATA[city];
  const [sx, sy] = SPAWN[city];
  const cam = isoCamera(sx, sy, D.mapW, D.mapH);
  for (const tier of [0, 2]) {
    const calls = [];
    const fakeCanvas = { width: 400, height: 44 };
    const scene = {
      city, mapW: D.mapW, mapH: D.mapH, terrain: D.terrain,
      buildings: D.buildings, signs: D.signs,
      exits: D.exits.map((e) => ({ x: e.x, y: e.y, dir: e.to === "harbor" ? 1 : -1 })),
      medal: true, season: "none",
      solidProps: D.props,
      fenceTiles: city === "town" || city === "harbor" ? D.terrain.fences : new Set(),
      cityProps: city === "stillfist"
        ? [{ kind: "meditationHut", x: 2, y: 14 }, { kind: "stanceStone", x: 10, y: 10, n: 1 },
           { kind: "bellPost", x: 11, y: 6 }, { kind: "yardPost", x: 23, y: 14 }]
        : city === "emberloft"
          ? [{ kind: "kiln", x: 2, y: 14 }, { kind: "brazier", x: 11, y: 6, n: 3, lit: true },
             { kind: "ashRoost", x: 10, y: 6, lit: true }, { kind: "windsock", x: 17, y: 6 },
             { kind: "perchRail", x: 23, y: 14 }]
          : city === "harbor"
            ? [{ kind: "boat", x: 9, y: 17, flip: 1 }, { kind: "buoy", x: 7, y: 19 }]
            : [],
      player: { px: sx, py: sy, facing: "down", frame: 0, name: "Rusty",
        character: "nova", appearance: characterById("nova").appearance,
        pose: { dir8: "down", frame: 2, idlePhase: 0.3, blink: false } },
      npcs: D.npcs.map((n) => ({
        id: n.id, name: n.name, appearance: characterById("ace").appearance,
        px: n.start[0], py: n.start[1], facing: "down", moving: false, frame: 0,
        pose: { dir8: "down-left", frame: -1, idlePhase: 0.5, blink: true },
      })),
      characterSprite: () => fakeCanvas,
      nameTag: () => fakeCanvas,
      buildingSign: () => fakeCanvas,
      shadow: () => fakeCanvas,
      spriteScale: 4,
    };
    drawIsoGround(mkCtx(calls), scene, cam.camX, cam.camY, tier, true, 1000);
    const ground = calls.length; calls.length = 0;
    drawIsoForeground(mkCtx(calls), scene, cam.camX, cam.camY, tier, true, 1000);
    out.paint[city + ":" + tier] = { ground, fg: calls.length };
    if (city === "town" && tier === 0) {
      const wcalls = [];
      drawIsoGround(mkCtx(wcalls), { ...scene, season: "winter" }, cam.camX, cam.camY, 0, true, 1000);
      drawIsoForeground(mkCtx(wcalls), { ...scene, season: "winter" }, cam.camX, cam.camY, 0, true, 1000);
      out.paint["town:winter"] = { ground: wcalls.length, fg: wcalls.length };
    }
  }
}

// SSR smoke: iso in every city, classic harbor unchanged.
const noop = () => {};
const baseProps = {
  harborMedal: false, onTravel: noop, playerName: "Rusty", character: "ace",
  medal: false, memberWins: 0, storyStage: 6, giftClaimed: false,
  miloRewardUntil: 0,
  stats: { wins: 0, cards: 0, unique: 0, packs: 0, unopenedPacks: 0, tokens: 0 },
  spawn: { x: 14, y: 10, facing: "down" },
  onEnter: noop, onNavigate: noop, onDuelMilo: noop, onClaimGift: noop,
  onSavePosition: noop, onTownViewChange: noop,
};
out.ssr = {};
for (const city of ["town", "harbor", "stillfist", "emberloft"]) {
  try {
    out.ssr["iso:" + city] = renderToString(
      <Overworld {...baseProps} city={city} townView="isometric" />).length;
  } catch (e) { out.ssr["iso:" + city] = "ERR " + String(e && e.message || e).slice(0, 160); }
}
try {
  out.ssr["classic:harbor"] = renderToString(
    <Overworld {...baseProps} city="harbor" townView="classic" />).length;
} catch (e) { out.ssr["classic:harbor"] = "ERR " + String(e && e.message || e).slice(0, 160); }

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

const CDN = "https://xnphtnhtudwygzyuzjwq.supabase.co/storage/v1/object/public/card-art/";
const PREFIX = { town: "town-v1", harbor: "harbor-v1", stillfist: "stillfist-v1", emberloft: "emberloft-v1" };
for (const city of ["town", "harbor", "stillfist", "emberloft"]) {
  const c = out.cities[city];
  check(`${city}: every walkable tile reachable from spawn (no pockets)`,
    c.unreachable.length === 0, c.unreachable.slice(0, 8).join(" "));
  check(`${city}: all ${c.buildingCount} doors walkable, fronts reachable`,
    c.doors.every((d) => d.doorWalkable && d.frontWalkable),
    JSON.stringify(c.doors.filter((d) => !d.doorWalkable || !d.frontWalkable)));
  check(`${city}: 2 disjoint routes spawn->every door front`,
    c.doors.every((d) => d.disjoint >= 2),
    JSON.stringify(c.doors.map((d) => d.dest + ":" + d.disjoint)));
  check(`${city}: south door aprons 3-wide clear`,
    c.doors.every((d) => d.apronClear),
    JSON.stringify(c.doors.filter((d) => !d.apronClear).map((d) => d.dest)));
  check(`${city}: NPC starts/patrols walkable + reachable-adjacent (${c.npcCount} NPCs)`,
    c.npcWalkable && c.npcAdjacent);
  check(`${city}: no sign on a path tile; signs reachable-adjacent`,
    c.signsOffPaths && c.signsAdjacent);
  check(`${city}: exits walkable+reachable, specials blocked+adjacent, fences/props block`,
    c.exitsOk && c.specialsOk && c.fencesBlocked && c.propsBlocked && c.propsOffPaths);
  check(`${city}: door approach depth samples clean (${c.depth.sampled} samples)`,
    c.depth.frontBad === 0 && c.depth.behindBad === 0, JSON.stringify(c.depth));
  const bl = out.blender[city];
  check(`${city}: Blender sprite + open variant per building at ${PREFIX[city]}`,
    bl.every((b) => b.ok
      && (b.src.startsWith(CDN + PREFIX[city] + "/")
        || (city === "harbor" && b.dest === "center" && b.src.startsWith(CDN + "town-v1/")))
      && b.openSrc.includes("-v2/") && b.openSrc.endsWith("-open.webp")),
    JSON.stringify(bl.map((b) => b.src)));
  check(`${city}: anchors on south corner, door axis inside sprite, diamond ratio sane`,
    bl.every((b) => b.anchorErr < 1e-6 && b.doorInside
      && b.diamondRatio > 0.7 && b.diamondRatio < 0.9),
    JSON.stringify(bl.map((b) => b.dest + " " + b.w + "x" + b.h + " r=" + b.diamondRatio.toFixed(2))));
  for (const tier of [0, 2]) {
    const p = out.paint[`${city}:${tier}`];
    check(`${city}: iso paint tier ${tier} paints ground+foreground (canvas fallback)`,
      p.ground > 200 && p.fg > 50, JSON.stringify(p));
  }
  check(`${city}: SSR iso Overworld renders`,
    typeof out.ssr["iso:" + city] === "number" && out.ssr["iso:" + city] > 500,
    String(out.ssr["iso:" + city]));
}
check("winter town: 5 winter-v1 sprites, sane rects, canvas-overlay door (no open render)",
  out.winter.length === 5 && out.winter.every((w) =>
    w.src.startsWith(CDN + "winter-v1/") && w.src.endsWith("-winter.webp")
    && w.openSrc === "" && w.rect && w.rect.w > 200),
  JSON.stringify(out.winter));
check("town winter paint smoke", out.paint["town:winter"].ground > 200);
check("harbor center reuses town card-center sprite", out.harborCenterReuse);
check("players: all 5 map to walk sheets (ace town-v1, others chars-v1)",
  out.charSheets.players.every((p) => p.slug
    && (p.id === "ace" ? p.url === CDN + "town-v1/ace-walk-sheet.webp"
      : p.url === CDN + "chars-v1/" + p.slug + ".webp")),
  JSON.stringify(out.charSheets.players));
check(`NPCs: all ${out.charSheets.npcs.length} overworld NPC ids map to chars-v1 slugs`,
  out.charSheets.npcs.every((n) => n.slug),
  JSON.stringify(out.charSheets.npcs.filter((n) => !n.slug)));
check("props: all props-v1 URL patterns",
  out.propUrls.length >= 11 && out.propUrls.every((p) =>
    p.src.startsWith(CDN + "props-v1/") && p.src.endsWith(".webp")),
  JSON.stringify(out.propUrls.map((p) => p.kind)));
check("filler: meditation hut stillfist-v1 (glassworks deliberately unplaced)",
  out.fillerUrls.length === 1
    && out.fillerUrls[0].src === CDN + "stillfist-v1/meditation-hut.webp");
check("classic harbor SSR unchanged renders",
  typeof out.ssr["classic:harbor"] === "number" && out.ssr["classic:harbor"] > 500,
  String(out.ssr["classic:harbor"]));

for (const city of ["town", "harbor"]) {
  const x = out.exits[city];
  check(`${city}: entry spawn visible (no building paints over player) + exit arming safe on arrival`,
    x.entryVisible && x.entryFar, JSON.stringify(x));
  check(`${city}: iso exit trigger = outer third + armed only (graze/unarmed/wrong-row never fire)`,
    x.trigger.graze && x.trigger.outerArmed && x.trigger.outerUnarmed && x.trigger.wrongRow,
    JSON.stringify(x.trigger));
  check(`${city}: tap BFS never routes through exit/door tiles; explicit exit goal paths`,
    x.bfsClean && x.bfsExitGoal, JSON.stringify(x));
}
check("harbor redesign: cottage/lighthouse south row, street clear, plaza+pier, no duplicate club sign",
  Object.values(out.harborLayout).every(Boolean), JSON.stringify(out.harborLayout));
console.log(failures ? `\n${failures} FAILURES` : "\nALL PASS");
process.exit(failures ? 1 : 0);
