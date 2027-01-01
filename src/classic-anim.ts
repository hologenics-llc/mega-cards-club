// Classic 2D character animation math.
//
// Pure and testable: no canvas, no DOM, no clock reads (callers
// pass nowMs). sprites.tsx turns these poses into pixels;
// Overworld/Interior feed them distance actually travelled.
//
// The walk cycle is 16 frames over a two-tile stride (one
// footfall per tile). It is tied to DISTANCE, not time, so the
// cadence stays planted at any step duration or paint rate:
// discrete mode paints 8 sub-frames per tile, smooth mode paints
// every display frame, and both land on the same frame for the
// same travelled distance. Frame 0 is reserved for idle;
// walk frames are 1..16.

export const CLASSIC_WALK_FRAMES = 16;
export const CLASSIC_TILE_PX = 32;
export const CLASSIC_STRIDE_PX = CLASSIC_TILE_PX * 2; // two footfalls
export const CLASSIC_FRAME_PX = CLASSIC_STRIDE_PX / CLASSIC_WALK_FRAMES; // 4px

export function classicWalkFrameFromDistance(
  distPx: number, tilePx: number = CLASSIC_TILE_PX,
): number {
  const framePx = (tilePx * 2) / CLASSIC_WALK_FRAMES;
  const f = Math.floor(distPx / framePx + 1e-9) % CLASSIC_WALK_FRAMES;
  return (f < 0 ? f + CLASSIC_WALK_FRAMES : f) + 1; // 1..16
}

export function classicWalkPhaseFromDistance(
  distPx: number, tilePx: number = CLASSIC_TILE_PX,
): number {
  const p = (distPx / (tilePx * 2)) % 1;
  return p < 0 ? p + 1 : p;
}

export interface ClassicWalkPoseParams {
  phase: number; // 0..1 through the cycle
  legSwing: number; // -1..1, +1 = left leg fully forward (contact)
  kneeL: number; // 0..1 left knee lift (swing-through)
  kneeR: number; // 0..1 right knee lift
  armSwing: number; // -1..1, counter to legs (+1 = left arm fwd)
  bobY: number; // body vertical offset, sprite px (<= 0, 2/cycle)
  swayX: number; // weight shift toward stance leg, sprite px
  lean: number; // 0..1 forward-lean amount (scaled by facing)
  hairSway: number; // -1..1 lagged sway for hair/ponytail/dress hem
}

// Pose parameters for a walk frame (1..16; values outside wrap).
// Frame map: 1 left contact, 3 down, 5 passing (right knee up),
// 7 up, 9 right contact, 11 down, 13 passing (left knee up),
// 15 up — with the even frames interpolating between them, so
// no pose ever jumps more than one 22.5-degree phase step.
export function classicWalkPoseParams(frame: number): ClassicWalkPoseParams {
  const f = (((frame - 1) % CLASSIC_WALK_FRAMES) + CLASSIC_WALK_FRAMES)
    % CLASSIC_WALK_FRAMES;
  const t = (f / CLASSIC_WALK_FRAMES) * Math.PI * 2;
  const legSwing = Math.cos(t);
  return {
    phase: f / CLASSIC_WALK_FRAMES,
    legSwing,
    // Left leg swings forward during the second half of the
    // cycle; its lift peaks at passing (frame 13).
    kneeL: Math.max(0, Math.sin(t - Math.PI)),
    kneeR: Math.max(0, Math.sin(t)),
    // Arms counter-swing with a slight phase lag behind the legs,
    // which reads as relaxed rather than metronomic.
    armSwing: -Math.cos(t - 0.35),
    // Body lowest at contact, highest at passing, twice a cycle.
    bobY: -0.55 + 0.35 * (1 - Math.cos(2 * t)) / 2,
    swayX: 0.7 * Math.sin(t),
    lean: 0.7 + 0.3 * Math.abs(Math.sin(t)),
    // Hair/hem trail the body sway by ~50 degrees of phase.
    hairSway: Math.sin(t - 0.9),
  };
}

// ---- Idle: breathing + blinking ----
// Same seeded scheme the iso rig used: breathing ~2.8s, blink
// ~120ms every ~3.2-5.0s, seeded per character so a town of
// idle NPCs never syncs. Classic paints zero idle frames, so
// these poses only advance when something else paints (another
// character walking, a menu, a dialogue) — the look is retained
// without an idle repaint timer.
export const CLASSIC_IDLE_BREATH_MS = 2800;
export const CLASSIC_BLINK_MS = 120;

function seedHash(seed: string | number): number {
  const s = String(seed);
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967296; // 0..1
}

export function classicIdlePoseAt(
  nowMs: number,
  seed: string | number,
): { idlePhase: number; blink: boolean } {
  const h1 = seedHash(seed);
  const h2 = seedHash(`${seed}#blink`);
  const idlePhase = (((nowMs + h1 * CLASSIC_IDLE_BREATH_MS)
    % CLASSIC_IDLE_BREATH_MS) + CLASSIC_IDLE_BREATH_MS)
    % CLASSIC_IDLE_BREATH_MS / CLASSIC_IDLE_BREATH_MS;
  const blinkCycle = 3200 + h2 * 1800; // 3.2s..5.0s per character
  const bt = (((nowMs + h2 * blinkCycle) % blinkCycle) + blinkCycle)
    % blinkCycle;
  return { idlePhase, blink: bt < CLASSIC_BLINK_MS };
}

// Quantize breathing for sprite-cache keys: 8 steps per breath
// bounds idle variants at 8 x blink per direction/character.
export const CLASSIC_IDLE_PHASE_STEPS = 8;
export function quantizeClassicIdlePhase(phase: number): number {
  const q = Math.floor((((phase % 1) + 1) % 1) * CLASSIC_IDLE_PHASE_STEPS);
  return q / CLASSIC_IDLE_PHASE_STEPS;
}

export interface ClassicIdleOptions {
  idlePhase: number; // breathing 0..1
  blink: boolean;
}

// Cache-key fragment for a classic sprite: walk frames key
// exactly (1..16); idle keys on quantized breath + blink.
export function classicSpriteCacheKey(
  dir: string,
  frame: number,
  idle?: ClassicIdleOptions,
): string {
  if (frame > 0) return `${dir}|w${frame}`;
  if (!idle) return `${dir}|idle`;
  const q = Math.round(
    quantizeClassicIdlePhase(idle.idlePhase) * CLASSIC_IDLE_PHASE_STEPS,
  );
  return `${dir}|i${q}${idle.blink ? "b" : ""}`;
}
