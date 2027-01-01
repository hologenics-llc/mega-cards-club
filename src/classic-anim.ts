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
//
// East/west follow-up (Jan 1 2027, Rusty: profile looked
// "super fast, like running in place" while north/south was
// fine): at ~4.6 tiles/sec, two footfalls per tile is ~9
// steps/sec, and profile is where the full leg swing shows.
// Profile facings now run a 1.5-tile cycle (24 frames at the
// same 2px/frame density, ~6 steps/sec) with stance shortened
// to 40% of the cycle. Exact ground-lock would need
// AMP = stride*0.40/2 = 9.6 ground px, but that split read
// as legs far too long (see drawn amp below), so profile
// accepts ~63% town ground-lock for chibi proportions.
// The brief double-swing
// gap reads as the passing moment; arms/bob/sway are calmed
// so the upper body stops pumping at leg frequency.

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

// Profile (east/west) cycle: 1.5 tiles, 24 frames, stance 40%.
export type ClassicFacing = "down" | "up" | "left" | "right";
export const CLASSIC_PROFILE_WALK_FRAMES = 24;
export const CLASSIC_PROFILE_STRIDE_TILES = 1.5;
export const CLASSIC_PROFILE_STANCE_FRACTION = 0.40;
export const CLASSIC_PROFILE_FOOT_AMP_GROUND_PX =
  CLASSIC_TILE_PX * CLASSIC_PROFILE_STRIDE_TILES
  * CLASSIC_PROFILE_STANCE_FRACTION / 2; // 9.6
// Drawn profile amplitude, deliberately BELOW exact ground
// lock (Rusty Jan 1 2027: at 9.84px the legs read as splits,
// extending far forward/backward for chibi proportions).
// 6.5 sprite px = ~63% of exact town ground-lock, ~54%
// interior — a documented slight-skate tradeoff for look;
// cadence (1.5-tile/24-frame) and stance trajectory stay
// calm/linear. North/south unchanged.
export const CLASSIC_PROFILE_FOOT_AMP_SPRITE_PX = 6.5;

export function classicIsProfile(dir: ClassicFacing): boolean {
  return dir === "left" || dir === "right";
}
export function classicWalkFramesFor(dir: ClassicFacing): number {
  return classicIsProfile(dir)
    ? CLASSIC_PROFILE_WALK_FRAMES : CLASSIC_WALK_FRAMES;
}

export function classicWalkFrameFromDistance(
  distPx: number, tilePx: number = CLASSIC_TILE_PX,
  dir: ClassicFacing = "down",
): number {
  const frames = classicWalkFramesFor(dir);
  const framePx = tilePx / CLASSIC_WALK_FRAMES; // 2px at town scale
  const f = Math.floor(distPx / framePx + 1e-9) % frames;
  return (f < 0 ? f + frames : f) + 1; // 1..16 front/back, 1..24 profile
}

export function classicWalkPhaseFromDistance(
  distPx: number, tilePx: number = CLASSIC_TILE_PX,
  dir: ClassicFacing = "down",
): number {
  const stridePx = tilePx * (classicIsProfile(dir)
    ? CLASSIC_PROFILE_STRIDE_TILES : 1);
  const p = (distPx / stridePx) % 1;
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
function footPose(u: number, stanceFraction = 0.5): ClassicFootPose {
  const uu = ((u % 1) + 1) % 1;
  if (uu < stanceFraction) {
    // Linear +1 -> -1 over stance: constant backward velocity.
    return { travel: 1 - 2 * uu / stanceFraction, lift: 0, stance: true };
  }
  const s = (uu - stanceFraction) / (1 - stanceFraction); // swing 0..1
  const ease = s * s * (3 - 2 * s); // smoothstep
  return {
    travel: -1 + 2 * ease,
    lift: Math.sin(s * Math.PI),
    stance: false,
  };
}

// Pose parameters for a walk frame (front/back 1..16, profile
// 1..24; values outside wrap). Frame map front/back: 1 left
// contact, 5 passing, 9 right contact, 13 passing. Profile:
// 1 left contact, 7 right passing, 13 right contact, 19 left
// passing — same contacts, stretched over 1.5 tiles.
export function classicWalkPoseParams(
  frame: number, dir: ClassicFacing = "down",
): ClassicWalkPoseParams {
  const profile = classicIsProfile(dir);
  const frames = classicWalkFramesFor(dir);
  const f = (((frame - 1) % frames) + frames) % frames;
  const phase = f / frames;
  const t = phase * Math.PI * 2;
  const stance = profile ? CLASSIC_PROFILE_STANCE_FRACTION : 0.5;
  const footL = footPose(phase, stance);
  const footR = footPose(phase + 0.5, stance);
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
    // Profile arms are calmed to 55% — full counter-pump at
    // profile read as running in place.
    armSwing: (footR.travel - footL.travel) / 2 * (profile ? 0.55 : 1),
    // Body lowest at contact, highest at passing, twice a cycle.
    // Profile bob/sway/lean/hair all calmed with the arms.
    bobY: profile
      ? -0.32 + 0.2 * (1 - Math.cos(2 * t)) / 2
      : -0.55 + 0.35 * (1 - Math.cos(2 * t)) / 2,
    swayX: (profile ? 0.32 : 0.7) * Math.sin(t),
    lean: profile
      ? 0.45 + 0.15 * Math.abs(Math.sin(t))
      : 0.7 + 0.3 * Math.abs(Math.sin(t)),
    // Hair/hem trail the body sway by ~50 degrees of phase.
    hairSway: Math.sin(t - 0.9) * (profile ? 0.6 : 1),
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
// exactly (1..16 front/back, 1..24 profile — dir is in the
// key, so ranges never collide); idle keys on breath + blink.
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
