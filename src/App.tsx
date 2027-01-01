import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, type ApiResponse } from "./api";
import {
  CARDS, PRESET_DECK_1, HARBOR_MASTER_DECK, HARBOR_MEMBER1_DECK, HARBOR_MEMBER2_DECK,
  PRESET_DECK_2, PRESET_2_NAME, MASTER_DECK, MEMBER_DECK, STARTERS,
  STILLFIST_AYA_DECK, STILLFIST_BRAM_DECK, STILLFIST_KAITO_DECK, STILLFIST_PELL_DECK,
  STILLFIST_SERENE_DECK, STILLFIST_WREN_DECK,
  EMBER_AURELIA_DECK, EMBER_DARIO_DECK, EMBER_JUNO_DECK, EMBER_PIPPA_DECK, EMBER_ROOST_DECK,
  ISLAND_HOLLIS_DECK, ISLAND_KADE_DECK, ISLAND_OPAL_DECK, ISLAND_SABLE_DECK, ISLAND_SASHA_DECK, ISLAND_TESS_DECK,
  TUTORIAL_PLAYER_DECK, TUTORIAL_PROFESSOR_DECK, cardDef,
  encodeDeckCode, hasRuleBox, parseDeckCode, validateDeckCounts,
  type Ability, type CardDef, type Family,
} from "./game/cards";
import {
  abilitiesOf, abilityUsable, aiStep, attacksOf, benchDamageProtection, attachReagent, attackUsable, canEvolveNow, confirmSetup,
  createGame, defOf, doAttack, endTurn, estimateAttackDamage, evolve, maxHp,
  nameOf, playBasic, playAlly, promote, rareCandyBlockReason, rareCandyTargets, remainingHp,
  retreat, retreatCostOf, SEARCH_FAIL, groundsUsable, allyNeedsChoice, usableAbilities, useAbility, useGrounds,
  type Choice, type Game, type InPlay, type Inst,
} from "./game/engine";
import { CardFace, DialogueBox, ReagentPip, CreatureArt } from "./components";
import {
  CELEBRATION_PACK_PRICE, ART_TIER_LABEL, ART_TIERS, artTierOf, sellValueFor, type ArtTier,
} from "./game/card-economy";
import { CustomArtProvider, useCustomArt, CUSTOM_ART_QUERY_KEY } from "./custom-art";
import {
  backupCustomArtToCloud, currentCloudSession, ensureCloudSession, fetchCloudArtRows, fetchCloudSave,
  getCloudAuthNotice, useCloudAuthNotice,
  linkEmailToCloudAccount, loadArtManifest, readSyncMeta, requestEmailSignIn, saveHash,
  setCloudStatus, signOutCloud, signedUserArtUrl, updateCloudProfile, upsertCloudSave,
  useCloudStatus, writeSyncMeta,
  type CloudSaveRow,
} from "./supabase";
import { ArtStudioScreen } from "./ArtStudio";
import { BoosterPackArt, CHARACTERS, NpcSprite, PixelIcon, PixelTree, DuelistSprite, characterById, type Facing, type NpcKind } from "./sprites";
import { Overworld, DOOR_FRONT, doorFront, type BuildingDest, type CityId, type IslandOpponentId, type MenuDest, type QuestChoice, type QuestId, type TownView } from "./Overworld";
import { Interior, objectiveFor, type HomeRoom, type HomeSpawn } from "./Interior";
import { getQualityPref, loadPerfStats, setQualityPref, type QualityPref } from "./perf";

type Save = NonNullable<ApiResponse<typeof api, "getSave">["save"]>;
type Screen = "title" | "character" | "starter" | "home" | "lab" | "hub" | "club" | "harborClub" | "stillfistClub" | "mindMuscle" | "scrollHall" | "emberloftClub" | "kilnShop" | "roostHall" | "quests" | "lighthouse" | "cottage" | "house" | "shop" | "packs" | "center" | "battle" | "booster" | "collection" | "deck" | "help" | "art";
type OpponentKey = "member" | "master" | "milo" | IslandOpponentId | "professor" | "harbor1" | "harbor2" | "harborMaster" | "stillfistWren" | "stillfistPell" | "stillfistBram" | "stillfistAya" | "stillfistSerene" | "stillfistKaito" | "emberPippa" | "emberDario" | "emberJuno" | "emberAurelia" | "emberRoost";
type DuelOpponentKey = Exclude<OpponentKey, "professor">;
type PackType = "regular" | "stillfist" | "emberloft" | "ascended";

interface PendingPack {
  cards: string[];
  source: string;
  // Collection counts before this pack was granted, so the reveal can
  // show NEW! badges and owned-count changes.
  ownedBefore: Record<string, number>;
}

// ---- Economy: Duel Tokens + pack inventory ----
// Sell values by rarity; a booster pack costs 60 tokens and tokens buy
// nothing else. Only copies beyond 4 owned of a printing can be sold
// (and never copies the active deck uses — Basic Reagent decks run
// more than 4). The server re-validates every sale/buy/open.
const PACK_PRICE = 60;
const packPrice = (t: PackType) => (t === "ascended" ? CELEBRATION_PACK_PRICE : PACK_PRICE);
const packDisplayName = (t: PackType) =>
  t === "ascended" ? "Strider's Chronicle Pack" : t === "stillfist" ? "Warhaven Pack"
  : t === "emberloft" ? "Ashenmere Pack" : "Booster pack";
const totalUnopened = (save: Save): number =>
  save.unopenedPacks + save.unopenedStillfistPacks +
  save.unopenedEmberloftPacks + save.unopenedCelebrationPacks;
// Tier label for a printing, or "" for regular-pool cards. artTier is
// read tolerantly so this compiles before/after the cards land.
const tierLabelOf = (d: CardDef) => {
  const t = artTierOf(d);
  return t ? ART_TIER_LABEL[t] : "";
};
const rarityLabelOf = (d: CardDef) => tierLabelOf(d) || d.rarity;
const MEGA_SELL_LINE = "Strider's Chronicle spares sell by tier: Forest Strider Rare 6 · Illustration Rare 15 · Classic 20 · Special Illustration Rare 40 · Futuristic Rare 80 · RGB 300.";
const MEGA_ODDS_LINE = "Slot 1 is always a Forest Strider Rare. Slots 2–6: 70% Illustration Rare / 30% Classic. Slots 7–9: 50% Illustration Rare / 35% Classic / 15% Special Illustration Rare. Slot 10, the chase: 50% Special Illustration Rare / 30% Classic / 12% Futuristic Rare / 7.5% Illustration Rare / 0.5% RGB (about 1 in 200 packs). Within a tier every printing is equally likely.";
// Gold chase odds: the chase slot is an Ultra Rare, except for this
// extremely rare gold/rainbow Gilded Chase printing.
const GOLD_ODDS = "0.001%";
const GOLD_ODDS_LONG = "0.001% — extremely rare, about 1 in 100,000 packs";
// Save epoch: saves from before the island rebuild (epoch < 2, or no
// epoch at all) are wiped to a fresh start keeping character/name/
// custom art. Old-epoch progress must never be restored/resurrected.
const CURRENT_EPOCH = 2;
const EPOCH_WIPE_NOTICE =
  "The island has been rebuilt — fresh start! Your character, name, and custom card art were kept, " +
  "but your collection, deck, tokens, and medals start over. Earn the Grove Medal in Kingsport, " +
  "walk to the Oreholm Harbour for the Tide Medal, and Captain June's ferry will begin your journey.";
function epochOf(state: unknown): number {
  const epoch = (state as { epoch?: unknown } | null | undefined)?.epoch;
  return typeof epoch === "number" && Number.isFinite(epoch) ? epoch : 0;
}
const REWARD_COINS: Record<DuelOpponentKey, number> = {
  milo: 5,
  islandSasha: 10, islandTess: 12, islandHollis: 10,
  islandSable: 15, islandOpal: 12, islandKade: 15, member: 15, master: 40, harbor1: 20, harbor2: 25, harborMaster: 60,
  stillfistWren: 25, stillfistPell: 30, stillfistBram: 25, stillfistAya: 30,
  stillfistSerene: 70, stillfistKaito: 70,
  emberPippa: 35, emberDario: 40, emberJuno: 45, emberAurelia: 90, emberRoost: 0,
};
const REWARD_FLAG: Record<DuelOpponentKey, string> = {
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
const isStillfistOpponent = (o: string) => o.startsWith("stillfist");
const isEmberOpponent = (o: string) => o.startsWith("ember") && o !== "emberRoost";
const packLabel = (o: string) => isStillfistOpponent(o) ? "Warhaven Pack" : isEmberOpponent(o) ? "Ashenmere Pack" : "booster pack";
// All printed Ability names on a card (multi-Ability printings carry
// extras in `abilities`).
const abilityNamesOf = (d: CardDef): string[] =>
  [...(d.ability ? [d.ability] : []), ...(d.abilities ?? [])].map((a) => a.name);

function sellableCount(save: Save, cardId: string): number {
  const owned = save.collection[cardId] ?? 0;
  const inDeck = save.deck.filter((id) => id === cardId).length;
  return Math.max(0, owned - Math.max(4, inDeck));
}
function rewardReadyAt(save: Save, opp: DuelOpponentKey): number {
  return save.flags[REWARD_FLAG[opp]] ?? 0;
}
// W-L record vs one opponent. Wins live in the legacy per-club
// counters/maps; losses in opponentLosses (counted from the
// losses-counter feature onward, so old saves start at 0 losses).
function winsVs(save: Save, opp: DuelOpponentKey): number {
  switch (opp) {
    case "member": return save.memberWins;
    case "master": return save.masterWins;
    case "milo": return save.miloWins;
    case "harbor1": return save.harbor1Wins;
    case "harbor2": return save.harbor2Wins;
    case "harborMaster": return save.harborMasterWins;
    default:
      return save.islandWins[opp] ?? save.stillfistWins[opp] ?? save.emberWins[opp] ?? 0;
  }
}
const lossesVs = (save: Save, opp: DuelOpponentKey): number => save.opponentLosses[opp] ?? 0;
// Club duelists/masters lock for 1 hour after a forfeit; roaming
// island battlers, Milo, and Ash Roost never lock (loss only).
const CLUB_OPPONENTS: ReadonlySet<string> = new Set([
  "member", "master", "harbor1", "harbor2", "harborMaster",
  "stillfistWren", "stillfistPell", "stillfistBram", "stillfistAya",
  "stillfistSerene", "stillfistKaito",
  "emberPippa", "emberDario", "emberJuno", "emberAurelia",
]);
const lockoutUntil = (save: Save, opp: DuelOpponentKey): number =>
  save.forfeitLockouts[opp] ?? 0;
const isLockedOut = (save: Save, opp: DuelOpponentKey): boolean =>
  Date.now() < lockoutUntil(save, opp);
const recordVs = (save: Save, opp: DuelOpponentKey): string =>
  `${winsVs(save, opp)}W–${lossesVs(save, opp)}L`;
function formatWait(until: number): string {
  const ms = until - Date.now();
  if (ms <= 0) return "now";
  const mins = Math.ceil(ms / 60000);
  if (mins < 60) return `in ${mins} min`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  const when = new Date(until).toLocaleString([], { weekday: "short", hour: "numeric", minute: "2-digit" });
  return `in ${h}h${m ? ` ${m}m` : ""} (${when})`;
}

// A finished duel's result is persisted locally BEFORE it is sent, and
// only cleared when the server confirms. If the request fails, the app
// is closed, or the response is lost, the same resultId is resubmitted
// on the next visit — the server recognizes it and never double-pays.
// (A Fern win once vanished this way: the dialogue promised the pack,
// the recording never landed, and nothing retried it.)
interface PendingResult {
  opponent: DuelOpponentKey;
  won: boolean;
  resultId: string;
  // Save fingerprint so a stale pending result can never credit a
  // different/new save.
  playerName: string;
  starter: string;
  noRetreat?: boolean;
  forfeited?: boolean;
}
const PENDING_RESULT_KEY = "mcc-pending-result";
function readPendingResult(): PendingResult | null {
  try {
    const raw = localStorage.getItem(PENDING_RESULT_KEY);
    if (!raw) return null;
    const p = JSON.parse(raw) as PendingResult;
    return p && typeof p.resultId === "string" ? p : null;
  } catch { return null; }
}
function writePendingResult(p: PendingResult | null) {
  try {
    if (p) localStorage.setItem(PENDING_RESULT_KEY, JSON.stringify(p));
    else localStorage.removeItem(PENDING_RESULT_KEY);
  } catch { /* storage unavailable: in-session retry still applies */ }
}

// Active-duel marker: written the moment a duel starts (opening hand
// seen — mulligans included), cleared when its result/forfeit is
// recorded. If the app reloads/closes mid-duel, the marker survives
// and boot records it as a forfeit, so hand-fishing by abandoning
// still costs the loss (and the club lockout). No marker exists
// before the hand is seen, so backing out at deck/club select is free.
interface ActiveDuel {
  opponent: DuelOpponentKey;
  resultId: string;
  playerName: string;
  starter: string;
}
const ACTIVE_DUEL_KEY = "mcc-active-duel";
function readActiveDuel(): ActiveDuel | null {
  try {
    const raw = localStorage.getItem(ACTIVE_DUEL_KEY);
    if (!raw) return null;
    const p = JSON.parse(raw) as ActiveDuel;
    return p && typeof p.resultId === "string" && typeof p.opponent === "string" ? p : null;
  } catch { return null; }
}
function writeActiveDuel(p: ActiveDuel | null) {
  try {
    if (p) localStorage.setItem(ACTIVE_DUEL_KEY, JSON.stringify(p));
    else localStorage.removeItem(ACTIVE_DUEL_KEY);
  } catch { /* storage unavailable: in-session forfeit still applies */ }
}

const OPPONENTS: Record<OpponentKey, {
  name: string; title: string; deck: string[]; skill: number; npc: NpcKind;
  pre: string; win: string; lose: string; spriteType: Family;
}> = {
  member: {
    name: "Fern", title: "Club Member", deck: MEMBER_DECK, skill: 1, npc: "fern", spriteType: "Wild",
    pre: "Welcome to the Kingsport Grove Club! Elder Reaper's Sapflow, Grove Warden's Dance of the Grove, Grove Sprite's Petal Ward — my garden runs on Abilities. Think you can keep up?",
    win: "Wow, you really know the current format. Your booster pack and Duel Tokens are in your Packs — and the Club Master is waiting upstairs!",
    lose: "Heh, the garden wins this round. Tweak your deck and try again!",
  },
  master: {
    name: "Master Skyler", title: "Club Master", deck: MASTER_DECK, skill: 2, npc: "skyler", spriteType: "Mundane",
    pre: "So you beat Fern. I guard the Grove Medal with Skeletal Dragon's Ruler's Roar, Harpy Queen's Quick Search, and Scarlet Sky Wyrm Alpha's Skyliner. Show me a real duel!",
    win: "Incredible… the Grove Medal is yours. Your pack and tokens are waiting in your Packs — you earned every card in it.",
    lose: "The sky is unforgiving. Come back when your deck is ready.",
  },
  milo: {
    name: "Milo", title: "Town Duelist", deck: MEMBER_DECK, skill: 1, npc: "milo", spriteType: "Wild",
    pre: "Town rules: winner takes a booster pack and Duel Tokens! My Wild deck, your best 60. Let's go!",
    win: "Oof, you got me. Pack and tokens are in your Packs. Rematch any time — the reward pays again after 24 hours, yeah?",
    lose: "Ha! Town champ stays champ. Tweak that deck and come back any time.",
  },
  islandSasha: {
    name: "Sasha", title: "Roaming Battler · Ember", deck: ISLAND_SASHA_DECK, skill: 1, npc: "sasha", spriteType: "Ember",
    pre: "Pond-side Ember deck, no Ascended, no mercy for Wild. Drake, Foxfire Kit, Lava Lizard — beat me and the pack + 10 tokens are yours.",
    win: "Burned fair and square. Pack and tokens are in your Packs — now go show Fern what Ember does to Wild.",
    lose: "Too hot to handle. Bring Tide, or bring a plan for the Bench — Grove Sprite hates being dragged Active.",
  },
  islandTess: {
    name: "Tess", title: "Roaming Battler · Storm", deck: ISLAND_TESS_DECK, skill: 1, npc: "tess", spriteType: "Storm",
    pre: "Storm lane, best lane. Forest Strider pokes the Bench, Frenzied Strider drops the thunder. Pack + 12 tokens if you can ground me.",
    win: "Short-circuited. Pack and tokens in your Packs — the Oreholm Tide Club fears this exact type, you know.",
    lose: "Zapped. War hits Storm for double, if you're shopping for answers.",
  },
  islandHollis: {
    name: "Hollis", title: "Roaming Battler · Mundane", deck: ISLAND_HOLLIS_DECK, skill: 1, npc: "hollis", spriteType: "Mundane",
    pre: "Birds, a Slumbering Hill Bear, and Reagent of every color. Mundane runs on anything — pack + 10 tokens says the flock outlasts you.",
    win: "The flock scatters. Pack and tokens are yours — retreat math, learned the fun way.",
    lose: "Outlasted. Recall Rune cards and cheap retreats beat a wall that never stays put.",
  },
  islandSable: {
    name: "Sable", title: "Roaming Battler · Grave", deck: ISLAND_SABLE_DECK, skill: 1, npc: "sable", spriteType: "Grave",
    pre: "Grave on the beachfront. Shade, Reef Shark Pup, and one Hell Hound with expensive tastes. Pack + 15 tokens — best street pay on the island.",
    win: "Even the dark pays its debts. Pack and tokens in your Packs.",
    lose: "The beach keeps its secrets. Wild hits my whole deck for double — try that next time.",
  },
  islandOpal: {
    name: "Opal", title: "Roaming Battler · Arcane", deck: ISLAND_OPAL_DECK, skill: 1, npc: "opal", spriteType: "Arcane",
    pre: "Arcane by the lighthouse lane. Pixie Handmaiden draws, Strider-Shrouded Imp refuses Alpha, Soul Barge explodes politely. Pack + 12 tokens.",
    win: "Out-thought. Pack and tokens are in your Packs — Grave is my type's fear, for the record.",
    lose: "The mind wanders, the duel slips. Attack Strider-Shrouded Imp with a regular creature, not an Alpha.",
  },
  islandKade: {
    name: "Kade", title: "Roaming Battler · War", deck: ISLAND_KADE_DECK, skill: 1, npc: "kade", spriteType: "War",
    pre: "Beachfront dojo, War deck, Pit Grapple-Master drags your Bench forward. Pack + 15 tokens — earn them standing up.",
    win: "Clean stance, clean win. Pack and tokens are yours.",
    lose: "Footing first. Arcane hits War for double — Opal down the lane will happily demonstrate.",
  },
  harbor1: {
    name: "Marina", title: "Club Member", deck: HARBOR_MEMBER1_DECK, skill: 1, npc: "marina", spriteType: "Tide",
    pre: "Welcome to the Oreholm Tide Club! My White Witch of the Oreholm Strait counts every card in your hand — Resentful Refrain does 50 for each one. Hoard cards and freeze. Show me your sea legs!",
    win: "The tide turns for you today. Pack and tokens are in your Packs — Reef is waiting!",
    lose: "Washed out! Dry off, tweak that deck, and come back.",
  },
  harbor2: {
    name: "Reef", title: "Club Member", deck: HARBOR_MEMBER2_DECK, skill: 2, npc: "reef", spriteType: "Grave",
    pre: "Marina sent you? Good. I guard the deep end with Deep Shark. Chip it and Hungry Jaws bites back for 270 — knock it out clean or leave it alone.",
    win: "Deep water suits you. Pack and tokens in your Packs — Coralie awaits!",
    lose: "The reef claims another. Watch the rocks and try again.",
  },
  harborMaster: {
    name: "Master Coralie", title: "Club Master", deck: HARBOR_MASTER_DECK, skill: 2, npc: "coralie", spriteType: "Tide",
    pre: "So the Grove Medalist walked the harbour road to Oreholm Harbour. I guard the Tide Medal with Elder Alligator — one scratch on your Active and Mortal Crunch hits for 400. Duel me like the tide depends on it!",
    win: "Magnificent… the Tide Medal is yours. Pack and tokens are waiting in your Packs.",
    lose: "The tide always returns. So will you — when your deck is ready.",
  },
  stillfistWren: {
    name: "Novice Wren", title: "Serene's Path · Duelist", deck: STILLFIST_WREN_DECK, skill: 1, npc: "wren", spriteType: "Arcane",
    pre: "Novice Wren, first step on Master Serene's path. Lyceum Sage Ape reads the bench like a scroll — Sage's Command grows with every Ascended Alpha sitting behind it. Breathe in. Duel.",
    win: "The first palm opens a little. Warhaven Pack and tokens are in your Packs — Archivist Pell is next on Serene's path.",
    lose: "Still mind, still hand. Sit with your deck a while and try again.",
  },
  stillfistPell: {
    name: "Archivist Pell", title: "Serene's Path · Duelist", deck: STILLFIST_PELL_DECK, skill: 2, npc: "pell", spriteType: "Arcane",
    pre: "Archivist Pell. My Archmage of Runemere counts the cards in your hand and places damage counters for every one — Powerful Hand. Hoard nothing. Show me an empty, ready mind.",
    win: "Catalogued: a duelist ready for Master Serene. Pack and tokens in your Packs — the tower's Arcane master awaits.",
    lose: "Filed under 'not yet'. Trim your hand, or trim my Archmage of Runemere first.",
  },
  stillfistBram: {
    name: "Stonebreaker Bram", title: "Kaito's Path · Duelist", deck: STILLFIST_BRAM_DECK, skill: 1, npc: "bram", spriteType: "War",
    pre: "Stonebreaker Bram! Elder Salt Golem's salt aura makes every War hit heavier, and Elder Coal Golem only swings once the discard is full of Ember. Stand still and get buried.",
    win: "Ha! Stone breaks, duelist doesn't. Warhaven Pack and tokens are yours — Swiftfoot Aya is next on Kaito's path.",
    lose: "The mountain wins. Bring a bigger hammer — or hit Elder Salt Golem first.",
  },
  stillfistAya: {
    name: "Swiftfoot Aya", title: "Kaito's Path · Duelist", deck: STILLFIST_AYA_DECK, skill: 2, npc: "aya", spriteType: "War",
    pre: "Swiftfoot Aya. Kicker of the Dueling Pit kicks the whole board and spins away, Boxer of the Dueling Pit punches harder the second time. Catch me if your deck can.",
    win: "Fast feet, faster duelist. Pack and tokens in your Packs — Master Kaito is waiting.",
    lose: "Too slow! Watch the switch — Twister Kick never stays to be hit back.",
  },
  stillfistSerene: {
    name: "Master Serene", title: "Stillfist Master · Arcane", deck: STILLFIST_SERENE_DECK, skill: 2, npc: "serene", spriteType: "Arcane",
    pre: "I am Serene, one of two masters of Stillfist. Pixie Queen turns damage counters into Reagent, and Soul Barge punishes every card you hoard. Defeat me — and Kaito — for the Open Palm Medal.",
    win: "One palm opens. Your Warhaven Pack and tokens are in your Packs. Kaito's fist is the other half of the medal.",
    lose: "The mind wanders, the duel is lost. Return when your thoughts are in order.",
  },
  stillfistKaito: {
    name: "Master Kaito", title: "Stillfist Master · War", deck: STILLFIST_KAITO_DECK, skill: 2, npc: "kaito", spriteType: "War",
    pre: "Master Kaito. Ser of Courage sets up from the Bench, Pit Grapple-Master drags your engine forward, Waystone Idol and Sunstone Idol keep the Reagent flowing. Beat Serene too, or the Open Palm Medal stays shut.",
    win: "Clean stance, clean win. Pack and tokens are yours. Serene's mind is the other half of the medal.",
    lose: "Your footing broke first. Plant it, rebuild, come back.",
  },
  emberPippa: {
    name: "Pippa Larkspur", title: "Ashenmere Roost Club · Post-Runner", deck: EMBER_PIPPA_DECK, skill: 1, npc: "pippa", spriteType: "Mundane",
    pre: "Pippa Larkspur, Kingsport Starling post, fastest wings on the lower terraces! My whole deck flies — Starling Hawk, Eagle of Courage, Flame Falcon. Catch the mail if you can!",
    win: "Delivered! Ashenmere Pack and tokens are in your Packs — Dario's kilns are next. Mind the heat down there!",
    lose: "Return to sender! Shuffle up and try the route again.",
  },
  emberDario: {
    name: "Dario Flint", title: "Ashenmere Roost Club · Kiln-Keeper", deck: EMBER_DARIO_DECK, skill: 2, npc: "dario", spriteType: "Ember",
    pre: "Dario Flint. I keep the kilns, and the kilns keep me. Ember Boar Lord and Lava Beast — slow fire, patient fire. The column's been cold, duelist. Let's see if you're warm.",
    win: "Good firing. Pack and tokens are yours — Captain Juno rides the thermals above the roosts. She won't go easy.",
    lose: "Cracked in the kiln. Come back with a deck that can take the heat.",
  },
  emberJuno: {
    name: "Captain Juno Reyes", title: "Ashenmere Roost Club · Sky-Racer Ace", deck: EMBER_JUNO_DECK, skill: 2, npc: "juno", spriteType: "Mundane",
    pre: "Captain Juno Reyes, sky-racer. Flame Falcon, Eagle of Courage, Library Night Owl reading your Duelists like weather. The glider's fixed and the braziers burn — now show me you can climb.",
    win: "Clean line, no wasted altitude. Pack and tokens in your Packs — Master Aurelia waits at the top of the column.",
    lose: "You flew straight into my thermal. Watch the wind, then come back.",
  },
  emberAurelia: {
    name: "Master Aurelia Vane", title: "Roost Master · Ember", deck: EMBER_AURELIA_DECK, skill: 3, npc: "aurelia", spriteType: "Ember",
    pre: "Aurelia Vane. I raced the sky before I kept this club, and White Wyrm still flies my colors. Phoenix Dancer Alpha and Magma Elemental pace the burn — I test whether you can pace yours. Rise on what burns, challenger.",
    win: "Steady climb, clean landing. The Updraft Medal is yours — warm to the touch, as it should be. Pack and tokens are in your Packs.",
    lose: "You burned too fast and stalled. Pace the fire, then climb again.",
  },
  emberRoost: {
    name: "The Ash Roost", title: "Secret Roost Duel", deck: EMBER_ROOST_DECK, skill: 3, npc: "aurelia", spriteType: "Ember",
    pre: "Behind the top brazier, the alcove breathes heat. A Ash Phoenix roosts in the ash, wings folded like banked coals — and it does not intend to move. No pack, no tokens: win, and the Ash Phoenix is yours.",
    win: "The Ash Phoenix rises, circles the column once, and settles on your arm. A guaranteed Ash Phoenix card is in your Collection — the alcove is just a lookout now.",
    lose: "The roost keeps its fire. The Ash Phoenix watches you go, unbothered.",
  },
  professor: {
    name: "Master Aldric", title: "Tutorial Duel", deck: TUTORIAL_PROFESSOR_DECK, skill: 0, npc: "professor", spriteType: "Wild",
    pre: "A loaner deck for you, a gentle Wild deck for me. We'll learn by dueling: coin toss first, then setup, Reagent, evolving, attacking — and Prize cards. Ready?",
    win: "Splendid! You Knocked Out my creature and took Prize cards into your hand like a natural. Now — your very own starter deck.",
    lose: "No shame in that — every duelist starts somewhere. Shall we run it back, or skip ahead to your starter deck?",
  },
};

interface ChoiceOption {
  key: string; label: string; sub?: string; cardId?: string;
  // Set when the option is a creature already in play: the choice menu then
  // shows a rich mini-card (position, HP, Reagent, conditions, Gear) and
  // uses tap-to-preview + Confirm so duplicates are never confused.
  inPlay?: { ip: InPlay; position: string };
}
interface ChoiceRequest {
  title: string;
  hint?: string;
  options: ChoiceOption[];
  multiCount?: number;
  // Mandatory choices (promoting after a KO) can't be cancelled.
  mandatory?: boolean;
  onPick: (keys: string[]) => void;
}


export function App() {
  const queryClient = useQueryClient();
  const saveQuery = useQuery({ queryKey: ["save"], queryFn: () => api.getSave({}) });
  const save = saveQuery.data?.save ?? null;
  const guest = saveQuery.data?.guest ?? false;
  const [screen, setScreen] = useState<Screen>("title");
  const [confirmNew, setConfirmNew] = useState(false);
  const [battle, setBattle] = useState<Game | null>(null);
  const [opponent, setOpponent] = useState<OpponentKey>("member");
  const [pendingPack, setPendingPack] = useState<PendingPack | null>(null);
  // Result of recording the last duel, shown on the game-over panel:
  // whether the pack+tokens paid out or the 24h reward cooldown applies.
  const [lastReward, setLastReward] = useState<{ packGranted: boolean; coinsGranted: number; nextRewardAt: number } | null>(null);
  // Set when recording a duel result fails after retries; the battle
  // panel shows it with a retry button instead of promising a pack
  // that never landed.
  const [rewardError, setRewardError] = useState("");
  const [packsReturn, setPacksReturn] = useState<"hub" | "club" | "harborClub" | "stillfistClub" | "emberloftClub" | "shop" | "mindMuscle" | "scrollHall" | "kilnShop" | "roostHall" | "quests">("hub");
  const [battleKind, setBattleKind] = useState<"duel" | "tutorial">("duel");
  const [homeRoom, setHomeRoom] = useState<HomeRoom>("bedroom");
  const [homeSpawn, setHomeSpawn] = useState<HomeSpawn>("bed");
  const [homeKey, setHomeKey] = useState(0);
  const [deckReturn, setDeckReturn] = useState<"hub" | "home">("hub");
  const [notice, setNotice] = useState("");
  const [epochWipeNotice, setEpochWipeNotice] = useState(false);
  const epochWipeAckRef = useRef(false);
  const recordedRef = useRef(false);
  // Character select flow: "new" (before starter), "existing" (one-time
  // pick for saves that predate it), "edit" (change later at Master Aldric's Hall/house).
  const [characterMode, setCharacterMode] = useState<"new" | "existing" | "edit">("new");
  const [characterReturn, setCharacterReturn] = useState<Screen>("hub");
  const [pendingIdentity, setPendingIdentity] = useState<{ character: string; playerName: string } | null>(null);
  // Where the player re-enters town: a building's door front, or where
  // they were standing when they opened the quick menu / dueled Milo.
  const [spawnOverride, setSpawnOverride] = useState<{ x: number; y: number; facing: Facing } | null>(null);
  const lastPosRef = useRef<{ x: number; y: number; facing: Facing } | null>(null);
  const [battleOrigin, setBattleOrigin] = useState<"club" | "harborClub" | "stillfistClub" | "emberloftClub" | "town" | "lab">("club");
  const saveRef = useRef<Save | null>(null);
  saveRef.current = save;
  const screenRef = useRef<Screen>("title");
  screenRef.current = screen;
  const storyStage = save ? (save.flags.story ?? 6) : 6;
  const needsStoryReset = !!save && !save.flags.storyResetV2;

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["save"] });
  const goHome = (room: HomeRoom, spawn: HomeSpawn) => {
    setHomeRoom(room);
    setHomeSpawn(spawn);
    setHomeKey((k) => k + 1);
    setScreen("home");
  };
  const beginStory = useMutation({
    mutationFn: (args: { character: string; playerName: string }) => api.beginStory(args),
    onSuccess: () => { writePendingResult(null); invalidate(); goHome("bedroom", "bed"); },
    onError: (e) => setNotice(`Couldn't start: ${String(e)}`),
  });
  // One-time reset of pre-story saves into the bedroom opening. Keeps
  // character/name/presets/custom art; deck and collection wait for
  // Master Aldric's starter pick.
  const resetForStory = useMutation({
    mutationFn: () => api.resetForStory({}),
    onSuccess: (res) => {
      invalidate();
      if (res.reset) {
        setNotice("A new journey begins! Your old deck is set aside — wake up, talk to Mother, and earn your starter deck from Master Aldric. Your character, presets, and custom art are kept.");
      }
    },
    onError: (e) => setNotice(`Couldn't reset for the new opening: ${String(e)}`),
  });
  const resetTriedRef = useRef(false);
  useEffect(() => {
    if (needsStoryReset && !resetTriedRef.current) {
      resetTriedRef.current = true;
      resetForStory.mutate();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [needsStoryReset]);
  // One-time epoch-wipe notice: a pre-rebuild save was wiped to a
  // fresh start (character/name/custom art kept). Show it once and
  // acknowledge it exactly once so it never reappears; the banner
  // itself stays until dismissed, even after the flag clears.
  useEffect(() => {
    if (!save?.flags.epochWipeNotice) { epochWipeAckRef.current = false; return; }
    if (epochWipeAckRef.current) return;
    epochWipeAckRef.current = true;
    setEpochWipeNotice(true);
    void (async () => {
      try {
        const res = await api.acknowledgeEpochWipe() as unknown as { save?: Save } | undefined;
        if (res?.save) {
          queryClient.setQueryData(["save"], (old: { save: Save | null; guest: boolean } | undefined) =>
            old ? { ...old, save: res.save as Save } : old);
        }
        invalidate();
      } catch { /* flag stays set; the notice shows again next visit */ }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [save?.flags.epochWipeNotice]);
  const advanceStory = useMutation({
    mutationFn: (stage: number) => api.advanceStory({ stage }),
    onSuccess: invalidate,
    onError: (e) => setNotice(`Couldn't save story progress: ${String(e)}`),
  });
  const chooseStarterMutation = useMutation({
    mutationFn: (args: { starter: string; collection: Record<string, number>; deck: string[] }) => api.chooseStarter(args),
    onSuccess: (_res, args) => {
      invalidate();
      const starter = STARTERS.find((st) => st.key === args.starter);
      setNotice(`The ${starter?.name ?? "starter deck"} is yours! Free roam: duel Fern at the Kingsport Grove Club, Milo by the shop, and don't forget Granny Bea's welcome pack by the pond. Won packs land in My Packs — open them to strengthen your deck. Earn the Grove Medal here, then walk to the Oreholm Harbour for the Tide Medal — both medals before Captain June’s ferry begins your journey.`);
      setSpawnOverride(DOOR_FRONT.lab);
      setScreen("hub");
    },
    onError: (e) => setNotice(`Couldn't choose starter: ${String(e)}`),
  });
  const saveDeck = useMutation({
    mutationFn: (deck: string[]) => api.saveDeck({ deck }),
    onSuccess: () => { invalidate(); setNotice("Deck saved!"); if (deckReturn === "home") goHome("bedroom", "stairs"); else setScreen("hub"); },
    onError: (e) => setNotice(`Couldn't save deck: ${String(e)}`),
  });
  const unlockPreset1 = useMutation({
    mutationFn: () => api.unlockPreset1({ deck: PRESET_DECK_1 }),
    onSuccess: () => {
      invalidate();
      setNotice("New deck unlocked: Serpentfolk Matriarch (Tide)! Load it in the Deck Atelier — your current deck is untouched. Add your own art for it in the Portrait Studio.");
    },
    onError: (e) => setNotice(`Couldn't unlock the Lizardman Shaman deck: ${String(e)}`),
  });
  const unlockTriedRef = useRef(false);
  useEffect(() => {
    if (save && storyStage >= 6 && !save.preset1Unlocked && !unlockTriedRef.current) {
      unlockTriedRef.current = true;
      unlockPreset1.mutate();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [save?.preset1Unlocked]);
  const unlockPreset2 = useMutation({
    mutationFn: () => api.unlockPreset2({ deck: PRESET_DECK_2 }),
    onSuccess: () => {
      invalidate();
      setNotice("Champions of Aeldermark preview unlocked: Ser of Courage, Forge-Blessed (Forge) + the “Seeker of Courage” preset deck in the Deck Atelier — your current deck is untouched.");
    },
    onError: (e) => setNotice(`Couldn't unlock the Ser of Courage, Forge-Blessed preview: ${String(e)}`),
  });
  const lucarioZTriedRef = useRef(false);
  useEffect(() => {
    // Sequenced after the Lizardman Shaman unlock so the two one-time unlocks
    // never race on the collection/presets.
    if (save && storyStage >= 6 && save.preset1Unlocked && !save.preset2Unlocked && !lucarioZTriedRef.current) {
      lucarioZTriedRef.current = true;
      unlockPreset2.mutate();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [save?.preset1Unlocked, save?.preset2Unlocked]);
  const savePreset = useMutation({
    mutationFn: (args: { name: string; deck: string[] }) => api.savePreset(args),
    onSuccess: invalidate,
    onError: (e) => setNotice(`Couldn't save preset: ${String(e)}`),
  });
  const setCharacter = useMutation({
    mutationFn: (args: { character: string; playerName: string }) => api.setCharacter(args),
    onSuccess: () => invalidate(),
    onError: (e) => setNotice(`Couldn't save character: ${String(e)}`),
  });
  const setTownView = useMutation({
    mutationFn: (townView: TownView) => api.setTownView({ townView }),
    onSuccess: (res) => {
      queryClient.setQueryData(["save"], (old: { save: Save | null; guest: boolean } | undefined) =>
        old ? { ...old, save: res.save } : old);
      invalidate();
    },
    onError: (e) => setNotice(`Couldn't save town view: ${String(e)}`),
  });
  const savePosition = useMutation({
    mutationFn: (args: { posX: number; posY: number; facing: Facing; city?: string }) => api.savePosition(args),
  });
  const travel = useMutation({
    mutationFn: (city: CityId) => api.travelToCity({ city }),
    onSuccess: (res) => {
      queryClient.setQueryData(["save"], (old: { save: Save | null; guest: boolean } | undefined) =>
        old ? { ...old, save: res.save } : old);
      invalidate();
      setSpawnOverride(null);
      setNotice(res.save.city === "harbor"
        ? "Welcome to Oreholm Harbour, the Oreholm Harbour of our starting island! The Oreholm Tide Club is the big blue roof north — Marina and Reef duel first. Kingsport is a walk back whenever you like."
        : res.save.city === "emberloft"
          ? "Welcome to Ashenmere Heights! Kilns below, roosts above, the Ashenmere Roost Club at the top of the terraces. Captain June's lift back down to Stillfist is free."
          : "Back in Kingsport. Oreholm Harbour's Oreholm Harbour is just a walk away — no ferry needed. Captain June's ferry at the Oreholm pier sails to Warhaven Sanctuary once you hold both island medals.");
      setScreen("hub");
    },
    onError: (e) => setNotice(String(e instanceof Error ? e.message : e)),
  });
  const setSaveCache = (next: Save) => {
    queryClient.setQueryData(["save"], (old: { save: Save | null; guest: boolean } | undefined) =>
      old ? { ...old, save: next } : old);
    invalidate();
  };
  const ferryDeparture = useMutation({
    mutationFn: () => api.ferryDeparture({}),
    onSuccess: (res) => {
      setSaveCache(res.save);
      setSpawnOverride({ x: 14, y: 17, facing: "up" });
      setNotice("Welcome to Warhaven Sanctuary! Stillfist Tower north — two masters, one Open Palm Medal. Abbess Lian by the tower has your quest; Captain June's return ferry is free.");
      setScreen("hub");
    },
    onError: (e) => setNotice(String(e instanceof Error ? e.message : e)),
  });
  const returnFerry = useMutation({
    mutationFn: () => api.returnFerry({}),
    onSuccess: (res) => {
      setSaveCache(res.save);
      setSpawnOverride({ x: 14, y: 16, facing: "up" });
      setNotice("Back at the Oreholm pier. Warhaven Sanctuary is a ferry ride away whenever you want it.");
      setScreen("hub");
    },
    onError: (e) => setNotice(String(e instanceof Error ? e.message : e)),
  });
  const ashenmereDeparture = useMutation({
    mutationFn: () => api.ashenmereDeparture({}),
    onSuccess: (res) => {
      setSaveCache(res.save);
      setSpawnOverride({ x: 14, y: 17, facing: "up" });
      setNotice("Welcome to Ashenmere Heights, the cliff town on the thermal! The Ashenmere Roost Club crowns the terraces — Pippa, Dario, and Juno guard the path to Master Aurelia Vane. Sister Bell by the club plaza has your quest; Captain June's lift back down is free.");
      setScreen("hub");
    },
    onError: (e) => setNotice(String(e instanceof Error ? e.message : e)),
  });
  const returnFromAshenmere = useMutation({
    mutationFn: () => api.returnFromAshenmere({}),
    onSuccess: (res) => {
      setSaveCache(res.save);
      setSpawnOverride({ x: 14, y: 17, facing: "up" });
      setNotice("Back at the Warhaven dock. Ashenmere Heights is a lift ride away whenever the column calls.");
      setScreen("hub");
    },
    onError: (e) => setNotice(String(e instanceof Error ? e.message : e)),
  });
  const lightBrazier = async (brazier: number): Promise<string> => {
    const res = await api.lightBrazier({ brazier });
    setSaveCache(res.save);
    return res.lit >= 3
      ? "The third brazier catches — all three terrace flames burn again, and the column stirs. Wicket can repair the glider now (beat Pippa and Dario first, if you haven't)."
      : `The brazier catches with a soft whoomph. ${res.lit} of 3 terrace braziers lit.`;
  };
  const repairGlider = async (): Promise<string> => {
    const res = await api.repairGlider({});
    setSaveCache(res.save);
    return res.repaired
      ? "Wicket splices the last spar and the glider flexes true. The way up to Captain Juno is open — duel her at the Ashenmere Roost Club."
      : "Wicket shakes his head: the glider needs the column warm (all 3 braziers lit) and proof you can climb (beat Pippa and Dario at the club) before he'll trust it to the wind.";
  };
  const deliverParcel = async (recipient: "Wicket" | "Bell" | "Fenn"): Promise<string> => {
    const res = await api.deliverParcel({ recipient });
    setSaveCache(res.save);
    if (res.reset) return "The wind shifted mid-route — Postmaster Quill recalls the parcels and re-times the run. Fresh 10 minutes: Wicket, Sister Bell, and Fenn, before the wind turns again.";
    return res.delivered >= 3
      ? "Last parcel delivered! Report back to Postmaster Quill at the roost hall for your reward."
      : `Parcel delivered. ${res.delivered} of 3 — keep moving before the wind shifts.`;
  };
  const dailyParcel = async (): Promise<string> => {
    const res = await api.dailyParcel({});
    setSaveCache(res.save);
    return res.claimed
      ? "One parcel, one rooftop, done. +10 Duel Tokens — Quill will have another tomorrow."
      : `No parcel today — Quill's next errand pays again ${formatWait(res.nextAt)}.`;
  };
  const claimFennGift = async (): Promise<string> => {
    const res = await api.claimFennGift({});
    setSaveCache(res.save);
    return res.claimed
      ? "Fenn presses a Harpy Feather Talisman into your hand — +20 HP and easier retreats for whichever creature holds it. It's in your Collection!"
      : "Fenn already gave you the Harpy Feather Talisman — it's in your Collection.";
  };
  const buyEmberPellet = async (): Promise<string> => {
    const res = await api.buyEmberPellet({});
    setSaveCache(res.save);
    return `Cinder Pellet bought for 10 Duel Tokens (balance ${res.save.currency}) — it's in your Collection.`;
  };
  const acceptQuest = async (quest: QuestId): Promise<string> => {
    const res = await api.acceptQuest({ quest });
    setSaveCache(res.save);
    if (!res.accepted) return "That quest is already in your log — check the Quest Log in the quick menu.";
    return quest === "islandCircuit"
      ? "Quest accepted: Island Circuit. Beat 3 distinct roaming battlers — Sasha, Tess, Hollis in Kingsport; Sable, Opal, Kade in Oreholm Harbour (wins you already had count) — then return to Milo or the Quest Log to choose Captain Rowan's Orders, Quartermaster Blythe, Tamsin, Bard of the Blue Boar, or Summoning Crystal."
      : quest === "main"
      ? "Quest accepted: Two Palms, One Medal. Beat Wren + Pell, then Master Serene; Bram + Aya, then Master Kaito. Return to Abbess Lian to choose Pixie Courtier or Ser of Courage."
      : quest === "tetsu"
        ? "Quest accepted: win 3 duels without retreating. Progress is in your Quest Log."
        : quest === "noa"
          ? "Quest accepted: own 10 different Arcane printings. Progress is in your Quest Log."
          : quest === "emberMain"
            ? "Quest accepted: The Cold Column. Beat Pippa and Dario, relight the 3 terrace braziers, have Wicket repair the glider, then beat Juno and Master Aurelia for the Updraft Medal."
            : quest === "glassFeathers"
              ? "Quest accepted: Glass Feathers. Own a Starling Hawk, a Eagle of Courage, and a Flame Falcon (any printing) — Ashenmere Packs at Kiln & Feather are where they fly."
              : "Quest accepted: Post Haste. Deliver Quill's 3 parcels to Wicket, Sister Bell, and Fenn within 10 minutes, before the wind shifts.";
  };
  const claimQuest = async (quest: QuestId, choice?: QuestChoice): Promise<string> => {
    const res = await api.claimQuest({ quest, choice });
    setSaveCache(res.save);
    if (!res.claimed) return "Not complete yet — check the Quest Log for what remains.";
    return `Quest complete! Reward granted: ${res.rewardText}. It is in your Collection${quest === "noa" || quest === "emberMain" ? " and coin purse" : ""}.`;
  };
  const touchStanceStone = async (stone: number): Promise<string> => {
    const res = await api.touchStanceStone({ stone });
    setSaveCache(res.save);
    if (res.solved) return "The fourth stone hums. Beneath it, a hollow: a Abbey of Mercy Novice card, and a lore tablet — 'When both palms open, look beyond the pond. The next shore studies what the tide left behind.' Abbey of Mercy Novice added to your Collection!";
    if (res.progress === 0) return "The stone is cool and silent. Somewhere, a bell almost rings. The order resets.";
    return `The stone warms under your palm. ${res.progress} of 4 — the pond holds its breath.`;
  };
  const recordNoRetreat = useMutation({
    mutationFn: (resultId: string) => api.recordNoRetreatWin({ resultId }),
    onSuccess: (res) => setSaveCache(res.save),
  });
  const claimGift = useMutation({
    mutationFn: () => api.claimGift({}),
    onSuccess: (res) => {
      queryClient.setQueryData(["save"], (old: { save: Save | null; guest: boolean } | undefined) =>
        old ? { ...old, save: res.save } : old);
      invalidate();
      if (res.claimed) {
        setNotice("Booster pack added to your Packs! Open it whenever you're ready.");
        setPacksReturn("hub");
        setScreen("packs");
      } else {
        setNotice("Granny Bea already gave you her welcome pack — check your Packs or Collection.");
      }
    },
    onError: (e) => setNotice(`Couldn't claim the gift: ${String(e)}`),
  });
  const recordResult = useMutation({
    mutationFn: (args: { opponent: DuelOpponentKey; won: boolean; resultId: string; forfeited?: boolean }) =>
      api.recordResult(args),
    retry: 2,
    retryDelay: (attempt) => 1000 * (attempt + 1),
    onSuccess: (res, args) => {
      // Server confirmed: the pending copy can go.
      if (readPendingResult()?.resultId === args.resultId) writePendingResult(null);
      setRewardError("");
      // Write the returned save straight into the cache so the club
      // menu (Skyler's lock, reward timers) updates in place — no
      // exit-to-town refresh needed.
      queryClient.setQueryData(["save"], (old: { save: Save | null; guest: boolean } | undefined) =>
        old ? { ...old, save: res.save } : old);
      invalidate();
      setLastReward(res.reward);
      if (screenRef.current !== "battle" && args.won) {
        setNotice(res.reward.packGranted
          ? `Your earlier duel win was recorded: ${packLabel(args.opponent)} added to My Packs (${totalUnopened(res.save)} unopened) · +${res.reward.coinsGranted} Duel Tokens (balance ${res.save.currency}).`
          : `Your earlier duel win was recorded. The pack + tokens reward pays again ${formatWait(res.reward.nextRewardAt)}.`);
      }
    },
    onError: (e) => {
      // Keep the pending result: it retries on the next visit (and via
      // the panel's retry button) with the same resultId.
      setRewardError(
        `That duel result couldn't be recorded yet (${e instanceof Error ? e.message : String(e)}). ` +
        "No pack or tokens have been granted yet — tap Retry, or come back later and it will record itself.",
      );
    },
  });
  const recordResultRef = useRef(recordResult);
  recordResultRef.current = recordResult;

  // Resubmit an unconfirmed duel result: on load, and every 20s while
  // one is outstanding. Only for the save it belongs to.
  useEffect(() => {
    if (!save) return;
    const submitPending = () => {
      const pending = readPendingResult();
      if (!pending || recordResultRef.current.isPending) return;
      const current = saveRef.current;
      if (!current) return;
      if (pending.playerName !== current.playerName || pending.starter !== current.starter) {
        writePendingResult(null); // belongs to a replaced save
        return;
      }
      recordResultRef.current.mutate({
        opponent: pending.opponent, won: pending.won, resultId: pending.resultId,
        forfeited: pending.forfeited,
      });
      if (pending.won && pending.noRetreat) recordNoRetreat.mutate(pending.resultId);
    };
    submitPending();
    const timer = setInterval(submitPending, 20000);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [!!save]);

  // One-time heads-up when the Fern-reward repair landed on this save.
  useEffect(() => {
    if (!save?.flags.fernRewardRepairV1) return;
    try {
      if (localStorage.getItem("mcc-fern-repair-seen")) return;
      localStorage.setItem("mcc-fern-repair-seen", "1");
    } catch { return; }
    setNotice(
      "We found your missing Fern reward: her win is now recorded, +15 Duel Tokens and a booster pack are in My Packs, and Master Skyler is unlocked upstairs. Sorry about that!",
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [save?.flags.fernRewardRepairV1]);
  const buyPack = useMutation({
    mutationFn: (packType: PackType = "regular") =>
      api.buyPack({ packType, requestId: `buy-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}` }),
    onSuccess: (res, packType) => {
      queryClient.setQueryData(["save"], (old: { save: Save | null; guest: boolean } | undefined) =>
        old ? { ...old, save: res.save } : old);
      invalidate();
      setNotice(`${packDisplayName(packType)} bought for ${packPrice(packType)} Duel Tokens — it's in your Packs below.`);
    },
    onError: (e) => setNotice(String(e instanceof Error ? e.message : e)),
  });
  const openPack = useMutation({
    mutationFn: (packType: PackType = "regular") =>
      api.openPack({ packType, requestId: `open-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}` }),
    onSuccess: (res, packType) => {
      queryClient.setQueryData(["save"], (old: { save: Save | null; guest: boolean } | undefined) =>
        old ? { ...old, save: res.save } : old);
      invalidate();
      setPendingPack({
        cards: res.cards,
        source: packDisplayName(packType),
        ownedBefore: openOwnedBeforeRef.current,
      });
      setScreen("booster");
    },
    onError: (e) => setNotice(String(e instanceof Error ? e.message : e)),
  });
  const openOwnedBeforeRef = useRef<Record<string, number>>({});
  const sellCards = useMutation({
    mutationFn: (items: { cardId: string; count: number }[]) => api.sellCards({ items }),
    onSuccess: (res) => {
      queryClient.setQueryData(["save"], (old: { save: Save | null; guest: boolean } | undefined) =>
        old ? { ...old, save: res.save } : old);
      invalidate();
      setNotice(`Sold ${res.cardsSold} spare card${res.cardsSold === 1 ? "" : "s"} for ${res.coinsGained} Duel Tokens. Balance: ${res.save.currency}.`);
    },
    onError: (e) => setNotice(String(e instanceof Error ? e.message : e)),
  });

  const chooseStarter = (key: string) => {
    const starter = STARTERS.find((s) => s.key === key);
    if (!starter) return;
    const collection: Record<string, number> = {};
    for (const id of starter.deck) collection[id] = (collection[id] ?? 0) + 1;
    chooseStarterMutation.mutate({ starter: key, collection, deck: starter.deck });
  };

  const startDuel = (opp: DuelOpponentKey, origin: "club" | "harborClub" | "stillfistClub" | "emberloftClub" | "town" = "club") => {
    if (!save || save.deck.length !== 60) {
      setNotice("You don't have a deck yet — visit Master Aldric at his hall first.");
      return;
    }
    if (isLockedOut(save, opp)) {
      setNotice(`${OPPONENTS[opp].name} won't duel you yet — forfeit lockout ends ${formatWait(lockoutUntil(save, opp))}.`);
      return;
    }
    // Hand is about to be seen: mark the duel active so abandoning
    // (reload/close) records the forfeit penalty on next boot.
    writeActiveDuel({
      opponent: opp,
      resultId: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`,
      playerName: save.playerName ?? "",
      starter: save.starter ?? "",
    });
    setOpponent(opp);
    setBattleKind("duel");
    setBattleOrigin(origin);
    recordedRef.current = false;
    setPendingPack(null);
    setLastReward(null);
    setRewardError("");
    setBattle(createGame(save.deck, OPPONENTS[opp].deck, OPPONENTS[opp].name, OPPONENTS[opp].skill));
    setScreen("battle");
  };

  // Master Aldric tutorial: stacked loaner decks, scripted coin toss
  // (YOU go first, so turn one teaches the first-player restrictions
  // live: draw, but no attack / Patron / evolution), guided tips
  // in the battle screen. No pack, no recorded result — finishing
  // (or skipping) unlocks the starter pick.
  const startTutorial = () => {
    setOpponent("professor");
    setBattleKind("tutorial");
    setBattleOrigin("lab");
    recordedRef.current = true; // never record a tutorial result
    setPendingPack(null);
    setLastReward(null);
    setBattle(createGame(
      TUTORIAL_PLAYER_DECK, TUTORIAL_PROFESSOR_DECK,
      OPPONENTS.professor.name, OPPONENTS.professor.skill,
      { stacked: true, firstPlayer: 0 },
    ));
    setScreen("battle");
  };
  const finishTutorial = () => {
    advanceStory.mutate(5);
    setBattle(null);
    setScreen("starter");
  };

  // Saves from before character select get the one-time pick on load —
  // collection, deck, wins, and medal all stay exactly as they were.
  useEffect(() => {
    if (save && !needsStoryReset && !save.character && screen === "title") {
      setCharacterMode("existing");
      setScreen("character");
    }
  }, [save, screen, needsStoryReset]);

  const confirmCharacter = (character: string, playerName: string) => {
    if (characterMode === "new") {
      setPendingIdentity({ character, playerName });
      // Wake up in the bedroom; the deck comes from Master Aldric.
      beginStory.mutate({ character, playerName });
      return;
    }
    setCharacter.mutate({ character, playerName });
    if (characterMode === "existing") {
      if (storyStage < 6) {
        setNotice(`Welcome to Kingsport, ${playerName}! Time to wake up — Mother's calling.`);
        goHome("bedroom", "bed");
      } else {
        setNotice(`Welcome to Kingsport, ${playerName}! Your collection, deck, and progress are right where you left them.`);
        setSpawnOverride(null);
        setScreen("hub");
      }
    } else {
      setNotice(`Character updated — looking sharp, ${playerName}!`);
      setScreen(characterReturn);
    }
  };
  const skipCharacter = () => confirmCharacter("ace", "Ally");
  const editCharacter = (from: Screen) => {
    setCharacterMode("edit");
    setCharacterReturn(from);
    setScreen("character");
  };

  // Forfeit: counts as a loss vs that opponent; club duelists/
  // masters also lock for 1 hour. Recorded through the same
  // pending-result path as a finished duel (idempotent resultId).
  const forfeitDuel = () => {
    const opp = opponent;
    if (battleKind === "duel" && opp !== "professor" && !recordedRef.current) {
      recordedRef.current = true;
      const active = readActiveDuel();
      const pending: PendingResult = {
        opponent: opp,
        won: false,
        forfeited: true,
        resultId: active?.opponent === opp
          ? active.resultId
          : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`,
        playerName: saveRef.current?.playerName ?? "",
        starter: saveRef.current?.starter ?? "",
      };
      writeActiveDuel(null);
      writePendingResult(pending);
      recordResult.mutate({
        opponent: opp, won: false, resultId: pending.resultId, forfeited: true,
      });
      setNotice(CLUB_OPPONENTS.has(opp)
        ? `Forfeit recorded as a loss vs ${OPPONENTS[opp].name}. Club lockout: no rematch for 1 hour.`
        : `Forfeit recorded as a loss vs ${OPPONENTS[opp].name}. No lockout — rematch any time.`);
    }
    setBattle(null);
    setScreen(battleOrigin === "club" || battleOrigin === "harborClub" || battleOrigin === "stillfistClub" || battleOrigin === "emberloftClub" ? battleOrigin : battleOrigin === "lab" ? "lab" : "hub");
  };

  // Abandoned duel: an active-duel marker surviving to boot means
  // the app was closed/reloaded after the opening hand was seen.
  // Record it as a forfeit (once — marker cleared, pending path).
  const abandonCheckedRef = useRef(false);
  useEffect(() => {
    if (!save || abandonCheckedRef.current) return;
    abandonCheckedRef.current = true;
    const active = readActiveDuel();
    if (!active) return;
    writeActiveDuel(null);
    if (active.playerName !== save.playerName || active.starter !== save.starter) return;
    if (readPendingResult()?.resultId === active.resultId) return;
    const pending: PendingResult = {
      opponent: active.opponent,
      won: false,
      forfeited: true,
      resultId: active.resultId,
      playerName: active.playerName,
      starter: active.starter,
    };
    writePendingResult(pending);
    recordResultRef.current.mutate({
      opponent: pending.opponent, won: false,
      resultId: pending.resultId, forfeited: true,
    });
    setNotice(CLUB_OPPONENTS.has(active.opponent)
      ? `Your abandoned duel vs ${OPPONENTS[active.opponent].name} was recorded as a forfeit loss, with a 1-hour club lockout.`
      : `Your abandoned duel vs ${OPPONENTS[active.opponent].name} was recorded as a forfeit loss.`);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [!!save]);

  // Record the result exactly once when a duel ends. The result is
  // persisted locally first, so a failed/lost request retries with the
  // same resultId instead of vanishing; the server grants the pack
  // (into the Packs inventory) + tokens atomically, subject to the 24h
  // per-opponent reward cooldown, and the panel only promises a pack
  // after that confirmation returns.
  useEffect(() => {
    if (!battle || battle.phase !== "over" || recordedRef.current) return;
    if (battleKind !== "duel" || opponent === "professor") return;
    recordedRef.current = true;
    const won = battle.winner === 0;
    const active = readActiveDuel();
    const pending: PendingResult = {
      opponent,
      won,
      resultId: active?.opponent === opponent
        ? active.resultId
        : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`,
      playerName: saveRef.current?.playerName ?? "",
      starter: saveRef.current?.starter ?? "",
      noRetreat: won && !battle.retreatedThisGame[0],
    };
    writeActiveDuel(null);
    writePendingResult(pending);
    recordResult.mutate({ opponent, won, resultId: pending.resultId });
    if (pending.noRetreat) recordNoRetreat.mutate(pending.resultId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [battle?.phase, battle?.winner]);

  // Sticky Back bar + Esc/X: every menu screen backs out the same
  // way its bottom button does, without scrolling to find it.
  const cityName = save?.city === "harbor" ? "Oreholm Harbour · starting island" : save?.city === "stillfist" ? "Warhaven Sanctuary · Arcane + War" : save?.city === "emberloft" ? "Ashenmere Heights · Ember + flying" : "Kingsport · starting island";
  const screenBar: { title: string; sub?: string; back: () => void } | null = (() => {
    switch (screen) {
      case "collection": return { title: "Collection", back: () => setScreen("hub") };
      case "deck": return { title: "Deck Atelier", back: () => { if (deckReturn === "home") goHome("bedroom", "stairs"); else setScreen("hub"); } };
      case "art": return { title: "Portrait Studio", sub: "Your own art", back: () => setScreen(save ? "hub" : "title") };
      case "packs": return { title: "My Packs", back: () => setScreen(packsReturn) };
      case "quests": return { title: "Quest Log", back: () => setScreen("hub") };
      case "shop": return { title: save?.city === "harbor" ? "Oreholm Packwright" : "Packwright", back: () => { if (save) setSpawnOverride(doorFront(save.city === "harbor" ? "harbor" : "town", "shop")); setScreen("hub"); } };
      case "mindMuscle": return { title: "Mind & Muscle Packwright", sub: "Warhaven Sanctuary", back: () => { setSpawnOverride(DOOR_FRONT.mindMuscle); setScreen("hub"); } };
      case "scrollHall": return { title: "Lyceum Hall", sub: "Warhaven Sanctuary", back: () => { setSpawnOverride(DOOR_FRONT.scrollHall); setScreen("hub"); } };
      case "stillfistClub": return { title: "Stillfist Tower", sub: "Open Palm Medal · two masters", back: () => { setSpawnOverride(DOOR_FRONT.stillfistClub); setScreen("hub"); } };
      case "emberloftClub": return { title: "Ashenmere Roost Club", sub: "Ashenmere Heights · Updraft Medal", back: () => { setSpawnOverride(DOOR_FRONT.emberloftClub); setScreen("hub"); } };
      case "kilnShop": return { title: "Kiln & Feather", sub: "Ashenmere Heights", back: () => { setSpawnOverride(DOOR_FRONT.kilnShop); setScreen("hub"); } };
      case "roostHall": return { title: "Roost Hall", sub: "Ashenmere Heights", back: () => { setSpawnOverride(DOOR_FRONT.roostHall); setScreen("hub"); } };
      case "help": return { title: "Help", back: () => setScreen(save ? "hub" : "title") };
      case "club": return { title: "Kingsport Grove Club", back: () => { setSpawnOverride(DOOR_FRONT.club); setScreen("hub"); } };
      case "harborClub": return { title: "Oreholm Tide Club", sub: "Oreholm Harbour", back: () => { setSpawnOverride(DOOR_FRONT.harborClub); setScreen("hub"); } };
      case "center": return { title: save?.city === "harbor" ? "Oreholm Album Hall" : "Album Hall", back: () => { setSpawnOverride(DOOR_FRONT.center); setScreen("hub"); } };
      case "lab": return { title: "Master Aldric's Hall", back: () => { setSpawnOverride(DOOR_FRONT.lab); setScreen("hub"); } };
      case "house": return { title: "Your House", back: () => goHome("downstairs", "door") };
      case "lighthouse": return { title: "Oreholm Lighthouse", back: () => { setSpawnOverride(DOOR_FRONT.lighthouse); setScreen("hub"); } };
      case "cottage": return { title: "Fisher's Cottage", back: () => { setSpawnOverride(DOOR_FRONT.cottage); setScreen("hub"); } };
      case "character": return { title: "Your Character", back: () => setScreen(characterMode === "new" ? "title" : characterMode === "edit" ? characterReturn : "hub") };
      default: return null; // title/hub/home/battle/booster/starter own their flow
    }
  })();
  const screenBarRef = useRef(screenBar);
  screenBarRef.current = screenBar;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" && e.key.toLowerCase() !== "x") return;
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable)) return;
      if (document.querySelector('[role="dialog"]')) return; // modal owns Esc
      const bar = screenBarRef.current;
      if (bar) { e.preventDefault(); bar.back(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <CustomArtProvider>
    <div className="min-h-screen">
      <div aria-hidden="true" style={{ height: "env(safe-area-inset-top, 0px)", background: "#2f5fc4" }} />
      <main className="mx-auto w-full max-w-3xl px-3 pb-44 pt-2">
        {screenBar && (
          <div className="screen-bar">
            <button type="button" className="gbc-btn" aria-label={`Back from ${screenBar.title}`} onClick={screenBar.back}>
              ← Back
            </button>
            <div className="min-w-0">
              <div className="screen-bar-title">{screenBar.title}</div>
              <div className="screen-bar-sub">{screenBar.sub ?? cityName} · Esc/X also goes back</div>
            </div>
          </div>
        )}
        {epochWipeNotice && (
          <div className="gbc-box mb-3 flex items-center justify-between gap-2 px-3 py-2" role="status"
            style={{ background: "linear-gradient(180deg,#fff3b0,#ffe873)" }}>
            <span className="text-sm font-bold">{EPOCH_WIPE_NOTICE}</span>
            <button type="button" aria-label="Dismiss fresh-start notice" className="gbc-btn" style={{ padding: "2px 12px", minHeight: 32, whiteSpace: "nowrap", flex: "0 0 auto" }} onClick={() => setEpochWipeNotice(false)}>OK</button>
          </div>
        )}
        {notice && (
          <div className="gbc-box mb-3 flex items-center justify-between gap-2 px-3 py-2" role="status">
            <span className="text-sm font-bold">{notice}</span>
            <button type="button" aria-label="Dismiss notice" className="gbc-btn" style={{ padding: "2px 12px", minHeight: 32, whiteSpace: "nowrap", flex: "0 0 auto" }} onClick={() => setNotice("")}>OK</button>
          </div>
        )}

        {screen === "title" && (
          <TitleScreen
            save={save}
            guest={guest}
            loading={saveQuery.isPending || needsStoryReset}
            onContinue={() => {
              if (storyStage <= 2) goHome("bedroom", "bed");
              else if (storyStage === 5) setScreen("starter");
              else { setSpawnOverride(null); setScreen("hub"); }
            }}
            onNew={() => (save ? setConfirmNew(true) : (setCharacterMode("new"), setScreen("character")))}
            onHelp={() => setScreen("help")}
          />
        )}
        {screen === "character" && (
          <CharacterScreen
            mode={characterMode}
            initialCharacter={characterMode === "new" ? (pendingIdentity?.character ?? "ace") : (save?.character || "ace")}
            initialName={characterMode === "new" ? (pendingIdentity?.playerName ?? "") : (save?.playerName ?? "")}
            busy={setCharacter.isPending || beginStory.isPending}
            onConfirm={confirmCharacter}
            onSkip={characterMode === "existing" ? skipCharacter : undefined}
            onBack={() => setScreen(characterMode === "new" ? "title" : characterMode === "edit" ? characterReturn : "hub")}
          />
        )}
        {screen === "starter" && (
          <StarterScreen onChoose={chooseStarter} busy={chooseStarterMutation.isPending}
            playerName={save?.playerName || pendingIdentity?.playerName}
            character={save?.character || pendingIdentity?.character} />
        )}
        {screen === "home" && save && (
          <Interior
            key={homeKey}
            playerName={save.playerName || "Ally"}
            character={save.character || "ace"}
            storyStage={storyStage}
            medal={save.medal}
            harborMedal={save.harborMedal}
            hasDeck={save.deck.length === 60}
            initialRoom={homeRoom}
            spawn={homeSpawn}
            onAdvanceStory={(stage) => advanceStory.mutate(stage)}
            onExitTown={() => { setSpawnOverride(DOOR_FRONT.house); setScreen("hub"); }}
            onOpenDeckLab={() => { setDeckReturn("home"); setScreen("deck"); }}
            onOpenProfile={() => setScreen("house")}
          />
        )}
        {screen === "lab" && save && (
          <LabScreen
            save={save}
            onStartTutorial={startTutorial}
            onSkipTutorial={finishTutorial}
            onHelp={() => setScreen("help")}
            onBack={() => { setSpawnOverride(DOOR_FRONT.lab); setScreen("hub"); }}
          />
        )}
        {screen === "hub" && save && (
          <Overworld
            key={save.city}
            city={save.city === "harbor" ? "harbor" : save.city === "stillfist" ? "stillfist" : save.city === "emberloft" ? "emberloft" : "town"}
            harborMedal={save.harborMedal}
            activeTitle={save.activeTitle}
            stillfistMedal={save.stillfistMedal}
            stillfistWins={save.stillfistWins}
            emberMedal={save.emberMedal}
            emberWins={save.emberWins}
            glassFeathersOwned={["aelder-0163", "aelder-0166", "aelder-0156"].filter((id) => (save.collection[id] ?? 0) > 0).length}
            questFlags={save.flags}
            arcaneOwned={CARDS.filter((c) => c.type === "Arcane" && (save.collection[c.id] ?? 0) > 0).length}
            onTravel={(city) => travel.mutate(city)}
            onFerryDeparture={() => ferryDeparture.mutate()}
            onReturnFerry={() => returnFerry.mutate()}
            onAshenmereDeparture={() => ashenmereDeparture.mutate()}
            onReturnFromAshenmere={() => returnFromAshenmere.mutate()}
            onLightBrazier={lightBrazier}
            onRepairGlider={repairGlider}
            onDeliverParcel={deliverParcel}
            onDailyParcel={dailyParcel}
            onClaimFennGift={claimFennGift}
            onBuyEmberPellet={buyEmberPellet}
            onAshRoost={() => {
              if (lastPosRef.current) setSpawnOverride(lastPosRef.current);
              startDuel("emberRoost", "town");
            }}
            onAcceptQuest={acceptQuest}
            onClaimQuest={claimQuest}
            onTouchStanceStone={touchStanceStone}
            playerName={save.playerName || "Ally"}
            character={save.character || "ace"}
            medal={save.medal}
            memberWins={save.memberWins}
            giftClaimed={!!save.flags.beaGift}
            miloRewardUntil={rewardReadyAt(save, "milo")}
            islandRewardUntil={{
              islandSasha: rewardReadyAt(save, "islandSasha"), islandTess: rewardReadyAt(save, "islandTess"),
              islandHollis: rewardReadyAt(save, "islandHollis"), islandSable: rewardReadyAt(save, "islandSable"),
              islandOpal: rewardReadyAt(save, "islandOpal"), islandKade: rewardReadyAt(save, "islandKade"),
            }}
            islandWins={save.islandWins}
            opponentLosses={save.opponentLosses}
            miloWins={save.miloWins}
            onDuelIslandNpc={(opp) => {
              if (lastPosRef.current) setSpawnOverride(lastPosRef.current);
              startDuel(opp, "town");
            }}
            storyStage={storyStage}
            stats={{
              wins: save.totalWins,
              cards: Object.values(save.collection).reduce((a, b) => a + b, 0),
              unique: Object.values(save.collection).filter((n) => n > 0).length,
              packs: save.packsOpened,
              unopenedPacks: save.unopenedPacks,
              unopenedStillfistPacks: save.unopenedStillfistPacks,
              unopenedEmberloftPacks: save.unopenedEmberloftPacks,
              tokens: save.currency,
            }}
            spawn={spawnOverride ?? (save.city === "harbor"
              ? { x: save.harborPosX, y: save.harborPosY, facing: (["up", "down", "left", "right"].includes(save.harborFacing) ? save.harborFacing : "down") as Facing }
              : save.city === "stillfist"
                ? { x: save.stillfistPosX, y: save.stillfistPosY, facing: (["up", "down", "left", "right"].includes(save.stillfistFacing) ? save.stillfistFacing : "up") as Facing }
                : save.city === "emberloft"
                  ? { x: save.emberPosX, y: save.emberPosY, facing: (["up", "down", "left", "right"].includes(save.emberFacing) ? save.emberFacing : "up") as Facing }
                  : { x: save.posX, y: save.posY, facing: (["up", "down", "left", "right"].includes(save.facing) ? save.facing : "down") as Facing })}
            onEnter={(dest: BuildingDest) => {
              setSpawnOverride(doorFront(save.city === "harbor" ? "harbor" : save.city === "stillfist" ? "stillfist" : save.city === "emberloft" ? "emberloft" : "town", dest));
              if (dest === "house") { goHome("downstairs", "door"); return; }
              if (dest === "lab") {
                setScreen(storyStage >= 6 ? "help" : storyStage === 5 ? "starter" : "lab");
                return;
              }
              if (storyStage < 6) {
                setNotice("No deck yet — Master Aldric at his hall (west, red roof) teaches you first, then you pick a starter deck.");
                setScreen("hub");
                return;
              }
              setScreen(dest as Screen);
            }}
            onNavigate={(dest: MenuDest) => {
              if (lastPosRef.current) setSpawnOverride(lastPosRef.current);
              if (dest === "packs") setPacksReturn("hub");
              if (dest === "shop" && save.city === "stillfist") { setScreen("mindMuscle"); return; }
              if (dest === "shop" && save.city === "emberloft") { setScreen("kilnShop"); return; }
              setScreen(dest as Screen);
            }}
            onDuelMilo={() => {
              if (lastPosRef.current) setSpawnOverride(lastPosRef.current);
              startDuel("milo", "town");
            }}
            onClaimGift={() => {
              if (lastPosRef.current) setSpawnOverride(lastPosRef.current);
              claimGift.mutate();
            }}
            onSavePosition={(x, y, facing) => {
              lastPosRef.current = { x, y, facing };
              savePosition.mutate({ posX: x, posY: y, facing, city: save.city });
            }}
            townView={save.settings?.townView ?? "classic"}
            onTownViewChange={(view) => setTownView.mutate(view)}
          />
        )}
        {screen === "club" && save && (
          <ClubScreen save={save} club="verdant" onDuel={(o) => startDuel(o, "club")}
            onPacks={() => { setPacksReturn("club"); setScreen("packs"); }}
            onBack={() => { setSpawnOverride(DOOR_FRONT.club); setScreen("hub"); }} />
        )}
        {screen === "harborClub" && save && (
          <ClubScreen save={save} club="tidal" onDuel={(o) => startDuel(o, "harborClub")}
            onPacks={() => { setPacksReturn("harborClub"); setScreen("packs"); }}
            onBack={() => { setSpawnOverride(DOOR_FRONT.harborClub); setScreen("hub"); }} />
        )}
        {screen === "stillfistClub" && save && (
          <StillfistClubScreen save={save} onDuel={(o) => startDuel(o, "stillfistClub")}
            onPacks={() => { setPacksReturn("stillfistClub"); setScreen("packs"); }}
            onBack={() => { setSpawnOverride(DOOR_FRONT.stillfistClub); setScreen("hub"); }} />
        )}
        {screen === "mindMuscle" && save && (
          <ShopScreen save={save} stillfist
            onDuelMilo={() => { setSpawnOverride(DOOR_FRONT.mindMuscle); setScreen("hub"); }}
            onCollection={() => setScreen("collection")}
            onPacks={() => { setPacksReturn("mindMuscle"); setScreen("packs"); }}
            onBuyPack={() => buyPack.mutate("stillfist")} onBuyAscendedPack={() => buyPack.mutate("ascended")} buyBusy={buyPack.isPending}
            onBack={() => { setSpawnOverride(DOOR_FRONT.mindMuscle); setScreen("hub"); }} />
        )}
        {screen === "scrollHall" && save && (
          <CenterScreen save={save} scrollHall go={(dest) => { if (dest === "deck") setDeckReturn("hub"); if (dest === "packs") setPacksReturn("scrollHall"); setScreen(dest); }}
            onBack={() => { setSpawnOverride(DOOR_FRONT.scrollHall); setScreen("hub"); }} />
        )}
        {screen === "emberloftClub" && save && (
          <AshenmereClubScreen save={save} onDuel={(o) => startDuel(o, "emberloftClub")}
            onPacks={() => { setPacksReturn("emberloftClub"); setScreen("packs"); }}
            onBack={() => { setSpawnOverride(DOOR_FRONT.emberloftClub); setScreen("hub"); }} />
        )}
        {screen === "kilnShop" && save && (
          <ShopScreen save={save} emberloft
            onDuelMilo={() => { setSpawnOverride(DOOR_FRONT.kilnShop); setScreen("hub"); }}
            onCollection={() => setScreen("collection")}
            onPacks={() => { setPacksReturn("kilnShop"); setScreen("packs"); }}
            onBuyPack={() => buyPack.mutate("emberloft")} onBuyAscendedPack={() => buyPack.mutate("ascended")} buyBusy={buyPack.isPending}
            onBack={() => { setSpawnOverride(DOOR_FRONT.kilnShop); setScreen("hub"); }} />
        )}
        {screen === "roostHall" && save && (
          <CenterScreen save={save} roostHall go={(dest) => { if (dest === "deck") setDeckReturn("hub"); if (dest === "packs") setPacksReturn("roostHall"); setScreen(dest); }}
            onBack={() => { setSpawnOverride(DOOR_FRONT.roostHall); setScreen("hub"); }} />
        )}
        {screen === "quests" && save && (
          <QuestLogScreen save={save} onAccept={acceptQuest} onClaim={claimQuest}
            onBack={() => setScreen("hub")} />
        )}
        {screen === "lighthouse" && save && (
          <LighthouseScreen save={save} onBack={() => { setSpawnOverride(DOOR_FRONT.lighthouse); setScreen("hub"); }} />
        )}
        {screen === "cottage" && save && (
          <CottageScreen save={save} onBack={() => { setSpawnOverride(DOOR_FRONT.cottage); setScreen("hub"); }} />
        )}
        {screen === "house" && save && (
          <HouseScreen save={save}
            go={(dest) => { if (dest === "deck") setDeckReturn("home"); setScreen(dest); }}
            onEditCharacter={() => editCharacter("house")}
            onBack={() => goHome("downstairs", "door")} />
        )}
        {screen === "shop" && save && (
          <ShopScreen save={save}
            onDuelMilo={() => { setSpawnOverride(DOOR_FRONT.shop); startDuel("milo", "town"); }}
            onCollection={() => setScreen("collection")}
            onPacks={() => { setPacksReturn("shop"); setScreen("packs"); }}
            onBuyPack={() => buyPack.mutate("regular")} onBuyAscendedPack={() => buyPack.mutate("ascended")} buyBusy={buyPack.isPending}
            onBack={() => { setSpawnOverride(doorFront(save.city === "harbor" ? "harbor" : "town", "shop")); setScreen("hub"); }} />
        )}
        {screen === "packs" && save && (
          <PacksScreen save={save}
            onOpenPack={(packType) => {
              openOwnedBeforeRef.current = { ...(saveRef.current?.collection ?? {}) };
              openPack.mutate(packType);
            }}
            openBusy={openPack.isPending}
            onBuyPack={(packType) => buyPack.mutate(packType)} buyBusy={buyPack.isPending}
            onCollection={() => setScreen("collection")}
            onBack={() => setScreen(packsReturn)} />
        )}
        {screen === "center" && save && (
          <CenterScreen save={save} go={(dest) => { if (dest === "deck") setDeckReturn("hub"); if (dest === "packs") setPacksReturn("hub"); setScreen(dest); }}
            onBack={() => { setSpawnOverride(DOOR_FRONT.center); setScreen("hub"); }} />
        )}
        {screen === "battle" && battle && (
          <BattleScreen
            game={battle}
            setGame={setBattle}
            opponent={opponent}
            origin={battleOrigin}
            playerName={save?.playerName || "Ally"}
            character={save?.character || "ace"}
            lastReward={lastReward}
            rewardError={rewardError}
            rewardPending={recordResult.isPending}
            onRetryReward={() => {
              const pending = readPendingResult();
              if (pending) {
                setRewardError("");
                recordResult.mutate({
                  opponent: pending.opponent, won: pending.won, resultId: pending.resultId,
                  forfeited: pending.forfeited,
                });
              }
            }}
            unopenedPacks={(save ? totalUnopened(save) : 0)}
            tutorial={battleKind === "tutorial"}
            onOpenPacks={() => {
              setBattle(null);
              setPacksReturn(battleOrigin === "club" || battleOrigin === "harborClub" || battleOrigin === "stillfistClub" || battleOrigin === "emberloftClub" ? battleOrigin : "hub");
              setScreen("packs");
            }}
            onTutorialFinish={finishTutorial}
            onTutorialRetry={startTutorial}
            onExit={() => { setBattle(null); setScreen(battleOrigin === "club" || battleOrigin === "harborClub" || battleOrigin === "stillfistClub" || battleOrigin === "emberloftClub" ? battleOrigin : battleOrigin === "lab" ? "lab" : "hub"); }}
            onForfeit={forfeitDuel}
          />
        )}
        {screen === "booster" && pendingPack && (
          <BoosterScreen pack={pendingPack} playerName={save?.playerName || "Ally"}
            onViewCollection={() => { setPendingPack(null); setBattle(null); setScreen("collection"); }}
            onDone={() => { setPendingPack(null); setBattle(null); setScreen("packs"); }} />
        )}
        {screen === "collection" && save && (
          <CollectionScreen save={save} onArt={() => setScreen("art")}
            onSell={(items) => sellCards.mutate(items)} sellBusy={sellCards.isPending}
            onPacks={() => { setPacksReturn("hub"); setScreen("packs"); }}
            onBack={() => setScreen("hub")} />
        )}
        {screen === "deck" && save && (
          <DeckScreen save={save} onSave={(deck) => saveDeck.mutate(deck)} busy={saveDeck.isPending}
            onSavePreset={(name, deck) => savePreset.mutate({ name, deck })}
            onArt={() => setScreen("art")}
            onBack={() => { if (deckReturn === "home") goHome("bedroom", "stairs"); else setScreen("hub"); }} />
        )}
        {screen === "art" && <ArtStudioScreen onBack={() => setScreen(save ? "hub" : "title")} />}
        {screen === "help" && (
          <HelpScreen
            save={save}
            onTownViewChange={save ? (view) => setTownView.mutate(view) : undefined}
            onEditCharacter={save ? () => editCharacter("help") : undefined}
            onBack={() => setScreen(save ? "hub" : "title")}
          />
        )}
        {(screen === "hub" || screen === "club" || screen === "house" || screen === "shop" || screen === "packs" || screen === "center" || screen === "collection" || screen === "deck") && !save && !saveQuery.isPending && (
          <div className="gbc-box p-4">
            <p className="font-bold">No saved game yet.</p>
            <button type="button" className="gbc-btn gbc-btn-primary mt-3" onClick={() => { setCharacterMode("new"); setScreen("character"); }}>Choose your character</button>
          </div>
        )}
      </main>

      <CloudSync
        save={save}
        saveLoaded={!saveQuery.isPending}
        blocked={needsStoryReset}
        onNotice={setNotice}
      />

      {confirmNew && (
        <Modal title="Start over?" onClose={() => setConfirmNew(false)}>
          <p className="text-sm leading-relaxed">
            Starting a new game erases your collection, deck, club wins, medal, and character, and restarts the story: wake up in your bedroom, talk to Mother, learn from Master Aldric, then pick a starter deck. This can't be undone. Your custom card art in the Portrait Studio is kept.
          </p>
          <div className="mt-4 flex gap-2">
            <button type="button" className="gbc-btn gbc-btn-danger flex-1" onClick={() => { setConfirmNew(false); setCharacterMode("new"); setPendingIdentity(null); setScreen("character"); }}>
              Erase &amp; start new
            </button>
            <button type="button" className="gbc-btn flex-1" onClick={() => setConfirmNew(false)}>Keep my save</button>
          </div>
        </Modal>
      )}
    </div>
    </CustomArtProvider>
  );
}

// ---- Supabase cloud sync ----
// Local save is canonical; this mirrors it to Supabase (anonymous guest
// account) and reconciles on boot. Never silently overwrites: if both
// sides changed since the last sync, the player picks — except a
// pre-rebuild (epoch < 2) cloud save, which is never offered for
// restore: local/wiped progress uploads over it. Any failure =
// offline mode, game plays locally, retry on next boot/change.
function CloudSync({ save, saveLoaded, blocked, onNotice }: {
  save: Save | null; saveLoaded: boolean; blocked: boolean; onNotice: (msg: string) => void;
}) {
  const queryClient = useQueryClient();
  const { list: artList } = useCustomArt();
  const [conflict, setConflict] = useState<{ cloud: CloudSaveRow; cloudHash: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const bootDoneRef = useRef(false);
  const bootTriedRef = useRef(false);
  const lastUploadedHashRef = useRef<string | null>(null);
  const artReconciledRef = useRef(false);
  const saveRef = useRef<Save | null>(null);
  saveRef.current = save;
  const conflictRef = useRef(false);
  conflictRef.current = !!conflict;

  const uploadSave = async (state: Save): Promise<boolean> => {
    const session = await ensureCloudSession();
    if (!session) { setCloudStatus({ kind: "offline" }); return false; }
    const hash = saveHash(state);
    const updatedAt = await upsertCloudSave(
      session, state as unknown as Record<string, unknown>, state.currency, (state.medal ? 1 : 0) + (state.harborMedal ? 1 : 0),
    );
    if (!updatedAt) { setCloudStatus({ kind: "offline" }); return false; }
    lastUploadedHashRef.current = hash;
    writeSyncMeta({ lastSyncedHash: hash, cloudUpdatedAt: updatedAt });
    setCloudStatus({ kind: "synced", at: Date.now(), email: session.email });
    void updateCloudProfile(session, state.playerName || "Ally", state.character || "ace");
    return true;
  };

  const restoreCloud = async (cloud: CloudSaveRow, cloudHash: string) => {
    setBusy(true);
    try {
      const res = await api.importSave({ save: cloud.state as unknown as Save });
      queryClient.setQueryData(["save"], (old: { save: Save | null; guest: boolean } | undefined) =>
        old ? { ...old, save: res.save } : { save: res.save, guest: false });
      void queryClient.invalidateQueries({ queryKey: ["save"] });
      lastUploadedHashRef.current = cloudHash;
      writeSyncMeta({ lastSyncedHash: cloudHash, cloudUpdatedAt: cloud.updatedAt });
      const session = await ensureCloudSession();
      setCloudStatus({ kind: "synced", at: Date.now(), email: session?.email ?? null });
      setConflict(null);
      onNotice(res.save.flags.epochWipeNotice
        ? EPOCH_WIPE_NOTICE
        : "Cloud save restored on this device — collection, deck, tokens, and progress are as you left them.");
    } catch (e) {
      onNotice(e instanceof Error ? e.message : "Couldn't restore the cloud save — this device's save is untouched.");
    } finally {
      setBusy(false);
    }
  };

  // Boot reconciliation, once the local save has loaded.
  useEffect(() => {
    void loadArtManifest();
    if (!saveLoaded || blocked || bootTriedRef.current) return;
    bootTriedRef.current = true;
    void (async () => {
      const session = await ensureCloudSession();
      const authNotice = getCloudAuthNotice();
      if (authNotice) onNotice(authNotice);
      if (!session) { setCloudStatus({ kind: "offline" }); bootDoneRef.current = true; return; }
      const cloud = await fetchCloudSave(session);
      if (cloud === "error") { setCloudStatus({ kind: "offline" }); bootDoneRef.current = true; return; }
      const local = saveRef.current;
      if (!cloud) {
        // First sync: upload the current local save verbatim.
        if (local) await uploadSave(local);
        else setCloudStatus({ kind: "synced", at: Date.now(), email: session.email });
        bootDoneRef.current = true;
        return;
      }
      const cloudHash = saveHash(cloud.state);
      if (epochOf(cloud.state) < CURRENT_EPOCH) {
        // Pre-rebuild cloud save: never prompt to restore it and never
        // resurrect its progress. With a local save, the local
        // (wiped/current) save wins and is uploaded over the cloud.
        // With no local save, import the cloud save through
        // api.importSave, which wipes it to a fresh start keeping
        // character/name identity — no conflict modal — then upload
        // the wiped save over the old cloud progress. The App-level
        // epoch-wipe banner shows the fresh-start notice.
        if (local) {
          await uploadSave(local);
        } else {
          try {
            const res = await api.importSave({ save: cloud.state as unknown as Save });
            queryClient.setQueryData(["save"], (old: { save: Save | null; guest: boolean } | undefined) =>
              old ? { ...old, save: res.save } : { save: res.save, guest: false });
            void queryClient.invalidateQueries({ queryKey: ["save"] });
            await uploadSave(res.save);
            if (!res.save.flags.epochWipeNotice) onNotice(EPOCH_WIPE_NOTICE);
          } catch {
            // Treat the old cloud save as no cloud save: fresh start
            // here, and the new local save uploads once it exists.
            setCloudStatus({ kind: "synced", at: Date.now(), email: session.email });
          }
        }
        bootDoneRef.current = true;
        return;
      }
      if (!local) {
        // Cloud save exists but this device has none: offer restore.
        lastUploadedHashRef.current = cloudHash;
        setConflict({ cloud, cloudHash });
        setCloudStatus({ kind: "conflict" });
        bootDoneRef.current = true;
        return;
      }
      const localHash = saveHash(local);
      const meta = readSyncMeta();
      // If this device is strictly ahead of the cloud on progress
      // (wins, packs opened, collection) and behind on nothing, the
      // cloud copy is simply stale — upload, never prompt to revert
      // recorded progress (a Fern win + reward once looked lost this
      // way). The server also refuses win-regressing restores.
      const cloudState = cloud.state as Partial<Save>;
      const progressOf = (s: Partial<Save>) => [
        s.totalWins ?? 0, s.totalLosses ?? 0, s.memberWins ?? 0, s.masterWins ?? 0, s.packsOpened ?? 0,
        s.collection ? Object.values(s.collection).reduce((a, b) => a + (b as number), 0) : 0,
      ];
      const lp = progressOf(local);
      const cp = progressOf(cloudState);
      const localAhead = lp.every((v, i) => v >= (cp[i] ?? 0)) && lp.some((v, i) => v > (cp[i] ?? 0));
      if (localHash === cloudHash) {
        lastUploadedHashRef.current = localHash;
        writeSyncMeta({ lastSyncedHash: localHash, cloudUpdatedAt: cloud.updatedAt });
        setCloudStatus({ kind: "synced", at: Date.now(), email: session.email });
      } else if (meta && cloudHash === meta.lastSyncedHash) {
        await uploadSave(saveRef.current ?? local); // only this device changed
      } else if (localAhead) {
        await uploadSave(saveRef.current ?? local); // cloud is stale; device wins
      } else {
        // Cloud changed since last sync (or first meeting with an
        // existing cloud save): the player decides, never silent.
        setConflict({ cloud, cloudHash });
        setCloudStatus({ kind: "conflict" });
      }
      bootDoneRef.current = true;
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [saveLoaded, blocked]);

  // Debounced upload whenever the local save changes after boot.
  useEffect(() => {
    if (!save || blocked || conflict) return;
    const hash = saveHash(save);
    if (hash === lastUploadedHashRef.current) return;
    const timer = setTimeout(() => {
      if (!bootDoneRef.current || conflictRef.current) return;
      const current = saveRef.current;
      if (current && saveHash(current) !== lastUploadedHashRef.current) void uploadSave(current);
    }, 2500);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [save, blocked, conflict]);

  // Custom-art reconcile: back up local uploads missing from the cloud,
  // restore cloud uploads missing locally (new device). Once per boot.
  useEffect(() => {
    if (!artList || artReconciledRef.current) return;
    artReconciledRef.current = true;
    void (async () => {
      const session = await ensureCloudSession();
      if (!session) return;
      const cloudRows = await fetchCloudArtRows(session);
      const cloudIds = new Set(cloudRows.map((r) => r.card_id));
      const localIds = new Set(artList.entries.map((e) => e.cardId));
      for (const entry of artList.entries) {
        if (cloudIds.has(entry.cardId)) continue;
        try {
          const res = await fetch(entry.url);
          if (!res.ok) continue;
          const blob = await res.blob();
          const dataBase64 = await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(String(reader.result ?? "").split(",")[1] ?? "");
            reader.onerror = () => reject(new Error("read failed"));
            reader.readAsDataURL(blob);
          });
          await backupCustomArtToCloud({
            cardIds: [entry.cardId], dataBase64,
            mimeType: entry.contentType,
            fit: entry.fit, zoom: entry.zoom, panX: entry.panX, panY: entry.panY,
          });
        } catch { /* retry next boot */ }
      }
      let restored = 0;
      for (const row of cloudRows) {
        if (localIds.has(row.card_id) || !CARDS.some((c) => c.id === row.card_id)) continue;
        try {
          const url = await signedUserArtUrl(session, row.storage_path);
          if (!url) continue;
          const res = await fetch(url);
          if (!res.ok) continue;
          const blob = await res.blob();
          const mimeType = (["image/png", "image/jpeg", "image/webp", "image/gif"].includes(blob.type)
            ? blob.type : "image/webp") as "image/png" | "image/jpeg" | "image/webp" | "image/gif";
          const dataBase64 = await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(String(reader.result ?? "").split(",")[1] ?? "");
            reader.onerror = () => reject(new Error("read failed"));
            reader.readAsDataURL(blob);
          });
          if (!dataBase64 || dataBase64.length > 4_200_000) continue;
          await api.setCustomArt({
            cardIds: [row.card_id], dataBase64, mimeType,
            fit: row.fit, zoom: Math.min(3, Math.max(1, Number(row.zoom) || 1)),
            panX: Math.min(100, Math.max(0, Number(row.pan_x) || 50)),
            panY: Math.min(100, Math.max(0, Number(row.pan_y) || 50)),
          });
          restored += 1;
        } catch { /* local art untouched */ }
      }
      if (restored > 0) {
        void queryClient.invalidateQueries({ queryKey: CUSTOM_ART_QUERY_KEY });
        onNotice(`Restored ${restored} custom card art upload${restored === 1 ? "" : "s"} from your cloud backup.`);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [artList]);

  if (!conflict || epochOf(conflict.cloud.state) < CURRENT_EPOCH) return null;
  const cloudState = conflict.cloud.state as Partial<Save>;
  const cloudCards = cloudState.collection
    ? Object.values(cloudState.collection).reduce((a, b) => a + (b as number), 0) : 0;
  const localCards = save ? Object.values(save.collection).reduce((a, b) => a + b, 0) : 0;
  const cloudWhen = new Date(conflict.cloud.updatedAt).toLocaleString([], {
    weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit",
  });
  return (
    <Modal title="Cloud save found" onClose={() => undefined} hideClose>
      <p className="text-sm leading-relaxed">
        {save
          ? "Your cloud save and this device's save have both changed since they last synced. Pick which one to keep — the other will be replaced."
          : "A cloud save exists for your account, but this device has no save yet. Restore it, or start fresh here (starting fresh replaces the cloud save once you play)."}
      </p>
      <div className="mt-3 grid gap-2 text-sm font-bold">
        <div className="rounded-lg border-[3px] border-[#1b2340] bg-white/70 p-3">
          ☁ Cloud — {cloudState.playerName || "Ally"}, updated {cloudWhen}
          <div className="font-normal">{cloudCards} cards · {conflict.cloud.tokens} Duel Tokens · {cloudState.totalWins ?? 0} duel wins{cloudState.medal ? " · Grove Medal" : ""}</div>
        </div>
        {save && (
          <div className="rounded-lg border-[3px] border-[#1b2340] bg-white/70 p-3">
            This device — {save.playerName || "Ally"}
            <div className="font-normal">{localCards} cards · {save.currency} Duel Tokens · {save.totalWins} duel wins{save.medal ? " · Grove Medal" : ""}</div>
          </div>
        )}
      </div>
      <div className="mt-4 flex gap-2">
        <button type="button" className={`gbc-btn flex-1${save ? "" : " gbc-btn-primary"}`} disabled={busy}
          onClick={() => void restoreCloud(conflict.cloud, conflict.cloudHash)}>
          Use cloud save
        </button>
        <button type="button" className={`gbc-btn flex-1${save ? " gbc-btn-primary" : ""}`} disabled={busy}
          onClick={() => {
            setConflict(null);
            if (saveRef.current) void uploadSave(saveRef.current);
            else setCloudStatus({ kind: "synced", at: Date.now(), email: null });
          }}>
          {save ? "Keep this device" : "Start fresh here"}
        </button>
      </div>
    </Modal>
  );
}

// Save export/import code: move a save between the Muse build, this
// standalone build, or browsers without an account. The code is the
// save JSON, base64url-encoded with a prefix — anyone holding it can
// import that save, so treat it like a password for your progress.
function encodeSaveCode(save: Save): string {
  const bytes = new TextEncoder().encode(JSON.stringify(save));
  let binary = "";
  for (const b of bytes) binary += String.fromCharCode(b);
  return "MCC1." + btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function decodeSaveCode(code: string): Save {
  const trimmed = code.trim();
  if (!trimmed.startsWith("MCC1.")) throw new Error("That doesn't look like a Creatures of Aeldermark save code (it should start with MCC1.).");
  const b64 = trimmed.slice(5).replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(b64);
  const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
  const parsed = JSON.parse(new TextDecoder().decode(bytes)) as Save;
  if (!parsed || typeof parsed !== "object" || !("collection" in parsed) || !("starter" in parsed)) {
    throw new Error("That save code couldn't be read — nothing was changed.");
  }
  return parsed;
}

function SaveTransferSection() {
  const queryClient = useQueryClient();
  const [code, setCode] = useState("");
  const [importText, setImportText] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const exportCode = async () => {
    setBusy(true);
    try {
      const { save } = await api.getSave({});
      if (!save) { setMessage("No saved game on this device yet — start playing first, then export."); return; }
      const text = encodeSaveCode(save);
      setCode(text);
      try {
        await navigator.clipboard.writeText(text);
        setMessage("Save code copied to your clipboard. Paste it into Help → Import on the other device/build.");
      } catch {
        setMessage("Save code ready below — copy it and paste it into Help → Import on the other device/build.");
      }
    } catch (e) {
      setMessage(e instanceof Error ? e.message : String(e));
    } finally { setBusy(false); }
  };
  const importCode = async () => {
    setBusy(true);
    try {
      const save = decodeSaveCode(importText);
      const res = await api.importSave({ save, force: true });
      queryClient.setQueryData(["save"], (old: { save: Save | null; guest: boolean } | undefined) =>
        old ? { ...old, save: res.save } : { save: res.save, guest: false });
      void queryClient.invalidateQueries({ queryKey: ["save"] });
      setMessage(res.save.flags.epochWipeNotice
        ? `${EPOCH_WIPE_NOTICE} (Imported as ${res.save.playerName || "Ally"}.)`
        : `Save imported: ${res.save.playerName || "Ally"}, ${Object.values(res.save.collection).reduce((a, b) => a + b, 0)} cards, ${res.save.currency} Duel Tokens. Head back to town to continue.`);
      setImportText("");
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "That save code couldn't be imported — nothing was changed.");
    } finally { setBusy(false); }
  };
  return (
    <div className="mt-4 border-t-[3px] border-dashed border-[#1b2340]/40 pt-3">
      <h3 className="gbc-title text-xs">Move your save (export / import code)</h3>
      <p className="mt-2 text-sm leading-relaxed">
        Export a code here and import it in the other build or browser to move
        your collection, deck, tokens, and progress. Importing replaces this
        device's save — export first if you want a backup. Custom art moves
        via the cloud backup or an Portrait Studio art pack, not this code.
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" className="gbc-btn" disabled={busy} onClick={() => void exportCode()}>
          {busy ? "Working…" : "Export save code"}
        </button>
      </div>
      {code && (
        <label className="mt-3 block text-sm font-black">
          Your save code
          <textarea readOnly value={code} rows={4} onFocus={(e) => e.target.select()}
            className="mt-1 w-full rounded-lg border-[3px] border-[#1b2340] bg-white px-3 py-2 text-xs font-bold" />
        </label>
      )}
      <label className="mt-3 block text-sm font-black">
        Import a save code
        <textarea value={importText} onChange={(e) => setImportText(e.target.value)} rows={4}
          placeholder="MCC1.…" aria-label="Paste a save code to import"
          className="mt-1 w-full rounded-lg border-[3px] border-[#1b2340] bg-white px-3 py-2 text-xs font-bold" />
      </label>
      <button type="button" className="gbc-btn gbc-btn-primary mt-2" disabled={busy || !importText.trim()}
        onClick={() => void importCode()}>
        {busy ? "Working…" : "Import save (replaces this device's save)"}
      </button>
      {message && <p className="mt-2 text-sm font-bold" role="status">{message}</p>}
    </div>
  );
}

// Cloud status + optional email upgrade, shown in Help (Master Aldric's Hall).
function CloudSaveSection() {
  const status = useCloudStatus();
  const authNotice = useCloudAuthNotice();
  const session = currentCloudSession();
  const accountEmail = status.kind === "synced" && status.email ? status.email : session?.email ?? null;
  const pendingEmail = !accountEmail ? session?.pendingEmail ?? null : null;
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const statusLine =
    status.kind === "synced"
      ? `Cloud save: synced ${new Date(status.at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}${accountEmail ? ` · account: ${accountEmail}` : pendingEmail ? ` · confirmation pending for ${pendingEmail}` : " · guest account"}`
      : status.kind === "conflict"
        ? "Cloud save: waiting for you to pick which save to keep."
        : status.kind === "offline"
          ? "Cloud save: offline — playing on this device's save. It will sync when the cloud is reachable."
          : "Cloud save: connecting…";
  const link = async () => {
    const trimmed = email.trim();
    if (!trimmed || !trimmed.includes("@")) { setMessage("Enter a valid email address first."); return; }
    setBusy(true);
    const res = await linkEmailToCloudAccount(trimmed);
    setMessage(res.message);
    setBusy(false);
  };
  const signIn = async () => {
    const trimmed = email.trim();
    if (!trimmed || !trimmed.includes("@")) { setMessage("Enter a valid email address first."); return; }
    setBusy(true);
    const res = await requestEmailSignIn(trimmed);
    setMessage(res.message);
    setBusy(false);
  };
  return (
    <section className="gbc-box mt-3 p-4" aria-label="Cloud save">
      <h2 className="gbc-title text-sm">Cloud save &amp; card art</h2>
      <p className="mt-2 text-sm font-black" role="status">{statusLine}</p>
      {authNotice && <p className="mt-2 text-sm font-bold" role="alert">{authNotice}</p>}
      {pendingEmail && (
        <p className="mt-2 text-sm font-bold" role="status">
          Confirmation pending for {pendingEmail} — click the link in that email to finish linking.
          Didn't get it? Wait a minute, check spam, then use Link email again.
        </p>
      )}
      <p className="mt-2 text-sm leading-relaxed">
        Card art loads from the cloud (Supabase) so the game starts lighter; if you're
        offline a placeholder stands in and the game stays playable. Your save syncs to a
        guest cloud account automatically — no signup. This device's save always comes
        first: if the cloud is unreachable, you keep playing and it syncs later.
      </p>
      <p className="mt-2 text-sm leading-relaxed">
        A guest account lives in this browser — clearing browser data before linking an
        email would orphan the cloud copy (this device's save is separate and stays).
        Link an email to make the same account recoverable on another device; your
        save carries over, nothing resets.
      </p>
      {accountEmail ? (
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <p className="text-sm font-bold">Signed in: {accountEmail}</p>
          <button type="button" className="gbc-btn" onClick={() => { signOutCloud(); setMessage("Signed out of the cloud account. This device's saves stay put, keyed per account; reload to continue as a guest."); }}>
            Sign out
          </button>
        </div>
      ) : (
        <div className="mt-3 flex flex-wrap gap-2">
          <label className="min-w-[220px] flex-1 text-sm font-black">
            Email for account recovery
            <input
              type="email" value={email} onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com" autoComplete="email"
              className="mt-1 w-full rounded-lg border-[3px] border-[#1b2340] bg-white px-3 py-2 text-sm font-bold"
            />
          </label>
          <button type="button" className="gbc-btn gbc-btn-primary self-end" disabled={busy} onClick={() => void link()}>
            {busy ? "Sending…" : "Link email"}
          </button>
          <button type="button" className="gbc-btn self-end" disabled={busy} onClick={() => void signIn()}>
            {busy ? "Sending…" : "Sign in with email"}
          </button>
        </div>
      )}
      <p className="mt-2 text-sm leading-relaxed">
        Moving from the Muse version? If you linked an email there, use
        “Sign in with email” above with the same address — you'll return here
        signed in and your cloud save will be offered for restore. Otherwise
        use the save code below.
      </p>
      <SaveTransferSection />
      {message && <p className="mt-2 text-sm font-bold" role="status">{message}</p>}
    </section>
  );
}

function Modal({ title, children, onClose, hideClose = false }: {
  title: string; children: React.ReactNode; onClose: () => void; hideClose?: boolean;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center p-3 sm:items-center" style={{ background: "rgba(10,10,30,.65)" }}
      role="dialog" aria-modal="true" aria-label={title}>
      <div className="gbc-box max-h-[88vh] w-full max-w-lg overflow-y-auto p-4">
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 className="gbc-title text-base">{title}</h2>
          {!hideClose && (
            <button type="button" aria-label="Close" className="gbc-btn" style={{ padding: "2px 12px", minHeight: 36 }} onClick={onClose}>✕</button>
          )}
        </div>
        {children}
      </div>
    </div>
  );
}

// Reagent attached to a creature in play, as type pips. Special Reagent is
// labeled by name (its pip alone doesn't say which card it is), and an
// empty stack says so — "no Reagent" is exactly what distinguishes two
// copies of the same creature on a Bench.
function AttachedReagent({ ip, pipSize = 16, specialFull = false, emptyLabel = "No Reagent attached" }: {
  ip: InPlay; pipSize?: number; specialFull?: boolean; emptyLabel?: string;
}) {
  if (ip.reagent.length === 0) {
    return <span className="text-[11px] font-bold" style={{ color: "#6b6b7d" }}>{emptyLabel}</span>;
  }
  return (
    <span className="inline-flex flex-wrap items-center gap-1">
      <span className="text-[11px] font-black">×{ip.reagent.length}</span>
      {ip.reagent.map((e) => {
        const d = cardDef(e.cardId);
        const provides = d.provides ?? [];
        const pipType = (provides.length === 1 ? provides[0] : "Mundane") as Family;
        const special = d.sub === "Special Reagent";
        return (
          <span key={e.uid} className="inline-flex items-center gap-0.5" title={d.name}>
            <ReagentPip type={pipType} size={pipSize} />
            {special && (
              <span className="text-[10px] font-black" style={{ color: "#7a5b00" }}>
                {specialFull ? d.name : d.name.replace(" Reagent", "")} ★
              </span>
            )}
          </span>
        );
      })}
    </span>
  );
}

function inPlaySummary(ip: InPlay, position: string): string {
  const d = defOf(ip);
  const reagentNames = ip.reagent.map((e) => cardDef(e.cardId).name);
  return [
    `${d.name}, ${position}`,
    `${remainingHp(ip)} of ${maxHp(ip)} HP${ip.damage > 0 ? ` (${ip.damage} damage taken)` : ""}`,
    ip.reagent.length ? `${ip.reagent.length} Reagent attached: ${reagentNames.join(", ")}` : "no Reagent attached",
    ip.statuses.length ? `Special Conditions: ${ip.statuses.join(", ")}` : "",
    ip.gear ? `Gear: ${cardDef(ip.gear.cardId).name}` : "",
    d.prize >= 2 ? `worth ${d.prize} Prize cards` : "",
  ].filter(Boolean).join("; ");
}

// One selectable creature in play: artwork, position, HP bar, Reagent,
// conditions, Gear, and Prize value — enough to tell two copies of the
// same creature apart at a glance.
function InPlayChoiceRow({ opt, selected, onPreview }: {
  opt: ChoiceOption; selected: boolean; onPreview: () => void;
}) {
  const info = opt.inPlay as { ip: InPlay; position: string };
  const ip = info.ip;
  const d = defOf(ip);
  return (
    <button type="button" aria-label={inPlaySummary(ip, info.position)} aria-pressed={selected}
      onClick={onPreview}
      style={{
        width: "100%", textAlign: "left", cursor: "pointer", padding: 8, flexShrink: 0,
        display: "flex", gap: 10, alignItems: "flex-start",
        background: selected ? "linear-gradient(180deg,#fff3b0,#ffe873)" : "linear-gradient(180deg,#fffdf2,#fdf6df)",
        border: selected ? "4px solid #d90429" : "3px solid #1b2340",
        borderRadius: 10, boxShadow: selected ? "3px 3px 0 #d90429" : "3px 3px 0 rgba(10,16,40,.4)",
        color: "#1b2340",
      }}>
      <span style={{
        flex: "0 0 auto", border: "2px solid #1b2340", borderRadius: 8, overflow: "hidden",
        background: "linear-gradient(180deg,#bfe6f7,#e8f7d8)", lineHeight: 0,
      }}>
        <CreatureArt cardId={d.id} size={62} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] font-black leading-tight">{d.name}</span>
        <span className="mt-0.5 flex flex-wrap items-center gap-1.5">
          <span className="rounded px-1.5 py-0.5 text-[11px] font-black" style={{ background: "#1b2340", color: "#fdf6df" }}>
            {info.position}
          </span>
          {d.prize >= 2 && (
            <span className="rounded px-1.5 py-0.5 text-[11px] font-black" style={{ background: "#ffd60a", color: "#1b2340", border: "2px solid #1b2340" }}>
              {d.prize} Prizes
            </span>
          )}
          {opt.sub && (
            <span className="rounded px-1.5 py-0.5 text-[11px] font-black" style={{ background: "#d90429", color: "#fff" }}>
              {opt.sub}
            </span>
          )}
        </span>
        <span className="block text-xs font-bold" style={{ color: "#4a4a63" }}>
          {d.sub}{d.type ? ` · ${d.type}` : ""}{abilityNamesOf(d).length ? ` · ★ ${abilityNamesOf(d).join(" · ★ ")}` : ""}{d.crystal ? " · Crystal" : ""}
        </span>
        <span className="mt-1 block"><HpBar ip={ip} /></span>
        <span className="mt-1 flex flex-wrap items-center gap-1.5">
          <span className="text-xs font-black">Reagent</span>
          <AttachedReagent ip={ip} pipSize={18} specialFull />
        </span>
        {(ip.statuses.length > 0 || ip.gear || ip.shield > 0) && (
          <span className="mt-1 flex flex-wrap items-center gap-1.5">
            {ip.statuses.map((st) => (
              <span key={st} className="rounded px-1.5 py-0.5 text-[11px] font-black" style={{ background: "#9d0208", color: "#fff" }}>{st}</span>
            ))}
            {ip.gear && (
              <span className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-black" style={{ background: "#e8e3d3", color: "#1b2340", border: "2px solid #1b2340" }}>
                <PixelIcon kind="gear" size={12} /> {cardDef(ip.gear.cardId).name}
              </span>
            )}
            {ip.shield > 0 && (
              <span className="rounded px-1.5 py-0.5 text-[11px] font-black" style={{ background: "#4361ee", color: "#fff" }}>
                Shield −{ip.shield} damage
              </span>
            )}
          </span>
        )}
        {selected && (
          <span className="mt-1 block text-xs font-black" style={{ color: "#d90429" }}>
            ✓ Previewing — highlighted on the board. Tap Confirm below to choose it.
          </span>
        )}
      </span>
    </button>
  );
}

function ChoiceModal({ request, onCancel, onPreview }: {
  request: ChoiceRequest; onCancel: () => void; onPreview?: (uid: string | null) => void;
}) {
  const [selected, setSelected] = useState<string[]>([]);
  const [previewKey, setPreviewKey] = useState<string | null>(null);
  const multi = (request.multiCount ?? 1) > 1;
  // Choosing a creature in play is preview-then-confirm: a click/tap
  // only highlights it (on the board too), so scrolling or a stray tap
  // can never commit the wrong copy. Selection is click-only — hover
  // and keyboard focus never change the preview (focus just shows its
  // outline; Enter/Space activates like a click).
  const previewMode = !multi && request.options.some((o) => o.inPlay);
  const previewRef = useRef(onPreview);
  previewRef.current = onPreview;
  useEffect(() => () => previewRef.current?.(null), []);
  const setPreview = (key: string) => {
    setPreviewKey(key);
    const opt = request.options.find((o) => o.key === key);
    previewRef.current?.(opt?.inPlay?.ip.uid ?? null);
  };
  const previewOpt = request.options.find((o) => o.key === previewKey);
  const toggle = (key: string) => {
    if (!multi) { request.onPick([key]); return; }
    setSelected((prev) => prev.includes(key) ? prev.filter((k) => k !== key)
      : prev.length < (request.multiCount ?? 1) ? [...prev, key] : prev);
  };

  if (previewMode) {
    return (
      <div className="fixed inset-0 z-50 flex items-end justify-center"
        style={{ background: "rgba(10,10,30,.38)" }}
        role="dialog" aria-modal="true" aria-label={request.title}>
        <div className="gbc-box flex max-h-[74vh] w-full max-w-2xl flex-col px-4 pt-4 pb-safe"
          style={{ borderBottomLeftRadius: 0, borderBottomRightRadius: 0 }}>
          <div className="mb-1 flex items-start justify-between gap-2">
            <h2 className="gbc-title text-base leading-snug">{request.title}</h2>
            {!request.mandatory && (
              <button type="button" aria-label="Cancel choice" className="gbc-btn" style={{ padding: "2px 12px", minHeight: 36 }} onClick={onCancel}>✕</button>
            )}
          </div>
          <p className="mb-2 text-[13px] font-bold leading-snug">
            {request.hint ? `${request.hint} ` : ""}
            Tap a creature to preview it — it highlights on the board so you can check its HP and Reagent.
            Nothing is chosen until you tap Confirm.
          </p>
          {request.options.length === 0 && <p className="text-sm font-bold">No valid choices.</p>}
          <div className="flex min-h-0 flex-col gap-2 overflow-y-auto pr-1 sm:grid sm:grid-cols-2">
            {request.options.map((opt) => opt.inPlay ? (
              <InPlayChoiceRow key={opt.key} opt={opt} selected={previewKey === opt.key}
                onPreview={() => setPreview(opt.key)} />
            ) : (
              <button key={opt.key} type="button" aria-label={opt.label} aria-pressed={previewKey === opt.key}
                onClick={() => setPreview(opt.key)}
                className="gbc-btn" style={{
                  textAlign: "left", minHeight: 56, flexShrink: 0,
                  border: previewKey === opt.key ? "4px solid #d90429" : undefined,
                  background: previewKey === opt.key ? "linear-gradient(180deg,#fff3b0,#ffe873)" : undefined,
                }}>
                {opt.label}
                {opt.sub && <span className="block text-xs normal-case">{opt.sub}</span>}
              </button>
            ))}
          </div>
          <div className="mb-3 mt-3 flex gap-2">
            {!request.mandatory && (
              <button type="button" className="gbc-btn flex-1" onClick={onCancel}>Cancel</button>
            )}
            <button type="button" className="gbc-btn gbc-btn-primary flex-[2] text-base"
              disabled={!previewOpt}
              aria-label={previewOpt ? `Confirm ${previewOpt.inPlay ? inPlaySummary(previewOpt.inPlay.ip, previewOpt.inPlay.position) : previewOpt.label}` : "Confirm choice"}
              onClick={() => previewOpt && request.onPick([previewOpt.key])}>
              {previewOpt
                ? `Confirm — ${previewOpt.label}${previewOpt.inPlay ? ` (${previewOpt.inPlay.position})` : ""}`
                : "Tap a creature above first"}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <Modal title={request.title} onClose={onCancel} hideClose={request.mandatory}>
      {request.hint && <p className="mb-2 text-[13px] font-bold leading-snug">{request.hint}</p>}
      {multi && <p className="mb-2 text-sm font-bold">Choose {request.multiCount} ({selected.length} selected)</p>}
      {request.options.length === 0 && <p className="text-sm">No valid choices.</p>}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {request.options.map((opt) => (
          <button key={opt.key} type="button" aria-label={opt.label} aria-pressed={selected.includes(opt.key)}
            onClick={() => toggle(opt.key)}
            style={{
              textAlign: "left", border: selected.includes(opt.key) ? "4px solid #d90429" : "3px solid transparent",
              borderRadius: 12, padding: 0, background: "transparent", cursor: "pointer",
            }}>
            {opt.cardId ? <CardFace cardId={opt.cardId} compact /> : (
              <span className="gbc-box block p-3">
                <span className="block font-black">{opt.label}</span>
                {opt.sub && <span className="block text-xs">{opt.sub}</span>}
              </span>
            )}
            {opt.cardId && opt.sub && <span className="block px-1 text-xs font-bold" style={{ color: "#1b2340" }}>{opt.sub}</span>}
          </button>
        ))}
      </div>
      <div className="mt-4 flex gap-2">
        {!request.mandatory && (
          <button type="button" className="gbc-btn flex-1" onClick={onCancel}>Cancel</button>
        )}
        {multi && (
          <button type="button" className="gbc-btn gbc-btn-primary flex-[2]"
            disabled={selected.length !== request.multiCount}
            onClick={() => request.onPick(selected)}>
            Confirm choices
          </button>
        )}
      </div>
    </Modal>
  );
}

// ---------------- Title / Starter ----------------

function TitleScreen({ save, guest, loading, onContinue, onNew, onHelp }: {
  save: Save | null; guest: boolean; loading: boolean; onContinue: () => void; onNew: () => void; onHelp: () => void;
}) {
  return (
    <div className="pt-4">
      <div className="gbc-screen relative overflow-hidden p-4 text-center sm:p-6">
        {/* pixel sun + clouds */}
        <svg viewBox="0 0 320 60" className="pointer-events-none absolute left-0 top-0 w-full" aria-hidden="true" style={{ imageRendering: "pixelated" }}>
          <circle cx="286" cy="20" r="13" fill="#ffd60a" stroke="#1b2340" strokeWidth="2.5" />
          <circle cx="286" cy="20" r="8" fill="#ffe873" />
          <g fill="#ffffff" stroke="#1b2340" strokeWidth="2">
            <rect x="10" y="16" width="36" height="11" rx="5" /><rect x="20" y="9" width="20" height="11" rx="5" />
            <rect x="246" y="38" width="34" height="10" rx="5" /><rect x="255" y="32" width="18" height="10" rx="5" />
          </g>
        </svg>
        <div className="gbc-title relative text-xs" style={{ color: "#1b2340" }}>A fan-made prototype</div>
        <h1 className="gbc-title relative mt-2" style={{ fontSize: "clamp(28px,7vw,46px)", lineHeight: 1.12, color: "#ffd60a", textShadow: "3px 3px 0 #1b2340, -1px -1px 0 #1b2340, 1px -1px 0 #1b2340, -1px 1px 0 #1b2340" }}>
          Creatures of<br />Aeldermark
        </h1>
        <div className="gbc-title relative mt-1 text-sm tracking-widest" style={{ color: "#1b2340" }}>Trading Card Game</div>
        <p className="mx-auto mt-2 max-w-md text-sm font-bold" style={{ color: "#26330a" }}>
          The Trading Card Game adventure: wake up at home, learn from Master Aldric, pick a starter deck — Deep Sea Serpent, Ancient Wyrm, or Elder Reaper — then walk Kingsport and duel with today's Ascension Rising Alpha creature.
        </p>
        <div className="relative mt-3 grid grid-cols-3 items-end justify-center gap-1 sm:gap-2">
          {STARTERS.map((s, i) => {
            const headlineId = s.deck.find((id) => cardDef(id).name === s.headline) ?? (s.deck[0] as string);
            return (
              <div key={s.key} className={i === 1 ? "gbc-bob" : ""}>
                <div className="flex justify-center">
                  <CreatureArt cardId={headlineId} size={60} />
                </div>
                <div className="mt-1 inline-block rounded-md border-2 border-[#1b2340] bg-[#fdf6df] px-1 text-[10px] font-black leading-tight sm:text-[11px]" style={{ color: "#1b2340" }}>
                  {s.headline}
                </div>
              </div>
            );
          })}
        </div>
        <div className="relative mt-2 hidden items-end justify-center gap-3 sm:flex" aria-hidden="true">
          <PixelTree size={40} />
          <DuelistSprite character={save?.character || "ace"} size={44} label="" />
          <PixelTree size={34} apples={false} />
        </div>
      </div>
      {guest && (
        <p className="gbc-box mt-3 px-3 py-2 text-center text-sm font-bold" role="status">
          You're playing as a guest — your save lives in this browser and syncs to a guest cloud account. Link an email in Help to keep it across devices.
        </p>
      )}
      <div className="mt-3 grid gap-2">
        {save && (
          <button type="button" className="gbc-btn gbc-btn-primary text-lg" onClick={onContinue}>
            <span className="inline-flex items-center gap-2">
              ▶ Continue{save.playerName ? ` as ${save.playerName}` : ""}
              {(save.flags.story ?? 6) < 6
                ? ` — ${objectiveFor(save.flags.story ?? 1).replace("Objective: ", "")}`
                : <> — {save.totalWins} win{save.totalWins === 1 ? "" : "s"}{save.medal && <><PixelIcon kind="medal" size={22} /> Grove Medal</>}{save.harborMedal && <><PixelIcon kind="medal" size={22} /> Tide Medal</>}{save.stillfistMedal && <><PixelIcon kind="medal" size={22} /> Open Palm Medal</>}{save.emberMedal && <><PixelIcon kind="medal" size={22} /> Updraft Medal</>}{save.emberMedal
                    ? " — the column is warm and Ashenmere Heights is yours"
                    : save.stillfistMedal
                      ? " — Captain June's lift at the Warhaven dock rises to Ashenmere Heights"
                      : save.medal && save.harborMedal
                        ? " — both island medals! Captain June's ferry sails to Warhaven Sanctuary"
                        : save.medal
                          ? " — walk to the Oreholm Harbour for the Tide Medal"
                          : " — earn the Grove Medal, then walk to Oreholm Harbour for the Tide Medal"}</>}
            </span>
          </button>
        )}
        <button type="button" className="gbc-btn text-lg" disabled={loading} onClick={onNew}>
          {loading ? "Loading…" : "New Game"}
        </button>
        <button type="button" className="gbc-btn" onClick={onHelp}>How to Play</button>
      </div>
      <p className="mt-4 text-center text-xs font-bold text-white/85">
        Unofficial fan prototype. Every card ships with generated art — creature, Duelists, and Reagent, gold chases in gold/rainbow — and every card can take your own art in the Portrait Studio. No official card scans or sprites are bundled.
      </p>
    </div>
  );
}

function StarterScreen({ onChoose, busy, onBack, playerName, character }: {
  onChoose: (key: string) => void; busy: boolean; onBack?: () => void;
  playerName?: string; character?: string;
}) {
  const [picked, setPicked] = useState<string | null>(null);
  const starter = STARTERS.find((s) => s.key === picked);
  return (
    <div className="pt-2">
      <DialogueBox speaker="Master Aldric" npc="professor" text={`Now, ${playerName || "Ally"} — your very own deck. Three starter decks, the Kingsport starter trio: Deep Sea Serpent, Ancient Wyrm, or Elder Reaper. They're fairly weak to start, with fewer copies of the big cards — win booster packs from Fern, Milo, and the club to strengthen whichever you pick. You can rebuild it any time in the Deck Atelier, or at the PC in your bedroom.`} />
      {character && (
        <div className="mt-3 flex items-center gap-2">
          <DuelistSprite character={character} size={40} label="Your duelist" />
          <span className="gbc-box px-2.5 py-1 text-sm font-black">{playerName || characterById(character).name} · {characterById(character).name}</span>
        </div>
      )}
      <div className="mt-4 grid gap-3 sm:grid-cols-3">
        {STARTERS.map((s) => {
          const headlineId = s.deck.find((id) => cardDef(id).name === s.headline) ?? (s.deck[0] as string);
          return (
            <button key={s.key} type="button" aria-label={`Inspect ${s.name}`}
              onClick={() => setPicked(s.key)}
              style={{
                textAlign: "left", padding: 0, background: "transparent", cursor: "pointer",
                border: picked === s.key ? "4px solid #ffd60a" : "4px solid transparent", borderRadius: 14,
              }}>
              <CardFace cardId={headlineId} />
              <span className="gbc-box mt-2 block p-3">
                <span className="gbc-title block text-sm">{s.name}</span>
                <span className="mt-1 flex items-center gap-1 text-xs font-black"><ReagentPip type={s.type} size={16} /> {s.type} · 60 cards · starter strength</span>
                <span className="mt-1 block text-xs leading-relaxed">{s.style}</span>
                <span className="mt-1 block text-xs font-bold">Key cards: {s.keyCards.join(", ")}</span>
              </span>
            </button>
          );
        })}
      </div>
      <div className="mt-4 flex gap-2">
        {onBack && <button type="button" className="gbc-btn" onClick={onBack}>Back</button>}
        <button type="button" className="gbc-btn gbc-btn-primary flex-1" disabled={!starter || busy}
          onClick={() => starter && onChoose(starter.key)}>
          {starter ? `Choose the ${starter.name}!` : "Pick a deck above"}
        </button>
      </div>
    </div>
  );
}


// ---------------- Character select ----------------

function CharacterScreen({ mode, initialCharacter, initialName, busy, onConfirm, onSkip, onBack }: {
  mode: "new" | "existing" | "edit";
  initialCharacter: string;
  initialName: string;
  busy: boolean;
  onConfirm: (character: string, playerName: string) => void;
  onSkip?: () => void;
  onBack: () => void;
}) {
  const [picked, setPicked] = useState(initialCharacter);
  const [name, setName] = useState(initialName);
  const character = characterById(picked);
  const displayName = name.trim() || character.name;
  return (
    <div className="pt-2">
      <DialogueBox speaker="Master Aldric" npc="professor" text={
        mode === "existing"
          ? "Ah, there you are! A new journey is starting — bedroom, Mother, my tutorial, then your starter deck. First: who are you, exactly? Pick your duelist and name."
          : mode === "edit"
            ? "The hall mirror! New look, new name, same duelist. Your progress doesn't move an inch."
            : "Welcome to Kingsport! First things first: who are you? Pick your duelist and tell me your name — then you'll wake up at home, talk to your mom, and come see me for a tutorial duel and your starter deck."
      } />
      <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {CHARACTERS.map((c) => (
          <button key={c.id} type="button" aria-label={`Choose ${c.name}: ${c.tagline}`}
            aria-pressed={picked === c.id}
            onClick={() => setPicked(c.id)}
            style={{
              textAlign: "center", padding: 10, cursor: "pointer", borderRadius: 14,
              background: picked === c.id ? "linear-gradient(180deg,#fff3b0,#ffe873)" : "linear-gradient(180deg,#fffdf2,#fdf6df)",
              border: picked === c.id ? "4px solid #d90429" : "3px solid #1b2340",
              boxShadow: picked === c.id ? "3px 3px 0 #d90429" : "3px 3px 0 rgba(10,16,40,.4)",
              color: "#1b2340",
            }}>
            <span className="flex items-end justify-center gap-1">
              <DuelistSprite character={c.id} size={56} label={`${c.name} front`} />
              <DuelistSprite character={c.id} size={36} dir="left" frame={1} label={`${c.name} walking`} />
            </span>
            <span className="gbc-title mt-1 block text-sm">{c.name}</span>
            <span className="mt-1 block text-[11px] font-bold leading-snug">{c.tagline}</span>
            {picked === c.id && <span className="mt-1 block text-xs font-black" style={{ color: "#d90429" }}>✓ Selected</span>}
          </button>
        ))}
      </div>
      <div className="gbc-box mt-4 p-4">
        <label htmlFor="player-name" className="gbc-title block text-sm">Your name</label>
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <DuelistSprite character={picked} size={48} label={`${character.name} preview`} />
          <input
            id="player-name"
            type="text"
            value={name}
            maxLength={12}
            placeholder={character.name}
            autoComplete="off"
            onChange={(e) => setName(e.target.value)}
            className="min-w-[180px] flex-1 rounded-lg px-3 py-2 text-lg font-black"
            style={{ border: "3px solid #1b2340", background: "#fffdf2", color: "#1b2340" }}
          />
        </div>
        <p className="mt-2 text-sm font-bold">
          “Hi, I'm {displayName}! {character.tagline}” — you can change both later at Master Aldric's Hall.
        </p>
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        {mode !== "existing" && (
          <button type="button" className="gbc-btn" onClick={onBack}>Back</button>
        )}
        {onSkip && (
          <button type="button" className="gbc-btn" disabled={busy} onClick={onSkip}>
            Skip for now (Ace · “Duelist”)
          </button>
        )}
        <button type="button" className="gbc-btn gbc-btn-primary flex-1 text-base" disabled={busy}
          onClick={() => onConfirm(picked, displayName)}>
          {mode === "new" ? `That's me — I'm ${displayName}! Wake up at home`
            : mode === "existing" ? `That's me — I'm ${displayName}! Wake up at home`
            : `Save — I'm ${displayName}`}
        </button>
      </div>
    </div>
  );
}

// ---------------- Building interiors ----------------

// ---------------- Master Aldric's Hall (tutorial intro) ----------------

function LabScreen({ save, onStartTutorial, onSkipTutorial, onHelp, onBack }: {
  save: Save;
  onStartTutorial: () => void;
  onSkipTutorial: () => void;
  onHelp: () => void;
  onBack: () => void;
}) {
  const name = save.playerName || "Ally";
  return (
    <div className="pt-2">
      <div className="gbc-screen p-4">
        <h1 className="gbc-title flex items-center justify-center gap-2 text-center text-xl" style={{ color: "#1b2340" }}>
          <PixelIcon kind="flask" size={26} /> Master Aldric's Hall
        </h1>
        <div className="mt-4">
          <DialogueBox speaker="Master Aldric" npc="professor"
            text={`${name}! Your mother said today was the day. Before I hand you a deck of your own, let me teach you how a duel actually works — we'll learn by playing. I'll lend you a simple Ember deck; you bring the enthusiasm.`} />
        </div>
        <div className="gbc-box mt-3 p-4">
          <h2 className="gbc-title text-sm">What the tutorial duel teaches</h2>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm font-bold leading-relaxed">
            <li>The coin toss: who goes first. The first player draws, but can't attack or play a Patron on turn one — and neither player can evolve on their own first turn (unless a card says so).</li>
            <li>Setup: 1 Active creature + up to 5 on the Bench, then 6 Prize cards face-down from the top of your own deck.</li>
            <li>Your turn: draw, Bench Basics, attach 1 Reagent, evolve (from your second turn), play Duelists, use Abilities, then attack.</li>
            <li>Weakness doubles damage — your Ember creature hit my Wild creature for ×2.</li>
            <li>Prize cards: Knock Out a creature, take Prize card(s) from your face-down stack into your hand (1 regular · 2 ex · 3 Ascended). Take all 6 to win — or Knock Out every opposing creature.</li>
          </ul>
          <p className="mt-2 text-sm font-bold">
            After the duel you pick your starter deck: Deep Sea Serpent, Ancient Wyrm, or
            Elder Reaper. Returning duelists can skip straight to the pick.
          </p>
        </div>
        <div className="mt-4 grid gap-2">
          <button type="button" className="gbc-btn gbc-btn-primary text-lg" onClick={onStartTutorial}>
            <span className="inline-flex items-center gap-2"><PixelIcon kind="swords" size={20} /> Start the tutorial duel</span>
          </button>
          <button type="button" className="gbc-btn" onClick={onSkipTutorial}>
            Skip tutorial — straight to starter deck
          </button>
          <div className="flex gap-2">
            <button type="button" className="gbc-btn flex-1" onClick={onHelp}>How to Play</button>
            <button type="button" className="gbc-btn flex-1" onClick={onBack}>← Back to town</button>
          </div>
        </div>
      </div>
    </div>
  );
}

function HouseScreen({ save, go, onEditCharacter, onBack }: {
  save: Save; go: (s: Screen) => void; onEditCharacter: () => void; onBack: () => void;
}) {
  const [rested, setRested] = useState(false);
  const cloudStatus = useCloudStatus();
  const starter = STARTERS.find((st) => st.key === save.starter);
  const unique = Object.values(save.collection).filter((n) => n > 0).length;
  const total = Object.values(save.collection).reduce((a, b) => a + b, 0);
  return (
    <div className="pt-2">
      <div className="gbc-screen p-4">
        <h1 className="gbc-title text-center text-xl" style={{ color: "#1b2340" }}>{save.playerName || "Ally"}'s House</h1>
        <div className="gbc-box mx-auto mt-4 flex max-w-md flex-wrap items-center gap-4 p-4">
          <DuelistSprite character={save.character || "ace"} size={76} label="Your duelist" />
          <div className="min-w-[200px] flex-1">
            <div className="gbc-title text-base">{save.playerName || "Ally"}</div>
            <div className="text-sm font-bold">
              {characterById(save.character || "ace").name} · {starter?.name ?? (save.starter === "none" ? "No deck yet — Master Aldric first!" : "Custom deck")}
              {save.activeTitle ? ` · ${save.activeTitle}` : ""}{save.medal ? " · Grove Medal holder" : ""}{save.harborMedal ? " · Tide Medal holder" : ""}{save.stillfistMedal ? " · Open Palm Medal holder" : ""}{save.emberMedal ? " · Updraft Medal holder" : ""}
            </div>
            <div className="mt-2 grid grid-cols-2 gap-1 text-[13px] font-black">
              <span>{save.totalWins}W–{save.totalLosses}L duels</span>
              <span>{save.packsOpened} packs opened</span>
              <span>{total} cards owned</span>
              <span>{unique} unique printings</span>
              <span>vs Milo: {recordVs(save, "milo")}</span>
              <span>vs Fern: {recordVs(save, "member")}</span>
              <span>vs Skyler: {recordVs(save, "master")}</span>
              <span>vs Marina: {recordVs(save, "harbor1")}</span>
              <span>vs Reef: {recordVs(save, "harbor2")}</span>
              <span>vs Coralie: {recordVs(save, "harborMaster")}</span>
              <span>{save.city === "harbor" ? "Currently in Oreholm Harbour (starting island)" : save.city === "stillfist" ? "Currently in Warhaven Sanctuary" : save.city === "emberloft" ? "Currently in Ashenmere Heights" : "Currently in Kingsport (starting island)"}</span>
              <span>{save.currency} Duel Tokens</span>
              <span>{totalUnopened(save)} unopened packs ({save.unopenedStillfistPacks} Stillfist · {save.unopenedEmberloftPacks} Ashenmere Heights · {save.unopenedCelebrationPacks} Strider's Chronicle)</span>
            </div>
          </div>
        </div>
        <p className="mx-auto mt-3 max-w-md text-center text-sm font-bold" style={{ color: "#26330a" }}>
          Save status: all progress — collection, deck, presets, medal, character, and town position — saves itself as you play.
          {" "}{cloudStatus.kind === "synced"
            ? `Cloud save synced ${new Date(cloudStatus.at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}.`
            : cloudStatus.kind === "offline"
              ? "Cloud save offline — playing locally, will sync later."
              : cloudStatus.kind === "conflict"
                ? "Cloud save needs your pick (see the prompt)."
                : "Cloud save connecting…"}
        </p>
        {rested && (
          <div className="mx-auto mt-3 max-w-md">
            <DialogueBox speaker={save.playerName || "Ally"} text="A quick rest, a shuffled deck, and the town sounds like booster packs. Fully rested — back to dueling!" />
          </div>
        )}
        <div className="mx-auto mt-4 grid max-w-md gap-2">
          <button type="button" className="gbc-btn gbc-btn-primary" onClick={() => setRested(true)}>Rest a while</button>
          <button type="button" className="gbc-btn" onClick={onEditCharacter}>Change character / name</button>
          <div className="flex gap-2">
            <button type="button" className="gbc-btn flex-1" onClick={() => go("deck")}>Deck Atelier</button>
            <button type="button" className="gbc-btn flex-1" onClick={() => go("collection")}>Collection</button>
          </div>
        </div>
      </div>
      <button type="button" className="gbc-btn mt-3 w-full" onClick={onBack}>← Exit to town</button>
    </div>
  );
}

function ShopScreen({ save, stillfist = false, emberloft = false, onDuelMilo, onCollection, onPacks, onBuyPack, onBuyAscendedPack, buyBusy, onBack }: {
  save: Save; stillfist?: boolean; emberloft?: boolean; onDuelMilo: () => void; onCollection: () => void; onPacks: () => void;
  onBuyPack: () => void; onBuyAscendedPack: () => void; buyBusy: boolean; onBack: () => void;
}) {
  const unopened = emberloft ? save.unopenedEmberloftPacks : stillfist ? save.unopenedStillfistPacks : save.unopenedPacks;
  const packName = emberloft ? "Ashenmere Pack" : stillfist ? "Warhaven Pack" : "Booster pack";
  const miloRewardAt = rewardReadyAt(save, "milo");
  const miloRewardReady = Date.now() >= miloRewardAt;
  return (
    <div className="pt-2">
      <div className="gbc-screen p-4">
        <h1 className="gbc-title flex items-center justify-center gap-2 text-center text-xl" style={{ color: "#1b2340" }}>
          <PixelIcon kind="pack" size={26} /> {emberloft ? "Kiln & Feather" : stillfist ? "Mind & Muscle Packwright" : "Packwright"}
        </h1>
        <div className="mt-3">
          {emberloft ? (
            <DialogueBox speaker="Kiln-Keeper Sella" text={`Welcome to Kiln & Feather, ${save.playerName || "Ally"}! Ashenmere Packs are ${PACK_PRICE} Duel Tokens — Ember and Mundane-flying printings only in the creature slots, plus the Ashenmere Duelists. Tokens come from duel wins and selling spare copies beyond 4, and packs are the only thing they buy — Strider's Chronicle packs too, 100 tokens, below. You have ${unopened} unopened Ashenmere Pack${unopened === 1 ? "" : "s"} in your Packs.`} />
          ) : stillfist ? (
            <DialogueBox speaker="Merchant Oro" text={`Welcome to Mind & Muscle, ${save.playerName || "Ally"}! Warhaven Packs are ${PACK_PRICE} Duel Tokens — Arcane and War printings only in the creature slots, plus the sanctuary Duelists. Tokens come from duel wins and selling spare copies beyond 4, and packs are the only thing they buy — Strider's Chronicle packs too, 100 tokens, below. You have ${unopened} unopened Warhaven Pack${unopened === 1 ? "" : "s"} in your Packs.`} />
          ) : (
            <DialogueBox speaker="Shopkeeper June" text={`Welcome in, ${save.playerName || "Ally"}! Booster packs are ${PACK_PRICE} Duel Tokens — tokens come from duel wins and selling spare copies beyond 4 in your Collection, and packs are the only thing they buy — Strider's Chronicle packs too, 100 tokens, below. You've opened ${save.packsOpened} so far, and you have ${save.unopenedPacks} unopened in your Packs.`} />
          )}
        </div>
        <div className="gbc-box mt-3 flex flex-wrap items-center justify-between gap-3 p-4">
          <div>
            <div className="gbc-title flex items-center gap-2 text-sm"><PixelIcon kind="coin" size={20} /> {save.currency} Duel Tokens</div>
            <p className="mt-1 text-sm font-bold">
              {packName}: {PACK_PRICE} tokens · Unopened: {unopened}
              {save.currency < PACK_PRICE ? ` · ${PACK_PRICE - save.currency} more tokens to buy one` : ""}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="gbc-btn gbc-btn-primary" disabled={save.currency < PACK_PRICE || buyBusy}
              aria-label={`Buy a ${packName.toLowerCase()} for ${PACK_PRICE} Duel Tokens`} onClick={onBuyPack}>
              Buy {emberloft || stillfist ? packName : "pack"} · {PACK_PRICE} tokens
            </button>
            <button type="button" className="gbc-btn" onClick={onPacks}>
              My Packs ({totalUnopened(save)} unopened)
            </button>
          </div>
        </div>
        <div className="gbc-box mt-3 flex flex-wrap items-center justify-between gap-3 p-4">
          <div>
            <div className="gbc-title flex items-center gap-2 text-sm"><PixelIcon kind="sparkle" size={20} /> Strider's Chronicle Pack</div>
            <p className="mt-1 max-w-md text-sm font-bold">
              10 full-art celebration cards, a guaranteed Forest Strider Rare in slot 1, and an RGB Imp Prince chase in slot 10.
              These printings come only from this pack — never from duel rewards, quests, or other packs.
              {" "}{CELEBRATION_PACK_PRICE} tokens · Unopened: {save.unopenedCelebrationPacks}
              {save.currency < CELEBRATION_PACK_PRICE ? ` · ${CELEBRATION_PACK_PRICE - save.currency} more tokens to buy one` : ""}
            </p>
          </div>
          <button type="button" className="gbc-btn gbc-btn-primary" disabled={save.currency < CELEBRATION_PACK_PRICE || buyBusy}
            aria-label={`Buy a Strider's Chronicle Pack for ${CELEBRATION_PACK_PRICE} Duel Tokens`} onClick={onBuyAscendedPack}>
            Buy Strider's Chronicle · {CELEBRATION_PACK_PRICE} tokens
          </button>
        </div>
        <div className="gbc-box mt-3 p-4">
          <h2 className="gbc-title text-sm">Strider's Chronicle odds (10 cards)</h2>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm font-bold leading-relaxed">
            <li>{MEGA_ODDS_LINE}</li>
            <li>{MEGA_SELL_LINE}</li>
          </ul>
        </div>
        <div className="gbc-box mt-3 p-4">
          <h2 className="gbc-title text-sm">{packName} odds (10 cards)</h2>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm font-bold leading-relaxed">
            {emberloft ? (<>
              <li>Every Ashenmere Pack: 5 Commons, 3 Uncommons, 1 Brimstone Ash, and a chase slot. creature slots are Ember and Mundane-flying printings from Ashenmere Heights only — 42 new printings, no repeats from the earlier towns. Duelist slots include Cinder Pellet, Forge-Tender's Stoke, Harpy Feather Talisman, and Thermals of the Ash Roost.</li>
              <li>The chase slot is an Ashenmere Heights Ultra Rare ex — or, with a {GOLD_ODDS} chance, a gold/rainbow Gilded Chase (5 Ashenmere Heights golds: Hell Cat Alpha, Lava Beast, Ember Boar Lord, Phoenix Alpha, Salamander Queen). Extremely rare: about 1 in 100,000 packs. The Ultra Rare chase is otherwise unchanged.</li>
              <li>Ashenmere Heights duels pay in Ashenmere Packs: Pippa 35 tokens, Dario 40, Juno 45, Master Aurelia 90 — once per opponent per 24 hours, rematches still count as wins.</li>
            </>) : stillfist ? (<>
              <li>Every Warhaven Pack: 5 Commons, 3 Uncommons, 1 Basic Arcane or War Reagent, and a chase slot. creature slots are Arcane/War printings from Warhaven Sanctuary only — 44 printings, no repeats from the island towns. Duelist slots include Bell of the Abbey of Mercy, Sash of Second Wind, Guildmaster's Lesson, and Abbey of Mercy Garden.</li>
              <li>The chase slot is a Stillfist Ultra Rare ex — or, with a {GOLD_ODDS} chance, a gold/rainbow Gilded Chase. Extremely rare: about 1 in 100,000 packs. The Ultra Rare chase is otherwise unchanged.</li>
              <li>Stillfist duels pay in Warhaven Packs: Wren 25 tokens, Pell 30, Bram 25, Aya 30, Serene 70, Kaito 70 — once per opponent per 24 hours, rematches still count as wins.</li>
            </>) : (<>
              <li>Every pack: a mix of Commons, Uncommons, and Rares from the full pool — creature, Duelists, Gears, Groundss, and Reagent.</li>
              <li>The last slot is the chase slot: an Ultra Rare Ascension Rising Alpha — or, with a {GOLD_ODDS} chance, a gold/rainbow Gilded Chase printing. That gold is extremely rare: about 1 in 100,000 packs. The Ultra Rare chase is otherwise unchanged.</li>
              <li>Win rewards (pack + tokens) pay once per opponent per 24 hours: Milo 5 tokens, roaming island battlers 10-15, Fern 15, Skyler 40, Marina 20, Reef 25, Coralie 60. Rematches inside the cooldown still count as wins.</li>
            </>)}
            <li>35 gold chases exist across all packs, etched gold on deep rainbow. Pulling one is a {GOLD_ODDS} chase-slot hit — if it happens, the pack opening celebrates. Gold printings play exactly like their regular versions.</li>
            <li>Duplicates beyond 4 copies sell for tokens: Common 1 · Uncommon 2 · Rare 6 · Ultra Rare 30 · Gilded Chase 150. {MEGA_SELL_LINE}</li>
          </ul>
        </div>
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          {emberloft ? (
            <button type="button" className="gbc-btn gbc-btn-primary" onClick={onDuelMilo}>
              Back to the terraces — the club crowns the climb
            </button>
          ) : stillfist ? (
            <button type="button" className="gbc-btn gbc-btn-primary" onClick={onDuelMilo}>
              Back to the sanctuary — the tower awaits
            </button>
          ) : (
            <button type="button" className="gbc-btn gbc-btn-primary" onClick={onDuelMilo}>
              {miloRewardReady
                ? `Duel Milo — win a pack + ${REWARD_COINS.milo} tokens`
                : `Duel Milo (reward back ${formatWait(miloRewardAt)})`}
            </button>
          )}
          <button type="button" className="gbc-btn" onClick={onCollection}>Browse my collection</button>
        </div>
      </div>
      <button type="button" className="gbc-btn mt-3 w-full" onClick={onBack}>← Exit to {emberloft ? "Ashenmere Heights" : stillfist ? "Warhaven Sanctuary" : "town"}</button>
    </div>
  );
}

// ---------------- Packs inventory ----------------

function PacksScreen({ save, onOpenPack, openBusy, onBuyPack, buyBusy, onCollection, onBack }: {
  save: Save; onOpenPack: (t: PackType) => void; openBusy: boolean;
  onBuyPack: (t: PackType) => void; buyBusy: boolean; onCollection: () => void; onBack: () => void;
}) {
  const card = (packType: PackType, n: number, title: string, blurb: string) => (
    <div className="gbc-box p-4 text-center">
      <div className="flex items-end justify-center gap-1" aria-hidden="true">
        {Array.from({ length: Math.min(Math.max(n, 1), 5) }).map((_, i) => (
          <span key={i} style={{ opacity: n === 0 ? 0.35 : 1, transform: `rotate(${(i - 2) * 4}deg)` }}>
            <BoosterPackArt size={64} />
          </span>
        ))}
      </div>
      <div className="gbc-title mt-2 text-lg" role="status">
        {n} unopened {title}{n === 1 ? "" : "s"}
      </div>
      <p className="mt-1 text-[13px] font-bold">{blurb}</p>
      <div className="mt-3 grid gap-2">
        <button type="button" className="gbc-btn gbc-btn-primary text-base" disabled={n < 1 || openBusy}
          aria-label={`Open a ${title}`} onClick={() => onOpenPack(packType)}>
          {openBusy ? "Opening…" : n < 1 ? "No packs to open" : `Open a ${title} (${n} unopened)`}
        </button>
        <button type="button" className="gbc-btn" disabled={save.currency < packPrice(packType) || buyBusy}
          aria-label={`Buy a ${title} for ${packPrice(packType)} Duel Tokens`} onClick={() => onBuyPack(packType)}>
          Buy a {title} · {packPrice(packType)} tokens{save.currency < packPrice(packType) ? ` (need ${packPrice(packType) - save.currency} more)` : ""}
        </button>
      </div>
    </div>
  );
  return (
    <div className="pt-2">
      <div className="gbc-screen p-4">
        <h1 className="gbc-title flex items-center justify-center gap-2 text-center text-xl" style={{ color: "#1b2340" }}>
          <PixelIcon kind="pack" size={26} /> My Packs
        </h1>
        <p className="mt-1 text-center text-sm font-bold" style={{ color: "#26330a" }}>
          Every pack you win, get gifted, or buy lands here unopened — open them whenever you're ready.
          {" "}{save.packsOpened} opened so far · {save.currency} Duel Tokens · booster packs {PACK_PRICE} tokens, Strider's Chronicle {CELEBRATION_PACK_PRICE}.
        </p>
        <div className="mx-auto mt-4 grid max-w-2xl gap-3 sm:grid-cols-2">
          {card("regular", save.unopenedPacks, "booster pack",
            `Full-pool mix. The last slot can hide an Ultra Rare — or an extremely rare gold chase (${GOLD_ODDS_LONG})!`)}
          {card("stillfist", save.unopenedStillfistPacks, "Warhaven Pack",
            `Arcane/War printings only, plus sanctuary Duelists. Gold chase ${GOLD_ODDS_LONG} in the last slot.`)}
          {card("emberloft", save.unopenedEmberloftPacks, "Ashenmere Pack",
            `Ember and Mundane-flying printings only, plus Ashenmere Duelists. Gold chase ${GOLD_ODDS_LONG} in the last slot.`)}
          {card("ascended", save.unopenedCelebrationPacks, "Strider's Chronicle Pack",
            "10 full-art celebration cards: a guaranteed Forest Strider Rare, Illustration Rares and Classics, and a chase slot that can hide a Futuristic Rare or an RGB Imp Prince (0.5%). Only from this pack — never a duel reward.")}
        </div>
        <div className="mx-auto mt-3 grid max-w-2xl gap-2">
          <button type="button" className="gbc-btn" onClick={onCollection}>
            Sell spare cards in Collection
          </button>
        </div>
        <div className="gbc-box mx-auto mt-3 max-w-2xl p-3 text-[13px] font-bold leading-relaxed">
          <span className="gbc-title block text-xs">How tokens work</span>
          Sell copies beyond 4 of a printing in your Collection (Common 1 · Uncommon 2 · Rare 6 ·
          Ultra Rare 30 · Gilded Chase 150; Strider's Chronicle by tier — Forest Strider 6, Illustration Rare 15,
          Classic 20, SIR 40, Futuristic 80, RGB 300), and win duels for a pack + tokens — Milo 5, Fern 15,
          Skyler 40, Marina 20, Reef 25, Coralie 60, Wren 25, Pell 30, Bram 25, Aya 30,
          Serene 70, Kaito 70, Pippa 35, Dario 40, Juno 45, Aurelia 90, once per opponent
          per 24 hours. Stillfist duels pay Warhaven Packs; Ashenmere Heights duels pay Ashenmere Packs.
          Tokens buy booster packs ({PACK_PRICE}) and Strider's Chronicle packs ({CELEBRATION_PACK_PRICE}) — Old Tam's Ember Pellets aside, once you've earned them.
        </div>
      </div>
      <button type="button" className="gbc-btn mt-3 w-full" onClick={onBack}>← Back</button>
    </div>
  );
}

function CenterScreen({ save, scrollHall = false, roostHall = false, go, onBack }: {
  save: Save; scrollHall?: boolean; roostHall?: boolean; go: (s: Screen) => void; onBack: () => void;
}) {
  const unique = Object.values(save.collection).filter((n) => n > 0).length;
  return (
    <div className="pt-2">
      <div className="gbc-screen p-4">
        <h1 className="gbc-title text-center text-xl" style={{ color: "#1b2340" }}>{roostHall ? "Roost Hall" : scrollHall ? "Lyceum Hall" : "Album Hall"}</h1>
        <p className="mt-1 text-center text-sm font-bold" style={{ color: "#26330a" }}>
          {roostHall ? `Feathers on the floor, thermals at the windows, ${save.playerName || "Ally"} — the Roost Hall keeps your binder, deck, art, and quest log.` : scrollHall ? `Quiet voices, loud decks, ${save.playerName || "Ally"} — the Lyceum Hall keeps your binder, deck, art, and quest log.` : `Everything your cards need, ${save.playerName || "Ally"} — three counters, one roof.`}
        </p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div className="gbc-box p-3 text-center">
            <div className="flex justify-center"><PixelIcon kind="book" size={34} /></div>
            <div className="gbc-title mt-1 text-sm">Collection</div>
            <p className="text-xs font-bold">{unique} of {CARDS.length} printings found</p>
            <button type="button" className="gbc-btn gbc-btn-primary mt-2 w-full" onClick={() => go("collection")}>Open binder</button>
          </div>
          <div className="gbc-box p-3 text-center">
            <div className="flex justify-center"><PixelIcon kind="cards" size={34} /></div>
            <div className="gbc-title mt-1 text-sm">Deck Atelier</div>
            <p className="text-xs font-bold">Edit your 60, presets &amp; deck codes</p>
            <button type="button" className="gbc-btn gbc-btn-primary mt-2 w-full" onClick={() => go("deck")}>Build deck</button>
          </div>
          <div className="gbc-box p-3 text-center">
            <div className="flex justify-center"><PixelIcon kind="pack" size={34} /></div>
            <div className="gbc-title mt-1 text-sm">My Packs</div>
            <p className="text-xs font-bold">{totalUnopened(save)} unopened ({save.unopenedStillfistPacks} Stillfist · {save.unopenedEmberloftPacks} Ashenmere Heights · {save.unopenedCelebrationPacks} Strider's Chronicle) · {save.currency} Duel Tokens</p>
            <button type="button" className="gbc-btn gbc-btn-primary mt-2 w-full" onClick={() => go("packs")}>Open packs</button>
          </div>
          <div className="gbc-box p-3 text-center">
            <div className="flex justify-center"><PixelIcon kind="book" size={34} /></div>
            <div className="gbc-title mt-1 text-sm">Quest Log</div>
            <p className="text-xs font-bold">Island, Sanctuary &amp; Ashenmere Heights quests</p>
            <button type="button" className="gbc-btn gbc-btn-primary mt-2 w-full" onClick={() => go("quests")}>Open quest log</button>
          </div>
          <div className="gbc-box p-3 text-center">
            <div className="flex justify-center"><PixelIcon kind="sparkle" size={34} /></div>
            <div className="gbc-title mt-1 text-sm">Portrait Studio</div>
            <p className="text-xs font-bold">Your own art on any card printing</p>
            <button type="button" className="gbc-btn gbc-btn-primary mt-2 w-full" onClick={() => go("art")}>Make art</button>
          </div>
        </div>
        {save.presets[PRESET_2_NAME] && (save.collection["aelder-0003"] ?? 0) > 0 && (
          <div className="gbc-box mt-3 flex flex-wrap items-center gap-3 p-3" style={{ background: "#dff6f3" }}>
            <CreatureArt cardId="aelder-0003" size={64} />
            <div className="min-w-[200px] flex-1">
              <div className="gbc-title text-sm">Champions of Aeldermark preview: Ser of Courage, Forge-Blessed</div>
              <p className="text-sm font-bold">
                Seeker of Courage fetches a Patron every turn from the Active Spot, and Dancing Fist hits
                Alpha creature for 240. Load the “Seeker of Courage” preset in the Deck Atelier — your active deck
                stays as-is until you save.
              </p>
            </div>
            <button type="button" className="gbc-btn gbc-btn-primary" onClick={() => go("deck")}>Load in Deck Atelier</button>
          </div>
        )}
        {save.presets["Ascended Lizardman Shaman"] && (save.collection["aelder-0052"] ?? 0) > 0 && (
          <div className="gbc-box mt-3 flex flex-wrap items-center gap-3 p-3" style={{ background: "#dff3fb" }}>
            <CreatureArt cardId="aelder-0052" size={64} />
            <div className="min-w-[200px] flex-1">
              <div className="gbc-title text-sm">Mortal Shuriken Deck</div>
              <p className="text-sm font-bold">
                Serpentfolk Matriarch + Ascended Gazer. Load the preset in the Deck Atelier and save to make
                it your active deck.
              </p>
            </div>
            <button type="button" className="gbc-btn gbc-btn-primary" onClick={() => go("deck")}>Load in Deck Atelier</button>
          </div>
        )}
      </div>
      <button type="button" className="gbc-btn mt-3 w-full" onClick={onBack}>← Exit to {roostHall ? "Ashenmere Heights" : scrollHall ? "Warhaven Sanctuary" : "town"}</button>
    </div>
  );
}

// ---------------- Club ----------------

function ClubScreen({ save, club, onDuel, onPacks, onBack }: {
  save: Save; club: "verdant" | "tidal";
  onDuel: (o: DuelOpponentKey) => void; onPacks: () => void; onBack: () => void;
}) {
  const tidal = club === "tidal";
  const keys = (tidal ? ["harbor1", "harbor2", "harborMaster"] : ["member", "master"]) as DuelOpponentKey[];
  const [talking, setTalking] = useState<DuelOpponentKey>(keys[0] as DuelOpponentKey);
  const masterUnlocked = tidal
    ? save.harbor1Wins > 0 && save.harbor2Wins > 0
    : save.memberWins > 0;
  const medalWon = tidal ? save.harborMedal : save.medal;
  const winsFor = (key: DuelOpponentKey) =>
    key === "member" ? save.memberWins
    : key === "master" ? save.masterWins
    : key === "harbor1" ? save.harbor1Wins
    : key === "harbor2" ? save.harbor2Wins
    : save.harborMasterWins;
  const rewardText = (key: DuelOpponentKey) =>
    Date.now() >= rewardReadyAt(save, key) ? "right now" : formatWait(rewardReadyAt(save, key));
  const talkText = (key: DuelOpponentKey): string => {
    const name = save.playerName || "Ally";
    if (isLockedOut(save, key))
      return `You forfeited our last duel, ${name} — club rules. No rematch until the lockout ends ${formatWait(lockoutUntil(save, key))}. Use the time to fix that deck.`;
    if (!tidal) {
      if (key === "master") {
        if (save.medal) return `The medal holder returns! ${name}, my win reward (pack + ${REWARD_COINS.master} tokens) pays again ${rewardText("master")}. The sky never gets boring.`;
        if (!masterUnlocked) return "Fern first, challenger. Beat my Club Member and the Grove Medal duel is yours to attempt.";
        return OPPONENTS.master.pre;
      }
      if (save.memberWins > 0) return `Back for more, ${name}? Skyler's unlocked upstairs if you want the medal — and my win reward (pack + ${REWARD_COINS.member} tokens) pays again ${rewardText("member")}.`;
      return OPPONENTS.member.pre;
    }
    if (key === "harborMaster") {
      if (save.harborMedal) return `Tide Medalist ${name}! The harbor still talks about that duel. My win reward (pack + ${REWARD_COINS.harborMaster} tokens) pays again ${rewardText("harborMaster")}. Rematch whenever the tide suits you.`;
      if (!masterUnlocked) return "Marina and Reef first, challenger. Beat both my Club Members and the Tide Medal duel is yours to attempt.";
      return OPPONENTS.harborMaster.pre;
    }
    if (key === "harbor1" && save.harbor1Wins > 0)
      return `Back for more, ${name}? ${save.harbor2Wins > 0 ? "Master Coralie is waiting — the Tide Medal is within reach!" : "Reef guards the deep end next."} My win reward (pack + ${REWARD_COINS.harbor1} tokens) pays again ${rewardText("harbor1")}.`;
    if (key === "harbor2" && save.harbor2Wins > 0)
      return `You swim in deep water now, ${name}. ${masterUnlocked ? "Coralie awaits — go take that Tide Medal!" : "Beat Marina too and Coralie will face you."} My win reward (pack + ${REWARD_COINS.harbor2} tokens) pays again ${rewardText("harbor2")}.`;
    return OPPONENTS[key].pre;
  };
  return (
    <div className="pt-2">
      <div className="gbc-screen p-4">
        <h1 className="gbc-title flex items-center justify-center gap-2 text-center text-xl" style={{ color: "#1b2340" }}>
          <PixelIcon kind={tidal ? "wave" : "leaf"} size={26} /> {tidal ? "Oreholm Tide Club" : "Kingsport Grove Club"}
        </h1>
        <p className="mt-1 text-center text-sm font-bold" style={{ color: "#26330a" }}>
          Win a duel, earn a booster pack + Duel Tokens into your Packs (once per opponent per 24 hours).
          {tidal
            ? " Beat Marina and Reef, then Master Coralie for the Tide Medal. Hold both island medals and Captain June's ferry at the pier begins your journey to Warhaven Sanctuary."
            : " Beat the Master for the Grove Medal, then walk to the Oreholm Harbour for the Tide Medal — both are on this starting island."}
        </p>
        <div className="mt-2 flex flex-wrap items-center justify-center gap-2 text-xs font-black">
          <span className="gbc-box inline-flex items-center gap-1 px-2 py-1"><PixelIcon kind="coin" size={15} /> {save.currency} Duel Tokens</span>
          {medalWon && (
            <span className="gbc-box inline-flex items-center gap-1 px-2 py-1">
              <PixelIcon kind="medal" size={15} /> {tidal ? "Tide Medal" : "Grove Medal"} won
            </span>
          )}
          <button type="button" className="gbc-btn" style={{ padding: "3px 12px", minHeight: 36 }} onClick={onPacks}>
            My Packs ({totalUnopened(save)} unopened)
          </button>
        </div>
        <div className={`mt-4 grid gap-3 ${tidal ? "sm:grid-cols-3" : "sm:grid-cols-2"}`}>
          {keys.map((key) => {
            const opp = OPPONENTS[key];
            const isMaster = key === "master" || key === "harborMaster";
            const lockout = isLockedOut(save, key);
            const locked = (isMaster && !masterUnlocked) || lockout;
            const wins = winsFor(key);
            const rewardAt = rewardReadyAt(save, key);
            const rewardReady = Date.now() >= rewardAt;
            return (
              <div key={key} className="gbc-box p-3" style={{ opacity: locked ? 0.75 : 1 }}>
                <div className="flex items-center gap-3">
                  <NpcSprite kind={opp.npc} size={52} label={`${opp.name} sprite`} />
                  <div>
                    <div className="gbc-title text-sm">{opp.name}</div>
                    <div className="flex items-center gap-1 text-xs font-black">{opp.title}{isMaster && medalWon && <><PixelIcon kind="medal" size={15} /> Medal won</>}</div>
                    <div className="text-xs font-bold">Your record vs them: {wins}W–{lossesVs(save, key)}L</div>
                    <div className="text-xs font-black" style={{ color: rewardReady ? "#1e6b34" : "#7a5b00" }}>
                      {rewardReady
                        ? `Win reward ready: pack + ${REWARD_COINS[key]} tokens`
                        : `Next win reward ${formatWait(rewardAt)} (rematch any time)`}
                    </div>
                  </div>
                </div>
                <div className="mt-3 flex gap-2">
                  <button type="button" className="gbc-btn flex-1" aria-label={`Talk to ${opp.name}`} onClick={() => setTalking(key)}>Talk</button>
                  <button type="button" className="gbc-btn gbc-btn-primary flex-1" disabled={locked}
                    aria-label={`Duel ${opp.name}`} onClick={() => onDuel(key)}>
                    {locked
                      ? <span className="inline-flex items-center gap-1.5"><PixelIcon kind="lock" size={17} /> {lockout ? "Lockout" : "Locked"}</span>
                      : <span className="inline-flex items-center gap-1.5"><PixelIcon kind="swords" size={17} /> Duel!</span>}
                  </button>
                </div>
                {lockout && (
                  <p className="mt-2 text-xs font-bold">
                    Forfeit lockout — rematch available {formatWait(lockoutUntil(save, key))}.
                  </p>
                )}
                {locked && !lockout && (
                  <p className="mt-2 text-xs font-bold">
                    {tidal ? "Beat Marina and Reef first to challenge the Master." : "Beat Fern first to challenge the Master."}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </div>
      <div className="mt-3">
        <DialogueBox speaker={OPPONENTS[talking].name} npc={OPPONENTS[talking].npc}
          text={talkText(talking)} />
      </div>
      <button type="button" className="gbc-btn mt-3 w-full" onClick={onBack}>
        ← Exit to {tidal ? "Oreholm Harbour" : "town"}
      </button>
    </div>
  );
}


function StillfistClubScreen({ save, onDuel, onPacks, onBack }: {
  save: Save; onDuel: (o: DuelOpponentKey) => void; onPacks: () => void; onBack: () => void;
}) {
  const wins = (k: DuelOpponentKey) => save.stillfistWins[k] ?? 0;
  const sereneUnlocked = wins("stillfistWren") > 0 && wins("stillfistPell") > 0;
  const kaitoUnlocked = wins("stillfistBram") > 0 && wins("stillfistAya") > 0;
  const [talking, setTalking] = useState<DuelOpponentKey>("stillfistWren");
  const rewardText = (key: DuelOpponentKey) =>
    Date.now() >= rewardReadyAt(save, key) ? "right now" : formatWait(rewardReadyAt(save, key));
  const lockedFor = (key: DuelOpponentKey) =>
    key === "stillfistSerene" ? !sereneUnlocked : key === "stillfistKaito" ? !kaitoUnlocked : false;
  const talkText = (key: DuelOpponentKey): string => {
    const name = save.playerName || "Ally";
    if (isLockedOut(save, key))
      return `You forfeited our last duel, ${name}. The sanctuary does not chase — no rematch until the lockout ends ${formatWait(lockoutUntil(save, key))}. Breathe. Rebuild. Return.`;
    if (key === "stillfistSerene") {
      if (wins(key) > 0) return save.stillfistMedal
        ? `Open Palm Medalist ${name}. My win reward (Warhaven Pack + ${REWARD_COINS.stillfistSerene} tokens) pays again ${rewardText(key)}. The mind stays sharp by dueling.`
        : `One palm is open, ${name}. Kaito remains — Bram and Aya guard his path. My reward pays again ${rewardText(key)} if you want a rematch.`;
      if (!sereneUnlocked) return "Wren and Pell first, challenger. Walk my path in order, then face the mind at its end.";
    }
    if (key === "stillfistKaito") {
      if (wins(key) > 0) return save.stillfistMedal
        ? `Open Palm Medalist ${name}! My win reward (Warhaven Pack + ${REWARD_COINS.stillfistKaito} tokens) pays again ${rewardText(key)}. Rematch whenever your stance feels rusty.`
        : `One palm is open, ${name}. Serene remains — Wren and Pell guard her path. My reward pays again ${rewardText(key)} for a rematch.`;
      if (!kaitoUnlocked) return "Bram and Aya first. Break stone, catch speed — then try the fist at the end of the path.";
    }
    if (wins(key) > 0) return `Back for more, ${name}? My win reward (Warhaven Pack + ${REWARD_COINS[key]} tokens) pays again ${rewardText(key)}. Rematches always count as wins.`;
    return OPPONENTS[key].pre;
  };
  const section = (title: string, keys: DuelOpponentKey[]) => (
    <div className="mt-4">
      <h2 className="gbc-title text-sm" style={{ color: "#1b2340" }}>{title}</h2>
      <div className="mt-2 grid gap-3 sm:grid-cols-3">
        {keys.map((key) => {
          const opp = OPPONENTS[key];
          const isMaster = key === "stillfistSerene" || key === "stillfistKaito";
          const lockout = isLockedOut(save, key);
          const locked = lockedFor(key) || lockout;
          const rewardAt = rewardReadyAt(save, key);
          const rewardReady = Date.now() >= rewardAt;
          return (
            <div key={key} className="gbc-box p-3" style={{ opacity: locked ? 0.75 : 1 }}>
              <div className="flex items-center gap-3">
                <NpcSprite kind={opp.npc} size={52} label={`${opp.name} sprite`} />
                <div>
                  <div className="gbc-title text-sm">{opp.name}</div>
                  <div className="flex items-center gap-1 text-xs font-black">{opp.title}{isMaster && wins(key) > 0 && <><PixelIcon kind="medal" size={15} /> Defeated</>}</div>
                  <div className="text-xs font-bold">Your record vs them: {recordVs(save, key)}</div>
                  <div className="text-xs font-black" style={{ color: rewardReady ? "#1e6b34" : "#7a5b00" }}>
                    {rewardReady
                      ? `Win reward ready: Warhaven Pack + ${REWARD_COINS[key]} tokens`
                      : `Next win reward ${formatWait(rewardAt)} (rematch any time)`}
                  </div>
                </div>
              </div>
              <div className="mt-3 flex gap-2">
                <button type="button" className="gbc-btn flex-1" aria-label={`Talk to ${opp.name}`} onClick={() => setTalking(key)}>Talk</button>
                <button type="button" className="gbc-btn gbc-btn-primary flex-1" disabled={locked}
                  aria-label={`Duel ${opp.name}`} onClick={() => onDuel(key)}>
                  {locked
                    ? <span className="inline-flex items-center gap-1.5"><PixelIcon kind="lock" size={17} /> {lockout ? "Lockout" : "Locked"}</span>
                    : <span className="inline-flex items-center gap-1.5"><PixelIcon kind="swords" size={17} /> Duel!</span>}
                </button>
              </div>
              {lockout && (
                <p className="mt-2 text-xs font-bold">
                  Forfeit lockout — rematch available {formatWait(lockoutUntil(save, key))}.
                </p>
              )}
              {locked && !lockout && (
                <p className="mt-2 text-xs font-bold">
                  {key === "stillfistSerene" ? "Beat Novice Wren and Archivist Pell first." : "Beat Stonebreaker Bram and Swiftfoot Aya first."}
                </p>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
  return (
    <div className="pt-2">
      <div className="gbc-screen p-4">
        <h1 className="gbc-title flex items-center justify-center gap-2 text-center text-xl" style={{ color: "#1b2340" }}>
          <PixelIcon kind="star" size={26} /> Stillfist Tower
        </h1>
        <p className="mt-1 text-center text-sm font-bold" style={{ color: "#26330a" }}>
          Two masters guard the Open Palm Medal — Master Serene (Arcane) and Master Kaito (War),
          and BOTH must fall. Beat both duelists on a path to unlock its master.
          Wins pay a Warhaven Pack + Duel Tokens, once per opponent per 24 hours.
        </p>
        <div className="mt-2 flex flex-wrap items-center justify-center gap-2 text-xs font-black">
          <span className="gbc-box inline-flex items-center gap-1 px-2 py-1"><PixelIcon kind="coin" size={15} /> {save.currency} Duel Tokens</span>
          <span className="gbc-box inline-flex items-center gap-1 px-2 py-1">
            <PixelIcon kind="medal" size={15} /> Serene {wins("stillfistSerene") > 0 ? "defeated" : "undefeated"} · Kaito {wins("stillfistKaito") > 0 ? "defeated" : "undefeated"}
          </span>
          {save.stillfistMedal && (
            <span className="gbc-box inline-flex items-center gap-1 px-2 py-1">
              <PixelIcon kind="medal" size={15} /> Open Palm Medal won
            </span>
          )}
          <button type="button" className="gbc-btn" style={{ padding: "3px 12px", minHeight: 36 }} onClick={onPacks}>
            My Packs ({totalUnopened(save)} unopened)
          </button>
        </div>
        {section("Serene's Path — the Arcane mind", ["stillfistWren", "stillfistPell", "stillfistSerene"])}
        {section("Kaito's Path — the War body", ["stillfistBram", "stillfistAya", "stillfistKaito"])}
      </div>
      <div className="mt-3">
        <DialogueBox speaker={OPPONENTS[talking].name} npc={OPPONENTS[talking].npc}
          text={talkText(talking)} />
      </div>
      <button type="button" className="gbc-btn mt-3 w-full" onClick={onBack}>
        ← Exit to Warhaven Sanctuary
      </button>
    </div>
  );
}

function AshenmereClubScreen({ save, onDuel, onPacks, onBack }: {
  save: Save; onDuel: (o: DuelOpponentKey) => void; onPacks: () => void; onBack: () => void;
}) {
  const wins = (k: DuelOpponentKey) => save.emberWins[k] ?? 0;
  const braziers = [1, 2, 3].filter((n) => save.flags[`brazier${n}`]).length;
  const glider = !!save.flags.gliderRepaired;
  const darioUnlocked = wins("emberPippa") > 0;
  const junoUnlocked = darioUnlocked && wins("emberDario") > 0 && braziers >= 3 && glider;
  const aureliaUnlocked = wins("emberJuno") > 0;
  const [talking, setTalking] = useState<DuelOpponentKey>("emberPippa");
  const rewardText = (key: DuelOpponentKey) =>
    Date.now() >= rewardReadyAt(save, key) ? "right now" : formatWait(rewardReadyAt(save, key));
  const lockedFor = (key: DuelOpponentKey) =>
    key === "emberDario" ? !darioUnlocked
    : key === "emberJuno" ? !junoUnlocked
    : key === "emberAurelia" ? !aureliaUnlocked
    : false;
  const lockText = (key: DuelOpponentKey): string =>
    key === "emberDario" ? "Beat Pippa Larkspur first — the post route comes before the kilns."
    : key === "emberJuno" ? `The climb to Juno needs Pippa and Dario beaten, all 3 terrace braziers relit (${braziers}/3), and Wicket's glider repaired (${glider ? "done" : "not yet"}). Sister Bell has the quest.`
    : "Beat Captain Juno Reyes first — the ace guards the Master's thermal.";
  const talkText = (key: DuelOpponentKey): string => {
    const name = save.playerName || "Ally";
    if (isLockedOut(save, key))
      return `You forfeited our last duel, ${name} — the thermals don't carry quitters back up. No rematch until the lockout ends ${formatWait(lockoutUntil(save, key))}.`;
    if (key === "emberAurelia") {
      if (save.emberMedal) return `Updraft Medalist ${name}. My win reward (Ashenmere Pack + ${REWARD_COINS.emberAurelia} tokens) pays again ${rewardText(key)}. The column is warm, and something old stirs behind the top brazier…`;
      if (!aureliaUnlocked) return "Juno first, challenger. The climb is the test — Pippa, Dario, the braziers, the glider, then my ace. Then me.";
    }
    if (key === "emberJuno" && !junoUnlocked && wins(key) === 0)
      return `Not yet, ${name}. Pippa and Dario first, the three braziers relit, Wicket's glider mended — then we race. Sister Bell keeps the list.`;
    if (key === "emberDario" && !darioUnlocked && wins(key) === 0)
      return "Pippa first. The post-runner checks every climber before my kilns do.";
    if (wins(key) > 0) return `Back for more, ${name}? My win reward (Ashenmere Pack + ${REWARD_COINS[key]} tokens) pays again ${rewardText(key)}. Rematches always count as wins.`;
    return OPPONENTS[key].pre;
  };
  const keys: DuelOpponentKey[] = ["emberPippa", "emberDario", "emberJuno", "emberAurelia"];
  return (
    <div className="pt-2">
      <div className="gbc-screen p-4">
        <h1 className="gbc-title flex items-center justify-center gap-2 text-center text-xl" style={{ color: "#1b2340" }}>
          <PixelIcon kind="star" size={26} /> Ashenmere Roost Club
        </h1>
        <p className="mt-1 text-center text-sm font-bold" style={{ color: "#26330a" }}>
          One climb, four duels: Pippa the post-runner, Dario of the kilns, Captain Juno the
          sky-racer, then Master Aurelia Vane and her White Wyrm for the Updraft Medal.
          The column went cold — relight the 3 terrace braziers and get Wicket's glider repaired
          before Juno will duel. Wins pay an Ashenmere Pack + Duel Tokens, once per opponent per 24 hours.
        </p>
        <div className="mt-2 flex flex-wrap items-center justify-center gap-2 text-xs font-black">
          <span className="gbc-box inline-flex items-center gap-1 px-2 py-1"><PixelIcon kind="coin" size={15} /> {save.currency} Duel Tokens</span>
          <span className="gbc-box inline-flex items-center gap-1 px-2 py-1">
            <PixelIcon kind="medal" size={15} /> Braziers {braziers}/3 · Glider {glider ? "repaired" : "broken"}
          </span>
          {save.emberMedal && (
            <span className="gbc-box inline-flex items-center gap-1 px-2 py-1">
              <PixelIcon kind="medal" size={15} /> Updraft Medal won
            </span>
          )}
          <button type="button" className="gbc-btn" style={{ padding: "3px 12px", minHeight: 36 }} onClick={onPacks}>
            My Packs ({totalUnopened(save)} unopened)
          </button>
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {keys.map((key) => {
            const opp = OPPONENTS[key];
            const isMaster = key === "emberAurelia";
            const lockout = isLockedOut(save, key);
            const locked = lockedFor(key) || lockout;
            const rewardAt = rewardReadyAt(save, key);
            const rewardReady = Date.now() >= rewardAt;
            return (
              <div key={key} className="gbc-box p-3" style={{ opacity: locked ? 0.75 : 1 }}>
                <div className="flex items-center gap-3">
                  <NpcSprite kind={opp.npc} size={52} label={`${opp.name} sprite`} />
                  <div>
                    <div className="gbc-title text-sm">{opp.name}</div>
                    <div className="flex items-center gap-1 text-xs font-black">{opp.title}{isMaster && save.emberMedal && <><PixelIcon kind="medal" size={15} /> Medal won</>}</div>
                    <div className="text-xs font-bold">Your record vs them: {recordVs(save, key)}</div>
                    <div className="text-xs font-black" style={{ color: rewardReady ? "#1e6b34" : "#7a5b00" }}>
                      {rewardReady
                        ? `Win reward ready: Ashenmere Pack + ${REWARD_COINS[key]} tokens`
                        : `Next win reward ${formatWait(rewardAt)} (rematch any time)`}
                    </div>
                  </div>
                </div>
                <div className="mt-3 flex gap-2">
                  <button type="button" className="gbc-btn flex-1" aria-label={`Talk to ${opp.name}`} onClick={() => setTalking(key)}>Talk</button>
                  <button type="button" className="gbc-btn gbc-btn-primary flex-1" disabled={locked}
                    aria-label={`Duel ${opp.name}`} onClick={() => onDuel(key)}>
                    {locked
                      ? <span className="inline-flex items-center gap-1.5"><PixelIcon kind="lock" size={17} /> {lockout ? "Lockout" : "Locked"}</span>
                      : <span className="inline-flex items-center gap-1.5"><PixelIcon kind="swords" size={17} /> Duel!</span>}
                  </button>
                </div>
                {lockout && (
                  <p className="mt-2 text-xs font-bold">
                    Forfeit lockout — rematch available {formatWait(lockoutUntil(save, key))}.
                  </p>
                )}
                {locked && !lockout && <p className="mt-2 text-xs font-bold">{lockText(key)}</p>}
              </div>
            );
          })}
        </div>
      </div>
      <div className="mt-3">
        <DialogueBox speaker={OPPONENTS[talking].name} npc={OPPONENTS[talking].npc}
          text={talkText(talking)} />
      </div>
      <button type="button" className="gbc-btn mt-3 w-full" onClick={onBack}>
        ← Exit to Ashenmere Heights
      </button>
    </div>
  );
}

function QuestLogScreen({ save, onAccept, onClaim, onBack }: {
  save: Save;
  onAccept: (q: QuestId) => Promise<string>;
  onClaim: (q: QuestId, choice?: QuestChoice) => Promise<string>;
  onBack: () => void;
}) {
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const run = async (fn: () => Promise<string>) => {
    setBusy(true);
    try { setMessage(await fn()); } catch (e) { setMessage(e instanceof Error ? e.message : String(e)); }
    setBusy(false);
  };
  const serene = (save.stillfistWins.stillfistSerene ?? 0) > 0;
  const kaito = (save.stillfistWins.stillfistKaito ?? 0) > 0;
  const arcaneOwned = CARDS.filter((c) => c.type === "Arcane" && (save.collection[c.id] ?? 0) > 0).length;
  const braziers = [1, 2, 3].filter((n) => save.flags[`brazier${n}`]).length;
  const glider = !!save.flags.gliderRepaired;
  const feathers = ["aelder-0163", "aelder-0166", "aelder-0156"].filter((id) => (save.collection[id] ?? 0) > 0).length;
  const parcels = ["Wicket", "Bell", "Fenn"].filter((r) => save.flags[`parcel${r}`]).length;
  const parcelDeadline = save.flags.questPostHasteDeadline ?? 0;
  const parcelMins = Math.max(0, Math.ceil((parcelDeadline - Date.now()) / 60000));
  const circuitDistinct = ["islandSasha", "islandTess", "islandHollis", "islandSable", "islandOpal", "islandKade"]
    .filter((o) => (save.islandWins[o] ?? 0) > 0).length;
  const quests: {
    id: QuestId; title: string; giver: string; desc: string; progress: string;
    state: number; complete: boolean; reward: string;
  }[] = [
    {
      id: "islandCircuit", title: "Island Circuit", giver: "Milo, by the Packwright in Kingsport",
      desc: "Defeat 3 distinct roaming island battlers: Sasha (Ember), Tess (Storm), and Hollis (Mundane) in Kingsport; Sable (Grave), Opal (Arcane), and Kade (War) in Oreholm Harbour. Each also pays a pack + 10-15 tokens once per 24 hours. Wins earned before accepting count.",
      progress: `${Math.min(3, circuitDistinct)} of 3 distinct battlers beaten (${circuitDistinct} of 6 total)`,
      state: save.flags.questIslandCircuit ?? 0, complete: circuitDistinct >= 3,
      reward: "Choice of ONE Duelist: Captain Rowan's Orders OR Quartermaster Blythe OR Tamsin, Bard of the Blue Boar OR Summoning Crystal",
    },
    {
      id: "main", title: "Two Palms, One Medal", giver: "Abbess Lian, Stillfist Tower plaza",
      desc: "Defeat both Stillfist masters: Master Serene (beat Wren + Pell first) and Master Kaito (beat Bram + Aya first).",
      progress: `Serene ${serene ? "defeated" : "undefeated"} · Kaito ${kaito ? "defeated" : "undefeated"}${save.stillfistMedal ? " · Open Palm Medal won" : ""}`,
      state: save.flags.questMain ?? 0, complete: serene && kaito,
      reward: "Choice: Pixie Courtier OR Ser of Courage",
    },
    {
      id: "tetsu", title: "Stand Where You Stand", giver: "Old Monk Tetsu, meditation huts",
      desc: "Win 3 duels without retreating (any opponent; switching by card effect is fine).",
      progress: `${Math.min(3, save.flags.questTetsuProgress ?? 0)} of 3 no-retreat wins`,
      state: save.flags.questTetsu ?? 0, complete: (save.flags.questTetsuProgress ?? 0) >= 3,
      reward: "Sash of Second Wind ×2",
    },
    {
      id: "noa", title: "The Arcane Catalogue", giver: "Scribe Noa, Lyceum Hall",
      desc: "Own 10 different Arcane printings (duplicates don't count). Warhaven Packs help.",
      progress: `${arcaneOwned} of 10 different Arcane printings owned`,
      state: save.flags.questNoa ?? 0, complete: arcaneOwned >= 10,
      reward: "Bell of the Abbey of Mercy ×2 + 50 Duel Tokens",
    },
    {
      id: "emberMain", title: "The Cold Column", giver: "Sister Bell, Ashenmere Heights club plaza",
      desc: "Warm the column: beat Pippa and Dario at the Ashenmere Roost Club, relight the 3 terrace braziers, have Wicket repair the glider, then beat Juno and Master Aurelia Vane for the Updraft Medal.",
      progress: `Pippa ${(save.emberWins.emberPippa ?? 0) > 0 ? "beaten" : "unbeaten"} · Dario ${(save.emberWins.emberDario ?? 0) > 0 ? "beaten" : "unbeaten"} · Braziers ${braziers}/3 · Glider ${glider ? "repaired" : "broken"} · Juno ${(save.emberWins.emberJuno ?? 0) > 0 ? "beaten" : "unbeaten"}${save.emberMedal ? " · Updraft Medal won" : ""}`,
      state: save.flags.questEmberMain ?? 0, complete: save.emberMedal && braziers >= 3 && glider,
      reward: "60 Duel Tokens + 1 Ashenmere Pack",
    },
    {
      id: "glassFeathers", title: "Glass Feathers", giver: "Old Tam, Ashenmere Heights market terrace",
      desc: "Own a Starling Hawk, a Eagle of Courage, and a Flame Falcon (any printing) so Old Tam can blow glass feathers from their likeness. Ashenmere Packs at Kiln & Feather are where they fly.",
      progress: `${feathers} of 3 birds owned (Starling Hawk · Eagle of Courage · Flame Falcon)`,
      state: save.flags.questGlassFeathers ?? 0, complete: feathers >= 3,
      reward: "Cinder Pellet ×2 + glass feather keepsake (Tam then sells Ember Pellets)",
    },
    {
      id: "postHaste", title: "Post Haste", giver: "Postmaster Quill, Ashenmere Heights roost hall",
      desc: "Deliver 3 parcels — to Wicket, Sister Bell, and Fenn — within 10 minutes of accepting, before the wind shifts. Late? The run simply restarts with a fresh window.",
      progress: (save.flags.questPostHaste ?? 0) === 1
        ? `${parcels} of 3 parcels delivered · ${parcelMins} min before the wind shifts`
        : `${parcels} of 3 parcels delivered`,
      state: save.flags.questPostHaste ?? 0, complete: parcels >= 3,
      reward: "Forge-Tender's Stoke ×1 (then a daily one-parcel errand for 10 tokens)",
    },
  ];
  return (
    <div className="pt-2">
      <div className="gbc-screen p-4">
        <h1 className="gbc-title flex items-center justify-center gap-2 text-center text-xl" style={{ color: "#1b2340" }}>
          <PixelIcon kind="book" size={26} /> Quest Log
        </h1>
        <p className="mt-1 text-center text-sm font-bold" style={{ color: "#26330a" }}>
          Island, Sanctuary, and Ashenmere Heights quests. Accept here or from the quest-giver in town; rewards grant exactly once.
        </p>
        {message && (
          <p className="gbc-box mx-auto mt-3 max-w-2xl px-3 py-2 text-sm font-black" role="status">{message}</p>
        )}
        <div className="mx-auto mt-4 grid max-w-2xl gap-3">
          {quests.map((q) => (
            <div key={q.id} className="gbc-box p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="gbc-title text-base">{q.title}</div>
                <span className="gbc-box px-2 py-0.5 text-[11px] font-black">
                  {q.state === 2 ? "✓ Complete — reward claimed" : q.state === 1 ? (q.complete ? "★ Ready to claim" : "Active") : "Not accepted"}
                </span>
              </div>
              <p className="mt-1 text-xs font-black" style={{ color: "#5a4632" }}>{q.giver}</p>
              <p className="mt-1 text-sm font-bold">{q.desc}</p>
              <p className="mt-1 text-sm font-black">Progress: {q.progress}</p>
              <p className="mt-1 text-sm font-bold">Reward: {q.reward}</p>
              <div className="mt-3 flex flex-wrap gap-2">
                {q.state === 0 && (
                  <button type="button" className="gbc-btn gbc-btn-primary" disabled={busy}
                    onClick={() => void run(() => onAccept(q.id))}>Accept quest</button>
                )}
                {q.state === 1 && q.complete && q.id === "main" && (<>
                  <button type="button" className="gbc-btn gbc-btn-primary" disabled={busy}
                    onClick={() => void run(() => onClaim("main", "aelder-0013"))}>Claim Pixie Courtier</button>
                  <button type="button" className="gbc-btn gbc-btn-primary" disabled={busy}
                    onClick={() => void run(() => onClaim("main", "aelder-0002"))}>Claim Ser of Courage</button>
                </>)}
                {q.state === 1 && q.complete && q.id === "islandCircuit" && (<>
                  <button type="button" className="gbc-btn gbc-btn-primary" disabled={busy}
                    onClick={() => void run(() => onClaim("islandCircuit", "aelder-0208"))}>Claim Captain Rowan's Orders</button>
                  <button type="button" className="gbc-btn gbc-btn-primary" disabled={busy}
                    onClick={() => void run(() => onClaim("islandCircuit", "aelder-0209"))}>Claim Quartermaster Blythe</button>
                  <button type="button" className="gbc-btn gbc-btn-primary" disabled={busy}
                    onClick={() => void run(() => onClaim("islandCircuit", "aelder-0207"))}>Claim Tamsin, Bard of the Blue Boar</button>
                  <button type="button" className="gbc-btn gbc-btn-primary" disabled={busy}
                    onClick={() => void run(() => onClaim("islandCircuit", "aelder-0212"))}>Claim Summoning Crystal</button>
                </>)}
                {q.state === 1 && q.complete && q.id !== "main" && q.id !== "islandCircuit" && (
                  <button type="button" className="gbc-btn gbc-btn-primary" disabled={busy}
                    onClick={() => void run(() => onClaim(q.id))}>Claim reward</button>
                )}
                {q.state === 1 && !q.complete && (
                  <span className="text-sm font-bold">Keep going — progress updates itself.</span>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
      <button type="button" className="gbc-btn mt-3 w-full" onClick={onBack}>← Back</button>
    </div>
  );
}

function LighthouseScreen({ save, onBack }: { save: Save; onBack: () => void }) {
  return (
    <div className="pt-2">
      <div className="gbc-screen p-4 text-center">
        <h1 className="gbc-title flex items-center justify-center gap-2 text-xl" style={{ color: "#1b2340" }}>
          <PixelIcon kind="wave" size={26} /> Oreholm Lighthouse
        </h1>
        <p className="mx-auto mt-2 max-w-md text-sm font-bold" style={{ color: "#26330a" }}>
          From the gallery you can see the whole harbor — the pier, the boats,
          and across the starting island, the rooftops of Kingsport.
          {save.harborMedal
            ? " The lamp keeper has polished a little brass plaque by the door: it has your name on it, Tide Medalist."
            : " The Oreholm Tide Club's wave banner snaps in the sea breeze below."}
        </p>
        <div className="mt-3 flex flex-wrap items-center justify-center gap-2 text-xs font-black">
          <span className="gbc-box inline-flex items-center gap-1 px-2 py-1">
            <PixelIcon kind="medal" size={15} /> Grove Medal {save.medal ? "won" : "—"}
          </span>
          <span className="gbc-box inline-flex items-center gap-1 px-2 py-1">
            <PixelIcon kind="medal" size={15} /> Tide Medal {save.harborMedal ? "won" : "—"}
          </span>
        </div>
      </div>
      <div className="mt-3">
        <DialogueBox speaker="Pearl" npc="pearl"
          text={save.harborMedal && save.medal
            ? `Both island medals, ${save.playerName || "Ally"}! I keep the lamp lit for duelists like you. Captain June's ferry at the pier begins your journey to Warhaven Sanctuary whenever you're ready.`
            : save.harborMedal
              ? `Tide Medalist ${save.playerName || "Ally"}! One more: the Grove Medal in Kingsport, a walk from here. Captain June's ferry begins the journey once you hold both medals.`
              : "Mind the stairs! Best view in Oreholm Harbour. Marina pays 20 tokens, Reef 25, and Master Coralie 60 — plus a pack each, once a day. The Tide Medal is Coralie's to guard."} />
      </div>
      <button type="button" className="gbc-btn mt-3 w-full" onClick={onBack}>← Back to Oreholm Harbour</button>
    </div>
  );
}

function CottageScreen({ save, onBack }: { save: Save; onBack: () => void }) {
  return (
    <div className="pt-2">
      <div className="gbc-screen p-4 text-center">
        <h1 className="gbc-title flex items-center justify-center gap-2 text-xl" style={{ color: "#1b2340" }}>
          <PixelIcon kind="wave" size={26} /> Fisher's Cottage
        </h1>
        <p className="mx-auto mt-2 max-w-md text-sm font-bold" style={{ color: "#26330a" }}>
          Nets dry by the stove, a kettle sings, and somebody has left a
          booster pack wrapper on the table — Oreholm Harbour runs on duels and tea.
        </p>
      </div>
      <div className="mt-3">
        <DialogueBox speaker="Old Salty" npc="pearl"
          text={save.harborMedal
            ? `Well now, Tide Medalist ${save.playerName || "Ally"} in my cottage! Sit, sit. Coralie's Elder Alligator hasn't looked that surprised in years.`
            : "Mind the nets, youngster. Club tip from an old fisher: Marina punishes a full hand, Reef's shark bites harder hurt, and Coralie's Elder Alligator crunches anything already scratched. Now shoo, the kettle's on."} />
      </div>
      <button type="button" className="gbc-btn mt-3 w-full" onClick={onBack}>← Back to Oreholm Harbour</button>
    </div>
  );
}

// ---------------- Booster ----------------

function BoosterScreen({ pack, onDone, onViewCollection, playerName }: {
  pack: PendingPack; onDone: () => void; onViewCollection: () => void; playerName?: string;
}) {
  const cards = pack.cards;
  const [flipped, setFlipped] = useState<boolean[]>(() => cards.map(() => false));
  const allFlipped = flipped.every(Boolean);
  // Chase celebration: fires exactly once per pack-opening view, the
  // first time a chase card is revealed — a gold Gilded Chase, or
  // a Strider's Chronicle Futuristic Rare / RGB — by tap or Flip all,
  // and never re-triggers on later flips/re-renders.
  const isChase = (id: string) => {
    const d = cardDef(id);
    const tier = artTierOf(d);
    return d.rarity === "Gilded Chase" || tier === "Prism" || tier === "Visionary";
  };
  const chaseLabel = (id: string) => {
    const tier = artTierOf(cardDef(id));
    return tier === "Prism" ? "RGB CHASE!" : tier === "Visionary" ? "FUTURISTIC CHASE!" : "GOLD CHASE!";
  };
  const [goldFlare, setGoldFlare] = useState(false);
  const goldCelebratedRef = useRef(false);
  const revealedGold = cards.filter((id, i) => flipped[i] && isChase(id));
  useEffect(() => {
    if (revealedGold.length > 0 && !goldCelebratedRef.current) {
      goldCelebratedRef.current = true;
      setGoldFlare(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [revealedGold.length]);
  const confetti = useMemo(() => Array.from({ length: 40 }, (_, i) => ({
    left: (i * 37 + 11) % 100,
    delay: (i % 10) * 0.09,
    duration: 2.4 + (i % 7) * 0.35,
    size: 6 + (i % 4) * 3,
    rotate: (i * 53) % 360,
    color: ["#ffd60a", "#ffb703", "#fff3b0", "#f4a261", "#ffe873"][i % 5] as string,
    round: i % 3 === 0,
  })), []);
  // Best pull by sell value (RGB 300 tops the gold chase's 150).
  const best = cards.map(cardDef).sort((a, b) => sellValueFor(b) - sellValueFor(a))[0];
  const packCounts: Record<string, number> = {};
  for (const id of cards) packCounts[id] = (packCounts[id] ?? 0) + 1;
  const newCount = Object.keys(packCounts).filter((id) => !(pack.ownedBefore[id] ?? 0)).length;
  return (
    <div className="relative pt-2">
      {goldFlare && (
        <>
          <div className="gold-flash" aria-hidden="true" />
          <div className="gold-burst" aria-hidden="true" />
          <div className="gold-confetti" aria-hidden="true">
            {confetti.map((piece, i) => (
              <span key={i} className="gold-confetti-piece" style={{
                left: `${piece.left}%`,
                width: piece.size, height: piece.round ? piece.size : piece.size * 0.45,
                background: piece.color,
                borderRadius: piece.round ? "50%" : 2,
                animationDelay: `${piece.delay}s`,
                animationDuration: `${piece.duration}s`,
                ["--gold-rotate" as string]: `${piece.rotate}deg`,
              }} />
            ))}
          </div>
        </>
      )}
      <div className="gbc-screen p-4 text-center">
        <div className="flex justify-center"><BoosterPackArt size={76} /></div>
        <h1 className="gbc-title mt-1 text-xl" style={{ color: "#1b2340" }}>{pack.source}!</h1>
        <p className="text-sm font-bold" style={{ color: "#26330a" }}>
          {playerName ? `${playerName}, ` : ""}these {cards.length} cards are already added to your collection — tap each card to reveal it.
          {pack.source === "Strider's Chronicle Pack"
            ? " Slot 1 was your guaranteed Forest Strider Rare — the last slot is the chase: SIR, Classic, Futuristic Rare, or the 0.5% RGB Imp Prince!"
            : ` The last slot can hide an Ultra Rare — or an extremely rare gold Gilded Chase (${GOLD_ODDS_LONG})!`}
        </p>
        <p className="gbc-box mx-auto mt-2 max-w-md px-3 py-1.5 text-sm font-black" role="status">
          ✓ Added to your collection{newCount > 0 ? ` · ${newCount} new printing${newCount === 1 ? "" : "s"}!` : " · all duplicates — deck-building fuel!"}
        </p>
        {goldFlare && (
          <p className="gold-chase-banner gbc-title mx-auto mt-3 max-w-md px-3 py-2 text-base" role="status" aria-live="polite" aria-atomic="true">
            ★ {revealedGold.map((id) => `${chaseLabel(id)} ${cardDef(id).name}`).join(" + ")} — {revealedGold.map((id) => rarityLabelOf(cardDef(id))).join(" + ")}!
            <span className="block text-xs">{revealedGold.some((id) => artTierOf(cardDef(id)) === "Prism")
              ? "An RGB pull — about 1 in 200 Strider's Chronicle packs!"
              : revealedGold.some((id) => artTierOf(cardDef(id)) === "Visionary")
                ? "A Futuristic Rare chase-slot pull!"
                : `A ${GOLD_ODDS} pull — about 1 in 100,000 packs!`}</span>
          </p>
        )}
        <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-5">
          {cards.map((cardId, i) => {
            const before = pack.ownedBefore[cardId] ?? 0;
            const after = before + (packCounts[cardId] ?? 0);
            const isNew = before === 0;
            const isGold = isChase(cardId);
            return (
              <button key={i} type="button"
                className={flipped[i] && isGold ? "gold-card-emphasis" : undefined}
                aria-label={flipped[i] ? `${cardDef(cardId).name}, ${rarityLabelOf(cardDef(cardId))}${isGold ? ", chase pull" : ""}${isNew ? ", new" : ""}, owned ${after}` : `Reveal card ${i + 1}`}
                onClick={() => setFlipped((f) => f.map((v, j) => (j === i ? true : v)))}
                style={{ padding: 0, background: "transparent", border: "none", cursor: "pointer", minHeight: 150 }}>
                {flipped[i] ? (
                  <div className="gbc-flip h-full">
                    <CardFace cardId={cardId} compact owned={after} />
                    <span className="mt-1 block text-[11px] font-black" style={{ color: isGold ? "#8a5a00" : isNew ? "#c1121f" : "#26330a" }}>
                      {isGold ? `★ ${chaseLabel(cardId)} ` : ""}{tierLabelOf(cardDef(cardId)) ? `${tierLabelOf(cardDef(cardId))} · ` : ""}{isNew ? "★ NEW! " : ""}Owned ×{after}{before > 0 ? ` (was ×${before})` : ""}
                    </span>
                  </div>
                ) : (
                  <div style={{
                    height: "100%", minHeight: 150, borderRadius: 10, border: "3px solid #1b2340",
                    background: "radial-gradient(rgba(255,255,255,.25) 1.2px, transparent 1.8px) 0 0 / 10px 10px, linear-gradient(160deg,#4361ee,#7b2ff7 55%,#3a0ca3)",
                    display: "flex", flexDirection: "column", gap: 4, alignItems: "center", justifyContent: "center",
                    color: "#ffd60a", fontWeight: 900, fontSize: 13, boxShadow: "3px 3px 0 rgba(10,16,40,.4)",
                  }}>
                    <PixelIcon kind="ball" size={40} />
                    TAP TO REVEAL
                  </div>
                )}
              </button>
            );
          })}
        </div>
        {allFlipped && best && (
          <p className="mt-3 font-black" style={{ color: "#1a1c2c" }}>
            Best pull: {best.name} ({rarityLabelOf(best)}){isChase(best.id) ? ` — ${chaseLabel(best.id)}` : ""}
          </p>
        )}
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        {!allFlipped && (
          <button type="button" className="gbc-btn flex-1" onClick={() => setFlipped(cards.map(() => true))}>Flip all</button>
        )}
        <button type="button" className="gbc-btn flex-1" disabled={!allFlipped} onClick={onViewCollection}>
          View in collection
        </button>
        <button type="button" className="gbc-btn gbc-btn-primary flex-1" disabled={!allFlipped} onClick={onDone}>
          Done — cards are in my collection
        </button>
      </div>
    </div>
  );
}

// ---------------- Battle ----------------

function HpBar({ ip }: { ip: InPlay }) {
  const max = maxHp(ip);
  const left = remainingHp(ip);
  const pct = Math.max(0, Math.min(100, (left / max) * 100));
  const color = pct > 50 ? "#2d9d4e" : pct > 25 ? "#f2c418" : "#d90429";
  return (
    <div>
      <div style={{ height: 10, border: "2px solid #1a1c2c", borderRadius: 5, background: "#f8f7ee", overflow: "hidden" }}>
        <div style={{ width: `${pct}%`, height: "100%", background: color, transition: "width .4s" }} />
      </div>
      <div className="text-[11px] font-black leading-tight">{left}/{max} HP</div>
      {ip.damage > 0 && <div className="text-[11px] font-black leading-tight" style={{ color: "#9d0208" }}>{ip.damage} dmg taken</div>}
    </div>
  );
}

function InPlayView({ ip, size, onClick, label, position, highlighted = false, abilityReady = false }: {
  ip: InPlay; size: number; onClick?: () => void; label: string;
  position?: string; highlighted?: boolean; abilityReady?: boolean;
}) {
  const d = defOf(ip);
  return (
    <button type="button" data-inplay-uid={ip.uid}
      aria-label={`${label}${position ? `, ${position}` : ""}; ${inPlaySummary(ip, position ?? "in play")}`}
      onClick={onClick}
      style={{
        background: highlighted ? "rgba(255,214,10,.45)" : "transparent",
        border: highlighted ? "4px solid #d90429" : "4px solid transparent",
        borderRadius: 12,
        padding: 2, cursor: onClick ? "pointer" : "default",
        width: size >= 80 ? size + 38 : size + 50, flex: "0 0 auto", textAlign: "center",
        transform: highlighted ? "scale(1.06)" : undefined,
        boxShadow: highlighted ? "0 0 0 3px #ffd60a, 4px 4px 0 rgba(10,16,40,.45)" : undefined,
        position: "relative", zIndex: highlighted ? 2 : undefined,
        transition: "transform .15s, background .15s",
      }}>
      {highlighted && (
        <span className="gbc-blink block text-[11px] font-black" style={{ color: "#d90429" }}>▼ SELECTED ▼</span>
      )}
      <span className="relative flex justify-center">
        <span aria-hidden="true" style={{
          position: "absolute", bottom: 1, width: size * 0.78, height: Math.max(6, size * 0.13),
          borderRadius: "50%", background: "rgba(20,60,30,.35)",
        }} />
        <span className="relative">
          <CreatureArt cardId={d.id} size={size} backdrop={false} />
        </span>
      </span>
      <span className="hp-plate mt-0.5 block px-1.5 py-1">
        {position && (
          <span className="mb-0.5 inline-block rounded px-1 text-[10px] font-black leading-tight"
            style={{ background: highlighted ? "#d90429" : "#1b2340", color: "#fdf6df" }}>
            {position.replace("Your ", "").replace("Opponent's ", "")}{d.prize >= 2 ? ` · ${d.prize} Prizes` : ""}
          </span>
        )}
        <span className="block font-black leading-tight" style={{ overflowWrap: "normal", wordBreak: "normal", fontSize: size >= 80 ? 11 : 10 }}>{d.name}</span>
        <HpBar ip={ip} />
        <span className="mt-0.5 flex flex-wrap items-center justify-center gap-0.5">
          <AttachedReagent ip={ip} pipSize={14} emptyLabel="No Reagent" />
          {ip.gear && (
            <span className="inline-flex items-center gap-0.5 text-[10px] font-black" title={cardDef(ip.gear.cardId).name}>
              <PixelIcon kind="gear" size={12} />{cardDef(ip.gear.cardId).name}
            </span>
          )}
        </span>
        {abilitiesOf(ip).length > 0 && (
          <span className="mt-0.5 block text-[10px] font-black" style={{
            color: abilityReady ? "#fff" : "#c1121f",
            background: abilityReady ? "#c1121f" : "rgba(193,18,31,.12)",
            border: "2px solid #c1121f", borderRadius: 5, padding: "0 3px", lineHeight: 1.25,
          }}>
            ★ {abilitiesOf(ip).map((a) => a.name).join(" · ★ ")}{abilityReady ? " — ready!" : ""}
          </span>
        )}
        {d.crystal && <span className="block text-[10px] font-black" style={{ color: "#4361ee" }}>Crystal</span>}
        {ip.statuses.length > 0 && (
          <span className="block text-[10px] font-black" style={{ color: "#9d0208" }}>{ip.statuses.join(" · ")}</span>
        )}
      </span>
    </button>
  );
}

// Face-down Prize stack: 6 cards set aside from the top of that
// player's own deck at setup. Taken Prizes flip face-up into hand.
function PrizeStack({ left, label }: { left: number; label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5" title={`${label}: ${left} of 6 Prize cards left`}>
      <span aria-label={`${label}: ${left} Prize cards left`} className="inline-flex gap-0.5">
        {Array.from({ length: 6 }).map((_, i) => (
          <span key={i} style={{
            width: 13, height: 18, borderRadius: 2, border: "2px solid #1a1c2c",
            background: i < left
              ? "radial-gradient(rgba(255,255,255,.35) 1px, transparent 1.6px) 0 0 / 6px 6px, linear-gradient(160deg,#4361ee,#7b2ff7)"
              : "rgba(255,255,255,.3)",
            boxShadow: i < left ? "1px 1px 0 rgba(10,16,40,.4)" : undefined,
          }} />
        ))}
      </span>
      <span className="text-[11px] font-black">{left}/6 Prizes</span>
    </span>
  );
}

function BattleScreen({ game, setGame, opponent, origin, playerName, character, lastReward, rewardError = "", rewardPending = false, onRetryReward, unopenedPacks, tutorial = false, onOpenPacks, onTutorialFinish, onTutorialRetry, onExit, onForfeit }: {
  game: Game;
  setGame: (g: Game | null) => void;
  opponent: OpponentKey;
  origin: "club" | "harborClub" | "stillfistClub" | "emberloftClub" | "town" | "lab";
  playerName: string;
  character: string;
  lastReward: { packGranted: boolean; coinsGranted: number; nextRewardAt: number } | null;
  rewardError?: string;
  rewardPending?: boolean;
  onRetryReward?: () => void;
  unopenedPacks: number;
  tutorial?: boolean;
  onOpenPacks: () => void;
  onTutorialFinish?: () => void;
  onTutorialRetry?: () => void;
  onExit: () => void;
  onForfeit: () => void;
}) {
  const [choice, setChoice] = useState<ChoiceRequest | null>(null);
  const [sheet, setSheet] = useState<{ kind: "hand" | "own" | "opp"; uid: string } | null>(null);
  const [setupActive, setSetupActive] = useState<string | null>(null);
  const [setupBench, setSetupBench] = useState<string[]>([]);
  const [showLog, setShowLog] = useState(false);
  const [confirmForfeit, setConfirmForfeit] = useState(false);
  const [highlightUid, setHighlightUid] = useState<string | null>(null);
  const [dismissedTips, setDismissedTips] = useState<string[]>([]);
  const [dismissedPrizeSeq, setDismissedPrizeSeq] = useState(0);
  const logRef = useRef<HTMLDivElement>(null);

  const me = game.players[0];
  const opp = game.players[1];
  const myTurn = game.phase === "main" && game.turn === 0;
  // Turn counter: each player's own turns count up (your Turn 1,
  // their Turn 1, your Turn 2…). turnCount is global half-turns.
  const ownTurn = Math.ceil(game.turnCount / 2);
  const turnLabel = game.phase === "over" ? `Duel over · Turn ${ownTurn}`
    : game.turn === 0 ? `Turn ${ownTurn} — Your turn`
    : `Turn ${ownTurn} — ${opp.name}'s turn`;
  const firstTurnHint = game.phase !== "main" ? ""
    : game.turnCount === 1 ? "Turn 1: first player can't attack, play a Patron, or evolve"
    : game.turnCount === 2 ? "Turn 1: no evolving on your first turn (attacking is fine)"
    : "";
  const oppInfo = OPPONENTS[opponent];
  const forfeitPenalty = tutorial
    ? "You'll leave the tutorial duel. You can restart it or skip to your starter deck from the hall. No penalty."
    : CLUB_OPPONENTS.has(opponent)
      ? `Forfeiting counts as a LOSS vs ${oppInfo.name} on your record, and ${oppInfo.name} won't rematch you for 1 hour (club forfeit lockout). This applies even during setup — you've seen your opening hand. Your collection, tokens, and packs stay as they are.`
      : `Forfeiting counts as a LOSS vs ${oppInfo.name} on your record. No lockout — you can rematch any time. Your collection, tokens, and packs stay as they are.`;

  // AI driver: step the opponent (or its promotion) on a timer.
  useEffect(() => {
    const aiActs = (game.phase === "main" && game.turn === 1) ||
      (game.phase === "promote" && game.promoteQueue.includes(1) && !game.promoteQueue.includes(0));
    if (!aiActs) return;
    const t = setTimeout(() => setGame(aiStep(game)), 750);
    return () => clearTimeout(t);
  }, [game, setGame]);

  useEffect(() => {
    logRef.current?.scrollTo({ top: logRef.current.scrollHeight });
  }, [game.log.length, showLog]);

  const ask = (req: ChoiceRequest) => { setSheet(null); setChoice(req); };
  const ownInPlay = [...(me.active ? [me.active] : []), ...me.bench];
  // Where a creature sits, in words — the label that tells two copies of
  // the same creature apart in every selection menu and on the board.
  const positionOf = (ip: InPlay): string => {
    if (me.active?.uid === ip.uid) return "Your Active";
    const mi = me.bench.findIndex((b) => b.uid === ip.uid);
    if (mi >= 0) return `Your Bench ${mi + 1}`;
    if (opp.active?.uid === ip.uid) return "Opponent's Active";
    const oi = opp.bench.findIndex((b) => b.uid === ip.uid);
    if (oi >= 0) return `Opponent's Bench ${oi + 1}`;
    return "In play";
  };
  const inPlayOptions = (list: InPlay[], sub?: (ip: InPlay) => string | undefined): ChoiceOption[] =>
    list.map((ip) => ({
      key: ip.uid, label: nameOf(ip), cardId: defOf(ip).id, sub: sub?.(ip),
      inPlay: { ip, position: positionOf(ip) },
    }));
  // Previewing a choice option highlights that exact creature on the
  // board; scroll it into the strip above the choice sheet if needed.
  const handlePreview = (uid: string | null) => {
    setHighlightUid(uid);
    if (!uid) return;
    requestAnimationFrame(() => {
      const el = document.querySelector(`[data-inplay-uid="${uid}"]`);
      if (!el) return;
      const r = el.getBoundingClientRect();
      if (r.bottom > window.innerHeight * 0.3 || r.top < 8) {
        const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        el.scrollIntoView({ block: "start", behavior: reduce ? "auto" : "smooth" });
      }
    });
  };

  // ----- choice flows -----
  const searchOptions = (predicate: (d: CardDef) => boolean, alreadyPicked: string[] = []): ChoiceOption[] => {
    const counts = new Map<string, number>();
    for (const c of me.deck) {
      if (predicate(cardDef(c.cardId))) counts.set(c.cardId, (counts.get(c.cardId) ?? 0) + 1);
    }
    const opts: ChoiceOption[] = [];
    for (const [cardId, inDeck] of counts) {
      const picked = alreadyPicked.filter((id) => id === cardId).length;
      const left = inDeck - picked;
      if (left <= 0) continue;
      opts.push({
        key: cardId, label: cardDef(cardId).name, cardId,
        sub: `×${left} in deck${picked ? ` · ${picked} chosen` : ""}`,
      });
    }
    return opts;
  };

  // Sequential "up to N" picker: choose one card at a time (click to
  // choose, copies in deck respected), or stop early with Done. Used
  // for every multi-card search so the PLAYER picks — Call for
  // Family, Stablehand's Mash, Soul Vessel, Gather Strength,
  // Summoning Jutsu, and discard recovery.
  const askPicks = (cfg: {
    title: string;
    max: number;
    options: (picks: string[]) => ChoiceOption[];
    onDone: (picks: string[]) => void;
    // Committed = the deck is being looked at. Rules: once you look,
    // you can't cancel as if the card/attack/Ability never happened —
    // you may take fewer than the max (or none: fail to find), then
    // the deck shuffles. No Cancel button in committed mode.
    committed?: boolean;
  }) => {
    const picks: string[] = [];
    const step = () => {
      if (picks.length >= cfg.max) { cfg.onDone(picks); return; }
      const opts = cfg.options(picks);
      ask({
        title: `${cfg.title} (${picks.length}/${cfg.max} chosen)`,
        mandatory: cfg.committed,
        hint: (cfg.committed
          ? "You're looking at your deck — this can't be cancelled now. "
          : "") + (picks.length
          ? `Chosen so far: ${picks.map((k) => {
              const opt = opts.find((o) => o.key === k);
              return opt?.label ?? cardDef(k).name;
            }).join(", ")}. Pick another, or Done.`
          : "Tap a card to choose it. You may choose fewer than the max."),
        options: [
          ...opts,
          { key: "__done", label: picks.length ? "Done — take only these" : cfg.committed ? "Take none — fail to find" : "Choose none" },
        ],
        onPick: ([k]) => {
          if (!k || k === "__done") { setChoice(null); cfg.onDone(picks); return; }
          picks.push(k);
          step();
        },
      });
    };
    step();
  };

  // Pre-commit gate for a deck search: the player confirms BEFORE any
  // deck contents are shown. Cancelling here restores everything
  // (card unplayed, Patron unused, Ability unused). Confirming
  // opens the deck — from there the choice is mandatory, with
  // take-none / fail-to-find as the only way out.
  const confirmSearch = (cfg: {
    title: string;
    commitLabel: string;
    cancelLabel: string;
    onCommit: () => void;
    onCancel?: () => void;
  }) => {
    ask({
      title: cfg.title,
      hint: "Once you look at your deck, this can't be cancelled — the card/Ability/attack is committed. You may still take no card (fail to find), then your deck shuffles.",
      options: [
        { key: "__commit", label: cfg.commitLabel, sub: "Look at your deck — no cancelling after this" },
        { key: "__cancel", label: cfg.cancelLabel },
      ],
      onPick: ([k]) => {
        if (k === "__commit") cfg.onCommit();
        else if (cfg.onCancel) cfg.onCancel();
        else setChoice(null);
      },
    });
  };
  // Single-card committed search step: deck options + take-none,
  // mandatory (no Cancel). onPick receives a cardId or SEARCH_FAIL.
  const askSearchOne = (title: string, predicate: (d: CardDef) => boolean, onPick: (cardId: string) => void) => {
    ask({
      title,
      mandatory: true,
      hint: "You're looking at your deck — this can't be cancelled now. Take a card, or take none (fail to find); your deck shuffles either way.",
      options: [
        ...searchOptions(predicate),
        { key: SEARCH_FAIL, label: "Take none — fail to find", sub: "Search resolves, deck shuffles" },
      ],
      onPick: ([k]) => onPick(k as string),
    });
  };

  const playAllyFlow = (card: Inst) => {
    const def = cardDef(card.cardId);
    const needs = allyNeedsChoice(def);
    const finish = (ch: Choice) => { setChoice(null); setSheet(null); setGame(playAlly(game, 0, card.uid, ch)); };
    const withDiscard = (ch: Choice) => {
      const e = def.allyEffect;
      const cost = e && "discardCost" in e ? (e.discardCost ?? 0) : 0;
      if (cost <= 0) { finish(ch); return; }
      ask({
        title: `${def.name}: discard ${cost} card(s)`,
        options: me.hand.filter((c) => c.uid !== card.uid)
          .map((c) => ({ key: c.uid, label: cardDef(c.cardId).name, cardId: c.cardId })),
        multiCount: cost,
        onPick: (keys) => finish({ ...ch, discardUids: keys }),
      });
    };
    // Search Duelists commit BEFORE the deck is shown: discard cost
    // first (Summoning Crystal / Soul Vessel — cancelling the cost step
    // backs out cleanly), or an explicit play-and-search confirm
    // (Master Aldric / Quartermaster Blythe / Herdsman's Call / Adventurers' Guild Roster / Stablehand's Mash / Master's
    // Lesson). reveal() then shows the deck as a mandatory choice;
    // taking none fails the search but the card (and Patron for
    // the turn, and any discard cost) is spent.
    const commitSearchDuelist = (reveal: (discardUids?: string[]) => void) => {
      const e = def.allyEffect;
      const cost = e && "discardCost" in e ? (e.discardCost ?? 0) : 0;
      if (cost > 0) {
        ask({
          title: `${def.name}: discard ${cost} card(s), then search your deck`,
          hint: `Confirming pays the discard cost, plays ${def.name}, and opens your deck — after that it can't be cancelled (you may still take no card). Cancel now to back out with nothing spent.`,
          options: me.hand.filter((c) => c.uid !== card.uid)
            .map((c) => ({ key: c.uid, label: cardDef(c.cardId).name, cardId: c.cardId })),
          multiCount: cost,
          onPick: (keys) => reveal(keys),
        });
      } else {
        confirmSearch({
          title: `Play ${def.name} and search your deck?`,
          commitLabel: `Play ${def.name} — search my deck`,
          cancelLabel: `Cancel — don't play ${def.name}`,
          onCommit: () => reveal(undefined),
        });
      }
    };
    if (needs === "targetOwn") {
      const targets = def.sub === "Gear" ? ownInPlay.filter((ip) => !ip.gear)
        : def.allyEffect?.kind === "healAndCure" ? ownInPlay.filter((ip) => ip.damage > 0 || ip.statuses.length > 0)
        : def.allyEffect?.kind === "healCreature" ? ownInPlay.filter((ip) => ip.damage > 0)
        : def.allyEffect?.kind === "healerAnselmaOfKingsport"
          ? ownInPlay.filter((ip) => defOf(ip).prize === 3 && ip.damage > 0)
        : me.bench;
      const title = def.sub === "Gear" ? `Attach ${def.name} to which of your creature?`
        : def.allyEffect?.kind === "healAndCure" ? `${def.name}: heal 30 and remove Special Conditions from which of your creature?`
        : def.allyEffect?.kind === "healCreature" ? `${def.name}: heal which of your creature?`
        : def.allyEffect?.kind === "healerAnselmaOfKingsport"
          ? `${def.name}: heal all damage from which Ascension Rising Alpha creature? (its Reagent returns to your hand)`
        : `${def.name}: switch your Active with which Benched creature?`;
      ask({ title, options: inPlayOptions(targets), onPick: ([k]) => withDiscard({ targetUid: k }) });
    } else if (needs === "targetOpponentBench") {
      ask({
        title: `${def.name} — choose an opponent's Benched creature to switch into the Active Spot`,
        options: inPlayOptions(opp.bench),
        onPick: ([k]) => {
          if (def.allyEffect?.kind === "gustAndSwitch" && me.bench.length > 0) {
            ask({
              title: "Bailiff's Summons — now switch your Active with which of your Benched creature?",
              options: inPlayOptions(me.bench),
              onPick: ([own]) => withDiscard({ targetUid: k, secondaryUid: own }),
            });
          } else withDiscard({ targetUid: k });
        },
      });
    } else if (needs === "search") {
      const e = def.allyEffect;
      const predicate = e?.kind === "searchCreature"
        ? (d: CardDef) => d.category === "Creature" && (
            e.filter === "any" ? true
            : e.filter === "basic" ? d.sub === "Basic"
            : e.filter === "noRuleBox" ? !hasRuleBox(d)
            : d.sub !== "Basic")
        : (d: CardDef) => d.category === "Ally" && (d.sub === "Item" || d.sub === "Gear");
      commitSearchDuelist((discardUids) =>
        askSearchOne(`${def.name}: search your deck`, predicate,
          (k) => finish({ cardId: k, discardUids })));
    } else if (needs === "searchBasicsBench") {
      const e = def.allyEffect;
      const maxHp = e?.kind === "searchBasicsBench" ? e.maxHp : 70;
      const max = Math.min(e?.kind === "searchBasicsBench" ? e.n : 2, 5 - me.bench.length);
      commitSearchDuelist((discardUids) => askPicks({
        title: `${def.name}: choose Basic creature (${maxHp} HP or less) for your Bench`,
        max: Math.max(max, 0),
        committed: true,
        options: (picks) => searchOptions(
          (d) => d.category === "Creature" && d.sub === "Basic" && (d.hp ?? 0) <= maxHp, picks),
        onDone: (picks) => finish({ cardIds: picks, discardUids }),
      }));
    } else if (needs === "searchReagent") {
      const e = def.allyEffect;
      commitSearchDuelist((discardUids) => askPicks({
        title: `${def.name}: choose Basic Reagent cards`,
        max: e?.kind === "searchReagent" ? e.n : 2,
        committed: true,
        options: (picks) => searchOptions((d) => d.sub === "Basic Reagent", picks),
        onDone: (picks) => finish({ cardIds: picks, discardUids }),
      }));
    } else if (needs === "recover") {
      const e = def.allyEffect;
      const eligible = (c: Inst) => e?.kind === "reagentFromDiscard"
        ? cardDef(c.cardId).sub === "Basic Reagent"
        : e?.kind === "docksideSeine"
          ? (cardDef(c.cardId).category === "Creature" && cardDef(c.cardId).type === "Tide") ||
            (cardDef(c.cardId).sub === "Basic Reagent" && cardDef(c.cardId).type === "Tide")
        : cardDef(c.cardId).category === "Creature" || cardDef(c.cardId).sub === "Basic Reagent";
      askPicks({
        title: e?.kind === "docksideSeine"
          ? `${def.name}: shuffle up to 3 Tide creature and/or up to 3 Spring Water into your deck`
          : e?.kind === "recoverFromDiscard" && e.mode === "shuffleDeck"
          ? `${def.name}: choose cards to shuffle into your deck`
          : `${def.name}: choose a card to put into your hand`,
        max: e?.kind === "docksideSeine" ? 6 : e && "n" in e ? e.n : 1,
        options: (picks) => me.discard
          .filter((c) => eligible(c) && !picks.includes(c.uid))
          .map((c) => ({
            key: c.uid, label: cardDef(c.cardId).name, cardId: c.cardId, sub: "in your discard pile",
          })),
        onDone: (picks) => withDiscard({ recoverUids: picks }),
      });
    } else if (needs === "searchTwoFamilies") {
      commitSearchDuelist((discardUids) => askPicks({
        title: `${def.name}: choose up to 2 creature of different types`,
        max: 2,
        committed: true,
        options: (picks) => searchOptions(
          (d) => d.category === "Creature" && !picks.some((id) => cardDef(id).type === d.type), picks),
        onDone: (picks) => finish({ cardIds: picks, discardUids }),
      }));
    } else if (needs === "elixirOfGrowth") {
      const targets = rareCandyTargets(game, 0);
      ask({
        title: "Elixir of Growth: evolve which Basic?",
        hint: targets.length === 0
          ? (rareCandyBlockReason(game, 0) ?? "Elixir of Growth has no valid target right now.")
          : undefined,
        options: targets.map((t) => ({
          key: `${t.basic.uid}:${t.stage2.uid}`, label: nameOf(t.basic), cardId: defOf(t.basic).id,
          sub: `→ ${cardDef(t.stage2.cardId).name}`,
          inPlay: { ip: t.basic, position: positionOf(t.basic) },
        })),
        onPick: ([k]) => {
          const t = targets.find((x) => `${x.basic.uid}:${x.stage2.uid}` === k);
          finish({ targetUid: t?.basic.uid, secondaryUid: t?.stage2.uid });
        },
      });
    } else {
      withDiscard({});
    }
  };

  const attackFlow = (attackIndex: number) => {
    if (!me.active) return;
    const attack = attacksOf(game, 0, me.active)[attackIndex];
    if (!attack) return;
    const finish = (ch: Choice) => { setChoice(null); setSheet(null); setGame(doAttack(game, 0, attackIndex, ch)); };
    const effects = attack.effects ?? [];
    const discardEffect = effects.find((e) => e.kind === "discardReagentForDamage" || e.kind === "discardSelfReagentForDamage");
    const oppInPlay = [...(opp.active ? [opp.active] : []), ...opp.bench];
    const needsBenchTarget = effects.some((e) => e.kind === "benchDamage" || e.kind === "countersBench" || e.kind === "gust") && opp.bench.length > 0;
    const needsAnyTarget = effects.some((e) => e.kind === "damageAnyOpponent" || e.kind === "countersAnyOpponent");
    const needsSwitchSelf = effects.some((e) => e.kind === "switchSelf") && me.bench.length > 0;
    const countEffect = effects.find((e) => e.kind === "discardSelfReagentChoiceForDamage" || e.kind === "discardHandReagentForBonus");
    const needsTwoTargets = effects.some((e) => e.kind === "damageTwoOpponent");
    const needsSearch = effects.some((e) => e.kind === "searchAnyCard");
    const needsOwnBench = effects.some((e) => e.kind === "attachWildHealBench" || e.kind === "moveReagentSelfToBench") && me.bench.length > 0;
    const needsMoveBench = effects.some((e) => e.kind === "moveBenchDamageToActive") && me.bench.some((b) => b.damage > 0);
    const bonusEffect = effects.find((e) => e.kind === "returnReagentForBonus");
    const summonEffect = effects.find((e) => e.kind === "searchCreatureToHand");
    const benchSearchEffect = effects.find((e) => e.kind === "searchBenchBasics");
    const reagentSearchEffect = effects.find((e) => e.kind === "searchReagentToHand");
    const stepOwnBench = (ch: Choice) => {
      if (needsSwitchSelf) {
        ask({
          title: `${attack.name}: switch this creature with which of your Benched creature?`,
          options: inPlayOptions(me.bench),
          onPick: ([k]) => finish({ ...ch, secondaryUid: k }),
        });
      } else if (needsOwnBench) {
        ask({
          title: `${attack.name}: choose 1 of your Benched creature`,
          options: inPlayOptions(me.bench),
          onPick: ([k]) => finish({ ...ch, targetUid: ch.targetUid ?? k, secondaryUid: k }),
        });
      } else if (needsMoveBench) {
        ask({
          title: `${attack.name}: move all damage counters from which of your Benched creature to the opponent's Active?`,
          options: inPlayOptions(me.bench.filter((b) => b.damage > 0), (b) => `${b.damage} damage to move`),
          onPick: ([k]) => finish({ ...ch, targetUid: k }),
        });
      } else finish(ch);
    };
    const stepSearch = (ch: Choice) => {
      const searchEffect = effects.find((e) => e.kind === "searchAnyCard");
      if (!needsSearch || !searchEffect) { stepOwnBench(ch); return; }
      const reveal = () => {
        if ((searchEffect.n ?? 1) > 1) {
          askPicks({
            title: `${attack.name}: search your deck for up to ${searchEffect.n} cards (revealed)`,
            max: searchEffect.n ?? 1,
            committed: true,
            options: (picks) => searchOptions(() => true, picks),
            onDone: (picks) => stepOwnBench({ ...ch, cardIds: picks }),
          });
        } else {
          askSearchOne(`${attack.name}: search your deck`, () => true,
            (k) => stepOwnBench({ ...ch, cardId: k }));
        }
      };
      if (searchEffect.optional) {
        // "You may search" (Shinobi Blade): decline BEFORE looking,
        // or back out of the attack entirely — deck unseen either way.
        ask({
          title: `${attack.name}: search your deck? (optional)`,
          hint: "Once you look at your deck, the search can't be cancelled (you may still take no card).",
          options: [
            { key: "__commit", label: `Attack and search my deck`, sub: "Look at your deck — no cancelling after this" },
            { key: "__skip", label: "Attack without searching" },
            { key: "__cancel", label: `Cancel — don't use ${attack.name}` },
          ],
          onPick: ([k]) => {
            if (k === "__commit") reveal();
            else if (k === "__skip") stepOwnBench({ ...ch, cardId: "__skip" });
            else setChoice(null);
          },
        });
      } else {
        confirmSearch({
          title: `Use ${attack.name} and search your deck?`,
          commitLabel: `Use ${attack.name} — search my deck`,
          cancelLabel: `Cancel — don't use ${attack.name}`,
          onCommit: reveal,
        });
      }
    };
    const stepTargets = (ch: Choice) => {
      if (needsTwoTargets) {
        ask({
          title: `${attack.name}: choose the first target (120 damage)`,
          options: inPlayOptions(oppInPlay, (ip) => ip.uid === opp.active?.uid ? undefined : benchDamageProtection(game, 1, ip, me.active ?? undefined) ?? undefined),
          onPick: ([k]) => ask({
            title: `${attack.name}: choose the second target`,
            options: inPlayOptions(oppInPlay.filter((x) => x.uid !== k), (ip) => ip.uid === opp.active?.uid ? undefined : benchDamageProtection(game, 1, ip, me.active ?? undefined) ?? undefined),
            onPick: ([k2]) => stepSearch({ ...ch, targetUid: k, secondaryUid: k2 }),
          }),
        });
      } else if (needsAnyTarget) {
        ask({
          title: `${attack.name}: choose a target`,
          options: inPlayOptions(oppInPlay, (ip) => ip.uid === opp.active?.uid ? undefined : benchDamageProtection(game, 1, ip, me.active ?? undefined) ?? undefined),
          onPick: ([k]) => stepSearch({ ...ch, targetUid: k }),
        });
      } else if (needsBenchTarget) {
        ask({
          title: `${attack.name}: choose a Benched target`,
          options: inPlayOptions(opp.bench, (ip) => benchDamageProtection(game, 1, ip, me.active ?? undefined) ?? undefined),
          onPick: ([k]) => stepSearch({ ...ch, targetUid: k }),
        });
      } else stepSearch(ch);
    };
    const stepBonus = (ch: Choice) => {
      if (bonusEffect && me.active?.reagent.some((en) => (cardDef(en.cardId).provides ?? []).includes(bonusEffect.reagent))) {
        ask({
          title: `${attack.name}: return a ${bonusEffect.reagent} Reagent to hand for +${bonusEffect.bonus} damage?`,
          options: [
            { key: "1", label: `Yes — ${attack.damage + bonusEffect.bonus} damage`, sub: "Reagent goes back to your hand" },
            { key: "0", label: `No — ${attack.damage} damage`, sub: "Keep Reagent attached" },
          ],
          onPick: ([k]) => stepTargets({ ...ch, count: Number(k) }),
        });
      } else if (benchSearchEffect) {
        // Call for Family (Tide Ray / Storm Ogre): YOU choose which
        // Basics come out of your deck, up to Bench space.
        const max = Math.min(benchSearchEffect.n, 5 - me.bench.length);
        confirmSearch({
          title: `Use ${attack.name} and search your deck?`,
          commitLabel: `Use ${attack.name} — search my deck`,
          cancelLabel: `Cancel — don't use ${attack.name}`,
          onCommit: () => askPicks({
          title: `${attack.name}: choose Basic creature for your Bench`,
          max: Math.max(max, 0),
          committed: true,
          options: (picks) => searchOptions(
            (d) => d.category === "Creature" && d.sub === "Basic" &&
              (!benchSearchEffect.name || d.name === benchSearchEffect.name), picks),
          onDone: (picks) => finish({ ...ch, cardIds: picks }),
          }),
        });
      } else if (reagentSearchEffect) {
        confirmSearch({
          title: `Use ${attack.name} and search your deck?`,
          commitLabel: `Use ${attack.name} — search my deck`,
          cancelLabel: `Cancel — don't use ${attack.name}`,
          onCommit: () => askPicks({
          title: `${attack.name}: choose Basic Reagent cards`,
          max: reagentSearchEffect.n,
          committed: true,
          options: (picks) => searchOptions((d) => d.sub === "Basic Reagent", picks),
          onDone: (picks) => finish({ ...ch, cardIds: picks }),
          }),
        });
      } else if (summonEffect) {
        confirmSearch({
          title: `Use ${attack.name} and search your deck?`,
          commitLabel: `Use ${attack.name} — search my deck`,
          cancelLabel: `Cancel — don't use ${attack.name}`,
          onCommit: () => askPicks({
          title: summonEffect.resistance
            ? `${attack.name}: choose creature with ${summonEffect.resistance} Resistance to put into your hand`
            : `${attack.name}: choose creature to put into your hand`,
          max: summonEffect.n,
          committed: true,
          options: (picks) => searchOptions(
            (d) => d.category === "Creature" && (!summonEffect.resistance || d.resistance === summonEffect.resistance), picks),
          onDone: (picks) => finish({ ...ch, cardIds: picks }),
          }),
        });
      } else stepTargets(ch);
    };
    if (countEffect) {
      const available = countEffect.kind === "discardSelfReagentChoiceForDamage"
        ? Math.min(countEffect.max, me.active.reagent.length)
        : Math.min(countEffect.max, me.hand.filter((c) => cardDef(c.cardId).category === "Reagent").length);
      const base = countEffect.kind === "discardHandReagentForBonus" ? attack.damage : 0;
      ask({
        title: countEffect.kind === "discardSelfReagentChoiceForDamage"
          ? `${attack.name}: discard how much Reagent from this creature?`
          : `${attack.name}: discard how many Reagent cards from your hand?`,
        options: Array.from({ length: available + 1 }).map((_, n) => ({
          key: String(n), label: `${n} Reagent`, sub: `${base + n * countEffect.per} damage`,
        })),
        onPick: ([k]) => stepTargets({ count: Number(k) }),
      });
    } else if (discardEffect) {
      const available = discardEffect.kind === "discardReagentForDamage"
        ? ownInPlay.reduce((s, ip) => s + ip.reagent.filter(
          (en) => cardDef(en.cardId).sub === "Basic Reagent" && cardDef(en.cardId).type === discardEffect.reagent).length, 0)
        : (me.active?.reagent.filter((en) => cardDef(en.cardId).sub === "Basic Reagent").length ?? 0);
      ask({
        title: `${attack.name}: discard how much Reagent?`,
        options: Array.from({ length: available + 1 }).map((_, n) => ({
          key: String(n), label: `${n} Reagent`, sub: `${n * discardEffect.per} damage`,
        })),
        onPick: ([k]) => stepTargets({ count: Number(k) }),
      });
    } else stepBonus({});
  };

  const abilityFlow = (ip: InPlay, chosen?: Ability) => {
    // Multi-Ability creature (incl. Sundered/Ascendant inheritance): the caller
    // picks which Ability; abilityName threads through so the engine
    // resolves that one, not merely the first usable.
    const ab = chosen ?? usableAbilities(game, 0, ip)[0] ?? defOf(ip).ability;
    if (!ab) return;
    const finish = (ch: Choice) => { setChoice(null); setSheet(null); setGame(useAbility(game, 0, ip.uid, { ...ch, abilityName: ab.name })); };
    const oppInPlay = [...(opp.active ? [opp.active] : []), ...opp.bench];
    switch (ab.effect.kind) {
      case "keenSearch":
        confirmSearch({
          title: `Use ${ab.name} and search your deck?`,
          commitLabel: `Use ${ab.name} — search my deck`,
          cancelLabel: `Cancel — don't use ${ab.name}`,
          onCommit: () => askSearchOne(`${ab.name}: search your deck`, () => true,
            (k) => finish({ cardId: k })),
        });
        break;
      case "seekerOfCourage":
        confirmSearch({
          title: `Use ${ab.name} and search your deck?`,
          commitLabel: `Use ${ab.name} — search my deck`,
          cancelLabel: `Cancel — don't use ${ab.name}`,
          onCommit: () => askSearchOne(`${ab.name}: search your deck for a Patron`,
            (d) => d.category === "Ally" && d.sub === "Patron",
            (k) => finish({ cardId: k })),
        });
        break;
      case "embraceOfTheCourt": {
        const targets = ownInPlay.filter((x) => defOf(x).type === "Arcane" && x.damage + 20 < maxHp(x));
        ask({
          title: `${ab.name}: attach Arcane Reagent to… (2 damage counters)`,
          options: inPlayOptions(targets),
          onPick: ([k]) => finish({ targetUid: k }),
        });
        break;
      }
      case "fanTheAscension": {
        const targets = me.bench.filter((b) => defOf(b).type === "Ember");
        ask({ title: `${ab.name}: attach Ember Reagent to which Benched Ember creature?`, options: inPlayOptions(targets), onPick: ([k]) => finish({ targetUid: k }) });
        break;
      }
      case "forgeKinTithe": {
        const targets = ownInPlay.filter((x) => ["Storm Ogre Elder", "Magma Elemental"].includes(nameOf(x)));
        const hasFire = me.hand.some((c) => cardDef(c.cardId).sub === "Basic Reagent" && cardDef(c.cardId).type === "Ember");
        const hasStorm = me.hand.some((c) => cardDef(c.cardId).sub === "Basic Reagent" && cardDef(c.cardId).type === "Storm");
        const stepStorm = (ch: Choice) => {
          if (hasStorm) {
            ask({
              title: `${ab.name}: attach Storm Reagent to…`,
              options: [...inPlayOptions(targets), { key: "__skip", label: "Don't attach Storm" }],
              onPick: ([k]) => finish({ ...ch, secondaryUid: k }),
            });
          } else finish(ch);
        };
        if (hasFire) {
          ask({
            title: `${ab.name}: attach Ember Reagent to…`,
            options: [...inPlayOptions(targets), { key: "__skip", label: "Don't attach Ember" }],
            onPick: ([k]) => stepStorm({ targetUid: k }),
          });
        } else stepStorm({});
        break;
      }
      case "sapflow": {
        const sources = ownInPlay.filter((x) => x.reagent.some(
          (e) => cardDef(e.cardId).sub === "Basic Reagent" && cardDef(e.cardId).type === "Wild"));
        ask({
          title: `${ab.name}: move Wild Reagent from…`,
          options: inPlayOptions(sources),
          onPick: ([k]) => ask({
            title: `${ab.name}: move it to…`,
            options: inPlayOptions(ownInPlay.filter((x) => x.uid !== k)),
            onPick: ([k2]) => finish({ targetUid: k, secondaryUid: k2 }),
          }),
        });
        break;
      }
      case "moveDamage": {
        const sources = ownInPlay.filter((x) => x.damage > 0);
        ask({
          title: `${ab.name}: move damage counters from…`,
          options: inPlayOptions(sources, (x) => `${x.damage} damage on it — move up to 30`),
          onPick: ([k]) => ask({
            title: `${ab.name}: move up to 3 counters to…`,
            options: inPlayOptions(oppInPlay),
            onPick: ([k2]) => finish({ targetUid: k, secondaryUid: k2 }),
          }),
        });
        break;
      }
      case "discardDraw":
        ask({
          title: `${ab.name}: discard a card to draw 2`,
          options: me.hand.map((c) => ({ key: c.uid, label: cardDef(c.cardId).name, cardId: c.cardId })),
          onPick: ([k]) => finish({ discardUids: [k as string] }),
        });
        break;
      case "knightsReconnaissance": {
        const top = me.deck.slice(0, 2);
        const seen = new Set<string>();
        const options: ChoiceOption[] = [];
        for (const c of top) {
          if (seen.has(c.cardId)) continue;
          seen.add(c.cardId);
          options.push({ key: c.cardId, label: cardDef(c.cardId).name, cardId: c.cardId, sub: "Put into hand" });
        }
        confirmSearch({
          title: `Use ${ab.name} and look at the top 2 cards of your deck?`,
          commitLabel: `Use ${ab.name} — look at the top 2`,
          cancelLabel: `Cancel — don't use ${ab.name}`,
          onCommit: () => ask({
            title: `${ab.name}: top of deck — take which card?`,
            hint: "You've looked at the top of your deck — this can't be cancelled now. Take 1; the other goes to the bottom.",
            mandatory: true,
            options,
            onPick: ([k]) => finish({ cardId: k }),
          }),
        });
        break;
      }
      case "washAshore": {
        const sources = me.bench.filter((b) => b.reagent.some(
          (e) => (cardDef(e.cardId).provides ?? []).includes("Tide")));
        ask({
          title: `${ab.name}: move a Tide Reagent from which Benched creature to your Active?`,
          options: inPlayOptions(sources),
          onPick: ([k]) => finish({ targetUid: k }),
        });
        break;
      }
      case "mortalThrowingStar":
        ask({
          title: `${ab.name}: place 6 damage counters on… (discard a Tide Reagent)`,
          options: inPlayOptions(oppInPlay, (x) => remainingHp(x) <= 60 ? "6 counters = KO!" : undefined),
          onPick: ([k]) => finish({ targetUid: k }),
        });
        break;
      case "fireReading": {
        const fires = me.hand.filter((c) => cardDef(c.cardId).sub === "Basic Reagent" && cardDef(c.cardId).type === "Ember");
        ask({
          title: `${ab.name}: discard a Brimstone Ash to draw until you have 7 cards`,
          options: fires.map((c) => ({ key: c.uid, label: cardDef(c.cardId).name, cardId: c.cardId })),
          onPick: ([k]) => finish({ discardUids: [k as string] }),
        });
        break;
      }
      case "goldenPhoenixFlame": {
        const targets = me.bench.filter((b) => defOf(b).bondGroup === "ember-bond");
        ask({
          title: `${ab.name}: attach up to 2 Brimstone Ash from your hand to which Benched bonded creature?`,
          options: inPlayOptions(targets),
          onPick: ([k]) => finish({ targetUid: k }),
        });
        break;
      }
      case "hearthCall":
        confirmSearch({
          title: `Use ${ab.name} and search your deck?`,
          commitLabel: `Use ${ab.name} — search my deck`,
          cancelLabel: `Cancel — don't use ${ab.name}`,
          onCommit: () => askPicks({
            title: `${ab.name}: choose up to 3 Mundane creature (100 HP or less) to put into your hand`,
            max: 3,
            committed: true,
            options: (picks) => searchOptions(
              (d) => d.category === "Creature" && d.type === "Mundane" && (d.hp ?? 0) <= 100, picks),
            onDone: (picks) => finish({ cardIds: picks }),
          }),
        });
        break;
      case "drawOfStores": {
        const reagents = me.hand.filter((c) => cardDef(c.cardId).category === "Reagent");
        ask({
          title: `${ab.name}: discard an Reagent card from your hand, then draw up to 3`,
          options: reagents.map((c) => ({ key: c.uid, label: cardDef(c.cardId).name, cardId: c.cardId })),
          onPick: ([k]) => ask({
            title: `${ab.name}: draw how many cards?`,
            options: [3, 2, 1, 0].map((n) => ({ key: String(n), label: `Draw ${n}` })),
            onPick: ([n]) => finish({ discardUids: [k as string], count: Number(n) }),
          }),
        });
        break;
      }
      case "eldersControl": {
        const top = me.deck.slice(0, 4);
        const seen = new Set<string>();
        const options: ChoiceOption[] = [];
        for (const c of top) {
          if (seen.has(c.cardId)) continue;
          seen.add(c.cardId);
          options.push({ key: c.cardId, label: cardDef(c.cardId).name, cardId: c.cardId, sub: "Put into hand" });
        }
        confirmSearch({
          title: `Use ${ab.name} and look at the top 4 cards of your deck?`,
          commitLabel: `Use ${ab.name} — look at the top 4`,
          cancelLabel: `Cancel — don't use ${ab.name}`,
          onCommit: () => ask({
            title: `${ab.name}: top of deck — take which card?`,
            hint: "You've looked at the top of your deck — this can't be cancelled now. Take 1; the rest go to the bottom.",
            mandatory: true,
            options: [...options, { key: SEARCH_FAIL, label: "Take none", sub: "All 4 go to the bottom" }],
            onPick: ([k]) => finish({ cardId: k }),
          }),
        });
        break;
      }
      case "tidesReshaped":
        // Opponent picks your switch (engine auto-picks adversarially);
        // you pick theirs.
        if (opp.bench.length === 0) { finish({}); break; }
        ask({
          title: `${ab.name}: switch the opponent's Active with which of their Benched creature?`,
          hint: `${opp.name} chooses which of your Benched creature becomes your Active.`,
          options: inPlayOptions(opp.bench),
          onPick: ([k]) => finish({ targetUid: k }),
        });
        break;
      case "signalOfTheHunt":
        ask({
          title: `${ab.name}: attach a Mandrake Root, then drag which Benched creature to the Active Spot?`,
          options: inPlayOptions(opp.bench),
          onPick: ([k]) => finish({ targetUid: k }),
        });
        break;
      case "roadOfTheSun":
        if (me.active?.uid !== ip.uid) { finish({}); break; }
        ask({
          title: `${ab.name}: switch your Active with which of your Benched creature?`,
          options: inPlayOptions(me.bench),
          onPick: ([k]) => finish({ targetUid: k }),
        });
        break;
      case "birthOfStars":
        confirmSearch({
          title: `Use ${ab.name} (Legendary Power, once per game) and search your deck for up to 2 cards?`,
          commitLabel: `Use ${ab.name} — search my deck`,
          cancelLabel: `Cancel — don't use ${ab.name}`,
          onCommit: () => askPicks({
            title: `${ab.name}: choose up to 2 cards to put into your hand`,
            max: 2,
            committed: true,
            options: (picks) => searchOptions(() => true, picks),
            onDone: (picks) => finish({ cardIds: picks }),
          }),
        });
        break;
      case "birdFlapping":
      case "stokeTheInnerFire":
      case "intrepidEmbersteelSword":
        // No choice: attach/convert/resolve automatically (Intrepid
        // Sword also ends the turn, in the engine).
        finish({});
        break;
      case "huntFromTheThermals":
      case "seekerOfBrightThings":
        // Sky Hunt flips a coin (no choice); Jewel Seeker triggers on
        // evolving, handled in the evolve flow — never an activation.
        finish({});
        break;
      default:
        finish({});
    }
  };

  const groundsFlow = () => {
    if (!game.grounds) return;
    const def = cardDef(game.grounds.inst.cardId);
    const finish = (ch: Choice) => { setChoice(null); setGame(useGrounds(game, 0, ch)); };
    if (def.groundsEffect?.kind === "searchBasicBench") {
      confirmSearch({
        title: `Use ${def.name} and search your deck?`,
        commitLabel: `Use ${def.name} — search my deck`,
        cancelLabel: `Cancel — don't use ${def.name}`,
        onCommit: () => askSearchOne(`${def.name}: search a Basic`,
          (d) => d.category === "Creature" && d.sub === "Basic",
          (k) => finish({ cardId: k })),
      });
    } else if (def.groundsEffect?.kind === "searchFamilyHand") {
      confirmSearch({
        title: `Use ${def.name} and search your deck?`,
        commitLabel: `Use ${def.name} — search my deck`,
        cancelLabel: `Cancel — don't use ${def.name}`,
        onCommit: () => askSearchOne(`${def.name}: search a Grave creature`,
          (d) => d.category === "Creature" && d.type === "Grave",
          (k) => finish({ cardId: k })),
      });
    } else if (def.groundsEffect?.kind === "switchTide") {
      ask({
        title: `${def.name}: switch your Active Tide creature with…`,
        options: inPlayOptions(me.bench.filter((b) => defOf(b).type === "Tide")),
        onPick: ([k]) => finish({ targetUid: k }),
      });
    } else finish({});
  };

  // ----- setup phase -----
  if (game.phase === "setup") {
    const basics = me.hand.filter((c) => cardDef(c.cardId).category === "Creature" && cardDef(c.cardId).sub === "Basic");
    return (
      <div className="pt-2">
        <DialogueBox speaker={oppInfo.name} npc={oppInfo.npc} text={oppInfo.pre} />
        <div className="gbc-screen mt-3 p-4">
          <div className="flex items-center justify-center gap-3">
            <DuelistSprite character={character} size={44} label={`${playerName} sprite`} />
            <span className="gbc-title text-base" style={{ color: "#1a1c2c" }}>{playerName} vs {oppInfo.name}</span>
            <NpcSprite kind={oppInfo.npc} size={44} label={`${oppInfo.name} sprite`} />
          </div>
          <div className="mt-2 flex justify-center" role="status" aria-label={`Setup. ${game.firstPlayer === 0 ? "You go" : `${oppInfo.name} goes`} first, then Turn 1 begins.`}>
            <span className="gbc-box px-3 py-1 text-sm font-black">
              Setup — {game.firstPlayer === 0 ? "you go" : `${oppInfo.name} goes`} first · Turn 1 next
            </span>
          </div>
          <h2 className="gbc-title mt-2 text-center text-base" style={{ color: "#1a1c2c" }}>Set up your side</h2>
          <p className="mt-1 text-center text-sm font-bold" style={{ color: "#26330a" }}>
            {game.coinFlip} Tap a Basic creature to make it Active, tap others to Bench them (up to 5).
          </p>
          <div className="gbc-box mx-auto mt-2 max-w-lg p-3 text-left text-[13px] font-bold leading-relaxed">
            {tutorial ? (
              <>
                <span className="gbc-title block text-xs">Master Aldric's lesson — setup</span>
                The coin toss decided who goes first: heads, so YOU go first. Going first
                has a price — on your first turn you draw as usual, but you can't attack
                or play a Patron, and neither of us can evolve on our own first turn
                (unless a card specifically says so). That gives the second player a fair
                start. Pick 1 Active creature (it does the fighting) and Bench
                the rest (backups, up to 5). When we start, 6 Prize cards go face-down from
                the top of each deck — Knock Out a creature and you take Prize card(s) from
                your own stack into your hand.
              </>
            ) : (
              <>
                After setup, 6 Prize cards go face-down from the top of each deck. Knock Out
                a creature to take Prize card(s) into your hand (1 regular · 2 ex · 3 Ascended) —
                take all 6 to win.
              </>
            )}
          </div>
          <div className="mt-3 flex flex-wrap justify-center gap-2">
            {me.hand.map((c) => {
              const d = cardDef(c.cardId);
              const isBasicCard = d.category === "Creature" && d.sub === "Basic";
              const role = setupActive === c.uid ? "ACTIVE" : setupBench.includes(c.uid) ? "BENCH" : "";
              return (
                <button key={c.uid} type="button" disabled={!isBasicCard}
                  aria-label={`${d.name}${role ? ` (${role})` : ""}`}
                  onClick={() => {
                    if (!setupActive || setupActive === c.uid) {
                      setSetupActive(setupActive === c.uid ? null : c.uid);
                      setSetupBench((b) => b.filter((u) => u !== c.uid));
                    } else if (setupBench.includes(c.uid)) {
                      setSetupBench((b) => b.filter((u) => u !== c.uid));
                    } else if (setupBench.length < 5) {
                      setSetupBench((b) => [...b, c.uid]);
                    }
                  }}
                  style={{
                    width: 104, padding: 0, background: "transparent", cursor: isBasicCard ? "pointer" : "default",
                    border: role === "ACTIVE" ? "4px solid #d90429" : role === "BENCH" ? "4px solid #4361ee" : "4px solid transparent",
                    borderRadius: 12, opacity: isBasicCard ? 1 : 0.55,
                  }}>
                  <CardFace cardId={c.cardId} compact />
                  {role && <span className="block text-center text-xs font-black text-white">{role}</span>}
                </button>
              );
            })}
          </div>
          {basics.length === 0 && <p className="mt-2 text-center font-bold">No Basic creature?! (Mulligans should have fixed this.)</p>}
          <button type="button" className="gbc-btn gbc-btn-primary mt-4 w-full text-lg" disabled={!setupActive}
            onClick={() => setupActive && setGame(confirmSetup(game, setupActive, setupBench))}>
            {tutorial ? "Start the tutorial duel!" : "Start the duel!"}
          </button>
          <button type="button" className="gbc-btn mt-2 w-full" onClick={() => setConfirmForfeit(true)}>{tutorial ? "Back to the Lab" : "Forfeit duel"}</button>
        </div>
        <LogPanel game={game} logRef={logRef} />
        {confirmForfeit && (
          <Modal title="Forfeit this duel?" onClose={() => setConfirmForfeit(false)}>
            <p className="text-sm">{forfeitPenalty}</p>
            <div className="mt-4 flex gap-2">
              <button type="button" className="gbc-btn gbc-btn-danger flex-1" onClick={onForfeit}>Forfeit</button>
              <button type="button" className="gbc-btn flex-1" onClick={() => setConfirmForfeit(false)}>Keep dueling</button>
            </div>
          </Modal>
        )}
      </div>
    );
  }

  const sheetHand = sheet?.kind === "hand" ? me.hand.find((c) => c.uid === sheet.uid) : undefined;
  const sheetOwn = sheet?.kind === "own" ? ownInPlay.find((ip) => ip.uid === sheet.uid) : undefined;
  const sheetOpp = sheet?.kind === "opp"
    ? [...(opp.active ? [opp.active] : []), ...opp.bench].find((ip) => ip.uid === sheet.uid) : undefined;
  const promoteNeeded = game.phase === "promote" && game.promoteQueue.includes(0);

  return (
    <div className="pt-2">
      {/* Opponent side */}
      <div className="arena-screen p-3">
        <div className="mb-2 flex flex-wrap items-center justify-center gap-2" role="status" aria-label={`Turn counter: ${turnLabel}${firstTurnHint ? `. ${firstTurnHint}` : ""}`}>
          <span className="gbc-box px-3 py-1 text-sm font-black" style={{
            background: game.phase !== "over" && game.turn === 0
              ? "linear-gradient(180deg,#ffe873,#ffd60a)" : "linear-gradient(180deg,#fffdf2,#f3e9c8)",
          }}>{turnLabel}</span>
          {firstTurnHint && (
            <span className="gbc-box px-2.5 py-1 text-xs font-black" style={{ background: "linear-gradient(180deg,#ffd6d6,#ffb3b3)" }}>
              {firstTurnHint}
            </span>
          )}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-black" style={{ color: "#1a1c2c" }}>
          <span>{opp.name} · Hand {opp.hand.length} · Deck {opp.deck.length} · Discard {opp.discard.length}{(opp.lostZone?.length ?? 0) > 0 ? ` · Lost Zone ${opp.lostZone?.length}` : ""}</span>
          <PrizeStack left={opp.prizes.length} label="Opponent Prizes" />
        </div>
        <div className="mt-2 flex flex-wrap justify-center gap-1.5">
          {opp.bench.map((ip, i) => (
            <InPlayView key={ip.uid} ip={ip} size={46} label={`Opponent Benched ${nameOf(ip)}`}
              position={`Opponent's Bench ${i + 1}`} highlighted={highlightUid === ip.uid}
              onClick={() => setSheet({ kind: "opp", uid: ip.uid })} />
          ))}
          {opp.bench.length === 0 && <span className="text-xs font-bold" style={{ color: "#26330a" }}>No Benched creature</span>}
        </div>
        <div className="mt-2 flex items-center justify-center gap-3">
          {opp.active
            ? <InPlayView ip={opp.active} size={92} label={`Opponent Active ${nameOf(opp.active)}`}
                position="Opponent's Active" highlighted={highlightUid === opp.active.uid}
                onClick={() => setSheet({ kind: "opp", uid: opp.active?.uid ?? "" })} />
            : <span className="gbc-box px-3 py-2 font-black">No Active creature</span>}
        </div>
        {game.grounds && (
          <div className="mt-2 text-center">
            <button type="button" className="gbc-btn" style={{ padding: "4px 10px", minHeight: 36 }}
              aria-label={`Grounds ${cardDef(game.grounds.inst.cardId).name}${groundsUsable(game, 0) ? " — use it" : ""}`}
              disabled={!groundsUsable(game, 0)} onClick={groundsFlow}>
              <span className="inline-flex items-center gap-1.5"><PixelIcon kind="leaf" size={17} /> {cardDef(game.grounds.inst.cardId).name}{groundsUsable(game, 0) ? " — use!" : ""}</span>
            </button>
          </div>
        )}
        <div className="my-2 border-t-4 border-dashed" style={{ borderColor: "#26330a" }} />
        {/* Player side */}
        <div className="flex items-center justify-center gap-3">
          {me.active
            ? <InPlayView ip={me.active} size={92} label={`Your Active ${nameOf(me.active)}`}
                position="Your Active" highlighted={highlightUid === me.active.uid}
                abilityReady={myTurn && abilityUsable(game, 0, me.active)} onClick={() => setSheet({ kind: "own", uid: me.active?.uid ?? "" })} />
            : <span className="gbc-box px-3 py-2 font-black">No Active creature</span>}
        </div>
        <div className="mt-2 flex flex-wrap justify-center gap-1.5">
          {me.bench.map((ip, i) => (
            <InPlayView key={ip.uid} ip={ip} size={46} label={`Your Benched ${nameOf(ip)}`}
              position={`Your Bench ${i + 1}`} highlighted={highlightUid === ip.uid}
              abilityReady={myTurn && abilityUsable(game, 0, ip)}
              onClick={() => setSheet({ kind: "own", uid: ip.uid })} />
          ))}
          {me.bench.length === 0 && <span className="text-xs font-bold" style={{ color: "#26330a" }}>No Benched creature</span>}
        </div>
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs font-black" style={{ color: "#1a1c2c" }}>
          <span>{playerName} · Deck {me.deck.length} · Discard {me.discard.length}{(me.lostZone?.length ?? 0) > 0 ? ` · Lost Zone ${me.lostZone?.length}` : ""}</span>
          <PrizeStack left={me.prizes.length} label="Your Prizes" />
        </div>
      </div>

      {/* Lost Zone is public information: list both sides' cards. */}
      {((me.lostZone?.length ?? 0) > 0 || (opp.lostZone?.length ?? 0) > 0) && (
        <div className="gbc-box mt-2 px-3 py-2" role="status" aria-label="Lost Zone contents">
          <div className="text-xs font-black">Lost Zone (never returns)</div>
          {(me.lostZone?.length ?? 0) > 0 && (
            <div className="text-xs font-bold">Yours ({me.lostZone?.length}): {me.lostZone?.map((c) => cardDef(c.cardId).name).join(", ")}</div>
          )}
          {(opp.lostZone?.length ?? 0) > 0 && (
            <div className="text-xs font-bold">{opp.name}'s ({opp.lostZone?.length}): {opp.lostZone?.map((c) => cardDef(c.cardId).name).join(", ")}</div>
          )}
        </div>
      )}

      {/* Prize reveal: YOUR taken Prizes flip face-up into your hand.
          The opponent's Prize cards are hidden information — count
          only, never which cards they took. */}
      {game.lastPrizeTaken && game.lastPrizeTaken.seq > dismissedPrizeSeq && (
        <div className="gbc-box mt-2 p-3" role="status" style={{ background: "linear-gradient(180deg,#fff3b0,#ffe873)" }}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-sm font-black">
              {game.lastPrizeTaken.player === 0
                ? `You took ${game.lastPrizeTaken.count} Prize card${game.lastPrizeTaken.count === 1 ? "" : "s"} into your hand! (${game.lastPrizeTaken.left} left — take all 6 to win)`
                : `${opp.name} took ${game.lastPrizeTaken.count} Prize card${game.lastPrizeTaken.count === 1 ? "" : "s"} into their hand. (${game.lastPrizeTaken.left} left)`}
            </span>
            <button type="button" className="gbc-btn" style={{ padding: "2px 12px", minHeight: 36 }}
              aria-label="Dismiss Prize reveal"
              onClick={() => setDismissedPrizeSeq(game.lastPrizeTaken?.seq ?? 0)}>Got it</button>
          </div>
          {game.lastPrizeTaken.player === 0 ? (
            <>
              <div className="mt-2 flex flex-wrap gap-2">
                {game.lastPrizeTaken.cardIds.map((cardId, i) => (
                  <div key={i} style={{ width: 104 }}>
                    <CardFace cardId={cardId} compact />
                  </div>
                ))}
              </div>
              <p className="mt-1 text-[13px] font-bold">
                Prize cards come from your own deck and are playable from your hand, just like drawn cards.
                Your opponent doesn't get to see which ones you took — and you don't see theirs.
              </p>
            </>
          ) : (
            <div className="mt-2 flex flex-wrap items-center gap-2" aria-label="Opponent Prize cards stay face-down">
              {Array.from({ length: game.lastPrizeTaken.count }).map((_, i) => (
                <span key={i} style={{
                  width: 52, height: 72, borderRadius: 6, border: "3px solid #1a1c2c",
                  background: "radial-gradient(rgba(255,255,255,.35) 1.2px, transparent 1.8px) 0 0 / 9px 9px, linear-gradient(160deg,#4361ee,#7b2ff7)",
                  display: "flex", alignItems: "center", justifyContent: "center",
                  boxShadow: "2px 2px 0 rgba(10,16,40,.4)",
                }}>
                  <PixelIcon kind="ball" size={26} />
                </span>
              ))}
              <span className="text-[13px] font-bold">Face-down — what {opp.name} took stays their secret.</span>
            </div>
          )}
        </div>
      )}

      {/* Master Aldric tutorial tips, in-flow at the right moments */}
      {tutorial && game.phase !== "over" && (() => {
        const tip = (() => {
          if (game.phase === "main" && me.prizes.length === 6 && opp.prizes.length === 6 && !dismissedTips.includes("prizes")) {
            return {
              id: "prizes",
              text: "See the face-down stacks? Those are our Prize cards — 6 each, set aside from the top of our own decks. They're not extra cards: they're part of your 60, locked away until you earn them. Knock Out one of my creature and you take a Prize into your hand. Regular creature are worth 1 Prize, Alpha creature 2, Ascension Rising Alpha 3. Take all 6 and you win on the spot!",
            };
          }
          if (myTurn && game.turnCount === 1 && !dismissedTips.includes("firstTurn")) {
            return {
              id: "firstTurn",
              text: "Your first turn — and you went first, so the first-turn rules bite: you drew a card (Dragon!), but you CAN'T attack, play a Patron, or evolve this turn. No, not even Dragon onto Drake — neither player evolves on their own first turn. So: Bench your Basics, attach 1 Reagent to Drake (tap the Reagent card), then End turn. I'll get the first attack — that's the trade for going first.",
            };
          }
          if (myTurn && game.turnCount === 3 && !dismissedTips.includes("secondTurn")) {
            return {
              id: "secondTurn",
              text: "Your second turn — now everything unlocks. Evolve Drake into Dragon, attach another Reagent, and attack: Steady Firebreathing does 40, and Corpser Sprout is Wild, weak to Ember, so Weakness doubles it to 80. That's a Knock Out… and a Prize card!",
            };
          }
          // Only once evolving is actually legal — never on either
          // player's first turn (turnCount 1–2), so this can't fire on
          // turn one right after the Reagent attach.
          if (myTurn && me.hand.some((c) => c.cardId === "aelder-0019") && me.active && nameOf(me.active) === "Drake" && me.active.reagent.length >= 1 && canEvolveNow(game, 0, me.active, "aelder-0019") && !dismissedTips.includes("evolve")) {
            return {
              id: "evolve",
              text: "Dragon time — now that we're past the first turns, evolving is legal. Tap it in your hand and evolve Drake: evolution keeps its Reagent and damage, but gains HP and a stronger attack. (We waited because nobody evolves on their own first turn, and a creature can't evolve the turn it comes into play.) Then attach another Reagent and hit Corpser Sprout for 40 ×2 Weakness = 80. That's a Knock Out… and a Prize card!",
            };
          }
          if (me.prizes.length < 6 && !dismissedTips.includes("prizeTaken")) {
            return {
              id: "prizeTaken",
              text: "That's a Prize card, straight from your face-down stack into your hand — and it's playable, just like a drawn card. Keep Knocking Out my creature to take the rest. You can also win by Knocking Out every creature I have in play, which is how this lesson will likely end.",
            };
          }
          return null;
        })();
        if (!tip) return null;
        return (
          <div className="mt-2">
            <DialogueBox speaker="Master Aldric" npc="professor" text={tip.text} />
            <button type="button" className="gbc-btn gbc-btn-primary mt-2 w-full"
              aria-label="Got it, Master Aldric"
              onClick={() => setDismissedTips((d) => [...d, tip.id])}>
              Got it, Master Aldric!
            </button>
          </div>
        );
      })()}

      {/* Turn banner + actions */}
      <div className="gbc-box mt-2 flex flex-wrap items-center justify-between gap-2 px-3 py-2">
        <span className="text-sm font-black">
          {game.phase === "over" ? "Duel over"
            : promoteNeeded ? "Choose your new Active creature!"
            : myTurn && game.turnCount === 1 && game.firstPlayer === 0
              ? `Your first turn, ${playerName} — you went first, so no attacking, Patron, or evolving yet. Bench Basics${me.reagentAttached ? "" : ", attach Reagent"}, then end turn.`
            : myTurn && game.turnCount === 2 && game.firstPlayer === 1
              ? `Your first turn, ${playerName} — you can attack, but no evolving on your first turn. Tap a card${me.reagentAttached ? "" : ", attach Reagent"}, then attack or end turn.`
            : myTurn ? `Your turn, ${playerName} — tap a card${me.reagentAttached ? "" : ", attach Reagent"}, then attack or end turn.`
            : `${opp.name} is thinking…`}
        </span>
        <span className="flex gap-1">
          <button type="button" className="gbc-btn" style={{ padding: "4px 10px", minHeight: 38 }} aria-label="Toggle battle log"
            onClick={() => setShowLog((v) => !v)}>{showLog ? "Hide log" : "Log"}</button>
          {myTurn && (
            <button type="button" className="gbc-btn gbc-btn-primary" style={{ padding: "4px 12px", minHeight: 38 }}
              onClick={() => setGame(endTurn(game, 0))}>End turn</button>
          )}
          {game.phase !== "over" && (
            <button type="button" className="gbc-btn" style={{ padding: "4px 10px", minHeight: 38 }}
              onClick={() => setConfirmForfeit(true)}>Forfeit</button>
          )}
        </span>
      </div>

      {myTurn && ownInPlay.some((ip) => usableAbilities(game, 0, ip).length > 0) && (
        <div className="gbc-box mt-2 px-3 py-2" style={{ borderColor: "#c1121f" }}>
          <div className="text-xs font-black" style={{ color: "#c1121f" }}>★ Abilities ready — use them before you attack:</div>
          <div className="mt-1 flex flex-wrap gap-1.5">
            {ownInPlay.flatMap((ip) => usableAbilities(game, 0, ip).map((ab) => (
              <button key={`${ip.uid}:${ab.name}`} type="button" className="gbc-btn"
                style={{ padding: "5px 10px", minHeight: 40, background: "#c1121f", color: "#fff" }}
                aria-label={`Use ${ab.name} Ability of ${nameOf(ip)}`}
                onClick={() => abilityFlow(ip, ab)}>
                ★ {ab.name} · {nameOf(ip)}
              </button>
            )))}
          </div>
        </div>
      )}

      {showLog && <LogPanel game={game} logRef={logRef} />}

      {/* Hand */}
      {game.phase !== "over" && (
        <div className="mt-2">
          <div className="mb-1 text-xs font-black text-white">Your hand ({me.hand.length}) — tap a card to play it</div>
          <div className="flex gap-2 overflow-x-auto pb-2">
            {me.hand.map((c) => (
              <button key={c.uid} type="button" aria-label={`Hand card ${cardDef(c.cardId).name}`}
                onClick={() => setSheet({ kind: "hand", uid: c.uid })}
                style={{ width: 104, flex: "0 0 auto", padding: 0, background: "transparent", border: "none", cursor: "pointer" }}>
                <CardFace cardId={c.cardId} compact />
              </button>
            ))}
            {me.hand.length === 0 && <span className="font-bold text-white">No cards in hand.</span>}
          </div>
        </div>
      )}

      {/* Game over */}
      {game.phase === "over" && (
        <div className="mt-3">
          {/* The win line promises a pack in your Packs, so it only
              shows once the server has confirmed the grant (or the
              cooldown outcome). Until then, neutral text. */}
          <DialogueBox speaker={oppInfo.name} npc={oppInfo.npc}
            text={game.winner !== 0
              ? oppInfo.lose
              : tutorial || lastReward
                ? oppInfo.win
                : "You got me — fair and square! Let me record that win…"} />
          <div className="gbc-box mt-2 p-4 text-center">
            <div className="gbc-title flex items-center justify-center gap-2 text-xl">
              {game.winner === 0 ? <><PixelIcon kind="trophy" size={28} /> You win!</> : "Defeat"}
            </div>
            <p className="mt-1 text-sm font-bold">{game.winReason}</p>
            <div className="mt-3 flex flex-wrap justify-center gap-2">
              {tutorial ? (
                <>
                  {game.winner !== 0 && onTutorialRetry && (
                    <button type="button" className="gbc-btn" onClick={onTutorialRetry}>Run the tutorial back</button>
                  )}
                  <button type="button" className="gbc-btn gbc-btn-primary text-base" onClick={onTutorialFinish}>
                    {game.winner === 0 ? "Choose your starter deck!" : "Skip ahead to starter deck"}
                  </button>
                </>
              ) : (
                <>
                  {game.winner === 0 && lastReward?.packGranted && (
                    <>
                      <span className="gbc-box inline-flex items-center gap-2 px-3 py-2 text-sm font-black" role="status">
                        <PixelIcon kind="pack" size={20} />
                        {packLabel(opponent) === "booster pack" ? "Booster pack" : packLabel(opponent)} added to your Packs ({unopenedPacks} unopened) · +{lastReward.coinsGranted} Duel Tokens
                      </span>
                      <button type="button" className="gbc-btn gbc-btn-primary text-base" onClick={onOpenPacks}>
                        <span className="inline-flex items-center gap-2"><PixelIcon kind="pack" size={20} /> Open packs</span>
                      </button>
                    </>
                  )}
                  {game.winner === 0 && lastReward && !lastReward.packGranted && opponent === "emberRoost" && (
                    <span className="gbc-box inline-flex items-center gap-2 px-3 py-2 text-sm font-black" role="status">
                      <PixelIcon kind="star" size={20} />
                      The Ash Roost is quiet. Rematches are for honor — no pack, no tokens.
                    </span>
                  )}
                  {game.winner === 0 && lastReward && !lastReward.packGranted && opponent !== "emberRoost" && (
                    <span className="gbc-box inline-flex items-center gap-2 px-3 py-2 text-sm font-black" role="status">
                      <PixelIcon kind="coin" size={20} />
                      Win counted! The pack + tokens reward pays again {formatWait(lastReward.nextRewardAt)} (once per opponent per 24 hours).
                    </span>
                  )}
                  {game.winner === 0 && !lastReward && !rewardError && (
                    <span className="text-sm font-bold" role="status">Recording your win and reward…</span>
                  )}
                  {game.winner === 0 && !lastReward && rewardError && (
                    <>
                      <span className="gbc-box inline-flex items-center gap-2 px-3 py-2 text-sm font-black" role="alert" style={{ borderColor: "#c1121f" }}>
                        {rewardError}
                      </span>
                      <button type="button" className="gbc-btn gbc-btn-primary text-base"
                        disabled={rewardPending} onClick={onRetryReward}>
                        {rewardPending ? "Recording…" : "Retry recording my win"}
                      </button>
                    </>
                  )}
                  <button type="button" className="gbc-btn" onClick={onExit}>{origin === "club" || origin === "harborClub" || origin === "stillfistClub" || origin === "emberloftClub" ? "Back to club" : "Back to town"}</button>
                </>
              )}
            </div>
          </div>
          <LogPanel game={game} logRef={logRef} />
        </div>
      )}

      {/* Promotion picker */}
      {promoteNeeded && (
        <ChoiceModal
          request={{
            title: "Your Active creature was Knocked Out — choose your new Active creature",
            hint: "Promotion is required before the duel continues.",
            mandatory: true,
            options: inPlayOptions(me.bench),
            onPick: ([k]) => { if (k) setGame(promote(game, 0, k)); },
          }}
          onCancel={() => { /* promotion is mandatory */ }}
          onPreview={handlePreview}
        />
      )}

      {choice && (
        <ChoiceModal
          key={`${choice.title}|${choice.options.map((o) => o.key).join(",")}`}
          request={choice} onCancel={() => setChoice(null)} onPreview={handlePreview} />
      )}

      {confirmForfeit && (
        <Modal title="Forfeit this duel?" onClose={() => setConfirmForfeit(false)}>
          <p className="text-sm">{forfeitPenalty}</p>
          <div className="mt-4 flex gap-2">
            <button type="button" className="gbc-btn gbc-btn-danger flex-1" onClick={onForfeit}>Forfeit</button>
            <button type="button" className="gbc-btn flex-1" onClick={() => setConfirmForfeit(false)}>Keep dueling</button>
          </div>
        </Modal>
      )}

      {/* Hand card sheet */}
      {sheetHand && (
        <Modal title={cardDef(sheetHand.cardId).name} onClose={() => setSheet(null)}>
          <div className="mx-auto max-w-[260px]"><CardFace cardId={sheetHand.cardId} /></div>
          <HandActions
            game={game} card={sheetHand} myTurn={myTurn}
            onPlayBasic={() => {
              if (cardDef(sheetHand.cardId).ability?.effect.kind === "deathsRoar" && me.active) {
                // Optional trigger: decide BEFORE the top 4 are shown.
                ask({
                  title: "Play Skeletal Dragon — use Ruler's Roar?",
                  hint: "Ruler's Roar looks at the top 4 cards of your deck. Once you look, it can't be cancelled (you may still attach no Reagent).",
                  options: [
                    { key: "__commit", label: "Play it and use Ruler's Roar", sub: "Look at the top 4 — no cancelling after this" },
                    { key: "__skip", label: "Play it without Ruler's Roar" },
                    { key: "__cancel", label: "Cancel — don't play it" },
                  ],
                  onPick: ([k]) => {
                    if (k === "__cancel") { setChoice(null); return; }
                    if (k === "__skip") { setChoice(null); setGame(playBasic(game, 0, sheetHand.uid, { cardId: "__skip" })); return; }
                    const topReagents = me.deck.slice(0, 4)
                      .filter((c) => cardDef(c.cardId).sub === "Basic Reagent");
                    const seen = new Set<string>();
                    const opts: ChoiceOption[] = [];
                    for (const c of topReagents) {
                      if (seen.has(c.cardId)) continue;
                      seen.add(c.cardId);
                      opts.push({ key: c.cardId, label: cardDef(c.cardId).name, cardId: c.cardId, sub: "in the top 4 — attach to Skeletal Dragon" });
                    }
                    ask({
                      title: "Ruler's Roar: attach a Basic Reagent from the top 4 cards?",
                      hint: "You've looked at the top of your deck — this can't be cancelled now.",
                      mandatory: true,
                      options: [...opts, { key: SEARCH_FAIL, label: "Attach none" }],
                      onPick: ([pick]) => { setChoice(null); setGame(playBasic(game, 0, sheetHand.uid, { cardId: pick })); },
                    });
                  },
                });
              } else if (cardDef(sheetHand.cardId).ability?.effect.kind === "spymastersTip" && me.active) {
                ask({
                  title: "Play One-Eyed Tom, Alley Alpha — use Last-Ditch Catch?",
                  hint: "Last-Ditch Catch searches your deck for a Patron. Once you look, it can't be cancelled (you may still take no card).",
                  options: [
                    { key: "__commit", label: "Play it and use Last-Ditch Catch", sub: "Search your deck — no cancelling after this" },
                    { key: "__skip", label: "Play it without Last-Ditch Catch" },
                    { key: "__cancel", label: "Cancel — don't play it" },
                  ],
                  onPick: ([k]) => {
                    if (k === "__cancel") { setChoice(null); return; }
                    if (k === "__skip") { setChoice(null); setGame(playBasic(game, 0, sheetHand.uid, { cardId: "__skip" })); return; }
                    askSearchOne("Last-Ditch Catch: search your deck for a Patron",
                      (d) => d.category === "Ally" && d.sub === "Patron",
                      (pick) => { setChoice(null); setGame(playBasic(game, 0, sheetHand.uid, { cardId: pick })); });
                  },
                });
              } else {
                setSheet(null);
                setGame(playBasic(game, 0, sheetHand.uid));
              }
            }}
            onEvolve={() => ask({
              title: `Evolve into ${cardDef(sheetHand.cardId).name} — onto which creature?`,
              options: inPlayOptions(ownInPlay.filter((ip) => canEvolveNow(game, 0, ip, sheetHand.cardId))),
              onPick: ([k]) => {
                if (!k) { setChoice(null); return; }
                // Jewel Seeker triggers on evolving into Library Night Owl:
                // search up to 2 Duelist cards, revealed.
                if (cardDef(sheetHand.cardId).ability?.effect.kind === "seekerOfBrightThings") {
                  ask({
                    title: "Evolve into Library Night Owl — use Jewel Seeker?",
                    hint: "Jewel Seeker searches your deck for up to 2 Duelist cards. Once you look, it can't be cancelled (you may still take fewer, or none).",
                    options: [
                      { key: "__commit", label: "Evolve and use Jewel Seeker", sub: "Search your deck — no cancelling after this" },
                      { key: "__skip", label: "Evolve without Jewel Seeker" },
                      { key: "__cancel", label: "Cancel — don't evolve" },
                    ],
                    onPick: ([mode]) => {
                      if (mode === "__cancel") { setChoice(null); return; }
                      if (mode === "__skip") {
                        setChoice(null);
                        setGame(evolve(game, 0, sheetHand.uid, k, { cardId: "__skip" }));
                        return;
                      }
                      askPicks({
                        title: "Jewel Seeker: search your deck for up to 2 Duelist cards (revealed)",
                        max: 2,
                        committed: true,
                        options: (picks) => searchOptions((d) => d.category === "Ally", picks),
                        onDone: (picks) => { setChoice(null); setGame(evolve(game, 0, sheetHand.uid, k, { cardIds: picks })); },
                      });
                    },
                  });
                // Heave-Ho Catcher triggers on evolving into Pit Grapple-Master.
                } else if (cardDef(sheetHand.cardId).ability?.effect.kind === "heaveHoThrow" && opp.bench.length > 0) {
                  ask({
                    title: "Heave-Ho Catcher — drag which opponent's Benched creature into the Active Spot? (optional)",
                    options: [...inPlayOptions(opp.bench), { key: "__skip", label: "Don't use Heave-Ho Catcher" }],
                    onPick: ([g]) => {
                      setChoice(null);
                      setGame(evolve(game, 0, sheetHand.uid, k, g === "__skip" ? {} : { targetUid: g }));
                    },
                  });
                } else {
                  setChoice(null);
                  setGame(evolve(game, 0, sheetHand.uid, k));
                }
              },
            })}
            onAttach={() => ask({
              title: `Attach ${cardDef(sheetHand.cardId).name} to which of your creature?`,
              options: inPlayOptions(ownInPlay),
              onPick: ([k]) => { setChoice(null); if (k) setGame(attachReagent(game, 0, sheetHand.uid, k)); },
            })}
            onPlayDuelist={() => playAllyFlow(sheetHand)}
          />
        </Modal>
      )}

      {/* Own creature sheet */}
      {sheetOwn && (
        <Modal title={nameOf(sheetOwn)} onClose={() => setSheet(null)}>
          <div className="mx-auto max-w-[260px]"><CardFace cardId={defOf(sheetOwn).id} /></div>
          <div className="mt-2 text-center">
            <div className="text-sm font-black">
              {positionOf(sheetOwn)} · {remainingHp(sheetOwn)}/{maxHp(sheetOwn)} HP
              {sheetOwn.damage > 0 ? ` (${sheetOwn.damage} damage taken)` : ""}
              {sheetOwn.statuses.length ? ` · ${sheetOwn.statuses.join(", ")}` : ""}
              {sheetOwn.gear ? ` · Gear: ${cardDef(sheetOwn.gear.cardId).name}` : ""}
            </div>
            <div className="mt-1 flex items-center justify-center gap-1.5">
              <span className="text-xs font-black">Reagent</span>
              <AttachedReagent ip={sheetOwn} pipSize={18} specialFull />
            </div>
          </div>
          <div className="mt-3 grid gap-2">
            {abilitiesOf(sheetOwn).filter((ab) => ab.kind === "activated").map((ab) => {
              const used = !ab.asOften && sheetOwn.abilityUsedNamesTurn === game.turnCount &&
                (sheetOwn.abilityUsedNames ?? []).includes(ab.name);
              return (
                <button key={ab.name} type="button" className="gbc-btn"
                  disabled={!myTurn || !abilityUsable(game, 0, sheetOwn, ab.name)}
                  style={{ background: "#c1121f", color: "#fff" }}
                  aria-label={`Use ${ab.name} Ability of ${nameOf(sheetOwn)}`}
                  onClick={() => abilityFlow(sheetOwn, ab)}>
                  ★ Ability: {ab.name}{ab.legendaryDeed ? " (Legendary Power)" : ""}{used ? " (used)" : ""}
                </button>
              );
            })}
            {abilitiesOf(sheetOwn).some((ab) => ab.kind !== "activated") && (
              <div className="text-center text-xs font-bold">
                {abilitiesOf(sheetOwn).filter((ab) => ab.kind !== "activated")
                  .map((ab) => `★ ${ab.name} (${ab.kind})`).join(" · ")}
              </div>
            )}
            {me.active?.uid === sheetOwn.uid && attacksOf(game, 0, sheetOwn).map((attack, i) => {
              const usable = attackUsable(game, 0, attack);
              return (
                <button key={`${attack.name}-${i}`} type="button" className="gbc-btn gbc-btn-primary"
                  disabled={!usable.ok} aria-label={`Attack with ${attack.name}`}
                  onClick={() => attackFlow(i)}>
                  <span className="flex items-center justify-center gap-1">
                    {attack.cost.map((c, j) => <ReagentPip key={j} type={c} size={16} />)}
                    {attack.name}{attack.legendaryDeed ? " (GX)" : ""} — ~{estimateAttackDamage(game, 0, attack)} dmg
                    {i >= defOf(sheetOwn).attacks.length ? " · inherited" : ""}
                  </span>
                  {defOf(sheetOwn).type === "Tide" &&
                    ownInPlay.some((ip) => defOf(ip).ability?.effect.kind === "tidecallersSurge") &&
                    (attack.effects ?? []).some((e) => ["benchDamage", "eachBenchDamage", "damageAnyOpponent", "damageTwoOpponent"].includes(e.kind)) && (
                    <span className="block text-xs normal-case">Gushing Pump: +30 to its Bench damage</span>
                  )}
                  {!usable.ok && <span className="block text-xs normal-case">({usable.reason})</span>}
                </button>
              );
            })}
            {me.active?.uid === sheetOwn.uid && (
              <button type="button" className="gbc-btn"
                disabled={!myTurn || me.retreated || me.bench.length === 0 ||
                  sheetOwn.reagent.length < retreatCostOf(game, 0, sheetOwn) ||
                  game.turnCount <= sheetOwn.cantRetreatUntilTurn ||
                  sheetOwn.statuses.includes("Asleep") || sheetOwn.statuses.includes("Paralyzed")}
                onClick={() => ask({
                  title: `Retreat ${nameOf(sheetOwn)} (discard ${retreatCostOf(game, 0, sheetOwn)} Reagent) — choose which Benched creature becomes your Active`,
                  options: inPlayOptions(me.bench),
                  onPick: ([k]) => { setChoice(null); if (k) setGame(retreat(game, 0, k)); },
                })}>
                Retreat (cost {retreatCostOf(game, 0, sheetOwn)}){me.retreated ? " — already retreated" : game.turnCount <= sheetOwn.cantRetreatUntilTurn ? " — Bind Down: can't retreat" : ""}
              </button>
            )}
          </div>
        </Modal>
      )}

      {sheetOpp && (
        <Modal title={nameOf(sheetOpp)} onClose={() => setSheet(null)}>
          <div className="mx-auto max-w-[260px]"><CardFace cardId={defOf(sheetOpp).id} /></div>
          <div className="mt-2 text-center">
            <div className="text-sm font-black">
              {positionOf(sheetOpp)} · {remainingHp(sheetOpp)}/{maxHp(sheetOpp)} HP
              {sheetOpp.damage > 0 ? ` (${sheetOpp.damage} damage taken)` : ""}
              {sheetOpp.statuses.length ? ` · ${sheetOpp.statuses.join(", ")}` : ""}
              {sheetOpp.gear ? ` · Gear: ${cardDef(sheetOpp.gear.cardId).name}` : ""}
            </div>
            <div className="mt-1 flex items-center justify-center gap-1.5">
              <span className="text-xs font-black">Reagent</span>
              <AttachedReagent ip={sheetOpp} pipSize={18} specialFull />
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}

function HandActions({ game, card, myTurn, onPlayBasic, onEvolve, onAttach, onPlayDuelist }: {
  game: Game; card: Inst; myTurn: boolean;
  onPlayBasic: () => void; onEvolve: () => void; onAttach: () => void; onPlayDuelist: () => void;
}) {
  const def = cardDef(card.cardId);
  const me = game.players[0];
  const buttons: React.ReactNode[] = [];
  if (!myTurn) {
    return <p className="mt-3 text-center text-sm font-bold">Wait for your turn to play cards.</p>;
  }
  if (def.category === "Creature" && def.sub === "Basic") {
    buttons.push(
      <button key="bench" type="button" className="gbc-btn gbc-btn-primary w-full" disabled={me.bench.length >= 5 && !!me.active} onClick={onPlayBasic}>
        Play to Bench{me.bench.length >= 5 ? " (Bench full)" : ""}
      </button>,
    );
  }
  if (def.category === "Creature" && def.sub !== "Basic") {
    const targets = [...(me.active ? [me.active] : []), ...me.bench]
      .filter((ip) => canEvolveNow(game, 0, ip, card.cardId));
    buttons.push(
      <button key="evo" type="button" className="gbc-btn gbc-btn-primary w-full" disabled={targets.length === 0} onClick={onEvolve}>
        Evolve{targets.length === 0
          ? game.turnCount <= 2 ? " (not on the first turns)" : ` (needs ${def.evolvesFrom} in play since last turn)`
          : ""}
      </button>,
    );
  }
  if (def.category === "Reagent") {
    buttons.push(
      <button key="reagent" type="button" className="gbc-btn gbc-btn-primary w-full" disabled={me.reagentAttached} onClick={onAttach}>
        Attach Reagent{me.reagentAttached ? " (already attached this turn)" : ""}
      </button>,
    );
  }
  if (def.category === "Ally") {
    const patronBlocked = def.sub === "Patron" &&
      (me.patronUsed || (game.turnCount === 1 && game.firstPlayer === 0));
    buttons.push(
      <button key="duelist" type="button" className="gbc-btn gbc-btn-primary w-full" disabled={patronBlocked} onClick={onPlayDuelist}>
        Play {def.name}
        {patronBlocked ? (me.patronUsed ? " (Patron already played)" : " (no Patron on first turn)") : ""}
      </button>,
    );
  }
  return <div className="mt-3 grid gap-2">{buttons}</div>;
}

function LogPanel({ game, logRef }: { game: Game; logRef: React.RefObject<HTMLDivElement | null> }) {
  return (
    <div ref={logRef} className="gbc-box mt-2 max-h-44 overflow-y-auto p-3" aria-label="Battle log">
      {game.log.map((line, i) => (
        <div key={i} className="text-[13px] leading-snug" style={{ fontWeight: line.startsWith("—") ? 900 : 400 }}>{line}</div>
      ))}
    </div>
  );
}

// ---------------- Collection / Deck / Help ----------------

function useCardFilters(save: Save) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("All");
  const [type, setType] = useState("All");
  const [rarity, setRarity] = useState("All");
  const [artTier, setArtTier] = useState("All");
  const [ownedOnly, setOwnedOnly] = useState(false);
  const [abilityOnly, setAbilityOnly] = useState(false);
  const filtered = useMemo(() => CARDS.filter((d) => {
    if (ownedOnly && !(save.collection[d.id] ?? 0)) return false;
    if (abilityOnly && abilityNamesOf(d).length === 0) return false;
    if (category !== "All" && d.category !== category) return false;
    if (type !== "All" && d.type !== type) return false;
    if (rarity !== "All" && d.rarity !== rarity) return false;
    if (artTier === "Strider's Chronicle" && !artTierOf(d)) return false;
    if (artTier === "Regular pool" && artTierOf(d)) return false;
    if (artTier !== "All" && artTier !== "Strider's Chronicle" && artTier !== "Regular pool" &&
        artTierOf(d) !== (artTier as ArtTier)) return false;
    if (query && !`${d.name} ${d.ability?.name ?? ""} ${d.setLabel} ${d.type ?? ""} ${tierLabelOf(d)}`.toLowerCase().includes(query.toLowerCase())) return false;
    return true;
  }), [query, category, type, rarity, artTier, ownedOnly, abilityOnly, save.collection]);
  const controls = (
    <div className="gbc-box art-gearbar grid gap-2 p-3 sm:grid-cols-2">
      <label className="text-xs font-black">
        Search
        <input aria-label="Search cards" value={query} onChange={(e) => setQuery(e.target.value)}
          placeholder="Card name…" className="mt-1 w-full rounded-lg border-[3px] border-[#1a1c2c] px-2 py-2 text-sm" />
      </label>
      <label className="text-xs font-black">
        Category
        <select aria-label="Filter by category" value={category} onChange={(e) => setCategory(e.target.value)}
          className="mt-1 w-full rounded-lg border-[3px] border-[#1a1c2c] px-2 py-2 text-sm">
          {["All", "Creature", "Ally", "Reagent"].map((c) => <option key={c}>{c}</option>)}
        </select>
      </label>
      <label className="text-xs font-black">
        Type
        <select aria-label="Filter by type" value={type} onChange={(e) => setType(e.target.value)}
          className="mt-1 w-full rounded-lg border-[3px] border-[#1a1c2c] px-2 py-2 text-sm">
          {["All", "Wild", "Ember", "Tide", "Storm", "Arcane", "War", "Grave", "Forge", "Dragon", "Mundane"].map((c) => <option key={c}>{c}</option>)}
        </select>
      </label>
      <label className="text-xs font-black">
        Rarity
        <select aria-label="Filter by rarity" value={rarity} onChange={(e) => setRarity(e.target.value)}
          className="mt-1 w-full rounded-lg border-[3px] border-[#1a1c2c] px-2 py-2 text-sm">
          {["All", ...Array.from(new Set(CARDS.map((d) => d.rarity)))].map((c) => <option key={c}>{c}</option>)}
        </select>
      </label>
      <label className="text-xs font-black">
        Strider's Chronicle tier
        <select aria-label="Filter by Strider's Chronicle tier" value={artTier} onChange={(e) => setArtTier(e.target.value)}
          className="mt-1 w-full rounded-lg border-[3px] border-[#1a1c2c] px-2 py-2 text-sm">
          <option value="All">All printings</option>
          <option value="Strider's Chronicle">Strider's Chronicle only</option>
          <option value="Regular pool">Regular pool only</option>
          {ART_TIERS.map((t) => <option key={t} value={t}>{ART_TIER_LABEL[t]}</option>)}
        </select>
      </label>
      <label className="flex items-center gap-2 text-sm font-black">
        <input type="checkbox" aria-label="Owned only" checked={ownedOnly} onChange={(e) => setOwnedOnly(e.target.checked)}
          style={{ width: 22, height: 22 }} />
        Owned only
      </label>
      <label className="flex items-center gap-2 text-sm font-black">
        <input type="checkbox" aria-label="Has Ability" checked={abilityOnly} onChange={(e) => setAbilityOnly(e.target.checked)}
          style={{ width: 22, height: 22 }} />
        ★ Has Ability
      </label>
    </div>
  );
  return { filtered, controls };
}

function CollectionScreen({ save, onArt, onSell, sellBusy, onPacks, onBack }: {
  save: Save; onArt: () => void;
  onSell: (items: { cardId: string; count: number }[]) => void; sellBusy: boolean;
  onPacks: () => void; onBack: () => void;
}) {
  const { filtered, controls } = useCardFilters(save);
  const [detail, setDetail] = useState<string | null>(null);
  const [sellCount, setSellCount] = useState(1);
  const [confirmSellAll, setConfirmSellAll] = useState(false);
  const unique = Object.values(save.collection).filter((n) => n > 0).length;
  const extras = CARDS
    .map((d) => ({ d, n: sellableCount(save, d.id) }))
    .filter((x) => x.n > 0);
  const extrasCards = extras.reduce((a, x) => a + x.n, 0);
  const extrasValue = extras.reduce((a, x) => a + x.n * sellValueFor(x.d), 0);
  const detailDef = detail ? cardDef(detail) : null;
  const detailOwned = detail ? (save.collection[detail] ?? 0) : 0;
  const detailSellable = detail ? sellableCount(save, detail) : 0;
  const detailInDeck = detail ? save.deck.filter((id) => id === detail).length : 0;
  return (
    <div className="pt-2">
      <h1 className="gbc-title text-center text-xl text-white" style={{ textShadow: "2px 2px 0 #1a1c2c" }}>
        Collection — {unique}/{CARDS.length}
      </h1>
      <div className="gbc-box mt-3 flex flex-wrap items-center justify-between gap-3 p-3">
        <div>
          <div className="gbc-title flex items-center gap-2 text-sm">
            <PixelIcon kind="coin" size={20} /> {save.currency} Duel Tokens
          </div>
          <p className="mt-1 text-[13px] font-bold">
            Sell copies beyond 4 of a printing (your deck's copies are always kept):
            Common 1 · Uncommon 2 · Rare 6 · Ultra Rare 30 · Gilded Chase 150. {MEGA_SELL_LINE}
            Tokens buy booster packs ({PACK_PRICE}) and Strider's Chronicle packs ({CELEBRATION_PACK_PRICE}).
          </p>
          <p className="text-[13px] font-black" role="status">
            {extrasCards > 0
              ? `${extrasCards} spare card${extrasCards === 1 ? "" : "s"} sellable for ${extrasValue} tokens.`
              : "No spare copies beyond 4 to sell yet — win packs and duplicates become tokens."}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="gbc-btn gbc-btn-primary" disabled={extrasCards === 0 || sellBusy}
            aria-label={`Sell all ${extrasCards} spare cards for ${extrasValue} Duel Tokens`}
            onClick={() => setConfirmSellAll(true)}>
            Sell all extras · {extrasValue} tokens
          </button>
          <button type="button" className="gbc-btn" onClick={onPacks}>
            My Packs ({totalUnopened(save)} unopened)
          </button>
        </div>
      </div>
      <button type="button" className="gbc-btn gbc-btn-primary mt-3 w-full" onClick={onArt}>
        <span className="inline-flex items-center gap-2"><PixelIcon kind="sparkle" size={18} /> Portrait Studio — add your own card art</span>
      </button>
      <div className="mt-3">{controls}</div>
      <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4">
        {filtered.map((d) => {
          const owned = save.collection[d.id] ?? 0;
          const sellable = sellableCount(save, d.id);
          return (
            <button key={d.id} type="button"
              aria-label={`${d.name}, ${rarityLabelOf(d)}, owned ${owned}${sellable ? `, ${sellable} sellable for ${sellable * sellValueFor(d)} tokens` : ""}`}
              onClick={() => { setDetail(d.id); setSellCount(Math.max(1, sellable)); }}
              style={{ padding: 0, background: "transparent", border: "none", cursor: "pointer", opacity: owned ? 1 : 0.45, filter: owned ? "none" : "grayscale(.7)" }}>
              <CardFace cardId={d.id} compact owned={owned} />
              {sellable > 0 && (
                <span className="mt-0.5 block text-[11px] font-black" style={{ color: "#ffe873" }}>
                  {sellable} spare · sells for {sellable * sellValueFor(d)} tokens
                </span>
              )}
            </button>
          );
        })}
      </div>
      {filtered.length === 0 && <p className="gbc-box mt-3 p-3 font-bold">No cards match those filters.</p>}
      <button type="button" className="gbc-btn mt-4 w-full" onClick={onBack}>← Back to town</button>
      {detail && detailDef && (
        <Modal title={detailDef.name} onClose={() => setDetail(null)}>
          <div className="mx-auto max-w-[280px]">
            <CardFace cardId={detail} owned={detailOwned} />
          </div>
          <p className="mt-2 text-center text-xs font-bold">Prototype card text — effects simplified for this fan game.</p>
          <div className="gbc-box mt-3 p-3">
            <div className="gbc-title flex items-center gap-2 text-sm">
              <PixelIcon kind="coin" size={18} /> Sell spare copies
            </div>
            <p className="mt-1 text-[13px] font-bold">
              Owned ×{detailOwned} · in your deck ×{detailInDeck} · {rarityLabelOf(detailDef)} sells for{" "}
              {sellValueFor(detailDef)} coin{sellValueFor(detailDef) === 1 ? "" : "s"} each.
              {detailSellable > 0
                ? ` You can sell up to ${detailSellable} (keeping ${detailOwned - detailSellable}).`
                : ` Nothing sellable — only copies beyond ${Math.max(4, detailInDeck)} can be sold.`}
            </p>
            {detailSellable > 0 && (
              <>
                <div className="mt-2 flex items-center justify-center gap-2">
                  <button type="button" className="gbc-btn" aria-label="Sell one fewer"
                    style={{ padding: "6px 14px" }} disabled={sellCount <= 1}
                    onClick={() => setSellCount((n) => Math.max(1, n - 1))}>−</button>
                  <span className="min-w-[120px] text-center font-black" role="status">
                    Sell {Math.min(sellCount, detailSellable)} for {Math.min(sellCount, detailSellable) * sellValueFor(detailDef)} tokens
                  </span>
                  <button type="button" className="gbc-btn" aria-label="Sell one more"
                    style={{ padding: "6px 14px" }} disabled={sellCount >= detailSellable}
                    onClick={() => setSellCount((n) => Math.min(detailSellable, n + 1))}>+</button>
                </div>
                <button type="button" className="gbc-btn gbc-btn-primary mt-2 w-full" disabled={sellBusy}
                  aria-label={`Confirm selling ${Math.min(sellCount, detailSellable)} copies of ${detailDef.name}`}
                  onClick={() => {
                    onSell([{ cardId: detail, count: Math.min(sellCount, detailSellable) }]);
                    setDetail(null);
                  }}>
                  Sell {Math.min(sellCount, detailSellable)} × {detailDef.name} · +{Math.min(sellCount, detailSellable) * sellValueFor(detailDef)} tokens
                </button>
              </>
            )}
          </div>
        </Modal>
      )}
      {confirmSellAll && (
        <Modal title="Sell all spare cards?" onClose={() => setConfirmSellAll(false)}>
          <p className="text-sm font-bold">
            Sell {extrasCards} spare card{extrasCards === 1 ? "" : "s"} (every copy beyond 4 of a
            printing, deck copies kept) for {extrasValue} Duel Tokens? Your balance would become{" "}
            {save.currency + extrasValue}. This can't be undone.
          </p>
          <ul className="mt-2 max-h-40 list-disc overflow-y-auto pl-5 text-[13px] font-bold">
            {extras.map(({ d, n }) => (
              <li key={d.id}>{n} × {d.name} ({rarityLabelOf(d)}) — {n * sellValueFor(d)} tokens</li>
            ))}
          </ul>
          <div className="mt-4 flex gap-2">
            <button type="button" className="gbc-btn gbc-btn-primary flex-1" disabled={sellBusy}
              onClick={() => {
                onSell(extras.map(({ d, n }) => ({ cardId: d.id, count: n })));
                setConfirmSellAll(false);
              }}>
              Sell all · +{extrasValue} tokens
            </button>
            <button type="button" className="gbc-btn flex-1" onClick={() => setConfirmSellAll(false)}>Keep my cards</button>
          </div>
        </Modal>
      )}
    </div>
  );
}

function DeckScreen({ save, onSave, busy, onSavePreset, onArt, onBack }: {
  save: Save; onSave: (deck: string[]) => void; busy: boolean;
  onSavePreset: (name: string, deck: string[]) => void;
  onArt: () => void; onBack: () => void;
}) {
  const [deck, setDeck] = useState<string[]>(save.deck);
  const [codeText, setCodeText] = useState("");
  const [codeMsg, setCodeMsg] = useState("");
  const [copied, setCopied] = useState(false);
  const [detail, setDetail] = useState<string | null>(null);
  const { filtered, controls } = useCardFilters(save);
  const counts = useMemo(() => {
    const m: Record<string, number> = {};
    for (const id of deck) m[id] = (m[id] ?? 0) + 1;
    return m;
  }, [deck]);
  const byCategory = useMemo(() => {
    const c = { Creature: 0, Ally: 0, Reagent: 0, Basics: 0 };
    for (const id of deck) {
      const d = cardDef(id);
      c[d.category]++;
      if (d.category === "Creature" && d.sub === "Basic") c.Basics++;
    }
    return c;
  }, [deck]);
  const problems: string[] = [];
  if (deck.length !== 60) problems.push(`Deck has ${deck.length}/60 cards.`);
  if (byCategory.Basics === 0) problems.push("Deck needs at least 1 Basic creature.");
  // Copy limits incl. Strider's Chronicle exceptions (Shining 1,
  // Legend halves 2, Forest Strider printings 4 each) — single source of
  // truth in cards.ts, shared with deck-code import.
  problems.push(...validateDeckCounts(deck));
  for (const [id, n] of Object.entries(counts)) {
    const owned = save.collection[id] ?? 0;
    if (n > owned) problems.push(`${cardDef(id).name}: deck uses ${n}, you own ${owned} — win more packs or trim it.`);
  }
  const starter = STARTERS.find((s) => s.key === save.starter);

  const add = (id: string) => {
    const owned = save.collection[id] ?? 0;
    if ((counts[id] ?? 0) >= owned) return;
    if (deck.length >= 60) return;
    if (validateDeckCounts([...deck, id]).length > validateDeckCounts(deck).length) return;
    setDeck([...deck, id]);
  };
  const canAdd = (id: string) =>
    (counts[id] ?? 0) < (save.collection[id] ?? 0) && deck.length < 60 &&
    validateDeckCounts([...deck, id]).length <= validateDeckCounts(deck).length;
  const remove = (id: string) => {
    const idx = deck.lastIndexOf(id);
    if (idx < 0) return;
    setDeck(deck.filter((_, i) => i !== idx));
  };

  return (
    <div className="pt-2">
      <h1 className="gbc-title text-center text-xl text-white" style={{ textShadow: "2px 2px 0 #1a1c2c" }}>Deck Builder</h1>
      <div className="gbc-box mt-3 p-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm font-black">
          <span>{deck.length}/60 cards</span>
          <span>creature {byCategory.Creature} · Duelists {byCategory.Ally} · Reagent {byCategory.Reagent} · Basics {byCategory.Basics}</span>
        </div>
        {problems.length > 0
          ? <ul className="mt-1 text-sm font-bold" style={{ color: "#9d0208" }}>{problems.map((p) => <li key={p}>⚠ {p}</li>)}</ul>
          : <p className="mt-1 text-sm font-bold" style={{ color: "#1e6b34" }}>✓ Legal deck — ready to duel!</p>}
        <div className="mt-2 flex flex-wrap gap-2">
          <button type="button" className="gbc-btn gbc-btn-primary flex-1" disabled={problems.length > 0 || busy}
            onClick={() => onSave(deck)}>Save deck</button>
          {starter && (
            <button type="button" className="gbc-btn flex-1" onClick={() => setDeck(starter.deck)}>
              Restore {starter.name}
            </button>
          )}
          {onBack && <button type="button" className="gbc-btn" onClick={onBack}>Back</button>}
        </div>
        <div className="mt-3 border-t-[3px] border-dashed border-[#1a1c2c] pt-3">
          <div className="text-xs font-black uppercase tracking-wide">Deck presets</div>
          <p className="mt-1 text-xs font-bold">
            Loading a preset only fills the editor — press “Save deck” to make it your active deck.
            Loading a preset first stashes your current deck as “Previous deck” so you can swap back.
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            {Object.entries(save.presets).map(([name, preset]) => (
              <button key={name} type="button" className="gbc-btn"
                aria-label={`Load ${name} preset`}
                onClick={() => {
                  if (name !== "Previous deck" && save.deck.join() !== preset.join()) {
                    onSavePreset("Previous deck", save.deck);
                  }
                  setDeck(preset);
                  setCodeMsg(`Loaded the “${name}” preset into the editor. Save deck to duel with it.`);
                }}>
                {name === "Ascended Lizardman Shaman" ? "Load Ascended Lizardman Shaman deck" : `Load ${name}`}
              </button>
            ))}
            <button type="button" className="gbc-btn" disabled={problems.length > 0}
              onClick={() => { onSavePreset("My deck", deck); setCodeMsg("Saved the current editor deck as the “My deck” preset."); }}>
              Save editor as “My deck” preset
            </button>
            <button type="button" className="gbc-btn" onClick={onArt}><span className="inline-flex items-center gap-1.5"><PixelIcon kind="sparkle" size={17} /> Portrait Studio — your own art</span></button>
          </div>
        </div>
        <div className="mt-3 border-t-[3px] border-dashed border-[#1a1c2c] pt-3">
          <div className="text-xs font-black uppercase tracking-wide">Share this deck (deck code)</div>
          <p className="mt-1 text-xs font-bold">
            Copy the code and send it to a friend — they paste it here to load the same 60 cards.
            Codes use stable card IDs, so they keep working as the game grows toward multiplayer.
          </p>
          <label className="mt-2 block text-xs font-black">
            Deck code for the current editor deck
            <textarea aria-label="Deck code" value={codeText || encodeDeckCode(deck)} rows={6}
              onChange={(e) => { setCodeText(e.target.value); setCopied(false); }}
              className="mt-1 w-full rounded-lg border-[3px] border-[#1a1c2c] px-2 py-2 font-mono text-xs" />
          </label>
          <div className="mt-2 flex flex-wrap gap-2">
            <button type="button" className="gbc-btn" onClick={async () => {
              const code = encodeDeckCode(deck);
              setCodeText(code);
              try {
                await navigator.clipboard.writeText(code);
                setCopied(true);
                setCodeMsg("Deck code copied — share it anywhere.");
              } catch {
                setCodeMsg("Copy blocked by the browser — select the code above and copy it manually.");
              }
            }}>{copied ? "✓ Copied!" : "Copy deck code"}</button>
            <button type="button" className="gbc-btn gbc-btn-primary" onClick={() => {
              const { deck: imported, errors } = parseDeckCode(codeText || encodeDeckCode(deck));
              if (errors.length > 0) {
                setCodeMsg(`Couldn't import: ${errors.join(" ")}`);
                return;
              }
              setDeck(imported);
              setCodeMsg("Deck imported into the editor. Check the legality line above, then Save deck.");
            }}>Import pasted code</button>
            <button type="button" className="gbc-btn" onClick={() => { setCodeText(encodeDeckCode(deck)); setCodeMsg("Code refreshed from the current editor deck."); }}>
              Refresh code
            </button>
          </div>
          {codeMsg && <p className="mt-2 text-sm font-bold" role="status">{codeMsg}</p>}
        </div>
      </div>
      <div className="mt-3">{controls}</div>
      <div className="mt-3 grid gap-2">
        {filtered.map((d) => {
          const owned = save.collection[d.id] ?? 0;
          const inDeck = counts[d.id] ?? 0;
          if (owned === 0 && inDeck === 0) return null;
          return (
            <div key={d.id} className="gbc-box flex items-center gap-3 p-2">
              <button type="button" aria-label={`View ${d.name} details`} onClick={() => setDetail(d.id)}
                style={{ display: "flex", alignItems: "center", gap: 12, flex: 1, minWidth: 0, textAlign: "left", background: "transparent", border: "none", cursor: "pointer", padding: 0, color: "#1b2340" }}>
                <span style={{ width: 74, flex: "0 0 auto", display: "block" }}><CardFace cardId={d.id} compact /></span>
                <span className="min-w-0 flex-1">
                  <span className="block font-black leading-tight">{d.name} <span aria-hidden="true" style={{ opacity: 0.6 }}>ⓘ</span></span>
                  <span className="block text-xs font-bold">{d.sub}{d.type ? ` · ${d.type}` : ""} · {rarityLabelOf(d)}{abilityNamesOf(d).length ? ` · ★ ${abilityNamesOf(d).join(" · ★ ")}` : ""}{d.crystal ? " · Crystal" : ""}</span>
                  <span className="block text-xs font-bold">Owned ×{owned} · In deck {inDeck} · tap for details</span>
                </span>
              </button>
              <div className="flex items-center gap-1">
                <button type="button" className="gbc-btn" aria-label={`Remove ${d.name} from deck`}
                  style={{ padding: "6px 12px" }} disabled={inDeck === 0} onClick={() => remove(d.id)}>−</button>
                <button type="button" className="gbc-btn gbc-btn-primary" aria-label={`Add ${d.name} to deck`}
                  style={{ padding: "6px 12px" }}
                  disabled={!canAdd(d.id)}
                  onClick={() => add(d.id)}>+</button>
              </div>
            </div>
          );
        })}
      </div>
      {detail && (() => {
        const d = cardDef(detail);
        const owned = save.collection[detail] ?? 0;
        const inDeck = counts[detail] ?? 0;
        return (
          <Modal title={d.name} onClose={() => setDetail(null)}>
            <div className="mx-auto max-w-[300px]">
              <CardFace cardId={detail} owned={owned} inDeck={inDeck} />
            </div>
            <p className="mt-3 text-center text-sm font-black" role="status">
              Owned ×{owned} · In deck {inDeck} · Deck {deck.length}/60
            </p>
            <div className="mt-3 flex gap-2">
              <button type="button" className="gbc-btn flex-1" aria-label={`Remove ${d.name} from deck`}
                disabled={inDeck === 0} onClick={() => remove(detail)}>− Remove</button>
              <button type="button" className="gbc-btn gbc-btn-primary flex-1" aria-label={`Add ${d.name} to deck`}
                disabled={!canAdd(d.id)}
                onClick={() => add(detail)}>+ Add</button>
              <button type="button" className="gbc-btn flex-1" onClick={() => setDetail(null)}>Done</button>
            </div>
          </Modal>
        );
      })()}
    </div>
  );
}

function HelpScreen({ onBack, save, onEditCharacter, onTownViewChange }: {
  onBack: () => void; save?: Save | null; onEditCharacter?: () => void;
  onTownViewChange?: (view: TownView) => void;
}) {
  const [quality, setQuality] = useState<QualityPref>(() => getQualityPref());
  const [perfStats] = useState(() => loadPerfStats());
  const pickQuality = (q: QualityPref) => { setQuality(q); setQualityPref(q); };
  const sections: [string, string[]][] = [
    ["Walking around town", [
      "Kingsport is walkable, tile-step style: arrow keys or WASD to walk, Enter/Space/Z to talk, read signs, and enter doors — or just walk into a door. Esc/X opens the quick menu (Collection, Deck Atelier, My Packs, Portrait Studio, Packwright, Help) so walking is never mandatory for deck chores.",
      "On touch screens use the D-pad and A/B buttons, or tap where you want to go — tapping a person, sign, or door walks you there and interacts on arrival.",
      "Buildings: Kingsport Grove Club (Fern & Master Skyler), Master Aldric's Hall (tutorial, this help + character change), Album Hall (Collection / Deck Atelier / My Packs / Portrait Studio), Packwright (buy packs, pack odds), and your house — walk inside: downstairs with Mother, upstairs bedroom with plushies, TV, and a PC where you can build your deck at home. Exiting a building puts you back at its door; Continue resumes where you left off.",
      "One starting island, two districts: the Grove Club is in Kingsport and the Tide Club is in Oreholm Harbour, the harbour district — both on the island where your journey starts. Walk between town and the harbour district freely, both ways, forever; no medal and no ferry are needed for district travel. The Tide Club is Tide family: Marina (White Witch of the Oreholm Strait) pays 20 tokens, Reef (Deep Shark) 25, and Master Coralie (Elder Alligator) 60 + the Tide Medal — beat both members before Coralie will duel. Oreholm Harbour also has its own Packwright, Album Hall, Fisher's Cottage, and a lighthouse to climb. Your position in each district is remembered separately.",
      "Leaving the island: Captain June's ferry at the Oreholm pier sails to Warhaven Sanctuary — but only once you hold BOTH island medals, Grove and Tide. The return ferry is free, and your position in each town is remembered separately.",
      "Warhaven Sanctuary (City 2) is an Arcane + War Zen monastery town: Stillfist Tower club, Mind & Muscle Packwright (Warhaven Packs), Lyceum Hall (Collection / Deck Atelier / Portrait Studio / Quest Log), meditation huts, training yard, and a reflecting pond with four stance stones. The Stillfist Club has TWO masters — Serene (Arcane) and Kaito (War) — and the Open Palm Medal needs both. Beat Wren + Pell to face Serene, Bram + Aya to face Kaito. Quests: Abbess Lian (Two Palms, One Medal), Old Monk Tetsu (3 wins without retreating), Scribe Noa (own 10 different Arcane printings) — track them in the Quest Log (quick menu or Lyceum Hall).",
      "Ashenmere Heights (City 3) is an Ember + Mundane-flying cliff town stacked in terraces around a permanent thermal updraft — kilns and glassworks below, market terraces, roost rooftops, and the Roost Club at the top. Captain June's updraft lift at the Warhaven dock carries Open Palm Medal holders up; the ride back down is free, and your position in each town is remembered separately. The club climb is sequential: Pippa Larkspur (35 tokens), Dario Flint (40), Captain Juno Reyes (45) — Juno only duels once the 3 terrace braziers are relit and Wicket's glider is repaired — then Master Aurelia Vane and her White Wyrm (90 + the Updraft Medal). Kiln & Feather sells Ashenmere Packs; the Roost Hall keeps your binder, deck, art, and quest log. Quests: Sister Bell (The Cold Column), Old Tam (Glass Feathers — own Starling Hawk, Eagle of Courage, and Flame Falcon), Postmaster Quill (Post Haste — 3 parcels in 10 minutes, then a daily errand). Fenn by the main street has a Harpy Feather Talisman for you, and medal holders may find something roosting behind the top brazier…",
      "Townsfolk: Milo by the Packwright duels for a pack + tokens and runs the Island Circuit quest; six roaming battlers (Sasha, Tess, Hollis in town; Sable, Opal, Kade in Oreholm Harbour) duel for a pack + 10-15 tokens each once per 24 hours; Granny Bea in the plaza has a one-time welcome pack.",
      "Your character and name can be changed any time here at Aldric's Hall or at your house — progress is never touched.",
      "Smoothest play: town movement steps tile-to-tile — each step paints a few sub-frames, then the town rests. The header chip shows paints per second: about 19 while walking and “idle · 0 fps” when standing still is exactly right, not lag. If paints run expensive on your device, background resolution steps down automatically (chip adds “lite”) while characters, name tags, and signs stay crisp — no need to close tabs. You can also pin quality below: Full restores smooth continuous movement. Tap-to-move still walks for you, and the quick menu (Esc/X) skips walking entirely for Collection, Deck Atelier, and packs.",
    ]],
    ["The adventure", [
      "Your journey starts at home: wake up in your bedroom, talk to Mother downstairs, then visit Master Aldric for a tutorial duel (coin toss, setup, Reagent, evolving, Weakness, Prize cards). After that you pick a starter deck — Deep Sea Serpent, Ancient Wyrm, or Elder Reaper. Starters are fairly weak on purpose; booster packs strengthen them.",
      "Win a duel and a 10-card booster pack + Duel Tokens land in your Packs inventory (Milo 5 tokens, roaming island battlers 10-15, Fern 15, Skyler 40, Marina 20, Reef 25, Coralie 60 — once per opponent per 24 hours; rematches inside the cooldown still count as wins). Every duelist and master tracks your W–L record against them (club roster, street dialogue, your house profile). Forfeiting — including abandoning a duel after seeing your opening hand — counts as a loss; against club duelists/masters it also locks that opponent for 1 hour, while Milo and the roaming battlers never lock. Open packs whenever you like from My Packs. The last slot is the chase slot: an Ultra Rare — or, with a 0.001% chance, a gold/rainbow Gilded Chase card. Gold is extremely rare, about 1 in 100,000 packs; the Ultra Rare chase is otherwise unchanged. The pool is 372 printings, including the Oreholm Tide lines, the Kingsport starter trio, 44 Warhaven Arcane/War printings, 47 Ashenmere Ember/flying printings (42 new cards plus their 5 gold chases), and 117 Strider's Chronicle printings.",
      "The island journey: earn the Grove Medal at the Grove Club in Kingsport, walk to Oreholm Harbour, and earn the Tide Medal at the Tide Club. With both medals, Captain June's ferry sails to Warhaven Sanctuary, where two masters guard the Open Palm Medal. Warhaven wins pay Warhaven Packs (Wren 25, Pell 30, Bram 25, Aya 30, Serene 70, Kaito 70 tokens). With the Open Palm Medal, Captain June's lift rises to Ashenmere Heights, where Master Aurelia Vane guards the Updraft Medal. Ashenmere wins pay Ashenmere Packs (Pippa 35, Dario 40, Juno 45, Aurelia 90 tokens).",
      "Cards you pull go to your collection. Rebuild your 60-card deck in the Deck Atelier (max 4 copies per card name, except Basic Reagent; Strider's Chronicle exceptions: Radiant Grove Sprite 1 per deck, each Legend half 2, and the Forest Strider printings 4 per printing).",
      "Duel Tokens: sell copies beyond 4 of a printing in your Collection (Common 1 · Uncommon 2 · Rare 6 · Ultra Rare 30 · Gilded Chase 150; Strider's Chronicle by tier — Forest Strider Rare 6, Illustration Rare 15, Classic 20, Special Illustration Rare 40, Futuristic Rare 80, RGB 300; copies your deck uses are always kept). Tokens buy packs — booster packs at 60 tokens and Strider's Chronicle packs at 100, in My Packs or the shops. Warhaven Packs (Mind & Muscle) hold Arcane/War printings only in the creature slots, plus Bell of the Abbey of Mercy, Sash of Second Wind, Guildmaster's Lesson, and Abbey of Mercy Garden. Ashenmere Packs (Kiln & Feather) hold Ember and Mundane-flying printings only, plus Cinder Pellet, Forge-Tender's Stoke, Harpy Feather Talisman, and Thermals of the Ash Roost. The one exception to tokens-buy-packs: after Glass Feathers, Old Tam sells Ember Pellets for 10 tokens.",
      "Deck presets and shareable deck codes live in the Deck Atelier: copy a code, send it to a friend, and they can import the exact 60 cards. That is the first step toward sharing and multiplayer.",
      "Champions of Aeldermark preview: Deep Sea Serpent (the Tide starter) and Ser of Courage, Forge-Blessed (Forge, expected Feb 2027) arrive ahead of the set; Ser of Courage, Forge-Blessed is not a starter deck, but both its regular and gold printings can drop from booster packs, and a previously saved “Seeker of Courage — Ser of Courage, Forge-Blessed” preset stays in your Deck Atelier.",
    ]],
    ["Strider's Chronicle pack", [
      "A 100-token, 10-card pack of full-art Strider's Chronicle printings, sold at every Packwright and in My Packs. It is never a duel, quest, or gift reward, and its printings never appear in regular, Warhaven, or Ashenmere packs, starter decks, or shop singles — this pack is the only source. Evolution bases for Strider's Chronicle cards live in the regular pool like any other card.",
      `Odds: ${MEGA_ODDS_LINE}`,
      "Tiers: Forest Strider Rare (slot 1, guaranteed), Illustration Rare, Classic (gold-border reprints of beloved old cards), Special Illustration Rare, Futuristic Rare, and the RGB Imp Prince chase — revealing a Futuristic Rare or RGB celebrates like a gold chase. Filter the Collection or Deck Atelier by Strider's Chronicle tier to browse them.",
      "Adaptations note: Strider's Chronicle cards span many eras of printings, so some are adapted to modern rules — old mechanics with no modern equivalent are reworded, and a few cards are simplified. The card text shown in your Collection and Deck Atelier is the ruling for this game; where it differs from the original printing, the in-game text wins.",
    ]],
    ["Duel basics (modern rules)", [
      "60-card decks, 7-card opening hands. No Basic creature? Mulligan — your opponent draws an extra card.",
      "The chip at the top of the arena always shows the turn — Turn 1, Turn 2… counting each player's own turns (your Turn 1, their Turn 1, your Turn 2), with first-turn restrictions flagged on Turn 1. The battle log marks every turn the same way.",
      "Coin flip decides who goes first. The first player draws as usual, but can't attack or play a Patron on turn one — and neither player can evolve on their own first turn, unless a card specifically says so (Wildwood Kit's Boosted Evolution). The second player can attack and play a Patron on their first turn, but still can't evolve.",
      "Set 1 Active + up to 5 Benched Basics, then 6 Prize cards face-down from the top of your own deck — they're part of your 60, shown as a face-down stack beside your side of the board.",
      "Knock Out an opposing creature and you take Prize card(s) from your stack into your hand, revealed to you on screen and playable like any drawn card. Prize values: regular creature 1, Alpha creature 2, Ascension Rising Alpha creature 3. Hidden information stays hidden: you never see which Prize cards your opponent took (count only), their hand, or cards they search for unless the card text says reveal.",
      "Win by taking all 6 Prizes, Knocking Out all opposing creature, or your opponent failing to draw at turn start.",
    ]],
    ["Your turn", [
      "Draw a card, then in any order: Bench Basics, evolve (not on a creature's first turn in play, and not during either player's first turn), attach 1 Reagent, play Items, 1 Patron (not on the first player's first turn), Gears, a Grounds, use Abilities, retreat once (pay the Retreat Cost). Attacking ends your turn — and the first player can't attack on turn one.",
      "Attacking ends your turn. Tap your Active creature to see its attacks — the estimate includes Weakness/Resistance and scaling effects.",
      "Weakness doubles damage; Resistance subtracts 30. Bench damage ignores both.",
    ]],
    ["Abilities (★)", [
      "Every creature is aligned to a real current printing, Ability included — some Ascension Rising Alpha (Ser of Courage, Pixie Queen, Greater Dragon X) are attack-only on the real card, so their decks run on the supporting lines' Abilities instead.",
      "Activated Abilities you can use right now appear as red ★ buttons above your hand. Some are once per turn, some can't be used more than once per turn by name (Lunar Cycle, Quick Search, Flip the Script), and some are as often as you like (Arcane Embrace, Excited Turbo, Sapflow).",
      "Passive Abilities are always on: Shroud Guard, Petal Ward, Curative Bower, Skyliner, Agile, Vamoose, Boosted Evolution, Shadowy Concealment, Damp — plus the Crystal rule (no Bench damage). The battle log calls out when they apply. White Harbor Seal's Wash Out moves Tide Reagent from your Bench to your Active as often as you like, and Bombard Shrimp's Fall Back to Reload attaches up to 2 Basic Tide from hand when it switches to the Bench.",
      "Triggered Abilities fire on events: Heave-Ho Catcher when Pit Grapple-Master evolves, Ruler's Roar when Skeletal Dragon hits the Bench, Electrical Grounding when your creature is Knocked Out, and One-Eyed Tom, Alley Alpha's Last-Ditch Catch searches a Patron when it lands on the Bench.",
      "Serpentfolk Matriarch's Mortal Shuriken works from the Active Spot: discard a Spring Water from hand to place 6 damage counters on any opposing creature — counters ignore Shroud Guard, Petal Ward, and the Crystal rule. Oreholm Strait Shallows then swaps it out for Ascended Gazer's Jetting Blow.",
      "Ser of Courage, Forge-Blessed's Seeker of Courage also works from the Active Spot: once per turn, search your deck for the exact Patron you need. Its Dancing Fist does 120, or 240 against a Alpha creature — Captain Rowan's Orders drags one up for the KO.",
      "Filter the Collection with “★ Has Ability” to see every Ability creature in the pool.",
    ]],
    ["Special Conditions", [
      "Poisoned: 10 damage between turns. Burned: 20 damage between turns, then flip to recover.",
      "Asleep: can't attack or retreat; flip between turns to wake up. Paralyzed: can't attack or retreat for a turn.",
      "Confused: flip to attack — tails means 30 damage to itself and the attack fails.",
      "Retreating, switching, or evolving cures all Special Conditions. Mist of the Strait prevents them.",
    ]],
    ["Prototype simplifications", [
      "Card text is paraphrased, but HP, attacks, and Abilities match the real current printing named on each card. A few choices are streamlined: Phantom Command Dive puts all 6 counters on 1 Benched creature, Ruler's Roar always takes the Reagent it finds, and Prize/mulligan draws are automatic.",
      "Prize cards are taken automatically from your face-down stack and revealed face-up to you (banner + battle log); you don't choose which face-down Prize to take, and your opponent's taken Prizes are never shown. Mulligan bonus draws are automatic. Retreat discards Reagent from the end of the stack. Searches always let you choose the card(s) — Call for Family, Stablehand's Mash, Soul Vessel, recovery from the discard pile, all of them. Deck searches commit like the real game: you confirm (and pay any discard cost) before looking, and once you look at your deck you cannot cancel as if the card was never played — you may take fewer cards than the max, or none at all (fail to find), then your deck shuffles. Optional searches can be declined before you look.",
      "Choosing a creature (Captain Rowan's Orders, retreating, Ability and attack targets): each option shows its board position (Active, Bench 1–5), HP left, attached Reagent, Special Conditions, and Gear. Tap one to preview it highlighted on the board, then tap Confirm — nothing is chosen until you confirm, and Cancel backs out where the rules allow.",
      "Card art: every creature ships with generated default artwork, and the 35 gold chase printings (every Ascended Alpha plus the other Alpha chases — a 0.001% chase-slot pull, about 1 in 100,000 packs) have their own etched-gold-on-rainbow art. The Portrait Studio (from town, Collection, or Deck Atelier) lets you upload your own artwork for every card printing, bulk-import a whole deck by filename, frame it with fit/zoom/position, and back it up as an art-pack file. Your art always wins — one printing only, or all printings of a name; removing it reverts to that printing's built-in art (gold/rainbow for a gold chase). Duelists and Reagent have generated art too.",
    ]],
    ["About this fan project", [
      "Unofficial fan project, not affiliated with or endorsed by Nintendo, Creatures, GAME FREAK, or The creature Company. creature and creature character names are trademarks of Nintendo.",
      "No official card scans, illustrations, sprites, or logos are bundled with this game. The built-in art is original work made for this game (generated illustrations for every card, gold/rainbow art for the gold chases); card artwork beyond that is whatever you upload yourself in the Portrait Studio — only upload art you made or have permission to use. Card text is paraphrased in our own words; mechanics follow the real printings named on each card.",
      "Your custom art is stored with your own save only. It is not included when you share the game, other players never see it, and it only leaves your save if you export an art pack and send that file yourself. Starting a new game keeps your art.",
      "Built to be shared: stable card IDs, deck codes, and serializable game state lay the foundation for a future multiplayer mode. When you share this game, each player gets their own save, collection, and deck — nobody can overwrite yours.",
    ]],
  ];
  return (
    <div className="pt-2">
      <h1 className="gbc-title text-center text-xl text-white" style={{ textShadow: "2px 2px 0 #1a1c2c" }}>Master Aldric's Hall — How to Play</h1>
      {save && onEditCharacter && (
        <div className="gbc-box mt-3 flex flex-wrap items-center gap-3 p-3">
          <DuelistSprite character={save.character || "ace"} size={48} label="Your duelist" />
          <div className="min-w-[180px] flex-1">
            <div className="gbc-title text-sm">{save.playerName || "Ally"} · {characterById(save.character || "ace").name}</div>
            <p className="text-sm font-bold">Want a new look or name? The hall mirror is right here — your collection, deck, and medal stay put.</p>
          </div>
          <button type="button" className="gbc-btn gbc-btn-primary" onClick={onEditCharacter}>Change character</button>
        </div>
      )}
      <CloudSaveSection />
      {save && onTownViewChange && (
        <section className="gbc-box mt-3 p-4" aria-label="Town view">
          <h2 className="gbc-title text-sm">Town view — Classic (default)</h2>
          <p className="mt-2 text-sm leading-relaxed">
            Classic 2D is the default view for every city. Isometric is
            still available here if you want it: Kingsport, Oreholm Harbour,
            Warhaven Sanctuary, and Ashenmere Heights can render as a top-down isometric
            town (diamond tiles, buildings
            with roofs, walk behind trees and houses). Same towns, same save,
            same doors and people — only the view changes; interiors and
            battles stay classic. In isometric view movement is free and
            diagonal: the D-pad/WASD moves in screen direction (▲ = screen-up,
            ▶ = screen-right), and holding two directions at once (▲+▶)
            moves on the diagonal. You slide along walls and around people,
            and tap-to-move steers smoothly to where you tap. Recall Rune back
            any time — nothing about your progress moves.
          </p>
          <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Town view">
            {([["classic", "Classic (default)"], ["isometric", "Isometric (optional)"]] as [TownView, string][]).map(([v, label]) => (
              <button key={v} type="button" aria-pressed={(save.settings?.townView ?? "classic") === v}
                className={`gbc-btn flex-1 ${(save.settings?.townView ?? "classic") === v ? "gbc-btn-primary" : ""}`}
                onClick={() => onTownViewChange(v)}>{label}</button>
            ))}
          </div>
        </section>
      )}
      <section className="gbc-box mt-3 p-4" aria-label="Town render quality">
        <h2 className="gbc-title text-sm">Town render quality</h2>
        <p className="mt-2 text-sm leading-relaxed">
          Movement steps tile-to-tile, tile-step style: a step paints a few sub-frames,
          then the town rests at zero frames until someone moves. Auto starts with a
          sharp background and steps its resolution down only if paints run expensive
          on this device (the town chip shows “lite” when it has) — characters, name
          tags, and signs always render crisp, at every setting. Lite pins the
          background to its lightest resolution with static details. Full restores
          smooth continuous movement plus animated pond/TV details and never steps
          down. Takes effect next time you enter town or your house.
        </p>
        <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Render quality">
          {([["auto", "Auto (recommended)"], ["full", "Full — smooth movement"], ["lite", "Lite — lightest background"]] as [QualityPref, string][]).map(([q, label]) => (
            <button key={q} type="button" aria-pressed={quality === q}
              className={`gbc-btn flex-1 ${quality === q ? "gbc-btn-primary" : ""}`}
              onClick={() => pickQuality(q)}>{label}</button>
          ))}
        </div>
        {perfStats && (
          <p className="mt-3 text-xs font-bold leading-relaxed" role="status">
            Diagnostics — last town/house session: {perfStats.paints} paints,{" "}
            avg {perfStats.avgPaintMs}ms, worst {perfStats.maxPaintMs}ms per paint,{" "}
            {perfStats.smooth ? "smooth" : "step"} movement, background tier {perfStats.tier}{" "}
            ({perfStats.pref}). Idle town paints 0 frames; walking paints about 19/sec in step mode.
          </p>
        )}
      </section>
      <div className="mt-3 grid gap-3">
        {sections.map(([title, lines]) => (
          <section key={title} className="gbc-box p-4">
            <h2 className="gbc-title text-sm">{title}</h2>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-sm leading-relaxed">
              {lines.map((l) => <li key={l}>{l}</li>)}
            </ul>
          </section>
        ))}
      </div>
      <button type="button" className="gbc-btn gbc-btn-primary mt-4 w-full" onClick={onBack}>Back</button>
    </div>
  );
}

// Building-interior screens, exported for the render smoke test
// (scripts/test-building-render.mjs) so a render crash in any
// building fails CI instead of white-screening players.
export {
  LabScreen, HouseScreen, ShopScreen, ClubScreen, StillfistClubScreen,
  AshenmereClubScreen, CenterScreen, LighthouseScreen, CottageScreen,
  PacksScreen, QuestLogScreen, totalUnopened,
};
