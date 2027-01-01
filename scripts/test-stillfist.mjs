// Warhaven Sanctuary (City 2) logic harness: ferry travel/return,
// duo-master gating + Open Palm Medal, duelist/master rewards,
// typed Warhaven Packs, quests, stance-stone secret, new-card
// effects, AI-vs-AI with all six Stillfist decks, epoch-2 save compat.
// Run: node scripts/test-stillfist.mjs
import { execSync } from "node:child_process";
import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const tmp = mkdtempSync(join(tmpdir(), "mcc-stillfist-"));
execSync(`npx tsc src/game/cards.ts src/game/engine.ts src/game/card-economy.ts src/local-api.ts src/supabase.ts --outDir ${tmp} --module commonjs --target es2022 --moduleResolution node --skipLibCheck --esModuleInterop`, { cwd: root, stdio: "pipe" });
mkdirSync(join(tmp, "node_modules", "react"), { recursive: true });
writeFileSync(join(tmp, "node_modules", "react", "package.json"), JSON.stringify({ name: "react", main: "index.js" }));
writeFileSync(join(tmp, "node_modules", "react", "index.js"), "exports.useSyncExternalStore=(s,g)=>g();\n");

let store = {};
globalThis.window = {
  localStorage: { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = v; }, removeItem: (k) => { delete store[k]; } },
  location: { hash: "", origin: "https://example.test", pathname: "/" },
  history: { replaceState() {} },
};
globalThis.fetch = async () => { throw new Error("offline in harness"); };

const require = createRequire(import.meta.url);
const cards = require(join(tmp, "game/cards.js"));
const engine = require(join(tmp, "game/engine.js"));
const economy = require(join(tmp, "game/card-economy.js"));
const localApiModule = require(join(tmp, "local-api.js"));
const api = localApiModule.localApi;

let failures = 0;
const check = (name, cond, extra = "") => { console.log(`${cond ? "PASS" : "FAIL"} ${name}${extra ? " — " + extra : ""}`); if (!cond) failures++; };

// ---- Pool / decks ----
check("372 printings unique", cards.CARDS.length === 372 && new Set(cards.CARDS.map((c) => c.id)).size === 372);
check("35 gold printings", cards.PACK_POOL.Gold.length === 35 && economy.PACK_POOL.Gold.length === 35);
check("44 Stillfist printings (35 Creature + 4 Duelists + 5 gold; Titan pulled to regular pool)",
  cards.STILLFIST_NEW_IDS.length === 39 && cards.STILLFIST_GOLD_IDS.length === 5 &&
  cards.STILLFIST_NEW_IDS.filter((id) => cards.cardDef(id).category === "Creature").length === 35 &&
  !cards.STILLFIST_NEW_IDS.includes("aelder-0132") && !cards.STILLFIST_GOLD_IDS.includes("aelder-0200"));
{
  const psych = cards.STILLFIST_NEW_IDS.filter((id) => cards.cardDef(id).type === "Arcane").length;
  const fight = cards.STILLFIST_NEW_IDS.filter((id) => cards.cardDef(id).type === "War").length;
  check("Stillfist Creature 16 Arcane / 19 War", psych === 16 && fight === 19, `${psych}/${fight}`);
}
const DECKS = {
  Wren: cards.STILLFIST_WREN_DECK, Pell: cards.STILLFIST_PELL_DECK,
  Bram: cards.STILLFIST_BRAM_DECK, Aya: cards.STILLFIST_AYA_DECK,
  Serene: cards.STILLFIST_SERENE_DECK, Kaito: cards.STILLFIST_KAITO_DECK,
};
const creatureNames = (deck) => new Set(deck.filter((id) => cards.cardDef(id).category === "Creature").map((id) => cards.cardDef(id).name));
for (const [name, deck] of Object.entries(DECKS)) {
  const counts = {};
  for (const id of deck) counts[cards.cardDef(id).name] = (counts[cards.cardDef(id).name] ?? 0) + 1;
  const over = Object.entries(counts).filter(([n, c]) => c > 4 && !cards.CARDS.some((d) => d.name === n && d.sub === "Basic Reagent"));
  check(`${name} deck 60/legal`, deck.length === 60 && over.length === 0, `${deck.length} ${JSON.stringify(over)}`);
}
{
  const masterNames = new Set([...creatureNames(DECKS.Serene), ...creatureNames(DECKS.Kaito)]);
  for (const name of ["Wren", "Pell", "Bram", "Aya"]) {
    const shared = [...creatureNames(DECKS[name])].filter((n) => masterNames.has(n));
    check(`${name} shares no Creature with either master`, shared.length === 0, shared.join(","));
  }
  check("Serene core Pixie Queen/Nightshade Monkey/Soul Barge",
    ["Pixie Queen", "Pixie Courtier", "Nightshade Monkey", "Soul Barge"].every((n) => creatureNames(DECKS.Serene).has(n)));
  check("Kaito core Ser of Courage/Pit Grapple-Master/Waystone Idol/Sunstone Idol",
    ["Ser of Courage", "Pit Grapple-Master", "Waystone Idol", "Sunstone Idol"].every((n) => creatureNames(DECKS.Kaito).has(n)));
}

// ---- Typed pack contents + odds boundaries ----
{
  const newIds = new Set(cards.STILLFIST_NEW_IDS);
  const goldIds = new Set(cards.STILLFIST_GOLD_IDS);
  let ok = true, detail = "";
  for (let i = 0; i < 3000 && ok; i++) {
    for (const roll of [cards.rollStillfistPack, economy.rollStillfistPackServer]) {
      const pack = roll();
      if (pack.length !== 10) { ok = false; detail = "length"; break; }
      for (let slot = 0; slot < 8; slot++) {
        const d = cards.cardDef(pack[slot]);
        if (!newIds.has(pack[slot])) { ok = false; detail = `slot ${slot} ${pack[slot]}`; }
        if (d.category === "Creature" && !["Arcane", "War"].includes(d.type)) { ok = false; detail = `type ${pack[slot]}`; }
      }
      if (!["aelder-0369", "aelder-0370"].includes(pack[8])) { ok = false; detail = `reagent ${pack[8]}`; }
      const chase = pack[9];
      if (!newIds.has(chase) && !goldIds.has(chase)) { ok = false; detail = `chase ${chase}`; }
      if (cards.cardDef(chase).rarity === "Gilded Chase" && !goldIds.has(chase)) { ok = false; detail = `gold ${chase}`; }
    }
  }
  check("Stillfist packs: Arcane/War new printings only", ok, detail);
  const chaseRng = (chaseRoll) => { const seq = [...Array(9).fill(0), chaseRoll, 0]; return () => seq.shift() ?? 0; };
  for (const [name, roll] of [["rollStillfistPack", cards.rollStillfistPack], ["rollStillfistPackServer", economy.rollStillfistPackServer]]) {
    const gold = roll(chaseRng(economy.GOLD_CHASE_RATE / 2))[9];
    check(`${name} gold below rate is Stillfist gold`, goldIds.has(gold), gold);
    check(`${name} Ultra at exactly gold rate`, cards.cardDef(roll(chaseRng(economy.GOLD_CHASE_RATE))[9]).rarity === "Ultra Rare");
    check(`${name} Rare above Ultra band`, cards.cardDef(roll(chaseRng(economy.GOLD_CHASE_RATE + 0.30 + 0.000001))[9]).rarity === "Rare");
  }
  check("economy Stillfist pools match client",
    JSON.stringify(economy.STILLFIST_PACK_POOL) === JSON.stringify(cards.STILLFIST_PACK_POOL));
  check("economy rarities cover 372", Object.keys(economy.CARD_RARITY).length === 372);
}

// ---- Save flow: ferry, rewards, medal, quests, secret ----
store["mcc-local-guest-id"] = "sf-guest";
store["mcc-supabase-session"] = JSON.stringify({ accessToken: "x", refreshToken: "y", expiresAt: Date.now() + 3600e3, userId: "sf-account", email: null, isAnonymous: true });
const starter = cards.STARTERS[0];
const collection = {}; for (const id of starter.deck) collection[id] = (collection[id] ?? 0) + 1;
let save = (await api.startGame({ starter: starter.key, collection, deck: starter.deck, character: "ace", playerName: "Tester" })).save;
check("fresh save Stillfist defaults, epoch 2", save.epoch === 2 && save.city === "town" &&
  save.stillfistMedal === false && save.unopenedStillfistPacks === 0 &&
  Object.keys(save.stillfistWins).length === 0 && save.stillfistPosX === 14 && save.stillfistPosY === 17);

let locked = false;
try { await api.ferryDeparture({}); } catch { locked = true; }
check("ferry locked with no island medals", locked);
let r = await api.recordResult({ opponent: "master", won: true, resultId: "sf-master" });
locked = false;
try { await api.ferryDeparture({}); } catch { locked = true; }
check("ferry locked with Verdant medal only", locked && r.save.medal === true);
r = await api.recordResult({ opponent: "harborMaster", won: true, resultId: "sf-harbor-master" });
check("Tidal medal earned", r.save.harborMedal === true);
let ferry = await api.ferryDeparture({});
check("ferry sails to Warhaven dock", ferry.ready === true && ferry.save.city === "stillfist" &&
  ferry.save.stillfistPosX === 14 && ferry.save.stillfistPosY === 17);
await api.savePosition({ posX: 10, posY: 9, facing: "right", city: "stillfist" });
let back = await api.returnFerry({});
check("return ferry free to Oreholm pier", back.save.city === "harbor" && back.save.harborPosX === 14 && back.save.harborPosY === 16);
ferry = await api.ferryDeparture({});
check("ferry back to Stillfist (dock spawn)", ferry.save.city === "stillfist" && ferry.save.stillfistPosX === 14);

// Quests accepted before club run; claim gates hold.
check("accept main quest", (await api.acceptQuest({ quest: "main" })).accepted === true);
check("accept main again idempotent", (await api.acceptQuest({ quest: "main" })).accepted === false);
check("main claim blocked before masters", (await api.claimQuest({ quest: "main", choice: "aelder-0013" })).claimed === false);
check("accept tetsu + noa", (await api.acceptQuest({ quest: "tetsu" })).accepted && (await api.acceptQuest({ quest: "noa" })).accepted);

// Duelist/master rewards: tokens + Warhaven Pack, medal only after BOTH masters.
const expectReward = async (opp, tokens) => {
  const before = (await api.getSave({})).save;
  const res = await api.recordResult({ opponent: opp, won: true, resultId: `sf-${opp}-1` });
  check(`${opp} reward ${tokens} + Warhaven Pack`,
    res.reward.coinsGranted === tokens && res.reward.packGranted === true &&
    res.save.currency === before.currency + tokens &&
    res.save.unopenedStillfistPacks === before.unopenedStillfistPacks + 1 &&
    res.save.unopenedPacks === before.unopenedPacks &&
    res.save.stillfistWins[opp] === 1,
    JSON.stringify(res.reward));
  return res;
};
await expectReward("stillfistWren", 25);
{
  const before = (await api.getSave({})).save;
  const retry = await api.recordResult({ opponent: "stillfistWren", won: true, resultId: "sf-stillfistWren-1" });
  check("Stillfist result retry idempotent", retry.save.currency === before.currency &&
    retry.save.unopenedStillfistPacks === before.unopenedStillfistPacks && retry.save.stillfistWins.stillfistWren === 1);
  const cooldown = await api.recordResult({ opponent: "stillfistWren", won: true, resultId: "sf-wren-2" });
  check("Stillfist cooldown rematch pays 0, win counts", cooldown.reward.coinsGranted === 0 &&
    cooldown.save.stillfistWins.stillfistWren === 2 && cooldown.save.currency === before.currency);
}
await expectReward("stillfistPell", 30);
await expectReward("stillfistBram", 25);
await expectReward("stillfistAya", 30);
r = await expectReward("stillfistSerene", 70);
check("no Open Palm Medal after one master", r.save.stillfistMedal === false);
r = await expectReward("stillfistKaito", 70);
check("Open Palm Medal after both masters", r.save.stillfistMedal === true);

// Main quest reward choice, once.
{
  const before = (await api.getSave({})).save;
  const claim = await api.claimQuest({ quest: "main", choice: "aelder-0002" });
  check("main quest grants chosen Ser of Courage", claim.claimed === true &&
    claim.save.collection["aelder-0002"] === (before.collection["aelder-0002"] ?? 0) + 1);
  const again = await api.claimQuest({ quest: "main", choice: "aelder-0013" });
  check("main quest claim once only", again.claimed === false &&
    (again.save.collection["aelder-0013"] ?? 0) === (before.collection["aelder-0013"] ?? 0));
}

// Tetsu: 3 no-retreat wins, idempotent per result, Sash of Second Wind x2 once.
{
  let p = await api.recordNoRetreatWin({ resultId: "sf-nr-1" });
  check("tetsu progress 1", p.progress === 1);
  p = await api.recordNoRetreatWin({ resultId: "sf-nr-1" });
  check("tetsu same result idempotent", p.progress === 1);
  check("tetsu claim blocked at 1/3", (await api.claimQuest({ quest: "tetsu" })).claimed === false);
  await api.recordNoRetreatWin({ resultId: "sf-nr-2" });
  p = await api.recordNoRetreatWin({ resultId: "sf-nr-3" });
  const before = (await api.getSave({})).save;
  const claim = await api.claimQuest({ quest: "tetsu" });
  check("tetsu reward Sash of Second Wind x2", p.progress === 3 && claim.claimed === true &&
    claim.save.collection["aelder-0231"] === (before.collection["aelder-0231"] ?? 0) + 2);
  check("tetsu claim once only", (await api.claimQuest({ quest: "tetsu" })).claimed === false);
}

// Noa: 10 different Arcane printings.
{
  const cur = (await api.getSave({})).save;
  const arcaneOwned = cards.CARDS.filter((c) => c.type === "Arcane" && (cur.collection[c.id] ?? 0) > 0).length;
  if (arcaneOwned < 10) check("noa claim blocked under 10 Arcane", (await api.claimQuest({ quest: "noa" })).claimed === false, `${arcaneOwned} owned`);
  const boosted = { ...cur, collection: { ...cur.collection } };
  for (const id of ["aelder-0097", "aelder-0098", "aelder-0099", "aelder-0100", "aelder-0101", "aelder-0106", "aelder-0108", "aelder-0110", "aelder-0111", "aelder-0104"]) {
    boosted.collection[id] = Math.max(1, boosted.collection[id] ?? 0);
  }
  await api.importSave({ save: boosted, force: true });
  const before = (await api.getSave({})).save;
  const claim = await api.claimQuest({ quest: "noa" });
  check("noa reward Bell of the Abbey of Mercy x2 + 50 tokens", claim.claimed === true &&
    claim.save.collection["aelder-0227"] === (before.collection["aelder-0227"] ?? 0) + 2 &&
    claim.save.currency === before.currency + 50);
  check("noa claim once only", (await api.claimQuest({ quest: "noa" })).claimed === false);
}

// Secret: wrong order resets, correct order grants Abbey of Mercy Novice once.
{
  let t = await api.touchStanceStone({ stone: 2 });
  check("stone wrong first resets", t.progress === 0 && t.solved === false);
  t = await api.touchStanceStone({ stone: 1 });
  check("stone 1 progress", t.progress === 1);
  t = await api.touchStanceStone({ stone: 3 });
  check("stone wrong mid-sequence resets", t.progress === 0);
  for (const n of [1, 2, 3]) t = await api.touchStanceStone({ stone: n });
  const before = (await api.getSave({})).save;
  t = await api.touchStanceStone({ stone: 4 });
  check("stones solved, Abbey of Mercy Novice granted", t.solved === true && t.progress === 4 &&
    t.save.collection["aelder-0123"] === (before.collection["aelder-0123"] ?? 0) + 1);
  const again = await api.touchStanceStone({ stone: 1 });
  check("secret grants once only", again.solved === false && again.save.collection["aelder-0123"] === t.save.collection["aelder-0123"]);
}

// Typed pack buy/open through the api.
{
  const before = (await api.getSave({})).save;
  const bought = await api.buyPack({ packType: "stillfist" });
  check("buy Warhaven Pack 60 tokens", bought.save.currency === before.currency - 60 &&
    bought.save.unopenedStillfistPacks === before.unopenedStillfistPacks + 1 &&
    bought.save.unopenedPacks === before.unopenedPacks);
  const opened = await api.openPack({ packType: "stillfist" });
  const newIds = new Set([...cards.STILLFIST_NEW_IDS, ...cards.STILLFIST_GOLD_IDS]);
  check("open Warhaven Pack contents typed", opened.cards.length === 10 &&
    opened.cards.slice(0, 8).every((id) => cards.STILLFIST_NEW_IDS.includes(id)) &&
    ["aelder-0369", "aelder-0370"].includes(opened.cards[8]) &&
    newIds.has(opened.cards[9]) &&
    opened.save.unopenedStillfistPacks === bought.save.unopenedStillfistPacks - 1,
    opened.cards.join(","));
  const reg = await api.openPack({ packType: "regular" });
  check("regular pack still opens 10", reg.cards.length === 10 && reg.save.unopenedPacks === opened.save.unopenedPacks - 1);
}

// Epoch-2 pre-Stillfist save keeps progress, defaults new fields.
{
  const cur = (await api.getSave({})).save;
  const pre = { ...cur };
  for (const k of ["stillfistWins", "stillfistMedal", "medals", "activeTitle", "stillfistPosX", "stillfistPosY", "stillfistFacing", "unopenedStillfistPacks"]) delete pre[k];
  const imported = await api.importSave({ save: pre, force: true });
  check("pre-Stillfist epoch-2 save defaults, progress kept", imported.save.epoch === 2 &&
    imported.save.currency === cur.currency && imported.save.totalWins === cur.totalWins &&
    imported.save.stillfistMedal === false && imported.save.unopenedStillfistPacks === 0 &&
    Object.keys(imported.save.stillfistWins).length === 0);
}

// ---- Engine effects ----
const filler = (ids, reagent = "aelder-0369") => { const d = [...ids]; while (d.length < 60) d.push(reagent); return d.slice(0, 60); };
function duel(playerDeck, aiDeck) {
  let g = engine.createGame(playerDeck, aiDeck, "AI", 2, { firstPlayer: 0 });
  const basics = g.players[0].hand.filter((c) => cards.cardDef(c.cardId).sub === "Basic");
  g = engine.confirmSetup(g, basics[0].uid, basics.slice(1, 4).map((c) => c.uid));
  g.turnCount = 3; g.turn = 0; g.phase = "main";
  return g;
}
let uidN = 1000;
const mk = (cardId, over = {}) => ({
  uid: `t${uidN++}`, stack: [{ uid: `t${uidN}`, cardId }], reagent: [], gear: null,
  damage: 0, statuses: [], statusTurn: {}, playedTurn: 0, evolvedTurn: 0,
  abilityUsedTurn: 0, cooldownAttack: "", cooldownUntilTurn: 0, shield: 0,
  shieldUntilTurn: 0, cantRetreatUntilTurn: 0, inkLockUntilTurn: 0,
  reloadUsedTurn: 0, punchBonusUntilTurn: 0, ...over,
});
const reagent = (cardId) => ({ uid: `e${uidN++}`, cardId });
const setActive = (g, pi, cardId, over) => { g.players[pi].active = mk(cardId, over); return g.players[pi].active; };

// Powerful Hand: 2 counters per hand card on Active.
{
  const g = duel(filler(["aelder-0097", "aelder-0097", "aelder-0097", "aelder-0097"]), filler(["aelder-0061", "aelder-0061", "aelder-0061", "aelder-0061"], "aelder-0370"));
  const atk = setActive(g, 0, "aelder-0099", { reagent: [reagent("aelder-0369")] });
  g.players[0].hand = Array.from({ length: 4 }, () => ({ uid: `h${uidN++}`, cardId: "aelder-0369" }));
  const est = engine.estimateAttackDamage(g, 0, cards.cardDef("aelder-0099").attacks[0]);
  const g2 = engine.doAttack(g, 0, 0, {});
  check("Powerful Hand 20/hand card", est === 80 && g2.players[1].active.damage === 80, `${est}/${g2.players[1].active.damage}`);
}
// Sage's Command: 60 per Benched Ascended Alpha.
{
  const g = duel(filler(["aelder-0100", "aelder-0100", "aelder-0100", "aelder-0100"]), filler(["aelder-0061", "aelder-0061", "aelder-0061", "aelder-0061"], "aelder-0370"));
  setActive(g, 0, "aelder-0100", { reagent: [reagent("aelder-0369"), reagent("aelder-0369"), reagent("aelder-0369")] });
  g.players[0].bench = [mk("aelder-0103"), mk("aelder-0105")];
  const g2 = engine.doAttack(g, 0, 1, {});
  check("Sage's Command 60x Benched Ascended Alpha", g2.players[1].active.damage === 120, String(g2.players[1].active.damage));
}
// Hexa-Magic draw until 6.
{
  const g = duel(filler(["aelder-0101", "aelder-0101", "aelder-0101", "aelder-0101"]), filler(["aelder-0061", "aelder-0061", "aelder-0061", "aelder-0061"], "aelder-0370"));
  setActive(g, 0, "aelder-0102", { reagent: [reagent("aelder-0369"), reagent("aelder-0369")] });
  g.players[0].hand = [{ uid: "hh1", cardId: "aelder-0369" }];
  const g2 = engine.doAttack(g, 0, 0, {});
  check("Hexa-Magic 150 + draw to 6", g2.players[1].active.damage === 150 && g2.players[0].hand.length === 6);
}
// Garland Ray choice count + Crystal Coat on defense.
{
  const g = duel(filler(["aelder-0103", "aelder-0103", "aelder-0103", "aelder-0103"]), filler(["aelder-0061", "aelder-0061", "aelder-0061", "aelder-0061"], "aelder-0370"));
  const atk = setActive(g, 0, "aelder-0103", { reagent: [reagent("aelder-0369"), reagent("aelder-0369"), reagent("aelder-0369")] });
  setActive(g, 1, "aelder-0105");
  const g2 = engine.doAttack(g, 0, 0, { count: 2 });
  check("Garland Ray discard 2 = 240", g2.players[1].active.damage === 240 && g2.players[0].active.reagent.length === 1);
  const g3 = duel(filler(["aelder-0097", "aelder-0097", "aelder-0097", "aelder-0097"]), filler(["aelder-0103", "aelder-0103", "aelder-0103", "aelder-0103"]));
  setActive(g3, 0, "aelder-0099", { reagent: [reagent("aelder-0369")] });
  setActive(g3, 1, "aelder-0103");
  g3.players[0].hand = Array.from({ length: 5 }, () => ({ uid: `h${uidN++}`, cardId: "aelder-0369" }));
  // Powerful Hand places counters: Crystal Coat (attack damage only) does not reduce them.
  const est = engine.estimateAttackDamage(g3, 0, cards.cardDef("aelder-0099").attacks[0]);
  const g4 = engine.doAttack(g3, 0, 0, {});
  check("Crystal Coat does not reduce placed counters", est === 100 && g4.players[1].active.damage === 100, `${est}/${g4.players[1].active.damage}`);
  const g5 = duel(filler(["aelder-0097", "aelder-0097", "aelder-0097", "aelder-0097"]), filler(["aelder-0103", "aelder-0103", "aelder-0103", "aelder-0103"]));
  setActive(g5, 0, "aelder-0110", { reagent: [reagent("aelder-0369"), reagent("aelder-0369")] });
  setActive(g5, 1, "aelder-0103", { reagent: [reagent("aelder-0369")] });
  const est2 = engine.estimateAttackDamage(g5, 0, cards.cardDef("aelder-0110").attacks[0]);
  check("Crystal Coat estimate -30 on attack damage", est2 === 30, String(est2));
}
// Shooting Moons discard hand Reagent.
{
  const g = duel(filler(["aelder-0104", "aelder-0104", "aelder-0104", "aelder-0104"]), filler(["aelder-0061", "aelder-0061", "aelder-0061", "aelder-0061"], "aelder-0370"));
  setActive(g, 0, "aelder-0105", { reagent: [reagent("aelder-0369"), reagent("aelder-0369")] });
  setActive(g, 1, "aelder-0132");
  g.players[0].hand = [reagent("aelder-0369"), reagent("aelder-0370"), reagent("aelder-0369")];
  const g2 = engine.doAttack(g, 0, 0, { count: 3 });
  check("Shooting Moons 120+40x3=240", g2.players[1].active.damage === 240 && g2.players[0].hand.length === 0);
}
// Luminous Wing blocks Mortal Shuriken + Adrena-Brain style Ability effects.
{
  const g = duel(filler(["aelder-0050", "aelder-0050", "aelder-0050", "aelder-0050"], "aelder-0367"), filler(["aelder-0104", "aelder-0104", "aelder-0104", "aelder-0104"]));
  const presetOne = setActive(g, 0, "aelder-0052");
  const clef = setActive(g, 1, "aelder-0105");
  g.players[0].hand = [{ uid: "w1", cardId: "aelder-0367" }];
  const g2 = engine.useAbility(g, 0, presetOne.uid, { targetUid: clef.uid });
  check("Luminous Wing blocks Mortal Shuriken", g2.players[1].active.damage === 0);
}
// Swirling Prose confuses new Active after opponent switch.
{
  const g = duel(filler(["aelder-0061", "aelder-0061", "aelder-0061", "aelder-0061"], "aelder-0370"), filler(["aelder-0101", "aelder-0101", "aelder-0101", "aelder-0101"]));
  setActive(g, 1, "aelder-0102");
  const bench = mk("aelder-0061");
  g.players[0].bench = [bench];
  g.players[0].active.reagent = [reagent("aelder-0370"), reagent("aelder-0370"), reagent("aelder-0370"), reagent("aelder-0370")];
  const g2 = engine.retreat(g, 0, bench.uid);
  check("Swirling Prose confuses switch-in + retreat tracked",
    g2.players[0].active.statuses.includes("Confused") && g2.retreatedThisGame[0] === true);
}
// Evolve triggers: Arcane Draw, Prison Panic, Energized Steps, Sandy Flapping.
{
  const g = duel(filler(["aelder-0097", "aelder-0097", "aelder-0097", "aelder-0097"]), filler(["aelder-0061", "aelder-0061", "aelder-0061", "aelder-0061"], "aelder-0370"));
  const sprite = setActive(g, 0, "aelder-0097"); sprite.playedTurn = 0;
  g.players[0].hand = [{ uid: "evo1", cardId: "aelder-0098" }];
  const deckBefore = g.players[0].deck.length;
  const g2 = engine.evolve(g, 0, "evo1", sprite.uid, {});
  check("Arcane Draw evolve draws 2", g2.players[0].hand.length === 2 && g2.players[0].deck.length === deckBefore - 2);
}
{
  const g = duel(filler(["aelder-0111", "aelder-0111", "aelder-0111", "aelder-0111"]), filler(["aelder-0061", "aelder-0061", "aelder-0061", "aelder-0061"], "aelder-0370"));
  const bram = setActive(g, 0, "aelder-0111");
  g.players[0].hand = [{ uid: "evo2", cardId: "aelder-0112" }];
  const g2 = engine.evolve(g, 0, "evo2", bram.uid, {});
  check("Prison Panic confuses opponent Active", g2.players[1].active.statuses.includes("Confused"));
}
{
  const g = duel(filler(["aelder-0108", "aelder-0108", "aelder-0108", "aelder-0108"]), filler(["aelder-0061", "aelder-0061", "aelder-0061", "aelder-0061"], "aelder-0370"));
  const piglet = setActive(g, 0, "aelder-0108");
  g.players[0].bench = []; // Energized Steps spreads Active→Bench; isolate the Active
  g.players[0].hand = [{ uid: "evo3", cardId: "aelder-0109" }];
  g.players[0].deck = [{ uid: "d1", cardId: "aelder-0369" }, { uid: "d2", cardId: "aelder-0097" },
    { uid: "d3", cardId: "aelder-0370" }, { uid: "d4", cardId: "aelder-0106" }, ...g.players[0].deck];
  const g2 = engine.evolve(g, 0, "evo3", piglet.uid, {});
  check("Energized Steps attaches found Basic Reagent", g2.players[0].active.reagent.length === 2,
    String(g2.players[0].active.reagent.length));
}
{
  const g = duel(filler(["aelder-0127", "aelder-0127", "aelder-0127", "aelder-0127"], "aelder-0370"), filler(["aelder-0061", "aelder-0061", "aelder-0061", "aelder-0061"], "aelder-0370"));
  const vib = setActive(g, 0, "aelder-0128");
  g.players[0].hand = [{ uid: "evo4", cardId: "aelder-0129" }];
  const oppDeck = g.players[1].deck.length;
  const g2 = engine.evolve(g, 0, "evo4", vib.uid, {});
  check("Sandy Flapping evolve mills 2", g2.players[1].deck.length === oppDeck - 2 && g2.players[1].discard.length >= 2);
}
// Elder Salt Golem aura + Rock Hurl ignores Resistance.
{
  const g = duel(filler(["aelder-0113", "aelder-0113", "aelder-0113", "aelder-0113"], "aelder-0370"), filler(["aelder-0097", "aelder-0097", "aelder-0097", "aelder-0097"]));
  setActive(g, 0, "aelder-0114", { reagent: [reagent("aelder-0370"), reagent("aelder-0370")] });
  setActive(g, 1, "aelder-0099"); // Resistance War
  g.players[0].bench = [mk("aelder-0115")];
  const est = engine.estimateAttackDamage(g, 0, cards.cardDef("aelder-0114").attacks[0]);
  const g2 = engine.doAttack(g, 0, 0, {});
  check("Powerful a-Salt +30 and Rock Hurl ignores Resistance", est === 80 && g2.players[1].active.damage === 80, `${est}/${g2.players[1].active.damage}`);
}
// Tar Cannon gate.
{
  const mkGame = (discardN) => {
    const g = duel(filler(["aelder-0116", "aelder-0116", "aelder-0116", "aelder-0116"], "aelder-0370"), filler(["aelder-0061", "aelder-0061", "aelder-0061", "aelder-0061"], "aelder-0370"));
    setActive(g, 0, "aelder-0118", { reagent: [reagent("aelder-0370")] });
    g.players[0].discard = Array.from({ length: discardN }, () => reagent("aelder-0370"));
    return g;
  };
  const gLow = mkGame(9);
  check("Tar Cannon estimate 0 under gate", engine.estimateAttackDamage(gLow, 0, cards.cardDef("aelder-0118").attacks[0]) === 0);
  const gHigh = mkGame(10);
  const benchTarget = mk("aelder-0061"); gHigh.players[1].bench = [benchTarget];
  const g2 = engine.doAttack(gHigh, 0, 0, { targetUid: benchTarget.uid });
  check("Tar Cannon 140 to chosen Creature at gate", g2.players[1].bench[0].damage === 140);
}
// Twister Kick + switch, Councrystalttack, Excited Punch.
{
  const g = duel(filler(["aelder-0119", "aelder-0119", "aelder-0119", "aelder-0119"], "aelder-0370"), filler(["aelder-0061", "aelder-0061", "aelder-0061", "aelder-0061"], "aelder-0370"));
  const lee = setActive(g, 0, "aelder-0119", { reagent: [reagent("aelder-0370")] });
  const bench = mk("aelder-0120"); g.players[0].bench = [bench];
  g.players[1].bench = [mk("aelder-0061")];
  const g2 = engine.doAttack(g, 0, 0, { secondaryUid: bench.uid });
  check("Twister Kick 10 to each + switch self", g2.players[1].active.damage === 10 &&
    g2.players[1].bench[0].damage === 10 && g2.players[0].active.uid === bench.uid);
}
{
  const g = duel(filler(["aelder-0061", "aelder-0061", "aelder-0061", "aelder-0061"], "aelder-0370"), filler(["aelder-0120", "aelder-0120", "aelder-0120", "aelder-0120"], "aelder-0370"));
  setActive(g, 0, "aelder-0130", { reagent: [reagent("aelder-0370"), reagent("aelder-0370"), reagent("aelder-0370"), reagent("aelder-0370")] });
  setActive(g, 1, "aelder-0120");
  const g2 = engine.doAttack(g, 0, 1, {});
  check("Councrystalttack 3 counters on attacker", g2.players[0].active.damage === 30, String(g2.players[0].active.damage));
}
{
  const g = duel(filler(["aelder-0120", "aelder-0120", "aelder-0120", "aelder-0120"], "aelder-0370"), filler(["aelder-0061", "aelder-0061", "aelder-0061", "aelder-0061"], "aelder-0370"));
  const chan = setActive(g, 0, "aelder-0120", { reagent: [reagent("aelder-0370"), reagent("aelder-0370")] });
  setActive(g, 1, "aelder-0119"); // Weakness Arcane, not War
  const first = engine.estimateAttackDamage(g, 0, cards.cardDef("aelder-0120").attacks[0]);
  chan.punchBonusUntilTurn = g.turnCount + 2;
  const second = engine.estimateAttackDamage(g, 0, cards.cardDef("aelder-0120").attacks[0]);
  check("Excited Punch 60 -> 120 next turn", first === 60 && second === 120, `${first}/${second}`);
}
// Spin and Draw, Seventh Kick gate, Poison Ring, Giant Rock, Somersault Dive, Nullifying Zero shape.
{
  const g = duel(filler(["aelder-0121", "aelder-0121", "aelder-0121", "aelder-0121"], "aelder-0370"), filler(["aelder-0061", "aelder-0061", "aelder-0061", "aelder-0061"], "aelder-0370"));
  setActive(g, 0, "aelder-0121", { reagent: [reagent("aelder-0370")] });
  g.players[0].hand = [{ uid: "s1", cardId: "aelder-0097" }];
  const g2 = engine.doAttack(g, 0, 0, {});
  check("Spin and Draw shuffles hand, draws 6", g2.players[0].hand.length === 6);
}
{
  const g = duel(filler(["aelder-0123", "aelder-0123", "aelder-0123", "aelder-0123"], "aelder-0370"), filler(["aelder-0061", "aelder-0061", "aelder-0061", "aelder-0061"], "aelder-0370"));
  setActive(g, 0, "aelder-0124", { reagent: [reagent("aelder-0370")] });
  setActive(g, 1, "aelder-0119");
  g.players[0].hand = Array.from({ length: 6 }, () => ({ uid: `h${uidN++}`, cardId: "aelder-0370" }));
  const low = engine.estimateAttackDamage(g, 0, cards.cardDef("aelder-0124").attacks[0]);
  g.players[0].hand.push({ uid: "h7", cardId: "aelder-0370" });
  const exact = engine.estimateAttackDamage(g, 0, cards.cardDef("aelder-0124").attacks[0]);
  check("Seventh Kick exact-7 gate", low === 0 && exact === 150, `${low}/${exact}`);
}
{
  const g = duel(filler(["aelder-0125", "aelder-0125", "aelder-0125", "aelder-0125"], "aelder-0370"), filler(["aelder-0061", "aelder-0061", "aelder-0061", "aelder-0061"], "aelder-0370"));
  setActive(g, 0, "aelder-0126", { reagent: [reagent("aelder-0370")] });
  const g2 = engine.doAttack(g, 0, 0, {});
  check("Poison Ring poisons + cant retreat", g2.players[1].active.statuses.includes("Poisoned") &&
    g2.players[1].active.cantRetreatUntilTurn >= g2.turnCount);
}
{
  const g = duel(filler(["aelder-0130", "aelder-0130", "aelder-0130", "aelder-0130"], "aelder-0370"), filler(["aelder-0097", "aelder-0097", "aelder-0097", "aelder-0097"]));
  setActive(g, 0, "aelder-0130", { reagent: [reagent("aelder-0370"), reagent("aelder-0370"), reagent("aelder-0370"), reagent("aelder-0370")] });
  setActive(g, 1, "aelder-0115"); // Stage 2, Weakness Wild
  const est = engine.estimateAttackDamage(g, 0, cards.cardDef("aelder-0130").attacks[1]);
  check("Giant Rock +140 vs Stage 2", est === 280, String(est));
}
{
  const g = duel(filler(["aelder-0131", "aelder-0131", "aelder-0131", "aelder-0131"], "aelder-0370"), filler(["aelder-0061", "aelder-0061", "aelder-0061", "aelder-0061"], "aelder-0370"));
  setActive(g, 0, "aelder-0131", { reagent: [reagent("aelder-0370"), reagent("aelder-0370"), reagent("aelder-0370")] });
  setActive(g, 1, "aelder-0132");
  g.grounds = { inst: { uid: "stad1", cardId: "aelder-0242" }, owner: 0, usedBy: [false, false] };
  const g2 = engine.doAttack(g, 0, 0, {});
  check("Somersault Dive grounds bonus + discard grounds", g2.players[1].active.damage === 260 && g2.grounds === null,
    String(g2.players[1].active.damage));
}
{
  // Nullifying Zero flips per opposing Creature: damage is 0 or 150 each.
  let sawShape = true;
  for (let i = 0; i < 20; i++) {
    const g = duel(filler(["aelder-0132", "aelder-0132", "aelder-0132", "aelder-0132"], "aelder-0370"), filler(["aelder-0061", "aelder-0061", "aelder-0061", "aelder-0061"], "aelder-0370"));
    setActive(g, 0, "aelder-0132", { reagent: Array.from({ length: 5 }, () => reagent("aelder-0370")) });
    g.players[1].bench = [mk("aelder-0061")];
    const g2 = engine.doAttack(g, 0, 1, {});
    for (const ip of [g2.players[1].active, ...g2.players[1].bench]) {
      if (ip && ![0, 150].includes(ip.damage)) sawShape = false;
    }
  }
  check("Nullifying Zero 0/150 per opposing Creature", sawShape);
}
// Duelists: Bell of the Abbey of Mercy, Sash of Second Wind, Guildmaster's Lesson, Abbey of Mercy Garden.
{
  const g = duel(filler(["aelder-0097", "aelder-0097", "aelder-0097", "aelder-0097"]), filler(["aelder-0061", "aelder-0061", "aelder-0061", "aelder-0061"], "aelder-0370"));
  const active = g.players[0].active;
  active.damage = 50; active.statuses = ["Poisoned", "Confused"];
  g.players[0].hand = [{ uid: "bell1", cardId: "aelder-0227" }];
  const g2 = engine.playAlly(g, 0, "bell1", { targetUid: active.uid });
  check("Bell of the Abbey of Mercy heal 30 + cure", g2.players[0].active.damage === 20 && g2.players[0].active.statuses.length === 0);
}
{
  const g = duel(filler(["aelder-0097", "aelder-0097", "aelder-0097", "aelder-0097"]), filler(["aelder-0061", "aelder-0061", "aelder-0061", "aelder-0061"], "aelder-0370"));
  const active = setActive(g, 0, "aelder-0097", { damage: 40, gear: { uid: "sash1", cardId: "aelder-0231" } });
  setActive(g, 1, "aelder-0130", { reagent: [reagent("aelder-0370"), reagent("aelder-0370"), reagent("aelder-0370"), reagent("aelder-0370")] });
  g.turn = 1;
  const g2 = engine.doAttack(g, 1, 1, {});
  check("Sash of Second Wind survives KO at 10 HP, sash discarded",
    g2.players[0].active?.uid === active.uid && engine.remainingHp(g2.players[0].active) === 10 &&
    g2.players[0].active.gear === null, JSON.stringify(g2.players[0].active?.damage));
}
{
  const g = duel(filler(["aelder-0097", "aelder-0097", "aelder-0097", "aelder-0097"]), filler(["aelder-0061", "aelder-0061", "aelder-0061", "aelder-0061"], "aelder-0370"));
  g.players[0].deck = [{ uid: "p1", cardId: "aelder-0097" }, { uid: "p2", cardId: "aelder-0113" }, { uid: "p3", cardId: "aelder-0106" }, ...g.players[0].deck];
  g.players[0].hand = [{ uid: "lesson1", cardId: "aelder-0228" }];
  const g2 = engine.playAlly(g, 0, "lesson1", { cardIds: ["aelder-0097", "aelder-0113"] });
  const handIds = g2.players[0].hand.map((c) => c.cardId);
  check("Guildmaster's Lesson searches 2 different types", handIds.includes("aelder-0097") && handIds.includes("aelder-0113"));
  const g3 = duel(filler(["aelder-0097", "aelder-0097", "aelder-0097", "aelder-0097"]), filler(["aelder-0061", "aelder-0061", "aelder-0061", "aelder-0061"], "aelder-0370"));
  g3.players[0].deck = [{ uid: "p4", cardId: "aelder-0097" }, { uid: "p5", cardId: "aelder-0106" }, ...g3.players[0].deck];
  g3.players[0].hand = [{ uid: "lesson2", cardId: "aelder-0228" }];
  const g4 = engine.playAlly(g3, 0, "lesson2", { cardIds: ["aelder-0097", "aelder-0106"] });
  check("Guildmaster's Lesson rejects same-type second pick",
    g4.players[0].hand.filter((c) => ["aelder-0097", "aelder-0106"].includes(c.cardId)).length === 1);
}
{
  const g = duel(filler(["aelder-0097", "aelder-0097", "aelder-0097", "aelder-0097"]), filler(["aelder-0061", "aelder-0061", "aelder-0061", "aelder-0061"], "aelder-0370"));
  const sprite = setActive(g, 0, "aelder-0097");
  const sleeper = setActive(g, 1, "aelder-0061");
  const beforeArcane = engine.retreatCostOf(g, 0, sprite);
  const beforeMundane = engine.retreatCostOf(g, 1, sleeper);
  g.grounds = { inst: { uid: "stad2", cardId: "aelder-0242" }, owner: 0, usedBy: [false, false] };
  check("Abbey of Mercy Garden Arcane/War retreat -1 only",
    engine.retreatCostOf(g, 0, sprite) === Math.max(0, beforeArcane - 1) &&
    engine.retreatCostOf(g, 1, sleeper) === beforeMundane);
}
// Sneaky Placement + Follow Me choice targets.
{
  const g = duel(filler(["aelder-0111", "aelder-0111", "aelder-0111", "aelder-0111"]), filler(["aelder-0061", "aelder-0061", "aelder-0061", "aelder-0061"], "aelder-0370"));
  setActive(g, 0, "aelder-0111", { reagent: [reagent("aelder-0369")] });
  const bench = mk("aelder-0061"); g.players[1].bench = [bench];
  const g2 = engine.doAttack(g, 0, 0, { targetUid: bench.uid });
  check("Sneaky Placement counter on chosen Creature", g2.players[1].bench[0].damage === 10 && g2.players[1].active.damage === 0);
}
{
  const g = duel(filler(["aelder-0104", "aelder-0104", "aelder-0104", "aelder-0104"]), filler(["aelder-0061", "aelder-0061", "aelder-0061", "aelder-0061"], "aelder-0370"));
  setActive(g, 0, "aelder-0104", { reagent: [reagent("aelder-0369")] });
  const bench = mk("aelder-0097"); g.players[1].bench = [bench];
  const g2 = engine.doAttack(g, 0, 0, { targetUid: bench.uid });
  check("Follow Me gusts chosen Bench", g2.players[1].active.uid === bench.uid);
}

// ---- AI vs AI all six Stillfist decks ----
function aiGame(deckA, deckB, skill = 2) {
  let g = engine.createGame(deckA, deckB, "AI-B", skill);
  const basics = g.players[0].hand.filter((c) => cards.cardDef(c.cardId).sub === "Basic");
  g = engine.confirmSetup(g, basics[0].uid, basics.slice(1, 6).map((c) => c.uid));
  for (let step = 0; step < 4000 && g.phase !== "over"; step++) {
    const before = g;
    g = engine.aiStep(g, g.phase === "promote" ? (g.promoteQueue[0] ?? g.turn) : g.turn);
    if (g === before) {
      if (g.phase === "promote") {
        const pi = g.promoteQueue[0];
        const b = g.players[pi].bench[0];
        if (!b) break;
        g = engine.promote(g, pi, b.uid);
      } else g = engine.endTurn(g, g.turn);
      if (g === before) break;
    }
  }
  return g;
}
const matchups = [
  ["Wren vs Pell", DECKS.Wren, DECKS.Pell],
  ["Bram vs Aya", DECKS.Bram, DECKS.Aya],
  ["Serene vs Kaito", DECKS.Serene, DECKS.Kaito],
  ["Kaito vs Serene", DECKS.Kaito, DECKS.Serene],
  ["Wren vs Serene", DECKS.Wren, DECKS.Serene],
  ["Aya vs Kaito", DECKS.Aya, DECKS.Kaito],
  ["Serene vs Coralie", DECKS.Serene, cards.HARBOR_MASTER_DECK],
  ["Kaito vs Skyler", DECKS.Kaito, cards.MASTER_DECK],
];
for (const [name, a, b] of matchups) {
  let finished = 0;
  for (let i = 0; i < 5; i++) if (aiGame(a, b).phase === "over") finished++;
  check(`AI-vs-AI ${name} finishes 5/5`, finished === 5, `${finished}/5`);
}

console.log(failures ? `\n${failures} FAILURE(S)` : "\nALL PASS");
process.exit(failures ? 1 : 0);
