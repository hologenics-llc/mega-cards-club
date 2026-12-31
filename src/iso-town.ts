// Isometric renderer for Card Club Town (prototype).
//
// Reads the exact same town data as the classic renderer (terrain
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
// tree bitmaps with minimal props; tier 1 thins decor; tier 0 is
// the full storybook treatment.

import {
  ISO_VIEW_H, ISO_VIEW_W, isoBuildingSlices, isoCamera, isoEntityDepth,
  isoProject, isoPropDepth, sortIsoObjects,
  type IsoBuildingSlice, type IsoObject,
} from "./iso";
import type { Appearance, Facing } from "./sprites";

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
}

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

export interface IsoScene {
  mapW: number; mapH: number;
  terrain: IsoTerrain;
  buildings: IsoBuilding[];
  signs: Record<string, { title: string; text: string }>;
  exits: { x: number; y: number }[];
  medal: boolean;
  player: {
    px: number; py: number; facing: Facing; frame: number;
    pose?: IsoPose;
    name: string; character: string; appearance: Appearance;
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

// Building proportions (2026-12-31 redesign): walls carry the
// building, roofs cap it. The old 32px wall / 26px roof-rise split
// (club 52/26) made the projected hip roof dominate and read as a
// tent; now small buildings are 60px wall / 15px rise and the club
// 74/18, with gabled roofs whose ridge sits south of center
// (saltbox profile) so the projected south slope stays a cap
// instead of a second facade. Footprints,
// doors, and depth slices are unchanged — bitmaps only grow upward.
export function isoBuildingProportions(b: IsoBuilding): {
  wallH: number; roofRise: number; total: number; doorTop: number;
} {
  const wallH = b.h >= 5 ? 74 : 60;
  const roofRise = b.h >= 5 ? 18 : 15;
  return { wallH, roofRise, total: wallH + roofRise, doorTop: Math.min(46, wallH - 20) };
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

function drawBackdropFar(ctx: CanvasRenderingContext2D, tier: number) {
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
  hillBand(ctx, 196, 74, tier >= 2 ? "#8fc7a8" : "#7fb8a4", 7);
  hillBand(ctx, 222, 56, tier >= 2 ? "#6db287" : "#5da87e", 13);
  if (tier < 2) {
    // Distant pine speckle on the far ridge.
    const rand = rng(97);
    const n = tier === 0 ? 46 : 24;
    for (let i = 0; i < n; i++) {
      pineSilhouette(ctx, rand() * BACK_W, 196 + rand() * 22, 5 + rand() * 5, "rgba(38,96,72,.75)");
    }
  }
}

function drawBackdropNear(ctx: CanvasRenderingContext2D, tier: number) {
  const base = 232;
  if (tier >= 2) {
    hillBand(ctx, base + 14, 40, "#4f9e63", 21);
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
  // Grass cap + hanging vines.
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

function backdropLayer(tier: number, near: boolean): HTMLCanvasElement | null {
  const cacheKey = `${near ? "near" : "far"}:${tier >= 2 ? 2 : tier}`;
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
      if (near) drawBackdropNear(ctx, tier); else drawBackdropFar(ctx, tier);
    } else {
      canvas = null;
    }
  } catch {
    canvas = null;
  }
  backdropCache.set(cacheKey, canvas);
  return canvas;
}

function drawBackdrop(
  ctx: CanvasRenderingContext2D, camX: number, camY: number, tier: number,
) {
  const sky = ctx.createLinearGradient(0, 0, 0, ISO_VIEW_H);
  sky.addColorStop(0, "#6ec3f5");
  sky.addColorStop(0.34, "#bfe6f7");
  sky.addColorStop(0.52, "#fdf0c0");
  sky.addColorStop(0.7, "#8fce7e");
  sky.addColorStop(1, "#478f57");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, ISO_VIEW_W, ISO_VIEW_H);
  const layers: [boolean, number, number, number, number][] = [
    // near?, parallaxX, parallaxY, baseDx, baseDy
    [false, 0.10, 0.12, -110, -30],
    [true, 0.20, 0.20, -160, -46],
  ];
  for (const [near, parX, parY, baseDx, baseDy] of layers) {
    const dx = baseDx - (camX + 486) * parX;
    const dy = baseDy - (camY + 96) * parY;
    const canvas = backdropLayer(tier, near);
    if (canvas) {
      ctx.drawImage(canvas, dx, dy, BACK_W, BACK_H);
    } else {
      ctx.save();
      ctx.translate(dx, dy);
      if (near) drawBackdropNear(ctx, tier); else drawBackdropFar(ctx, tier);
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
  const skirt = (a: Pt, b: Pt, fill: string, strata: string) => {
    poly(ctx, [a, b, [b[0], b[1] + depth], [a[0], a[1] + depth]], fill, false);
    if (tier < 2) {
      for (const t of [0.4, 0.72]) {
        line(ctx, [a[0], a[1] + depth * t], [b[0], b[1] + depth * t], strata, 1.6);
      }
      const rand = rng(Math.round(a[0] + b[0]));
      for (let i = 0; i < 30; i++) {
        const p = lerpPt(a, b, rand());
        const jy = 5 + rand() * (depth - 12);
        line(ctx, [p[0], p[1] + jy], [p[0] + 2, p[1] + jy + 6 + rand() * 6], strata, 1.6);
        ell(ctx, p[0] + 5, p[1] + 6 + rand() * (depth - 10), 2.6 + rand() * 4, 1.8 + rand() * 2, strata);
      }
    }
    line(ctx, a, b, "#3d9e4d", 5); // grass lip
    line(ctx, [a[0], a[1] + depth], [b[0], b[1] + depth], "rgba(36,48,77,.55)", 2);
  };
  skirt(w, s, tier >= 2 ? "#8a6a45" : "#9a774e", "rgba(90,64,38,.38)");
  skirt(s, e, tier >= 2 ? "#75572f" : "#85643e", "rgba(70,48,28,.38)");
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
    const gx = TILE_AX - 15 + rand() * 30;
    const gy = TILE_AY - 5 + rand() * 11;
    ctx.strokeStyle = i % 2 ? "rgba(46,139,74,.72)" : "rgba(61,158,77,.72)";
    ctx.lineWidth = 1.5;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(gx - 3, gy + 2); ctx.quadraticCurveTo(gx - 3.6, gy - 2, gx - 4.6, gy - 3.8);
    ctx.moveTo(gx, gy + 2.5); ctx.quadraticCurveTo(gx, gy - 2.4, gx + 0.4, gy - 5);
    ctx.moveTo(gx + 3, gy + 2); ctx.quadraticCurveTo(gx + 3.6, gy - 2, gx + 4.6, gy - 3.8);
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

type TileKind = "grass" | "cobble" | "plaza" | "water" | "flowers" | "paving" | "sand" | "dock";

function tileSprite(kind: TileKind, variant: number): Sprite | null {
  const draw = (ctx: CanvasRenderingContext2D) => {
    switch (kind) {
      case "cobble": drawCobbleTile(ctx, variant, false); break;
      case "plaza": drawCobbleTile(ctx, variant, true); break;
      case "water": drawWaterTile(ctx, variant); break;
      case "flowers": drawFlowerTile(ctx, variant); break;
      case "paving": drawPavingTile(ctx, variant); break;
      case "sand": drawSandTile(ctx, variant); break;
      case "dock": drawDockTile(ctx, variant); break;
      default: drawGrassTile(ctx, variant);
    }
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
  drawBackdrop(ctx, camX, camY, tier);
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
      if (lite) {
        let fill: string;
        if (isWater) fill = (x + y) % 2 ? "#2e9fd8" : "#35aede";
        else if (buildingTiles.has(k)) fill = (x + y) % 2 ? "#d8c9a3" : "#cdbb92";
        else if (isPath) fill = (x + y) % 2 ? "#e3c98f" : "#dcbf82";
        else if (T.flowers.has(k)) fill = (x + y) % 2 ? "#6fca7f" : "#63c274";
        else if (T.sand.has(k)) fill = "#f2dfae";
        else if (T.dock.has(k)) fill = "#a9743f";
        else fill = (x + y) % 2 ? "#63c274" : "#58b368";
        diamond(ctx, x, y, camX, camY);
        ctx.fillStyle = fill;
        ctx.fill();
        ctx.strokeStyle = "rgba(27,35,64,.14)";
        ctx.lineWidth = 1;
        ctx.stroke();
        if (isWater) {
          ctx.strokeStyle = "rgba(255,255,255,.7)";
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(sx - 9, sy - 2); ctx.lineTo(sx + 1, sy - 2);
          ctx.moveTo(sx + 2, sy + 4); ctx.lineTo(sx + 11, sy + 4);
          ctx.stroke();
        }
        continue;
      }
      // Full / mid: cached tile variant.
      let kind: TileKind = "grass";
      if (isWater) kind = "water";
      else if (buildingTiles.has(k)) kind = "paving";
      else if (isPath) {
        const neighbors = (T.path.has(key(x + 1, y)) ? 1 : 0)
          + (T.path.has(key(x - 1, y)) ? 1 : 0)
          + (T.path.has(key(x, y + 1)) ? 1 : 0)
          + (T.path.has(key(x, y - 1)) ? 1 : 0);
        kind = neighbors >= 3 ? "plaza" : "cobble";
      } else if (T.flowers.has(k)) kind = "flowers";
      else if (T.sand.has(k)) kind = "sand";
      else if (T.dock.has(k)) kind = "dock";
      const sprite = tileSprite(kind, variant);
      if (sprite) {
        ctx.drawImage(sprite.canvas, sx - TILE_AX, sy - TILE_AY, TILE_SPR_W, TILE_SPR_H);
      } else {
        diamond(ctx, x, y, camX, camY);
        ctx.fillStyle = kind === "water" ? "#27a8d8"
          : kind === "cobble" || kind === "plaza" ? "#e0c48c"
          : kind === "flowers" ? "#4da35c" : "#5cb964";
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
          if (isPath && !T.path.has(nk) && !buildingTiles.has(nk)) {
            // Edge stones lining the cobbles.
            for (let i = 0; i < 4; i++) {
              const p = lerpPt(a, b, 0.14 + i * 0.24);
              const inset: Pt = [p[0] + (sx - p[0]) * 0.16, p[1] + (sy - p[1]) * 0.16];
              ell(ctx, inset[0], inset[1], 3.1, 1.9, i % 2 ? "#b8a888" : "#c9b995");
              ell(ctx, inset[0] - 0.7, inset[1] - 0.7, 1.6, 0.9, "rgba(255,248,220,.8)");
            }
          } else if (isWater && !T.water.has(nk)) {
            // Sandy bank rim + foam line.
            line(ctx, a, b, "rgba(242,223,174,.95)", 3.6);
            const fa = lerpPt(a, [sx, sy], 0.14), fb = lerpPt(b, [sx, sy], 0.14);
            line(ctx, fa, fb, "rgba(255,255,255,.85)", 1.8);
          }
        }
      }
      // Pond life: lily pads + blooms on still water.
      if (isWater && tier === 0 && h > 0.52) {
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
      if (isWater && animated) {
        const phase = now / 700 + x * 1.7 + y * 2.3;
        const off = Math.sin(phase) * 4;
        const alpha = 0.35 + 0.4 * (0.5 + 0.5 * Math.sin(phase * 1.6));
        ctx.strokeStyle = `rgba(255,255,255,${alpha.toFixed(3)})`;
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
      // Grass extras: mushrooms / pebbles near the wild edges.
      if (tier === 0 && kind === "grass" && h > 0.86) {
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
  // Building contact shadows + door mats (door tile stays readable).
  if (!lite) {
    for (const b of scene.buildings) {
      const corners: Pt[] = [
        [b.x, b.y], [b.x + b.w, b.y], [b.x + b.w, b.y + b.h], [b.x, b.y + b.h],
      ].map(([tx, ty]) => {
        const p = isoProject(tx as number, ty as number);
        return [p.x - camX + 9, p.y - camY + 7] as Pt;
      });
      poly(ctx, corners, "rgba(24,64,40,.20)", false);
      const mat = isoProject(b.doorX + 0.5, b.y + b.h + 0.42);
      const mx = mat.x - camX, my = mat.y - camY;
      if (mx > -30 && mx < ISO_VIEW_W + 30 && my > -20 && my < ISO_VIEW_H + 20) {
        poly(ctx, [[mx, my - 6], [mx + 13, my], [mx, my + 6], [mx - 13, my]],
          shade(b.accent, 0.92), false);
        poly(ctx, [[mx, my - 3.6], [mx + 8, my], [mx, my + 3.6], [mx - 8, my]],
          "rgba(255,253,244,.55)", false);
      }
    }
  }
  // Pond dock: short plank jetty over the south-bank water tile
  // (visual only — the water stays unwalkable), with mooring posts
  // drawn in the foreground layer.
  if (!lite && T.water.has(key(11, 18)) && T.path.has(key(11, 19))) {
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
    if (!lite) {
      const beyond = isoProject(ex.x + 1.5, ex.y + 0.5);
      const bx = beyond.x - camX, by = beyond.y - camY;
      poly(ctx, [
        [bx - 22, by], [bx, by + 11], [bx, by + 23], [bx - 22, by + 12],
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
      ctx.moveTo(sx + off, sy - 7);
      ctx.lineTo(sx + off + 8, sy);
      ctx.lineTo(sx + off, sy + 7);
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
// left of each door never clips. Props hug the wall ends, never
// the door column, so doors and signs stay readable.
interface BuildingStyle {
  emblem: string;
  bannerCols: number[]; // SW columns carrying a hanging banner
  awning: "sw" | "se" | null;
  chimney: boolean;
  smoke: boolean;
  dormer: boolean;
  flag: boolean;
  cupola: boolean;
  ivy: boolean;
  shutters: boolean;
  festoon: boolean;
  hangingSign: boolean;
  wreath: boolean;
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

function buildingStyle(dest: string): BuildingStyle {
  const base: BuildingStyle = {
    emblem: "star", bannerCols: [], awning: null, chimney: false,
    smoke: false, dormer: false, flag: false, cupola: false,
    ivy: false, shutters: false, festoon: false, hangingSign: false,
    wreath: false,
    wall: "#fbeed2", roof: "#c93b32", accent: "#2e9e8b",
    timber: "#6f4525", material: "plaster",
  };
  switch (dest) {
    case "lab":
      return { ...base, emblem: "flask", chimney: true, dormer: true,
        wall: "#fff1cf", roof: "#c93b32", accent: "#2e9e8b", material: "siding" };
    case "club":
      return {
        ...base, emblem: "leaf", bannerCols: [0, 6], flag: true,
        ivy: true, shutters: true, festoon: true, chimney: true,
        wall: "#f3e5bd", roof: "#2f7a52", accent: "#ffd60a",
        timber: "#5d4020", material: "stone",
      };
    case "center":
      return { ...base, emblem: "card", bannerCols: [0], awning: "se", cupola: true,
        wall: "#fdf0d0", roof: "#2f62c4", accent: "#d93a3a" };
    case "house":
      return {
        ...base, emblem: "heart", chimney: true, smoke: true,
        dormer: true, shutters: true, wreath: true,
        wall: "#f7dcb0", roof: "#9a5a2e", accent: "#d93a3a", material: "siding",
      };
    case "shop":
      return {
        ...base, emblem: "card", bannerCols: [0], awning: "sw",
        hangingSign: true, festoon: true,
        wall: "#fbe3bb", roof: "#c93b32", accent: "#d93a3a",
      };
    default:
      return { ...base, bannerCols: [0], chimney: true };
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
  // Card-pack display stand: A-frame shelves of colorful packs.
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
  const style = buildingStyle(b.dest);
  const { wallH, total: H, doorTop } = isoBuildingProportions(b);
  const P = (tx: number, ty: number, up = 0): Pt => {
    const p = isoProject(tx, ty);
    return [p.x - camX, p.y - camY - up];
  };
  // Face-local points: SW face u = tile x along south edge;
  // SE face v = tile y along east edge. `up` is height in px.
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

  // Walls: southwest face (W-S, sunlit) + southeast face (S-E).
  poly(ctx, [w, s, sT, wT], shade(style.wall, 1.0));
  poly(ctx, [s, e, eT, sT], shade(style.wall, 0.82));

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
      const timber = face === "sw" ? style.timber : shade(style.timber, 0.8);
      // Eave beam + mid rail + sill rail: the horizontal bands
      // that make the taller wall read as two storybook storeys.
      faceQuad(face, u0, u1, wallH - 4.6, wallH, timber);
      const midRail = Math.round(wallH * 0.58);
      faceQuad(face, u0, u1, midRail, midRail + 3.4, timber);
      faceQuad(face, u0, u1, 10, 13.2, timber);
      for (let u = u0; u <= u1; u += 1) {
        const corner = u === u0 || u === u1;
        faceQuad(face, u - (corner ? 0.085 : 0.05), u + (corner ? 0.085 : 0.05),
          10, wallH, timber);
      }
      for (let u = u0; u < u1; u += 1) {
        const flip = Math.round(u - u0) % 2 === 0;
        // Diagonal braces in the upper panel only (lower panel
        // carries windows/door), slimmer so plaster shows through.
        faceLine(face, u + 0.12, flip ? midRail + 4.4 : wallH - 5.6,
          u + 0.88, flip ? wallH - 5.6 : midRail + 4.4, timber, 2.2);
      }
    }
    // S-corner post cap.
    circ(ctx, sT[0], sT[1] - 1, 3.2, TIMBER_D, true);
  }

  // Windows. Glass tint + dressing varies by destination.
  const glass = b.dest === "center" ? "#a8dcf5"
    : b.dest === "club" ? "#d8f2c0"
    : b.dest === "shop" ? "#ffe9a8" : "#fff3a6";
  const winBase = 15;
  const winSpring = Math.min(wallH - 24, 42); // tall, not greenhouse; arch below sign band
  const drawWindow = (face: "sw" | "se", uC: number, display = false) => {
    const ru = display ? 0.36 : 0.27;
    const upB = display ? 12 : winBase;
    const upS = display ? winSpring + 1 : winSpring;
    if (lite) {
      faceQuad(face, uC - ru, uC + ru, upB, upS + 3, glass, true);
      return;
    }
    if (style.shutters) {
      const shut = shade(style.accent, face === "sw" ? 0.95 : 0.75);
      faceQuad(face, uC - ru - 0.17, uC - ru - 0.03, upB, upS + 2, shut, true);
      faceQuad(face, uC + ru + 0.03, uC + ru + 0.17, upB, upS + 2, shut, true);
      for (const su of [uC - ru - 0.1, uC + ru + 0.1]) {
        faceLine(face, su, upB + 2.5, su, upS, "rgba(36,48,77,.4)", 1.3);
      }
    }
    poly(ctx, archPts(face, uC, upB - 1.6, upS, ru + 0.07, 6.4), TIMBER_D);
    poly(ctx, archPts(face, uC, upB, upS, ru, 5.6), glass, false);
    // Interior dressing: card silhouettes / curtains / flask.
    const c = facePt(face, uC, (upB + upS) / 2 + 1);
    if (display || b.dest === "center" || b.dest === "shop") {
      const cols = ["#d93a3a", "#4361ee", "#ffd60a"];
      for (let i = -1; i <= 1; i++) {
        const p = facePt(face, uC + i * 0.17, upB + 6.4);
        ctx.save();
        ctx.translate(p[0], p[1]);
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
    } else if (b.dest === "lab" && face === "sw") {
      emblem(ctx, "flask", c[0], c[1], 6.5, style.accent);
    } else if (b.dest === "club") {
      emblem(ctx, "leaf", c[0], c[1], 5.6, "#2d6a4f");
    } else {
      // Curtain swags.
      const l = facePt(face, uC - ru, upS + 3.4);
      const r = facePt(face, uC + ru, upS + 3.4);
      poly(ctx, [l, c, [l[0], l[1] + 8]], shade(style.accent, 0.95), false);
      poly(ctx, [r, c, [r[0], r[1] + 8]], shade(style.accent, 0.95), false);
    }
    // Mullions + glass highlight + sill.
    faceLine(face, uC, upB, uC, upS + 4.6, TIMBER_D, 1.8);
    faceLine(face, uC - ru, (upB + upS) / 2 + 2, uC + ru, (upB + upS) / 2 + 2, TIMBER_D, 1.6);
    const hl0 = facePt(face, uC - ru * 0.55, upS + 3);
    const hl1 = facePt(face, uC + ru * 0.1, upB + 3);
    line(ctx, hl0, hl1, "rgba(255,255,255,.55)", 2.6);
    faceQuad(face, uC - ru - 0.09, uC + ru + 0.09, upB - 3.4, upB - 1.4, TIMBER);
    // Flower box under SW windows (and club/center SE too).
    if (face === "sw" || b.dest === "club" || b.dest === "center") {
      faceQuad(face, uC - ru - 0.05, uC + ru + 0.05, upB - 8.6, upB - 3.6, "#8a5a33", true);
      const rand = rng(Math.round(uC * 13) + (face === "se" ? 3 : 0));
      const bloomCols = [style.accent, "#f28ba0", "#ffd60a", "#ffffff"];
      for (let i = 0; i < 6; i++) {
        const p = facePt(face, uC - ru + rand() * ru * 2, upB - 4.6 + rand() * 2);
        circ(ctx, p[0], p[1] - 2.2, 3.1, i % 2 ? "#359e55" : "#47ad58");
        circ(ctx, p[0] + 1.4, p[1] - 4, 1.9,
          bloomCols[Math.floor(rand() * bloomCols.length)] as string);
      }
    }
  };
  const bannerColSet = new Set(style.bannerCols);
  for (let i = 0; i < b.w; i++) {
    if (b.x + i === b.doorX || bannerColSet.has(i)) continue;
    drawWindow("sw", b.x + i + 0.5, b.dest === "shop" && i === 3);
  }
  for (let i = 0; i < b.h; i++) drawWindow("se", b.y + i + 0.5);

  // Door: arched, framed, paneled, with step + lanterns.
  const doorC = b.doorX + 0.5;
  if (lite) {
    faceQuad("sw", doorC - 0.32, doorC + 0.32, 0, doorTop, "#5a3a22", true);
    faceQuad("sw", doorC - 0.18, doorC + 0.18, doorTop - 9, doorTop - 2, "#fff3a6");
  } else {
    // Stone step + accent mat at the threshold.
    const stepC = P(doorC, b.y + b.h + 0.34, 0);
    poly(ctx, [
      [stepC[0], stepC[1] - 7], [stepC[0] + 17, stepC[1] + 1.5],
      [stepC[0], stepC[1] + 9], [stepC[0] - 17, stepC[1] + 1.5],
    ], "#b8ab90");
    poly(ctx, [
      [stepC[0], stepC[1] - 3.6], [stepC[0] + 10, stepC[1] + 1.4],
      [stepC[0], stepC[1] + 6], [stepC[0] - 10, stepC[1] + 1.4],
    ], shade(style.accent, 0.9), false);
    // Frame + door leaf + panels + round window + knob.
    poly(ctx, archPts("sw", doorC, 0, doorTop - 6, 0.4, 7.5), "#e8dcc0");
    poly(ctx, archPts("sw", doorC, 0, doorTop - 6, 0.33, 6.6),
      b.dest === "lab" ? shade(style.accent, 0.85) : "#6b4423", false);
    for (const pu of [doorC - 0.16, doorC + 0.16]) {
      faceQuad("sw", pu - 0.11, pu + 0.11, 3.5, doorTop * 0.42, "rgba(36,20,8,.35)");
      faceQuad("sw", pu - 0.11, pu + 0.11, doorTop * 0.52, doorTop - 12, "rgba(36,20,8,.35)");
    }
    faceLine("sw", doorC, 1, doorC, doorTop - 7, "rgba(36,20,8,.6)", 1.8);
    const rw = SW(doorC, doorTop - 5.5);
    circ(ctx, rw[0], rw[1], 4.6, "#fff3a6", true);
    line(ctx, [rw[0] - 4.4, rw[1]], [rw[0] + 4.4, rw[1]], TIMBER_D, 1.4);
    line(ctx, [rw[0], rw[1] - 4.4], [rw[0], rw[1] + 4.4], TIMBER_D, 1.4);
    const knob = SW(doorC + 0.24, doorTop * 0.46);
    circ(ctx, knob[0], knob[1], 2.3, "#ffd60a", true);
    if (style.wreath) {
      const wc = SW(doorC, doorTop - 14);
      ctx.beginPath();
      ctx.arc(wc[0], wc[1], 6.4, 0, Math.PI * 2);
      ctx.strokeStyle = "#2e8b4a";
      ctx.lineWidth = 4.4;
      ctx.stroke();
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        circ(ctx, wc[0] + Math.cos(a) * 6.4, wc[1] + Math.sin(a) * 6.4, 1.8, "#d93a3a");
      }
    }
    // Lanterns flanking the door, warm glow baked in.
    for (const lu of [doorC - 0.74, doorC + 0.74]) {
      const lp = SW(lu, doorTop - 3);
      glow(ctx, lp[0], lp[1] + 3, 15, 0.9);
      line(ctx, SW(lu, doorTop + 2.5), [lp[0] - 3, lp[1] - 4], TIMBER_D, 2.2);
      poly(ctx, [
        [lp[0] - 4.6, lp[1] - 3], [lp[0] + 4.6, lp[1] - 3],
        [lp[0] + 3.6, lp[1] + 7], [lp[0] - 3.6, lp[1] + 7],
      ], "#ffd98a");
      poly(ctx, [[lp[0] - 6, lp[1] - 3], [lp[0] + 6, lp[1] - 3], [lp[0], lp[1] - 8.5]], TIMBER_D);
      circ(ctx, lp[0], lp[1] + 2, 2.4, "#fff3c4");
    }
  }

  if (!lite) {
    // Hanging banners with the house emblem.
    for (const col of style.bannerCols) {
      if (col >= b.w) continue;
      const uC = b.x + col + 0.5;
      const top = wallH - 19;
      const bot = Math.max(14, wallH - 42);
      const rod0 = SW(uC - 0.42, top + 2.4), rod1 = SW(uC + 0.42, top + 2.4);
      line(ctx, rod0, rod1, TIMBER_D, 3);
      circ(ctx, rod0[0], rod0[1], 2.6, "#ffd60a", true);
      circ(ctx, rod1[0], rod1[1], 2.6, "#ffd60a", true);
      const bannerFill = b.dest === "club" ? "#2d6a4f" : shade(style.roof, 0.92);
      poly(ctx, [
        SW(uC - 0.31, top), SW(uC + 0.31, top),
        SW(uC + 0.31, bot + 5), SW(uC, bot), SW(uC - 0.31, bot + 5),
      ], bannerFill);
      poly(ctx, [
        SW(uC - 0.31, top), SW(uC + 0.31, top), SW(uC + 0.31, top - 3.4), SW(uC - 0.31, top - 3.4),
      ], shade(style.accent, 0.95), false);
      const ec = SW(uC, (top + bot) / 2 + 2.5);
      circ(ctx, ec[0], ec[1], 8.6, "#fdf6df", true);
      emblem(ctx, style.emblem, ec[0], ec[1], 6.2,
        b.dest === "club" ? "#2d6a4f" : shade(style.roof, 0.9));
    }
    // Festoon string lights along the SW eave.
    if (style.festoon) {
      for (let i = 0; i < b.w; i++) {
        const a = SW(b.x + i + 0.06, wallH - 18.5);
        const c = SW(b.x + i + 0.94, wallH - 18.5);
        ctx.strokeStyle = "rgba(60,40,20,.75)";
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.moveTo(a[0], a[1]);
        ctx.quadraticCurveTo((a[0] + c[0]) / 2, (a[1] + c[1]) / 2 + 6.5, c[0], c[1]);
        ctx.stroke();
        for (let j = 1; j <= 3; j++) {
          const t = j / 4;
          const bx = a[0] + (c[0] - a[0]) * t;
          const by = a[1] + (c[1] - a[1]) * t + Math.sin(t * Math.PI) * 5.4;
          glow(ctx, bx, by + 2.4, 5.5, 0.75);
          circ(ctx, bx, by + 2.4, 1.9, j % 2 ? "#ffd98a" : "#fff3c4");
        }
      }
    }
    // Ivy climbing the S corner (Verdant Club).
    if (style.ivy) {
      const rand = rng(777);
      for (let i = 0; i < 26; i++) {
        const up = 4 + rand() * (wallH - 6);
        const side = rand() > 0.5;
        const p = side
          ? SW(b.x + b.w - rand() * 0.55, up)
          : SE(b.y + b.h - rand() * 0.55, up);
        circ(ctx, p[0], p[1], 3.4 + rand() * 3.6, i % 3 ? "#359e55" : "#47ad58");
        if (rand() > 0.72) circ(ctx, p[0] + 2, p[1] - 2, 1.7, "#f7a8c4");
      }
    }
    // Striped awning (shop front / center side).
    if (style.awning) {
      const face = style.awning;
      const u0 = face === "sw" ? doorC - 1.45 : b.y + 0.9;
      const u1 = face === "sw" ? doorC + 1.55 : b.y + b.h - 0.9;
      const upTop = wallH - 16.5; // just under sign band, over the door arch
      const out: Pt = face === "sw" ? [-10.5, 7] : [10.5, 7];
      const stripes = Math.max(4, Math.round((u1 - u0) / 0.42));
      for (let i = 0; i < stripes; i++) {
        const ua = u0 + ((u1 - u0) * i) / stripes;
        const ub = u0 + ((u1 - u0) * (i + 1)) / stripes;
        const ta = facePt(face, ua, upTop), tb = facePt(face, ub, upTop);
        const oa: Pt = [facePt(face, ua, upTop - 7.5)[0] + out[0], facePt(face, ua, upTop - 7.5)[1] + out[1]];
        const ob: Pt = [facePt(face, ub, upTop - 7.5)[0] + out[0], facePt(face, ub, upTop - 7.5)[1] + out[1]];
        poly(ctx, [ta, tb, ob, oa],
          i % 2 ? "#fdf6df" : shade(style.accent, face === "sw" ? 1 : 0.88), false);
        // Scalloped valance.
        const mid: Pt = [(oa[0] + ob[0]) / 2, (oa[1] + ob[1]) / 2];
        ctx.beginPath();
        ctx.ellipse(mid[0], mid[1] + 1.6, Math.hypot(ob[0] - oa[0], ob[1] - oa[1]) / 2, 3.4, 0, 0, Math.PI);
        ctx.fillStyle = i % 2 ? "#fdf6df" : shade(style.accent, 0.92);
        ctx.fill();
        ctx.strokeStyle = "rgba(36,48,77,.45)";
        ctx.lineWidth = 1.1;
        ctx.stroke();
      }
      for (const uu of [u0 + 0.08, u1 - 0.08]) {
        const wall = facePt(face, uu, upTop - 13);
        const tip: Pt = [facePt(face, uu, upTop - 7.5)[0] + out[0], facePt(face, uu, upTop - 7.5)[1] + out[1]];
        line(ctx, wall, tip, TIMBER_D, 2.2);
      }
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
      circ(ctx, wc[0], wc[1], 6.4, "#fdf6df", true);
      circ(ctx, wc[0], wc[1], 5.2, shade(style.roof, 0.95));
      emblem(ctx, style.emblem, wc[0], wc[1], 4.2, "#fdf6df");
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
    // Chimney with stone cap (+ lazy smoke puffs for the house).
    if (style.chimney) {
      const cp = P(b.x + 1.15, ridgeY, H - 2);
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
    // Dormer on the south slope, offset from the door column.
    if (style.dormer) {
      const uC = b.x + 1.5;
      const base = lerpPt(SW(uC, wallH), P(uC, ridgeY, H), 0.34);
      const dw = 9, dh = 13;
      poly(ctx, [
        [base[0] - dw, base[1] + 4], [base[0] + dw, base[1] + 4],
        [base[0] + dw, base[1] - dh], [base[0] - dw, base[1] - dh],
      ], shade(style.wall, 1.02));
      poly(ctx, [
        [base[0] + dw, base[1] + 4], [base[0] + dw + 6, base[1]],
        [base[0] + dw + 6, base[1] - dh - 2], [base[0] + dw, base[1] - dh],
      ], shade(style.wall, 0.8));
      poly(ctx, [
        [base[0] - dw - 3, base[1] - dh], [base[0] + dw + 3, base[1] - dh],
        [base[0], base[1] - dh - 11],
      ], shade(style.roof, 1.05));
      poly(ctx, [
        [base[0] + dw + 3, base[1] - dh], [base[0] + dw + 8, base[1] - dh - 3],
        [base[0] + 3, base[1] - dh - 12], [base[0], base[1] - dh - 11],
      ], shade(style.roof, 0.82));
      ctx.beginPath();
      ctx.moveTo(base[0] - 5.5, base[1] + 1);
      ctx.lineTo(base[0] - 5.5, base[1] - dh + 6);
      ctx.quadraticCurveTo(base[0], base[1] - dh - 1, base[0] + 5.5, base[1] - dh + 6);
      ctx.lineTo(base[0] + 5.5, base[1] + 1);
      ctx.closePath();
      ctx.fillStyle = glass;
      ctx.fill();
      ctx.strokeStyle = TIMBER_D;
      ctx.lineWidth = 1.8;
      ctx.stroke();
      line(ctx, [base[0], base[1] + 1], [base[0], base[1] - dh + 3], TIMBER_D, 1.5);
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
      flagAt(P(b.x + b.w - 1.3, ridgeY, H), 30, "#2d6a4f");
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
      circ(ctx, cw[0], cw[1], 4.2, glass, true);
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
    // Base props inside the bitmap, hugging the wall ends.
    const swBase = (u: number): Pt => P(u, b.y + b.h + 0.44, 0);
    const seBase = (v: number): Pt => P(b.x + b.w + 0.44, v, 0);
    const west = swBase(b.x + 0.55);
    const east = swBase(b.x + b.w - 0.55);
    const seNear = seBase(b.y + b.h - 0.55);
    const seFar = seBase(b.y + 0.6);
    switch (b.dest) {
      case "lab": {
        drawCrate(ctx, west[0], west[1], 1);
        drawCrate(ctx, west[0] + 3, west[1] - 13, 0.78, "#b8d8c8");
        drawBarrel(ctx, east[0], east[1], 1);
        drawPotPlant(ctx, east[0] - 17, east[1] + 3, 0.95, style.accent);
        const bp = seNear;
        drawBenchProp(ctx, bp[0], bp[1], -1);
        drawPotPlant(ctx, seFar[0], seFar[1], 0.9, "#f7a8c4");
        break;
      }
      case "club": {
        drawHedgeBlob(ctx, west[0], west[1], 1.05, "#f7a8c4");
        drawHedgeBlob(ctx, east[0], east[1], 1.05, "#ffd60a");
        const bp = swBase(b.x + 1.7);
        drawBenchProp(ctx, bp[0], bp[1], 1);
        const bp2 = swBase(b.x + b.w - 1.7);
        drawBenchProp(ctx, bp2[0], bp2[1], 1);
        drawPotPlant(ctx, seNear[0], seNear[1], 1.05, "#f28ba0");
        drawHedgeBlob(ctx, seFar[0], seFar[1], 0.95, "#ffffff");
        break;
      }
      case "center": {
        const bp = swBase(b.x + 1.6);
        drawBenchProp(ctx, bp[0], bp[1], 1);
        drawPotPlant(ctx, west[0], west[1], 1, style.accent);
        drawPotPlant(ctx, east[0], east[1], 1, "#f28ba0");
        drawCrate(ctx, seNear[0], seNear[1], 0.95);
        drawBarrel(ctx, seFar[0], seFar[1], 0.95);
        break;
      }
      case "house": {
        const bp = swBase(b.x + 1.55);
        drawBenchProp(ctx, bp[0], bp[1], 1);
        drawPotPlant(ctx, west[0], west[1], 1, "#d93a3a");
        drawHedgeBlob(ctx, east[0], east[1], 0.95, "#f28ba0");
        // Mailbox by the SE corner.
        const mp = seNear;
        line(ctx, [mp[0], mp[1]], [mp[0], mp[1] - 17], TIMBER_D, 3.2);
        ctx.beginPath();
        ctx.roundRect(mp[0] - 8, mp[1] - 27, 16, 11, 5);
        ctx.fillStyle = shade(style.accent, 0.95);
        ctx.fill();
        ctx.strokeStyle = INK;
        ctx.lineWidth = 1.5;
        ctx.stroke();
        line(ctx, [mp[0] + 8, mp[1] - 24], [mp[0] + 8, mp[1] - 33], TIMBER_D, 2);
        poly(ctx, [[mp[0] + 8, mp[1] - 33], [mp[0] + 15, mp[1] - 31], [mp[0] + 8, mp[1] - 28.5]], "#ffd60a");
        drawCrate(ctx, seFar[0], seFar[1], 0.9);
        break;
      }
      case "shop": {
        drawCrate(ctx, west[0], west[1], 1);
        drawCrate(ctx, west[0] + 17, west[1] + 5, 0.82);
        const stand = swBase(doorC + 1.85);
        drawPackStand(ctx, stand[0], stand[1] + 2, style.accent);
        drawBarrel(ctx, seNear[0], seNear[1], 1);
        drawBarrel(ctx, seFar[0], seFar[1], 0.9);
        break;
      }
      default: {
        drawCrate(ctx, west[0], west[1], 0.95);
        drawPotPlant(ctx, east[0], east[1], 0.95, style.accent);
        drawBarrel(ctx, seNear[0], seNear[1], 0.95);
      }
    }
    // Hanging card sign on a post at the shop's east corner.
    if (style.hangingSign) {
      const hp = P(b.x + b.w + 0.32, b.y + b.h + 0.1, 0);
      line(ctx, hp, [hp[0], hp[1] - 46], TIMBER_D, 3.6);
      line(ctx, [hp[0], hp[1] - 44], [hp[0] + 19, hp[1] - 44], TIMBER_D, 3);
      circ(ctx, hp[0], hp[1] - 47.5, 3, "#ffd60a", true);
      line(ctx, [hp[0] + 5, hp[1] - 44], [hp[0] + 5, hp[1] - 38], TIMBER_D, 1.8);
      line(ctx, [hp[0] + 16, hp[1] - 44], [hp[0] + 16, hp[1] - 38], TIMBER_D, 1.8);
      ctx.beginPath();
      ctx.roundRect(hp[0] + 1, hp[1] - 38, 20, 25, 3);
      ctx.fillStyle = "#fdf6df";
      ctx.fill();
      ctx.strokeStyle = TIMBER_D;
      ctx.lineWidth = 2.2;
      ctx.stroke();
      emblem(ctx, "card", hp[0] + 11, hp[1] - 25.5, 8.4, shade(style.roof, 0.95));
    }
  }

  // Sign plaque mounted ON the south wall in the band under the
  // eave (mockup style), narrower than the facade so timber,
  // windows, and roof all stay visible around it.
  const sign = scene.buildingSign(b);
  const signW = Math.min(112, b.w * 23);
  const mid = P(b.x + b.w / 2, b.y + b.h, wallH - 8);
  if (!lite) {
    ctx.beginPath();
    ctx.roundRect(mid[0] - signW / 2 - 3, mid[1] - 9, signW + 6, 18, 4);
    ctx.fillStyle = style.timber;
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.6;
    ctx.stroke();
    circ(ctx, mid[0] - signW / 2 - 3, mid[1] - 9, 2.6, "#ffd60a", true);
    circ(ctx, mid[0] + signW / 2 + 3, mid[1] - 9, 2.6, "#ffd60a", true);
  }
  ctx.drawImage(sign, mid[0] - signW / 2, mid[1] - 7.5, signW, 15);
  if (b.dest === "club" && scene.medal) {
    const m = P(b.x + b.w - 0.4, b.y + b.h, wallH - 24);
    poly(ctx, [[m[0] - 5, m[1] + 5], [m[0] - 1, m[1] + 5], [m[0] - 4, m[1] + 15]], "#2d6a4f");
    poly(ctx, [[m[0] + 1, m[1] + 5], [m[0] + 5, m[1] + 5], [m[0] + 4, m[1] + 15]], "#ffd60a");
    circ(ctx, m[0], m[1], 8, "#ffd60a", true);
    circ(ctx, m[0], m[1], 3.6, "#2e9e5b");
    star(ctx, m[0], m[1], 2.6, "#fff7d6");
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
  const cacheKey = [b.dest, scene.medal ? 1 : 0, b.wall, b.roof, b.accent, b.sign,
    b.x, b.y, b.w, b.h, b.doorX, b.doorY, detail].join("|");
  const hit = buildingBitmapCache.get(cacheKey);
  if (hit !== undefined) return hit;
  let bitmap: BuildingBitmap | null = null;
  try {
    const { wallH, total: H } = isoBuildingProportions(b);
    const style = buildingStyle(b.dest);
    const signW = Math.min(112, b.w * 23);
    const signMidX = isoProject(b.x + b.w / 2, b.y + b.h).x;
    const padX = detail >= 2 ? 4 : 20;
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
    const y1 = Math.ceil(isoProject(b.x + b.w, b.y + b.h).y) + (detail >= 2 ? 4 : 18);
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

function drawIsoBuildingSlice(
  ctx: CanvasRenderingContext2D, scene: IsoScene, b: IsoBuilding,
  slice: IsoBuildingSlice, camX: number, camY: number, tier: number,
) {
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

function treeKind(x: number, y: number): TreeKind {
  const h = hash(x * 3 + 11, y * 7 + 5);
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
      ? [[base - 14, 24, 30, "#2e7a4c"], [base - 40, 17, 28, "#35915a"], [base - 64, 10, 24, "#47ad58"]]
      : [[base - 12, 26, 32, "#256b40"], [base - 34, 21, 30, "#2e7a4c"],
        [base - 55, 15.5, 28, "#35915a"], [base - 74, 9.5, 24, "#47ad58"]];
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
  const blobs: [number, number, number, number][] = lite
    ? [[0, -52, 26, 1], [-17, -42, 17, 0], [17, -42, 17, 2], [0, -68, 17, 3]]
    : [
      [-20, -44, 16, 0], [20, -44, 16, 0], [0, -40, 19, 0],
      [-24, -56, 17, 1], [24, -56, 17, 1], [0, -54, 23, 1],
      [-14, -68, 17, 2], [15, -68, 16, 2], [0, -64, 20, 2],
      [-8, -80, 14, 3], [9, -79, 13, 3], [0, -88, 11, 4],
    ];
  for (const [ox, oy, r, ci] of blobs) {
    circ(ctx, cx + ox, base + oy, r, pal[ci] as string);
  }
  if (!lite) {
    // Leaf-cluster speckle + rim light.
    const rand = rng(kind === "blossom" ? 47 : 43);
    for (let i = 0; i < 34; i++) {
      const a = rand() * Math.PI * 2;
      const rr = Math.sqrt(rand()) * 30;
      const lx = cx + Math.cos(a) * rr;
      const ly = base - 62 + Math.sin(a) * rr * 0.78;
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

function drawIsoTree(
  ctx: CanvasRenderingContext2D, x: number, y: number,
  camX: number, camY: number, tier: number,
) {
  const c = isoProject(x + 0.5, y + 0.5);
  const sx = c.x - camX, sy = c.y - camY;
  const kind = treeKind(x, y);
  const lite = tier >= 2;
  const scale = lite ? 0.78 : 0.74 + hash(x * 7, y * 3) * 0.2;
  blit(ctx, `tree:${kind}:${lite ? "lite" : "full"}`, 92, 108, 46, 100,
    sx, sy + 4, scale, (c2) => drawTreeSprite(c2, kind, lite));
}

function drawFenceSprite(ctx: CanvasRenderingContext2D, lite: boolean) {
  // Sprite 60x44, anchor (30, 36) at the tile center. Picket runs
  // along the SW and SE tile edges meeting at the south corner.
  const sw0: Pt = [8, 25], s: Pt = [30, 36], se1: Pt = [52, 25];
  const rail = (a: Pt, b: Pt, up: number, color: string, w: number) =>
    line(ctx, [a[0], a[1] - up], [b[0], b[1] - up], color, w);
  for (const up of [7, 13.5]) {
    rail(sw0, s, up, "#c98d54", 3.2);
    rail(s, se1, up, "#b57e46", 3.2);
  }
  const picket = (p: Pt, color: string) => {
    poly(ctx, [
      [p[0] - 2.4, p[1]], [p[0] + 2.4, p[1]], [p[0] + 2.4, p[1] - 16],
      [p[0], p[1] - 20.5], [p[0] - 2.4, p[1] - 16],
    ], color);
  };
  const n = lite ? 3 : 5;
  for (let i = 0; i <= n; i++) {
    picket(lerpPt(sw0, s, i / n), i % 2 ? "#e8dcc0" : "#fdf6df");
    picket(lerpPt(s, se1, i / n), i % 2 ? "#dccdaa" : "#f2e6c8");
  }
  // Corner posts with ball caps.
  for (const p of [sw0, s, se1]) {
    ctx.fillStyle = "#a9743f";
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.2;
    ctx.fillRect(p[0] - 2.6, p[1] - 21, 5.2, 21);
    ctx.strokeRect(p[0] - 2.6, p[1] - 21, 5.2, 21);
    circ(ctx, p[0], p[1] - 23, 3.1, "#c98d54", true);
  }
  if (!lite) {
    // A few blooms nodding over the rails.
    circ(ctx, 17, 12, 2.4, "#f28ba0");
    circ(ctx, 42, 10, 2.4, "#ffd60a");
    circ(ctx, 30, 15, 2.6, "#ffffff");
  }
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

function drawStatueSprite(ctx: CanvasRenderingContext2D, lite: boolean) {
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
  // The card itself, gold-starred, ribbon tails.
  poly(ctx, [[cx - 6, base - 24], [cx - 1, base - 24], [cx - 5, base - 12]], "#2d6a4f");
  poly(ctx, [[cx + 1, base - 24], [cx + 6, base - 24], [cx + 5, base - 12]], "#d93a3a");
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
  pose?: IsoPose,
) {
  const c = isoProject(px + 0.5, py + 0.5);
  const sx = c.x - camX, sy = c.y - camY;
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
  const tagKey = `${isPlayer ? "p" : "n"}:${name}`;
  let tag = nameTagCache.get(tagKey);
  if (!tag) { tag = scene.nameTag(name, isPlayer); nameTagCache.set(tagKey, tag); }
  const tw = tag.width / scene.spriteScale;
  ctx.drawImage(tag, Math.round(sx - tw / 2), Math.round(sy - 40 * scale), tw, 11);
}

// Street furniture placement (visual only — collision is the
// classic grid and never changes). Lamps/statues sit at path-tile
// corners so they don't imply a blocked tile; the fountain sits
// on a flower-bed tile in the garden; benches hug plaza/garden
// edges. Every spot is validated against the live terrain sets,
// so a different scene simply skips spots that don't fit.
const LAMP_SPOTS: [number, number][] = [
  [9.08, 7.08], [19.08, 7.08], // main street, north edge
  [11.08, 8.92], [21.08, 8.92], // main street, south edge
  [14.08, 11.08], [14.92, 17.08], // central avenue
  [10.08, 13.08], [18.08, 13.08], // south street / garden gate
  [7.92, 15.08], // pond path
];
const STATUE_SPOTS: [number, number][] = [
  [12.1, 6.88], [16.9, 6.88], // plaza south corners, clear of the facade
];
const BENCH_SPOTS: [number, number, number][] = [
  // fx, fy, flip
  [11.3, 6.55, 1], // west edge of the club plaza
  [21.55, 17.45, -1], // garden flower-bed edge
  [15.8, 14.25, -1], // pond east bank, by the garden fence
];
const FOUNTAIN_SPOT: [number, number] = [19.5, 16.5];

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
  const inBuilding = (x: number, y: number) =>
    scene.buildings.some((b) => x >= b.x && x < b.x + b.w && y >= b.y && y < b.y + b.h);
  const blockedTile = (x: number, y: number) => {
    const k = key(x, y);
    return T.trees.has(k) || T.fences.has(k) || T.water.has(k)
      || Boolean(scene.signs[k]) || inBuilding(x, y);
  };

  for (const b of scene.buildings) {
    if (!onScreen(b.x + b.w / 2, b.y + b.h / 2, 200)) continue;
    for (const slice of isoBuildingSlices(b)) {
      objects.push({
        depth: slice.depth,
        draw: (c2) => drawIsoBuildingSlice(c2, scene, b, slice, camX, camY, tier),
      });
    }
    // Animated lantern flicker over the baked-in glow.
    if (animated && !lite) {
      const { doorTop } = isoBuildingProportions(b);
      const depth = b.doorX + 0.5 + b.y + b.h + 0.02;
      for (const lu of [b.doorX - 0.24, b.doorX + 1.24]) {
        const p = isoProject(lu, b.y + b.h);
        const sx = p.x - camX, sy = p.y - camY - (doorTop - 3);
        objects.push({
          depth,
          draw: (c2) => {
            const flicker = 0.55 + 0.3 * Math.sin(now / 310 + lu * 2.7)
              + 0.15 * Math.sin(now / 127 + lu * 5.1);
            glow(c2, sx, sy + 3, 16, Math.max(0.25, flicker));
          },
        });
      }
    }
  }
  for (const k of T.trees) {
    const [x, y] = k.split(",").map(Number) as [number, number];
    if (!onScreen(x + 0.5, y + 0.5, 62)) continue;
    objects.push({
      depth: isoPropDepth(x, y),
      draw: (c2) => drawIsoTree(c2, x, y, camX, camY, tier),
    });
  }
  for (const k of T.fences) {
    const [x, y] = k.split(",").map(Number) as [number, number];
    if (!onScreen(x + 0.5, y + 0.5, 50)) continue;
    const [sx, sy] = screenPt(x + 0.5, y + 0.5);
    objects.push({
      depth: isoPropDepth(x, y),
      draw: (c2) => blit(c2, `fence:${lite ? "lite" : "full"}`, 60, 44, 30, 36,
        sx, sy + 4, 1, (c3) => drawFenceSprite(c3, lite)),
    });
    // Hedge blobs tucked against some fence runs.
    if (!lite && hash(x * 5, y * 3) > (tier === 0 ? 0.55 : 0.78)) {
      const [bx, by] = screenPt(x + 0.82, y + 0.82);
      const variant = Math.floor(hash(x, y * 9) * 4);
      objects.push({
        depth: x + 0.82 + y + 0.82 + 0.25,
        draw: (c2) => blit(c2, `bush:${variant}`, 52, 44, 26, 38,
          bx, by, 0.72, (c3) => drawBushSprite(c3, variant)),
      });
    }
  }
  for (const k of Object.keys(scene.signs)) {
    const [x, y] = k.split(",").map(Number) as [number, number];
    if (!onScreen(x + 0.5, y + 0.5, 50)) continue;
    const [sx, sy] = screenPt(x + 0.5, y + 0.5);
    objects.push({
      depth: isoPropDepth(x, y),
      draw: (c2) => blit(c2, "sign", 44, 52, 22, 46, sx, sy + 3, 1, drawSignSprite),
    });
  }
  // Lamp posts at path corners.
  for (const [fx, fy] of LAMP_SPOTS) {
    const tx = Math.floor(fx), ty = Math.floor(fy);
    if (!T.path.has(key(tx, ty)) || blockedTile(tx, ty)) continue;
    if (!onScreen(fx, fy, 60)) continue;
    const [sx, sy] = screenPt(fx, fy);
    const depth = fx + fy + 0.25;
    objects.push({
      depth,
      draw: (c2) => blit(c2, `lamp:${lite ? "lite" : "full"}`, 44, 72, 22, 66,
        sx, sy, 0.92, (c3) => drawLampSprite(c3, lite)),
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
  // Card statues flanking the club plaza.
  for (const [fx, fy] of STATUE_SPOTS) {
    const tx = Math.floor(fx), ty = Math.floor(fy);
    if (!T.path.has(key(tx, ty)) || blockedTile(tx, ty)) continue;
    if (!onScreen(fx, fy, 60)) continue;
    const [sx, sy] = screenPt(fx, fy);
    objects.push({
      depth: fx + fy + 0.25,
      draw: (c2) => blit(c2, `statue:${lite ? "lite" : "full"}`, 48, 76, 24, 70,
        sx, sy, 0.8, (c3) => drawStatueSprite(c3, lite)),
    });
  }
  // Garden fountain on its flower-bed tile.
  {
    const [fx, fy] = FOUNTAIN_SPOT;
    const tx = Math.floor(fx), ty = Math.floor(fy);
    if (T.flowers.has(key(tx, ty)) && onScreen(fx, fy, 76)) {
      const [sx, sy] = screenPt(fx, fy);
      const depth = fx + fy + 0.25;
      objects.push({
        depth,
        draw: (c2) => blit(c2, `fountain:${lite ? "lite" : "full"}`, 84, 84, 42, 74,
          sx, sy + 4, 1, (c3) => drawFountainSprite(c3, lite)),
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
  // Outdoor benches at plaza/garden/pond edges.
  if (!lite) {
    for (const [fx, fy, flip] of BENCH_SPOTS) {
      const tx = Math.floor(fx), ty = Math.floor(fy);
      if (blockedTile(tx, ty) || T.path.has(key(tx, ty))) continue;
      if (!onScreen(fx, fy, 56)) continue;
      const [sx, sy] = screenPt(fx, fy);
      objects.push({
        depth: fx + fy + 0.25,
        draw: (c2) => blit(c2, `bench:${flip}`, 64, 48, 32, 40, sx, sy, 1,
          (c3) => drawBenchProp(c3, 32, 40, flip)),
      });
    }
  }
  if (!lite) {
    // Bushes/hedges puffing out of flower beds at their edges.
    for (const k of T.flowers) {
      const [x, y] = k.split(",").map(Number) as [number, number];
      if (x === Math.floor(FOUNTAIN_SPOT[0]) && y === Math.floor(FOUNTAIN_SPOT[1])) continue;
      const h = hash(x * 9, y * 4);
      if (h < (tier === 0 ? 0.42 : 0.68)) continue;
      if (!onScreen(x + 0.5, y + 0.5, 48)) continue;
      const fx = x + 0.5 + (hash(x, y * 6) - 0.5) * 0.44;
      const fy = y + 0.5 + (hash(x * 6, y) - 0.5) * 0.44;
      const [sx, sy] = screenPt(fx, fy);
      const variant = Math.floor(h * 16) % 4;
      const scale = 0.78 + h * 0.4;
      objects.push({
        depth: fx + fy + 0.25,
        draw: (c2) => blit(c2, `bush:${variant}`, 52, 44, 26, 38,
          sx, sy, scale, (c3) => drawBushSprite(c3, variant)),
      });
    }
    // Reeds/cattails + bank rocks around the pond.
    for (const k of T.water) {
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
    if (T.water.has(key(11, 18)) && T.path.has(key(11, 19)) && onScreen(11.5, 18.3, 52)) {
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
  for (const npc of scene.npcs) {
    if (!onScreen(npc.px + 0.5, npc.py + 0.5, 50)) continue;
    objects.push({
      depth: isoEntityDepth(npc.px, npc.py),
      draw: (c2) => drawIsoCharacter(
        c2, scene, npc.id, npc.name, npc.appearance, npc.px, npc.py,
        npc.facing, npc.moving ? npc.frame : 0, false, npc.scale ?? 1, camX, camY, npc.pose,
      ),
    });
  }
  const p = scene.player;
  objects.push({
    depth: isoEntityDepth(p.px, p.py),
    draw: (c2) => drawIsoCharacter(
      c2, scene, `player:${p.character}`, p.name, p.appearance,
      p.px, p.py, p.facing, p.frame, true, 1, camX, camY, p.pose,
    ),
  });
  for (const o of sortIsoObjects(objects)) o.draw(ctx);
}

// Full iso paint onto the two classic canvases. Background canvas
// is tier-scaled by the caller (transform set here from `bgScale`);
// foreground is display-resolution via fitOverlayCanvas upstream —
// caller passes the logical->device scale.
export function paintIsoTown(
  bg: HTMLCanvasElement, fg: HTMLCanvasElement, scene: IsoScene,
  opts: { bgScale: number; fgScale: number; tier: number; animated: boolean; now: number;
    camX?: number; camY?: number },
): { camX: number; camY: number } {
  const target = isoCamera(scene.player.px, scene.player.py, scene.mapW, scene.mapH);
  const camX = opts.camX ?? target.camX;
  const camY = opts.camY ?? target.camY;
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

