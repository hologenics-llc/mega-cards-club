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

import { CARD_RARITY, PACK_PRICE, SELL_VALUE, rollPackServer } from "./game/card-economy";
import { currentCloudSession } from "./supabase";

// Save epoch: bump when a release must reset progress. A stored or
// imported save from an older epoch is wiped back to the story start
// (character + player name kept, everything else cleared — presets
// included; custom art in IndexedDB is untouched) and flagged with
// epochWipeNotice so the UI can explain once. Epoch 2 is the
// districts/ferry rework: pre-epoch saves (no epoch field) wipe.
export const SAVE_EPOCH = 2;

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
  harborMedal: boolean;
  city: string;
  harborPosX: number;
  harborPosY: number;
  harborFacing: string;
  totalWins: number;
  medal: boolean;
  packsOpened: number;
  currency: number;
  unopenedPacks: number;
  greninjaUnlocked: boolean;
  lucarioZUnlocked: boolean;
  presets: Record<string, string[]>;
  character: string;
  playerName: string;
  posX: number;
  posY: number;
  facing: string;
  flags: Record<string, number>;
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
      if (n > 0) collection[k] = Math.min(999, n);
    }
  }
  const deck = Array.isArray(s.deck)
    ? s.deck.filter((x): x is string => typeof x === "string" && x.length > 0).slice(0, 60)
    : [];
  const presets: Record<string, string[]> = {};
  if (s.presets && typeof s.presets === "object") {
    for (const [k, v] of Object.entries(s.presets as Record<string, unknown>)) {
      if (Array.isArray(v)) presets[k] = v.filter((x): x is string => typeof x === "string").slice(0, 60);
    }
  }
  const flags: Record<string, number> = {};
  if (s.flags && typeof s.flags === "object") {
    for (const [k, v] of Object.entries(s.flags as Record<string, unknown>)) {
      if (typeof v === "number" && Number.isFinite(v)) flags[k] = v;
    }
  }
  return {
    // Missing/invalid epoch means a pre-epoch save: 0, never upgraded
    // here — loadSave/importSave decide the wipe from this value.
    epoch: Math.max(0, num(s.epoch)),
    starter: str(s.starter, "none"),
    collection,
    deck,
    memberWins: num(s.memberWins),
    masterWins: num(s.masterWins),
    harborMemberWins: num(s.harborMemberWins),
    harbor1Wins: num(s.harbor1Wins),
    harbor2Wins: num(s.harbor2Wins),
    harborMasterWins: num(s.harborMasterWins),
    harborMedal: bool(s.harborMedal),
    city: str(s.city) === "harbor" ? "harbor" : "town",
    harborPosX: num(s.harborPosX, 14),
    harborPosY: num(s.harborPosY, 12),
    harborFacing: ["up", "down", "left", "right"].includes(str(s.harborFacing)) ? str(s.harborFacing) : "down",
    totalWins: num(s.totalWins),
    medal: bool(s.medal),
    packsOpened: num(s.packsOpened),
    currency: num(s.currency),
    unopenedPacks: num(s.unopenedPacks),
    greninjaUnlocked: bool(s.greninjaUnlocked),
    lucarioZUnlocked: bool(s.lucarioZUnlocked),
    presets,
    character: str(s.character, "ace") || "ace",
    playerName: str(s.playerName, "Trainer") || "Trainer",
    posX: num(s.posX, 4),
    posY: num(s.posY, 13),
    facing: ["up", "down", "left", "right"].includes(str(s.facing)) ? str(s.facing) : "down",
    flags,
  };
}

// Old-epoch wipe: fresh story start keeping ONLY the player's
// identity (character + name). Collection, coins, medals, wins,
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
const REWARD_COINS: Record<string, number> = { milo: 5, member: 15, master: 40, harbor1: 20, harbor2: 25, harborMaster: 60 };
const REWARD_FLAG: Record<string, string> = {
  milo: "rewardMiloUntil", member: "rewardMemberUntil", master: "rewardMasterUntil",
  harbor1: "rewardHarbor1Until", harbor2: "rewardHarbor2Until", harborMaster: "rewardHarborMasterUntil",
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
    harborMedal: false,
    city: "town",
    harborPosX: 14,
    harborPosY: 12,
    harborFacing: "down",
    totalWins: 0,
    medal: false,
    packsOpened: 0,
    currency: 0,
    unopenedPacks: 0,
    greninjaUnlocked: true,
    lucarioZUnlocked: true,
    presets,
    character,
    playerName,
    posX: 4,
    posY: 13,
    facing: "down",
    flags: { ...extraFlags, [STORY_RESET_FLAG]: 1, story: 1 },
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
    const save: Save = {
      epoch: SAVE_EPOCH,
      starter: args.starter,
      collection: { ...args.collection },
      deck: [...args.deck],
      memberWins: 0, masterWins: 0, harborMemberWins: 0, harbor1Wins: 0, harbor2Wins: 0, harborMasterWins: 0, harborMedal: false, city: "town", harborPosX: 14, harborPosY: 12, harborFacing: "down", totalWins: 0, medal: false,
      packsOpened: 0, currency: 0, unopenedPacks: 0,
      greninjaUnlocked: true, lucarioZUnlocked: true,
      presets: args.starter === "greninja" ? { "Mega Greninja": [...args.deck] } : {},
      character: args.character ?? "ace",
      playerName: args.playerName ?? "Trainer",
      posX: 4, posY: 13, facing: "down",
      flags: { [STORY_RESET_FLAG]: 1, story: 6 },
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
    opponent: "member" | "master" | "milo" | "harbor1" | "harbor2" | "harborMaster";
    won: boolean;
    resultId?: string;
  }): Promise<{
    save: Save;
    reward: { packGranted: boolean; coinsGranted: number; nextRewardAt: number };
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
        },
      };
    }
    const flagKey = REWARD_FLAG[args.opponent] as string;
    const now = Date.now();
    const nextRewardAt = flags[flagKey] ?? 0;
    const paysOut = args.won && now >= nextRewardAt;
    const coinsGranted = paysOut ? (REWARD_COINS[args.opponent] ?? 0) : 0;
    // Cooldown starts only on actual payment, in the same write as
    // the coins + pack, so the three can never drift apart.
    if (paysOut) flags[flagKey] = now + REWARD_COOLDOWN_MS;
    if (resultHash !== 0) {
      flags.lastResultHash = resultHash;
      flags.lastRewardPack = paysOut ? 1 : 0;
      flags.lastRewardCoins = coinsGranted;
      flags.lastRewardUntil = flags[flagKey] ?? 0;
    }
    const save = storeSave({
      ...current,
      flags,
      memberWins: current.memberWins + (args.won && args.opponent === "member" ? 1 : 0),
      masterWins: current.masterWins + (args.won && args.opponent === "master" ? 1 : 0),
      harborMemberWins: current.harborMemberWins + (args.won && (args.opponent === "harbor1" || args.opponent === "harbor2") ? 1 : 0),
      harbor1Wins: current.harbor1Wins + (args.won && args.opponent === "harbor1" ? 1 : 0),
      harbor2Wins: current.harbor2Wins + (args.won && args.opponent === "harbor2" ? 1 : 0),
      harborMasterWins: current.harborMasterWins + (args.won && args.opponent === "harborMaster" ? 1 : 0),
      harborMedal: current.harborMedal || (args.won && args.opponent === "harborMaster"),
      totalWins: current.totalWins + (args.won ? 1 : 0),
      medal: current.medal || (args.won && args.opponent === "master"),
      currency: current.currency + coinsGranted,
      unopenedPacks: current.unopenedPacks + (paysOut ? 1 : 0),
    });
    return {
      save,
      reward: { packGranted: paysOut, coinsGranted, nextRewardAt: flags[flagKey] ?? 0 },
    };
  },

  async unlockGreninja(args: { deck: string[] }): Promise<{ save: Save }> {
    checkDeck(args.deck);
    const current = requireSave();
    if (current.greninjaUnlocked) return { save: current };
    const collection = { ...current.collection };
    for (const cardId of args.deck) collection[cardId] = (collection[cardId] ?? 0) + 1;
    return {
      save: storeSave({
        ...current, collection, greninjaUnlocked: true,
        presets: { ...current.presets, "Mega Greninja": [...args.deck] },
      }),
    };
  },

  async unlockLucarioZ(args: { deck: string[] }): Promise<{ save: Save }> {
    checkDeck(args.deck);
    const current = requireSave();
    if (current.lucarioZUnlocked) return { save: current };
    const collection = { ...current.collection };
    for (const cardId of args.deck) collection[cardId] = (collection[cardId] ?? 0) + 1;
    return {
      save: storeSave({
        ...current, collection, lucarioZUnlocked: true,
        presets: { ...current.presets, "Aura Seeker — Mega Lucario Z": [...args.deck] },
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
        playerName: args.playerName.trim().slice(0, 12) || "Trainer",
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
      } else {
        storeSave({ ...current, posX: x, posY: y, facing: args.facing });
      }
    }
    return { ok: true };
  },

  // Card Club Town and Tidehaven are districts of one city now:
  // moving between them is on foot and free both ways, no medal
  // gate. (The gated ferry below is for sailing beyond them.)
  async travelToCity(args: { city: "town" | "harbor" }): Promise<{ save: Save }> {
    const current = requireSave();
    return { save: storeSave({ ...current, city: args.city }) };
  },

  // Ferry departure beyond Tidehaven — placeholder plug-in for
  // future cities. The captain only sails for a player holding BOTH
  // club medals (Verdant + Tidal); the gate dialogue lives in the
  // Overworld, this is the authoritative check behind it.
  async ferryDeparture(_args?: Record<string, never>): Promise<{ ready: true }> {
    const current = requireSave();
    if (!current.medal || !current.harborMedal) {
      throw new Error("The ferry captain shakes her head: \"Both club medals before we sail beyond Tidehaven, friend.\"");
    }
    return { ready: true };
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

  async buyPack(_args: Record<string, never>): Promise<{ save: Save }> {
    const current = requireSave();
    if (current.currency < PACK_PRICE) {
      throw new Error(`A booster pack costs ${PACK_PRICE} Club Coins — you have ${current.currency}. Sell spare copies beyond 4, or win duels.`);
    }
    return {
      save: storeSave({
        ...current,
        currency: current.currency - PACK_PRICE,
        unopenedPacks: current.unopenedPacks + 1,
      }),
    };
  },

  async openPack(_args: Record<string, never>): Promise<{ save: Save; cards: string[] }> {
    const current = requireSave();
    if (current.unopenedPacks < 1) {
      throw new Error("No unopened booster packs — win a duel or buy one for 60 Club Coins.");
    }
    const cards = rollPackServer();
    const collection = { ...current.collection };
    for (const cardId of cards) collection[cardId] = (collection[cardId] ?? 0) + 1;
    return {
      save: storeSave({
        ...current,
        collection,
        unopenedPacks: current.unopenedPacks - 1,
        packsOpened: current.packsOpened + 1,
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
      const rarity = CARD_RARITY[cardId];
      if (!rarity) throw new Error(`Unknown card: ${cardId}. Nothing was sold.`);
      const owned = collection[cardId] ?? 0;
      const keep = Math.max(4, deckCounts[cardId] ?? 0);
      const sellable = Math.max(0, owned - keep);
      if (count > sellable) {
        throw new Error(`You can only sell copies beyond ${keep} of a printing (you own ${owned}, so ${sellable} sellable). Nothing was sold.`);
      }
      collection[cardId] = owned - count;
      coinsGained += count * (SELL_VALUE[rarity] ?? 0);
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
        incoming.memberWins < existing.memberWins ||
        incoming.masterWins < existing.masterWins ||
        incoming.harborMemberWins < existing.harborMemberWins ||
        incoming.harborMasterWins < existing.harborMasterWins
      ) {
        throw new Error(
          "That cloud save is behind this device's progress (fewer duel wins), so it wasn't restored — your wins, coins, and packs here are untouched. Keep playing on this device and it will sync up.",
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
