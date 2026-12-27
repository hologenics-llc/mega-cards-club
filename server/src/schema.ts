import { integer, real, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const saves = sqliteTable("saves", {
  id: integer("id").primaryKey(),
  // One save per viewer: "owner" for the space owner (the original row),
  // "peer:<museId>" for each connection the game is shared with.
  ownerKey: text("owner_key").notNull().default("owner"),
  starter: text("starter").notNull(),
  collectionJson: text("collection_json").notNull(),
  deckJson: text("deck_json").notNull(),
  memberWins: integer("member_wins").notNull().default(0),
  masterWins: integer("master_wins").notNull().default(0),
  totalWins: integer("total_wins").notNull().default(0),
  medal: integer("medal").notNull().default(0),
  packsOpened: integer("packs_opened").notNull().default(0),
  // Club Coins: earned by selling copies beyond 4 and by duel wins
  // (24h reward cooldown per opponent, timestamps in flags_json);
  // spendable only on booster packs.
  currency: integer("currency").notNull().default(0),
  // Unopened booster packs held in the Packs inventory. Win/gift/buy
  // rewards land here; opening consumes exactly one.
  unopenedPacks: integer("unopened_packs").notNull().default(0),
  // 0 = pre-Greninja save that still gets the one-time deck unlock;
  // new games start at 1 (starter choice already made).
  greninjaUnlocked: integer("greninja_unlocked").notNull().default(0),
  // 0 = save predates the Flowing Fists preview and still gets the
  // one-time Mega Lucario Z deck unlock.
  lucarioZUnlocked: integer("lucario_z_unlocked").notNull().default(0),
  presetsJson: text("presets_json").notNull().default("{}"),
  // Overworld identity + position. Empty character/name = save predates
  // character select and gets the one-time pick on next load.
  character: text("character").notNull().default(""),
  playerName: text("player_name").notNull().default(""),
  posX: integer("pos_x").notNull().default(4),
  posY: integer("pos_y").notNull().default(13),
  facing: text("facing").notNull().default("down"),
  // Town event flags as JSON {flag: number} — one-time gift claimed,
  // NPC duel cooldown timestamps, etc.
  flagsJson: text("flags_json").notNull().default("{}"),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

// Player-uploaded card art, one row per (player, card printing). The image
// bytes live in ctx.blobs under blob_key; several printings can share one
// blob when the player applies art to all printings of a card name.
export const customArt = sqliteTable("custom_art", {
  id: integer("id").primaryKey(),
  ownerKey: text("owner_key").notNull(),
  cardId: text("card_id").notNull(),
  blobKey: text("blob_key").notNull(),
  fit: text("fit", { enum: ["cover", "contain"] }).notNull().default("contain"),
  zoom: real("zoom").notNull().default(1),
  panX: real("pan_x").notNull().default(50),
  panY: real("pan_y").notNull().default(50),
  byteSize: integer("byte_size").notNull().default(0),
  contentType: text("content_type").notNull().default("image/png"),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});
