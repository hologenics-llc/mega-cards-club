import { defineAction, z, type ActionsModule, type Ctx } from "@hatch/space-sdk";
import { and, eq, inArray } from "drizzle-orm";
import * as schema from "./schema";
import { CARD_RARITY, PACK_PRICE, SELL_VALUE, rollPackServer } from "./card-economy";

const saveShape = z.object({
  starter: z.string(),
  collection: z.record(z.string(), z.number().int().min(0).max(999)),
  // Empty until the story starter pick; 60 once a deck is chosen.
  deck: z.array(z.string().min(1).max(80)).max(60),
  memberWins: z.number().int(),
  masterWins: z.number().int(),
  totalWins: z.number().int(),
  medal: z.boolean(),
  packsOpened: z.number().int(),
  currency: z.number().int(),
  unopenedPacks: z.number().int(),
  greninjaUnlocked: z.boolean(),
  lucarioZUnlocked: z.boolean(),
  presets: z.record(z.string(), z.array(z.string())),
  character: z.string(),
  playerName: z.string(),
  posX: z.number().int(),
  posY: z.number().int(),
  facing: z.string(),
  flags: z.record(z.string(), z.number()),
});

type SaveRow = typeof schema.saves.$inferSelect;

function toSave(row: SaveRow): z.infer<typeof saveShape> {
  return {
    starter: row.starter,
    collection: JSON.parse(row.collectionJson) as Record<string, number>,
    deck: JSON.parse(row.deckJson) as string[],
    memberWins: row.memberWins,
    masterWins: row.masterWins,
    totalWins: row.totalWins,
    medal: row.medal === 1,
    packsOpened: row.packsOpened,
    currency: row.currency,
    unopenedPacks: row.unopenedPacks,
    greninjaUnlocked: row.greninjaUnlocked === 1,
    lucarioZUnlocked: row.lucarioZUnlocked === 1,
    presets: JSON.parse(row.presetsJson) as Record<string, string[]>,
    character: row.character,
    playerName: row.playerName,
    posX: row.posX,
    posY: row.posY,
    facing: row.facing,
    flags: JSON.parse(row.flagsJson) as Record<string, number>,
  };
}

// One save per viewer, keyed by the verified viewer identity — never by
// anything the client sends. The owner keeps the original row ("owner");
// each connection the game is shared with gets their own save; share-link
// guests get an isolated save for that link, never the owner's.
function viewerKey(ctx: Ctx): string {
  const v = ctx.viewer;
  if (!v) return "guest";
  if (v.isOwner) return "owner";
  if (v.source === "peer" && v.museId) return `peer:${v.museId}`;
  if (v.source === "local" && v.onBehalfOf?.museId) return `peer:${v.onBehalfOf.museId}`;
  if (v.source === "cloudflare") return `share:${v.tokenId}`;
  return "guest";
}

function requireKey(ctx: Ctx): string {
  return viewerKey(ctx);
}

async function loadRow(ctx: Ctx, key: string) {
  const db = ctx.db<typeof schema>();
  const rows = await db.select().from(schema.saves).where(eq(schema.saves.ownerKey, key)).limit(1);
  return rows[0] ?? null;
}

// ---- Story opening (bedroom -> Mom -> Professor tutorial -> starter) ----
// Story stage lives in flags.story: 1 wake in bedroom, 2 talk to Mom,
// 3 visit the Professor, 5 choose a starter deck, 6 free roam.
// flags.storyResetV2 marks the one-time reset of pre-story saves into
// the new opening, so it can never fire twice.
const STORY_RESET_FLAG = "storyResetV2";

// ---- Economy: Club Coins + pack inventory ----
// Win rewards (1 unopened pack + coins) pay out at most once per
// opponent per full 24 hours; rematches inside the cooldown are still
// playable and still count as wins, they just don't pay again yet.
// Cooldown end timestamps live in flags (reward<Opponent>Until).
const REWARD_COINS: Record<string, number> = { milo: 5, member: 15, master: 40 };
const REWARD_FLAG: Record<string, string> = {
  milo: "rewardMiloUntil", member: "rewardMemberUntil", master: "rewardMasterUntil",
};
const REWARD_COOLDOWN_MS = 24 * 60 * 60 * 1000;

// FNV-1a hash of a client resultId, stored in flags (numbers only) so a
// retried recordResult for the same duel is recognized and not re-paid.
function hashResultId(resultId: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < resultId.length; i++) {
    h ^= resultId.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0) || 1;
}

function storyStartValues(key: string, character: string, playerName: string, presetsJson: string) {
  return {
    ownerKey: key,
    starter: "none",
    collectionJson: "{}",
    deckJson: "[]",
    memberWins: 0,
    masterWins: 0,
    totalWins: 0,
    medal: 0,
    packsOpened: 0,
    currency: 0,
    unopenedPacks: 0,
    // No auto-unlock decks during the story: the starter is picked
    // through the Professor, and Lucario Z cards come from packs /
    // previously saved presets.
    greninjaUnlocked: 1,
    lucarioZUnlocked: 1,
    presetsJson,
    character,
    playerName,
    // In front of the player's house, for when they first step outside.
    posX: 4,
    posY: 13,
    facing: "down",
    flagsJson: JSON.stringify({ [STORY_RESET_FLAG]: 1, story: 1 }),
    updatedAt: new Date(),
  };
}

// ---- Custom card art (player-uploaded, per-player) ----
// The client downscales to at most 1024px before upload; the server still
// caps each image and the player's total so art can never crowd out the
// game save. Shared printings point at one blob, counted once.
const ART_MAX_IMAGE_BYTES = 3_000_000;
const ART_MAX_TOTAL_BYTES = 80 * 1024 * 1024;
const ART_MIME_TYPES = ["image/png", "image/jpeg", "image/webp", "image/gif"] as const;

const artEntryShape = z.object({
  cardId: z.string(),
  url: z.string(),
  fit: z.enum(["cover", "contain"]),
  zoom: z.number(),
  panX: z.number(),
  panY: z.number(),
  byteSize: z.number().int(),
  contentType: z.string(),
  sharedWith: z.number().int(),
});
const artListShape = z.object({
  entries: z.array(artEntryShape),
  totalBytes: z.number().int(),
  maxTotalBytes: z.number().int(),
});
const transformShape = {
  fit: z.enum(["cover", "contain"]),
  zoom: z.number().min(1).max(3),
  panX: z.number().min(0).max(100),
  panY: z.number().min(0).max(100),
};
const cardIdsShape = z.array(z.string().min(1).max(80)).min(1).max(8);

type ArtRow = typeof schema.customArt.$inferSelect;

async function loadArtRows(ctx: Ctx, key: string): Promise<ArtRow[]> {
  const db = ctx.db<typeof schema>();
  return db.select().from(schema.customArt).where(eq(schema.customArt.ownerKey, key));
}

function artTotalBytes(rows: ArtRow[]): number {
  const seen = new Map<string, number>();
  for (const r of rows) seen.set(r.blobKey, r.byteSize);
  let total = 0;
  for (const n of seen.values()) total += n;
  return total;
}

async function toArtList(ctx: Ctx, key: string): Promise<z.infer<typeof artListShape>> {
  const rows = await loadArtRows(ctx, key);
  const shareCount = new Map<string, number>();
  for (const r of rows) shareCount.set(r.blobKey, (shareCount.get(r.blobKey) ?? 0) + 1);
  const urlByBlob = new Map<string, string>();
  const entries: z.infer<typeof artEntryShape>[] = [];
  for (const r of rows) {
    let url = urlByBlob.get(r.blobKey);
    if (!url) {
      url = await ctx.blobs.getUrl(r.blobKey);
      urlByBlob.set(r.blobKey, url);
    }
    entries.push({
      cardId: r.cardId, url, fit: r.fit, zoom: r.zoom, panX: r.panX, panY: r.panY,
      byteSize: r.byteSize, contentType: r.contentType,
      sharedWith: shareCount.get(r.blobKey) ?? 1,
    });
  }
  return { entries, totalBytes: artTotalBytes(rows), maxTotalBytes: ART_MAX_TOTAL_BYTES };
}

// Delete blobs that no remaining row (for this player) references.
async function pruneArtBlobs(ctx: Ctx, key: string, candidateKeys: string[]) {
  if (candidateKeys.length === 0) return;
  const rows = await loadArtRows(ctx, key);
  const stillUsed = new Set(rows.map((r) => r.blobKey));
  for (const k of new Set(candidateKeys)) {
    if (!stillUsed.has(k)) {
      try { await ctx.blobs.delete(k); } catch { /* already gone */ }
    }
  }
}

function decodeBase64(dataBase64: string): Uint8Array {
  const binary = atob(dataBase64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

export const Actions = {
  getSave: defineAction({
    description: "Loads the saved game progress, or null if no game has been started.",
    request: z.object({}),
    response: z.object({ save: saveShape.nullable(), guest: z.boolean() }),
    async handler(ctx) {
      const key = viewerKey(ctx);
      const row = await loadRow(ctx, key);
      return { save: row ? toSave(row) : null, guest: key === "guest" || key.startsWith("share:") };
    },
  }),

  startGame: defineAction({
    description: "Starts a new game with the chosen starter deck, replacing any previous save.",
    request: z.object({
      starter: z.string().min(1).max(40),
      collection: z.record(z.string(), z.number().int().min(0).max(999)),
      deck: z.array(z.string().min(1).max(80)).length(60),
      character: z.string().min(1).max(20).optional(),
      playerName: z.string().trim().min(1).max(12).optional(),
    }),
    response: z.object({ save: saveShape }),
    async handler(ctx, args) {
      const key = requireKey(ctx);
      const db = ctx.db<typeof schema>();
      await db.delete(schema.saves).where(eq(schema.saves.ownerKey, key));
      const [row] = await db
        .insert(schema.saves)
        .values({
          ownerKey: key,
          starter: args.starter,
          collectionJson: JSON.stringify(args.collection),
          deckJson: JSON.stringify(args.deck),
          memberWins: 0,
          masterWins: 0,
          totalWins: 0,
          medal: 0,
          packsOpened: 0,
          currency: 0,
          unopenedPacks: 0,
          // New games already made their starter choice; only saves from
          // before the Greninja deck existed get the one-time unlock.
          greninjaUnlocked: 1,
          lucarioZUnlocked: 1,
          presetsJson: JSON.stringify(
            args.starter === "greninja" ? { "Mega Greninja": args.deck } : {},
          ),
          character: args.character ?? "ace",
          playerName: args.playerName ?? "Trainer",
          // Spawn on the path in front of the player's house.
          posX: 4,
          posY: 13,
          facing: "down",
          flagsJson: JSON.stringify({ [STORY_RESET_FLAG]: 1, story: 6 }),
          updatedAt: new Date(),
        })
        .returning();
      if (!row) throw new Error("startGame: insert returned no rows");
      ctx.invalidateQueries();
      return { save: toSave(row) };
    },
  }),

  beginStory: defineAction({
    description: "Starts the story opening for a new player: wake up in the bedroom with no deck until the Professor's starter pick. Custom card art is kept.",
    request: z.object({
      character: z.string().min(1).max(20),
      playerName: z.string().trim().min(1).max(12),
    }),
    response: z.object({ save: saveShape }),
    async handler(ctx, args) {
      const key = requireKey(ctx);
      const db = ctx.db<typeof schema>();
      await db.delete(schema.saves).where(eq(schema.saves.ownerKey, key));
      const [row] = await db
        .insert(schema.saves)
        .values(storyStartValues(key, args.character, args.playerName, "{}"))
        .returning();
      if (!row) throw new Error("beginStory: insert returned no rows");
      ctx.invalidateQueries();
      return { save: toSave(row) };
    },
  }),

  resetForStory: defineAction({
    description: "One-time reset of a pre-story save into the new opening: deck/collection/wins/medal cleared until the starter pick; character, name, deck presets, and custom art kept. Idempotent.",
    request: z.object({}),
    response: z.object({ save: saveShape, reset: z.boolean() }),
    async handler(ctx) {
      const key = requireKey(ctx);
      const db = ctx.db<typeof schema>();
      const existing = await loadRow(ctx, key);
      if (!existing) throw new Error("No saved game yet.");
      const current = toSave(existing);
      if (current.flags[STORY_RESET_FLAG]) return { save: current, reset: false };
      const values = storyStartValues(
        key, existing.character, existing.playerName, existing.presetsJson,
      );
      const [row] = await db
        .update(schema.saves)
        .set(values)
        .where(eq(schema.saves.ownerKey, key))
        .returning();
      if (!row) throw new Error("resetForStory: update returned no rows");
      ctx.invalidateQueries();
      return { save: toSave(row), reset: true };
    },
  }),

  advanceStory: defineAction({
    description: "Advances the story stage (Mom talked to, tutorial done/skipped) without touching collection, deck, or other flags.",
    request: z.object({ stage: z.number().int().min(1).max(6) }),
    response: z.object({ save: saveShape }),
    async handler(ctx, args) {
      const key = requireKey(ctx);
      const db = ctx.db<typeof schema>();
      const existing = await loadRow(ctx, key);
      if (!existing) throw new Error("No saved game yet.");
      const current = toSave(existing);
      const stage = Math.max(current.flags.story ?? 1, args.stage);
      if (stage === current.flags.story) return { save: current };
      const [row] = await db
        .update(schema.saves)
        .set({
          flagsJson: JSON.stringify({ ...current.flags, story: stage }),
          updatedAt: new Date(),
        })
        .where(eq(schema.saves.ownerKey, key))
        .returning();
      if (!row) throw new Error("advanceStory: update returned no rows");
      ctx.invalidateQueries();
      return { save: toSave(row) };
    },
  }),

  chooseStarter: defineAction({
    description: "Professor's starter pick: grants the chosen starter deck and its cards (merged into any cards already owned) and opens free roam. Only before a starter is chosen.",
    request: z.object({
      starter: z.string().min(1).max(40),
      collection: z.record(z.string(), z.number().int().min(0).max(999)),
      deck: z.array(z.string().min(1).max(80)).length(60),
    }),
    response: z.object({ save: saveShape }),
    async handler(ctx, args) {
      const key = requireKey(ctx);
      const db = ctx.db<typeof schema>();
      const existing = await loadRow(ctx, key);
      if (!existing) throw new Error("No saved game yet.");
      const current = toSave(existing);
      if (current.starter !== "none") return { save: current };
      const collection = { ...current.collection };
      for (const [cardId, n] of Object.entries(args.collection)) {
        collection[cardId] = (collection[cardId] ?? 0) + n;
      }
      const [row] = await db
        .update(schema.saves)
        .set({
          starter: args.starter,
          collectionJson: JSON.stringify(collection),
          deckJson: JSON.stringify(args.deck),
          // Step out of the Lab into free roam.
          posX: 4,
          posY: 5,
          facing: "down",
          flagsJson: JSON.stringify({ ...current.flags, story: 6 }),
          updatedAt: new Date(),
        })
        .where(eq(schema.saves.ownerKey, key))
        .returning();
      if (!row) throw new Error("chooseStarter: update returned no rows");
      ctx.invalidateQueries();
      return { save: toSave(row) };
    },
  }),

  saveDeck: defineAction({
    description: "Saves the player's edited 60-card deck.",
    request: z.object({ deck: z.array(z.string().min(1).max(80)).length(60) }),
    response: z.object({ save: saveShape }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const key = requireKey(ctx);
      const existing = await loadRow(ctx, key);
      if (!existing) throw new Error("No saved game yet.");
      const [row] = await db
        .update(schema.saves)
        .set({ deckJson: JSON.stringify(args.deck), updatedAt: new Date() })
        .where(eq(schema.saves.ownerKey, key))
        .returning();
      if (!row) throw new Error("saveDeck: update returned no rows");
      ctx.invalidateQueries();
      return { save: toSave(row) };
    },
  }),

  recordResult: defineAction({
    description:
      "Records a duel result and updates wins/medal. A win pays 1 unopened booster pack (into the Packs inventory) plus Club Coins (Milo 5, Fern 15, Skyler 40), at most once per opponent per 24 hours; wins inside the cooldown still count but pay no pack or coins. Pass a stable resultId so a retried submission of the same duel never double-counts or double-pays.",
    request: z.object({
      opponent: z.enum(["member", "master", "milo"]),
      won: z.boolean(),
      resultId: z.string().min(1).max(80).optional(),
    }),
    response: z.object({
      save: saveShape,
      reward: z.object({
        packGranted: z.boolean(),
        coinsGranted: z.number().int(),
        nextRewardAt: z.number(),
      }),
    }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const key = requireKey(ctx);
      const existing = await loadRow(ctx, key);
      if (!existing) throw new Error("No saved game yet.");
      const current = toSave(existing);
      const flags = { ...current.flags };
      // Idempotency: the client persists an unconfirmed result and
      // retries it (lost response, closed app, flaky connection). A
      // resubmission of the same duel returns the stored outcome
      // instead of counting/paying twice. The outcome lives in flags
      // alongside a hash of the client's resultId.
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
      const [row] = await db
        .update(schema.saves)
        .set({
          flagsJson: JSON.stringify(flags),
          memberWins: current.memberWins + (args.won && args.opponent === "member" ? 1 : 0),
          masterWins: current.masterWins + (args.won && args.opponent === "master" ? 1 : 0),
          totalWins: current.totalWins + (args.won ? 1 : 0),
          medal: current.medal || (args.won && args.opponent === "master") ? 1 : 0,
          currency: current.currency + coinsGranted,
          unopenedPacks: current.unopenedPacks + (paysOut ? 1 : 0),
          updatedAt: new Date(),
        })
        .where(eq(schema.saves.ownerKey, key))
        .returning();
      if (!row) throw new Error("recordResult: update returned no rows");
      ctx.invalidateQueries();
      return {
        save: toSave(row),
        reward: {
          packGranted: paysOut,
          coinsGranted,
          nextRewardAt: flags[flagKey] ?? 0,
        },
      };
    },
  }),

  unlockGreninja: defineAction({
    description: "One-time unlock for existing saves: adds the Mega Greninja deck's cards to the collection and stores it as a preset, without changing the active deck.",
    request: z.object({ deck: z.array(z.string().min(1).max(80)).length(60) }),
    response: z.object({ save: saveShape }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const key = requireKey(ctx);
      const existing = await loadRow(ctx, key);
      if (!existing) throw new Error("No saved game yet.");
      if (existing.greninjaUnlocked === 1) return { save: toSave(existing) };
      const current = toSave(existing);
      const collection = { ...current.collection };
      for (const cardId of args.deck) {
        collection[cardId] = (collection[cardId] ?? 0) + 1;
      }
      const presets = { ...current.presets, "Mega Greninja": args.deck };
      const [row] = await db
        .update(schema.saves)
        .set({
          collectionJson: JSON.stringify(collection),
          greninjaUnlocked: 1,
          presetsJson: JSON.stringify(presets),
          updatedAt: new Date(),
        })
        .where(eq(schema.saves.ownerKey, key))
        .returning();
      if (!row) throw new Error("unlockGreninja: update returned no rows");
      ctx.invalidateQueries();
      return { save: toSave(row) };
    },
  }),

  unlockLucarioZ: defineAction({
    description: "One-time Flowing Fists preview unlock: adds the Mega Lucario Z deck's cards (incl. Basic Metal Energy) to the collection and stores it as a preset, without changing the active deck.",
    request: z.object({ deck: z.array(z.string().min(1).max(80)).length(60) }),
    response: z.object({ save: saveShape }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const key = requireKey(ctx);
      const existing = await loadRow(ctx, key);
      if (!existing) throw new Error("No saved game yet.");
      if (existing.lucarioZUnlocked === 1) return { save: toSave(existing) };
      const current = toSave(existing);
      const collection = { ...current.collection };
      for (const cardId of args.deck) {
        collection[cardId] = (collection[cardId] ?? 0) + 1;
      }
      const presets = { ...current.presets, "Aura Seeker — Mega Lucario Z": args.deck };
      const [row] = await db
        .update(schema.saves)
        .set({
          collectionJson: JSON.stringify(collection),
          lucarioZUnlocked: 1,
          presetsJson: JSON.stringify(presets),
          updatedAt: new Date(),
        })
        .where(eq(schema.saves.ownerKey, key))
        .returning();
      if (!row) throw new Error("unlockLucarioZ: update returned no rows");
      ctx.invalidateQueries();
      return { save: toSave(row) };
    },
  }),

  savePreset: defineAction({
    description: "Stores a named 60-card deck preset so decks can be swapped in the Deck Lab.",
    request: z.object({
      name: z.string().trim().min(1).max(40),
      deck: z.array(z.string().min(1).max(80)).length(60),
    }),
    response: z.object({ save: saveShape }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const key = requireKey(ctx);
      const existing = await loadRow(ctx, key);
      if (!existing) throw new Error("No saved game yet.");
      const current = toSave(existing);
      const presets = { ...current.presets, [args.name]: args.deck };
      const [row] = await db
        .update(schema.saves)
        .set({ presetsJson: JSON.stringify(presets), updatedAt: new Date() })
        .where(eq(schema.saves.ownerKey, key))
        .returning();
      if (!row) throw new Error("savePreset: update returned no rows");
      ctx.invalidateQueries();
      return { save: toSave(row) };
    },
  }),


  setCharacter: defineAction({
    description: "Sets the player's trainer character and display name (character select, or changing later at the Lab).",
    request: z.object({
      character: z.string().min(1).max(20),
      playerName: z.string().trim().min(1).max(12),
    }),
    response: z.object({ save: saveShape }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const key = requireKey(ctx);
      const existing = await loadRow(ctx, key);
      if (!existing) throw new Error("No saved game yet.");
      const [row] = await db
        .update(schema.saves)
        .set({ character: args.character, playerName: args.playerName, updatedAt: new Date() })
        .where(eq(schema.saves.ownerKey, key))
        .returning();
      if (!row) throw new Error("setCharacter: update returned no rows");
      ctx.invalidateQueries();
      return { save: toSave(row) };
    },
  }),

  savePosition: defineAction({
    description: "Persists the player's overworld tile position and facing so Continue resumes where they left off.",
    request: z.object({
      posX: z.number().int().min(0).max(200),
      posY: z.number().int().min(0).max(200),
      facing: z.enum(["up", "down", "left", "right"]),
    }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const key = requireKey(ctx);
      await db
        .update(schema.saves)
        .set({ posX: args.posX, posY: args.posY, facing: args.facing, updatedAt: new Date() })
        .where(eq(schema.saves.ownerKey, key));
      return { ok: true };
    },
  }),

  claimGift: defineAction({
    description: "One-time town gift: adds 1 unopened booster pack to the Packs inventory exactly once per player.",
    request: z.object({}),
    response: z.object({ save: saveShape, claimed: z.boolean() }),
    async handler(ctx) {
      const db = ctx.db<typeof schema>();
      const key = requireKey(ctx);
      const existing = await loadRow(ctx, key);
      if (!existing) throw new Error("No saved game yet.");
      const current = toSave(existing);
      if (current.flags.beaGift) return { save: current, claimed: false };
      const [row] = await db
        .update(schema.saves)
        .set({
          flagsJson: JSON.stringify({ ...current.flags, beaGift: 1 }),
          unopenedPacks: current.unopenedPacks + 1,
          updatedAt: new Date(),
        })
        .where(eq(schema.saves.ownerKey, key))
        .returning();
      if (!row) throw new Error("claimGift: update returned no rows");
      ctx.invalidateQueries();
      return { save: toSave(row), claimed: true };
    },
  }),

  buyPack: defineAction({
    description: "Buys 1 unopened booster pack for 60 Club Coins (the only thing coins can buy), added to the Packs inventory.",
    request: z.object({}),
    response: z.object({ save: saveShape }),
    async handler(ctx) {
      const db = ctx.db<typeof schema>();
      const key = requireKey(ctx);
      const existing = await loadRow(ctx, key);
      if (!existing) throw new Error("No saved game yet.");
      const current = toSave(existing);
      if (current.currency < PACK_PRICE) {
        throw new Error(`A booster pack costs ${PACK_PRICE} Club Coins — you have ${current.currency}. Sell spare copies beyond 4, or win duels.`);
      }
      const [row] = await db
        .update(schema.saves)
        .set({
          currency: current.currency - PACK_PRICE,
          unopenedPacks: current.unopenedPacks + 1,
          updatedAt: new Date(),
        })
        .where(eq(schema.saves.ownerKey, key))
        .returning();
      if (!row) throw new Error("buyPack: update returned no rows");
      ctx.invalidateQueries();
      return { save: toSave(row) };
    },
  }),

  openPack: defineAction({
    description: "Opens 1 unopened booster pack from the Packs inventory: the server rolls the 10 cards and adds them to the collection, consuming the pack exactly once.",
    request: z.object({}),
    response: z.object({ save: saveShape, cards: z.array(z.string()) }),
    async handler(ctx) {
      const db = ctx.db<typeof schema>();
      const key = requireKey(ctx);
      const existing = await loadRow(ctx, key);
      if (!existing) throw new Error("No saved game yet.");
      const current = toSave(existing);
      if (current.unopenedPacks < 1) throw new Error("No unopened booster packs — win a duel or buy one for 60 Club Coins.");
      const cards = rollPackServer();
      const collection = { ...current.collection };
      for (const cardId of cards) collection[cardId] = (collection[cardId] ?? 0) + 1;
      const [row] = await db
        .update(schema.saves)
        .set({
          collectionJson: JSON.stringify(collection),
          unopenedPacks: current.unopenedPacks - 1,
          packsOpened: current.packsOpened + 1,
          updatedAt: new Date(),
        })
        .where(eq(schema.saves.ownerKey, key))
        .returning();
      if (!row) throw new Error("openPack: update returned no rows");
      ctx.invalidateQueries();
      return { save: toSave(row), cards };
    },
  }),

  sellCards: defineAction({
    description: "Sells spare card copies for Club Coins (Common 1, Uncommon 2, Rare 6, Ultra Rare 30, gold Mega Hyper Rare 150). Only copies beyond 4 owned of a printing can be sold — and never copies the active deck uses — validated server-side per printing.",
    request: z.object({
      items: z.array(z.object({
        cardId: z.string().min(1).max(80),
        count: z.number().int().min(1).max(999),
      })).min(1).max(200),
    }),
    response: z.object({
      save: saveShape,
      coinsGained: z.number().int(),
      cardsSold: z.number().int(),
    }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const key = requireKey(ctx);
      const existing = await loadRow(ctx, key);
      if (!existing) throw new Error("No saved game yet.");
      const current = toSave(existing);
      const deckCounts: Record<string, number> = {};
      for (const id of current.deck) deckCounts[id] = (deckCounts[id] ?? 0) + 1;
      // Aggregate duplicate lines, then validate every printing before
      // touching anything: unknown card, or selling into the kept
      // copies, rejects the whole sale.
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
      const [row] = await db
        .update(schema.saves)
        .set({
          collectionJson: JSON.stringify(collection),
          currency: current.currency + coinsGained,
          updatedAt: new Date(),
        })
        .where(eq(schema.saves.ownerKey, key))
        .returning();
      if (!row) throw new Error("sellCards: update returned no rows");
      ctx.invalidateQueries();
      return { save: toSave(row), coinsGained, cardsSold };
    },
  }),

  importSave: defineAction({
    description: "Replaces this player's save with a cloud save blob they explicitly chose to restore (Supabase sync conflict / new device). Custom card art is kept.",
    request: z.object({ save: saveShape }),
    response: z.object({ save: saveShape }),
    async handler(ctx, args) {
      const key = requireKey(ctx);
      const db = ctx.db<typeof schema>();
      const s = args.save;
      const values = {
        ownerKey: key,
        starter: s.starter,
        collectionJson: JSON.stringify(s.collection),
        deckJson: JSON.stringify(s.deck),
        memberWins: s.memberWins,
        masterWins: s.masterWins,
        totalWins: s.totalWins,
        medal: s.medal ? 1 : 0,
        packsOpened: s.packsOpened,
        currency: s.currency,
        unopenedPacks: s.unopenedPacks,
        greninjaUnlocked: s.greninjaUnlocked ? 1 : 0,
        lucarioZUnlocked: s.lucarioZUnlocked ? 1 : 0,
        presetsJson: JSON.stringify(s.presets),
        character: s.character,
        playerName: s.playerName,
        posX: s.posX,
        posY: s.posY,
        facing: s.facing,
        flagsJson: JSON.stringify(s.flags),
        updatedAt: new Date(),
      };
      const existing = await loadRow(ctx, key);
      // Never let a stale cloud blob silently revert recorded
      // progress: if this device's save is ahead on duel wins, the
      // restore is refused and the local save stays canonical. (A
      // fresh/reset local save has no wins to lose, so restoring a
      // further-along cloud save still works.)
      if (existing) {
        const cur = toSave(existing);
        if (
          s.totalWins < cur.totalWins ||
          s.memberWins < cur.memberWins ||
          s.masterWins < cur.masterWins
        ) {
          throw new Error(
            "That cloud save is behind this device's progress (fewer duel wins), so it wasn't restored — your wins, coins, and packs here are untouched. Keep playing on this device and it will sync up.",
          );
        }
      }
      const [row] = existing
        ? await db.update(schema.saves).set(values).where(eq(schema.saves.ownerKey, key)).returning()
        : await db.insert(schema.saves).values(values).returning();
      if (!row) throw new Error("importSave: write returned no rows");
      ctx.invalidateQueries();
      return { save: toSave(row) };
    },
  }),

  resetGame: defineAction({
    description: "Deletes the saved game so a new one can be started.",
    request: z.object({}),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx) {
      const key = requireKey(ctx);
      const db = ctx.db<typeof schema>();
      await db.delete(schema.saves).where(eq(schema.saves.ownerKey, key));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),
  getCustomArt: defineAction({
    description: "Lists this player's uploaded custom card art with display URLs and storage usage.",
    request: z.object({}),
    response: artListShape,
    async handler(ctx) {
      return toArtList(ctx, viewerKey(ctx));
    },
  }),

  setCustomArt: defineAction({
    description: "Uploads one image as custom art for one or more card printings (scope: this printing, or all printings of a name).",
    request: z.object({
      cardIds: cardIdsShape,
      dataBase64: z.string().min(1).max(4_200_000),
      mimeType: z.enum(ART_MIME_TYPES),
      ...transformShape,
    }),
    response: artListShape,
    async handler(ctx, args) {
      const key = requireKey(ctx);
      const db = ctx.db<typeof schema>();
      let bytes: Uint8Array;
      try {
        bytes = decodeBase64(args.dataBase64);
      } catch {
        throw new Error("That image couldn't be read. Try a PNG, JPG, WebP, or GIF file.");
      }
      if (bytes.length === 0 || bytes.length > ART_MAX_IMAGE_BYTES) {
        throw new Error("That image is too large after resizing. Try a smaller image.");
      }
      const before = await loadArtRows(ctx, key);
      const replaced = before.filter((r) => args.cardIds.includes(r.cardId));
      // Blobs still referenced by kept rows don't free space.
      const keptBlobKeys = new Set(before.filter((r) => !args.cardIds.includes(r.cardId)).map((r) => r.blobKey));
      const freed = [...new Map(replaced.filter((r) => !keptBlobKeys.has(r.blobKey)).map((r) => [r.blobKey, r.byteSize])).values()]
        .reduce((a, b) => a + b, 0);
      if (artTotalBytes(before) - freed + bytes.length > ART_MAX_TOTAL_BYTES) {
        throw new Error("Custom art storage is full (80 MB). Remove some card art or use smaller images, then try again — your game save is untouched.");
      }
      const blobKey = `custom-art/${crypto.randomUUID()}`;
      await ctx.blobs.put(blobKey, bytes, { contentType: args.mimeType });
      const now = new Date();
      for (const cardId of args.cardIds) {
        const existing = before.find((r) => r.cardId === cardId);
        if (existing) {
          await db.update(schema.customArt).set({
            blobKey, fit: args.fit, zoom: args.zoom, panX: args.panX, panY: args.panY,
            byteSize: bytes.length, contentType: args.mimeType, updatedAt: now,
          }).where(eq(schema.customArt.id, existing.id));
        } else {
          await db.insert(schema.customArt).values({
            ownerKey: key, cardId, blobKey, fit: args.fit, zoom: args.zoom,
            panX: args.panX, panY: args.panY, byteSize: bytes.length,
            contentType: args.mimeType, updatedAt: now,
          });
        }
      }
      await pruneArtBlobs(ctx, key, replaced.map((r) => r.blobKey));
      ctx.invalidateQueries();
      return toArtList(ctx, key);
    },
  }),

  updateCustomArtTransform: defineAction({
    description: "Adjusts fit, zoom, and position of existing custom art without re-uploading; with sourceCardId it also copies that art to printings that don't have it yet (apply-to-all-printings).",
    request: z.object({
      cardIds: cardIdsShape,
      sourceCardId: z.string().min(1).max(80).optional(),
      ...transformShape,
    }),
    response: artListShape,
    async handler(ctx, args) {
      const key = requireKey(ctx);
      const db = ctx.db<typeof schema>();
      const before = await loadArtRows(ctx, key);
      const source = args.sourceCardId ? before.find((r) => r.cardId === args.sourceCardId) : undefined;
      if (args.sourceCardId && !source) throw new Error("That card has no custom art to apply.");
      const now = new Date();
      if (source) {
        for (const cardId of args.cardIds) {
          const existing = before.find((r) => r.cardId === cardId);
          if (existing) {
            await db.update(schema.customArt).set({
              blobKey: source.blobKey, fit: args.fit, zoom: args.zoom, panX: args.panX, panY: args.panY,
              byteSize: source.byteSize, contentType: source.contentType, updatedAt: now,
            }).where(eq(schema.customArt.id, existing.id));
          } else {
            await db.insert(schema.customArt).values({
              ownerKey: key, cardId, blobKey: source.blobKey, fit: args.fit, zoom: args.zoom,
              panX: args.panX, panY: args.panY, byteSize: source.byteSize,
              contentType: source.contentType, updatedAt: now,
            });
          }
        }
        await pruneArtBlobs(ctx, key, before.filter((r) => args.cardIds.includes(r.cardId)).map((r) => r.blobKey));
      } else {
        await db.update(schema.customArt).set({
          fit: args.fit, zoom: args.zoom, panX: args.panX, panY: args.panY, updatedAt: now,
        }).where(and(eq(schema.customArt.ownerKey, key), inArray(schema.customArt.cardId, args.cardIds)));
      }
      ctx.invalidateQueries();
      return toArtList(ctx, key);
    },
  }),

  removeCustomArt: defineAction({
    description: "Removes custom art from the given card printings, reverting them to the built-in fallback art.",
    request: z.object({ cardIds: cardIdsShape }),
    response: artListShape,
    async handler(ctx, args) {
      const key = requireKey(ctx);
      const db = ctx.db<typeof schema>();
      const before = await loadArtRows(ctx, key);
      const removed = before.filter((r) => args.cardIds.includes(r.cardId));
      await db.delete(schema.customArt).where(
        and(eq(schema.customArt.ownerKey, key), inArray(schema.customArt.cardId, args.cardIds)),
      );
      await pruneArtBlobs(ctx, key, removed.map((r) => r.blobKey));
      ctx.invalidateQueries();
      return toArtList(ctx, key);
    },
  }),

} satisfies ActionsModule;
