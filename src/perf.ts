// Town/interior render quality + movement pacing.
//
// Perf round 3: movement is discrete tile-to-tile stepping (GBC
// authentic) in Auto and Lite — a step animates in 12 painted
// sub-frames over ~210ms, then everything stops. 12 sub-frames
// per tile (raised from 8 in the Jan 1 2027 foot-skate fix)
// keeps body jumps at 2.7px/paint against the 16-frame,
// one-tile-stride walk cycle, so planted feet read planted.
// There is no
// continuous rAF loop: the loop runs only while a step is animating,
// NPCs step on a low-frequency scheduler (offscreen NPCs don't even
// paint), and an idle town paints zero frames. Full keeps the old
// smooth continuous movement plus animated details (pond shimmer,
// TV LED, kitchen steam swapped at most once a second).
//
// Background resolution tiers (scale vs the 480px logical view;
// the static town/room layer is pre-rendered at 2x and sliced):
//   0 full — 1.5x background
//   1 mid  — 1.25x background
//   2 lite — 1x background, static details
// Characters, name tags, and building signs are NOT on the
// background: they render on a separate overlay canvas matched to
// display resolution from 4x sprite sources, crisp at every tier.
// Lite reduces background/effects, never character/text clarity.
// "auto" (default) starts at tier 0 and steps down when measured
// paint cost stays high; it never steps back up mid-session, so the
// pace can't oscillate. "lite" pins tier 2. "full" pins tier 0 +
// smooth movement. The player picks in Help; no banner either way —
// the town chip shows paint fps while walking and "idle · 0 fps"
// when the town is still.

export type QualityPref = "auto" | "full" | "lite";

export const BG_SCALES = [1.5, 1.25, 1] as const;

// Size an overlay (foreground) canvas to its CSS display size times
// devicePixelRatio (capped), so sprites/text drawn in logical
// coordinates land crisp on screen. Returns the logical->device
// scale to set as the canvas transform. No-op resize when unchanged.
export function fitOverlayCanvas(
  canvas: HTMLCanvasElement, logicalW: number, logicalH: number,
): number {
  const cssW = canvas.clientWidth;
  if (cssW > 0) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.min(1152, Math.round(cssW * dpr));
    const h = Math.round((w * logicalH) / logicalW);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
  }
  return canvas.width / logicalW;
}

// Step durations. Discrete: ~4.8 tiles/sec held, painted at 12
// sub-frames per step (~57 paints/sec while walking, 0 idle).
// Smooth (Full): same speeds, painted every display frame.
export const PLAYER_STEP_MS = 210;
export const NPC_STEP_MS = 240;
export const SMOOTH_PLAYER_STEP_MS = 217; // ~4.6 tiles/sec
export const SMOOTH_NPC_STEP_MS = 455; // ~2.2 tiles/sec
// Painted sub-frames per discrete step (buckets 0..11).
export const STEP_BUCKETS = 12;

const PREF_KEY = "mcc-quality";
const STATS_KEY = "mcc-perf-stats";

export function getQualityPref(): QualityPref {
  try {
    const v = window.localStorage.getItem(PREF_KEY);
    return v === "full" || v === "lite" ? v : "auto";
  } catch {
    return "auto";
  }
}

export function setQualityPref(pref: QualityPref) {
  try {
    window.localStorage.setItem(PREF_KEY, pref);
  } catch {
    // Private mode etc. — the choice just won't persist.
  }
}

export function initialTier(pref: QualityPref): number {
  return pref === "lite" ? 2 : 0;
}

export function isSmooth(pref: QualityPref): boolean {
  return pref === "full";
}

export class AutoQuality {
  tier: number;
  readonly pref: QualityPref;
  private lowMs = 0;
  private cooldownUntil = 0;

  constructor(pref: QualityPref) {
    this.pref = pref;
    this.tier = initialTier(pref);
  }

  // Feed measured paint cost (ms spent in draw) and the rAF frame
  // interval while animating. A paint over ~18ms, or a frame interval
  // over ~34ms (two missed vsyncs = the main thread/compositor is
  // behind), counts as slow; sustained slow for ~1.8s of animation
  // steps the resolution down a tier. Returns true when it stepped.
  observe(paintMs: number, frameDtMs: number, now: number): boolean {
    if (this.pref !== "auto" || this.tier >= 2) return false;
    const slow = paintMs > 18 || (frameDtMs > 34 && frameDtMs < 250);
    if (slow) this.lowMs += Math.max(paintMs, Math.min(frameDtMs, 50));
    else this.lowMs = Math.max(0, this.lowMs - 50);
    if (this.lowMs > 1800 && now >= this.cooldownUntil) {
      this.tier += 1;
      this.lowMs = 0;
      this.cooldownUntil = now + 3000;
      return true;
    }
    return false;
  }
}

// ---- Paint stats (fps chip + Help diagnostics) ----
// Counted in-memory per scene mount; persisted on unmount so Help
// can show the last town/house session's real numbers.
export interface PerfStats {
  paints: number;
  avgPaintMs: number;
  maxPaintMs: number;
  tier: number;
  pref: QualityPref;
  smooth: boolean;
  at: number;
}

export class PaintMeter {
  paints = 0;
  private totalMs = 0;
  private maxMs = 0;
  private recent: number[] = []; // paint timestamps, last ~1s
  chipShownAt = 0;
  chipText = "";

  record(now: number, paintMs: number) {
    this.paints += 1;
    this.totalMs += paintMs;
    if (paintMs > this.maxMs) this.maxMs = paintMs;
    this.recent.push(now);
    while (this.recent.length && now - (this.recent[0] as number) > 1000) {
      this.recent.shift();
    }
  }

  // Paints in the last second — the honest "paint fps".
  paintsPerSec(now: number): number {
    while (this.recent.length && now - (this.recent[0] as number) > 1000) {
      this.recent.shift();
    }
    return this.recent.length;
  }

  snapshot(tier: number, pref: QualityPref): PerfStats {
    return {
      paints: this.paints,
      avgPaintMs: this.paints ? Math.round((this.totalMs / this.paints) * 10) / 10 : 0,
      maxPaintMs: Math.round(this.maxMs * 10) / 10,
      tier,
      pref,
      smooth: isSmooth(pref),
      at: Date.now(),
    };
  }

  persist(tier: number, pref: QualityPref) {
    if (!this.paints) return;
    try {
      window.localStorage.setItem(STATS_KEY, JSON.stringify(this.snapshot(tier, pref)));
    } catch {
      // Diagnostics only — never break the game for them.
    }
  }
}

export function loadPerfStats(): PerfStats | null {
  try {
    const raw = window.localStorage.getItem(STATS_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PerfStats;
    return typeof parsed.paints === "number" ? parsed : null;
  } catch {
    return null;
  }
}
