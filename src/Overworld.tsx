// GBC-style walkable overworld.
// Kingsport (Kingsport, Kingsport Grove Club) and Oreholm Harbour
// (east Oreholm Harbour, Oreholm Tide Club) are both on the starting island
// and connected on foot. Captain June's ferry at the Oreholm pier
// needs BOTH island medals and sails to Warhaven Sanctuary (City 2,
// Arcane + War), a Zen monastery town across the water; the
// return ferry is free.
//
// The town is data — buildings, signs, NPCs, and terrain sets — so a
// future club is a new building entry (and later, a new area), not new
// engine code. Rendering is two stacked canvases — a low-res static
// background plus a display-resolution overlay for sprites, name
// tags, and signs (crisp at every quality tier). Movement is
// discrete tile-to-tile stepping with a 16-frame distance-tied
// walk cycle (smooth
// in Full quality); the rAF loop runs only while a step animates,
// so an idle town paints zero frames. See perf.ts.
//
// Controls: arrows/WASD + Enter/Space/Z (A) + Esc/X (menu), an on-screen
// D-pad + A/B buttons for touch, and tap-to-move with BFS pathfinding
// (tapping an NPC/sign/door walks there and incrystalcts on arrival).

import { useEffect, useRef, useState } from "react";
import {
  characterById, drawDuelist, drawDuelistPose, DuelistSprite,
  type Appearance, type Facing,
} from "./sprites";
import {
  dir8FromScreenVector, poseCacheKey, poseFromMotion, quantizeIdlePhase,
  type AnimPose, type Dir8,
} from "./iso-anim";
import {
  AutoQuality, BG_SCALES, NPC_STEP_MS, PLAYER_STEP_MS, PaintMeter,
  SMOOTH_NPC_STEP_MS, SMOOTH_PLAYER_STEP_MS, STEP_BUCKETS,
  fitOverlayCanvas, getQualityPref, isSmooth,
} from "./perf";
import {
  ISO_VIEW_H, ISO_VIEW_W, fenceSegments, isoBuildingScreenBounds, isoCamera,
  isoTileAtScreen, isoUnproject,
} from "./iso";
import {
  isoCircleCollides, isoFacingFromScreen, isoFreePose, isoFreeSpawn,
  isoFreeSpeedScreen, isoFreeStep, isoGridVelToScreen, isoNearestTile,
  isoScreenInput, isoSmoothPath, isoSteerVelocity,
  type IsoFreeState, type Vec,
} from "./iso-free";
import {
  DEFAULT_TOWN_SEASON, TOWN_PROP_TILES, TOWN_SOLID_PROPS,
  isoBuildingHeight, paintIsoTown,
  type IsoPose, type IsoScene, type TownSolidProp,
} from "./iso-town";
import {
  DOOR_ENTER_MS, DOOR_EXIT_MS, DOOR_FADE_MS, doorFrontPoint,
  doorThreshold, doorTransitionAt, type DoorTransitionSpec,
} from "./door-transition";
import { preloadBlenderForCity } from "./blender-sprites";
import {
  classicIdlePoseAt, classicSpriteCacheKey,
  classicWalkFrameFromDistance, type ClassicIdleOptions,
} from "./classic-anim";

export type TownView = "classic" | "isometric";

export type BuildingDest = "club" | "lab" | "house" | "shop" | "center" | "harborClub" | "lighthouse" | "cottage" | "stillfistClub" | "mindMuscle" | "scrollHall" | "emberloftClub" | "kilnShop" | "roostHall";
export type CityId = "town" | "harbor" | "stillfist" | "emberloft";
export type MenuDest = "collection" | "deck" | "packs" | "art" | "shop" | "help" | "quests";
export type QuestId = "islandCircuit" | "main" | "tetsu" | "noa" | "emberMain" | "glassFeathers" | "postHaste";
export type QuestChoice = "aelder-0013" | "aelder-0002" | "aelder-0208" | "aelder-0209" | "aelder-0207" | "aelder-0212";
export type IslandOpponentId = "islandSasha" | "islandTess" | "islandHollis" | "islandSable" | "islandOpal" | "islandKade";

interface Building {
  dest: BuildingDest; name: string; sign: string;
  x: number; y: number; w: number; h: number;
  doorX: number; doorY: number;
  wall: string; roof: string; accent: string;
  hint: string;
}

// Map is 30x21 tiles; the camera shows 15x10 and follows the player.
const MAP_W = 30;
const MAP_H = 21;
const VIEW_W = 15;
const VIEW_H = 10;
const TILE = 32;

const BUILDINGS: Building[] = [
  { dest: "lab", name: "Master Aldric's Hall", sign: "ALDRIC'S HALL", x: 2, y: 1, w: 5, h: 4, doorX: 4, doorY: 4, wall: "#fdf6df", roof: "#d93a3a", accent: "#2e9e8b", hint: "Rules, help, and changing your character." },
  { dest: "club", name: "Kingsport Grove Club", sign: "GROVE CLUB", x: 12, y: 1, w: 7, h: 5, doorX: 15, doorY: 5, wall: "#a8e0a0", roof: "#2d6a4f", accent: "#ffd60a", hint: "Duel Fern and Master Skyler for packs and the Grove Medal." },
  { dest: "center", name: "Album Hall", sign: "ALBUM HALL", x: 23, y: 1, w: 5, h: 4, doorX: 25, doorY: 4, wall: "#bfe6f7", roof: "#4361ee", accent: "#ef6aa5", hint: "Collection, Deck Atelier, and Portrait Studio under one roof." },
  { dest: "house", name: "Your House", sign: "YOUR HOUSE", x: 2, y: 11, w: 5, h: 4, doorX: 4, doorY: 14, wall: "#f7d9a0", roof: "#8a5a33", accent: "#d93a3a", hint: "Your profile, save status, and a place to rest." },
  { dest: "shop", name: "Packwright", sign: "PACKWRIGHT", x: 23, y: 11, w: 5, h: 4, doorX: 25, doorY: 14, wall: "#f7c59f", roof: "#7b2ff7", accent: "#ffd60a", hint: "Buy booster packs with Duel Tokens; pack odds posted inside." },
];

export const DOOR_FRONT: Record<BuildingDest, { x: number; y: number; facing: Facing }> = {
  lab: { x: 4, y: 5, facing: "down" },
  club: { x: 15, y: 6, facing: "down" },
  center: { x: 25, y: 5, facing: "down" },
  house: { x: 4, y: 15, facing: "down" },
  shop: { x: 25, y: 15, facing: "down" },
  harborClub: { x: 14, y: 6, facing: "down" },
  lighthouse: { x: 25, y: 15, facing: "down" },
  cottage: { x: 4, y: 15, facing: "down" },
  stillfistClub: { x: 14, y: 6, facing: "down" },
  mindMuscle: { x: 4, y: 5, facing: "down" },
  scrollHall: { x: 25, y: 5, facing: "down" },
  emberloftClub: { x: 14, y: 6, facing: "down" },
  kilnShop: { x: 4, y: 5, facing: "down" },
  roostHall: { x: 25, y: 5, facing: "down" },
};

// Same dest, different street: the harbour Packwright sits where the lab is in
// town, so its door front differs by city.
export function doorFront(city: CityId, dest: BuildingDest): { x: number; y: number; facing: Facing } {
  if (city === "harbor" && dest === "shop") return { x: 4, y: 5, facing: "down" };
  return DOOR_FRONT[dest];
}

const key = (x: number, y: number) => `${x},${y}`;

function buildTerrain() {
  const path = new Set<string>();
  const water = new Set<string>();
  const trees = new Set<string>();
  const fences = new Set<string>();
  const flowers = new Set<string>();
  const sand = new Set<string>();
  const dock = new Set<string>();
  // Solid props share one registry with the iso renderer, so
  // classic stepping, iso free movement, and tap BFS all block
  // exactly the tiles the fountain/statues/lamps/benches/crates
  // occupy. Ground decor (flowers/grass) stays walkable.
  const props = new Set<string>(TOWN_PROP_TILES);
  const addRect = (set: Set<string>, x0: number, y0: number, x1: number, y1: number) => {
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) set.add(key(x, y));
  };
  // 2026-12-31 layout overhaul (docs/iso-town-layout-notes.md):
  // north-row landmarks, central plaza, doors south onto aprons/
  // streets, open low foreground, fence border instead of tree wall.
  addRect(path, 1, 7, 28, 8); // main street -> Oreholm Harbour exit east
  addRect(path, 10, 7, 19, 11); // central plaza
  addRect(path, 3, 5, 5, 7); // lab door apron (door x4)
  addRect(path, 13, 6, 17, 7); // club door apron (door x15)
  addRect(path, 24, 5, 26, 7); // center door apron (door x25)
  addRect(path, 3, 15, 5, 15); // house door apron (door x4)
  addRect(path, 24, 15, 26, 15); // shop door apron (door x25)
  addRect(path, 2, 15, 27, 15); // south street
  addRect(path, 14, 11, 15, 19); // central avenue plaza -> south path
  addRect(path, 7, 8, 7, 19); // west lane
  addRect(path, 22, 8, 22, 19); // east lane
  addRect(path, 2, 19, 27, 19); // south path
  // Pond SW-center, garden SE-center (low foreground).
  addRect(water, 9, 16, 12, 18);
  addRect(flowers, 17, 16, 21, 18);
  // Flower beds: plaza corners + flanking (never in) door columns.
  addRect(flowers, 10, 12, 12, 12);
  addRect(flowers, 17, 12, 19, 12);
  addRect(flowers, 2, 5, 2, 6); addRect(flowers, 6, 5, 6, 5);
  addRect(flowers, 23, 5, 23, 6); addRect(flowers, 27, 6, 27, 6);
  addRect(flowers, 2, 16, 5, 17);
  addRect(flowers, 24, 16, 27, 17);
  // Garden west fence only. The pond/garden NORTH fences used
  // to sit on the south street (y15), chopping the promenade
  // into dead segments (Quinn walkthrough) — the street now
  // runs continuous x2-27, pond bank and garden open onto it.
  for (let y = 16; y <= 18; y++) fences.add(key(16, y));
  // Side yards behind the Lab / Album Hall are sealed with
  // hedge props (TOWN_SOLID_PROPS), not a second fence column
  // beside the border fence — parallel fence rows read as a
  // rendering bug (Rusty, Dec 31). Hedges still block, so no
  // unreachable walkable pocket opens up.
  // Short fence border (not trees) so sightlines stay open.
  for (let x = 0; x < MAP_W; x++) { fences.add(key(x, 0)); fences.add(key(x, MAP_H - 1)); }
  for (let y = 0; y < MAP_H; y++) { fences.add(key(0, y)); fences.add(key(MAP_W - 1, y)); }
  fences.delete(key(29, 7)); fences.delete(key(29, 8)); // east exit gap
  // Sparse trees only in north gaps/corners — never south of a
  // door, NPC, or path where canopy would occlude them.
  const clusters: [number, number][] = [
    [8, 2], [9, 3], [20, 2], [21, 3], [1, 5], [28, 4], [1, 18], [28, 18],
  ];
  for (const [x, y] of clusters) trees.add(key(x, y));
  for (const b of BUILDINGS) {
    for (let y = b.y; y < b.y + b.h; y++) for (let x = b.x; x < b.x + b.w; x++) {
      trees.delete(key(x, y)); fences.delete(key(x, y)); flowers.delete(key(x, y));
    }
  }
  for (const k of path) { trees.delete(k); fences.delete(k); }
  return { path, water, trees, fences, flowers, sand, dock, props };
}

const TERRAIN = buildTerrain();

// Trees grouped by row for the overlay paint: numeric bounds checks
// only, no per-paint string keys.
const TREE_ROWS: { x: number; apples: boolean }[][] = Array.from(
  { length: MAP_H }, () => [],
);
for (const k of TERRAIN.trees) {
  const [tx, ty] = k.split(",").map(Number) as [number, number];
  (TREE_ROWS[ty] as { x: number; apples: boolean }[]).push({ x: tx, apples: hash(tx, ty) > 0.55 });
}

// Standalone signs only for places WITHOUT a facade sign.
// Building-name signs duplicated the plaque above each door
// (two signs stacked at the Album Hall, Dec 31) and their
// blocked tiles chopped the streets — removed; the facade
// plaque + building hint dialogue carry that info now.
const SIGNS: Record<string, { title: string; text: string }> = {
  "10,6": { title: "Town Sign", text: "KINGSPORT — North: Master Aldric's Hall, Kingsport Grove Club, Album Hall. Plaza center. West: your house. East: Packwright and main street to Oreholm Harbour. South: pond and garden." },
  "27,6": { title: "Harbour Path", text: "EAST TO OREHOLM HARBOUR — follow the main street off the edge of town to the Oreholm Harbour and its Oreholm Tide Club. No ferry, no ticket: it's the same island, just walk. Earn BOTH the Grove and Tide Medals, then Captain June's ferry at the Oreholm pier sails you off the island." },
  "13,14": { title: "Pond Sign", text: "CLUB POND — no swimming, no fishing for cards. Finn fishes anyway. The gold ones are in booster packs, Finn." },
};

interface NpcDef {
  id: string; name: string; appearance: Appearance;
  start: [number, number]; facing: Facing;
  patrol?: [number, number][]; pauseMs?: number; scale?: number;
}

const NPCS: NpcDef[] = [
  {
    id: "professor", name: "Master Aldric",
    appearance: { skin: "#f6c89f", hair: "#cfd8e3", top: "#fdfdf8", bottom: "#7a5a3a", accent: "#2e9e8b", shoes: "#4a3220", hairStyle: "swept", glasses: true },
    start: [5, 6], facing: "down", patrol: [[3, 6], [4, 6], [5, 6], [4, 6]], pauseMs: 1600,
  },
  {
    id: "milo", name: "Milo",
    appearance: { skin: "#e8a97e", hair: "#e85d04", top: "#4361ee", bottom: "#6a4c93", accent: "#ffd60a", shoes: "#f8f7ee", hairStyle: "spiky" },
    start: [21, 15], facing: "left", patrol: [[20, 15], [21, 15], [22, 15], [21, 15]], pauseMs: 1300,
  },
  {
    id: "bea", name: "Granny Bea",
    appearance: { skin: "#f2c49b", hair: "#e8e3d3", top: "#c77dff", bottom: "#7b2ff7", accent: "#ffd60a", shoes: "#4a3220", hairStyle: "bun", dress: true },
    start: [11, 10], facing: "right",
  },
  {
    id: "pip", name: "Pip",
    appearance: { skin: "#8a5a3b", hair: "#241a12", top: "#2e9e5b", bottom: "#f4842c", accent: "#ffd60a", shoes: "#d93a3a", hairStyle: "cap" },
    start: [12, 7], facing: "right",
    patrol: [[10, 7], [11, 7], [12, 7], [13, 7], [14, 7], [15, 7], [16, 7], [17, 7], [18, 7], [19, 7], [18, 7], [17, 7], [16, 7], [15, 7], [14, 7], [13, 7], [12, 7], [11, 7]],
    // Perf round 3: Pip used to step almost continuously (120ms
    // pause), which kept the whole town repainting at full rate even
    // with the player standing still. He still runs the street, in
    // bursts with a beat between steps.
    pauseMs: 550, scale: 0.82,
  },
  {
    id: "finn", name: "Finn",
    appearance: { skin: "#c98a5e", hair: "#5a3a22", top: "#2e9fd8", bottom: "#33415c", accent: "#f2c418", shoes: "#4a3220", hairStyle: "bucket" },
    start: [13, 16], facing: "left",
  },
  {
    id: "captain-town", name: "Captain June",
    appearance: { skin: "#8a5a3b", hair: "#241a12", top: "#1565c0", bottom: "#fdf6df", accent: "#ffd60a", shoes: "#4a3220", hairStyle: "cap" },
    start: [15, 19], facing: "up", patrol: [[14, 19], [15, 19], [16, 19], [15, 19]], pauseMs: 2000,
  },
  {
    id: "cora", name: "Cora",
    appearance: { skin: "#ffd9b8", hair: "#d93a3a", top: "#1c6b5e", bottom: "#23263f", accent: "#ef6aa5", shoes: "#f8f7ee", hairStyle: "ponytail" },
    start: [17, 8], facing: "down", patrol: [[17, 8], [18, 8], [18, 9], [17, 9]], pauseMs: 1800,
  },
  // Roaming island battlers (town): optional street duels, pack +
  // 10-15 tokens once per opponent per 24h. See ISLAND_BATTLERS.
  {
    id: "sasha", name: "Sasha",
    appearance: { skin: "#c98a5e", hair: "#c1121f", top: "#e4572e", bottom: "#3b2f2f", accent: "#ffd60a", shoes: "#4a3220", hairStyle: "long" },
    start: [7, 16], facing: "up", patrol: [[7, 15], [7, 16], [7, 17], [7, 16]], pauseMs: 1700,
  },
  {
    id: "tess", name: "Tess",
    appearance: { skin: "#ffd9b8", hair: "#f2c418", top: "#33415c", bottom: "#f2c418", accent: "#ffffff", shoes: "#d93a3a", hairStyle: "ponytail" },
    start: [20, 10], facing: "down", patrol: [[20, 9], [20, 10], [20, 11], [20, 10]], pauseMs: 1500,
  },
  {
    id: "hollis", name: "Hollis",
    appearance: { skin: "#8a5a3b", hair: "#8a5a3b", top: "#d8d3c3", bottom: "#5a7a3a", accent: "#2e86de", shoes: "#4a3220", hairStyle: "bucket" },
    start: [9, 10], facing: "down", patrol: [[9, 9], [9, 10], [9, 11], [9, 10]], pauseMs: 1900,
  },
];


// ---- Oreholm Harbour (Tide), east side of the island ----
// Same tile engine, different data: sand + boardwalk + dock + sea,
// palms instead of pines, boats at the pier, a lighthouse east.
const HARBOR_BUILDINGS: Building[] = [
  { dest: "shop", name: "Oreholm Packwright", sign: "PACKWRIGHT", x: 2, y: 1, w: 5, h: 4, doorX: 4, doorY: 4, wall: "#fdf6df", roof: "#2e9fd8", accent: "#ef476f", hint: "Booster packs 60 Duel Tokens, same as town — the sea air is free." },
  { dest: "harborClub", name: "Oreholm Tide Club", sign: "TIDE CLUB", x: 11, y: 1, w: 7, h: 5, doorX: 14, doorY: 5, wall: "#bfe6f7", roof: "#1565c0", accent: "#ffd60a", hint: "Duel Marina, Reef, and Master Coralie for packs and the Tide Medal." },
  { dest: "center", name: "Oreholm Album Hall", sign: "ALBUM HALL", x: 23, y: 1, w: 5, h: 4, doorX: 25, doorY: 4, wall: "#ffe8d6", roof: "#ef476f", accent: "#2e9fd8", hint: "Collection, Deck Atelier, and Portrait Studio with a sea view." },
  { dest: "cottage", name: "Fisher's Cottage", sign: "COTTAGE", x: 2, y: 11, w: 5, h: 4, doorX: 4, doorY: 14, wall: "#f7d9a0", roof: "#8a5a33", accent: "#2e9fd8", hint: "Old Salty's cottage. He naps; the gulls keep watch." },
  { dest: "lighthouse", name: "Oreholm Lighthouse", sign: "LIGHTHOUSE", x: 23, y: 10, w: 5, h: 5, doorX: 25, doorY: 14, wall: "#ffffff", roof: "#d93a3a", accent: "#ffd60a", hint: "The light that guides duelists home. Keeper Pearl loves visitors." },
];

function buildHarborTerrain() {
  const path = new Set<string>(); // boardwalk
  const water = new Set<string>(); // the sea
  const trees = new Set<string>(); // palms
  const fences = new Set<string>(); // pier rails
  const flowers = new Set<string>(); // shells + beach grass tufts
  const sand = new Set<string>();
  const dock = new Set<string>();
  const props = new Set<string>();
  const addRect = (set: Set<string>, x0: number, y0: number, x1: number, y1: number) => {
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) set.add(key(x, y));
  };
  // 2026-12-31 Lena redesign (Quinn/Rusty bug report): the old
  // cottage at (2,9) stood directly south of the west entry
  // spawn (2,7), so its sprite painted over the player on
  // arrival, and the lighthouse at (23,8) sat ON the main
  // street row. Harbor now mirrors Kingsport's proven
  // layout: north-row landmarks, central boardwalk plaza,
  // south-row cottage/lighthouse with doors onto the
  // beachfront walk, open low foreground (sand + pier + sea).
  // Entry spawn (5,7/8) is open boardwalk, clear of every
  // building sprite; exits are a deliberate walk west.
  addRect(path, 1, 7, 28, 8); // main boardwalk street + west exit
  addRect(path, 10, 7, 19, 11); // central plaza
  // 3-wide door aprons (Lena): south doors onto clear boardwalk.
  addRect(path, 3, 5, 5, 6); // shop apron (door x4)
  addRect(path, 12, 6, 16, 6); // club apron (door x14)
  addRect(path, 24, 5, 26, 6); // center apron (door x25)
  addRect(path, 3, 15, 5, 15); // cottage apron (door x4)
  addRect(path, 24, 15, 26, 15); // lighthouse apron (door x25)
  addRect(path, 2, 15, 27, 15); // beachfront walk
  addRect(path, 14, 11, 15, 15); // pier avenue plaza -> beachfront
  addRect(path, 7, 8, 7, 15); // west lane
  addRect(path, 22, 8, 22, 15); // east lane
  // Sand band + beach (low foreground, nothing occludes).
  addRect(sand, 1, 9, 28, 16);
  // Sea south of the beach; pier/dock planks out into it.
  addRect(water, 0, 17, 29, 20);
  addRect(dock, 13, 16, 16, 19);
  addRect(path, 13, 16, 16, 19);
  for (const k of dock) water.delete(k);
  // Shells / beach grass (ground decor, walkable).
  addRect(flowers, 8, 10, 9, 11);
  addRect(flowers, 20, 10, 21, 11);
  addRect(flowers, 8, 16, 10, 16);
  addRect(flowers, 18, 16, 21, 16);
  addRect(flowers, 10, 12, 12, 12); // plaza south flower beds
  addRect(flowers, 17, 12, 19, 12);
  // Pier rails (gap at the beachfront row y16 where you board).
  for (let y = 17; y <= 19; y++) { fences.add(key(12, y)); fences.add(key(17, y)); }
  // Palms: border + sparse clusters in north gaps / mid sand.
  // Never south of a door, NPC patrol, street, or entry spawn.
  for (let x = 0; x < MAP_W; x++) trees.add(key(x, 0));
  for (let y = 1; y < 17; y++) { trees.add(key(0, y)); trees.add(key(MAP_W - 1, y)); }
  // Side yards behind shop/center sealed with palms (no
  // unreachable walkable pocket, no parallel fence row).
  for (let y = 1; y <= 6; y++) { trees.add(key(1, y)); trees.add(key(28, y)); }
  const clusters: [number, number][] = [
    [8, 2], [20, 2], [9, 13], [20, 13],
  ];
  for (const [x, y] of clusters) trees.add(key(x, y));
  for (const b of HARBOR_BUILDINGS) {
    for (let y = b.y; y < b.y + b.h; y++) for (let x = b.x; x < b.x + b.w; x++) {
      trees.delete(key(x, y)); fences.delete(key(x, y)); flowers.delete(key(x, y)); sand.delete(key(x, y));
    }
  }
  for (const k of path) { trees.delete(k); fences.delete(k); }
  trees.delete(key(0, 7)); trees.delete(key(0, 8)); // boardwalk runs off-map west
  for (const k of water) { sand.delete(k); trees.delete(k); flowers.delete(k); }
  return { path, water, trees, fences, flowers, sand, dock, props };
}
const HARBOR_TERRAIN = buildHarborTerrain();

const HARBOR_SIGNS: Record<string, { title: string; text: string }> = {
  "9,6": { title: "Town Sign", text: "OREHOLM HARBOUR — North: Oreholm Packwright, Oreholm Tide Club, Oreholm Album Hall. Plaza center. South: Fisher's Cottage west, lighthouse east, beachfront walk and the pier. West: boardwalk to Kingsport. Captain June's ferry off the island sails from the pier (both medals required)." },
  "2,6": { title: "Town Path", text: "WEST TO KINGSPORT — follow the boardwalk off the edge of the harbour to Kingsport and its Kingsport Grove Club. Same island, just walk. Earn BOTH the Tide and Grove Medals, then Captain June's ferry at this pier sails you off the island." },
  "12,16": { title: "Pier Sign", text: "OREHOLM PIER — Captain June's ferry to Warhaven Sanctuary. Boarding requires BOTH island medals: Grove (Master Skyler, Kingsport) and Tide (Master Coralie, here)." },
  "27,16": { title: "Lighthouse Sign", text: "OREHOLM LIGHTHOUSE — keeper Pearl. On clear nights you can see Kingsport's pond sparkle across the island." },
  "6,16": { title: "Cottage Sign", text: "OLD SALTY'S COTTAGE — retired club duelist. Knock softly; the gulls are napping." },
};

const HARBOR_NPCS: NpcDef[] = [
  {
    id: "captain", name: "Captain June",
    appearance: { skin: "#8a5a3b", hair: "#241a12", top: "#1565c0", bottom: "#fdf6df", accent: "#ffd60a", shoes: "#4a3220", hairStyle: "cap" },
    start: [15, 17], facing: "up", patrol: [[14, 17], [15, 17], [15, 16], [14, 16]], pauseMs: 2000,
  },
  {
    id: "salty", name: "Old Salty",
    appearance: { skin: "#f2c49b", hair: "#e8e3d3", top: "#2e9fd8", bottom: "#7a5a3a", accent: "#ef476f", shoes: "#4a3220", hairStyle: "bucket" },
    start: [9, 15], facing: "down", patrol: [[8, 15], [9, 15], [10, 15], [9, 15]], pauseMs: 2200,
  },
  {
    id: "pearl", name: "Pearl",
    appearance: { skin: "#ffd9b8", hair: "#5a3a22", top: "#ef476f", bottom: "#1565c0", accent: "#ffffff", shoes: "#f8f7ee", hairStyle: "ponytail" },
    start: [21, 15], facing: "left", patrol: [[20, 15], [21, 15], [22, 15], [21, 15]], pauseMs: 1800,
  },
  {
    id: "cove", name: "Cove",
    appearance: { skin: "#c98a5e", hair: "#1565c0", top: "#ffd60a", bottom: "#2e9fd8", accent: "#ef476f", shoes: "#d93a3a", hairStyle: "spiky" },
    start: [11, 8], facing: "right",
    patrol: [[9, 8], [10, 8], [11, 8], [12, 8], [13, 8], [14, 8], [15, 8], [16, 8], [17, 8], [16, 8], [15, 8], [14, 8], [13, 8], [12, 8], [11, 8], [10, 8]],
    pauseMs: 550, scale: 0.82,
  },
  {
    id: "bram", name: "Fisher Bram",
    appearance: { skin: "#e8a97e", hair: "#3a2a1a", top: "#1c6b5e", bottom: "#33415c", accent: "#f2c418", shoes: "#4a3220", hairStyle: "bucket" },
    start: [18, 16], facing: "down",
  },
  // Roaming island battlers (harbor).
  {
    id: "sable", name: "Sable",
    appearance: { skin: "#f2c49b", hair: "#241a3a", top: "#3b3b58", bottom: "#1b2340", accent: "#a55eea", shoes: "#241a3a", hairStyle: "long" },
    start: [7, 10], facing: "down", patrol: [[7, 9], [7, 10], [7, 11], [7, 10]], pauseMs: 1800,
  },
  {
    id: "opal", name: "Opal",
    appearance: { skin: "#ffd9b8", hair: "#ef6aa5", top: "#e6dcff", bottom: "#7b2ff7", accent: "#ffffff", shoes: "#f8f7ee", hairStyle: "bob", glasses: true },
    start: [22, 10], facing: "down", patrol: [[22, 9], [22, 10], [22, 9]], pauseMs: 2000,
  },
  {
    id: "kade", name: "Kade",
    appearance: { skin: "#8a5a3b", hair: "#3a2a1a", top: "#c96f2e", bottom: "#33415c", accent: "#fdf6df", shoes: "#4a3220", hairStyle: "spiky" },
    start: [22, 13], facing: "left", patrol: [[22, 12], [22, 13], [22, 12]], pauseMs: 1600,
  },
];


// ---- Warhaven Sanctuary: City 2 (Arcane + War) ----
// Zen monastery town across the water: raked gravel (sand set),
// reflecting pond, dojo roofs, meditation huts + training yard as
// blocked props with signs, four stance stones around the pond.
export const STANCE_STONES: Record<string, number> = {
  "10,10": 1, "18,10": 2, "18,15": 3, "10,15": 4,
};
const STILLFIST_BUILDINGS: Building[] = [
  { dest: "mindMuscle", name: "Mind & Muscle Packwright", sign: "MIND & MUSCLE", x: 2, y: 1, w: 5, h: 4, doorX: 4, doorY: 4, wall: "#fdf6df", roof: "#b5651d", accent: "#7b2ff7", hint: "Warhaven Packs — Arcane and War printings, 60 Duel Tokens." },
  { dest: "stillfistClub", name: "Stillfist Tower", sign: "STILLFIST TOWER", x: 11, y: 1, w: 7, h: 5, doorX: 14, doorY: 5, wall: "#e6dcff", roof: "#3a0ca3", accent: "#ffd60a", hint: "Two masters guard the Open Palm Medal: Serene (Arcane) and Kaito (War). Both must fall." },
  { dest: "scrollHall", name: "Lyceum Hall", sign: "LYCEUM HALL", x: 23, y: 1, w: 5, h: 4, doorX: 25, doorY: 4, wall: "#dff6f3", roof: "#4361ee", accent: "#ffd60a", hint: "Collection, Deck Atelier, Portrait Studio, and the quest log under one quiet roof." },
];

function buildStillfistTerrain() {
  const path = new Set<string>(); // stone walkways
  const water = new Set<string>(); // reflecting pond + sea at the dock
  const trees = new Set<string>(); // pines / bamboo border
  const fences = new Set<string>(); // huts, stones, yard posts (blocked props)
  const flowers = new Set<string>(); // meditation garden plantings
  const sand = new Set<string>(); // raked gravel
  const dock = new Set<string>(); // ferry dock
  const props = new Set<string>();
  const addRect = (set: Set<string>, x0: number, y0: number, x1: number, y1: number) => {
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) set.add(key(x, y));
  };
  // Raked gravel court around the pond.
  addRect(sand, 8, 9, 20, 16);
  // Walkways: main street, door paths, pond ring, dock avenue.
  addRect(path, 2, 7, 27, 8);
  // 3-wide door aprons (Lena): south doors onto clear stone.
  addRect(path, 3, 5, 5, 6);
  addRect(path, 12, 6, 16, 6);
  addRect(path, 24, 5, 26, 6);
  addRect(path, 10, 9, 18, 9);
  addRect(path, 10, 16, 18, 16);
  addRect(path, 10, 9, 10, 16);
  addRect(path, 18, 9, 18, 16);
  addRect(path, 14, 16, 14, 19);
  addRect(path, 7, 8, 7, 16); // west garden lane
  addRect(path, 21, 8, 21, 16); // east garden lane
  addRect(path, 2, 13, 7, 13);
  addRect(path, 21, 13, 27, 13);
  // Reflecting pond.
  addRect(water, 12, 11, 16, 14);
  addRect(water, 11, 12, 11, 13);
  addRect(water, 17, 12, 17, 13);
  // Sea + ferry dock south.
  addRect(water, 9, 19, 19, 20);
  addRect(dock, 13, 17, 15, 19);
  addRect(path, 13, 17, 15, 19);
  for (const k of dock) water.delete(k);
  // Garden plantings.
  addRect(flowers, 3, 10, 6, 12);
  addRect(flowers, 22, 10, 26, 12);
  addRect(flowers, 3, 15, 6, 16);
  addRect(flowers, 22, 15, 26, 16);
  addRect(flowers, 8, 3, 9, 4);
  addRect(flowers, 19, 3, 20, 4);
  // Meditation huts (west) + training-yard posts (east): blocked props.
  addRect(fences, 2, 14, 5, 15);
  for (const [x, y] of [[23,14],[26,14],[23,15],[26,15],[24,14],[25,15]] as [number,number][]) fences.add(key(x, y));
  // Stance stones around the pond (secret — see STANCE_STONES).
  for (const k of Object.keys(STANCE_STONES)) fences.add(k);
  // Bell posts flanking the tower plaza.
  fences.add(key(11, 6)); fences.add(key(17, 6));
  // Border pines + clusters.
  for (let x = 0; x < MAP_W; x++) trees.add(key(x, 0));
  for (let y = 0; y < MAP_H; y++) { trees.add(key(0, y)); trees.add(key(MAP_W - 1, y)); }
  for (let x = 0; x < MAP_W; x++) if (x < 9 || x > 19) trees.add(key(x, MAP_H - 1));
  const clusters: [number, number][] = [
    [8, 2], [20, 2], [1, 6], [28, 6], [2, 17], [6, 18], [22, 18], [27, 17],
    [8, 17], [20, 17], [1, 11], [28, 11],
    // Side yards behind the north-row buildings sealed with
    // pines (Lena: no unreachable walkable pockets).
    [1, 1], [1, 2], [1, 3], [1, 4], [1, 5],
    [28, 1], [28, 2], [28, 3], [28, 4], [28, 5],
  ];
  for (const [x, y] of clusters) trees.add(key(x, y));
  for (const b of STILLFIST_BUILDINGS) {
    for (let y = b.y; y < b.y + b.h; y++) for (let x = b.x; x < b.x + b.w; x++) {
      trees.delete(key(x, y)); fences.delete(key(x, y)); flowers.delete(key(x, y)); sand.delete(key(x, y));
    }
  }
  for (const k of path) { trees.delete(k); if (!STANCE_STONES[k]) fences.delete(k); }
  for (const k of water) { sand.delete(k); trees.delete(k); flowers.delete(k); }
  for (const k of Object.keys(STANCE_STONES)) { path.delete(k); sand.add(k); }
  return { path, water, trees, fences, flowers, sand, dock, props };
}
const STILLFIST_TERRAIN = buildStillfistTerrain();

const STILLFIST_SIGNS: Record<string, { title: string; text: string }> = {
  "18,6": { title: "Stillfist Tower", text: "STILLFIST TOWER — Open Palm Medal. Two masters: Serene (Arcane) and Kaito (War). Beat Wren and Pell to face Serene; Bram and Aya to face Kaito. The medal needs BOTH masters." },
  "6,5": { title: "Mind & Muscle", text: "MIND & MUSCLE PACKWRIGHT — Warhaven Packs, 60 Duel Tokens: Arcane and War printings only in the creature slots. Odds posted inside." },
  "27,5": { title: "Lyceum Hall", text: "LYCEUM HALL — Collection, Deck Atelier, Portrait Studio, and the quest log. Quiet voices, loud decks." },
  "13,10": { title: "Sanctuary Sign", text: "WARHAVEN SANCTUARY — North: Stillfist Tower. West: Mind & Muscle. East: Lyceum Hall. Center: the reflecting pond. South: Captain June's return ferry to Oreholm Harbour (free)." },
  "6,14": { title: "Meditation Huts", text: "MEDITATION HUTS — novices sit, breathe, and quietly goldfish their opening hands. Old Monk Tetsu keeps the yard." },
  "22,14": { title: "Training Yard", text: "TRAINING YARD — stance first, strike second. The four stones around the pond remember an older order…" },
  "12,17": { title: "Pond Sign", text: "REFLECTING POND — still water, still mind. The stance stones stand at its four corners." },
  "12,18": { title: "Ferry Dock", text: "WARHAVEN DOCK — Captain June's return ferry to Oreholm pier. Always free; your medals travel with you." },
};

const STILLFIST_NPCS: NpcDef[] = [
  {
    id: "abbess", name: "Abbess Lian",
    appearance: { skin: "#f2c49b", hair: "#e8e3d3", top: "#7b2ff7", bottom: "#3a0ca3", accent: "#ffd60a", shoes: "#4a3220", hairStyle: "bun", dress: true },
    start: [16, 6], facing: "down", patrol: [[15, 6], [16, 6], [16, 7], [15, 7]], pauseMs: 2400,
  },
  {
    id: "tetsu", name: "Old Monk Tetsu",
    appearance: { skin: "#e8a97e", hair: "#cfd8e3", top: "#b5651d", bottom: "#5a4632", accent: "#fdf6df", shoes: "#4a3220", hairStyle: "swept" },
    start: [5, 13], facing: "down", patrol: [[4, 13], [5, 13], [6, 13], [5, 13]], pauseMs: 2600,
  },
  {
    id: "noa", name: "Scribe Noa",
    appearance: { skin: "#ffd9b8", hair: "#4361ee", top: "#dff6f3", bottom: "#33415c", accent: "#7b2ff7", shoes: "#f8f7ee", hairStyle: "bob", glasses: true },
    start: [23, 6], facing: "down", patrol: [[22, 6], [23, 6], [24, 6], [23, 6]], pauseMs: 2200,
  },
  {
    id: "suki", name: "Gardener Suki",
    appearance: { skin: "#c98a5e", hair: "#2e9e5b", top: "#f7e8c3", bottom: "#5a7a3a", accent: "#ef6aa5", shoes: "#4a3220", hairStyle: "ponytail" },
    start: [7, 11], facing: "right", patrol: [[7, 10], [7, 11], [7, 12], [7, 11]], pauseMs: 2000,
  },
  {
    id: "tam", name: "Bell-ringer Tam",
    appearance: { skin: "#8a5a3b", hair: "#241a12", top: "#ffd60a", bottom: "#7a3b1d", accent: "#7b2ff7", shoes: "#4a3220", hairStyle: "cap" },
    start: [21, 10], facing: "left", patrol: [[21, 9], [21, 10], [21, 11], [21, 10]], pauseMs: 1900,
  },
  {
    id: "oro", name: "Merchant Oro",
    appearance: { skin: "#f6c89f", hair: "#5a3a22", top: "#d95d39", bottom: "#33415c", accent: "#ffd60a", shoes: "#4a3220", hairStyle: "beanie" },
    start: [7, 6], facing: "down", patrol: [[6, 6], [7, 6], [8, 6], [7, 6]], pauseMs: 2100,
  },
  {
    id: "captain-stillfist", name: "Captain June",
    appearance: { skin: "#8a5a3b", hair: "#241a12", top: "#1565c0", bottom: "#fdf6df", accent: "#ffd60a", shoes: "#4a3220", hairStyle: "cap" },
    start: [15, 18], facing: "up", patrol: [[15, 18], [15, 17], [14, 17], [14, 18]], pauseMs: 2200,
  },
];


// ---- Ashenmere Heights: City 3 (Ember + Mundane flying) ----
// Cliff town in stacked terraces around a permanent thermal
// updraft: kiln yards + glassworks at the base, market terraces,
// roost rooftops, and the open-air Ashenmere Roost Club at the top. The
// thermal vent (lava pool) sits center; three terrace braziers
// (main quest) and the Ash Roost alcove behind the top brazier
// (post-medal secret) are incrystalctable fence tiles.
export const BRAZIERS: Record<string, number> = {
  "6,14": 1, "22,14": 2, "11,6": 3,
};
export const ASH_ROOST = "10,6";
const ASHENMERE_BUILDINGS: Building[] = [
  { dest: "kilnShop", name: "Kiln & Feather", sign: "KILN & FEATHER", x: 2, y: 1, w: 5, h: 4, doorX: 4, doorY: 4, wall: "#f7d9a0", roof: "#c1121f", accent: "#f4842c", hint: "Ashenmere Packs — Ember and Mundane-flying printings, 60 Duel Tokens." },
  { dest: "emberloftClub", name: "Ashenmere Roost Club", sign: "ROOST CLUB", x: 11, y: 1, w: 7, h: 5, doorX: 14, doorY: 5, wall: "#fdf6df", roof: "#e4572e", accent: "#ffd60a", hint: "Pippa, Dario, and Juno guard the path to Master Aurelia Vane and the Updraft Medal." },
  { dest: "roostHall", name: "Roost Hall", sign: "ROOST HALL", x: 23, y: 1, w: 5, h: 4, doorX: 25, doorY: 4, wall: "#ffe8d6", roof: "#7a3b1d", accent: "#2e86de", hint: "Collection, Deck Atelier, Portrait Studio, and the quest log with the best view in town." },
];

function buildAshenmereTerrain() {
  const path = new Set<string>(); // terrace walkways + switchbacks
  const water = new Set<string>(); // thermal vent + sky below the cliff
  const trees = new Set<string>(); // cliff pines
  const fences = new Set<string>(); // kilns, perch rails, braziers, alcove
  const flowers = new Set<string>(); // ember plantings
  const sand = new Set<string>(); // stone terraces
  const dock = new Set<string>(); // updraft lift platform
  const props = new Set<string>();
  const addRect = (set: Set<string>, x0: number, y0: number, x1: number, y1: number) => {
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) set.add(key(x, y));
  };
  // Stone terrace court around the thermal vent.
  addRect(sand, 8, 9, 20, 16);
  // Walkways: top terrace street, door paths, vent ring, lanes.
  addRect(path, 2, 7, 27, 8);
  // 3-wide door aprons (Lena): south doors onto clear stone.
  addRect(path, 3, 5, 5, 6);
  addRect(path, 12, 6, 16, 6);
  addRect(path, 24, 5, 26, 6);
  addRect(path, 10, 9, 18, 9);
  addRect(path, 10, 16, 18, 16);
  addRect(path, 10, 9, 10, 16);
  addRect(path, 18, 9, 18, 16);
  addRect(path, 14, 16, 14, 19);
  addRect(path, 7, 8, 7, 16); // west switchback lane
  addRect(path, 21, 8, 21, 16); // east switchback lane
  addRect(path, 2, 13, 7, 13); // kiln-yard market terrace
  addRect(path, 21, 13, 27, 13); // roost market terrace
  // Thermal vent.
  addRect(water, 12, 11, 16, 14);
  addRect(water, 11, 12, 11, 13);
  addRect(water, 17, 12, 17, 13);
  // Sky below the cliff + lift platform south.
  addRect(water, 9, 19, 19, 20);
  addRect(dock, 13, 17, 15, 19);
  addRect(path, 13, 17, 15, 19);
  for (const k of dock) water.delete(k);
  // Ember plantings.
  addRect(flowers, 3, 10, 6, 12);
  addRect(flowers, 22, 10, 26, 12);
  addRect(flowers, 3, 15, 6, 16);
  addRect(flowers, 22, 15, 26, 16);
  addRect(flowers, 8, 3, 9, 4);
  addRect(flowers, 19, 3, 20, 4);
  // Kilns (west) + perch rails (east): blocked props.
  addRect(fences, 2, 14, 5, 15);
  for (const [x, y] of [[23,14],[26,14],[23,15],[26,15],[24,14],[25,15]] as [number,number][]) fences.add(key(x, y));
  // Terrace braziers + Ash Roost alcove + wind-sock post.
  for (const k of Object.keys(BRAZIERS)) fences.add(k);
  fences.add(ASH_ROOST);
  fences.add(key(17, 6));
  // Border pines + clusters.
  for (let x = 0; x < MAP_W; x++) trees.add(key(x, 0));
  for (let y = 0; y < MAP_H; y++) { trees.add(key(0, y)); trees.add(key(MAP_W - 1, y)); }
  for (let x = 0; x < MAP_W; x++) if (x < 9 || x > 19) trees.add(key(x, MAP_H - 1));
  const clusters: [number, number][] = [
    [8, 2], [20, 2], [1, 6], [28, 6], [2, 17], [6, 18], [22, 18], [27, 17],
    [8, 17], [20, 17], [1, 11], [28, 11],
    // Side yards behind the north-row buildings sealed with
    // pines (Lena: no unreachable walkable pockets).
    [1, 1], [1, 2], [1, 3], [1, 4], [1, 5],
    [28, 1], [28, 2], [28, 3], [28, 4], [28, 5],
  ];
  for (const [x, y] of clusters) trees.add(key(x, y));
  for (const b of ASHENMERE_BUILDINGS) {
    for (let y = b.y; y < b.y + b.h; y++) for (let x = b.x; x < b.x + b.w; x++) {
      trees.delete(key(x, y)); fences.delete(key(x, y)); flowers.delete(key(x, y)); sand.delete(key(x, y));
    }
  }
  for (const k of path) { trees.delete(k); fences.delete(k); }
  for (const k of water) { sand.delete(k); trees.delete(k); flowers.delete(k); }
  return { path, water, trees, fences, flowers, sand, dock, props };
}
const ASHENMERE_TERRAIN = buildAshenmereTerrain();

const ASHENMERE_SIGNS: Record<string, { title: string; text: string }> = {
  "18,6": { title: "Ashenmere Roost Club", text: "ASHENMERE ROOST CLUB — Updraft Medal. Pippa, then Dario, then Captain Juno; Master Aurelia Vane waits at the top of the column. The braziers must burn and your glider must fly before Juno races you." },
  "6,5": { title: "Kiln & Feather", text: "KILN & FEATHER — Ashenmere Packs, 60 Duel Tokens: Ember and Mundane-flying printings only in the creature slots. Odds posted inside." },
  "27,5": { title: "Roost Hall", text: "ROOST HALL — Collection, Deck Atelier, Portrait Studio, and the quest log. Mind the perch-rails; the Starling Hawk bends them." },
  "13,10": { title: "Town Sign", text: "ASHENMERE HEIGHTS — Rise on what burns. North: Ashenmere Roost Club. West: Kiln & Feather. East: Roost Hall. Center: the thermal vent. South: Captain June's updraft lift back to Warhaven (free)." },
  "6,15": { title: "Kiln Yards", text: "KILN YARDS — glassworks and firing kilns keep the thermal column rising. Old Tam blows glass feathers here; the west brazier stands by the lane." },
  "22,15": { title: "Roost Terraces", text: "ROOST TERRACES — perch-rails instead of porches, post by Kingsport Starling. The east brazier stands by the lane; Wicket keeps the tally of bent rails." },
  "12,17": { title: "Thermal Vent", text: "THERMAL VENT — the column that lifts every glider in town. When it runs cold, the club arena might as well be on the moon. Relight the three terrace braziers." },
  "12,18": { title: "Lift Platform", text: "UPDRAFT LIFT — Captain June runs it down to Warhaven Sanctuary. Always free; your medals travel with you." },
};

const ASHENMERE_NPCS: NpcDef[] = [
  {
    id: "oldtam", name: "Old Tam",
    appearance: { skin: "#e8a97e", hair: "#cfd8e3", top: "#5a4632", bottom: "#3b2f2f", accent: "#f4842c", shoes: "#4a3220", hairStyle: "swept" },
    start: [5, 13], facing: "down", patrol: [[3, 13], [4, 13], [5, 13], [4, 13]], pauseMs: 2400,
  },
  {
    id: "wicket", name: "Wicket",
    appearance: { skin: "#c98a5e", hair: "#5a3a22", top: "#7a3b1d", bottom: "#33415c", accent: "#ffd60a", shoes: "#4a3220", hairStyle: "beanie" },
    start: [21, 11], facing: "left", patrol: [[21, 10], [21, 11], [21, 12], [21, 11]], pauseMs: 2100,
  },
  {
    id: "sisterbell", name: "Sister Bell",
    appearance: { skin: "#f2c49b", hair: "#3b3b3b", top: "#2b2b2b", bottom: "#1b2340", accent: "#e4572e", shoes: "#4a3220", hairStyle: "bun", dress: true },
    start: [16, 6], facing: "down", patrol: [[15, 6], [16, 6], [16, 7], [15, 7]], pauseMs: 2600,
  },
  {
    id: "fenn", name: "Fenn",
    appearance: { skin: "#ffd9b8", hair: "#f4842c", top: "#2e86de", bottom: "#fdf6df", accent: "#ffd60a", shoes: "#d93a3a", hairStyle: "cap" },
    start: [12, 8], facing: "right",
    patrol: [[10, 8], [11, 8], [12, 8], [13, 8], [14, 8], [15, 8], [16, 8], [17, 8], [18, 8], [17, 8], [16, 8], [15, 8], [14, 8], [13, 8], [12, 8], [11, 8]],
    pauseMs: 550, scale: 0.82,
  },
  {
    id: "quill", name: "Postmaster Quill",
    appearance: { skin: "#8a5a3b", hair: "#241a12", top: "#1565c0", bottom: "#33415c", accent: "#ffffff", shoes: "#4a3220", hairStyle: "bob", glasses: true },
    start: [23, 6], facing: "down", patrol: [[22, 6], [23, 6], [24, 6], [23, 6]], pauseMs: 2000,
  },
  {
    id: "captain-ember", name: "Captain June",
    appearance: { skin: "#8a5a3b", hair: "#241a12", top: "#1565c0", bottom: "#fdf6df", accent: "#ffd60a", shoes: "#4a3220", hairStyle: "cap" },
    start: [15, 18], facing: "up", patrol: [[15, 18], [15, 17], [14, 17], [14, 18]], pauseMs: 2200,
  },
];

// A walk-off-the-edge exit tile: stepping on it crosses to the
// other district on foot via onTravel (the same district switch
// the ferry used to make). Entry tile is just inside the far edge,
// same row, facing inward — see travelOnFoot.
interface DistrictExit { x: number; y: number; to: CityId; label: string }

interface CityDef {
  id: CityId; name: string;
  buildings: Building[];
  terrain: ReturnType<typeof buildTerrain>;
  signs: Record<string, { title: string; text: string }>;
  npcs: NpcDef[];
  exits: DistrictExit[];
  treeRows: { x: number; apples: boolean }[][];
}
function treeRowsFor(terrain: ReturnType<typeof buildTerrain>) {
  const rows: { x: number; apples: boolean }[][] = Array.from({ length: MAP_H }, () => []);
  for (const k of terrain.trees) {
    const [tx, ty] = k.split(",").map(Number) as [number, number];
    (rows[ty] as { x: number; apples: boolean }[]).push({ x: tx, apples: hash(tx, ty) > 0.55 });
  }
  return rows;
}
const CITIES: Record<CityId, CityDef> = {
  town: {
    id: "town", name: "Kingsport", buildings: BUILDINGS, terrain: TERRAIN, signs: SIGNS, npcs: NPCS,
    exits: [
      { x: 28, y: 7, to: "harbor", label: "East to Oreholm Harbour" },
      { x: 28, y: 8, to: "harbor", label: "East to Oreholm Harbour" },
    ],
    treeRows: TREE_ROWS,
  },
  harbor: {
    id: "harbor", name: "Oreholm Harbour", buildings: HARBOR_BUILDINGS, terrain: HARBOR_TERRAIN, signs: HARBOR_SIGNS, npcs: HARBOR_NPCS,
    exits: [
      { x: 1, y: 7, to: "town", label: "West to Kingsport" },
      { x: 1, y: 8, to: "town", label: "West to Kingsport" },
    ],
    treeRows: treeRowsFor(HARBOR_TERRAIN),
  },
  stillfist: {
    id: "stillfist", name: "Warhaven Sanctuary", buildings: STILLFIST_BUILDINGS, terrain: STILLFIST_TERRAIN,
    signs: STILLFIST_SIGNS, npcs: STILLFIST_NPCS, exits: [],
    treeRows: treeRowsFor(STILLFIST_TERRAIN),
  },
  emberloft: {
    id: "emberloft", name: "Ashenmere Heights", buildings: ASHENMERE_BUILDINGS, terrain: ASHENMERE_TERRAIN,
    signs: ASHENMERE_SIGNS, npcs: ASHENMERE_NPCS, exits: [],
    treeRows: treeRowsFor(ASHENMERE_TERRAIN),
  },
};

// Set just before a walk-between-districts onTravel so the remounted
// district spawns the player at the matching edge instead of the
// saved per-district position. Consumed (and cleared) on mount;
// expires quickly so a failed travel can't hijack a later spawn.
let pendingArrival: { city: CityId; x: number; y: number; facing: Facing; at: number } | null = null;
// Set when the player walks through a door; consumed on the next
// overworld mount at that door's front so leaving a building
// plays the walk-out + fade-in instead of popping into existence
// on the doorstep. Page reload clears it (plain spawn, no fade).
let pendingDoorExit: { city: CityId; dest: BuildingDest } | null = null;
// Set from props each render; module-level render helpers read it.
let activeCity: CityDef = CITIES.town;
const curBuildings = () => activeCity.buildings;
const curTerrain = () => activeCity.terrain;
const curSigns = () => activeCity.signs;
const exitAt = (x: number, y: number): DistrictExit | undefined =>
  activeCity.exits.find((e) => e.x === x && e.y === y);

// District entry/exit hardening (Quinn/Rusty, Dec 31): walking
// Oreholm Harbour teleported Rusty back to Kingsport. Root
// causes: (1) exit tiles were ordinary walkable tiles, so
// tap-to-move BFS happily routed THROUGH them (west street ->
// cottage path crossed (1,7)) and free-movement center-entry
// fired the instant the center grazed the tile; (2) the entry
// spawn sat ONE tile inside the exit, so any westward drift
// re-triggered it. Fixes, all cities: entry spawns well inside
// the district on open street/plaza; BFS never routes through
// an exit tile unless the exit IS the tapped goal; iso exit
// triggers only in the OUTER third of the exit tile (a
// deliberate push to the map edge) and only once armed —
// exits arm after the player has been >2.5 tiles away, so
// arrival momentum / saved positions near the edge can't
// bounce straight back. Tapping the exit itself is explicit
// intent and bypasses arming (exitIntent).
export const DISTRICT_ENTRY_X: Record<string, number> = {
  harbor: 5, // open boardwalk, clear of shop/cottage sprites
  // Town entry stays x27: x24-26 on the east street sit behind
  // the Packwright's east corner sprite (Quinn depth audit).
  // Adjacency to the exit is safe now: exits start unarmed on
  // arrival and only fire on an outer-third push after the
  // player has been >2.5 tiles away (or explicit exit tap).
  town: 27,
};
export function districtEntry(exit: DistrictExit): { x: number; y: number; facing: Facing } {
  return exit.to === "harbor"
    ? { x: DISTRICT_ENTRY_X.harbor as number, y: exit.y, facing: "right" }
    : { x: DISTRICT_ENTRY_X.town as number, y: exit.y, facing: "left" };
}
// Iso exit trigger: armed + center in the outer third of the
// exit tile (west exits cx<=1.42, east exits cx>=28.58;
// collision radius 0.3 bounds centers to [1.3, 28.7]).
export function isoExitTrigger(
  cx: number, cy: number, exits: readonly DistrictExit[], armed: boolean,
): DistrictExit | undefined {
  if (!armed) return undefined;
  return exits.find((e) => Math.floor(cy) === e.y
    && (e.x <= 1 ? cx <= e.x + 0.42 : cx >= e.x + 0.58));
}
export function exitArmDistance(
  cx: number, cy: number, exits: readonly DistrictExit[],
): number {
  if (!exits.length) return Infinity;
  return Math.min(...exits.map((e) => Math.hypot(cx - (e.x + 0.5), cy - (e.y + 0.5))));
}
// Tap-to-move BFS that never routes through a district exit
// tile (or a door tile) unless that tile is an explicit goal —
// pathing to a cottage must not cross to the other district.
export function findDistrictPath(
  city: CityId, start: [number, number], goals: ReadonlySet<string>,
  extraBlocked: ReadonlySet<string> = new Set(),
): [number, number][] | null {
  const C = CITIES[city];
  const exitTiles = new Set(C.exits.map((e) => key(e.x, e.y)));
  const doorTiles = new Set(C.buildings.map((b) => key(b.doorX, b.doorY)));
  const walk = (x: number, y: number) => {
    const k = key(x, y);
    if (extraBlocked.has(k)) return false;
    if ((exitTiles.has(k) || doorTiles.has(k)) && !goals.has(k)) return false;
    return cityTileWalkable(city, x, y);
  };
  const startK = key(start[0], start[1]);
  if (goals.has(startK)) return [];
  const prev = new Map<string, string>();
  const queue: [number, number][] = [start];
  const seen = new Set([startK]);
  while (queue.length) {
    const [cx, cy] = queue.shift() as [number, number];
    for (const dir of ["up", "down", "left", "right"] as Facing[]) {
      const [dx, dy] = DIRS[dir];
      const nx = cx + dx, ny = cy + dy, nk = key(nx, ny);
      if (seen.has(nk) || !walk(nx, ny)) continue;
      seen.add(nk);
      prev.set(nk, key(cx, cy));
      if (goals.has(nk)) {
        const path: [number, number][] = [[nx, ny]];
        let cur = nk;
        while (prev.get(cur) && prev.get(cur) !== startK) {
          cur = prev.get(cur) as string;
          const [px, py] = cur.split(",").map(Number) as [number, number];
          path.unshift([px, py]);
        }
        return path;
      }
      queue.push([nx, ny]);
    }
  }
  return null;
}

// Tile walkability for Kingsport ignoring NPC occupancy —
// exported so the iso prototype's parity test can prove the iso
// view walks exactly the classic grid (same doors/signs/exits).
export function cityTileWalkable(city: CityId, x: number, y: number): boolean {
  if (x < 1 || y < 1 || x >= MAP_W - 1 || y >= MAP_H - 1) return false;
  const k = key(x, y);
  const C = CITIES[city];
  const T = C.terrain;
  if (T.trees.has(k) || T.water.has(k) || T.fences.has(k) || T.props.has(k)) return false;
  if (C.signs[k]) return false;
  const b = C.buildings.find(
    (bb) => x >= bb.x && x < bb.x + bb.w && y >= bb.y && y < bb.y + bb.h,
  );
  if (b && !(b.doorX === x && b.doorY === y)) return false;
  return true;
}
export function townTileWalkable(x: number, y: number): boolean {
  return cityTileWalkable("town", x, y);
}
export const TOWN_ISO_DATA = {
  mapW: MAP_W, mapH: MAP_H,
  buildings: BUILDINGS, signs: SIGNS, exits: CITIES.town.exits, terrain: TERRAIN,
  props: TOWN_SOLID_PROPS,
  npcs: NPCS.map((n) => ({ id: n.id, start: n.start, patrol: n.patrol ?? [] })),
};
// Per-city iso data for Quinn's all-cities walkthrough
// (scripts/test-iso-cities.mjs): same shared grid the classic
// renderer walks, exported so tests audit the real maps.
export const CITY_ISO_DATA = Object.fromEntries(
  (Object.keys(CITIES) as CityId[]).map((id) => {
    const c = CITIES[id];
    return [id, {
      mapW: MAP_W, mapH: MAP_H, buildings: c.buildings, signs: c.signs,
      exits: c.exits, terrain: c.terrain,
      props: id === "town" ? TOWN_SOLID_PROPS : [],
      npcs: c.npcs.map((n) => ({ id: n.id, name: n.name, start: n.start, patrol: n.patrol ?? [] })),
    }];
  }),
) as Record<CityId, typeof TOWN_ISO_DATA & { npcs: { id: string; name: string; start: [number, number]; patrol: [number, number][] }[] }>;

// One tile-to-tile step in flight. fx/fy = tile stepped from;
// tx/ty on the entity = tile stepped to. bucket = last painted
// sub-frame (discrete mode paints STEP_BUCKETS sub-frames per step).
interface Step {
  fx: number; fy: number; startAt: number; dur: number; bucket: number;
  // Classic walk distance (px) when the step began; the walk
  // frame derives from baseDist + travelled fraction of a tile.
  baseDist: number;
}

interface NpcState {
  def: NpcDef; tx: number; ty: number; px: number; py: number;
  facing: Facing; patrolIdx: number; waitUntil: number; moving: boolean; frame: number;
  step: Step | null; tag: HTMLCanvasElement | null;
  // Iso animation: 8-way screen facing (grid steps map through
  // the projection, so grid-east patrols face down-right) and
  // accumulated screen distance travelled (drives the 8-frame
  // walk cycle). lastPx/lastPy = last painted position, so
  // distance accumulates from actual interpolated movement.
  dir8: Dir8; walkDist: number; lastPx: number; lastPy: number;
}

interface Dialogue {
  speaker: string;
  appearance?: Appearance;
  lines: string[];
  choices?: { label: string; action: () => void }[];
}

const DIRS: Record<Facing, [number, number]> = {
  up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0],
};

// Grid step direction -> 8-way screen facing through the iso
// projection (grid east = screen down-right, grid south =
// down-left, grid north = up-right, grid west = up-left).
function dir8FromGridStep(dx: number, dy: number, fallback: Dir8): Dir8 {
  return dir8FromScreenVector(isoGridVelToScreen(dx, dy), fallback);
}

function buildingAt(x: number, y: number): Building | undefined {
  return curBuildings().find((b) => x >= b.x && x < b.x + b.w && y >= b.y && y < b.y + b.h);
}
function doorAt(x: number, y: number): Building | undefined {
  return curBuildings().find((b) => b.doorX === x && b.doorY === y);
}

export interface OverworldProps {
  city: CityId;
  harborMedal: boolean;
  stillfistMedal?: boolean;
  stillfistWins?: Record<string, number>;
  emberMedal?: boolean;
  emberWins?: Record<string, number>;
  questFlags?: Record<string, number>;
  arcaneOwned?: number;
  glassFeathersOwned?: number;
  onTravel: (city: CityId) => void;
  onFerryDeparture?: () => void;
  onReturnFerry?: () => void;
  onAshenmereDeparture?: () => void;
  onReturnFromAshenmere?: () => void;
  onAcceptQuest?: (quest: QuestId) => Promise<string>;
  onClaimQuest?: (quest: QuestId, choice?: QuestChoice) => Promise<string>;
  onTouchStanceStone?: (stone: number) => Promise<string>;
  onLightBrazier?: (brazier: number) => Promise<string>;
  onRepairGlider?: () => Promise<string>;
  onDeliverParcel?: (recipient: "Wicket" | "Bell" | "Fenn") => Promise<string>;
  onDailyParcel?: () => Promise<string>;
  onClaimFennGift?: () => Promise<string>;
  onBuyEmberPellet?: () => Promise<string>;
  onAshRoost?: () => void;
  playerName: string;
  character: string;
  medal: boolean;
  activeTitle?: string;
  memberWins: number;
  // Story stage: <6 means no deck yet (bedroom/Mother/Master Aldric opening);
  // duels, gifts, and deck screens wait for the starter pick.
  storyStage: number;
  giftClaimed: boolean;
  // When Milo's win reward (pack + 5 tokens) pays again; rematches are
  // always playable, only the reward waits out the 24 hours.
  miloRewardUntil: number;
  // Roaming island battlers: per-opponent reward-ready timestamps,
  // lifetime wins (Island Circuit distinct progress), duel starter.
  islandRewardUntil?: Partial<Record<IslandOpponentId, number>>;
  islandWins?: Record<string, number>;
  // Per-opponent losses (W-L records in battler/Milo dialogue).
  opponentLosses?: Record<string, number>;
  miloWins?: number;
  onDuelIslandNpc?: (opponent: IslandOpponentId) => void;
  stats: { wins: number; cards: number; unique: number; packs: number; unopenedPacks: number; unopenedStillfistPacks?: number; unopenedEmberloftPacks?: number; tokens: number };
  spawn: { x: number; y: number; facing: Facing };
  onEnter: (dest: BuildingDest) => void;
  onNavigate: (dest: MenuDest) => void;
  onDuelMilo: () => void;
  onClaimGift: () => void;
  onSavePosition: (x: number, y: number, facing: Facing) => void;
  // Isometric view: every city renders iso when selected;
  // interiors/battles stay classic regardless.
  townView?: TownView;
  onTownViewChange?: (view: TownView) => void;
}

interface Engine {
  paint: () => number;
  tryStartPlayer: (now: number) => void;
  ensureLoop: () => void;
  scheduleNpc: () => void;
  startIdleTimers: () => void;
  tick: (now: number) => void;
}

const EMPTY_TILES: ReadonlySet<string> = new Set();

// Themed blocked-tile props per city for the iso painter (the
// classic renderer paints these in drawHarborProps /
// drawStillfistProps / drawAshenmereProps). Tiles are already
// blocked in terrain; this is paint only.
function isoCityProps(p: OverworldProps): IsoScene["cityProps"] {
  if (p.city === "harbor") {
    return [
      { kind: "boat", x: 9, y: 17, flip: 1 }, { kind: "boat", x: 18, y: 18, flip: -1 },
      { kind: "boat", x: 4, y: 18, flip: 1 },
      { kind: "buoy", x: 7, y: 19 }, { kind: "buoy", x: 21, y: 17 },
      { kind: "buoy", x: 26, y: 19 },
    ];
  }
  if (p.city === "stillfist") {
    return [
      { kind: "meditationHut", x: 2, y: 14 }, { kind: "meditationHut", x: 4, y: 14 },
      ...([[23, 14], [26, 14], [23, 15], [26, 15], [24, 14], [25, 15]] as [number, number][])
        .map(([x, y]) => ({ kind: "yardPost" as const, x, y })),
      { kind: "bellPost", x: 11, y: 6 }, { kind: "bellPost", x: 17, y: 6 },
      ...Object.entries(STANCE_STONES).map(([k, n]) => {
        const [x, y] = k.split(",").map(Number) as [number, number];
        return { kind: "stanceStone" as const, x, y, n };
      }),
    ];
  }
  if (p.city === "emberloft") {
    const [rx, ry] = ASH_ROOST.split(",").map(Number) as [number, number];
    return [
      { kind: "kiln", x: 2, y: 14 }, { kind: "kiln", x: 4, y: 14 },
      ...([[23, 14], [26, 14], [23, 15], [26, 15], [24, 14], [25, 15]] as [number, number][])
        .map(([x, y]) => ({ kind: "perchRail" as const, x, y })),
      ...Object.entries(BRAZIERS).map(([k, n]) => {
        const [x, y] = k.split(",").map(Number) as [number, number];
        return { kind: "brazier" as const, x, y, n, lit: !!p.questFlags?.[`brazier${n}`] };
      }),
      { kind: "ashRoost", x: rx, y: ry, lit: !!p.emberMedal },
      { kind: "windsock", x: 17, y: 6 },
    ];
  }
  return [];
}

// Arrival-spawn hardening (Lena/Quinn): a saved, overridden, or
// view-toggle position must never strand the player hidden or
// trapped. Door tiles settle on the door front (stepping off a
// door tile in Classic would not re-trigger entry, and the
// outward step from an exit tile is the blocked map border);
// exit/near-exit tiles settle on the open district entry (old
// harbor entry was (2,7), behind the old cottage); blocked or
// NPC-occupied tiles settle on the nearest safe tile, falling
// back to the plaza/dock. Exported for Quinn's classic audit.
export function sanitizeSpawn(
  city: CityId, spawn: { x: number; y: number; facing: Facing },
): { x: number; y: number; facing: Facing } {
  const C = CITIES[city];
  const door = C.buildings.find((b) => b.doorX === spawn.x && b.doorY === spawn.y);
  if (door) return doorFront(city, door.dest);
  const nearExit = C.exits.some((e) =>
    Math.abs(spawn.x - e.x) <= 1 && Math.abs(spawn.y - e.y) <= 1);
  if (nearExit) {
    const row = spawn.y <= 7 ? 7 : 8;
    return city === "harbor"
      ? { x: DISTRICT_ENTRY_X.harbor as number, y: row, facing: "right" }
      : { x: DISTRICT_ENTRY_X.town as number, y: row, facing: "left" };
  }
  const npcTiles = new Set(C.npcs.map((n) => key(n.start[0], n.start[1])));
  const safe = (x: number, y: number) =>
    cityTileWalkable(city, x, y) && !npcTiles.has(key(x, y))
    && !C.buildings.some((b) => b.doorX === x && b.doorY === y)
    && !C.exits.some((e) => e.x === x && e.y === y);
  if (safe(spawn.x, spawn.y)) return spawn;
  // Nearest safe tile by BFS over the whole grid (through
  // blocked tiles too — a layout change may have buried the
  // saved tile inside a building).
  const seen = new Set([key(spawn.x, spawn.y)]);
  const queue: [number, number][] = [[spawn.x, spawn.y]];
  while (queue.length) {
    const [cx, cy] = queue.shift() as [number, number];
    for (const [dx, dy] of [[0, -1], [0, 1], [-1, 0], [1, 0]] as const) {
      const nx = cx + dx, ny = cy + dy, nk = key(nx, ny);
      if (nx < 1 || ny < 1 || nx >= MAP_W - 1 || ny >= MAP_H - 1 || seen.has(nk)) continue;
      if (safe(nx, ny)) return { x: nx, y: ny, facing: spawn.facing };
      seen.add(nk);
      queue.push([nx, ny]);
    }
  }
  return city === "stillfist" || city === "emberloft"
    ? { x: 14, y: 17, facing: "up" }
    : { x: 14, y: 10, facing: "down" };
}

export function Overworld(props: OverworldProps) {
  activeCity = CITIES[props.city];
  // Two stacked canvases: low-res static background + crisp
  // display-resolution overlay (sprites, name tags, signs).
  const bgCanvasRef = useRef<HTMLCanvasElement>(null);
  const fgCanvasRef = useRef<HTMLCanvasElement>(null);
  const [dialogue, setDialogue] = useState<Dialogue | null>(null);
  const [lineIdx, setLineIdx] = useState(0);
  const [typedDone, setTypedDone] = useState(false);
  const typedCountRef = useRef(0);
  const typeSpanRef = useRef<HTMLSpanElement>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [prompt, setPrompt] = useState("");
  const promptRef = useRef("");
  const fpsRef = useRef<HTMLSpanElement>(null);
  const fadeRef = useRef<HTMLDivElement>(null);
  // Render quality (see perf.ts): discrete tile stepping in
  // Auto/Lite, smooth in Full; background resolution follows tier,
  // characters/name tags/signs always render crisp on the overlay.
  const qualityRef = useRef<AutoQuality | null>(null);
  if (!qualityRef.current) qualityRef.current = new AutoQuality(getQualityPref());
  const smooth = isSmooth(qualityRef.current.pref);
  // Classic-only for now (Jan 1, 2027): the isometric toggle is
  // turned off. Iso renderer/free-movement code below stays
  // dormant — nothing can select it, whatever townView says.
  const isoActive = false;
  void props.townView;
  const isoActiveRef = useRef(isoActive);
  isoActiveRef.current = isoActive;
  const [tier, setTier] = useState(qualityRef.current.tier);
  const tierRef = useRef(tier);
  tierRef.current = tier;
  const meterRef = useRef<PaintMeter | null>(null);
  if (!meterRef.current) meterRef.current = new PaintMeter();
  // Scheduler handles: rAF runs only while a step animates; NPC and
  // idle work are one-shot timeouts. Idle town = zero frames.
  const sched = useRef({
    raf: 0, npcTimer: 0, idleTimer: 0, saveTimer: 0, shimmerTimer: 0,
    idleAnimTimer: 0,
    lastTickAt: 0, frozenAt: 0,
  });
  const engineRef = useRef<Engine | null>(null);
  const propsRef = useRef(props);
  propsRef.current = props;
  currentProps = props;
  const dialogueRef = useRef(dialogue);
  dialogueRef.current = dialogue;
  // Synchronous mirror: set inside open/closeDialogue so the step
  // engine sees the freeze within the same tick, before React
  // commits the state update.
  const dialogueSyncRef = useRef(false);
  const menuRef = useRef(menuOpen);
  menuRef.current = menuOpen;

  const world = useRef<{
    px: number; py: number; tx: number; ty: number; facing: Facing;
    moving: boolean; frame: number; step: Step | null;
    walkDist: number; // classic distance travelled, drives walk frame
    held: Facing[]; queuedDir: Facing | null; pathQueue: [number, number][];
    // Isometric free movement (iso town only): float center
    // position/velocity, tap-to-move waypoints (tile centers),
    // and the smoothed camera. px/py/tx/ty mirror it for render,
    // depth, prompts, and the persisted nearest tile. Classic
    // view never touches these.
    free: IsoFreeState; waypoints: Vec[];
    cam: { camX: number; camY: number } | null;
    pendingIncrystalct: [number, number] | null;
    npcs: NpcState[]; lastSaved: string; saveAt: number; entered: boolean;
    exitArmed: boolean; exitIntent: boolean;
    transition: (DoorTransitionSpec & { building: Building }) | null;
  } | null>(null);
  if (!world.current) {
    const arrival = pendingArrival;
    pendingArrival = null;
    const spawn = arrival && arrival.city === props.city && Date.now() - arrival.at < 15000
      ? { x: arrival.x, y: arrival.y, facing: arrival.facing }
      : sanitizeSpawn(props.city, props.spawn);
    // Returning through a door we entered earlier: start at the
    // threshold under black, walk south out to the front.
    let exitTransition: (DoorTransitionSpec & { building: Building }) | null = null;
    if (pendingDoorExit && pendingDoorExit.city === props.city) {
      const b = CITIES[props.city].buildings.find((bb) => bb.dest === pendingDoorExit?.dest);
      const front = b ? doorFront(props.city, b.dest) : null;
      if (b && front && spawn.x === front.x && spawn.y === front.y) {
        exitTransition = {
          kind: "exit", dest: b.dest, building: b,
          startAt: performance.now(), durMs: DOOR_EXIT_MS,
          from: doorThreshold(b.doorX, b.doorY),
          via: doorFrontPoint(front.x, front.y),
          to: { x: front.x + 0.5, y: front.y + 0.85 },
          fadeOnly: false,
        };
      }
      pendingDoorExit = null;
    }
    world.current = {
      px: exitTransition ? exitTransition.from.x - 0.5 : spawn.x,
      py: exitTransition ? exitTransition.from.y - 0.5 : spawn.y,
      tx: spawn.x, ty: spawn.y,
      facing: exitTransition ? "down" : spawn.facing,
      moving: false, frame: 0, step: null, walkDist: 0,
      held: [], queuedDir: null, pathQueue: [], pendingIncrystalct: null,
      free: exitTransition
        ? { ...isoFreeSpawn(spawn.x, spawn.y, "down"),
            cx: exitTransition.from.x, cy: exitTransition.from.y }
        : isoFreeSpawn(spawn.x, spawn.y, spawn.facing),
      waypoints: [], cam: null,
      npcs: CITIES[props.city].npcs.map((def) => ({
        def, tx: def.start[0], ty: def.start[1], px: def.start[0], py: def.start[1],
        facing: def.facing, patrolIdx: 0, waitUntil: performance.now() + 600 + Math.random() * 900,
        moving: false, frame: 0, step: null, tag: null,
        dir8: dir8FromGridStep(DIRS[def.facing][0], DIRS[def.facing][1], "down"),
        walkDist: 0, lastPx: def.start[0], lastPy: def.start[1],
      })),
      lastSaved: `${spawn.x},${spawn.y},${spawn.facing}`, saveAt: 0,
      entered: Boolean(exitTransition), transition: exitTransition,
      exitArmed: exitArmDistance(spawn.x + 0.5, spawn.y + 0.5, CITIES[props.city].exits) > 2.5,
      exitIntent: false,
    };
  }

  function isWalkable(x: number, y: number, npcs: NpcState[]): boolean {
    if (x < 1 || y < 1 || x >= MAP_W - 1 || y >= MAP_H - 1) return false;
    const k = key(x, y);
    const T = curTerrain();
    if (T.trees.has(k) || T.water.has(k) || T.fences.has(k) || T.props.has(k)) return false;
    if (curSigns()[k]) return false;
    const b = buildingAt(x, y);
    if (b && !(b.doorX === x && b.doorY === y)) return false;
    if (npcs.some((n) => n.tx === x && n.ty === y)) return false;
    return true;
  }

  // ---- isometric free movement helpers (iso view, any city) ----
  const townBlocked = (x: number, y: number) => !cityTileWalkable(propsRef.current.city, x, y);
  const npcCircles = () => {
    const w = world.current;
    return w ? w.npcs.map((n) => ({ cx: n.px + 0.5, cy: n.py + 0.5 })) : [];
  };
  // Mirror float free state into the tile/render fields everything
  // else reads (px/py float for depth, tx/ty = nearest tile).
  const syncFree = () => {
    const w = world.current;
    if (!w) return;
    w.px = w.free.cx - 0.5;
    w.py = w.free.cy - 0.5;
    const t = isoNearestTile(w.free.cx, w.free.cy);
    w.tx = t.x; w.ty = t.y;
    w.facing = w.free.facing;
    // Classic frame field stays 0..2-shaped; the iso pose carries
    // the real 8-frame cycle / idle marker.
    w.frame = Math.max(0, w.free.frame);
    w.moving = isoFreeSpeedScreen(w.free) > 2 || w.waypoints.length > 0;
  };
  const stopFree = (clearPath = true) => {
    const w = world.current;
    if (!w) return;
    w.free.vx = 0; w.free.vy = 0; w.free.frame = -1;
    if (clearPath) { w.waypoints = []; w.pendingIncrystalct = null; }
    syncFree();
  };

  // ---- dialogue helpers ----
  const openDialogue = (d: Dialogue) => { dialogueSyncRef.current = true; setDialogue(d); setLineIdx(0); setTypedDone(false); typedCountRef.current = 0; };
  const closeDialogue = () => { dialogueSyncRef.current = false; setDialogue(null); setLineIdx(0); setTypedDone(false); typedCountRef.current = 0; };

  // ---- NPC dialogue: EDIT HERE -------------------------------------
  // One case per NPC id (see NPCS / HARBOR_NPCS above). Each case
  // returns { speaker, appearance, lines[], choices? }: lines page
  // one at a time, choices appear after the last line. Keep the
  // shape: a greeting/progress line first (medal- and story-aware
  // where it makes sense), then substantive advice — matchups,
  // economy, deckbuilding, battle rules, locations. Shared facts
  // live in the constants right below so a price/odds change is a
  // one-line edit; per-NPC coin rewards are written inline.
  // Journey shape every NPC should agree on: Grove + Oreholm Tide Clubs
  // are both on this island (walk east/west between districts);
  // Captain June's ferry at the Oreholm pier needs BOTH medals.
  const GOLD_ODDS = "0.001%"; // gold/rainbow chase in a pack's last slot
  const PACK_PRICE = 60; // Duel Tokens per booster pack, both shops
  const questAction = async (
    run: () => Promise<string> | undefined, speaker: string, appearance?: Appearance,
  ) => {
    closeDialogue();
    try {
      const message = await run();
      if (message) openDialogue({ speaker, appearance, lines: [message] });
    } catch (e) {
      openDialogue({ speaker, appearance, lines: [e instanceof Error ? e.message : String(e)] });
    }
  };
  const npcDialogue = (npc: NpcState): Dialogue => {
    const p = propsRef.current;
    const name = p.playerName || "Ally";
    const bothMedals = p.medal && p.harborMedal;
    // Which medal(s) the ferry still needs, phrased for dialogue.
    const missingMedals = bothMedals ? ""
      : !p.medal && !p.harborMedal
        ? "both island medals — the Grove Medal from Master Skyler in Kingsport, and the Tide Medal from Master Coralie here in Oreholm Harbour"
        : !p.medal
          ? "the Grove Medal — Master Skyler guards it at the Kingsport Grove Club in Kingsport, west on foot"
          : "the Tide Medal — Master Coralie guards it at the Oreholm Tide Club, just north of this pier";
    // Roaming island battlers: one shared dialogue shape, per-NPC
    // type lesson. Reward = pack + tokens, once per opponent / 24h.
    const ISLAND_BATTLERS: Record<string, {
      opponent: IslandOpponentId; tokens: number; intro: string; lesson: string;
    }> = {
      sasha: { opponent: "islandSasha", tokens: 10,
        intro: `Sasha, pond-side Ember duelist. Fern's Wild club walling you out? That's what I'm here for — beat my Ember deck, take a booster pack + 10 Duel Tokens, and learn the matchup on the way.`,
        lesson: "Ember hits Wild for double — Weakness is printed on every card. And when Grove Sprite's Petal Ward shields Fern's Bench, don't splash the Bench: Captain Rowan's Orders Grove Sprite itself to the Active Spot and Knock it Out there. The Curtain only protects Benched creature." },
      tess: { opponent: "islandTess", tokens: 12,
        intro: `Tess, Storm lane. I duel anyone passing the Album Hall — pack + 12 Duel Tokens if you win, once a day.`,
        lesson: "Storm is the Oreholm Tide Club answer: Elder Alligator and Ascended Gazer are weak to it, so one good hit lands for double. Forest Strider's Random Spark can also poke a Benched creature — small damage, right target, big Prize swing." },
      hollis: { opponent: "islandHollis", tokens: 10,
        intro: `Hollis. Birds, Slumbering Hill Bear, and no type loyalty — Mundane attacks run on any Reagent. Pack + 10 Duel Tokens says you can't outlast the flock.`,
        lesson: "Retreat math wins street duels: retreating costs Reagent off your Active, so Recall Rune and Dockside Lifeboard save a damaged attacker for free. And a 1-Prize creature trading into a 2-Prize Alpha is a good trade even when yours falls." },
      sable: { opponent: "islandSable", tokens: 15,
        intro: `Sable. Grave deck, beachfront office. Pack + 15 Duel Tokens — the best street pay on the island, because Hell Hound doesn't do charity.`,
        lesson: "Grave hits Arcane for double — remember that when a Arcane club ever walls you. Wild is my deck's fear: Reef Shark Pup, Dread Dock Crab, and Hell Hound are all weak to it. Every deck has a printed Weakness; read it before you build." },
      opal: { opponent: "islandOpal", tokens: 12,
        intro: `Opal, Arcane duelist by the lighthouse lane. Pack + 12 Duel Tokens if your deck can think as fast as mine draws.`,
        lesson: "Arcane hits War for double, and Strider-Shrouded Imp's Shroud Guard stops Alpha creature cold — attack it with a regular creature or don't attack it at all. Pixie Handmaiden's Refinement turns a dead card into two fresh ones; draw Abilities are quiet power." },
      kade: { opponent: "islandKade", tokens: 15,
        intro: `Kade. War deck, beachfront dojo, no roof required. Pack + 15 Duel Tokens — earn them standing up.`,
        lesson: "War hits Grave and Mundane for double — Reef's Deep Shark and Hell Hound hate seeing me. Pit Grapple-Master even drags a Benched creature forward when it evolves: gust effects like Captain Rowan's Orders pick your target instead of accepting theirs." },
    };
    const battler = ISLAND_BATTLERS[npc.def.id];
    if (battler) {
      if (p.storyStage < 6) {
        return { speaker: npc.def.name, appearance: npc.def.appearance, lines: [
          `No deck yet, ${name}? Master Aldric's Hall in Kingsport first — starter deck, then street duels. I'll be here.`,
          battler.lesson,
        ] };
      }
      const wins = p.islandWins?.[battler.opponent] ?? 0;
      const losses = p.opponentLosses?.[battler.opponent] ?? 0;
      const recordLine = wins + losses > 0
        ? `Our record so far: you ${wins}W–${losses}L against me.`
        : "";
      const remainMs = (p.islandRewardUntil?.[battler.opponent] ?? 0) - Date.now();
      const questState = p.questFlags?.questIslandCircuit ?? 0;
      const distinct = ["islandSasha", "islandTess", "islandHollis", "islandSable", "islandOpal", "islandKade"]
        .filter((o) => (p.islandWins?.[o] ?? 0) > 0).length;
      const questLine = questState === 1
        ? wins > 0
          ? `Island Circuit: you've beaten me already — ${distinct} of 3 distinct battlers down. Milo by the Packwright keeps the list; the other five of us are spread across town and harbor.`
          : `Island Circuit: beat me and that's one of your 3 distinct battlers (${distinct} of 3 so far). Milo by the Packwright pays out in Duelist cards.`
        : questState === 0
          ? "Milo by the Packwright runs the Island Circuit — beat any 3 of us six roaming battlers and choose a Duelist card: Captain Rowan's Orders, Quartermaster Blythe, Tamsin, Bard of the Blue Boar, or Summoning Crystal."
          : "";
      if (remainMs > 0) {
        const mins = Math.ceil(remainMs / 60000);
        const wait = mins < 60 ? `${mins} minute${mins === 1 ? "" : "s"}`
          : `${Math.floor(mins / 60)}h${mins % 60 ? ` ${mins % 60}m` : ""}`;
        return {
          speaker: npc.def.name, appearance: npc.def.appearance,
          lines: [`Rematch? Always, ${name}. The pack + ${battler.tokens} tokens reward pays again in about ${wait} — once per opponent per 24 hours, same as the clubs. The win still counts.`,
                  ...(recordLine ? [recordLine] : []),
                  battler.lesson,
                  ...(questLine ? [questLine] : [])],
          choices: [
            { label: `Rematch ${npc.def.name}!`, action: () => { closeDialogue(); savePos(true); propsRef.current.onDuelIslandNpc?.(battler.opponent); } },
            { label: "Not now", action: closeDialogue },
          ],
        };
      }
      return {
        speaker: npc.def.name, appearance: npc.def.appearance,
        lines: [wins > 0 ? `Back for more, ${name}? Pack + ${battler.tokens} Duel Tokens on the line again — reward's refreshed.` : battler.intro,
                ...(recordLine ? [recordLine] : []),
                battler.lesson,
                ...(questLine ? [questLine] : [])],
        choices: [
          { label: `Duel ${npc.def.name}!`, action: () => { closeDialogue(); savePos(true); propsRef.current.onDuelIslandNpc?.(battler.opponent); } },
          { label: "Not now", action: closeDialogue },
        ],
      };
    }
    switch (npc.def.id) {
      case "professor":
        if (p.storyStage < 6) {
          return {
            speaker: "Master Aldric", appearance: npc.def.appearance,
            lines: [`Ah, ${name}! Your mother said you'd be along. Come into my hall — I'll teach you how to duel, coin toss and Prize cards included, and then you'll pick your first deck.`,
                    "The shape of your journey: two clubs on this island — Grove here in town, Tide over in Oreholm Harbour, a walk east. Earn both medals and Captain June's ferry sails you off the island."],
            choices: [
              { label: "To the hall!", action: () => { closeDialogue(); enterBuilding("lab"); } },
              { label: "One moment", action: closeDialogue },
            ],
          };
        }
        return {
          speaker: "Master Aldric", appearance: npc.def.appearance,
          lines: bothMedals
            ? [`${name}! Both island medals — Grove and Tide. Captain June's ferry at the Oreholm pier is yours to board whenever you're ready.`,
               "Before you sail: a 60-card deck lives or dies on its evolution lines. Every Stage 2 wants its Basic and Stage 1 in the deck in real numbers, and enough Basic Reagent to attack every turn — but not so much that Reagent is all you draw.",
               "And do visit the Album Hall. A medalist's deck deserves the Portrait Studio treatment."]
            : p.medal
              ? [`${name}! The Grove Medal suits you. One to go: the Oreholm Tide Club in Oreholm Harbour — walk the main street east, no ferry needed, it's the same island. Marina and Reef first, then Master Coralie.`,
                 "Study the printed Weakness before you build: Coralie's Elder Alligator line folds to Storm, Marina's White Witch of the Oreholm Strait to Forge. Weakness doubles damage — the right attacker ends duels a turn early.",
                 "Captain Rowan's Orders is still your friend: drag their half-built evolution up front and Knock it Out before it grows."]
              : p.harborMedal
                ? [`${name}! The Tide Medal already — Oreholm Harbour must be talking. One to go: Master Skyler, upstairs in the Kingsport Grove Club just north of here.`,
                   "Skyler's club is Wild, and Wild is weak to Ember: a Ember attacker hits for double. Watch for Scarlet Sky Wyrm Alpha's Skyliner — free retreat for every Basic on Skyler's side — so Captain Rowan's Orders the creature they least want Active.",
                   "Remember the first-turn rules cut both ways: the first player can't attack or play a Patron on turn one, and nobody evolves on their own first turn."]
                : p.memberWins > 0
                  ? [`Fern tells me you duel well, ${name}. Master Skyler guards the Grove Medal upstairs in the Kingsport Grove Club — and Oreholm Harbour's Oreholm Tide Club, a walk east, holds the other island medal. You need both before Captain June's ferry sails.`,
                     "Wild is weak to Ember, so bring Ember if you have it. Watch for Scarlet Sky Wyrm Alpha's Skyliner — free retreat for every Basic on Skyler's side. Captain Rowan's Orders is your friend.",
                     "Deck check before a Master: exactly 60 cards, complete evolution lines, and a Bench plan — one attacker with no backup is one Knock Out from losing."]
                  : [`Ah, ${name}! Welcome to Kingsport. Two clubs share this island: the Kingsport Grove Club, the big green building north of here, and the Oreholm Tide Club in Oreholm Harbour, east along the main street.`,
                     "Duel Fern first — wins earn a booster pack + Duel Tokens into your Packs, once per duelist per 24 hours. Milo by the Packwright duels too. My hall (west) has the rules if you need them.",
                     "Earn both medals — Skyler's Grove and Coralie's Tide — and Captain June's ferry at the Oreholm pier takes you off the island."],
          choices: [
            { label: "Visit the hall", action: () => { closeDialogue(); enterBuilding("lab"); } },
            { label: "Just chatting", action: closeDialogue },
          ],
        };
      case "milo": {
        if (p.storyStage < 6) {
          return {
            speaker: "Milo", appearance: npc.def.appearance,
            lines: [`Yo, ${name}! No deck yet, huh? Master Aldric's Hall, west side — he teaches you the game and hands you your first 60. Then come duel me for a pack!`,
                    "Heads-up for later: I run Wild, and Wild is weak to Ember. If your starter is the Greater Dragon one, I'm in trouble and I know it."],
          };
        }
        const remain = p.miloRewardUntil - Date.now();
        const miloRecord = (p.miloWins ?? 0) + (p.opponentLosses?.milo ?? 0) > 0
          ? `Our record: you ${p.miloWins ?? 0}W–${p.opponentLosses?.milo ?? 0}L against me. Bragging rights are forever.`
          : "";
        const miloTip = bothMedals
          ? "Both medals, huh? Ferry's waiting at the Oreholm pier. One last Milo tip: Prize math wins games — a regular creature is 1 Prize, an Alpha is 2, an Ascended Alpha is 3. Don't hand over a 3-Prize Knock Out to take a 1-Prize one."
          : p.medal
            ? "Grove Medal! Oreholm Tide Club's east in Oreholm Harbour — Marina, Reef, then Coralie. Their Tide lines fear Storm and Forge, printed right on the cards. Check Weakness before you build."
            : "I run a Wild deck — Sapflow moves Reagent around, so don't count on one big hit slowing me down. Ember hits my Wild for double, though. Weakness is no joke.";
        // Island Circuit quest: Milo keeps the list of the six
        // roaming battlers; beat 3 distinct, choose one Duelist.
        const circuitState = p.questFlags?.questIslandCircuit ?? 0;
        const circuitDistinct = ["islandSasha", "islandTess", "islandHollis", "islandSable", "islandOpal", "islandKade"]
          .filter((o) => (p.islandWins?.[o] ?? 0) > 0).length;
        const circuitLine = circuitState === 2
          ? "Island Circuit: done and paid. The six of them still duel daily, though — packs don't open themselves."
          : circuitState === 1 && circuitDistinct >= 3
            ? `Island Circuit: ${circuitDistinct} distinct battlers beaten — that's the three! Pick your Duelist, champ: Captain Rowan's Orders drags a Benched creature Active (hello, Grove Sprite), Quartermaster Blythe searches a creature + Item, Tamsin, Bard of the Blue Boar redraws both hands by Prize count, Summoning Crystal finds any creature for 2 discards.`
            : circuitState === 1
              ? `Island Circuit: ${circuitDistinct} of 3 distinct roaming battlers beaten. Sasha (Ember, pond path), Tess (Storm, plaza east), Hollis (Mundane, plaza west) here in town; Sable (Grave), Opal (Arcane), Kade (War) over in Oreholm Harbour. Wins you already had count.`
              : "New on the island: six roaming battlers duel on the street — Sasha, Tess, and Hollis here in town; Sable, Opal, and Kade in Oreholm Harbour. Pack + 10-15 tokens each, once a day. Beat any 3 distinct ones for my Island Circuit quest and choose a Duelist: Captain Rowan's Orders, Quartermaster Blythe, Tamsin, Bard of the Blue Boar, or Summoning Crystal.";
        const circuitChoices: { label: string; action: () => void }[] =
          circuitState === 0
            ? [{ label: "Accept: Island Circuit", action: () => { void questAction(() => propsRef.current.onAcceptQuest?.("islandCircuit"), "Milo", npc.def.appearance); } }]
            : circuitState === 1 && circuitDistinct >= 3
              ? ([
                  ["Claim Captain Rowan's Orders", "aelder-0208"],
                  ["Claim Quartermaster Blythe", "aelder-0209"],
                  ["Claim Tamsin, Bard of the Blue Boar", "aelder-0207"],
                  ["Claim Summoning Crystal", "aelder-0212"],
                ] as [string, QuestChoice][]).map(([label, choice]) => ({
                  label,
                  action: () => { void questAction(() => propsRef.current.onClaimQuest?.("islandCircuit", choice), "Milo", npc.def.appearance); },
                }))
              : [];
        if (remain > 0) {
          const mins = Math.ceil(remain / 60000);
          const wait = mins < 60 ? `${mins} minute${mins === 1 ? "" : "s"}`
            : `${Math.floor(mins / 60)}h${mins % 60 ? ` ${mins % 60}m` : ""}`;
          return {
            speaker: "Milo", appearance: npc.def.appearance,
            lines: [`Still seeing stars from our last duel, ${name} — but a rematch? Always. Just know the pack + 5 tokens reward pays again in about ${wait} (once per opponent per 24 hours; the rematch still counts as a win).`,
                    ...(miloRecord ? [miloRecord] : []),
                    miloTip,
                    "Retreat tip while you wait: retreating costs Reagent off the Active, so a damaged attacker with a big Retreat Cost is a sitting duck. Recall Rune cards and free-retreat Abilities are gold.",
                    circuitLine],
            choices: [
              { label: "Rematch Milo!", action: () => { closeDialogue(); savePos(true); propsRef.current.onDuelMilo(); } },
              ...circuitChoices,
              { label: "Not now", action: closeDialogue },
            ],
          };
        }
        return {
          speaker: "Milo", appearance: npc.def.appearance,
          lines: [`Yo, ${name}! I'm Milo, town duelist. Beat me and a booster pack + 5 Duel Tokens land in your Packs — same deal as the clubs, no medal on the line, reward once per 24 hours.`,
                  ...(miloRecord ? [miloRecord] : []),
                  miloTip,
                  `Tokens buy packs at the shop — ${PACK_PRICE} each — and spare copies beyond 4 sell from your Collection. Duel, sell spares, rip packs, repeat. That's the island economy.`,
                  circuitLine],
          choices: [
            { label: "Duel Milo!", action: () => { closeDialogue(); savePos(true); propsRef.current.onDuelMilo(); } },
            ...circuitChoices,
            { label: "Not now", action: closeDialogue },
          ],
        };
      }
      case "bea":
        if (p.storyStage < 6) {
          return {
            speaker: "Granny Bea", appearance: npc.def.appearance,
            lines: [`Oh, a new duelist! ${name}, is it? Off to Master Aldric first, dear — once you've picked your starter deck, come back and Granny has a welcome pack for you.`,
                    "Two clubs on this island, you know — Grove here, Tide in Oreholm Harbour to the east. Both medals, then the ferry. Your mother must be so proud."],
          };
        }
        if (!p.giftClaimed) {
          return {
            speaker: "Granny Bea", appearance: npc.def.appearance,
            lines: [`Oh, a new duelist! ${name}, is it? I used to run the Packwright, dear.`,
                    "Here — a welcome pack from my stash, straight into your Packs. Open it when you're ready. The last slot hides an Ultra Rare… and the gold ones? " + GOLD_ODDS + ", dear. Extremely rare. A girl can dream."],
            choices: [
              { label: "Accept the pack", action: () => { closeDialogue(); savePos(true); propsRef.current.onClaimGift(); } },
              { label: "Maybe later", action: closeDialogue },
            ],
          };
        }
        return {
          speaker: "Granny Bea", appearance: npc.def.appearance,
          lines: [bothMedals
                    ? `Both medals, ${name}! Captain June's ferry at the Oreholm pier is waiting. The pond flowers bloom best right after a good pull — and right before a big journey.`
                    : `How's that pack treating you, ${name}? The pond flowers bloom best right after a good pull.`,
                  `Shopkeeper's wisdom, free: spare copies beyond 4 sell from your Collection — Common 1, Uncommon 2, Rare 6, Ultra Rare 30, Gilded Chase 150 tokens — and packs cost ${PACK_PRICE}. Never sell your fourth copy; a deck may want all four.`,
                  "And try the Portrait Studio in the Album Hall, dear. Your own art on your own cards. My old shop never sold anything that pretty."],
        };
      case "pip":
        return {
          speaker: "Pip", appearance: npc.def.appearance,
          lines: [p.storyStage < 6
                    ? "I run the main street every day! Cardio AND card-io! You're new — Master Aldric's Hall, west, red roof. Deck first, then duels!"
                    : bothMedals
                      ? "I run the main street every day! Cardio AND card-io! Both medals?! Race you to the Oreholm pier — ferry's that way, east then south!"
                      : "I run the main street every day! Cardio AND card-io! East end of this street walks straight to Oreholm Harbour, by the way. Two clubs, one island!",
                  "Tip from a pro: Abilities first, attack last — attacking ends your turn. The red ★ buttons above your hand are the good stuff.",
                  "Turn-one rules, memorized at full sprint: first player can't attack or play a Patron, and NOBODY evolves on their own first turn. Plan your setup turn, don't waste it!"],
        };
      case "finn":
        return {
          speaker: "Finn", appearance: npc.def.appearance,
          lines: ["Shh. The gold ones bite at dawn. Etched gold, rainbow water…",
                  `…Fine, Bea says they only come from booster packs. Last slot, ${GOLD_ODDS} — extremely rare. One in a hundred thousand packs, give or take. A fisher can dream, but a fisher should also budget.`,
                  p.medal && !p.harborMedal
                    ? "Grove Medal, eh? Oreholm Harbour's east. Their Tide creature — check the printed Weakness: Storm for the Elder Alligator line, Forge for White Witch. Fish where the fish are weak."
                    : "Real tip, free of charge: attach Reagent every turn, even to your Bench. The turn your Active falls is the wrong turn to start charging its replacement."],
        };
      case "cora":
        return {
          speaker: "Cora", appearance: npc.def.appearance,
          lines: [`${name}, right? Cora. I collect deck codes — the Deck Atelier in the Album Hall can copy yours as text and import a friend's.`,
                  "Deckbuilding rule I swear by: exactly 60 cards, complete evolution lines (Basic, Stage 1, Stage 2 — no orphans), and enough copies of your key cards that you actually draw them. One-ofs are wishes, not plans.",
                  bothMedals
                    ? "Both medals! Before the ferry, put your own art on your medal deck in the Portrait Studio. Sail in style."
                    : "And the Portrait Studio next door? Your own art on every card. There's a Album Hall in Oreholm Harbour too, same gears, sea view. My binder has never looked better."],
        };
      case "captain-town": {
        // Town June is the harbor guide now — the ferry itself (and
        // its both-medals gate) is at the Oreholm pier.
        return {
          speaker: "Captain June", appearance: npc.def.appearance,
          lines: [bothMedals
                    ? `Ahoy, ${name}! Both island medals — Grove AND Tide. My ferry at the Oreholm pier is ready when you are: east along the main street to the Oreholm Harbour, then south to the pier.`
                    : `Ahoy, ${name}! Captain June. My ferry sails from the Oreholm pier — east along the main street, same island, just walk. No ticket for the Oreholm Harbour; the clubs there are open to you.`,
                  bothMedals
                    ? "Warhaven Sanctuary across the water — Arcane and War, two masters, one Open Palm Medal. Come find me at the pier when you are ready to sail."
                    : `The ferry off the island is the one with rules: it needs ${missingMedals}. Earn ${!p.medal && !p.harborMedal ? "both" : "that one"}, then come see me at the pier and we'll talk tides.`,
                  "Harbor directions, free: Oreholm Tide Club north, Packwright and Album Hall on the boardwalk, lighthouse east, my pier south. Mind the gulls; they judge everyone's deck."],
        };
      }
      case "captain": {
        // Harbor June is the ferry gate: both medals or no sail.
        if (!bothMedals) {
          return {
            speaker: "Captain June", appearance: npc.def.appearance,
            lines: [`Ahoy, ${name}! Captain June, ferry to the mainland. This pier is where the island journey ends — and the next one begins.`,
                    `But we don't sail yet: boarding needs ${missingMedals}.`,
                    "The island's yours to walk meanwhile — west along the boardwalk is Kingsport, Oreholm Tide Club's just north of here. Win your medal" + (!p.medal && !p.harborMedal ? "s" : "") + ", then come back and we'll cast off."],
            choices: [
              { label: "Back to the clubs", action: closeDialogue },
            ],
          };
        }
        return {
          speaker: "Captain June", appearance: npc.def.appearance,
          lines: [`Tide AND Grove Medal holder on my pier! ${name}, the whole island's talking about your duels with Skyler and Coralie.`,
                  "The ferry's fueled, the tide's right, and Warhaven Sanctuary waits across the water — a Zen monastery town, Arcane and War, two masters guarding one Open Palm Medal. Ready to sail?"],
          choices: [
            { label: "Sail to Stillfist!", action: () => { closeDialogue(); savePos(true); propsRef.current.onFerryDeparture?.(); } },
            { label: "Not yet", action: closeDialogue },
          ],
        };
      }
      case "salty":
        return {
          speaker: "Old Salty", appearance: npc.def.appearance,
          lines: [p.storyStage < 6
                    ? "No deck? Master Aldric's Hall in Kingsport, west along the boardwalk. I dueled in the Oreholm Tide Club before your starter was a Basic, kiddo — but even I started with a deck."
                    : p.harborMedal
                      ? "Tide Medal! Coralie doesn't hand those out for pretty sleeves. " + (p.medal ? "And the Grove too — ferry's yours, kiddo. Sail proud." : "Kingsport Grove Club's west in Kingsport. Skyler's Wild fears Ember; take the hint.")
                      : "I dueled in the Oreholm Tide Club before your starter was a Basic, kiddo. Marina, then Reef, then Master Coralie — in that order, or Coralie won't see you.",
                  "Tip: Tide decks love a full Bench. Captain Rowan's Orders their engine, not their attacker — drag up the half-built evolution and sink it before it grows.",
                  "And read the printed Weakness, always: Elder Alligator's line folds to Storm, White Witch to Forge, Deep Shark to Wild. Half this harbor has a type it fears."],
        };
      case "pearl":
        return {
          speaker: "Pearl", appearance: npc.def.appearance,
          lines: [`${name}, right? I keep the lighthouse. ${p.harborMedal ? "Tide Medal holder — the light saw your duel with Coralie. " : ""}Coralie's Elder Alligator hits for 200 — and 200 MORE if your Active already has damage on it. A scratched Active is a sunk Active: heal it, retreat it, or sacrifice something cheap.`,
                  "Set up two attackers, not one — evolution lines take turns to grow, and nobody evolves on their first turn. Bench the Basic early, evolve on schedule.",
                  "Win rewards here pay once per opponent per 24 hours, same as town: Marina 20, Reef 25, Coralie 60 tokens, plus a pack each. The lighthouse view's free; climb up sometime."],
        };
      case "cove":
        return {
          speaker: "Cove", appearance: npc.def.appearance,
          lines: [p.storyStage < 6
                    ? "I run the boardwalk every day! Cardio AND card-io, harbor edition! No deck yet? Master Aldric's in Kingsport — west, keep running!"
                    : bothMedals
                      ? "I run the boardwalk every day! Cardio AND card-io, harbor edition! Both medals — the pier's south, Captain June's waiting, GO GO GO!"
                      : "I run the boardwalk every day! Cardio AND card-io, harbor edition! West end walks to Kingsport; lighthouse is southeast on the beachfront. Two clubs, one island, zero excuses!",
                  `Economy at sprint speed: packs ${PACK_PRICE} tokens at either shop, spare copies beyond 4 sell from your Collection, duel rewards refresh every 24 hours. Duel, sell, rip, repeat!`,
                  "The pier planks creak in B-flat. The gulls judge everyone's deck. Mine's all Tide, obviously — and yes, I put my own art on it in the Portrait Studio."],
        };
      case "bram":
        return {
          speaker: "Fisher Bram", appearance: npc.def.appearance,
          lines: ["Shh. The gold ones bite at high tide. Etched gold, rainbow sea…",
                  `…Fine, they only come from booster packs. Last slot, ${GOLD_ODDS} — extremely rare. Finn at the town pond dreams the same dream. We have a support group.`,
                  p.harborMedal && !p.medal
                    ? "Tide Medal, eh? Grove's west in Kingsport. Wild club — Ember hits it for double. Then Captain June's ferry is yours."
                    : `Sensible money tip: sell spare copies beyond 4 in your Collection, buy packs at ${PACK_PRICE} tokens — same price at the harbour Packwright and the town Packwright. The sea air here is free, though.`],
        };
      case "abbess": {
        const q = p.questFlags?.questMain ?? 0;
        const serene = (p.stillfistWins?.stillfistSerene ?? 0) > 0;
        const kaito = (p.stillfistWins?.stillfistKaito ?? 0) > 0;
        if (q === 2) return { speaker: "Abbess Lian", appearance: npc.def.appearance, lines: [
          `Open Palm Medalist ${name}. Mind and muscle, one gesture. The sanctuary is proud of you.`,
          "Rest by the pond when you like. The next shore will call in its own time."] };
        if (q === 1 && serene && kaito) return {
          speaker: "Abbess Lian", appearance: npc.def.appearance,
          lines: ["Both palms open. Serene's mind and Kaito's muscle — you answered each in kind, and the Open Palm Medal is yours.",
                  "One gift remains, duelist. Choose the palm that closes around your deck: Pixie Courtier, or Ser of Courage."],
          choices: [
            { label: "Pixie Courtier", action: () => { void questAction(() => propsRef.current.onClaimQuest?.("main", "aelder-0013"), "Abbess Lian", npc.def.appearance); } },
            { label: "Ser of Courage", action: () => { void questAction(() => propsRef.current.onClaimQuest?.("main", "aelder-0002"), "Abbess Lian", npc.def.appearance); } },
            { label: "Decide later", action: closeDialogue },
          ] };
        if (q === 1) return { speaker: "Abbess Lian", appearance: npc.def.appearance, lines: [
          `"Two Palms, One Medal" — ${serene ? "Serene has fallen; Kaito remains." : kaito ? "Kaito has fallen; Serene remains." : "neither master has fallen yet."}`,
          "Wren and Pell guard Serene's path; Bram and Aya guard Kaito's. Beat both duelists on a path, then its master. The medal needs both masters."] };
        return {
          speaker: "Abbess Lian", appearance: npc.def.appearance,
          lines: [`Welcome to Warhaven Sanctuary, ${name}. I am Abbess Lian. Here we study two disciplines: the Arcane mind and the War body.`,
                  "Our club has two masters — Serene and Kaito — and the Open Palm Medal is given only to a duelist who defeats BOTH. Take the quest, and when both palms open, choose a gift: Pixie Courtier or Ser of Courage."],
          choices: [
            { label: "Accept: Two Palms, One Medal", action: () => { void questAction(() => propsRef.current.onAcceptQuest?.("main"), "Abbess Lian", npc.def.appearance); } },
            { label: "Just visiting", action: closeDialogue },
          ] };
      }
      case "tetsu": {
        const q = p.questFlags?.questTetsu ?? 0;
        const prog = p.questFlags?.questTetsuProgress ?? 0;
        if (q === 2) return { speaker: "Old Monk Tetsu", appearance: npc.def.appearance, lines: ["Three wins, no retreat. The stance held. Sit with me sometime — the pond does the talking."] };
        if (q === 1 && prog >= 3) return {
          speaker: "Old Monk Tetsu", appearance: npc.def.appearance,
          lines: ["Three duels won without a single retreat. That is the whole lesson: stand where you stand.", "Take these — Sash of Second Wind, twice over. A creature wearing one survives a Knock Out at 10 HP, once."],
          choices: [
            { label: "Claim Sash of Second Wind ×2", action: () => { void questAction(() => propsRef.current.onClaimQuest?.("tetsu"), "Old Monk Tetsu", npc.def.appearance); } },
            { label: "Later", action: closeDialogue },
          ] };
        if (q === 1) return { speaker: "Old Monk Tetsu", appearance: npc.def.appearance, lines: [
          `No-retreat wins: ${prog} of 3. Win duels anywhere without retreating — switching by card effect is fine, retreating is not.`,
          "Tip: a high-HP Active and a Sash of Second Wind forgive a lot of standing still."] };
        return {
          speaker: "Old Monk Tetsu", appearance: npc.def.appearance,
          lines: ["Old Tetsu. I teach one thing: do not step back. Win 3 duels without retreating — any opponent, anywhere — and I will give you two Sash of Second Wind Gears.",
                  "A Sash of Second Wind lets its creature survive a Knock Out blow at 10 HP, once. Standing still, rewarded."],
          choices: [
            { label: "Accept Tetsu's lesson", action: () => { void questAction(() => propsRef.current.onAcceptQuest?.("tetsu"), "Old Monk Tetsu", npc.def.appearance); } },
            { label: "Not today", action: closeDialogue },
          ] };
      }
      case "noa": {
        const q = p.questFlags?.questNoa ?? 0;
        const owned = p.arcaneOwned ?? 0;
        if (q === 2) return { speaker: "Scribe Noa", appearance: npc.def.appearance, lines: ["Your Arcane shelf in the Lyceum Hall binder is a thing of beauty. The archive thanks you."] };
        if (q === 1 && owned >= 10) return {
          speaker: "Scribe Noa", appearance: npc.def.appearance,
          lines: [`${owned} different Arcane printings! The archive is complete — for now.`, "Your reward: two Meditation Bells and 50 Duel Tokens. A bell heals 30 and clears Special Conditions."],
          choices: [
            { label: "Claim reward", action: () => { void questAction(() => propsRef.current.onClaimQuest?.("noa"), "Scribe Noa", npc.def.appearance); } },
            { label: "Later", action: closeDialogue },
          ] };
        if (q === 1) return { speaker: "Scribe Noa", appearance: npc.def.appearance, lines: [
          `Arcane printings owned: ${owned} of 10 different ones. Warhaven Packs at Mind & Muscle are Arcane and War only — the fastest shelf-filler in town.`,
          "Duplicates do not count; the archive wants variety."] };
        return {
          speaker: "Scribe Noa", appearance: npc.def.appearance,
          lines: ["Scribe Noa, Lyceum Hall archive. I am cataloguing every Arcane printing a duelist can own — own 10 different Arcane cards and I will reward you: Bell of the Abbey of Mercy ×2 and 50 Duel Tokens.",
                  "Warhaven Packs help; so do the club duelists' reward packs."],
          choices: [
            { label: "Accept Noa's catalogue", action: () => { void questAction(() => propsRef.current.onAcceptQuest?.("noa"), "Scribe Noa", npc.def.appearance); } },
            { label: "Later", action: closeDialogue },
          ] };
      }
      case "suki":
        return { speaker: "Gardener Suki", appearance: npc.def.appearance, lines: [
          "Mind the raked gravel, love — every line is a breath. The pond reflects whatever you bring to it.",
          "Deck advice from the garden: Abbey of Mercy Garden Grounds makes Arcane and War retreat for 1 less. Roots and footwork, both."] };
      case "tam":
        return { speaker: "Bell-ringer Tam", appearance: npc.def.appearance, lines: [
          "I ring the tower bell at dawn, noon, and whenever someone pulls an Ultra Rare. So, mostly dawn and noon.",
          `Gold chases are ${GOLD_ODDS} in the last slot — if you pull one, I will ring this bell until the pond ripples. The stance stones? Four corners, old order. I say nothing more.`] };
      case "oro":
        return { speaker: "Merchant Oro", appearance: npc.def.appearance, lines: [
          `Mind & Muscle, best prices on the mainland — Warhaven Packs ${PACK_PRICE} tokens, Arcane and War printings only, plus the new Duelists: Bell of the Abbey of Mercy, Sash of Second Wind, Guildmaster's Lesson, Abbey of Mercy Garden.`,
          "Tokens buy packs and only packs, same as the island. Sell spare copies beyond 4 in your Collection. Oro guarantees it."] };
      case "captain-stillfist":
        return {
          speaker: "Captain June", appearance: npc.def.appearance,
          lines: [`${name}! Stillfist suits you. The return ferry to Oreholm Harbour is free whenever you want it — medals, packs, and all.`,
                  p.stillfistMedal
                    ? "Open Palm Medalist on my dock. And see that column of hot air past the ridge? Ashenmere Heights, cliff town, Ember and flying types. My updraft lift carries medal holders up — say the word."
                    : "Two masters up in that tower, remember. Both of them. Then the Open Palm Medal — and then, if the rumors of a cliff town past the ridge are true, my lift goes higher."],
          choices: [
            ...(p.stillfistMedal ? [{ label: "Ride the lift to Ashenmere Heights!", action: () => { closeDialogue(); savePos(true); propsRef.current.onAshenmereDeparture?.(); } }] : []),
            { label: "Sail back to Oreholm Harbour", action: () => { closeDialogue(); savePos(true); propsRef.current.onReturnFerry?.(); } },
            { label: "Stay a while", action: closeDialogue },
          ] };
      case "oldtam": {
        const q = p.questFlags?.questGlassFeathers ?? 0;
        const owned = p.glassFeathersOwned ?? 0;
        if (q === 2) return {
          speaker: "Old Tam", appearance: npc.def.appearance,
          lines: ["Three glass feathers on my shelf, catching the kiln light. Finest work of my life, and I owe it to your birds.",
                  "Ember Pellets, 10 tokens apiece — heal 40 and clear Special Conditions. For you, always in stock."],
          choices: [
            { label: "Buy Cinder Pellet (10 tokens)", action: () => { void questAction(() => propsRef.current.onBuyEmberPellet?.(), "Old Tam", npc.def.appearance); } },
            { label: "Just admiring", action: closeDialogue },
          ] };
        if (q === 1 && owned >= 3) return {
          speaker: "Old Tam", appearance: npc.def.appearance,
          lines: ["Starling Hawk, Eagle of Courage, Flame Falcon — a real feather from each, just like I asked. Hold them to the light… yes. Yes! I can copy these.",
                  "Take two Ember Pellets and a glass feather keepsake. And from now on, my shop sells Ember Pellets to you for 10 tokens."],
          choices: [
            { label: "Claim Cinder Pellet ×2", action: () => { void questAction(() => propsRef.current.onClaimQuest?.("glassFeathers"), "Old Tam", npc.def.appearance); } },
            { label: "Later", action: closeDialogue },
          ] };
        if (q === 1) return { speaker: "Old Tam", appearance: npc.def.appearance, lines: [
          `Feathers copied so far: ${owned} of 3. I need to see a Starling Hawk, a Eagle of Courage, and a Flame Falcon in your collection — any printing.`,
          "Ashenmere Packs at Kiln & Feather are Ember and flying printings only. The birds you need all fly out of those."] };
        return {
          speaker: "Old Tam", appearance: npc.def.appearance,
          lines: ["Old Tam, glassblower. Forty years I've blown glass feathers, and never once copied a real one true. Help an old man: own a Starling Hawk, a Eagle of Courage, and a Flame Falcon — any printing — and let me study their feathers.",
                  "Reward: Cinder Pellet ×2, a glass feather keepsake, and my shop will sell you Ember Pellets after."],
          choices: [
            { label: "Accept: Glass Feathers", action: () => { void questAction(() => propsRef.current.onAcceptQuest?.("glassFeathers"), "Old Tam", npc.def.appearance); } },
            { label: "Later", action: closeDialogue },
          ] };
      }
      case "wicket": {
        const flags = p.questFlags ?? {};
        const braziers = [1, 2, 3].filter((n) => flags[`brazier${n}`]).length;
        const parcel = (flags.questPostHaste ?? 0) === 1 && !flags.parcelWicket;
        const choices: { label: string; action: () => void }[] = [];
        if (parcel) choices.push({ label: "Deliver Quill's parcel", action: () => { void questAction(() => propsRef.current.onDeliverParcel?.("Wicket"), "Wicket", npc.def.appearance); } });
        if (!flags.gliderRepaired) choices.push({ label: "Ask about the glider", action: () => { void questAction(() => propsRef.current.onRepairGlider?.(), "Wicket", npc.def.appearance); } });
        choices.push({ label: "Just passing", action: closeDialogue });
        return {
          speaker: "Wicket", appearance: npc.def.appearance,
          lines: [flags.gliderRepaired
                    ? "Glider's flying true again. Mind the Starling Hawk on the east rails — bent three this month, tally's on the post."
                    : braziers >= 3
                      ? "Braziers lit, column rising. Your glider still needs my hands, though — spar's cracked clean through."
                      : `Perch-rail carpenter, glider repairer, tally-keeper of bent rails. Your glider? Cracked spar. I'll fix it when the column's strong — relight the three terrace braziers (${braziers}/3 lit) and prove the club still flies: beat Pippa and Dario first.`,
                  "Ember decks burn their own Reagent for the big hits — Inferno X, Crimson Blast. Forge-Tender's Stoke and Reagent Pouch keep the fire fed."],
          choices };
      }
      case "sisterbell": {
        const flags = p.questFlags ?? {};
        const braziers = [1, 2, 3].filter((n) => flags[`brazier${n}`]).length;
        const parcel = (flags.questPostHaste ?? 0) === 1 && !flags.parcelBell;
        const choices: { label: string; action: () => void }[] = [];
        if (parcel) choices.push({ label: "Deliver Quill's parcel", action: () => { void questAction(() => propsRef.current.onDeliverParcel?.("Bell"), "Sister Bell", npc.def.appearance); } });
        if ((flags.questEmberMain ?? 0) === 0) choices.push({ label: "Accept: The Cold Column", action: () => { void questAction(() => propsRef.current.onAcceptQuest?.("emberMain"), "Sister Bell", npc.def.appearance); } });
        if ((flags.questEmberMain ?? 0) === 1 && p.emberMedal && braziers >= 3 && flags.gliderRepaired) choices.push({ label: "Claim: 60 tokens + Ashenmere Pack", action: () => { void questAction(() => propsRef.current.onClaimQuest?.("emberMain"), "Sister Bell", npc.def.appearance); } });
        choices.push({ label: "Amen", action: closeDialogue });
        return {
          speaker: "Sister Bell", appearance: npc.def.appearance,
          lines: [p.emberMedal
                    ? "Updraft Medalist. It was warm when Aurelia pinned it, yes? The mountain's blessing. Not the brazier I keep them beside. The mountain."
                    : `I tend the braziers and warm the medals. The mountain blesses them. (${braziers}/3 terrace braziers lit — west by the kilns, east by the roosts, and the top one here by the club.)`,
                  "The Cold Column, child: beat Pippa and Dario, relight my three braziers, let Wicket mend your glider. Then Juno. Then Aurelia. In that order, like a liturgy."],
          choices };
      }
      case "fenn": {
        const flags = p.questFlags ?? {};
        const parcel = (flags.questPostHaste ?? 0) === 1 && !flags.parcelFenn;
        const choices: { label: string; action: () => void }[] = [];
        if (parcel) choices.push({ label: "Deliver Quill's parcel", action: () => { void questAction(() => propsRef.current.onDeliverParcel?.("Fenn"), "Fenn", npc.def.appearance); } });
        if (!flags.fennGift) choices.push({ label: "Accept the Harpy Feather Talisman", action: () => { void questAction(() => propsRef.current.onClaimFennGift?.(), "Fenn", npc.def.appearance); } });
        choices.push({ label: "Race you later", action: closeDialogue });
        return {
          speaker: "Fenn", appearance: npc.def.appearance,
          lines: [flags.fennGift
                    ? "I raced the updraft to the top terrace today. The updraft won. Again. My kite sends its regards."
                    : "Race you to the top terrace! …You win, you always win. Here — a Harpy Feather Talisman I found by the roosts. +20 HP and retreat for 1 less. Loser's gift, winner's gear.",
                  "Thermals of the Ash Roost Grounds makes Ember and Mundane retreat for 1 less, too. Stack them and everything flies for free!"],
          choices };
      }
      case "quill": {
        const q = p.questFlags?.questPostHaste ?? 0;
        const flags = p.questFlags ?? {};
        const delivered = ["Wicket", "Bell", "Fenn"].filter((r) => flags[`parcel${r}`]).length;
        if (q === 2) {
          const nextAt = flags.dailyParcelUntil ?? 0;
          const ready = Date.now() >= nextAt;
          return {
            speaker: "Postmaster Quill", appearance: npc.def.appearance,
            lines: [ready
                      ? "My Hearth Imp rearranged the mail again — one parcel, needs running up the terraces. 10 tokens, same as always?"
                      : "Post's sorted for today. Come back tomorrow — there is always one more parcel."],
            choices: ready ? [
              { label: "Run the parcel (10 tokens)", action: () => { void questAction(() => propsRef.current.onDailyParcel?.(), "Postmaster Quill", npc.def.appearance); } },
              { label: "Not today", action: closeDialogue },
            ] : [{ label: "Tomorrow, then", action: closeDialogue }] };
        }
        if (q === 1 && delivered >= 3) return {
          speaker: "Postmaster Quill", appearance: npc.def.appearance,
          lines: ["Three parcels, three rooftops, before the wind shifted. The Kingsport Starling are jealous and the Hearth Imp is pretending it helped.",
                  "Your pay: Forge-Tender's Stoke — pull 2 Basic Reagent back from your discard. And there's a daily one-parcel errand here whenever you want 10 tokens."],
          choices: [
            { label: "Claim Forge-Tender's Stoke", action: () => { void questAction(() => propsRef.current.onClaimQuest?.("postHaste"), "Postmaster Quill", npc.def.appearance); } },
            { label: "Later", action: closeDialogue },
          ] };
        if (q === 1) return { speaker: "Postmaster Quill", appearance: npc.def.appearance, lines: [
          `Parcels delivered: ${delivered} of 3 — Wicket on the east lane, Sister Bell by the club, Fenn on the top terrace. The wind shifts in minutes; if it does, we start the run over. No shame in it.`,
          "Talk to each of them and hand the parcel over. Go, go!"] };
        return {
          speaker: "Postmaster Quill", appearance: npc.def.appearance,
          lines: ["Postmaster Quill, Kingsport Starling post. My Hearth Imp keeps rearranging the mail with its fan, and three parcels need rooftop delivery before the wind shifts: Wicket, Sister Bell, and Fenn.",
                  "Ten minutes, no battles, just legs and terraces. Pay is Forge-Tender's Stoke, plus a daily coin errand after."],
          choices: [
            { label: "Accept: Post Haste", action: () => { void questAction(() => propsRef.current.onAcceptQuest?.("postHaste"), "Postmaster Quill", npc.def.appearance); } },
            { label: "Later", action: closeDialogue },
          ] };
      }
      case "captain-ember":
        return {
          speaker: "Captain June", appearance: npc.def.appearance,
          lines: [`${name}! Ashenmere Heights suits you — mind the thermal, it has opinions. The lift down to Warhaven is free whenever you want it.`,
                  p.emberMedal ? "Updraft Medalist on my platform. Grove, Tide, Open Palm, Updraft — four medals. The sky's the limit, licrystallly." : "Pippa, Dario, Juno, then Aurelia at the top of the column. Braziers lit and glider mended before Juno races you, remember."],
          choices: [
            { label: "Ride the lift to Warhaven", action: () => { closeDialogue(); savePos(true); propsRef.current.onReturnFromAshenmere?.(); } },
            { label: "Stay a while", action: closeDialogue },
          ] };
      default:
        return { speaker: npc.def.name, appearance: npc.def.appearance, lines: ["Nice day for a duel! Two clubs on this island, you know — Grove west, Tide east."] };
    }
  };

  const savePos = (force = false) => {
    const w = world.current;
    if (!w) return;
    if (isoActiveRef.current) syncFree(); // persist nearest tile
    // Never persist a door/exit tile as spawn (free movement can
    // stop with its center just inside one; a Classic toggle can
    // settle on one): save the tile in front of the door / just
    // inside the exit instead.
    {
      const door = doorAt(w.tx, w.ty);
      const exit = exitAt(w.tx, w.ty);
      if (door) {
        const front = doorFront(propsRef.current.city, door.dest);
        w.tx = front.x; w.ty = front.y;
      } else if (exit) {
        // Well inside the exit edge (entry tile, never adjacent).
        w.tx = exit.x > MAP_W / 2
          ? DISTRICT_ENTRY_X.town as number
          : DISTRICT_ENTRY_X.harbor as number;
        w.ty = exit.y;
      }
    }
    const sig = `${w.tx},${w.ty},${w.facing}`;
    const now = performance.now();
    if (!force && (sig === w.lastSaved || now - w.saveAt < 900)) return;
    w.lastSaved = sig;
    w.saveAt = now;
    propsRef.current.onSavePosition(w.tx, w.ty, w.facing);
  };

  // Door entry choreography (door-transition.ts): align to the
  // door front, walk through the threshold under a fade, then
  // swap screens. Dialogue teleports from across town fade in
  // place. Input freezes for the ~0.7s sequence; the interior
  // swap happens only once the fade is fully black.
  const enterBuilding = (dest: BuildingDest) => {
    const w = world.current;
    if (!w || w.entered || w.transition) return;
    const city = propsRef.current.city;
    const front = doorFront(city, dest);
    propsRef.current.onSavePosition(front.x, front.y, front.facing);
    pendingDoorExit = { city, dest };
    const b = curBuildings().find((bb) => bb.dest === dest);
    if (!b) { w.entered = true; propsRef.current.onEnter(dest); return; }
    if (isoActiveRef.current) syncFree();
    const from = isoActiveRef.current
      ? { x: w.free.cx, y: w.free.cy }
      : { x: w.px + 0.5, y: w.py + 0.5 };
    const frontPt = doorFrontPoint(front.x, front.y);
    const near = Math.hypot(from.x - frontPt.x, from.y - frontPt.y) <= 2.2;
    w.entered = true;
    w.held = []; w.queuedDir = null; w.pathQueue = [];
    w.waypoints = []; w.pendingIncrystalct = null;
    w.moving = false; w.step = null;
    if (isoActiveRef.current) stopFree();
    w.transition = {
      kind: "enter", dest, building: b,
      startAt: performance.now(),
      durMs: near ? DOOR_ENTER_MS : DOOR_FADE_MS,
      from,
      // Already north of the front (stepped onto the door tile):
      // walk straight to the threshold, never back south first.
      via: near && from.y > frontPt.y - 0.1 ? frontPt : null,
      to: doorThreshold(b.doorX, b.doorY),
      fadeOnly: !near,
    };
    engineRef.current?.paint();
    engineRef.current?.ensureLoop();
  };

  // Walk between districts: stepping on an exit tile (or pressing A
  // facing one) crosses the island on foot. onTravel is unchanged —
  // it just switches district; pendingArrival makes the far side
  // spawn at its matching edge. No medal gate: both clubs are on
  // this island. (The ferry at the pier is the medal gate.)
  const travelOnFoot = (exit: DistrictExit) => {
    const w = world.current;
    if (!w || w.entered) return;
    w.entered = true; // freeze input + suppress the unmount position save
    const entry = districtEntry(exit);
    pendingArrival = { city: exit.to, ...entry, at: Date.now() };
    // Persist "just inside this edge" for this district, so a reload
    // or a later return lands by the path, not on the exit tile.
    const inside = propsRef.current.city === "town"
      ? { x: DISTRICT_ENTRY_X.town as number, y: exit.y, facing: "right" as Facing }
      : { x: DISTRICT_ENTRY_X.harbor as number, y: exit.y, facing: "left" as Facing };
    propsRef.current.onSavePosition(inside.x, inside.y, inside.facing);
    propsRef.current.onTravel(exit.to);
    // If the travel somehow doesn't remount us (rejected upstream),
    // unfreeze instead of soft-locking on the exit tile.
    window.setTimeout(() => {
      if (world.current === w && w.entered && propsRef.current.city !== exit.to) {
        w.entered = false;
        pendingArrival = null;
        engineRef.current?.paint();
        engineRef.current?.scheduleNpc();
      }
    }, 6000);
  };

  const facingTile = (): [number, number] => {
    const w = world.current as NonNullable<typeof world.current>;
    const [dx, dy] = DIRS[w.facing];
    return [w.tx + dx, w.ty + dy];
  };

  // Stance stones / braziers / Ash Roost: one implementation for
  // classic facing-tile incrystalct and iso proximity/tap alike, so
  // quest behavior can never fork between views.
  const specialIncrystalct = (x: number, y: number): boolean => {
    const city = propsRef.current.city;
    const stone = city === "stillfist" ? STANCE_STONES[key(x, y)] : undefined;
    if (stone) {
      void (async () => {
        try {
          const message = await propsRef.current.onTouchStanceStone?.(stone);
          openDialogue({ speaker: "Stance Stone", lines: [message ?? "The stone is cool and patient."] });
        } catch (e) {
          openDialogue({ speaker: "Stance Stone", lines: [e instanceof Error ? e.message : String(e)] });
        }
      })();
      return true;
    }
    const brazier = city === "emberloft" ? BRAZIERS[key(x, y)] : undefined;
    if (brazier) {
      void (async () => {
        try {
          const message = await propsRef.current.onLightBrazier?.(brazier);
          openDialogue({ speaker: "Terrace Brazier", lines: [message ?? "The brazier crackles."] });
        } catch (e) {
          openDialogue({ speaker: "Terrace Brazier", lines: [e instanceof Error ? e.message : String(e)] });
        }
      })();
      return true;
    }
    if (city === "emberloft" && key(x, y) === ASH_ROOST) {
      if (!propsRef.current.emberMedal) {
        openDialogue({ speaker: "Ash Roost", lines: ["A soot-dark alcove behind the top brazier. Something vast shifts in the dark, and the updraft is not strong enough to lift you in. Earn the Updraft Medal first."] });
      } else {
        const done = !!propsRef.current.questFlags?.ashRoostDone;
        openDialogue({
          speaker: "Ash Roost",
          lines: [done
            ? "The alcove is quiet now — the best lookout in Ashenmere Heights. But a great shadow still circles the column at dawn. Duel the roost again?"
            : "Heat shimmers off the stone. A wild Ash Phoenix roosts in the alcove, wings folded like banked coals — and it is watching you. Challenge the roost?"],
          choices: [
            { label: "Challenge the roost!", action: () => { closeDialogue(); savePos(true); propsRef.current.onAshRoost?.(); } },
            { label: "Back away slowly", action: closeDialogue },
          ],
        });
      }
      return true;
    }
    return false;
  };

  // Iso incrystalction is proximity-based: nearest NPC/sign/door/exit
  // within reach, preferring whatever the player faces on screen.
  type IsoCandidate =
    | { kind: "npc"; npc: NpcState; label: string }
    | { kind: "sign"; sign: { title: string; text: string }; label: string }
    | { kind: "door"; building: Building; label: string }
    | { kind: "exit"; exit: DistrictExit; label: string }
    | { kind: "special"; x: number; y: number; label: string }
    | { kind: "building"; building: Building; label: string };
  const isoCandidate = (): IsoCandidate | null => {
    const w = world.current;
    if (!w) return null;
    const { cx, cy } = w.free;
    const faceVec = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[w.free.facing];
    const scored: { c: IsoCandidate; score: number }[] = [];
    const consider = (c: IsoCandidate, tx: number, ty: number, reach: number, bias: number) => {
      const dx = tx - cx, dy = ty - cy;
      const dist = Math.hypot(dx, dy);
      if (dist > reach) return;
      const sv = isoGridVelToScreen(dx, dy);
      const sl = Math.hypot(sv.x, sv.y) || 1;
      const dot = (sv.x / sl) * (faceVec[0] as number) + (sv.y / sl) * (faceVec[1] as number);
      if (dot < -0.35 && dist > 0.8) return; // behind the player
      scored.push({ c, score: dist - (dot > 0.3 ? 0.25 : 0) + bias });
    };
    for (const npc of w.npcs) {
      consider({ kind: "npc", npc, label: `A: Talk to ${npc.def.name}` },
        npc.px + 0.5, npc.py + 0.5, 1.15, 0);
    }
    for (const [k, sign] of Object.entries(curSigns())) {
      const [x, y] = k.split(",").map(Number) as [number, number];
      consider({ kind: "sign", sign, label: `A: Read the ${sign.title} sign` },
        x + 0.5, y + 0.5, 1.2, 0.05);
    }
    for (const b of curBuildings()) {
      consider({ kind: "door", building: b, label: `${b.name} — walk in, or press A` },
        b.doorX + 0.5, b.doorY + 0.5, 1.15, 0.1);
      const rdx = Math.max(b.x - cx, 0, cx - (b.x + b.w));
      const rdy = Math.max(b.y - cy, 0, cy - (b.y + b.h));
      const rectDist = Math.hypot(rdx, rdy);
      if (rectDist <= 0.62) {
        const doorSide = cx < b.doorX + 0.5 ? "east" : "west";
        consider({ kind: "building", building: b,
          label: `${b.name} — the door is ${doorSide}` },
          Math.max(b.x, Math.min(cx, b.x + b.w)), Math.max(b.y, Math.min(cy, b.y + b.h)),
          0.62, 0.3);
      }
    }
    if (propsRef.current.city === "stillfist") {
      for (const k of Object.keys(STANCE_STONES)) {
        const [x, y] = k.split(",").map(Number) as [number, number];
        consider({ kind: "special", x, y, label: "A: Touch the stance stone" },
          x + 0.5, y + 0.5, 1.2, 0.02);
      }
    }
    if (propsRef.current.city === "emberloft") {
      for (const k of Object.keys(BRAZIERS)) {
        const [x, y] = k.split(",").map(Number) as [number, number];
        consider({ kind: "special", x, y, label: "A: Tend the terrace brazier" },
          x + 0.5, y + 0.5, 1.2, 0.02);
      }
      const [rx, ry] = ASH_ROOST.split(",").map(Number) as [number, number];
      consider({ kind: "special", x: rx, y: ry, label: "A: Peer into the Ash Roost" },
        rx + 0.5, ry + 0.5, 1.2, 0.02);
    }
    if (w.exitArmed || w.exitIntent) {
      for (const exit of activeCity.exits) {
        consider({ kind: "exit", exit, label: `${exit.label} — walk on, or press A` },
          exit.x + 0.5, exit.y + 0.5, 0.9, 0.1);
      }
    }
    scored.sort((a, b) => a.score - b.score);
    return scored[0]?.c ?? null;
  };

  const actIsoCandidate = (c: IsoCandidate) => {
    const w = world.current;
    if (!w) return;
    if (c.kind === "npc") {
      const dx = w.free.cx - (c.npc.px + 0.5), dy = w.free.cy - (c.npc.py + 0.5);
      const sv = isoGridVelToScreen(dx, dy);
      c.npc.facing = isoFacingFromScreen(sv) ?? c.npc.facing;
      c.npc.dir8 = dir8FromScreenVector(sv, c.npc.dir8);
      c.npc.waitUntil = performance.now() + 4000;
      openDialogue(npcDialogue(c.npc));
    } else if (c.kind === "sign") {
      openDialogue({ speaker: c.sign.title, lines: [c.sign.text] });
    } else if (c.kind === "door") {
      enterBuilding(c.building.dest);
    } else if (c.kind === "exit") {
      travelOnFoot(c.exit);
    } else if (c.kind === "special") {
      specialIncrystalct(c.x, c.y);
    } else {
      const b = c.building;
      openDialogue({
        speaker: b.name,
        lines: [`${b.sign} — ${b.hint} The door is ${w.free.cx < b.doorX + 0.5 ? "to the east" : "to the west"}; walk into it to enter.`],
      });
    }
  };

  const incrystalct = () => {
    const w = world.current;
    if (!w || w.transition) return;
    if (isoActiveRef.current) {
      stopFree();
      const c = isoCandidate();
      if (c) actIsoCandidate(c);
      return;
    }
    if (w.moving) return;
    const [fx, fy] = facingTile();
    const npc = w.npcs.find((n) => n.tx === fx && n.ty === fy);
    if (npc) {
      npc.facing = w.facing === "up" ? "down" : w.facing === "down" ? "up" : w.facing === "left" ? "right" : "left";
      npc.waitUntil = performance.now() + 4000;
      openDialogue(npcDialogue(npc));
      return;
    }
    if (specialIncrystalct(fx, fy)) return;
    const sign = curSigns()[key(fx, fy)];
    if (sign) { openDialogue({ speaker: sign.title, lines: [sign.text] }); return; }
    const exit = exitAt(fx, fy);
    if (exit) { travelOnFoot(exit); return; }
    const door = doorAt(fx, fy);
    if (door) { enterBuilding(door.dest); return; }
    const b = buildingAt(fx, fy);
    if (b) {
      openDialogue({
        speaker: b.name,
        lines: [`${b.sign} — ${b.hint} The door is ${b.doorX === fx ? "right here" : b.doorX < fx ? "to the west" : "to the east"}; walk into it to enter.`],
      });
    }
  };

  const advanceDialogue = () => {
    if (!dialogue) return;
    const line = dialogue.lines[lineIdx] ?? "";
    if (!typedDone) {
      typedCountRef.current = line.length;
      if (typeSpanRef.current) typeSpanRef.current.textContent = line;
      setTypedDone(true);
      return;
    }
    if (lineIdx < dialogue.lines.length - 1) { setLineIdx(lineIdx + 1); setTypedDone(false); typedCountRef.current = 0; return; }
    if (!dialogue.choices) closeDialogue();
  };

  // Typewriter writes straight to the DOM node — the old version
  // setState every 14ms, re-rendering the whole town ~70x/sec for
  // the length of every dialogue line.
  useEffect(() => {
    if (!dialogue) return;
    const line = dialogue.lines[lineIdx] ?? "";
    typedCountRef.current = 0;
    if (typeSpanRef.current) typeSpanRef.current.textContent = "";
    if (!line.length) { setTypedDone(true); return; }
    const iv = window.setInterval(() => {
      typedCountRef.current = Math.min(line.length, typedCountRef.current + 3);
      if (typeSpanRef.current) {
        typeSpanRef.current.textContent = line.slice(0, typedCountRef.current);
      }
      if (typedCountRef.current >= line.length) {
        window.clearInterval(iv);
        setTypedDone(true);
      }
    }, 16);
    return () => window.clearInterval(iv);
  }, [dialogue, lineIdx]);

  // ---- input: keyboard ----
  useEffect(() => {
    const dirFor = (k: string): Facing | null => {
      switch (k.toLowerCase()) {
        case "arrowup": case "w": return "up";
        case "arrowdown": case "s": return "down";
        case "arrowleft": case "a": return "left";
        case "arrowright": case "d": return "right";
        default: return null;
      }
    };
    const down = (e: KeyboardEvent) => {
      const w = world.current;
      if (!w) return;
      const k = e.key;
      if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", " "].includes(k)) e.preventDefault();
      if (menuRef.current) {
        if (k === "Escape" || k.toLowerCase() === "x") setMenuOpen(false);
        return;
      }
      if (dialogueRef.current) {
        if (k === "Enter" || k === " " || k.toLowerCase() === "z") advanceRef.current();
        else if (k === "Escape" || k.toLowerCase() === "x") closeDialogue();
        return;
      }
      if (w.transition) return; // door walk in progress
      const dir = dirFor(k);
      if (dir) {
        w.pathQueue = [];
        w.waypoints = [];
        w.pendingIncrystalct = null;
        w.exitIntent = false;
        // Classic: a quick tap turns and steps one tile; holding
        // walks on, step starts in the handler. Iso: `dir` is a
        // screen direction; held combos (▲+▶) move diagonally and
        // the free-movement loop accelerates from rest.
        if (!e.repeat) {
          if (!isoActiveRef.current) { w.facing = dir; w.queuedDir = dir; }
        }
        if (!w.held.includes(dir)) w.held.push(dir);
        engineRef.current?.tryStartPlayer(performance.now());
        return;
      }
      if (k === "Enter" || k === " " || k.toLowerCase() === "z") incrystalctRef.current();
      else if (k === "Escape" || k.toLowerCase() === "x" || k.toLowerCase() === "m") setMenuOpen(true);
    };
    const up = (e: KeyboardEvent) => {
      const w = world.current;
      if (!w) return;
      const dir = dirFor(e.key);
      if (dir) {
        w.held = w.held.filter((d) => d !== dir);
        // Iso: keep the loop alive to decelerate to a stop.
        if (isoActiveRef.current) engineRef.current?.tryStartPlayer(performance.now());
      }
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    return () => { window.removeEventListener("keydown", down); window.removeEventListener("keyup", up); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const advanceRef = useRef(advanceDialogue);
  advanceRef.current = advanceDialogue;
  const incrystalctRef = useRef(incrystalct);
  incrystalctRef.current = incrystalct;

  // ---- tap-to-move (BFS) ----
  const tapTile = (legendaryDeed: number, gy: number, exact?: Vec) => {
    const w = world.current;
    if (!w || w.transition || dialogueRef.current || menuRef.current) return;
    if (isoActiveRef.current) syncFree();
    const npc = w.npcs.find((n) => n.tx === legendaryDeed && n.ty === gy);
    const door = doorAt(legendaryDeed, gy);
    const sign = curSigns()[key(legendaryDeed, gy)] ?? (propsRef.current.city === "stillfist" && STANCE_STONES[key(legendaryDeed, gy)] ? { title: "Stance Stone", text: "" } : undefined)
      ?? (propsRef.current.city === "emberloft" && (BRAZIERS[key(legendaryDeed, gy)] || key(legendaryDeed, gy) === ASH_ROOST) ? { title: "Brazier", text: "" } : undefined);
    const building = buildingAt(legendaryDeed, gy);
    let goal: [number, number] | null = null;
    let incrystalctTarget: [number, number] | null = null;
    if (door) goal = [legendaryDeed, gy];
    else if (npc || sign || building) incrystalctTarget = [legendaryDeed, gy];
    else if (isWalkable(legendaryDeed, gy, w.npcs)) goal = [legendaryDeed, gy];
    else return;
    if (legendaryDeed === w.tx && gy === w.ty && !isoActiveRef.current) return;

    // BFS never routes through exit/door tiles unless explicit
    // goal (findDistrictPath) — pathing west must not teleport.
    const npcTiles = new Set(w.npcs.map((n) => key(n.tx, n.ty)));
    const bfs = (goals: Set<string>): [number, number][] | null =>
      findDistrictPath(propsRef.current.city, [w.tx, w.ty], goals, npcTiles);
    const tappedExit = exitAt(legendaryDeed, gy);
    w.exitIntent = Boolean(tappedExit && goal);

    let path: [number, number][] | null = null;
    if (incrystalctTarget) {
      const [ix, iy] = incrystalctTarget;
      const adjacent = new Set(
        (["up", "down", "left", "right"] as Facing[])
          .map((d) => [ix + DIRS[d][0], iy + DIRS[d][1]] as [number, number])
          .filter(([x, y]) => !exitAt(x, y)
            && (isWalkable(x, y, w.npcs) || (x === w.tx && y === w.ty)))
          .map(([x, y]) => key(x, y)),
      );
      path = bfs(adjacent);
      if (!path) return;
      w.pendingIncrystalct = incrystalctTarget;
    } else if (goal) {
      path = bfs(new Set([key(goal[0], goal[1])]));
      if (!path) return;
      w.pendingIncrystalct = null;
    }
    if (isoActiveRef.current) {
      // Free steering: BFS tile path -> tile-center waypoints,
      // line-of-sight smoothed into diagonals. A tapped exact
      // point (validated collision-free) is the final waypoint.
      const waypoints: Vec[] = (path ?? []).map(([x, y]) => ({ x: x + 0.5, y: y + 0.5 }));
      if (tappedExit && goal) {
        // Explicit exit tap: steer to the outer edge so the
        // deliberate-push trigger fires on arrival.
        const outer = { x: tappedExit.x <= 1 ? 1.32 : 28.68, y: tappedExit.y + 0.5 };
        if (waypoints.length) waypoints[waypoints.length - 1] = outer;
        else waypoints.push(outer);
      } else if (goal && exact && !isoCircleCollides(exact.x, exact.y, 0.3, townBlocked)) {
        if (waypoints.length) waypoints[waypoints.length - 1] = exact;
        else if (Math.hypot(exact.x - w.free.cx, exact.y - w.free.cy) > 0.08) {
          waypoints.push(exact);
        }
      }
      const smoothBlocked = (x: number, y: number) =>
        townBlocked(x, y) || (!w.exitIntent && Boolean(exitAt(x, y)));
      w.waypoints = isoSmoothPath(
        { x: w.free.cx, y: w.free.cy }, waypoints, smoothBlocked, npcCircles(),
      );
      w.pathQueue = [];
      if (w.waypoints.length === 0 && w.pendingIncrystalct) {
        const [ix, iy] = w.pendingIncrystalct;
        w.pendingIncrystalct = null;
        const sv = isoGridVelToScreen(ix + 0.5 - w.free.cx, iy + 0.5 - w.free.cy);
        const f = isoFacingFromScreen(sv);
        if (f) w.free.facing = f;
        w.free.dir8 = dir8FromScreenVector(sv, w.free.dir8);
        stopFree(false);
        paint();
        incrystalctRef.current();
        return;
      }
    } else {
      w.pathQueue = path ?? [];
    }
    // Start moving along the path right away; if already
    // adjacent, tryStartPlayer incrystalcts instead.
    engineRef.current?.tryStartPlayer(performance.now());
  };

  const onCanvasTap = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = fgCanvasRef.current;
    const w = world.current;
    if (!canvas || !w) return;
    const rect = canvas.getBoundingClientRect();
    if (isoActiveRef.current) {
      const sx = ((e.clientX - rect.left) / rect.width) * ISO_VIEW_W;
      const sy = ((e.clientY - rect.top) / rect.height) * ISO_VIEW_H;
      const { camX, camY } = w.cam ?? isoCamera(w.px, w.py, MAP_W, MAP_H);
      // Tapping a building (roof included) walks to its door;
      // tapping an NPC walks to them. Otherwise unproject the tap
      // to its diamond tile. Same tapTile/BFS/incrystalct as classic.
      for (const b of curBuildings()) {
        const bb = isoBuildingScreenBounds(b, camX, camY, isoBuildingHeight(b));
        if (sx >= bb.x0 && sx <= bb.x1 && sy >= bb.y0 && sy <= bb.y1) {
          tapTile(b.doorX, b.doorY);
          return;
        }
      }
      const tile = isoTileAtScreen(sx, sy, camX, camY);
      const pt = isoUnproject(sx + camX, sy + camY);
      tapTile(tile.x, tile.y, { x: pt.tx, y: pt.ty });
      return;
    }
    const camX = clamp(w.px + 0.5 - VIEW_W / 2, 0, MAP_W - VIEW_W);
    const camY = clamp(w.py + 0.5 - VIEW_H / 2, 0, MAP_H - VIEW_H);
    const legendaryDeed = Math.floor(camX + ((e.clientX - rect.left) / rect.width) * VIEW_W);
    const gy = Math.floor(camY + ((e.clientY - rect.top) / rect.height) * VIEW_H);
    tapTile(legendaryDeed, gy);
  };

  // ---- step engine (perf round 3) ----
  // Discrete tile-to-tile stepping in Auto/Lite: a step paints
  // STEP_BUCKETS sub-frames over ~210ms, then everything stops.
  // There is no continuous rAF loop — it runs only while a step is
  // animating, NPCs step on a one-shot timer (offscreen NPC steps
  // advance silently with zero paints), and an idle town paints
  // zero frames. Full pref keeps smooth movement: same step system,
  // painted every display frame while stepping. Holding a direction
  // chains steps by schedule at step-finish, never waiting on paint.
  const isFrozen = () =>
    dialogueSyncRef.current || menuRef.current ||
    ((world.current?.entered ?? false) && !world.current?.transition);

  // Iso idle animation repaint: breathing/blinking characters need
  // occasional paints while nothing moves. A slow ~7fps tick runs
  // ONLY in the iso town, only when not frozen, and only above
  // Lite (tier < 2); Lite keeps the zero-frame idle contract and
  // poses simply freeze between other paints. The tick skips
  // while the player/NPCs move (the rAF loop already paints) and
  // while the tab is hidden. Classic view never starts it, so
  // classic idle stays 0 frames; the fps chip stays honest
  // because the paint meter counts these paints (~7 fps idle in
  // iso, and startIdleTimers doesn't claim 0 there).
  const IDLE_ANIM_MS = 140;
  const idleAnimWanted = () =>
    isoActiveRef.current && !isFrozen() && tierRef.current < 2;
  const syncIdleAnimTimer = () => {
    const s = sched.current;
    if (idleAnimWanted() && !s.idleAnimTimer) {
      s.idleAnimTimer = window.setInterval(() => {
        const w = world.current;
        if (!w || !idleAnimWanted() || document.hidden) return;
        if (w.moving || w.npcs.some((n) => n.moving)) return;
        engineRef.current?.paint();
      }, IDLE_ANIM_MS);
    } else if (!idleAnimWanted() && s.idleAnimTimer) {
      window.clearInterval(s.idleAnimTimer);
      s.idleAnimTimer = 0;
    }
  };

  const camTile = () => {
    const w = world.current as NonNullable<typeof world.current>;
    return {
      x: clamp(w.px + 0.5 - VIEW_W / 2, 0, MAP_W - VIEW_W),
      y: clamp(w.py + 0.5 - VIEW_H / 2, 0, MAP_H - VIEW_H),
    };
  };
  const npcVisible = (npc: NpcState) => {
    if (isoActiveRef.current) {
      const w = world.current as NonNullable<typeof world.current>;
      return Math.abs(npc.px - w.px) <= 13 && Math.abs(npc.py - w.py) <= 13;
    }
    const c = camTile();
    return npc.px >= c.x - 1 && npc.px <= c.x + VIEW_W &&
      npc.py >= c.y - 1 && npc.py <= c.y + VIEW_H;
  };

  const updatePrompt = () => {
    const w = world.current;
    if (!w) return;
    if (isoActiveRef.current) {
      const text = isoCandidate()?.label ?? "";
      if (promptRef.current !== text) { promptRef.current = text; setPrompt(text); }
      return;
    }
    const [dx, dy] = DIRS[w.facing];
    const fx = w.tx + dx, fy = w.ty + dy;
    const npc = w.npcs.find((n) => n.tx === fx && n.ty === fy);
    const door = doorAt(fx, fy);
    const sign = curSigns()[key(fx, fy)];
    const stone = propsRef.current.city === "stillfist" ? STANCE_STONES[key(fx, fy)] : undefined;
    const brazier = propsRef.current.city === "emberloft" ? BRAZIERS[key(fx, fy)] : undefined;
    const roost = propsRef.current.city === "emberloft" && key(fx, fy) === ASH_ROOST;
    const exit = exitAt(fx, fy);
    const b = buildingAt(fx, fy);
    const text = npc ? `A: Talk to ${npc.def.name}`
      : stone ? "A: Touch the stance stone"
      : brazier ? "A: Tend the terrace brazier"
      : roost ? "A: Peer into the Ash Roost"
      : door ? `${door.name} — walk in, or press A`
      : sign ? `A: Read the ${sign.title} sign`
      : exit ? `${exit.label} — walk on, or press A`
      : b ? `${b.name} — the door is ${b.doorX < fx ? "west" : b.doorX > fx ? "east" : "here"}`
      : "";
    if (promptRef.current !== text) { promptRef.current = text; setPrompt(text); }
  };

  // One paint = background slice + crisp overlay. Returns paint ms.
  // The fps chip updates at most once a second, only when changed.
  const paint = (): number => {
    const w = world.current;
    const bg = bgCanvasRef.current;
    const fg = fgCanvasRef.current;
    if (!w || !bg || !fg) return 0;
    const t0 = performance.now();
    if (isoActiveRef.current) {
      syncFree();
      if (!w.cam) w.cam = isoCamera(w.px, w.py, MAP_W, MAP_H);
      // NPC walk distance accumulates from actual interpolated
      // movement between paints (screen px through the
      // projection), so their 8-frame cycle plants feet at any
      // step duration / bucket rate. One patrol tile = ~24.6px =
      // exactly one footfall of the 49.2px stride.
      for (const n of w.npcs) {
        const moved = isoGridVelToScreen(n.px - n.lastPx, n.py - n.lastPy);
        n.walkDist += Math.hypot(moved.x, moved.y);
        n.lastPx = n.px; n.lastPy = n.py;
      }
      const cityDef = CITIES[propsRef.current.city];
      const scene: IsoScene = {
        city: propsRef.current.city,
        mapW: MAP_W, mapH: MAP_H, terrain: cityDef.terrain, buildings: cityDef.buildings,
        signs: cityDef.signs,
        exits: cityDef.exits.map((e) => ({ x: e.x, y: e.y, dir: e.to === "harbor" ? 1 : -1 })),
        medal: propsRef.current.medal,
        season: DEFAULT_TOWN_SEASON,
        solidProps: propsRef.current.city === "town" ? TOWN_SOLID_PROPS : [],
        fenceTiles: propsRef.current.city === "town" || propsRef.current.city === "harbor"
          ? cityDef.terrain.fences : EMPTY_TILES,
        cityProps: isoCityProps(propsRef.current),
        player: {
          px: w.px, py: w.py, facing: w.facing, frame: w.frame,
          pose: isoFreePose(w.free, t0, "player"),
          name: propsRef.current.playerName, character: propsRef.current.character,
          appearance: characterById(propsRef.current.character).appearance,
          depthOverride: w.transition
            ? w.transition.building.doorX + 0.5 +
              w.transition.building.y + w.transition.building.h + 0.6
            : undefined,
        },
        npcs: w.npcs.map((n) => ({
          id: n.def.id, name: n.def.name, appearance: n.def.appearance,
          px: n.px, py: n.py, facing: n.facing, moving: n.moving,
          frame: n.frame, scale: n.def.scale,
          pose: poseFromMotion({
            dir8: n.dir8, moving: n.moving, distPx: n.walkDist,
            nowMs: t0, seed: n.def.id,
          }),
        })),
        characterSprite: (id, a, dir, frame, pose) =>
          spriteFor(id, a, dir, frame, pose),
        nameTag: (name, isPlayer) => nameTagSprite(name, isPlayer),
        buildingSign: (b) => signSprite(b as Building),
        shadow: () => shadowSprite(),
        spriteScale: SPRITE_SCALE,
      };
      paintIsoTown(bg, fg, scene, {
        bgScale: BG_SCALES[tierRef.current] as number,
        fgScale: fitOverlayCanvas(fg, ISO_VIEW_W, ISO_VIEW_H),
        tier: tierRef.current, animated: smooth, now: t0,
        camX: w.cam.camX, camY: w.cam.camY,
      });
    } else {
      drawBackground(bg, w, t0, BG_SCALES[tierRef.current] as number, smooth);
      drawForeground(fg, w, t0);
    }
    if (fadeRef.current) {
      const fade = w.transition
        ? doorTransitionAt(w.transition, t0).fade : 0;
      fadeRef.current.style.opacity = String(fade);
    }
    const ms = performance.now() - t0;
    const meter = meterRef.current as PaintMeter;
    meter.record(t0, ms);
    if (!isFrozen()) updatePrompt();
    if (t0 - meter.chipShownAt >= 1000) {
      meter.chipShownAt = t0;
      const n = meter.paintsPerSec(t0);
      const text = `${n} fps${smooth ? "" : " · step"}${tierRef.current > 0 ? " · lite" : ""}`;
      if (text !== meter.chipText) {
        meter.chipText = text;
        if (fpsRef.current) fpsRef.current.textContent = text;
      }
    }
    return ms;
  };

  interface StepEnt {
    px: number; py: number; tx: number; ty: number; facing: Facing;
    moving: boolean; frame: number; step: Step | null; walkDist: number;
  }
  const beginStep = (ent: StepEnt, nx: number, ny: number, dur: number, now: number) => {
    ent.step = {
      fx: ent.tx, fy: ent.ty, startAt: now, dur, bucket: 0,
      baseDist: ent.walkDist,
    };
    ent.tx = nx; ent.ty = ny;
    ent.moving = true;
    ent.frame = classicWalkFrameFromDistance(ent.walkDist, TILE, ent.facing);
  };
  // Advance a step's render position; true when a new sub-frame
  // bucket was crossed (discrete mode paints only then).
  const progressStep = (ent: StepEnt, now: number): boolean => {
    const step = ent.step;
    if (!step) return false;
    const f = Math.max(0, Math.min(1, (now - step.startAt) / step.dur));
    ent.px = step.fx + (ent.tx - step.fx) * f;
    ent.py = step.fy + (ent.ty - step.fy) * f;
    // Distance-tied walk frame: front/back two footfalls per
    // tile (16f), profile 1.5-tile cycle (24f) so east/west
    // does not read as running in place; same in both modes.
    ent.walkDist = step.baseDist + f * TILE;
    ent.frame = classicWalkFrameFromDistance(ent.walkDist, TILE, ent.facing);
    const bucket = f >= 1 ? STEP_BUCKETS - 1 : Math.floor(f * STEP_BUCKETS);
    const changed = bucket !== step.bucket;
    step.bucket = bucket;
    return changed;
  };
  const finishStep = (ent: StepEnt) => {
    if (ent.step) ent.walkDist = ent.step.baseDist + TILE;
    ent.px = ent.tx; ent.py = ent.ty;
    ent.moving = false; ent.frame = 0; ent.step = null;
  };

  const ensureLoop = () => {
    const s = sched.current;
    if (!s.raf && !isFrozen()) {
      s.lastTickAt = performance.now();
      s.raf = requestAnimationFrame((now) => engineRef.current?.tick(now));
    }
  };

  const tryStartPlayer = (now: number) => {
    const w = world.current;
    if (!w || isFrozen()) return;
    if (isoActiveRef.current) {
      // Free movement: the tick loop integrates velocity while
      // input/path/velocity/camera-settling is active, then stops
      // (idle = zero frames, same contract as classic).
      void now;
      if (w.held.length || w.waypoints.length ||
          isoFreeSpeedScreen(w.free) > 2) {
        window.clearTimeout(sched.current.saveTimer);
        window.clearTimeout(sched.current.idleTimer);
        ensureLoop();
      }
      return;
    }
    if (w.moving) return;
    let nextTile: [number, number] | null = null;
    const heldDir = w.queuedDir ?? w.held[w.held.length - 1];
    w.queuedDir = null;
    const facingBefore = w.facing;
    if (heldDir) {
      w.facing = heldDir;
      const [dx, dy] = DIRS[heldDir];
      const nx = w.tx + dx, ny = w.ty + dy;
      if (isWalkable(nx, ny, w.npcs)) nextTile = [nx, ny];
    } else if (w.pathQueue.length) {
      const [nx, ny] = w.pathQueue[0] as [number, number];
      if (isWalkable(nx, ny, w.npcs)) {
        w.pathQueue.shift();
        w.facing = nx > w.tx ? "right" : nx < w.tx ? "left" : ny > w.ty ? "down" : "up";
        nextTile = [nx, ny];
      } else {
        w.pathQueue = [];
        w.pendingIncrystalct = null;
      }
    } else if (w.pendingIncrystalct) {
      const [ix, iy] = w.pendingIncrystalct;
      w.pendingIncrystalct = null;
      w.facing = ix > w.tx ? "right" : ix < w.tx ? "left" : iy > w.ty ? "down" : "up";
      paint();
      incrystalctRef.current();
      return;
    }
    if (nextTile) {
      window.clearTimeout(sched.current.saveTimer);
      window.clearTimeout(sched.current.idleTimer);
      beginStep(w, nextTile[0], nextTile[1], smooth ? SMOOTH_PLAYER_STEP_MS : PLAYER_STEP_MS, now);
      paint(); // first sub-frame now: zero input latency
      ensureLoop();
    } else if (w.facing !== facingBefore) {
      paint(); // turned in place against a wall/NPC
    }
  };

  const scheduleNpc = () => {
    const s = sched.current;
    window.clearTimeout(s.npcTimer);
    s.npcTimer = 0;
    const w = world.current;
    if (!w || isFrozen()) return;
    let next = Infinity;
    for (const npc of w.npcs) {
      if (npc.def.patrol && !npc.moving) next = Math.min(next, npc.waitUntil);
    }
    if (!Number.isFinite(next)) return;
    s.npcTimer = window.setTimeout(() => {
      s.npcTimer = 0;
      npcTimerFire();
    }, Math.max(0, next - performance.now()));
  };

  const npcTimerFire = () => {
    const w = world.current;
    if (!w || isFrozen()) return;
    const now = performance.now();
    let anyVisibleStep = false;
    for (const npc of w.npcs) {
      if (!npc.def.patrol || npc.moving || now < npc.waitUntil) continue;
      const patrol = npc.def.patrol;
      const nxt = patrol[(npc.patrolIdx + 1) % patrol.length] as [number, number];
      const occupied = (isoActiveRef.current
          ? Math.hypot(nxt[0] + 0.5 - w.free.cx, nxt[1] + 0.5 - w.free.cy) < 0.85
          : nxt[0] === w.tx && nxt[1] === w.ty) ||
        w.npcs.some((n) => n !== npc && n.tx === nxt[0] && n.ty === nxt[1]);
      if (occupied || !isWalkable(nxt[0], nxt[1], w.npcs.filter((n) => n !== npc))) {
        npc.waitUntil = now + 500;
        continue;
      }
      npc.patrolIdx = (npc.patrolIdx + 1) % patrol.length;
      npc.facing = nxt[0] > npc.tx ? "right" : nxt[0] < npc.tx ? "left" : nxt[1] > npc.ty ? "down" : "up";
      npc.dir8 = dir8FromGridStep(nxt[0] - npc.tx, nxt[1] - npc.ty, npc.dir8);
      if (npcVisible(npc) || w.moving) {
        beginStep(npc, nxt[0], nxt[1], smooth ? SMOOTH_NPC_STEP_MS : NPC_STEP_MS, now);
        anyVisibleStep = true;
      } else {
        // Offscreen: advance silently — zero paints, zero loop.
        npc.tx = nxt[0]; npc.ty = nxt[1]; npc.px = nxt[0]; npc.py = nxt[1]; npc.frame = 0;
        npc.walkDist += TILE;
        npc.waitUntil = now + (npc.def.pauseMs ?? 1000) * (0.7 + Math.random() * 0.7);
      }
    }
    if (anyVisibleStep) { paint(); ensureLoop(); }
    scheduleNpc();
  };

  // After the player stops: flip the chip to idle and persist the
  // position once (1.5s debounce — never a server write per tile;
  // doors/menus/duels/leaving still save immediately).
  const startIdleTimers = () => {
    const s = sched.current;
    const w = world.current;
    if (!w || isFrozen()) return;
    if (isoActiveRef.current) syncFree();
    window.clearTimeout(s.idleTimer);
    window.clearTimeout(s.saveTimer);
    // Iso above Lite repaints ~7fps for idle breathing/blinking,
    // so don't claim 0 fps there — the paint meter reports the
    // real number. Classic and Lite iso keep idle · 0 fps.
    if (!idleAnimWanted()) {
      s.idleTimer = window.setTimeout(() => {
        const meter = meterRef.current as PaintMeter;
        const text = `idle · 0 fps${tierRef.current > 0 ? " · lite" : ""}`;
        meter.chipText = text;
        if (fpsRef.current) fpsRef.current.textContent = text;
      }, 1200);
    }
    const sig = `${w.tx},${w.ty},${w.facing}`;
    if (sig !== w.lastSaved) {
      s.saveTimer = window.setTimeout(() => {
        const ww = world.current;
        if (ww && !ww.moving && !isFrozen()) savePos(true);
      }, 1500);
    }
  };

  const tick = () => {
    const s = sched.current;
    s.raf = 0;
    const w = world.current;
    if (!w || isFrozen()) return;
    // Step clocks run on performance.now() (the same clock input
    // handlers stamp startAt with), never the rAF timestamp: a
    // throttled/backgrounded webview can deliver rAF timestamps far
    // behind performance.now(), which would send step fractions
    // hugely negative and paint sprites offscreen.
    const now = performance.now();
    const frameDt = now - s.lastTickAt;
    s.lastTickAt = now;
    if (w.transition) {
      const tr = w.transition;
      const frame = doorTransitionAt(tr, now);
      const north = tr.kind === "enter";
      if (isoActiveRef.current) {
        w.free.cx = frame.pos.x; w.free.cy = frame.pos.y;
        w.free.vx = 0; w.free.vy = 0;
        w.free.facing = north ? "up" : "down";
        w.free.dir8 = dir8FromGridStep(0, north ? -1 : 1, w.free.dir8);
        w.free.walkDist += frameDt * 0.09;
        w.free.frame = frame.walking
          ? Math.floor(w.free.walkDist / 6.15) % 8 : -1;
        syncFree();
        const camTarget = isoCamera(w.px, w.py, MAP_W, MAP_H);
        if (!w.cam) w.cam = camTarget;
        const alpha = 1 - Math.exp(-(frameDt / 1000) * 7);
        w.cam = {
          camX: w.cam.camX + (camTarget.camX - w.cam.camX) * alpha,
          camY: w.cam.camY + (camTarget.camY - w.cam.camY) * alpha,
        };
      } else {
        w.px = frame.pos.x - 0.5; w.py = frame.pos.y - 0.5;
        w.facing = north ? "up" : "down";
        w.frame = frame.walking
          ? (Math.floor((now - tr.startAt) / 140) % 2) + 1 : 0;
        w.moving = frame.walking;
      }
      paint();
      if (frame.done) {
        w.transition = null;
        w.held = [];
        if (fadeRef.current) fadeRef.current.style.opacity = "0";
        if (tr.kind === "enter") {
          // Fully black: swap to the interior now.
          propsRef.current.onEnter(tr.dest as BuildingDest);
          return;
        }
        w.entered = false;
        w.moving = false; w.frame = 0;
        if (isoActiveRef.current) stopFree();
        paint();
        scheduleNpc(); startIdleTimers();
        return;
      }
      ensureLoop();
      return;
    }
    let dirty = smooth; // smooth paints every frame while stepping
    for (const npc of w.npcs) {
      if (!npc.step) continue;
      if (progressStep(npc, now) && npcVisible(npc)) dirty = true;
      if (now - npc.step.startAt >= npc.step.dur) {
        finishStep(npc);
        npc.waitUntil = now + (npc.def.pauseMs ?? 1000) * (0.7 + Math.random() * 0.7);
        dirty = dirty || npcVisible(npc);
      }
    }
    if (isoActiveRef.current) {
      // Free movement tick: integrate velocity (input or tap-path
      // steering), trigger doors/exits on center entry, lerp the
      // camera, paint. Loop lives only while something moves.
      const dt = Math.min(frameDt / 1000, 0.05);
      const input = isoScreenInput(w.held);
      let targetVel: Vec | undefined;
      if (input.x === 0 && input.y === 0 && w.waypoints.length) {
        while (w.waypoints.length) {
          const wp = w.waypoints[0] as Vec;
          const d = Math.hypot(wp.x - w.free.cx, wp.y - w.free.cy);
          if (d < 0.09) { w.waypoints.shift(); continue; }
          targetVel = isoSteerVelocity({ x: w.free.cx, y: w.free.cy }, wp);
          break;
        }
      }
      const stillMoving = isoFreeStep(
        w.free, input, dt, townBlocked, npcCircles(),
        { targetScreenVel: targetVel, facingHint: w.held[w.held.length - 1] ?? null },
      );
      // Arrive exactly on the final waypoint instead of orbiting.
      if (input.x === 0 && input.y === 0 && w.waypoints.length === 1) {
        const wp = w.waypoints[0] as Vec;
        if (Math.hypot(wp.x - w.free.cx, wp.y - w.free.cy) < 0.05) {
          w.free.cx = wp.x; w.free.cy = wp.y;
          w.waypoints = [];
          stopFree(false);
        }
      }
      syncFree();
      // Smooth camera follow (settles, then loop stops).
      const camTarget = isoCamera(w.px, w.py, MAP_W, MAP_H);
      if (!w.cam) w.cam = camTarget;
      const alpha = 1 - Math.exp(-dt * 7);
      w.cam = {
        camX: w.cam.camX + (camTarget.camX - w.cam.camX) * alpha,
        camY: w.cam.camY + (camTarget.camY - w.cam.camY) * alpha,
      };
      const camSettled = Math.abs(camTarget.camX - w.cam.camX) < 0.4 &&
        Math.abs(camTarget.camY - w.cam.camY) < 0.4;
      if (camSettled) w.cam = camTarget;
      // Exit trigger: deliberate push to the outer third of the
      // exit tile, armed (been >2.5 tiles away) or explicit tap
      // intent. Grazing the tile / arrival momentum never fires.
      if (!w.exitArmed
        && exitArmDistance(w.free.cx, w.free.cy, activeCity.exits) > 2.5) {
        w.exitArmed = true;
      }
      const tile = isoNearestTile(w.free.cx, w.free.cy);
      const exit = isoExitTrigger(
        w.free.cx, w.free.cy, activeCity.exits, w.exitArmed || w.exitIntent);
      if (exit) { paint(); travelOnFoot(exit); return; }
      const door = doorAt(tile.x, tile.y);
      if (door) { paint(); enterBuilding(door.dest); return; }
      // Tap-to-incrystalct arrival.
      if (w.waypoints.length === 0 && w.pendingIncrystalct &&
          input.x === 0 && input.y === 0 && !stillMoving) {
        const [ix, iy] = w.pendingIncrystalct;
        w.pendingIncrystalct = null;
        const sv = isoGridVelToScreen(ix + 0.5 - w.free.cx, iy + 0.5 - w.free.cy);
        const f = isoFacingFromScreen(sv);
        if (f) w.free.facing = f;
        w.free.dir8 = dir8FromScreenVector(sv, w.free.dir8);
        syncFree();
        paint();
        incrystalctRef.current();
        return;
      }
      const paintedMs = paint();
      const quality = qualityRef.current as AutoQuality;
      if (paintedMs > 0 && quality.observe(paintedMs, frameDt, now)) {
        setTier(quality.tier);
      }
      const active = stillMoving || w.held.length > 0 ||
        w.waypoints.length > 0 || !camSettled ||
        w.npcs.some((n) => n.moving);
      if (active) ensureLoop();
      else { scheduleNpc(); startIdleTimers(); }
      return;
    }
    let playerFinished = false;
    if (w.step) {
      if (progressStep(w, now)) dirty = true;
      if (now - w.step.startAt >= w.step.dur) {
        finishStep(w);
        playerFinished = true;
        dirty = true;
      }
    }
    let paintedMs = 0;
    if (playerFinished) {
      const exit = exitAt(w.tx, w.ty);
      if (exit) { paint(); travelOnFoot(exit); return; }
      const door = doorAt(w.tx, w.ty);
      if (door) { paint(); enterBuilding(door.dest); return; }
      if (w.pathQueue.length === 0 && w.pendingIncrystalct) {
        const [ix, iy] = w.pendingIncrystalct;
        w.pendingIncrystalct = null;
        w.facing = ix > w.tx ? "right" : ix < w.tx ? "left" : iy > w.ty ? "down" : "up";
        paintedMs = paint();
        incrystalctRef.current();
        dirty = false;
      } else {
        // Chain the next step by schedule, without waiting for paint.
        tryStartPlayer(now);
        if (w.moving) dirty = false; // tryStartPlayer already painted
      }
    }
    if (dirty) paintedMs = paint();
    // Auto quality: sustained expensive paints step the background
    // resolution down (overlay clarity never changes). The tier
    // effect below repaints at the new size.
    const quality = qualityRef.current as AutoQuality;
    if (paintedMs > 0 && quality.observe(paintedMs, frameDt, now)) {
      setTier(quality.tier);
    }
    if (w.moving || w.npcs.some((n) => n.moving)) ensureLoop();
    else { scheduleNpc(); startIdleTimers(); }
  };

  engineRef.current = { paint, tryStartPlayer, ensureLoop, scheduleNpc, startIdleTimers, tick };

  // Mount: one paint, NPC scheduler, idle timers. Full pref also
  // swaps the pond shimmer at most once a second (only when the
  // pond is on screen and nothing is stepping). Cleanup stops
  // everything, persists paint stats for Help diagnostics, and
  // saves position (leaving town for any screen).
  useEffect(() => {
    const s = sched.current;
    // Blender sprites, lazy per city: canvas paints until each
    // WebP loads, then repaint swaps it in (idle included).
    // Lite tier loads nothing — canvas wholesale.
    if (isoActiveRef.current && tierRef.current < 2) {
      preloadBlenderForCity(propsRef.current.city, {
        playerCharacter: propsRef.current.character,
        npcIds: CITIES[propsRef.current.city].npcs.map((n) => n.id),
        season: DEFAULT_TOWN_SEASON,
      }, () => engineRef.current?.paint());
    }
    engineRef.current?.paint();
    if (world.current?.transition) engineRef.current?.ensureLoop();
    engineRef.current?.scheduleNpc();
    engineRef.current?.startIdleTimers();
    syncIdleAnimTimer();
    if (smooth) {
      s.shimmerTimer = window.setInterval(() => {
        const w = world.current;
        if (!w || isFrozen() || w.moving || w.npcs.some((n) => n.moving)) return;
        const c = camTile();
        if (isoActiveRef.current || (propsRef.current.city === "town" && c.x + VIEW_W >= 8 && c.x <= 13 && c.y + VIEW_H >= 15 && c.y <= 18)) {
          engineRef.current?.paint();
        }
      }, 1000);
    }
    return () => {
      if (s.raf) cancelAnimationFrame(s.raf);
      window.clearTimeout(s.npcTimer);
      window.clearTimeout(s.idleTimer);
      window.clearTimeout(s.saveTimer);
      if (s.shimmerTimer) window.clearInterval(s.shimmerTimer);
      if (s.idleAnimTimer) window.clearInterval(s.idleAnimTimer);
      s.idleAnimTimer = 0;
      (meterRef.current as PaintMeter).persist(
        tierRef.current, (qualityRef.current as AutoQuality).pref,
      );
      const w = world.current;
      if (w && !w.entered) savePos(true);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Dialogue/menu freeze: stop the loop and scheduler, paint the
  // frozen scene once; on close, shift step clocks by the paused
  // duration so mid-step entities resume where they left off.
  const frozenNow = !!dialogue || menuOpen;
  useEffect(() => {
    const s = sched.current;
    const w = world.current;
    if (!w) return;
    if (frozenNow) {
      if (isoActiveRef.current) { w.held = []; stopFree(); }
      if (s.raf) cancelAnimationFrame(s.raf);
      s.raf = 0;
      window.clearTimeout(s.npcTimer);
      window.clearTimeout(s.idleTimer);
      window.clearTimeout(s.saveTimer);
      s.frozenAt = performance.now();
      syncIdleAnimTimer(); // frozen: stop idle repaint
      engineRef.current?.paint();
    } else if (s.frozenAt) {
      const delta = performance.now() - s.frozenAt;
      s.frozenAt = 0;
      if (w.step) w.step.startAt += delta;
      for (const npc of w.npcs) {
        if (npc.step) npc.step.startAt += delta;
        npc.waitUntil += delta;
      }
      syncIdleAnimTimer(); // unfrozen: resume idle repaint if iso
      engineRef.current?.paint();
      if (w.moving || w.npcs.some((n) => n.moving)) engineRef.current?.ensureLoop();
      else { engineRef.current?.scheduleNpc(); engineRef.current?.startIdleTimers(); }
      engineRef.current?.tryStartPlayer(performance.now());
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [frozenNow]);

  // Town view toggled: repaint in the new projection.
  const isoPaintSkip = useRef(true);
  useEffect(() => {
    if (isoPaintSkip.current) { isoPaintSkip.current = false; return; }
    const w = world.current;
    if (w) {
      w.held = []; w.queuedDir = null; w.pathQueue = [];
      if (isoActive) {
        if (tierRef.current < 2) {
          preloadBlenderForCity(propsRef.current.city, {
            playerCharacter: propsRef.current.character,
            npcIds: CITIES[propsRef.current.city].npcs.map((n) => n.id),
            season: DEFAULT_TOWN_SEASON,
          }, () => engineRef.current?.paint());
        }
        // Enter iso at the current tile center, camera snapped.
        w.free = isoFreeSpawn(w.tx, w.ty, w.facing);
        w.waypoints = []; w.cam = null;
        syncFree();
      } else {
        // Back to classic: settle on the nearest SAFE tile —
        // never a door/exit/blocked tile the free center grazed.
        syncFree();
        const safe = sanitizeSpawn(propsRef.current.city,
          { x: w.tx, y: w.ty, facing: w.facing });
        w.tx = safe.x; w.ty = safe.y; w.facing = safe.facing;
        w.px = safe.x; w.py = safe.y; w.frame = 0; w.moving = false; w.step = null;
        w.free = isoFreeSpawn(safe.x, safe.y, safe.facing);
        w.exitArmed = exitArmDistance(safe.x + 0.5, safe.y + 0.5,
          CITIES[propsRef.current.city].exits) > 2.5;
        w.exitIntent = false;
      }
    }
    syncIdleAnimTimer();
    engineRef.current?.paint();
  }, [isoActive]);

  // Background resolution changed (auto tier): repaint at new size.
  const tierPaintSkip = useRef(true);
  useEffect(() => {
    if (tierPaintSkip.current) { tierPaintSkip.current = false; return; }
    // Crossing into/out of Lite starts/stops the iso idle repaint;
    // refresh idle timers so the fps chip matches the new mode.
    syncIdleAnimTimer();
    engineRef.current?.paint();
    const w = world.current;
    if (isoActiveRef.current && w && !w.moving &&
        !w.npcs.some((n) => n.moving)) {
      engineRef.current?.startIdleTimers();
    }
  }, [tier]);

  const p = props;

  const dpad = (dir: Facing, label: string, glyph: string, style: React.CSSProperties) => (
    <button
      type="button" aria-label={label}
      className="gbc-btn"
      style={{ width: 52, height: 52, padding: 0, fontSize: 20, touchAction: "none", userSelect: "none", WebkitUserSelect: "none", ...style }}
      onPointerDown={(e) => {
        e.preventDefault();
        const w = world.current;
        if (!w || w.transition || dialogueRef.current || menuRef.current) return;
        w.pathQueue = []; w.waypoints = []; w.pendingIncrystalct = null; w.exitIntent = false;
        // Iso: `dir` is a screen direction; holding two D-pad
        // buttons (multi-touch) moves diagonally.
        if (!isoActiveRef.current) { w.facing = dir; w.queuedDir = dir; }
        if (!w.held.includes(dir)) w.held.push(dir);
        engineRef.current?.tryStartPlayer(performance.now());
      }}
      onPointerUp={() => { const w = world.current; if (w) { w.held = w.held.filter((d) => d !== dir); if (isoActiveRef.current) engineRef.current?.tryStartPlayer(performance.now()); } }}
      onPointerLeave={() => { const w = world.current; if (w) { w.held = w.held.filter((d) => d !== dir); if (isoActiveRef.current) engineRef.current?.tryStartPlayer(performance.now()); } }}
      onPointerCancel={() => { const w = world.current; if (w) { w.held = w.held.filter((d) => d !== dir); if (isoActiveRef.current) engineRef.current?.tryStartPlayer(performance.now()); } }}
      onContextMenu={(e) => e.preventDefault()}
    >{glyph}</button>
  );

  const pressA = () => {
    if (menuOpen) return;
    if (dialogue) advanceDialogue();
    else incrystalct();
  };
  const pressB = () => {
    if (menuOpen) setMenuOpen(false);
    else if (dialogue) closeDialogue();
    else setMenuOpen(true);
  };

  const menuNav = (dest: MenuDest) => {
    setMenuOpen(false);
    savePos(true);
    p.onNavigate(dest);
  };

  return (
    <div className="pt-2">
      <div className="gbc-screen p-2.5 sm:p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h1 className="gbc-title text-base sm:text-lg" style={{ color: "#1a1c2c" }}>{p.city === "harbor" ? "Oreholm Harbour" : p.city === "stillfist" ? "Warhaven Sanctuary" : p.city === "emberloft" ? "Ashenmere Heights" : "Kingsport"}<span className="text-[11px] font-black"> · {p.city === "harbor" ? "Oreholm Harbour" : p.city === "stillfist" ? "Arcane + War" : p.city === "emberloft" ? "Ember + flying" : "Kingsport"}</span></h1>
          <div className="flex items-center gap-1.5">
            <span className="gbc-box inline-flex items-center gap-1.5 px-2 py-0.5 text-xs font-black">
              <DuelistSprite character={p.character} size={20} label={`${p.playerName} sprite`} />
              {p.playerName}{p.medal ? " · Grove Medal" : ""}{p.harborMedal ? " · Tide Medal" : ""}{p.stillfistMedal ? " · Open Palm Medal" : ""}{p.emberMedal ? " · Updraft Medal" : ""}
            </span>
            <button type="button" className="gbc-btn" style={{ padding: "4px 12px", minHeight: 38 }}
              aria-label="Open quick menu" onClick={() => setMenuOpen(true)}>☰ Menu</button>
          </div>
        </div>
        <div className="gbc-box mt-1.5 px-2.5 py-1 text-[13px] font-black" role="status"
          style={{ background: "linear-gradient(180deg,#fff3b0,#ffe873)" }}>
          {p.city === "emberloft"
            ? p.emberMedal
              ? "Objective: Updraft Medal won! Rematch the club for Ashenmere Packs, finish town quests, peer behind the top brazier… or ride Captain June's free lift back to Warhaven."
              : "Objective: Ashenmere Roost Club — Pippa, then Dario, relight the 3 terrace braziers, Wicket mends your glider, then Juno and Master Aurelia. Sister Bell has the quest."
            : p.city === "stillfist"
            ? p.stillfistMedal
              ? "Objective: Open Palm Medal won! Captain June's updraft lift at the dock now carries you to Ashenmere Heights — or take her free ferry back to Oreholm Harbour."
              : "Objective: Stillfist Tower — beat Wren + Pell, then Master Serene; Bram + Aya, then Master Kaito. Both masters for the Open Palm Medal. Abbess Lian has the quest."
            : p.storyStage < 6
            ? "Objective: Visit Master Aldric at his hall (west side of town, red roof) — tutorial duel, then your starter deck. Then: two clubs on this island, two medals, and the ferry."
            : p.medal && p.harborMedal
              ? "Objective: Both island medals won! Captain June's ferry at the Oreholm pier sails to Warhaven Sanctuary."
              : !p.medal && !p.harborMedal
                ? "Objective: Earn both island medals — Grove (Master Skyler, Kingsport) and Tide (Master Coralie, Oreholm Harbour, east on foot) — then take Captain June's ferry at the harbour pier."
                : !p.medal
                  ? "Objective: Tide Medal won! Now the Grove Medal — Master Skyler in Kingsport (west on foot) — then Captain June's ferry at the Oreholm pier."
                  : "Objective: Grove Medal won! Now the Tide Medal — Master Coralie in Oreholm Harbour (east on foot) — then Captain June's ferry at the harbour pier."}
        </div>
        <div className="mt-1.5 flex flex-wrap gap-1 text-[11px] font-black">
          <span className="gbc-box px-2 py-0.5">{p.stats.wins} wins</span>
          <span className="gbc-box px-2 py-0.5">{p.stats.cards} cards ({p.stats.unique} unique)</span>
          <span className="gbc-box px-2 py-0.5">{p.stats.unopenedPacks + (p.stats.unopenedStillfistPacks ?? 0) + (p.stats.unopenedEmberloftPacks ?? 0)} unopened pack{p.stats.unopenedPacks + (p.stats.unopenedStillfistPacks ?? 0) + (p.stats.unopenedEmberloftPacks ?? 0) === 1 ? "" : "s"}{(p.stats.unopenedStillfistPacks ?? 0) > 0 ? ` (${p.stats.unopenedStillfistPacks} Stillfist)` : ""}{(p.stats.unopenedEmberloftPacks ?? 0) > 0 ? ` (${p.stats.unopenedEmberloftPacks} Ashenmere Heights)` : ""}</span>
          <span className="gbc-box px-2 py-0.5">{p.stats.tokens} Duel Tokens</span>
          <span className="gbc-box px-2 py-0.5" role="status" aria-label="Town paint rate"
              title="Paints per second. Classic town steps tile-to-tile: about 38 paints/sec while walking (8 sub-frames per tile for the 16-frame walk cycle), 0 when idle. lite means background resolution stepped down; characters and text stay crisp. Pin quality in Help at Master Aldric's Hall."><span ref={fpsRef}>idle · 0 fps</span></span>
          <span className="gbc-box px-2 py-0.5">{p.city === "emberloft" ? (p.emberMedal ? "Updraft Medal won!" : "Rise on what burns — Ashenmere Roost Club") : p.city === "stillfist" ? (p.stillfistMedal ? "Open Palm Medal won — lift to Ashenmere Heights!" : "Two masters, one medal — Stillfist Tower") : p.storyStage < 6 ? "No deck yet — Master Aldric first!" : p.medal && p.harborMedal ? "Both medals — ferry to Stillfist at Oreholm pier!" : p.city === "harbor" ? (p.harborMedal ? "Tide Medal won — Kingsport Grove Club is west" : "Duel Marina & Reef at the Oreholm Tide Club") : p.medal ? "Grove Medal won — Oreholm Tide Club is east in Oreholm Harbour" : p.memberWins > 0 ? "Master Skyler awaits" : "Duel Fern at the Kingsport Grove Club"}</span>
        </div>

        <div className="relative mx-auto mt-2" style={{ maxWidth: 680 }}>
          {/* Background: static town at tier resolution. Overlay:
              sprites/name tags/signs at display resolution, crisp
              at every tier. */}
          <canvas
            ref={bgCanvasRef}
            width={Math.round(VIEW_W * TILE * (BG_SCALES[tier] as number))}
            height={Math.round(VIEW_H * TILE * (BG_SCALES[tier] as number))}
            aria-hidden="true"
            className="town-canvas"
            style={{
              width: "100%", height: "auto", display: "block", borderRadius: 10,
              border: "4px solid #1b2340", background: p.city === "harbor" ? "#f2d492" : p.city === "stillfist" ? "#d9cfb8" : p.city === "emberloft" ? "#8f9c5f" : "#58b368",
            }}
          />
          <canvas
            ref={fgCanvasRef}
            role="img"
            aria-label={`${p.city === "harbor" ? "Oreholm Harbour" : p.city === "stillfist" ? "Warhaven Sanctuary" : p.city === "emberloft" ? "Ashenmere Heights cliff town" : "Kingsport Kingsport"} overworld. ${p.city === "harbor" ? "The boardwalk path west leads to Kingsport; Captain June's ferry at the pier needs both island medals and sails to Warhaven Sanctuary." : p.city === "stillfist" ? "Stillfist Tower north, Mind and Muscle west, Lyceum Hall east, reflecting pond center, return ferry south." : p.city === "emberloft" ? "Ashenmere Roost Club north, Kiln and Feather west, Roost Hall east, thermal vent center, lift platform south." : "The main street east leads to Oreholm Harbour and the Oreholm Tide Club."} ${p.playerName} is exploring. Use arrow keys or the D-pad to walk, A to talk and enter doors.`}
            onPointerDown={onCanvasTap}
            className="town-canvas"
            style={{
              position: "absolute", top: 4, left: 4,
              width: "calc(100% - 8px)", height: "calc(100% - 8px)",
              display: "block", borderRadius: 6,
              touchAction: "manipulation", cursor: "pointer",
            }}
          />
          <div ref={fadeRef} aria-hidden="true" style={{
            position: "absolute", top: 4, left: 4,
            width: "calc(100% - 8px)", height: "calc(100% - 8px)",
            background: "#000", borderRadius: 6, pointerEvents: "none",
            opacity: world.current?.transition?.kind === "exit" ? 1 : 0,
          }} />
          {dialogue && (
            <div className="absolute inset-x-2 bottom-2">
              <div className="gbc-box" style={{ padding: "10px 14px", position: "relative", background: "linear-gradient(180deg,#fffdf2,#fdf6df)", color: "#1b2340" }}
                role="dialog" aria-label={`${dialogue.speaker} dialogue`}>
                <div style={{
                  position: "absolute", top: -13, left: 12,
                  background: "linear-gradient(180deg,#ffe873,#ffd60a)",
                  border: "3px solid #1b2340", borderRadius: "6px 12px 6px 6px",
                  padding: "1px 10px", fontWeight: 900, fontSize: 12, letterSpacing: 1,
                  textTransform: "uppercase", boxShadow: "2px 2px 0 rgba(10,16,40,.4)", color: "#1b2340",
                }}>{dialogue.speaker}</div>
                <button type="button" aria-label="Advance dialogue" onClick={advanceDialogue}
                  style={{ display: "flex", gap: 12, alignItems: "flex-start", width: "100%", textAlign: "left", background: "transparent", border: "none", cursor: "pointer", padding: "6px 0 0", color: "#1b2340" }}>
                  {dialogue.appearance && <DuelistSprite appearance={dialogue.appearance} size={44} label={`${dialogue.speaker} sprite`} />}
                  <span style={{ fontSize: 15, lineHeight: 1.45, minHeight: 44, color: "#1b2340" }}>
                    <span ref={typeSpanRef} />
                    {typedDone &&
                      (lineIdx < dialogue.lines.length - 1 || !dialogue.choices) &&
                      <span className="gbc-blink"> ▼</span>}
                  </span>
                </button>
                {dialogue.choices && lineIdx === dialogue.lines.length - 1 &&
                  typedDone && (
                  <div className="mt-2 flex flex-wrap gap-2">
                    {dialogue.choices.map((c) => (
                      <button key={c.label} type="button" className="gbc-btn gbc-btn-primary flex-1"
                        style={{ minHeight: 44 }} onClick={c.action}>{c.label}</button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
          {menuOpen && (
            <div className="fixed inset-0 z-40 flex items-start justify-end p-3" style={{ background: "rgba(10,16,40,.45)" }}
              role="dialog" aria-modal="true" aria-label="Quick menu">
              <div className="gbc-box max-h-[88vh] w-72 max-w-[92%] overflow-y-auto p-3">
                <div className="flex items-center gap-2">
                  <DuelistSprite character={p.character} size={36} label={`${p.playerName} sprite`} />
                  <div>
                    <div className="gbc-title text-sm">{p.playerName}</div>
                    <div className="text-[11px] font-black">{characterById(p.character).name}{p.activeTitle ? ` · ${p.activeTitle}` : ""}{p.medal ? " · Grove Medal" : ""}{p.harborMedal ? " · Tide Medal" : ""}{p.stillfistMedal ? " · Open Palm Medal" : ""}{p.emberMedal ? " · Updraft Medal" : ""}{!p.medal && !p.harborMedal ? ` · ${p.city === "harbor" ? "Oreholm Harbour" : p.city === "stillfist" ? "Warhaven Sanctuary" : p.city === "emberloft" ? "Ashenmere Heights" : "Kingsport"}` : ""}</div>
                  </div>
                </div>
                <div className="mt-2 grid gap-1.5">
                  <button type="button" className="gbc-btn" disabled={p.storyStage < 6} onClick={() => menuNav("collection")}>Collection{p.storyStage < 6 ? " (after starter)" : ""}</button>
                  <button type="button" className="gbc-btn" disabled={p.storyStage < 6} onClick={() => menuNav("deck")}>Deck Atelier{p.storyStage < 6 ? " (after starter)" : ""}</button>
                  <button type="button" className="gbc-btn" disabled={p.storyStage < 6} onClick={() => menuNav("packs")}>My Packs · {p.stats.unopenedPacks + (p.stats.unopenedStillfistPacks ?? 0) + (p.stats.unopenedEmberloftPacks ?? 0)} unopened · {p.stats.tokens} tokens{p.storyStage < 6 ? " (after starter)" : ""}</button>
                  <button type="button" className="gbc-btn" disabled={p.storyStage < 6} onClick={() => menuNav("quests")}>Quest Log{p.storyStage < 6 ? " (after starter)" : ""}</button>
                  <button type="button" className="gbc-btn" onClick={() => menuNav("art")}>Portrait Studio</button>
                  <button type="button" className="gbc-btn" disabled={p.storyStage < 6} onClick={() => menuNav("shop")}>Packwright · Packs{p.storyStage < 6 ? " (after starter)" : ""}</button>
                  <button type="button" className="gbc-btn" onClick={() => menuNav("help")}>Help · Aldric's Hall</button>
                  <button type="button" className="gbc-btn gbc-btn-primary" onClick={() => setMenuOpen(false)}>Back to town</button>
                </div>
                <p className="mt-2 text-[11px] font-bold leading-snug">
                  Save: {p.stats.wins} wins · {p.stats.cards} cards · {p.stats.packs} packs opened ·{" "}
                  {p.stats.unopenedPacks + (p.stats.unopenedStillfistPacks ?? 0) + (p.stats.unopenedEmberloftPacks ?? 0)} unopened · {p.stats.tokens} tokens. Progress saves itself — position too.
                </p>
              </div>
            </div>
          )}
        </div>

        <div className="mt-2 flex min-h-[34px] items-center justify-between gap-2">
          <span className="gbc-box px-2.5 py-1 text-[13px] font-black" role="status">
            {prompt || "Walk with the D-pad, arrows/WASD, or tap where to go."}
          </span>
          <span className="hidden text-[11px] font-black sm:block" style={{ color: "#26330a" }}>
            Enter/Z: talk · Esc/X: menu
          </span>
        </div>

        {/* GBC controls: D-pad left, A/B right */}
        <div className="mt-1 flex items-end justify-between gap-2 pb-1">
          <div className="relative" style={{ width: 156, height: 156 }} aria-label="Movement D-pad">
            {dpad("up", "Move up", "▲", { position: "absolute", left: 52, top: 0 })}
            {dpad("left", "Move left", "◀", { position: "absolute", left: 0, top: 52 })}
            {dpad("right", "Move right", "▶", { position: "absolute", left: 104, top: 52 })}
            {dpad("down", "Move down", "▼", { position: "absolute", left: 52, top: 104 })}
            <span aria-hidden="true" style={{
              position: "absolute", left: 52, top: 52, width: 52, height: 52,
              background: "linear-gradient(180deg,#ffffff,#f3e9c8)", border: "3px solid #1b2340",
            }} />
          </div>
          <div className="flex items-end gap-3 pb-2 pr-1">
            <div className="text-center">
              <button type="button" aria-label="B button: menu or cancel" onClick={pressB}
                className="gbc-btn"
                style={{ width: 58, height: 58, borderRadius: "50%", padding: 0, fontSize: 18, background: "linear-gradient(180deg,#f26d8d,#ef476f)", color: "#fff" }}>B</button>
              <div className="text-[10px] font-black" style={{ color: "#26330a" }}>MENU</div>
            </div>
            <div className="text-center" style={{ marginBottom: 26 }}>
              <button type="button" aria-label="A button: talk, read, enter" onClick={pressA}
                className="gbc-btn"
                style={{ width: 64, height: 64, borderRadius: "50%", padding: 0, fontSize: 20, background: "linear-gradient(180deg,#ffe873,#ffd60a)" }}>A</button>
              <div className="text-[10px] font-black" style={{ color: "#26330a" }}>TALK / ENTER</div>
            </div>
          </div>
        </div>
      </div>
      <p className="mt-2 text-center text-xs font-bold text-white/85">
        {p.city === "emberloft"
          ? "Walk into a door to enter. Ashenmere Roost Club north (Pippa, Dario, Juno, then Master Aurelia), Kiln & Feather west for Ashenmere Packs, Roost Hall east, and Captain June's free lift at the south platform."
          : p.city === "stillfist"
          ? "Walk into a door to enter. Stillfist Tower north (two masters, one Open Palm Medal), Mind & Muscle west for Warhaven Packs, Lyceum Hall east, and Captain June's free return ferry at the south dock."
          : p.city === "harbor"
          ? "Walk into a door to enter. The Oreholm Tide Club is north, the boardwalk west walks back to Kingsport, and Captain June's ferry at the pier sails to Warhaven Sanctuary with both island medals."
          : p.storyStage < 6
            ? "Your house is southwest if you need Mother or your PC. The Master Aldric's Hall is northwest — red roof."
            : "Walk into a door to enter. The main street east walks to Oreholm Harbour and the Oreholm Tide Club; Milo by the Packwright duels for a pack + tokens, and Granny Bea by the pond has a welcome gift."}
      </p>
    </div>
  );
}

function clamp(v: number, lo: number, hi: number) { return Math.max(lo, Math.min(hi, v)); }

// Deterministic per-tile decor hash.
function hash(x: number, y: number) {
  let h = (x * 374761393 + y * 668265263) | 0;
  h = (h ^ (h >> 13)) | 0;
  h = Math.imul(h, 1274126177);
  return ((h ^ (h >> 16)) >>> 0) / 4294967295;
}

interface WorldState {
  px: number; py: number; tx: number; ty: number; facing: Facing;
  frame: number; moving: boolean; npcs: NpcState[];
}

// ---- Rendering ----
// Two layers. Background: the static town (ground, paths, flowers,
// fences, sign posts, buildings) painted once into an offscreen
// canvas at STATIC_SCALE; each paint is one drawImage slice of it
// at the tier's background scale, plus the pond shimmer in Full.
// Overlay: sign plaques, trees, character sprites, name tags, and
// shadows blitted from SPRITE_SCALE pre-renders onto a canvas
// matched to display resolution — crisp at every tier, so lite
// background resolution can never smear characters or text.
const STATIC_SCALE = 2;
const SPRITE_SCALE = 4;
const staticCache = new Map<string, HTMLCanvasElement>();

function renderStatic(medal: boolean, harborMedal: boolean, stillfistMedal = false, emberMedal = false): HTMLCanvasElement {
  const city = activeCity;
  const braziersLit = [1, 2, 3].filter((n) => currentProps.questFlags?.[`brazier${n}`]).length;
  const cacheKey = `${city.id}|${medal}|${harborMedal}|${stillfistMedal}|${emberMedal}|${braziersLit}`;
  const cached = staticCache.get(cacheKey);
  if (cached) return cached;
  const c = document.createElement("canvas");
  c.width = MAP_W * TILE * STATIC_SCALE;
  c.height = MAP_H * TILE * STATIC_SCALE;
  const ctx = c.getContext("2d") as CanvasRenderingContext2D;
  ctx.scale(STATIC_SCALE, STATIC_SCALE);
  // Ground.
  for (let y = 0; y < MAP_H; y++) {
    for (let x = 0; x < MAP_W; x++) {
      const px = x * TILE, py = y * TILE, k = key(x, y);
      const T = city.terrain;
      if (T.water.has(k)) {
        ctx.fillStyle = city.id === "emberloft" ? ((x + y) % 2 ? "#e4572e" : "#c1121f") : city.id === "stillfist" ? ((x + y) % 2 ? "#2a7f8f" : "#3599a8") : city.id === "harbor" ? ((x + y) % 2 ? "#1b7fc1" : "#2196d3") : ((x + y) % 2 ? "#2e9fd8" : "#35aede");
        ctx.fillRect(px, py, TILE, TILE);
        continue;
      }
      ctx.fillStyle = T.sand.has(k)
        ? city.id === "emberloft" ? ((x + y) % 2 ? "#cbb9a0" : "#bfae94") : city.id === "stillfist" ? ((x + y) % 2 ? "#e8dfc8" : "#ded2b4") : ((x + y) % 2 ? "#f2d492" : "#eccd85")
        : city.id === "emberloft"
          ? ((x + y) % 2 ? "#9aa86b" : "#8f9c5f")
        : city.id === "stillfist"
          ? ((x + y) % 2 ? "#7fae7a" : "#74a26e")
        : city.id === "harbor"
          ? ((x + y) % 2 ? "#7ec850" : "#74bd47")
          : ((x + y) % 2 ? "#63c274" : "#58b368");
      ctx.fillRect(px, py, TILE, TILE);
      if (city.id === "stillfist" && T.sand.has(k) && !T.path.has(k) && !T.water.has(k)) {
        ctx.strokeStyle = "rgba(150,130,90,.55)";
        ctx.lineWidth = 1.4;
        for (let i = 0; i < 3; i++) {
          ctx.beginPath();
          ctx.arc(px + 16, py + 16, 5 + i * 5, Math.PI * 0.15, Math.PI * 0.85);
          ctx.stroke();
        }
      }
      if (T.dock.has(k)) {
        // Pier planks over the sea.
        ctx.fillStyle = "#a9743f";
        ctx.fillRect(px, py, TILE, TILE);
        ctx.fillStyle = "#c98d54";
        for (let i = 0; i < 4; i++) ctx.fillRect(px + 1, py + i * 8 + 1, TILE - 2, 6);
        ctx.strokeStyle = "rgba(90,58,34,.7)";
        ctx.lineWidth = 1;
        ctx.strokeRect(px + 0.5, py + 0.5, TILE - 1, TILE - 1);
      } else if (T.path.has(k)) {
        ctx.fillStyle = city.id === "harbor" ? "#c98d54" : city.id === "stillfist" ? "#b8ab8f" : city.id === "emberloft" ? "#a89a86" : "#e3c98f";
        ctx.fillRect(px, py, TILE, TILE);
        ctx.fillStyle = "#d4b678";
        const h = hash(x, y);
        ctx.fillRect(px + 4 + h * 18, py + 6 + h * 14, 5, 3);
        ctx.fillRect(px + 18 - h * 10, py + 20 - h * 8, 4, 3);
        ctx.strokeStyle = "rgba(160,125,70,.5)";
        ctx.lineWidth = 1;
        ctx.strokeRect(px + 0.5, py + 0.5, TILE - 1, TILE - 1);
      } else if (T.flowers.has(k)) {
        const colors = city.id === "emberloft" ? ["#f4842c", "#e4572e", "#ffd60a", "#ffffff"] : ["#f28ba0", "#ffd60a", "#ffffff", "#c77dff"];
        for (let i = 0; i < 5; i++) {
          const h = hash(x * 7 + i, y * 13 + i);
          const fx = px + 5 + h * 22, fy = py + 5 + hash(x + i, y * 3 + i) * 22;
          ctx.fillStyle = "#2e7d4f";
          ctx.fillRect(fx - 1, fy + 2, 2, 5);
          ctx.fillStyle = colors[(x + y + i) % colors.length] as string;
          ctx.beginPath(); ctx.arc(fx, fy, 3, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = "#fff3a6";
          ctx.beginPath(); ctx.arc(fx, fy, 1.3, 0, Math.PI * 2); ctx.fill();
        }
      } else {
        const h = hash(x, y);
        if (h > 0.45) {
          ctx.strokeStyle = "#3d9e4d";
          ctx.lineWidth = 2;
          const legendaryDeed = px + 6 + h * 18, gy = py + 24;
          ctx.beginPath();
          ctx.moveTo(legendaryDeed, gy); ctx.lineTo(legendaryDeed - 3, gy - 7);
          ctx.moveTo(legendaryDeed + 4, gy); ctx.lineTo(legendaryDeed + 4, gy - 9);
          ctx.moveTo(legendaryDeed + 8, gy); ctx.lineTo(legendaryDeed + 11, gy - 7);
          ctx.stroke();
        }
      }
    }
  }
  // Town fences: single edge-aligned segments (fenceSegments,
  // shared with iso) — one clean line per run, corners joined,
  // gate posts at openings. The old per-tile horizontal rails
  // stacked into ladders on vertical runs. Other cities keep
  // the legacy per-tile paint (their "fences" are pier rails /
  // blocked prop blocks, not fence runs).
  if (city.id === "town") {
    for (const seg of fenceSegments(city.terrain.fences, MAP_W, MAP_H)) {
      const ax = seg.a.x * TILE, ay = seg.a.y * TILE;
      const bx = seg.b.x * TILE, by = seg.b.y * TILE;
      ctx.strokeStyle = "#1b2340";
      ctx.lineWidth = 1.6;
      // Rails offset either side of the segment line, pickets
      // across it — orientation follows the run axis.
      for (const off of [-4, 4]) {
        ctx.fillStyle = "#c98d54";
        if (seg.axis === "h") {
          ctx.fillRect(ax, ay + off - 2, TILE, 4);
          ctx.strokeRect(ax, ay + off - 2, TILE, 4);
        } else {
          ctx.fillRect(ax + off - 2, ay, 4, TILE);
          ctx.strokeRect(ax + off - 2, ay, 4, TILE);
        }
      }
      ctx.fillStyle = "#fdf6df";
      for (let i = 1; i < 4; i++) {
        const px = ax + (bx - ax) * i / 4, py = ay + (by - ay) * i / 4;
        ctx.fillRect(px - 2.5, py - 7, 5, 14);
        ctx.strokeRect(px - 2.5, py - 7, 5, 14);
      }
      const post = (px: number, py: number, gate: boolean) => {
        const h = gate ? 20 : 15;
        ctx.fillStyle = "#a9743f";
        ctx.fillRect(px - 3, py - h / 2, 6, h);
        ctx.strokeRect(px - 3, py - h / 2, 6, h);
        ctx.fillStyle = gate ? "#ffd60a" : "#c98d54";
        ctx.beginPath();
        ctx.arc(px, py - h / 2 - 2.5, gate ? 3.6 : 2.8, 0, Math.PI * 2);
        ctx.fill(); ctx.stroke();
      };
      post(ax, ay, seg.endA);
      post(bx, by, seg.endB);
    }
  }
  // Fences (non-town legacy) + signs.
  for (let y = 0; y < MAP_H; y++) {
    for (let x = 0; x < MAP_W; x++) {
      const px = x * TILE, py = y * TILE, k = key(x, y);
      if (city.id !== "town" && city.terrain.fences.has(k)) {
        ctx.fillStyle = "#c98d54";
        ctx.strokeStyle = "#1b2340";
        ctx.lineWidth = 1.6;
        ctx.fillRect(px, py + 12, TILE, 5); ctx.strokeRect(px, py + 12, TILE, 5);
        ctx.fillRect(px, py + 21, TILE, 5); ctx.strokeRect(px, py + 21, TILE, 5);
        ctx.fillStyle = "#a9743f";
        ctx.fillRect(px + 4, py + 7, 6, 20); ctx.strokeRect(px + 4, py + 7, 6, 20);
        ctx.fillRect(px + 22, py + 7, 6, 20); ctx.strokeRect(px + 22, py + 7, 6, 20);
      }
      if (city.signs[k]) {
        ctx.fillStyle = "#7a4a21";
        ctx.strokeStyle = "#1b2340";
        ctx.lineWidth = 1.6;
        ctx.fillRect(px + 13, py + 14, 6, 16); ctx.strokeRect(px + 13, py + 14, 6, 16);
        ctx.fillStyle = "#f3e9c8";
        ctx.fillRect(px + 3, py + 3, 26, 15); ctx.strokeRect(px + 3, py + 3, 26, 15);
        ctx.fillStyle = "#1b2340";
        ctx.fillRect(px + 7, py + 7, 18, 2.4);
        ctx.fillRect(px + 7, py + 11.5, 13, 2.4);
      }
    }
  }
  // District-exit chevrons on the path tiles at the map edge,
  // pointing the way across the island.
  for (const ex of city.exits) {
    const px = ex.x * TILE, py = ex.y * TILE;
    const dir = ex.to === "harbor" ? 1 : -1;
    ctx.strokeStyle = "#b8860b";
    ctx.lineWidth = 4;
    ctx.lineCap = "round";
    for (const off of [-7, 3]) {
      ctx.beginPath();
      ctx.moveTo(px + 16 - dir * 6 + off * dir, py + 7);
      ctx.lineTo(px + 16 + dir * 6 + off * dir, py + 16);
      ctx.lineTo(px + 16 - dir * 6 + off * dir, py + 25);
      ctx.stroke();
    }
  }
  if (city.id === "harbor") drawHarborProps(ctx);
  if (city.id === "stillfist") drawStillfistProps(ctx);
  if (city.id === "emberloft") drawAshenmereProps(ctx, emberMedal);
  for (const b of city.buildings) {
    drawBuilding(ctx, b, b.dest === "harborClub" ? harborMedal : b.dest === "stillfistClub" ? stillfistMedal : b.dest === "emberloftClub" ? emberMedal : medal);
  }
  if (city.id === "town") drawClassicTownProps(ctx);
  staticCache.set(cacheKey, c);
  return c;
}

// Character sprites are vector-drawn once per character/direction/
// walk-frame at SPRITE_SCALE (128x144), then blitted down to display
// size on the overlay — crisp, never re-vectored per paint. Keyed
// by stable id, not a JSON.stringify of the appearance per paint.
// Classic sprites key on dir + walk frame (1..16 front/back,
// 1..24 profile), or dir + quantized idle breathing step +
// blink, so per character the cache holds at most
// 2x(16+16) + 2x(24+16) = 144 entries;
// the whole cache is bounded with oldest-first eviction.
const spriteCache = new Map<string, HTMLCanvasElement>();
const SPRITE_CACHE_MAX = 768;
function spriteFor(
  id: string, a: Appearance, dir: Facing, frame: number, pose?: IsoPose,
  idle?: ClassicIdleOptions,
): HTMLCanvasElement {
  const k = pose ? `${id}|${poseCacheKey(pose)}`
    : `${id}|${classicSpriteCacheKey(dir, frame, idle)}`;
  let c = spriteCache.get(k);
  if (!c) {
    c = document.createElement("canvas");
    c.width = 32 * SPRITE_SCALE;
    c.height = 36 * SPRITE_SCALE;
    const ctx = c.getContext("2d") as CanvasRenderingContext2D;
    ctx.scale(SPRITE_SCALE, SPRITE_SCALE);
    if (pose) {
      // Draw the quantized breathing step the key promises, so a
      // cached idle frame never depends on which paint made it.
      const p: AnimPose = pose.frame >= 0
        ? pose
        : { ...pose, idlePhase: quantizeIdlePhase(pose.idlePhase) };
      drawDuelistPose(ctx, a, p.dir8, p);
    } else {
      // Quantized breath so a cached idle frame never depends on
      // which paint created it.
      const qIdle = idle && frame === 0
        ? { ...idle, idlePhase: Math.round(idle.idlePhase * 8) / 8 }
        : idle;
      drawDuelist(ctx, a, dir, frame, qIdle);
    }
    spriteCache.set(k, c);
    while (spriteCache.size > SPRITE_CACHE_MAX) {
      const oldest = spriteCache.keys().next().value;
      if (oldest === undefined) break;
      spriteCache.delete(oldest);
    }
  }
  return c;
}

// Background paint: one slice of the pre-rendered town (rendered
// at STATIC_SCALE, sliced at the tier's background scale) plus the
// pond shimmer patch in Full mode. `scale` is the tier's
// background-resolution factor; coordinates stay in logical 32px
// tiles. Characters/text never touch this canvas, so a low
// background tier can never smear them.
function drawBackground(
  canvas: HTMLCanvasElement, w: WorldState, now: number, scale: number, animated: boolean,
) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const p = currentProps;
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  // Integer-snapped camera: no sub-pixel resampling of the town.
  const camPx = Math.round(clamp(w.px + 0.5 - VIEW_W / 2, 0, MAP_W - VIEW_W) * TILE);
  const camPy = Math.round(clamp(w.py + 0.5 - VIEW_H / 2, 0, MAP_H - VIEW_H) * TILE);
  ctx.drawImage(
    renderStatic(p.medal, p.harborMedal, p.stillfistMedal ?? false, p.emberMedal ?? false),
    camPx * STATIC_SCALE, camPy * STATIC_SCALE,
    VIEW_W * TILE * STATIC_SCALE, VIEW_H * TILE * STATIC_SCALE,
    0, 0, VIEW_W * TILE, VIEW_H * TILE,
  );
  // Pond shimmer: pre-rendered patch, frame swapped at most once a
  // second in Full mode (static frame otherwise), only on screen.
  const x0 = Math.floor(camPx / TILE), x1 = x0 + VIEW_W;
  const y0 = Math.floor(camPy / TILE), y1 = y0 + VIEW_H;
  if (activeCity.id === "town" && x1 >= 8 && x0 <= 13 && y1 >= 15 && y0 <= 18) {
    const frame = animated ? Math.floor(now / 1000) % 3 : 0;
    ctx.save();
    ctx.translate(-camPx, -camPy);
    ctx.drawImage(pondPatch(frame), 8 * TILE, 15 * TILE);
    ctx.restore();
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
}

// Overlay paint: building sign plaques, trees, character sprites,
// name tags, shadows — all blitted from 4x pre-rendered sources
// onto a canvas matched to display resolution, so they stay crisp
// at every quality tier. No vector paths or text rasterize here.
const entScratch: { py: number; npc: NpcState | null }[] = [];
let playerAppearanceCache: { id: string; appearance: Appearance } | null = null;
let playerTagCache: { name: string; tag: HTMLCanvasElement } | null = null;

function drawForeground(canvas: HTMLCanvasElement, w: WorldState, nowMs: number) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const p = currentProps;
  const scale = fitOverlayCanvas(canvas, VIEW_W * TILE, VIEW_H * TILE);
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  ctx.clearRect(0, 0, VIEW_W * TILE, VIEW_H * TILE);
  const camPx = Math.round(clamp(w.px + 0.5 - VIEW_W / 2, 0, MAP_W - VIEW_W) * TILE);
  const camPy = Math.round(clamp(w.py + 0.5 - VIEW_H / 2, 0, MAP_H - VIEW_H) * TILE);
  ctx.save();
  ctx.translate(-camPx, -camPy);
  const x0 = Math.max(0, Math.floor(camPx / TILE) - 1);
  const x1 = Math.min(MAP_W - 1, Math.ceil(camPx / TILE + VIEW_W) + 1);
  const y0 = Math.max(0, Math.floor(camPy / TILE) - 1);
  const y1 = Math.min(MAP_H - 1, Math.ceil(camPy / TILE + VIEW_H) + 1);

  // Crisp building sign plaques (text lives here, not on the
  // low-res background).
  for (const b of curBuildings()) {
    if (b.x + b.w < x0 || b.x > x1 || b.y + b.h < y0 || b.y > y1) continue;
    const signY = b.y * TILE + TILE * 1.15 + 3;
    ctx.drawImage(signSprite(b), b.x * TILE + 8, signY, b.w * TILE - 16, 17);
  }

  // Entities + trees, y-sorted so characters pass behind canopies.
  // Row loop over the precomputed tree list: no per-paint string
  // keys or allocations. Offscreen NPCs never paint.
  entScratch.length = 0;
  for (const npc of w.npcs) {
    if (npc.px < x0 - 1 || npc.px > x1 + 1 || npc.py < y0 - 1 || npc.py > y1 + 1) continue;
    entScratch.push({ py: npc.py, npc });
  }
  entScratch.push({ py: w.py, npc: null });
  entScratch.sort((a, b) => a.py - b.py);
  let ei = 0;
  const paintEnt = (e: { py: number; npc: NpcState | null }) => {
    if (e.npc) {
      const npc = e.npc;
      ctx.drawImage(shadowSprite(), Math.round(npc.px * TILE + 5), Math.round(npc.py * TILE + 25), 22, 8);
      const s2 = npc.def.scale ?? 1;
      const wpx = 30 * s2;
      ctx.drawImage(
        spriteFor(npc.def.id, npc.def.appearance, npc.facing,
          npc.moving ? npc.frame : 0, undefined,
          npc.moving ? undefined : classicIdlePoseAt(nowMs, npc.def.id)),
        Math.round(npc.px * TILE + (TILE - wpx) / 2),
        Math.round(npc.py * TILE + TILE - wpx * 1.125 + 2),
        wpx, wpx * 36 / 32,
      );
      if (!npc.tag) npc.tag = nameTagSprite(npc.def.name, false);
      const tw = npc.tag.width / SPRITE_SCALE;
      ctx.drawImage(npc.tag, Math.round(npc.px * TILE + 16 - tw / 2), Math.round(npc.py * TILE - 13), tw, 11);
    } else {
      ctx.drawImage(shadowSprite(), Math.round(w.px * TILE + 5), Math.round(w.py * TILE + 25), 22, 8);
      if (!playerAppearanceCache || playerAppearanceCache.id !== p.character) {
        playerAppearanceCache = { id: p.character, appearance: characterById(p.character).appearance };
      }
      ctx.drawImage(
        spriteFor(`player:${p.character}`, playerAppearanceCache.appearance,
          w.facing, w.moving ? w.frame : 0, undefined,
          w.moving ? undefined : classicIdlePoseAt(nowMs, "player")),
        Math.round(w.px * TILE + 1), Math.round(w.py * TILE - 4), 30, 30 * 36 / 32,
      );
      if (!playerTagCache || playerTagCache.name !== p.playerName) {
        playerTagCache = { name: p.playerName, tag: nameTagSprite(p.playerName, true) };
      }
      const tw = playerTagCache.tag.width / SPRITE_SCALE;
      ctx.drawImage(playerTagCache.tag, Math.round(w.px * TILE + 16 - tw / 2), Math.round(w.py * TILE - 13), tw, 11);
    }
  };
  for (let ty = y0; ty <= y1; ty++) {
    // Entity paints before this row's trees iff its feet are above
    // the row (py < ty); standing in the row, canopy overlaps it.
    while (ei < entScratch.length && (entScratch[ei] as { py: number }).py < ty) {
      paintEnt(entScratch[ei++] as { py: number; npc: NpcState | null });
    }
    for (const t of activeCity.treeRows[ty] ?? []) {
      if (t.x < x0 || t.x > x1) continue;
      ctx.drawImage(activeCity.id === "harbor" ? palmSprite(t.apples) : treeSprite(t.apples), t.x * TILE, ty * TILE - 3, TILE, TILE + 3);
    }
  }
  while (ei < entScratch.length) paintEnt(entScratch[ei++] as { py: number; npc: NpcState | null });

  ctx.restore();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
}

// draw() needs the latest props without re-creating the loop.
let currentProps: OverworldProps = {
  city: "town", harborMedal: false, onTravel: () => {},
  playerName: "Ally", character: "ace", medal: false, memberWins: 0,
  giftClaimed: false, miloRewardUntil: 0, storyStage: 6,
  stats: { wins: 0, cards: 0, unique: 0, packs: 0, unopenedPacks: 0, tokens: 0 },
  spawn: { x: 4, y: 13, facing: "down" },
  onEnter: () => {}, onNavigate: () => {}, onDuelMilo: () => {},
  onClaimGift: () => {}, onSavePosition: () => {},
};

// ---- Pre-rendered overlay sprites (shadow, name tag, tree, sign) ----
// All drawn at SPRITE_SCALE and blitted down to logical size on the
// display-resolution overlay, so edges and text stay crisp.
let shadowCanvas: HTMLCanvasElement | null = null;
function shadowSprite(): HTMLCanvasElement {
  if (!shadowCanvas) {
    shadowCanvas = document.createElement("canvas");
    shadowCanvas.width = 22 * SPRITE_SCALE;
    shadowCanvas.height = 8 * SPRITE_SCALE;
    const ctx = shadowCanvas.getContext("2d") as CanvasRenderingContext2D;
    ctx.scale(SPRITE_SCALE, SPRITE_SCALE);
    ctx.fillStyle = "rgba(20,60,30,.35)";
    ctx.beginPath();
    ctx.ellipse(11, 4, 11, 4, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  return shadowCanvas;
}

function nameTagSprite(name: string, isPlayer: boolean): HTMLCanvasElement {
  const measure = document.createElement("canvas").getContext("2d") as CanvasRenderingContext2D;
  measure.font = "900 8.5px Verdana, sans-serif";
  const w = Math.ceil(measure.measureText(name).width + 8);
  const c = document.createElement("canvas");
  c.width = w * SPRITE_SCALE;
  c.height = 11 * SPRITE_SCALE;
  const ctx = c.getContext("2d") as CanvasRenderingContext2D;
  ctx.scale(SPRITE_SCALE, SPRITE_SCALE);
  ctx.fillStyle = isPlayer ? "#ffd60a" : "rgba(253,246,223,.92)";
  ctx.strokeStyle = "#1b2340";
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.roundRect(0.7, 0.7, w - 1.4, 9.6, 3);
  ctx.fill(); ctx.stroke();
  ctx.font = "900 8.5px Verdana, sans-serif";
  ctx.fillStyle = "#1b2340";
  ctx.textAlign = "center";
  ctx.fillText(name, w / 2, 8.5);
  return c;
}

const treeCache = new Map<boolean, HTMLCanvasElement>();
function treeSprite(apples: boolean): HTMLCanvasElement {
  let c = treeCache.get(apples);
  if (!c) {
    c = document.createElement("canvas");
    c.width = TILE * SPRITE_SCALE;
    c.height = (TILE + 3) * SPRITE_SCALE; // canopy pokes 3px above the tile
    const ctx = c.getContext("2d") as CanvasRenderingContext2D;
    ctx.scale(SPRITE_SCALE, SPRITE_SCALE);
    const py = 3;
    ctx.fillStyle = "#7a4a21";
    ctx.strokeStyle = "#1b2340";
    ctx.lineWidth = 1.8;
    ctx.fillRect(13, py + 20, 7, 12);
    ctx.strokeRect(13, py + 20, 7, 12);
    const layers: [number, number, number, number, string][] = [
      [2, 10, 28, 15, "#2e9e5b"],
      [6, 3, 20, 12, "#35b567"],
      [10, -3, 12, 10, "#7fd6a4"],
    ];
    for (const [lx, ly, lw, lh, color] of layers) {
      ctx.fillStyle = color;
      ctx.fillRect(lx, py + ly, lw, lh);
      ctx.strokeRect(lx, py + ly, lw, lh);
    }
    if (apples) {
      ctx.fillStyle = "#d93a3a";
      ctx.beginPath(); ctx.arc(10, py + 15, 2.6, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(22, py + 11, 2.6, 0, Math.PI * 2); ctx.fill();
    }
    treeCache.set(apples, c);
  }
  return c;
}

// Building sign plaque with its name, pre-rendered at SPRITE_SCALE
// for the overlay. The background keeps only the blank plaque.
const signCache = new Map<string, HTMLCanvasElement>();
function signSprite(b: Building): HTMLCanvasElement {
  let c = signCache.get(`${activeCity.id}:${b.dest}:${b.sign}`);
  if (!c) {
    const pw = b.w * TILE;
    c = document.createElement("canvas");
    c.width = (pw - 16) * SPRITE_SCALE;
    c.height = 17 * SPRITE_SCALE;
    const ctx = c.getContext("2d") as CanvasRenderingContext2D;
    ctx.scale(SPRITE_SCALE, SPRITE_SCALE);
    ctx.fillStyle = "#fdf6df";
    ctx.strokeStyle = "#1b2340";
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.roundRect(0, 0, pw - 16, 17, 4);
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = "#1b2340";
    let fontSize = 12.5;
    ctx.font = `900 ${fontSize}px Verdana, sans-serif`;
    while (ctx.measureText(b.sign).width > pw - 26 && fontSize > 7) {
      fontSize -= 0.5;
      ctx.font = `900 ${fontSize}px Verdana, sans-serif`;
    }
    ctx.textAlign = "center";
    ctx.fillText(b.sign, (pw - 16) / 2, 13);
    signCache.set(`${activeCity.id}:${b.dest}:${b.sign}`, c);
  }
  return c;
}

// Pond shimmer patch (tiles x8-13, y15-18), 3 phase frames.
const pondCache: (HTMLCanvasElement | null)[] = [null, null, null];
function pondPatch(frame: number): HTMLCanvasElement {
  let c = pondCache[frame] ?? null;
  if (!c) {
    c = document.createElement("canvas");
    c.width = 6 * TILE;
    c.height = 4 * TILE;
    const ctx = c.getContext("2d") as CanvasRenderingContext2D;
    ctx.strokeStyle = "rgba(255,255,255,.75)";
    ctx.lineWidth = 2;
    for (let y = 15; y <= 18; y++) {
      for (let x = 8; x <= 13; x++) {
        if (!CITIES.town.terrain.water.has(key(x, y))) continue;
        const px = (x - 8) * TILE, py = (y - 15) * TILE;
        const off = Math.sin(frame * 2.1 + x * 1.7 + y) * 3;
        ctx.beginPath();
        ctx.moveTo(px + 5 + off, py + 11); ctx.lineTo(px + 15 + off, py + 11);
        ctx.moveTo(px + 17 - off, py + 22); ctx.lineTo(px + 27 - off, py + 22);
        ctx.stroke();
      }
    }
    pondCache[frame] = c;
  }
  return c;
}



// Classic view of the shared solid-prop registry: every blocked
// prop tile is visibly occupied in both views (same physical
// town), drawn in the flat GBC style. Ground decor (flowers,
// grass) is not in the registry and stays walkable.
function drawClassicTownProps(ctx: CanvasRenderingContext2D) {
  const ink = "#1b2340";
  const box = (x: number, y: number, w: number, h: number, fill: string) => {
    ctx.fillStyle = fill; ctx.strokeStyle = ink; ctx.lineWidth = 1.8;
    ctx.fillRect(x, y, w, h); ctx.strokeRect(x, y, w, h);
  };
  const ellipse = (x: number, y: number, rx: number, ry: number, fill: string) => {
    ctx.fillStyle = fill; ctx.strokeStyle = ink; ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();
  };
  const card = (x: number, y: number, fill: string) => {
    box(x - 6, y - 9, 12, 18, fill);
    ctx.fillStyle = "#ffd60a";
    ctx.beginPath(); ctx.arc(x, y - 2, 3.2, 0, Math.PI * 2); ctx.fill();
  };
  for (const prop of TOWN_SOLID_PROPS as readonly TownSolidProp[]) {
    const px = prop.x * TILE, py = prop.y * TILE;
    const cx = px + TILE / 2, cy = py + TILE / 2;
    switch (prop.kind) {
      case "fountain":
        ellipse(cx, cy + 7, 15, 8, "#c9b896");
        ellipse(cx, cy + 5, 12, 6, "#27a8d8");
        box(cx - 3, cy - 8, 6, 13, "#b8ab90");
        card(cx, cy - 13, "#4361ee");
        break;
      case "statue":
        box(px + 6, py + 22, 20, 7, "#b8ab90");
        box(px + 10, py + 15, 12, 8, "#c9b896");
        card(cx, py + 8, "#2d6a4f");
        break;
      case "lamp":
        box(cx - 2, py + 10, 4, 20, "#33415c");
        box(cx - 6, py - 2, 12, 13, "#ffd98a");
        ctx.fillStyle = "#33415c";
        ctx.beginPath();
        ctx.moveTo(cx - 8, py - 2); ctx.lineTo(cx + 8, py - 2); ctx.lineTo(cx, py - 9);
        ctx.closePath(); ctx.fill(); ctx.strokeStyle = ink; ctx.stroke();
        break;
      case "bench":
        box(px + 3, py + 8, 26, 5, "#c98d54");
        box(px + 3, py + 17, 26, 6, "#b57e46");
        box(px + 5, py + 23, 4, 7, "#7a4a21");
        box(px + 23, py + 23, 4, 7, "#7a4a21");
        break;
      case "crate":
        box(px + 5, py + 8, 22, 21, "#c98d54");
        ctx.strokeStyle = "rgba(93,55,23,.8)"; ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(px + 5, py + 8); ctx.lineTo(px + 27, py + 29);
        ctx.moveTo(px + 27, py + 8); ctx.lineTo(px + 5, py + 29);
        ctx.stroke();
        break;
      case "barrel":
        ellipse(cx, cy + 2, 10, 13, "#a9743f");
        ellipse(cx, py + 8, 10, 4, "#c98d54");
        ctx.strokeStyle = "#5d3717"; ctx.lineWidth = 2.4;
        ctx.beginPath(); ctx.moveTo(px + 7, py + 17); ctx.lineTo(px + 25, py + 17); ctx.stroke();
        break;
      case "pot":
        box(px + 8, py + 18, 16, 11, "#c96f4a");
        ellipse(cx, py + 13, 11, 8, "#359e55");
        ctx.fillStyle = "#f28ba0";
        ctx.beginPath(); ctx.arc(cx - 5, py + 10, 2.6, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(cx + 6, py + 14, 2.6, 0, Math.PI * 2); ctx.fill();
        break;
      case "hedge":
        ellipse(cx - 7, cy + 4, 10, 9, "#2e8b4a");
        ellipse(cx + 7, cy + 4, 10, 9, "#359e55");
        ellipse(cx, cy - 3, 11, 9, "#47ad58");
        break;
      case "packStand":
        box(px + 4, py + 7, 24, 23, "#8a5a33");
        for (let i = 0; i < 3; i++) {
          card(px + 10 + i * 7, py + 15, ["#d93a3a", "#4361ee", "#ffd60a"][i] as string);
        }
        break;
      case "mailbox":
        box(cx - 2, py + 15, 4, 15, "#7a4a21");
        box(px + 6, py + 5, 20, 12, "#4361ee");
        ctx.fillStyle = "#ffd60a";
        ctx.fillRect(px + 21, py + 1, 7, 5);
        break;
      case "hangingSign":
        box(cx - 2, py + 4, 4, 26, "#7a4a21");
        card(cx, py + 13, "#fdf6df");
        break;
    }
  }
}

// Boats moored at the pier + buoys, drawn on the static layer.
function drawHarborProps(ctx: CanvasRenderingContext2D) {
  const boat = (bx: number, by: number, hull: string, sail: string) => {
    const px = bx * TILE, py = by * TILE;
    ctx.strokeStyle = "#1b2340";
    ctx.lineWidth = 2.2;
    // Hull
    ctx.fillStyle = hull;
    ctx.beginPath();
    ctx.moveTo(px + 2, py + 20); ctx.lineTo(px + 62, py + 20);
    ctx.lineTo(px + 52, py + 32); ctx.lineTo(px + 12, py + 32);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    // Mast + sail
    ctx.fillStyle = "#7a4a21";
    ctx.fillRect(px + 30, py - 26, 4, 46);
    ctx.fillStyle = sail;
    ctx.beginPath();
    ctx.moveTo(px + 34, py - 24); ctx.lineTo(px + 34, py + 16); ctx.lineTo(px + 56, py + 16);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.moveTo(px + 30, py - 20); ctx.lineTo(px + 30, py + 16); ctx.lineTo(px + 12, py + 16);
    ctx.closePath(); ctx.fill(); ctx.stroke();
  };
  boat(9, 17, "#d93a3a", "#ffd60a");
  boat(18, 18, "#1565c0", "#ffffff");
  boat(4, 18, "#2e9e5b", "#ef476f");
  // Buoys
  for (const [bx, by] of [[7, 19], [21, 17], [26, 19]] as [number, number][]) {
    const px = bx * TILE + 16, py = by * TILE + 16;
    ctx.fillStyle = "#ef476f";
    ctx.strokeStyle = "#1b2340";
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(px, py, 7, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(px - 7, py - 2, 14, 4);
  }
}

const palmCache = new Map<boolean, HTMLCanvasElement>();
function palmSprite(coconuts: boolean): HTMLCanvasElement {
  let c = palmCache.get(coconuts);
  if (!c) {
    c = document.createElement("canvas");
    c.width = TILE * SPRITE_SCALE;
    c.height = (TILE + 3) * SPRITE_SCALE;
    const ctx = c.getContext("2d") as CanvasRenderingContext2D;
    ctx.scale(SPRITE_SCALE, SPRITE_SCALE);
    const py = 3;
    ctx.strokeStyle = "#1b2340";
    ctx.lineWidth = 1.8;
    ctx.fillStyle = "#a9743f";
    ctx.beginPath();
    ctx.moveTo(13, py + 32); ctx.quadraticCurveTo(15, py + 18, 19, py + 10);
    ctx.lineTo(24, py + 12); ctx.quadraticCurveTo(20, py + 20, 20, py + 32);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = "#2e9e5b";
    ctx.lineWidth = 4;
    ctx.lineCap = "round";
    for (const [ex, ey] of [[4, 4], [10, 0], [22, 0], [29, 5], [6, 10], [28, 11]] as [number, number][]) {
      ctx.beginPath();
      ctx.moveTo(21, py + 10);
      ctx.quadraticCurveTo((21 + ex) / 2, py + Math.min(ey, 6) - 2, ex, py + ey + 4);
      ctx.stroke();
    }
    if (coconuts) {
      ctx.fillStyle = "#7a4a21";
      ctx.beginPath(); ctx.arc(18, py + 13, 3, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(24, py + 13, 3, 0, Math.PI * 2); ctx.fill();
    }
    palmCache.set(coconuts, c);
  }
  return c;
}


// Stillfist props: meditation huts, training-yard posts, bell posts,
// and the four stance stones (pips hint the secret order).
function drawStillfistProps(ctx: CanvasRenderingContext2D) {
  const box = (x: number, y: number, w: number, h: number, fill: string) => {
    ctx.fillStyle = fill; ctx.strokeStyle = "#1b2340"; ctx.lineWidth = 1.8;
    ctx.fillRect(x, y, w, h); ctx.strokeRect(x, y, w, h);
  };
  // Meditation huts (west, tiles 2-5 x 14-15).
  for (const hx of [2, 4]) {
    box(hx * TILE + 2, 14 * TILE + 12, TILE * 2 - 4, TILE * 2 - 14, "#f3e9c8");
    ctx.fillStyle = "#7a3b1d"; ctx.strokeStyle = "#1b2340"; ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(hx * TILE - 2, 14 * TILE + 14);
    ctx.lineTo(hx * TILE + TILE, 14 * TILE - 8);
    ctx.lineTo(hx * TILE + TILE * 2 + 2, 14 * TILE + 14);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    box(hx * TILE + TILE - 7, 15 * TILE + 2, 14, 24, "#5a3a22");
  }
  // Training-yard posts + striking stones (east).
  for (const [x, y] of [[23,14],[26,14],[23,15],[26,15],[24,14],[25,15]] as [number,number][]) {
    box(x * TILE + 9, y * TILE + 4, 14, 26, "#8d99ae");
    ctx.fillStyle = "#c9d4e3";
    ctx.fillRect(x * TILE + 9, y * TILE + 4, 14, 6);
  }
  // Bell posts flanking the tower plaza.
  for (const bx of [11, 17]) {
    box(bx * TILE + 13, 6 * TILE + 2, 6, 28, "#7a4a21");
    ctx.fillStyle = "#ffd60a"; ctx.strokeStyle = "#1b2340"; ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(bx * TILE + 16, 6 * TILE + 12, 8, Math.PI, 0);
    ctx.lineTo(bx * TILE + 25, 6 * TILE + 20);
    ctx.lineTo(bx * TILE + 7, 6 * TILE + 20);
    ctx.closePath(); ctx.fill(); ctx.stroke();
  }
  // Stance stones: grey standing stones with order pips.
  for (const [k, n] of Object.entries(STANCE_STONES)) {
    const [x, y] = k.split(",").map(Number) as [number, number];
    ctx.fillStyle = "#8d99ae"; ctx.strokeStyle = "#1b2340"; ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(x * TILE + 16, y * TILE + 17, 11, 14, 0, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = "#5a6b7f";
    ctx.beginPath();
    ctx.ellipse(x * TILE + 12, y * TILE + 11, 5, 7, -0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#ffd60a";
    for (let i = 0; i < n; i++) {
      ctx.beginPath();
      ctx.arc(x * TILE + 16 + (i - (n - 1) / 2) * 7, y * TILE + 24, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}


// Ashenmere Heights props: kilns, perch rails, terrace braziers (flame
// grows when lit), the Ash Roost alcove, and the wind-sock post.
function drawAshenmereProps(ctx: CanvasRenderingContext2D, emberMedal: boolean) {
  const box = (x: number, y: number, w: number, h: number, fill: string) => {
    ctx.fillStyle = fill; ctx.strokeStyle = "#1b2340"; ctx.lineWidth = 1.8;
    ctx.fillRect(x, y, w, h); ctx.strokeRect(x, y, w, h);
  };
  // Kilns (west, tiles 2-5 x 14-15): brick domes + chimneys.
  for (const hx of [2, 4]) {
    box(hx * TILE + 2, 14 * TILE + 12, TILE * 2 - 4, TILE * 2 - 14, "#b5651d");
    ctx.fillStyle = "#7a3b1d"; ctx.strokeStyle = "#1b2340"; ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(hx * TILE + TILE, 14 * TILE + 14, TILE - 4, Math.PI, 0);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    box(hx * TILE + TILE + 8, 14 * TILE - 12, 10, 18, "#5a4632");
    ctx.fillStyle = "rgba(255,255,255,.75)";
    ctx.beginPath(); ctx.arc(hx * TILE + TILE + 13, 14 * TILE - 18, 5, 0, Math.PI * 2); ctx.fill();
    box(hx * TILE + TILE - 7, 15 * TILE + 2, 14, 24, "#3b2f2f");
    ctx.fillStyle = "#f4842c";
    ctx.beginPath(); ctx.arc(hx * TILE + TILE, 15 * TILE + 16, 4, 0, Math.PI * 2); ctx.fill();
  }
  // Perch rails (east): posts with horizontal rails.
  for (const [x, y] of [[23,14],[26,14],[23,15],[26,15],[24,14],[25,15]] as [number,number][]) {
    box(x * TILE + 13, y * TILE + 8, 6, 24, "#7a4a21");
    ctx.strokeStyle = "#5a3a22"; ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x * TILE + 2, y * TILE + 10);
    ctx.lineTo(x * TILE + 30, y * TILE + 10);
    ctx.stroke();
  }
  // Terrace braziers: stone bowl, flame when lit.
  for (const [k, n] of Object.entries(BRAZIERS)) {
    const [x, y] = k.split(",").map(Number) as [number, number];
    const lit = !!currentProps.questFlags?.[`brazier${n}`];
    box(x * TILE + 13, y * TILE + 18, 6, 12, "#5a4632");
    ctx.fillStyle = "#3b3b3b"; ctx.strokeStyle = "#1b2340"; ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(x * TILE + 6, y * TILE + 12);
    ctx.lineTo(x * TILE + 26, y * TILE + 12);
    ctx.lineTo(x * TILE + 21, y * TILE + 20);
    ctx.lineTo(x * TILE + 11, y * TILE + 20);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    if (lit) {
      ctx.fillStyle = "#f4842c";
      ctx.beginPath();
      ctx.moveTo(x * TILE + 16, y * TILE - 4);
      ctx.quadraticCurveTo(x * TILE + 23, y * TILE + 6, x * TILE + 20, y * TILE + 12);
      ctx.lineTo(x * TILE + 12, y * TILE + 12);
      ctx.quadraticCurveTo(x * TILE + 9, y * TILE + 6, x * TILE + 16, y * TILE - 4);
      ctx.fill();
      ctx.fillStyle = "#ffd60a";
      ctx.beginPath(); ctx.arc(x * TILE + 16, y * TILE + 9, 3, 0, Math.PI * 2); ctx.fill();
    } else {
      ctx.fillStyle = "#8d99ae";
      ctx.beginPath(); ctx.ellipse(x * TILE + 16, y * TILE + 12, 7, 2.5, 0, 0, Math.PI * 2); ctx.fill();
    }
  }
  // Ash Roost alcove behind the top brazier: dark arch, ember glow
  // once the medal is won.
  {
    const [x, y] = ASH_ROOST.split(",").map(Number) as [number, number];
    ctx.fillStyle = "#2b2b2b"; ctx.strokeStyle = "#1b2340"; ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x * TILE + 4, y * TILE + 30);
    ctx.lineTo(x * TILE + 4, y * TILE + 14);
    ctx.arc(x * TILE + 16, y * TILE + 14, 12, Math.PI, 0);
    ctx.lineTo(x * TILE + 28, y * TILE + 30);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    if (emberMedal) {
      ctx.fillStyle = "#f4842c";
      ctx.beginPath(); ctx.arc(x * TILE + 13, y * TILE + 16, 2.2, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(x * TILE + 19, y * TILE + 16, 2.2, 0, Math.PI * 2); ctx.fill();
    }
  }
  // Wind-sock post flanking the club plaza (east).
  box(17 * TILE + 13, 6 * TILE + 2, 6, 28, "#7a4a21");
  ctx.fillStyle = "#e4572e"; ctx.strokeStyle = "#1b2340"; ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(17 * TILE + 16, 6 * TILE + 2);
  ctx.lineTo(17 * TILE + 30, 6 * TILE + 6);
  ctx.lineTo(17 * TILE + 16, 6 * TILE + 10);
  ctx.closePath(); ctx.fill(); ctx.stroke();
}

function drawBuilding(ctx: CanvasRenderingContext2D, b: Building, medal: boolean) {
  const px = b.x * TILE, py = b.y * TILE, pw = b.w * TILE, ph = b.h * TILE;
  const roofH = TILE * 1.15;
  // Walls.
  ctx.fillStyle = b.wall;
  ctx.strokeStyle = "#1b2340";
  ctx.lineWidth = 2.6;
  ctx.fillRect(px + 3, py + roofH - 4, pw - 6, ph - roofH + 4);
  ctx.strokeRect(px + 3, py + roofH - 4, pw - 6, ph - roofH + 4);
  ctx.fillStyle = "rgba(0,0,0,.13)";
  ctx.fillRect(px + pw - 26, py + roofH - 4, 23, ph - roofH + 4);
  if (b.dest === "lighthouse") {
    ctx.fillStyle = "#d93a3a";
    for (let i = 0; i < 3; i++) ctx.fillRect(px + 3, py + roofH + 18 + i * 34, pw - 6, 15);
    ctx.fillStyle = "#fff3a6";
    ctx.strokeStyle = "#1b2340";
    ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.arc(px + pw / 2, py + 8, 10, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  }
  // Stepped gable roof.
  ctx.fillStyle = b.roof;
  ctx.beginPath();
  ctx.moveTo(px - 2, py + roofH);
  ctx.lineTo(px + pw / 2, py - 6);
  ctx.lineTo(px + pw + 2, py + roofH);
  ctx.closePath();
  ctx.fill(); ctx.stroke();
  ctx.fillStyle = "rgba(0,0,0,.18)";
  ctx.beginPath();
  ctx.moveTo(px + pw / 2, py - 6);
  ctx.lineTo(px + pw + 2, py + roofH);
  ctx.lineTo(px + pw - 22, py + roofH);
  ctx.lineTo(px + pw / 2, py + 8);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,.4)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(px + pw * 0.22, py + roofH * 0.62);
  ctx.lineTo(px + pw * 0.78, py + roofH * 0.62);
  ctx.stroke();
  // Blank sign plaque only — the name text renders crisp on the
  // overlay (signSprite), never on this low-res background.
  const signY = py + roofH + 3;
  ctx.fillStyle = "#fdf6df";
  ctx.strokeStyle = "#1b2340";
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.roundRect(px + 8, signY, pw - 16, 17, 4);
  ctx.fill(); ctx.stroke();
  // Windows (skip where the door is).
  const winY = py + ph - TILE - 14;
  for (let i = 0; i < b.w; i++) {
    const wx = px + i * TILE + 7;
    if (b.x + i === b.doorX) continue;
    ctx.fillStyle = "#fff3a6";
    ctx.strokeStyle = "#1b2340";
    ctx.lineWidth = 2;
    ctx.fillRect(wx, winY, 18, 18);
    ctx.strokeRect(wx, winY, 18, 18);
    ctx.beginPath();
    ctx.moveTo(wx + 9, winY); ctx.lineTo(wx + 9, winY + 18);
    ctx.moveTo(wx, winY + 9); ctx.lineTo(wx + 18, winY + 9);
    ctx.stroke();
    // Awning stripes for shop/center.
    if (b.dest === "shop" || b.dest === "center" || b.dest === "mindMuscle" || b.dest === "scrollHall" || b.dest === "kilnShop" || b.dest === "roostHall") {
      for (let s = 0; s < 3; s++) {
        ctx.fillStyle = s % 2 ? "#f8f7ee" : b.accent;
        ctx.fillRect(wx - 2 + s * 8, winY - 7, 8, 6);
        ctx.strokeRect(wx - 2 + s * 8, winY - 7, 8, 6);
      }
    }
  }
  if (b.h >= 5) {
    const rowY = signY + 30;
    for (let i = 0; i < b.w; i++) {
      const wx = px + i * TILE + 7;
      ctx.fillStyle = "#fff3a6";
      ctx.strokeStyle = "#1b2340";
      ctx.lineWidth = 2;
      ctx.fillRect(wx, rowY, 18, 18);
      ctx.strokeRect(wx, rowY, 18, 18);
      ctx.beginPath();
      ctx.moveTo(wx + 9, rowY); ctx.lineTo(wx + 9, rowY + 18);
      ctx.moveTo(wx, rowY + 9); ctx.lineTo(wx + 18, rowY + 9);
      ctx.stroke();
    }
    // Club banner between the window rows.
    ctx.fillStyle = b.accent;
    ctx.fillRect(px + 14, rowY + 24, pw - 28, 7);
    ctx.strokeRect(px + 14, rowY + 24, pw - 28, 7);
  }
  // Door.
  const dx = b.doorX * TILE, dy = b.doorY * TILE;
  ctx.fillStyle = "#5a3a22";
  ctx.strokeStyle = "#1b2340";
  ctx.lineWidth = 2.4;
  ctx.fillRect(dx + 5, dy - 8, 22, TILE + 8);
  ctx.strokeRect(dx + 5, dy - 8, 22, TILE + 8);
  ctx.fillStyle = "#fff3a6";
  ctx.fillRect(dx + 9, dy - 4, 14, 12);
  ctx.strokeRect(dx + 9, dy - 4, 14, 12);
  ctx.fillStyle = "#ffd60a";
  ctx.beginPath(); ctx.arc(dx + 23, dy + 16, 2.2, 0, Math.PI * 2); ctx.fill();
  // Door mat + emblem.
  ctx.fillStyle = b.accent;
  ctx.fillRect(dx + 3, dy + TILE - 3, 26, 5);
  ctx.strokeRect(dx + 3, dy + TILE - 3, 26, 5);
  if (b.dest === "club" || b.dest === "harborClub" || b.dest === "stillfistClub" || b.dest === "emberloftClub") {
    // Leaf (Grove) / wave (Tide) / open palm (Stillfist) /
    // rising flame (Ashenmere Heights) emblem.
    if (b.dest === "emberloftClub") {
      ctx.fillStyle = "#ffd60a";
      ctx.beginPath();
      ctx.moveTo(px + pw / 2, py + roofH * 0.58 - 11);
      ctx.quadraticCurveTo(px + pw / 2 + 8, py + roofH * 0.58 - 1, px + pw / 2 + 5, py + roofH * 0.58 + 7);
      ctx.quadraticCurveTo(px + pw / 2, py + roofH * 0.58 + 11, px + pw / 2 - 5, py + roofH * 0.58 + 7);
      ctx.quadraticCurveTo(px + pw / 2 - 8, py + roofH * 0.58 - 1, px + pw / 2, py + roofH * 0.58 - 11);
      ctx.fill();
      ctx.fillStyle = "#e4572e";
      ctx.beginPath();
      ctx.ellipse(px + pw / 2, py + roofH * 0.58 + 4, 3, 4.5, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (b.dest === "stillfistClub") {
      ctx.fillStyle = "#ffd60a";
      ctx.beginPath();
      ctx.ellipse(px + pw / 2, py + roofH * 0.58, 7, 8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#ffd60a";
      ctx.lineWidth = 3;
      ctx.lineCap = "round";
      for (const dx of [-8, -4, 0, 4, 8]) {
        ctx.beginPath();
        ctx.moveTo(px + pw / 2 + dx, py + roofH * 0.52);
        ctx.lineTo(px + pw / 2 + dx * 1.25, py + roofH * 0.52 - 9);
        ctx.stroke();
      }
    } else if (b.dest === "harborClub") {
      ctx.strokeStyle = "#bfe6f7";
      ctx.lineWidth = 3.4;
      ctx.beginPath();
      ctx.arc(px + pw / 2 - 8, py + roofH * 0.55, 7, Math.PI * 0.15, Math.PI * 0.95);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(px + pw / 2 + 8, py + roofH * 0.55, 7, Math.PI * 0.15, Math.PI * 0.95);
      ctx.stroke();
    } else {
      ctx.fillStyle = "#2e9e5b";
      ctx.beginPath();
      ctx.ellipse(px + pw / 2, py + roofH * 0.52, 9, 6, -0.7, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = "#1b2340";
    ctx.lineWidth = 1.8;
    ctx.stroke();
    if (medal) {
      ctx.fillStyle = "#ffd60a";
      ctx.beginPath(); ctx.arc(px + pw - 14, py + 12, 9, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = "#2e9e5b";
      ctx.beginPath(); ctx.arc(px + pw - 14, py + 12, 4, 0, Math.PI * 2); ctx.fill();
    }
  }
  if (b.dest === "house") {
    ctx.fillStyle = "#8d99ae";
    ctx.strokeStyle = "#1b2340";
    ctx.lineWidth = 2;
    ctx.fillRect(px + pw - 34, py - 14, 13, 22);
    ctx.strokeRect(px + pw - 34, py - 14, 13, 22);
  }
}
