// Supabase integration (phase 1): card art from the public `card-art`
// bucket (CDN), anonymous auth, cloud save sync, and private custom-art
// backup in the `user-art` bucket.
//
// Design rules (see DATA-PLAN.md):
// - The local save (localStorage) stays canonical and offline-first.
//   Cloud sync is additive: any Supabase failure (offline, paused
//   free-tier project, quota) leaves the game fully playable locally.
// - Card art loads from the CDN only in the standalone build; a
//   generated placeholder covers CDN failures and custom Art Studio
//   uploads override everything.
// - Only the publishable key lives here — it is public by design and
//   Row Level Security is the security boundary. No secret/service
//   key ever ships in the client.
// - A tiny fetch client instead of @supabase/supabase-js: the game only
//   needs auth + PostgREST + storage REST calls, and this keeps ~100 KB
//   of library out of the initial bundle (loading is the point).

import { useSyncExternalStore } from "react";

export const SUPABASE_URL = "https://xnphtnhtudwygzyuzjwq.supabase.co";
export const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_dWxl8m9RA0mJiqNgLT7EPA_C0wK30I7";
const ART_VERSION = "v1";

// Game card IDs are stable for saves; a few predate card renames, and
// the bucket uses slugified card names. Every one of the 117 printings
// maps through this table (identity otherwise).
const SLUG_ALIASES: Record<string, string> = {
  "terrakion": "stonjourner",
  "heatran": "electivire",
  "rayquaza": "fezandipiti-ex",
  "rayquaza-gold": "fezandipiti-ex-gold",
  "ogerpon-ex": "teal-mask-ogerpon-ex",
  "ogerpon-ex-gold": "teal-mask-ogerpon-ex-gold",
  "boss-orders": "bosss-orders",
  "lillie": "lillies-determination",
  "buddy-poffin": "buddy-buddy-poffin",
  "grass-energy": "basic-grass-energy",
  "fire-energy": "basic-fire-energy",
  "water-energy": "basic-water-energy",
  "lightning-energy": "basic-lightning-energy",
  "psychic-energy": "basic-psychic-energy",
  "fighting-energy": "basic-fighting-energy",
  "darkness-energy": "basic-darkness-energy",
  "metal-energy": "basic-metal-energy",
};

export function artSlugFor(cardId: string): string {
  return SLUG_ALIASES[cardId] ?? cardId;
}

// ---- Art manifest (card_art table) + CDN failure circuit breaker ----
// Default paths are known, so art renders immediately; the manifest is
// fetched once on boot so a future art version (v2/…) can ship by
// updating the table, no game rebuild needed. If several CDN images
// fail in a row (paused project / offline), stop trying the CDN for
// the rest of the session and use placeholders directly.
interface ManifestPaths { full: string; thumb: string }
let manifest: Map<string, ManifestPaths> | null = null;
let cloudArtFailures = 0;
let cloudArtDisabled = false;
let artVersion = 0;
const artListeners = new Set<() => void>();
function bumpArtVersion() {
  artVersion += 1;
  for (const l of artListeners) l();
}
export function useArtSourceVersion(): number {
  return useSyncExternalStore(
    (cb) => { artListeners.add(cb); return () => { artListeners.delete(cb); }; },
    () => artVersion,
    () => artVersion,
  );
}
export function markCloudArtFailed() {
  cloudArtFailures += 1;
  if (cloudArtFailures >= 3 && !cloudArtDisabled) {
    cloudArtDisabled = true;
    bumpArtVersion();
  }
}
export function cloudArtUrl(cardId: string, kind: "full" | "thumb"): string | undefined {
  if (cloudArtDisabled) return undefined;
  const slug = artSlugFor(cardId);
  const path = manifest?.get(slug)?.[kind] ?? `${ART_VERSION}/${kind}/${slug}.webp`;
  return `${SUPABASE_URL}/storage/v1/object/public/card-art/${path}`;
}

async function fetchWithTimeout(url: string, init: RequestInit, timeoutMs: number): Promise<Response> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: ctrl.signal });
  } finally {
    clearTimeout(timer);
  }
}

let manifestTried = false;
export async function loadArtManifest(): Promise<void> {
  if (manifestTried) return;
  manifestTried = true;
  try {
    const res = await fetchWithTimeout(
      `${SUPABASE_URL}/rest/v1/card_art?select=card_id,full_path,thumb_path`,
      { headers: { apikey: SUPABASE_PUBLISHABLE_KEY } },
      3000,
    );
    if (!res.ok) return;
    const rows = (await res.json()) as { card_id: string; full_path: string; thumb_path: string }[];
    if (!Array.isArray(rows) || rows.length === 0) return;
    const next = new Map<string, ManifestPaths>();
    for (const r of rows) next.set(r.card_id, { full: r.full_path, thumb: r.thumb_path });
    manifest = next;
    bumpArtVersion();
  } catch {
    // Offline/paused: default v1 paths + placeholder fallback cover it.
  }
}

// ---- Session (anonymous first, optional email upgrade) ----
export interface CloudSession {
  accessToken: string;
  refreshToken: string;
  expiresAt: number; // epoch ms
  userId: string;
  email: string | null;
  isAnonymous: boolean;
}
const SESSION_KEY = "mcc-supabase-session";
let sessionCache: CloudSession | null | undefined; // undefined = not read yet

function storageGet(key: string): string | null {
  try { return window.localStorage.getItem(key); } catch { return null; }
}
function storageSet(key: string, value: string) {
  try { window.localStorage.setItem(key, value); } catch { /* private mode: session lives in memory */ }
}

function readStoredSession(): CloudSession | null {
  if (sessionCache !== undefined) return sessionCache;
  try {
    const raw = storageGet(SESSION_KEY);
    sessionCache = raw ? (JSON.parse(raw) as CloudSession) : null;
  } catch {
    sessionCache = null;
  }
  return sessionCache;
}
function storeSession(s: CloudSession | null) {
  sessionCache = s;
  if (s) storageSet(SESSION_KEY, JSON.stringify(s));
}

interface AuthResponse {
  access_token?: string;
  refresh_token?: string;
  expires_in?: number;
  user?: { id: string; email?: string | null; is_anonymous?: boolean };
}
function sessionFromAuth(d: AuthResponse): CloudSession | null {
  if (!d.access_token || !d.refresh_token || !d.user?.id) return null;
  return {
    accessToken: d.access_token,
    refreshToken: d.refresh_token,
    expiresAt: Date.now() + (d.expires_in ?? 3600) * 1000,
    userId: d.user.id,
    email: d.user.email ?? null,
    isAnonymous: d.user.is_anonymous ?? !d.user.email,
  };
}

async function authRequest(path: string, body: unknown, timeoutMs = 3000): Promise<CloudSession | null> {
  const res = await fetchWithTimeout(`${SUPABASE_URL}/auth/v1/${path}`, {
    method: "POST",
    headers: { apikey: SUPABASE_PUBLISHABLE_KEY, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  }, timeoutMs);
  if (!res.ok) return null;
  return sessionFromAuth((await res.json()) as AuthResponse);
}

// Silent anonymous sign-in. Returns null on any failure — the game
// simply plays locally and retries next boot.
let sessionPromise: Promise<CloudSession | null> | null = null;
export function ensureCloudSession(): Promise<CloudSession | null> {
  if (sessionPromise) return sessionPromise;
  sessionPromise = (async () => {
    try {
      // Magic-link return: Supabase redirects back with tokens in the
      // URL hash. Adopt that session (it may be a different account
      // than the guest — local save/art re-key by user id, and the
      // boot reconciliation offers the cloud save) and clean the URL.
      const fromHash = sessionFromLocationHash();
      if (fromHash) { storeSession(fromHash); return fromHash; }
      const stored = readStoredSession();
      if (stored && stored.expiresAt > Date.now() + 60_000) return stored;
      if (stored?.refreshToken) {
        const refreshed = await authRequest("token?grant_type=refresh_token", {
          refresh_token: stored.refreshToken,
        });
        if (refreshed) { storeSession(refreshed); return refreshed; }
        // Refresh token dead (project paused long / revoked): fall
        // through to a fresh guest. The old cloud save stays under the
        // old user; local save is untouched and re-uploads as the new
        // guest's save.
      }
      const fresh = await authRequest("signup", {});
      if (fresh) storeSession(fresh);
      return fresh;
    } catch {
      return null;
    }
  })();
  // Allow a retry later in the session if this attempt failed.
  void sessionPromise.then((s) => { if (!s) sessionPromise = null; });
  return sessionPromise;
}

export function currentCloudSession(): CloudSession | null {
  return readStoredSession();
}

// Link an email to the guest account (same user id, same save). Sends a
// confirmation/magic-link email via Supabase Auth.
export async function linkEmailToCloudAccount(email: string): Promise<{ ok: boolean; message: string }> {
  const session = await ensureCloudSession();
  if (!session) return { ok: false, message: "Cloud is unreachable right now — your local save is safe. Try again when you're back online." };
  try {
    const res = await fetchWithTimeout(`${SUPABASE_URL}/auth/v1/user`, {
      method: "PUT",
      headers: {
        apikey: SUPABASE_PUBLISHABLE_KEY,
        Authorization: `Bearer ${session.accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ email }),
    }, 8000);
    if (!res.ok) {
      const detail = (await res.text()).slice(0, 200);
      return { ok: false, message: `Couldn't link that email (${res.status}). ${detail}` };
    }
    return { ok: true, message: `Confirmation email sent to ${email}. Click the link in it and this guest account — with its cloud save — becomes your email account.` };
  } catch {
    return { ok: false, message: "Cloud is unreachable right now — your local save is safe. Try again when you're back online." };
  }
}

function sessionFromLocationHash(): CloudSession | null {
  try {
    const hash = window.location.hash.replace(/^#/, "");
    if (!hash.includes("access_token=")) return null;
    const params = new URLSearchParams(hash);
    const accessToken = params.get("access_token");
    const refreshToken = params.get("refresh_token");
    if (!accessToken || !refreshToken) return null;
    // User id + email live in the JWT payload.
    const payload = JSON.parse(atob(accessToken.split(".")[1]?.replace(/-/g, "+").replace(/_/g, "/") ?? "")) as {
      sub?: string; email?: string; is_anonymous?: boolean; exp?: number;
    };
    if (!payload.sub) return null;
    window.history.replaceState(null, "", window.location.pathname + window.location.search);
    return {
      accessToken,
      refreshToken,
      expiresAt: payload.exp ? payload.exp * 1000 : Date.now() + 3600_000,
      userId: payload.sub,
      email: payload.email ?? null,
      isAnonymous: payload.is_anonymous ?? !payload.email,
    };
  } catch {
    return null;
  }
}

// Email magic-link sign-in for an existing account (e.g. the account
// linked in the Muse build). Sends a link that returns to this page
// signed in as that account, so its cloud save can be restored here.
export async function requestEmailSignIn(email: string): Promise<{ ok: boolean; message: string }> {
  try {
    const redirectTo = window.location.origin + window.location.pathname;
    const res = await fetchWithTimeout(
      `${SUPABASE_URL}/auth/v1/otp?redirect_to=${encodeURIComponent(redirectTo)}`,
      {
        method: "POST",
        headers: { apikey: SUPABASE_PUBLISHABLE_KEY, "Content-Type": "application/json" },
        body: JSON.stringify({ email, create_user: false }),
      },
      8000,
    );
    if (!res.ok) {
      const detail = (await res.text()).slice(0, 200);
      return { ok: false, message: `Couldn't send a sign-in link (${res.status}). ${detail}` };
    }
    return {
      ok: true,
      message: `Sign-in link sent to ${email}. Open it in this browser and you'll return here signed in — your cloud save will be offered for restore.`,
    };
  } catch {
    return { ok: false, message: "Cloud is unreachable right now — your local save is safe. Try again when you're back online." };
  }
}

// Sign out of the cloud account (local saves stay, keyed per account).
export function signOutCloud() {
  sessionCache = null;
  sessionPromise = null;
  try { window.localStorage.removeItem(SESSION_KEY); } catch { /* ignore */ }
  try { window.localStorage.removeItem(SYNC_META_KEY); } catch { /* ignore */ }
  setCloudStatus({ kind: "connecting" });
}

// ---- REST helpers ----
async function restRequest(
  session: CloudSession,
  path: string,
  init: RequestInit = {},
  timeoutMs = 8000,
): Promise<Response> {
  return fetchWithTimeout(`${SUPABASE_URL}/rest/v1/${path}`, {
    ...init,
    headers: {
      apikey: SUPABASE_PUBLISHABLE_KEY,
      Authorization: `Bearer ${session.accessToken}`,
      ...(init.body ? { "Content-Type": "application/json" } : {}),
      ...(init.headers ?? {}),
    },
  }, timeoutMs);
}

// ---- Cloud save ----
export interface CloudSaveRow {
  state: Record<string, unknown>;
  updatedAt: string;
  coins: number;
  medals: number;
}

export async function fetchCloudSave(session: CloudSession): Promise<CloudSaveRow | null | "error"> {
  try {
    const res = await restRequest(session, `saves?user_id=eq.${session.userId}&select=state,updated_at,coins,medals`, {}, 3000);
    if (!res.ok) return "error";
    const rows = (await res.json()) as { state: Record<string, unknown>; updated_at: string; coins: number; medals: number }[];
    const row = rows[0];
    if (!row) return null;
    return { state: row.state, updatedAt: row.updated_at, coins: row.coins, medals: row.medals };
  } catch {
    return "error";
  }
}

export async function upsertCloudSave(
  session: CloudSession,
  state: Record<string, unknown>,
  coins: number,
  medals: number,
): Promise<string | null> {
  try {
    const res = await restRequest(session, "saves?on_conflict=user_id", {
      method: "POST",
      headers: { Prefer: "resolution=merge-duplicates,return=representation" },
      body: JSON.stringify({
        user_id: session.userId,
        state,
        save_version: 1,
        coins,
        medals,
      }),
    });
    if (!res.ok) return null;
    const rows = (await res.json()) as { updated_at: string }[];
    return rows[0]?.updated_at ?? new Date().toISOString();
  } catch {
    return null;
  }
}

export async function updateCloudProfile(
  session: CloudSession,
  displayName: string,
  characterId: string,
): Promise<void> {
  try {
    await restRequest(session, `profiles?id=eq.${session.userId}`, {
      method: "PATCH",
      headers: { Prefer: "return=minimal" },
      body: JSON.stringify({ display_name: displayName, character_id: characterId }),
    });
  } catch { /* profile is cosmetic; never block play */ }
}

// Canonical hash of a save object (sorted keys) so local vs cloud
// comparison survives JSON key reordering.
export function saveHash(state: unknown): string {
  const canonical = (v: unknown): unknown => {
    if (Array.isArray(v)) return v.map(canonical);
    if (v && typeof v === "object") {
      const out: Record<string, unknown> = {};
      for (const k of Object.keys(v as Record<string, unknown>).sort()) {
        out[k] = canonical((v as Record<string, unknown>)[k]);
      }
      return out;
    }
    return v;
  };
  const text = JSON.stringify(canonical(state));
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < text.length; i++) {
    h1 = Math.imul(h1 ^ text.charCodeAt(i), 0x01000193);
    h2 = Math.imul(h2 ^ text.charCodeAt(text.length - 1 - i), 0x85ebca6b);
  }
  return `${(h1 >>> 0).toString(16)}-${(h2 >>> 0).toString(16)}-${text.length}`;
}

const SYNC_META_KEY = "mcc-cloud-sync";
export interface SyncMeta { lastSyncedHash: string; cloudUpdatedAt: string }
export function readSyncMeta(): SyncMeta | null {
  try {
    const raw = storageGet(SYNC_META_KEY);
    return raw ? (JSON.parse(raw) as SyncMeta) : null;
  } catch { return null; }
}
export function writeSyncMeta(meta: SyncMeta) {
  storageSet(SYNC_META_KEY, JSON.stringify(meta));
}

// ---- Sync status (Help / house profile) ----
export type CloudStatus =
  | { kind: "connecting" }
  | { kind: "synced"; at: number; email: string | null }
  | { kind: "offline" }
  | { kind: "conflict" };
let cloudStatus: CloudStatus = { kind: "connecting" };
const statusListeners = new Set<() => void>();
export function setCloudStatus(s: CloudStatus) {
  cloudStatus = s;
  for (const l of statusListeners) l();
}
export function useCloudStatus(): CloudStatus {
  return useSyncExternalStore(
    (cb) => { statusListeners.add(cb); return () => { statusListeners.delete(cb); }; },
    () => cloudStatus,
    () => cloudStatus,
  );
}

// ---- Custom art backup (private user-art bucket) ----
export interface CloudArtRow {
  card_id: string;
  scope: string;
  fit: "cover" | "contain";
  zoom: number;
  pan_x: number;
  pan_y: number;
  storage_path: string;
}
const EXT_BY_MIME: Record<string, string> = {
  "image/webp": "webp", "image/png": "png", "image/jpeg": "jpg", "image/gif": "gif",
};

function base64ToBytes(dataBase64: string): Uint8Array {
  const binary = atob(dataBase64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

// Fire-and-forget backup of an Art Studio upload. Local storage is
// already saved before this runs; failures just mean no cloud copy yet
// (the boot-time reconcile retries missing rows).
export async function backupCustomArtToCloud(args: {
  cardIds: string[];
  dataBase64: string;
  mimeType: string;
  fit: "cover" | "contain";
  zoom: number;
  panX: number;
  panY: number;
}): Promise<boolean> {
  const session = await ensureCloudSession();
  if (!session) return false;
  const ext = EXT_BY_MIME[args.mimeType] ?? "webp";
  const bytes = base64ToBytes(args.dataBase64);
  const rows: Record<string, unknown>[] = [];
  for (const cardId of args.cardIds) {
    const path = `${session.userId}/${cardId}.${ext}`;
    try {
      const res = await fetchWithTimeout(`${SUPABASE_URL}/storage/v1/object/user-art/${path}`, {
        method: "POST",
        headers: {
          apikey: SUPABASE_PUBLISHABLE_KEY,
          Authorization: `Bearer ${session.accessToken}`,
          "Content-Type": args.mimeType,
          "x-upsert": "true",
        },
        body: bytes as BodyInit,
      }, 15000);
      if (!res.ok) return false;
    } catch { return false; }
    rows.push({
      user_id: session.userId,
      card_id: cardId,
      scope: args.cardIds.length > 1 ? "all" : "printing",
      fit: args.fit, zoom: args.zoom, pan_x: args.panX, pan_y: args.panY,
      storage_path: path,
    });
  }
  try {
    const res = await restRequest(session, "custom_art?on_conflict=user_id,card_id", {
      method: "POST",
      headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
      body: JSON.stringify(rows),
    });
    return res.ok;
  } catch { return false; }
}

export async function updateCloudArtTransform(args: {
  cardIds: string[];
  fit: "cover" | "contain";
  zoom: number;
  panX: number;
  panY: number;
}): Promise<void> {
  const session = await ensureCloudSession();
  if (!session) return;
  try {
    await restRequest(session, `custom_art?user_id=eq.${session.userId}&card_id=in.(${args.cardIds.join(",")})`, {
      method: "PATCH",
      headers: { Prefer: "return=minimal" },
      body: JSON.stringify({ fit: args.fit, zoom: args.zoom, pan_x: args.panX, pan_y: args.panY }),
    });
  } catch { /* local framing already saved */ }
}

export async function removeCustomArtFromCloud(cardIds: string[]): Promise<void> {
  const session = await ensureCloudSession();
  if (!session) return;
  try {
    const rows = await fetchCloudArtRows(session);
    const paths = rows.filter((r) => cardIds.includes(r.card_id)).map((r) => r.storage_path);
    await restRequest(session, `custom_art?user_id=eq.${session.userId}&card_id=in.(${cardIds.join(",")})`, {
      method: "DELETE",
      headers: { Prefer: "return=minimal" },
    });
    if (paths.length > 0) {
      await fetchWithTimeout(`${SUPABASE_URL}/storage/v1/object/user-art`, {
        method: "DELETE",
        headers: {
          apikey: SUPABASE_PUBLISHABLE_KEY,
          Authorization: `Bearer ${session.accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ prefixes: paths }),
      }, 8000);
    }
  } catch { /* local removal already done */ }
}

export async function fetchCloudArtRows(session: CloudSession): Promise<CloudArtRow[]> {
  try {
    const res = await restRequest(session, `custom_art?user_id=eq.${session.userId}&select=card_id,scope,fit,zoom,pan_x,pan_y,storage_path`, {}, 5000);
    if (!res.ok) return [];
    const rows = (await res.json()) as CloudArtRow[];
    return Array.isArray(rows) ? rows : [];
  } catch { return []; }
}

// Signed URL (1 h) for a private custom-art object.
export async function signedUserArtUrl(session: CloudSession, path: string): Promise<string | null> {
  try {
    const res = await fetchWithTimeout(`${SUPABASE_URL}/storage/v1/object/sign/user-art/${path}`, {
      method: "POST",
      headers: {
        apikey: SUPABASE_PUBLISHABLE_KEY,
        Authorization: `Bearer ${session.accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ expiresIn: 3600 }),
    }, 8000);
    if (!res.ok) return null;
    const d = (await res.json()) as { signedURL?: string };
    return d.signedURL ? `${SUPABASE_URL}/storage/v1${d.signedURL}` : null;
  } catch { return null; }
}
