// Isometric 2D prototype math (Card Club Town only).
//
// The town grid, collision, NPC patrols, doors, signs, and exits are
// exactly the classic ones — this module only projects tile
// coordinates to screen space and back. Nothing here writes save
// state or gameplay state.
//
// Projection: standard 2:1 diamond. Grid +x (east) goes down-right
// on screen, grid +y (south) goes down-left, north (-y) up-right,
// west (-x) up-left.
//
// Controls: free continuous movement (see iso-free.ts) — the
// D-pad/keyboard input vector is screen-relative and 8-way
// (▲+▶ = screen diagonal), velocity is normalized in screen
// space, and collision is a circle against the same blocked
// tiles the classic grid uses. The alternating-step helpers
// below remain for tests/documentation of the projection.

import type { Facing } from "./sprites";

export const ISO_TILE_W = 44;
export const ISO_TILE_H = 22;
export const ISO_VIEW_W = 480;
export const ISO_VIEW_H = 320;

// Tile-space point (tile units, fractional ok) -> iso world pixels.
// (0,0) is the north corner of tile (0,0).
export function isoProject(tx: number, ty: number): { x: number; y: number } {
  return {
    x: (tx - ty) * (ISO_TILE_W / 2),
    y: (tx + ty) * (ISO_TILE_H / 2),
  };
}

// Iso world pixels -> tile-space point (inverse of isoProject).
export function isoUnproject(x: number, y: number): { tx: number; ty: number } {
  const a = x / (ISO_TILE_W / 2);
  const b = y / (ISO_TILE_H / 2);
  return { tx: (a + b) / 2, ty: (b - a) / 2 };
}

// Screen pixel (in the 480x320 logical view) -> tile under it,
// given the camera (iso world coords at the screen's top-left).
export function isoTileAtScreen(
  sx: number, sy: number, camX: number, camY: number,
): { x: number; y: number } {
  const { tx, ty } = isoUnproject(sx + camX, sy + camY);
  return { x: Math.floor(tx), y: Math.floor(ty) };
}

// Camera: center the player, clamped so the view stays over the
// map diamond (with a sky margin at the top for roofs/labels).
export function isoCamera(
  playerPx: number, playerPy: number, mapW: number, mapH: number,
): { camX: number; camY: number } {
  const c = isoProject(playerPx + 0.5, playerPy + 0.5);
  const minX = isoProject(0, mapH).x - 24;
  const maxX = isoProject(mapW, 0).x + 24;
  const minY = -96;
  const maxY = isoProject(mapW, mapH).y + 24;
  const clamp = (v: number, lo: number, hi: number) =>
    Math.max(lo, Math.min(hi, v));
  // Float camera: free movement + smooth follow would jitter on a
  // rounded camera. Callers may lerp toward this target.
  return {
    camX: clamp(c.x - ISO_VIEW_W / 2, minX, Math.max(minX, maxX - ISO_VIEW_W)),
    camY: clamp(c.y - ISO_VIEW_H / 2, minY, Math.max(minY, maxY - ISO_VIEW_H)),
  };
}

// Screen direction pressed -> its two component grid steps, in
// alternation order. The pair sums to a straight screen-axis move:
// up: north+west = screen up, right: east+north = screen right,
// down: south+east = screen down, left: west+south = screen left.
export function isoScreenDirPair(dir: Facing): [Facing, Facing] {
  switch (dir) {
    case "up": return ["up", "left"];
    case "right": return ["right", "up"];
    case "down": return ["down", "right"];
    case "left": return ["left", "down"];
  }
}

// The grid step for the `stepIndex`-th step (0-based) of a held or
// repeatedly tapped screen direction: components alternate, so the
// path zigzags along the screen axis instead of drifting diagonal.
export function isoScreenStep(dir: Facing, stepIndex: number): Facing {
  const pair = isoScreenDirPair(dir);
  return pair[((stepIndex % 2) + 2) % 2] as Facing;
}

// Screen-space movement vector for a grid direction (for tests /
// documentation).
export function isoScreenVector(dir: Facing): { x: number; y: number } {
  switch (dir) {
    case "up": return { x: ISO_TILE_W / 2, y: -ISO_TILE_H / 2 };
    case "right": return { x: ISO_TILE_W / 2, y: ISO_TILE_H / 2 };
    case "down": return { x: -ISO_TILE_W / 2, y: ISO_TILE_H / 2 };
    case "left": return { x: -ISO_TILE_W / 2, y: -ISO_TILE_H / 2 };
  }
}

// Depth keys: larger = drawn later = in front. Entities use their
// tile center (px+py+1 in tile coords). Props (trees/fences/signs)
// sit a hair in front of their tile center so a character on a
// diagonal tile at the same depth plane (NE/SW of a tree) passes
// behind the canopy instead of popping over it; south/east
// neighbors are still in front, north/west behind.
export function isoEntityDepth(px: number, py: number): number {
  return px + py + 1;
}
export function isoPropDepth(x: number, y: number): number {
  return x + y + 1.25;
}

// Fences are EDGES, not per-tile sprites. The old fence sprite
// drew both front edges of every fence tile (a shallow V); tiled
// along a run, one arm of each V formed the fence line and the
// other arm formed a second, offset parallel row — Rusty's
// "double staggered fences" (Dec 31). Instead, each fence tile
// contributes exactly ONE segment per run axis, lying on the
// tile edge that faces the town interior (north edge of the
// south border, east edge of the west border, …), so consecutive
// segments share endpoints and read as one clean line with
// joined corners. Run ends (exit gap, garden gate) are flagged
// so renderers can cap them with gate posts. Both renderers
// (iso + classic town) draw from these segments, and Quinn's
// tests assert no tile ever emits two parallel segments.
export type FenceEdge = "north" | "south" | "east" | "west";
export interface FenceSegment {
  x: number; y: number; // fence tile
  axis: "h" | "v"; // run direction: h = east-west, v = north-south
  edge: FenceEdge; // which tile edge the segment lies on
  // Endpoints in tile coordinates (shared with the next segment
  // in the run, and with the perpendicular segment at corners).
  a: { x: number; y: number };
  b: { x: number; y: number };
  // True where the run terminates at this end (gate / opening).
  endA: boolean;
  endB: boolean;
  depth: number; // iso depth of the segment midpoint
}

export function fenceSegments(
  fences: ReadonlySet<string>, mapW: number, mapH: number,
): FenceSegment[] {
  const has = (x: number, y: number) => fences.has(`${x},${y}`);
  const segments: FenceSegment[] = [];
  for (const k of fences) {
    const [x, y] = k.split(",").map(Number) as [number, number];
    const fN = has(x, y - 1), fS = has(x, y + 1);
    const fE = has(x + 1, y), fW = has(x - 1, y);
    const horiz = fE || fW;
    const vert = fN || fS;
    // Interior-facing edge per axis. Interior columns (garden
    // west fence) face west, toward the avenue they guard.
    const hEdge: FenceEdge = y === 0 ? "south"
      : y === mapH - 1 ? "north" : "north";
    const vEdge: FenceEdge = x === 0 ? "east"
      : x === mapW - 1 ? "west" : "west";
    const push = (axis: "h" | "v", edge: FenceEdge) => {
      const a = edge === "north" ? { x, y }
        : edge === "south" ? { x, y: y + 1 }
        : edge === "west" ? { x, y }
        : { x: x + 1, y };
      const b = edge === "north" ? { x: x + 1, y }
        : edge === "south" ? { x: x + 1, y: y + 1 }
        : edge === "west" ? { x, y: y + 1 }
        : { x: x + 1, y: y + 1 };
      segments.push({
        x, y, axis, edge, a, b,
        endA: axis === "h" ? !fW : !fN,
        endB: axis === "h" ? !fE : !fS,
        depth: (a.x + b.x) / 2 + (a.y + b.y) / 2 + 0.25,
      });
    };
    if (horiz || !vert) push("h", hEdge);
    if (vert) push("v", vEdge);
  }
  return segments;
}

// Buildings are NOT one depth object. A single key (the old
// south-edge midpoint) put every south-row tile west of the door
// behind the wall — the sprite clipped into the building. Instead
// a building renders as vertical screen slices, one per tile along
// its two visible faces, each slice depth-keyed to that wall
// segment's midpoint. A character on any south-row tile is then in
// front of the wall segment behind them, east-column characters
// are in front of the southeast face, and north/west characters
// stay occluded by roof and walls. The two corner slices (west end
// of the southwest face, north end of the southeast face) are
// biased 1 shallower so the corner-adjacent front tiles (SW and NE
// corners) also win, while the behind tiles next to them (west
// column, north row) still lose by half a step.
export interface IsoBuildingSlice {
  face: "sw" | "se";
  index: number; // tile index along the face
  depth: number;
  // Vertical strip in iso world screen-x coords (may be infinite
  // at the outer ends so the sign plaque overhang is included).
  x0: number;
  x1: number;
}

export function isoBuildingSlices(
  b: { x: number; y: number; w: number; h: number },
): IsoBuildingSlice[] {
  const slices: IsoBuildingSlice[] = [];
  // Southwest face: south edge from W corner (b.x, b.y+b.h) to S
  // corner (b.x+b.w, b.y+b.h), screen-x increasing.
  for (let i = 0; i < b.w; i++) {
    slices.push({
      face: "sw",
      index: i,
      depth: b.x + i + 0.5 + b.y + b.h - (i === 0 ? 1 : 0),
      x0: i === 0 ? -Infinity : isoProject(b.x + i, b.y + b.h).x,
      x1: isoProject(b.x + i + 1, b.y + b.h).x,
    });
  }
  // Southeast face: east edge from S corner (b.x+b.w, b.y+b.h) to
  // E corner (b.x+b.w, b.y), screen-x increasing as y decreases.
  for (let j = b.h - 1; j >= 0; j--) {
    slices.push({
      face: "se",
      index: j,
      depth: b.x + b.w + b.y + j + 0.5 - (j === 0 ? 1 : 0),
      x0: isoProject(b.x + b.w, b.y + j + 1).x,
      x1: j === 0 ? Infinity : isoProject(b.x + b.w, b.y + j).x,
    });
  }
  return slices;
}

// The building slice whose strip contains a world screen-x (the
// slice that paints over / under a character centered there).
export function isoBuildingSliceAt(
  b: { x: number; y: number; w: number; h: number }, worldX: number,
): IsoBuildingSlice {
  const slices = isoBuildingSlices(b);
  return (slices.find((s) => worldX >= s.x0 && worldX < s.x1)
    ?? slices[slices.length - 1]) as IsoBuildingSlice;
}

export interface IsoObject {
  depth: number;
  draw: (ctx: CanvasRenderingContext2D) => void;
}

export function sortIsoObjects(objects: IsoObject[]): IsoObject[] {
  return objects.sort((a, b) => a.depth - b.depth);
}

// Approximate screen bounds of a building (footprint diamond plus
// wall/roof height above it), for tap targeting: tapping the roof
// should walk to the door, not to the tile behind the building.
export function isoBuildingScreenBounds(
  b: { x: number; y: number; w: number; h: number },
  camX: number, camY: number, heightPx: number,
): { x0: number; y0: number; x1: number; y1: number } {
  const corners = [
    isoProject(b.x, b.y), isoProject(b.x + b.w, b.y),
    isoProject(b.x + b.w, b.y + b.h), isoProject(b.x, b.y + b.h),
  ];
  const xs = corners.map((c) => c.x - camX);
  const ys = corners.map((c) => c.y - camY);
  return {
    x0: Math.min(...xs), x1: Math.max(...xs),
    y0: Math.min(...ys) - heightPx, y1: Math.max(...ys),
  };
}

// Door-bay geometry, in iso world pixels. The door, frame, sign,
// and canopy back/front edges all lie in (or parallel to) the
// southwest wall plane: their long edges follow the wall vector
// (+22,+11 per tile) and their sides are vertical, exactly like
// the wall quad itself — never screen-facing rectangles pasted
// over the facade. `out` offsets a point south of the wall (porch
// posts, canopy front, step) along the ground's south axis
// (-22,+11 per tile). The renderer draws from these points and
// the tests assert the parallelism, so the two cannot drift.
export interface IsoPoint { x: number; y: number }
export interface IsoDoorBayGeometry {
  doorC: number;
  // Quads ordered [bottom-left, bottom-right, top-right, top-left]
  // in wall-local terms (left = west end of the SW face).
  doorFrame: IsoPoint[];
  doorLeaf: IsoPoint[];
  sign: IsoPoint[];
  canopyBack: [IsoPoint, IsoPoint];
  canopyFront: [IsoPoint, IsoPoint];
  postBases: [IsoPoint, IsoPoint];
  postTops: [IsoPoint, IsoPoint];
  lanterns: [IsoPoint, IsoPoint];
  // Ground quads [back-left, back-right, front-right, front-left].
  step: IsoPoint[];
  mat: IsoPoint[];
}

export function isoDoorBayGeometry(
  b: { x: number; y: number; w: number; h: number; doorX: number },
  wallH: number, doorTop: number,
  signSpanTiles: number, canopyHalfTiles: number,
): IsoDoorBayGeometry {
  const doorC = b.doorX + 0.5;
  const wall = (u: number, up: number, out = 0): IsoPoint => {
    const p = isoProject(u, b.y + b.h + out);
    return { x: p.x, y: p.y - up };
  };
  const quad = (
    halfTiles: number, up0: number, up1: number, out = 0,
  ): IsoPoint[] => [
    wall(doorC - halfTiles, up0, out), wall(doorC + halfTiles, up0, out),
    wall(doorC + halfTiles, up1, out), wall(doorC - halfTiles, up1, out),
  ];
  const groundQuad = (halfTiles: number, out0: number, out1: number): IsoPoint[] => [
    wall(doorC - halfTiles, 0, out0), wall(doorC + halfTiles, 0, out0),
    wall(doorC + halfTiles, 0, out1), wall(doorC - halfTiles, 0, out1),
  ];
  const postU = 0.82, porchOut = 0.38;
  return {
    doorC,
    doorFrame: quad(0.66, 0, doorTop - 9),
    doorLeaf: quad(0.55, 0, doorTop - 11),
    sign: quad(signSpanTiles / 2, wallH - 19, wallH + 1),
    canopyBack: [
      wall(doorC - canopyHalfTiles, doorTop + 9.5, 0.02),
      wall(doorC + canopyHalfTiles, doorTop + 9.5, 0.02),
    ],
    canopyFront: [
      wall(doorC - canopyHalfTiles, doorTop + 2, 0.58),
      wall(doorC + canopyHalfTiles, doorTop + 2, 0.58),
    ],
    postBases: [wall(doorC - postU, 0, porchOut), wall(doorC + postU, 0, porchOut)],
    postTops: [
      wall(doorC - postU, doorTop + 4, porchOut),
      wall(doorC + postU, doorTop + 4, porchOut),
    ],
    // Wall lanterns flanking the door in the wall plane (canopy-
    // corner lanterns would project over the leaf/windows).
    lanterns: [
      wall(doorC - 0.88, doorTop - 6, 0.08),
      wall(doorC + 0.88, doorTop - 6, 0.08),
    ],
    step: groundQuad(0.8, 0.02, 0.62),
    mat: groundQuad(0.62, 0.1, 0.52),
  };
}

// ---- Door-front depth zone + proximity door opening (Silas) ----
//
// Root cause of the remaining door clipping: the perimeter audit
// only compared entity depth against the ONE slice containing the
// sprite CENTER. A 30px character sprite spans ~1.4 slice strips
// (22px each), so approaching a door from the west/northwest the
// sprite's right half crossed into the next slice east — whose
// depth is 1.0 deeper — and that strip of facade/canopy/sign
// painted over the character even though the center sorted in
// front. Free movement made it worse: fractional positions put
// the center near a strip boundary for whole approach angles.
//
// Fix: a character standing in a building's front zone (south
// apron/approach or east column, incl. the door threshold) sorts
// in front of EVERY building slice their sprite overlaps, not
// just the center slice. Behind the building (north row / west
// column) nothing changes — occlusion there is correct.
export interface IsoBuildingLike {
  x: number; y: number; w: number; h: number; doorX: number; doorY: number;
}

export function isoInDoorFrontZone(
  px: number, py: number, b: IsoBuildingLike,
): boolean {
  const cx = px + 0.5, cy = py + 0.5;
  const south = cy - (b.y + b.h);
  const east = cx - (b.x + b.w);
  const southApron = south >= -0.45 && south <= 2.6
    && cx >= b.x - 1.25 && cx <= b.x + b.w + 1.25;
  const eastApron = east >= -0.45 && east <= 2.6
    && cy >= b.y - 1.25 && cy <= b.y + b.h + 1.25;
  return southApron || eastApron;
}

export function isoCharacterDepth(
  px: number, py: number,
  buildings: readonly IsoBuildingLike[],
  spriteHalfWidthPx = 16,
): number {
  let depth = isoEntityDepth(px, py);
  const centerX = isoProject(px + 0.5, py + 0.5).x;
  for (const b of buildings) {
    if (!isoInDoorFrontZone(px, py, b)) continue;
    for (const slice of isoBuildingSlices(b)) {
      if (centerX + spriteHalfWidthPx >= slice.x0
        && centerX - spriteHalfWidthPx < slice.x1) {
        depth = Math.max(depth, slice.depth + 0.03);
      }
    }
  }
  return depth;
}

// Doors open on approach: fully open within ~1 tile of the door
// front, closed beyond ~2.3 tiles, smooth between. Pure function
// of player position, so it animates as the player walks in/out
// with no extra state, and the entry fade never shows a closed
// door being walked through.
export function isoDoorOpenAmount(
  playerCx: number, playerCy: number, b: IsoBuildingLike,
): number {
  const frontX = b.doorX + 0.5, frontY = b.y + b.h + 0.5;
  const d = Math.hypot(playerCx - frontX, playerCy - frontY);
  const t = Math.max(0, Math.min(1, (2.3 - d) / 1.3));
  return t * t * (3 - 2 * t);
}

// Name-tag de-overlap: tags are drawn above heads at fixed
// offsets, so two characters a tile apart diagonally (Pip/Cora
// on the club street) stack their tags into one unreadable pile.
// Given tag boxes in screen space (priority order: player first),
// return a vertical offset per tag (<= 0, lifted up) so no two
// boxes overlap. Deterministic, bounded lifts.
export interface IsoTagBox {
  x: number; y: number; w: number; h: number;
}
export function layoutIsoNameTags(tags: readonly IsoTagBox[]): number[] {
  const offsets = tags.map(() => 0);
  const placed: IsoTagBox[] = [];
  tags.forEach((tag, i) => {
    let dy = 0;
    for (let guard = 0; guard < 8; guard++) {
      const box = { ...tag, y: tag.y + dy };
      const hit = placed.find((p) =>
        box.x < p.x + p.w + 2 && box.x + box.w + 2 > p.x
        && box.y < p.y + p.h + 1 && box.y + box.h + 1 > p.y);
      if (!hit) break;
      dy = hit.y - (tag.h + 2) - tag.y;
    }
    offsets[i] = dy;
    placed.push({ ...tag, y: tag.y + dy });
  });
  return offsets;
}
