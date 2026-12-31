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
// Controls mapping (screen-relative half-planes): the D-pad /
// arrow keys keep their compass meaning — Up = north, Right = east,
// Down = south, Left = west — so in iso view Up walks up-right,
// Right walks down-right, Down walks down-left, Left walks up-left.
// Every press moves the character into the screen half-plane of the
// pressed direction (positive dot product), which is the mapping
// iso games with cardinal grid movement conventionally use. Facing,
// interaction, and pathfinding are untouched grid logic.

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
  return {
    camX: Math.round(clamp(c.x - ISO_VIEW_W / 2, minX, Math.max(minX, maxX - ISO_VIEW_W))),
    camY: Math.round(clamp(c.y - ISO_VIEW_H / 2, minY, Math.max(minY, maxY - ISO_VIEW_H))),
  };
}

// Screen direction pressed -> grid direction walked. Identity by
// compass (see header): Up=north (screen up-right), Right=east
// (screen down-right), Down=south (screen down-left), Left=west
// (screen up-left).
export function isoScreenDirToGrid(dir: Facing): Facing {
  return dir;
}

// Screen-space movement vector for a grid direction (for tests /
// documentation): each D-pad direction lands in its own screen
// half-plane.
export function isoScreenVector(dir: Facing): { x: number; y: number } {
  switch (dir) {
    case "up": return { x: ISO_TILE_W / 2, y: -ISO_TILE_H / 2 };
    case "right": return { x: ISO_TILE_W / 2, y: ISO_TILE_H / 2 };
    case "down": return { x: -ISO_TILE_W / 2, y: ISO_TILE_H / 2 };
    case "left": return { x: -ISO_TILE_W / 2, y: -ISO_TILE_H / 2 };
  }
}

// Depth keys: larger = drawn later = in front. Entities/props use
// their tile center; buildings use their south-edge midpoint so a
// player standing at the door (south of the footprint) draws in
// front of the building, while a player behind it (north) is
// occluded by it.
export function isoEntityDepth(px: number, py: number): number {
  return px + py + 1;
}
export function isoBuildingDepth(b: { x: number; y: number; w: number; h: number }): number {
  return b.x + b.w / 2 + b.y + b.h;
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
