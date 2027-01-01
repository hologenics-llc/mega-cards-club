// Blender-rendered sprites for the isometric cities (Aria's art
// team, approved by Rusty Dec 31): buildings for all four cities,
// 8-direction walk sheets for every player + overworld NPC, and
// props/trees. Original procedural Blender models rendered
// orthographic at the game's exact iso angle (azimuth 45° SE,
// elevation 30°, 2:1 dimetric), served as small WebPs from the
// public Supabase `card-art` bucket under immutable versioned
// prefixes (same CDN as card art; binary assets can't go through
// the repo push path). Never overwrite a versioned prefix in
// place. Open-door variants (leaves swung open, warm interior —
// Rusty Dec 31: the canvas door overlay over Blender closed
// doors read wrong) live at `<city>-v2/`; closed sprites stay
// `<city>-v1/`. Open renders use the identical camera + trim box
// as closed, so anchor/scale are shared and the two crossfade in
// place by isoDoorOpenAmount. Canvas fallback covers CDN
// failure / paused project / Lite tier.
//
// Anchoring, town buildings: calibrated, not eyeballed. Each
// model sits on its in-game footprint (5x4 tiles, club 7x5)
// with the door centered on the south face. The render->game
// scale is fixed by the projection (22*sqrt(2) game px per
// Blender unit horizontally; 1024/ortho_scale render px per
// unit), and the anchor fractions are the projected footprint
// SE (south) corner inside each alpha-trimmed sprite. Check:
// the sprite door center lands exactly on the game door tile
// center (dx -55px small buildings, -77px club, from the south
// corner).
//
// Anchoring, other cities + winter (512px-wide renders, manifest
// cdn-manifest-v1.json): width is a fixed 512 frame (vertical
// trim only), so the town calibration carries over by ratio —
// in town sprites the footprint diamond ((w+h)*22 game px) is
// ~0.79 of the drawn sprite width, and drawn heights land at
// ~205px (small) / ~271px (club). Scaling the 512 frames so
// diamond/drawn-width = 0.79 reproduces both (small ~251x205,
// club ~334x277), and the south-corner anchor fractions reuse
// the town values (fx ~0.58 small / 0.594 club, fy ~0.95).
// scripts/test-iso-cities.mjs asserts the door-axis geometry
// (anchor on south corner, door offset = tile geometry, ratio
// in range) for every building; Rusty's visual check still
// decides final fit, and a re-render only has to bump the
// prefix + these numbers.
//
// Depth: building sprites blit as the same vertical depth
// slices the canvas buildings used (isoBuildingSlices), so the
// door-front depth zone / no-clipping behavior is unchanged —
// a character in the apron sorts in front of every slice they
// overlap, north/west characters stay occluded. Until an image
// loads (or on Lite tier) the canvas building paints instead,
// so a city never shows a hole.
//
// Loading is lazy per city (Silas): entering a city in iso view
// loads only that city's buildings (+ open variants), the
// player's sheet, that city's NPC sheets, and the shared prop
// set — never all 48 character sheets upfront. Lite tier loads
// nothing and keeps the canvas renderer wholesale.

import { isoProject } from "./iso";

// Same project host as SUPABASE_URL in supabase.ts; duplicated
// here so this module stays importable from node tests without
// pulling in React.
export const BLENDER_CDN_BASE =
  "https://xnphtnhtudwygzyuzjwq.supabase.co/storage/v1/object/public/card-art";
const TOWN_SPRITES_BASE = `${BLENDER_CDN_BASE}/town-v1`;
const TOWN_OPEN_BASE = `${BLENDER_CDN_BASE}/town-v2`;

export type BlenderCityId = "town" | "harbor" | "stillfist" | "emberloft";

export interface BlenderBuildingSprite {
  src: string;
  // Open-door variant, same trim box/anchor as src. Empty when
  // no open render exists (winter town): the canvas door
  // overlay covers the approach instead.
  openSrc: string;
  // Alpha-trimmed render size (px at render scale).
  trimW: number; trimH: number;
  // Footprint south corner as a fraction of the trimmed sprite.
  anchorFx: number; anchorFy: number;
  // Game px per trimmed-render px.
  scale: number;
}

const SMALL_SCALE = (22 * Math.SQRT2) / (1024 / 8.6); // ~0.2613
const CLUB_SCALE = (22 * Math.SQRT2) / (1024 / 11.6); // ~0.3524
// 512-frame cities/winter: scale so the footprint diamond is
// 0.79 of drawn width (town ratio, see header).
const frameScale = (w: number, h: number) => ((w + h) * 22) / 0.79 / 512;
const SMALL512 = frameScale(5, 4); // ~0.489
const CLUB512 = frameScale(7, 5); // ~0.652
const LIGHT512 = frameScale(5, 5); // ~0.544

const b512 = (
  prefix: string, slug: string, trimH: number,
  scale = SMALL512, anchorFx = 0.58, anchorFy = 0.95,
): BlenderBuildingSprite => ({
  src: `${BLENDER_CDN_BASE}/${prefix}/${slug}.webp`,
  openSrc: `${BLENDER_CDN_BASE}/${prefix.replace(/-v1$/, "-v2")}/${slug}-open.webp`,
  trimW: 512, trimH, anchorFx, anchorFy, scale,
});

// Town buildings, keyed by dest (original calibrated set).
export const BLENDER_BUILDINGS: Record<string, BlenderBuildingSprite> = {
  lab: {
    src: `${TOWN_SPRITES_BASE}/professors-lab.webp`, openSrc: `${TOWN_OPEN_BASE}/professors-lab-open.webp`, trimW: 965, trimH: 759,
    anchorFx: 0.5763, anchorFy: 0.9625, scale: SMALL_SCALE,
  },
  club: {
    src: `${TOWN_SPRITES_BASE}/verdant-club.webp`, openSrc: `${TOWN_OPEN_BASE}/verdant-club-open.webp`, trimW: 943, trimH: 768,
    anchorFx: 0.5943, anchorFy: 0.9461, scale: CLUB_SCALE,
  },
  center: {
    src: `${TOWN_SPRITES_BASE}/card-center.webp`, openSrc: `${TOWN_OPEN_BASE}/card-center-open.webp`, trimW: 973, trimH: 781,
    anchorFx: 0.5812, anchorFy: 0.9555, scale: SMALL_SCALE,
  },
  house: {
    src: `${TOWN_SPRITES_BASE}/your-house.webp`, openSrc: `${TOWN_OPEN_BASE}/your-house-open.webp`, trimW: 949, trimH: 881,
    anchorFx: 0.5734, anchorFy: 0.9509, scale: SMALL_SCALE,
  },
  shop: {
    src: `${TOWN_SPRITES_BASE}/card-shop.webp`, openSrc: `${TOWN_OPEN_BASE}/card-shop-open.webp`, trimW: 965, trimH: 799,
    anchorFx: 0.5763, anchorFy: 0.9144, scale: SMALL_SCALE,
  },
};

// Winter town variants (season === "winter"): same footprints,
// snow dressing. No open-door winter render exists yet, so
// openSrc is empty and the canvas door overlay plays over the
// winter sprite on approach (noted for Aria/Tessa).
const winter = (slug: string, trimH: number, scale = SMALL512, anchorFx = 0.58, anchorFy = 0.95): BlenderBuildingSprite => ({
  src: `${BLENDER_CDN_BASE}/winter-v1/${slug}-winter.webp`,
  openSrc: "", trimW: 512, trimH, anchorFx, anchorFy, scale,
});
export const BLENDER_WINTER_BUILDINGS: Record<string, BlenderBuildingSprite> = {
  lab: winter("professors-lab", 410),
  club: winter("verdant-club", 412, CLUB512, 0.594, 0.946),
  center: winter("card-center", 415),
  house: winter("your-house", 467),
  shop: winter("card-shop", 419),
};

// Every city's buildings by dest. Harbor's Album Hall reuses
// the town card-center sprite (same building, sea view).
// meditation-hut / emberloft-glassworks are filler props, not
// door buildings — see BLENDER_FILLERS below.
export const BLENDER_CITY_BUILDINGS: Record<BlenderCityId, Record<string, BlenderBuildingSprite>> = {
  town: BLENDER_BUILDINGS,
  harbor: {
    shop: b512("harbor-v1", "harbor-card-shop", 420),
    harborClub: b512("harbor-v1", "tidal-club", 425, CLUB512, 0.594, 0.946),
    center: BLENDER_BUILDINGS.center as BlenderBuildingSprite,
    cottage: b512("harbor-v1", "fishers-cottage", 421),
    lighthouse: b512("harbor-v1", "tidehaven-lighthouse", 588, LIGHT512, 0.56, 0.96),
  },
  stillfist: {
    mindMuscle: b512("stillfist-v1", "mind-muscle-shop", 411),
    stillfistClub: b512("stillfist-v1", "stillfist-club", 424, CLUB512, 0.594, 0.946),
    scrollHall: b512("stillfist-v1", "scroll-hall", 376),
  },
  emberloft: {
    kilnShop: b512("emberloft-v1", "kiln-and-feather", 406),
    emberloftClub: b512("emberloft-v1", "updraft-club", 410, CLUB512, 0.594, 0.946),
    roostHall: b512("emberloft-v1", "roost-hall", 417),
  },
};

export function blenderBuildingMeta(
  city: BlenderCityId, dest: string, season: string = "none",
): BlenderBuildingSprite | null {
  if (city === "town" && season === "winter") {
    return BLENDER_WINTER_BUILDINGS[dest] ?? null;
  }
  return BLENDER_CITY_BUILDINGS[city]?.[dest] ?? null;
}

// Sprite rect in iso world px for a building footprint: the
// anchor fraction sits exactly on the footprint south corner,
// and per-tile scale matches the canvas town (footprint diamond
// (w+h)*22 px wide inside the sprite at the same place).
export function blenderBuildingRect(
  b: { x: number; y: number; w: number; h: number; dest: string },
  city: BlenderCityId = "town", season: string = "none",
): { x0: number; y0: number; w: number; h: number } | null {
  const meta = blenderBuildingMeta(city, b.dest, season);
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

// ---- Filler props (no door; anchored on a blocked block) ----
// Stillfist meditation huts sit on the two 2x2 hut blocks
// (tiles 2-3 and 4-5, y14-15). Drawn modestly (84px wide) so
// the east hut never covers the Meditation Huts sign at (6,14)
// and Tetsu's patrol stays readable. Ashenmere Heights glassworks is
// deliberately NOT placed: at any readable size its sprite
// covers the west brazier (6,14), the Kiln Yards sign (6,15),
// and Old Tam's market patrol — Lena occlusion rule wins; the
// canvas kilns paint instead. Asset stays on the CDN for a
// future yard redesign.
export interface BlenderFiller {
  src: string; trimW: number; trimH: number;
  anchorFx: number; anchorFy: number; drawnW: number;
}
export const BLENDER_FILLERS: Record<string, BlenderFiller> = {
  meditationHut: {
    src: `${BLENDER_CDN_BASE}/stillfist-v1/meditation-hut.webp`,
    trimW: 256, trimH: 220, anchorFx: 0.58, anchorFy: 0.95, drawnW: 84,
  },
};

// ---- Props / trees (props-v1) ----
// Drawn sizes match the canvas sprites they replace (tree
// ~57x67, bench 64x48, statue ~38x61, fountain 84x84, lamp
// ~40x66, sign 44x52) so depth/occlusion feel is unchanged.
// Anchor = ground-contact point as a sprite fraction (trunk /
// base center, near the bottom edge). Fence sprites
// (fence-edge/corner/gate) are deliberately unused: fences are
// edge-aligned segments (Lena's double-row lesson), and a
// per-tile fence sprite would reintroduce parallel rows.
export interface BlenderPropSprite {
  src: string; trimW: number; trimH: number;
  anchorFx: number; anchorFy: number; drawnW: number;
}
const prop = (slug: string, trimW: number, trimH: number, drawnW: number, anchorFy = 0.95): BlenderPropSprite => ({
  src: `${BLENDER_CDN_BASE}/props-v1/${slug}.webp`,
  trimW, trimH, anchorFx: 0.5, anchorFy, drawnW,
});
export const BLENDER_PROPS: Record<string, BlenderPropSprite> = {
  oak: prop("oak-tree", 562, 671, 58, 0.96),
  apple: prop("apple-tree", 507, 604, 56, 0.96),
  blossom: prop("blossom-tree", 546, 625, 58, 0.96),
  pine: prop("pine-tree", 453, 692, 46, 0.96),
  bench: prop("bench", 351, 372, 52, 0.92),
  statue: prop("card-statue", 420, 492, 40, 0.95),
  fountain: prop("fountain", 650, 639, 76, 0.92),
  lamp: prop("lamp-post", 290, 515, 32, 0.97),
  sign: prop("wooden-sign", 274, 364, 34, 0.94),
  crates: prop("crates-barrel", 372, 389, 40, 0.93),
  flowerBed: prop("flower-bed", 405, 305, 44, 0.85),
};

// ---- Character walk sheets ----
// Rows are Blender compass directions (forward -Y = game south
// = screen down-left). Screen dir8 -> sheet row:
//   down=se, down-left=s, left=sw, up-left=w,
//   up=nw, up-right=n, right=ne, down-right=e.
// Every sheet is 768x768 = 8 dirs x 8 frames of 96px cells
// (Ace's town-v1 sheet included).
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

// Overworld NPC id -> chars-v1 slug. Captain June appears in
// every city under a city-scoped id; interior-only speakers
// (shopkeeper June, kiln-keeper Sella, club duelists/masters)
// have no iso overworld presence and keep canvas sprites.
export const NPC_SHEET_SLUGS: Record<string, string> = {
  professor: "professor", milo: "milo", bea: "granny-bea",
  pip: "pip", finn: "finn", "captain-town": "captain-june",
  cora: "cora", sasha: "sasha", tess: "tess", hollis: "hollis",
  captain: "captain-june", salty: "old-salty", pearl: "pearl",
  cove: "cove", bram: "fisher-bram", sable: "sable",
  opal: "opal", kade: "kade",
  abbess: "abbess-lian", tetsu: "tetsu", noa: "noa", suki: "suki",
  tam: "bell-ringer-tam", oro: "merchant-oro",
  "captain-stillfist": "captain-june",
  oldtam: "old-tam", wicket: "wicket", sisterbell: "sister-bell",
  fenn: "fenn", quill: "postmaster-quill",
  "captain-ember": "captain-june",
};
export const PLAYER_SHEET_SLUGS: Record<string, string> = {
  ace: "ace", nova: "nova", rowan: "rowan", skye: "skye", jun: "jun",
};

export function characterSheetUrl(slug: string): string {
  // Ace predates chars-v1 and lives with the town sprites.
  return slug === "ace"
    ? `${TOWN_SPRITES_BASE}/ace-walk-sheet.webp`
    : `${BLENDER_CDN_BASE}/chars-v1/${slug}.webp`;
}

// Iso character id ("player:<char>" or an NPC id) -> sheet slug,
// or null when the character keeps its canvas sprite.
export function sheetSlugForCharacter(id: string): string | null {
  if (id.startsWith("player:")) {
    return PLAYER_SHEET_SLUGS[id.slice("player:".length)] ?? null;
  }
  return NPC_SHEET_SLUGS[id] ?? null;
}

// ---- Loading (browser only; tests/node get null = canvas) ----
// Images are keyed by URL so shared sprites (harbor center =
// town center, Captain June everywhere) load once. A failed
// load is remembered: canvas fallback, no retry storm.
const images = new Map<string, HTMLImageElement>();
const failed = new Set<string>();
const readyCallbacks = new Set<() => void>();

function loadUrl(url: string): void {
  if (!url || images.has(url) || failed.has(url)) return;
  if (typeof Image === "undefined") return;
  const img = new Image();
  img.decoding = "async";
  img.onload = () => { for (const cb of readyCallbacks) cb(); };
  img.onerror = () => { failed.add(url); images.delete(url); };
  img.src = url;
  images.set(url, img);
}

function readyImage(url: string): HTMLImageElement | null {
  const img = images.get(url);
  return img && img.complete && img.naturalWidth > 0 ? img : null;
}

// Lazy per-city preload: this city's buildings + open variants,
// the player's sheet, this city's NPC sheets, and the shared
// prop set. Callers skip this entirely on Lite tier.
export function preloadBlenderForCity(
  city: BlenderCityId,
  opts: { playerCharacter?: string; npcIds?: readonly string[]; season?: string } = {},
  onReady?: () => void,
): void {
  if (onReady) readyCallbacks.add(onReady);
  const season = opts.season ?? "none";
  const dests = Object.keys(BLENDER_CITY_BUILDINGS[city]);
  for (const dest of dests) {
    const meta = blenderBuildingMeta(city, dest, season);
    if (meta) { loadUrl(meta.src); loadUrl(meta.openSrc); }
  }
  if (city === "stillfist") loadUrl(BLENDER_FILLERS.meditationHut?.src ?? "");
  const playerSlug = PLAYER_SHEET_SLUGS[opts.playerCharacter ?? "ace"];
  if (playerSlug) loadUrl(characterSheetUrl(playerSlug));
  for (const id of opts.npcIds ?? []) {
    const slug = NPC_SHEET_SLUGS[id];
    if (slug) loadUrl(characterSheetUrl(slug));
  }
  for (const p of Object.values(BLENDER_PROPS)) loadUrl(p.src);
}

// Back-compat town preload (original entry point).
export function preloadBlenderSprites(onReady?: () => void): void {
  preloadBlenderForCity("town", {}, onReady);
}

export function blenderBuildingImage(
  dest: string, city: BlenderCityId = "town", season: string = "none",
): HTMLImageElement | null {
  const meta = blenderBuildingMeta(city, dest, season);
  return meta ? readyImage(meta.src) : null;
}

export function blenderBuildingOpenImage(
  dest: string, city: BlenderCityId = "town", season: string = "none",
): HTMLImageElement | null {
  const meta = blenderBuildingMeta(city, dest, season);
  return meta && meta.openSrc ? readyImage(meta.openSrc) : null;
}

export function blenderPropImage(kind: string): HTMLImageElement | null {
  const meta = BLENDER_PROPS[kind];
  return meta ? readyImage(meta.src) : null;
}

export function blenderFillerImage(kind: string): HTMLImageElement | null {
  const meta = BLENDER_FILLERS[kind];
  return meta ? readyImage(meta.src) : null;
}

export function characterSheetImage(id: string): HTMLImageElement | null {
  const slug = sheetSlugForCharacter(id);
  return slug ? readyImage(characterSheetUrl(slug)) : null;
}

export function aceSheetImage(): HTMLImageElement | null {
  return characterSheetImage("player:ace");
}
