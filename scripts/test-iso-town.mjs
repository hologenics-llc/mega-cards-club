// Isometric Card Club Town prototype tests.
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
  isoPropDepth, isoBuildingSlices, isoBuildingSliceAt,
  isoBuildingScreenBounds,
} from ${JSON.stringify(join(root, "src/iso.ts"))};
import { drawIsoGround, drawIsoForeground, isoBuildingHeight } from ${JSON.stringify(join(root, "src/iso-town.ts"))};
import {
  isoCircleCollides, isoFreeSpawn, isoFreeSpeedScreen, isoFreeStep,
  isoGridVelToScreen, isoNearestTile, isoScreenInput, isoSegmentClear,
  isoSmoothPath, isoSteerVelocity, ISO_FREE_MAX_SCREEN_SPEED,
} from ${JSON.stringify(join(root, "src/iso-free.ts"))};
import { Overworld, townTileWalkable, TOWN_ISO_DATA } from ${JSON.stringify(join(root, "src/Overworld.tsx"))};
import { normalizeSave } from ${JSON.stringify(join(root, "src/local-api.ts"))};
import { characterById } from ${JSON.stringify(join(root, "src/sprites.tsx"))};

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
const { mapW, mapH, buildings, signs, exits, npcs } = TOWN_ISO_DATA;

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
  let gx = 0, gy = 0, sx = 0, sy = 0;
  for (const g of seq) {
    gx += GRID_STEP[g][0]; gy += GRID_STEP[g][1];
    const v = isoScreenVector(g); sx += v.x; sy += v.y;
  }
  out.netScreen[d] = { gx, gy, sx, sy };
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
out.spawnWalkable = townTileWalkable(4, 13) && townTileWalkable(14, 6);
out.pondBlocked = !townTileWalkable(10, 16) && !townTileWalkable(9, 15);
out.signsBlocked = Object.keys(signs).every((k) => {
  const [x, y] = k.split(",").map(Number);
  return !townTileWalkable(x, y);
});
out.npcTilesWalkable = npcs.every((n) =>
  townTileWalkable(n.start[0], n.start[1]) &&
  n.patrol.every(([x, y]) => townTileWalkable(x, y)));
out.borderBlocked = !townTileWalkable(0, 0) && !townTileWalkable(29, 10) && !townTileWalkable(15, 20);

// Save settings normalization.
out.legacyClassic = normalizeSave({ epoch: 2, flags: { story: 6 } })?.settings.townView === "classic";
out.isoPersists = normalizeSave({ epoch: 2, flags: { story: 6 }, settings: { townView: "isometric" } })?.settings.townView === "isometric";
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
    fences: new Set(["16,13"]), flowers: new Set(["18,14"]),
    sand: new Set(), dock: new Set(),
  },
  buildings, signs, exits, medal: true,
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
  out.freeStopped = !still && isoFreeSpeedScreen(st) === 0 && st.frame === 0;
}
// Wall sliding along the Verdant Club south face: moving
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
  const st = { ...isoFreeSpawn(10, 14, "down"), cx: 10.5, cy: 14.5 };
  let inWater = false, clipped = false;
  const dt = 1 / 60;
  for (let t = 0; t < 1.5; t += dt) {
    isoFreeStep(st, isoScreenInput(["down"]), dt, townBlocked);
    const tile = isoNearestTile(st.cx, st.cy);
    if (tile.x >= 9 && tile.x <= 12 && tile.y >= 15 && tile.y <= 18) inWater = true;
    if (isoCircleCollides(st.cx, st.cy, 0.3, townBlocked)) clipped = true;
  }
  out.freePond = { cx: st.cx, cy: st.cy, inWater, clipped };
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
  const st = isoFreeSpawn(4, 13, "down");
  runFree(st, isoScreenInput(["right"]), 0.35, townBlocked);
  const tile = isoNearestTile(st.cx, st.cy);
  const back = isoFreeSpawn(tile.x, tile.y, st.facing);
  out.freeSaveRoundTrip = {
    tile, facing: back.facing,
    centerOk: back.cx === tile.x + 0.5 && back.cy === tile.y + 0.5,
    walkable: townTileWalkable(tile.x, tile.y),
  };
}

// SSR render smoke: classic town, iso town, iso-setting harbor.
const noop = () => {};
const baseProps = {
  harborMedal: false, onTravel: noop, playerName: "Rusty", character: "ace",
  medal: false, memberWins: 0, storyStage: 6, giftClaimed: false,
  miloRewardUntil: 0,
  stats: { wins: 0, cards: 0, unique: 0, packs: 0, unopenedPacks: 0, coins: 0 },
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
  `--loader:.css=empty --outfile=${JSON.stringify(bundle)} --log-level=error`,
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
check("sign tiles blocked", out.signsBlocked);
check("NPC starts + patrols walkable", out.npcTilesWalkable);
check("map border blocked", out.borderBlocked);
check("legacy save settings normalize to classic", out.legacyClassic);
check("isometric setting persists through normalize", out.isoPersists);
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
check("free: wall sliding along club south face, no clipping",
  !out.freeSlide.clipped && out.freeSlide.cy >= 6.29 && out.freeSlide.cx < 13,
  JSON.stringify(out.freeSlide));
check("free: pond bank blocks, never enters water",
  !out.freePond.inWater && !out.freePond.clipped, JSON.stringify(out.freePond));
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

console.log(failures === 0 ? "\nALL PASS" : `\n${failures} FAILURES`);
process.exit(failures === 0 ? 0 : 1);
