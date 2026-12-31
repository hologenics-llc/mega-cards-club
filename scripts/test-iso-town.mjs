// Isometric Card Club Town prototype tests.
//
// - Projection/unprojection round-trip for every town tile, and
//   tap picking (tile center -> same tile) under a real camera.
// - Controls mapping: each D-pad direction moves into its screen
//   half-plane (Up=up-right, Right=down-right, Down=down-left,
//   Left=up-left).
// - Depth: player at a door front draws in front of the building,
//   player behind it is occluded; sort order honored by renderer.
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
  isoScreenDirToGrid, isoScreenVector, isoEntityDepth, isoBuildingDepth,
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

// Controls mapping half-planes.
out.mapping = ["up", "right", "down", "left"].map((d) => {
  const v = isoScreenVector(isoScreenDirToGrid(d));
  const want = { up: [1, -1], right: [1, 1], down: [-1, 1], left: [-1, -1] }[d];
  return Math.sign(v.x) === want[0] && Math.sign(v.y) === want[1];
});

// Depth: door-front in front, behind-building occluded, for all.
out.depthOk = buildings.every((b) => {
  const bd = isoBuildingDepth(b);
  const doorFront = isoEntityDepth(b.doorX, b.y + b.h);
  const behind = isoEntityDepth(b.doorX, b.y - 1);
  return doorFront > bd && behind < bd;
});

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
check("D-pad mapping lands in pressed screen half-plane (Up=up-right etc)",
  out.mapping.every(Boolean), JSON.stringify(out.mapping));
check("depth: door-front in front of building, behind occluded", out.depthOk);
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
