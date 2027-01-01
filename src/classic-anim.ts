// Classic 2D character animation math.
//
// Pure and testable: no canvas, no DOM, no clock reads (callers
// pass nowMs). sprites.tsx turns these poses into pixels;
// Overworld/Interior feed them distance actually travelled.
//
// Ground-lock audit (Jan 1 2027, Rusty: "sliding on the
// ground"): the old cycle was 16 frames over a TWO-tile stride
// with a cosine leg swing of 4.4 sprite px. A stance foot must
// move backward relative to the body at exactly ground speed;
// cosine swing peaked at ~40% of ground speed (town) and
// averaged ~27%, so the planted foot skated forward with the
// body. Front/back facings had no travel-axis foot offset at
// all. Fix: the cycle is now 16 frames over a ONE-tile stride
// (two footfalls per tile), and each foot's travel offset is
// piecewise — LINEAR through stance (constant backward
// velocity, ground-locked by construction) and eased through
// swing with a lift arc. Frame 0 is reserved for idle; walk
// frames are 1..16.

export const CLASSIC_WALK_FRAMES = 16;
export const CLASSIC_TILE_PX = 32;
// One full cycle (two footfalls) per tile travelled.
export const CLASSIC_STRIDE_PX = CLASSIC_TILE_PX;
export const CLASSIC_FRAME_PX = CLASSIC_STRIDE_PX / CLASSIC_WALK_FRAMES; // 2px
// Travel amplitude that makes stance velocity exactly
// -ground speed: stance spans half the stride and the foot
// travels +AMP -> -AMP linearly, so d(offset)/d(distance) =
// -2*AMP / (STRIDE/2) = -1 when AMP = STRIDE/4.
export const CLASSIC_FOOT_AMP_GROUND_PX = CLASSIC_STRIDE_PX / 4; // 8
// Sprite-space amplitude actually drawn (side view). The town
// sprite is blitted 30px wide from a 32px box (scale 0.9375),
// so 8.2 sprite px = 7.69 ground px = 96% of exact ground
// lock; interiors blit 32px on a 40px tile (exact would need
// 10 sprite px, a split wider than the chibi legs allow), so
// interiors land at 82%. Both are far above the old ~27-40%.
export const CLASSIC_FOOT_AMP_SPRITE_PX = 8.2;

export function classicWalkFrameFromDistance(
  distPx: number, tilePx: number = CLASSIC_TILE_PX,
): number {
  const framePx = tilePx / CLASSIC_WALK_FRAMES;
  const f = Math.floor(distPx / framePx + 1e-9) % CLASSIC_WALK_FRAMES;
  return (f < 0 ? f + CLASSIC_WALK_FRAMES : f) + 1; // 1..16
}

export function classicWalkPhaseFromDistance(
  distPx: number, tilePx: number = CLASSIC_TILE_PX,
): number {
  const p = (distPx / tilePx) % 1;
  return p < 0 ? p + 1 : p;
}

export interface ClassicFootPose {
  // Travel-axis offset, -1..1 (+1 = fully forward at contact,
  // -1 = fully back at toe-off). Linear through stance.
  travel: number;
  lift: number; // 0..1 swing lift (0 throughout stance)
  stance: boolean;
}

export interface ClassicWalkPoseParams {
  phase: number; // 0..1 through the cycle
  footL: ClassicFootPose;
  footR: ClassicFootPose;
  legSwing: number; // -1..1, +1 = left leg fully forward (contact)
  kneeL: number; // 0..1 left knee lift (swing-through)
  kneeR: number; // 0..1 right knee lift
  armSwing: number; // -1..1, counter to legs (+1 = left arm fwd)
  bobY: number; // body vertical offset, sprite px (<= 0, 2/cycle)
  swayX: number; // weight shift toward stance leg, sprite px
  lean: number; // 0..1 forward-lean amount (scaled by facing)
  hairSway: number; // -1..1 lagged sway for hair/ponytail/dress hem
}

// One foot's trajectory. `u` is 0..1 through this foot's own
// cycle starting at its contact: u in [0, 0.5) is stance
// (travel +1 -> -1 LINEARLY, so relative velocity is constant
// and ground-locked), u in [0.5, 1) is swing (travel eases
// -1 -> +1 with a lift arc, decelerating into the next plant).
function footPose(u: number): ClassicFootPose {
  const uu = ((u % 1) + 1) % 1;
  if (uu < 0.5) {
    return { travel: 1 - 4 * uu, lift: 0, stance: true };
  }
  const s = (uu - 0.5) * 2; // 0..1 through swing
  const ease = s * s * (3 - 2 * s); // smoothstep
  return {
    travel: -1 + 2 * ease,
    lift: Math.sin(s * Math.PI),
    stance: false,
  };
}

// Pose parameters for a walk frame (1..16; values outside wrap).
// Frame map: 1 left contact, 5 passing (right foot swinging),
// 9 right contact, 13 passing (left foot swinging).
export function classicWalkPoseParams(frame: number): ClassicWalkPoseParams {
  const f = (((frame - 1) % CLASSIC_WALK_FRAMES) + CLASSIC_WALK_FRAMES)
    % CLASSIC_WALK_FRAMES;
  const phase = f / CLASSIC_WALK_FRAMES;
  const t = phase * Math.PI * 2;
  const footL = footPose(phase);
  const footR = footPose(phase + 0.5);
  return {
    phase,
    footL,
    footR,
    legSwing: (footL.travel - footR.travel) / 2,
    kneeL: footL.lift,
    kneeR: footR.lift,
    // Arms counter-swing the legs, following the same
    // stance/swing trajectory so hands plant-and-swing with
    // the opposite foot instead of gliding on a cosine.
    armSwing: (footR.travel - footL.travel) / 2,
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
