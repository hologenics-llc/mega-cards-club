// Isometric renderer for Card Club Town (prototype).
//
// Reads the exact same town data as the classic renderer (terrain
// sets, buildings, signs, NPC positions) and paints it as 2:1
// diamond tiles with extruded iso buildings/props, depth-sorted so
// characters pass behind buildings and trees. Buildings/props are
// original procedural canvas art in the town's existing palette —
// no CDN assets. Characters reuse the classic chibi sprites.
//
// Two canvases, same contract as classic: background = ground
// diamonds (tier-scaled, Lite drops decor), foreground = depth-
// sorted objects at display resolution. Paints only happen while
// something moves (free-movement rAF) — idle town paints zero.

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

export interface IsoNpc {
  id: string; name: string; appearance: Appearance;
  px: number; py: number; facing: Facing; moving: boolean; frame: number;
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
    name: string; character: string; appearance: Appearance;
  };
  npcs: IsoNpc[];
  // Sprite providers (classic pre-rendered canvases, crisp).
  characterSprite: (id: string, a: Appearance, dir: Facing, frame: number) => CanvasImageSource;
  nameTag: (name: string, isPlayer: boolean) => HTMLCanvasElement;
  buildingSign: (b: IsoBuilding) => HTMLCanvasElement;
  shadow: () => CanvasImageSource;
  spriteScale: number;
}

const key = (x: number, y: number) => `${x},${y}`;

function hash(x: number, y: number) {
  let h = (x * 374761393 + y * 668265263) | 0;
  h = (h ^ (h >> 13)) | 0;
  h = Math.imul(h, 1274126177);
  return ((h ^ (h >> 16)) >>> 0) / 4294967295;
}

// Shade a #rrggbb color by factor (walls/roofs side faces).
export function shade(hex: string, f: number): string {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.min(255, Math.round(((n >> 16) & 255) * f));
  const g = Math.min(255, Math.round(((n >> 8) & 255) * f));
  const b = Math.min(255, Math.round((n & 255) * f));
  return `rgb(${r},${g},${b})`;
}

export function isoBuildingHeight(b: IsoBuilding): number {
  return b.h >= 5 ? 78 : 58;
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

function poly(ctx: CanvasRenderingContext2D, pts: [number, number][], fill: string) {
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = "#1b2340";
  ctx.lineWidth = 1.8;
  ctx.stroke();
}

// Ground layer: sky backdrop + terrain diamonds. `tier` 0/1/2 as in
// perf.ts — Lite (2) skips decor, Auto-mid (1) thins it. `animated`
// (Full quality) shimmers the pond; otherwise static sparkle.
export function drawIsoGround(
  ctx: CanvasRenderingContext2D, scene: IsoScene,
  camX: number, camY: number, tier: number, animated: boolean, now: number,
) {
  const sky = ctx.createLinearGradient(0, 0, 0, ISO_VIEW_H);
  sky.addColorStop(0, "#bfe6f7");
  sky.addColorStop(0.55, "#dff3e4");
  sky.addColorStop(1, "#58b368");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, ISO_VIEW_W, ISO_VIEW_H);

  const buildingTiles = new Set<string>();
  for (const b of scene.buildings) {
    for (let y = b.y; y < b.y + b.h; y++) {
      for (let x = b.x; x < b.x + b.w; x++) buildingTiles.add(key(x, y));
    }
  }
  const T = scene.terrain;
  // Painter order for ground: back (small x+y) first.
  for (let sum = 0; sum <= scene.mapW + scene.mapH; sum++) {
    for (let x = Math.max(0, sum - scene.mapH + 1); x < Math.min(scene.mapW, sum + 1); x++) {
      const y = sum - x;
      if (y < 0 || y >= scene.mapH) continue;
      const c = isoProject(x + 0.5, y + 0.5);
      const sx = c.x - camX, sy = c.y - camY;
      if (sx < -40 || sx > ISO_VIEW_W + 40 || sy < -30 || sy > ISO_VIEW_H + 30) continue;
      const k = key(x, y);
      let fill: string;
      if (T.water.has(k)) fill = (x + y) % 2 ? "#2e9fd8" : "#35aede";
      else if (buildingTiles.has(k)) fill = (x + y) % 2 ? "#d8c9a3" : "#cdbb92";
      else if (T.path.has(k)) fill = (x + y) % 2 ? "#e3c98f" : "#dcbf82";
      else if (T.flowers.has(k)) fill = (x + y) % 2 ? "#6fca7f" : "#63c274";
      else fill = (x + y) % 2 ? "#63c274" : "#58b368";
      diamond(ctx, x, y, camX, camY);
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.strokeStyle = "rgba(27,35,64,.14)";
      ctx.lineWidth = 1;
      ctx.stroke();
      if (tier >= 2) continue;
      const h = hash(x, y);
      if (T.water.has(k)) {
        const off = animated ? Math.sin(now / 900 + x * 1.7 + y) * 3 : 0;
        ctx.strokeStyle = "rgba(255,255,255,.75)";
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(sx - 9 + off, sy - 2); ctx.lineTo(sx + 1 + off, sy - 2);
        ctx.moveTo(sx + 2 - off, sy + 4); ctx.lineTo(sx + 11 - off, sy + 4);
        ctx.stroke();
      } else if (T.flowers.has(k) && (tier === 0 || h > 0.4)) {
        const colors = ["#f28ba0", "#ffd60a", "#ffffff", "#c77dff"];
        for (let i = 0; i < 4; i++) {
          const fx = sx - 12 + hash(x * 7 + i, y * 13 + i) * 24;
          const fy = sy - 5 + hash(x + i, y * 3 + i) * 10;
          ctx.fillStyle = colors[(x + y + i) % colors.length] as string;
          ctx.beginPath(); ctx.arc(fx, fy, 2.4, 0, Math.PI * 2); ctx.fill();
        }
      } else if (!T.path.has(k) && !buildingTiles.has(k) && h > 0.55) {
        ctx.strokeStyle = "#3d9e4d";
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(sx - 4, sy + 3); ctx.lineTo(sx - 6, sy - 3);
        ctx.moveTo(sx, sy + 4); ctx.lineTo(sx, sy - 4);
        ctx.moveTo(sx + 4, sy + 3); ctx.lineTo(sx + 6, sy - 3);
        ctx.stroke();
      }
    }
  }
  // District-exit chevrons (east edge, pointing off-map).
  for (const ex of scene.exits) {
    const c = isoProject(ex.x + 0.5, ex.y + 0.5);
    const sx = c.x - camX, sy = c.y - camY;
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

function drawIsoBuilding(
  ctx: CanvasRenderingContext2D, scene: IsoScene, b: IsoBuilding,
  camX: number, camY: number,
) {
  const H = isoBuildingHeight(b);
  const wallH = H - 26; // roof rise takes the rest
  const P = (tx: number, ty: number, up = 0): [number, number] => {
    const p = isoProject(tx, ty);
    return [p.x - camX, p.y - camY - up];
  };
  // Footprint corners: N, E, S, W.
  const e = P(b.x + b.w, b.y);
  const s = P(b.x + b.w, b.y + b.h), w = P(b.x, b.y + b.h);
  const nT = P(b.x, b.y, wallH), eT = P(b.x + b.w, b.y, wallH);
  const sT = P(b.x + b.w, b.y + b.h, wallH), wT = P(b.x, b.y + b.h, wallH);
  // Walls: southwest face (W-S, lighter) + southeast face (S-E).
  poly(ctx, [w, s, sT, wT], shade(b.wall, 1.0));
  poly(ctx, [s, e, eT, sT], shade(b.wall, 0.78));
  // Hip roof: ridge inset along the long axis.
  const ridgeY = b.y + b.h / 2;
  const r0 = P(b.x + 0.7, ridgeY, H);
  const r1 = P(b.x + b.w - 0.7, ridgeY, H);
  poly(ctx, [wT, sT, r1, r0], shade(b.roof, 1.05)); // south slope
  poly(ctx, [sT, eT, r1], shade(b.roof, 0.8)); // east hip
  poly(ctx, [nT, eT, r1, r0], shade(b.roof, 0.88)); // north slope
  poly(ctx, [nT, wT, r0], shade(b.roof, 0.95)); // west hip
  // Windows on both visible faces (skip the door column).
  const win = (tx: number, ty: number, face: "sw" | "se") => {
    const a = face === "sw" ? P(tx, b.y + b.h, 12) : P(b.x + b.w, ty, 12);
    const b2 = face === "sw" ? P(tx + 0.55, b.y + b.h, 12) : P(b.x + b.w, ty + 0.55, 12);
    const c2 = face === "sw" ? P(tx + 0.55, b.y + b.h, 26) : P(b.x + b.w, ty + 0.55, 26);
    const d = face === "sw" ? P(tx, b.y + b.h, 26) : P(b.x + b.w, ty, 26);
    poly(ctx, [a, b2, c2, d], "#fff3a6");
  };
  for (let i = 0; i < b.w; i++) {
    if (b.x + i !== b.doorX) win(b.x + i + 0.22, 0, "sw");
  }
  for (let i = 0; i < b.h; i++) win(0, b.y + i + 0.22, "se");
  // Door on the south face at the door tile + accent mat.
  const d0 = P(b.doorX + 0.18, b.y + b.h, 0);
  const d1 = P(b.doorX + 0.82, b.y + b.h, 0);
  const d2 = P(b.doorX + 0.82, b.y + b.h, 30);
  const d3 = P(b.doorX + 0.18, b.y + b.h, 30);
  poly(ctx, [d0, d1, d2, d3], "#5a3a22");
  const g0 = P(b.doorX + 0.32, b.y + b.h, 18);
  const g1 = P(b.doorX + 0.68, b.y + b.h, 18);
  const g2 = P(b.doorX + 0.68, b.y + b.h, 27);
  const g3 = P(b.doorX + 0.32, b.y + b.h, 27);
  poly(ctx, [g0, g1, g2, g3], "#fff3a6");
  // Sign plaque above the south face, readable (classic sprite).
  const sign = scene.buildingSign(b);
  const signW = Math.min(150, b.w * 30);
  const mid = P(b.x + b.w / 2, b.y + b.h, wallH + 4);
  ctx.drawImage(sign, mid[0] - signW / 2, mid[1] - 17, signW, 17);
  if (b.dest === "club" && scene.medal) {
    const m = P(b.x + b.w - 0.4, b.y + b.h, wallH - 6);
    ctx.fillStyle = "#ffd60a";
    ctx.strokeStyle = "#1b2340";
    ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.arc(m[0], m[1], 8, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = "#2e9e5b";
    ctx.beginPath(); ctx.arc(m[0], m[1], 3.6, 0, Math.PI * 2); ctx.fill();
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

function buildingBitmap(scene: IsoScene, b: IsoBuilding): BuildingBitmap | null {
  const cacheKey = [b.dest, scene.medal ? 1 : 0, b.wall, b.roof, b.sign,
    b.x, b.y, b.w, b.h, b.doorX].join("|");
  const hit = buildingBitmapCache.get(cacheKey);
  if (hit !== undefined) return hit;
  let bitmap: BuildingBitmap | null = null;
  try {
    const H = isoBuildingHeight(b);
    const wallH = H - 26;
    const signW = Math.min(150, b.w * 30);
    const signMidX = isoProject(b.x + b.w / 2, b.y + b.h).x;
    const x0 = Math.floor(Math.min(
      isoProject(b.x, b.y + b.h).x, signMidX - signW / 2,
    )) - 2;
    const x1 = Math.ceil(Math.max(
      isoProject(b.x + b.w, b.y).x, signMidX + signW / 2,
    )) + 2;
    const y0 = Math.floor(Math.min(
      isoProject(b.x + 0.7, b.y + b.h / 2).y - H,
      isoProject(b.x, b.y).y - wallH,
      isoProject(b.x + b.w / 2, b.y + b.h).y - wallH - 21,
    )) - 2;
    const y1 = Math.ceil(isoProject(b.x + b.w, b.y + b.h).y) + 2;
    const canvas = document.createElement("canvas");
    canvas.width = (x1 - x0) * BUILDING_CACHE_SCALE;
    canvas.height = (y1 - y0) * BUILDING_CACHE_SCALE;
    const ctx = canvas.getContext("2d");
    if (ctx) {
      ctx.setTransform(BUILDING_CACHE_SCALE, 0, 0, BUILDING_CACHE_SCALE, 0, 0);
      drawIsoBuilding(ctx, scene, b, x0, y0);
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
  slice: IsoBuildingSlice, camX: number, camY: number,
) {
  const bitmap = buildingBitmap(scene, b);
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
  const stripX0 = Math.max(slice.x0, camX - 220);
  const stripX1 = Math.min(slice.x1, camX + ISO_VIEW_W + 220);
  if (stripX1 <= stripX0) return;
  ctx.save();
  ctx.beginPath();
  ctx.rect(stripX0 - camX, -80, stripX1 - stripX0, ISO_VIEW_H + 160);
  ctx.clip();
  drawIsoBuilding(ctx, scene, b, camX, camY);
  ctx.restore();
}

function drawIsoTree(
  ctx: CanvasRenderingContext2D, x: number, y: number,
  camX: number, camY: number,
) {
  const c = isoProject(x + 0.5, y + 0.5);
  const sx = c.x - camX, sy = c.y - camY;
  ctx.fillStyle = "rgba(20,60,30,.3)";
  ctx.beginPath(); ctx.ellipse(sx, sy + 3, 15, 6, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#7a4a21";
  ctx.strokeStyle = "#1b2340";
  ctx.lineWidth = 1.6;
  ctx.fillRect(sx - 3, sy - 14, 6, 16);
  ctx.strokeRect(sx - 3, sy - 14, 6, 16);
  const layers: [number, number, number, string][] = [
    [0, -22, 17, "#2e9e5b"], [0, -34, 13, "#35b567"], [0, -44, 8.5, "#7fd6a4"],
  ];
  for (const [ox, oy, r, color] of layers) {
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.arc(sx + ox, sy + oy, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  }
  if (hash(x, y) > 0.55) {
    ctx.fillStyle = "#d93a3a";
    ctx.beginPath(); ctx.arc(sx - 8, sy - 24, 2.6, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(sx + 9, sy - 31, 2.6, 0, Math.PI * 2); ctx.fill();
  }
}

function drawIsoFence(
  ctx: CanvasRenderingContext2D, x: number, y: number,
  camX: number, camY: number,
) {
  const P = (tx: number, ty: number, up = 0): [number, number] => {
    const p = isoProject(tx, ty);
    return [p.x - camX, p.y - camY - up];
  };
  // Rails along both tile edges meeting at the south corner.
  for (const up of [7, 13]) {
    ctx.strokeStyle = "#c98d54";
    ctx.lineWidth = 3.4;
    ctx.beginPath();
    const a = P(x, y + 1, up), s = P(x + 1, y + 1, up), e = P(x + 1, y, up);
    ctx.moveTo(a[0], a[1]); ctx.lineTo(s[0], s[1]); ctx.lineTo(e[0], e[1]);
    ctx.stroke();
  }
  for (const [tx, ty] of [[x, y + 1], [x + 1, y + 1], [x + 1, y]] as [number, number][]) {
    const p = P(tx, ty, 0);
    ctx.fillStyle = "#a9743f";
    ctx.strokeStyle = "#1b2340";
    ctx.lineWidth = 1.2;
    ctx.fillRect(p[0] - 2, p[1] - 16, 4, 16);
    ctx.strokeRect(p[0] - 2, p[1] - 16, 4, 16);
  }
}

function drawIsoSign(
  ctx: CanvasRenderingContext2D, x: number, y: number,
  camX: number, camY: number,
) {
  const c = isoProject(x + 0.5, y + 0.5);
  const sx = c.x - camX, sy = c.y - camY;
  ctx.fillStyle = "#7a4a21";
  ctx.strokeStyle = "#1b2340";
  ctx.lineWidth = 1.4;
  ctx.fillRect(sx - 2, sy - 16, 4, 18);
  ctx.strokeRect(sx - 2, sy - 16, 4, 18);
  ctx.fillStyle = "#f3e9c8";
  ctx.beginPath();
  ctx.roundRect(sx - 13, sy - 30, 26, 15, 3);
  ctx.fill(); ctx.stroke();
  ctx.fillStyle = "#1b2340";
  ctx.fillRect(sx - 8, sy - 25, 16, 2.2);
  ctx.fillRect(sx - 8, sy - 20.5, 11, 2.2);
}

const nameTagCache = new Map<string, HTMLCanvasElement>();

function drawIsoCharacter(
  ctx: CanvasRenderingContext2D, scene: IsoScene,
  id: string, name: string, appearance: Appearance,
  px: number, py: number, facing: Facing, frame: number,
  isPlayer: boolean, scale: number, camX: number, camY: number,
) {
  const c = isoProject(px + 0.5, py + 0.5);
  const sx = c.x - camX, sy = c.y - camY;
  ctx.drawImage(scene.shadow(), sx - 11, sy - 1, 22, 8);
  const wpx = 30 * scale;
  ctx.drawImage(
    scene.characterSprite(id, appearance, facing, frame),
    Math.round(sx - wpx / 2), Math.round(sy + 6 - wpx * 36 / 32),
    wpx, wpx * 36 / 32,
  );
  const tagKey = `${isPlayer ? "p" : "n"}:${name}`;
  let tag = nameTagCache.get(tagKey);
  if (!tag) { tag = scene.nameTag(name, isPlayer); nameTagCache.set(tagKey, tag); }
  const tw = tag.width / scene.spriteScale;
  ctx.drawImage(tag, Math.round(sx - tw / 2), Math.round(sy - 40 * scale), tw, 11);
}

// Foreground layer: every tall thing depth-sorted. Culling is by
// screen bounds so offscreen objects cost nothing.
export function drawIsoForeground(
  ctx: CanvasRenderingContext2D, scene: IsoScene, camX: number, camY: number,
) {
  const objects: IsoObject[] = [];
  const onScreen = (tx: number, ty: number, pad = 90) => {
    const c = isoProject(tx, ty);
    const sx = c.x - camX, sy = c.y - camY;
    return sx > -pad && sx < ISO_VIEW_W + pad && sy > -pad - 60 && sy < ISO_VIEW_H + pad;
  };
  for (const b of scene.buildings) {
    if (!onScreen(b.x + b.w / 2, b.y + b.h / 2, 190)) continue;
    for (const slice of isoBuildingSlices(b)) {
      objects.push({
        depth: slice.depth,
        draw: (c2) => drawIsoBuildingSlice(c2, scene, b, slice, camX, camY),
      });
    }
  }
  const T = scene.terrain;
  for (const k of T.trees) {
    const [x, y] = k.split(",").map(Number) as [number, number];
    if (!onScreen(x + 0.5, y + 0.5, 50)) continue;
    objects.push({
      depth: isoPropDepth(x, y),
      draw: (c2) => drawIsoTree(c2, x, y, camX, camY),
    });
  }
  for (const k of T.fences) {
    const [x, y] = k.split(",").map(Number) as [number, number];
    if (!onScreen(x + 0.5, y + 0.5, 50)) continue;
    objects.push({
      depth: isoPropDepth(x, y),
      draw: (c2) => drawIsoFence(c2, x, y, camX, camY),
    });
  }
  for (const k of Object.keys(scene.signs)) {
    const [x, y] = k.split(",").map(Number) as [number, number];
    if (!onScreen(x + 0.5, y + 0.5, 50)) continue;
    objects.push({
      depth: isoPropDepth(x, y),
      draw: (c2) => drawIsoSign(c2, x, y, camX, camY),
    });
  }
  for (const npc of scene.npcs) {
    if (!onScreen(npc.px + 0.5, npc.py + 0.5, 50)) continue;
    objects.push({
      depth: isoEntityDepth(npc.px, npc.py),
      draw: (c2) => drawIsoCharacter(
        c2, scene, npc.id, npc.name, npc.appearance, npc.px, npc.py,
        npc.facing, npc.moving ? npc.frame : 0, false, npc.scale ?? 1, camX, camY,
      ),
    });
  }
  const p = scene.player;
  objects.push({
    depth: isoEntityDepth(p.px, p.py),
    draw: (c2) => drawIsoCharacter(
      c2, scene, `player:${p.character}`, p.name, p.appearance,
      p.px, p.py, p.facing, p.frame, true, 1, camX, camY,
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
    drawIsoForeground(fgCtx, scene, camX, camY);
    fgCtx.setTransform(1, 0, 0, 1, 0, 0);
  }
  return { camX, camY };
}
