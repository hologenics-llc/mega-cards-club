// 8-direction character animation math for the isometric town.
//
// Pure and testable: no canvas, no DOM, no clock reads (callers
// pass nowMs). sprites.tsx turns these poses into pixels;
// iso-free.ts and Overworld.tsx feed them movement. Classic view
// never imports this — its 4-dir/2-frame cycle is untouched.
//
// Directions are SCREEN directions (what the player sees): "down"
// walks toward the viewer, "down-right" toward the bottom-right
// corner, and so on. Grid movement maps through the iso
// projection first (a grid-east step is screen down-right), so
// sprites always face their on-screen travel.

import type { Facing } from "./sprites";

// Structurally identical to IsoDir8 in iso-town.ts (kept separate
// so this module doesn't import the renderer).
export type Dir8 =
  | "down" | "down-left" | "left" | "up-left"
  | "up" | "up-right" | "right" | "down-right";

// Animation pose, structurally identical to IsoPose in iso-town.ts.
// frame 0..7 = walk cycle, -1 = idle (idlePhase = breathing
// 0..1, blink = eyes closed this paint).
export interface AnimPose {
  dir8: Dir8;
  frame: number;
  idlePhase: number;
  blink: boolean;
}

export interface VecLike { x: number; y: number }

// Clockwise from screen-right, in screen space (y down):
// right 0°, down-right 45°, down 90°, ... up-right -45°.
const DIR8_BY_OCTANT: readonly Dir8[] = [
  "right", "down-right", "down", "down-left",
  "left", "up-left", "up", "up-right",
];

export const DIR8_ALL: readonly Dir8[] = [
  "down", "down-left", "left", "up-left",
  "up", "up-right", "right", "down-right",
];

// Unit screen vector each direction faces.
export const DIR8_VECTORS: Record<Dir8, VecLike> = {
  right: { x: 1, y: 0 },
  "down-right": { x: Math.SQRT1_2, y: Math.SQRT1_2 },
  down: { x: 0, y: 1 },
  "down-left": { x: -Math.SQRT1_2, y: Math.SQRT1_2 },
  left: { x: -1, y: 0 },
  "up-left": { x: -Math.SQRT1_2, y: -Math.SQRT1_2 },
  up: { x: 0, y: -1 },
  "up-right": { x: Math.SQRT1_2, y: -Math.SQRT1_2 },
};

export function dir8AngleDeg(dir: Dir8): number {
  const v = DIR8_VECTORS[dir];
  return (Math.atan2(v.y, v.x) * 180) / Math.PI;
}

// Nearest octant for a screen-space vector. Zero vector returns
// `fallback` (keep facing where you were). With `prev`, hysteresis
// widens the previous octant by `hysteresisDeg` on each side so a
// velocity wobbling near a 22.5° boundary (wall sliding, steering
// corrections) doesn't flicker between two facings frame to frame.
export function dir8FromScreenVector(
  v: VecLike,
  fallback: Dir8,
  prev?: Dir8 | null,
  hysteresisDeg = 6,
): Dir8 {
  if (v.x === 0 && v.y === 0) return fallback;
  const deg = (Math.atan2(v.y, v.x) * 180) / Math.PI;
  if (prev) {
    let diff = deg - dir8AngleDeg(prev);
    while (diff > 180) diff -= 360;
    while (diff < -180) diff += 360;
    if (Math.abs(diff) <= 22.5 + hysteresisDeg) return prev;
  }
  const octant = ((Math.round(deg / 45) % 8) + 8) % 8;
  return DIR8_BY_OCTANT[octant] as Dir8;
}

export function dir8FromFacing(f: Facing): Dir8 {
  return f;
}

// Diagonals collapse to their vertical component (toward/away
// from viewer) — that's what save data and incrystalction prompts
// care about; pure left/right stay left/right.
export function facingFromDir8(dir: Dir8): Facing {
  switch (dir) {
    case "down": case "down-left": case "down-right": return "down";
    case "up": case "up-left": case "up-right": return "up";
    case "left": return "left";
    case "right": return "right";
  }
}

export function dir8MirrorX(dir: Dir8): Dir8 {
  switch (dir) {
    case "left": return "right";
    case "right": return "left";
    case "down-left": return "down-right";
    case "down-right": return "down-left";
    case "up-left": return "up-right";
    case "up-right": return "up-left";
    default: return dir;
  }
}

// ---- Walk cycle ----
// 8 frames per full cycle (two steps: left contact ... right
// contact ...). The cycle is tied to DISTANCE, not time, so feet
// plant instead of sliding at any speed: one step per iso tile
// step (a grid step is hypot(22,11) ≈ 24.6 screen px), i.e. a
// 49.2px stride. At the player's 104px/s top speed that's ~2.1
// cycles/sec (~17 frame changes/sec); NPCs take exactly one
// footfall per patrol tile.
export const WALK_FRAMES = 8;
export const WALK_STRIDE_PX = 2 * Math.hypot(22, 11); // ~49.19px, 2 tile steps
export const WALK_STEP_PX = WALK_STRIDE_PX / 2;
export const WALK_FRAME_PX = WALK_STRIDE_PX / WALK_FRAMES;

export function walkFrameFromDistance(distPx: number): number {
  const f = Math.floor(distPx / WALK_FRAME_PX + 1e-9) % WALK_FRAMES;
  return f < 0 ? f + WALK_FRAMES : f;
}

// Fractional cycle position 0..1 (for shadow bob / phase math).
export function walkPhaseFromDistance(distPx: number): number {
  const p = (distPx / WALK_STRIDE_PX) % 1;
  return p < 0 ? p + 1 : p;
}

export interface WalkPoseParams {
  phase: number; // 0..1 through the cycle
  legSwing: number; // -1..1, +1 = left leg fully forward (contact)
  kneeL: number; // 0..1 left knee lift (swing-through)
  kneeR: number; // 0..1 right knee lift
  armSwing: number; // -1..1, counter to legSwing (+1 = left arm fwd)
  bobY: number; // body vertical offset, sprite px (<= 0, 2/cycle)
  swayX: number; // weight shift toward stance leg, sprite px
  lean: number; // forward lean amount 0..1 (scaled by facing)
  hairSway: number; // -1..1 lagged sway for ponytail/long hair/hem
}

// Pose parameters for a walk frame. Frame map (standard 8-frame
// cycle): 0 left contact, 1 down, 2 passing (right leg swings
// through, knee up), 3 up, 4 right contact, 5 down, 6 passing
// (left knee up), 7 up. Bob peaks (body highest) at passing.
export function walkPoseParams(frame: number): WalkPoseParams {
  const f = ((frame % WALK_FRAMES) + WALK_FRAMES) % WALK_FRAMES;
  const t = (f / WALK_FRAMES) * Math.PI * 2;
  const legSwing = Math.cos(t);
  return {
    phase: f / WALK_FRAMES,
    legSwing,
    // Left leg swings forward during frames 4..8, lift peaks at 6.
    kneeL: Math.max(0, Math.sin(t - Math.PI)),
    kneeR: Math.max(0, Math.sin(t)),
    armSwing: -legSwing,
    bobY: 0.55 * Math.cos(2 * t) - 0.55,
    swayX: 0.85 * Math.sin(t),
    lean: 0.75 + 0.25 * Math.abs(Math.sin(t)),
    // Hair/hem trail the body: same sway, ~50° of phase behind.
    hairSway: Math.sin(t - 0.9),
  };
}

// ---- Idle: breathing + blinking ----
// Breathing ~2.8s cycle; blink ~120ms every ~3.2-5.0s. Both are
// seeded per character (npc id / "player") so a town full of idle
// NPCs never breathes or blinks in sync. Deterministic in nowMs.
export const IDLE_BREATH_MS = 2800;
export const BLINK_MS = 120;

function seedHash(seed: string | number): number {
  const s = String(seed);
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967296; // 0..1
}

export function idlePoseAt(
  nowMs: number,
  seed: string | number,
): { idlePhase: number; blink: boolean } {
  const h1 = seedHash(seed);
  const h2 = seedHash(`${seed}#blink`);
  const idlePhase = (((nowMs + h1 * IDLE_BREATH_MS) % IDLE_BREATH_MS) +
    IDLE_BREATH_MS) % IDLE_BREATH_MS / IDLE_BREATH_MS;
  const blinkCycle = 3200 + h2 * 1800; // 3.2s..5.0s per character
  const bt = (((nowMs + h2 * blinkCycle) % blinkCycle) + blinkCycle) % blinkCycle;
  return { idlePhase, blink: bt < BLINK_MS };
}

// Quantize breathing phase for sprite-cache keys: 8 steps per
// breath is plenty at chibi scale and bounds the cache.
export const IDLE_PHASE_STEPS = 8;
export function quantizeIdlePhase(phase: number): number {
  const q = Math.floor((((phase % 1) + 1) % 1) * IDLE_PHASE_STEPS);
  return q / IDLE_PHASE_STEPS;
}

// ---- Pose assembly helpers (shared by player + NPC wiring) ----

export function walkPose(dir8: Dir8, distPx: number): AnimPose {
  return {
    dir8,
    frame: walkFrameFromDistance(distPx),
    idlePhase: 0,
    blink: false,
  };
}

export function idlePose(dir8: Dir8, nowMs: number, seed: string | number): AnimPose {
  const { idlePhase, blink } = idlePoseAt(nowMs, seed);
  return { dir8, frame: -1, idlePhase, blink };
}

// One-call pose from motion state: walking -> distance-driven
// 8-frame cycle; still -> seeded breathing/blink idle.
export function poseFromMotion(opts: {
  dir8: Dir8;
  moving: boolean;
  distPx: number;
  nowMs: number;
  seed: string | number;
}): AnimPose {
  return opts.moving
    ? walkPose(opts.dir8, opts.distPx)
    : idlePose(opts.dir8, opts.nowMs, opts.seed);
}

// Cache key fragment for a pose: walk frames key exactly, idle
// keys on quantized breathing step + blink, so the sprite cache
// holds at most 8 dirs x (8 walk + 8 idle + 8 blink-idle) per
// character.
export function poseCacheKey(pose: AnimPose): string {
  return pose.frame >= 0
    ? `${pose.dir8}|w${pose.frame}`
    : `${pose.dir8}|i${Math.round(quantizeIdlePhase(pose.idlePhase) * IDLE_PHASE_STEPS)}${pose.blink ? "b" : ""}`;
}
