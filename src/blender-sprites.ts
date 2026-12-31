// Blender-rendered sprites for iso Card Club Town (Aria's art
// team, approved by Rusty Dec 31): the five town buildings and
// Ace's 8-direction walk sheet. Original procedural Blender
// models rendered orthographic at the game's exact iso angle
// (azimuth 45° SE, elevation 30°, 2:1 dimetric), served as
// small WebPs (~45-53 KB/building, Ace sheet ~217 KB) from the
// public Supabase `card-art` bucket under the immutable
// versioned prefix `town-v1/` (same CDN as card art; binary
// assets can't go through the repo push path). Never overwrite
// a versioned prefix in place. Open-door variants (leaves swung
// open, warm interior — Rusty Dec 31: the canvas door overlay
// over Blender closed doors read wrong) live at `town-v2/`;
// closed sprites stay town-v1. Open renders use the identical
// camera + trim box as closed, so anchor/scale are shared and
// the two crossfade in place by isoDoorOpenAmount.
// Canvas fallback covers CDN failure / paused project.
//
// Anchoring is calibrated, not eyeballed: each building model
// sits on its in-game footprint (5x4 tiles, club 7x5) with the
// door centered on the south face. The render->game scale is
// fixed by the projection (22*sqrt(2) game px per Blender unit
// horizontally; 1024/ortho_scale render px per unit), and the
// anchor fractions below are the projected footprint SE (south)
// corner inside each alpha-trimmed sprite. Check: the sprite
// door center lands exactly on the game door tile center
// (dx -55px small buildings, -77px club, from the south corner).
//
// Depth: sprites blit as the same vertical depth slices the
// canvas buildings used (isoBuildingSlices), so the door-front
// depth zone / no-clipping behavior is unchanged — a character
// in the apron sorts in front of every slice they overlap,
// north/west characters stay occluded. Until an image loads
// (or on Lite tier / winter season) the canvas building paints
// instead, so the town never shows a hole.

import { isoProject } from "./iso";

// Same project host as SUPABASE_URL in supabase.ts; duplicated
// here so this module stays importable from node tests without
// pulling in React.
const TOWN_SPRITES_BASE =
  "https://xnphtnhtudwygzyuzjwq.supabase.co/storage/v1/object/public/card-art/town-v1";
const cardShopUrl = `${TOWN_SPRITES_BASE}/card-shop.webp`;
const verdantClubUrl = `${TOWN_SPRITES_BASE}/verdant-club.webp`;
const cardCenterUrl = `${TOWN_SPRITES_BASE}/card-center.webp`;
const professorsLabUrl = `${TOWN_SPRITES_BASE}/professors-lab.webp`;
const yourHouseUrl = `${TOWN_SPRITES_BASE}/your-house.webp`;
const aceSheetUrl = `${TOWN_SPRITES_BASE}/ace-walk-sheet.webp`;
const TOWN_OPEN_BASE =
  "https://xnphtnhtudwygzyuzjwq.supabase.co/storage/v1/object/public/card-art/town-v2";

export interface BlenderBuildingSprite {
  src: string;
  // Open-door variant (town-v2), same trim box/anchor as src.
  openSrc: string;
  // Alpha-trimmed render size (px at 1024 render scale).
  trimW: number; trimH: number;
  // Footprint south corner as a fraction of the trimmed sprite.
  anchorFx: number; anchorFy: number;
  // Game px per trimmed-render px (ortho 8.6 small, 11.6 club).
  scale: number;
}

const SMALL_SCALE = (22 * Math.SQRT2) / (1024 / 8.6); // ~0.2613
const CLUB_SCALE = (22 * Math.SQRT2) / (1024 / 11.6); // ~0.3524

export const BLENDER_BUILDINGS: Record<string, BlenderBuildingSprite> = {
  lab: {
    src: professorsLabUrl, openSrc: `${TOWN_OPEN_BASE}/professors-lab-open.webp`, trimW: 965, trimH: 759,
    anchorFx: 0.5763, anchorFy: 0.9625, scale: SMALL_SCALE,
  },
  club: {
    src: verdantClubUrl, openSrc: `${TOWN_OPEN_BASE}/verdant-club-open.webp`, trimW: 943, trimH: 768,
    anchorFx: 0.5943, anchorFy: 0.9461, scale: CLUB_SCALE,
  },
  center: {
    src: cardCenterUrl, openSrc: `${TOWN_OPEN_BASE}/card-center-open.webp`, trimW: 973, trimH: 781,
    anchorFx: 0.5812, anchorFy: 0.9555, scale: SMALL_SCALE,
  },
  house: {
    src: yourHouseUrl, openSrc: `${TOWN_OPEN_BASE}/your-house-open.webp`, trimW: 949, trimH: 881,
    anchorFx: 0.5734, anchorFy: 0.9509, scale: SMALL_SCALE,
  },
  shop: {
    src: cardShopUrl, openSrc: `${TOWN_OPEN_BASE}/card-shop-open.webp`, trimW: 965, trimH: 799,
    anchorFx: 0.5763, anchorFy: 0.9144, scale: SMALL_SCALE,
  },
};

// Sprite rect in iso world px for a building footprint: the
// anchor fraction sits exactly on the footprint south corner,
// and per-tile scale matches the canvas town (footprint diamond
// (w+h)*22 px wide inside the sprite at the same place).
export function blenderBuildingRect(
  b: { x: number; y: number; w: number; h: number; dest: string },
): { x0: number; y0: number; w: number; h: number } | null {
  const meta = BLENDER_BUILDINGS[b.dest];
  if (!meta) return null;
  const w = meta.trimW * meta.scale;
  const h = meta.trimH * meta.scale;
  const south = isoProject(b.x + b.w, b.y + b.h);
  return {
    x0: south.x - meta.anchorFx * w,
    y0: south.y - meta.anchorFy * h,
    w, h,
  };
}

// Crossfade weight for the open-door sprite: the approach
// amount is already smoothstepped (isoDoorOpenAmount); clamp
// defensively so paint alpha is always valid.
export function blenderDoorCrossfade(openAmount: number): number {
  return Math.max(0, Math.min(1, openAmount));
}

// ---- Ace walk sheet ----
// Rows are Blender compass directions (forward -Y = game south
// = screen down-left). Screen dir8 -> sheet row:
//   down=se, down-left=s, left=sw, up-left=w,
//   up=nw, up-right=n, right=ne, down-right=e.
export const ACE_SHEET_CELL = 96; // px per cell in the sheet
export const ACE_DRAWN_CELL = 48; // game px (character ~38px tall)
export const ACE_FEET_FY = 224 / 256; // feet line inside a cell
export const ACE_ROW_BY_DIR8: Record<string, number> = {
  "down-left": 0, // s
  down: 1, // se
  "down-right": 2, // e
  right: 3, // ne
  "up-right": 4, // n
  up: 5, // nw
  "up-left": 6, // w
  left: 7, // sw
};

export function aceCell(dir8: string, frame: number): { row: number; col: number } {
  return {
    row: ACE_ROW_BY_DIR8[dir8] ?? 1,
    // Idle (frame -1) holds walk frame 0 until idle/blink frames
    // are rendered; the canvas rig's breathing doesn't carry over.
    col: frame >= 0 ? ((frame % 8) + 8) % 8 : 0,
  };
}

// ---- Loading (browser only; tests/node get null = canvas) ----
const images = new Map<string, HTMLImageElement>();
let preloadStarted = false;
const readyCallbacks = new Set<() => void>();

export function preloadBlenderSprites(onReady?: () => void): void {
  if (onReady) readyCallbacks.add(onReady);
  if (preloadStarted || typeof Image === "undefined") return;
  preloadStarted = true;
  const sources: [string, string][] = [
    ...Object.entries(BLENDER_BUILDINGS).flatMap(
      ([dest, meta]) => [
        [dest, meta.src] as [string, string],
        [`${dest}:open`, meta.openSrc] as [string, string],
      ]),
    ["ace", aceSheetUrl],
  ];
  for (const [key, src] of sources) {
    const img = new Image();
    img.decoding = "async";
    img.onload = () => { for (const cb of readyCallbacks) cb(); };
    img.src = src;
    images.set(key, img);
  }
}

function readyImage(key: string): HTMLImageElement | null {
  const img = images.get(key);
  return img && img.complete && img.naturalWidth > 0 ? img : null;
}

export function blenderBuildingImage(dest: string): HTMLImageElement | null {
  return readyImage(dest);
}

export function blenderBuildingOpenImage(dest: string): HTMLImageElement | null {
  return readyImage(`${dest}:open`);
}

export function aceSheetImage(): HTMLImageElement | null {
  return readyImage("ace");
}
