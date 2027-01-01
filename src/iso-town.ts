// Isometric renderer for all four cities (Kingsport,
// Oreholm Harbour, Warhaven Sanctuary, Ashenmere Heights).
//
// Reads the exact same city data as the classic renderer (terrain
// sets, buildings, signs, NPC positions) and paints it as 2:1
// diamond tiles with extruded iso buildings/props, depth-sorted so
// characters pass behind buildings and trees. All art is original
// procedural canvas work in a vibrant storybook palette — timber
// framing, tiled roofs, cobbles, layered trees, a pond with reeds
// and lilies, and a hills/waterfall/tower backdrop. No CDN assets.
//
// Two canvases, same contract as classic: background = backdrop +
// ground diamonds (tier-scaled, Lite drops decor), foreground =
// depth-sorted objects at display resolution. Paints only happen
// while something moves (free-movement rAF) — idle town paints
// zero, and the `animated` shimmers (water, lanterns, fountain)
// only ride along on paints that are already happening.
//
// Perf: everything repeatable is a cached pre-render — building
// bitmaps (sliced for depth, see isoBuildingSlices), ground tile
// variants, tree/prop sprites, and the two backdrop layers. A
// steady-state paint is mostly drawImage calls. Tier 2 (Lite)
// paints flat ground, a simple backdrop, and simplified building /
// tree bitmaps with minimal props — but the door bay (sign,
// canopy, lanterns, saturated door, apron) is NEVER simplified
// away, at any tier; tier 1 thins decor; tier 0 is the full
// storybook treatment.

import {
  ISO_VIEW_H, ISO_VIEW_W, fenceSegments, isoBuildingSlices, isoCamera, isoCharacterDepth,
  isoDoorBayGeometry, isoDoorOpenAmount, isoProject, isoPropDepth, layoutIsoNameTags,
  sortIsoObjects,
  type IsoBuildingSlice, type IsoObject, type IsoPoint,
} from "./iso";
import type { Appearance, Facing } from "./sprites";
import {
  ACE_DRAWN_CELL, ACE_FEET_FY, ACE_SHEET_CELL, BLENDER_FILLERS, BLENDER_PROPS,
  aceCell, blenderBuildingImage, blenderBuildingOpenImage, blenderBuildingRect,
  blenderDoorCrossfade, blenderFillerImage, blenderPropImage,
  characterSheetImage, type BlenderCityId,
} from "./blender-sprites";

export interface IsoBuilding {
  dest: string; name: string; sign: string;
  x: number; y: number; w: number; h: number;
  doorX: number; doorY: number;
  wall: string; roof: string; accent: string;
}

export interface IsoTerrain {
  path: Set<string>; water: Set<string>; trees: Set<string>;
  fences: Set<string>; flowers: Set<string>;
  sand: Set<string>; dock: Set<string>;
  // Solid town props (fountain, statues, lamps, benches, crates…)
  // share the classic tile grid: a prop tile blocks classic
  // stepping, iso free movement, and tap pathfinding alike.
  props?: Set<string>;
}

// Seasonal dressing is opt-in. The everyday town is a creature
// card city — type emblems, card banners, flower boxes, neutral
// lanterns — with no holiday wreath/festoon lights. A future
// seasonal toggle only has to pass a different season into the
// scene; no renderer or collision changes are needed.
export type TownSeason = "none" | "winter";
export const DEFAULT_TOWN_SEASON: TownSeason = "none";

export interface TownDecor {
  wreath: boolean;
  festoonLights: boolean;
  cardBanners: boolean;
  statueRibbons: [string, string];
}

export function isoTownDecorForSeason(season: TownSeason = DEFAULT_TOWN_SEASON): TownDecor {
  return season === "winter"
    ? {
        wreath: true,
        festoonLights: true,
        cardBanners: false,
        statueRibbons: ["#2d6a4f", "#d93a3a"],
      }
    : {
        wreath: false,
        festoonLights: false,
        cardBanners: true,
        statueRibbons: ["#4361ee", "#ffd60a"],
      };
}

export type TownPropKind =
  | "fountain" | "statue" | "lamp" | "bench" | "crate" | "barrel"
  | "pot" | "hedge" | "packStand" | "mailbox" | "hangingSign";

export interface TownSolidProp {
  kind: TownPropKind;
  // Collision tile (shared by classic + iso) and the visual
  // ground-contact point in tile coordinates.
  x: number; y: number;
  fx: number; fy: number;
  flip?: number;
  // Painted as a foreground street object (not baked into a
  // building bitmap) — relocated off paths by Lena, Dec 31.
  street?: boolean;
}

// Every visually solid Kingsport prop, in one registry.
// Lena's placement rule (Quinn walkthrough, Dec 31): solid props
// NEVER sit on path/street/plaza/apron tiles or in a lane — a
// lamp on the south street + mailbox/crate in the west lane
// sealed the route to Your House. Props live on grass verges
// beside paths. Street furniture gets dedicated verge tiles
// (never NPC patrols, door aprons, spawns, exits, or sign
// tiles); building-base crates,
// barrels, benches, pots, hedges, the pack stand, mailbox, and
// hanging-sign post are listed at the tile their base occupies.
// Ground decor (flower beds, grass tufts, reeds, lily pads, mats)
// is deliberately absent and stays walkable.
export const TOWN_SOLID_PROPS: readonly TownSolidProp[] = [
  // Garden / plaza / street furniture.
  { kind: "fountain", x: 19, y: 17, fx: 19.5, fy: 17.5 },
  { kind: "statue", x: 10, y: 12, fx: 10.5, fy: 12.5 },
  { kind: "statue", x: 19, y: 12, fx: 19.5, fy: 12.5 },
  { kind: "lamp", x: 9, y: 6, fx: 9.5, fy: 6.5 },
  { kind: "lamp", x: 20, y: 6, fx: 20.5, fy: 6.5 },
  { kind: "lamp", x: 21, y: 6, fx: 21.5, fy: 6.5 },
  { kind: "lamp", x: 9, y: 12, fx: 9.5, fy: 12.5 },
  { kind: "lamp", x: 13, y: 12, fx: 13.5, fy: 12.5 },
  { kind: "lamp", x: 9, y: 13, fx: 9.5, fy: 13.5 },
  { kind: "lamp", x: 20, y: 13, fx: 20.5, fy: 13.5 },
  { kind: "lamp", x: 8, y: 14, fx: 8.5, fy: 14.5 },
  { kind: "lamp", x: 17, y: 18, fx: 17.5, fy: 18.5 },
  { kind: "bench", x: 11, y: 6, fx: 11.5, fy: 6.5, flip: 1, street: true },
  { kind: "bench", x: 16, y: 14, fx: 16.5, fy: 14.5, flip: -1, street: true },
  { kind: "bench", x: 21, y: 17, fx: 21.5, fy: 17.5, flip: -1, street: true },
  // Master Aldric's Hall base props.
  { kind: "crate", x: 2, y: 5, fx: 2.55, fy: 5.44 },
  { kind: "barrel", x: 6, y: 5, fx: 6.45, fy: 5.44 },
  { kind: "bench", x: 7, y: 4, fx: 7.44, fy: 4.45, flip: -1 },
  { kind: "pot", x: 7, y: 1, fx: 7.44, fy: 1.6 },
  // Kingsport Grove Club base props.
  { kind: "hedge", x: 12, y: 6, fx: 12.55, fy: 6.44 },
  { kind: "bench", x: 20, y: 5, fx: 20.5, fy: 5.44, flip: 1, street: true },
  { kind: "bench", x: 21, y: 5, fx: 21.5, fy: 5.44, flip: 1, street: true },
  { kind: "pot", x: 19, y: 5, fx: 19.44, fy: 5.45 },
  { kind: "hedge", x: 19, y: 1, fx: 19.44, fy: 1.6 },
  // Album Hall base props.
  { kind: "bench", x: 23, y: 5, fx: 23.78, fy: 5.44, flip: 1 },
  { kind: "crate", x: 28, y: 4, fx: 28.44, fy: 4.45 },
  { kind: "barrel", x: 28, y: 1, fx: 28.44, fy: 1.6 },
  // Your House base props.
  { kind: "bench", x: 1, y: 15, fx: 1.5, fy: 15.44, flip: 1, street: true },
  { kind: "mailbox", x: 8, y: 13, fx: 8.5, fy: 13.45, street: true },
  { kind: "crate", x: 8, y: 11, fx: 8.5, fy: 11.5, street: true },
  // Packwright base props. The pack stand sits east of the shop
  // (not on the shop sign tile, door apron, or Milo's patrol).
  { kind: "packStand", x: 28, y: 13, fx: 28.5, fy: 13.5 },
  { kind: "crate", x: 28, y: 16, fx: 28.44, fy: 16.5, street: true },
  { kind: "barrel", x: 28, y: 14, fx: 28.44, fy: 14.45 },
  { kind: "barrel", x: 27, y: 10, fx: 27.5, fy: 10.5, street: true },
  { kind: "hangingSign", x: 28, y: 15, fx: 28.32, fy: 15.1 },
  // Side-yard hedges sealing the pockets west of the Lab and
  // east of the Album Hall (formerly a second fence column
  // beside the border — parallel rows, Dec 31).
  { kind: "hedge", x: 1, y: 1, fx: 1.5, fy: 1.5, street: true },
  { kind: "hedge", x: 1, y: 2, fx: 1.5, fy: 2.5, street: true },
  { kind: "hedge", x: 1, y: 3, fx: 1.5, fy: 3.5, street: true },
  { kind: "hedge", x: 1, y: 4, fx: 1.5, fy: 4.5, street: true },
  { kind: "hedge", x: 28, y: 2, fx: 28.5, fy: 2.5, street: true },
  { kind: "hedge", x: 28, y: 3, fx: 28.5, fy: 3.5, street: true },
];

export const TOWN_PROP_TILES: ReadonlySet<string> = new Set(
  TOWN_SOLID_PROPS.map((p) => `${p.x},${p.y}`),
);

// 8-direction facing + animation pose for iso characters. Walk
// frames are 0..7 (8-frame cycle tied to distance travelled);
// frame -1 = idle (breathing phase 0..1 + blink flag).
export type IsoDir8 =
  | "down" | "down-left" | "left" | "up-left"
  | "up" | "up-right" | "right" | "down-right";
export interface IsoPose {
  dir8: IsoDir8;
  frame: number; // 0..7 walk, -1 idle
  idlePhase: number; // breathing 0..1 when idle
  blink: boolean;
}

export interface IsoNpc {
  id: string; name: string; appearance: Appearance;
  px: number; py: number; facing: Facing; moving: boolean; frame: number;
  pose?: IsoPose;
  scale?: number;
}

export type IsoCityId = BlenderCityId;

// Themed blocked-tile props that are not fence runs: stance
// stones, braziers, kilns, huts, boats… Painted as depth
// objects on their (already blocked) tiles; collision lives in
// terrain, never here.
export interface IsoCityProp {
  kind: "stanceStone" | "brazier" | "ashRoost" | "bellPost" | "windsock"
    | "meditationHut" | "kiln" | "yardPost" | "perchRail" | "boat" | "buoy";
  x: number; y: number;
  n?: number; // stance order pips / brazier number
  lit?: boolean; // brazier flame / ash roost eyes
  flip?: number;
}

export interface IsoScene {
  // Which city this is (theme, backdrop, Blender building set).
  // Defaults to town for legacy scene stubs in tests.
  city?: IsoCityId;
  mapW: number; mapH: number;
  terrain: IsoTerrain;
  buildings: IsoBuilding[];
  signs: Record<string, { title: string; text: string }>;
  exits: { x: number; y: number; dir?: number }[];
  // Solid-prop registry for this city (town furniture). Other
  // cities pass [] and use cityProps for themed blocked tiles.
  solidProps?: readonly TownSolidProp[];
  // Tiles that paint as edge-aligned fence/rail segments. Town:
  // the fence border; harbor: pier rails; stillfist/emberloft:
  // empty (their fence-set tiles are huts/kilns/stones, painted
  // via cityProps — pickets around a kiln read wrong).
  fenceTiles?: ReadonlySet<string>;
  cityProps?: readonly IsoCityProp[];
  medal: boolean;
  season?: TownSeason;
  player: {
    px: number; py: number; facing: Facing; frame: number;
    pose?: IsoPose;
    name: string; character: string; appearance: Appearance;
    // Door transition: keep the player in front of the door
    // slice until the fade covers the threshold crossing, so
    // the door never paints over the character mid-entry.
    depthOverride?: number;
  };
  npcs: IsoNpc[];
  // Sprite providers (classic pre-rendered canvases, crisp). When
  // `pose` is supplied the provider renders the 8-dir/8-frame
  // iso animation frame; otherwise the classic 4-dir/2-frame one.
  characterSprite: (id: string, a: Appearance, dir: Facing, frame: number, pose?: IsoPose) => CanvasImageSource;
  nameTag: (name: string, isPlayer: boolean) => HTMLCanvasElement;
  buildingSign: (b: IsoBuilding) => HTMLCanvasElement;
  shadow: () => CanvasImageSource;
  spriteScale: number;
}

const key = (x: number, y: number) => `${x},${y}`;
type Pt = [number, number];

function hash(x: number, y: number) {
  let h = (x * 374761393 + y * 668265263) | 0;
  h = (h ^ (h >> 13)) | 0;
  h = Math.imul(h, 1274126177);
  return ((h ^ (h >> 16)) >>> 0) / 4294967295;
}

// Deterministic PRNG for sprite-variant scatter (stable art).
function rng(seed: number) {
  let s = (seed * 2654435761) >>> 0 || 1;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// Shade a #rrggbb color by factor (walls/roofs side faces).
export function shade(hex: string, f: number): string {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.min(255, Math.round(((n >> 16) & 255) * f));
  const g = Math.min(255, Math.round(((n >> 8) & 255) * f));
  const b = Math.min(255, Math.round((n & 255) * f));
  return `rgb(${r},${g},${b})`;
}

// Building proportions (2026-12-31 facade redo): walls carry the
// building, roofs cap it, and the door bay carries the facade.
// Small buildings are 76px wall / 15px roof rise, the club 88/18,
// with gabled roofs whose ridge sits south of center (saltbox
// profile) so the projected south slope stays a cap instead of a
// second facade. The extra wall height buys a strict vertical
// stack on the door axis — sign plaque, porch canopy, tall double
// door (doorTop = arch apex, 48px small / 60px club) — with
// windows clearly subordinate. Footprints, door tiles, and depth
// slices are unchanged — bitmaps only grow upward.
export function isoBuildingProportions(b: IsoBuilding): {
  wallH: number; roofRise: number; total: number; doorTop: number;
} {
  const wallH = b.h >= 5 ? 88 : 76;
  const roofRise = b.h >= 5 ? 18 : 15;
  return { wallH, roofRise, total: wallH + roofRise, doorTop: wallH - 28 };
}

// Sign plaque width: centered on the DOOR (not the building), as
// wide as the facade allows so the name reads at phone zoom.
export function isoSignWidth(b: IsoBuilding): number {
  return Math.min(b.w * 22 + 16, 168);
}

export function isoBuildingHeight(b: IsoBuilding): number {
  return isoBuildingProportions(b).total;
}

const INK = "#24304d";
const TIMBER = "#7a4a21";
const TIMBER_D = "#5d3717";

function poly(ctx: CanvasRenderingContext2D, pts: Pt[], fill: string, stroke = true) {
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.7;
    ctx.lineJoin = "round";
    ctx.stroke();
  }
}

function line(ctx: CanvasRenderingContext2D, a: Pt, b: Pt, color: string, w: number) {
  ctx.strokeStyle = color;
  ctx.lineWidth = w;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(a[0], a[1]);
  ctx.lineTo(b[0], b[1]);
  ctx.stroke();
}

function circ(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, fill: string, stroke = false) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }
}

function ell(ctx: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, fill: string) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
}

// Soft warm glow (concentric alpha ellipses; no radial-gradient
// dependency so the recording fake ctx in tests stays happy).
function glow(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, strength = 1) {
  ell(ctx, x, y, r, r * 0.82, `rgba(255,196,64,${0.10 * strength})`);
  ell(ctx, x, y, r * 0.62, r * 0.5, `rgba(255,205,84,${0.14 * strength})`);
  ell(ctx, x, y, r * 0.34, r * 0.28, `rgba(255,224,130,${0.20 * strength})`);
}

const lerpPt = (a: Pt, b: Pt, t: number): Pt =>
  [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

// ---- Cached procedural sprites ----
//
// Every repeatable prop/tile/tree is pre-rendered once at 3x and
// blitted thereafter. Where offscreen canvases are unavailable
// (node tests) the same vector draw runs inline instead.
const SPRITE_SCALE = 3;
interface Sprite {
  canvas: HTMLCanvasElement;
  w: number; h: number; ax: number; ay: number;
}
const spriteCache = new Map<string, Sprite | null>();

function makeSprite(
  cacheKey: string, w: number, h: number, ax: number, ay: number,
  draw: (ctx: CanvasRenderingContext2D) => void,
): Sprite | null {
  const hit = spriteCache.get(cacheKey);
  if (hit !== undefined) return hit;
  let sprite: Sprite | null = null;
  try {
    const canvas = document.createElement("canvas");
    canvas.width = Math.ceil(w * SPRITE_SCALE);
    canvas.height = Math.ceil(h * SPRITE_SCALE);
    const ctx = canvas.getContext("2d");
    if (ctx) {
      ctx.setTransform(SPRITE_SCALE, 0, 0, SPRITE_SCALE, 0, 0);
      draw(ctx);
      sprite = { canvas, w, h, ax, ay };
    }
  } catch {
    sprite = null;
  }
  spriteCache.set(cacheKey, sprite);
  return sprite;
}

// Draw a cached sprite (or its vector fallback) anchored at (x, y).
function blit(
  ctx: CanvasRenderingContext2D, cacheKey: string,
  w: number, h: number, ax: number, ay: number,
  x: number, y: number, scale: number,
  draw: (ctx: CanvasRenderingContext2D) => void,
) {
  const sprite = makeSprite(cacheKey, w, h, ax, ay, draw);
  if (sprite) {
    ctx.drawImage(
      sprite.canvas, x - ax * scale, y - ay * scale, w * scale, h * scale,
    );
    return;
  }
  ctx.save();
  ctx.translate(x - ax * scale, y - ay * scale);
  ctx.scale(scale, scale);
  draw(ctx);
  ctx.restore();
}

// Small emblems shared by banners, medallions, statues, signs.
// Drawn centered at (x, y) with radius r, in screen space.
function emblem(
  ctx: CanvasRenderingContext2D, kind: string, x: number, y: number,
  r: number, color: string,
) {
  if (kind === "leaf") {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(-0.6);
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 0.62, r, 0, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.2;
    ctx.stroke();
    line(ctx, [0, r * 0.85], [0, -r * 0.85], "rgba(255,255,255,.75)", 1.4);
    ctx.restore();
  } else if (kind === "card") {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(0.16);
    ctx.beginPath();
    ctx.roundRect(-r * 0.68, -r, r * 1.36, r * 2, r * 0.22);
    ctx.fillStyle = "#fffdf4";
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.beginPath();
    ctx.roundRect(-r * 0.5, -r * 0.82, r, r * 1.64, r * 0.16);
    ctx.fillStyle = color;
    ctx.fill();
    star(ctx, 0, 0, r * 0.52, "#ffd60a");
    ctx.restore();
  } else if (kind === "flask") {
    ctx.beginPath();
    ctx.moveTo(x - r * 0.28, y - r);
    ctx.lineTo(x + r * 0.28, y - r);
    ctx.lineTo(x + r * 0.34, y - r * 0.25);
    ctx.lineTo(x + r * 0.78, y + r * 0.72);
    ctx.quadraticCurveTo(x + r * 0.82, y + r, x + r * 0.5, y + r);
    ctx.lineTo(x - r * 0.5, y + r);
    ctx.quadraticCurveTo(x - r * 0.82, y + r, x - r * 0.78, y + r * 0.72);
    ctx.lineTo(x - r * 0.34, y - r * 0.25);
    ctx.closePath();
    ctx.fillStyle = "#dff6f3";
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ell(ctx, x, y + r * 0.55, r * 0.52, r * 0.34, color);
    circ(ctx, x - r * 0.2, y + r * 0.3, r * 0.14, "rgba(255,255,255,.85)");
    circ(ctx, x + r * 0.24, y + r * 0.62, r * 0.1, "rgba(255,255,255,.85)");
  } else if (kind === "wave") {
    ctx.strokeStyle = color; ctx.lineWidth = r * 0.34; ctx.lineCap = "round";
    for (const oy of [-0.42, 0.08, 0.58]) {
      ctx.beginPath();
      ctx.moveTo(x - r, y + oy * r);
      ctx.quadraticCurveTo(x - r * 0.5, y + oy * r - r * 0.42, x, y + oy * r);
      ctx.quadraticCurveTo(x + r * 0.5, y + oy * r + r * 0.42, x + r, y + oy * r);
      ctx.stroke();
    }
  } else if (kind === "flame") {
    ctx.beginPath();
    ctx.moveTo(x, y - r);
    ctx.quadraticCurveTo(x + r * 0.85, y - r * 0.1, x + r * 0.55, y + r * 0.55);
    ctx.quadraticCurveTo(x + r * 0.3, y + r, x, y + r);
    ctx.quadraticCurveTo(x - r * 0.3, y + r, x - r * 0.55, y + r * 0.55);
    ctx.quadraticCurveTo(x - r * 0.85, y - r * 0.1, x, y - r);
    ctx.closePath();
    ctx.fillStyle = color; ctx.fill();
    ctx.strokeStyle = INK; ctx.lineWidth = 1.2; ctx.stroke();
    circ(ctx, x, y + r * 0.42, r * 0.34, "#ffd60a");
  } else if (kind === "heart") {
    ctx.beginPath();
    ctx.moveTo(x, y + r * 0.85);
    ctx.bezierCurveTo(x - r * 1.25, y - r * 0.05, x - r * 0.62, y - r, x, y - r * 0.38);
    ctx.bezierCurveTo(x + r * 0.62, y - r, x + r * 1.25, y - r * 0.05, x, y + r * 0.85);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.3;
    ctx.stroke();
  } else {
    star(ctx, x, y, r, color);
  }
}

function star(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, fill: string) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const rad = i % 2 === 0 ? r : r * 0.45;
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const px = x + Math.cos(a) * rad, py = y + Math.sin(a) * rad;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.1;
  ctx.lineJoin = "round";
  ctx.stroke();
}

// ---- Backdrop: hills, pine forest, waterfall, club tower ----
//
// Two wide pre-rendered layers painted behind the map diamonds
// with a slight camera-relative parallax offset, so the town sits
// in a valley instead of floating on sky. Tier 2 gets a flat hill
// silhouette only; tier 1 thins clouds/pines; tier 0 is full.
const BACK_W = 880;
const BACK_H = 300;
const backdropCache = new Map<string, HTMLCanvasElement | null>();

function pineSilhouette(
  ctx: CanvasRenderingContext2D, x: number, y: number, s: number, color: string,
) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x, y - s * 2.1);
  ctx.lineTo(x + s * 0.62, y - s * 0.9);
  ctx.lineTo(x + s * 0.34, y - s * 0.9);
  ctx.lineTo(x + s * 0.78, y);
  ctx.lineTo(x - s * 0.78, y);
  ctx.lineTo(x - s * 0.34, y - s * 0.9);
  ctx.lineTo(x - s * 0.62, y - s * 0.9);
  ctx.closePath();
  ctx.fill();
}

function hillBand(
  ctx: CanvasRenderingContext2D, base: number, amp: number,
  color: string, seed: number,
) {
  const rand = rng(seed);
  ctx.beginPath();
  ctx.moveTo(-20, BACK_H + 20);
  ctx.lineTo(-20, base - amp * (0.4 + rand() * 0.5));
  for (let x = -20; x <= BACK_W + 20; x += 110) {
    const peakY = base - amp * (0.55 + rand() * 0.75);
    const midY = base - amp * (0.15 + rand() * 0.4);
    ctx.quadraticCurveTo(x + 40, peakY, x + 78, midY);
    ctx.quadraticCurveTo(x + 96, base - amp * rand() * 0.3, x + 110, base - amp * (0.3 + rand() * 0.5));
  }
  ctx.lineTo(BACK_W + 20, BACK_H + 20);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
}

function drawBackdropFar(ctx: CanvasRenderingContext2D, tier: number, city: IsoCityId = "town") {
  // Sun glow + clouds.
  if (tier < 2) {
    glow(ctx, 742, 52, 64, 0.8);
    circ(ctx, 742, 52, 21, "rgba(255,236,160,.95)");
    const rand = rng(41);
    const clouds = tier === 0 ? 9 : 5;
    for (let i = 0; i < clouds; i++) {
      const cx = 40 + rand() * (BACK_W - 80);
      const cy = 26 + rand() * 74;
      const s = 0.7 + rand() * 0.9;
      ctx.fillStyle = "rgba(255,255,255,.92)";
      for (const [ox, oy, rx, ry] of [
        [0, 0, 34, 13], [-24, 4, 22, 10], [24, 4, 24, 10], [2, -8, 22, 12],
      ] as [number, number, number, number][]) {
        ctx.beginPath();
        ctx.ellipse(cx + ox * s, cy + oy * s, rx * s, ry * s, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ell(ctx, cx, cy + 9 * s, 30 * s, 7 * s, "rgba(190,220,245,.55)");
    }
  }
  const farPal: Record<IsoCityId, [string, string]> = {
    town: ["#7fb8a4", "#5da87e"], harbor: ["#7fb8c9", "#4f9db8"],
    stillfist: ["#8fb8a8", "#63917e"], emberloft: ["#c99a7a", "#a8765a"],
  };
  hillBand(ctx, 196, 74, tier >= 2 ? "#8fc7a8" : farPal[city][0], 7);
  hillBand(ctx, 222, 56, tier >= 2 ? "#6db287" : farPal[city][1], 13);
  if (city === "harbor" && tier < 2) {
    // Sea horizon + distant sails behind the boardwalk.
    ctx.fillStyle = "rgba(33,150,211,.55)";
    ctx.fillRect(-20, 214, BACK_W + 40, 34);
    const randS = rng(123);
    for (let i = 0; i < 5; i++) {
      const bx = 60 + randS() * (BACK_W - 120), by = 222 + randS() * 14;
      poly(ctx, [[bx, by], [bx + 16, by], [bx + 12, by + 5], [bx + 4, by + 5]], "#7a4a21", false);
      poly(ctx, [[bx + 8, by - 16], [bx + 8, by], [bx + 18, by]], "#ffffff", false);
    }
  }
  if (city === "emberloft" && tier < 2) {
    // Thermal columns rising off the cliff terraces.
    const randT = rng(321);
    ctx.strokeStyle = "rgba(255,240,220,.65)";
    ctx.lineWidth = 3; ctx.lineCap = "round";
    for (let i = 0; i < 6; i++) {
      const cx = 80 + randT() * (BACK_W - 160);
      ctx.beginPath();
      ctx.moveTo(cx, 228);
      ctx.bezierCurveTo(cx - 16, 190, cx + 16, 160, cx - 6, 118 - randT() * 30);
      ctx.stroke();
    }
  }
  if (tier < 2) {
    // Distant pine speckle on the far ridge.
    const rand = rng(97);
    const n = tier === 0 ? 46 : 24;
    for (let i = 0; i < n; i++) {
      pineSilhouette(ctx, rand() * BACK_W, 196 + rand() * 22, 5 + rand() * 5, "rgba(38,96,72,.75)");
    }
  }
}

// Distant landmark per non-town city: harbor lighthouse on the
// point, stillfist pagoda in the pines, emberloft roost spire
// over the cliff. Silhouette-scale only; playable buildings
// carry the detail.
function drawCityLandmark(
  ctx: CanvasRenderingContext2D, tier: number, city: IsoCityId, base: number,
) {
  void tier;
  if (city === "harbor") {
    const tx = 620;
    poly(ctx, [[tx - 52, base + 8], [tx - 30, base - 26], [tx + 34, base - 26], [tx + 58, base + 8]], "#8d9a8b", false);
    for (let i = 0; i < 5; i++) {
      const y = base - 26 - i * 26;
      poly(ctx, [[tx - 15 + i * 1.6, y], [tx + 15 - i * 1.6, y],
        [tx + 13.4 - i * 1.6, y - 26], [tx - 13.4 + i * 1.6, y - 26]],
        i % 2 ? "#d93a3a" : "#fdf6df", false);
    }
    poly(ctx, [[tx - 17, base - 156], [tx + 17, base - 156], [tx, base - 182]], "#33415c", false);
    glow(ctx, tx, base - 146, 30, 1);
    circ(ctx, tx, base - 146, 7, "#ffe9a8", true);
    ctx.save(); ctx.globalAlpha = 0.16;
    poly(ctx, [[tx, base - 146], [tx - 260, base - 104], [tx - 260, base - 60]], "#ffe9a8", false);
    ctx.restore();
    pineSilhouette(ctx, tx - 84, base + 4, 15, "#2e7a4c");
    pineSilhouette(ctx, tx + 88, base + 6, 12, "#35915a");
  } else if (city === "stillfist") {
    const tx = 560;
    poly(ctx, [[tx - 34, base + 8], [tx - 28, base - 60], [tx + 28, base - 60], [tx + 34, base + 8]], "#c9b896", false);
    for (let i = 0; i < 3; i++) {
      const y = base - 60 - i * 34, wHalf = 52 - i * 11;
      poly(ctx, [[tx - wHalf, y], [tx + wHalf, y], [tx + wHalf - 14, y - 16], [tx - wHalf + 14, y - 16]], "#3a0ca3", false);
      if (i < 2) poly(ctx, [[tx - 24 + i * 5, y - 16], [tx + 24 - i * 5, y - 16],
        [tx + 20 - i * 5, y - 34], [tx - 20 + i * 5, y - 34]], "#e6dcff", false);
    }
    line(ctx, [tx, base - 162], [tx, base - 184], TIMBER_D, 3);
    circ(ctx, tx, base - 188, 5, "#ffd60a", true);
    glow(ctx, tx, base - 34, 18, 0.7);
    pineSilhouette(ctx, tx - 92, base + 4, 19, "#256b40");
    pineSilhouette(ctx, tx + 96, base + 6, 16, "#2e7a4c");
    ctx.save(); ctx.globalAlpha = 0.35;
    ell(ctx, 300, base - 40, 220, 16, "#ffffff");
    ell(ctx, 640, base - 18, 260, 14, "#ffffff");
    ctx.restore();
  } else {
    const tx = 580;
    poly(ctx, [[tx - 74, base + 8], [tx - 40, base - 120], [tx - 12, base - 168],
      [tx + 26, base - 150], [tx + 56, base - 70], [tx + 78, base + 8]], "#9a7a5e", false);
    poly(ctx, [[tx - 40, base - 120], [tx - 12, base - 168], [tx + 4, base - 60], [tx - 22, base + 8], [tx - 58, base + 8]], "#85664c", false);
    poly(ctx, [[tx - 16, base - 96], [tx - 16, base - 128], [tx, base - 142],
      [tx + 16, base - 128], [tx + 16, base - 96]], "#2b2b2b", false);
    circ(ctx, tx - 5, base - 118, 2.6, "#f4842c");
    circ(ctx, tx + 5, base - 118, 2.6, "#f4842c");
    glow(ctx, tx, base - 60, 26, 0.9);
    circ(ctx, tx, base - 58, 6, "#f4842c", true);
    pineSilhouette(ctx, tx - 110, base + 4, 14, "#5a6b3a");
    pineSilhouette(ctx, tx + 116, base + 6, 12, "#6b7a42");
  }
}

function drawBackdropNear(ctx: CanvasRenderingContext2D, tier: number, city: IsoCityId = "town") {
  const base = 232;
  if (tier >= 2) {
    hillBand(ctx, base + 14, 40,
      city === "emberloft" ? "#9a7a52" : city === "harbor" ? "#4f9e8f" : "#4f9e63", 21);
    return;
  }
  if (city !== "town") {
    drawCityLandmark(ctx, tier, city, base);
    const nearPal: Record<string, string> = {
      harbor: "#3d9e7a", stillfist: "#3f8f5f", emberloft: "#8f7a4a",
    };
    hillBand(ctx, base + 26, 34, nearPal[city] as string, 29);
    const rand = rng(83);
    for (let i = 0; i < (tier === 0 ? 40 : 22); i++) {
      pineSilhouette(ctx, rand() * BACK_W, base + 12 + rand() * 30,
        6 + rand() * 9, city === "emberloft" ? "rgba(90,70,40,.85)" : "rgba(46,122,76,.88)");
    }
    return;
  }
  // Waterfall cliff (left) — rock face, falls, mist pool.
  const wx = 300;
  poly(ctx, [
    [wx - 62, base + 6], [wx - 48, 118], [wx - 20, 92], [wx + 26, 88],
    [wx + 52, 116], [wx + 60, base + 6],
  ], "#8d9a8b", false);
  poly(ctx, [
    [wx - 48, 118], [wx - 20, 92], [wx + 2, 90], [wx - 6, base + 6], [wx - 40, base + 6],
  ], "#7c8c7c", false);
  // Wild cap + hanging vines.
  ell(ctx, wx + 2, 92, 52, 13, "#4f9e63");
  ell(ctx, wx - 26, 98, 30, 10, "#5cb368");
  const randW = rng(53);
  for (let i = 0; i < 7; i++) {
    const vx = wx - 44 + randW() * 92;
    line(ctx, [vx, 100 + randW() * 16], [vx + 3, 138 + randW() * 42], "rgba(46,122,72,.8)", 2.4);
  }
  // The falls: two tiers of streaked water.
  for (const [fx, fw, fy0, fy1] of [
    [wx - 13, 30, 96, 168], [wx - 17, 38, 166, base + 2],
  ] as [number, number, number, number][]) {
    poly(ctx, [[fx, fy0], [fx + fw, fy0], [fx + fw + 4, fy1], [fx - 4, fy1]], "#bfe9fb", false);
    const randF = rng(fx);
    for (let i = 0; i < (tier === 0 ? 9 : 5); i++) {
      const sx = fx + 3 + randF() * (fw - 6);
      line(ctx, [sx, fy0 + 3], [sx + (randF() - 0.5) * 5, fy1 - 3],
        i % 2 ? "rgba(255,255,255,.9)" : "rgba(84,176,224,.85)", 2.2);
    }
    ell(ctx, fx + fw / 2, fy1, fw * 0.72, 7, "rgba(255,255,255,.75)");
  }
  ell(ctx, wx, base + 6, 56, 10, "rgba(120,205,240,.8)");
  pineSilhouette(ctx, wx - 72, base + 4, 17, "#2e7a4c");
  pineSilhouette(ctx, wx + 74, base + 6, 14, "#35915a");
  circ(ctx, wx - 58, base - 16, 19, "#3d9e4d");
  circ(ctx, wx + 62, base - 10, 15, "#47ad58");

  // Club tower landmark (right): stone keep, blue cone roof,
  // card medallion, pennant — echoes the mockup's tower.
  const tx = 560;
  poly(ctx, [[tx - 30, base + 8], [tx - 24, 128], [tx + 24, 128], [tx + 30, base + 8]], "#c9b896", false);
  poly(ctx, [[tx + 2, 128], [tx + 24, 128], [tx + 30, base + 8], [tx + 4, base + 8]], "#b3a07c", false);
  // Stone courses + ivy.
  for (let y = 142; y < base; y += 15) {
    line(ctx, [tx - 27 + (y - 128) * 0.05, y], [tx + 27 - (y - 128) * 0.05, y], "rgba(90,74,50,.35)", 1.6);
  }
  const randI = rng(67);
  for (let i = 0; i < (tier === 0 ? 16 : 8); i++) {
    circ(ctx, tx - 26 + randI() * 20, 140 + randI() * 88, 4 + randI() * 5, "rgba(61,158,77,.85)");
  }
  // Timber gallery + cone roof + flag.
  poly(ctx, [[tx - 30, 132], [tx + 30, 132], [tx + 26, 108], [tx - 26, 108]], "#fdf6df", false);
  line(ctx, [tx - 30, 132], [tx + 30, 132], TIMBER, 4);
  line(ctx, [tx - 26, 108], [tx + 26, 108], TIMBER, 4);
  for (const bx of [-18, 0, 18]) line(ctx, [tx + bx, 108], [tx + bx, 132], TIMBER, 3.4);
  poly(ctx, [[tx - 36, 110], [tx + 36, 110], [tx, 52]], "#2f6fd0", false);
  poly(ctx, [[tx, 52], [tx + 36, 110], [tx + 8, 110]], "#275dae", false);
  for (let i = 1; i <= 3; i++) {
    const t = i / 4;
    line(ctx, lerpPt([tx - 36, 110], [tx, 52], t), lerpPt([tx + 36, 110], [tx, 52], t),
      "rgba(20,50,100,.4)", 2);
  }
  line(ctx, [tx, 52], [tx, 30], TIMBER_D, 2.6);
  circ(ctx, tx, 29, 3.4, "#ffd60a", true);
  poly(ctx, [[tx, 31], [tx + 26, 36], [tx, 43]], "#2f6fd0");
  star(ctx, tx + 9, 37, 4.6, "#ffd60a");
  // Card medallion + arched window on the keep.
  circ(ctx, tx, 166, 17, "#fdf6df", true);
  circ(ctx, tx, 166, 14.5, "#2f6fd0");
  emblem(ctx, "card", tx, 166, 9.5, "#d93a3a");
  poly(ctx, [[tx - 7, base + 6], [tx - 7, base - 26], [tx, base - 34], [tx + 7, base - 26], [tx + 7, base + 6]], "#5d3717", false);
  glow(ctx, tx, base - 18, 13, 0.7);

  // Near hill + pine forest silhouette in front of both landmarks'
  // bases so they sit in the landscape.
  hillBand(ctx, base + 26, 34, "#47ad58", 29);
  const rand = rng(83);
  const n = tier === 0 ? 48 : 26;
  for (let i = 0; i < n; i++) {
    const px = rand() * BACK_W;
    const py = base + 12 + rand() * 30;
    pineSilhouette(ctx, px, py, 6 + rand() * 9,
      i % 3 ? "rgba(46,122,76,.88)" : "rgba(53,145,90,.88)");
  }
  // Round canopy blobs mixed into the forest edge.
  for (let i = 0; i < (tier === 0 ? 22 : 10); i++) {
    const px = rand() * BACK_W, py = base + 12 + rand() * 22;
    circ(ctx, px, py, 8 + rand() * 9, i % 2 ? "#3d9e4d" : "#55b96a");
  }
}

function backdropLayer(tier: number, near: boolean, city: IsoCityId = "town"): HTMLCanvasElement | null {
  const cacheKey = `${city}:${near ? "near" : "far"}:${tier >= 2 ? 2 : tier}`;
  const hit = backdropCache.get(cacheKey);
  if (hit !== undefined) return hit;
  let canvas: HTMLCanvasElement | null = null;
  try {
    canvas = document.createElement("canvas");
    canvas.width = BACK_W * 2;
    canvas.height = BACK_H * 2;
    const ctx = canvas.getContext("2d");
    if (ctx) {
      ctx.setTransform(2, 0, 0, 2, 0, 0);
      if (near) drawBackdropNear(ctx, tier, city); else drawBackdropFar(ctx, tier, city);
    } else {
      canvas = null;
    }
  } catch {
    canvas = null;
  }
  backdropCache.set(cacheKey, canvas);
  return canvas;
}

/** Backdrop layer offset for a camera position. Integer-snapped
 *  so layers never shimmer subpixel; parallax factors are small
 *  enough that hills read as distant, not sliding land. */
export function isoBackdropOffset(
  _near: boolean, camX: number, camY: number,
  parX: number, parY: number, baseDx: number, baseDy: number,
): { dx: number; dy: number } {
  return {
    dx: Math.round(baseDx - (camX + 486) * parX),
    dy: Math.round(baseDy - (camY + 96) * parY),
  };
}
export const ISO_PARALLAX = {
  far: { x: 0.04, y: 0.03 }, near: { x: 0.07, y: 0.04 },
} as const;

/** Skirt strata marks as fractions along an edge — seeded per
 *  face, NEVER from screen coordinates. The old seed
 *  (round(a[0]+b[0]) in screen space) re-randomized every mark
 *  as the camera moved, so the cliff edge crawled while walking
 *  (Quinn, Dec 31). Fractions anchor marks to the world edge. */
export function isoSkirtDetail(face: "sw" | "se"): { t: number; jy: number; len: number }[] {
  const rand = rng(face === "sw" ? 101 : 202);
  const depth = 34;
  return Array.from({ length: 30 }, () => ({
    t: rand(), jy: 5 + rand() * (depth - 12), len: 6 + rand() * 6,
  }));
}

function drawBackdrop(
  ctx: CanvasRenderingContext2D, camX: number, camY: number, tier: number,
  city: IsoCityId = "town",
) {
  const skyPal: Record<IsoCityId, string[]> = {
    town: ["#6ec3f5", "#bfe6f7", "#fdf0c0", "#8fce7e", "#478f57"],
    harbor: ["#5fb8f0", "#bfeaf7", "#fdf3c8", "#7fd6c9", "#2e8fb8"],
    stillfist: ["#7fc8e8", "#d8f0e8", "#fdf6d8", "#8fce9e", "#4a8f63"],
    emberloft: ["#7ab8e8", "#f7ddba", "#fde8c0", "#c9a86b", "#8f6b42"],
  };
  const stops = skyPal[city];
  const sky = ctx.createLinearGradient(0, 0, 0, ISO_VIEW_H);
  sky.addColorStop(0, stops[0] as string);
  sky.addColorStop(0.34, stops[1] as string);
  sky.addColorStop(0.52, stops[2] as string);
  sky.addColorStop(0.7, stops[3] as string);
  sky.addColorStop(1, stops[4] as string);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, ISO_VIEW_W, ISO_VIEW_H);
  const layers: [boolean, number, number, number, number][] = [
    // near?, parallaxX, parallaxY, baseDx, baseDy
    // Subtle only (Quinn Dec 31: at 0.20 the near hill/landmark
    // layer visibly slid against the map edge — "the land
    // moves"). Ground, skirt, and tiles never parallax; distant
    // hills drift a few px across the whole town.
    [false, 0.04, 0.03, -110, -30],
    [true, 0.07, 0.04, -160, -46],
  ];
  for (const [near, parX, parY, baseDx, baseDy] of layers) {
    const { dx, dy } = isoBackdropOffset(near, camX, camY, parX, parY, baseDx, baseDy);
    const canvas = backdropLayer(tier, near, city);
    if (canvas) {
      ctx.drawImage(canvas, dx, dy, BACK_W, BACK_H);
    } else {
      ctx.save();
      ctx.translate(dx, dy);
      if (near) drawBackdropNear(ctx, tier, city); else drawBackdropFar(ctx, tier, city);
      ctx.restore();
    }
  }
}

// Map-edge skirt: earth/cliff extrusion under the south-west and
// south-east map edges so the town island has thickness, plus a
// soft contact shadow. Painted behind the ground diamonds.
function drawMapSkirt(
  ctx: CanvasRenderingContext2D, scene: IsoScene,
  camX: number, camY: number, tier: number,
) {
  const P = (tx: number, ty: number): Pt => {
    const p = isoProject(tx, ty);
    return [p.x - camX, p.y - camY];
  };
  const n = P(0, 0), e = P(scene.mapW, 0), s = P(scene.mapW, scene.mapH), w = P(0, scene.mapH);
  if (s[1] < -60 && e[1] < -60 && w[1] < -60) return;
  // Soft shadow of the whole island diamond.
  poly(ctx, [
    [n[0] + 14, n[1] + 40], [e[0] + 14, e[1] + 40],
    [s[0] + 14, s[1] + 40], [w[0] + 14, w[1] + 40],
  ], "rgba(24,64,40,.28)", false);
  const depth = 34;
  const skirtLip = (scene.city ?? "town") === "harbor" ? "#f2dfae"
    : (scene.city ?? "town") === "emberloft" ? "#c98d54" : "#3d9e4d";
  const skirt = (a: Pt, b: Pt, fill: string, strata: string, face: "sw" | "se") => {
    poly(ctx, [a, b, [b[0], b[1] + depth], [a[0], a[1] + depth]], fill, false);
    if (tier < 2) {
      for (const t of [0.4, 0.72]) {
        line(ctx, [a[0], a[1] + depth * t], [b[0], b[1] + depth * t], strata, 1.6);
      }
      // World-anchored marks (isoSkirtDetail): same fractions at
      // every camera position, so the cliff is rock-steady
      // relative to the tiles above it.
      for (const mark of isoSkirtDetail(face)) {
        const p = lerpPt(a, b, mark.t);
        line(ctx, [p[0], p[1] + mark.jy], [p[0] + 2, p[1] + mark.jy + mark.len], strata, 1.6);
        ell(ctx, p[0] + 5, p[1] + mark.jy + 4, 3.4, 2.2, strata);
      }
    }
    line(ctx, a, b, skirtLip, 5); // grass/sand lip
    line(ctx, [a[0], a[1] + depth], [b[0], b[1] + depth], "rgba(36,48,77,.55)", 2);
  };
  const skirtPal: Record<IsoCityId, [string, string]> = {
    town: ["#9a774e", "#85643e"], harbor: ["#c9a86b", "#b08d52"],
    stillfist: ["#8a8f7a", "#767c66"], emberloft: ["#8f6b4e", "#75543a"],
  };
  const [swFill, seFill] = skirtPal[scene.city ?? "town"];
  skirt(w, s, tier >= 2 ? "#8a6a45" : swFill, "rgba(90,64,38,.38)", "sw");
  skirt(s, e, tier >= 2 ? "#75572f" : seFill, "rgba(70,48,28,.38)", "se");
}

// ---- Ground tiles (cached variants) ----
//
// Tile sprite is 56x38 with the 44x22 diamond centered at (28,19);
// the margin lets tufts/blooms spill a little over the top vertex.
// Variants are picked by tile hash so the pattern never visibly
// repeats, and edge-aware overlays (path edge stones, pond foam)
// are stroked per-paint only where terrain actually changes.
const TILE_SPR_W = 56;
const TILE_SPR_H = 38;
const TILE_AX = 28;
const TILE_AY = 19;

function diamondPath(ctx: CanvasRenderingContext2D, cx: number, cy: number, inset = 0) {
  ctx.beginPath();
  ctx.moveTo(cx, cy - 11 + inset);
  ctx.lineTo(cx + 22 - inset * 2, cy);
  ctx.lineTo(cx, cy + 11 - inset);
  ctx.lineTo(cx - 22 + inset * 2, cy);
  ctx.closePath();
}

function drawGrassTile(ctx: CanvasRenderingContext2D, variant: number) {
  const rand = rng(1000 + variant * 37);
  const base = variant % 2 ? "#5fb96e" : "#54a862";
  diamondPath(ctx, TILE_AX, TILE_AY);
  ctx.fillStyle = base;
  ctx.fill();
  ctx.save();
  diamondPath(ctx, TILE_AX, TILE_AY);
  ctx.clip();
  // Mown patch + sunlit blotch.
  ell(ctx, TILE_AX - 8 + rand() * 16, TILE_AY - 3 + rand() * 6, 13, 5.5,
    variant % 2 ? "rgba(127,214,164,.5)" : "rgba(61,158,77,.45)");
  ell(ctx, TILE_AX - 12 + rand() * 24, TILE_AY + 2 + rand() * 5, 9, 4,
    "rgba(255,240,170,.20)");
  ctx.restore();
  // Tufts + clover + occasional tiny blooms.
  const tufts = 2 + Math.floor(rand() * 2.4);
  for (let i = 0; i < tufts; i++) {
    const legendaryDeed = TILE_AX - 15 + rand() * 30;
    const gy = TILE_AY - 5 + rand() * 11;
    ctx.strokeStyle = i % 2 ? "rgba(46,139,74,.72)" : "rgba(61,158,77,.72)";
    ctx.lineWidth = 1.5;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(legendaryDeed - 3, gy + 2); ctx.quadraticCurveTo(legendaryDeed - 3.6, gy - 2, legendaryDeed - 4.6, gy - 3.8);
    ctx.moveTo(legendaryDeed, gy + 2.5); ctx.quadraticCurveTo(legendaryDeed, gy - 2.4, legendaryDeed + 0.4, gy - 5);
    ctx.moveTo(legendaryDeed + 3, gy + 2); ctx.quadraticCurveTo(legendaryDeed + 3.6, gy - 2, legendaryDeed + 4.6, gy - 3.8);
    ctx.stroke();
  }
  if (rand() > 0.45) {
    const colors = ["#ffffff", "#ffd60a", "#f7a8c4"];
    for (let i = 0; i < 3; i++) {
      circ(ctx, TILE_AX - 13 + rand() * 26, TILE_AY - 4 + rand() * 9, 1.7,
        colors[Math.floor(rand() * colors.length)] as string);
    }
  }
  diamondPath(ctx, TILE_AX, TILE_AY);
  ctx.strokeStyle = "rgba(27,60,40,.16)";
  ctx.lineWidth = 1;
  ctx.stroke();
}

function drawCobbleTile(ctx: CanvasRenderingContext2D, variant: number, plaza: boolean) {
  const rand = rng(2000 + variant * 53 + (plaza ? 7 : 0));
  diamondPath(ctx, TILE_AX, TILE_AY);
  ctx.fillStyle = plaza ? "#e6cf9e" : "#dec294";
  ctx.fill();
  ctx.save();
  diamondPath(ctx, TILE_AX, TILE_AY);
  ctx.clip();
  const tints = ["#d9c08a", "#cdb27e", "#e8d6ab", "#d3ba8f", "#c4a878"];
  if (plaza) {
    // Larger paving slabs with a warm center medallion stone.
    for (const [ox, oy] of [[-11, -3], [0, -6], [11, -3], [-6, 3], [6, 3], [0, 7]] as [number, number][]) {
      ell(ctx, TILE_AX + ox, TILE_AY + oy, 8.5, 4.4, tints[Math.floor(rand() * tints.length)] as string);
      ctx.beginPath();
      ctx.ellipse(TILE_AX + ox, TILE_AY + oy, 8.5, 4.4, 0, 0, Math.PI * 2);
      ctx.strokeStyle = "rgba(122,90,50,.5)";
      ctx.lineWidth = 1.3;
      ctx.stroke();
    }
  } else {
    // Cobble rows, offset like real setts.
    for (let row = 0; row < 4; row++) {
      const cy = TILE_AY - 7.5 + row * 5;
      const off = row % 2 ? 5 : 0;
      for (let col = -2; col <= 2; col++) {
        const cx = TILE_AX + col * 10 + off + (rand() - 0.5) * 2;
        const rx = 4.6 + rand() * 1.2, ry = 2.5 + rand() * 0.7;
        ell(ctx, cx, cy + (rand() - 0.5) * 1.4, rx, ry,
          tints[Math.floor(rand() * tints.length)] as string);
        ctx.beginPath();
        ctx.ellipse(cx, cy, rx, ry, 0, Math.PI * 1.05, Math.PI * 1.95);
        ctx.strokeStyle = "rgba(255,248,220,.65)";
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }
    }
  }
  // Grit speckles in the joints.
  for (let i = 0; i < 8; i++) {
    circ(ctx, TILE_AX - 18 + rand() * 36, TILE_AY - 8 + rand() * 16, 0.9, "rgba(122,90,50,.5)");
  }
  ctx.restore();
  diamondPath(ctx, TILE_AX, TILE_AY);
  ctx.strokeStyle = "rgba(122,90,50,.35)";
  ctx.lineWidth = 1;
  ctx.stroke();
}

function drawWaterTile(ctx: CanvasRenderingContext2D, variant: number) {
  const rand = rng(3000 + variant * 71);
  diamondPath(ctx, TILE_AX, TILE_AY);
  ctx.fillStyle = variant % 2 ? "#27a8d8" : "#1f9fd2";
  ctx.fill();
  ctx.save();
  diamondPath(ctx, TILE_AX, TILE_AY);
  ctx.clip();
  ell(ctx, TILE_AX - 6 + rand() * 12, TILE_AY + 2, 16, 6.5, "rgba(16,110,160,.5)");
  ell(ctx, TILE_AX - 10 + rand() * 20, TILE_AY - 4, 11, 4.5, "rgba(140,225,250,.45)");
  // Static sparkle arcs (animated glints ride on top in Full).
  ctx.strokeStyle = "rgba(255,255,255,.8)";
  ctx.lineWidth = 1.7;
  ctx.lineCap = "round";
  for (let i = 0; i < 3; i++) {
    const sx = TILE_AX - 14 + rand() * 24;
    const sy = TILE_AY - 5 + rand() * 10;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.quadraticCurveTo(sx + 4, sy - 2, sx + 9, sy);
    ctx.stroke();
  }
  ctx.restore();
  diamondPath(ctx, TILE_AX, TILE_AY);
  ctx.strokeStyle = "rgba(10,90,140,.35)";
  ctx.lineWidth = 1;
  ctx.stroke();
}

function drawFlowerTile(ctx: CanvasRenderingContext2D, variant: number) {
  const rand = rng(4000 + variant * 43);
  diamondPath(ctx, TILE_AX, TILE_AY);
  ctx.fillStyle = variant % 2 ? "#4da35c" : "#459653";
  ctx.fill();
  ctx.save();
  diamondPath(ctx, TILE_AX, TILE_AY);
  ctx.clip();
  ell(ctx, TILE_AX, TILE_AY + 5, 17, 6, "rgba(90,64,38,.35)"); // soil shadow
  // Layered bush mounds.
  const mounds: [number, number, number, string][] = [
    [-11, 2, 9, "#2e8b4a"], [0, -2, 11, "#359e55"], [11, 2, 9, "#2e8b4a"],
    [-5, 4, 8, "#3d9e4d"], [6, 4, 8, "#47ad58"], [0, 1, 8, "#55b96a"],
  ];
  for (const [ox, oy, r, color] of mounds) {
    circ(ctx, TILE_AX + ox + (rand() - 0.5) * 3, TILE_AY + oy, r * 0.72, color);
  }
  // Blooms in clustered drifts.
  const colors = ["#f28ba0", "#ffd60a", "#ffffff", "#c77dff", "#ff8c42"];
  const drift = colors[variant % colors.length] as string;
  for (let i = 0; i < 11; i++) {
    const fx = TILE_AX - 16 + rand() * 32;
    const fy = TILE_AY - 6 + rand() * 13;
    const c = rand() > 0.35 ? drift : (colors[Math.floor(rand() * colors.length)] as string);
    circ(ctx, fx, fy, 2.5, c);
    circ(ctx, fx, fy, 1.05, "#fff7d6");
  }
  ctx.restore();
  diamondPath(ctx, TILE_AX, TILE_AY);
  ctx.strokeStyle = "rgba(27,60,40,.2)";
  ctx.lineWidth = 1;
  ctx.stroke();
}

function drawPavingTile(ctx: CanvasRenderingContext2D, variant: number) {
  const rand = rng(5000 + variant * 31);
  diamondPath(ctx, TILE_AX, TILE_AY);
  ctx.fillStyle = variant % 2 ? "#d8c9a3" : "#cdbb92";
  ctx.fill();
  ctx.save();
  diamondPath(ctx, TILE_AX, TILE_AY);
  ctx.clip();
  for (const [ox, oy] of [[-10, 0], [0, -5], [10, 0], [0, 5]] as [number, number][]) {
    ell(ctx, TILE_AX + ox, TILE_AY + oy, 8, 4, "rgba(160,140,100,.4)");
  }
  for (let i = 0; i < 6; i++) {
    circ(ctx, TILE_AX - 16 + rand() * 32, TILE_AY - 7 + rand() * 14, 1, "rgba(122,100,64,.5)");
  }
  ctx.restore();
  diamondPath(ctx, TILE_AX, TILE_AY);
  ctx.strokeStyle = "rgba(122,100,64,.35)";
  ctx.lineWidth = 1;
  ctx.stroke();
}

function drawSandTile(ctx: CanvasRenderingContext2D, variant: number) {
  const rand = rng(6000 + variant * 29);
  diamondPath(ctx, TILE_AX, TILE_AY);
  ctx.fillStyle = variant % 2 ? "#f2dfae" : "#ecd49c";
  ctx.fill();
  ctx.save();
  diamondPath(ctx, TILE_AX, TILE_AY);
  ctx.clip();
  ell(ctx, TILE_AX - 6 + rand() * 12, TILE_AY, 12, 5, "rgba(255,246,210,.6)");
  for (let i = 0; i < 9; i++) {
    circ(ctx, TILE_AX - 17 + rand() * 34, TILE_AY - 7 + rand() * 14, 0.9, "rgba(180,150,90,.7)");
  }
  if (rand() > 0.5) circ(ctx, TILE_AX - 8 + rand() * 16, TILE_AY - 2 + rand() * 6, 2, "#f7c8d8");
  ctx.restore();
}

function drawDockTile(ctx: CanvasRenderingContext2D, variant: number) {
  const rand = rng(7000 + variant * 17);
  diamondPath(ctx, TILE_AX, TILE_AY);
  ctx.fillStyle = "#a9743f";
  ctx.fill();
  ctx.save();
  diamondPath(ctx, TILE_AX, TILE_AY);
  ctx.clip();
  for (let i = -2; i <= 2; i++) {
    line(ctx, [TILE_AX + i * 9 - 8, TILE_AY + 10], [TILE_AX + i * 9 + 8, TILE_AY - 10],
      "rgba(70,44,20,.65)", 2);
    line(ctx, [TILE_AX + i * 9 - 6, TILE_AY + 10], [TILE_AX + i * 9 + 10, TILE_AY - 10],
      "rgba(220,170,110,.5)", 1.2);
  }
  for (let i = 0; i < 4; i++) {
    circ(ctx, TILE_AX - 14 + rand() * 28, TILE_AY - 5 + rand() * 10, 1.1, "#5d3717");
  }
  ctx.restore();
  diamondPath(ctx, TILE_AX, TILE_AY);
  ctx.strokeStyle = "rgba(70,44,20,.6)";
  ctx.lineWidth = 1.2;
  ctx.stroke();
}

function drawLavaTile(ctx: CanvasRenderingContext2D, variant: number) {
  const rand = rng(8000 + variant * 23);
  diamondPath(ctx, TILE_AX, TILE_AY);
  ctx.fillStyle = variant % 2 ? "#c1121f" : "#a80f1c";
  ctx.fill();
  ctx.save();
  diamondPath(ctx, TILE_AX, TILE_AY);
  ctx.clip();
  ell(ctx, TILE_AX - 6 + rand() * 12, TILE_AY + 2, 15, 6, "rgba(244,132,44,.75)");
  ell(ctx, TILE_AX - 10 + rand() * 20, TILE_AY - 4, 10, 4, "rgba(255,180,60,.8)");
  // Dark crust plates floating on the vent.
  for (let i = 0; i < 4; i++) {
    const cx = TILE_AX - 14 + rand() * 28, cy = TILE_AY - 6 + rand() * 12;
    poly(ctx, [[cx - 6, cy], [cx - 2, cy - 3], [cx + 5, cy - 2], [cx + 7, cy + 2], [cx, cy + 3.4]],
      "rgba(43,32,32,.85)", false);
  }
  for (let i = 0; i < 5; i++) {
    circ(ctx, TILE_AX - 15 + rand() * 30, TILE_AY - 6 + rand() * 12, 1.3, "#ffd60a");
  }
  ctx.restore();
  diamondPath(ctx, TILE_AX, TILE_AY);
  ctx.strokeStyle = "rgba(90,20,10,.5)";
  ctx.lineWidth = 1;
  ctx.stroke();
}

function drawSkyTile(ctx: CanvasRenderingContext2D, variant: number) {
  // Ashenmere Heights south edge: open sky below the cliff (the water
  // set there is "sky below", not a lake). Cloud puffs on blue.
  const rand = rng(9000 + variant * 19);
  diamondPath(ctx, TILE_AX, TILE_AY);
  ctx.fillStyle = variant % 2 ? "#8fd0f5" : "#7cc4ef";
  ctx.fill();
  ctx.save();
  diamondPath(ctx, TILE_AX, TILE_AY);
  ctx.clip();
  for (let i = 0; i < 3; i++) {
    const cx = TILE_AX - 14 + rand() * 28, cy = TILE_AY - 5 + rand() * 10;
    ell(ctx, cx, cy, 10 + rand() * 6, 4, "rgba(255,255,255,.85)");
    ell(ctx, cx + 4, cy - 2.4, 7, 3.2, "rgba(255,255,255,.9)");
  }
  ctx.restore();
}

function drawGravelTile(ctx: CanvasRenderingContext2D, variant: number) {
  // Stillfist raked gravel: pale sand + concentric rake arcs.
  drawSandTile(ctx, variant);
  ctx.save();
  diamondPath(ctx, TILE_AX, TILE_AY);
  ctx.clip();
  ctx.strokeStyle = "rgba(150,130,90,.55)";
  ctx.lineWidth = 1.3;
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.ellipse(TILE_AX, TILE_AY + 8, 6 + i * 6, 3 + i * 3, 0, Math.PI * 1.05, Math.PI * 1.95);
    ctx.stroke();
  }
  ctx.restore();
}

type TileKind = "grass" | "cobble" | "plaza" | "water" | "flowers" | "paving" | "sand" | "dock"
  | "sea" | "pond" | "lava" | "sky" | "gravel" | "terrace" | "stonePath"
  | "shells" | "emberFlowers" | "grassHarbor" | "grassStill" | "grassEmber";

// Themed kinds reuse a base painter + a translucent tint diamond
// (cached per kind, so the tint costs nothing per paint).
const TILE_BASE: Partial<Record<TileKind, [TileKind, string]>> = {
  sea: ["water", "rgba(10,90,180,.22)"],
  pond: ["water", "rgba(20,140,130,.25)"],
  terrace: ["cobble", "rgba(150,110,70,.28)"],
  stonePath: ["paving", "rgba(120,130,140,.22)"],
  shells: ["sand", "rgba(255,240,220,.18)"],
  emberFlowers: ["flowers", "rgba(220,90,30,.30)"],
  grassHarbor: ["grass", "rgba(120,220,120,.14)"],
  grassStill: ["grass", "rgba(40,140,120,.16)"],
  grassEmber: ["grass", "rgba(200,140,50,.24)"],
};

function tileSpriteDraw(kind: TileKind, variant: number): (ctx: CanvasRenderingContext2D) => void {
  return (ctx) => {
    switch (kind) {
      case "cobble": drawCobbleTile(ctx, variant, false); break;
      case "plaza": drawCobbleTile(ctx, variant, true); break;
      case "water": drawWaterTile(ctx, variant); break;
      case "flowers": drawFlowerTile(ctx, variant); break;
      case "paving": drawPavingTile(ctx, variant); break;
      case "sand": drawSandTile(ctx, variant); break;
      case "dock": drawDockTile(ctx, variant); break;
      case "lava": drawLavaTile(ctx, variant); break;
      case "sky": drawSkyTile(ctx, variant); break;
      case "gravel": drawGravelTile(ctx, variant); break;
      default: drawGrassTile(ctx, variant);
    }
  };
}

function tileSprite(kind: TileKind, variant: number): Sprite | null {
  const draw = (ctx: CanvasRenderingContext2D) => {
    const themed = TILE_BASE[kind];
    if (themed) {
      const [baseKind, tint] = themed;
      const drawBase = tileSpriteDraw(baseKind, variant);
      drawBase(ctx);
      diamondPath(ctx, TILE_AX, TILE_AY);
      ctx.fillStyle = tint;
      ctx.fill();
      if (kind === "shells") {
        const rand = rng(11000 + variant * 13);
        for (let i = 0; i < 5; i++) {
          circ(ctx, TILE_AX - 14 + rand() * 28, TILE_AY - 5 + rand() * 10, 1.8,
            i % 2 ? "#ffffff" : "#f7c8d8");
        }
      }
      return;
    }
    tileSpriteDraw(kind, variant)(ctx);
  };
  return makeSprite(`tile:${kind}:${variant}`, TILE_SPR_W, TILE_SPR_H, TILE_AX, TILE_AY, draw);
}

function diamond(
  ctx: CanvasRenderingContext2D, tx: number, ty: number,
  camX: number, camY: number,
) {
  const n = isoProject(tx, ty);
  const e = isoProject(tx + 1, ty);
  const s = isoProject(tx + 1, ty + 1);
  const w = isoProject(tx, ty + 1);
  ctx.beginPath();
  ctx.moveTo(n.x - camX, n.y - camY);
  ctx.lineTo(e.x - camX, e.y - camY);
  ctx.lineTo(s.x - camX, s.y - camY);
  ctx.lineTo(w.x - camX, w.y - camY);
  ctx.closePath();
}

// Ground layer: backdrop + skirt + terrain diamonds. `tier` 0/1/2
// as in perf.ts — Lite (2) flat fills + minimal decor, Auto-mid
// (1) thins edge overlays, Full (0) everything. `animated` (Full
// quality) shimmers the pond; otherwise static sparkle.
export function drawIsoGround(
  ctx: CanvasRenderingContext2D, scene: IsoScene,
  camX: number, camY: number, tier: number, animated: boolean, now: number,
) {
  drawBackdrop(ctx, camX, camY, tier, scene.city ?? "town");
  drawMapSkirt(ctx, scene, camX, camY, tier);

  const buildingTiles = new Set<string>();
  for (const b of scene.buildings) {
    for (let y = b.y; y < b.y + b.h; y++) {
      for (let x = b.x; x < b.x + b.w; x++) buildingTiles.add(key(x, y));
    }
  }
  const T = scene.terrain;
  const lite = tier >= 2;
  // Painter order for ground: back (small x+y) first.
  for (let sum = 0; sum <= scene.mapW + scene.mapH; sum++) {
    for (let x = Math.max(0, sum - scene.mapH + 1); x < Math.min(scene.mapW, sum + 1); x++) {
      const y = sum - x;
      if (y < 0 || y >= scene.mapH) continue;
      const c = isoProject(x + 0.5, y + 0.5);
      const sx = c.x - camX, sy = c.y - camY;
      if (sx < -44 || sx > ISO_VIEW_W + 44 || sy < -34 || sy > ISO_VIEW_H + 34) continue;
      const k = key(x, y);
      const isWater = T.water.has(k);
      const isPath = T.path.has(k);
      const h = hash(x, y);
      const variant = Math.floor(h * 6) % 6;
      const city = scene.city ?? "town";
      if (lite) {
        let fill: string;
        if (isWater) fill = city === "emberloft"
          ? (y >= 19 ? "#8fd0f5" : (x + y) % 2 ? "#e4572e" : "#c1121f")
          : city === "harbor" ? ((x + y) % 2 ? "#1b7fc1" : "#2196d3")
          : city === "stillfist" ? ((x + y) % 2 ? "#2a7f8f" : "#3599a8")
          : (x + y) % 2 ? "#2e9fd8" : "#35aede";
        else if (buildingTiles.has(k)) fill = (x + y) % 2 ? "#d8c9a3" : "#cdbb92";
        else if (T.dock.has(k) || (city === "harbor" && isPath)) fill = "#a9743f";
        else if (isPath) fill = city === "stillfist" ? "#b8ab8f"
          : city === "emberloft" ? "#a89a86" : (x + y) % 2 ? "#e3c98f" : "#dcbf82";
        else if (T.flowers.has(k)) fill = city === "harbor" ? "#f2dfae"
          : (x + y) % 2 ? "#6fca7f" : "#63c274";
        else if (T.sand.has(k)) fill = city === "stillfist" ? "#e8dfc8"
          : city === "emberloft" ? "#cbb9a0" : "#f2dfae";
        else fill = city === "emberloft" ? ((x + y) % 2 ? "#9aa86b" : "#8f9c5f")
          : city === "stillfist" ? ((x + y) % 2 ? "#7fae7a" : "#74a26e")
          : (x + y) % 2 ? "#63c274" : "#58b368";
        diamond(ctx, x, y, camX, camY);
        ctx.fillStyle = fill;
        ctx.fill();
        ctx.strokeStyle = "rgba(27,35,64,.14)";
        ctx.lineWidth = 1;
        ctx.stroke();
        if (isWater && !(city === "emberloft" && y >= 19)) {
          ctx.strokeStyle = city === "emberloft" ? "rgba(255,214,90,.8)" : "rgba(255,255,255,.7)";
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(sx - 9, sy - 2); ctx.lineTo(sx + 1, sy - 2);
          ctx.moveTo(sx + 2, sy + 4); ctx.lineTo(sx + 11, sy + 4);
          ctx.stroke();
        }
        continue;
      }
      // Full / mid: cached tile variant.
      let kind: TileKind = city === "harbor" ? "grassHarbor"
        : city === "stillfist" ? "grassStill"
        : city === "emberloft" ? "grassEmber" : "grass";
      if (isWater) kind = city === "emberloft" ? (y >= 19 ? "sky" : "lava")
        : city === "harbor" ? "sea" : city === "stillfist" ? "pond" : "water";
      else if (buildingTiles.has(k)) kind = "paving";
      else if (T.dock.has(k)) kind = "dock";
      else if (isPath) {
        if (city === "harbor") kind = "dock"; // boardwalk planks
        else if (city === "stillfist") kind = "stonePath";
        else if (city === "emberloft") kind = "terrace";
        else {
          const neighbors = (T.path.has(key(x + 1, y)) ? 1 : 0)
            + (T.path.has(key(x - 1, y)) ? 1 : 0)
            + (T.path.has(key(x, y + 1)) ? 1 : 0)
            + (T.path.has(key(x, y - 1)) ? 1 : 0);
          kind = neighbors >= 3 ? "plaza" : "cobble";
        }
      } else if (T.flowers.has(k)) kind = city === "harbor" ? "shells"
        : city === "emberloft" ? "emberFlowers" : "flowers";
      else if (T.sand.has(k)) kind = city === "stillfist" ? "gravel"
        : city === "emberloft" ? "terrace" : "sand";
      const sprite = tileSprite(kind, variant);
      if (sprite) {
        ctx.drawImage(sprite.canvas, sx - TILE_AX, sy - TILE_AY, TILE_SPR_W, TILE_SPR_H);
      } else {
        diamond(ctx, x, y, camX, camY);
        ctx.fillStyle = kind === "lava" ? "#c1121f" : kind === "sky" ? "#8fd0f5"
          : kind === "water" || kind === "sea" || kind === "pond" ? "#27a8d8"
          : kind === "dock" ? "#a9743f"
          : kind === "cobble" || kind === "plaza" || kind === "terrace" ? "#e0c48c"
          : kind === "sand" || kind === "gravel" || kind === "shells" ? "#f2dfae"
          : kind === "flowers" || kind === "emberFlowers" ? "#4da35c" : "#5cb964";
        ctx.fill();
        ctx.strokeStyle = "rgba(27,60,40,.2)";
        ctx.lineWidth = 1;
        ctx.stroke();
      }
      // Edge-aware overlays where terrain changes.
      const thin = tier === 1 && h < 0.45;
      if (!thin && (isPath || isWater)) {
        const corners: Pt[] = [
          [sx, sy - 11], [sx + 22, sy], [sx, sy + 11], [sx - 22, sy],
        ];
        const dirs: [number, number][] = [[0, -1], [1, 0], [0, 1], [-1, 0]];
        for (let d = 0; d < 4; d++) {
          const [dx, dy] = dirs[d] as [number, number];
          const nk = key(x + dx, y + dy);
          const a = corners[d] as Pt;
          const b = corners[(d + 1) % 4] as Pt;
          if (isPath && city !== "harbor" && !T.path.has(nk) && !buildingTiles.has(nk)) {
            // Edge stones lining the cobbles.
            for (let i = 0; i < 4; i++) {
              const p = lerpPt(a, b, 0.14 + i * 0.24);
              const inset: Pt = [p[0] + (sx - p[0]) * 0.16, p[1] + (sy - p[1]) * 0.16];
              ell(ctx, inset[0], inset[1], 3.1, 1.9, i % 2 ? "#b8a888" : "#c9b995");
              ell(ctx, inset[0] - 0.7, inset[1] - 0.7, 1.6, 0.9, "rgba(255,248,220,.8)");
            }
          } else if (isWater && city !== "emberloft" && !T.water.has(nk)) {
            // Sandy bank rim + foam line.
            line(ctx, a, b, "rgba(242,223,174,.95)", 3.6);
            const fa = lerpPt(a, [sx, sy], 0.14), fb = lerpPt(b, [sx, sy], 0.14);
            line(ctx, fa, fb, "rgba(255,255,255,.85)", 1.8);
          }
        }
      }
      // Pond life: lily pads + blooms on still water.
      if (isWater && (city === "town" || city === "stillfist") && tier === 0 && h > 0.52) {
        const lx = sx - 9 + hash(x * 3, y * 7) * 18;
        const ly = sy - 3 + hash(x * 5, y * 3) * 7;
        ell(ctx, lx, ly, 6.5, 3.4, "#2e9e5b");
        ell(ctx, lx - 1.5, ly - 0.8, 4.2, 2.1, "#47ad58");
        poly(ctx, [[lx, ly], [lx + 6, ly - 2.4], [lx + 6.4, ly + 0.6]], "#27a8d8", false);
        if (h > 0.78) {
          circ(ctx, lx - 2, ly - 2.6, 2.7, "#f7a8c4");
          circ(ctx, lx - 2, ly - 3.4, 1.7, "#f28ba0");
          circ(ctx, lx - 2, ly - 3, 0.9, "#ffd60a");
        }
      }
      // Animated pond glints (Full only, rides existing paints).
      if (isWater && animated && !(city === "emberloft" && y >= 19)) {
        const phase = now / 700 + x * 1.7 + y * 2.3;
        const off = Math.sin(phase) * 4;
        const alpha = 0.35 + 0.4 * (0.5 + 0.5 * Math.sin(phase * 1.6));
        ctx.strokeStyle = city === "emberloft"
          ? `rgba(255,190,70,${alpha.toFixed(3)})`
          : `rgba(255,255,255,${alpha.toFixed(3)})`;
        ctx.lineWidth = 1.8;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(sx - 10 + off, sy - 2);
        ctx.quadraticCurveTo(sx - 4 + off, sy - 4, sx + 2 + off, sy - 2);
        ctx.moveTo(sx + 1 - off, sy + 4.5);
        ctx.quadraticCurveTo(sx + 6 - off, sy + 2.5, sx + 12 - off, sy + 4.5);
        ctx.stroke();
        if (tier === 0 && h > 0.7) {
          const tw = 0.5 + 0.5 * Math.sin(now / 420 + x * 3.1 + y);
          star(ctx, sx - 6 + h * 12, sy - 5 + h * 6, 2.2 + tw * 1.6,
            `rgba(255,255,255,${(0.35 + tw * 0.55).toFixed(3)})`);
        }
      }
      // Wild extras: mushrooms / pebbles near the wild edges.
      if (tier === 0 && kind.startsWith("grass") && h > 0.86) {
        const mx = sx - 10 + hash(x * 11, y) * 20;
        const my = sy + 1 + hash(x, y * 11) * 5;
        ctx.fillStyle = "#fdf6df";
        ctx.fillRect(mx - 1.4, my - 2.5, 2.8, 3.5);
        ctx.beginPath();
        ctx.ellipse(mx, my - 2.5, 4.4, 2.8, 0, Math.PI, Math.PI * 2);
        ctx.fillStyle = "#d93a3a";
        ctx.fill();
        circ(ctx, mx - 1.6, my - 4, 0.9, "#ffffff");
        circ(ctx, mx + 1.8, my - 3.4, 0.7, "#ffffff");
      }
    }
  }
  // Building contact shadows + bright door aprons. The apron is
  // the ground half of the door axis (sign -> canopy -> door ->
  // apron): a pale stone diamond spilling south from the threshold
  // with a saturated accent mat, drawn at EVERY tier including
  // Lite so the entry tile is findable before the facade is.
  for (const b of scene.buildings) {
    if (!lite) {
      const corners: Pt[] = [
        [b.x, b.y], [b.x + b.w, b.y], [b.x + b.w, b.y + b.h], [b.x, b.y + b.h],
      ].map(([tx, ty]) => {
        const p = isoProject(tx as number, ty as number);
        return [p.x - camX + 9, p.y - camY + 7] as Pt;
      });
      poly(ctx, corners, "rgba(24,64,40,.20)", false);
    }
    const mat = isoProject(b.doorX + 0.5, b.y + b.h + 0.52);
    const mx = mat.x - camX, my = mat.y - camY;
    if (mx > -60 && mx < ISO_VIEW_W + 60 && my > -30 && my < ISO_VIEW_H + 30) {
      // Warm lantern pool on the stones.
      if (!lite) ell(ctx, mx, my, 27, 13, "rgba(255,205,84,.20)");
      // Apron/mat as ground-plane quads aligned with the door:
      // back/front edges parallel to the SW wall, sides along
      // the south ground axis — same geometry as the step above.
      const gq = (half: number, out0: number, out1: number): Pt[] => {
        const c = b.doorX + 0.5, south = b.y + b.h;
        return [
          [c - half, south + out0], [c + half, south + out0],
          [c + half, south + out1], [c - half, south + out1],
        ].map(([tx, ty]) => {
          const q = isoProject(tx as number, ty as number);
          return [q.x - camX, q.y - camY] as Pt;
        });
      };
      poly(ctx, gq(0.95, 0.04, 1.02), "#f3e5bd");
      poly(ctx, gq(0.78, 0.14, 0.9), shade(b.accent, 0.95), false);
      poly(ctx, gq(0.58, 0.26, 0.76), "#fffdf4", false);
      // Apron edge ticks along the front edge, toward the street.
      const tick = (u: number): Pt => {
        const q = isoProject(b.doorX + 0.5 + u, b.y + b.h + 1.02);
        return [q.x - camX, q.y - camY];
      };
      line(ctx, tick(-0.3), tick(0), shade(b.accent, 0.8), 2.4);
      line(ctx, tick(0.3), tick(0), shade(b.accent, 0.8), 2.4);
    }
  }
  // Pond dock: short plank jetty over the south-bank water tile
  // (visual only — the water stays unwalkable), with mooring posts
  // drawn in the foreground layer.
  if (!lite && (scene.city ?? "town") === "town" && T.water.has(key(11, 18)) && T.path.has(key(11, 19))) {
    const c = isoProject(11.5, 18.55);
    const sx = c.x - camX, sy = c.y - camY;
    if (sx > -60 && sx < ISO_VIEW_W + 60 && sy > -40 && sy < ISO_VIEW_H + 40) {
      const sprite = tileSprite("dock", 2);
      if (sprite) ctx.drawImage(sprite.canvas, sx - TILE_AX, sy - TILE_AY, TILE_SPR_W, TILE_SPR_H);
      // Rope + bucket on the jetty.
      line(ctx, [sx + 12, sy - 4], [sx + 17, sy + 2], "#8a6a45", 1.8);
      poly(ctx, [[sx - 13, sy + 1], [sx - 6, sy + 1], [sx - 7, sy + 7], [sx - 12, sy + 7]], "#4361ee");
      ell(ctx, sx - 9.5, sy + 1, 3.6, 1.5, "#bfe6f7");
    }
  }
  // District-exit causeway: cobbles continue off the east edge,
  // then the chevrons that mark the way out.
  for (const ex of scene.exits) {
    const c = isoProject(ex.x + 0.5, ex.y + 0.5);
    const sx = c.x - camX, sy = c.y - camY;
    const dir = ex.dir ?? 1;
    if (!lite) {
      const beyond = isoProject(ex.x + 0.5 + dir, ex.y + 0.5);
      const bx = beyond.x - camX, by = beyond.y - camY;
      poly(ctx, [
        [bx - 22 * dir, by], [bx, by + 11], [bx, by + 23], [bx - 22 * dir, by + 12],
      ], "#85643e", false);
      const sprite = tileSprite("cobble", 3);
      if (sprite) ctx.drawImage(sprite.canvas, bx - TILE_AX, by - TILE_AY, TILE_SPR_W, TILE_SPR_H);
    }
    glow(ctx, sx, sy, 17, 0.55);
    ctx.strokeStyle = "#b8860b";
    ctx.lineWidth = 3.4;
    ctx.lineCap = "round";
    for (const off of [-8, 2]) {
      ctx.beginPath();
      ctx.moveTo(sx + off * dir, sy - 7);
      ctx.lineTo(sx + (off + 8) * dir, sy);
      ctx.lineTo(sx + off * dir, sy + 7);
      ctx.stroke();
    }
  }
}

// ---- Buildings ----
//
// Each building is drawn once into a cached bitmap (see
// buildingBitmap below) and blitted as depth slices. All base
// props (crates, benches, display stand, pots) live INSIDE the
// bitmap, so they inherit the slice depth of the wall segment
// behind them — a character in front of any part of the south or
// east face still draws over wall and props alike, and the tile
// left of each door never clips. Facade composition (mockup): the
// SW face is the front — a door bay IN the SW wall plane on the
// door axis (sign above, striped porch canopy, posts + lanterns,
// saturated double door, bright apron; every long edge follows
// the wall slope, see isoDoorBayGeometry) with windows in symmetric
// pairs flanking it; the SE face is secondary (smaller, muted,
// sparser windows, no porch/sign/props competing). Nothing —
// props, card banners, ivy, dormer, hanging sign — is drawn
// over the door bay; base props hug the wall ends and are
// guard-checked against the door column so a moved building
// (parallel layout work) cannot reintroduce the occlusion.
interface BuildingStyle {
  emblem: string;
  chimney: boolean;
  smoke: boolean;
  dormer: boolean;
  flag: boolean;
  cupola: boolean;
  ivy: boolean;
  shutters: boolean;
  hangingSign: boolean;
  wreath: boolean;
  // Saturated door-leaf color: the single most findable element
  // on the facade, color-coded per building like the mockup
  // (blue Album Hall doors, green Grove, red shop).
  door: string;
  canopyHalf: number; // porch canopy half-width in screen px
  // Iso-only storybook palette/material (classic renderer keeps
  // its own flat colors from the town data). Warm plaster walls
  // for every building so roofs read as caps, not tents; the shop
  // roof goes mockup red instead of classic purple.
  wall: string;
  roof: string;
  accent: string;
  timber: string;
  material: "plaster" | "stone" | "siding";
}

function buildingStyle(dest: string, season: TownSeason = DEFAULT_TOWN_SEASON): BuildingStyle {
  const base: BuildingStyle = {
    emblem: "star", chimney: false,
    smoke: false, dormer: false, flag: false, cupola: false,
    ivy: false, shutters: false, hangingSign: false,
    wreath: false, door: "#a52a24", canopyHalf: 29,
    wall: "#fbeed2", roof: "#c93b32", accent: "#2e9e8b",
    timber: "#6f4525", material: "plaster",
  };
  switch (dest) {
    case "lab":
      return { ...base, emblem: "flask", chimney: true, dormer: true,
        door: "#177e6e",
        wall: "#fff1cf", roof: "#c93b32", accent: "#2e9e8b", material: "siding" };
    case "club":
      return {
        ...base, emblem: "leaf", flag: true,
        ivy: true, shutters: true, chimney: true,
        door: "#1e6b45", canopyHalf: 33,
        wall: "#f3e5bd", roof: "#2f7a52", accent: "#ffd60a",
        timber: "#5d4020", material: "stone",
      };
    case "center":
      return { ...base, emblem: "card", cupola: true,
        door: "#2456b8", canopyHalf: 32,
        wall: "#fdf0d0", roof: "#2f62c4", accent: "#d93a3a" };
    case "house":
      return {
        ...base, emblem: "heart", chimney: true, smoke: true,
        dormer: true, shutters: true, wreath: isoTownDecorForSeason(season).wreath,
        door: "#b03030", canopyHalf: 34,
        wall: "#f7dcb0", roof: "#9a5a2e", accent: "#d93a3a", material: "siding",
      };
    case "shop":
      return {
        ...base, emblem: "card",
        hangingSign: true,
        door: "#a52a24", canopyHalf: 28,
        wall: "#fbe3bb", roof: "#c93b32", accent: "#d93a3a",
      };
    case "harborClub":
      return { ...base, emblem: "wave", flag: true, shutters: true,
        door: "#1565c0", canopyHalf: 33,
        wall: "#fdf3d8", roof: "#1565c0", accent: "#ffd60a", material: "siding" };
    case "cottage":
      return { ...base, emblem: "wave", chimney: true, smoke: true, shutters: true,
        door: "#2e9fd8", wall: "#f7dcb0", roof: "#8a5a33", accent: "#2e9fd8",
        material: "siding" };
    case "lighthouse":
      return { ...base, emblem: "star", cupola: true,
        door: "#d93a3a", wall: "#ffffff", roof: "#d93a3a", accent: "#ffd60a",
        material: "stone" };
    case "mindMuscle":
      return { ...base, emblem: "star", hangingSign: true,
        door: "#7b2ff7", wall: "#f3e9c8", roof: "#b5651d", accent: "#7b2ff7" };
    case "stillfistClub":
      return { ...base, emblem: "leaf", flag: true, ivy: true, cupola: true,
        door: "#3a0ca3", canopyHalf: 33,
        wall: "#efe6ff", roof: "#3a0ca3", accent: "#ffd60a", material: "stone" };
    case "scrollHall":
      return { ...base, emblem: "card", cupola: true,
        door: "#4361ee", wall: "#dff6f3", roof: "#4361ee", accent: "#ffd60a" };
    case "kilnShop":
      return { ...base, emblem: "flame", chimney: true, smoke: true, hangingSign: true,
        door: "#c1121f", wall: "#f7dcb0", roof: "#c1121f", accent: "#f4842c" };
    case "emberloftClub":
      return { ...base, emblem: "flame", flag: true, chimney: true,
        door: "#e4572e", canopyHalf: 33,
        wall: "#fdf0d0", roof: "#e4572e", accent: "#ffd60a", material: "stone" };
    case "roostHall":
      return { ...base, emblem: "star", dormer: true, shutters: true,
        door: "#7a3b1d", wall: "#ffe8d6", roof: "#7a3b1d", accent: "#2e86de",
        material: "siding" };
    default:
      return { ...base, chimney: true };
  }
}

// Iso crate / barrel / pot / bench props in screen space, anchored
// at their ground-contact point (x, y).
function drawCrate(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, tint = "#c98d54") {
  const w = 11 * s, h = 5.5 * s, bh = 11 * s;
  poly(ctx, [[x - w, y - bh], [x, y - bh + h], [x, y], [x - w, y - h]], shade(tint, 0.92));
  poly(ctx, [[x, y - bh + h], [x + w, y - bh], [x + w, y - h], [x, y]], shade(tint, 0.74));
  poly(ctx, [[x, y - bh - h], [x + w, y - bh], [x, y - bh + h], [x - w, y - bh]], shade(tint, 1.12));
  line(ctx, [x - w + 1.5, y - bh + 1], [x - 1.5, y - 2], "rgba(93,55,23,.7)", 1.6);
  line(ctx, [x - w + 1.5, y - h - 1], [x - 1.5, y - bh + h - 1], "rgba(93,55,23,.7)", 1.6);
  line(ctx, [x + 1.5, y - 2], [x + w - 1.5, y - bh + 1], "rgba(93,55,23,.55)", 1.6);
}

function drawBarrel(ctx: CanvasRenderingContext2D, x: number, y: number, s: number) {
  const w = 7.5 * s, h = 15 * s;
  ctx.beginPath();
  ctx.moveTo(x - w, y - h + 3);
  ctx.quadraticCurveTo(x - w - 1.6, y - h / 2, x - w + 1, y - 1);
  ctx.lineTo(x + w - 1, y - 1);
  ctx.quadraticCurveTo(x + w + 1.6, y - h / 2, x + w, y - h + 3);
  ctx.closePath();
  ctx.fillStyle = "#a9743f";
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ell(ctx, x, y - h + 3, w, 3.2 * s, "#c98d54");
  ctx.beginPath();
  ctx.ellipse(x, y - h + 3, w, 3.2 * s, 0, 0, Math.PI * 2);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.3;
  ctx.stroke();
  for (const t of [0.3, 0.68]) {
    ctx.beginPath();
    ctx.ellipse(x, y - h * t, w + 0.8, 3 * s, 0, 0.15, Math.PI - 0.15);
    ctx.strokeStyle = "#5d3717";
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  line(ctx, [x - w * 0.4, y - h + 5], [x - w * 0.45, y - 3], "rgba(93,55,23,.6)", 1.4);
  line(ctx, [x + w * 0.35, y - h + 5], [x + w * 0.4, y - 3], "rgba(93,55,23,.6)", 1.4);
}

function drawPotPlant(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, blooms = "#f28ba0") {
  poly(ctx, [
    [x - 6 * s, y - 8 * s], [x + 6 * s, y - 8 * s],
    [x + 4.4 * s, y], [x - 4.4 * s, y],
  ], "#c96f4a");
  ell(ctx, x, y - 8 * s, 6 * s, 2.2 * s, "#8a4a2e");
  const rand = rng(Math.round(x * 3 + y));
  for (let i = 0; i < 7; i++) {
    const a = -Math.PI / 2 + (rand() - 0.5) * 1.9;
    const len = (9 + rand() * 6) * s;
    const tx = x + Math.cos(a) * len, ty = y - 8 * s + Math.sin(a) * len;
    line(ctx, [x, y - 8 * s], [tx, ty], "#2e8b4a", 2);
    ell(ctx, tx, ty, 3.4 * s, 2 * s, i % 2 ? "#3d9e4d" : "#55b96a");
  }
  for (let i = 0; i < 4; i++) {
    circ(ctx, x - 6 * s + rand() * 12 * s, y - 13 * s - rand() * 6 * s, 2 * s, blooms);
  }
}

function drawBenchProp(ctx: CanvasRenderingContext2D, x: number, y: number, flip: number) {
  // Seat runs along the SW face direction (or mirrored for SE).
  const dx = 15 * flip, dy = 7.5;
  const seat: Pt[] = [[x - dx, y - 9 - dy], [x + dx, y - 9 + dy], [x + dx - 4 * flip, y - 5 + dy], [x - dx - 4 * flip, y - 5 - dy]];
  // Legs + back posts first.
  for (const t of [0.08, 0.92]) {
    const px = x - dx + dx * 2 * t, py = y - dy + dy * 2 * t;
    line(ctx, [px, py - 6], [px, py + 1], TIMBER_D, 3);
    line(ctx, [px - 4 * flip, py - 4], [px - 4 * flip, py + 2], TIMBER_D, 3);
    line(ctx, [px + 3 * flip, py - 9], [px + 3 * flip, py - 21], TIMBER_D, 3);
  }
  poly(ctx, seat, "#b57e46");
  line(ctx, [x - dx, y - 7.6 - dy], [x + dx, y - 7.6 + dy], "rgba(93,55,23,.65)", 1.6);
  // Backrest slats.
  for (const up of [15, 20.5]) {
    line(ctx, [x - dx + 3 * flip, y - up - dy], [x + dx + 3 * flip, y - up + dy], "#c98d54", 4.2);
    line(ctx, [x - dx + 3 * flip, y - up - dy], [x + dx + 3 * flip, y - up + dy], "rgba(93,55,23,.5)", 1.2);
  }
}

function drawPackStand(ctx: CanvasRenderingContext2D, x: number, y: number, accent: string) {
  // Card-pack display stand: A-frame shelves of colorful packs,
  // front sheared into the SW wall plane it stands against.
  ctx.save();
  ctx.translate(x, y);
  ctx.transform(22 / Math.hypot(22, 11), 11 / Math.hypot(22, 11), 0, 1, 0, 0);
  ctx.translate(-x, -y);
  ell(ctx, x, y + 2, 17, 5, "rgba(24,64,40,.3)");
  line(ctx, [x - 13, y], [x - 9, y - 30], TIMBER_D, 3.4);
  line(ctx, [x + 13, y], [x + 9, y - 30], TIMBER_D, 3.4);
  line(ctx, [x - 11, y - 14], [x + 11, y - 14], TIMBER_D, 2.6);
  const packColors = ["#d93a3a", "#4361ee", "#ffd60a", "#2e9e5b", "#c77dff", "#f4842c"];
  const rand = rng(1234);
  for (let shelf = 0; shelf < 3; shelf++) {
    const sy = y - 6 - shelf * 10;
    const half = 13 - shelf * 1.6;
    poly(ctx, [[x - half, sy], [x + half, sy], [x + half - 2, sy + 3.4], [x - half + 2, sy + 3.4]], "#8a5a33");
    for (let i = 0; i < 4; i++) {
      const px = x - half + 3 + i * ((half * 2 - 6) / 3.4);
      const c = packColors[Math.floor(rand() * packColors.length)] as string;
      ctx.save();
      ctx.translate(px, sy - 5.5);
      ctx.rotate((rand() - 0.5) * 0.14);
      ctx.beginPath();
      ctx.roundRect(-3.6, -5.5, 7.2, 11, 1.4);
      ctx.fillStyle = c;
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.1;
      ctx.stroke();
      star(ctx, 0, -1, 2.6, "#fff7d6");
      ctx.fillStyle = "rgba(255,255,255,.75)";
      ctx.fillRect(-2.6, 2.6, 5.2, 1.6);
      ctx.restore();
    }
  }
  // Header card on top.
  emblem(ctx, "card", x, y - 38, 8, accent);
  ctx.restore();
}

function drawHedgeBlob(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, blooms: string) {
  ell(ctx, x, y + 1, 15 * s, 4.6 * s, "rgba(24,64,40,.3)");
  circ(ctx, x - 9 * s, y - 6 * s, 8 * s, "#2e8b4a");
  circ(ctx, x + 9 * s, y - 6 * s, 8 * s, "#2e8b4a");
  circ(ctx, x, y - 10 * s, 10.5 * s, "#359e55");
  circ(ctx, x - 4 * s, y - 13 * s, 6.5 * s, "#47ad58");
  circ(ctx, x + 5 * s, y - 12 * s, 5.5 * s, "#55b96a");
  const rand = rng(Math.round(x + y * 2));
  for (let i = 0; i < 7; i++) {
    circ(ctx, x - 12 * s + rand() * 24 * s, y - 6 * s - rand() * 10 * s, 1.9 * s, blooms);
  }
}

function drawIsoBuilding(
  ctx: CanvasRenderingContext2D, scene: IsoScene, b: IsoBuilding,
  camX: number, camY: number, detail: number,
) {
  const lite = detail >= 2;
  const season = scene.season ?? DEFAULT_TOWN_SEASON;
  const decor = isoTownDecorForSeason(season);
  const style = buildingStyle(b.dest, season);
  const { wallH, total: H, doorTop } = isoBuildingProportions(b);
  const P = (tx: number, ty: number, up = 0): Pt => {
    const p = isoProject(tx, ty);
    return [p.x - camX, p.y - camY - up];
  };
  // Face-local points: SW face u = tile x along south edge;
  // SE face v = tile y along east edge. `up` is height in px.
  // doorC is the facade axis: sign, canopy, door, apron, and the
  // symmetric window pairs all key off it, wherever layout puts it.
  const doorC = b.doorX + 0.5;
  const SW = (u: number, up: number): Pt => P(u, b.y + b.h, up);
  const SE = (v: number, up: number): Pt => P(b.x + b.w, v, up);
  const facePt = (face: "sw" | "se", u: number, up: number): Pt =>
    face === "sw" ? SW(u, up) : SE(u, up);
  const faceQuad = (
    face: "sw" | "se", u0: number, u1: number, up0: number, up1: number,
    fill: string, stroke = false,
  ) => poly(ctx, [
    facePt(face, u0, up0), facePt(face, u1, up0),
    facePt(face, u1, up1), facePt(face, u0, up1),
  ], fill, stroke);
  const faceLine = (
    face: "sw" | "se", u0: number, up0: number, u1: number, up1: number,
    color: string, w: number,
  ) => line(ctx, facePt(face, u0, up0), facePt(face, u1, up1), color, w);
  // Arched-top panel outline in face coords (door / window).
  const archPts = (
    face: "sw" | "se", uC: number, upBase: number, upSpring: number,
    ru: number, rv: number,
  ): Pt[] => {
    const pts: Pt[] = [facePt(face, uC - ru, upBase), facePt(face, uC - ru, upSpring)];
    for (let i = 1; i < 7; i++) {
      const a = Math.PI - (i / 7) * Math.PI;
      pts.push(facePt(face, uC + Math.cos(a) * ru, upSpring + Math.sin(a) * rv));
    }
    pts.push(facePt(face, uC + ru, upSpring), facePt(face, uC + ru, upBase));
    return pts;
  };

  // Footprint corners: N, E, S, W (ground + wall top).
  const e = P(b.x + b.w, b.y);
  const s = P(b.x + b.w, b.y + b.h), w = P(b.x, b.y + b.h);
  const nT = P(b.x, b.y, wallH), eT = P(b.x + b.w, b.y, wallH);
  const sT = P(b.x + b.w, b.y + b.h, wallH), wT = P(b.x, b.y + b.h, wallH);

  if (!lite) {
    // Contact shadow spilling south-east of the walls.
    poly(ctx, [
      [w[0] - 4, w[1] + 3], [s[0] + 6, s[1] + 6], [e[0] + 10, e[1] + 3],
      [s[0] + 16, s[1] + 13], [w[0] + 6, w[1] + 10],
    ], "rgba(24,64,40,.22)", false);
  }

  // Walls: southwest face (W-S, sunlit front facade) + southeast
  // face (S-E, deliberately darker/secondary).
  poly(ctx, [w, s, sT, wT], shade(style.wall, 1.0));
  poly(ctx, [s, e, eT, sT], shade(style.wall, 0.76));

  if (!lite) {
    // Stucco / siding texture, clipped per face.
    for (const [face, u0, u1] of [
      ["sw", b.x, b.x + b.w], ["se", b.y, b.y + b.h],
    ] as ["sw" | "se", number, number][]) {
      ctx.save();
      ctx.beginPath();
      const quad = [
        facePt(face, u0, 0), facePt(face, u1, 0),
        facePt(face, u1, wallH), facePt(face, u0, wallH),
      ];
      quad.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
      ctx.closePath();
      ctx.clip();
      if (style.material === "siding") {
        for (let up = 13; up < wallH - 4; up += 6) {
          faceLine(face, u0, up, u1, up, "rgba(120,90,50,.20)", 1.5);
          faceLine(face, u0, up + 1.6, u1, up + 1.6, "rgba(255,252,238,.35)", 1.1);
        }
      } else if (style.material === "stone") {
        for (let up = 17; up < wallH - 4; up += 9) {
          faceLine(face, u0, up, u1, up, "rgba(110,92,64,.22)", 1.6);
          for (let u = u0 + 0.5; u < u1; u += 1) {
            faceLine(face, u, up - 8, u, up - 1, "rgba(110,92,64,.18)", 1.3);
          }
        }
      } else {
        // Warm plaster mottling: soft sun patches, no hard lines.
        const prand = rng(b.x * 13 + b.y * 29 + (face === "se" ? 7 : 0));
        for (let i = 0; i < 9; i++) {
          const pp = facePt(face, u0 + prand() * (u1 - u0), 14 + prand() * (wallH - 22));
          ell(ctx, pp[0], pp[1], 9 + prand() * 10, 4 + prand() * 4,
            i % 2 ? "rgba(255,246,214,.30)" : "rgba(196,152,96,.16)");
        }
      }
      const rand = rng(b.x * 31 + b.y * 17 + (face === "se" ? 5 : 0));
      for (let i = 0; i < 22; i++) {
        const p = facePt(face, u0 + rand() * (u1 - u0), 12 + rand() * (wallH - 18));
        circ(ctx, p[0], p[1], 1.1, "rgba(120,90,50,.18)");
      }
      ctx.restore();
    }
    // Stone foundation band with block joints.
    for (const [face, u0, u1] of [
      ["sw", b.x, b.x + b.w], ["se", b.y, b.y + b.h],
    ] as ["sw" | "se", number, number][]) {
      faceQuad(face, u0, u1, 0, 10, face === "sw" ? "#b3a284" : "#97876a");
      faceLine(face, u0, 10, u1, 10, "rgba(70,58,40,.7)", 2);
      faceLine(face, u0, 5, u1, 5, "rgba(70,58,40,.45)", 1.3);
      for (let u = u0 + 0.5; u < u1; u += 0.5) {
        const off = Math.round((u - u0) * 2) % 2 ? 0 : 0.25;
        faceLine(face, u + off * 0, 0.4, u, 4.7, "rgba(70,58,40,.45)", 1.3);
        faceLine(face, u + 0.25, 5.3, u + 0.25, 9.6, "rgba(70,58,40,.45)", 1.3);
      }
    }
    // Timber framing: corner posts, studs, rails, diagonal braces.
    for (const [face, u0, u1] of [
      ["sw", b.x, b.x + b.w], ["se", b.y, b.y + b.h],
    ] as ["sw" | "se", number, number][]) {
      const timber = face === "sw" ? style.timber : shade(style.timber, 0.78);
      // Eave beam + mid rail + sill rail: the horizontal bands
      // that make the taller wall read as two storybook storeys.
      // On the front face the mid/sill rails Sundered across the door
      // bay so no timber band crosses the door or its canopy.
      faceQuad(face, u0, u1, wallH - 4.6, wallH, timber);
      const midRail = doorTop - 5;
      const railSegs: [number, number][] = face === "sw"
        ? [[u0, doorC - 1.02], [doorC + 1.02, u1]]
        : [[u0, u1]];
      for (const [r0, r1] of railSegs) {
        if (r1 - r0 < 0.12) continue;
        faceQuad(face, r0, r1, midRail, midRail + 3.4, timber);
        faceQuad(face, r0, r1, 10, 13.2, timber);
      }
      for (let u = u0; u <= u1; u += 1) {
        const corner = u === u0 || u === u1;
        // No studs inside the door bay; bay-edge posts frame it.
        if (face === "sw" && !corner && Math.abs(u - doorC) < 1.05) continue;
        faceQuad(face, u - (corner ? 0.085 : 0.05), u + (corner ? 0.085 : 0.05),
          10, wallH, timber);
      }
      if (face === "sw") {
        for (const bu of [doorC - 1.0, doorC + 1.0]) {
          if (bu > u0 + 0.1 && bu < u1 - 0.1) {
            faceQuad(face, bu - 0.065, bu + 0.065, 10, wallH - 4.6, timber);
          }
        }
      }
      for (let u = u0; u < u1; u += 1) {
        // Diagonal braces in the upper panel only, and never in
        // the panels the sign/canopy/door axis passes through.
        if (face === "sw" && Math.abs(u + 0.5 - doorC) < 1.25) continue;
        const flip = Math.round(u - u0) % 2 === 0;
        faceLine(face, u + 0.12, flip ? midRail + 4.4 : wallH - 5.6,
          u + 0.88, flip ? wallH - 5.6 : midRail + 4.4, timber, 2.2);
      }
    }
    // S-corner post cap.
    circ(ctx, sT[0], sT[1] - 1, 3.2, TIMBER_D, true);
  }

  // ---- Front facade (SW) + secondary face (SE) ----
  //
  // Door bay first: a pale plaster panel on the SW face behind a
  // porch that lies IN the wall plane (canopy, posts, lanterns,
  // double door all keyed to isoDoorBayGeometry, long edges on
  // the wall slope — a screen-facing door read as pasted on).
  // Findability comes from size/color instead: the leaf spans
  // 1.1 tiles / 48-60px tall in a saturated per-building color
  // with a cream frame, gold knobs, and glowing glass, on a
  // strict axis with the sign above and apron below.
  // Windows flank it in symmetric pairs; the SE face gets smaller,
  // muted, sparser windows and nothing else.
  const glass = b.dest === "center" || b.dest === "scrollHall" ? "#a8dcf5"
    : b.dest === "club" || b.dest === "stillfistClub" ? "#d8f2c0"
    : b.dest === "harborClub" || b.dest === "cottage" ? "#bfe9fb"
    : b.dest === "shop" || b.dest === "kilnShop" || b.dest === "mindMuscle" ? "#ffe9a8" : "#fff3a6";
  const winBase = b.h >= 5 ? 19 : 17;
  const winSpring = doorTop - 14;
  // Pale bay panel + timber inner border (front face only).
  faceQuad("sw", doorC - 1.0, doorC + 1.0, 0, wallH - 18, "#fff3d6", true);
  if (!lite) {
    faceLine("sw", doorC - 0.92, 2, doorC - 0.92, wallH - 20, style.timber, 2.4);
    faceLine("sw", doorC + 0.92, 2, doorC + 0.92, wallH - 20, style.timber, 2.4);
    faceLine("sw", doorC - 0.92, wallH - 20, doorC + 0.92, wallH - 20, style.timber, 2.4);
  }
  const drawWindow = (
    face: "sw" | "se", uC: number,
    opts: { display?: boolean; outer?: boolean; secondary?: boolean } = {},
  ) => {
    const secondary = Boolean(opts.secondary);
    const ru = secondary ? 0.2 : opts.display ? 0.29 : 0.26;
    const upB = secondary ? winBase + 2 : winBase;
    const upS = secondary ? winSpring - 7 : winSpring;
    const glassFill = secondary ? shade(glass, 0.74) : glass;
    if (lite) {
      poly(ctx, archPts(face, uC, upB - 1.4, upS, ru + 0.06, 5.8), TIMBER_D);
      poly(ctx, archPts(face, uC, upB, upS, ru, 5), glassFill, false);
      faceLine(face, uC, upB, uC, upS + 4, TIMBER_D, 1.6);
      return;
    }
    // Shutters only on the OUTER pair — the flanking pair stays
    // clean so nothing crowds the lanterns/door bay.
    if (style.shutters && opts.outer && !secondary) {
      const shut = shade(style.accent, 0.95);
      faceQuad(face, uC - ru - 0.16, uC - ru - 0.03, upB, upS + 2, shut, true);
      faceQuad(face, uC + ru + 0.03, uC + ru + 0.16, upB, upS + 2, shut, true);
    }
    poly(ctx, archPts(face, uC, upB - 1.6, upS, ru + 0.07, 6.2), TIMBER_D);
    poly(ctx, archPts(face, uC, upB, upS, ru, 5.4), glassFill, false);
    const c = facePt(face, uC, (upB + upS) / 2 + 1);
    if (!secondary && (opts.display || b.dest === "center" || b.dest === "shop")) {
      const cols = ["#d93a3a", "#4361ee", "#ffd60a"];
      for (let i = -1; i <= 1; i++) {
        const p = facePt(face, uC + i * 0.16, upB + 6.2);
        ctx.save();
        ctx.translate(p[0], p[1]);
        // Cards lie in the window's wall plane, not screen-flat.
        const bx = (face === "sw" ? 22 : -22) / Math.hypot(22, 11);
        ctx.transform(bx, 11 / Math.hypot(22, 11), 0, 1, 0, 0);
        ctx.rotate(i * 0.1);
        ctx.beginPath();
        ctx.roundRect(-3.4, -5, 6.8, 10, 1.2);
        ctx.fillStyle = cols[i + 1] as string;
        ctx.fill();
        ctx.strokeStyle = INK;
        ctx.lineWidth = 1;
        ctx.stroke();
        star(ctx, 0, -0.6, 2.2, "#fff7d6");
        ctx.restore();
      }
      faceLine(face, uC - ru, upB + 1.2, uC + ru, upB + 1.2, TIMBER, 2.4);
    } else if (!secondary && (b.dest === "lab" || b.dest === "club")) {
      ctx.save();
      ctx.translate(c[0], c[1]);
      const bx = (face === "sw" ? 22 : -22) / Math.hypot(22, 11);
      ctx.transform(bx, 11 / Math.hypot(22, 11), 0, 1, 0, 0);
      emblem(ctx, b.dest === "lab" ? "flask" : "leaf", 0, 0,
        b.dest === "lab" ? 6.2 : 5.4,
        b.dest === "lab" ? style.accent : "#2d6a4f");
      ctx.restore();
    } else if (!secondary) {
      const l = facePt(face, uC - ru, upS + 3.2);
      const r = facePt(face, uC + ru, upS + 3.2);
      poly(ctx, [l, c, [l[0], l[1] + 8]], shade(style.accent, 0.95), false);
      poly(ctx, [r, c, [r[0], r[1] + 8]], shade(style.accent, 0.95), false);
    }
    faceLine(face, uC, upB, uC, upS + 4.4, TIMBER_D, 1.8);
    if (!secondary) {
      faceLine(face, uC - ru, (upB + upS) / 2 + 2, uC + ru, (upB + upS) / 2 + 2, TIMBER_D, 1.6);
      const hl0 = facePt(face, uC - ru * 0.55, upS + 3);
      const hl1 = facePt(face, uC + ru * 0.1, upB + 3);
      line(ctx, hl0, hl1, "rgba(255,255,255,.55)", 2.6);
    }
    faceQuad(face, uC - ru - 0.08, uC + ru + 0.08, upB - 3.4, upB - 1.4, TIMBER);
    // Flower box under front windows only (east face stays plain).
    if (face === "sw" && !secondary) {
      faceQuad(face, uC - ru, uC + ru, upB - 8.4, upB - 3.6, "#8a5a33", true);
      const rand = rng(Math.round(uC * 13));
      const bloomCols = [style.accent, "#f28ba0", "#ffd60a", "#ffffff"];
      for (let i = 0; i < 6; i++) {
        const p = facePt(face, uC - ru + rand() * ru * 2, upB - 4.6 + rand() * 2);
        circ(ctx, p[0], p[1] - 2.2, 3.1, i % 2 ? "#359e55" : "#47ad58");
        circ(ctx, p[0] + 1.4, p[1] - 4, 1.9,
          bloomCols[Math.floor(rand() * bloomCols.length)] as string);
      }
    }
  };
  // Symmetric window pairs around the door axis. A pair is drawn
  // only when BOTH sides fit on the facade, so the front always
  // reads balanced wherever layout places the door.
  let swPairs = 0;
  for (const off of [1.38, 2.58, 3.78]) {
    if (doorC - off < b.x + 0.34 || doorC + off > b.x + b.w - 0.34) continue;
    const display = (b.dest === "shop" || b.dest === "center") && off < 2;
    drawWindow("sw", doorC - off, { display, outer: off > 2 });
    drawWindow("sw", doorC + off, { display, outer: off > 2 });
    swPairs++;
  }
  if (swPairs === 0) {
    // Door hard against a corner: fall back to tile windows that
    // clear the bay, rather than leaving the front blank.
    for (let i = 0; i < b.w; i++) {
      const uC = b.x + i + 0.5;
      if (Math.abs(uC - doorC) > 1.15) drawWindow("sw", uC);
    }
  }
  // Secondary east face: every other tile, smaller and muted,
  // and never the corner window when the door sits at that end.
  for (let i = 0; i < b.h; i += 2) {
    const vC = b.y + i + 0.5;
    if (vC > b.y + b.h - 1.1 && doorC > b.x + b.w - 1.3) continue;
    drawWindow("se", vC, { secondary: true });
  }

  // ---- Porch + door (in the SW wall plane) ----
  // All anchor points come from isoDoorBayGeometry: door/frame/
  // sign/canopy edges run parallel to the wall slope, posts stand
  // vertical on ground points south of the wall, and the canopy
  // is a real sloped plane from its wall back-edge to a front
  // edge offset south — nothing is a screen-facing rectangle.
  const apex = doorTop;
  const canHalfTiles = style.canopyHalf / 22;
  const signSpanTiles = Math.min(b.w - 0.24, isoSignWidth(b) / 22);
  const bay = isoDoorBayGeometry(b, wallH, doorTop, signSpanTiles, canHalfTiles);
  const bp = (pt: IsoPoint): Pt => [pt.x - camX, pt.y - camY];
  const wallPt = (u: number, up: number, out = 0): Pt => P(u, b.y + b.h + out, up);
  // Two-tier stone step + accent mat on the ground plane, edges
  // parallel to the wall (back/front) and the south axis (sides).
  poly(ctx, bay.step.map(bp), "#b8ab90");
  poly(ctx, bay.mat.map(bp), shade(style.accent, 0.92), false);
  // Porch posts: vertical timbers on the step corners, capitals
  // and base blocks skewed along the wall direction.
  for (let i = 0; i < 2; i++) {
    const base = bp(bay.postBases[i] as IsoPoint);
    const top = bp(bay.postTops[i] as IsoPoint);
    ctx.fillStyle = TIMBER_D;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.4;
    ctx.fillRect(base[0] - 2.6, top[1], 5.2, base[1] - top[1] + 3);
    ctx.strokeRect(base[0] - 2.6, top[1], 5.2, base[1] - top[1] + 3);
    for (const cy of [top[1] - 2.5, base[1] - 1]) {
      poly(ctx, [
        [base[0] - 5.4, cy + 2.7], [base[0] + 5.4, cy - 2.7],
        [base[0] + 5.4, cy + 1.8], [base[0] - 5.4, cy + 7.2],
      ], style.timber);
    }
  }
  // Arched door in face coords: dark outline, cream frame,
  // saturated double leaf — arch spring/apex follow the wall.
  poly(ctx, archPts("sw", doorC, -1.5, apex - 9, 0.7, 11.5), INK, false);
  poly(ctx, archPts("sw", doorC, -1, apex - 9, 0.64, 10.5), "#fff8e2", false);
  poly(ctx, archPts("sw", doorC, 0, apex - 11, 0.55, 10.4), style.door, false);
  // Leaf shading: darker outer edges, lit center seam.
  faceQuad("sw", doorC - 0.55, doorC - 0.42, 0, apex - 11, "rgba(0,0,0,.18)");
  faceQuad("sw", doorC + 0.42, doorC + 0.55, 0, apex - 11, "rgba(0,0,0,.18)");
  faceLine("sw", doorC, 0, doorC, apex - 4, "rgba(20,10,4,.75)", 2.2);
  // Glowing glass panes + lower panels in each leaf, all quads
  // in the wall plane.
  for (const sgn of [-1, 1]) {
    const u0 = doorC + (sgn < 0 ? -0.46 : 0.09);
    const u1 = doorC + (sgn < 0 ? -0.09 : 0.46);
    const paneTop = apex - 14, paneBot = apex - 14 - apex * 0.34;
    faceQuad("sw", u0, u1, paneBot, paneTop, "#ffe9a8", true);
    faceLine("sw", (u0 + u1) / 2, paneBot, (u0 + u1) / 2, paneTop,
      "rgba(20,10,4,.55)", 1.4);
    if (!lite) {
      const panTop = apex * 0.36, panBot = apex * 0.12;
      faceLine("sw", u0, panBot, u1, panBot, "rgba(20,10,4,.5)", 1.8);
      faceLine("sw", u0, panTop, u1, panTop, "rgba(20,10,4,.5)", 1.8);
      faceLine("sw", u0, panBot, u0, panTop, "rgba(20,10,4,.5)", 1.8);
      faceLine("sw", u1, panBot, u1, panTop, "rgba(20,10,4,.5)", 1.8);
      faceLine("sw", u0 + 0.06, panBot + 1.6, u1 - 0.06, panBot + 1.6,
        "rgba(255,255,255,.28)", 1.3);
    }
  }
  faceQuad("sw", doorC - 0.55, doorC + 0.55, 0, 3.4, "rgba(255,214,10,.85)");
  // Gold knobs: ellipses sheared to the wall plane.
  for (const sgn of [-1, 1]) {
    const k = SW(doorC + sgn * 0.11, apex * 0.44);
    ctx.beginPath();
    ctx.ellipse(k[0], k[1], 3, 2.7, Math.atan2(11, 22), 0, Math.PI * 2);
    ctx.fillStyle = "#ffd60a";
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.3;
    ctx.stroke();
  }
  if (style.wreath) {
    // Winter-only dressing (see TownSeason); the everyday house
    // gets a card-city emblem medallion instead.
    const wc = SW(doorC, apex - 17);
    ctx.beginPath();
    ctx.ellipse(wc[0], wc[1], 7.6, 6.8, Math.atan2(11, 22), 0, Math.PI * 2);
    ctx.strokeStyle = "#2e8b4a";
    ctx.lineWidth = 4.6;
    ctx.stroke();
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const rp = SW(doorC + Math.cos(a) * 0.31, apex - 17 + Math.sin(a) * 6.8);
      circ(ctx, rp[0], rp[1], 1.9, "#d93a3a");
    }
  } else if (b.dest === "house") {
    const mc = SW(doorC, apex - 17);
    ctx.beginPath();
    ctx.ellipse(mc[0], mc[1], 7.4, 6.6, Math.atan2(11, 22), 0, Math.PI * 2);
    ctx.fillStyle = "#fdf6df";
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.save();
    ctx.translate(mc[0], mc[1]);
    ctx.transform(22 / Math.hypot(22, 11), 11 / Math.hypot(22, 11), 0, 1, 0, 0);
    emblem(ctx, "heart", 0, 0, 4.8, "#4361ee");
    ctx.restore();
  }
  // Striped porch canopy: a sloped plane from the wall back-edge
  // to the south-offset front edge, stripes running down-slope,
  // valance hanging from the front edge (bottom edge parallel to
  // the wall), emblem disc sheared onto the valance center.
  const stripes = 7;
  for (let i = 0; i < stripes; i++) {
    const u0 = doorC - canHalfTiles + (i / stripes) * canHalfTiles * 2;
    const u1 = doorC - canHalfTiles + ((i + 1) / stripes) * canHalfTiles * 2;
    poly(ctx, [
      wallPt(u0, apex + 9.5, 0.02), wallPt(u1, apex + 9.5, 0.02),
      wallPt(u1, apex + 2, 0.58), wallPt(u0, apex + 2, 0.58),
    ], i % 2 ? "#fdf6df" : shade(style.roof, 1.04), false);
    poly(ctx, [
      wallPt(u0, apex + 2, 0.58), wallPt(u1, apex + 2, 0.58),
      wallPt(u1, apex - 2.6, 0.58), wallPt(u0, apex - 2.6, 0.58),
    ], i % 2 ? "#fdf6df" : shade(style.roof, 0.96), false);
  }
  line(ctx, bp(bay.canopyBack[0]), bp(bay.canopyBack[1]), TIMBER_D, 3);
  line(ctx, bp(bay.canopyFront[0]), bp(bay.canopyFront[1]),
    "rgba(36,48,77,.65)", 1.8);
  const emblemC = wallPt(doorC, apex - 0.3, 0.58);
  ctx.beginPath();
  ctx.ellipse(emblemC[0], emblemC[1], 7.4, 6.6, Math.atan2(11, 22), 0, Math.PI * 2);
  ctx.fillStyle = "#fdf6df";
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  emblem(ctx, style.emblem, emblemC[0], emblemC[1], 4.6, shade(style.roof, 0.92));
  if (!lite && decor.festoonLights) {
    // Winter-only string lights under the valance front edge.
    for (let i = 0; i < 5; i++) {
      const u = doorC - canHalfTiles + 0.27 + i * ((canHalfTiles * 2 - 0.54) / 4);
      const bulb = wallPt(u, apex - 4.4, 0.58);
      glow(ctx, bulb[0], bulb[1], 6, 0.8);
      circ(ctx, bulb[0], bulb[1], 2, i % 2 ? "#ffd98a" : "#fff3c4");
    }
  } else if (!lite && decor.cardBanners) {
    // Everyday card-city dressing: two small vertical type/card
    // banners hanging from the canopy ends (blue/gold, not a
    // holiday red/green string).
    for (const sgn of [-1, 1]) {
      const u = doorC + sgn * (canHalfTiles - 0.18);
      const top = wallPt(u, apex - 2.4, 0.58);
      const banner: Pt[] = [
        [top[0] - 4.6, top[1] - 2.3], [top[0] + 4.6, top[1] + 2.3],
        [top[0] + 4.6, top[1] + 15.3], [top[0], top[1] + 11.5],
        [top[0] - 4.6, top[1] + 10.7],
      ];
      poly(ctx, banner, sgn < 0 ? "#4361ee" : "#ffd60a");
      emblem(ctx, style.emblem, top[0], top[1] + 5.5, 3.4,
        sgn < 0 ? "#fdf6df" : "#4361ee");
    }
  }
  // Wall lanterns flanking the door, chains up to the canopy.
  for (let i = 0; i < 2; i++) {
    const c = bp(bay.lanterns[i] as IsoPoint);
    const hang = wallPt(doorC + (i === 0 ? -0.88 : 0.88), apex + 7, 0.08);
    glow(ctx, c[0], c[1], lite ? 12 : 19, 1);
    line(ctx, hang, [c[0], c[1] - 10], TIMBER_D, 2);
    poly(ctx, [
      [c[0] - 5.6, c[1] - 7], [c[0] + 5.6, c[1] - 7],
      [c[0] + 4.4, c[1] + 8], [c[0] - 4.4, c[1] + 8],
    ], "#ffd98a");
    // Cap roof skewed along the wall direction.
    poly(ctx, [
      [c[0] - 7.2, c[1] - 10.6], [c[0] + 7.2, c[1] - 3.4], [c[0], c[1] - 13],
    ], TIMBER_D);
    circ(ctx, c[0], c[1] + 0.5, 3, "#fff3c4");
    line(ctx, [c[0], c[1] - 7], [c[0], c[1] + 8], "rgba(93,55,23,.6)", 1.4);
  }

  if (!lite && style.ivy) {
    // Ivy on the corner AWAY from the door bay.
    const rand = rng(777);
    const eastCorner = doorC <= b.x + b.w - 1.6;
    for (let i = 0; i < 13; i++) {
      const up = 4 + rand() * (wallH - 42);
      const p = eastCorner
        ? (rand() > 0.5
          ? SW(b.x + b.w - rand() * 0.34, up)
          : SE(b.y + b.h - rand() * 0.34, up))
        : SW(b.x + rand() * 0.34, up);
      circ(ctx, p[0], p[1], 3.2 + rand() * 3.4, i % 3 ? "#359e55" : "#47ad58");
      if (rand() > 0.72) circ(ctx, p[0] + 2, p[1] - 2, 1.7, "#f7a8c4");
    }
  }

  // Gabled roof: ridge along the long axis, plaster gable ends
  // (east/west triangles in wall material with timber bargeboard),
  // shingled south/north slopes, modest eave overhang that shades
  // the eave beam without covering the wall. Replaces the old hip
  // roof whose projected slopes swallowed the whole building.
  const ridgeY = b.y + b.h * 0.62; // saltbox: short south slope
  const r0 = P(b.x - 0.14, ridgeY, H);
  const r1 = P(b.x + b.w + 0.14, ridgeY, H);
  const apexW = P(b.x, ridgeY, H);
  const apexE = P(b.x + b.w, ridgeY, H);
  const topC: Pt = [
    (nT[0] + eT[0] + sT[0] + wT[0]) / 4, (nT[1] + eT[1] + sT[1] + wT[1]) / 4,
  ];
  const overhang = (p: Pt): Pt => {
    const dx = p[0] - topC[0], dy = p[1] - topC[1];
    const len = Math.hypot(dx, dy) || 1;
    const d = lite ? 1.5 : 4.5;
    return [p[0] + (dx / len) * d, p[1] + (dy / len) * d + (lite ? 0 : 2)];
  };
  const nE = overhang(nT), eE = overhang(eT), sE = overhang(sT), wE = overhang(wT);
  const southSlope: Pt[] = [wE, sE, r1, r0];
  const northSlope: Pt[] = [nE, eE, r1, r0];
  const westGable: Pt[] = [wT, nT, apexW];
  const eastGable: Pt[] = [sT, eT, apexE];
  poly(ctx, northSlope, shade(style.roof, 0.88));
  poly(ctx, westGable, shade(style.wall, 0.88));
  poly(ctx, southSlope, shade(style.roof, 1.07));
  poly(ctx, eastGable, shade(style.wall, 0.96));

  if (!lite) {
    // Gable dressing: timber bargeboard along both sloped edges,
    // a king post + collar beam, round gable window (east) with
    // the house emblem, small vent slats (west).
    const gableDress = (gable: Pt[], apex: Pt, flip: number) => {
      const [a, bb] = gable as [Pt, Pt, Pt];
      line(ctx, a, apex, style.timber, 3.4);
      line(ctx, bb, apex, shade(style.timber, 0.85), 3.4);
      const midBase: Pt = [(a[0] + bb[0]) / 2, (a[1] + bb[1]) / 2];
      line(ctx, midBase, apex, shade(style.timber, 0.92), 2.6);
      const c0 = lerpPt(a, apex, 0.42), c1 = lerpPt(bb, apex, 0.42);
      line(ctx, c0, c1, shade(style.timber, 0.92), 2.4);
      const wc = lerpPt(midBase, apex, 0.52);
      // Gable plane runs along the south axis: window is an
      // ellipse sheared to that plane, emblem likewise.
      for (const [r, fill] of [[6.4, "#fdf6df"], [5.2, shade(style.roof, 0.95)]] as [number, string][]) {
        ctx.beginPath();
        ctx.ellipse(wc[0], wc[1], r * 1.12, r, Math.atan2(11, -22), 0, Math.PI * 2);
        ctx.fillStyle = fill;
        ctx.fill();
        if (r > 6) { ctx.strokeStyle = INK; ctx.lineWidth = 1.4; ctx.stroke(); }
      }
      ctx.save();
      ctx.translate(wc[0], wc[1]);
      ctx.transform(-22 / Math.hypot(22, 11), 11 / Math.hypot(22, 11), 0, 1, 0, 0);
      emblem(ctx, style.emblem, 0, 0, 4.2, "#fdf6df");
      ctx.restore();
      void flip;
    };
    gableDress(westGable, apexW, -1);
    gableDress(eastGable, apexE, 1);
    // Shingle courses clipped to each slope: rows + offset tile
    // ticks + scallop highlights, denser than before so the
    // smaller roof still reads as tiled, not flat color.
    const shingleQuad = (quad: Pt[], rows: number) => {
      const [a, bb, c, d] = quad as [Pt, Pt, Pt, Pt];
      ctx.save();
      ctx.beginPath();
      quad.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
      ctx.closePath();
      ctx.clip();
      // Soft tonal patches so big slopes don't band flat.
      const prand = rng(b.x * 7 + b.y * 11 + rows);
      for (let i = 0; i < 7; i++) {
        const pp = lerpPt(lerpPt(a, bb, prand()), lerpPt(d, c, prand()), prand());
        ell(ctx, pp[0], pp[1], 11 + prand() * 12, 3.5 + prand() * 3.5,
          i % 2 ? "rgba(255,255,255,.07)" : "rgba(40,16,40,.08)");
      }
      for (let i = 1; i <= rows; i++) {
        const t = i / (rows + 0.55);
        const p0 = lerpPt(a, d, t), p1 = lerpPt(bb, c, t);
        line(ctx, p0, p1, "rgba(40,20,40,.22)", 1.7);
        line(ctx, [p0[0], p0[1] - 1.8], [p1[0], p1[1] - 1.8], "rgba(255,255,255,.14)", 1.2);
        const ticks = 20;
        for (let j = 0; j < ticks; j++) {
          const sPos = (j + (i % 2 ? 0.5 : 0)) / ticks;
          const tp = lerpPt(p0, p1, sPos);
          line(ctx, tp, [tp[0] - 1.2, tp[1] + 4.2], "rgba(40,20,40,.17)", 1.2);
        }
      }
      ctx.restore();
    };
    shingleQuad(northSlope, 4);
    shingleQuad(southSlope, 5);
    // Ridge beam with end caps + eave fascia boards (timber, so
    // the roof edge reads as carpentry over the eave beam).
    line(ctx, r0, r1, shade(style.roof, 0.7), 5.2);
    line(ctx, [r0[0], r0[1] - 1.8], [r1[0], r1[1] - 1.8], shade(style.roof, 1.2), 2);
    circ(ctx, r0[0], r0[1], 3.4, shade(style.roof, 0.7), true);
    circ(ctx, r1[0], r1[1], 3.4, shade(style.roof, 0.7), true);
    line(ctx, wE, sE, style.timber, 4.2);
    line(ctx, sE, eE, shade(style.timber, 0.85), 4.2);
    line(ctx, nE, eE, shade(style.timber, 0.9), 3.6);
  }

  if (!lite) {
    // Chimney with stone cap (+ lazy smoke puffs for the house),
    // on whichever roof end is away from the door axis.
    const chimU = Math.abs(b.x + 1.15 - doorC) >= 1.5 ? b.x + 1.15 : b.x + b.w - 1.15;
    if (style.chimney && Math.abs(chimU - doorC) >= 1.2) {
      const cp = P(chimU, ridgeY, H - 2);
      poly(ctx, [
        [cp[0] - 7, cp[1] + 6], [cp[0] + 2, cp[1] + 10],
        [cp[0] + 2, cp[1] - 13], [cp[0] - 7, cp[1] - 17],
      ], "#b8ab90");
      poly(ctx, [
        [cp[0] + 2, cp[1] + 10], [cp[0] + 10, cp[1] + 5],
        [cp[0] + 10, cp[1] - 18], [cp[0] + 2, cp[1] - 13],
      ], "#9d9077");
      poly(ctx, [
        [cp[0] + 1.5, cp[1] - 21], [cp[0] + 11, cp[1] - 16.5],
        [cp[0] + 1.5, cp[1] - 12], [cp[0] - 8, cp[1] - 16.5],
      ], "#8a7c62");
      ell(ctx, cp[0] + 1.5, cp[1] - 17.5, 4.6, 2.2, "#4a3b2a");
      if (style.smoke) {
        circ(ctx, cp[0] + 4, cp[1] - 26, 4.6, "rgba(255,255,255,.75)");
        circ(ctx, cp[0] + 9, cp[1] - 33, 6, "rgba(255,255,255,.6)");
        circ(ctx, cp[0] + 16, cp[1] - 41, 7.6, "rgba(255,255,255,.45)");
      }
    }
    // Dormer on the south slope, on the end away from the door
    // axis (never over the sign/canopy stack).
    const dormerU = Math.abs(b.x + 1.5 - doorC) >= Math.abs(b.x + b.w - 1.5 - doorC)
      ? b.x + 1.5 : b.x + b.w - 1.5;
    if (style.dormer && Math.abs(dormerU - doorC) >= 1.5) {
      const uC = dormerU;
      const base = lerpPt(SW(uC, wallH), P(uC, ridgeY, H), 0.34);
      const dw = 9, dh = 13;
      // Dormer front lies in the SW wall plane (sheared local
      // coords); its side cheek and roof return run south-east.
      const dPt = (lx: number, ly: number): Pt => [
        base[0] + lx * (22 / Math.hypot(22, 11)),
        base[1] + lx * (11 / Math.hypot(22, 11)) + ly,
      ];
      poly(ctx, [dPt(-dw, 4), dPt(dw, 4), dPt(dw, -dh), dPt(-dw, -dh)],
        shade(style.wall, 1.02));
      poly(ctx, [
        dPt(dw, 4), [dPt(dw, 4)[0] + 6, dPt(dw, 4)[1] - 4],
        [dPt(dw, -dh)[0] + 6, dPt(dw, -dh)[1] - 6], dPt(dw, -dh),
      ], shade(style.wall, 0.8));
      poly(ctx, [dPt(-dw - 3, -dh), dPt(dw + 3, -dh), dPt(0, -dh - 11)],
        shade(style.roof, 1.05));
      poly(ctx, [
        dPt(dw + 3, -dh),
        [dPt(dw + 3, -dh)[0] + 6, dPt(dw + 3, -dh)[1] - 4],
        [dPt(0, -dh - 11)[0] + 6, dPt(0, -dh - 11)[1] - 4],
        dPt(0, -dh - 11),
      ], shade(style.roof, 0.82));
      ctx.save();
      ctx.translate(base[0], base[1]);
      ctx.transform(22 / Math.hypot(22, 11), 11 / Math.hypot(22, 11), 0, 1, 0, 0);
      ctx.beginPath();
      ctx.moveTo(-5.5, 1);
      ctx.lineTo(-5.5, -dh + 6);
      ctx.quadraticCurveTo(0, -dh - 1, 5.5, -dh + 6);
      ctx.lineTo(5.5, 1);
      ctx.closePath();
      ctx.fillStyle = glass;
      ctx.fill();
      ctx.strokeStyle = TIMBER_D;
      ctx.lineWidth = 1.8;
      ctx.stroke();
      line(ctx, [0, 1], [0, -dh + 3], TIMBER_D, 1.5);
      ctx.restore();
    }
    // Ridge flag (club) / cupola with pennant (center).
    const flagAt = (fp: Pt, poleH: number, color: string) => {
      line(ctx, fp, [fp[0], fp[1] - poleH], TIMBER_D, 2.6);
      circ(ctx, fp[0], fp[1] - poleH - 1.5, 3, "#ffd60a", true);
      ctx.beginPath();
      ctx.moveTo(fp[0], fp[1] - poleH + 1);
      ctx.quadraticCurveTo(fp[0] + 12, fp[1] - poleH - 2, fp[0] + 23, fp[1] - poleH + 3);
      ctx.quadraticCurveTo(fp[0] + 12, fp[1] - poleH + 6, fp[0], fp[1] - poleH + 10);
      ctx.closePath();
      ctx.fillStyle = color;
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.3;
      ctx.stroke();
      emblem(ctx, style.emblem, fp[0] + 9, fp[1] - poleH + 4.6, 4.4,
        b.dest === "club" ? "#fdf6df" : "#ffd60a");
    };
    if (style.flag) {
      const flagU = doorC <= b.x + b.w / 2 ? b.x + b.w - 1.3 : b.x + 1.3;
      flagAt(P(flagU, ridgeY, H), 30, "#2d6a4f");
    }
    if (style.cupola) {
      const cp = P(b.x + b.w / 2, ridgeY, H - 3);
      poly(ctx, [
        [cp[0] - 10, cp[1] + 5], [cp[0] + 3, cp[1] + 9],
        [cp[0] + 3, cp[1] - 12], [cp[0] - 10, cp[1] - 16],
      ], shade(style.wall, 1.02));
      poly(ctx, [
        [cp[0] + 3, cp[1] + 9], [cp[0] + 12, cp[1] + 4],
        [cp[0] + 12, cp[1] - 17], [cp[0] + 3, cp[1] - 12],
      ], shade(style.wall, 0.8));
      const cw = [cp[0] - 3.5, cp[1] - 6] as Pt;
      ctx.beginPath();
      ctx.ellipse(cw[0], cw[1], 4.7, 4.2, Math.atan2(11, 22), 0, Math.PI * 2);
      ctx.fillStyle = glass;
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.4;
      ctx.stroke();
      poly(ctx, [
        [cp[0] - 13, cp[1] - 14], [cp[0] + 15, cp[1] - 15], [cp[0] + 1, cp[1] - 32],
      ], shade(style.roof, 1.05));
      poly(ctx, [
        [cp[0] + 1, cp[1] - 32], [cp[0] + 15, cp[1] - 15], [cp[0] + 6, cp[1] - 13],
      ], shade(style.roof, 0.82));
      flagAt([cp[0] + 1, cp[1] - 31], 20, shade(style.roof, 0.95));
    }
  }

  if (!lite) {
    // Base props inside the bitmap, hugging the wall ends. Every
    // SW prop is guard-checked against the door bay (center at
    // least 1.78 tiles from the door axis) and SE-corner props
    // are skipped when the door sits at that end, so no prop can
    // ever be drawn over the door column after a layout move.
    // Their ground tiles are registered in TOWN_SOLID_PROPS, so
    // classic/iso collision matches what is drawn here.
    const swBase = (u: number): Pt => P(u, b.y + b.h + 0.44, 0);
    const seBase = (v: number): Pt => P(b.x + b.w + 0.44, v, 0);
    const clearSW = (u: number) => Math.abs(u - doorC) >= 1.78;
    const clearSENear = doorC <= b.x + b.w - 1.3;
    const west = swBase(b.x + 0.55);
    const east = swBase(b.x + b.w - 0.55);
    const westOk = clearSW(b.x + 0.55);
    const eastOk = clearSW(b.x + b.w - 0.55);
    const seNear = seBase(b.y + b.h - 0.55);
    const seFar = seBase(b.y + 0.6);
    switch (b.dest) {
      case "lab": {
        if (westOk) {
          drawCrate(ctx, west[0], west[1], 1);
          drawCrate(ctx, west[0] + 3, west[1] - 13, 0.78, "#b8d8c8");
        }
        if (eastOk) drawBarrel(ctx, east[0], east[1], 1);
        if (clearSENear) drawBenchProp(ctx, seNear[0], seNear[1], -1);
        drawPotPlant(ctx, seFar[0], seFar[1], 0.9, "#f7a8c4");
        break;
      }
      case "club": {
        if (westOk) drawHedgeBlob(ctx, west[0], west[1], 1.05, "#f7a8c4");
        // No SW benches: they sat on the door apron path tiles
        // (Quinn walkthrough) — club benches now stand on the
        // grass east of the club as street props (20,5 / 21,5).
        if (clearSENear) drawPotPlant(ctx, seNear[0], seNear[1], 1.05, "#f28ba0");
        drawHedgeBlob(ctx, seFar[0], seFar[1], 0.95, "#ffffff");
        break;
      }
      case "center": {
        if (clearSW(b.x + 0.78)) {
          const bp = swBase(b.x + 0.78);
          drawBenchProp(ctx, bp[0], bp[1], 1);
        }
        // No east pot: that tile is the Album Hall sign.
        if (clearSENear) drawCrate(ctx, seNear[0], seNear[1], 0.95);
        drawBarrel(ctx, seFar[0], seFar[1], 0.95);
        break;
      }
      case "house": {
        // Bench/mailbox/crate used to hug the walls here, but
        // their tiles were the south street + west lane — the
        // route home was sealed (Quinn walkthrough). They now
        // stand on grass verges as street props: bench (1,15),
        // mailbox (8,13), crate (8,11).
        break;
      }
      case "shop": {
        // East crate moved off the south street to (28,16) and
        // the SE barrel off the east column to (27,10) — street
        // props now, so the street and column stay open.
        // Pack stand east of the shop on its own solid tile —
        // not on the shop sign tile, door apron, or lanterns.
        const stand = P(b.x + b.w + 0.5, b.y + 2.5, 0);
        drawPackStand(ctx, stand[0], stand[1] + 2, style.accent);
        if (clearSENear) drawBarrel(ctx, seNear[0], seNear[1], 1);
        break;
      }
      default: {
        if (westOk) drawCrate(ctx, west[0], west[1], 0.95);
        if (eastOk) drawPotPlant(ctx, east[0], east[1], 0.95, style.accent);
        if (clearSENear) drawBarrel(ctx, seNear[0], seNear[1], 0.95);
      }
    }
    // Hanging card sign on a post at the shop's east corner —
    // only when that corner is well clear of the door bay.
    if (style.hangingSign && doorC <= b.x + b.w - 1.8) {
      // Bracket arm runs south (perpendicular to the SW wall);
      // the hanging sign's plane follows that axis, sheared
      // accordingly instead of screen-flat.
      const hp = P(b.x + b.w + 0.32, b.y + b.h + 0.1, 0);
      const armEnd: Pt = [hp[0] - 17, hp[1] - 44 + 8.5];
      line(ctx, hp, [hp[0], hp[1] - 46], TIMBER_D, 3.6);
      line(ctx, [hp[0], hp[1] - 44], armEnd, TIMBER_D, 3);
      circ(ctx, hp[0], hp[1] - 47.5, 3, "#ffd60a", true);
      const signC: Pt = [(hp[0] + armEnd[0]) / 2, hp[1] - 25.5];
      line(ctx, [hp[0] - 4.5, hp[1] - 41.75], [signC[0] - 4.5, hp[1] - 38], TIMBER_D, 1.8);
      line(ctx, [hp[0] - 13.5, hp[1] - 37.25], [signC[0] - 13.5, hp[1] - 33.5], TIMBER_D, 1.8);
      ctx.save();
      ctx.translate(signC[0], signC[1]);
      ctx.transform(-22 / Math.hypot(22, 11), 11 / Math.hypot(22, 11), 0, 1, 0, 0);
      ctx.beginPath();
      ctx.roundRect(-10, -12.5, 20, 25, 3);
      ctx.fillStyle = "#fdf6df";
      ctx.fill();
      ctx.strokeStyle = TIMBER_D;
      ctx.lineWidth = 2.2;
      ctx.stroke();
      emblem(ctx, "card", 0, 0, 8.4, shade(style.roof, 0.95));
      ctx.restore();
    }
  }

  // Sign plaque DIRECTLY ABOVE THE DOOR, centered on the door
  // axis, lying IN the SW wall plane: the plaque quad comes from
  // isoDoorBayGeometry (top/bottom edges on the wall slope) and
  // the text sprite is drawn under the matching shear transform
  // (local x = wall direction, local y = vertical), so lettering
  // sits on the facade instead of floating screen-facing.
  const sign = scene.buildingSign(b);
  const signQuad = bay.sign.map(bp);
  poly(ctx, signQuad, style.timber);
  const [sqBL, , sqTR, sqTL] = signQuad as [Pt, Pt, Pt, Pt];
  const signCenter: Pt = [(sqBL[0] + sqTR[0]) / 2, (sqBL[1] + sqTR[1]) / 2];
  // Gold finials at the plaque's top corners (wall-plane points).
  circ(ctx, sqTL[0], sqTL[1], 3, "#ffd60a", true);
  circ(ctx, sqTR[0], sqTR[1], 3, "#ffd60a", true);
  const signLocalW = signSpanTiles * Math.hypot(22, 11);
  ctx.save();
  ctx.translate(signCenter[0], signCenter[1]);
  ctx.transform(22 / Math.hypot(22, 11), 11 / Math.hypot(22, 11), 0, 1, 0, 0);
  ctx.drawImage(sign, -signLocalW / 2 + 3, -8.75, signLocalW - 6, 17.5);
  ctx.restore();
  if (b.dest === "club" && scene.medal) {
    // Medal rosette at the facade end away from the door axis.
    const medalU = doorC < b.x + b.w / 2 ? b.x + b.w - 0.45 : b.x + 0.45;
    if (Math.abs(medalU - doorC) > 1.6) {
      const m = P(medalU, b.y + b.h, wallH - 44);
      poly(ctx, [[m[0] - 5, m[1] + 5], [m[0] - 1, m[1] + 5], [m[0] - 4, m[1] + 15]], "#2d6a4f");
      poly(ctx, [[m[0] + 1, m[1] + 5], [m[0] + 5, m[1] + 5], [m[0] + 4, m[1] + 15]], "#ffd60a");
      ctx.beginPath();
      ctx.ellipse(m[0], m[1], 8.9, 8, Math.atan2(11, 22), 0, Math.PI * 2);
      ctx.fillStyle = "#ffd60a";
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.5;
      ctx.stroke();
      circ(ctx, m[0], m[1], 3.6, "#2e9e5b");
      star(ctx, m[0], m[1], 2.6, "#fff7d6");
    }
  }
}

// Buildings paint as depth slices (see isoBuildingSlices): each
// vertical strip is keyed to its wall segment so characters in
// front of any part of the south/east faces draw over the wall,
// while characters behind the building stay occluded. The vector
// building is pre-rendered once into a cached bitmap (3x for
// crispness under the foreground scale) and slices are drawImage
// strips — no per-paint vector redraws. Falls back to clipped
// vector draws where offscreen canvases are unavailable (tests).
const BUILDING_CACHE_SCALE = 3;
interface BuildingBitmap {
  canvas: HTMLCanvasElement;
  x0: number; y0: number; w: number; h: number;
}
const buildingBitmapCache = new Map<string, BuildingBitmap | null>();

function buildingBitmap(scene: IsoScene, b: IsoBuilding, tier: number): BuildingBitmap | null {
  const detail = tier >= 2 ? 2 : 0;
  const season = scene.season ?? DEFAULT_TOWN_SEASON;
  const cacheKey = [scene.city ?? "town", b.dest, scene.medal ? 1 : 0, season, b.wall, b.roof, b.accent, b.sign,
    b.x, b.y, b.w, b.h, b.doorX, b.doorY, detail].join("|");
  const hit = buildingBitmapCache.get(cacheKey);
  if (hit !== undefined) return hit;
  let bitmap: BuildingBitmap | null = null;
  try {
    const { wallH, total: H } = isoBuildingProportions(b);
    const style = buildingStyle(b.dest, season);
    // Sign is centered on the door axis; bounds must cover it
    // plus the porch/step overhang at every tier (Lite included).
    const signW = isoSignWidth(b);
    const signMidX = isoProject(b.doorX + 0.5, b.y + b.h).x;
    const padX = 26;
    const x0 = Math.floor(Math.min(
      isoProject(b.x, b.y + b.h).x, signMidX - signW / 2,
    )) - padX;
    const x1 = Math.ceil(Math.max(
      isoProject(b.x + b.w, b.y).x, signMidX + signW / 2,
    )) + padX;
    // Headroom for cupola flag / chimney smoke / ridge flag.
    const topExtra = detail >= 2 ? 4
      : style.cupola ? 56 : style.smoke ? 48 : style.flag ? 36
      : style.chimney ? 26 : 14;
    const y0 = Math.floor(Math.min(
      isoProject(b.x + 0.7, b.y + b.h / 2).y - H - topExtra,
      isoProject(b.x, b.y).y - wallH - 8,
      isoProject(b.x + b.w / 2, b.y + b.h).y - wallH - 4,
    )) - 2;
    const y1 = Math.ceil(isoProject(b.x + b.w, b.y + b.h).y) + 24;
    const canvas = document.createElement("canvas");
    canvas.width = (x1 - x0) * BUILDING_CACHE_SCALE;
    canvas.height = (y1 - y0) * BUILDING_CACHE_SCALE;
    const ctx = canvas.getContext("2d");
    if (ctx) {
      ctx.setTransform(BUILDING_CACHE_SCALE, 0, 0, BUILDING_CACHE_SCALE, 0, 0);
      drawIsoBuilding(ctx, scene, b, x0, y0, detail);
      bitmap = { canvas, x0, y0, w: x1 - x0, h: y1 - y0 };
    }
  } catch {
    bitmap = null;
  }
  buildingBitmapCache.set(cacheKey, bitmap);
  return bitmap;
}

// Blender sprite active for this building? Full/Auto tiers use
// Aria's team renders (winter town uses the winter-v1 set);
// Lite keeps the simplified canvas building (perf + the door
// bay guarantee), and until the WebP loads the canvas building
// paints — no holes.
export function blenderBuildingActive(
  scene: IsoScene, b: IsoBuilding, tier: number,
): boolean {
  const city = scene.city ?? "town";
  const season = scene.season ?? DEFAULT_TOWN_SEASON;
  return tier < 2
    && blenderBuildingImage(b.dest, city, season) !== null
    && blenderBuildingRect(b, city, season) !== null;
}

function drawIsoBuildingSlice(
  ctx: CanvasRenderingContext2D, scene: IsoScene, b: IsoBuilding,
  slice: IsoBuildingSlice, camX: number, camY: number, tier: number,
) {
  // Blender sprite, blitted as the same vertical depth slices
  // as the canvas bitmap — door-front zone sorting unchanged.
  if (blenderBuildingActive(scene, b, tier)) {
    const city = scene.city ?? "town";
    const season = scene.season ?? DEFAULT_TOWN_SEASON;
    const img = blenderBuildingImage(b.dest, city, season) as HTMLImageElement;
    const rect = blenderBuildingRect(b, city, season) as { x0: number; y0: number; w: number; h: number };
    const stripX0 = Math.max(slice.x0, rect.x0);
    const stripX1 = Math.min(slice.x1, rect.x0 + rect.w);
    if (stripX1 <= stripX0) return;
    const blit = (im: HTMLImageElement, alpha: number) => {
      const srcScale = im.naturalWidth / rect.w;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.drawImage(
        im,
        (stripX0 - rect.x0) * srcScale, 0,
        (stripX1 - stripX0) * srcScale, im.naturalHeight,
        stripX0 - camX, rect.y0 - camY,
        stripX1 - stripX0, rect.h,
      );
      ctx.restore();
    };
    blit(img, 1);
    // Open-door variant crossfades in by approach amount (same
    // trim box/anchor, so slices/depth zone are untouched). No
    // canvas door overlay over Blender buildings — Rusty Dec 31.
    const openImg = blenderBuildingOpenImage(b.dest, city, season);
    if (openImg) {
      const fade = blenderDoorCrossfade(isoDoorOpenAmount(
        scene.player.px + 0.5, scene.player.py + 0.5, b));
      if (fade > 0.02) blit(openImg, fade);
    }
    return;
  }
  const bitmap = buildingBitmap(scene, b, tier);
  if (bitmap) {
    const stripX0 = Math.max(slice.x0, bitmap.x0);
    const stripX1 = Math.min(slice.x1, bitmap.x0 + bitmap.w);
    if (stripX1 <= stripX0) return;
    ctx.drawImage(
      bitmap.canvas,
      (stripX0 - bitmap.x0) * BUILDING_CACHE_SCALE, 0,
      (stripX1 - stripX0) * BUILDING_CACHE_SCALE,
      bitmap.h * BUILDING_CACHE_SCALE,
      stripX0 - camX, bitmap.y0 - camY,
      stripX1 - stripX0, bitmap.h,
    );
    return;
  }
  const stripX0 = Math.max(slice.x0, camX - 240);
  const stripX1 = Math.min(slice.x1, camX + ISO_VIEW_W + 240);
  if (stripX1 <= stripX0) return;
  ctx.save();
  ctx.beginPath();
  ctx.rect(stripX0 - camX, -140, stripX1 - stripX0, ISO_VIEW_H + 280);
  ctx.clip();
  drawIsoBuilding(ctx, scene, b, camX, camY, tier >= 2 ? 2 : 0);
  ctx.restore();
}

// ---- Trees, fences, signs, street props (cached sprites) ----
//
// Tree depth behavior is unchanged: one depth object per tree tile
// at isoPropDepth, so south/east neighbors pass in front of the
// canopy and north/west neighbors behind it. Variants (oak,
// blossom, pine, apple) and sizes come from the tile hash.
type TreeKind = "oak" | "blossom" | "pine" | "apple";

type TreeKindAll = TreeKind | "palm";
function treeKind(x: number, y: number, city: IsoCityId = "town"): TreeKindAll {
  if (city === "harbor") return "palm";
  const h = hash(x * 3 + 11, y * 7 + 5);
  if (city === "stillfist") return h > 0.72 ? "blossom" : "pine";
  if (city === "emberloft") return h > 0.85 ? "oak" : "pine";
  if (h > 0.9) return "blossom";
  if (h > 0.72) return "pine";
  if (hash(x, y) > 0.55) return "apple";
  return "oak";
}

function drawTreeSprite(ctx: CanvasRenderingContext2D, kind: TreeKind, lite: boolean) {
  // Sprite 92x108, anchor (46, 100) at the trunk base.
  const cx = 46, base = 100;
  ell(ctx, cx, base + 3, 19, 6.5, "rgba(20,60,30,.32)");
  if (kind === "pine") {
    poly(ctx, [[cx - 4, base], [cx + 4, base], [cx + 2.6, base - 18], [cx - 2.6, base - 18]], "#7a4a21");
    const tiers: [number, number, number, string][] = lite
      ? [[base - 16, 19, 28, "#2e7a4c"], [base - 42, 13.5, 26, "#35915a"], [base - 65, 8, 22, "#47ad58"]]
      : [[base - 15, 20, 30, "#256b40"], [base - 37, 16.5, 28, "#2e7a4c"],
        [base - 57, 12, 26, "#35915a"], [base - 75, 7.5, 22, "#47ad58"]];
    for (const [ty, half, th, color] of tiers) {
      poly(ctx, [
        [cx, ty - th], [cx + half * 0.45, ty - th * 0.42], [cx + half * 0.3, ty - th * 0.42],
        [cx + half, ty], [cx - half, ty], [cx - half * 0.3, ty - th * 0.42],
        [cx - half * 0.45, ty - th * 0.42],
      ], color);
    }
    if (!lite) {
      const rand = rng(31);
      for (let i = 0; i < 8; i++) {
        circ(ctx, cx - 14 + rand() * 28, base - 24 - rand() * 52, 1.8, "#8a5a33");
      }
      circ(ctx, cx, base - 96, 3, "#ffd60a", true);
    }
    return;
  }
  // Trunk with branches.
  ctx.strokeStyle = "#6b4423";
  ctx.lineCap = "round";
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(cx, base);
  ctx.quadraticCurveTo(cx - 2, base - 16, cx - 1, base - 30);
  ctx.stroke();
  ctx.lineWidth = 4.4;
  ctx.beginPath();
  ctx.moveTo(cx - 1, base - 24);
  ctx.quadraticCurveTo(cx - 13, base - 34, cx - 19, base - 46);
  ctx.moveTo(cx - 1, base - 27);
  ctx.quadraticCurveTo(cx + 11, base - 36, cx + 18, base - 48);
  ctx.moveTo(cx - 1, base - 30);
  ctx.quadraticCurveTo(cx + 2, base - 42, cx + 1, base - 54);
  ctx.stroke();
  poly(ctx, [[cx - 5, base + 1], [cx + 5, base + 1], [cx + 2.8, base - 14], [cx - 2.8, base - 14]], "#7a4a21");
  line(ctx, [cx - 1.6, base - 2], [cx - 1.2, base - 12], "rgba(70,44,20,.65)", 1.4);
  // Layered canopy: shade blobs, mid blobs, sunlit crown.
  const palettes: Record<string, string[]> = {
    oak: ["#256b40", "#2e8b4a", "#359e55", "#47ad58", "#7fd6a4"],
    apple: ["#256b40", "#2e8b4a", "#359e55", "#47ad58", "#7fd6a4"],
    blossom: ["#d96a94", "#ef8fb4", "#f7a8c4", "#fbc2d6", "#ffe0ec"],
  };
  const pal = palettes[kind] as string[];
  // Sparse canopy, lifted clear of the trunk: fewer, smaller
  // blobs with gaps, so a tree near a building shades the street
  // without swallowing the facade behind it.
  const blobs: [number, number, number, number][] = lite
    ? [[0, -56, 21, 1], [-14, -47, 13, 0], [14, -47, 13, 2], [0, -71, 14, 3]]
    : [
      [-17, -49, 13, 0], [17, -49, 13, 0],
      [-20, -60, 14, 1], [20, -60, 14, 1], [0, -57, 18, 1],
      [-12, -71, 14, 2], [13, -71, 13, 2], [0, -67, 16, 2],
      [-7, -82, 11, 3], [8, -81, 10, 3], [0, -89, 9, 4],
    ];
  for (const [ox, oy, r, ci] of blobs) {
    circ(ctx, cx + ox, base + oy, r, pal[ci] as string);
  }
  if (!lite) {
    // Leaf-cluster speckle + rim light.
    const rand = rng(kind === "blossom" ? 47 : 43);
    for (let i = 0; i < 20; i++) {
      const a = rand() * Math.PI * 2;
      const rr = Math.sqrt(rand()) * 24;
      const lx = cx + Math.cos(a) * rr;
      const ly = base - 65 + Math.sin(a) * rr * 0.78;
      circ(ctx, lx, ly, 2.4 + rand() * 2.6,
        pal[Math.min(4, 1 + Math.floor(rand() * 4))] as string);
    }
    ctx.beginPath();
    ctx.ellipse(cx - 6, base - 74, 24, 17, -0.4, Math.PI * 0.95, Math.PI * 1.62);
    ctx.strokeStyle = kind === "blossom" ? "rgba(255,240,246,.8)" : "rgba(190,245,200,.75)";
    ctx.lineWidth = 3.4;
    ctx.lineCap = "round";
    ctx.stroke();
    if (kind === "apple") {
      const randA = rng(59);
      for (let i = 0; i < 9; i++) {
        const ax = cx - 26 + randA() * 52;
        const ay = base - 44 - randA() * 38;
        circ(ctx, ax, ay, 3, "#d93a3a", true);
        circ(ctx, ax - 1, ay - 1.2, 1.1, "rgba(255,255,255,.8)");
      }
    }
    if (kind === "blossom") {
      const randB = rng(61);
      for (let i = 0; i < 12; i++) {
        circ(ctx, cx - 30 + randB() * 60, base - 34 - randB() * 8, 2, "rgba(251,194,214,.9)");
      }
    }
  }
}

// Blender prop sprite anchored at its ground-contact point
// (sx, sy). Returns false when the sprite is unavailable
// (Lite / not loaded / CDN fail) so callers paint canvas.
function drawBlenderProp(
  ctx: CanvasRenderingContext2D, kind: string,
  sx: number, sy: number, scaleMul = 1, flip = 1,
): boolean {
  const meta = BLENDER_PROPS[kind];
  const img = blenderPropImage(kind);
  if (!meta || !img) return false;
  const w = meta.drawnW * scaleMul;
  const h = w * meta.trimH / meta.trimW;
  ctx.save();
  if (flip < 0) { ctx.translate(sx * 2, 0); ctx.scale(-1, 1); }
  ctx.drawImage(img, sx - meta.anchorFx * w, sy - meta.anchorFy * h, w, h);
  ctx.restore();
  return true;
}

function drawPalmSprite(ctx: CanvasRenderingContext2D, lite: boolean) {
  // Sprite 92x108, anchor (46, 100) — same box as canvas trees.
  // No palm in props-v1; harbor keeps a canvas palm.
  const cx = 46, base = 100;
  ell(ctx, cx, base + 3, 17, 6, "rgba(20,60,30,.3)");
  ctx.strokeStyle = "#8a6a45"; ctx.lineCap = "round"; ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(cx - 6, base);
  ctx.quadraticCurveTo(cx - 2, base - 30, cx + 8, base - 52);
  ctx.stroke();
  ctx.lineWidth = 2;
  ctx.strokeStyle = "rgba(90,64,38,.6)";
  for (let i = 1; i < 5; i++) {
    const t = i / 5;
    line(ctx, [cx - 9 + t * 14, base - t * 48], [cx - 2 + t * 14, base - t * 48 - 3],
      "rgba(90,64,38,.6)", 2);
  }
  const top: Pt = [cx + 8, base - 52];
  const fronds: [number, number][] = lite
    ? [[-34, -16], [-16, -26], [8, -30], [30, -20], [36, -4]]
    : [[-38, -10], [-34, -24], [-14, -32], [10, -34], [30, -26], [40, -12], [38, 2]];
  ctx.strokeStyle = "#2e9e5b"; ctx.lineWidth = 5;
  for (const [ox, oy] of fronds) {
    ctx.beginPath();
    ctx.moveTo(top[0], top[1]);
    ctx.quadraticCurveTo(top[0] + ox * 0.6, top[1] + oy - 8, top[0] + ox, top[1] + oy + 8);
    ctx.stroke();
  }
  circ(ctx, top[0] - 4, top[1] + 5, 4, "#7a4a21", true);
  circ(ctx, top[0] + 5, top[1] + 6, 3.6, "#8a5a33", true);
}

// Themed blocked-tile props (scene.cityProps): canvas painters
// mirroring the classic drawHarborProps/drawStillfistProps/
// drawAshenmereProps, depth-sorted at their tile. Meditation
// huts prefer the Blender filler sprite.
function drawCityProp(
  ctx: CanvasRenderingContext2D, prop: IsoCityProp,
  sx: number, sy: number, tier: number, animated: boolean, now: number,
) {
  const lite = tier >= 2;
  switch (prop.kind) {
    case "stanceStone": {
      ell(ctx, sx, sy + 3, 14, 4.6, "rgba(20,60,30,.3)");
      poly(ctx, [[sx - 11, sy + 2], [sx - 8, sy - 26], [sx, sy - 33],
        [sx + 9, sy - 27], [sx + 12, sy + 2]], "#8d99ae");
      poly(ctx, [[sx, sy - 33], [sx + 9, sy - 27], [sx + 12, sy + 2], [sx + 2, sy + 2]], "#75859c", false);
      ell(ctx, sx - 4, sy - 20, 4.4, 7, "rgba(201,212,227,.8)");
      const n = prop.n ?? 1;
      for (let i = 0; i < n; i++) {
        circ(ctx, sx + (i - (n - 1) / 2) * 7, sy - 6, 2.4, "#ffd60a", true);
      }
      break;
    }
    case "brazier": {
      ell(ctx, sx, sy + 3, 13, 4.2, "rgba(40,20,10,.35)");
      poly(ctx, [[sx - 4, sy + 2], [sx + 4, sy + 2], [sx + 2.6, sy - 12], [sx - 2.6, sy - 12]], "#5a4632");
      poly(ctx, [[sx - 13, sy - 12], [sx + 13, sy - 12], [sx + 8, sy - 20], [sx - 8, sy - 20]], "#3b3b3b");
      if (prop.lit) {
        const flick = animated && !lite ? Math.sin(now / 160 + sx) * 2.4 : 0;
        if (!lite) glow(ctx, sx, sy - 30, 20, 0.9);
        poly(ctx, [[sx, sy - 44 + flick], [sx + 8, sy - 28], [sx + 4, sy - 19],
          [sx - 4, sy - 19], [sx - 8, sy - 28]], "#f4842c", false);
        circ(ctx, sx, sy - 24, 4.4, "#ffd60a");
      } else {
        ell(ctx, sx, sy - 19, 8, 2.8, "#8d99ae");
      }
      break;
    }
    case "ashRoost": {
      poly(ctx, [[sx - 17, sy + 3], [sx - 15, sy - 30], [sx, sy - 42],
        [sx + 15, sy - 30], [sx + 17, sy + 3]], "#4a3a32");
      poly(ctx, [[sx - 11, sy + 3], [sx - 10, sy - 26], [sx, sy - 35],
        [sx + 10, sy - 26], [sx + 11, sy + 3]], "#241c18", false);
      if (prop.lit) {
        circ(ctx, sx - 4, sy - 20, 2.4, "#f4842c");
        circ(ctx, sx + 4, sy - 20, 2.4, "#f4842c");
        if (!lite) glow(ctx, sx, sy - 18, 13, 0.55);
      }
      break;
    }
    case "bellPost": {
      line(ctx, [sx, sy + 2], [sx, sy - 38], TIMBER_D, 5);
      line(ctx, [sx - 12, sy - 36], [sx + 12, sy - 36], TIMBER_D, 4);
      poly(ctx, [[sx - 9, sy - 22], [sx + 9, sy - 22], [sx + 6, sy - 34], [sx - 6, sy - 34]], "#ffd60a");
      circ(ctx, sx, sy - 20, 3, "#b8860b", true);
      break;
    }
    case "windsock": {
      line(ctx, [sx, sy + 2], [sx, sy - 42], TIMBER_D, 4.4);
      const wave = animated && !lite ? Math.sin(now / 300) * 3 : 0;
      poly(ctx, [[sx, sy - 42], [sx + 24, sy - 36 + wave], [sx, sy - 30]], "#e4572e");
      poly(ctx, [[sx + 8, sy - 40], [sx + 15, sy - 38 + wave * 0.6], [sx + 8, sy - 33]], "#fdf6df", false);
      break;
    }
    case "yardPost": {
      ell(ctx, sx, sy + 3, 11, 3.6, "rgba(20,60,30,.3)");
      poly(ctx, [[sx - 8, sy + 2], [sx - 6, sy - 30], [sx + 6, sy - 30], [sx + 8, sy + 2]], "#8d99ae");
      poly(ctx, [[sx - 6, sy - 30], [sx + 6, sy - 30], [sx + 4, sy - 36], [sx - 4, sy - 36]], "#c9d4e3");
      break;
    }
    case "perchRail": {
      line(ctx, [sx, sy + 2], [sx, sy - 26], TIMBER_D, 5);
      line(ctx, [sx - 17, sy - 24], [sx + 17, sy - 24], "#5a3a22", 4.4);
      circ(ctx, sx, sy - 28, 3, "#c98d54", true);
      break;
    }
    case "kiln": {
      // Anchored at the south-center of a 2x2 kiln block.
      ell(ctx, sx, sy + 4, 34, 10, "rgba(40,20,10,.3)");
      poly(ctx, [[sx - 32, sy + 2], [sx - 26, sy - 30], [sx, sy - 46],
        [sx + 26, sy - 30], [sx + 32, sy + 2]], "#b5651d");
      poly(ctx, [[sx, sy - 46], [sx + 26, sy - 30], [sx + 32, sy + 2], [sx + 6, sy + 2]], "#9a5520", false);
      poly(ctx, [[sx + 12, sy - 34], [sx + 22, sy - 34], [sx + 22, sy - 56], [sx + 12, sy - 56]], "#5a4632");
      if (!lite) {
        circ(ctx, sx + 17, sy - 62, 5.5, "rgba(255,255,255,.75)");
        circ(ctx, sx + 21, sy - 70, 7, "rgba(255,255,255,.5)");
      }
      poly(ctx, [[sx - 8, sy + 2], [sx - 7, sy - 20], [sx, sy - 26],
        [sx + 7, sy - 20], [sx + 8, sy + 2]], "#3b2f2f", false);
      circ(ctx, sx, sy - 10, 4.6, "#f4842c");
      if (!lite) glow(ctx, sx, sy - 10, 14, 0.7);
      break;
    }
    case "meditationHut": {
      // Anchored at the south corner of a 2x2 hut block.
      const meta = BLENDER_FILLERS.meditationHut;
      const img = tier < 2 ? blenderFillerImage("meditationHut") : null;
      if (meta && img) {
        const w = meta.drawnW, h = w * meta.trimH / meta.trimW;
        ctx.drawImage(img, sx - meta.anchorFx * w, sy - meta.anchorFy * h, w, h);
        break;
      }
      ell(ctx, sx - 16, sy + 2, 32, 9, "rgba(20,60,30,.28)");
      poly(ctx, [[sx - 46, sy - 6], [sx - 16, sy - 22], [sx + 14, sy - 6],
        [sx + 14, sy + 2], [sx - 46, sy + 2]], "#f3e9c8");
      poly(ctx, [[sx - 52, sy - 14], [sx - 16, sy - 40], [sx + 20, sy - 14],
        [sx + 8, sy - 8], [sx - 16, sy - 26], [sx - 40, sy - 8]], "#7a3b1d");
      poly(ctx, [[sx - 22, sy + 2], [sx - 21, sy - 18], [sx - 11, sy - 18], [sx - 10, sy + 2]], "#5a3a22", false);
      break;
    }
    case "boat": {
      const f = prop.flip ?? 1;
      ell(ctx, sx, sy + 6, 30, 7, "rgba(10,80,130,.4)");
      poly(ctx, [[sx - 30 * f, sy - 2], [sx + 30 * f, sy - 2],
        [sx + 20 * f, sy + 9], [sx - 20 * f, sy + 9]], f > 0 ? "#d93a3a" : "#1565c0");
      line(ctx, [sx, sy - 2], [sx, sy - 46], TIMBER_D, 3.6);
      poly(ctx, [[sx + 2 * f, sy - 44], [sx + 2 * f, sy - 6], [sx + 24 * f, sy - 6]], "#ffffff");
      poly(ctx, [[sx - 2 * f, sy - 38], [sx - 2 * f, sy - 6], [sx - 18 * f, sy - 6]], "#ffd60a");
      break;
    }
    case "buoy": {
      ell(ctx, sx, sy + 4, 11, 3.6, "rgba(255,255,255,.55)");
      circ(ctx, sx, sy - 4, 8, "#ef476f", true);
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(sx - 8, sy - 6.4, 16, 4.4);
      circ(ctx, sx, sy - 13, 3, "#ffd60a", true);
      break;
    }
  }
}

function drawIsoTree(
  ctx: CanvasRenderingContext2D, x: number, y: number,
  camX: number, camY: number, tier: number, city: IsoCityId = "town",
) {
  const c = isoProject(x + 0.5, y + 0.5);
  const sx = c.x - camX, sy = c.y - camY;
  const kind = treeKind(x, y, city);
  const lite = tier >= 2;
  const scale = lite ? 0.62 : 0.62 + hash(x * 7, y * 3) * 0.14;
  // Blender tree (props-v1) at canvas-tree size; palm has no
  // Blender render and stays canvas, as does Lite/CDN-fail.
  if (!lite && kind !== "palm" && drawBlenderProp(ctx, kind, sx, sy + 4, scale / 0.62)) return;
  if (kind === "palm") {
    blit(ctx, `tree:palm:${lite ? "lite" : "full"}`, 92, 108, 46, 100,
      sx, sy + 4, scale, (c2) => drawPalmSprite(c2, lite));
    return;
  }
  blit(ctx, `tree:${kind}:${lite ? "lite" : "full"}`, 92, 108, 46, 100,
    sx, sy + 4, scale, (c2) => drawTreeSprite(c2, kind, lite));
}

// One fence segment along a tile edge (see fenceSegments in
// iso.ts): rails + pickets interpolated between the shared
// endpoints, so a run reads as a single line. Run ends get
// taller gate posts with ball caps; joints get plain posts.
function drawFenceSegment(
  ctx: CanvasRenderingContext2D, a: Pt, b: Pt,
  endA: boolean, endB: boolean, lite: boolean, pierRail = false,
) {
  if (pierRail) {
    // Harbor pier rail: posts + two rope rails, no pickets.
    const post = (p: Pt, gate: boolean) => {
      const h = gate ? 20 : 16;
      ctx.fillStyle = "#7a4a21"; ctx.strokeStyle = INK; ctx.lineWidth = 1.2;
      ctx.fillRect(p[0] - 2.6, p[1] - h, 5.2, h);
      ctx.strokeRect(p[0] - 2.6, p[1] - h, 5.2, h);
      circ(ctx, p[0], p[1] - h - 2, gate ? 3.6 : 2.9, "#c98d54", true);
    };
    for (const up of [7, 13]) {
      const mid = lerpPt(a, b, 0.5);
      ctx.strokeStyle = up === 13 ? "#a9743f" : "#c98d54";
      ctx.lineWidth = 2.6; ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(a[0], a[1] - up);
      ctx.quadraticCurveTo(mid[0], mid[1] - up + 2.4, b[0], b[1] - up);
      ctx.stroke();
    }
    post(a, endA); post(b, endB);
    return;
  }
  const rail = (up: number, color: string, w: number) =>
    line(ctx, [a[0], a[1] - up], [b[0], b[1] - up], color, w);
  rail(4.5, "#c98d54", 2.8);
  rail(9, "#b57e46", 2.8);
  const n = lite ? 3 : 5;
  for (let i = 1; i < n; i++) {
    const p = lerpPt(a, b, i / n);
    poly(ctx, [
      [p[0] - 2.4, p[1]], [p[0] + 2.4, p[1]], [p[0] + 2.4, p[1] - 11],
      [p[0], p[1] - 14.5], [p[0] - 2.4, p[1] - 11],
    ], i % 2 ? "#e8dcc0" : "#fdf6df");
  }
  const post = (p: Pt, gate: boolean) => {
    const h = gate ? 19 : 14.5;
    ctx.fillStyle = "#a9743f";
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.2;
    ctx.fillRect(p[0] - 2.6, p[1] - h, 5.2, h);
    ctx.strokeRect(p[0] - 2.6, p[1] - h, 5.2, h);
    circ(ctx, p[0], p[1] - h - 2, gate ? 3.6 : 2.9, gate ? "#ffd60a" : "#c98d54", true);
  };
  post(a, endA);
  post(b, endB);
}

function drawSignSprite(ctx: CanvasRenderingContext2D) {
  // Sprite 44x52, anchor (22, 46) at the tile center.
  const cx = 22, base = 46;
  ell(ctx, cx, base + 2, 13, 4, "rgba(20,60,30,.3)");
  for (const px of [cx - 10, cx + 10]) {
    ctx.fillStyle = "#7a4a21";
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.3;
    ctx.fillRect(px - 2.2, base - 30, 4.4, 30);
    ctx.strokeRect(px - 2.2, base - 30, 4.4, 30);
  }
  // Roof cap over the board.
  poly(ctx, [[cx - 19, base - 33], [cx + 19, base - 33], [cx, base - 43]], "#8a5a33");
  poly(ctx, [[cx, base - 43], [cx + 19, base - 33], [cx + 8, base - 33]], "#75502c");
  // Board with frame + carved lines + emblem dot.
  ctx.beginPath();
  ctx.roundRect(cx - 16, base - 33, 32, 21, 3);
  ctx.fillStyle = "#f3e9c8";
  ctx.fill();
  ctx.strokeStyle = TIMBER_D;
  ctx.lineWidth = 2.4;
  ctx.stroke();
  ctx.beginPath();
  ctx.roundRect(cx - 13.4, base - 30.4, 26.8, 15.8, 2);
  ctx.strokeStyle = "rgba(122,74,33,.55)";
  ctx.lineWidth = 1.3;
  ctx.stroke();
  circ(ctx, cx - 9.5, base - 26.5, 3.4, "#2d6a4f", true);
  emblem(ctx, "leaf", cx - 9.5, base - 26.5, 2.5, "#fdf6df");
  ctx.fillStyle = "#4a3b2a";
  ctx.fillRect(cx - 4, base - 28.4, 14, 2.6);
  ctx.fillRect(cx - 4, base - 23.8, 10.5, 2.6);
  ctx.fillRect(cx - 11, base - 18.6, 22, 2.2);
  drawPotPlant(ctx, cx + 13, base + 1, 0.62, "#ffd60a");
}

function drawLampSprite(ctx: CanvasRenderingContext2D, lite: boolean) {
  // Sprite 44x72, anchor (22, 66) at the lamp base.
  const cx = 22, base = 66;
  ell(ctx, cx, base + 2, 10, 3.4, "rgba(20,60,30,.32)");
  if (!lite) glow(ctx, cx, base - 50, 19, 0.95);
  poly(ctx, [[cx - 5, base], [cx + 5, base], [cx + 3, base - 7], [cx - 3, base - 7]], "#33415c");
  line(ctx, [cx, base - 6], [cx, base - 42], "#33415c", 4);
  circ(ctx, cx, base - 24, 3.2, "#ffd60a", true);
  // Lantern head: glass, cap, finial.
  poly(ctx, [
    [cx - 6.5, base - 42], [cx + 6.5, base - 42],
    [cx + 5, base - 56], [cx - 5, base - 56],
  ], "#ffd98a");
  line(ctx, [cx, base - 42], [cx, base - 56], "rgba(93,55,23,.7)", 1.6);
  circ(ctx, cx, base - 49, 3.4, "#fff3c4");
  poly(ctx, [[cx - 9, base - 56], [cx + 9, base - 56], [cx, base - 65]], "#33415c");
  circ(ctx, cx, base - 66.5, 2.6, "#ffd60a", true);
  // Hanging flower basket.
  if (!lite) {
    line(ctx, [cx, base - 38], [cx + 11, base - 34], "#33415c", 2.2);
    poly(ctx, [[cx + 6, base - 34], [cx + 16, base - 34], [cx + 13.5, base - 27], [cx + 8.5, base - 27]], "#8a5a33");
    circ(ctx, cx + 8.5, base - 35.5, 3.4, "#359e55");
    circ(ctx, cx + 13.5, base - 35.5, 3.4, "#47ad58");
    circ(ctx, cx + 11, base - 37.5, 2.4, "#f28ba0");
  }
}

function drawStatueSprite(ctx: CanvasRenderingContext2D, lite: boolean, season: TownSeason = DEFAULT_TOWN_SEASON) {
  // Card statue for the club plaza corners. Sprite 48x76,
  // anchor (24, 70).
  const cx = 24, base = 70;
  ell(ctx, cx, base + 2, 16, 5, "rgba(20,60,30,.3)");
  poly(ctx, [[cx, base - 8], [cx + 15, base - 1], [cx, base + 5], [cx - 15, base - 1]], "#b8ab90");
  poly(ctx, [[cx - 9, base - 6], [cx + 9, base - 6], [cx + 7, base - 20], [cx - 7, base - 20]], "#c9b896");
  poly(ctx, [[cx + 9, base - 6], [cx + 13, base - 9], [cx + 11, base - 22], [cx + 7, base - 20]], "#a99a7c");
  poly(ctx, [[cx - 11, base - 20], [cx + 11, base - 20], [cx + 9, base - 25], [cx - 9, base - 25]], "#8a7c62");
  if (!lite) {
    glow(ctx, cx, base - 46, 17, 0.6);
    drawPotPlant(ctx, cx - 14, base + 1, 0.7, "#f28ba0");
    drawPotPlant(ctx, cx + 14, base + 1, 0.7, "#ffd60a");
  }
  // The card itself, gold-starred, ribbon tails. Everyday
  // ribbons are card blue/gold; red/green is winter-only.
  const ribbons = isoTownDecorForSeason(season).statueRibbons;
  poly(ctx, [[cx - 6, base - 24], [cx - 1, base - 24], [cx - 5, base - 12]], ribbons[0]);
  poly(ctx, [[cx + 1, base - 24], [cx + 6, base - 24], [cx + 5, base - 12]], ribbons[1]);
  emblem(ctx, "card", cx, base - 45, 17, "#2d6a4f");
}

function drawFountainSprite(ctx: CanvasRenderingContext2D, lite: boolean) {
  // Garden fountain with card statue. Sprite 84x84, anchor (42, 74).
  const cx = 42, base = 74;
  ell(ctx, cx, base + 3, 34, 10, "rgba(20,60,30,.3)");
  // Basin: stone rim + water.
  ell(ctx, cx, base - 6, 33, 13, "#9d9077");
  ell(ctx, cx, base - 10, 33, 13, "#c9b896");
  ell(ctx, cx, base - 11, 28, 10.5, "#27a8d8");
  ell(ctx, cx - 7, base - 13, 15, 5.5, "rgba(140,225,250,.65)");
  ctx.beginPath();
  ctx.ellipse(cx, base - 10, 33, 13, 0, 0, Math.PI * 2);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.7;
  ctx.stroke();
  // Rim stones.
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    ell(ctx, cx + Math.cos(a) * 30.5, base - 10 + Math.sin(a) * 11.5, 4.4, 2.6,
      i % 2 ? "#b8ab90" : "#d8c9a3");
  }
  // Center pedestal + card.
  poly(ctx, [[cx - 6, base - 12], [cx + 6, base - 12], [cx + 4, base - 30], [cx - 4, base - 30]], "#c9b896");
  ell(ctx, cx, base - 30, 10, 4, "#b8ab90");
  if (!lite) glow(ctx, cx, base - 48, 18, 0.55);
  emblem(ctx, "card", cx, base - 47, 14.5, "#4361ee");
  if (!lite) {
    // Water jets arcing into the basin + foam.
    ctx.strokeStyle = "rgba(190,235,255,.9)";
    ctx.lineCap = "round";
    for (const dir of [-1, 1]) {
      for (let j = 0; j < 3; j++) {
        ctx.lineWidth = 2 - j * 0.4;
        ctx.beginPath();
        ctx.moveTo(cx + dir * 3, base - 34 - j * 3);
        ctx.quadraticCurveTo(
          cx + dir * (14 + j * 4), base - 44 - j * 2,
          cx + dir * (21 + j * 3), base - 13,
        );
        ctx.stroke();
      }
      ell(ctx, cx + dir * 23, base - 12, 6, 2.4, "rgba(255,255,255,.85)");
    }
    ell(ctx, cx, base - 31, 7, 2.6, "rgba(255,255,255,.8)");
  }
}

function drawReedsSprite(ctx: CanvasRenderingContext2D, variant: number) {
  // Sprite 44x52, anchor (22, 48) at the waterline.
  const cx = 22, base = 48;
  ell(ctx, cx, base + 1, 14, 4, "rgba(16,110,160,.45)");
  const rand = rng(900 + variant * 19);
  for (let i = 0; i < 9; i++) {
    const bx = cx - 13 + rand() * 26;
    const h = 24 + rand() * 20;
    const lean = (rand() - 0.5) * 12;
    ctx.strokeStyle = i % 2 ? "#2e8b4a" : "#47ad58";
    ctx.lineWidth = 2.4;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(bx, base);
    ctx.quadraticCurveTo(bx + lean * 0.3, base - h * 0.6, bx + lean, base - h);
    ctx.stroke();
    if (i % 3 === 0) {
      // Cattail head.
      line(ctx, [bx + lean, base - h], [bx + lean, base - h + 9], "#7a4a21", 4.4);
      circ(ctx, bx + lean, base - h - 1, 1.8, "#c9b896");
    }
  }
  if (variant % 2 === 0) {
    circ(ctx, cx - 10, base - 3, 2.8, "#f7a8c4");
    circ(ctx, cx + 11, base - 2, 2.4, "#ffffff");
  }
}

function drawBushSprite(ctx: CanvasRenderingContext2D, variant: number) {
  // Sprite 52x44, anchor (26, 38).
  const blooms = ["#f28ba0", "#ffd60a", "#ffffff", "#c77dff"][variant % 4] as string;
  drawHedgeBlob(ctx, 26, 38, 1.25, blooms);
}

function drawRockSprite(ctx: CanvasRenderingContext2D, variant: number) {
  // Sprite 44x36, anchor (22, 30).
  const cx = 22, base = 30;
  ell(ctx, cx, base + 2, 16, 4.6, "rgba(20,60,30,.3)");
  poly(ctx, [
    [cx - 15, base], [cx - 11, base - 12], [cx - 2, base - 18],
    [cx + 9, base - 14], [cx + 15, base],
  ], "#9aa5a8");
  poly(ctx, [
    [cx - 2, base - 18], [cx + 9, base - 14], [cx + 15, base], [cx + 2, base],
  ], "#7e8a8e");
  poly(ctx, [[cx - 11, base - 12], [cx - 2, base - 18], [cx + 2, base - 8], [cx - 6, base - 5]], "#c3ccce", false);
  // Moss cap + tiny blooms.
  ell(ctx, cx - 4, base - 15.5, 7, 3, "#47ad58");
  circ(ctx, cx - 7, base - 17, 1.9, variant % 2 ? "#ffd60a" : "#f28ba0");
  circ(ctx, cx + 1, base - 16, 1.6, "#ffffff");
}

const nameTagCache = new Map<string, HTMLCanvasElement>();

function drawIsoCharacter(
  ctx: CanvasRenderingContext2D, scene: IsoScene,
  id: string, name: string, appearance: Appearance,
  px: number, py: number, facing: Facing, frame: number,
  isPlayer: boolean, scale: number, camX: number, camY: number,
  pose?: IsoPose, tagDy = 0, tier = 0,
) {
  const c = isoProject(px + 0.5, py + 0.5);
  const sx = c.x - camX, sy = c.y - camY;
  // Blender walk sheet (every player + overworld NPC with a
  // chars-v1 slug): 8-dir x 8-frame driven by the same pose
  // (velocity dir8 + distance-tied frame; idle holds frame 0).
  // Feet anchor at sy+6 like the canvas sprite; baked contact
  // shadow replaces the ellipse. Lite / unloaded / no slug
  // (interior-only speakers) keep the canvas rig.
  const sheetImg = pose && tier < 2 ? characterSheetImage(id) : null;
  if (sheetImg && pose) {
    const { row, col } = aceCell(pose.dir8, pose.frame);
    const cell = ACE_DRAWN_CELL * scale;
    ctx.drawImage(
      sheetImg,
      col * ACE_SHEET_CELL, row * ACE_SHEET_CELL,
      ACE_SHEET_CELL, ACE_SHEET_CELL,
      Math.round(sx - cell / 2),
      Math.round(sy + 6 - ACE_FEET_FY * cell),
      cell, cell,
    );
  } else {
    // Shadow breathes with the walk bob: narrower/lighter at the
    // top of the stride, planted at contact frames.
    const air = pose && pose.frame >= 0
      ? Math.abs(Math.sin((pose.frame / 8) * Math.PI * 2))
      : 0;
    ctx.save();
    ctx.globalAlpha = 1 - air * 0.25;
    const shW = 22 * (1 - air * 0.12);
    ctx.drawImage(scene.shadow(), sx - shW / 2, sy - 1, shW, 8);
    ctx.restore();
    const wpx = 30 * scale;
    ctx.drawImage(
      scene.characterSprite(id, appearance, facing, frame, pose),
      Math.round(sx - wpx / 2), Math.round(sy + 6 - wpx * 36 / 32),
      wpx, wpx * 36 / 32,
    );
  }
  const tagKey = `${isPlayer ? "p" : "n"}:${name}`;
  let tag = nameTagCache.get(tagKey);
  if (!tag) { tag = scene.nameTag(name, isPlayer); nameTagCache.set(tagKey, tag); }
  const tw = tag.width / scene.spriteScale;
  ctx.drawImage(tag, Math.round(sx - tw / 2), Math.round(sy - 40 * scale + tagDy), tw, 11);
}


// Open-door overlay (Silas): doors swing open as the player
// approaches (isoDoorOpenAmount) so entry never reads as walking
// through a closed door. Drawn over the baked closed leaf, under
// any character in the door-front depth zone. All geometry lies
// in / swings out of the SW wall plane like the closed bay.
function drawIsoDoorOpen(
  ctx: CanvasRenderingContext2D, scene: IsoScene, b: IsoBuilding,
  open: number, camX: number, camY: number, blender = false,
) {
  const style = buildingStyle(b.dest, scene.season ?? DEFAULT_TOWN_SEASON);
  // Blender doors are wider/taller than the canvas bay
  // (1.3-1.5 tiles, ~54-57px): size the overlay to cover the
  // rendered leaf, or its edges peek around the dark interior.
  const apex = blender ? (b.h >= 5 ? 57 : 54)
    : isoBuildingProportions(b).doorTop;
  const halfW = blender ? (b.h >= 5 ? 0.75 : 0.65) : 0.55;
  const doorC = b.doorX + 0.5;
  const wallPt = (u: number, up: number, out = 0): Pt => {
    const pt = isoProject(u, b.y + b.h + out);
    return [pt.x - camX, pt.y - camY - up];
  };
  const arch = (ru: number, upBase: number, upSpring: number, rv: number): Pt[] => {
    const pts: Pt[] = [wallPt(doorC - ru, upBase), wallPt(doorC - ru, upSpring)];
    for (let i = 1; i < 7; i++) {
      const a = Math.PI - (i / 7) * Math.PI;
      pts.push(wallPt(doorC + Math.cos(a) * ru, upSpring + Math.sin(a) * rv));
    }
    pts.push(wallPt(doorC + ru, upSpring), wallPt(doorC + ru, upBase));
    return pts;
  };
  // Dark interior + warm light from inside.
  poly(ctx, arch(halfW, 0, apex - 11, 10.4), "#241812", false);
  ctx.save();
  ctx.globalAlpha = 0.25 + 0.55 * open;
  poly(ctx, arch(halfW * 0.76, 1, apex - 15, 8.5), "#ffb347", false);
  ctx.restore();
  // Light spill across step/mat.
  ctx.save();
  ctx.globalAlpha = 0.35 * open;
  poly(ctx, [
    wallPt(doorC - 0.5, 0, 0.04), wallPt(doorC + 0.5, 0, 0.04),
    wallPt(doorC + 0.72, 0, 0.85), wallPt(doorC - 0.72, 0, 0.85),
  ], "#ffd98a", false);
  ctx.restore();
  // Leaves swing outward toward the apron: jamb edge fixed, free
  // edge travels toward the jamb and south out of the wall plane.
  for (const sgn of [-1, 1]) {
    const jambU = doorC + sgn * halfW;
    const freeU = doorC + sgn * (halfW - (halfW - 0.08) * open);
    const out = 0.5 * open;
    const leaf: Pt[] = [
      wallPt(jambU, 0), wallPt(freeU, 0, out),
      wallPt(freeU, apex - 13, out), wallPt(jambU, apex - 11),
    ];
    poly(ctx, leaf, shade(style.door, sgn < 0 ? 0.88 : 1.0));
    // Glowing pane inset, interpolated across the swung leaf.
    const lerp = (a: Pt, c: Pt, t: number): Pt =>
      [a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t];
    const pane: Pt[] = [
      lerp(lerp(leaf[0] as Pt, leaf[1] as Pt, 0.18), lerp(leaf[3] as Pt, leaf[2] as Pt, 0.18), 0.52),
      lerp(lerp(leaf[0] as Pt, leaf[1] as Pt, 0.82), lerp(leaf[3] as Pt, leaf[2] as Pt, 0.82), 0.52),
      lerp(lerp(leaf[0] as Pt, leaf[1] as Pt, 0.82), lerp(leaf[3] as Pt, leaf[2] as Pt, 0.82), 0.86),
      lerp(lerp(leaf[0] as Pt, leaf[1] as Pt, 0.18), lerp(leaf[3] as Pt, leaf[2] as Pt, 0.18), 0.86),
    ];
    poly(ctx, pane, "#ffe9a8", false);
    const knob = lerp(leaf[1] as Pt, leaf[2] as Pt, 0.44);
    circ(ctx, knob[0], knob[1], 2.6, "#ffd60a", true);
  }
}

// Street furniture placement comes from TOWN_SOLID_PROPS: the
// same registry drives collision in both views, so a lamp,
// statue, bench, or fountain can never be visual-only again.
// Building-base props are baked into building bitmaps and are
// registered there; only street kinds are painted here.
const streetProps = (scene: IsoScene, kind: TownPropKind) =>
  (scene.solidProps ?? TOWN_SOLID_PROPS).filter((prop) => prop.kind === kind);

// Foreground layer: every tall thing depth-sorted. Culling is by
// screen bounds so offscreen objects cost nothing. `tier` gates
// decor density (Lite: simplified sprites, minimal props);
// `animated`/`now` only add shimmer to paints already happening.
export function drawIsoForeground(
  ctx: CanvasRenderingContext2D, scene: IsoScene, camX: number, camY: number,
  tier = 0, animated = false, now = 0,
) {
  const lite = tier >= 2;
  const objects: IsoObject[] = [];
  const onScreen = (tx: number, ty: number, pad = 90) => {
    const c = isoProject(tx, ty);
    const sx = c.x - camX, sy = c.y - camY;
    return sx > -pad && sx < ISO_VIEW_W + pad && sy > -pad - 60 && sy < ISO_VIEW_H + pad;
  };
  const screenPt = (tx: number, ty: number): Pt => {
    const c = isoProject(tx, ty);
    return [c.x - camX, c.y - camY];
  };
  const T = scene.terrain;
  const propTile = (prop: TownSolidProp) =>
    Boolean(T.props?.has(key(prop.x, prop.y)));
  // Building-base props are baked into canvas bitmaps; with a
  // Blender sprite they would vanish while their collision
  // tiles remain (invisible blockers — Quinn's rule). Paint
  // them as foreground objects when their building is Blender.
  const blenderPropVisible = (prop: TownSolidProp) =>
    scene.buildings.some((b) =>
      prop.x >= b.x - 2 && prop.x <= b.x + b.w + 1
      && prop.y >= b.y - 2 && prop.y <= b.y + b.h + 1
      && blenderBuildingActive(scene, b, tier));
  // Door sightline: a prop at fractional tile (tx, ty) is in a
  // door's screen column when it sits south of the facade within
  // the iso diagonal band through the door (screen-x offset
  // ((tx-doorCx)-(ty-frontY))*22 near zero). Tall things there
  // get shrunk, offset, or skipped by the painter — terrain data
  // is untouched, but nothing drawn may cover a door.
  const inDoorSightline = (tx: number, ty: number) =>
    scene.buildings.some((b) => {
      const frontY = b.y + b.h;
      const south = ty - frontY;
      return south >= -0.5 && south <= 3.2
        && Math.abs((tx - (b.doorX + 0.5)) - south) < 1.35;
    });

  for (const b of scene.buildings) {
    if (!onScreen(b.x + b.w / 2, b.y + b.h / 2, 200)) continue;
    for (const slice of isoBuildingSlices(b)) {
      objects.push({
        depth: slice.depth,
        draw: (c2) => drawIsoBuildingSlice(c2, scene, b, slice, camX, camY, tier),
      });
    }
    // Door opens on approach (Silas): overlay above the baked
    // closed leaf, below any character in the door-front zone.
    const doorOpen = isoDoorOpenAmount(
      scene.player.px + 0.5, scene.player.py + 0.5, b);
    // Blender buildings crossfade to their open-door sprite in
    // the slice painter; the canvas overlay is only for canvas
    // buildings (Lite/winter/CDN fallback). If the open sprite
    // hasn't loaded, keep the overlay so entry still reads open.
    const blenderDoor = blenderBuildingActive(scene, b, tier)
      && blenderBuildingOpenImage(b.dest, scene.city ?? "town", scene.season ?? DEFAULT_TOWN_SEASON) !== null;
    if (doorOpen > 0.02 && !blenderDoor) {
      const doorSlice = isoBuildingSlices(b).find((sl) =>
        sl.face === "sw" && sl.index === Math.min(b.w - 1, Math.max(0, b.doorX - b.x)));
      objects.push({
        depth: (doorSlice?.depth ?? 0) + 0.015,
        draw: (c2) => drawIsoDoorOpen(c2, scene, b, doorOpen, camX, camY,
          blenderBuildingActive(scene, b, tier)),
      });
    }
    // Animated lantern flicker over the baked-in glow, at the
    // porch lanterns flanking the door (screen offsets +-19.5).
    if (animated && !lite) {
      const doorTop = blenderBuildingActive(scene, b, tier)
        ? (b.h >= 5 ? 57 : 54) : isoBuildingProportions(b).doorTop;
      const depth = b.doorX + 0.5 + b.y + b.h + 0.02;
      const base = isoProject(b.doorX + 0.5, b.y + b.h);
      for (const sgn of [-1, 1]) {
        const sx = base.x - camX + sgn * 19.5;
        const sy = base.y - camY - (doorTop - 6);
        objects.push({
          depth,
          draw: (c2) => {
            const flicker = 0.55 + 0.3 * Math.sin(now / 310 + sgn * 2.7 + b.doorX)
              + 0.15 * Math.sin(now / 127 + sgn * 5.1);
            glow(c2, sx, sy, 17, Math.max(0.25, flicker));
          },
        });
      }
    }
  }
  for (const k of T.trees) {
    const [x, y] = k.split(",").map(Number) as [number, number];
    if (!onScreen(x + 0.5, y + 0.5, 62)) continue;
    // Map-edge trees and any tree in a door sightline paint as a
    // short hedge instead of a full canopy: the border reads as
    // garden edge, and no canopy can swallow a door. Collision
    // (terrain data) is unchanged — a hedge still blocks.
    const onEdge = x === 0 || y === 0 || x === scene.mapW - 1 || y === scene.mapH - 1;
    const sightline = inDoorSightline(x + 0.5, y + 0.5);
    if (onEdge || sightline) {
      const [sx, sy] = screenPt(x + 0.5, y + 0.5);
      const variant = Math.floor(hash(x * 3, y * 7) * 4);
      // Border hedge is full; a sightline hedge stays knee-high
      // so it cannot cover the door bottom or apron either.
      const hedgeScale = sightline && !onEdge ? 0.58 : 1.0;
      objects.push({
        depth: isoPropDepth(x, y),
        draw: (c2) => blit(c2, `bush:${variant}`, 52, 44, 26, 38,
          sx, sy + 3, hedgeScale, (c3) => drawBushSprite(c3, variant)),
      });
      continue;
    }
    objects.push({
      depth: isoPropDepth(x, y),
      draw: (c2) => drawIsoTree(c2, x, y, camX, camY, tier, scene.city ?? "town"),
    });
  }
  // Fences: single edge-aligned segments (fenceSegments), one
  // line per run, corners joined at shared endpoints, gate
  // posts where a run ends at an opening. No per-tile V sprite
  // and no hedge blobs tucked along the run — both read as a
  // second parallel fence row (Rusty, Dec 31).
  for (const seg of fenceSegments(scene.fenceTiles ?? T.fences, scene.mapW, scene.mapH)) {
    const midX = (seg.a.x + seg.b.x) / 2, midY = (seg.a.y + seg.b.y) / 2;
    if (!onScreen(midX, midY, 50)) continue;
    const a = screenPt(seg.a.x, seg.a.y);
    const b = screenPt(seg.b.x, seg.b.y);
    objects.push({
      depth: seg.depth,
      draw: (c2) => drawFenceSegment(c2, a, b, seg.endA, seg.endB, lite, (scene.city ?? "town") === "harbor"),
    });
  }
  for (const k of Object.keys(scene.signs)) {
    const [x, y] = k.split(",").map(Number) as [number, number];
    if (!onScreen(x + 0.5, y + 0.5, 50)) continue;
    const [sx, sy] = screenPt(x + 0.5, y + 0.5);
    // A sign planted in a door sightline shifts east and shrinks
    // so the board never covers the door behind it.
    const shifted = inDoorSightline(x + 0.5, y + 0.5);
    objects.push({
      depth: isoPropDepth(x, y),
      draw: (c2) => {
        const legendaryDeed = sx + (shifted ? 27 : 0), gy = sy + 3;
        if (!lite && drawBlenderProp(c2, "sign", legendaryDeed, gy, shifted ? 0.78 : 1)) return;
        blit(c2, "sign", 44, 52, 22, 46, legendaryDeed, gy, shifted ? 0.78 : 1, drawSignSprite);
      },
    });
  }
  // Lamp posts on dedicated solid tiles.
  for (const prop of streetProps(scene, "lamp")) {
    const { fx, fy } = prop;
    if (!propTile(prop)) continue;
    if (inDoorSightline(fx, fy)) continue;
    if (!onScreen(fx, fy, 60)) continue;
    const [sx, sy] = screenPt(fx, fy);
    const depth = fx + fy + 0.25;
    objects.push({
      depth,
      draw: (c2) => {
        if (!lite && drawBlenderProp(c2, "lamp", sx, sy)) return;
        blit(c2, `lamp:${lite ? "lite" : "full"}`, 44, 72, 22, 66,
          sx, sy, 0.92, (c3) => drawLampSprite(c3, lite));
      },
    });
    if (animated && !lite) {
      objects.push({
        depth: depth + 0.02,
        draw: (c2) => {
          const flicker = 0.5 + 0.28 * Math.sin(now / 340 + fx * 1.9 + fy);
          glow(c2, sx, sy - 46, 20, Math.max(0.25, flicker));
        },
      });
    }
  }
  // Card statues flanking the plaza flower beds.
  for (const prop of streetProps(scene, "statue")) {
    const { fx, fy } = prop;
    if (!propTile(prop)) continue;
    if (inDoorSightline(fx, fy)) continue;
    if (!onScreen(fx, fy, 60)) continue;
    const [sx, sy] = screenPt(fx, fy);
    objects.push({
      depth: fx + fy + 0.25,
      draw: (c2) => {
        if (!lite && drawBlenderProp(c2, "statue", sx, sy)) return;
        blit(c2, `statue:${lite ? "lite" : "full"}`, 48, 76, 24, 70,
          sx, sy, 0.8, (c3) => drawStatueSprite(c3, lite, scene.season ?? DEFAULT_TOWN_SEASON));
      },
    });
  }
  // Garden fountain, centered in the garden so the north gate
  // opens onto walkable flowers and the basin itself blocks.
  for (const prop of streetProps(scene, "fountain")) {
    const { fx, fy } = prop;
    if (propTile(prop) && !inDoorSightline(fx, fy) && onScreen(fx, fy, 76)) {
      const [sx, sy] = screenPt(fx, fy);
      const depth = fx + fy + 0.25;
      objects.push({
        depth,
        draw: (c2) => {
          if (!lite && drawBlenderProp(c2, "fountain", sx, sy + 4)) return;
          blit(c2, `fountain:${lite ? "lite" : "full"}`, 84, 84, 42, 74,
            sx, sy + 4, 1, (c3) => drawFountainSprite(c3, lite));
        },
      });
      if (animated && !lite) {
        objects.push({
          depth: depth + 0.02,
          draw: (c2) => {
            for (let i = 0; i < 3; i++) {
              const tw = 0.5 + 0.5 * Math.sin(now / 380 + i * 2.1);
              star(c2, sx - 16 + i * 15, sy - 34 - tw * 7, 2.4 + tw * 2,
                `rgba(255,255,255,${(0.3 + tw * 0.6).toFixed(3)})`);
            }
          },
        });
      }
    }
  }
  // Outdoor street benches (building-base benches are baked
  // into building bitmaps; these three are foreground objects).
  if (!lite) {
    const streetBenches = streetProps(scene, "bench").filter((prop) =>
      prop.street || blenderPropVisible(prop));
    for (const prop of streetBenches) {
      const { fx, fy } = prop;
      const flip = prop.flip ?? 1;
      if (!propTile(prop)) continue;
      if (inDoorSightline(fx, fy)) continue;
      if (!onScreen(fx, fy, 56)) continue;
      const [sx, sy] = screenPt(fx, fy);
      objects.push({
        depth: fx + fy + 0.25,
        draw: (c2) => {
          if (drawBlenderProp(c2, "bench", sx, sy, 1, flip)) return;
          blit(c2, `bench:${flip}`, 64, 48, 32, 40, sx, sy, 1,
            (c3) => drawBenchProp(c3, 32, 40, flip));
        },
      });
    }
  }
  // Relocated wall-base props (crate/barrel/mailbox) paint as
  // foreground objects at their verge tiles.
  if (!lite) {
    for (const prop of scene.solidProps ?? TOWN_SOLID_PROPS) {
      if (prop.kind === "bench") continue;
      if (!prop.street && !blenderPropVisible(prop)) continue;
      if (!propTile(prop) || inDoorSightline(prop.fx, prop.fy)) continue;
      if (!onScreen(prop.fx, prop.fy, 56)) continue;
      const [sx, sy] = screenPt(prop.fx, prop.fy);
      objects.push({
        depth: prop.fx + prop.fy + 0.25,
        draw: (c2) => {
          if (prop.kind === "hedge") {
            const variant = Math.floor(hash(prop.x * 3, prop.y * 7) * 4);
            blit(c2, `bush:${variant}`, 52, 44, 26, 38, sx, sy + 3, 1,
              (c3) => drawBushSprite(c3, variant));
          }
          else if (prop.kind === "crate") {
            if (!drawBlenderProp(c2, "crates", sx, sy)) drawCrate(c2, sx, sy, 0.95);
          }
          else if (prop.kind === "pot") drawPotPlant(c2, sx, sy, 0.95, "#f28ba0");
          else if (prop.kind === "packStand") drawPackStand(c2, sx, sy + 2, "#ffd60a");
          else if (prop.kind === "hangingSign") {
            line(c2, [sx, sy], [sx, sy - 46], TIMBER_D, 3.6);
            line(c2, [sx, sy - 44], [sx - 17, sy - 35.5], TIMBER_D, 3);
            circ(c2, sx, sy - 47.5, 3, "#ffd60a", true);
            emblem(c2, "card", sx - 8.5, sy - 25.5, 8.4, "#d93a3a");
          }
          else if (prop.kind === "barrel") {
            if (!drawBlenderProp(c2, "crates", sx, sy, 0.85)) drawBarrel(c2, sx, sy, 0.95);
          }
          else if (prop.kind === "mailbox") {
            line(c2, [sx, sy], [sx, sy - 17], TIMBER_D, 3.2);
            c2.save();
            c2.translate(sx, sy - 21.5);
            c2.transform(-22 / Math.hypot(22, 11), 11 / Math.hypot(22, 11), 0, 1, 0, 0);
            c2.beginPath();
            c2.roundRect(-8, -5.5, 16, 11, 5);
            c2.fillStyle = "#d93a3a";
            c2.fill();
            c2.strokeStyle = INK;
            c2.lineWidth = 1.5;
            c2.stroke();
            c2.restore();
            line(c2, [sx + 8, sy - 24], [sx + 8, sy - 33], TIMBER_D, 2);
            poly(c2, [[sx + 8, sy - 33], [sx + 15, sy - 31], [sx + 8, sy - 28.5]], "#ffd60a");
          }
        },
      });
    }
  }
  if (!lite) {
    // Bushes/hedges puffing out of flower beds at their edges
    // (harbor flower tiles are shell drifts — ground only).
    for (const k of (scene.city ?? "town") === "harbor" ? [] : T.flowers) {
      const [x, y] = k.split(",").map(Number) as [number, number];
      if (T.props?.has(k)) continue; // solid prop owns this tile
      const h = hash(x * 9, y * 4);
      if (h < (tier === 0 ? 0.42 : 0.68)) continue;
      if (!onScreen(x + 0.5, y + 0.5, 48)) continue;
      const fx = x + 0.5 + (hash(x, y * 6) - 0.5) * 0.44;
      const fy = y + 0.5 + (hash(x * 6, y) - 0.5) * 0.44;
      if (inDoorSightline(fx, fy)) continue;
      const [sx, sy] = screenPt(fx, fy);
      const variant = Math.floor(h * 16) % 4;
      const scale = 0.78 + h * 0.4;
      objects.push({
        depth: fx + fy + 0.25,
        draw: (c2) => {
          if (drawBlenderProp(c2, "flowerBed", sx, sy + 2, scale)) return;
          blit(c2, `bush:${variant}`, 52, 44, 26, 38,
            sx, sy, scale, (c3) => drawBushSprite(c3, variant));
        },
      });
    }
    // Reeds/cattails + bank rocks around the pond (town +
    // stillfist reflecting pond; never sea/lava/sky).
    const reedCity = (scene.city ?? "town") === "town" || scene.city === "stillfist";
    for (const k of reedCity ? T.water : []) {
      const [x, y] = k.split(",").map(Number) as [number, number];
      if (!onScreen(x + 0.5, y + 0.5, 52)) continue;
      const dirs: [number, number][] = [[0, -1], [1, 0], [0, 1], [-1, 0]];
      for (const [dx, dy] of dirs) {
        if (T.water.has(key(x + dx, y + dy))) continue;
        const h = hash(x * 4 + dx * 13, y * 8 + dy * 7);
        if (h < (tier === 0 ? 0.38 : 0.66)) continue;
        const fx = x + 0.5 + dx * 0.4 + (hash(x + dx, y) - 0.5) * 0.3;
        const fy = y + 0.5 + dy * 0.4 + (hash(x, y + dy) - 0.5) * 0.3;
        const [sx, sy] = screenPt(fx, fy);
        const variant = Math.floor(h * 12) % 3;
        if (h > 0.88 && tier === 0) {
          objects.push({
            depth: fx + fy + 0.25,
            draw: (c2) => blit(c2, `rock:${variant % 2}`, 44, 36, 22, 30,
              sx, sy + 2, 0.85, (c3) => drawRockSprite(c3, variant)),
          });
        } else {
          objects.push({
            depth: fx + fy + 0.25,
            draw: (c2) => blit(c2, `reeds:${variant}`, 44, 52, 22, 48,
              sx, sy + 2, 0.92, (c3) => drawReedsSprite(c3, variant)),
          });
        }
        break; // one clump per bank tile is plenty
      }
    }
    // Dock mooring posts (jetty planks are in the ground layer).
    if ((scene.city ?? "town") === "town" && T.water.has(key(11, 18)) && T.path.has(key(11, 19)) && onScreen(11.5, 18.3, 52)) {
      for (const fx of [11.14, 11.86]) {
        const fy = 18.14;
        const [sx, sy] = screenPt(fx, fy);
        objects.push({
          depth: fx + fy + 0.25,
          draw: (c2) => {
            line(c2, [sx, sy + 4], [sx, sy - 13], TIMBER_D, 4.4);
            circ(c2, sx, sy - 14.5, 3.2, "#c98d54", true);
            ell(c2, sx, sy + 4, 7, 2.4, "rgba(255,255,255,.55)");
          },
        });
      }
    }
  }
  // Themed blocked-tile props (huts/kilns/stones/braziers/
  // boats…): depth at their tile/block south edge so characters
  // south/east pass in front, north/west behind — same contract
  // as trees and building slices.
  for (const prop of scene.cityProps ?? []) {
    const block = prop.kind === "meditationHut" || prop.kind === "kiln";
    const fx = block ? prop.x + 1 : prop.x + 0.5;
    const fy = block ? prop.y + 2 : prop.y + 0.5;
    if (!onScreen(fx, fy, 80)) continue;
    const [sx, sy] = screenPt(fx, fy);
    // Hut anchors on its block south CORNER (x+2), kiln on the
    // south-center; both depth-sort at the block south edge.
    const ax = prop.kind === "meditationHut" ? screenPt(prop.x + 2, prop.y + 2)[0] : sx;
    objects.push({
      depth: fx + fy + 0.25,
      draw: (c2) => drawCityProp(c2, prop, ax, sy, tier, animated, now),
    });
  }
  // Characters: door-front depth zone (Silas) so facade/canopy/
  // sign slices never paint over a sprite in a door apron, plus
  // name-tag de-overlap (Pip/Cora stacked tags on the club street).
  const p = scene.player;
  const visibleNpcs = scene.npcs.filter(
    (npc) => onScreen(npc.px + 0.5, npc.py + 0.5, 50));
  const tagBox = (name: string, isPlayer: boolean, px: number, py: number, scale: number) => {
    const tagKey = `${isPlayer ? "p" : "n"}:${name}`;
    let tag = nameTagCache.get(tagKey);
    if (!tag) { tag = scene.nameTag(name, isPlayer); nameTagCache.set(tagKey, tag); }
    const tw = tag.width / scene.spriteScale;
    const c = isoProject(px + 0.5, py + 0.5);
    return { x: c.x - camX - tw / 2, y: c.y - camY - 40 * scale, w: tw, h: 11 };
  };
  const tagOffsets = layoutIsoNameTags([
    tagBox(p.name, true, p.px, p.py, 1),
    ...visibleNpcs.map((npc) => tagBox(npc.name, false, npc.px, npc.py, npc.scale ?? 1)),
  ]);
  visibleNpcs.forEach((npc, i) => {
    objects.push({
      depth: isoCharacterDepth(npc.px, npc.py, scene.buildings, 16 * (npc.scale ?? 1)),
      draw: (c2) => drawIsoCharacter(
        c2, scene, npc.id, npc.name, npc.appearance, npc.px, npc.py,
        npc.facing, npc.moving ? npc.frame : 0, false, npc.scale ?? 1, camX, camY, npc.pose,
        tagOffsets[i + 1] ?? 0, tier,
      ),
    });
  });
  objects.push({
    depth: Math.max(
      p.depthOverride ?? -Infinity,
      isoCharacterDepth(p.px, p.py, scene.buildings)),
    draw: (c2) => drawIsoCharacter(
      c2, scene, `player:${p.character}`, p.name, p.appearance,
      p.px, p.py, p.facing, p.frame, true, 1, camX, camY, p.pose,
      tagOffsets[0] ?? 0, tier,
    ),
  });
  for (const o of sortIsoObjects(objects)) o.draw(ctx);
}

// Full iso paint onto the two classic canvases. Background canvas
// is tier-scaled by the caller (transform set here from `bgScale`);
// foreground is display-resolution via fitOverlayCanvas upstream —
// caller passes the logical->device scale.
export const paintIsoCity = (
  bg: HTMLCanvasElement, fg: HTMLCanvasElement, scene: IsoScene,
  opts: { bgScale: number; fgScale: number; tier: number; animated: boolean; now: number;
    camX?: number; camY?: number },
): { camX: number; camY: number } => paintIsoTown(bg, fg, scene, opts);

export function paintIsoTown(
  bg: HTMLCanvasElement, fg: HTMLCanvasElement, scene: IsoScene,
  opts: { bgScale: number; fgScale: number; tier: number; animated: boolean; now: number;
    camX?: number; camY?: number },
): { camX: number; camY: number } {
  const target = isoCamera(scene.player.px, scene.player.py, scene.mapW, scene.mapH);
  // Integer-snapped camera (both canvases): a float camera over
  // tier-scaled background resamples ground/skirt edges subpixel
  // every frame — visible crawl at the map edge while walking.
  // Snapped, ground moves in whole logical px, rock-steady
  // relative to tiles (classic view already snaps this way).
  const camX = Math.round(opts.camX ?? target.camX);
  const camY = Math.round(opts.camY ?? target.camY);
  const bgCtx = bg.getContext("2d");
  if (bgCtx) {
    bgCtx.setTransform(opts.bgScale, 0, 0, opts.bgScale, 0, 0);
    drawIsoGround(bgCtx, scene, camX, camY, opts.tier, opts.animated, opts.now);
    bgCtx.setTransform(1, 0, 0, 1, 0, 0);
  }
  const fgCtx = fg.getContext("2d");
  if (fgCtx) {
    fgCtx.setTransform(opts.fgScale, 0, 0, opts.fgScale, 0, 0);
    fgCtx.clearRect(0, 0, ISO_VIEW_W, ISO_VIEW_H);
    drawIsoForeground(fgCtx, scene, camX, camY, opts.tier, opts.animated, opts.now);
    fgCtx.setTransform(1, 0, 0, 1, 0, 0);
  }
  return { camX, camY };
}

