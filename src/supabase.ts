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

// Tidehaven (City #2) art ships under v2/ paths (uploaded; manifest
// rows in card_art). Every id here must also be in BUILT_IN_ART_IDS
// (default-art.ts) or the card renders a placeholder — guarded by
// scripts/test-art-coverage.mjs.
export const ART_V2_IDS = new Set<string>([
  "totodile", "croconaw", "mega-feraligatr-ex", "snorunt", "mega-froslass-ex", "carvanha", "mega-sharpedo-ex", "snover", "mega-abomasnow-ex", "psyduck", "golduck", "sneasel", "weavile", "regice-ex", "seel", "dewgong", "lapras-ex", "remoraid", "octillery", "keldeo", "bergmite", "avalugg", "wimpod", "golisopod", "corphish", "crawdaunt", "kyogre", "clauncher", "clawitzer", "snom", "frosmoth", "suicune", "great-haul-net", "wallys-compassion", "surfer", "bubbly-water-energy", "mega-feraligatr-ex-gold", "mega-froslass-ex-gold", "mega-sharpedo-ex-gold", "mega-abomasnow-ex-gold"
]);

// Starters v2 art ships under v3/ paths (parent uploads art-v3/
// before deploy; manifest rows override once present). Same rule:
// every id here must also be in BUILT_IN_ART_IDS.
export const ART_V3_IDS = new Set<string>([
  "mega-charizard-y-ex", "mega-charizard-y-ex-gold", "squirtle", "wartortle", "blastoise"
]);

// Stillfist Sanctuary (City 2) art ships under v4/ paths (parent
// uploads art-v4/ before deploy; manifest rows override once
// present). Same rule: every id here must also be in
// BUILT_IN_ART_IDS.
export const ART_V4_IDS = new Set<string>([
"abra", "kadabra", "alakazam", "oranguru", "misdreavus", "mismagius-ex", "mega-diancie-ex", "clefairy", "mega-clefable-ex", "espurr", "meowstic", "spoink", "grumpig", "jynx", "bramblin", "brambleghast", "nacli", "naclstack", "garganacl", "rolycoly", "carkol", "coalossal", "hitmonlee", "hitmonchan", "hitmontop", "tyrogue", "meditite", "medicham", "gligar", "gliscor", "trapinch", "vibrava", "flygon", "regirock-ex", "mega-hawlucha-ex", "meditation-bell", "masters-lesson", "focus-sash", "zen-garden", "mismagius-ex-gold", "mega-diancie-ex-gold", "mega-clefable-ex-gold", "regirock-ex-gold", "mega-hawlucha-ex-gold"
]);


// Emberloft (City 3) art ships under v5/ paths (parent uploads
// art-v5/ before deploy; manifest rows override once present).
// Mega Zygarde ex (+ gold) moved here from v4 for its art redo
// (Complete-Forme Mega, not the serpentine 50% Forme). Same rule:
// every id here must also be in BUILT_IN_ART_IDS.
export const ART_V5_IDS = new Set<string>([
"moltres", "reshiram", "charcadet", "ceruledge", "vulpix", "ninetales", "fennekin", "braixen", "delphox", "litleo", "mega-pyroar-ex", "numel", "mega-camerupt-ex", "tepig", "pignite", "mega-emboar-ex", "entei", "ethans-slugma", "ethans-magcargo", "ethans-ho-oh-ex", "salandit", "salazzle-ex", "fletchinder", "talonflame", "fletchling", "spearow", "fearow", "delibird", "larrys-starly", "larrys-staravia", "larrys-staraptor", "fan-rotom", "larrys-rufflet", "larrys-braviary", "hops-cramorant", "hoothoot", "noctowl", "drampa", "thermal-updraft", "feather-charm", "stoke-the-flames", "ember-pellet", "mega-pyroar-ex-gold", "mega-camerupt-ex-gold", "mega-emboar-ex-gold", "ethans-ho-oh-ex-gold", "salazzle-ex-gold", "mega-zygarde-ex", "mega-zygarde-ex-gold"
]);

// Mega Celebrations art ships under v6/ paths (117 printings:
// 93 megaTier + 24 evolution bases; uploaded art-v6/ + manifest rows).
// Same rule: every id here must also be in BUILT_IN_ART_IDS.
export const ART_V6_IDS = new Set<string>([
  "exeggcute", "toxel", "litwick", "lampent", "rockruff", "gimmighoul",
  "jangmo-o", "hakamo-o", "tandemaus", "bagon", "shelgon", "skitty",
  "larvitar", "dark-pupitar", "scyther", "beldum", "metang", "palkia",
  "gardevoir-ex-classic-base", "greninja", "cosmog", "cosmoem", "mew-v", "arceus-v",
  "alolan-exeggutor-ir", "moltres-ir", "lapras-ir", "articuno-ir", "zapdos-ir", "toxtricity-ir",
  "morpeko-ir", "drifloon-ir", "chandelure-ir", "lycanroc-ir", "alolan-meowth-ir", "scraggy-ir",
  "galarian-meowth-ir", "gholdengo-ir", "kommo-o-ir", "meowth-ir", "hisuian-zorua-ir", "maushold-ir",
  "fuecoco-ex-sir", "greninja-ex-sir", "pikachu-ex-day", "pikachu-ex-night", "mewtwo-ex-sir", "mew-ex-sir",
  "sylveon-ex-sir", "gengar-ex-sir", "jirachi-ex-sir", "salamence-ex-sir", "mewtwo-ex-fur", "mew-ex-fur",
  "rgb-mew-r", "rgb-mew-g", "rgb-mew-b", "classic-pikachu", "classic-charizard", "classic-misty",
  "classic-erikas-jigglypuff", "classic-sneasel", "classic-shining-celebi", "classic-lugia", "classic-delcatty", "classic-dark-tyranitar",
  "classic-scizor-ex", "classic-metagross", "classic-palkia-lvx", "classic-uxie", "classic-crobat-g", "classic-gengar-prime",
  "classic-legend-top", "classic-legend-bottom", "classic-n", "classic-rayquaza-ex", "classic-genesect-ex", "classic-m-gardevoir-ex",
  "classic-greninja-break", "classic-solgaleo-gx", "classic-buzzwole-gx", "classic-pikachu-zekrom-gx", "classic-zacian-v", "classic-raikou",
  "classic-mew-vmax", "classic-arceus-vstar", "classic-magikarp", "pikachu-01", "pikachu-02", "pikachu-03",
  "pikachu-04", "pikachu-05", "pikachu-06", "pikachu-07", "pikachu-08", "pikachu-09",
  "pikachu-10", "pikachu-11", "pikachu-12", "pikachu-13", "pikachu-14", "pikachu-15",
  "pikachu-16", "pikachu-17", "pikachu-18", "pikachu-19", "pikachu-20", "pikachu-21",
  "pikachu-22", "pikachu-23", "pikachu-24", "pikachu-25", "pikachu-26", "pikachu-27",
  "pikachu-28", "pikachu-29", "pikachu-30",
]);

// Game card IDs are stable for saves; a few predate card renames, and
// the bucket uses slugified card names. Every one of the 372 printings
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
  const version = ART_V6_IDS.has(cardId) ? "v6" : ART_V5_IDS.has(cardId) ? "v5" : ART_V4_IDS.has(cardId) ? "v4" : ART_V3_IDS.has(cardId) ? "v3" : ART_V2_IDS.has(cardId) ? "v2" : ART_VERSION;
  const path = manifest?.get(slug)?.[kind] ?? `${version}/${kind}/${slug}.webp`;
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
  // Email awaiting confirmation (Supabase user.new_email) after
  // Help -> Link email; cleared once the account email is confirmed.
  pendingEmail?: string | null;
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

interface AuthUser {
  id: string;
  email?: string | null;
  is_anonymous?: boolean;
  // Present while an email change/link confirmation is outstanding.
  new_email?: string | null;
  email_change_sent_at?: string | null;
}
interface AuthResponse {
  access_token?: string;
  refresh_token?: string;
  expires_in?: number;
  user?: AuthUser;
}
function sessionFromAuth(d: AuthResponse): CloudSession | null {
  if (!d.access_token || !d.refresh_token || !d.user?.id) return null;
  return {
    accessToken: d.access_token,
    refreshToken: d.refresh_token,
    expiresAt: Date.now() + (d.expires_in ?? 3600) * 1000,
    userId: d.user.id,
    email: d.user.email || null,
    isAnonymous: d.user.is_anonymous ?? !d.user.email,
    pendingEmail: d.user.new_email || null,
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

// ---- Token freshness ----
// Access tokens live ~1 hour. The old code cached the boot session
// promise forever, so any authed call after expiry (Help → Link
// email, save upsert, custom art) sent a dead JWT and Supabase
// answered 403 bad_jwt "token expired" (Rusty hit this live).
// Now: every authed call resolves a fresh session first (refresh via
// the refresh_token grant when near/past expiry, rotated tokens
// persisted), and a 401/403 auth rejection forces one refresh +
// retry. If the refresh token itself is dead, recover with a fresh
// guest session — the local save is canonical, untouched, and simply
// re-uploads under the new guest. Never surface raw auth JSON.
const TOKEN_SKEW_MS = 60_000;
const sessionFresh = (s: CloudSession | null): boolean =>
  !!s && s.expiresAt > Date.now() + TOKEN_SKEW_MS;

async function refreshSession(session: CloudSession): Promise<CloudSession | null> {
  if (!session.refreshToken) return null;
  try {
    const refreshed = await authRequest("token?grant_type=refresh_token", {
      refresh_token: session.refreshToken,
    }, 8000);
    if (refreshed) storeSession(refreshed);
    return refreshed;
  } catch {
    return null;
  }
}

async function freshGuestSession(): Promise<CloudSession | null> {
  try {
    const fresh = await authRequest("signup", {}, 8000);
    if (fresh) storeSession(fresh);
    return fresh;
  } catch {
    return null;
  }
}

// ---- Auth redirect hash (magic link / email change / errors) ----
// Supabase email links return to the game with tokens (or an error)
// in the URL hash. This MUST be consumed before any stored-session
// shortcut: a fresh stored guest session previously won the race, so
// clicking a sign-in link landed back in the game still a "guest".
let authNotice: string | null = null;
const authNoticeListeners = new Set<() => void>();
function setAuthNotice(message: string | null) {
  authNotice = message;
  for (const l of authNoticeListeners) l();
}
export function getCloudAuthNotice(): string | null {
  return authNotice;
}
export function useCloudAuthNotice(): string | null {
  return useSyncExternalStore(
    (cb) => { authNoticeListeners.add(cb); return () => { authNoticeListeners.delete(cb); }; },
    () => authNotice,
    () => authNotice,
  );
}

function cleanLocationHash() {
  try {
    window.history.replaceState(null, "", window.location.pathname + window.location.search);
    window.location.hash = "";
  } catch { /* non-browser/test shells */ }
}

const AUTH_HASH_TYPES = new Set(["magiclink", "email_change", "signup"]);

// Consume an auth redirect hash exactly once. Returns the adopted
// session for token hashes; for error hashes, records a friendly
// notice and returns null so the stored guest session/save continue
// untouched. Non-auth hashes are left alone.
function consumeAuthHash(): CloudSession | null {
  try {
    const hash = window.location.hash.replace(/^#/, "");
    if (!hash) return null;
    const params = new URLSearchParams(hash);
    if (params.has("error") || params.has("error_code")) {
      const code = params.get("error_code") ?? "";
      cleanLocationHash();
      setAuthNotice(
        code === "otp_expired"
          ? "That email link expired — request a new one below. Your save on this device is untouched."
          : "That email link didn't work — request a new one below. Your save on this device is untouched.",
      );
      return null;
    }
    const accessToken = params.get("access_token");
    const refreshToken = params.get("refresh_token");
    if (!accessToken || !refreshToken) return null;
    const type = params.get("type");
    if (type && !AUTH_HASH_TYPES.has(type)) return null;
    // User id + email live in the JWT payload (email may be absent,
    // e.g. right after an email change — enriched via /auth/v1/user).
    const segment = (accessToken.split(".")[1] ?? "").replace(/-/g, "+").replace(/_/g, "/");
    const payload = JSON.parse(atob(segment.padEnd(Math.ceil(segment.length / 4) * 4, "="))) as {
      sub?: string; email?: string; is_anonymous?: boolean; exp?: number;
    };
    if (!payload.sub) return null;
    cleanLocationHash();
    const adopted: CloudSession = {
      accessToken,
      refreshToken,
      expiresAt: payload.exp ? payload.exp * 1000 : Date.now() + 3600_000,
      userId: payload.sub,
      email: payload.email || null,
      isAnonymous: payload.is_anonymous ?? !payload.email,
      pendingEmail: null,
    };
    storeSession(adopted);
    setAuthNotice(null);
    return adopted;
  } catch {
    return null;
  }
}

// Fetch the account profile and fold email / pending-email state
// into the stored session. Used after hash adoption (JWT may carry
// no email) and to notice a link confirmation completed elsewhere.
async function enrichSessionFromProfile(session: CloudSession): Promise<CloudSession> {
  try {
    const res = await fetchWithTimeout(`${SUPABASE_URL}/auth/v1/user`, {
      headers: {
        apikey: SUPABASE_PUBLISHABLE_KEY,
        Authorization: `Bearer ${session.accessToken}`,
      },
    }, 8000);
    if (!res.ok) return session;
    const user = (await res.json()) as AuthUser;
    if (!user?.id || user.id !== session.userId) return session;
    const enriched: CloudSession = {
      ...session,
      email: user.email || session.email,
      isAnonymous: user.is_anonymous ?? !(user.email || session.email),
      pendingEmail: user.new_email || null,
    };
    // Only persist if this session is still the stored one (a newer
    // sign-in/sign-out may have replaced it while fetching).
    if (readStoredSession()?.accessToken === session.accessToken) storeSession(enriched);
    return enriched;
  } catch {
    return session;
  }
}

// Resolve a usable session: auth-hash tokens first (magic-link /
// email-change return beats any stored guest), then stored if fresh,
// else refresh, else a new guest (local save adopted by re-upload).
// `hint` is a session a caller captured earlier — it may be stale,
// so it is only a fallback identity, never trusted for its token.
let sessionPromise: Promise<CloudSession | null> | null = null;
export function ensureCloudSession(hint?: CloudSession | null): Promise<CloudSession | null> {
  const fromHash = consumeAuthHash();
  if (fromHash) {
    // Adopted email session: enrich email if the JWT lacked it, so
    // Help/cloud status show the account, not "guest account". Boot
    // reconciliation then offers the cloud save; local save is never
    // silently overwritten.
    return fromHash.email ? Promise.resolve(fromHash) : enrichSessionFromProfile(fromHash);
  }
  const stored = readStoredSession() ?? hint ?? null;
  if (stored && sessionFresh(stored)) {
    // A pending link confirmation may have completed since last
    // boot; refresh profile state so Help stops saying "pending".
    return stored.pendingEmail ? enrichSessionFromProfile(stored) : Promise.resolve(stored);
  }
  if (sessionPromise) return sessionPromise;
  sessionPromise = (async () => {
    try {
      const current = readStoredSession() ?? hint ?? null;
      if (current && sessionFresh(current)) return current;
      if (current?.refreshToken) {
        const refreshed = await refreshSession(current);
        if (refreshed) {
          return refreshed.email || !refreshed.pendingEmail
            ? refreshed
            : enrichSessionFromProfile(refreshed);
        }
        // Refresh token dead (project paused long / revoked): fresh
        // guest. Old cloud save stays under the old user; local save
        // is untouched and re-uploads as the new guest's save.
      }
      return await freshGuestSession();
    } catch {
      return null;
    }
  })();
  // Dedupe concurrent callers only — never cache a resolved session,
  // or its token goes stale in place (the original bug).
  void sessionPromise.then(() => { sessionPromise = null; });
  return sessionPromise;
}

const isAuthRejection = (res: Response) => res.status === 401 || res.status === 403;

// Run an authed request with a fresh token; on 401/403 force one
// refresh (or guest recovery) and retry exactly once.
async function authedFetch(
  hint: CloudSession | null,
  make: (session: CloudSession) => Promise<Response>,
): Promise<Response | null> {
  const session = await ensureCloudSession(hint);
  if (!session) return null;
  const res = await make(session);
  if (!isAuthRejection(res)) return res;
  const recovered = (await refreshSession(session)) ?? (await freshGuestSession());
  if (!recovered || recovered.accessToken === session.accessToken) return res;
  return make(recovered);
}

export function currentCloudSession(): CloudSession | null {
  return readStoredSession();
}

// Link an email to the guest account (same user id, same save). Sends a
// confirmation/magic-link email via Supabase Auth.
export async function linkEmailToCloudAccount(email: string): Promise<{ ok: boolean; message: string }> {
  try {
    let usedSession: CloudSession | null = null;
    const res = await authedFetch(null, (session) => {
      usedSession = session;
      return fetchWithTimeout(`${SUPABASE_URL}/auth/v1/user`, {
        method: "PUT",
        headers: {
          apikey: SUPABASE_PUBLISHABLE_KEY,
          Authorization: `Bearer ${session.accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ email }),
      }, 8000);
    });
    if (!res) return { ok: false, message: "Cloud is unreachable right now — your local save is safe. Try again when you're back online." };
    if (!res.ok) {
      const message = res.status === 422
        ? "That email can't be linked — it may already belong to another account, or the address isn't valid. Your local save is safe."
        : res.status === 429
          ? "Too many email attempts just now — wait a few minutes and try again. Your local save is safe."
          : "Couldn't link that email just now — your local save is safe. Try again in a bit.";
      return { ok: false, message };
    }
    // PUT /auth/v1/user starts an email change: the returned user
    // carries new_email + email_change_sent_at while confirmation is
    // outstanding (account email itself is unchanged until clicked).
    let pendingEmail = email;
    try {
      const user = (await res.json()) as AuthUser;
      if (user?.new_email) pendingEmail = user.new_email;
      else if (user?.email && !user.email_change_sent_at) pendingEmail = user.email;
    } catch { /* empty body: the requested address is the pending one */ }
    const used = usedSession as CloudSession | null; // assigned inside authedFetch callback
    if (used && readStoredSession()?.accessToken === used.accessToken) {
      storeSession({ ...used, pendingEmail });
    }
    return { ok: true, message: `Confirmation pending for ${pendingEmail} — click the link in the email we just sent, and this guest account (with its cloud save) becomes your email account.` };
  } catch {
    return { ok: false, message: "Cloud is unreachable right now — your local save is safe. Try again when you're back online." };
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
      const message = res.status === 429
        ? "Too many sign-in emails just now — wait a few minutes and try again. Your local save is safe."
        : "Couldn't send a sign-in link — check the email address, or link an email first if this account doesn't have one yet. Your local save is safe.";
      return { ok: false, message };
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
  path: string | ((s: CloudSession) => string),
  init: RequestInit | ((s: CloudSession) => RequestInit) = {},
  timeoutMs = 8000,
): Promise<Response> {
  const res = await authedFetch(session, (fresh) => {
    const req = typeof init === "function" ? init(fresh) : init;
    return fetchWithTimeout(`${SUPABASE_URL}/rest/v1/${typeof path === "function" ? path(fresh) : path}`, {
      ...req,
      headers: {
        apikey: SUPABASE_PUBLISHABLE_KEY,
        Authorization: `Bearer ${fresh.accessToken}`,
        ...(req.body ? { "Content-Type": "application/json" } : {}),
        ...(req.headers ?? {}),
      },
    }, timeoutMs);
  });
  // Callers treat !ok as "cloud unavailable, keep playing locally".
  return res ?? new Response(null, { status: 503 });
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
    const res = await restRequest(session, (s) => `saves?user_id=eq.${s.userId}&select=state,updated_at,coins,medals`, {}, 3000);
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
    const res = await restRequest(session, "saves?on_conflict=user_id", (fresh) => ({
      method: "POST",
      headers: { Prefer: "resolution=merge-duplicates,return=representation" },
      body: JSON.stringify({
        user_id: fresh.userId,
        state,
        save_version: 1,
        coins,
        medals,
      }),
    }));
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
    await restRequest(session, (s) => `profiles?id=eq.${s.userId}`, {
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
  const uploaded: { cardId: string; userId: string; path: string }[] = [];
  for (const cardId of args.cardIds) {
    try {
      const res = await authedFetch(session, (fresh) =>
        fetchWithTimeout(`${SUPABASE_URL}/storage/v1/object/user-art/${fresh.userId}/${cardId}.${ext}`, {
          method: "POST",
          headers: {
            apikey: SUPABASE_PUBLISHABLE_KEY,
            Authorization: `Bearer ${fresh.accessToken}`,
            "Content-Type": args.mimeType,
            "x-upsert": "true",
          },
          body: bytes as BodyInit,
        }, 15000).then((r) => {
          if (r.ok) uploaded.push({ cardId, userId: fresh.userId, path: `${fresh.userId}/${cardId}.${ext}` });
          return r;
        }));
      if (!res?.ok) return false;
    } catch { return false; }
  }
  try {
    const res = await restRequest(session, "custom_art?on_conflict=user_id,card_id", (fresh) => ({
      method: "POST",
      headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
      body: JSON.stringify(uploaded.map((u) => ({
        user_id: fresh.userId,
        card_id: u.cardId,
        scope: args.cardIds.length > 1 ? "all" : "printing",
        fit: args.fit, zoom: args.zoom, pan_x: args.panX, pan_y: args.panY,
        storage_path: `${fresh.userId}/${u.cardId}.${ext}`,
      }))),
    }));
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
    await restRequest(session, (s) => `custom_art?user_id=eq.${s.userId}&card_id=in.(${args.cardIds.join(",")})`, {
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
    await restRequest(session, (s) => `custom_art?user_id=eq.${s.userId}&card_id=in.(${cardIds.join(",")})`, {
      method: "DELETE",
      headers: { Prefer: "return=minimal" },
    });
    if (paths.length > 0) {
      await authedFetch(session, (fresh) =>
        fetchWithTimeout(`${SUPABASE_URL}/storage/v1/object/user-art`, {
          method: "DELETE",
          headers: {
            apikey: SUPABASE_PUBLISHABLE_KEY,
            Authorization: `Bearer ${fresh.accessToken}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ prefixes: paths }),
        }, 8000));
    }
  } catch { /* local removal already done */ }
}

export async function fetchCloudArtRows(session: CloudSession): Promise<CloudArtRow[]> {
  try {
    const res = await restRequest(session, (s) => `custom_art?user_id=eq.${s.userId}&select=card_id,scope,fit,zoom,pan_x,pan_y,storage_path`, {}, 5000);
    if (!res.ok) return [];
    const rows = (await res.json()) as CloudArtRow[];
    return Array.isArray(rows) ? rows : [];
  } catch { return []; }
}

// Signed URL (1 h) for a private custom-art object.
export async function signedUserArtUrl(session: CloudSession, path: string): Promise<string | null> {
  try {
    const res = await authedFetch(session, (fresh) =>
      fetchWithTimeout(`${SUPABASE_URL}/storage/v1/object/sign/user-art/${path}`, {
        method: "POST",
        headers: {
          apikey: SUPABASE_PUBLISHABLE_KEY,
          Authorization: `Bearer ${fresh.accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ expiresIn: 3600 }),
      }, 8000));
    if (!res?.ok) return null;
    const d = (await res.json()) as { signedURL?: string };
    return d.signedURL ? `${SUPABASE_URL}/storage/v1${d.signedURL}` : null;
  } catch { return null; }
}
