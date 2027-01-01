// Standalone replacement for the Muse Space server actions.
//
// The Muse build ran these as typed server actions backed by SQLite
// (one save per verified viewer) and blob storage for custom art.
// Standalone has no server of ours: the save lives in localStorage
// (canonical, offline-first) keyed by the player's Supabase user id
// once a session exists, and custom art lives in IndexedDB. Supabase
// cloud sync (supabase.ts) mirrors both, exactly as before.
//
// Economy checks (sell validation, pack price/rolls, reward
// cooldowns) now run client-side. That is honor-system anti-cheat:
// a determined player can edit their own save. Acceptable for a
// single-player fan game; multiplayer will need a referee.

import {
  CARD_RARITY, ASHENMERE_PACK_POOL, CELEBRATION_PACK_PRICE, PACK_PRICE, SELL_VALUE, STILLFIST_PACK_POOL,
  buildCelebrationPool, isCelebrationCard, rollCityPackFromCards,
  rollCelebrationPack, rollRegularPackFromCards, sellValueFor,
} from "./game/card-economy";
import { CARDS } from "./game/cards";
import { migrateCardId, migrateLegacyValue, legacyField } from "./game/legacy-migration";
import { currentCloudSession } from "./supabase";

// Save epoch: bump when a release must reset progress. A stored or
// imported save from an older epoch is wiped back to the story start
// (character + player name kept, everything else cleared — presets
// included; custom art in IndexedDB is untouched) and flagged with
// epochWipeNotice so the UI can explain once. Epoch 2 is the
// districts/ferry rework: pre-epoch saves (no epoch field) wipe.
export const SAVE_EPOCH = 2;

// Medal ledger (Aeldermark canon, Jan 1 2027): medals are ledger
// entries with canonical ids + display titles, never physical or
// tradeable. The legacy booleans (medal/harborMedal/stillfistMedal/
// emberMedal) stay as the progression-gate fields; normalizeSave
// derives the ledger from them (and vice versa) idempotently, so
// old saves keep every medal/title and re-running is a no-op.
export const MEDAL_DEFS = [
  { id: "medal-grove", name: "Grove Medal", title: "Friend of the Grove" },
  { id: "medal-tide", name: "Tide Medal", title: "Voice of the Strait" },
  { id: "medal-open-palm", name: "Open Palm Medal", title: "Stillfist Adept" },
  { id: "medal-updraft", name: "Updraft Medal", title: "Rider of the Updraft" },
] as const;
export type MedalId = (typeof MEDAL_DEFS)[number]["id"];
export interface MedalEntry { earnedAt: string; title: string }
export type MedalLedger = Partial<Record<MedalId, MedalEntry>>;

// Build the ledger from gate booleans + any existing entries.
// Existing earnedAt is preserved; legacy medals (earned before the
// ledger existed) get the epoch stamp. Titles are canonical.
export function medalLedger(
  earned: Record<MedalId, boolean>,
  existing: unknown,
  nowIso: string = new Date().toISOString(),
): { medals: MedalLedger; activeTitle: string } {
  const prev = (existing && typeof existing === "object" ? existing : {}) as Record<string, unknown>;
  const medals: MedalLedger = {};
  for (const def of MEDAL_DEFS) {
    const entry = prev[def.id] as { earnedAt?: unknown } | undefined;
    if (earned[def.id] || entry) {
      medals[def.id] = {
        // No entry + no ledger at all = pre-ledger legacy medal:
        // epoch stamp, stable across repeated normalization.
        // No entry but a ledger exists = just granted: stamp now.
        earnedAt: typeof entry?.earnedAt === "string" && entry.earnedAt ? entry.earnedAt
          : existing && typeof existing === "object" ? nowIso : "1970-01-01T00:00:00.000Z",
        title: def.title,
      };
    }
  }
  const titles = MEDAL_DEFS.filter((d) => medals[d.id]).map((d) => d.title);
  return { medals, activeTitle: titles[titles.length - 1] ?? "" };
}

export interface Save {
  epoch: number;
  starter: string;
  collection: Record<string, number>;
  deck: string[];
  memberWins: number;
  masterWins: number;
  harborMemberWins: number;
  harbor1Wins: number;
  harbor2Wins: number;
  harborMasterWins: number;
  miloWins: number;
  // Per-opponent losses (keyed by OpponentId), mirroring the win
  // counters so every duelist/master shows a W-L record. Legacy
  // saves normalize to {} — losses count from this feature onward.
  opponentLosses: Record<string, number>;
  totalLosses: number;
  // Forfeit lockouts: opponent id -> epoch ms when rematch unlocks.
  // Club duelists/masters only (1 hour); roaming NPCs/Milo never set.
  forfeitLockouts: Record<string, number>;
  harborMedal: boolean;
  islandWins: Record<string, number>;
  stillfistWins: Record<string, number>;
  stillfistMedal: boolean;
  stillfistPosX: number;
  stillfistPosY: number;
  stillfistFacing: string;
  unopenedStillfistPacks: number;
  emberWins: Record<string, number>;
  emberMedal: boolean;
  emberPosX: number;
  emberPosY: number;
  emberFacing: string;
  unopenedEmberloftPacks: number;
  // Strider's Chronicle packs (100 tokens, shop/My Packs only — never a
  // duel/quest/gift reward). Legacy saves normalize to 0.
  unopenedCelebrationPacks: number;
  // Last pack-open request, for idempotent open retries: a resubmitted
  // requestId replays these cards instead of opening a second pack.
  lastPackOpen: { hash: number; cards: string[] } | null;
  city: string;
  harborPosX: number;
  harborPosY: number;
  harborFacing: string;
  totalWins: number;
  medal: boolean;
  packsOpened: number;
  currency: number;
  unopenedPacks: number;
  preset1Unlocked: boolean;
  preset2Unlocked: boolean;
  presets: Record<string, string[]>;
  character: string;
  playerName: string;
  posX: number;
  posY: number;
  facing: string;
  flags: Record<string, number>;
  // Player settings (not progress): Classic 2D only for now
  // (Jan 1, 2027) — the isometric toggle is turned off and its
  // code dormant. townViewDefaultVersion marks saves that have
  // taken the Classic-only migration (version 2); the field is
  // kept so old saves/cloud rows load unchanged.
  settings: { townView: "classic" | "isometric"; townViewDefaultVersion: number };
  // Medal ledger + display title (see MEDAL_DEFS). Derived in
  // normalizeSave from the gate booleans; never revokes a medal.
  medals: MedalLedger;
  activeTitle: string;
}

export interface CustomArtEntry {
  cardId: string;
  url: string;
  fit: "cover" | "contain";
  zoom: number;
  panX: number;
  panY: number;
  byteSize: number;
  contentType: string;
  sharedWith: number;
}
export interface CustomArtList {
  entries: CustomArtEntry[];
  totalBytes: number;
  maxTotalBytes: number;
}

// ---- Player identity / save storage ----
// Keyed by Supabase user id when a session is stored, so signing in
// on a shared browser swaps to that account's local save. Before any
// session exists (first boot, offline), a stable local guest id is
// used; when a session later appears, the guest save/art are adopted
// into the account key once, never overwritten.
const GUEST_ID_KEY = "mcc-local-guest-id";
function guestId(): string {
  try {
    let id = window.localStorage.getItem(GUEST_ID_KEY);
    if (!id) {
      id = `guest-${crypto.randomUUID()}`;
      window.localStorage.setItem(GUEST_ID_KEY, id);
    }
    return id;
  } catch {
    return "guest-ephemeral";
  }
}
export function playerKey(): string {
  return currentCloudSession()?.userId ?? guestId();
}
const saveStorageKey = (key: string) => `mcc-save:${key}`;

function storageGet(key: string): string | null {
  try { return window.localStorage.getItem(key); } catch { return null; }
}
function storageSet(key: string, value: string) {
  try { window.localStorage.setItem(key, value); } catch {
    throw new Error("This browser couldn't store your save (storage full or blocked). Your progress this session may not persist.");
  }
}
function storageRemove(key: string) {
  try { window.localStorage.removeItem(key); } catch { /* ignore */ }
}

// Defensive normalization: saves arrive from localStorage, cloud
// blobs, and pasted import codes — never trust the shape blindly.
export function normalizeSave(raw: unknown): Save | null {
  if (!raw || typeof raw !== "object") return null;
  const s = raw as Record<string, unknown>;
  const num = (v: unknown, d = 0) => (typeof v === "number" && Number.isFinite(v) ? Math.trunc(v) : d);
  const str = (v: unknown, d = "") => (typeof v === "string" ? v : d);
  const bool = (v: unknown) => v === true || v === 1;
  const collection: Record<string, number> = {};
  if (s.collection && typeof s.collection === "object") {
    for (const [k, v] of Object.entries(s.collection as Record<string, unknown>)) {
      const n = num(v);
      if (n > 0) { const id = migrateCardId(k); collection[id] = Math.min(999, (collection[id] ?? 0) + n); }
    }
  }
  const deck = Array.isArray(s.deck)
    ? s.deck.filter((x): x is string => typeof x === "string" && x.length > 0).slice(0, 60).map(migrateCardId)
    : [];
  const presets: Record<string, string[]> = {};
  if (s.presets && typeof s.presets === "object") {
    for (const [k, v] of Object.entries(s.presets as Record<string, unknown>)) {
      if (Array.isArray(v)) presets[migrateLegacyValue(k)] = v.filter((x): x is string => typeof x === "string").slice(0, 60).map(migrateCardId);
    }
  }
  const countRecord = (v: unknown): Record<string, number> => {
    const out: Record<string, number> = {};
    if (v && typeof v === "object") {
      for (const [k, n] of Object.entries(v as Record<string, unknown>)) {
        const c = num(n);
        if (c > 0) out[k] = c;
      }
    }
    return out;
  };
  const flags: Record<string, number> = {};
  if (s.flags && typeof s.flags === "object") {
    for (const [k, v] of Object.entries(s.flags as Record<string, unknown>)) {
      if (typeof v === "number" && Number.isFinite(v)) flags[k] = v;
    }
  }
  const medalBools: Record<MedalId, boolean> = {
    "medal-grove": bool(s.medal),
    "medal-tide": bool(s.harborMedal),
    "medal-open-palm": bool(s.stillfistMedal),
    "medal-updraft": bool(s.emberMedal),
  };
  const ledger = medalLedger(medalBools, s.medals);
  // A ledger entry alone also counts as earned (never revoke).
  const earnedMedal = (id: MedalId) => medalBools[id] || !!ledger.medals[id];
  const activeTitle = typeof s.activeTitle === "string" &&
    MEDAL_DEFS.some((d) => d.title === s.activeTitle && ledger.medals[d.id])
    ? s.activeTitle : ledger.activeTitle;
  return {
    medals: ledger.medals,
    activeTitle,
    // Missing/invalid epoch means a pre-epoch save: 0, never upgraded
    // here — loadSave/importSave decide the wipe from this value.
    epoch: Math.max(0, num(s.epoch)),
    starter: migrateLegacyValue(str(s.starter, "none")),
    collection,
    deck,
    memberWins: num(s.memberWins),
    masterWins: num(s.masterWins),
    harborMemberWins: num(s.harborMemberWins),
    harbor1Wins: num(s.harbor1Wins),
    harbor2Wins: num(s.harbor2Wins),
    harborMasterWins: num(s.harborMasterWins),
    miloWins: Math.max(0, num(s.miloWins)),
    opponentLosses: countRecord(s.opponentLosses),
    totalLosses: Math.max(0, num(s.totalLosses)),
    forfeitLockouts: countRecord(s.forfeitLockouts),
    harborMedal: earnedMedal("medal-tide"),
    islandWins: countRecord(s.islandWins),
    stillfistWins: countRecord(s.stillfistWins),
    stillfistMedal: earnedMedal("medal-open-palm"),
    stillfistPosX: num(s.stillfistPosX, 14),
    stillfistPosY: num(s.stillfistPosY, 17),
    stillfistFacing: ["up", "down", "left", "right"].includes(str(s.stillfistFacing)) ? str(s.stillfistFacing) : "up",
    unopenedStillfistPacks: Math.max(0, num(s.unopenedStillfistPacks)),
    emberWins: countRecord(s.emberWins),
    emberMedal: earnedMedal("medal-updraft"),
    emberPosX: num(s.emberPosX, 14),
    emberPosY: num(s.emberPosY, 17),
    emberFacing: ["up", "down", "left", "right"].includes(str(s.emberFacing)) ? str(s.emberFacing) : "up",
    unopenedEmberloftPacks: Math.max(0, num(s.unopenedEmberloftPacks)),
    unopenedCelebrationPacks: Math.max(0, num(legacyField(s, "unopenedCelebrationPacks"))),
    lastPackOpen: (() => {
      const v = s.lastPackOpen as { hash?: unknown; cards?: unknown } | null;
      if (!v || typeof v !== "object" || typeof v.hash !== "number" || !Number.isFinite(v.hash) || v.hash === 0) return null;
      if (!Array.isArray(v.cards) || v.cards.length < 1 || v.cards.length > 10) return null;
      if (!v.cards.every((c) => typeof c === "string" && c.length > 0)) return null;
      return { hash: Math.trunc(v.hash), cards: (v.cards as string[]).map(migrateCardId) };
    })(),
    city: str(s.city) === "harbor" ? "harbor" : str(s.city) === "stillfist" ? "stillfist" : str(s.city) === "emberloft" ? "emberloft" : "town",
    harborPosX: num(s.harborPosX, 14),
    harborPosY: num(s.harborPosY, 12),
    harborFacing: ["up", "down", "left", "right"].includes(str(s.harborFacing)) ? str(s.harborFacing) : "down",
    totalWins: num(s.totalWins),
    medal: earnedMedal("medal-grove"),
    packsOpened: num(s.packsOpened),
    currency: num(s.currency),
    unopenedPacks: Math.max(0, num(s.unopenedPacks)),
    preset1Unlocked: bool(legacyField(s, "preset1Unlocked")),
    preset2Unlocked: bool(legacyField(s, "preset2Unlocked")),
    presets,
    character: str(s.character, "ace") || "ace",
    playerName: str(s.playerName, "Duelist") || "Duelist",
    posX: num(s.posX, 4),
    posY: num(s.posY, 13),
    facing: ["up", "down", "left", "right"].includes(str(s.facing)) ? str(s.facing) : "down",
    flags,
    settings: (() => {
      const raw = s.settings as { townView?: unknown; townViewDefaultVersion?: unknown } | null;
      const version = typeof raw?.townViewDefaultVersion === "number"
        && Number.isFinite(raw.townViewDefaultVersion)
        ? Math.trunc(raw.townViewDefaultVersion) : 0;
      // Classic-only migration (Jan 1, 2027): the isometric
      // toggle is turned off, so every save — including one
      // explicitly left in isometric — loads in Classic. The
      // iso code stays dormant; progress is untouched.
      void raw;
      return {
        townView: "classic" as const,
        townViewDefaultVersion: Math.max(2, version),
      };
    })(),
  };
}

// Old-epoch wipe: fresh story start keeping ONLY the player's
// identity (character + name). Collection, tokens, medals, wins,
// deck, and presets all clear; custom art lives in IndexedDB and is
// not touched. epochWipeNotice drives the one-time UI explanation
// (cleared via acknowledgeEpochWipe).
function wipeOldEpochSave(save: Save): Save {
  return storyStartSave(save.character, save.playerName, {}, { epochWipeNotice: 1 });
}

function loadSave(key = playerKey()): Save | null {
  const raw = storageGet(saveStorageKey(key));
  if (raw) {
    let parsed: Save | null;
    try { parsed = normalizeSave(JSON.parse(raw)); } catch { return null; }
    if (parsed && parsed.epoch < SAVE_EPOCH) {
      const wiped = wipeOldEpochSave(parsed);
      // Persist immediately so the old progress can't come back on
      // the next load (or sync up to the cloud). If storage refuses,
      // still return the wiped save; it re-wipes next load.
      try { storageSet(saveStorageKey(key), JSON.stringify(wiped)); } catch { /* see above */ }
      return wiped;
    }
    return parsed;
  }
  // Adopt a pre-session guest save into the account key once.
  const g = guestId();
  if (key !== g) {
    const guestRaw = storageGet(saveStorageKey(g));
    if (guestRaw) {
      try {
        const adopted = normalizeSave(JSON.parse(guestRaw));
        if (adopted) {
          // Adoption wipes old-epoch guest progress too, and the
          // wiped save is what lands under the account key.
          const save = adopted.epoch < SAVE_EPOCH ? wipeOldEpochSave(adopted) : adopted;
          try { storageSet(saveStorageKey(key), JSON.stringify(save)); } catch { /* return it anyway */ }
          return save;
        }
      } catch { /* fall through */ }
    }
  }
  return null;
}
function storeSave(save: Save, key = playerKey()): Save {
  storageSet(saveStorageKey(key), JSON.stringify(save));
  return save;
}
function requireSave(): Save {
  const save = loadSave();
  if (!save) throw new Error("No saved game yet.");
  return save;
}

// ---- Story / economy constants (mirrored from the server build) ----
const STORY_RESET_FLAG = "storyResetV2";
const REWARD_COINS: Record<string, number> = {
  milo: 5,
  islandSasha: 10, islandTess: 12, islandHollis: 10,
  islandSable: 15, islandOpal: 12, islandKade: 15, member: 15, master: 40, harbor1: 20, harbor2: 25, harborMaster: 60,
  stillfistWren: 25, stillfistPell: 30, stillfistBram: 25, stillfistAya: 30,
  stillfistSerene: 70, stillfistKaito: 70,
  emberPippa: 35, emberDario: 40, emberJuno: 45, emberAurelia: 90,
};
const REWARD_FLAG: Record<string, string> = {
  milo: "rewardMiloUntil",
  islandSasha: "rewardIslandSashaUntil", islandTess: "rewardIslandTessUntil",
  islandHollis: "rewardIslandHollisUntil", islandSable: "rewardIslandSableUntil",
  islandOpal: "rewardIslandOpalUntil", islandKade: "rewardIslandKadeUntil", member: "rewardMemberUntil", master: "rewardMasterUntil",
  harbor1: "rewardHarbor1Until", harbor2: "rewardHarbor2Until", harborMaster: "rewardHarborMasterUntil",
  stillfistWren: "rewardStillfistWrenUntil", stillfistPell: "rewardStillfistPellUntil",
  stillfistBram: "rewardStillfistBramUntil", stillfistAya: "rewardStillfistAyaUntil",
  stillfistSerene: "rewardStillfistSereneUntil", stillfistKaito: "rewardStillfistKaitoUntil",
  emberPippa: "rewardEmberPippaUntil", emberDario: "rewardEmberDarioUntil",
  emberJuno: "rewardEmberJunoUntil", emberAurelia: "rewardEmberAureliaUntil",
  emberRoost: "rewardEmberRoostUntil",
};
export type OpponentId =
  | "member" | "master" | "milo" | "harbor1" | "harbor2" | "harborMaster"
  | "islandSasha" | "islandTess" | "islandHollis" | "islandSable" | "islandOpal" | "islandKade"
  | "stillfistWren" | "stillfistPell" | "stillfistBram" | "stillfistAya"
  | "stillfistSerene" | "stillfistKaito"
  | "emberPippa" | "emberDario" | "emberJuno" | "emberAurelia" | "emberRoost";
const isStillfistOpponent = (o: string) => o.startsWith("stillfist");
const isEmberOpponent = (o: string) => o.startsWith("ember") && o !== "emberRoost";
export const ISLAND_BATTLERS = [
  "islandSasha", "islandTess", "islandHollis", "islandSable", "islandOpal", "islandKade",
] as const;
export const ISLAND_QUEST_TRAINERS = ["aelder-0208", "aelder-0209", "aelder-0207", "aelder-0212"] as const;
// Club duelists/masters: forfeiting locks that opponent for 1 hour
// (anti hand-fishing). Roaming island battlers, Milo, and the Ash
// Roost secret duel: forfeit counts as a loss only, no lockout.
export const CLUB_OPPONENTS: ReadonlySet<string> = new Set([
  "member", "master", "harbor1", "harbor2", "harborMaster",
  "stillfistWren", "stillfistPell", "stillfistBram", "stillfistAya",
  "stillfistSerene", "stillfistKaito",
  "emberPippa", "emberDario", "emberJuno", "emberAurelia",
]);
export const FORFEIT_LOCKOUT_MS = 60 * 60 * 1000;
const QUEST_FLAG: Record<string, string> = {
  islandCircuit: "questIslandCircuit",
  main: "questMain", tetsu: "questTetsu", noa: "questNoa",
  emberMain: "questEmberMain", glassFeathers: "questGlassFeathers", postHaste: "questPostHaste",
};
const REWARD_COOLDOWN_MS = 24 * 60 * 60 * 1000;

function hashResultId(resultId: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < resultId.length; i++) {
    h ^= resultId.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0) || 1;
}

// ---- Strider's Chronicle exclusion audit ----
// artTier printings come ONLY from opening a Strider's Chronicle pack.
// Every other grant path below (starter decks, unlock decks, quest
// rewards, gifts, shop singles, secrets, duel rewards) either grants
// fixed non-ascended ids or passes through this guard, and every pack
// roll filters artTier out (card-economy buildRegularPackPool /
// rollCityPackFromCards). Bases without artTier are unaffected.
const CARD_BY_ID = new Map(CARDS.map((c) => [c.id, c]));
function assertNotCelebrationGrant(cardIds: Iterable<string>, source: string) {
  for (const id of cardIds) {
    const def = CARD_BY_ID.get(id);
    if (def && isCelebrationCard(def)) {
      throw new Error(`Strider's Chronicle cards only come from Strider's Chronicle packs — ${def.name} can't be granted by ${source}. Nothing was changed.`);
    }
  }
}

function storyStartSave(
  character: string,
  playerName: string,
  presets: Record<string, string[]>,
  extraFlags: Record<string, number> = {},
): Save {
  return {
    epoch: SAVE_EPOCH,
    starter: "none",
    collection: {},
    deck: [],
    memberWins: 0,
    masterWins: 0,
    harborMemberWins: 0,
    harbor1Wins: 0,
    harbor2Wins: 0,
    harborMasterWins: 0,
    miloWins: 0,
    opponentLosses: {},
    totalLosses: 0,
    forfeitLockouts: {},
    harborMedal: false,
    islandWins: {},
    stillfistWins: {}, stillfistMedal: false, stillfistPosX: 14, stillfistPosY: 17, stillfistFacing: "up", unopenedStillfistPacks: 0,
    emberWins: {}, emberMedal: false, emberPosX: 14, emberPosY: 17, emberFacing: "up", unopenedEmberloftPacks: 0,
    unopenedCelebrationPacks: 0, lastPackOpen: null,
    city: "town",
    harborPosX: 14,
    harborPosY: 12,
    harborFacing: "down",
    totalWins: 0,
    medal: false,
    packsOpened: 0,
    currency: 0,
    unopenedPacks: 0,
    preset1Unlocked: true,
    preset2Unlocked: true,
    presets,
    character,
    playerName,
    posX: 4,
    posY: 13,
    facing: "down",
    flags: { ...extraFlags, [STORY_RESET_FLAG]: 1, story: 1 },
    settings: { townView: "classic", townViewDefaultVersion: 2 },
    medals: {},
    activeTitle: "",
  };
}

function checkDeck(deck: string[]) {
  if (!Array.isArray(deck) || deck.length !== 60 || deck.some((d) => typeof d !== "string" || !d)) {
    throw new Error("A deck must be exactly 60 cards.");
  }
}

// ---- Custom art in IndexedDB ----
// Two stores: blobs (blobId -> {blob, byteSize, contentType}) and
// entries ([ownerKey, cardId] -> transform + blobId). Printings that
// share an image share a blob, counted once against the cap.
const ART_MAX_IMAGE_BYTES = 3_000_000;
const ART_MAX_TOTAL_BYTES = 80 * 1024 * 1024;
const ART_MIME_TYPES = ["image/png", "image/jpeg", "image/webp", "image/gif"];

interface ArtEntryRow {
  ownerKey: string;
  cardId: string;
  blobId: string;
  fit: "cover" | "contain";
  zoom: number;
  panX: number;
  panY: number;
  byteSize: number;
  contentType: string;
}
interface ArtBlobRow { blobId: string; blob: Blob; byteSize: number; contentType: string }

let dbPromise: Promise<IDBDatabase> | null = null;
function openArtDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open("mcc-custom-art", 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      db.createObjectStore("blobs", { keyPath: "blobId" });
      const entries = db.createObjectStore("entries", { keyPath: ["ownerKey", "cardId"] });
      entries.createIndex("ownerKey", "ownerKey");
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(new Error("Custom art storage isn't available in this browser."));
  });
  return dbPromise;
}
function idb<T>(run: (db: IDBDatabase) => IDBRequest<T>): Promise<T> {
  return openArtDb().then((db) => new Promise<T>((resolve, reject) => {
    const req = run(db);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("Custom art storage failed."));
  }));
}
function idbDone(run: (db: IDBDatabase) => IDBTransaction): Promise<void> {
  return openArtDb().then((db) => new Promise<void>((resolve, reject) => {
    const tx = run(db);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error("Custom art storage failed."));
    tx.onabort = () => reject(tx.error ?? new Error("Custom art storage was interrupted."));
  }));
}

async function loadArtRows(key = playerKey()): Promise<ArtEntryRow[]> {
  let rows = await idb((db) =>
    db.transaction("entries").objectStore("entries").index("ownerKey").getAll(key) as IDBRequest<ArtEntryRow[]>);
  // Adopt pre-session guest art into the account key once.
  const g = guestId();
  if (rows.length === 0 && key !== g) {
    const guestRows = await idb((db) =>
      db.transaction("entries").objectStore("entries").index("ownerKey").getAll(g) as IDBRequest<ArtEntryRow[]>);
    if (guestRows.length > 0) {
      rows = guestRows.map((r) => ({ ...r, ownerKey: key }));
      await idbDone((db) => {
        const tx = db.transaction("entries", "readwrite");
        const store = tx.objectStore("entries");
        for (const r of rows) store.put(r);
        return tx;
      });
    }
  }
  // One-time rename migration: custom art keyed by legacy card id.
  if (rows.some((r) => migrateCardId(r.cardId) !== r.cardId)) {
    const migrated = rows.map((r) => ({ ...r, cardId: migrateCardId(r.cardId) }));
    await idbDone((db) => {
      const tx = db.transaction("entries", "readwrite");
      const store = tx.objectStore("entries");
      for (const r of rows) if (migrateCardId(r.cardId) !== r.cardId) store.delete([r.ownerKey, r.cardId]);
      for (const r of migrated) store.put(r);
      return tx;
    });
    rows = migrated;
  }
  return rows;
}
function artTotalBytes(rows: ArtEntryRow[]): number {
  const seen = new Map<string, number>();
  for (const r of rows) seen.set(r.blobId, r.byteSize);
  let total = 0;
  for (const n of seen.values()) total += n;
  return total;
}
// Object URLs are cached per blob so re-renders/reloads of the list
// don't leak a fresh URL per call.
const objectUrlByBlob = new Map<string, string>();
async function toArtList(key = playerKey()): Promise<CustomArtList> {
  const rows = await loadArtRows(key);
  const shareCount = new Map<string, number>();
  for (const r of rows) shareCount.set(r.blobId, (shareCount.get(r.blobId) ?? 0) + 1);
  const entries: CustomArtEntry[] = [];
  for (const r of rows) {
    let url = objectUrlByBlob.get(r.blobId);
    if (!url) {
      const blobRow = await idb((db) =>
        db.transaction("blobs").objectStore("blobs").get(r.blobId) as IDBRequest<ArtBlobRow | undefined>);
      if (!blobRow) continue; // orphaned entry; skip rather than break the list
      url = URL.createObjectURL(blobRow.blob);
      objectUrlByBlob.set(r.blobId, url);
    }
    entries.push({
      cardId: r.cardId, url, fit: r.fit, zoom: r.zoom, panX: r.panX, panY: r.panY,
      byteSize: r.byteSize, contentType: r.contentType,
      sharedWith: shareCount.get(r.blobId) ?? 1,
    });
  }
  return { entries, totalBytes: artTotalBytes(rows), maxTotalBytes: ART_MAX_TOTAL_BYTES };
}
async function pruneArtBlobs(key: string, candidateIds: string[]) {
  if (candidateIds.length === 0) return;
  const rows = await loadArtRows(key);
  const stillUsed = new Set(rows.map((r) => r.blobId));
  const dead = [...new Set(candidateIds)].filter((id) => !stillUsed.has(id));
  if (dead.length === 0) return;
  await idbDone((db) => {
    const tx = db.transaction("blobs", "readwrite");
    const store = tx.objectStore("blobs");
    for (const id of dead) store.delete(id);
    return tx;
  });
  for (const id of dead) {
    const url = objectUrlByBlob.get(id);
    if (url) { URL.revokeObjectURL(url); objectUrlByBlob.delete(id); }
  }
}
function decodeBase64(dataBase64: string): Uint8Array {
  const binary = atob(dataBase64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}
function checkCardIds(cardIds: string[]) {
  if (!Array.isArray(cardIds) || cardIds.length < 1 || cardIds.length > 8) {
    throw new Error("Pick between 1 and 8 printings.");
  }
}
function checkTransform(t: { fit: string; zoom: number; panX: number; panY: number }) {
  if (t.fit !== "cover" && t.fit !== "contain") throw new Error("Art fit must be cover or contain.");
  if (!(t.zoom >= 1 && t.zoom <= 3)) throw new Error("Art zoom out of range.");
  if (!(t.panX >= 0 && t.panX <= 100) || !(t.panY >= 0 && t.panY <= 100)) throw new Error("Art position out of range.");
}

// ---- The action surface (same names/shapes as the server build) ----
export const localApi = {
  async getSave(_args: Record<string, never>): Promise<{ save: Save | null; guest: boolean }> {
    return { save: loadSave(), guest: !currentCloudSession() };
  },

  // The UI shows the epoch-wipe explanation once (flags.epochWipeNotice
  // on a wiped save), then calls this to clear it for good.
  async acknowledgeEpochWipe(_args?: Record<string, never>): Promise<{ save: Save }> {
    const current = requireSave();
    if (!current.flags.epochWipeNotice) return { save: current };
    const flags = { ...current.flags };
    delete flags.epochWipeNotice;
    return { save: storeSave({ ...current, flags }) };
  },

  async startGame(args: {
    starter: string;
    collection: Record<string, number>;
    deck: string[];
    character?: string;
    playerName?: string;
  }): Promise<{ save: Save }> {
    checkDeck(args.deck);
    assertNotCelebrationGrant([...Object.keys(args.collection), ...args.deck], "a starter deck");
    const save: Save = {
      epoch: SAVE_EPOCH,
      starter: args.starter,
      collection: { ...args.collection },
      deck: [...args.deck],
      memberWins: 0, masterWins: 0, harborMemberWins: 0, harbor1Wins: 0, harbor2Wins: 0, harborMasterWins: 0, miloWins: 0, opponentLosses: {}, totalLosses: 0, forfeitLockouts: {}, harborMedal: false, islandWins: {}, stillfistWins: {}, stillfistMedal: false, stillfistPosX: 14, stillfistPosY: 17, stillfistFacing: "up", unopenedStillfistPacks: 0, emberWins: {}, emberMedal: false, emberPosX: 14, emberPosY: 17, emberFacing: "up", unopenedEmberloftPacks: 0, unopenedCelebrationPacks: 0, lastPackOpen: null, city: "town", harborPosX: 14, harborPosY: 12, harborFacing: "down", totalWins: 0, medal: false,
      packsOpened: 0, currency: 0, unopenedPacks: 0,
      preset1Unlocked: true, preset2Unlocked: true,
      presets: args.starter === "aelder-0263" ? { "Ascended Lizardman Shaman": [...args.deck] } : {},
      character: args.character ?? "ace",
      playerName: args.playerName ?? "Ally",
      posX: 4, posY: 13, facing: "down",
      flags: { [STORY_RESET_FLAG]: 1, story: 6 },
      settings: { townView: "classic", townViewDefaultVersion: 2 },
      medals: {},
      activeTitle: "",
    };
    return { save: storeSave(save) };
  },

  async beginStory(args: { character: string; playerName: string }): Promise<{ save: Save }> {
    return { save: storeSave(storyStartSave(args.character, args.playerName, {})) };
  },

  async resetForStory(_args: Record<string, never>): Promise<{ save: Save; reset: boolean }> {
    const current = requireSave();
    if (current.flags[STORY_RESET_FLAG]) return { save: current, reset: false };
    const save = storyStartSave(current.character, current.playerName, current.presets);
    save.settings = current.settings;
    return { save: storeSave(save), reset: true };
  },

  async advanceStory(args: { stage: number }): Promise<{ save: Save }> {
    const current = requireSave();
    const stage = Math.max(current.flags.story ?? 1, Math.min(6, Math.max(1, args.stage)));
    if (stage === current.flags.story) return { save: current };
    return { save: storeSave({ ...current, flags: { ...current.flags, story: stage } }) };
  },

  async chooseStarter(args: {
    starter: string;
    collection: Record<string, number>;
    deck: string[];
  }): Promise<{ save: Save }> {
    checkDeck(args.deck);
    assertNotCelebrationGrant([...Object.keys(args.collection), ...args.deck], "a starter deck");
    const current = requireSave();
    if (current.starter !== "none") return { save: current };
    const collection = { ...current.collection };
    for (const [cardId, n] of Object.entries(args.collection)) {
      collection[cardId] = (collection[cardId] ?? 0) + n;
    }
    return {
      save: storeSave({
        ...current,
        starter: args.starter,
        collection,
        deck: [...args.deck],
        posX: 4, posY: 5, facing: "down",
        flags: { ...current.flags, story: 6 },
      }),
    };
  },

  async saveDeck(args: { deck: string[] }): Promise<{ save: Save }> {
    checkDeck(args.deck);
    const current = requireSave();
    return { save: storeSave({ ...current, deck: [...args.deck] }) };
  },

  async recordResult(args: {
    opponent: OpponentId;
    won: boolean;
    resultId?: string;
    // Forfeit/abandon after seeing the opening hand: counts as a
    // loss; club opponents also lock for FORFEIT_LOCKOUT_MS.
    forfeited?: boolean;
  }): Promise<{
    save: Save;
    reward: { packGranted: boolean; coinsGranted: number; nextRewardAt: number; lockoutUntil: number };
  }> {
    const current = requireSave();
    const flags = { ...current.flags };
    // Idempotency, same as the server build: the client persists an
    // unconfirmed result and retries it; a resubmission of the same
    // duel returns the stored outcome instead of double-paying.
    const resultHash = args.resultId ? hashResultId(args.resultId) : 0;
    if (resultHash !== 0 && flags.lastResultHash === resultHash) {
      return {
        save: current,
        reward: {
          packGranted: (flags.lastRewardPack ?? 0) === 1,
          coinsGranted: flags.lastRewardCoins ?? 0,
          nextRewardAt: flags.lastRewardUntil ?? 0,
          lockoutUntil: flags.lastLockoutUntil ?? 0,
        },
      };
    }
    const flagKey = REWARD_FLAG[args.opponent] as string;
    const now = Date.now();
    const nextRewardAt = flags[flagKey] ?? 0;
    // Ash Roost secret duel: no tokens/pack/cooldown — the first win
    // grants a guaranteed Ash Phoenix (below), rematches are for honor.
    const paysOut = args.won && args.opponent !== "emberRoost" && now >= nextRewardAt;
    const coinsGranted = paysOut ? (REWARD_COINS[args.opponent] ?? 0) : 0;
    // Cooldown starts only on actual payment, in the same write as
    // the tokens + pack, so the three can never drift apart.
    if (paysOut) flags[flagKey] = now + REWARD_COOLDOWN_MS;
    if (resultHash !== 0) {
      flags.lastResultHash = resultHash;
      flags.lastRewardPack = paysOut ? 1 : 0;
      flags.lastRewardCoins = coinsGranted;
      flags.lastRewardUntil = flags[flagKey] ?? 0;
    }
    const islandWins = { ...current.islandWins };
    if (args.won && (ISLAND_BATTLERS as readonly string[]).includes(args.opponent)) {
      islandWins[args.opponent] = (islandWins[args.opponent] ?? 0) + 1;
    }
    const stillfistWins = { ...current.stillfistWins };
    if (args.won && isStillfistOpponent(args.opponent)) {
      stillfistWins[args.opponent] = (stillfistWins[args.opponent] ?? 0) + 1;
    }
    const emberWins = { ...current.emberWins };
    if (args.won && args.opponent.startsWith("ember")) {
      emberWins[args.opponent] = (emberWins[args.opponent] ?? 0) + 1;
    }
    // Losses mirror wins: one per completed duel, keyed by opponent.
    // The resultId hash check above makes retries/reloads idempotent.
    const opponentLosses = { ...current.opponentLosses };
    if (!args.won) opponentLosses[args.opponent] = (opponentLosses[args.opponent] ?? 0) + 1;
    const forfeitLockouts = { ...current.forfeitLockouts };
    let lockoutUntil = forfeitLockouts[args.opponent] ?? 0;
    if (args.forfeited && !args.won && CLUB_OPPONENTS.has(args.opponent)) {
      lockoutUntil = now + FORFEIT_LOCKOUT_MS;
      forfeitLockouts[args.opponent] = lockoutUntil;
    }
    if (resultHash !== 0) flags.lastLockoutUntil = args.forfeited ? lockoutUntil : 0;
    const collection = { ...current.collection };
    if (args.won && args.opponent === "emberRoost" && !flags.ashRoostDone) {
      flags.ashRoostDone = 1;
      assertNotCelebrationGrant(["aelder-0133"], "a duel reward");
      collection["aelder-0133"] = (collection["aelder-0133"] ?? 0) + 1;
    }
    const grantedBools: Record<MedalId, boolean> = {
      "medal-grove": current.medal || (args.won && args.opponent === "master"),
      "medal-tide": current.harborMedal || (args.won && args.opponent === "harborMaster"),
      "medal-open-palm": current.stillfistMedal ||
        ((stillfistWins.stillfistSerene ?? 0) > 0 && (stillfistWins.stillfistKaito ?? 0) > 0),
      "medal-updraft": current.emberMedal || (args.won && args.opponent === "emberAurelia"),
    };
    const grantedLedger = medalLedger(grantedBools, current.medals);
    const save = storeSave({
      ...current,
      medals: grantedLedger.medals,
      activeTitle: current.activeTitle &&
        MEDAL_DEFS.some((d) => d.title === current.activeTitle && grantedLedger.medals[d.id])
        ? current.activeTitle : grantedLedger.activeTitle,
      flags,
      collection,
      islandWins,
      stillfistWins,
      emberWins,
      opponentLosses,
      totalLosses: current.totalLosses + (args.won ? 0 : 1),
      forfeitLockouts,
      // Updraft Medal: Master Aurelia Vane must fall.
      emberMedal: current.emberMedal || (args.won && args.opponent === "emberAurelia"),
      // Open Palm Medal: BOTH duo masters must fall.
      stillfistMedal: current.stillfistMedal ||
        ((stillfistWins.stillfistSerene ?? 0) > 0 && (stillfistWins.stillfistKaito ?? 0) > 0),
      memberWins: current.memberWins + (args.won && args.opponent === "member" ? 1 : 0),
      masterWins: current.masterWins + (args.won && args.opponent === "master" ? 1 : 0),
      harborMemberWins: current.harborMemberWins + (args.won && (args.opponent === "harbor1" || args.opponent === "harbor2") ? 1 : 0),
      harbor1Wins: current.harbor1Wins + (args.won && args.opponent === "harbor1" ? 1 : 0),
      harbor2Wins: current.harbor2Wins + (args.won && args.opponent === "harbor2" ? 1 : 0),
      harborMasterWins: current.harborMasterWins + (args.won && args.opponent === "harborMaster" ? 1 : 0),
      miloWins: current.miloWins + (args.won && args.opponent === "milo" ? 1 : 0),
      harborMedal: current.harborMedal || (args.won && args.opponent === "harborMaster"),
      totalWins: current.totalWins + (args.won ? 1 : 0),
      medal: current.medal || (args.won && args.opponent === "master"),
      currency: current.currency + coinsGranted,
      // Stillfist duels pay in Warhaven Packs, Ashenmere Heights duels in
      // Ashenmere Packs; island duels in regular packs.
      unopenedPacks: current.unopenedPacks + (paysOut && !isStillfistOpponent(args.opponent) && !isEmberOpponent(args.opponent) ? 1 : 0),
      unopenedStillfistPacks: current.unopenedStillfistPacks + (paysOut && isStillfistOpponent(args.opponent) ? 1 : 0),
      unopenedEmberloftPacks: current.unopenedEmberloftPacks + (paysOut && isEmberOpponent(args.opponent) ? 1 : 0),
    });
    return {
      save,
      reward: { packGranted: paysOut, coinsGranted, nextRewardAt: flags[flagKey] ?? 0, lockoutUntil: args.forfeited ? lockoutUntil : 0 },
    };
  },

  async unlockPreset1(args: { deck: string[] }): Promise<{ save: Save }> {
    checkDeck(args.deck);
    assertNotCelebrationGrant(args.deck, "an unlock deck");
    const current = requireSave();
    if (current.preset1Unlocked) return { save: current };
    const collection = { ...current.collection };
    for (const cardId of args.deck) collection[cardId] = (collection[cardId] ?? 0) + 1;
    return {
      save: storeSave({
        ...current, collection, preset1Unlocked: true,
        presets: { ...current.presets, "Ascended Lizardman Shaman": [...args.deck] },
      }),
    };
  },

  async unlockPreset2(args: { deck: string[] }): Promise<{ save: Save }> {
    checkDeck(args.deck);
    assertNotCelebrationGrant(args.deck, "an unlock deck");
    const current = requireSave();
    if (current.preset2Unlocked) return { save: current };
    const collection = { ...current.collection };
    for (const cardId of args.deck) collection[cardId] = (collection[cardId] ?? 0) + 1;
    return {
      save: storeSave({
        ...current, collection, preset2Unlocked: true,
        presets: { ...current.presets, "Seeker of Courage — Ser of Courage, Forge-Blessed": [...args.deck] },
      }),
    };
  },

  async savePreset(args: { name: string; deck: string[] }): Promise<{ save: Save }> {
    checkDeck(args.deck);
    const name = args.name.trim().slice(0, 40);
    if (!name) throw new Error("Give the preset a name.");
    const current = requireSave();
    return { save: storeSave({ ...current, presets: { ...current.presets, [name]: [...args.deck] } }) };
  },

  async setCharacter(args: { character: string; playerName: string }): Promise<{ save: Save }> {
    const current = requireSave();
    return {
      save: storeSave({
        ...current,
        character: args.character.slice(0, 20),
        playerName: args.playerName.trim().slice(0, 12) || "Ally",
      }),
    };
  },

  // Dormant while Classic-only: kept for save/API compatibility,
  // but no UI calls it and it can no longer select isometric.
  async setTownView(args: { townView: "classic" | "isometric" }): Promise<{ save: Save }> {
    void args;
    const current = requireSave();
    return {
      save: storeSave({
        ...current,
        settings: {
          townView: "classic",
          townViewDefaultVersion: 2,
        },
      }),
    };
  },

  async savePosition(args: {
    posX: number; posY: number; facing: "up" | "down" | "left" | "right";
    city?: string;
  }): Promise<{ ok: boolean }> {
    const current = loadSave();
    if (current) {
      const x = Math.min(200, Math.max(0, Math.trunc(args.posX)));
      const y = Math.min(200, Math.max(0, Math.trunc(args.posY)));
      if ((args.city ?? current.city) === "harbor") {
        storeSave({ ...current, harborPosX: x, harborPosY: y, harborFacing: args.facing });
      } else if ((args.city ?? current.city) === "stillfist") {
        storeSave({ ...current, stillfistPosX: x, stillfistPosY: y, stillfistFacing: args.facing });
      } else if ((args.city ?? current.city) === "emberloft") {
        storeSave({ ...current, emberPosX: x, emberPosY: y, emberFacing: args.facing });
      } else {
        storeSave({ ...current, posX: x, posY: y, facing: args.facing });
      }
    }
    return { ok: true };
  },

  // Kingsport and Oreholm Harbour are districts of one city now:
  // moving between them is on foot and free both ways, no medal
  // gate. (The gated ferry below is for sailing beyond them.)
  async travelToCity(args: { city: "town" | "harbor" | "stillfist" | "emberloft" }): Promise<{ save: Save }> {
    const current = requireSave();
    // Ashenmere Heights is gated on the Open Palm Medal even via direct travel.
    if (args.city === "emberloft" && !current.stillfistMedal) {
      throw new Error("The updraft lift only carries Open Palm Medal holders up to Ashenmere Heights.");
    }
    return { save: storeSave({ ...current, city: args.city }) };
  },

  // Ferry departure beyond Oreholm Harbour to Warhaven Sanctuary (City 2).
  // The captain only sails for a player holding BOTH island medals
  // (Grove + Tide); the gate dialogue lives in the Overworld, this
  // is the authoritative check behind it. Arrival: Warhaven dock.
  async ferryDeparture(_args?: Record<string, never>): Promise<{ save: Save; ready: true }> {
    const current = requireSave();
    if (!current.medal || !current.harborMedal) {
      throw new Error("The ferry captain shakes her head: \"Both club medals before we sail beyond Oreholm Harbour, friend.\"");
    }
    return {
      save: storeSave({ ...current, city: "stillfist", stillfistPosX: 14, stillfistPosY: 17, stillfistFacing: "up" }),
      ready: true,
    };
  },

  // Updraft lift Stillfist → Ashenmere Heights (City 3). Captain June only
  // runs the lift for Open Palm Medal holders; the gate dialogue
  // lives in the Overworld, this is the authoritative check.
  // Arrival: Ashenmere Heights lift platform at the kiln yards.
  async ashenmereDeparture(_args?: Record<string, never>): Promise<{ save: Save; ready: true }> {
    const current = requireSave();
    if (!current.stillfistMedal) {
      throw new Error("Captain June shakes her head: \"Open Palm Medal first — the lift doesn't carry tourists.\"");
    }
    return {
      save: storeSave({ ...current, city: "emberloft", emberPosX: 14, emberPosY: 17, emberFacing: "up" }),
      ready: true,
    };
  },

  // Return lift Ashenmere Heights → Warhaven dock. Always free.
  async returnFromAshenmere(_args?: Record<string, never>): Promise<{ save: Save }> {
    const current = requireSave();
    return {
      save: storeSave({ ...current, city: "stillfist", stillfistPosX: 14, stillfistPosY: 17, stillfistFacing: "up" }),
    };
  },

  // Return ferry Stillfist → Oreholm pier. Always free.
  async returnFerry(_args?: Record<string, never>): Promise<{ save: Save }> {
    const current = requireSave();
    return {
      save: storeSave({ ...current, city: "harbor", harborPosX: 14, harborPosY: 16, harborFacing: "up" }),
    };
  },

  // ---- Stillfist quests + secret ----
  // Quest state lives in flags: quest<Name> 0=not taken 1=active
  // 2=claimed; questTetsuProgress counts no-retreat wins (0-3).
  async acceptQuest(args: { quest: "islandCircuit" | "main" | "tetsu" | "noa" | "emberMain" | "glassFeathers" | "postHaste" }): Promise<{ save: Save; accepted: boolean }> {
    const current = requireSave();
    const key = QUEST_FLAG[args.quest] as string;
    if ((current.flags[key] ?? 0) !== 0) return { save: current, accepted: false };
    const flags = { ...current.flags, [key]: 1 };
    // Post Haste: the wind shifts in 10 minutes (soft timer — a late
    // delivery restarts the run, see deliverParcel).
    if (args.quest === "postHaste") flags.questPostHasteDeadline = Date.now() + 10 * 60 * 1000;
    return { save: storeSave({ ...current, flags }), accepted: true };
  },

  async claimQuest(args: {
    quest: "islandCircuit" | "main" | "tetsu" | "noa" | "emberMain" | "glassFeathers" | "postHaste";
    choice?: "aelder-0013" | "aelder-0002" | "aelder-0208" | "aelder-0209" | "aelder-0207" | "aelder-0212";
  }): Promise<{ save: Save; claimed: boolean; rewardText: string }> {
    const current = requireSave();
    const key = QUEST_FLAG[args.quest] as string;
    if ((current.flags[key] ?? 0) !== 1) return { save: current, claimed: false, rewardText: "" };
    const collection = { ...current.collection };
    const grant = (cardId: string, n: number) => {
      assertNotCelebrationGrant([cardId], "a quest reward");
      collection[cardId] = (collection[cardId] ?? 0) + n;
    };
    let currency = current.currency;
    let unopenedEmberloftPacks = current.unopenedEmberloftPacks;
    let rewardText = "";
    if (args.quest === "islandCircuit") {
      // Island Circuit: defeat 3 DISTINCT roaming island battlers
      // (wins count even if earned before accepting), then choose
      // exactly one Duelist. No/invalid choice = no claim, so the
      // reward can never default to a card the player didn't pick.
      const distinct = ISLAND_BATTLERS.filter((o) => (current.islandWins[o] ?? 0) > 0).length;
      if (distinct < 3) return { save: current, claimed: false, rewardText: "" };
      if (!args.choice || !(ISLAND_QUEST_TRAINERS as readonly string[]).includes(args.choice)) {
        return { save: current, claimed: false, rewardText: "" };
      }
      grant(args.choice, 1);
      rewardText = CARDS.find((c) => c.id === args.choice)?.name ?? args.choice;
    } else if (args.quest === "main") {
      const serene = (current.stillfistWins.stillfistSerene ?? 0) > 0;
      const kaito = (current.stillfistWins.stillfistKaito ?? 0) > 0;
      if (!serene || !kaito) return { save: current, claimed: false, rewardText: "" };
      const pick = args.choice === "aelder-0002" ? "aelder-0002" : "aelder-0013";
      grant(pick, 1);
      rewardText = pick === "aelder-0013" ? "Pixie Courtier" : "Ser of Courage";
    } else if (args.quest === "tetsu") {
      if ((current.flags.questTetsuProgress ?? 0) < 3) return { save: current, claimed: false, rewardText: "" };
      grant("aelder-0231", 2);
      rewardText = "Sash of Second Wind ×2";
    } else if (args.quest === "noa") {
      const arcaneOwned = CARDS.filter((c) => c.type === "Arcane" && (current.collection[c.id] ?? 0) > 0).length;
      if (arcaneOwned < 10) return { save: current, claimed: false, rewardText: "" };
      grant("aelder-0227", 2);
      currency += 50;
      rewardText = "Bell of the Abbey of Mercy ×2 + 50 Duel Tokens";
    } else if (args.quest === "emberMain") {
      // The Cold Column: medal earned, braziers lit, glider repaired.
      const braziers = [1, 2, 3].filter((n) => current.flags[`brazier${n}`]).length;
      if (!current.emberMedal || braziers < 3 || !current.flags.gliderRepaired) {
        return { save: current, claimed: false, rewardText: "" };
      }
      currency += 60;
      unopenedEmberloftPacks += 1;
      rewardText = "60 Duel Tokens + 1 Ashenmere Pack";
    } else if (args.quest === "glassFeathers") {
      const owns = (id: string) => (current.collection[id] ?? 0) > 0;
      if (!owns("aelder-0163") || !owns("aelder-0166") || !owns("aelder-0156")) {
        return { save: current, claimed: false, rewardText: "" };
      }
      grant("aelder-0229", 2);
      rewardText = "Cinder Pellet ×2 + a glass feather keepsake";
    } else {
      const delivered = ["Wicket", "Bell", "Fenn"].filter((r) => current.flags[`parcel${r}`]).length;
      if (delivered < 3) return { save: current, claimed: false, rewardText: "" };
      grant("aelder-0230", 1);
      rewardText = "Forge-Tender's Stoke";
    }
    return {
      save: storeSave({
        ...current, collection, currency, unopenedEmberloftPacks,
        flags: { ...current.flags, [key]: 2 },
      }),
      claimed: true,
      rewardText,
    };
  },

  // Old Monk Tetsu: a duel won without retreating. resultId makes it
  // idempotent against the pending-result retry path.
  async recordNoRetreatWin(args: { resultId: string }): Promise<{ save: Save; progress: number }> {
    const current = requireSave();
    const progress = current.flags.questTetsuProgress ?? 0;
    if ((current.flags.questTetsu ?? 0) !== 1 || progress >= 3) return { save: current, progress };
    const hash = hashResultId(args.resultId);
    if (current.flags.questTetsuLastHash === hash) return { save: current, progress };
    const next = Math.min(3, progress + 1);
    return {
      save: storeSave({
        ...current,
        flags: { ...current.flags, questTetsuProgress: next, questTetsuLastHash: hash },
      }),
      progress: next,
    };
  },

  // Hidden secret: touch the 4 stance stones around the pond in order.
  async touchStanceStone(args: { stone: number }): Promise<{ save: Save; progress: number; solved: boolean }> {
    const current = requireSave();
    if (current.flags.secretStonesDone) return { save: current, progress: 4, solved: false };
    const progress = current.flags.secretStones ?? 0;
    const next = args.stone === progress + 1 ? progress + 1 : args.stone === 1 ? 1 : 0;
    if (next >= 4) {
      const collection = { ...current.collection };
      assertNotCelebrationGrant(["aelder-0123"], "a secret");
      collection["aelder-0123"] = (collection["aelder-0123"] ?? 0) + 1;
      return {
        save: storeSave({
          ...current, collection,
          flags: { ...current.flags, secretStones: 4, secretStonesDone: 1 },
        }),
        progress: 4,
        solved: true,
      };
    }
    return {
      save: storeSave({ ...current, flags: { ...current.flags, secretStones: next } }),
      progress: next,
      solved: false,
    };
  },

  // ---- Ashenmere Heights quest actions ----
  // Relight a terrace brazier (The Cold Column). Idempotent per brazier.
  async lightBrazier(args: { brazier: number }): Promise<{ save: Save; lit: number }> {
    const current = requireSave();
    const n = Math.min(3, Math.max(1, Math.trunc(args.brazier)));
    const flags = { ...current.flags, [`brazier${n}`]: 1 };
    const lit = [1, 2, 3].filter((i) => flags[`brazier${i}`]).length;
    if (current.flags[`brazier${n}`]) return { save: current, lit };
    return { save: storeSave({ ...current, flags }), lit };
  },

  // Wicket repairs the glider once the braziers are lit and Pippa +
  // Dario have been beaten (The Cold Column).
  async repairGlider(_args?: Record<string, never>): Promise<{ save: Save; repaired: boolean }> {
    const current = requireSave();
    if (current.flags.gliderRepaired) return { save: current, repaired: true };
    const braziers = [1, 2, 3].filter((n) => current.flags[`brazier${n}`]).length;
    const ready = braziers >= 3 &&
      (current.emberWins.emberPippa ?? 0) > 0 && (current.emberWins.emberDario ?? 0) > 0;
    if (!ready) return { save: current, repaired: false };
    return {
      save: storeSave({ ...current, flags: { ...current.flags, gliderRepaired: 1 } }),
      repaired: true,
    };
  },

  // Post Haste parcel delivery. Soft timer: delivering after the
  // wind shifts resets the run with a fresh 10-minute window.
  async deliverParcel(args: { recipient: "Wicket" | "Bell" | "Fenn" }): Promise<{ save: Save; delivered: number; reset: boolean }> {
    const current = requireSave();
    const deliveredCount = (flags: Record<string, number>) =>
      ["Wicket", "Bell", "Fenn"].filter((r) => flags[`parcel${r}`]).length;
    if ((current.flags.questPostHaste ?? 0) !== 1) {
      return { save: current, delivered: deliveredCount(current.flags), reset: false };
    }
    if (Date.now() > (current.flags.questPostHasteDeadline ?? 0)) {
      const flags: Record<string, number> = { ...current.flags, questPostHasteDeadline: Date.now() + 10 * 60 * 1000 };
      delete flags.parcelWicket; delete flags.parcelBell; delete flags.parcelFenn;
      return { save: storeSave({ ...current, flags }), delivered: 0, reset: true };
    }
    if (current.flags[`parcel${args.recipient}`]) {
      return { save: current, delivered: deliveredCount(current.flags), reset: false };
    }
    const flags = { ...current.flags, [`parcel${args.recipient}`]: 1 };
    return { save: storeSave({ ...current, flags }), delivered: deliveredCount(flags), reset: false };
  },

  // Quill's daily one-parcel errand (after Post Haste): 10 tokens / 24h.
  async dailyParcel(_args?: Record<string, never>): Promise<{ save: Save; claimed: boolean; nextAt: number }> {
    const current = requireSave();
    const nextAt = current.flags.dailyParcelUntil ?? 0;
    if ((current.flags.questPostHaste ?? 0) !== 2 || Date.now() < nextAt) {
      return { save: current, claimed: false, nextAt };
    }
    const until = Date.now() + REWARD_COOLDOWN_MS;
    return {
      save: storeSave({
        ...current,
        currency: current.currency + 10,
        flags: { ...current.flags, dailyParcelUntil: until },
      }),
      claimed: true,
      nextAt: until,
    };
  },

  // Fenn's one-time Harpy Feather Talisman gift.
  async claimFennGift(_args?: Record<string, never>): Promise<{ save: Save; claimed: boolean }> {
    const current = requireSave();
    if (current.flags.fennGift) return { save: current, claimed: false };
    const collection = { ...current.collection };
    assertNotCelebrationGrant(["aelder-0237"], "a gift");
    collection["aelder-0237"] = (collection["aelder-0237"] ?? 0) + 1;
    return {
      save: storeSave({ ...current, collection, flags: { ...current.flags, fennGift: 1 } }),
      claimed: true,
    };
  },

  // Old Tam sells Ember Pellets (10 tokens) after Glass Feathers.
  async buyEmberPellet(_args?: Record<string, never>): Promise<{ save: Save }> {
    const current = requireSave();
    if ((current.flags.questGlassFeathers ?? 0) !== 2) {
      throw new Error("Old Tam only sells Ember Pellets to duelists who finished Glass Feathers.");
    }
    if (current.currency < 10) {
      throw new Error(`An Cinder Pellet costs 10 Duel Tokens — you have ${current.currency}.`);
    }
    const collection = { ...current.collection };
    assertNotCelebrationGrant(["aelder-0229"], "a shop single");
    collection["aelder-0229"] = (collection["aelder-0229"] ?? 0) + 1;
    return {
      save: storeSave({ ...current, collection, currency: current.currency - 10 }),
    };
  },

  async claimGift(_args: Record<string, never>): Promise<{ save: Save; claimed: boolean }> {
    const current = requireSave();
    if (current.flags.beaGift) return { save: current, claimed: false };
    return {
      save: storeSave({
        ...current,
        flags: { ...current.flags, beaGift: 1 },
        unopenedPacks: current.unopenedPacks + 1,
      }),
      claimed: true,
    };
  },

  // Pack types: regular/stillfist/emberloft cost PACK_PRICE (60);
  // "ascended" is the Strider's Chronicle pack at CELEBRATION_PACK_PRICE (100),
  // sold in the shops and My Packs only — duel/quest/gift rewards
  // never grant one. requestId makes a retried buy/open idempotent:
  // the same id never charges or opens twice.
  async buyPack(args: { packType?: "regular" | "stillfist" | "emberloft" | "ascended"; requestId?: string } = {}): Promise<{ save: Save }> {
    const current = requireSave();
    const requestHash = args.requestId ? hashResultId(args.requestId) : 0;
    if (requestHash !== 0 && current.flags.lastBuyPackHash === requestHash) {
      return { save: current };
    }
    const ascended = args.packType === "ascended";
    const price = ascended ? CELEBRATION_PACK_PRICE : PACK_PRICE;
    if (current.currency < price) {
      throw new Error(ascended
        ? `A Strider's Chronicle pack costs ${CELEBRATION_PACK_PRICE} Duel Tokens — you have ${current.currency}. Sell spare copies beyond 4, or win duels.`
        : `A booster pack costs ${PACK_PRICE} Duel Tokens — you have ${current.currency}. Sell spare copies beyond 4, or win duels.`);
    }
    const stillfist = args.packType === "stillfist";
    const emberloft = args.packType === "emberloft";
    return {
      save: storeSave({
        ...current,
        currency: current.currency - price,
        unopenedPacks: current.unopenedPacks + (stillfist || emberloft || ascended ? 0 : 1),
        unopenedStillfistPacks: current.unopenedStillfistPacks + (stillfist ? 1 : 0),
        unopenedEmberloftPacks: current.unopenedEmberloftPacks + (emberloft ? 1 : 0),
        unopenedCelebrationPacks: current.unopenedCelebrationPacks + (ascended ? 1 : 0),
        flags: requestHash !== 0 ? { ...current.flags, lastBuyPackHash: requestHash } : current.flags,
      }),
    };
  },

  async openPack(args: { packType?: "regular" | "stillfist" | "emberloft" | "ascended"; requestId?: string } = {}): Promise<{ save: Save; cards: string[] }> {
    const current = requireSave();
    const requestHash = args.requestId ? hashResultId(args.requestId) : 0;
    // Idempotent retry: replay the same opening, grant nothing twice.
    if (requestHash !== 0 && current.lastPackOpen?.hash === requestHash) {
      return { save: current, cards: [...current.lastPackOpen.cards] };
    }
    const stillfist = args.packType === "stillfist";
    const emberloft = args.packType === "emberloft";
    const ascended = args.packType === "ascended";
    const unopened = ascended ? current.unopenedCelebrationPacks
      : emberloft ? current.unopenedEmberloftPacks
      : stillfist ? current.unopenedStillfistPacks : current.unopenedPacks;
    if (unopened < 1) {
      throw new Error(ascended
        ? `No unopened Strider's Chronicle packs — buy one for ${CELEBRATION_PACK_PRICE} Duel Tokens in a shop or My Packs.`
        : "No unopened booster packs — win a duel or buy one for 60 Duel Tokens.");
    }
    // Rolls filter artTier explicitly: regular pool is built from the
    // live card list minus artTier (new bases included), city pools
    // are stripped of artTier ids, and only the ascended roll can return
    // celebration printings. A roll that throws (ascended pool not ready)
    // leaves the save — and the unopened pack — untouched.
    const cards = ascended ? rollCelebrationPack(buildCelebrationPool(CARDS))
      : emberloft ? rollCityPackFromCards(ASHENMERE_PACK_POOL, CARDS)
      : stillfist ? rollCityPackFromCards(STILLFIST_PACK_POOL, CARDS)
      : rollRegularPackFromCards(CARDS);
    if (!ascended) assertNotCelebrationGrant(cards, "a regular or city pack");
    const collection = { ...current.collection };
    for (const cardId of cards) collection[cardId] = (collection[cardId] ?? 0) + 1;
    return {
      save: storeSave({
        ...current,
        collection,
        unopenedPacks: current.unopenedPacks - (stillfist || emberloft || ascended ? 0 : 1),
        unopenedStillfistPacks: current.unopenedStillfistPacks - (stillfist ? 1 : 0),
        unopenedEmberloftPacks: current.unopenedEmberloftPacks - (emberloft ? 1 : 0),
        unopenedCelebrationPacks: current.unopenedCelebrationPacks - (ascended ? 1 : 0),
        packsOpened: current.packsOpened + 1,
        lastPackOpen: requestHash !== 0 ? { hash: requestHash, cards: [...cards] } : current.lastPackOpen,
      }),
      cards,
    };
  },

  async sellCards(args: {
    items: { cardId: string; count: number }[];
  }): Promise<{ save: Save; coinsGained: number; cardsSold: number }> {
    const current = requireSave();
    const deckCounts: Record<string, number> = {};
    for (const id of current.deck) deckCounts[id] = (deckCounts[id] ?? 0) + 1;
    const wanted: Record<string, number> = {};
    for (const item of args.items) wanted[item.cardId] = (wanted[item.cardId] ?? 0) + item.count;
    const collection = { ...current.collection };
    let coinsGained = 0;
    let cardsSold = 0;
    for (const [cardId, count] of Object.entries(wanted)) {
      const def = CARD_BY_ID.get(cardId);
      const rarity = def?.rarity ?? CARD_RARITY[cardId];
      if (!rarity) throw new Error(`Unknown card: ${cardId}. Nothing was sold.`);
      // Strider's Chronicle printings sell by tier, not rarity.
      const unitValue = def ? sellValueFor(def) : (SELL_VALUE[rarity] ?? 0);
      const owned = collection[cardId] ?? 0;
      const keep = Math.max(4, deckCounts[cardId] ?? 0);
      const sellable = Math.max(0, owned - keep);
      if (count > sellable) {
        throw new Error(`You can only sell copies beyond ${keep} of a printing (you own ${owned}, so ${sellable} sellable). Nothing was sold.`);
      }
      collection[cardId] = owned - count;
      coinsGained += count * unitValue;
      cardsSold += count;
    }
    return {
      save: storeSave({ ...current, collection, currency: current.currency + coinsGained }),
      coinsGained,
      cardsSold,
    };
  },

  async importSave(args: { save: Save; force?: boolean }): Promise<{ save: Save }> {
    const parsed = normalizeSave(args.save);
    if (!parsed) throw new Error("That save couldn't be read — nothing was changed.");
    // An old-epoch import (stale cloud blob or an old save code) must
    // never resurrect wiped progress — not even with force. It lands
    // as a wiped story start keeping the incoming character/name,
    // with the one-time notice. The stale check below still applies
    // without force, so an old cloud blob can't clobber progress
    // already re-earned this epoch on this device either.
    const incoming = parsed.epoch < SAVE_EPOCH ? wipeOldEpochSave(parsed) : parsed;
    const existing = loadSave();
    // Never let a stale cloud blob silently revert recorded progress
    // (explicit save-code import passes force: the player chose it).
    if (existing && !args.force) {
      if (
        incoming.totalWins < existing.totalWins ||
        incoming.totalLosses < existing.totalLosses ||
        Object.values(incoming.opponentLosses).reduce((a, b) => a + b, 0) <
          Object.values(existing.opponentLosses).reduce((a, b) => a + b, 0) ||
        Object.entries(existing.forfeitLockouts).some(
          ([k, v]) => v > (incoming.forfeitLockouts[k] ?? 0)) ||
        incoming.memberWins < existing.memberWins ||
        incoming.masterWins < existing.masterWins ||
        incoming.harborMemberWins < existing.harborMemberWins ||
        incoming.harborMasterWins < existing.harborMasterWins ||
        Object.values(incoming.stillfistWins).reduce((a, b) => a + b, 0) <
          Object.values(existing.stillfistWins).reduce((a, b) => a + b, 0) ||
        Object.values(incoming.emberWins).reduce((a, b) => a + b, 0) <
          Object.values(existing.emberWins).reduce((a, b) => a + b, 0) ||
        Object.values(incoming.islandWins).reduce((a, b) => a + b, 0) <
          Object.values(existing.islandWins).reduce((a, b) => a + b, 0)
      ) {
        throw new Error(
          "That cloud save is behind this device's progress (fewer duel wins), so it wasn't restored — your wins, tokens, and packs here are untouched. Keep playing on this device and it will sync up.",
        );
      }
    }
    return { save: storeSave(incoming) };
  },

  async resetGame(_args: Record<string, never>): Promise<{ ok: boolean }> {
    storageRemove(saveStorageKey(playerKey()));
    return { ok: true };
  },

  async getCustomArt(_args: Record<string, never>): Promise<CustomArtList> {
    return toArtList();
  },

  async setCustomArt(args: {
    cardIds: string[];
    dataBase64: string;
    mimeType: "image/png" | "image/jpeg" | "image/webp" | "image/gif";
    fit: "cover" | "contain";
    zoom: number;
    panX: number;
    panY: number;
  }): Promise<CustomArtList> {
    checkCardIds(args.cardIds);
    checkTransform(args);
    if (!ART_MIME_TYPES.includes(args.mimeType)) {
      throw new Error("That image couldn't be read. Try a PNG, JPG, WebP, or GIF file.");
    }
    let bytes: Uint8Array;
    try {
      bytes = decodeBase64(args.dataBase64);
    } catch {
      throw new Error("That image couldn't be read. Try a PNG, JPG, WebP, or GIF file.");
    }
    if (bytes.length === 0 || bytes.length > ART_MAX_IMAGE_BYTES) {
      throw new Error("That image is too large after resizing. Try a smaller image.");
    }
    const key = playerKey();
    const before = await loadArtRows(key);
    const replaced = before.filter((r) => args.cardIds.includes(r.cardId));
    const keptBlobIds = new Set(before.filter((r) => !args.cardIds.includes(r.cardId)).map((r) => r.blobId));
    const freed = [...new Map(replaced.filter((r) => !keptBlobIds.has(r.blobId)).map((r) => [r.blobId, r.byteSize])).values()]
      .reduce((a, b) => a + b, 0);
    if (artTotalBytes(before) - freed + bytes.length > ART_MAX_TOTAL_BYTES) {
      throw new Error("Custom art storage is full (80 MB). Remove some card art or use smaller images, then try again — your game save is untouched.");
    }
    const blobId = crypto.randomUUID();
    const blob = new Blob([bytes as BlobPart], { type: args.mimeType });
    await idbDone((db) => {
      const tx = db.transaction(["blobs", "entries"], "readwrite");
      tx.objectStore("blobs").put({ blobId, blob, byteSize: bytes.length, contentType: args.mimeType } satisfies ArtBlobRow);
      const entries = tx.objectStore("entries");
      for (const cardId of args.cardIds) {
        entries.put({
          ownerKey: key, cardId, blobId,
          fit: args.fit, zoom: args.zoom, panX: args.panX, panY: args.panY,
          byteSize: bytes.length, contentType: args.mimeType,
        } satisfies ArtEntryRow);
      }
      return tx;
    });
    await pruneArtBlobs(key, replaced.map((r) => r.blobId));
    return toArtList(key);
  },

  async updateCustomArtTransform(args: {
    cardIds: string[];
    sourceCardId?: string;
    fit: "cover" | "contain";
    zoom: number;
    panX: number;
    panY: number;
  }): Promise<CustomArtList> {
    checkCardIds(args.cardIds);
    checkTransform(args);
    const key = playerKey();
    const before = await loadArtRows(key);
    const source = args.sourceCardId ? before.find((r) => r.cardId === args.sourceCardId) : undefined;
    if (args.sourceCardId && !source) throw new Error("That card has no custom art to apply.");
    if (source) {
      await idbDone((db) => {
        const tx = db.transaction("entries", "readwrite");
        const store = tx.objectStore("entries");
        for (const cardId of args.cardIds) {
          store.put({
            ownerKey: key, cardId, blobId: source.blobId,
            fit: args.fit, zoom: args.zoom, panX: args.panX, panY: args.panY,
            byteSize: source.byteSize, contentType: source.contentType,
          } satisfies ArtEntryRow);
        }
        return tx;
      });
      await pruneArtBlobs(key, before.filter((r) => args.cardIds.includes(r.cardId)).map((r) => r.blobId));
    } else {
      const targets = before.filter((r) => args.cardIds.includes(r.cardId));
      await idbDone((db) => {
        const tx = db.transaction("entries", "readwrite");
        const store = tx.objectStore("entries");
        for (const r of targets) {
          store.put({ ...r, fit: args.fit, zoom: args.zoom, panX: args.panX, panY: args.panY });
        }
        return tx;
      });
    }
    return toArtList(key);
  },

  async removeCustomArt(args: { cardIds: string[] }): Promise<CustomArtList> {
    checkCardIds(args.cardIds);
    const key = playerKey();
    const before = await loadArtRows(key);
    const removed = before.filter((r) => args.cardIds.includes(r.cardId));
    await idbDone((db) => {
      const tx = db.transaction("entries", "readwrite");
      const store = tx.objectStore("entries");
      for (const cardId of args.cardIds) store.delete([key, cardId]);
      return tx;
    });
    await pruneArtBlobs(key, removed.map((r) => r.blobId));
    return toArtList(key);
  },
};

export type LocalApi = typeof localApi;
