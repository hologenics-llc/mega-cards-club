// Style Test v2 — original Gen 5-inspired pixel sprites.
//
// Technique: each sprite is an original pose drawn from scratch with
// vector shapes onto a 48×48 canvas, then upscaled with nearest-neighbor
// (image-rendering: pixelated). That quantizes the drawing into clean,
// detailed pixels with crisp dark selective outlines, cel shading in
// 3–4 tones per color plus a highlight, saturated colors, dynamic
// three-quarter action poses, and a soft ground shadow over a subtle
// type-tinted backdrop. Nothing is copied, traced, pixelated, or
// recreated from any official sprite or card illustration — the user's
// Gen 1 → Gen 3 → Gen 5 reference image was a style reference only.

import { useLayoutEffect, useRef } from "react";
import { walkPoseParams, type Dir8 } from "./iso-anim";
import {
  classicWalkPoseParams, CLASSIC_PROFILE_FOOT_AMP_SPRITE_PX,
  type ClassicIdleOptions,
} from "./classic-anim";
import { CARD_MAP } from "./game/cards";

const K = "#1b2340"; // selective outline navy

type Ctx = CanvasRenderingContext2D;
type Pt = [number, number];

function poly(ctx: Ctx, pts: Pt[], fill: string, outline: string | null = K) {
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (outline) {
    ctx.strokeStyle = outline;
    ctx.lineWidth = 1.1;
    ctx.lineJoin = "round";
    ctx.stroke();
  }
}

function ell(ctx: Ctx, x: number, y: number, rx: number, ry: number, fill: string, outline: string | null = K) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
  if (outline) {
    ctx.strokeStyle = outline;
    ctx.lineWidth = 1.1;
    ctx.stroke();
  }
}

function limb(ctx: Ctx, pts: Pt[], fill: string, w: number) {
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
  ctx.strokeStyle = K;
  ctx.lineWidth = w + 2;
  ctx.stroke();
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
  ctx.strokeStyle = fill;
  ctx.lineWidth = w;
  ctx.stroke();
}

function dot(ctx: Ctx, x: number, y: number, r: number, fill: string) {
  ell(ctx, x, y, r, r, fill, null);
}

function line(ctx: Ctx, pts: Pt[], fill: string, w = 1) {
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
  ctx.strokeStyle = fill;
  ctx.lineWidth = w;
  ctx.stroke();
}

// Clean sprite eye: white sclera block, colored iris, dark pupil, glint.
function eye(ctx: Ctx, x: number, y: number, iris: string) {
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(x - 1.6, y - 2, 3.2, 4);
  ctx.fillStyle = iris;
  ctx.fillRect(x - 1, y - 1.4, 2, 2.8);
  ctx.fillStyle = "#16213e";
  ctx.fillRect(x - 0.5, y - 0.7, 1, 1.6);
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(x - 1, y - 1.4, 0.9, 0.9);
}

// Gold chase printings share the pose with a gold palette swap.
function goldSwap(gold: boolean, normal: string, goldColor: string): string {
  return gold ? goldColor : normal;
}

// First attempt, kept only for the gallery before/after comparison.
function drawSerLegacy(ctx: Ctx, gold: boolean) {
  const B = goldSwap(gold, "#2f6fd0", "#d9a514");
  const DB = goldSwap(gold, "#1d4480", "#8a6508");
  const LB = goldSwap(gold, "#8fc0f5", "#ffe873");
  const CR = goldSwap(gold, "#f7e8c3", "#fff3b0");
  const DC = goldSwap(gold, "#dec493", "#e8c95a");
  const R = "#d93a3a";
  const SILVER = "#cfd8e3";
  poly(ctx, [[20, 30], [8, 36], [5, 42], [14, 40], [21, 35]], CR); // tail
  poly(ctx, [[8, 36], [5, 42], [10, 41]], DB, null);
  limb(ctx, [[22, 31], [14, 37], [10, 42]], DB, 5); // back leg
  ell(ctx, 9, 43, 5, 3, R);
  limb(ctx, [[20, 21], [12, 25], [9, 30]], B, 5); // back arm
  ell(ctx, 8, 31, 4, 4, B);
  poly(ctx, [[8, 28], [6, 22], [11, 27]], SILVER);
  for (const x of [13, 17, 32, 36]) { // aura appendages, red tips
    poly(ctx, [[x, 10], [x - 2, 23], [x + 1, 25], [x + 2, 11]], DB);
    dot(ctx, x, 24, 1.6, R);
  }
  poly(ctx, [[18, 9], [15, 0], [22, 5]], B); // ears
  poly(ctx, [[28, 5], [33, 0], [34, 9]], B);
  poly(ctx, [[18, 7], [17, 3], [20, 6]], LB, null);
  poly(ctx, [[30, 6], [32, 2], [32, 7]], LB, null);
  poly(ctx, [[18, 17], [31, 16], [34, 27], [29, 34], [19, 34], [16, 25]], CR); // torso
  poly(ctx, [[29, 16], [34, 27], [29, 34], [27, 20]], DC, null);
  poly(ctx, [[18, 17], [22, 17], [21, 34], [19, 34], [16, 25]], B, null);
  poly(ctx, [[24, 21], [26, 25], [22, 25]], SILVER); // chest spike
  limb(ctx, [[27, 32], [34, 36], [36, 42]], B, 6); // front leg
  ell(ctx, 37.5, 43, 5.5, 3, R);
  poly(ctx, [[37, 41], [39, 36], [41, 42]], SILVER);
  limb(ctx, [[30, 20], [37, 21], [41, 20]], B, 6); // punching arm
  ell(ctx, 42, 20.5, 5, 5.5, B);
  ell(ctx, 41, 18.5, 3, 2.2, LB, null);
  poly(ctx, [[42, 16], [44, 9], [46, 17]], SILVER);
  dot(ctx, 45, 23.5, 1.8, R);
  ell(ctx, 25, 11.5, 9, 7.5, B); // head
  ell(ctx, 22, 7.5, 4.5, 2.6, LB, null);
  ell(ctx, 29, 15.5, 6, 3.5, CR); // snout
  dot(ctx, 33.5, 14, 1.1, K);
  line(ctx, [[28, 17.5], [33, 17.5]], "#8a6d3b", 1);
  poly(ctx, [[17, 10], [30, 9], [31, 13.5], [18, 14.5]], "#16213e", null); // mask
  eye(ctx, 21.5, 11.8, R);
  eye(ctx, 27.5, 11.8, R);
}

// --- Ser of Courage line redo (2026-12-26, Ser of Courage-first) ---
// Lessons from the user's references, applied to original poses:
// instantly readable silhouette, bold blue/black/cream color blocking,
// confident fighting stance, crisp selective outline, simple cel
// shading. Drawn on a larger 64x64 canvas for cleaner detail than the
// first 48x48 attempt (kept below as drawSerLegacy for the
// gallery before/after only).

function eyeBig(ctx: Ctx, x: number, y: number, iris: string) {
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(x - 2.2, y - 2.8, 4.4, 5.6);
  ctx.strokeStyle = K;
  ctx.lineWidth = 1;
  ctx.strokeRect(x - 2.2, y - 2.8, 4.4, 5.6);
  ctx.fillStyle = iris;
  ctx.fillRect(x - 1.4, y - 2, 2.8, 4);
  ctx.fillStyle = "#16213e";
  ctx.fillRect(x - 0.7, y - 1, 1.4, 2.2);
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(x - 1.4, y - 2, 1.2, 1.2);
}

function arcLine(ctx: Ctx, x: number, y: number, r: number, a0: number, a1: number, fill: string, w: number) {
  ctx.beginPath();
  ctx.arc(x, y, r, a0, a1);
  ctx.strokeStyle = fill;
  ctx.lineWidth = w;
  ctx.lineCap = "round";
  ctx.stroke();
}

function drawAscendedSer(ctx: Ctx, gold: boolean) {
  const B = goldSwap(gold, "#1f7fc1", "#d9a514"); // teal-blue fur
  const DB = goldSwap(gold, "#14406e", "#8a6508");
  const LB = goldSwap(gold, "#7fd0f2", "#ffe873");
  const CR = goldSwap(gold, "#f7e3b0", "#fff3b0"); // long cream torso fur
  const DC = goldSwap(gold, "#dfb978", "#e8c95a");
  const BLK = goldSwap(gold, "#20263a", "#5e4706"); // black markings
  const R = "#c12745"; // crimson spikes / appendage tips
  const SILVER = "#d7dee8";
  const AURA = goldSwap(gold, "#54d8f0", "#ffe873");

  // Aura wisps behind the guard stance.
  ctx.globalAlpha = 0.55;
  arcLine(ctx, 14, 44, 10, Math.PI * 0.7, Math.PI * 1.75, AURA, 2.4);
  arcLine(ctx, 50, 41, 9, Math.PI * 1.15, Math.PI * 2.2, AURA, 2.4);
  ctx.globalAlpha = 1;

  // Long aura appendages with crimson tips, behind the head.
  for (const [x0, x1, y1] of [[21, 13, 37], [26, 19, 40], [38, 45, 40], [43, 51, 37]] as const) {
    limb(ctx, [[x0, 15], [(x0 + x1) / 2, 27], [x1, y1]], DB, 5.5);
    ell(ctx, x1, y1 + 1, 2.6, 3.4, R);
  }
  // Tail.
  poly(ctx, [[40, 43], [57, 48], [59, 55], [46, 52], [39, 49]], CR);
  poly(ctx, [[50, 49], [59, 55], [50, 53]], DC, null);
  // Back leg (right, straight) then front leg (left, bent).
  limb(ctx, [[39, 45], [47, 52], [50, 59]], B, 8);
  limb(ctx, [[47, 52], [50, 59]], BLK, 7);
  ell(ctx, 50, 60.5, 6, 3, BLK);
  poly(ctx, [[52, 58], [59, 52], [58, 60]], R); // crimson foot spike
  limb(ctx, [[26, 45], [19, 52], [17, 59]], B, 8);
  limb(ctx, [[19, 52], [17, 59]], BLK, 7);
  ell(ctx, 16, 60.5, 6, 3, BLK);
  poly(ctx, [[13, 58], [6, 53], [8, 61]], R);
  // Hips + long cream torso fur.
  poly(ctx, [[21, 39], [43, 39], [45, 48], [20, 48]], B);
  poly(ctx, [[36, 39], [43, 39], [45, 48], [37, 48]], DB, null);
  poly(ctx, [[23, 24], [41, 24], [44, 41], [38, 51], [32, 45], [26, 51], [20, 41]], CR);
  poly(ctx, [[36, 24], [41, 24], [44, 41], [38, 51], [35, 38]], DC, null);
  poly(ctx, [[23, 24], [27.5, 24], [25, 42], [20, 41]], B, null);
  poly(ctx, [[41, 24], [44, 41], [40, 43], [38, 27]], DB, null);
  poly(ctx, [[24, 23], [40, 23], [38, 28.5], [26, 28.5]], DB); // collar
  poly(ctx, [[32, 29], [35.5, 34], [32, 40], [28.5, 34]], SILVER); // chest spike
  line(ctx, [[32, 31], [32, 38]], "#8d99ae", 1.2);
  // Back arm (right, guarding high).
  limb(ctx, [[41, 27], [52, 32], [50, 41]], B, 7);
  ell(ctx, 50, 42, 5.5, 5.5, B);
  ell(ctx, 48.5, 40, 2.6, 2, LB, null);
  poly(ctx, [[52, 38], [59, 31], [58, 41]], R); // crimson paw spike
  // Front arm (left, fist forward and larger).
  limb(ctx, [[23, 27], [12, 34], [14, 43]], B, 8);
  ell(ctx, 14, 44, 6.5, 6.5, B);
  ell(ctx, 12, 41.5, 3, 2.4, LB, null);
  poly(ctx, [[11, 39], [4, 32], [6, 43]], R);
  // Ears.
  poly(ctx, [[22, 14], [17, 1], [28, 8]], B);
  poly(ctx, [[42, 14], [47, 1], [36, 8]], B);
  poly(ctx, [[22, 11], [20, 4], [25, 8]], LB, null);
  poly(ctx, [[42, 11], [44, 4], [39, 8]], LB, null);
  // Head with cheek spikes, black mask, orange eyes, cream snout.
  poly(ctx, [[21, 18], [15, 22], [21, 24]], B);
  poly(ctx, [[43, 18], [49, 22], [43, 24]], B);
  ell(ctx, 32, 16, 12.5, 10.5, B);
  ell(ctx, 27, 9.5, 5.5, 3, LB, null);
  ell(ctx, 33, 21.5, 7, 4.2, CR);
  dot(ctx, 38.5, 20.5, 1.4, K);
  line(ctx, [[31, 24], [37, 24]], "#8a6d3b", 1.2);
  poly(ctx, [[20, 12.5], [44, 12.5], [42.5, 19], [36, 17], [32, 19.5], [28, 17], [21.5, 19]], BLK, null);
  for (const x of [27, 37]) {
    ell(ctx, x, 15.5, 2.9, 3.6, "#f08a1d");
    ell(ctx, x, 15.9, 1.3, 2.1, "#3a1c05", null);
    dot(ctx, x - 0.9, 13.8, 0.9, "#ffffff");
  }
}

function drawRiolu(ctx: Ctx, gold: boolean) {
  const B = goldSwap(gold, "#1f8fd0", "#d9a514"); // vivid blue
  const DB = goldSwap(gold, "#1463a0", "#8a6508");
  const LB = goldSwap(gold, "#7fd0f2", "#ffe873");
  const BLK = goldSwap(gold, "#2b2f38", "#5e4706"); // mask / appendages / legs
  const Y = "#ffd60a"; // small collar knot
  const R = "#d93a3a"; // red eyes
  // Long blue tail sweeping left.
  poly(ctx, [[26, 47], [8, 50], [3, 55], [7, 59], [24, 55]], B);
  poly(ctx, [[14, 52], [7, 59], [20, 55]], DB, null);
  ell(ctx, 10, 53, 3, 1.8, LB, null);
  // Black legs and feet, wide stance.
  limb(ctx, [[28, 50], [23, 57], [22, 61]], BLK, 7);
  limb(ctx, [[38, 50], [44, 57], [45, 61]], BLK, 7);
  ell(ctx, 21, 62, 6, 2.8, BLK);
  ell(ctx, 46, 62, 6, 2.8, BLK);
  // Blue shorts-like thighs.
  poly(ctx, [[23, 42], [43, 42], [45, 52], [36, 52], [33, 47], [30, 52], [21, 52]], B);
  poly(ctx, [[37, 42], [43, 42], [45, 52], [37, 52]], DB, null);
  ell(ctx, 27, 45, 3.4, 2.2, LB, null);
  // Torso: blue sides, black chest stripe.
  poly(ctx, [[25, 32], [41, 32], [43, 44], [23, 44]], B);
  poly(ctx, [[30, 32], [36, 32], [37, 44], [29, 44]], BLK, null);
  poly(ctx, [[25, 32], [28, 32], [27, 44], [23, 44]], LB, null);
  // Arms out in a guard, blue with pale paw backs.
  limb(ctx, [[26, 36], [15, 38], [9, 42]], B, 6.5);
  ell(ctx, 8.5, 43, 4.4, 4.4, B);
  ell(ctx, 9.5, 40.5, 2.8, 2, "#cfd8e3", null);
  limb(ctx, [[40, 36], [51, 37], [56, 41]], B, 6.5);
  ell(ctx, 56.5, 42, 4.4, 4.4, B);
  ell(ctx, 55.5, 39.5, 2.8, 2, "#cfd8e3", null);
  // Big floppy black aura appendages hanging from the head sides.
  poly(ctx, [[22, 14], [9, 15], [4, 21], [7, 28], [16, 29], [22, 24]], BLK);
  poly(ctx, [[44, 14], [57, 15], [62, 21], [59, 28], [50, 29], [44, 24]], BLK);
  ell(ctx, 12, 19, 3.4, 2.2, "#4a505c", null);
  ell(ctx, 54, 19, 3.4, 2.2, "#4a505c", null);
  // Small yellow collar knot at the throat.
  poly(ctx, [[29, 30], [37, 30], [35, 34], [31, 34]], Y);
  dot(ctx, 33, 32, 1.4, "#e8b90f");
  // Big blue head with small top points.
  poly(ctx, [[25, 10], [23, 3], [30, 7]], B);
  poly(ctx, [[41, 10], [43, 3], [36, 7]], B);
  ell(ctx, 33, 18, 13.5, 11.5, B);
  ell(ctx, 27.5, 11, 5.5, 3, LB, null);
  // Wide black mask, blue snout, red eyes.
  poly(ctx, [[20, 14.5], [46, 14.5], [45, 22], [38, 20], [33, 22.5], [28, 20], [21, 22]], BLK, null);
  ell(ctx, 33.5, 24.5, 6.5, 4, B);
  ell(ctx, 31, 23, 3, 1.8, LB, null);
  dot(ctx, 38.5, 23.5, 1.4, K);
  line(ctx, [[31, 27], [36.5, 27]], DB, 1.2);
  eyeBig(ctx, 27.5, 18, R);
  eyeBig(ctx, 38.5, 18, R);
}

// Ser of Courage, Forge-Blessed: original dancing/parrying composition (aura ribbon
// arcs overhead; not the reference sheet's staff pose). Gunmetal head,
// ears, arms, thighs and tail; teal forearms and legs; bright blue
// eyes; silver circle/crescent face pattern; two long clumped head
// appendages reaching toward the knees; long cream torso fur flaring
// to one side; fan-shaped tail; steel-hardened hand/shin backs.
function drawAscendedPreset2(ctx: Ctx, gold: boolean) {
  const GM = goldSwap(gold, "#3d4654", "#a87b0a"); // gunmetal
  const DGM = goldSwap(gold, "#232a35", "#6e5106");
  const TEAL = goldSwap(gold, "#1597a5", "#e8b90f");
  const LTEAL = goldSwap(gold, "#6fe3e8", "#ffe873");
  const CR = goldSwap(gold, "#f7e3b0", "#fff3b0");
  const DC = goldSwap(gold, "#dfb978", "#e8c95a");
  const SILVER = "#d7dee8";
  const AURA = goldSwap(gold, "#54d8f0", "#ffe873");

  // Aura ribbon sweeping overhead, behind the body.
  ctx.globalAlpha = 0.8;
  line(ctx, [[7, 16], [20, 6], [40, 5], [54, 14], [57, 27]], AURA, 3);
  line(ctx, [[7, 16], [20, 6], [40, 5], [54, 14], [57, 27]], "#ffffff", 1.2);
  ctx.globalAlpha = 1;
  // Fan-shaped tail.
  poly(ctx, [[41, 42], [60, 32], [57, 42]], TEAL);
  poly(ctx, [[41, 44], [61, 42], [56, 50]], GM);
  poly(ctx, [[41, 46], [57, 52], [48, 55]], TEAL);
  // Long clumped appendages reaching toward the knees.
  limb(ctx, [[25, 15], [16, 33], [18, 52]], GM, 6);
  ell(ctx, 18, 53.5, 3, 4, TEAL);
  limb(ctx, [[29, 14], [24, 35], [27, 54]], DGM, 5.5);
  ell(ctx, 27, 55.5, 2.8, 3.8, TEAL);
  limb(ctx, [[39, 15], [47, 32], [45, 50]], GM, 6);
  ell(ctx, 45, 51.5, 3, 4, TEAL);
  // Extended leg (right): gunmetal thigh, teal shin, steel shin back.
  limb(ctx, [[38, 44], [50, 50]], GM, 8);
  limb(ctx, [[50, 50], [59, 55]], TEAL, 6.5);
  poly(ctx, [[50, 47], [58, 52], [55, 56], [48, 51]], SILVER);
  ell(ctx, 60, 56.5, 4.5, 2.8, GM);
  // Bent leg (left).
  limb(ctx, [[29, 44], [20, 50]], GM, 8);
  limb(ctx, [[20, 50], [18, 59]], TEAL, 6.5);
  poly(ctx, [[17, 49], [23, 51], [21, 59], [15, 57]], SILVER);
  ell(ctx, 17, 60.5, 5.5, 2.8, GM);
  // Long cream torso fur flaring to the left.
  poly(ctx, [[25, 25], [40, 24], [43, 40], [34, 50], [24, 55], [15, 48], [21, 37]], CR);
  poly(ctx, [[35, 24], [40, 24], [43, 40], [34, 50], [33, 36]], DC, null);
  poly(ctx, [[25, 25], [29, 25], [26, 44], [21, 37]], LTEAL, null);
  poly(ctx, [[24, 42], [42, 42], [43, 47], [25, 47]], GM); // hip band
  ell(ctx, 32.5, 31, 3.2, 3.2, SILVER); // chest circle
  ell(ctx, 32.5, 31, 1.6, 1.6, TEAL, null);
  // Raised parrying arm (right): gunmetal upper, teal forearm, steel hand back.
  limb(ctx, [[39, 27], [50, 20]], GM, 7);
  limb(ctx, [[50, 20], [54, 12]], TEAL, 6);
  ell(ctx, 55, 10.5, 4.6, 4.6, TEAL);
  ell(ctx, 56, 9, 3.2, 3.2, SILVER);
  line(ctx, [[53, 6], [52, 3.5]], GM, 1.6);
  line(ctx, [[56.5, 6], [57, 3.5]], GM, 1.6);
  // Low sweeping arm (left).
  limb(ctx, [[26, 28], [15, 36]], GM, 7);
  limb(ctx, [[15, 36], [12, 45]], TEAL, 6);
  ell(ctx, 11.5, 46.5, 4.6, 4.6, TEAL);
  ell(ctx, 10.5, 45, 3.2, 3.2, SILVER);
  // Ears (gunmetal, teal inner).
  poly(ctx, [[23, 13], [17, 0], [30, 7]], GM);
  poly(ctx, [[41, 13], [47, 0], [34, 7]], GM);
  poly(ctx, [[23, 10], [20.5, 3], [27, 7.5]], LTEAL, null);
  poly(ctx, [[41, 10], [43.5, 3], [37, 7.5]], LTEAL, null);
  // Head: gunmetal, silver circle/crescent pattern, bright blue eyes.
  poly(ctx, [[22, 18], [16, 22], [22, 24]], GM);
  poly(ctx, [[42, 18], [48, 22], [42, 24]], GM);
  ell(ctx, 32, 16, 11.5, 10.5, GM);
  ell(ctx, 27, 9.5, 5, 2.8, "#5a6678", null);
  ell(ctx, 32, 21.5, 6.5, 4.2, CR);
  dot(ctx, 37, 20.5, 1.3, K);
  line(ctx, [[29.5, 24], [35, 24]], "#8a6d3b", 1.2);
  // Silver crescent on the forehead.
  arcLine(ctx, 32, 9.5, 5, Math.PI * 0.1, Math.PI * 1.9, SILVER, 2.8);
  arcLine(ctx, 34.2, 9.5, 3.8, Math.PI * 0.25, Math.PI * 1.75, GM, 2.4);
  dot(ctx, 31.5, 9.5, 1.3, LTEAL);
  // Bright blue eyes with thick black outline.
  for (const x of [27, 37]) {
    ell(ctx, x, 16, 2.9, 3.6, "#35b6ff");
    ell(ctx, x, 16.4, 1.3, 2, "#0b2a4a", null);
    dot(ctx, x - 0.9, 14.2, 0.9, "#ffffff");
  }
  // Ribbon tail in front, low.
  ctx.globalAlpha = 0.8;
  line(ctx, [[9, 52], [24, 60], [42, 60]], AURA, 2.6);
  line(ctx, [[9, 52], [24, 60], [42, 60]], "#ffffff", 1.1);
  ctx.globalAlpha = 1;
}

// Pit Grappler (Ser of Courage deck supporting line): round yellow body, cream
// head with two leaf-like topknot tufts, closed determined eyes, pink
// cheek marks, dark gray chest patch and boxing-glove hands, tiny
// feet, sumo stance with one glove thrust forward. Original pose.
function drawMakuhita(ctx: Ctx, gold: boolean) {
  const Y = goldSwap(gold, "#f2d24b", "#e8b90f");
  const DY = goldSwap(gold, "#d9a92e", "#a87b0a");
  const CR = goldSwap(gold, "#f7e38b", "#fff3b0");
  const GRAY = goldSwap(gold, "#4a505c", "#6e5106");
  const LGRAY = "#8d99ae";
  const PINK = "#f28ba0";
  // Tiny feet.
  ell(ctx, 24, 59.5, 6, 3, Y);
  ell(ctx, 41, 59.5, 6, 3, Y);
  line(ctx, [[21, 58], [21, 61]], DY, 1.2);
  line(ctx, [[38, 58], [38, 61]], DY, 1.2);
  // Round body.
  ell(ctx, 32, 40, 17, 19, Y);
  ell(ctx, 41, 44, 9, 13, DY, null);
  ell(ctx, 25, 34, 6, 8, CR, null);
  // Dark gray chest patch.
  poly(ctx, [[26, 31], [38, 31], [36.5, 40], [27.5, 40]], GRAY);
  poly(ctx, [[33, 31], [38, 31], [36.5, 40], [33, 40]], "#343a45", null);
  // Arms into big glove hands; left glove thrust forward, larger.
  limb(ctx, [[20, 38], [15, 41]], Y, 7);
  ell(ctx, 13, 42, 8.5, 8.5, GRAY);
  ell(ctx, 10, 38.5, 3.4, 2.6, LGRAY, null);
  limb(ctx, [[44, 37], [50, 36]], Y, 7);
  ell(ctx, 52, 36, 7.5, 7.5, GRAY);
  ell(ctx, 49.5, 33, 3, 2.2, LGRAY, null);
  // Head merged with body, cream-yellow.
  ell(ctx, 32, 21, 14.5, 11.5, CR);
  ell(ctx, 26, 14.5, 5.5, 3, "#fff3b0", null);
  // Topknot: two leaf-like tufts.
  poly(ctx, [[31, 12], [23, 3], [27, 1], [33, 8]], Y);
  poly(ctx, [[33, 12], [41, 3], [37, 1], [31, 8]], Y);
  poly(ctx, [[28, 7], [25, 3.5], [30, 8]], DY, null);
  poly(ctx, [[36, 7], [39, 3.5], [34, 8]], DY, null);
  ell(ctx, 32, 11, 3.4, 2.6, DY);
  // Pink cheek marks.
  ell(ctx, 20.5, 25, 3.4, 3.4, PINK, "#d96a82");
  ell(ctx, 43.5, 25, 3.4, 3.4, PINK, "#d96a82");
  // Closed, determined eyes and a firm mouth.
  line(ctx, [[23.5, 19.5], [28.5, 22.5]], K, 2.2);
  line(ctx, [[40.5, 19.5], [35.5, 22.5]], K, 2.2);
  line(ctx, [[28, 27.5], [36, 27.5]], "#8a6d3b", 1.8);
}

// Pit Grapple-Master (Pit Grappler's evolution): bulky sumo body, cream/tan head
// with a dark blue V stripe, small determined eyes, orange neck
// marking, yellow skirt-like lower body over dark blue legs, and
// oversized orange three-fingered hands raised in a palm-strike
// stance — the hands are the silhouette. Original pose.
function hariyamaHand(ctx: Ctx, cx: number, cy: number, flip: number, fill: string, shade: string) {
  // Three thick fingers fanning from a big palm.
  for (const [dx, dy] of [[-8, -9], [0, -12], [8, -9]] as const) {
    limb(ctx, [[cx, cy - 2], [cx + flip * dx, cy + dy]], fill, 6.5);
  }
  ell(ctx, cx, cy + 2, 9, 8.5, fill);
  ell(ctx, cx + flip * 3.5, cy + 5, 5, 4.5, shade, null);
  ell(ctx, cx - flip * 3, cy - 2, 3.4, 2.6, "#f0a868", null);
}

function drawHariyama(ctx: Ctx, gold: boolean) {
  const CREAM = goldSwap(gold, "#f0dcb0", "#fff3b0");
  const TAN = goldSwap(gold, "#dfc08a", "#e8c95a");
  const NAVY = goldSwap(gold, "#2e3a7a", "#6e5106");
  const Y = goldSwap(gold, "#f2c94b", "#e8b90f"); // skirt
  const DY = goldSwap(gold, "#d9a92e", "#a87b0a");
  const OR = "#d97b3f"; // hands / feet / neck marking
  const DOR = "#b85a28";
  // Dark blue legs and orange feet under the skirt.
  poly(ctx, [[16, 48], [29, 48], [28, 59], [15, 59]], NAVY);
  poly(ctx, [[36, 48], [49, 48], [50, 59], [37, 59]], NAVY);
  ell(ctx, 21, 60.5, 7, 3, OR);
  ell(ctx, 44, 60.5, 7, 3, OR);
  line(ctx, [[18, 58.5], [18, 62]], DOR, 1.4);
  line(ctx, [[41, 58.5], [41, 62]], DOR, 1.4);
  // Yellow skirt-like lower body with fold shading.
  poly(ctx, [[19, 35], [45, 35], [53, 54], [44, 57], [32, 53], [20, 57], [11, 54]], Y);
  poly(ctx, [[38, 35], [45, 35], [53, 54], [44, 57], [38, 50]], DY, null);
  for (const x of [22, 30, 40]) line(ctx, [[x, 40], [x - 2, 53]], DY, 1.4);
  ell(ctx, 24, 39, 5, 3, "#f7e38b", null);
  // Bulky cream torso.
  ell(ctx, 32, 31, 14, 11, CREAM);
  ell(ctx, 39, 34, 7, 8, TAN, null);
  // Orange neck/chest marking.
  poly(ctx, [[27, 29], [37, 29], [34, 36], [30, 36]], OR);
  // Arms behind the hands.
  limb(ctx, [[21, 33], [14, 31]], TAN, 8);
  limb(ctx, [[43, 33], [50, 28]], TAN, 8);
  // Head: cream, side ears, dark blue V stripe, determined eyes.
  ell(ctx, 20.5, 19, 3.6, 4.4, TAN);
  ell(ctx, 43.5, 19, 3.6, 4.4, TAN);
  ell(ctx, 32, 17, 12.5, 10.5, CREAM);
  ell(ctx, 27, 10.5, 5, 2.8, "#fff6da", null);
  poly(ctx, [[20.5, 10], [26.5, 10], [32, 19.5], [37.5, 10], [43.5, 10], [34.5, 23.5], [29.5, 23.5]], NAVY);
  ell(ctx, 32, 24.5, 6, 3.6, TAN);
  line(ctx, [[25.5, 21.5], [28.5, 23]], K, 1.8);
  line(ctx, [[38.5, 21.5], [35.5, 23]], K, 1.8);
  dot(ctx, 27.5, 22.8, 1.1, K);
  dot(ctx, 36.5, 22.8, 1.1, K);
  line(ctx, [[29, 27], [35, 27]], "#8a6d3b", 1.6);
  // Oversized palm-strike hands, front and center.
  hariyamaHand(ctx, 13, 29, 1, OR, DOR);
  hariyamaHand(ctx, 51, 25, -1, OR, DOR);
}

// Waystone Idol (Ser of Courage deck): pale yellow crescent-moon body with crater
// ring markings, one large red eye with a vertical slit pupil inside
// a thick black ring, and a small pointed beak on the inner curve.
// Original orientation: crescent opening to the upper left.
function drawLunatone(ctx: Ctx, gold: boolean) {
  const Y = goldSwap(gold, "#e8d98a", "#e8b90f");
  const DY = goldSwap(gold, "#c9b45e", "#a87b0a");
  const LY = goldSwap(gold, "#f7eec0", "#fff3b0");
  const R = "#d93a3a";
  // Crescent body: outer arc bulging right, inner arc carving the
  // opening on the left, tips at upper-left and lower-left.
  const pts: Pt[] = [];
  for (let a = -135; a <= 135; a += 9) {
    const t = (a * Math.PI) / 180;
    pts.push([35 + 27 * Math.cos(t), 32 + 27 * Math.sin(t)]);
  }
  for (let a = 125; a >= -125; a -= 10) {
    const t = (a * Math.PI) / 180;
    pts.push([19 + 21.5 * Math.cos(t), 32 + 21.5 * Math.sin(t)]);
  }
  poly(ctx, pts, Y);
  // Shading along the outer edge + top highlight.
  arcLine(ctx, 35, 32, 24.5, -1.1, 1.1, DY, 3.4);
  arcLine(ctx, 35, 32, 25.5, -2.2, -1.2, LY, 3);
  // Crater ring markings.
  for (const [x, y, r] of [[48, 16, 3.4], [54, 42, 4], [42, 52, 3], [30, 55, 2.4]] as const) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.strokeStyle = DY;
    ctx.lineWidth = 1.6;
    ctx.stroke();
    dot(ctx, x - r * 0.3, y - r * 0.3, 0.8, LY);
  }
  // Beak-like protrusion on the inner curve, pointing into the opening.
  poly(ctx, [[34, 32], [17, 28.5], [19, 32], [17, 35.5]], Y);
  line(ctx, [[33, 32], [18, 32]], K, 1.8);
  // The eye: thick black ring, red iris, vertical slit pupil.
  ell(ctx, 42, 32, 10, 10, "#16213e");
  ell(ctx, 42, 32, 7, 7, R, null);
  ell(ctx, 44.5, 34.5, 4, 4, "#a31f2e", null);
  ctx.fillStyle = "#16213e";
  ctx.fillRect(40.8, 27.5, 2.4, 9);
  dot(ctx, 39.5, 28.5, 1.3, "#ffffff");
}

// Sunstone Idol (Waystone Idol's partner): round orange sun-rock body with small
// pale shards, eight large pale-yellow pointed rock spikes radiating
// around it, and pale-yellow eyes with black ring markings,
// horizontal black bands, and small red pupils. Original spike angle.
function drawSolrock(ctx: Ctx, gold: boolean) {
  const OR = goldSwap(gold, "#e07b2e", "#d9a514");
  const DOR = goldSwap(gold, "#b85a1e", "#8a6508");
  const PALE = goldSwap(gold, "#f2dc8a", "#ffe873");
  const DPALE = goldSwap(gold, "#d9b95e", "#e8c95a");
  const R = "#d93a3a";
  // Eight radiating rock spikes, offset angle, slight bend.
  for (let i = 0; i < 8; i++) {
    const t = ((i * 45 + 14) * Math.PI) / 180;
    const ux = Math.cos(t);
    const uy = Math.sin(t);
    const px = -uy;
    const py = ux;
    const base: Pt = [32 + 15 * ux, 32 + 15 * uy];
    const tip: Pt = [32 + 31 * ux + 2.5 * px, 32 + 31 * uy + 2.5 * py];
    poly(ctx, [
      [base[0] + 4.6 * px, base[1] + 4.6 * py],
      tip,
      [base[0] - 4.6 * px, base[1] - 4.6 * py],
      [32 + 10 * ux, 32 + 10 * uy],
    ], PALE);
    line(ctx, [[base[0], base[1]], tip], DPALE, 1.6);
  }
  // Round orange body.
  ell(ctx, 32, 32, 19, 19, OR);
  ell(ctx, 40, 38, 11, 12, DOR, null);
  ell(ctx, 25, 23, 7, 5, "#f09a4e", null);
  // Small pale rock shards on the surface.
  for (const [x, y, s] of [[27, 20, 3], [46, 24, 2.6], [24, 44, 2.8], [44, 46, 3.2], [32, 49, 2.2]] as const) {
    poly(ctx, [[x, y - s], [x + s, y + s * 0.6], [x - s * 0.7, y + s * 0.8]], PALE);
  }
  // Side eye (smaller, on the curve).
  ell(ctx, 20.5, 33, 4, 6.5, PALE);
  ctx.beginPath();
  ctx.ellipse(20.5, 33, 4, 6.5, 0, 0, Math.PI * 2);
  ctx.strokeStyle = K;
  ctx.lineWidth = 1.8;
  ctx.stroke();
  ctx.fillStyle = K;
  ctx.fillRect(16.8, 31.8, 7.4, 2.4);
  ctx.fillStyle = R;
  ctx.fillRect(19.6, 32.2, 1.8, 1.6);
  // Main eye: black ring with tick marks, horizontal band, red pupil.
  for (let i = 0; i < 8; i++) {
    const t = (i * Math.PI) / 4 + 0.4;
    line(ctx, [
      [38 + 7.6 * Math.cos(t), 33 + 7.6 * Math.sin(t)],
      [38 + 9.6 * Math.cos(t), 33 + 9.6 * Math.sin(t)],
    ], K, 1.8);
  }
  ell(ctx, 38, 33, 7.4, 7.4, PALE);
  ctx.beginPath();
  ctx.arc(38, 33, 7.4, 0, Math.PI * 2);
  ctx.strokeStyle = K;
  ctx.lineWidth = 2.2;
  ctx.stroke();
  ctx.fillStyle = K;
  ctx.fillRect(31, 31.6, 14, 2.8);
  ctx.fillStyle = R;
  ctx.fillRect(36.6, 32.1, 2.8, 1.8);
  dot(ctx, 34.5, 28.5, 1.1, "#ffffff");
}

// Stonewood Mimic (Ser of Courage deck): brown tree-trunk body with lighter spots,
// forked branch on top of the head, thin branch arms ending in three
// green spherical "leaf" balls each, dot eyes, straight mouth, and
// root-like feet in a waddling lean. Original pose.
function drawSudowoodo(ctx: Ctx, gold: boolean) {
  const BROWN = goldSwap(gold, "#a9743f", "#d9a514");
  const DBROWN = goldSwap(gold, "#7a4a21", "#8a6508");
  const LBROWN = goldSwap(gold, "#c98d54", "#ffe873");
  const GREEN = goldSwap(gold, "#2e9e5b", "#c9a83a");
  const DGREEN = goldSwap(gold, "#1c6b3a", "#8a6508");
  const LGREEN = "#7fd6a4";
  const ball = (x: number, y: number, r: number) => {
    ell(ctx, x, y, r, r, GREEN);
    ell(ctx, x + r * 0.35, y + r * 0.4, r * 0.55, r * 0.5, DGREEN, null);
    ell(ctx, x - r * 0.35, y - r * 0.4, r * 0.34, r * 0.3, LGREEN, null);
  };
  // Branch arms (behind the leaf balls).
  limb(ctx, [[27, 35], [15, 29]], DBROWN, 4.5);
  limb(ctx, [[38, 35], [50, 30]], DBROWN, 4.5);
  // Root-like feet, splayed in a waddle.
  poly(ctx, [[27, 52], [18, 58], [10, 60], [11, 63], [24, 62], [29, 57]], BROWN);
  poly(ctx, [[38, 52], [46, 58], [54, 60], [53, 63], [41, 62], [36, 57]], BROWN);
  line(ctx, [[16, 59], [15, 62]], DBROWN, 1.4);
  line(ctx, [[48, 59], [49, 62]], DBROWN, 1.4);
  // Trunk body, leaning slightly.
  poly(ctx, [[26, 17], [39, 16], [42, 34], [43, 54], [23, 54], [24, 34]], BROWN);
  poly(ctx, [[36, 16], [39, 16], [42, 34], [43, 54], [37, 54], [36, 34]], DBROWN, null);
  poly(ctx, [[26, 17], [29, 17], [28, 54], [23, 54], [24, 34]], LBROWN, null);
  // Lighter spots.
  for (const [x, y] of [[29, 38], [35, 44], [28, 48], [37, 35]] as const) {
    ell(ctx, x, y, 1.8, 2.6, "#f2dc8a", null);
  }
  // Forked branch on top of the head.
  limb(ctx, [[32, 17], [27, 9], [22, 5]], BROWN, 4.5);
  limb(ctx, [[32, 17], [37, 8], [42, 4]], BROWN, 4.5);
  dot(ctx, 21.5, 4.5, 2, LBROWN);
  dot(ctx, 42.5, 3.5, 2, LBROWN);
  // Dot eyes and straight mouth.
  dot(ctx, 29, 26, 1.5, K);
  dot(ctx, 36, 26, 1.5, K);
  line(ctx, [[28, 30.5], [37, 30.5]], K, 1.8);
  // Three green leaf balls per arm.
  ball(10, 21, 6.5);
  ball(17, 29, 6);
  ball(8, 34, 5.5);
  ball(54, 22, 6.5);
  ball(47, 31, 6);
  ball(56, 35, 5.5);
}

// Standing-Stone Warden (legacy card ID "aelder-0009"): trilithon stone arch on two
// pillar legs, one fist pumped higher than the other.
function drawStonjourner(ctx: Ctx, gold: boolean) {
  const STONE = goldSwap(gold, "#9aa79b", "#d9a514");
  const LSTONE = goldSwap(gold, "#c9d4c4", "#ffe873");
  const DSTONE = goldSwap(gold, "#67766a", "#8a6508");
  const MOSS = goldSwap(gold, "#5e7d5a", "#a8842a");
  const BROWN = goldSwap(gold, "#8a5a33", "#b8860f");
  const DBROWN = goldSwap(gold, "#6b4020", "#7a5a08");
  const PALE = "#f2ecd8";
  // Thin arms raised, left pumped higher (behind the fists).
  limb(ctx, [[14, 20], [8, 12]], DSTONE, 4.5);
  limb(ctx, [[50, 20], [56, 14]], DSTONE, 4.5);
  // Pillar legs with the arch gap between them.
  poly(ctx, [[10, 24], [27, 24], [28, 62], [7, 62], [8, 40]], STONE);
  poly(ctx, [[37, 24], [54, 24], [57, 40], [57, 62], [36, 62]], STONE);
  // Cel shade: light left faces, dark right faces.
  poly(ctx, [[10, 24], [15, 24], [14, 62], [7, 62], [8, 40]], LSTONE, null);
  poly(ctx, [[50, 24], [54, 24], [57, 40], [57, 62], [51, 62]], DSTONE, null);
  poly(ctx, [[23, 24], [27, 24], [28, 62], [24, 62]], DSTONE, null);
  // Brown lower legs with pale X markings.
  poly(ctx, [[8, 47], [28, 47], [28, 62], [7, 62]], BROWN);
  poly(ctx, [[36, 47], [57, 47], [57, 62], [36, 62]], BROWN);
  poly(ctx, [[50, 47], [57, 47], [57, 62], [51, 62]], DBROWN, null);
  for (const cx of [17.5, 46.5]) {
    line(ctx, [[cx - 4, 50], [cx + 4, 59]], PALE, 2.6);
    line(ctx, [[cx + 4, 50], [cx - 4, 59]], PALE, 2.6);
  }
  // Lintel across the top of the arch.
  poly(ctx, [[8, 26], [7, 18], [14, 13], [50, 13], [57, 18], [56, 26]], STONE);
  poly(ctx, [[8, 26], [7, 18], [14, 13], [24, 13], [22, 26]], LSTONE, null);
  poly(ctx, [[46, 13], [50, 13], [57, 18], [56, 26], [47, 26]], DSTONE, null);
  line(ctx, [[9, 26], [55, 26]], DSTONE, 1.4);
  // Mossy spots and stone flecks.
  for (const [x, y, r] of [[16, 33, 2.2], [45, 36, 2.6], [20, 42, 1.8], [41, 29, 1.6], [30, 18, 2], [52, 42, 1.8]] as const) {
    ell(ctx, x, y, r, r * 0.75, MOSS, null);
  }
  for (const [x, y] of [[24, 37], [39, 43], [13, 20]] as const) dot(ctx, x, y, 1.1, DSTONE);
  // Small head mound on top of the arch, pale rectangular eyes.
  poly(ctx, [[25, 14], [27, 7], [37, 7], [39, 14]], STONE);
  poly(ctx, [[25, 14], [27, 7], [31, 7], [30, 14]], LSTONE, null);
  ctx.fillStyle = PALE;
  ctx.fillRect(28.5, 9.5, 2.4, 3.4);
  ctx.fillRect(33.5, 9.5, 2.4, 3.4);
  ctx.strokeStyle = K;
  ctx.lineWidth = 0.8;
  ctx.strokeRect(28.5, 9.5, 2.4, 3.4);
  ctx.strokeRect(33.5, 9.5, 2.4, 3.4);
  line(ctx, [[30.5, 12.5], [33.5, 12.5]], K, 1.2);
  // Round rock fists.
  ell(ctx, 7, 7, 6, 5.5, STONE);
  ell(ctx, 5, 5, 2.6, 2.2, LSTONE, null);
  ell(ctx, 9.5, 9.5, 2.4, 2, DSTONE, null);
  ell(ctx, 57, 11, 6, 5.5, STONE);
  ell(ctx, 55, 9, 2.6, 2.2, LSTONE, null);
  ell(ctx, 59.5, 13.5, 2.4, 2, DSTONE, null);
}

function drawPixieQueen(ctx: Ctx, gold: boolean) {
  const G = goldSwap(gold, "#2e9e5b", "#d9a514");
  const DG = goldSwap(gold, "#1c6b3a", "#8a6508");
  const LG = goldSwap(gold, "#7fd6a4", "#ffe873");
  const W = goldSwap(gold, "#fdfdf8", "#fff8d6");
  const SW = goldSwap(gold, "#dfe6d8", "#f0dc9a");
  const R = "#d93a3a";
  limb(ctx, [[20, 20], [12, 25], [8, 31]], G, 4); // glove arms
  limb(ctx, [[28, 20], [36, 24], [41, 29]], G, 4);
  ell(ctx, 7.5, 32.5, 3.5, 3.5, G);
  ell(ctx, 41.5, 30.5, 3.5, 3.5, G);
  poly(ctx, [[20, 21], [28, 21], [34, 32], [42, 44], [6, 44], [13, 32]], W); // gown
  poly(ctx, [[28, 21], [34, 32], [42, 44], [30, 44], [27, 30]], SW, null);
  poly(ctx, [[20, 21], [17, 32], [12, 44], [6, 44], [13, 32]], goldSwap(gold, "#eef2e6", "#fff3b0"), null);
  for (const x of [16, 24, 32]) line(ctx, [[x, 28], [x - 2, 43]], goldSwap(gold, "#b9c4b2", "#c9a83a"), 1);
  poly(ctx, [[6, 44], [42, 44], [40, 47], [8, 47]], G); // green underside
  poly(ctx, [[14, 47], [20, 44], [24, 47]], DG, null);
  poly(ctx, [[28, 47], [34, 44], [38, 47]], DG, null);
  poly(ctx, [[20, 15], [28, 15], [29, 23], [19, 23]], W); // torso
  poly(ctx, [[24, 16], [27, 20], [24, 24], [21, 20]], R); // chest horn
  poly(ctx, [[24, 16], [27, 20], [24, 20]], "#f28b8b", null);
  ell(ctx, 24, 10, 7, 7, W); // head
  poly(ctx, [[16, 10], [16, 4], [24, 1], [32, 4], [32, 10], [28, 6], [24, 8], [20, 6]], G); // hair
  poly(ctx, [[24, 4], [21, 9], [27, 9]], G, null);
  poly(ctx, [[16, 8], [13, 14], [15, 19], [18, 14]], G);
  poly(ctx, [[32, 8], [35, 14], [33, 19], [30, 14]], G);
  ell(ctx, 22, 4, 4, 1.8, LG, null);
  dot(ctx, 15, 18.5, 1.8, DG);
  dot(ctx, 33, 18.5, 1.8, DG);
  // Pixie Queen's eyes are solid red ovals.
  ell(ctx, 21.5, 12, 1.6, 2.4, R, null);
  ell(ctx, 26.5, 12, 1.6, 2.4, R, null);
  dot(ctx, 21, 10.8, 0.6, "#ffffff");
  dot(ctx, 26, 10.8, 0.6, "#ffffff");
  line(ctx, [[23, 15.5], [25, 15.5]], "#c98a94", 1);
  dot(ctx, 19, 14.5, 0.9, "#f6c9d4");
  dot(ctx, 29, 14.5, 0.9, "#f6c9d4");
}

function drawWhiteWyrm(ctx: Ctx, gold: boolean) {
  const N = goldSwap(gold, "#343a47", "#c9930a");
  const LN = goldSwap(gold, "#6b7488", "#ffe873");
  const BL = goldSwap(gold, "#7fd4f7", "#fff3b0");
  const DB = goldSwap(gold, "#2e9fd8", "#e8b90f");
  const R = "#d93a3a";
  poly(ctx, [[20, 21], [2, 2], [1, 13], [7, 12], [6, 20], [12, 17], [13, 25], [20, 25]], N); // wings
  poly(ctx, [[18, 20], [6, 7], [5, 14], [10, 13], [10, 19], [14, 18]], DB, null);
  poly(ctx, [[29, 19], [45, 1], [47, 11], [41, 10], [43, 18], [36, 15], [35, 23], [29, 23]], N);
  poly(ctx, [[31, 18], [42, 6], [43, 12], [38, 11], [38, 17], [34, 16]], DB, null);
  limb(ctx, [[20, 34], [10, 40], [6, 44]], N, 6); // tail
  poly(ctx, [[6, 44], [1, 40], [3, 35], [7, 39], [10, 35], [10, 42]], BL); // blue tail flame
  poly(ctx, [[5, 42], [3, 38], [7, 40]], DB, null);
  limb(ctx, [[21, 33], [16, 40], [15, 45]], N, 6); // legs
  limb(ctx, [[28, 33], [34, 39], [36, 44]], N, 6);
  for (const [x, y] of [[13, 45], [35, 44]] as Pt[]) {
    poly(ctx, [[x, y], [x - 3, y + 2], [x + 1, y + 2]], "#ffffff");
    poly(ctx, [[x + 3, y], [x + 2, y + 3], [x + 6, y + 1]], "#ffffff");
  }
  ell(ctx, 24.5, 27.5, 7.5, 9.5, N); // torso
  ell(ctx, 25, 29, 5, 7, BL); // belly
  for (const y of [26, 30, 34]) line(ctx, [[21, y], [29, y]], DB, 1);
  ell(ctx, 22, 21.5, 3, 2.4, LN, null);
  limb(ctx, [[19, 23], [12, 28], [10, 33]], N, 5); // arms
  limb(ctx, [[30, 23], [37, 27], [39, 32]], N, 5);
  for (const [x, y] of [[10, 33], [39, 32]] as Pt[]) {
    poly(ctx, [[x, y], [x - 3, y + 3], [x, y + 3]], "#ffffff");
    poly(ctx, [[x + 2, y], [x + 2, y + 4], [x + 5, y + 2]], "#ffffff");
  }
  poly(ctx, [[18, 20], [14, 15], [21, 17]], N); // shoulder spikes
  poly(ctx, [[31, 20], [35, 15], [28, 17]], N);
  limb(ctx, [[27, 20], [31, 15]], N, 7); // neck
  ell(ctx, 33.5, 11, 6.5, 6, N); // head
  poly(ctx, [[35, 10], [45, 11], [44, 15], [35, 15]], N); // snout
  poly(ctx, [[36, 15], [43, 15], [42, 18], [36, 17]], "#8a2a35", null); // mouth
  for (const x of [38, 41]) poly(ctx, [[x, 15], [x + 1, 17], [x + 2, 15]], "#ffffff", null);
  poly(ctx, [[29, 6], [25, 1], [33, 4]], N); // horns
  poly(ctx, [[34, 5], [33, 0], [38, 4]], N);
  eye(ctx, 33.5, 9.5, R);
  dot(ctx, 43, 12, 0.9, K);
  poly(ctx, [[44, 12], [48, 9], [47, 13], [48, 16], [43, 15]], BL); // mouth flame wisps
  poly(ctx, [[36, 17], [34, 21], [38, 19]], BL, null);
}

function drawPreset1(ctx: Ctx, gold: boolean) {
  const B = goldSwap(gold, "#2f6fd0", "#d9a514");
  const DB = goldSwap(gold, "#1d4480", "#8a6508");
  const LB = goldSwap(gold, "#8fc0f5", "#ffe873");
  const CR = goldSwap(gold, "#f7e8c3", "#fff3b0");
  const R = "#e0506b";
  const DR = "#b02a44";
  const T = goldSwap(gold, "#7ce7ff", "#fff3b0");
  // Water shuriken, mid-throw.
  const cx = 41;
  const cy = 7;
  for (let a = 0; a < 4; a++) {
    const ang = (a * Math.PI) / 2 + 0.4;
    poly(ctx, [
      [cx + 2.6 * Math.cos(ang + 0.9), cy + 2.6 * Math.sin(ang + 0.9)],
      [cx + 7 * Math.cos(ang), cy + 7 * Math.sin(ang)],
      [cx + 2.6 * Math.cos(ang - 0.9), cy + 2.6 * Math.sin(ang - 0.9)],
    ], T);
  }
  dot(ctx, cx, cy, 1.6, "#ffffff");
  limb(ctx, [[16, 24], [8, 28], [5, 34]], B, 5); // back arm
  ell(ctx, 5, 35.5, 4, 3.5, B);
  limb(ctx, [[24, 33], [33, 36], [39, 39]], DB, 6); // extended leg
  poly(ctx, [[38, 37], [47, 38], [46, 42], [38, 42]], B); // webbed foot
  line(ctx, [[43, 38], [43, 42]], DB, 1);
  limb(ctx, [[19, 34], [13, 40], [10, 44]], B, 6); // bent leg
  poly(ctx, [[4, 43], [14, 43], [14, 47], [4, 47]], B);
  line(ctx, [[8, 43], [8, 47]], DB, 1);
  poly(ctx, [[15, 20], [26, 20], [28, 30], [24, 36], [17, 36], [13, 28]], B); // torso
  ell(ctx, 21, 29, 5, 6, CR);
  poly(ctx, [[24, 20], [28, 30], [24, 36], [23, 26]], goldSwap(gold, "#dec493", "#e8c95a"), null);
  limb(ctx, [[25, 22], [32, 16], [37, 11]], B, 5); // throwing arm
  ell(ctx, 37.5, 10.5, 3.5, 3.5, B);
  // Tongue scarf flowing behind the throw.
  poly(ctx, [[20, 17], [30, 12], [43, 13], [45, 17], [32, 18], [22, 20]], R);
  poly(ctx, [[30, 12], [43, 13], [41, 15], [30, 15]], "#f28ba0", null);
  line(ctx, [[22, 19.5], [34, 17.5], [44, 16.5]], DR, 1);
  poly(ctx, [[13, 10], [10, 3], [17, 7]], B); // fin ears
  poly(ctx, [[22, 7], [26, 1], [27, 9]], B);
  poly(ctx, [[13, 8], [12, 5], [15, 7]], LB, null);
  poly(ctx, [[23, 6], [25, 3], [25, 7]], LB, null);
  ell(ctx, 19.5, 14, 8.5, 7, B); // head
  ell(ctx, 17, 10, 4, 2.2, LB, null);
  eye(ctx, 15, 14, "#d93a3a");
  eye(ctx, 24, 14, "#d93a3a");
  line(ctx, [[17, 19], [22, 19]], DB, 1);
  poly(ctx, [[13, 19], [27, 19], [26, 23], [14, 23]], R); // scarf wrap
  line(ctx, [[14, 22], [26, 22]], DR, 1);
}

const SPRITE_DRAW: Record<string, (ctx: Ctx, gold: boolean) => void> = {
  "aelder-0001": drawRiolu,
  "aelder-0004": drawMakuhita,
  "aelder-0005": drawHariyama,
  "aelder-0006": drawLunatone,
  "aelder-0007": drawSolrock,
  "aelder-0008": drawSudowoodo,
  "aelder-0009": drawStonjourner, // Standing-Stone Warden, legacy ID kept for saves
  "aelder-0002": drawAscendedSer,
  "aelder-0003": drawAscendedPreset2,
  "aelder-0012": drawPixieQueen,
  "aelder-0020": drawWhiteWyrm,
  "aelder-0052": drawPreset1,
};

export const SPRITE_IDS = Object.keys(SPRITE_DRAW);

export function hasSpriteArt(cardId: string): boolean {
  return (CARD_MAP[cardId]?.baseId ?? cardId) in SPRITE_DRAW;
}

// The Ser of Courage line is drawn on a larger 64x64 canvas for cleaner detail.
const SPRITE_GRID: Record<string, number> = {
  "aelder-0001": 64,
  "aelder-0004": 64,
  "aelder-0005": 64,
  "aelder-0006": 64,
  "aelder-0007": 64,
  "aelder-0008": 64,
  "aelder-0009": 64,
  "aelder-0002": 64,
  "aelder-0003": 64,
};

const BACKDROPS: Record<string, [string, string]> = {
  "aelder-0001": ["#cdeffd", "#7ec8f7"],
  "aelder-0004": ["#fdf0c0", "#e8c95a"],
  "aelder-0005": ["#f7d9a8", "#d98a4b"],
  "aelder-0006": ["#2b3358", "#5e6bb0"],
  "aelder-0007": ["#f7d9a8", "#e07b2e"],
  "aelder-0008": ["#d8f3c8", "#7fb069"],
  "aelder-0009": ["#e8e4d0", "#a8a888"],
  "aelder-0002": ["#f7d9a8", "#e8a35c"],
  "aelder-0003": ["#c8f2f0", "#3d8b96"],
  "aelder-0012": ["#e6d7f7", "#b794e0"],
  "aelder-0020": ["#f7c4a8", "#e0684a"],
  "aelder-0052": ["#bfe6f7", "#5aa9d6"],
};

export function SpritePortrait({ cardId, size = 64, backdrop = true, label }: {
  cardId: string; size?: number; backdrop?: boolean; label?: string;
}) {
  const base = CARD_MAP[cardId]?.baseId ?? cardId;
  const gold = !!CARD_MAP[cardId]?.gold;
  const grid = SPRITE_GRID[base] ?? 48;
  const ref = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    const canvas = ref.current;
    const draw = SPRITE_DRAW[base];
    if (!canvas || !draw) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, grid, grid);
    draw(ctx, gold);
  }, [base, gold, grid]);
  const [top, bottom] = BACKDROPS[base] ?? ["#dfe6f2", "#a8b8d0"];
  const canvas = (
    <canvas
      ref={ref}
      width={grid}
      height={grid}
      role="img"
      aria-label={label ?? `${base.replace(/-/g, " ")} pixel sprite`}
      style={{ width: size, height: size, imageRendering: "pixelated", display: "block" }}
    />
  );
  if (!backdrop) return canvas;
  return (
    <span
      style={{
        position: "relative",
        display: "inline-flex",
        width: size,
        height: size,
        borderRadius: Math.max(4, size * 0.08),
        overflow: "hidden",
        flex: "0 0 auto",
        background: gold
          ? "linear-gradient(180deg,#fff3b0,#e8b90f)"
          : `linear-gradient(180deg, ${top}, ${bottom})`,
      }}
    >
      {/* pixel dot pattern + soft ground shadow, Gen 5 battle style */}
      <span aria-hidden="true" style={{
        position: "absolute", inset: 0,
        backgroundImage: "radial-gradient(rgba(255,255,255,.35) 1px, transparent 1.4px)",
        backgroundSize: `${Math.max(6, size / 8)}px ${Math.max(6, size / 8)}px`,
      }} />
      <span aria-hidden="true" style={{
        position: "absolute", left: "14%", right: "14%", bottom: "4%", height: "9%",
        borderRadius: "50%", background: "rgba(20,26,48,.28)",
      }} />
      <span style={{ position: "relative" }}>{canvas}</span>
    </span>
  );
}


// The retired first Ascended Ser of Courage sprite, gallery comparison only.
export function LegacySerPortrait({ size = 64 }: { size?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, 48, 48);
    drawSerLegacy(ctx, false);
  }, []);
  return (
    <span style={{
      position: "relative", display: "inline-flex", width: size, height: size,
      borderRadius: Math.max(4, size * 0.08), overflow: "hidden", flex: "0 0 auto",
      background: "linear-gradient(180deg, #e8e3d3, #b8b0a0)", filter: "grayscale(.45)",
    }}>
      <canvas ref={ref} width={48} height={48} role="img"
        aria-label="Retired first Ser of Courage pixel sprite"
        style={{ width: size, height: size, imageRendering: "pixelated", display: "block" }} />
    </span>
  );
}

// ---------- Chibi NPC sprites (same pixel language) ----------

export type NpcKind = "player" | "professor" | "fern" | "skyler" | "milo" | "marina" | "reef" | "coralie" | "pearl" | "wren" | "pell" | "bram" | "aya" | "serene" | "kaito" | "pippa" | "dario" | "juno" | "aurelia" | "sasha" | "tess" | "hollis" | "sable" | "opal" | "kade";

function drawNpc(ctx: Ctx, kind: NpcKind) {
  const skin = "#f6c89f";
  const palettes: Record<NpcKind, { hair: string; top: string; bottom: string; accent: string }> = {
    player: { hair: "#5a3a22", top: "#2f6fd0", bottom: "#33415c", accent: "#d93a3a" },
    professor: { hair: "#cfd8e3", top: "#fdfdf8", bottom: "#7a5a3a", accent: "#2e9e8b" },
    fern: { hair: "#2e9e5b", top: "#f7e8c3", bottom: "#5a7a3a", accent: "#2e9e5b" },
    skyler: { hair: "#2b2f4a", top: "#3a3f66", bottom: "#23263f", accent: "#ffd60a" },
    milo: { hair: "#e85d04", top: "#4361ee", bottom: "#6a4c93", accent: "#ffd60a" },
    marina: { hair: "#1565c0", top: "#ffffff", bottom: "#2e9fd8", accent: "#ef476f" },
    reef: { hair: "#0d3b66", top: "#1c6b5e", bottom: "#33415c", accent: "#ffd60a" },
    coralie: { hair: "#ef476f", top: "#1565c0", bottom: "#0d3b66", accent: "#ffd60a" },
    pearl: { hair: "#e8e3d8", top: "#c1121f", bottom: "#33415c", accent: "#ffd60a" },
    wren: { hair: "#7b2ff7", top: "#e6dcff", bottom: "#5a4a8a", accent: "#ef6aa5" },
    pell: { hair: "#3a2a1a", top: "#fdf6df", bottom: "#4361ee", accent: "#7b2ff7" },
    bram: { hair: "#241a12", top: "#b5651d", bottom: "#5a4632", accent: "#ffd60a" },
    aya: { hair: "#c1121f", top: "#f4842c", bottom: "#7a3b1d", accent: "#fdf6df" },
    serene: { hair: "#e6dcff", top: "#7b2ff7", bottom: "#3a0ca3", accent: "#ffd60a" },
    kaito: { hair: "#1b2340", top: "#d95d39", bottom: "#33415c", accent: "#ffd60a" },
    pippa: { hair: "#f4842c", top: "#fdf6df", bottom: "#2e86de", accent: "#e4572e" },
    dario: { hair: "#241a12", top: "#5a4632", bottom: "#3b2f2f", accent: "#f4842c" },
    juno: { hair: "#c1121f", top: "#1b2340", bottom: "#33415c", accent: "#ffd60a" },
    aurelia: { hair: "#8d99ae", top: "#3b3b3b", bottom: "#2b2b2b", accent: "#e4572e" },
    sasha: { hair: "#c1121f", top: "#e4572e", bottom: "#3b2f2f", accent: "#ffd60a" },
    tess: { hair: "#f2c418", top: "#33415c", bottom: "#f2c418", accent: "#ffffff" },
    hollis: { hair: "#8a5a3b", top: "#d8d3c3", bottom: "#5a7a3a", accent: "#2e86de" },
    sable: { hair: "#241a3a", top: "#3b3b58", bottom: "#1b2340", accent: "#a55eea" },
    opal: { hair: "#ef6aa5", top: "#e6dcff", bottom: "#7b2ff7", accent: "#ffffff" },
    kade: { hair: "#3a2a1a", top: "#c96f2e", bottom: "#33415c", accent: "#fdf6df" },
  };
  const p = palettes[kind];
  if (kind === "skyler") poly(ctx, [[9, 16], [23, 16], [26, 34], [6, 34]], "#5e3a8c"); // cape
  if (kind === "coralie") poly(ctx, [[9, 16], [23, 16], [26, 34], [6, 34]], "#0d3b66"); // tide cloak
  if (kind === "serene") poly(ctx, [[9, 16], [23, 16], [26, 34], [6, 34]], "#3a0ca3"); // meditation robe
  if (kind === "kaito") poly(ctx, [[9, 16], [23, 16], [25, 34], [7, 34]], "#7a3b1d"); // dojo gi drape
  if (kind === "aurelia") poly(ctx, [[9, 16], [23, 16], [26, 34], [6, 34]], "#2b2b2b"); // soot-grey flight coat
  // legs + shoes
  limb(ctx, [[14, 27], [13, 33]], p.bottom, 4);
  limb(ctx, [[18, 27], [19, 33]], p.bottom, 4);
  const npcShoe = kind === "player" ? "#d93a3a" : "#4a3220";
  ell(ctx, 12.5, 34, 3, 1.6, npcShoe);
  ell(ctx, 19.5, 34, 3, 1.6, npcShoe);
  for (const shoeX of [12.5, 19.5]) {
    line(ctx, [[shoeX - 2.4, 35.05], [shoeX + 2.4, 35.05]],
      shadeHex(npcShoe, 0.6), 0.9);
    line(ctx, [[shoeX - 0.8, 33.1], [shoeX - 0.1, 33.7]], "#f8f7ee", 0.75);
    line(ctx, [[shoeX - 1.6, 32.1], [shoeX + 1.6, 32.1]],
      shadeHex(p.bottom, 0.72), 1.2);
  }
  // arms
  limb(ctx, [[11, 19], [7, 25]], p.top, 4);
  limb(ctx, [[21, 19], [25, 24]], p.top, 4);
  line(ctx, [[8.2, 23.2], [7.6, 24.4]], p.accent, 3.9);
  line(ctx, [[23.8, 22.6], [24.6, 23.7]], p.accent, 3.9);
  dot(ctx, 7, 26, 1.8, skin);
  dot(ctx, 25.5, 25, 1.8, skin);
  // body
  poly(ctx, [[11, 17], [21, 17], [22, 28], [10, 28]], p.top);
  if (kind === "player") {
    poly(ctx, [[14, 17], [18, 17], [18, 28], [14, 28]], "#ffffff", null);
    line(ctx, [[11, 18], [21, 26]], "#8a5a33", 2); // bag strap
  }
  if (kind === "professor") {
    poly(ctx, [[14, 17], [18, 17], [17, 28], [15, 28]], p.accent, null);
    ctx.fillStyle = "#d93a3a";
    ctx.fillRect(23, 22, 5, 6); // book
    ctx.strokeStyle = K;
    ctx.lineWidth = 1;
    ctx.strokeRect(23, 22, 5, 6);
  }
  if (kind === "fern") {
    poly(ctx, [[13, 19], [19, 19], [20, 28], [12, 28]], p.accent); // apron
    dot(ctx, 16, 23, 1.6, "#ffd60a");
  }
  if (kind === "milo") {
    poly(ctx, [[11, 21], [21, 21], [21, 24], [11, 24]], p.accent, null); // belt stripe
    dot(ctx, 16, 19, 1.8, "#ffffff");
  }
  if (kind === "skyler" || kind === "coralie" || kind === "serene" || kind === "kaito" || kind === "aurelia") {
    poly(ctx, [[14, 17], [18, 17], [16, 22]], "#ffffff", null);
    dot(ctx, 16, 23, 2.2, p.accent); // medal
    dot(ctx, 16, 23, 1.1, kind === "coralie" ? "#2e9fd8" : kind === "serene" ? "#7b2ff7" : kind === "kaito" ? "#d95d39" : kind === "aurelia" ? "#e4572e" : "#2e9e5b");
  }
  if (kind === "marina") {
    poly(ctx, [[11, 21], [21, 21], [21, 24], [11, 24]], p.accent, null); // sash
    dot(ctx, 16, 19, 1.8, "#2e9fd8"); // wave gem
  }
  if (kind === "reef") {
    poly(ctx, [[13, 19], [19, 19], [20, 28], [12, 28]], "#0d3b66"); // wetsuit panel
    dot(ctx, 16, 23, 1.6, p.accent);
  }
  if (kind === "wren" || kind === "pell" || kind === "bram" || kind === "aya") {
    poly(ctx, [[11, 22], [21, 22], [21, 25], [11, 25]], p.accent, null); // Stillfist sash
    dot(ctx, 16, 19, 1.7, "#ffffff");
  }
  if (kind === "sasha" || kind === "tess" || kind === "hollis" || kind === "sable" || kind === "opal" || kind === "kade") {
    poly(ctx, [[11, 22], [21, 22], [21, 25], [11, 25]], p.accent, null); // island battler sash
    dot(ctx, 16, 19, 1.7, "#ffffff");
  }
  if (kind === "pippa" || kind === "dario" || kind === "juno") {
    poly(ctx, [[11, 22], [21, 22], [21, 25], [11, 25]], p.accent, null); // Ashenmere Heights sash
    dot(ctx, 16, 19, 1.7, "#ffffff");
  }
  if (kind === "aurelia") {
    poly(ctx, [[12, 16], [20, 16], [21, 20], [11, 20]], "#e4572e", null); // orange scarf
    line(ctx, [[12.4, 18.6], [20.6, 18.6]], "#b85a28", 0.9);
  }
  // Shared outfit detail: side shading, collar, belt + buckle, pockets.
  poly(ctx, [[19.4, 17], [21, 17], [22, 28], [20.4, 28]],
    shadeHex(p.top, 0.82), null);
  poly(ctx, [[13.4, 17.1], [18.6, 17.1], [16, 19.3]], p.accent, null);
  poly(ctx, [[14.2, 17.1], [17.8, 17.1], [16, 18.7]], "#f8f7ee", null);
  poly(ctx, [[10.2, 26.5], [21.8, 26.5], [22, 27.8], [10, 27.8]],
    shadeHex(p.accent, 0.74), null);
  ctx.fillStyle = "#ffd60a";
  ctx.fillRect(15, 26.65, 2, 1);
  if (kind !== "fern" && kind !== "reef") {
    for (const px of [12.9, 19.1]) {
      poly(ctx, [[px - 1.35, 23.5], [px + 1.35, 23.5], [px + 1.25, 26.2],
        [px - 1.25, 26.2]], shadeHex(p.top, 0.8), null);
      dot(ctx, px, 24.7, 0.42, "#ffd60a");
    }
  }
  if (kind === "fern") {
    poly(ctx, [[13.6, 23.4], [18.4, 23.4], [18.2, 26.2], [13.8, 26.2]],
      shadeHex(p.accent, 0.8), null); // apron pocket
    line(ctx, [[13.6, 24.3], [18.4, 24.3]], "#f7e8c3", 0.8);
  }
  if (kind === "professor") {
    line(ctx, [[24.2, 23], [26.8, 23]], "#f8f7ee", 0.9); // book pages
    line(ctx, [[24.2, 24.6], [26.8, 24.6]], "#f8f7ee", 0.9);
    dot(ctx, 19.6, 20.4, 0.7, "#ffd60a"); // coat pin
  }
  // head
  ell(ctx, 9.4, 11.1, 1.1, 1.45, skin);
  ell(ctx, 22.6, 11.1, 1.1, 1.45, skin);
  ell(ctx, 16, 10, 7, 6.5, skin);
  ell(ctx, 13.5, 10.5, 1.15, 1.4, "#ffffff", null);
  ell(ctx, 18.5, 10.5, 1.15, 1.4, "#ffffff", null);
  dot(ctx, 13.5, 10.6, 0.9, K);
  dot(ctx, 18.5, 10.6, 0.9, K);
  dot(ctx, 13.8, 10.1, 0.35, "#ffffff");
  dot(ctx, 18.8, 10.1, 0.35, "#ffffff");
  line(ctx, [[12.5, 8.4], [14.6, 8.2]], shadeHex(p.hair, 0.85), 0.85);
  line(ctx, [[17.4, 8.2], [19.5, 8.4]], shadeHex(p.hair, 0.85), 0.85);
  line(ctx, [[16.3, 11.6], [15.8, 12.2]], shadeHex(skin, 0.85), 0.8);
  arcLine(ctx, 16, 12.8, 1.4, Math.PI * 0.22, Math.PI * 0.78, "#b06a4a", 1);
  ell(ctx, 11.5, 12.5, 1.2, 0.78, "#f2a7a7", null);
  ell(ctx, 20.5, 12.5, 1.2, 0.78, "#f2a7a7", null);
  if (kind === "player") {
    poly(ctx, [[9, 8], [10, 3], [22, 3], [23, 8]], "#d93a3a"); // cap
    poly(ctx, [[14, 3], [18, 3], [18, 8], [14, 8]], "#ffffff", null);
    poly(ctx, [[8, 8], [24, 8], [25, 10], [7, 10]], "#b02a44"); // brim
    poly(ctx, [[9, 10], [9, 15], [11, 13]], p.hair, null);
    poly(ctx, [[23, 10], [23, 15], [21, 13]], p.hair, null);
  } else if (kind === "professor") {
    poly(ctx, [[9, 9], [10, 3], [22, 3], [23, 9], [19, 6], [13, 6]], p.hair);
    poly(ctx, [[9, 9], [8, 15], [11, 13]], p.hair);
    poly(ctx, [[23, 9], [24, 15], [21, 13]], p.hair);
    ctx.strokeStyle = K; // glasses
    ctx.lineWidth = 0.9;
    ctx.strokeRect(11, 8.6, 4.4, 3.6);
    ctx.strokeRect(16.6, 8.6, 4.4, 3.6);
    line(ctx, [[15.4, 10], [16.6, 10]], K, 0.9);
    line(ctx, [[11, 9.4], [9.6, 10.2]], K, 0.85);
    line(ctx, [[21, 9.4], [22.4, 10.2]], K, 0.85);
    line(ctx, [[11.8, 11.4], [12.9, 9.8]], "rgba(255,255,255,.45)", 0.7);
    line(ctx, [[17.4, 11.4], [18.5, 9.8]], "rgba(255,255,255,.45)", 0.7);
  } else if (kind === "fern") {
    poly(ctx, [[9, 10], [9, 4], [23, 4], [23, 10], [19, 6], [13, 6]], p.hair);
    poly(ctx, [[9, 9], [8, 17], [11, 15]], p.hair);
    poly(ctx, [[23, 9], [24, 17], [21, 15]], p.hair);
    dot(ctx, 16, 2.5, 2.6, p.hair); // bun
    poly(ctx, [[18, 1], [23, 0], [20, 4]], "#7fd6a4"); // leaf
  } else if (kind === "milo") {
    poly(ctx, [[9, 9], [9, 5], [12, 1.4], [14.4, 4.6], [17, 1], [19, 4.6], [22.4, 2.4], [23, 9], [19, 6.4], [13, 6.4]], p.hair); // spiky hair
    poly(ctx, [[8.8, 7.6], [23.2, 7.6], [23.2, 9.6], [8.8, 9.6]], p.accent, null); // headband
  } else if (kind === "marina" || kind === "coralie" || kind === "pearl" || kind === "wren" || kind === "serene" || kind === "pippa" || kind === "aurelia" || kind === "sasha" || kind === "sable" || kind === "opal") {
    poly(ctx, [[9, 10], [9, 4], [23, 4], [23, 10], [19, 6], [13, 6]], p.hair);
    poly(ctx, [[9, 9], [7, 20], [11, 17]], p.hair); // long wave hair
    poly(ctx, [[23, 9], [25, 20], [21, 17]], p.hair);
    dot(ctx, 21, 4, 2.2, "#ffd60a"); // shell clip
    dot(ctx, 21, 4, 1, "#ef476f");
  } else if (kind === "reef" || kind === "aya" || kind === "kaito" || kind === "juno" || kind === "tess" || kind === "kade") {
    poly(ctx, [[9, 9], [10, 3], [22, 3], [23, 9], [19, 6], [13, 6]], p.hair);
    poly(ctx, [[8.8, 7.6], [23.2, 7.6], [23.2, 9.6], [8.8, 9.6]], "#2e9fd8", null); // swim band
  } else {
    poly(ctx, [[9, 11], [9, 3], [20, 2], [24, 6], [23, 12], [19, 6], [12, 7]], p.hair); // swept hair
    poly(ctx, [[9, 10], [8, 16], [11, 14]], p.hair);
    poly(ctx, [[20, 2], [26, 4], [22, 7]], p.hair);
  }
  // Hair shading/strands + headwear detail, inside the silhouettes.
  if (kind === "player") {
    dot(ctx, 16, 5.5, 1.25, "#d93a3a"); // cap logo
    dot(ctx, 16, 5.5, 0.6, "#ffffff");
    line(ctx, [[8.4, 9.4], [24.4, 9.4]], "#8a2438", 0.9); // brim underside
  } else if (kind === "fern") {
    arcLine(ctx, 16, 2.5, 1.7, Math.PI * 0.9, Math.PI * 2.25,
      shadeHex(p.hair, 0.72), 0.9); // bun swirl
    line(ctx, [[18.6, 2.6], [22, 0.8]], "#1c6b3a", 0.8); // leaf vein
    line(ctx, [[10.2, 8], [9.6, 15.4]], shadeHex(p.hair, 1.25), 0.85);
    line(ctx, [[21.8, 8], [22.4, 15.4]], shadeHex(p.hair, 1.25), 0.85);
  } else if (kind === "milo") {
    for (const rx of [11, 13.6, 16.2, 18.8, 21.4]) {
      line(ctx, [[rx, 7.8], [rx, 9.4]], shadeHex(p.accent, 0.78), 0.75);
    }
    line(ctx, [[12, 4.6], [12.4, 2.6]], shadeHex(p.hair, 1.25), 0.95);
    line(ctx, [[17, 4.4], [17.2, 2.2]], shadeHex(p.hair, 1.25), 0.95);
  } else {
    arcLine(ctx, 15, 7.4, 3.6, Math.PI * 1.12, Math.PI * 1.78,
      shadeHex(p.hair, 1.22), 1.05);
    line(ctx, [[10.2, 7.8], [9.8, 14.6]], shadeHex(p.hair, 1.22), 0.85);
    line(ctx, [[21.8, 7.8], [22.2, 14.6]], shadeHex(p.hair, 1.22), 0.85);
    line(ctx, [[11.3, 7.4], [11, 13.8]], shadeHex(p.hair, 0.74), 0.8);
    line(ctx, [[20.7, 7.4], [21, 13.8]], shadeHex(p.hair, 0.74), 0.8);
  }
}

export function NpcSprite({ kind, size = 48, label }: { kind: NpcKind; size?: number; label?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, 32, 36);
    drawNpc(ctx, kind);
  }, [kind]);
  return (
    <canvas
      ref={ref}
      width={32}
      height={36}
      role="img"
      aria-label={label ?? `${kind} pixel sprite`}
      style={{ width: size, height: (size * 36) / 32, imageRendering: "pixelated", display: "block", flex: "0 0 auto" }}
    />
  );
}

// ---------- Pixel icons & scenery (SVG, stepped edges) ----------

export type IconKind = "medal" | "trophy" | "pack" | "cards" | "leaf" | "wave" | "lock" | "star" | "ball" | "flask" | "book" | "sparkle" | "swords" | "gear" | "coin";

export function PixelIcon({ kind, size = 20 }: { kind: IconKind; size?: number }) {
  const common = {
    width: size, height: size, viewBox: "0 0 24 24", role: "img" as const,
    "aria-label": kind, style: { imageRendering: "pixelated" as const, flex: "0 0 auto" as const },
  };
  switch (kind) {
    case "medal":
      return (<svg {...common}><polygon points="7,2 11,2 12,8 9,8" fill="#d93a3a" stroke={K} /><polygon points="17,2 13,2 12,8 15,8" fill="#2f6fd0" stroke={K} /><circle cx="12" cy="15" r="7" fill="#ffd60a" stroke={K} strokeWidth="1.6" /><circle cx="12" cy="15" r="3.4" fill="#2e9e5b" stroke={K} /></svg>);
    case "trophy":
      return (<svg {...common}><path d="M6 3h12v4a6 6 0 0 1-12 0z" fill="#ffd60a" stroke={K} strokeWidth="1.6" /><path d="M6 5H3a3 3 0 0 0 3 4M18 5h3a3 3 0 0 1-3 4" fill="none" stroke={K} strokeWidth="1.6" /><rect x="10.5" y="13" width="3" height="4" fill="#e8b90f" stroke={K} /><rect x="7" y="17" width="10" height="3" fill="#8a5a33" stroke={K} /></svg>);
    case "pack":
      return (<svg {...common}><rect x="6" y="3" width="12" height="18" fill="#4361ee" stroke={K} strokeWidth="1.6" /><rect x="6" y="3" width="12" height="3" fill="#ffd60a" stroke={K} /><polygon points="12,9 14,13 18,13 15,16 16,20 12,17 8,20 9,16 6,13 10,13" fill="#ffd60a" stroke={K} /></svg>);
    case "cards":
      return (<svg {...common}><rect x="3" y="6" width="11" height="15" fill="#90e0ef" stroke={K} strokeWidth="1.6" transform="rotate(-8 8 13)" /><rect x="10" y="3" width="11" height="15" fill="#f8f7ee" stroke={K} strokeWidth="1.6" transform="rotate(8 15 10)" /><circle cx="15.5" cy="9" r="2.6" fill="#d93a3a" stroke={K} /></svg>);
    case "wave":
      return (<svg {...common}><path d="M3 14c4-5 8-5 12 0s8 5 12 0" fill="none" stroke="#1565c0" strokeWidth="3.4" strokeLinecap="round" /><path d="M3 22c4-5 8-5 12 0s8 5 12 0" fill="none" stroke="#2e9fd8" strokeWidth="3.4" strokeLinecap="round" /></svg>);
    case "leaf":
      return (<svg {...common}><path d="M20 4C10 4 4 10 4 20c10 0 16-6 16-16z" fill="#2e9e5b" stroke={K} strokeWidth="1.6" /><path d="M4 20C8 14 13 9 19 5" fill="none" stroke={K} strokeWidth="1.4" /></svg>);
    case "lock":
      return (<svg {...common}><rect x="5" y="10" width="14" height="10" fill="#8d99ae" stroke={K} strokeWidth="1.6" /><path d="M8 10V7a4 4 0 0 1 8 0v3" fill="none" stroke={K} strokeWidth="2.2" /><circle cx="12" cy="15" r="2" fill={K} /></svg>);
    case "star":
      return (<svg {...common}><polygon points="12,2 15,9 22,9 16.5,13.5 18.5,21 12,16.5 5.5,21 7.5,13.5 2,9 9,9" fill="#ffd60a" stroke={K} strokeWidth="1.6" /></svg>);
    case "ball":
      return (<svg {...common}><circle cx="12" cy="12" r="9" fill="#f8f7ee" stroke={K} strokeWidth="1.8" /><path d="M3 12a9 9 0 0 1 18 0z" fill="#d93a3a" stroke={K} strokeWidth="1.4" /><circle cx="12" cy="12" r="3" fill="#f8f7ee" stroke={K} strokeWidth="1.6" /></svg>);
    case "flask":
      return (<svg {...common}><rect x="10" y="2" width="4" height="5" fill="#cfd8e3" stroke={K} /><path d="M10 7l-5 11a2 2 0 0 0 2 3h10a2 2 0 0 0 2-3L14 7z" fill="#7ce7ff" stroke={K} strokeWidth="1.6" /><circle cx="10" cy="16" r="1.6" fill="#ffffff" /><circle cx="14.5" cy="18" r="1.2" fill="#ffffff" /></svg>);
    case "book":
      return (<svg {...common}><path d="M5 4h13v16H5z" fill="#2e9e8b" stroke={K} strokeWidth="1.6" /><path d="M5 4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2z" fill="#1c6b5e" stroke={K} /><rect x="9" y="8" width="6" height="2" fill="#f8f7ee" /><rect x="9" y="12" width="6" height="2" fill="#f8f7ee" /></svg>);
    case "sparkle":
      return (<svg {...common}><polygon points="12,2 14,10 22,12 14,14 12,22 10,14 2,12 10,10" fill="#ffe873" stroke={K} strokeWidth="1.4" /></svg>);
    case "gear":
      return (<svg {...common}><circle cx="12" cy="12" r="3.4" fill="#f8f7ee" stroke={K} strokeWidth="1.6" /><path d="M12 2v4M12 18v4M2 12h4M18 12h4M4.9 4.9l2.8 2.8M16.3 16.3l2.8 2.8M19.1 4.9l-2.8 2.8M7.7 16.3l-2.8 2.8" stroke="#8d99ae" strokeWidth="3.2" /></svg>);
    case "coin":
      return (<svg {...common}><circle cx="12" cy="12" r="9" fill="#ffd60a" stroke={K} strokeWidth="1.8" /><circle cx="12" cy="12" r="6" fill="#ffe873" stroke="#b8860b" strokeWidth="1.4" /><polygon points="12,8 13.2,10.8 16,11 13.9,12.8 14.6,15.6 12,14.2 9.4,15.6 10.1,12.8 8,11 10.8,10.8" fill="#b8860b" /></svg>);
    case "swords":
      return (<svg {...common}><path d="M5 3l11 11M19 3L8 14" stroke="#cfd8e3" strokeWidth="2.6" /><path d="M14 12l5 5M10 12l-5 5" stroke="#8a5a33" strokeWidth="2.6" /><circle cx="20" cy="18" r="1.8" fill="#ffd60a" stroke={K} /><circle cx="4" cy="18" r="1.8" fill="#ffd60a" stroke={K} /></svg>);
  }
}

export function PixelTree({ size = 44, apples = true }: { size?: number; apples?: boolean }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" style={{ imageRendering: "pixelated" }}>
      <rect x="11" y="16" width="3" height="6" fill="#7a4a21" stroke={K} />
      <rect x="5" y="9" width="14" height="8" fill="#2e9e5b" stroke={K} strokeWidth="1.4" />
      <rect x="7" y="5" width="10" height="6" fill="#35b567" stroke={K} strokeWidth="1.4" />
      <rect x="9" y="2" width="6" height="5" fill="#7fd6a4" stroke={K} strokeWidth="1.4" />
      {apples && (<><circle cx="8" cy="12" r="1.3" fill="#d93a3a" /><circle cx="15" cy="10" r="1.3" fill="#d93a3a" /><circle cx="12" cy="14.5" r="1.3" fill="#ffd60a" /></>)}
    </svg>
  );
}

export type BuildingSign = "leaf" | "cards" | "book" | "flask";

export function TownBuilding({ color, roof, sign }: { color: string; roof: string; sign: BuildingSign }) {
  return (
    <svg viewBox="0 0 84 66" className="mx-auto w-full max-w-[170px]" role="img" aria-label="Town building" style={{ imageRendering: "pixelated" }}>
      {/* stepped pixel roof with tile shading */}
      <polygon points="6,26 42,6 78,26" fill={roof} stroke={K} strokeWidth="2.5" strokeLinejoin="round" />
      <polygon points="42,6 78,26 66,26 42,12" fill="rgba(0,0,0,.18)" />
      <path d="M18 19h48M26 14h32" stroke="rgba(255,255,255,.45)" strokeWidth="2" />
      <rect x="13" y="26" width="58" height="36" fill={color} stroke={K} strokeWidth="2.5" />
      <rect x="57" y="26" width="14" height="36" fill="rgba(0,0,0,.14)" />
      {/* awning stripes */}
      <g stroke={K} strokeWidth="1.2">
        <rect x="17" y="31" width="7" height="5" fill="#f8f7ee" /><rect x="24" y="31" width="7" height="5" fill="#d93a3a" />
        <rect x="53" y="31" width="7" height="5" fill="#d93a3a" /><rect x="60" y="31" width="7" height="5" fill="#f8f7ee" />
      </g>
      {/* lit windows with cross frames */}
      <g fill="#fff3a6" stroke={K} strokeWidth="1.8">
        <rect x="18" y="38" width="11" height="11" /><rect x="55" y="38" width="11" height="11" />
      </g>
      <path d="M23.5 38v11M18 43.5h11M60.5 38v11M55 43.5h11" stroke={K} strokeWidth="1.4" />
      {/* door */}
      <rect x="36" y="42" width="12" height="20" fill="#5a3a22" stroke={K} strokeWidth="2.2" />
      <rect x="38.5" y="44.5" width="7" height="7" fill="#fff3a6" stroke={K} strokeWidth="1.2" />
      <circle cx="45.5" cy="54" r="1.4" fill="#ffd60a" />
      {/* sign plaque */}
      <rect x="34" y="27" width="16" height="13" rx="2" fill="#f8f7ee" stroke={K} strokeWidth="2" />
      <g transform="translate(37,29) scale(0.42)">
        {sign === "leaf" && <path d="M20 4C10 4 4 10 4 20c10 0 16-6 16-16z" fill="#2e9e5b" stroke={K} strokeWidth="2" />}
        {sign === "cards" && (<><rect x="4" y="5" width="11" height="15" fill="#90e0ef" stroke={K} strokeWidth="2" /><rect x="10" y="3" width="11" height="15" fill="#ffffff" stroke={K} strokeWidth="2" /><circle cx="15.5" cy="9" r="2.6" fill="#d93a3a" stroke={K} /></>)}
        {sign === "book" && (<><path d="M5 4h13v16H5z" fill="#4361ee" stroke={K} strokeWidth="2" /><rect x="9" y="8" width="6" height="2" fill="#f8f7ee" /><rect x="9" y="12" width="6" height="2" fill="#f8f7ee" /></>)}
        {sign === "flask" && (<><rect x="10" y="2" width="4" height="5" fill="#cfd8e3" stroke={K} /><path d="M10 7l-5 11a2 2 0 0 0 2 3h10a2 2 0 0 0 2-3L14 7z" fill="#7ce7ff" stroke={K} strokeWidth="2" /></>)}
      </g>
      {/* foundation + flowers */}
      <rect x="11" y="60" width="62" height="4" fill="#8d99ae" stroke={K} strokeWidth="1.6" />
      <circle cx="16" cy="59" r="2" fill="#f28ba0" /><circle cx="68" cy="59" r="2" fill="#ffd60a" />
    </svg>
  );
}

export function BoosterPackArt({ size = 92 }: { size?: number }) {
  return (
    <svg width={size} height={size * 1.35} viewBox="0 0 60 81" role="img" aria-label="Creatures of Aeldermark booster pack" style={{ imageRendering: "pixelated" }}>
      <defs>
        <linearGradient id="packFoil" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#4361ee" /><stop offset="0.45" stopColor="#7b2ff7" />
          <stop offset="0.7" stopColor="#2e9fd8" /><stop offset="1" stopColor="#3a0ca3" />
        </linearGradient>
      </defs>
      <polygon points="8,6 12,2 16,6 20,2 24,6 28,2 32,6 36,2 40,6 44,2 48,6 52,2 52,74 48,78 44,74 40,78 36,74 32,78 28,74 24,78 20,74 16,78 12,74 8,78" fill="url(#packFoil)" stroke={K} strokeWidth="2.4" strokeLinejoin="round" />
      <polygon points="14,8 26,8 16,72 10,72" fill="rgba(255,255,255,.28)" />
      <rect x="10" y="12" width="40" height="9" fill="#ffd60a" stroke={K} strokeWidth="1.8" />
      <text x="30" y="19.5" textAnchor="middle" fontFamily="ui-monospace, monospace" fontWeight="900" fontSize="7" fill={K}>AELDER</text>
      <circle cx="30" cy="38" r="13" fill="#f8f7ee" stroke={K} strokeWidth="2.2" />
      <path d="M17 38a13 13 0 0 1 26 0z" fill="#d93a3a" stroke={K} strokeWidth="1.6" />
      <circle cx="30" cy="38" r="4.4" fill="#f8f7ee" stroke={K} strokeWidth="2" />
      <polygon points="30,52 32,57 37,57 33,60.5 34.5,65.5 30,62.5 25.5,65.5 27,60.5 23,57 28,57" fill="#ffe873" stroke={K} strokeWidth="1.4" />
      <text x="30" y="73" textAnchor="middle" fontFamily="ui-monospace, monospace" fontWeight="900" fontSize="6.5" fill="#ffffff">10 CARDS</text>
    </svg>
  );
}

// ---------- Duelist characters (player select + overworld) ----------
// Original chibi duelists in the same pixel language as the NPCs. Each
// appearance is data (skin/hair/outfit/hair style) so future characters
// and multiplayer avatars are new entries, not new drawing code. Drawn
// in a 32x36 box with 4-direction facing and a 16-frame,
// distance-tied walk cycle (see classic-anim.ts).

export type Facing = "up" | "down" | "left" | "right";
export type HairStyle = "cap" | "long" | "beanie" | "ponytail" | "bun" | "spiky" | "bob" | "bucket" | "swept";

export interface Appearance {
  skin: string; hair: string; top: string; bottom: string; accent: string; shoes: string;
  hairStyle: HairStyle; glasses?: boolean; dress?: boolean;
}

export interface DuelistCharacter {
  id: string; name: string; tagline: string; appearance: Appearance;
}

export const CHARACTERS: DuelistCharacter[] = [
  {
    id: "ace", name: "Ace", tagline: "Red cap, blue jacket — always first through the club door.",
    appearance: { skin: "#f6c89f", hair: "#5a3a22", top: "#2f6fd0", bottom: "#33415c", accent: "#d93a3a", shoes: "#d93a3a", hairStyle: "cap" },
  },
  {
    id: "nova", name: "Nova", tagline: "Violet hair, teal hoodie — reads every card twice before playing it.",
    appearance: { skin: "#ffd9b8", hair: "#7b2ff7", top: "#2e9e8b", bottom: "#2b2f4a", accent: "#ffd60a", shoes: "#f8f7ee", hairStyle: "long" },
  },
  {
    id: "rowan", name: "Rowan", tagline: "Green beanie, orange vest — pockets permanently full of booster packs.",
    appearance: { skin: "#8a5a3b", hair: "#241a12", top: "#f4842c", bottom: "#5a4632", accent: "#2e9e5b", shoes: "#4a3220", hairStyle: "beanie" },
  },
  {
    id: "skye", name: "Skye", tagline: "Blonde ponytail, pink jacket — here for the gold chase cards.",
    appearance: { skin: "#c98a5e", hair: "#f2c418", top: "#ef6aa5", bottom: "#f8f7ee", accent: "#2e9fd8", shoes: "#2e9fd8", hairStyle: "ponytail" },
  },
  {
    id: "jun", name: "Jun", tagline: "Black bob, round glasses — has a spreadsheet for every deck.",
    appearance: { skin: "#f2c49b", hair: "#23263f", top: "#f2b705", bottom: "#1c6b5e", accent: "#4361ee", shoes: "#f8f7ee", hairStyle: "bob", glasses: true },
  },
];

export function characterById(id: string): DuelistCharacter {
  return CHARACTERS.find((c) => c.id === id) ?? (CHARACTERS[0] as DuelistCharacter);
}

// frame: 0 = idle (breathing/blink via `idle`); walk frames
// from classic-anim.ts (1..16 front/back over one tile, 1..24
// profile over 1.5 tiles), driven by distance travelled so
// feet stay planted at any paint rate.
export function drawDuelist(
  ctx: Ctx, a: Appearance, dir: Facing, frame: number,
  idle?: ClassicIdleOptions,
) {
  if (dir === "right") {
    ctx.save();
    ctx.translate(32, 0);
    ctx.scale(-1, 1);
    drawDuelist(ctx, a, "left", frame, idle);
    ctx.restore();
    return;
  }
  const walking = frame > 0;
  const wp = walking ? classicWalkPoseParams(frame, dir) : null;
  const breath = walking || !idle ? 0
    : 0.5 - 0.5 * Math.cos(idle.idlePhase * Math.PI * 2);
  const blink = !walking && (idle?.blink ?? false);
  const bob = wp ? wp.bobY : -breath * 0.35;
  const sway = wp ? wp.swayX
    : idle ? 0.35 * Math.sin(idle.idlePhase * Math.PI * 2) : 0;
  const hairSway = wp ? wp.hairSway
    : idle ? 0.4 * Math.sin(idle.idlePhase * Math.PI * 2 - 0.9) : 0;
  const side = dir === "left";
  const cx = side ? 15 : 16;
  // Legs + shoes: two-segment limbs driven by each foot's
  // ground-locked trajectory (classic-anim.ts): stance travel
  // is linear at -ground speed so the planted foot does not
  // skate; swing eases forward with a lift arc. Side view maps
  // travel onto x at near-exact amplitude; front/back maps it
  // onto y (foreshortened, asymmetric so shoes stay in the
  // 36px box) plus shoe scale for depth.
  const footL = wp?.footL ?? { travel: 0, lift: 0, stance: true };
  const footR = wp?.footR ?? { travel: 0, lift: 0, stance: true };
  const kneeL = footL.lift;
  const kneeR = footR.lift;
  let shoeLx: number, shoeRx: number, shoeLy: number, shoeRy: number;
  let shoeLScale = 1, shoeRScale = 1;
  if (side) {
    // Facing left: forward is -x. Left leg forward at contact.
    // Profile cycle is longer (1.5 tiles) for calm cadence;
    // drawn amplitude is capped at 6.5px so legs don't split
    // (slight skate tradeoff, classic-anim.ts); lift and
    // knee break stay low so it reads as walking, not jogging.
    shoeLx = cx - footL.travel * CLASSIC_PROFILE_FOOT_AMP_SPRITE_PX - 0.6;
    shoeRx = cx - footR.travel * CLASSIC_PROFILE_FOOT_AMP_SPRITE_PX + 0.6;
    shoeLy = 34.2 - kneeL * 1.9;
    shoeRy = 34.2 - kneeR * 1.9;
    const legColor = a.dress ? a.skin : a.bottom;
    const legW = a.dress ? 3.4 : 4;
    // Far leg first (shaded), then near leg. Knee breaks
    // forward (-x) on the swing leg, stays soft in stance.
    limb(ctx, [[cx + 0.8, 27 + bob * 0.4],
      [(cx + 0.8 + shoeRx) / 2 - 0.6 - kneeR * 1.4, 30.4 - kneeR * 1.0],
      [shoeRx + 0.6, shoeRy - 1]], shadeHex(legColor, 0.82), legW);
    limb(ctx, [[cx - 0.8, 27 + bob * 0.4],
      [(cx - 0.8 + shoeLx) / 2 - 0.6 - kneeL * 1.4, 30.4 - kneeL * 1.0],
      [shoeLx + 0.6, shoeLy - 1]], legColor, legW);
  } else {
    const down = dir === "down";
    const fwd = down ? 1 : -1;
    // Ahead/behind amplitudes: the shoe box bottom caps how
    // far a forward foot can drop when facing down (and how
    // far a trailing foot can drop when facing up).
    const aheadAmp = down ? 1.1 : 2.7;
    const behindAmp = down ? 2.7 : 1.1;
    const travelY = (travel: number) =>
      fwd * (travel >= 0 ? travel * aheadAmp : travel * behindAmp);
    shoeLx = 12.6 + sway * 0.3;
    shoeRx = 19.4 + sway * 0.3;
    shoeLy = 33.8 + travelY(footL.travel) - kneeL * 1.5;
    shoeRy = 33.8 + travelY(footR.travel) - kneeR * 1.5;
    // Forward foot reads nearer (bigger) facing down, farther
    // (smaller) facing up.
    shoeLScale = 1 + fwd * footL.travel * 0.09;
    shoeRScale = 1 + fwd * footR.travel * 0.09;
    const legColor = a.dress ? a.skin : a.bottom;
    const legW = a.dress ? 3.4 : 4;
    const hipY = (a.dress ? 28 : 27) + bob * 0.4;
    // Farther foot's leg first so the nearer shoe overlaps it.
    const legs = [
      { hipX: 14, shoeX: shoeLx, shoeY: shoeLy, knee: kneeL, out: -1 },
      { hipX: 18, shoeX: shoeRx, shoeY: shoeRy, knee: kneeR, out: 1 },
    ].sort((p, q) => p.shoeY - q.shoeY);
    for (const leg of legs) {
      limb(ctx, [[leg.hipX, hipY],
        [(leg.hipX + leg.shoeX) / 2 + leg.out * leg.knee * 0.7,
          30.6 - leg.knee * 1.1],
        [leg.shoeX - leg.out * 0.5, leg.shoeY - 1]], legColor, legW);
    }
  }
  const shoes = [
    { x: shoeLx, y: shoeLy, scale: shoeLScale, color: a.shoes },
    { x: shoeRx, y: shoeRy, scale: shoeRScale,
      color: shadeHex(a.shoes, side ? 0.85 : 1) },
  ].sort((p, q) => (side ? 0 : p.y - q.y));
  for (const shoe of shoes) {
    ell(ctx, shoe.x, shoe.y, 3 * shoe.scale, 1.6 * shoe.scale, shoe.color);
    line(ctx, [[shoe.x - 2.4 * shoe.scale, shoe.y + 1.05 * shoe.scale],
      [shoe.x + 2.4 * shoe.scale, shoe.y + 1.05 * shoe.scale]],
      shadeHex(a.shoes, 0.6), 0.9);
    line(ctx, [[shoe.x - 0.8, shoe.y - 0.9], [shoe.x - 0.1, shoe.y - 0.3]],
      "#f8f7ee", 0.75);
  }
  if (!a.dress) {
    // Pant cuffs follow the ankle.
    line(ctx, [[shoeLx - 1.1, shoeLy - 1.9], [shoeLx + 2.1, shoeLy - 1.9]],
      shadeHex(a.bottom, 0.72), 1.3);
    line(ctx, [[shoeRx - 2.1, shoeRy - 1.9], [shoeRx + 1.1, shoeRy - 1.9]],
      shadeHex(a.bottom, 0.72), 1.3);
  }
  // Upper body rides the weight shift (sway) and, in profile,
  // a slight forward lean toward travel.
  ctx.save();
  ctx.translate(sway + (side && wp ? -wp.lean * 0.55 : 0), 0);
  // Arms counter-swing against the legs with bent elbows.
  const armSwing = wp?.armSwing ?? 0;
  if (side) {
    const handX = cx - armSwing * 3.9;
    const handY = 25.6 + bob - Math.abs(armSwing) * 0.5;
    limb(ctx, [[cx, 19 + bob],
      [(cx + handX) / 2 + 0.7, 22.6 + bob],
      [handX, handY]], a.top, 4);
    line(ctx, [[handX + (cx - handX) * 0.22, handY - 1.5],
      [handX + (cx - handX) * 0.08, handY - 0.4]], a.accent, 3.9);
    dot(ctx, handX, handY + 0.7, 1.8, a.skin);
  } else {
    const handLy = 25.8 + bob + armSwing * 1.9;
    const handRy = 25.8 + bob - armSwing * 1.9;
    limb(ctx, [[11, 19 + bob], [8.2, 22.8 + bob + armSwing * 0.8],
      [7.5, handLy]], a.top, 4);
    limb(ctx, [[21, 19 + bob], [23.8, 22.8 + bob - armSwing * 0.8],
      [24.5, handRy]], a.top, 4);
    line(ctx, [[8, handLy - 1.5], [7.6, handLy - 0.4]], a.accent, 3.9);
    line(ctx, [[24, handRy - 1.5], [24.4, handRy - 0.4]], a.accent, 3.9);
    dot(ctx, 7.3, handLy + 0.7, 1.8, a.skin);
    dot(ctx, 24.7, handRy + 0.7, 1.8, a.skin);
  }
  // body
  if (a.dress) {
    const hem = hairSway * 1.1;
    poly(ctx, [[11, 17 + bob], [21, 17 + bob], [24 + hem, 29 + bob], [8 + hem, 29 + bob]], a.top);
    poly(ctx, [[18.4, 17 + bob], [21, 17 + bob], [24 + hem, 29 + bob], [21.6 + hem, 29 + bob]],
      shadeHex(a.top, 0.82), null);
    poly(ctx, [[11, 24 + bob], [21, 24 + bob], [22.4 + hem, 29 + bob], [9.6 + hem, 29 + bob]], a.accent, null);
    for (const dx of [-4.6, -2.3, 0, 2.3, 4.6]) {
      dot(ctx, 16 + dx + hem * 0.85, 27.9 + bob, 0.6, "#f8f7ee");
      line(ctx, [[16 + dx * 0.62, 24.3 + bob], [16 + dx + hem * 0.9, 28.6 + bob]],
        shadeHex(a.accent, 0.74), 0.8);
    }
    poly(ctx, [[10.8, 23.1 + bob], [21.2, 23.1 + bob], [21.4, 24.2 + bob],
      [10.6, 24.2 + bob]], shadeHex(a.accent, 0.74), null);
    if (dir !== "up") {
      poly(ctx, [[13.6, 17.1 + bob], [18.4, 17.1 + bob], [16, 19.2 + bob]],
        "#f8f7ee", null);
      dot(ctx, 16, 20.6 + bob, 1.35, a.accent);
      dot(ctx, 16, 20.6 + bob, 0.65, "#f8f7ee");
    }
  } else if (side) {
    poly(ctx, [[cx - 3.4, 17 + bob], [cx + 3.4, 17 + bob], [cx + 4, 28 + bob], [cx - 4, 28 + bob]], a.top);
    poly(ctx, [[cx - 3.4, 17 + bob], [cx - 1.9, 17 + bob], [cx - 2.2, 28 + bob],
      [cx - 4, 28 + bob]], shadeHex(a.top, 1.22), null);
    poly(ctx, [[cx - 3.9, 26.4 + bob], [cx + 3.9, 26.4 + bob],
      [cx + 4, 27.7 + bob], [cx - 4, 27.7 + bob]], shadeHex(a.accent, 0.74), null);
    poly(ctx, [[cx + 0.7, 17.1 + bob], [cx + 3.3, 17.1 + bob],
      [cx + 2, 19 + bob]], a.accent, null);
    poly(ctx, [[cx - 0.4, 23.4 + bob], [cx + 2.8, 23.4 + bob],
      [cx + 2.9, 26.1 + bob], [cx - 0.3, 26.1 + bob]], shadeHex(a.top, 0.8), null);
  } else {
    poly(ctx, [[11, 17 + bob], [21, 17 + bob], [22, 28 + bob], [10, 28 + bob]], a.top);
    poly(ctx, [[19.2, 17 + bob], [21, 17 + bob], [22, 28 + bob], [20.2, 28 + bob]],
      shadeHex(a.top, 0.82), null);
    poly(ctx, [[10.2, 26.4 + bob], [21.8, 26.4 + bob], [22, 27.7 + bob],
      [10, 27.7 + bob]], shadeHex(a.accent, 0.74), null);
    if (dir === "down") {
      poly(ctx, [[14.4, 17 + bob], [17.6, 17 + bob], [17.6, 26.4 + bob], [14.4, 26.4 + bob]], "#ffffff", null);
      poly(ctx, [[13.5, 17.1 + bob], [18.5, 17.1 + bob], [16, 19.4 + bob]],
        a.accent, null);
      poly(ctx, [[14.2, 17.1 + bob], [17.8, 17.1 + bob], [16, 18.8 + bob]],
        "#ffffff", null);
      line(ctx, [[12.1, 17.5 + bob], [12.5, 26.1 + bob]], a.accent, 1.5);
      line(ctx, [[19.9, 17.5 + bob], [19.5, 26.1 + bob]], a.accent, 1.5);
      dot(ctx, 16, 22 + bob, 1.6, a.accent);
      dot(ctx, 16, 22 + bob, 0.8, "#ffffff");
      for (const px of [12.9, 19.1]) {
        poly(ctx, [[px - 1.4, 23.4 + bob], [px + 1.4, 23.4 + bob],
          [px + 1.3, 26.1 + bob], [px - 1.3, 26.1 + bob]],
          shadeHex(a.top, 0.8), null);
        dot(ctx, px, 24.6 + bob, 0.45, "#ffd60a");
      }
      ctx.fillStyle = "#ffd60a";
      ctx.fillRect(15, 26.55 + bob, 2, 1);
    } else {
      // backpack seen from behind
      line(ctx, [[11.4, 17.6 + bob], [11.7, 26.2 + bob]],
        shadeHex(a.accent, 0.74), 1.5);
      line(ctx, [[20.6, 17.6 + bob], [20.3, 26.2 + bob]],
        shadeHex(a.accent, 0.74), 1.5);
      poly(ctx, [[12.4, 18.4 + bob], [19.6, 18.4 + bob], [19.6, 26.6 + bob], [12.4, 26.6 + bob]], a.accent);
      arcLine(ctx, 16, 18.5 + bob, 1.4, Math.PI, Math.PI * 2,
        shadeHex(a.accent, 0.72), 1.1);
      line(ctx, [[12.7, 20.1 + bob], [19.3, 20.1 + bob]],
        shadeHex(a.accent, 0.72), 0.95);
      poly(ctx, [[18.2, 18.4 + bob], [19.6, 18.4 + bob], [19.6, 26.6 + bob],
        [18.2, 26.6 + bob]], shadeHex(a.accent, 0.78), null);
      poly(ctx, [[14, 21 + bob], [18, 21 + bob], [18, 24.6 + bob], [14, 24.6 + bob]], "#f8f7ee", null);
      line(ctx, [[14, 22 + bob], [18, 22 + bob]], a.accent, 0.8);
      dot(ctx, 16, 23.2 + bob, 0.55, "#ffd60a");
    }
  }
  // head
  const hy = 10 + bob;
  ell(ctx, cx, hy, 7, 6.5, a.skin);
  if (dir === "down") {
    if (blink) {
      line(ctx, [[12.4, hy + 0.7], [14.6, hy + 0.7]], K, 1);
      line(ctx, [[17.4, hy + 0.7], [19.6, hy + 0.7]], K, 1);
    } else {
      ell(ctx, 13.5, hy + 0.5, 1.2, 1.45, "#ffffff", null);
      ell(ctx, 18.5, hy + 0.5, 1.2, 1.45, "#ffffff", null);
      dot(ctx, 13.5, hy + 0.6, 0.95, K);
      dot(ctx, 18.5, hy + 0.6, 0.95, K);
      dot(ctx, 13.8, hy + 0.1, 0.35, "#ffffff");
      dot(ctx, 18.8, hy + 0.1, 0.35, "#ffffff");
    }
    line(ctx, [[12.4, hy - 1.7], [14.6, hy - 1.9]], shadeHex(a.hair, 0.85), 0.85);
    line(ctx, [[17.4, hy - 1.9], [19.6, hy - 1.7]], shadeHex(a.hair, 0.85), 0.85);
    arcLine(ctx, 16, hy + 2.7, 1.45, Math.PI * 0.22, Math.PI * 0.78, "#b06a4a", 1);
    ell(ctx, 11.4, hy + 2.4, 1.25, 0.8, "#f2a7a7", null);
    ell(ctx, 20.6, hy + 2.4, 1.25, 0.8, "#f2a7a7", null);
    if (a.glasses) {
      ctx.strokeStyle = K; ctx.lineWidth = 0.9;
      ctx.strokeRect(11, hy - 1.4, 4.4, 3.6);
      ctx.strokeRect(16.6, hy - 1.4, 4.4, 3.6);
      line(ctx, [[15.4, hy], [16.6, hy]], K, 0.9);
      line(ctx, [[11.8, hy + 1.4], [12.9, hy - 0.2]], "rgba(255,255,255,.45)", 0.7);
      line(ctx, [[17.4, hy + 1.4], [18.5, hy - 0.2]], "rgba(255,255,255,.45)", 0.7);
    }
  } else if (side) {
    if (blink) {
      line(ctx, [[cx - 4.5, hy + 0.7], [cx - 2.3, hy + 0.7]], K, 1);
    } else {
      ell(ctx, cx - 3.4, hy + 0.5, 1.2, 1.45, "#ffffff", null);
      dot(ctx, cx - 3.4, hy + 0.6, 0.95, K);
      dot(ctx, cx - 3.1, hy + 0.1, 0.35, "#ffffff");
    }
    line(ctx, [[cx - 4.5, hy - 1.7], [cx - 2.4, hy - 1.9]],
      shadeHex(a.hair, 0.85), 0.85);
    dot(ctx, cx - 6.8, hy + 1.8, 1.1, a.skin); // nose
    arcLine(ctx, cx - 4.6, hy + 2.9, 1.05, Math.PI * 0.25, Math.PI * 0.8,
      "#b06a4a", 0.95);
    ell(ctx, cx - 4.6, hy + 2.6, 1.1, 0.75, "#f2a7a7", null);
    if (a.glasses) {
      ctx.strokeStyle = K; ctx.lineWidth = 0.9;
      ctx.strokeRect(cx - 6, hy - 1.4, 4.4, 3.6);
      line(ctx, [[cx - 5.2, hy + 1.4], [cx - 4.1, hy - 0.2]],
        "rgba(255,255,255,.45)", 0.7);
    }
  }
  // hair / headwear per style; from behind, hair covers the head.
  // Hair trails the body sway with lag (ponytail/long/bob read
  // it most; caps/hats move as one with the head).
  const back = dir === "up";
  ctx.save();
  ctx.translate(hairSway * (a.hairStyle === "ponytail" || a.hairStyle === "long" ? 0.9 : 0.45), 0);
  switch (a.hairStyle) {
    case "cap":
      poly(ctx, [[9, hy - 2], [10, hy - 7], [22, hy - 7], [23, hy - 2]], a.accent);
      poly(ctx, [[14, hy - 7], [18, hy - 7], [18, hy - 2], [14, hy - 2]], "#ffffff", null);
      if (!back) poly(ctx, side ? [[6, hy - 2], [16, hy - 2], [16, hy], [5, hy]] : [[8, hy - 2], [24, hy - 2], [25, hy], [7, hy]], a.accent);
      poly(ctx, [[9, hy], [9, hy + 5], [11, hy + 3]], a.hair, null);
      poly(ctx, [[23, hy], [23, hy + 5], [21, hy + 3]], a.hair, null);
      if (back) poly(ctx, [[10, hy - 1], [22, hy - 1], [21, hy + 5], [11, hy + 5]], a.hair, null);
      break;
    case "long":
      poly(ctx, [[8.6, hy + 8], [8.6, hy - 6], [23.4, hy - 6], [23.4, hy + 8], [20, hy + 8], [20, hy - 3], [12, hy - 3], [12, hy + 8]], a.hair);
      if (back) poly(ctx, [[9.4, hy - 5], [22.6, hy - 5], [22.6, hy + 9], [9.4, hy + 9]], a.hair, null);
      if (!back && !side) dot(ctx, 21.4, hy - 4.4, 1.5, a.accent); // star clip
      break;
    case "beanie":
      poly(ctx, [[8.8, hy - 1.6], [9.6, hy - 7.4], [22.4, hy - 7.4], [23.2, hy - 1.6]], a.accent);
      poly(ctx, [[8.6, hy - 2.6], [23.4, hy - 2.6], [23.4, hy - 0.4], [8.6, hy - 0.4]], a.hair, null);
      dot(ctx, 16, hy - 8.2, 2, "#f8f7ee");
      if (back) poly(ctx, [[10, hy - 0.4], [22, hy - 0.4], [21, hy + 4.6], [11, hy + 4.6]], a.hair, null);
      break;
    case "ponytail":
      poly(ctx, [[9, hy - 1], [10, hy - 7], [22, hy - 7], [23, hy - 1], [19, hy - 4], [13, hy - 4]], a.hair);
      poly(ctx, side ? [[19, hy - 6], [25, hy - 2], [23, hy + 8], [19, hy + 2]] : [[21, hy - 6], [26.4, hy - 1], [24.6, hy + 9], [20.6, hy + 2]], a.hair);
      dot(ctx, side ? 19.6 : 21.6, hy - 5.4, 1.7, a.accent);
      if (back) poly(ctx, [[10, hy - 3], [22, hy - 3], [21, hy + 4], [11, hy + 4]], a.hair, null);
      break;
    case "bun":
      poly(ctx, [[9, hy - 1], [10, hy - 6.4], [22, hy - 6.4], [23, hy - 1], [19, hy - 4], [13, hy - 4]], a.hair);
      dot(ctx, 16, hy - 7.6, 2.7, a.hair);
      poly(ctx, [[9, hy - 1], [8.4, hy + 6], [11, hy + 4]], a.hair, null);
      poly(ctx, [[23, hy - 1], [23.6, hy + 6], [21, hy + 4]], a.hair, null);
      if (back) poly(ctx, [[10, hy - 3], [22, hy - 3], [21.4, hy + 5], [10.6, hy + 5]], a.hair, null);
      break;
    case "spiky":
      poly(ctx, [[9, hy - 1], [9, hy - 5], [12, hy - 8.6], [14.4, hy - 5.4], [17, hy - 9], [19, hy - 5.4], [22.4, hy - 7.6], [23, hy - 1], [19, hy - 3.6], [13, hy - 3.6]], a.hair);
      if (back) poly(ctx, [[10, hy - 3], [22, hy - 3], [21, hy + 4.4], [11, hy + 4.4]], a.hair, null);
      break;
    case "bob":
      poly(ctx, [[8.6, hy + 4.6], [8.6, hy - 6], [23.4, hy - 6], [23.4, hy + 4.6], [20.4, hy + 4.6], [20.4, hy - 3.4], [11.6, hy - 3.4], [11.6, hy + 4.6]], a.hair);
      if (back) poly(ctx, [[9.4, hy - 5], [22.6, hy - 5], [22.6, hy + 5.4], [9.4, hy + 5.4]], a.hair, null);
      break;
    case "bucket":
      poly(ctx, [[10, hy - 2], [11, hy - 7.6], [21, hy - 7.6], [22, hy - 2]], a.accent);
      poly(ctx, [[7.4, hy - 2.4], [24.6, hy - 2.4], [25.4, hy + 0.4], [6.6, hy + 0.4]], a.accent);
      poly(ctx, [[10, hy - 3.4], [22, hy - 3.4], [22, hy - 2.2], [10, hy - 2.2]], a.hair, null);
      if (back) poly(ctx, [[10.4, hy], [21.6, hy], [20.6, hy + 4.6], [11.4, hy + 4.6]], a.hair, null);
      break;
    case "swept":
      poly(ctx, [[9, hy + 1], [9, hy - 7], [20, hy - 8], [24, hy - 4], [23, hy + 2], [19, hy - 4], [12, hy - 3]], a.hair);
      poly(ctx, [[9, hy], [8, hy + 6], [11, hy + 4]], a.hair, null);
      if (back) poly(ctx, [[10, hy - 4], [22, hy - 4], [21, hy + 5], [11, hy + 5]], a.hair, null);
      break;
  }
  // Hair/headwear shading + strands, inside the silhouettes above.
  const hairLight = shadeHex(a.hair, 1.22);
  const hairDark = shadeHex(a.hair, 0.72);
  if (a.hairStyle === "cap") {
    if (!back) {
      dot(ctx, side ? 13 : 16, hy - 4.5, 1.25, a.accent);
      dot(ctx, side ? 13 : 16, hy - 4.5, 0.6, "#ffffff");
    }
    dot(ctx, 16, hy - 7, 0.8, shadeHex(a.accent, 0.72));
    line(ctx, [[9.8, hy + 0.6], [9.8, hy + 4.2]], hairDark, 0.8);
    line(ctx, [[22.2, hy + 0.6], [22.2, hy + 4.2]], hairDark, 0.8);
  } else if (a.hairStyle === "beanie") {
    for (const rx of [10.6, 12.8, 15, 17.2, 19.4, 21.6]) {
      line(ctx, [[rx, hy - 2.5], [rx, hy - 0.5]], hairLight, 0.75);
    }
    dot(ctx, 15.4, hy - 8.7, 0.7, "#ffffff");
    if (back) {
      line(ctx, [[13, hy + 0.2], [13, hy + 4]], hairDark, 0.8);
      line(ctx, [[19, hy + 0.2], [19, hy + 4]], hairDark, 0.8);
    }
  } else if (a.hairStyle === "bucket") {
    for (const rx of [11.6, 13.8, 16, 18.2, 20.4]) {
      line(ctx, [[rx - 0.6, hy - 2.8], [rx + 0.6, hy - 2.8]], "#f8f7ee", 0.7);
    }
    if (!back) dot(ctx, side ? 13.4 : 16, hy - 5.4, 0.95, "#f8f7ee");
  } else {
    arcLine(ctx, 15, hy - 2.7, 3.7, Math.PI * 1.12, Math.PI * 1.78, hairLight, 1.05);
    if (a.hairStyle === "long" || a.hairStyle === "bob") {
      const strandBot = a.hairStyle === "long" ? hy + 7.2 : hy + 3.9;
      line(ctx, [[10.1, hy - 2.2], [10.2, strandBot]], hairLight, 0.85);
      line(ctx, [[21.9, hy - 2.2], [21.8, strandBot]], hairLight, 0.85);
      line(ctx, [[11.2, hy - 2.6], [11.3, strandBot]], hairDark, 0.8);
      line(ctx, [[20.8, hy - 2.6], [20.7, strandBot]], hairDark, 0.8);
    }
    if (a.hairStyle === "ponytail") {
      line(ctx, side ? [[21.4, hy - 4.4], [22.8, hy + 6.8]]
        : [[22.6, hy - 4.4], [24.2, hy + 7.8]], hairLight, 0.9);
    }
    if (a.hairStyle === "bun") {
      arcLine(ctx, 16, hy - 7.6, 1.6, Math.PI * 0.9, Math.PI * 2.25, hairDark, 0.9);
      dot(ctx, 18.2, hy - 9, 0.75, a.accent);
    }
    if (a.hairStyle === "spiky") {
      line(ctx, [[12, hy - 8], [12.4, hy - 5.8]], hairLight, 1);
      line(ctx, [[17, hy - 8.4], [17.3, hy - 6]], hairLight, 1);
    }
    if (back) {
      line(ctx, [[13.4, hy - 3.4], [13.4, hy + 4.2]], hairDark, 0.8);
      line(ctx, [[18.6, hy - 3.4], [18.6, hy + 4.2]], hairDark, 0.8);
    }
  }
  ctx.restore(); // hair lag
  ctx.restore(); // upper-body sway/lean
}

// ---------- 8-direction / 8-frame pose (isometric town) ----------
// Same 32x36 box and appearance data as drawDuelist, but a real
// walk rig: legs swing fore/aft along the travel axis with knee
// lift on swing-through and a planted stance foot, arms counter-
// swing, body bobs twice per cycle with side sway and forward
// lean, hair/ponytail/dress hem trail with lagged sway. Eight
// screen directions: down = front, up = back (+backpack),
// left/right = profile, diagonals = three-quarter (both eyes
// offset toward travel on front diagonals, backpack three-quarter
// on back diagonals, near/far limbs shaded apart). Idle
// (frame -1) breathes, blinks, and shifts weight subtly.
// Left-side directions mirror the canonical right-side rig, the
// same trick classic drawDuelist uses for "right". Classic
// drawDuelist above is untouched and remains the classic view.

export interface DuelistPoseInput {
  frame: number; // 0..7 walk, -1 idle
  idlePhase: number; // breathing 0..1 when idle
  blink: boolean;
}

function shadeHex(hex: string, f: number): string {
  if (!/^#[0-9a-f]{6}$/i.test(hex)) return hex;
  const n = parseInt(hex.slice(1), 16);
  const r = Math.min(255, Math.round(((n >> 16) & 255) * f));
  const g = Math.min(255, Math.round(((n >> 8) & 255) * f));
  const b = Math.min(255, Math.round((n & 255) * f));
  return `rgb(${r},${g},${b})`;
}

export function drawDuelistPose(
  ctx: Ctx, a: Appearance, dir8: Dir8, pose: DuelistPoseInput,
) {
  if (dir8 === "left" || dir8 === "down-left" || dir8 === "up-left") {
    ctx.save();
    ctx.translate(32, 0);
    ctx.scale(-1, 1);
    drawDuelistPose(
      ctx, a,
      dir8 === "left" ? "right" : dir8 === "down-left" ? "down-right" : "up-right",
      pose,
    );
    ctx.restore();
    return;
  }
  // Canonical directions only from here: sx = screen-x travel
  // sign, sy = toward (+1) / away (-1) from viewer.
  const sx = dir8 === "down" || dir8 === "up" ? 0 : 1;
  const sy = dir8 === "down" || dir8 === "down-right" ? 1
    : dir8 === "up" || dir8 === "up-right" ? -1 : 0;
  const profile = sy === 0;
  const diag = sx !== 0 && sy !== 0;
  const front = sy > 0;
  const back = sy < 0;

  const walking = pose.frame >= 0;
  const wp = walking ? walkPoseParams(pose.frame) : null;
  const breath = walking ? 0 : 0.5 - 0.5 * Math.cos(pose.idlePhase * Math.PI * 2);
  const bob = wp ? wp.bobY : 0;
  const sway = wp ? wp.swayX : 0.55 * Math.sin(pose.idlePhase * Math.PI * 2);
  const hairSway = wp
    ? wp.hairSway
    : 0.35 * Math.sin(pose.idlePhase * Math.PI * 2 - 0.9);
  const cx = 16 + sway * (profile ? 0.35 : 0.8);
  const leanX = wp ? sx * wp.lean * (profile ? 1.5 : diag ? 1.0 : 0) : 0;
  const leanY = wp ? (front && !diag ? 0.4 : back && !diag ? -0.2 : 0) : 0;

  // Travel axis in sprite space: feet/hands swing along it.
  const ax = sx * (profile ? 1 : diag ? 0.82 : 0);
  const ay = sy * (diag ? 0.34 : 0.5);
  const amp = profile ? 4.6 : diag ? 3.9 : 3.0;
  const legSwing = wp ? wp.legSwing : 0;
  const farTop = shadeHex(a.top, 0.8);
  const farBottom = shadeHex(a.bottom, 0.8);
  const farSkin = shadeHex(a.skin, 0.88);

  // ---- legs (far leg first; stance foot planted, swing foot lifts)
  const hipY = (a.dress ? 27.6 : 26.8) + bob * 0.45;
  const hipHalf = profile ? 0.9 : diag ? 1.9 : 2.3;
  const stanceHalf = profile ? 1.0 : diag ? 2.2 : 2.6;
  interface Leg { hip: Pt; knee: Pt; foot: Pt; far: boolean; shoeScale: number }
  const mkLeg = (side: -1 | 1, swing: number, kneeLift: number): Leg => {
    const far = profile || diag ? side === -1 : swing < 0;
    const foot: Pt = [
      cx + side * stanceHalf + ax * swing * amp +
        (!diag && !profile ? -side * swing * 0.4 : 0),
      33.7 + ay * swing * amp - kneeLift * 2.7 +
        (!walking && side * sway < 0 ? -0.35 : 0), // idle toe-off
    ];
    const hip: Pt = [cx + side * hipHalf + (profile && far ? -0.6 : 0), hipY];
    const knee: Pt = [
      (hip[0] + foot[0]) / 2 + ax * (0.7 + kneeLift * 1.7) +
        (!diag && !profile ? side * 0.35 : 0),
      (hip[1] + foot[1]) / 2 - kneeLift * 1.1,
    ];
    return { hip, knee, foot, far, shoeScale: 1 + Math.max(0, ay * swing) * 0.22 };
  };
  const legs = [
    mkLeg(-1, legSwing, wp ? wp.kneeL : 0),
    mkLeg(1, -legSwing, wp ? wp.kneeR : 0),
  ].sort((p, q) => p.foot[1] - q.foot[1]);
  for (const leg of legs) {
    const legColor = a.dress
      ? (leg.far ? farSkin : a.skin)
      : (leg.far ? farBottom : a.bottom);
    limb(ctx, [leg.hip, leg.knee, leg.foot], legColor, a.dress ? 3.2 : 3.9);
    if (a.dress) {
      // Sock band above the shoe.
      line(ctx, [
        [leg.foot[0] - 1.5, leg.foot[1] - 2.1],
        [leg.foot[0] + 1.5, leg.foot[1] - 2.1],
      ], leg.far ? shadeHex("#f8f7ee", 0.88) : "#f8f7ee", 1.5);
      line(ctx, [
        [leg.foot[0] - 1.5, leg.foot[1] - 2.9],
        [leg.foot[0] + 1.5, leg.foot[1] - 2.9],
      ], a.accent, 0.8);
    } else {
      // Pant-leg highlight seam + cuff band at the ankle.
      line(ctx, [
        [leg.hip[0] - 0.9, leg.hip[1] + 0.6],
        [leg.knee[0] - 0.9, leg.knee[1]],
        [leg.foot[0] - 0.9, leg.foot[1] - 1.6],
      ], shadeHex(a.bottom, leg.far ? 1.02 : 1.28), 1);
      line(ctx, [
        [leg.foot[0] - 1.7, leg.foot[1] - 1.9],
        [leg.foot[0] + 1.7, leg.foot[1] - 1.9],
      ], shadeHex(a.bottom, leg.far ? 0.62 : 0.74), 1.5);
    }
    const shoeX = leg.foot[0] + ax * 0.9 + (profile ? 0.8 : 0);
    const shoeY = leg.foot[1] + 0.55;
    const shoeRx = (profile ? 3.1 : 2.9) * leg.shoeScale;
    const shoeColor = leg.far ? shadeHex(a.shoes, 0.85) : a.shoes;
    ell(ctx, shoeX, shoeY, shoeRx, 1.5, shoeColor);
    // Sole, toe cap, and lace ticks.
    line(ctx, [
      [shoeX - shoeRx + 0.5, shoeY + 1.05],
      [shoeX + shoeRx - 0.5, shoeY + 1.05],
    ], shadeHex(a.shoes, leg.far ? 0.5 : 0.6), 1);
    ell(ctx, shoeX + shoeRx * 0.55, shoeY - 0.45, shoeRx * 0.38, 0.85,
      shadeHex(a.shoes, leg.far ? 1.0 : 1.22), null);
    line(ctx, [
      [shoeX - 0.9, shoeY - 1],
      [shoeX - 0.2, shoeY - 0.35],
    ], "#f8f7ee", 0.8);
    line(ctx, [
      [shoeX + 0.1, shoeY - 1.05],
      [shoeX + 0.8, shoeY - 0.4],
    ], "#f8f7ee", 0.8);
  }

  // ---- arms (counter-swing; far arm behind torso, near in front)
  const shoulderY = 18.6 + bob - breath * 0.5;
  const shoulderHalf = profile ? 1.0 : diag ? 4.3 : 4.7;
  interface Arm { shoulder: Pt; elbow: Pt; hand: Pt; far: boolean }
  const mkArm = (side: -1 | 1, swing: number): Arm => {
    const far = profile || diag ? side === -1 : false;
    const shoulder: Pt = [
      cx + leanX * 0.55 + side * shoulderHalf + (profile && far ? -0.7 : 0),
      shoulderY,
    ];
    const out = profile ? side * 0.5 : side * (diag && far ? 2.1 : 3.1);
    const hand: Pt = [
      shoulder[0] + out + ax * swing * 3.1,
      shoulder[1] + 6.4 + ay * swing * 3.1 - Math.max(0, swing) * 0.7 -
        breath * 0.3,
    ];
    const elbow: Pt = [
      (shoulder[0] + hand[0]) / 2 + out * 0.4 + ax * swing * 0.7,
      (shoulder[1] + hand[1]) / 2 + 0.3,
    ];
    return { shoulder, elbow, hand, far };
  };
  const armSwing = wp ? wp.armSwing : 0;
  const arms = [mkArm(-1, armSwing), mkArm(1, -armSwing)];
  const drawArm = (arm: Arm) => {
    limb(ctx, [arm.shoulder, arm.elbow, arm.hand],
      arm.far ? farTop : a.top, 3.9);
    // Sleeve highlight along the upper arm.
    line(ctx, [
      [arm.shoulder[0] - 0.8, arm.shoulder[1] + 0.4],
      [arm.elbow[0] - 0.8, arm.elbow[1]],
    ], shadeHex(a.top, arm.far ? 1.0 : 1.26), 1);
    // Accent cuff at the wrist.
    const cuffA: Pt = [
      arm.elbow[0] + (arm.hand[0] - arm.elbow[0]) * 0.74,
      arm.elbow[1] + (arm.hand[1] - arm.elbow[1]) * 0.74,
    ];
    const cuffB: Pt = [
      arm.elbow[0] + (arm.hand[0] - arm.elbow[0]) * 0.9,
      arm.elbow[1] + (arm.hand[1] - arm.elbow[1]) * 0.9,
    ];
    line(ctx, [cuffA, cuffB],
      arm.far ? shadeHex(a.accent, 0.82) : a.accent, 4);
    dot(ctx, arm.hand[0], arm.hand[1], 1.75, arm.far ? farSkin : a.skin);
    // Thumb notch.
    dot(ctx, arm.hand[0] + ax * 1.1, arm.hand[1] + 0.5, 0.8,
      arm.far ? farSkin : a.skin);
  };
  // Profile backpack sits behind the torso; draw before it.
  const topY = 16.9 + bob - breath * 0.45;
  const botY = (a.dress ? 29.2 : 27.6) + bob * 0.6;
  if (profile && !a.dress) {
    poly(ctx, [
      [cx - 4.6, topY + 1.2], [cx - 1.4, topY + 0.8],
      [cx - 1.2, botY - 1.2], [cx - 4.4, botY - 0.8],
    ], a.accent);
    // Flap seam, side shading, pocket with button, bottom strap.
    line(ctx, [[cx - 4.5, topY + 3.1], [cx - 1.3, topY + 2.8]],
      shadeHex(a.accent, 0.7), 1);
    poly(ctx, [
      [cx - 4.6, topY + 1.2], [cx - 3.7, topY + 1.1],
      [cx - 3.6, botY - 0.9], [cx - 4.4, botY - 0.8],
    ], shadeHex(a.accent, 1.24), null);
    poly(ctx, [
      [cx - 4.2, topY + 4], [cx - 1.8, topY + 3.8],
      [cx - 1.8, topY + 7], [cx - 4.2, topY + 7.2],
    ], "#f8f7ee", null);
    line(ctx, [[cx - 4.2, topY + 5], [cx - 1.8, topY + 4.9]],
      shadeHex(a.accent, 0.75), 0.9);
    dot(ctx, cx - 3, topY + 5.9, 0.65, a.accent);
    line(ctx, [[cx - 4.4, botY - 2.4], [cx - 1.3, botY - 2.2]],
      shadeHex(a.accent, 0.68), 1.2);
  }
  for (const arm of arms) if (arm.far || (!diag && !profile)) drawArm(arm);

  // ---- torso / dress
  const halfTop = profile ? 3.5 : diag ? 4.7 : 5.1;
  const halfBot = a.dress ? 7.6 : halfTop + 0.9;
  const torsoCx = cx + leanX * 0.55;
  const hemCx = cx + hairSway * (a.dress ? 1.3 : 0.3);
  const topDark = shadeHex(a.top, 0.8);
  const topLight = shadeHex(a.top, 1.24);
  const accentDark = shadeHex(a.accent, 0.72);
  if (a.dress) {
    poly(ctx, [
      [torsoCx - halfTop, topY], [torsoCx + halfTop, topY],
      [hemCx + halfBot, botY - 0.4], [hemCx + halfBot * 0.45, botY + 0.5],
      [hemCx - halfBot * 0.45, botY - 0.1], [hemCx - halfBot, botY - 0.7],
    ], a.top);
    // Side shading + pleat lines fanning to the hem.
    poly(ctx, [
      [torsoCx + halfTop - 1.7, topY + 0.3], [torsoCx + halfTop, topY],
      [hemCx + halfBot, botY - 0.4], [hemCx + halfBot - 2.2, botY - 0.6],
    ], topDark, null);
    // Accent skirt band with a dotted hem pattern.
    poly(ctx, [
      [torsoCx - halfTop - 0.7, topY + 6.6], [torsoCx + halfTop + 0.7, topY + 6.6],
      [hemCx + halfBot - 0.6, botY - 0.5], [hemCx - halfBot + 0.6, botY - 0.8],
    ], a.accent, null);
    for (const f of [-0.78, -0.52, -0.26, 0, 0.26, 0.52, 0.78]) {
      const dotX = hemCx + f * (halfBot - 1.1);
      dot(ctx, dotX, botY - 1.55 - Math.abs(f) * 0.5, 0.62, "#f8f7ee");
      dot(ctx, dotX, topY + 7.55, 0.5, accentDark);
    }
    line(ctx, [
      [hemCx - halfBot + 0.7, botY - 0.85],
      [hemCx + halfBot - 0.7, botY - 0.55],
    ], accentDark, 0.9);
    // Pleat lines fanning over the skirt band to the hem.
    for (const f of [-0.62, -0.22, 0.22, 0.62]) {
      line(ctx, [
        [torsoCx + f * halfTop, topY + 6.9],
        [hemCx + f * (halfBot - 0.7), botY - 1.1],
      ], accentDark, 0.8);
    }
    // Waist sash with a knot/bow, collar, chest brooch.
    poly(ctx, [
      [torsoCx - halfTop - 0.5, topY + 5.5], [torsoCx + halfTop + 0.5, topY + 5.5],
      [torsoCx + halfTop + 0.7, topY + 6.7], [torsoCx - halfTop - 0.7, topY + 6.7],
    ], accentDark, null);
    if (!back) {
      const bowX = torsoCx + sx * 2.4;
      poly(ctx, [[bowX, topY + 6.1], [bowX - 2.1, topY + 5.2],
        [bowX - 2, topY + 7.1]], shadeHex(a.accent, 1.15), null);
      poly(ctx, [[bowX, topY + 6.1], [bowX + 2.1, topY + 5.2],
        [bowX + 2, topY + 7.1]], shadeHex(a.accent, 1.15), null);
      dot(ctx, bowX, topY + 6.1, 0.8, "#f8f7ee");
      poly(ctx, [
        [torsoCx - 2.6 + sx * 0.8, topY + 0.1],
        [torsoCx + 2.6 + sx * 0.8, topY + 0.1],
        [torsoCx + sx * 0.8, topY + 2.2],
      ], "#f8f7ee", null);
      dot(ctx, torsoCx + sx * 1.2, topY + 3.6, 1.45, a.accent);
      dot(ctx, torsoCx + sx * 1.2, topY + 3.6, 0.75, "#f8f7ee");
      dot(ctx, torsoCx + sx * 1.2, topY + 3.6, 0.38, accentDark);
    }
  } else {
    poly(ctx, [
      [torsoCx - halfTop + (diag ? 0.4 : 0), topY],
      [torsoCx + halfTop + (diag ? 0.5 : 0), topY],
      [hemCx + halfBot, botY], [hemCx - halfBot, botY],
    ], a.top);
    // Cel shading: light leading edge, dark trailing panel.
    poly(ctx, [
      [torsoCx - halfTop + (diag ? 0.4 : 0), topY],
      [torsoCx - halfTop + 1.6, topY],
      [hemCx - halfBot + 1.7, botY], [hemCx - halfBot, botY],
    ], topLight, null);
    poly(ctx, [
      [torsoCx + halfTop - 1.5, topY],
      [torsoCx + halfTop + (diag ? 0.5 : 0), topY],
      [hemCx + halfBot, botY], [hemCx + halfBot - 1.8, botY],
    ], topDark, null);
    // Belt + buckle + hem trim (visible in every facing).
    poly(ctx, [
      [hemCx - halfBot + 0.2, botY - 1.9], [hemCx + halfBot - 0.2, botY - 1.9],
      [hemCx + halfBot, botY - 0.55], [hemCx - halfBot, botY - 0.55],
    ], accentDark, null);
    if (!back) {
      const buckleX = hemCx + sx * (diag ? 1.7 : profile ? 1.6 : 0);
      ctx.fillStyle = "#ffd60a";
      ctx.fillRect(buckleX - 1, botY - 1.75, 2, 1.05);
      ctx.strokeStyle = K;
      ctx.lineWidth = 0.7;
      ctx.strokeRect(buckleX - 1, botY - 1.75, 2, 1.05);
    }
    if (front) {
      const stripeX = torsoCx + sx * (diag ? 1.7 : 0);
      const stripeHalf = diag ? 1.1 : 1.6;
      poly(ctx, [
        [stripeX - stripeHalf, topY], [stripeX + stripeHalf, topY],
        [stripeX + stripeHalf, botY - 1.9], [stripeX - stripeHalf, botY - 1.9],
      ], "#ffffff", null);
      // Collar V + zipper ticks down the stripe.
      poly(ctx, [
        [stripeX - stripeHalf - 1.1, topY + 0.1],
        [stripeX + stripeHalf + 1.1, topY + 0.1],
        [stripeX, topY + 2.5],
      ], a.accent, null);
      poly(ctx, [
        [stripeX - stripeHalf - 0.2, topY + 0.1],
        [stripeX + stripeHalf + 0.2, topY + 0.1],
        [stripeX, topY + 1.8],
      ], "#ffffff", null);
      for (const zy of [3.1, 4.6, 6.1, 7.6]) {
        line(ctx, [[stripeX - 0.55, topY + zy], [stripeX + 0.55, topY + zy]],
          "#8d99ae", 0.8);
      }
      // Chest emblem: accent ring, white core.
      dot(ctx, stripeX, topY + 5.1, 1.55, a.accent);
      dot(ctx, stripeX, topY + 5.1, 0.8, "#ffffff");
      dot(ctx, stripeX, topY + 5.1, 0.4, accentDark);
      // Backpack shoulder straps over both shoulders.
      line(ctx, [[torsoCx - halfTop + 1.2, topY + 0.5],
        [torsoCx - halfTop + 1.7, botY - 2.2]], a.accent, 1.5);
      if (!diag) {
        line(ctx, [[torsoCx + halfTop - 1.2, topY + 0.5],
          [torsoCx + halfTop - 1.7, botY - 2.2]], a.accent, 1.5);
      } else {
        // Diagonal strap across the torso with a buckle.
        line(ctx, [[torsoCx - 3.6, topY + 0.6], [torsoCx + 3.4, botY - 2.4]],
          a.accent, 1.7);
        dot(ctx, torsoCx + 0.4, topY + 5.6, 0.85, "#ffd60a");
      }
      // Pockets with flaps (far pocket hidden on diagonals).
      const pocket = (px: number) => {
        poly(ctx, [
          [px - 1.55, botY - 4.6], [px + 1.55, botY - 4.6],
          [px + 1.4, botY - 2.2], [px - 1.4, botY - 2.2],
        ], topDark, null);
        line(ctx, [[px - 1.55, botY - 3.9], [px + 1.55, botY - 3.9]],
          topLight, 0.9);
        dot(ctx, px, botY - 3.35, 0.5, "#ffd60a");
      };
      pocket(torsoCx + (diag ? 3.1 : 3.3));
      if (!diag) pocket(torsoCx - 3.3);
    } else if (profile) {
      // Collar tick, chest pocket, strap running to the backpack.
      poly(ctx, [
        [torsoCx + 0.6, topY + 0.1], [torsoCx + 3.3, topY + 0.1],
        [torsoCx + 1.9, topY + 2.1],
      ], a.accent, null);
      line(ctx, [[torsoCx - 1.8, topY + 0.8], [torsoCx + 1.4, botY - 2.4]],
        a.accent, 1.6);
      dot(ctx, torsoCx + 0.2, topY + 5.4, 0.8, "#ffd60a");
      poly(ctx, [
        [torsoCx + 0.9, botY - 4.6], [torsoCx + 3.7, botY - 4.6],
        [torsoCx + 3.6, botY - 2.2], [torsoCx + 1, botY - 2.2],
      ], topDark, null);
      line(ctx, [[torsoCx + 0.9, botY - 3.9], [torsoCx + 3.7, botY - 3.9]],
        topLight, 0.9);
    } else if (back) {
      const packCx = torsoCx - sx * (diag ? 1.1 : 0);
      const packHalf = diag ? 3.0 : 3.6;
      // Shoulder straps peeking past the pack.
      line(ctx, [[packCx - packHalf - 0.9, topY + 0.6],
        [packCx - packHalf - 0.5, botY - 2]], accentDark, 1.5);
      if (!diag) {
        line(ctx, [[packCx + packHalf + 0.9, topY + 0.6],
          [packCx + packHalf + 0.5, botY - 2]], accentDark, 1.5);
      }
      poly(ctx, [
        [packCx - packHalf, topY + 1.4], [packCx + packHalf, topY + 1.4],
        [packCx + packHalf, botY - 1], [packCx - packHalf, botY - 1],
      ], a.accent);
      // Top handle, flap seam, side shading + highlight.
      arcLine(ctx, packCx, topY + 1.5, 1.5, Math.PI, Math.PI * 2, accentDark, 1.2);
      line(ctx, [[packCx - packHalf + 0.3, topY + 3.2],
        [packCx + packHalf - 0.3, topY + 3.2]], accentDark, 1);
      poly(ctx, [
        [packCx + packHalf - 1.4, topY + 1.4], [packCx + packHalf, topY + 1.4],
        [packCx + packHalf, botY - 1], [packCx + packHalf - 1.4, botY - 1],
      ], accentDark, null);
      poly(ctx, [
        [packCx - packHalf, topY + 1.4], [packCx - packHalf + 1.1, topY + 1.4],
        [packCx - packHalf + 1.1, botY - 1], [packCx - packHalf, botY - 1],
      ], shadeHex(a.accent, 1.22), null);
      // Front pocket with flap + button, zipper ticks, patch.
      poly(ctx, [
        [packCx - packHalf + 1.6, topY + 4], [packCx + packHalf - 1.6, topY + 4],
        [packCx + packHalf - 1.6, topY + 7.6], [packCx - packHalf + 1.6, topY + 7.6],
      ], "#f8f7ee", null);
      line(ctx, [[packCx - packHalf + 1.6, topY + 5.1],
        [packCx + packHalf - 1.6, topY + 5.1]], a.accent, 0.8);
      dot(ctx, packCx, topY + 6.3, 0.55, "#ffd60a");
      for (const zy of [4.5, 5.6, 6.7]) {
        line(ctx, [[packCx - packHalf + 0.55, topY + zy],
          [packCx - packHalf + 1.15, topY + zy]], "#f8f7ee", 0.75);
      }
      dot(ctx, packCx + packHalf - 0.75, botY - 2.1, 0.6, "#ffd60a");
      line(ctx, [[packCx - packHalf + 0.3, botY - 1.9],
        [packCx + packHalf - 0.3, botY - 1.9]], accentDark, 1.1);
    }
  }
  for (const arm of arms) if (!arm.far && (diag || profile)) drawArm(arm);

  // ---- head + face
  const hx = cx + leanX + sway * 0.25;
  const hy = 10.1 + bob - breath * 0.4 + leanY;
  const headRx = profile ? 6.3 : diag ? 6.6 : 7;
  // Ears first (hair panels cover them where the style demands).
  if (!back || diag) {
    ell(ctx, hx - headRx + 0.4, hy + 1.1, 1.15, 1.5, a.skin);
    dot(ctx, hx - headRx + 0.4, hy + 1.1, 0.55, farSkin);
  }
  if (front && !diag) {
    ell(ctx, hx + headRx - 0.4, hy + 1.1, 1.15, 1.5, a.skin);
    dot(ctx, hx + headRx - 0.4, hy + 1.1, 0.55, farSkin);
  }
  ell(ctx, hx, hy, headRx, 6.5, a.skin);
  // Soft cheek/jaw shading + forehead light.
  ell(ctx, hx - headRx * 0.42, hy - 3.4, headRx * 0.42, 2.1,
    shadeHex(a.skin, 1.09), null);
  const eyeY = hy + 0.5;
  const browColor = shadeHex(a.hair, 0.85);
  const drawEye = (ex: number, r: number) => {
    if (pose.blink) {
      // Closed lid with a lash tick.
      line(ctx, [[ex - r, eyeY], [ex + r, eyeY]], K, 1);
      line(ctx, [[ex + r * 0.7, eyeY], [ex + r * 1.05, eyeY + 0.55]], K, 0.8);
    } else {
      // Sclera, iris, pupil, glint, upper lash line.
      ell(ctx, ex, eyeY, r * 1.18, r * 1.42, "#ffffff", null);
      ell(ctx, ex, eyeY + r * 0.12, r * 0.78, r * 1.05, "#3a2a4a", null);
      ell(ctx, ex, eyeY + r * 0.2, r * 0.42, r * 0.62, K, null);
      dot(ctx, ex + r * 0.32, eyeY - r * 0.42, r * 0.34, "#ffffff");
      arcLine(ctx, ex, eyeY - r * 0.25, r * 1.22,
        Math.PI * 1.08, Math.PI * 1.92, K, 0.95);
    }
    // Brow above the eye (headwear drawn later may cover it).
    line(ctx, [[ex - r * 1.1, eyeY - r * 2.3],
      [ex + r * 1.0, eyeY - r * 2.5]], browColor, 0.85);
  };
  const blush = (bx: number, by: number, r: number) => {
    ell(ctx, bx, by, r * 1.25, r * 0.8, "#f2a7a7", null);
    line(ctx, [[bx - r * 0.6, by + r * 0.45], [bx - r * 0.1, by - r * 0.35]],
      "#e88a9a", 0.7);
    line(ctx, [[bx + r * 0.15, by + r * 0.45], [bx + r * 0.65, by - r * 0.35]],
      "#e88a9a", 0.7);
  };
  const smile = (mx: number, my: number, w: number) => {
    arcLine(ctx, mx, my - w * 0.55, w, Math.PI * 0.22, Math.PI * 0.78,
      "#b06a4a", 1);
    dot(ctx, mx - w * 0.92, my - w * 0.08, 0.42, "#c98a6a");
    dot(ctx, mx + w * 0.92, my - w * 0.08, 0.42, "#c98a6a");
  };
  const lensShine = (lx: number, ly: number) => {
    line(ctx, [[lx + 0.3, ly + 2.2], [lx + 1.5, ly + 0.7]],
      "rgba(255,255,255,.45)", 0.7);
  };
  if (front && !diag) {
    drawEye(hx - 2.5, 1.05);
    drawEye(hx + 2.5, 1.05);
    line(ctx, [[hx + 0.35, hy + 1.55], [hx - 0.3, hy + 2.25]], farSkin, 0.9);
    smile(hx, hy + 3.55, 1.45);
    blush(hx - 4.6, hy + 2.4, 1);
    blush(hx + 4.6, hy + 2.4, 1);
    if (a.glasses) {
      ctx.strokeStyle = K; ctx.lineWidth = 0.95;
      ctx.strokeRect(hx - 5, hy - 1.4, 4.4, 3.6);
      ctx.strokeRect(hx + 0.6, hy - 1.4, 4.4, 3.6);
      line(ctx, [[hx - 0.6, hy], [hx + 0.6, hy]], K, 0.95);
      line(ctx, [[hx - 5, hy - 0.7], [hx - 6.4, hy + 0.3]], K, 0.9);
      line(ctx, [[hx + 5, hy - 0.7], [hx + 6.4, hy + 0.3]], K, 0.9);
      lensShine(hx - 4.5, hy - 1.1);
      lensShine(hx + 1.1, hy - 1.1);
    }
  } else if (diag && front) {
    // Three-quarter: both eyes, shifted toward travel, far eye
    // narrower; nose on the travel-side cheek.
    drawEye(hx + 2.9, 1.05);
    drawEye(hx - 1.4, 0.88);
    ell(ctx, hx + headRx - 0.5, hy + 1.8, 1.05, 1.25, a.skin);
    dot(ctx, hx + headRx - 0.15, hy + 2.25, 0.4, farSkin);
    smile(hx + 1.85, hy + 3.55, 1.3);
    blush(hx + 4.4, hy + 2.5, 0.95);
    blush(hx - 3.6, hy + 2.4, 0.8);
    if (a.glasses) {
      ctx.strokeStyle = K; ctx.lineWidth = 0.95;
      ctx.strokeRect(hx + 0.9, hy - 1.4, 4.2, 3.6);
      ctx.strokeRect(hx - 3.2, hy - 1.4, 3.3, 3.6);
      line(ctx, [[hx + 0.1, hy], [hx + 0.9, hy]], K, 0.95);
      line(ctx, [[hx - 3.2, hy - 0.7], [hx - 5.4, hy + 0.3]], K, 0.9);
      lensShine(hx + 1.4, hy - 1.1);
      lensShine(hx - 2.8, hy - 1.1);
    }
  } else if (profile) {
    drawEye(hx + 3.3, 1.05);
    ell(ctx, hx + headRx - 0.3, hy + 1.8, 1.15, 1.35, a.skin); // nose
    dot(ctx, hx + headRx + 0.1, hy + 2.3, 0.42, farSkin);
    smile(hx + 4.35, hy + 3.65, 1.05);
    blush(hx + 4.4, hy + 2.6, 0.9);
    if (a.glasses) {
      ctx.strokeStyle = K; ctx.lineWidth = 0.95;
      ctx.strokeRect(hx + 1.2, hy - 1.4, 4.4, 3.6);
      line(ctx, [[hx + 1.2, hy - 0.6], [hx - 3.1, hy + 0.6]], K, 0.9);
      lensShine(hx + 1.7, hy - 1.1);
    }
  }
  // Back / back-diagonal: no face — hair + backpack carry it.

  // ---- hair / headwear (tips trail with lagged sway)
  const tip = hairSway * (profile ? 1.7 : 1.15) - (wp ? sx * 0.7 : 0);
  const settle = breath * 0.3;
  const R = (pts: Pt[]): Pt[] => pts.map(([x, y]) => [hx + x, hy + y]);
  switch (a.hairStyle) {
    case "cap":
      poly(ctx, R([[-7, -2], [-6, -7], [6, -7], [7, -2]]), a.accent);
      poly(ctx, R([[-2 + sx, -7], [2 + sx, -7], [2 + sx, -2], [-2 + sx, -2]]),
        "#ffffff", null);
      if (!back) {
        // Brim toward travel: full width front, extended profile.
        poly(ctx, profile
          ? R([[1, -2.2], [10.5, -1.8], [10.8, -0.2], [1, 0]])
          : R([[-8 + sx * 2.2, -2], [8 + sx * 2.2, -2],
               [9 + sx * 2.2, 0], [-7 + sx * 2.2, 0]]), a.accent);
      }
      poly(ctx, R([[-7, 0], [-7 + tip * 0.4, 5 + settle], [-5, 3]]), a.hair, null);
      poly(ctx, R([[7, 0], [7 + tip * 0.4, 5 + settle], [5, 3]]), a.hair, null);
      if (back) {
        poly(ctx, R([[-6, -1], [6, -1], [5 + tip * 0.5, 5 + settle],
          [-5 + tip * 0.5, 5 + settle]]), a.hair, null);
      }
      break;
    case "long":
      if (back && !diag) {
        poly(ctx, R([[-6.6, -5], [6.6, -5], [6.6 + tip, 9 + settle],
          [-6.6 + tip, 9 + settle]]), a.hair);
      } else if (profile) {
        // Back panel trails behind, slim front strand.
        poly(ctx, R([[-7.4, 8 + settle], [-7.2, -6], [4, -6.4], [6.8, -2],
          [3.4, -3.4], [-2.6, -3.2], [-3.4 + tip, 8 + settle]]), a.hair);
      } else if (diag && back) {
        // Back three-quarter: hair covers the back of the head,
        // skin sliver on the travel side.
        poly(ctx, R([[-7.4, 8 + settle], [-7.4, -6], [7.4, -6], [7.4, -3],
          [2.8, -3.2], [2.8 + tip, 8 + settle]]), a.hair);
      } else {
        poly(ctx, R([
          [-7.4, 8 + settle], [-7.4, -6], [7.4, -6], [7.4, 8 + settle],
          [4 + tip, 8 + settle], [4, -3], [-4, -3], [-4 + tip, 8 + settle],
        ]), a.hair);
        if (front) dot(ctx, hx + 5.4 + sx, hy - 4.4, 1.5, a.accent); // clip
      }
      break;
    case "beanie":
      poly(ctx, R([[-7.2, -1.6], [-6.4, -7.4], [6.4, -7.4], [7.2, -1.6]]),
        a.accent);
      poly(ctx, R([[-7.4, -2.6], [7.4, -2.6], [7.4, -0.4], [-7.4, -0.4]]),
        a.hair, null);
      dot(ctx, hx - sx * 1.2 + tip * 0.5, hy - 7.3 + bob * 0.4, 1.7, "#f8f7ee");
      if (back) {
        poly(ctx, R([[-6, -0.4], [6, -0.4], [5 + tip * 0.5, 4.6 + settle],
          [-5 + tip * 0.5, 4.6 + settle]]), a.hair, null);
      } else {
        poly(ctx, R([[-7, 0], [-6.6 + tip * 0.4, 4.4 + settle], [-5, 2.6]]),
          a.hair, null);
        poly(ctx, R([[7, 0], [6.6 + tip * 0.4, 4.4 + settle], [5, 2.6]]),
          a.hair, null);
      }
      break;
    case "ponytail": {
      poly(ctx, R([[-7, -1], [-6, -7], [6, -7], [7, -1], [3, -4], [-3, -4]]),
        a.hair);
      // Tail hangs opposite travel in profile, to the side in
      // front view, center-back from behind; tip lags the sway.
      const baseX = profile ? -4.6 : back ? sx * 2.2 : 5;
      const tipX = baseX + (profile ? -3.4 : back ? 1.4 : 4.6) + tip * 1.5;
      poly(ctx, R([
        [baseX - 1.6, -6], [baseX + 2.6, -4.6],
        [tipX + 1.2, 8.6 + settle + bob * 0.5], [baseX + tip, 2],
      ]), back ? shadeHex(a.hair, 0.85) : a.hair);
      dot(ctx, hx + baseX + 0.6, hy - 5.4, 1.7, a.accent);
      if (back) {
        poly(ctx, R([[-6, -3], [6, -3], [5, 4 + settle], [-5, 4 + settle]]),
          a.hair, null);
      }
      break;
    }
    case "bun":
      poly(ctx, R([[-7, -1], [-6, -6.4], [6, -6.4], [7, -1], [3, -4], [-3, -4]]),
        a.hair);
      dot(ctx, hx - sx * 1.4 + tip * 0.6, hy - 6.8 + bob * 0.4, 2.35, a.hair);
      poly(ctx, R([[-7, -1], [-7.6 + tip * 0.5, 6 + settle], [-5, 4]]),
        a.hair, null);
      poly(ctx, R([[7, -1], [7.6 + tip * 0.5, 6 + settle], [5, 4]]),
        a.hair, null);
      if (back) {
        poly(ctx, R([[-6, -3], [6, -3], [5.4, 5 + settle], [-5.4, 5 + settle]]),
          a.hair, null);
      }
      break;
    case "spiky":
      poly(ctx, R([
        [-7, -1], [-7, -5], [-4 + sx, -8.6], [-1.6 + sx, -5.4],
        [1 + sx, -9], [3 + sx, -5.4], [6.4 + sx, -7.6], [7, -1],
        [3, -3.6], [-3, -3.6],
      ]), a.hair);
      if (back) {
        poly(ctx, R([[-6, -3], [6, -3], [5 + tip * 0.5, 4.4 + settle],
          [-5 + tip * 0.5, 4.4 + settle]]), a.hair, null);
      } else {
        poly(ctx, R([[-7, -0.6], [-7.2 + tip * 0.4, 4.6 + settle], [-5, 3]]),
          a.hair, null);
        poly(ctx, R([[7, -0.6], [7.2 + tip * 0.4, 4.6 + settle], [5, 3]]),
          a.hair, null);
      }
      break;
    case "bob":
      if (back && !diag) {
        poly(ctx, R([[-6.6, -5], [6.6, -5], [6.6 + tip * 0.7, 5.4 + settle],
          [-6.6 + tip * 0.7, 5.4 + settle]]), a.hair);
      } else if (profile) {
        poly(ctx, R([
          [-7.2, 5 + settle], [-7.2, -6], [5.4, -6.2], [7, -2],
          [4.6, -3.6], [-2.8, -3.4], [-3.2 + tip * 0.7, 5 + settle],
        ]), a.hair);
      } else if (diag && back) {
        poly(ctx, R([[-7.4, 4.6 + settle], [-7.4, -6], [7.4, -6], [7.4, -3.2],
          [2.6, -3.4], [2.6 + tip * 0.7, 4.6 + settle]]), a.hair);
      } else {
        poly(ctx, R([
          [-7.4, 4.6 + settle], [-7.4, -6], [7.4, -6], [7.4, 4.6 + settle],
          [4.4 + tip * 0.7, 4.6 + settle], [4.4, -3.4], [-4.4, -3.4],
          [-4.4 + tip * 0.7, 4.6 + settle],
        ]), a.hair);
      }
      break;
    case "bucket":
      poly(ctx, R([[-6, -2], [-5, -7.6], [5, -7.6], [6, -2]]), a.accent);
      poly(ctx, profile
        ? R([[-7.6, -2.4], [8.6, -2.4], [9.4, 0.4], [-8.4, 0.4]])
        : R([[-8.6 + sx, -2.4], [8.6 + sx, -2.4], [9.4 + sx, 0.4],
             [-9.4 + sx, 0.4]]), a.accent);
      poly(ctx, R([[-6, -3.4], [6, -3.4], [6, -2.2], [-6, -2.2]]), a.hair, null);
      if (back) {
        poly(ctx, R([[-5.6, 0], [5.6, 0], [4.6 + tip * 0.5, 4.6 + settle],
          [-4.6 + tip * 0.5, 4.6 + settle]]), a.hair, null);
      } else {
        poly(ctx, R([[-6.4, 0.2], [-6.2 + tip * 0.4, 4.6 + settle], [-4.8, 3]]),
          a.hair, null);
        poly(ctx, R([[6.4, 0.2], [6.2 + tip * 0.4, 4.6 + settle], [4.8, 3]]),
          a.hair, null);
      }
      break;
    case "swept":
      poly(ctx, R([
        [-7, 1], [-7, -7], [4 + sx * 1.6, -8], [8, -4], [7, 2],
        [3 + sx, -4], [-4, -3],
      ]), a.hair);
      poly(ctx, R([[-7, 0], [-8 + tip * 0.6, 6 + settle], [-5, 4]]),
        a.hair, null);
      if (!profile) {
        poly(ctx, R([[7, 0], [7.4 + tip * 0.6, 5 + settle], [5, 3.4]]),
          a.hair, null);
      }
      if (back) {
        poly(ctx, R([[-6, -4], [6, -4], [5 + tip * 0.5, 5 + settle],
          [-5 + tip * 0.5, 5 + settle]]), a.hair, null);
      }
      break;
  }

  // ---- hair / headwear detail overlay (shading + strands, all
  // inside the silhouettes drawn above; tips follow the sway)
  const hairLight = shadeHex(a.hair, 1.38);
  const hairDark = shadeHex(a.hair, 0.7);
  const strand = (x0: number, y0: number, x1: number, y1: number,
    color: string = hairDark) => {
    line(ctx, [[hx + x0, hy + y0], [hx + (x0 + x1) / 2 + tip * 0.3,
      hy + (y0 + y1) / 2], [hx + x1 + tip * 0.55, hy + y1]], color, 0.85);
  };
  switch (a.hairStyle) {
    case "cap": {
      // Panel seams, crown button, brim underside, front logo.
      line(ctx, R([[-3.4, -6.6], [-3.8, -2.2]]), accentDark, 0.85);
      line(ctx, R([[3.4, -6.6], [3.8, -2.2]]), accentDark, 0.85);
      dot(ctx, hx + sx * 0.8, hy - 7, 0.85, accentDark);
      if (!back) {
        const logoX = hx + sx * (diag ? 2.2 : profile ? 3.4 : 0);
        dot(ctx, logoX, hy - 4.5, 1.35, a.accent);
        dot(ctx, logoX, hy - 4.5, 0.65, "#ffffff");
        line(ctx, profile
          ? R([[1.4, -0.55], [10.5, -0.35]])
          : R([[-7.4 + sx * 2.2, -0.55], [8.4 + sx * 2.2, -0.55]]),
          accentDark, 0.95);
      }
      strand(-6.2, 0.6, -6, 4.4);
      if (!profile) strand(6.2, 0.6, 6, 4.4);
      if (back) { strand(-3, -0.4, -3.2, 4.4); strand(3, -0.4, 3.2, 4.4); }
      break;
    }
    case "long": {
      arcLine(ctx, hx - 1, hy - 2.7, 3.7, Math.PI * 1.12, Math.PI * 1.78,
        shadeHex(a.hair, 1.22), 1.1);
      strand(-5.9, -2.4, -5.7, 7.4, hairLight);
      strand(-4.7, -2.6, -4.6, 7.2);
      if (!profile) {
        strand(5.9, -2.4, 5.7, 7.4, hairLight);
        strand(4.7, -2.6, 4.6, 7.2);
      }
      if (back) {
        strand(-2.2, -4.2, -2.4, 8.2);
        strand(0.6, -4.4, 0.5, 8.4, hairLight);
        strand(3.2, -4.2, 3.4, 8.2);
      }
      if (front && !profile) {
        // Star clip sparkle.
        const clipX = hx + 5.4 + sx;
        line(ctx, [[clipX - 1.9, hy - 4.4], [clipX + 1.9, hy - 4.4]],
          a.accent, 0.8);
        line(ctx, [[clipX, hy - 6.3], [clipX, hy - 2.5]], a.accent, 0.8);
        dot(ctx, clipX, hy - 4.4, 1.1, "#ffffff");
      }
      break;
    }
    case "beanie": {
      // Ribbed fold, crown shading, pompom shading, hair strands.
      for (const rx of [-5.4, -3.2, -1, 1.2, 3.4, 5.6]) {
        line(ctx, R([[rx, -2.5], [rx, -0.5]]), hairLight, 0.8);
      }
      arcLine(ctx, hx - 1, hy - 3.2, 3.8, Math.PI * 1.15, Math.PI * 1.8,
        shadeHex(a.accent, 1.22), 1.1);
      dot(ctx, hx - sx * 1.2 + tip * 0.5 - 0.55, hy - 7.85 + bob * 0.4,
        0.75, "#ffffff");
      dot(ctx, hx - sx * 1.2 + tip * 0.5 + 0.65, hy - 6.75 + bob * 0.4,
        0.6, "#cfd8e3");
      strand(-6.1, 0.4, -5.9, 3.9);
      if (!profile) strand(6.1, 0.4, 5.9, 3.9);
      if (back) { strand(-3, 0.2, -3.2, 4); strand(3, 0.2, 3.2, 4); }
      break;
    }
    case "ponytail": {
      arcLine(ctx, hx - 1, hy - 2.7, 3.7, Math.PI * 1.12, Math.PI * 1.78,
        shadeHex(a.hair, 1.22), 1.1);
      const baseX = profile ? -4.6 : back ? sx * 2.2 : 5;
      const tipX = baseX + (profile ? -3.4 : back ? 1.4 : 4.6) + tip * 1.5;
      strand(baseX + 0.4, -4.6, tipX + 0.2, 7.6, hairLight);
      strand(baseX + 1.5, -4.2, tipX + 0.9, 7.2);
      // Bow at the tie.
      const tieX = hx + baseX + 0.6;
      poly(ctx, [[tieX, hy - 5.4], [tieX - 2, hy - 6.4],
        [tieX - 1.9, hy - 4.5]], a.accent, null);
      poly(ctx, [[tieX, hy - 5.4], [tieX + 2, hy - 6.4],
        [tieX + 1.9, hy - 4.5]], a.accent, null);
      dot(ctx, tieX, hy - 5.4, 0.75, "#ffffff");
      if (back) { strand(-3.4, -2.4, -3.6, 3.4); strand(3.6, -2.4, 3.8, 3.4); }
      break;
    }
    case "bun": {
      arcLine(ctx, hx - 1, hy - 2.7, 3.7, Math.PI * 1.12, Math.PI * 1.78,
        shadeHex(a.hair, 1.22), 1.1);
      // Bun swirl + hairpin.
      const bunX = hx - sx * 1.4 + tip * 0.6;
      const bunY = hy - 6.8 + bob * 0.4;
      arcLine(ctx, bunX, bunY, 1.7, Math.PI * 0.9, Math.PI * 2.25, hairDark, 0.95);
      arcLine(ctx, bunX, bunY, 0.85, Math.PI * 1.1, Math.PI * 2.6, hairLight, 0.85);
      dot(ctx, bunX + 2.2, bunY - 1.4, 0.8, a.accent);
      line(ctx, [[bunX + 1.2, bunY - 0.6], [bunX + 2.2, bunY - 1.4]],
        "#ffd60a", 0.8);
      strand(-6.3, -0.2, -6.4, 5.2);
      if (!profile) strand(6.3, -0.2, 6.4, 5.2);
      if (back) { strand(-3, -2.4, -3.2, 4.4); strand(3, -2.4, 3.2, 4.4); }
      break;
    }
    case "spiky": {
      // Tip highlights + root strands.
      for (const [tx, ty] of [[-4, -8], [1, -8.4], [6.2, -7.1]] as const) {
        line(ctx, R([[tx + sx, ty], [tx + sx * 0.6, ty + 2.1]]),
          hairLight, 1.1);
      }
      strand(-5.6, -3.4, -5.9, 3.8);
      if (!profile) strand(5.8, -3.2, 6, 3.8);
      if (back) { strand(-2.6, -2.6, -2.8, 3.8); strand(2.8, -2.6, 3, 3.8); }
      break;
    }
    case "bob": {
      arcLine(ctx, hx - 1, hy - 2.7, 3.8, Math.PI * 1.1, Math.PI * 1.8,
        shadeHex(a.hair, 1.22), 1.15);
      strand(-6.1, -2.2, -6, 3.9, hairLight);
      strand(-4.9, -2.8, -4.8, 3.9);
      if (!profile) {
        strand(6.1, -2.2, 6, 3.9, hairLight);
        strand(4.9, -2.8, 4.8, 3.9);
        // Side hair clip.
        const clipX = hx + (diag ? 5.9 : 6.1);
        line(ctx, [[clipX - 0.9, hy - 3.1], [clipX + 0.9, hy - 2.2]],
          a.accent, 1.1);
        dot(ctx, clipX + 0.9, hy - 2.2, 0.55, "#ffffff");
      }
      if (back) {
        strand(-2.4, -4, -2.5, 4.7);
        strand(1.4, -4.2, 1.5, 4.8, hairLight);
        line(ctx, R([[-6.2, 4.7], [6.2, 4.7]]), hairDark, 0.9);
      }
      break;
    }
    case "bucket": {
      // Stitched band, crown shading, brim underside, logo dot.
      for (const rx of [-4.4, -2.2, 0, 2.2, 4.4]) {
        line(ctx, R([[rx - 0.6, -2.8], [rx + 0.6, -2.8]]), "#f8f7ee", 0.75);
      }
      arcLine(ctx, hx - 1, hy - 4.4, 3.2, Math.PI * 1.15, Math.PI * 1.8,
        shadeHex(a.accent, 1.22), 1.05);
      line(ctx, profile
        ? R([[-7.9, -0.1], [9, -0.1]])
        : R([[-8.9 + sx, -0.1], [8.9 + sx, -0.1]]), accentDark, 0.95);
      if (!back) {
        dot(ctx, hx + sx * (diag ? 1.6 : profile ? 2.6 : 0), hy - 5.2,
          1.05, "#f8f7ee");
        dot(ctx, hx + sx * (diag ? 1.6 : profile ? 2.6 : 0), hy - 5.2,
          0.5, accentDark);
      }
      strand(-5.7, 0.7, -5.6, 4);
      if (!profile) strand(5.7, 0.7, 5.6, 4);
      if (back) { strand(-2.8, 0.6, -3, 4); strand(2.8, 0.6, 3, 4); }
      break;
    }
    case "swept": {
      // Swoop highlight following the sweep + strand lines.
      line(ctx, R([[-5.6, -5.6], [-0.5 + sx, -6.6], [5.6, -4.6]]),
        shadeHex(a.hair, 1.22), 1.1);
      strand(-6.2, -1.6, -6.7, 5.2);
      strand(-4.6, -2.8, -5, 3.6, hairLight);
      if (!profile) strand(6.3, -0.6, 6.5, 4.4);
      if (back) { strand(-2.6, -3.4, -2.8, 4.4); strand(2.8, -3.4, 3, 4.4); }
      break;
    }
  }
}

// Draw a duelist into an arbitrary canvas rect (overworld tiles).
export function drawDuelistAt(ctx: Ctx, a: Appearance, x: number, y: number, w: number, dir: Facing, frame: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(w / 32, w / 32);
  drawDuelist(ctx, a, dir, frame);
  ctx.restore();
}

export function DuelistSprite({ character, appearance, size = 48, dir = "down", frame = 0, label }: {
  character?: string; appearance?: Appearance; size?: number; dir?: Facing; frame?: number; label?: string;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const app = appearance ?? characterById(character ?? "ace").appearance;
  useLayoutEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    // Rendered at 4x and scaled down by CSS: crisp at any display
    // size, never a smeared/chunky upscale of the 32x36 source.
    ctx.setTransform(4, 0, 0, 4, 0, 0);
    ctx.clearRect(0, 0, 32, 36);
    drawDuelist(ctx, app, dir, frame);
  }, [app, dir, frame]);
  return (
    <canvas
      ref={ref}
      width={128}
      height={144}
      role="img"
      aria-label={label ?? "Duelist sprite"}
      style={{ width: size, height: (size * 36) / 32, display: "block", flex: "0 0 auto" }}
    />
  );
}
