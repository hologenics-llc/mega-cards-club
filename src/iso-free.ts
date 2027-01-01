// Free (continuous) movement for the isometric Card Club Town.
//
// Classic view keeps discrete tile stepping untouched; this module
// is only used when the isometric town view is active. Positions
// here are tile-space CENTERS (floats): tile (x,y) has center
// (x+0.5, y+0.5). The Overworld converts to its px/py convention
// (px = cx - 0.5) for rendering/depth, and persists the nearest
// tile (floor of center) — no save format change.
//
// Velocity is reasoned about in SCREEN space: the input vector
// (D-pad/keyboard, 8-way with diagonal combos) is normalized in
// screen space so diagonal movement is the same speed as cardinal
// movement on screen, then converted to a grid-space velocity via
// the iso projection inverse. Acceleration/deceleration also happen
// in screen space for a consistent feel in every direction.
//
// Collision is a circle (radius in tiles) against blocked tiles,
// resolved axis-by-axis in grid space: building faces, fences and
// pond banks are grid-axis aligned, so axis separation gives clean
// wall sliding along them. NPCs are soft circles: the player is
// pushed out of overlap but can always slide around them.

import { ISO_TILE_H, ISO_TILE_W } from "./iso";
import {
  dir8FromFacing, dir8FromScreenVector, poseFromMotion,
  walkFrameFromDistance, type AnimPose, type Dir8,
} from "./iso-anim";
import type { Facing } from "./sprites";

export type { AnimPose, Dir8 };

export interface Vec { x: number; y: number }

export const ISO_FREE_RADIUS = 0.3; // player collision circle, tiles
export const ISO_FREE_NPC_RADIUS = 0.3;
export const ISO_FREE_MAX_SCREEN_SPEED = 104; // iso world px / sec
export const ISO_FREE_ACCEL = 720; // screen px / sec^2 (start)
export const ISO_FREE_DECEL = 900; // screen px / sec^2 (stop)
const STOP_EPSILON = 2; // screen px/sec below which we snap to rest

export type BlockedFn = (tileX: number, tileY: number) => boolean;

// Held screen directions -> normalized screen input vector.
// Combos (▲+▶) give true diagonals; opposing pairs cancel.
export function isoScreenInput(held: readonly Facing[]): Vec {
  let x = 0, y = 0;
  for (const d of held) {
    if (d === "up") y -= 1;
    else if (d === "down") y += 1;
    else if (d === "left") x -= 1;
    else x += 1;
  }
  const len = Math.hypot(x, y);
  return len > 0 ? { x: x / len, y: y / len } : { x: 0, y: 0 };
}

// Screen velocity (iso world px/sec) -> grid velocity (tiles/sec).
// Inverse of the projection derivative:
//   screenDx = (legendaryDeed - gy) * TILE_W/2, screenDy = (legendaryDeed + gy) * TILE_H/2.
export function isoScreenVelToGrid(sx: number, sy: number): Vec {
  const a = sx / (ISO_TILE_W / 2);
  const b = sy / (ISO_TILE_H / 2);
  return { x: (a + b) / 2, y: (b - a) / 2 };
}

export function isoGridVelToScreen(legendaryDeed: number, gy: number): Vec {
  return {
    x: (legendaryDeed - gy) * (ISO_TILE_W / 2),
    y: (legendaryDeed + gy) * (ISO_TILE_H / 2),
  };
}

// 4-way sprite facing for a screen-space direction. Ties (exact
// diagonals) prefer the hint (last direction pressed) when it is
// one of the two components, else vertical.
export function isoFacingFromScreen(v: Vec, hint?: Facing | null): Facing | null {
  if (v.x === 0 && v.y === 0) return null;
  const ax = Math.abs(v.x), ay = Math.abs(v.y);
  if (Math.abs(ax - ay) < 1e-9 && hint) {
    if (hint === "up" && v.y < 0) return "up";
    if (hint === "down" && v.y > 0) return "down";
    if (hint === "left" && v.x < 0) return "left";
    if (hint === "right" && v.x > 0) return "right";
  }
  if (ay >= ax) return v.y < 0 ? "up" : "down";
  return v.x < 0 ? "left" : "right";
}

// Nearest tile for a center position (what gets persisted).
export function isoNearestTile(cx: number, cy: number): { x: number; y: number } {
  return { x: Math.floor(cx), y: Math.floor(cy) };
}

// Circle (center cx,cy, radius r, tile units) vs blocked tiles.
export function isoCircleCollides(
  cx: number, cy: number, r: number, isBlocked: BlockedFn,
): boolean {
  const x0 = Math.floor(cx - r), x1 = Math.floor(cx + r);
  const y0 = Math.floor(cy - r), y1 = Math.floor(cy + r);
  for (let ty = y0; ty <= y1; ty++) {
    for (let tx = x0; tx <= x1; tx++) {
      if (!isBlocked(tx, ty)) continue;
      const nx = Math.max(tx, Math.min(cx, tx + 1));
      const ny = Math.max(ty, Math.min(cy, ty + 1));
      const dx = cx - nx, dy = cy - ny;
      if (dx * dx + dy * dy < r * r - 1e-12) return true;
    }
  }
  return false;
}

export interface IsoFreeState {
  cx: number; cy: number; // center, tile units
  vx: number; vy: number; // grid velocity, tiles/sec
  facing: Facing; // 4-way, for save data / prompts
  dir8: Dir8; // 8-way screen facing for the iso sprite
  frame: number; // 0..7 walk cycle, -1 idle
  walkDist: number; // screen px actually travelled (drives frame)
}

export function isoFreeSpawn(tileX: number, tileY: number, facing: Facing): IsoFreeState {
  return {
    cx: tileX + 0.5, cy: tileY + 0.5, vx: 0, vy: 0,
    facing, dir8: dir8FromFacing(facing), frame: -1, walkDist: 0,
  };
}

// Current animation pose: 8-frame walk while moving, seeded
// breathing/blink idle at rest.
export function isoFreePose(
  s: IsoFreeState, nowMs: number, seed: string | number = "player",
): AnimPose {
  return poseFromMotion({
    dir8: s.dir8,
    moving: isoFreeSpeedScreen(s) > STOP_EPSILON,
    distPx: s.walkDist,
    nowMs,
    seed,
  });
}

export function isoFreeSpeedScreen(s: IsoFreeState): number {
  const v = isoGridVelToScreen(s.vx, s.vy);
  return Math.hypot(v.x, v.y);
}

export interface IsoNpcCircle { cx: number; cy: number }

// Advance free movement by dt seconds toward the target screen
// velocity implied by `input` (normalized screen vector; {0,0} =
// decelerate to stop). `targetScreenVel` overrides input (used by
// tap-to-move steering, which computes its own desired velocity).
// Mutates and returns state. Returns true while still moving (or
// decelerating) so the caller knows to keep the rAF loop alive.
export function isoFreeStep(
  s: IsoFreeState,
  input: Vec,
  dt: number,
  isBlocked: BlockedFn,
  npcs: readonly IsoNpcCircle[] = [],
  opts: { targetScreenVel?: Vec; facingHint?: Facing | null } = {},
): boolean {
  const stepDt = Math.max(0, Math.min(dt, 0.05));
  if (stepDt === 0) return isoFreeSpeedScreen(s) > STOP_EPSILON;

  let target = opts.targetScreenVel ?? {
    x: input.x * ISO_FREE_MAX_SCREEN_SPEED,
    y: input.y * ISO_FREE_MAX_SCREEN_SPEED,
  };
  // NPC avoidance: rotate the desired velocity away from a nearby
  // NPC we're heading at, so steering/manual movement arcs around
  // them instead of sticking head-on at contact distance. The
  // rotation grows as distance closes (up to ~70 degrees).
  const targetSpeed = Math.hypot(target.x, target.y);
  if (targetSpeed > 0) {
    for (const n of npcs) {
      const dx = n.cx - s.cx, dy = n.cy - s.cy;
      const dist = Math.hypot(dx, dy);
      if (dist > 1.0 || dist < 1e-6) continue;
      const toNpcScreen = isoGridVelToScreen(dx / dist, dy / dist);
      const tnLen = Math.hypot(toNpcScreen.x, toNpcScreen.y) || 1;
      const ux = toNpcScreen.x / tnLen, uy = toNpcScreen.y / tnLen;
      const tx = target.x / targetSpeed, ty = target.y / targetSpeed;
      const toward = tx * ux + ty * uy;
      if (toward <= 0.2) continue;
      const cross = tx * uy - ty * ux;
      const side = cross > 0.05 ? -1 : 1;
      const angle = side * toward *
        Math.max(0, Math.min(1, (1.0 - dist) / 0.4)) * 1.2;
      const cos = Math.cos(angle), sin = Math.sin(angle);
      target = {
        x: target.x * cos - target.y * sin,
        y: target.x * sin + target.y * cos,
      };
    }
  }
  // Accelerate in screen space toward the target velocity.
  const cur = isoGridVelToScreen(s.vx, s.vy);
  const dvx = target.x - cur.x, dvy = target.y - cur.y;
  const dvLen = Math.hypot(dvx, dvy);
  const rate = (target.x === 0 && target.y === 0)
    ? ISO_FREE_DECEL : ISO_FREE_ACCEL;
  let nextScreen: Vec;
  if (dvLen <= rate * stepDt) {
    nextScreen = { ...target };
  } else {
    nextScreen = {
      x: cur.x + (dvx / dvLen) * rate * stepDt,
      y: cur.y + (dvy / dvLen) * rate * stepDt,
    };
  }
  if (target.x === 0 && target.y === 0 &&
      Math.hypot(nextScreen.x, nextScreen.y) <= STOP_EPSILON) {
    nextScreen = { x: 0, y: 0 };
  }
  const gv = isoScreenVelToGrid(nextScreen.x, nextScreen.y);
  s.vx = gv.x; s.vy = gv.y;

  const facing = isoFacingFromScreen(
    target.x !== 0 || target.y !== 0 ? target : nextScreen,
    opts.facingHint,
  );
  if (facing) s.facing = facing;
  // 8-way sprite facing follows actual velocity once moving (so
  // wall slides face the slide), and the intended direction at
  // rest / first step (turning against a wall). Hysteresis keeps
  // diagonals from flickering near octant boundaries.
  const nextSpeed = Math.hypot(nextScreen.x, nextScreen.y);
  const dirVec = nextSpeed > 10 ? nextScreen : target;
  s.dir8 = dir8FromScreenVector(dirVec, s.dir8, s.dir8);

  // Integrate in substeps so a fast frame can't tunnel through a
  // fence/pond tile or skip a door trigger tile.
  const startCx = s.cx, startCy = s.cy;
  const disp = Math.hypot(s.vx, s.vy) * stepDt;
  const sub = Math.max(1, Math.min(24, Math.ceil(disp / 0.06)));
  const h = stepDt / sub;
  for (let i = 0; i < sub; i++) {
    moveAxis(s, s.vx * h, 0, isBlocked);
    moveAxis(s, 0, s.vy * h, isBlocked);
    pushOutOfNpcs(s, npcs, isBlocked);
  }

  const speed = isoFreeSpeedScreen(s);
  if (speed > STOP_EPSILON) {
    // Walk cycle advances by distance ACTUALLY travelled on
    // screen (post-collision), so feet plant instead of sliding
    // when grinding along a wall.
    const moved = isoGridVelToScreen(s.cx - startCx, s.cy - startCy);
    s.walkDist += Math.hypot(moved.x, moved.y);
    s.frame = walkFrameFromDistance(s.walkDist);
    return true;
  }
  s.vx = 0; s.vy = 0; s.frame = -1;
  return false;
}

// Move along one grid axis with circle collision; on impact, clamp
// to the contact point (bisection) and kill that axis' velocity so
// the other axis keeps sliding along the wall.
function moveAxis(
  s: IsoFreeState, dx: number, dy: number, isBlocked: BlockedFn,
) {
  if (dx === 0 && dy === 0) return;
  const nx = s.cx + dx, ny = s.cy + dy;
  if (!isoCircleCollides(nx, ny, ISO_FREE_RADIUS, isBlocked)) {
    s.cx = nx; s.cy = ny;
    return;
  }
  let lo = 0, hi = 1;
  for (let i = 0; i < 10; i++) {
    const mid = (lo + hi) / 2;
    if (isoCircleCollides(s.cx + dx * mid, s.cy + dy * mid, ISO_FREE_RADIUS, isBlocked)) {
      hi = mid;
    } else {
      lo = mid;
    }
  }
  s.cx += dx * lo;
  s.cy += dy * lo;
  if (dx !== 0) s.vx = 0;
  if (dy !== 0) s.vy = 0;
}

// Soft NPC collision: push the player out of overlap along the
// center line. If the push would enter a wall, stay put and cancel
// the velocity component toward the NPC (slide around instead).
function pushOutOfNpcs(
  s: IsoFreeState, npcs: readonly IsoNpcCircle[], isBlocked: BlockedFn,
) {
  const minDist = ISO_FREE_RADIUS + ISO_FREE_NPC_RADIUS;
  for (const n of npcs) {
    let dx = s.cx - n.cx, dy = s.cy - n.cy;
    let dist = Math.hypot(dx, dy);
    if (dist >= minDist) continue;
    if (dist < 1e-6) { dx = 0; dy = 1; dist = 1; }
    const px = n.cx + (dx / dist) * minDist;
    const py = n.cy + (dy / dist) * minDist;
    if (!isoCircleCollides(px, py, ISO_FREE_RADIUS, isBlocked)) {
      s.cx = px; s.cy = py;
    } else {
      const ux = dx / dist, uy = dy / dist;
      const toward = -(s.vx * ux + s.vy * uy);
      if (toward > 0) { s.vx += ux * toward; s.vy += uy * toward; }
    }
  }
}

// Can the collision circle travel the straight segment a->b?
// Sampled finely enough that fence corners can't be clipped.
export function isoSegmentClear(
  a: Vec, b: Vec, isBlocked: BlockedFn,
  npcs: readonly IsoNpcCircle[] = [],
): boolean {
  const dist = Math.hypot(b.x - a.x, b.y - a.y);
  const steps = Math.max(1, Math.ceil(dist / 0.05));
  const minNpc = ISO_FREE_RADIUS + ISO_FREE_NPC_RADIUS;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const x = a.x + (b.x - a.x) * t;
    const y = a.y + (b.y - a.y) * t;
    if (isoCircleCollides(x, y, ISO_FREE_RADIUS, isBlocked)) return false;
    for (const n of npcs) {
      if (Math.hypot(x - n.cx, y - n.cy) < minNpc) return false;
    }
  }
  return true;
}

// Greedy line-of-sight shortcutting of a BFS tile-center path, so
// tap-to-move steers in smooth diagonals instead of staircase
// tile-hopping. The final waypoint is always kept.
export function isoSmoothPath(
  from: Vec, waypoints: readonly Vec[], isBlocked: BlockedFn,
  npcs: readonly IsoNpcCircle[] = [],
): Vec[] {
  if (waypoints.length <= 1) return [...waypoints];
  const out: Vec[] = [];
  let anchor = from;
  let i = 0;
  while (i < waypoints.length) {
    let furthest = i;
    for (let j = waypoints.length - 1; j > i; j--) {
      const wp = waypoints[j] as Vec;
      if (isoSegmentClear(anchor, wp, isBlocked, npcs)) { furthest = j; break; }
    }
    const wp = waypoints[furthest] as Vec;
    out.push(wp);
    anchor = wp;
    i = furthest + 1;
  }
  return out;
}

// Desired screen velocity steering from `pos` toward `target`
// (tile units), slowing inside the arrival radius so tap-to-move
// stops on the point instead of orbiting it.
export function isoSteerVelocity(pos: Vec, target: Vec): Vec {
  const dx = target.x - pos.x, dy = target.y - pos.y;
  const dist = Math.hypot(dx, dy);
  if (dist < 1e-6) return { x: 0, y: 0 };
  const screen = isoGridVelToScreen(dx / dist, dy / dist);
  const screenLen = Math.hypot(screen.x, screen.y);
  const arrive = Math.min(1, dist / 0.45);
  const speed = ISO_FREE_MAX_SCREEN_SPEED * Math.max(0.25, arrive);
  return {
    x: (screen.x / screenLen) * speed,
    y: (screen.y / screenLen) * speed,
  };
}
