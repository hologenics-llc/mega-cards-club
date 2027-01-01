// Isometric Kingsport prototype tests.
//
// - Projection/unprojection round-trip for every town tile, and
//   tap picking (tile center -> same tile) under a real camera.
// - Controls: free continuous movement (iso-free.ts) — 8-way
//   screen-relative input, diagonal speed normalized in screen
//   space, smooth accel/stop, circle collision + wall sliding,
//   soft NPC push-out, door/exit tile entry, tap-path smoothing
//   + steering arrival, nearest-tile save round-trip. The old
//   alternating-step helpers are still checked as projection
//   documentation.
// - Depth: buildings render as per-tile depth slices; EVERY
//   perimeter tile of every building audited — south row + east
//   column (incl. SW/NE/SE corners and the tile left of each door)
//   in front of the wall slice at the character's center, north
//   row + west column behind. Trees audited on all 8 neighbors.
// - Walkability parity: iso view walks the classic grid — doors,
//   exits, NPC starts/patrols, spawn walkable; building interiors,
//   water, trees, fences, signs blocked.
// - Save settings: legacy save normalizes to classic, isometric
//   persists, junk values fall back to classic.
// - Render smoke: Overworld SSR-renders in classic, iso town, and
//   iso-setting harbor (classic there); the iso painter runs
//   against a recording fake ctx and paints ground + objects.
// Run: node scripts/test-iso-town.mjs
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

const tmp = mkdtempSync(join(tmpdir(), "mcc-iso-"));
const entry = join(tmp, "entry.tsx");
writeFileSync(entry, `
import React from "react";
import { renderToString } from "react-dom/server";
import {
  isoProject, isoUnproject, isoTileAtScreen, isoCamera,
  isoScreenDirPair, isoScreenStep, isoScreenVector, isoEntityDepth,
  isoPropDepth, isoBuildingSlices, isoBuildingSliceAt, isoCharacterDepth, isoDoorBayGeometry,
  isoDoorOpenAmount, isoInDoorFrontZone, layoutIsoNameTags, fenceSegments,
  isoBuildingScreenBounds,
} from ${JSON.stringify(join(root, "src/iso.ts"))};
import {
  DEFAULT_TOWN_SEASON, drawIsoGround, drawIsoForeground,
  ISO_PARALLAX, isoBackdropOffset, isoBuildingHeight,
  isoBuildingProportions, isoSkirtDetail, isoTownDecorForSeason,
  paintIsoTown,
} from ${JSON.stringify(join(root, "src/iso-town.ts"))};
import {
  isoCircleCollides, isoFreePose, isoFreeSpawn, isoFreeSpeedScreen, isoFreeStep,
  isoGridVelToScreen, isoNearestTile, isoScreenInput, isoSegmentClear,
  isoSmoothPath, isoSteerVelocity, ISO_FREE_MAX_SCREEN_SPEED,
} from ${JSON.stringify(join(root, "src/iso-free.ts"))};
import {
  DIR8_ALL, WALK_FRAMES, WALK_FRAME_PX, WALK_STEP_PX, WALK_STRIDE_PX,
  dir8FromFacing, dir8FromScreenVector, facingFromDir8, idlePoseAt,
  poseCacheKey, poseFromMotion, quantizeIdlePhase, walkFrameFromDistance,
  walkPoseParams,
} from ${JSON.stringify(join(root, "src/iso-anim.ts"))};
import { Overworld, townTileWalkable, TOWN_ISO_DATA } from ${JSON.stringify(join(root, "src/Overworld.tsx"))};
import { normalizeSave } from ${JSON.stringify(join(root, "src/local-api.ts"))};
import {
  DOOR_ENTER_MS, DOOR_EXIT_MS, doorFrontPoint, doorThreshold,
  doorTransitionAt,
} from ${JSON.stringify(join(root, "src/door-transition.ts"))};
import { CHARACTERS, characterById, drawDuelist, drawDuelistPose } from ${JSON.stringify(join(root, "src/sprites.tsx"))};
import {
  ACE_ROW_BY_DIR8, BLENDER_BUILDINGS, aceCell, blenderBuildingRect, blenderDoorCrossfade,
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

const out = {};
const { mapW, mapH, buildings, signs, exits, npcs, props } = TOWN_ISO_DATA;

// Projection round-trip + tap picking under camera at spawn.
let roundTrip = true, pickOk = true;
const cam = isoCamera(14, 8, mapW, mapH);
for (let y = 0; y < mapH; y++) for (let x = 0; x < mapW; x++) {
  const p = isoProject(x + 0.5, y + 0.5);
  const u = isoUnproject(p.x, p.y);
  if (Math.abs(u.tx - (x + 0.5)) > 1e-9 || Math.abs(u.ty - (y + 0.5)) > 1e-9) roundTrip = false;
  const t = isoTileAtScreen(p.x - cam.camX, p.y - cam.camY, cam.camX, cam.camY);
  if (t.x !== x || t.y !== y) pickOk = false;
}
out.roundTrip = roundTrip; out.pickOk = pickOk;

// Controls: screen-relative alternation. 8 held steps in each
// screen direction must net a straight screen-axis move (zero
// drift on the other axis), alternating the two grid components.
const GRID_STEP = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
out.sequences = {};
out.netScreen = {};
for (const d of ["up", "right", "down", "left"]) {
  const seq = Array.from({ length: 8 }, (_, i) => isoScreenStep(d, i));
  out.sequences[d] = seq;
  let legendaryDeed = 0, gy = 0, sx = 0, sy = 0;
  for (const g of seq) {
    legendaryDeed += GRID_STEP[g][0]; gy += GRID_STEP[g][1];
    const v = isoScreenVector(g); sx += v.x; sy += v.y;
  }
  out.netScreen[d] = { legendaryDeed, gy, sx, sy };
}
out.pairs = Object.fromEntries(
  ["up", "right", "down", "left"].map((d) => [d, isoScreenDirPair(d)]),
);

// Depth audit: every perimeter tile of every building. The slice
// containing the character's screen-center x is the wall segment
// that would paint over/under them. South row + east column
// (corners included) must be IN FRONT of that slice; north row +
// west column must be BEHIND. This is the regression test for the
// sprite clipping into the wall left of each door.
out.perimeter = [];
for (const b of buildings) {
  const tiles = [];
  for (let px = b.x - 1; px <= b.x + b.w; px++) {
    tiles.push({ px, py: b.y + b.h, want: "front", side: "south" });
    if (px < b.x + b.w) tiles.push({ px, py: b.y - 1, want: "behind", side: "north" });
  }
  for (let py = b.y; py < b.y + b.h; py++) {
    tiles.push({ px: b.x + b.w, py, want: "front", side: "east" });
    tiles.push({ px: b.x - 1, py, want: "behind", side: "west" });
  }
  // NE corner (east column, north row) is front of the east face.
  tiles.push({ px: b.x + b.w, py: b.y - 1, want: "front", side: "ne-corner" });
  for (const t of tiles) {
    const centerX = isoProject(t.px + 0.5, t.py + 0.5).x;
    const slice = isoBuildingSliceAt(b, centerX);
    const ed = isoEntityDepth(t.px, t.py);
    const got = ed > slice.depth ? "front" : "behind";
    out.perimeter.push({
      building: b.dest, ...t, got, ok: got === t.want,
      slice: slice.face + slice.index, ed, sd: slice.depth,
    });
  }
}
out.sliceCounts = buildings.map((b) => isoBuildingSlices(b).length);
out.sliceExpected = buildings.map((b) => b.w + b.h);
out.leftOfDoor = buildings.map((b) => {
  const px = b.doorX - 1, py = b.y + b.h;
  const slice = isoBuildingSliceAt(b, isoProject(px + 0.5, py + 0.5).x);
  return isoEntityDepth(px, py) > slice.depth;
});


// Door-front depth zone (Silas): fractional free-movement
// positions all around every apron/perimeter front — sprite
// (30px wide) must sort in front of EVERY slice it overlaps,
// not just the center slice (the west-approach clipping bug).
// North/west behind positions get no boost and stay occluded.
out.doorFrontDepth = { frontBad: [], behindBad: [], sampled: 0 };
for (const b of buildings) {
  const slices = isoBuildingSlices(b);
  const frontSamples = [];
  for (let py = b.y + b.h - 0.45; py <= b.y + b.h + 2.01; py += 0.25)
    for (let px = b.x - 1; px <= b.x + b.w + 0.01; px += 0.25)
      frontSamples.push([px, py]);
  for (let px = b.x + b.w - 0.45; px <= b.x + b.w + 2.01; px += 0.25)
    for (let py = b.y - 1; py <= b.y + b.h + 0.01; py += 0.25)
      frontSamples.push([px, py]);
  for (const [px, py] of frontSamples) {
    out.doorFrontDepth.sampled++;
    const depth = isoCharacterDepth(px, py, buildings);
    const cx = isoProject(px + 0.5, py + 0.5).x;
    for (const sl of slices) {
      if (cx + 16 >= sl.x0 && cx - 16 < sl.x1 && depth <= sl.depth) {
        out.doorFrontDepth.frontBad.push({ dest: b.dest, px, py, slice: sl.face + sl.index, depth, sd: sl.depth });
      }
    }
  }
  const behindSamples = [];
  for (let px = b.x; px < b.x + b.w - 0.5; px += 0.5) behindSamples.push([px, b.y - 1]); // NE corner is front
  for (let py = b.y; py < b.y + b.h - 0.5; py += 0.5) behindSamples.push([b.x - 1, py]); // SW corner is front
  for (const [px, py] of behindSamples) {
    if (isoInDoorFrontZone(px, py, b)
      || isoCharacterDepth(px, py, [b]) !== isoEntityDepth(px, py)) {
      out.doorFrontDepth.behindBad.push({ dest: b.dest, px, py });
    }
  }
}
// Doors open on approach: full at front, partial ~2 tiles, shut far.
out.doorOpen = buildings.map((b) => {
  const fx = b.doorX + 0.5, fy = b.y + b.h + 0.5;
  return {
    atFront: isoDoorOpenAmount(fx, fy, b),
    twoSouth: isoDoorOpenAmount(fx, fy + 2, b),
    far: isoDoorOpenAmount(fx, fy + 4, b),
    monotonic: [0, 0.5, 1, 1.5, 2, 2.5].every((d, i, arr) =>
      i === 0 || isoDoorOpenAmount(fx, fy + d, b) <= isoDoorOpenAmount(fx, fy + arr[i - 1], b)),
  };
});
// Name-tag de-overlap: Pip/Cora diagonal stack + triple stack.
{
  const pip = { x: 180, y: 220, w: 34, h: 11 };
  const cora = { x: 160, y: 231, w: 40, h: 11 };
  const offs = layoutIsoNameTags([pip, cora]);
  const boxes = [pip, cora].map((t, i) => ({ ...t, y: t.y + offs[i] }));
  const overlap = boxes[0].x < boxes[1].x + boxes[1].w && boxes[0].x + boxes[0].w > boxes[1].x
    && boxes[0].y < boxes[1].y + boxes[1].h && boxes[0].y + boxes[0].h > boxes[1].y;
  const triple = layoutIsoNameTags([pip, { ...pip }, { ...pip }]);
  out.tagLayout = { offs, overlap, triple, playerFirst: offs[0] === 0 };
}

// Tree/prop depth audit: all 8 neighbors of a tree tile.
out.treeAudit = {};
for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
  if (!dx && !dy) continue;
  const ed = isoEntityDepth(10 + dx, 10 + dy);
  out.treeAudit[dx + "," + dy] = ed > isoPropDepth(10, 10) ? "front" : "behind";
}

// Walkability parity samples.
out.doorsWalkable = buildings.every((b) => townTileWalkable(b.doorX, b.doorY));
out.buildingBlocked = buildings.every((b) =>
  !townTileWalkable(b.x, b.y) && !townTileWalkable(b.x + b.w - 1, b.y + b.h - 1));
out.exitsWalkable = exits.every((e) => townTileWalkable(e.x, e.y));
out.spawnWalkable = townTileWalkable(14, 10) && townTileWalkable(15, 6) && townTileWalkable(4, 15);
out.pondBlocked = !townTileWalkable(10, 16) && !townTileWalkable(9, 16);
out.signsBlocked = Object.keys(signs).every((k) => {
  const [x, y] = k.split(",").map(Number);
  return !townTileWalkable(x, y);
});
out.npcTilesWalkable = npcs.every((n) =>
  townTileWalkable(n.start[0], n.start[1]) &&
  n.patrol.every(([x, y]) => townTileWalkable(x, y)));
out.borderBlocked = !townTileWalkable(0, 0) && !townTileWalkable(29, 10) && !townTileWalkable(15, 20);
// Layout overhaul guards: door aprons clear, no tree near doors/NPCs,
// fence (not tree) border, sparse trees.
const T = TOWN_ISO_DATA.terrain;
out.doorApronsClear = buildings.every((b) =>
  [-1, 0, 1].every((dx) => townTileWalkable(b.doorX + dx, b.y + b.h) || Boolean(signs[(b.doorX + dx) + "," + (b.y + b.h)])) &&
  townTileWalkable(b.doorX, b.y + b.h));
out.noTreeNearDoorsNpcs = [...T.trees].every((k) => {
  const [x, y] = k.split(",").map(Number);
  const nearDoor = buildings.some((b) => Math.abs(x - b.doorX) <= 2 && y >= b.y + b.h - 1 && y <= b.y + b.h + 2);
  const nearNpc = npcs.some((n) => Math.abs(x - n.start[0]) <= 1 && Math.abs(y - n.start[1]) <= 1);
  return !nearDoor && !nearNpc;
});
out.borderFenceNotTrees = T.fences.has("0,10") && T.fences.has("15,0") && !T.trees.has("0,10") && T.trees.size <= 10;
// Fence geometry audit (Rusty double-row bug): segments are
// single edge-aligned lines — no tile emits two parallel
// segments, consecutive run segments share endpoints, corners
// join, run ends at the east exit gap + garden gate are flagged
// for gate posts, and no second fence column hugs the border
// (side yards are hedges now).
{
  const segs = fenceSegments(T.fences, mapW, mapH);
  const byTile = {};
  for (const sg of segs) (byTile[sg.x + "," + sg.y] ??= []).push(sg);
  const noParallel = Object.values(byTile).every((list) =>
    new Set(list.map((sg) => sg.axis)).size === list.length);
  const segAt = (x, y, axis) => segs.find((sg) => sg.x === x && sg.y === y && sg.axis === axis);
  const joined = (s1, s2) => s1 && s2 &&
    ((s1.b.x === s2.a.x && s1.b.y === s2.a.y) ||
     (s1.a.x === s2.b.x && s1.a.y === s2.b.y) ||
     (s1.b.x === s2.b.x && s1.b.y === s2.b.y) ||
     (s1.a.x === s2.a.x && s1.a.y === s2.a.y));
  out.fenceAudit = {
    segmentCount: segs.length,
    fenceTiles: T.fences.size,
    noParallel,
    // South border is one north-edge line; east border one
    // west-edge line; garden one west-edge column.
    southLine: segs.filter((sg) => sg.y === mapH - 1 && sg.axis === "h")
      .every((sg) => sg.edge === "north"),
    eastLine: segs.filter((sg) => sg.x === mapW - 1 && sg.axis === "v")
      .every((sg) => sg.edge === "west"),
    gardenLine: [16, 17, 18].every((y) => {
      const sg = segAt(16, y, "v");
      return sg && sg.edge === "west";
    }),
    runJoined: joined(segAt(10, mapH - 1, "h"), segAt(11, mapH - 1, "h")) &&
      joined(segAt(16, 16, "v"), segAt(16, 17, "v")),
    cornersJoined: [[0, 0], [mapW - 1, 0], [0, mapH - 1], [mapW - 1, mapH - 1]]
      .every(([x, y]) => joined(segAt(x, y, "h"), segAt(x, y, "v"))),
    exitGateEnds: segAt(mapW - 1, 6, "v")?.endB === true &&
      segAt(mapW - 1, 9, "v")?.endA === true &&
      !T.fences.has((mapW - 1) + ",7") && !T.fences.has((mapW - 1) + ",8"),
    gardenGateEnds: segAt(16, 16, "v")?.endA === true &&
      segAt(16, 18, "v")?.endB === true,
    noBorderDoubleColumn: ![1, 2, 3, 4].some((y) => T.fences.has("1," + y)) &&
      ![2, 3].some((y) => T.fences.has("28," + y)) &&
      props.filter((prop) => prop.kind === "hedge" && prop.street).length >= 6,
    fenceTilesBlocked: [...T.fences].every((k) => {
      const [x, y] = k.split(",").map(Number);
      return !townTileWalkable(x, y);
    }),
  };
}
// Solid-prop audit: every registered fountain/statue/lamp/bench/
// crate/barrel/pot/hedge/pack-stand/mailbox/sign-post tile blocks
// the shared classic/iso grid, without sealing doors, NPC routes,
// exits, or sign tiles. Ground decor stays walkable.
{
  const propKeys = props.map((prop) => prop.x + "," + prop.y);
  const npcTiles = new Set(npcs.flatMap((n) => [n.start, ...n.patrol].map(([x, y]) => x + "," + y)));
  out.propAudit = {
    count: props.length,
    kinds: [...new Set(props.map((prop) => prop.kind))].sort(),
    uniqueTiles: new Set(propKeys).size === propKeys.length,
    allBlocked: props.every((prop) => !townTileWalkable(prop.x, prop.y)),
    terrainMatches: propKeys.every((k) => T.props.has(k)) && T.props.size === propKeys.length,
    clearOfDoors: props.every((prop) => buildings.every((b) =>
      !(prop.x === b.doorX && prop.y === b.doorY) &&
      !(prop.y === b.y + b.h && Math.abs(prop.x - b.doorX) <= 1))),
    clearOfNpcsExitsSigns: props.every((prop) => {
      const k = prop.x + "," + prop.y;
      return !npcTiles.has(k) && !signs[k] &&
        !exits.some((e) => e.x === prop.x && e.y === prop.y);
    }),
    clearOfBuildings: props.every((prop) => buildings.every((b) =>
      !(prop.x >= b.x && prop.x < b.x + b.w && prop.y >= b.y && prop.y < b.y + b.h))),
    overlaps: props.filter((prop) => {
      const k = prop.x + "," + prop.y;
      return npcTiles.has(k) || signs[k] ||
        exits.some((e) => e.x === prop.x && e.y === prop.y) ||
        buildings.some((b) => prop.x >= b.x && prop.x < b.x + b.w &&
          prop.y >= b.y && prop.y < b.y + b.h);
    }).map((prop) => prop.kind + "@" + prop.x + "," + prop.y),
    groundDecorWalkable: townTileWalkable(18, 16) && townTileWalkable(20, 18) &&
      townTileWalkable(11, 12) && townTileWalkable(14, 7),
  };
  const fountain = props.find((prop) => prop.kind === "fountain");
  out.fountainTile = fountain && { x: fountain.x, y: fountain.y };
  // Tap-path BFS over the same walkability the Overworld uses:
  // the fountain goal is unreachable, its garden neighbors and a
  // route around it are reachable, and no path crosses a prop.
  const bfsPath = (start, goal) => {
    const startK = start[0] + "," + start[1], goalK = goal[0] + "," + goal[1];
    if (!townTileWalkable(goal[0], goal[1])) return null;
    const prev = new Map([[startK, null]]);
    const queue = [start];
    while (queue.length) {
      const [cx, cy] = queue.shift();
      if (cx + "," + cy === goalK) break;
      for (const [dx, dy] of [[0,-1],[0,1],[-1,0],[1,0]]) {
        const nx = cx + dx, ny = cy + dy, nk = nx + "," + ny;
        if (prev.has(nk) || !townTileWalkable(nx, ny)) continue;
        prev.set(nk, cx + "," + cy);
        queue.push([nx, ny]);
      }
    }
    if (!prev.has(goalK)) return null;
    const path = [];
    for (let k = goalK; k; k = prev.get(k)) path.unshift(k);
    return path;
  };
  const around = bfsPath([19, 15], [20, 18]);
  out.fountainPath = {
    goalBlocked: bfsPath([19, 15], [fountain.x, fountain.y]) === null,
    northReachable: Boolean(bfsPath([14, 10], [19, 16])),
    aroundReachable: Boolean(around),
    aroundAvoidsProps: Boolean(around) && around.every((k) => !T.props.has(k)),
  };
}
// ---- Quinn full-map walkthrough (Dec 31) ----
// Every walkable tile reachable from the plaza; every building
// door reachable by TWO vertex-disjoint routes (max-flow) from
// the plaza and reachable from east exit / south path / house;
// NPCs, signs, pond bank, garden, fountain, exits all have a
// reachable adjacent tile; no prop or sign sits on a path tile;
// primary streets/lanes run continuous. This is the test that
// would have caught the lamp/mailbox/crate sealing Your House.
{
  const W = (x, y) => townTileWalkable(x, y);
  const bfsSet = (start) => {
    const seen = new Set([start[0] + "," + start[1]]);
    const q = [start];
    while (q.length) {
      const [cx, cy] = q.shift();
      for (const [dx, dy] of [[0,-1],[0,1],[-1,0],[1,0]]) {
        const nx = cx + dx, ny = cy + dy, k = nx + "," + ny;
        if (!seen.has(k) && W(nx, ny)) { seen.add(k); q.push([nx, ny]); }
      }
    }
    return seen;
  };
  const plaza = [14, 10];
  const reach = bfsSet(plaza);
  const unreachable = [];
  for (let y = 0; y < mapH; y++) for (let x = 0; x < mapW; x++)
    if (W(x, y) && !reach.has(x + "," + y)) unreachable.push(x + "," + y);
  // Vertex-disjoint path count (capped at 2) via node-split
  // max-flow: each tile capacity 1 except start/goal.
  const disjointPaths = (start, goal) => {
    const id = (x, y) => y * mapW + x;
    const N = mapW * mapH * 2;
    const adj = Array.from({ length: N }, () => []);
    const addEdge = (u, v, cap) => {
      adj[u].push({ to: v, cap, rev: adj[v].length });
      adj[v].push({ to: u, cap: 0, rev: adj[u].length - 1 });
    };
    for (let y = 0; y < mapH; y++) for (let x = 0; x < mapW; x++) {
      if (!W(x, y)) continue;
      const cap = (x === start[0] && y === start[1]) ||
        (x === goal[0] && y === goal[1]) ? 99 : 1;
      addEdge(id(x, y) * 2, id(x, y) * 2 + 1, cap);
      for (const [dx, dy] of [[0,-1],[0,1],[-1,0],[1,0]]) {
        const nx = x + dx, ny = y + dy;
        if (W(nx, ny)) addEdge(id(x, y) * 2 + 1, id(nx, ny) * 2, 99);
      }
    }
    const src = id(start[0], start[1]) * 2 + 1;
    const dst = id(goal[0], goal[1]) * 2;
    let flow = 0;
    while (flow < 2) {
      const prev = new Array(N).fill(null);
      const q = [src]; prev[src] = { from: -1, edge: -1 };
      while (q.length && !prev[dst]) {
        const u = q.shift();
        adj[u].forEach((e, i) => {
          if (e.cap > 0 && !prev[e.to]) { prev[e.to] = { from: u, edge: i }; q.push(e.to); }
        });
      }
      if (!prev[dst]) break;
      let v = dst;
      while (v !== src) {
        const { from, edge } = prev[v];
        adj[from][edge].cap -= 1;
        adj[v][adj[from][edge].rev].cap += 1;
        v = from;
      }
      flow++;
    }
    return flow;
  };
  const sources = { plaza, exit: [27, 7], south: [14, 19], house: [4, 15] };
  const sourceReach = Object.fromEntries(
    Object.entries(sources).map(([k, v]) => [k, bfsSet(v)]));
  const adjacentReachable = (x, y) =>
    [[0,-1],[0,1],[-1,0],[1,0]].some(([dx, dy]) =>
      reach.has((x + dx) + "," + (y + dy)));
  out.walkthrough = {
    unreachable,
    doors: buildings.map((b) => {
      const front = [b.doorX, b.y + b.h];
      return {
        dest: b.dest,
        disjointFromPlaza: disjointPaths(plaza, front),
        fromAllSources: Object.values(sourceReach)
          .every((r) => r.has(front[0] + "," + front[1]) &&
            r.has(b.doorX + "," + b.doorY)),
      };
    }),
    npcsReachable: npcs.every((n) => adjacentReachable(n.start[0], n.start[1])),
    signsReachable: Object.keys(signs).every((k) => {
      const [x, y] = k.split(",").map(Number);
      return adjacentReachable(x, y);
    }),
    exitsReachable: exits.every((e) => reach.has(e.x + "," + e.y)),
    pondBank: adjacentReachable(10, 16) && reach.has("10,15"),
    garden: reach.has("18,16") && reach.has("20,18") &&
      adjacentReachable(19, 17),
    propsOffPaths: props.every((prop) => !T.path.has(prop.x + "," + prop.y)),
    signsOffPaths: Object.keys(signs).every((k) => !T.path.has(k)),
    noBuildingSigns: Object.values(signs).every((sg) =>
      !buildings.some((b) => sg.title === b.name)),
    streetsContinuous:
      [7, 8].every((y) => { for (let x = 1; x <= 28; x++) if (!W(x, y)) return false; return true; }) &&
      (() => { for (let x = 2; x <= 27; x++) if (!W(x, 15)) return false; return true; })() &&
      (() => { for (let y = 8; y <= 19; y++) if (!W(7, y) || !W(22, y)) return false; return true; })(),
  };
}
// Door transition contract: enter aligns at front, walks north
// to threshold, fade black only at the end; exit fades in and
// walks south out; fadeOnly never moves.
{
  const b = buildings.find((bb) => bb.dest === "center");
  const front = doorFrontPoint(b.doorX, b.y + b.h);
  const enter = {
    kind: "enter", dest: "center", startAt: 1000, durMs: DOOR_ENTER_MS,
    from: { x: front.x - 1.2, y: front.y + 0.4 }, via: front,
    to: doorThreshold(b.doorX, b.doorY), fadeOnly: false,
  };
  const e0 = doorTransitionAt(enter, 1000);
  const eMid = doorTransitionAt(enter, 1000 + DOOR_ENTER_MS * 0.45);
  const eEnd = doorTransitionAt(enter, 1000 + DOOR_ENTER_MS);
  const exit = {
    kind: "exit", dest: "center", startAt: 0, durMs: DOOR_EXIT_MS,
    from: doorThreshold(b.doorX, b.doorY), via: front,
    to: { x: front.x, y: front.y + 0.35 }, fadeOnly: false,
  };
  const x0 = doorTransitionAt(exit, 0);
  const xEnd = doorTransitionAt(exit, DOOR_EXIT_MS);
  const fadeOnly = doorTransitionAt(
    { ...enter, fadeOnly: true, via: null }, 1000 + DOOR_ENTER_MS);
  out.doorTransition = {
    enterStartsClear: e0.fade === 0 && e0.walking,
    enterAlignsFront: Math.hypot(eMid.pos.x - front.x, eMid.pos.y - front.y) < 0.05 &&
      eMid.fade < 0.1,
    enterEndsBlackAtThreshold: eEnd.done && eEnd.fade === 1 &&
      Math.abs(eEnd.pos.y - (b.doorY + 0.72)) < 1e-9,
    exitStartsBlack: x0.fade === 1,
    exitEndsClearSouth: xEnd.done && xEnd.fade === 0 &&
      xEnd.pos.y > front.y,
    fadeOnlyStill: fadeOnly.fade === 1 &&
      fadeOnly.pos.x === enter.from.x && !fadeOnly.walking,
  };
}
// Camera/edge steadiness (Quinn Dec 31: land/edge shifted while
// walking). Skirt marks world-anchored, parallax subtle+snapped,
// paint camera integer at every position along a walk.
{
  const sw1 = isoSkirtDetail("sw"), sw2 = isoSkirtDetail("sw");
  const se = isoSkirtDetail("se");
  const near0 = isoBackdropOffset(true, 0, 0, ISO_PARALLAX.near.x, ISO_PARALLAX.near.y, -160, -46);
  const near1 = isoBackdropOffset(true, 400, 200, ISO_PARALLAX.near.x, ISO_PARALLAX.near.y, -160, -46);
  const far1 = isoBackdropOffset(false, 400, 200, ISO_PARALLAX.far.x, ISO_PARALLAX.far.y, -110, -30);
  const far0 = isoBackdropOffset(false, 0, 0, ISO_PARALLAX.far.x, ISO_PARALLAX.far.y, -110, -30);
  // Sweep camera along a diagonal walk: painted cam always
  // integer, backdrop offsets integer and monotonic, skirt
  // fractions constant.
  const fakeCanvas = { getContext: () => null };
  const sceneStub = {
    mapW, mapH, terrain: T, buildings, signs, exits, medal: false,
    player: { px: 14, py: 10, facing: "down", frame: 0, name: "Q",
      character: "ace", appearance: CHARACTERS[0].appearance },
    npcs: [], characterSprite: () => fakeCanvas,
    nameTag: () => fakeCanvas, buildingSign: () => fakeCanvas,
    shadow: () => fakeCanvas, spriteScale: 4,
  };
  let camInteger = true, offsetInteger = true;
  for (let i = 0; i <= 40; i++) {
    const cx = -200 + i * 17.37, cy = -40 + i * 6.91;
    const painted = paintIsoTown(fakeCanvas, fakeCanvas, sceneStub,
      { bgScale: 1.25, fgScale: 2, tier: 1, animated: false, now: 0, camX: cx, camY: cy });
    if (!Number.isInteger(painted.camX) || !Number.isInteger(painted.camY)) camInteger = false;
    const off = isoBackdropOffset(true, cx, cy, ISO_PARALLAX.near.x, ISO_PARALLAX.near.y, -160, -46);
    if (!Number.isInteger(off.dx) || !Number.isInteger(off.dy)) offsetInteger = false;
  }
  out.edgeSteady = {
    skirtStable: JSON.stringify(sw1) === JSON.stringify(sw2) &&
      JSON.stringify(sw1) !== JSON.stringify(se),
    nearParallaxPx: Math.abs(near1.dx - near0.dx),
    farParallaxPx: Math.abs(far1.dx - far0.dx),
    camInteger, offsetInteger,
  };
}
// Seasonal decor: everyday town is card-city, winter is opt-in.
out.seasonDecor = {
  defaultSeason: DEFAULT_TOWN_SEASON,
  everyday: isoTownDecorForSeason(),
  winter: isoTownDecorForSeason("winter"),
};

// Save settings normalization.
out.legacyClassic = normalizeSave({ epoch: 2, flags: { story: 6 } })?.settings.townView === "classic";
out.isoMigratesClassic = normalizeSave({ epoch: 2, flags: { story: 6 }, settings: { townView: "isometric" } })?.settings.townView === "classic";
out.isoPersists = normalizeSave({ epoch: 2, flags: { story: 6 }, settings: { townView: "isometric", townViewDefaultVersion: 1 } })?.settings.townView === "isometric";
out.junkClassic = normalizeSave({ epoch: 2, flags: { story: 6 }, settings: { townView: "3d" } })?.settings.townView === "classic";

// Iso painter against a recording fake ctx.
const calls = [];
const grad = { addColorStop() {} };
const fakeCtx = new Proxy({}, {
  get: (_t, prop) => {
    if (prop === "createLinearGradient") return () => grad;
    if (typeof prop === "string") return (...args) => { calls.push(prop); };
    return undefined;
  },
  set: () => true,
});
const fakeCanvas = { width: 400, height: 44 };
const scene = {
  mapW, mapH,
  terrain: {
    path: new Set(["14,7"]), water: new Set(["10,16"]), trees: new Set(["8,2", "0,0"]),
    fences: new Set(["16,13"]), flowers: new Set(["18,14", "19,17", "10,12", "19,12"]),
    sand: new Set(), dock: new Set(), props: T.props,
  },
  buildings, signs, exits, medal: true, season: DEFAULT_TOWN_SEASON,
  player: { px: 14, py: 6, facing: "down", frame: 0, name: "Rusty",
    character: "ace", appearance: characterById("ace").appearance },
  npcs: [{ id: "milo", name: "Milo", appearance: characterById("ace").appearance,
    px: 21, py: 13, facing: "left", moving: false, frame: 0 }],
  characterSprite: () => fakeCanvas,
  nameTag: () => fakeCanvas,
  buildingSign: () => fakeCanvas,
  shadow: () => fakeCanvas,
  spriteScale: 4,
};
drawIsoGround(fakeCtx, scene, cam.camX, cam.camY, 0, true, 1000);
const groundCalls = calls.length;
calls.length = 0;
drawIsoForeground(fakeCtx, scene, cam.camX, cam.camY);
out.groundCalls = groundCalls;
out.fgCalls = calls.length;
out.fgDrawImages = calls.filter((c) => c === "drawImage").length;
// Building tap bounds contain the roof center.
const club = buildings.find((b) => b.dest === "club");
const bb = isoBuildingScreenBounds(club, cam.camX, cam.camY, isoBuildingHeight(club));
out.buildingBoundsOk = bb.x1 > bb.x0 && bb.y1 > bb.y0 && bb.y0 < 320;
// Building redesign proportions: walls dominate, roof is a cap.
out.buildingProps = buildings.map((b) => ({ dest: b.dest, ...isoBuildingProportions(b) }));
// Door-bay plane audit: door/frame/sign/canopy long edges must be
// parallel to the SW wall vector (22,11), sides vertical, step/mat
// sides parallel to the south ground axis (-22,11), posts vertical.
out.doorBay = buildings.map((b) => {
  const { wallH, doorTop } = isoBuildingProportions(b);
  const g = isoDoorBayGeometry(b, wallH, doorTop,
    Math.min(b.w - 0.24, 7), 1.4);
  const vec = (a, c) => [c.x - a.x, c.y - a.y];
  const parallel = (v, w) => Math.abs(v[0] * w[1] - v[1] * w[0]) < 1e-9;
  const wallV = [22, 11], southV = [-22, 11];
  const quadOk = (q) =>
    parallel(vec(q[0], q[1]), wallV) && parallel(vec(q[3], q[2]), wallV) &&
    Math.abs(q[0].x - q[3].x) < 1e-9 && Math.abs(q[1].x - q[2].x) < 1e-9;
  const groundOk = (q) =>
    parallel(vec(q[0], q[1]), wallV) && parallel(vec(q[3], q[2]), wallV) &&
    parallel(vec(q[0], q[3]), southV) && parallel(vec(q[1], q[2]), southV);
  return {
    dest: b.dest,
    frame: quadOk(g.doorFrame), leaf: quadOk(g.doorLeaf), sign: quadOk(g.sign),
    // Canopy is a parallelogram plane: back/front edges on the
    // wall slope, side edges equal (south + down-slope drop).
    canopy: parallel(vec(g.canopyBack[0], g.canopyBack[1]), wallV) &&
      parallel(vec(g.canopyFront[0], g.canopyFront[1]), wallV) &&
      parallel(vec(g.canopyBack[0], g.canopyFront[0]),
        vec(g.canopyBack[1], g.canopyFront[1])),
    posts: g.postBases.every((base, i) =>
      Math.abs(base.x - g.postTops[i].x) < 1e-9 && g.postTops[i].y < base.y),
    // Lantern centers sit in the wall plane flanking the door:
    // unprojecting (with height added back) lands at doorC+-0.88
    // on the south wall line (+0.08 out).
    lanternsOnFront: g.lanterns.every((l, i) => {
      const { doorTop } = isoBuildingProportions(b);
      const t = isoUnproject(l.x, l.y + (doorTop - 6));
      return Math.abs(t.tx - (g.doorC + (i === 0 ? -0.88 : 0.88))) < 1e-9 &&
        Math.abs(t.ty - (b.y + b.h + 0.08)) < 1e-9;
    }),
    step: groundOk(g.step), mat: groundOk(g.mat),
    leafWide: g.doorLeaf[1].x - g.doorLeaf[0].x >= 24,
  };
});

// ---- Free movement (iso-free.ts) ----
const townBlocked = (x, y) => !townTileWalkable(x, y);
const noBlock = () => false;
const runFree = (state, input, seconds, blocked, npcs = [], targetFn = null) => {
  const dt = 1 / 60;
  let moving = true;
  for (let t = 0; t < seconds; t += dt) {
    const opts = targetFn ? { targetScreenVel: targetFn(state) } : {};
    moving = isoFreeStep(state, input, dt, blocked, npcs, opts);
    if (!moving && !targetFn) break;
  }
  return moving;
};
// Diagonal speed normalized in screen space: steady-state screen
// speed equal for cardinal and diagonal, displacement too.
const speedFor = (held) => {
  const st = isoFreeSpawn(15, 10, "down");
  runFree(st, isoScreenInput(held), 0.6, noBlock);
  const v = isoGridVelToScreen(st.vx, st.vy);
  return Math.hypot(v.x, v.y);
};
out.freeSpeedUp = speedFor(["up"]);
out.freeSpeedDiag = speedFor(["up", "right"]);
out.freeSpeedRight = speedFor(["right"]);
out.freeMaxSpeed = ISO_FREE_MAX_SCREEN_SPEED;
const dispFor = (held) => {
  const st = isoFreeSpawn(15, 10, "down");
  const x0 = st.cx, y0 = st.cy;
  runFree(st, isoScreenInput(held), 1.5, noBlock);
  const g = { x: st.cx - x0, y: st.cy - y0 };
  const sv = isoGridVelToScreen(g.x, g.y);
  return Math.hypot(sv.x, sv.y);
};
out.freeDispUp = dispFor(["up"]);
out.freeDispDiag = dispFor(["down", "right"]);
// Opposing inputs cancel; combo input is a true diagonal.
out.freeInputCancel = isoScreenInput(["up", "down"]);
out.freeInputDiag = isoScreenInput(["up", "right"]);
// Smooth accel + stop: speed ramps (not instant), release stops
// within a short glide and frame returns to idle.
{
  const st = isoFreeSpawn(15, 10, "down");
  isoFreeStep(st, isoScreenInput(["right"]), 1 / 60, noBlock);
  out.freeAccelFirstFrame = isoFreeSpeedScreen(st);
  runFree(st, isoScreenInput(["right"]), 0.6, noBlock);
  const xAtRelease = st.cx;
  const still = runFree(st, { x: 0, y: 0 }, 1, noBlock);
  out.freeStopGlideTiles = Math.abs(st.cx - xAtRelease);
  out.freeStopped = !still && isoFreeSpeedScreen(st) === 0 && st.frame === -1 &&
    isoFreePose(st, 5000).frame === -1;
}
// Wall sliding along the Kingsport Grove Club south face: moving
// screen-up-left into the wall keeps sliding west, never clips in.
{
  const st = { ...isoFreeSpawn(14, 6, "up"), cx: 14.5, cy: 6.5 };
  let clipped = false;
  const dt = 1 / 60;
  for (let t = 0; t < 0.55; t += dt) {
    isoFreeStep(st, isoScreenInput(["up", "left"]), dt, townBlocked);
    if (isoCircleCollides(st.cx, st.cy, 0.3, townBlocked)) clipped = true;
  }
  out.freeSlide = { cx: st.cx, cy: st.cy, clipped };
}
// Pond: pushing screen-down at the pond bank never enters water.
{
  const st = { ...isoFreeSpawn(11, 14, "down"), cx: 11.5, cy: 14.5 };
  let inWater = false, clipped = false;
  const dt = 1 / 60;
  for (let t = 0; t < 1.5; t += dt) {
    isoFreeStep(st, isoScreenInput(["down"]), dt, townBlocked);
    const tile = isoNearestTile(st.cx, st.cy);
    if (tile.x >= 9 && tile.x <= 12 && tile.y >= 16 && tile.y <= 18) inWater = true;
    if (isoCircleCollides(st.cx, st.cy, 0.3, townBlocked)) clipped = true;
  }
  out.freePond = { cx: st.cx, cy: st.cy, inWater, clipped };
}
// Fountain: steering at the basin from every cardinal and
// diagonal approach stops outside its tile, never clipping in.
{
  const f = out.fountainTile;
  const approaches = [
    [f.x, f.y - 1], [f.x, f.y + 1], [f.x - 1, f.y], [f.x + 1, f.y],
    [f.x - 1, f.y - 1], [f.x + 1, f.y - 1], [f.x - 1, f.y + 1], [f.x + 1, f.y + 1],
  ];
  out.freeFountain = approaches.map(([ax, ay]) => {
    const st = { ...isoFreeSpawn(ax, ay, "down"), cx: ax + 0.5, cy: ay + 0.5 };
    let clipped = false, entered = false;
    const dt = 1 / 60;
    for (let t = 0; t < 1.2; t += dt) {
      isoFreeStep(st, { x: 0, y: 0 }, dt, townBlocked, [],
        { targetScreenVel: isoSteerVelocity({ x: st.cx, y: st.cy },
          { x: f.x + 0.5, y: f.y + 0.5 }) });
      if (isoCircleCollides(st.cx, st.cy, 0.3, townBlocked)) clipped = true;
      const tile = isoNearestTile(st.cx, st.cy);
      if (tile.x === f.x && tile.y === f.y) entered = true;
    }
    return {
      from: [ax, ay], cx: st.cx, cy: st.cy, clipped, entered,
      dist: Math.hypot(st.cx - (f.x + 0.5), st.cy - (f.y + 0.5)),
    };
  });
}
// Border: pushing east at the map edge stops at the tree border
// (exit rows aside, y=10 east edge is blocked).
{
  const st = { ...isoFreeSpawn(28, 9, "right"), cx: 28.5, cy: 9.5 };
  runFree(st, isoScreenInput(["right"]), 1.5, townBlocked);
  out.freeBorder = { cx: st.cx, cy: st.cy };
}
// Soft NPC collision: steering straight at an NPC stops at contact
// distance; steering past them slides around and gets through.
{
  const npc = [{ cx: 10.5, cy: 10.5 }];
  const st = { ...isoFreeSpawn(8, 10, "right"), cx: 8.5, cy: 10.5 };
  runFree(st, { x: 0, y: 0 }, 2, noBlock, npc,
    (s2) => isoSteerVelocity({ x: s2.cx, y: s2.cy }, { x: 10.5, y: 10.5 }));
  out.freeNpcContact = Math.hypot(st.cx - 10.5, st.cy - 10.5);
  const st2 = { ...isoFreeSpawn(8, 10, "right"), cx: 8.5, cy: 10.5 };
  runFree(st2, { x: 0, y: 0 }, 4, noBlock, npc,
    (s2) => isoSteerVelocity({ x: s2.cx, y: s2.cy }, { x: 13.5, y: 10.5 }));
  out.freeNpcPass = { cx: st2.cx, cy: st2.cy };
}
// Door/exit entry: steering from door-front to door center crosses
// into the door tile (the Overworld trigger condition); same for
// the east exit tile.
{
  const club = buildings.find((b) => b.dest === "club");
  const st = { ...isoFreeSpawn(14, 6, "up"), cx: 14.5, cy: 6.5 };
  let enteredDoor = false;
  const dt = 1 / 60;
  for (let t = 0; t < 2 && !enteredDoor; t += dt) {
    isoFreeStep(st, { x: 0, y: 0 }, dt, townBlocked, [],
      { targetScreenVel: isoSteerVelocity({ x: st.cx, y: st.cy },
        { x: club.doorX + 0.5, y: club.doorY + 0.5 }) });
    const tile = isoNearestTile(st.cx, st.cy);
    if (tile.x === club.doorX && tile.y === club.doorY) enteredDoor = true;
  }
  out.freeDoorEntry = enteredDoor;
  const ex = exits[0];
  const st2 = { ...isoFreeSpawn(26, ex.y, "right"), cx: 26.5, cy: ex.y + 0.5 };
  let enteredExit = false;
  for (let t = 0; t < 2 && !enteredExit; t += dt) {
    isoFreeStep(st2, { x: 0, y: 0 }, dt, townBlocked, [],
      { targetScreenVel: isoSteerVelocity({ x: st2.cx, y: st2.cy },
        { x: ex.x + 0.5, y: ex.y + 0.5 }) });
    const tile = isoNearestTile(st2.cx, st2.cy);
    if (tile.x === ex.x && tile.y === ex.y) enteredExit = true;
  }
  out.freeExitEntry = enteredExit;
}
// Tap path: staircase BFS waypoints smooth into fewer diagonal
// legs, every leg collision-clear, steering follows to arrival.
{
  const stairs = [];
  for (let x = 5; x <= 13; x++) stairs.push({ x: x + 0.5, y: 7.5 });
  stairs.push({ x: 14.5, y: 7.5 }, { x: 14.5, y: 6.5 });
  const from = { x: 4.5, y: 7.5 };
  const smoothed = isoSmoothPath(from, stairs, townBlocked, []);
  out.freeSmoothCount = smoothed.length;
  out.freeSmoothClear = smoothed.every((wp, i) =>
    isoSegmentClear(i === 0 ? from : smoothed[i - 1], wp, townBlocked, []));
  const st = { ...isoFreeSpawn(4, 7, "right"), cx: 4.5, cy: 7.5 };
  const queue = [...smoothed];
  let clipped = false;
  const dt = 1 / 60;
  for (let t = 0; t < 8 && queue.length; t += dt) {
    const wp = queue[0];
    if (Math.hypot(wp.x - st.cx, wp.y - st.cy) < 0.09) { queue.shift(); continue; }
    isoFreeStep(st, { x: 0, y: 0 }, dt, townBlocked, [],
      { targetScreenVel: isoSteerVelocity({ x: st.cx, y: st.cy }, wp) });
    if (isoCircleCollides(st.cx, st.cy, 0.3, townBlocked)) clipped = true;
  }
  out.freeTapArrival = { cx: st.cx, cy: st.cy, clipped, left: queue.length };
}
// Save round-trip: fractional position -> nearest tile -> respawn
// center is that tile, facing preserved.
{
  const st = isoFreeSpawn(14, 10, "down");
  runFree(st, isoScreenInput(["right"]), 0.35, townBlocked);
  const tile = isoNearestTile(st.cx, st.cy);
  const back = isoFreeSpawn(tile.x, tile.y, st.facing);
  out.freeSaveRoundTrip = {
    tile, facing: back.facing,
    centerOk: back.cx === tile.x + 0.5 && back.cy === tile.y + 0.5,
    walkable: townTileWalkable(tile.x, tile.y),
  };
}

// ---- Animation system (iso-anim.ts + pose rig) ----
// Octants: exact directions, boundaries, zero fallback, hysteresis.
const vecAt = (deg) => ({ x: Math.cos(deg * Math.PI / 180), y: Math.sin(deg * Math.PI / 180) });
out.animOctants = {
  right: dir8FromScreenVector({ x: 1, y: 0 }, "down"),
  downRight: dir8FromScreenVector({ x: 1, y: 1 }, "down"),
  down: dir8FromScreenVector({ x: 0, y: 1 }, "right"),
  downLeft: dir8FromScreenVector({ x: -1, y: 1 }, "right"),
  left: dir8FromScreenVector({ x: -1, y: 0 }, "down"),
  upLeft: dir8FromScreenVector({ x: -1, y: -1 }, "down"),
  up: dir8FromScreenVector({ x: 0, y: -1 }, "down"),
  upRight: dir8FromScreenVector({ x: 1, y: -1 }, "down"),
  zero: dir8FromScreenVector({ x: 0, y: 0 }, "up-left"),
  b224: dir8FromScreenVector(vecAt(22.4), "down"),
  b226: dir8FromScreenVector(vecAt(22.6), "down"),
  b674: dir8FromScreenVector(vecAt(67.4), "down"),
  b676: dir8FromScreenVector(vecAt(67.6), "down"),
  bNeg226: dir8FromScreenVector(vecAt(-22.6), "down"),
  b180: dir8FromScreenVector(vecAt(180), "down"),
  bNeg180: dir8FromScreenVector(vecAt(-180), "down"),
  // Hysteresis: prev octant sticks 6° past the boundary, then yields.
  hystStick: dir8FromScreenVector(vecAt(26), "down", "right"),
  hystYield: dir8FromScreenVector(vecAt(30), "down", "right"),
  hystStick2: dir8FromScreenVector(vecAt(18), "down", "down-right"),
  hystYield2: dir8FromScreenVector(vecAt(14), "down", "down-right"),
};
out.animFacing = {
  roundTrip: ["up", "down", "left", "right"].every(
    (f) => facingFromDir8(dir8FromFacing(f)) === f),
  diagCollapse: facingFromDir8("down-left") === "down" &&
    facingFromDir8("down-right") === "down" &&
    facingFromDir8("up-left") === "up" &&
    facingFromDir8("up-right") === "up",
};
// Walk cycle: 8 distinct frames over one stride, wraps, opposite
// contact at half stride, stride = 2 iso tile steps.
out.animWalk = {
  frames: Array.from({ length: 8 }, (_, i) =>
    walkFrameFromDistance(i * WALK_FRAME_PX + 0.01)),
  wrap: walkFrameFromDistance(WALK_STRIDE_PX + 0.01),
  halfStride: walkFrameFromDistance(WALK_STEP_PX + 0.01),
  tileStepPx: Math.hypot(22, 11),
  stridePx: WALK_STRIDE_PX,
  negative: walkFrameFromDistance(-0.01),
  params: [0, 2, 4, 6].map((f) => walkPoseParams(f)),
  armCounter: [0, 1, 2, 3, 4, 5, 6, 7].every(
    (f) => walkPoseParams(f).armSwing === -walkPoseParams(f).legSwing),
};
// Idle: determinism, phase range, blink duty cycle, seed desync.
{
  const a = idlePoseAt(123456, "milo");
  const b = idlePoseAt(123456, "milo");
  let blinkMs = 0, blinkStarts = 0, wasBlink = false;
  for (let t = 0; t < 20000; t++) {
    const { blink } = idlePoseAt(t, "milo");
    if (blink) blinkMs++;
    if (blink && !wasBlink) blinkStarts++;
    wasBlink = blink;
  }
  const seeds = ["milo", "fern", "skyler", "marina", "wren", "bram", "aya", "player"];
  const phases = seeds.map((sd) => idlePoseAt(1000, sd).idlePhase);
  let blinkDesync = false;
  for (let t = 0; t < 6000 && !blinkDesync; t += 40) {
    const states = new Set(seeds.map((sd) => idlePoseAt(t, sd).blink));
    if (states.size > 1) blinkDesync = true;
  }
  out.animIdle = {
    deterministic: a.idlePhase === b.idlePhase && a.blink === b.blink,
    phaseRange: phases.every((ph) => ph >= 0 && ph < 1),
    blinkMsPer20s: blinkMs, blinkStarts,
    phaseDesync: new Set(phases.map((ph) => ph.toFixed(3))).size >= 6,
    blinkDesync,
    quantize: quantizeIdlePhase(0.99) === 0.875 && quantizeIdlePhase(0) === 0,
  };
}
// Free movement drives dir8 + 8-frame cycle; stops to idle pose.
{
  const st = isoFreeSpawn(15, 10, "down");
  const seen = new Set();
  const dt = 1 / 60;
  for (let t = 0; t < 1.2; t += dt) {
    isoFreeStep(st, isoScreenInput(["down", "right"]), dt, noBlock);
    if (st.frame >= 0) seen.add(st.frame);
  }
  out.animFreeDiag = {
    dir8: st.dir8, facing: st.facing, framesSeen: [...seen].sort(),
    poseFrame: isoFreePose(st, 0).frame,
  };
  runFree(st, { x: 0, y: 0 }, 1, noBlock);
  out.animFreeStop = {
    dir8: st.dir8, frame: st.frame, pose: isoFreePose(st, 9999),
  };
  const st2 = isoFreeSpawn(15, 10, "down");
  runFree(st2, isoScreenInput(["up", "left"]), 0.5, noBlock);
  const st3 = isoFreeSpawn(15, 10, "down");
  runFree(st3, isoScreenInput(["right"]), 0.5, noBlock);
  out.animFreeDirs = { upLeft: st2.dir8, right: st3.dir8 };
}
// NPC pose derivation: grid-east patrol step faces down-right and
// one tile of travel = one footfall (frame +4); waiting = idle.
{
  const dir8 = dir8FromScreenVector(isoGridVelToScreen(1, 0), "down");
  const start = poseFromMotion({ dir8, moving: true, distPx: 0, nowMs: 0, seed: "milo" });
  const oneTile = poseFromMotion({
    dir8, moving: true, distPx: Math.hypot(22, 11), nowMs: 0, seed: "milo",
  });
  const waiting = poseFromMotion({ dir8, moving: false, distPx: 24.6, nowMs: 5000, seed: "milo" });
  const gridDirs = [[1, 0], [0, 1], [-1, 0], [0, -1]].map(([dx, dy]) =>
    dir8FromScreenVector(isoGridVelToScreen(dx, dy), "down"));
  out.animNpc = { dir8, start, oneTile, waiting, gridDirs };
}
// Pose cache keys are bounded: 8 dirs x (8 walk + 16 idle).
{
  const keys = new Set();
  for (const dir8 of DIR8_ALL) {
    for (let f = 0; f < WALK_FRAMES; f++) {
      keys.add(poseCacheKey({ dir8, frame: f, idlePhase: 0, blink: false }));
    }
    for (let i = 0; i < 16; i++) {
      keys.add(poseCacheKey({
        dir8, frame: -1, idlePhase: (i % 8) / 8, blink: i >= 8,
      }));
    }
  }
  out.animCacheKeys = keys.size;
}
// Pose rig smoke: every character + every hair style + dress /
// glasses variants, all 8 dirs, walk + idle + blink, no throw.
{
  let drawCalls = 0;
  const rigCtx = new Proxy({}, {
    get: (_t, prop) => {
      if (typeof prop === "string") return () => { drawCalls++; };
      return undefined;
    },
    set: () => true,
  });
  const styles = ["cap", "long", "beanie", "ponytail", "bun", "spiky", "bob", "bucket", "swept"];
  const apps = [
    ...CHARACTERS.map((c) => c.appearance),
    ...styles.map((hairStyle) => ({
      skin: "#f6c89f", hair: "#5a3a22", top: "#2f6fd0", bottom: "#33415c",
      accent: "#d93a3a", shoes: "#d93a3a", hairStyle,
    })),
    { skin: "#ffd9b8", hair: "#7b2ff7", top: "#ef6aa5", bottom: "#2b2f4a",
      accent: "#ffd60a", shoes: "#f8f7ee", hairStyle: "long", dress: true },
    { skin: "#f2c49b", hair: "#23263f", top: "#f2b705", bottom: "#1c6b5e",
      accent: "#4361ee", shoes: "#f8f7ee", hairStyle: "bob", glasses: true, dress: true },
  ];
  let combos = 0;
  for (const app of apps) {
    for (const dir8 of DIR8_ALL) {
      for (const frame of [-1, 0, 1, 2, 3, 4, 5, 6, 7]) {
        drawDuelistPose(rigCtx, app, dir8,
          { frame, idlePhase: 0.3, blink: frame === -1 });
        combos++;
      }
    }
  }
  out.animRig = { combos, drawCalls };
}
// Character detail pass: richer faces/outfits/accessories in both
// rigs, still inside the 32x36 box (small tolerance for the walk
// rig's planted-foot overshoot and stroke widths), and classic
// drawDuelist smokes every style/direction/frame too.
{
  const mkRec = () => {
    const rec = {
      colors: new Set(), calls: 0,
      minX: 1e9, maxX: -1e9, minY: 1e9, maxY: -1e9,
      m: [1, 0, 0, 1, 0, 0], stack: [],
      fillStyle: "", strokeStyle: "", lineWidth: 1,
      lineCap: "", lineJoin: "", globalAlpha: 1,
    };
    const pt = (x, y) => {
      const [a, b, c, d, e, f] = rec.m;
      const px = a * x + c * y + e, py = b * x + d * y + f;
      rec.minX = Math.min(rec.minX, px); rec.maxX = Math.max(rec.maxX, px);
      rec.minY = Math.min(rec.minY, py); rec.maxY = Math.max(rec.maxY, py);
    };
    rec.save = () => rec.stack.push([...rec.m]);
    rec.restore = () => { rec.m = rec.stack.pop() ?? rec.m; };
    rec.translate = (x, y) => {
      const [a, b, c, d, e, f] = rec.m;
      rec.m = [a, b, c, d, e + a * x + c * y, f + b * x + d * y];
    };
    rec.scale = (x, y) => {
      const [a, b, c, d, e, f] = rec.m;
      rec.m = [a * x, b * x, c * y, d * y, e, f];
    };
    rec.beginPath = () => { rec.calls++; };
    rec.moveTo = pt; rec.lineTo = pt; rec.closePath = () => {};
    rec.ellipse = (x, y, rx, ry) => { pt(x - rx, y - ry); pt(x + rx, y + ry); };
    rec.arc = (x, y, r) => { pt(x - r, y - r); pt(x + r, y + r); };
    rec.fill = () => { rec.calls++; rec.colors.add(rec.fillStyle); };
    rec.stroke = () => { rec.calls++; rec.colors.add(rec.strokeStyle); };
    rec.fillRect = (x, y, w, h) => {
      rec.calls++; rec.colors.add(rec.fillStyle); pt(x, y); pt(x + w, y + h);
    };
    rec.strokeRect = (x, y, w, h) => {
      rec.calls++; rec.colors.add(rec.strokeStyle); pt(x, y); pt(x + w, y + h);
    };
    rec.clearRect = () => {};
    rec.setTransform = () => {};
    return rec;
  };
  const styles = ["cap", "long", "beanie", "ponytail", "bun", "spiky", "bob", "bucket", "swept"];
  const apps = [
    ...CHARACTERS.map((c) => c.appearance),
    ...styles.map((hairStyle) => ({
      skin: "#c98a5e", hair: "#5a3a22", top: "#2e86de", bottom: "#33415c",
      accent: "#e4572e", shoes: "#f8f7ee", hairStyle,
    })),
    { skin: "#f2c49b", hair: "#e8e3d3", top: "#7b2ff7", bottom: "#3a0ca3",
      accent: "#ffd60a", shoes: "#4a3220", hairStyle: "bun", dress: true },
    { skin: "#ffd9b8", hair: "#ef6aa5", top: "#e6dcff", bottom: "#7b2ff7",
      accent: "#ef476f", shoes: "#f8f7ee", hairStyle: "bob", glasses: true, dress: true },
  ];
  let classicCombos = 0;
  let boundsOk = true;
  let worst = "";
  const checkBounds = (rec, label) => {
    if (rec.minX < -1 || rec.maxX > 33 || rec.minY < -1 || rec.maxY > 37.5) {
      boundsOk = false;
      worst = label + " " + [rec.minX, rec.maxX, rec.minY, rec.maxY]
        .map((v) => v.toFixed(1)).join(",");
    }
  };
  for (const app of apps) {
    for (const dir8 of DIR8_ALL) {
      for (const frame of [-1, 0, 2, 4, 6]) {
        const rec = mkRec();
        drawDuelistPose(rec, app, dir8, { frame, idlePhase: 0.3, blink: frame === -1 });
        checkBounds(rec, "pose " + app.hairStyle + " " + dir8 + " f" + frame);
      }
    }
    for (const dir of ["down", "up", "left", "right"]) {
      for (const frame of [0, 1, 2]) {
        const rec = mkRec();
        drawDuelist(rec, app, dir, frame);
        classicCombos++;
        checkBounds(rec, "classic " + app.hairStyle + " " + dir + " f" + frame);
      }
    }
  }
  const poseRec = mkRec();
  drawDuelistPose(poseRec, CHARACTERS[0].appearance, "down",
    { frame: -1, idlePhase: 0.3, blink: false });
  const classicRec = mkRec();
  drawDuelist(classicRec, CHARACTERS[0].appearance, "down", 0);
  out.animDetail = {
    classicCombos, boundsOk, worst,
    poseColors: poseRec.colors.size, poseCalls: poseRec.calls,
    classicColors: classicRec.colors.size, classicCalls: classicRec.calls,
  };
}

// Blender sprites (Aria team): every town building has a
// sprite whose anchor sits on the footprint south corner, the
// footprint diamond inside the sprite matches per-tile scale
// ((w+h)*22px), and the sprite door axis lands on the game
// door tile. Ace rows cover all 8 screen dirs exactly once.
out.blender = buildings.map((b) => {
  const meta = BLENDER_BUILDINGS[b.dest];
  const rect = blenderBuildingRect(b);
  if (!meta || !rect) return { dest: b.dest, ok: false };
  const south = isoProject(b.x + b.w, b.y + b.h);
  const anchorErr = Math.hypot(
    rect.x0 + meta.anchorFx * rect.w - south.x,
    rect.y0 + meta.anchorFy * rect.h - south.y);
  // Footprint diamond width in game px at sprite scale:
  // (w+h)/sqrt(2) Blender units * 22*sqrt(2) px/unit.
  const diamondPx = (b.w + b.h) * 22;
  const spriteDiamondPx = ((b.w + b.h) / Math.SQRT2)
    * (1024 / (b.h >= 5 ? 11.6 : 8.6)) * meta.scale;
  return {
    dest: b.dest, ok: true, src: meta.src, openSrc: meta.openSrc, anchorErr,
    diamondErr: Math.abs(diamondPx - spriteDiamondPx),
    w: Math.round(rect.w), h: Math.round(rect.h),
  };
});
out.doorCrossfade = {
  closed: blenderDoorCrossfade(0), open: blenderDoorCrossfade(1),
  mid: blenderDoorCrossfade(0.5), clampLo: blenderDoorCrossfade(-2),
  clampHi: blenderDoorCrossfade(3),
};
out.aceRows = {
  rows: Object.values(ACE_ROW_BY_DIR8).sort((a, b) => a - b),
  down: aceCell("down", 3), idle: aceCell("up-left", -1),
  wrap: aceCell("right", 9),
};

// SSR render smoke: classic town, iso town, iso-setting harbor.
const noop = () => {};
const baseProps = {
  harborMedal: false, onTravel: noop, playerName: "Rusty", character: "ace",
  medal: false, memberWins: 0, storyStage: 6, giftClaimed: false,
  miloRewardUntil: 0,
  stats: { wins: 0, cards: 0, unique: 0, packs: 0, unopenedPacks: 0, tokens: 0 },
  spawn: { x: 4, y: 13, facing: "down" },
  onEnter: noop, onNavigate: noop, onDuelMilo: noop, onClaimGift: noop,
  onSavePosition: noop, onTownViewChange: noop,
};
const render = (name, el) => {
  try {
    const html = renderToString(el);
    out[name] = html.length;
  } catch (e) {
    out[name] = "ERR " + String(e && e.message || e).slice(0, 160);
  }
};
render("classicTown", <Overworld {...baseProps} city="town" townView="classic" />);
render("isoTown", <Overworld {...baseProps} city="town" townView="isometric" />);
render("isoHarbor", <Overworld {...baseProps} city="harbor" townView="isometric" />);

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

check("projection round-trips every town tile", out.roundTrip);
check("tap picking returns the tapped tile under camera", out.pickOk);
for (const d of ["up", "right", "down", "left"]) {
  const seq = out.sequences[d];
  const pair = out.pairs[d];
  check(`held ${d}: steps alternate ${pair.join("/")}`,
    seq.every((g, i) => g === pair[i % 2]), seq.join(","));
  const net = out.netScreen[d];
  const axis = d === "up" || d === "down" ? "sy" : "sx";
  const drift = d === "up" || d === "down" ? "sx" : "sy";
  const sign = d === "up" || d === "left" ? -1 : 1;
  check(`held ${d}: 8 steps travel straight screen-${d} (no drift)`,
    Math.sign(net[axis]) === sign && net[drift] === 0,
    JSON.stringify(net));
}
check("single tap = one diagonal step toward screen direction",
  out.sequences.up[0] === "up" && out.sequences.right[0] === "right" &&
  out.sequences.down[0] === "down" && out.sequences.left[0] === "left");
const perimBad = out.perimeter.filter((t) => !t.ok);
check(`depth: all ${out.perimeter.length} building perimeter tiles sort correctly`,
  perimBad.length === 0, JSON.stringify(perimBad.slice(0, 4)));
check("buildings: wall dominates roof rise on all 5 (no tent proportions)",
  out.buildingProps.length === 5 && out.buildingProps.every((b) =>
    b.wallH >= 60 && b.roofRise <= 18 && b.wallH >= b.roofRise * 3 &&
    b.total === b.wallH + b.roofRise && b.doorTop >= 36),
  JSON.stringify(out.buildingProps));
check("door bay lies in SW wall plane on all 5 buildings (door/frame/sign/canopy/step parallel to wall, posts vertical)",
  out.doorBay.length === 5 && out.doorBay.every((d) =>
    d.frame && d.leaf && d.sign && d.canopy && d.posts &&
    d.lanternsOnFront && d.step && d.mat && d.leafWide),
  JSON.stringify(out.doorBay));
check("door-front zone: sprite in front of every overlapped slice at all approach angles (Silas)",
  out.doorFrontDepth.frontBad.length === 0 && out.doorFrontDepth.sampled > 1000,
  JSON.stringify(out.doorFrontDepth.frontBad.slice(0, 4)) + " sampled=" + out.doorFrontDepth.sampled);
check("door-front zone: north/west behind positions unboosted, still occluded",
  out.doorFrontDepth.behindBad.length === 0,
  JSON.stringify(out.doorFrontDepth.behindBad.slice(0, 4)));
check("doors open on approach: full at front, partial 2 tiles, shut far, monotonic",
  out.doorOpen.every((d) => d.atFront === 1 && d.twoSouth > 0 && d.twoSouth < 1
    && d.far === 0 && d.monotonic),
  JSON.stringify(out.doorOpen));
check("name tags de-overlap: Pip/Cora stack separated, player tag unmoved",
  !out.tagLayout.overlap && out.tagLayout.playerFirst
  && new Set(out.tagLayout.triple).size === 3,
  JSON.stringify(out.tagLayout));
check("depth: tile left of every door is in front of the wall (clipping regression)",
  out.leftOfDoor.every(Boolean), JSON.stringify(out.leftOfDoor));
check("buildings slice per wall tile (w+h slices)",
  out.sliceCounts.every((n, i) => n === out.sliceExpected[i]),
  JSON.stringify(out.sliceCounts));
check("tree depth: south/east/SE neighbors in front of canopy",
  out.treeAudit["0,1"] === "front" && out.treeAudit["1,0"] === "front" &&
  out.treeAudit["1,1"] === "front", JSON.stringify(out.treeAudit));
check("tree depth: north/west/NW/NE/SW neighbors behind canopy",
  out.treeAudit["0,-1"] === "behind" && out.treeAudit["-1,0"] === "behind" &&
  out.treeAudit["-1,-1"] === "behind" && out.treeAudit["1,-1"] === "behind" &&
  out.treeAudit["-1,1"] === "behind", JSON.stringify(out.treeAudit));
check("all building doors walkable (iso = classic grid)", out.doorsWalkable);
check("building footprints blocked", out.buildingBlocked);
check("district exits walkable", out.exitsWalkable);
check("spawn + club plaza walkable", out.spawnWalkable);
check("pond blocked", out.pondBlocked);
check("door aprons clear + walkable", out.doorApronsClear);
check("no tree occludes doors/NPCs", out.noTreeNearDoorsNpcs);
check("fence border, sparse trees", out.borderFenceNotTrees);
check("fences: single edge-aligned lines, no parallel double rows, corners joined",
  out.fenceAudit.noParallel && out.fenceAudit.southLine &&
  out.fenceAudit.eastLine && out.fenceAudit.gardenLine &&
  out.fenceAudit.runJoined && out.fenceAudit.cornersJoined,
  JSON.stringify(out.fenceAudit));
check("fences: gate ends at east exit + garden, no border double column, tiles block",
  out.fenceAudit.exitGateEnds && out.fenceAudit.gardenGateEnds &&
  out.fenceAudit.noBorderDoubleColumn && out.fenceAudit.fenceTilesBlocked,
  JSON.stringify(out.fenceAudit));
check("sign tiles blocked", out.signsBlocked);
check("NPC starts + patrols walkable", out.npcTilesWalkable);
check("map border blocked", out.borderBlocked);
check("solid props: fountain/statues/lamps/benches/crates all block shared grid",
  out.propAudit.count >= 30 && out.propAudit.uniqueTiles &&
  out.propAudit.allBlocked && out.propAudit.terrainMatches &&
  ["fountain", "statue", "lamp", "bench", "crate"].every((k) => out.propAudit.kinds.includes(k)),
  JSON.stringify(out.propAudit));
check("solid props: clear of doors/NPC routes/exits/signs/buildings; ground decor walkable",
  out.propAudit.clearOfDoors && out.propAudit.clearOfNpcsExitsSigns &&
  out.propAudit.clearOfBuildings && out.propAudit.groundDecorWalkable,
  JSON.stringify(out.propAudit));
check("fountain: tap path cannot target basin, routes around garden",
  out.fountainPath.goalBlocked && out.fountainPath.northReachable &&
  out.fountainPath.aroundReachable && out.fountainPath.aroundAvoidsProps,
  JSON.stringify(out.fountainPath));
check("Quinn walkthrough: every walkable tile reachable from plaza",
  out.walkthrough.unreachable.length === 0,
  JSON.stringify(out.walkthrough.unreachable));
check("Quinn walkthrough: 2 disjoint routes plaza->every door, reachable from exit/south/house",
  out.walkthrough.doors.every((d) => d.disjointFromPlaza >= 2 && d.fromAllSources),
  JSON.stringify(out.walkthrough.doors));
check("Quinn walkthrough: NPCs/signs/exits/pond/garden/fountain all reachable",
  out.walkthrough.npcsReachable && out.walkthrough.signsReachable &&
  out.walkthrough.exitsReachable && out.walkthrough.pondBank &&
  out.walkthrough.garden, JSON.stringify(out.walkthrough));
check("Lena placement: no solid prop or sign on a path tile; streets/lanes continuous",
  out.walkthrough.propsOffPaths && out.walkthrough.signsOffPaths &&
  out.walkthrough.streetsContinuous, JSON.stringify(out.walkthrough));
check("no duplicate building signs (facade plaque only)",
  out.walkthrough.noBuildingSigns, JSON.stringify(out.walkthrough));
check("door transition: align front, walk threshold, fade black at swap; exit reverse",
  Object.values(out.doorTransition).every(Boolean),
  JSON.stringify(out.doorTransition));
check("edge steady: skirt marks world-anchored, parallax subtle, camera integer-snapped",
  out.edgeSteady.skirtStable && out.edgeSteady.nearParallaxPx <= 30 &&
  out.edgeSteady.farParallaxPx <= 18 && out.edgeSteady.camInteger &&
  out.edgeSteady.offsetInteger, JSON.stringify(out.edgeSteady));
check("season decor: default none/card banners, winter wreath/festoon opt-in",
  out.seasonDecor.defaultSeason === "none" &&
  !out.seasonDecor.everyday.wreath && !out.seasonDecor.everyday.festoonLights &&
  out.seasonDecor.everyday.cardBanners &&
  out.seasonDecor.winter.wreath && out.seasonDecor.winter.festoonLights &&
  JSON.stringify(out.seasonDecor.everyday.statueRibbons) === JSON.stringify(["#4361ee", "#ffd60a"]),
  JSON.stringify(out.seasonDecor));
check("legacy save settings normalize to classic", out.legacyClassic);
check("pre-migration isometric save defaults to classic once", out.isoMigratesClassic);
check("explicit isometric after migration persists through normalize", out.isoPersists);
check("junk townView falls back to classic", out.junkClassic);
check("iso ground painter paints terrain", out.groundCalls > 200, `${out.groundCalls} calls`);
check("iso foreground painter paints sorted objects + sprites",
  out.fgCalls > 100 && out.fgDrawImages >= 5, `${out.fgCalls} calls, ${out.fgDrawImages} images`);
check("building tap bounds sane", out.buildingBoundsOk);
for (const name of ["classicTown", "isoTown", "isoHarbor"]) {
  check(`SSR renders ${name}`, typeof out[name] === "number" && out[name] > 500,
    String(out[name]));
}

check("free: diagonal speed normalized (screen space)",
  Math.abs(out.freeSpeedDiag - out.freeMaxSpeed) < 1 &&
  Math.abs(out.freeSpeedUp - out.freeMaxSpeed) < 1 &&
  Math.abs(out.freeSpeedRight - out.freeMaxSpeed) < 1,
  `up ${out.freeSpeedUp.toFixed(1)} diag ${out.freeSpeedDiag.toFixed(1)} right ${out.freeSpeedRight.toFixed(1)}`);
check("free: diagonal displacement equals cardinal over same time",
  Math.abs(out.freeDispDiag - out.freeDispUp) < 2,
  `up ${out.freeDispUp.toFixed(1)}px diag ${out.freeDispDiag.toFixed(1)}px`);
check("free: opposing inputs cancel, combo is true diagonal",
  out.freeInputCancel.x === 0 && out.freeInputCancel.y === 0 &&
  Math.abs(out.freeInputDiag.x - Math.SQRT1_2) < 1e-9 &&
  Math.abs(out.freeInputDiag.y + Math.SQRT1_2) < 1e-9);
check("free: smooth accel (first frame well under max speed)",
  out.freeAccelFirstFrame > 0 && out.freeAccelFirstFrame < out.freeMaxSpeed * 0.3,
  `${out.freeAccelFirstFrame.toFixed(1)} px/s`);
check("free: release decelerates to full stop, idle frame",
  out.freeStopped && out.freeStopGlideTiles < 1.2,
  `glide ${out.freeStopGlideTiles.toFixed(2)} tiles`);
check("free: wall sliding along club south face, apron clear of benches, no clipping",
  !out.freeSlide.clipped && out.freeSlide.cy >= 6.29 &&
  out.freeSlide.cx > 13.1 && out.freeSlide.cx < 13.5,
  JSON.stringify(out.freeSlide));
check("free: pond bank blocks, never enters water",
  !out.freePond.inWater && !out.freePond.clipped, JSON.stringify(out.freePond));
check("free: fountain blocks all 8 approaches, no clipping/entry",
  out.freeFountain.length === 8 && out.freeFountain.every((a) =>
    !a.clipped && !a.entered && a.dist >= 0.75),
  JSON.stringify(out.freeFountain));
check("free: map border blocks east edge (moved, then stopped)",
  out.freeBorder.cx > 28.55 && out.freeBorder.cx < 28.75,
  JSON.stringify(out.freeBorder));
check("free: NPC soft collision holds contact distance",
  out.freeNpcContact >= 0.58 && out.freeNpcContact < 0.85,
  out.freeNpcContact.toFixed(2));
check("free: steering past an NPC slides around and through",
  out.freeNpcPass.cx > 12.5, JSON.stringify(out.freeNpcPass));
check("free: steering into door tile triggers entry condition", out.freeDoorEntry);
check("free: steering into exit tile triggers travel condition", out.freeExitEntry);
check("free: tap path smoothing shortcuts staircase, legs clear",
  out.freeSmoothCount <= 3 && out.freeSmoothClear, `${out.freeSmoothCount} legs`);
check("free: tap steering arrives at goal without clipping",
  out.freeTapArrival.left === 0 && !out.freeTapArrival.clipped &&
  Math.hypot(out.freeTapArrival.cx - 14.5, out.freeTapArrival.cy - 6.5) < 0.15,
  JSON.stringify(out.freeTapArrival));
check("free: nearest-tile save round-trip",
  out.freeSaveRoundTrip.centerOk && out.freeSaveRoundTrip.walkable &&
  out.freeSaveRoundTrip.facing === "right",
  JSON.stringify(out.freeSaveRoundTrip));

const oct = out.animOctants;
check("anim: dir8 octants for all 8 screen directions",
  oct.right === "right" && oct.downRight === "down-right" &&
  oct.down === "down" && oct.downLeft === "down-left" &&
  oct.left === "left" && oct.upLeft === "up-left" &&
  oct.up === "up" && oct.upRight === "up-right", JSON.stringify(oct));
check("anim: dir8 boundaries at 22.5°/67.5°, zero vector keeps fallback",
  oct.b224 === "right" && oct.b226 === "down-right" &&
  oct.b674 === "down-right" && oct.b676 === "down" &&
  oct.bNeg226 === "up-right" && oct.b180 === "left" &&
  oct.bNeg180 === "left" && oct.zero === "up-left", JSON.stringify(oct));
check("anim: dir8 hysteresis sticks past boundary, then yields",
  oct.hystStick === "right" && oct.hystYield === "down-right" &&
  oct.hystStick2 === "down-right" && oct.hystYield2 === "right",
  JSON.stringify(oct));
check("anim: facing <-> dir8 conversions (diagonals collapse vertical)",
  out.animFacing.roundTrip && out.animFacing.diagCollapse);
check("anim: walk cycle is 8 distinct frames over one stride, wraps",
  JSON.stringify(out.animWalk.frames) === "[0,1,2,3,4,5,6,7]" &&
  out.animWalk.wrap === 0 && out.animWalk.negative === 7,
  JSON.stringify(out.animWalk.frames));
check("anim: stride = 2 iso tile steps (one footfall per tile)",
  Math.abs(out.animWalk.stridePx - 2 * out.animWalk.tileStepPx) < 0.1 &&
  out.animWalk.halfStride === 4,
  `stride ${out.animWalk.stridePx}px tile ${out.animWalk.tileStepPx.toFixed(1)}px`);
{
  const [p0, p2, p4, p6] = out.animWalk.params;
  check("anim: walk params — contact/passing/knee lift/bob/arm counter-swing",
    p0.legSwing === 1 && p4.legSwing === -1 &&
    p2.kneeR === 1 && p6.kneeL === 1 &&
    p2.bobY < p0.bobY && Math.abs(p2.bobY - p6.bobY) < 1e-9 &&
    out.animWalk.armCounter,
    JSON.stringify(out.animWalk.params));
}
check("anim: idle breathing deterministic, phase in [0,1), quantized",
  out.animIdle.deterministic && out.animIdle.phaseRange &&
  out.animIdle.quantize);
check("anim: blink ~120ms every ~3-5s",
  out.animIdle.blinkStarts >= 4 && out.animIdle.blinkStarts <= 7 &&
  Math.abs(out.animIdle.blinkMsPer20s / out.animIdle.blinkStarts - 120) < 2,
  `${out.animIdle.blinkStarts} blinks, ${out.animIdle.blinkMsPer20s}ms in 20s`);
check("anim: idle seeds desync breathing and blinking across NPCs",
  out.animIdle.phaseDesync && out.animIdle.blinkDesync);
check("anim: free diagonal sets diagonal dir8, frames advance with distance",
  out.animFreeDiag.dir8 === "down-right" &&
  out.animFreeDiag.framesSeen.length === 8 &&
  out.animFreeDiag.poseFrame >= 0,
  JSON.stringify(out.animFreeDiag));
check("anim: free stop settles to idle pose, keeps diagonal facing",
  out.animFreeStop.frame === -1 && out.animFreeStop.pose.frame === -1 &&
  out.animFreeStop.dir8 === "down-right",
  JSON.stringify(out.animFreeStop));
check("anim: free cardinal/diagonal dir8 (right, up-left)",
  out.animFreeDirs.right === "right" && out.animFreeDirs.upLeft === "up-left",
  JSON.stringify(out.animFreeDirs));
check("anim: NPC grid steps map to diagonal screen dir8s",
  JSON.stringify(out.animNpc.gridDirs) ===
    JSON.stringify(["down-right", "down-left", "up-left", "up-right"]),
  JSON.stringify(out.animNpc.gridDirs));
check("anim: NPC pose — one tile = one footfall, waiting = idle breathing",
  out.animNpc.start.frame === 0 && out.animNpc.oneTile.frame === 4 &&
  out.animNpc.waiting.frame === -1 &&
  out.animNpc.waiting.idlePhase >= 0 && out.animNpc.waiting.idlePhase < 1,
  JSON.stringify(out.animNpc));
check("anim: pose cache keys bounded (8 dirs x 24 poses = 192/character)",
  out.animCacheKeys === 192, `${out.animCacheKeys} keys`);
check("anim: pose rig draws all characters/styles/dirs/frames",
  out.animRig.combos === 16 * 8 * 9 && out.animRig.drawCalls > 5000,
  `${out.animRig.combos} combos, ${out.animRig.drawCalls} draw calls`);
check("anim: character detail pass — rich pose/classic sprites in the 32x36 box",
  out.animDetail.classicCombos === 16 * 4 * 3 && out.animDetail.boundsOk &&
  out.animDetail.poseColors >= 16 && out.animDetail.poseCalls >= 70 &&
  out.animDetail.classicColors >= 14 && out.animDetail.classicCalls >= 50,
  JSON.stringify(out.animDetail));

check("blender: all 5 town buildings anchored on footprint south corner, per-tile scale",
  out.blender.length === 5 && out.blender.every((d) =>
    d.ok && d.anchorErr < 0.01 && d.diamondErr < 0.01),
  JSON.stringify(out.blender));
check("blender: sprite sources are versioned CDN URLs, no bundled binaries",
  out.blender.every((d) =>
    /^https:\/\/xnphtnhtudwygzyuzjwq\.supabase\.co\/storage\/v1\/object\/public\/card-art\/town-v1\/[a-z-]+\.webp$/.test(d.src)),
  JSON.stringify(out.blender.map((d) => d.src)));
check("blender doors: open variants at town-v2, crossfade clamped 0..1 (no canvas overlay over Blender)",
  out.blender.every((d) =>
    /^https:\/\/xnphtnhtudwygzyuzjwq\.supabase\.co\/storage\/v1\/object\/public\/card-art\/town-v2\/[a-z-]+-open\.webp$/.test(d.openSrc))
  && out.doorCrossfade.closed === 0 && out.doorCrossfade.open === 1
  && out.doorCrossfade.mid === 0.5 && out.doorCrossfade.clampLo === 0
  && out.doorCrossfade.clampHi === 1
  && out.doorOpen.every((d) => d.atFront === 1 && d.far === 0),
  JSON.stringify({ open: out.blender.map((d) => d.openSrc), fade: out.doorCrossfade }));
check("blender Ace: 8 screen dirs map to 8 sheet rows, idle/wrap frames sane",
  JSON.stringify(out.aceRows.rows) === JSON.stringify([0,1,2,3,4,5,6,7])
  && out.aceRows.down.row === 1 && out.aceRows.down.col === 3
  && out.aceRows.idle.col === 0 && out.aceRows.wrap.col === 1,
  JSON.stringify(out.aceRows));

console.log(failures === 0 ? "\nALL PASS" : `\n${failures} FAILURES`);
process.exit(failures === 0 ? 0 : 1);
