// Isometric Card Club Town prototype tests.
//
// - Projection/unprojection round-trip for every town tile, and
//   tap picking (tile center -> same tile) under a real camera.
// - Controls mapping: screen-relative — holding a D-pad direction
//   alternates its two grid components and travels straight along
//   the screen axis (▲ = north/west zigzag = screen-up).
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

console.log(failures === 0 ? "\nALL PASS" : `\n${failures} FAILURES`);
process.exit(failures === 0 ? 0 : 1);
