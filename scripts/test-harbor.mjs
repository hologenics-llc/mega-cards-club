// Tidehaven logic harness: free district travel, ferry medal gate,
// epoch-2 save wipe (load / guest adoption / import), gold chase
// rate, club rewards/cooldown/idempotency, new-card effects,
// AI-vs-AI with harbor decks, and pre-city save compatibility.
// Run: node scripts/test-harbor.mjs
import { execSync } from "node:child_process";
import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const tmp = mkdtempSync(join(tmpdir(), "mcc-harbor-"));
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

// Pool sanity
check("255 printings", cards.CARDS.length === 255, String(cards.CARDS.length));
check("unique ids", new Set(cards.CARDS.map((c) => c.id)).size === 255);
for (const [name, deck] of [["member1", cards.HARBOR_MEMBER1_DECK], ["member2", cards.HARBOR_MEMBER2_DECK], ["master", cards.HARBOR_MASTER_DECK]]) {
  const counts = {};
  for (const id of deck) counts[cards.cardDef(id).name] = (counts[cards.cardDef(id).name] ?? 0) + 1;
  const over = Object.entries(counts).filter(([n, c]) => c > 4 && n !== "Basic Water Energy" && n !== "Basic Darkness Energy");
  check(`${name} deck 60/legal`, deck.length === 60 && over.length === 0, `${deck.length} ${JSON.stringify(over)}`);
}
check("gold pool 35", cards.PACK_POOL.Gold.length === 35);
check("pack roll 10 with harbor possible", (() => {
  let sawHarbor = false;
  for (let i = 0; i < 400 && !sawHarbor; i++) {
    const p = cards.rollPack();
    if (p.length !== 10) return false;
    if (p.some((id) => ["totodile", "snorunt", "carvanha", "psyduck", "seel", "mega-feraligatr-ex-gold"].includes(id))) sawHarbor = true;
  }
  return sawHarbor;
})());

// ---- Gold chase rate: 1 in 100,000, Ultra stays 30% ----
check("GOLD_CHASE_RATE is 1/100k", economy.GOLD_CHASE_RATE === 0.00001);
check("gold sell value still 150", economy.SELL_VALUE["Mega Hyper Rare"] === 150);
// rng sequence: 9 slot picks, then the chase roll, then the chase pick.
const chaseRng = (chaseRoll) => { const seq = [...Array(9).fill(0), chaseRoll, 0]; return () => seq.shift() ?? 0; };
const chaseRarity = (pack) => cards.cardDef(pack[9]).rarity;
for (const [name, roll] of [["rollPack", cards.rollPack], ["rollPackServer", economy.rollPackServer]]) {
  check(`${name} gold just below rate`, chaseRarity(roll(chaseRng(economy.GOLD_CHASE_RATE / 2))) === "Mega Hyper Rare");
  check(`${name} no gold at exactly rate (Ultra instead)`, chaseRarity(roll(chaseRng(economy.GOLD_CHASE_RATE))) === "Ultra Rare");
  check(`${name} Ultra just below rate+30%`, chaseRarity(roll(chaseRng(economy.GOLD_CHASE_RATE + 0.30 - 0.000001))) === "Ultra Rare");
  check(`${name} Rare just above rate+30%`, chaseRarity(roll(chaseRng(economy.GOLD_CHASE_RATE + 0.30 + 0.000001))) === "Rare");
}
{
  const goldIds = new Set(economy.PACK_POOL.Gold);
  const ultraIds = new Set(economy.PACK_POOL.Ultra);
  let golds = 0, ultras = 0;
  const N = 200000;
  for (let i = 0; i < N; i++) {
    const chase = economy.rollPackServer()[9];
    if (goldIds.has(chase)) golds++;
    else if (ultraIds.has(chase)) ultras++;
  }
  check("200k packs: golds < ~10 (expect ~2)", golds < 10, `${golds} golds`);
  check("200k packs: Ultra ~30%", ultras > N * 0.285 && ultras < N * 0.315, `${ultras} ultras`);
}

// ---- Epoch wipe via guest adoption ----
// Seed a pre-epoch guest save + a cloud session BEFORE the first api
// call (the session is cached on first read), so getSave adopts the
// guest save into the account key — and must wipe it on the way.
const richOldSave = (overrides = {}) => ({
  // no epoch field: pre-epoch save, unless overridden
  starter: "greninja",
  collection: { pikachu: 99, "mega-lucario-ex-gold": 5 },
  deck: cards.GRENINJA_DECK,
  memberWins: 10, masterWins: 3, harborMemberWins: 4, harbor1Wins: 2, harbor2Wins: 2,
  harborMasterWins: 1, harborMedal: true, city: "harbor",
  harborPosX: 9, harborPosY: 13, harborFacing: "left",
  totalWins: 50, medal: true, packsOpened: 123, currency: 9999, unopenedPacks: 7,
  greninjaUnlocked: true, lucarioZUnlocked: true,
  presets: { "Old Preset": cards.GRENINJA_DECK },
  character: "nova", playerName: "OldTimer",
  posX: 9, posY: 9, facing: "up",
  flags: { storyResetV2: 1, story: 6, beaGift: 1 },
  ...overrides,
});
const wipedClean = (s, character, playerName) =>
  s?.epoch === localApiModule.SAVE_EPOCH && s.character === character && s.playerName === playerName &&
  s.starter === "none" && Object.keys(s.collection).length === 0 && s.deck.length === 0 &&
  Object.keys(s.presets).length === 0 && s.currency === 0 && s.unopenedPacks === 0 &&
  s.packsOpened === 0 && s.totalWins === 0 && s.memberWins === 0 && s.masterWins === 0 &&
  s.harborMemberWins === 0 && s.harborMasterWins === 0 && s.medal === false && s.harborMedal === false &&
  s.city === "town" && s.flags.story === 1 && s.flags.storyResetV2 === 1 &&
  s.flags.epochWipeNotice === 1 && !s.flags.beaGift;

check("SAVE_EPOCH is 2", localApiModule.SAVE_EPOCH === 2);
check("normalizeSave epoch defaults 0", localApiModule.normalizeSave({})?.epoch === 0
  && localApiModule.normalizeSave({ epoch: "2" })?.epoch === 0
  && localApiModule.normalizeSave({ epoch: 2 })?.epoch === 2);
store["mcc-local-guest-id"] = "test-guest";
store["mcc-save:test-guest"] = JSON.stringify(richOldSave());
store["mcc-supabase-session"] = JSON.stringify({ accessToken: "x", refreshToken: "y", expiresAt: Date.now() + 3600e3, userId: "test-account", email: null, isAnonymous: true });
const adopted = (await api.getSave({})).save;
check("guest adoption wipes old-epoch save, identity kept", wipedClean(adopted, "nova", "OldTimer"), JSON.stringify(adopted?.flags));
check("adopted wipe persisted under account key", (() => {
  const p = JSON.parse(store["mcc-save:test-account"] ?? "null");
  return p?.epoch === 2 && p.flags.epochWipeNotice === 1 && p.currency === 0;
})());
let acked = (await api.acknowledgeEpochWipe()).save;
check("acknowledgeEpochWipe clears notice (persisted)", !acked.flags.epochWipeNotice
  && !JSON.parse(store["mcc-save:test-account"]).flags.epochWipeNotice);
acked = (await api.acknowledgeEpochWipe({})).save;
check("acknowledgeEpochWipe idempotent", !acked.flags.epochWipeNotice && acked.epoch === 2);

// ---- Save / travel / rewards via local api ----
const collection = {}; for (const id of cards.GRENINJA_DECK) collection[id] = (collection[id] ?? 0) + 1;
const save0 = (await api.startGame({ starter: "greninja", collection, deck: cards.GRENINJA_DECK, character: "ace", playerName: "Tester" })).save;
check("fresh save epoch=2 + harbor defaults", save0.epoch === 2 && save0.city === "town" && save0.harborMedal === false && save0.harbor1Wins === 0);

// Districts: town <-> harbor is free both ways, no medals needed.
// The ferry beyond them is the gated one.
let ferryLocked = false;
try { await api.ferryDeparture(); } catch { ferryLocked = true; }
check("ferryDeparture locked with no medals", ferryLocked);
let travel = await api.travelToCity({ city: "harbor" });
check("district travel to harbor free without medals", travel.save?.city === "harbor" && travel.save?.medal === false && travel.save?.harborMedal === false);
await api.savePosition({ posX: 9, posY: 13, facing: "left", city: "harbor" });
travel = await api.travelToCity({ city: "town" });
check("district travel back free + harbor pos kept", travel.save?.city === "town" && travel.save?.harborPosX === 9 && travel.save?.harborPosY === 13);
travel = await api.travelToCity({ city: "harbor" });
check("walk back to harbor", travel.save?.city === "harbor");

// Win Verdant master -> medal; ferry still needs the Tidal Medal too
let r = await api.recordResult({ opponent: "master", won: true, resultId: "t-master-1" });
check("verdant master reward 40+pack", r.reward?.coinsGranted === 40 && r.save.medal === true, JSON.stringify(r.reward));
ferryLocked = false;
try { await api.ferryDeparture({}); } catch { ferryLocked = true; }
check("ferryDeparture locked with Verdant medal only", ferryLocked);

const coinsBefore = r.save.currency, packsBefore = r.save.unopenedPacks;
r = await api.recordResult({ opponent: "harbor1", won: true, resultId: "t-h1-1" });
check("Marina reward 20+pack", r.reward?.coinsGranted === 20 && r.save.currency === coinsBefore + 20 && r.save.unopenedPacks === packsBefore + 1 && r.save.harbor1Wins === 1);
const retry = await api.recordResult({ opponent: "harbor1", won: true, resultId: "t-h1-1" });
check("idempotent retry no double-pay", retry.save.currency === r.save.currency && retry.save.unopenedPacks === r.save.unopenedPacks);
const cooldown = await api.recordResult({ opponent: "harbor1", won: true, resultId: "t-h1-2" });
check("cooldown rematch pays 0, win counts", (cooldown.reward?.coinsGranted ?? 0) === 0 && cooldown.save.harbor1Wins === 2 && cooldown.save.currency === r.save.currency);
r = await api.recordResult({ opponent: "harbor2", won: true, resultId: "t-h2-1" });
check("Reef reward 25+pack", r.reward?.coinsGranted === 25 && r.save.harbor2Wins === 1);
r = await api.recordResult({ opponent: "harborMaster", won: true, resultId: "t-hm-1" });
check("Coralie reward 60+pack + Tidal Medal", r.reward?.coinsGranted === 60 && r.save.harborMedal === true && r.save.harborMasterWins === 1);
const ferryRes = await api.ferryDeparture();
check("ferryDeparture sails to Stillfist with both medals", ferryRes.ready === true && ferryRes.save.city === "stillfist");
check("returnFerry back to Tidehaven", (await api.returnFerry({})).save.city === "harbor");

// Pre-city save shape (current epoch) loads with defaults
// (import code path uses same normalize)
const preCitySave = { ...r.save };
for (const k of ["harborMemberWins", "harbor1Wins", "harbor2Wins", "harborMasterWins", "harborMedal", "city", "harborPosX", "harborPosY", "harborFacing"]) delete preCitySave[k];
const imported = await api.importSave({ save: preCitySave, force: true });
check("pre-city current-epoch save imports with defaults", imported.save?.epoch === 2 && imported.save?.city === "town" && imported.save?.harborMedal === false && imported.save?.currency === r.save.currency);

// ---- Old-epoch import never resurrects progress ----
// Even with force (old save code): lands wiped, incoming identity kept.
let imp = await api.importSave({ save: richOldSave({ epoch: 1, character: "ace", playerName: "Cloudy" }), force: true });
check("force import old epoch wipes, incoming identity kept", wipedClean(imp.save, "ace", "Cloudy"));
// Cloud path (no force) against a wiped 0-win save: transforms, no resurrect.
imp = await api.importSave({ save: richOldSave() });
check("cloud import old epoch wipes, no resurrect", wipedClean(imp.save, "nova", "OldTimer"));
await api.acknowledgeEpochWipe();
// Re-earn progress this epoch; a stale old-epoch cloud blob must not clobber it.
r = await api.recordResult({ opponent: "master", won: true, resultId: "t-epoch-master" });
check("re-earned progress after wipe", r.save.totalWins === 1 && r.save.medal === true && r.save.epoch === 2);
let staleRejected = false;
try { await api.importSave({ save: richOldSave() }); } catch { staleRejected = true; }
const afterStale = (await api.getSave({})).save;
check("old-epoch cloud blob can't clobber re-earned progress", staleRejected && afterStale.totalWins === 1 && afterStale.currency === r.save.currency);
// Current-epoch stale check unchanged.
staleRejected = false;
try { await api.importSave({ save: { ...r.save, totalWins: 0, masterWins: 0 } }); } catch { staleRejected = true; }
check("current-epoch stale import still rejected", staleRejected && (await api.getSave({})).save.totalWins === 1);

// ---- Stored old-epoch save wipes on load, persisted immediately ----
store["mcc-save:test-account"] = JSON.stringify(richOldSave({ epoch: 1 }));
const reloaded = (await api.getSave({})).save;
check("stored old-epoch save wipes on load, identity kept", wipedClean(reloaded, "nova", "OldTimer"));
check("load wipe persisted immediately", (() => {
  const p = JSON.parse(store["mcc-save:test-account"]);
  return p.epoch === 2 && p.flags.epochWipeNotice === 1 && p.totalWins === 0 && p.currency === 0;
})());

// beginStory fresh save is current epoch with no wipe notice.
const begun = (await api.beginStory({ character: "ace", playerName: "Tester" })).save;
check("beginStory epoch=2, story start, no wipe notice", begun.epoch === 2 && begun.flags.story === 1 && begun.flags.storyResetV2 === 1 && !begun.flags.epochWipeNotice);

// ---- New-card effects (engine unit checks) ----
function duel(playerDeck, aiDeck) {
  let g = engine.createGame(playerDeck, aiDeck, "AI", 2, { firstPlayer: 0 });
  const basics = g.players[0].hand.filter((c) => cards.cardDef(c.cardId).sub === "Basic");
  g = engine.confirmSetup(g, basics[0].uid, basics.slice(1, 4).map((c) => c.uid));
  return g;
}
const filler = (ids) => { const d = [...ids]; while (d.length < 60) d.push("water-energy"); return d.slice(0, 60); };
// Mortal Crunch armed/unarmed estimate
{
  const g = duel(filler(["totodile", "totodile", "totodile", "totodile"]), filler(["snorlax", "snorlax", "snorlax", "snorlax"]));
  const atk = cards.cardDef("mega-feraligatr-ex").attacks[0];
  g.players[0].active.stack.push({ uid: "x1", cardId: "mega-feraligatr-ex" });
  const unarmed = engine.estimateAttackDamage(g, 0, atk);
  g.players[1].active.damage = 10;
  const armed = engine.estimateAttackDamage(g, 0, atk);
  check("Mortal Crunch 200 -> 400 when scratched", unarmed === 200 && armed === 400, `${unarmed}/${armed}`);
}
// Resentful Refrain scales with opponent hand
{
  const g = duel(filler(["snorunt", "snorunt", "snorunt", "snorunt"]), filler(["snorlax", "snorlax", "snorlax", "snorlax"]));
  g.players[0].active.stack.push({ uid: "x2", cardId: "mega-froslass-ex" });
  const est = engine.estimateAttackDamage(g, 0, cards.cardDef("mega-froslass-ex").attacks[0]);
  check("Resentful Refrain 50x hand", est === 50 * g.players[1].hand.length, `${est} vs hand ${g.players[1].hand.length}`);
}
// Crawdaunt reduced cost
{
  const g = duel(filler(["corphish", "corphish", "corphish", "corphish"]), filler(["snorlax", "snorlax", "snorlax", "snorlax"]));
  g.turnCount = 3;
  g.players[0].active.stack.push({ uid: "x3", cardId: "crawdaunt" });
  g.players[0].active.energy.push({ uid: "e1", cardId: "darkness-energy" });
  const atk = cards.cardDef("crawdaunt").attacks[1];
  const healthy = engine.attackUsable(g, 0, atk).ok;
  g.players[0].active.damage = 10;
  const hurt = engine.attackUsable(g, 0, atk).ok;
  check("Cutting Riposte D when damaged", healthy === false && hurt === true);
}
// Wash Out usable + moves Water to Active
{
  const g = duel(filler(["seel", "seel", "seel", "seel", "snorlax"]), filler(["snorlax", "snorlax", "snorlax", "snorlax"]));
  const mk = (uid, cardId) => ({ uid, stack: [{ uid, cardId }], energy: [], tool: null, damage: 0, statuses: [], statusTurn: {}, playedTurn: 0, evolvedTurn: 0, abilityUsedTurn: 0, cooldownAttack: "", cooldownUntilTurn: 0, shield: 0, shieldUntilTurn: 0, cantRetreatUntilTurn: 0, inkLockUntilTurn: 0, reloadUsedTurn: 0 });
  const bench = mk("b1", "dewgong");
  const source = mk("b2", "seel");
  g.players[0].bench = [bench, source];
  source.energy.push({ uid: "e2", cardId: "water-energy" });
  const before = g.players[0].active.energy.length;
  const usable = engine.abilityUsable(g, 0, bench);
  const g2 = engine.useAbility(g, 0, bench.uid, { targetUid: source.uid });
  check("Wash Out moves Water bench->active", usable && g2.players[0].active.energy.length === before + 1);
}
// Great Haul Net / Wally / Surfer resolve
{
  let g = duel(filler(["totodile", "totodile", "totodile", "totodile"]), filler(["snorlax", "snorlax", "snorlax", "snorlax"]));
  g.players[0].discard.push({ uid: "d1", cardId: "totodile" }, { uid: "d2", cardId: "water-energy" }, { uid: "d3", cardId: "water-energy" });
  g.players[0].hand.push({ uid: "h1", cardId: "great-haul-net" });
  const deckBefore = g.players[0].deck.length;
  g = engine.playTrainer(g, 0, "h1", {});
  check("Great Haul Net shuffles 3 back", g.players[0].deck.length === deckBefore + 3 && g.players[0].discard.length === 1);
}
{
  let g = duel(filler(["totodile", "totodile", "totodile", "totodile"]), filler(["snorlax", "snorlax", "snorlax", "snorlax"]));
  g.players[0].active.stack.push({ uid: "x5", cardId: "mega-feraligatr-ex" });
  g.players[0].active.damage = 200;
  g.players[0].active.energy.push({ uid: "e3", cardId: "water-energy" }, { uid: "e4", cardId: "water-energy" });
  g.turnCount = 3;
  g.players[0].hand.push({ uid: "h2", cardId: "wallys-compassion" });
  const handBefore = g.players[0].hand.length;
  g = engine.playTrainer(g, 0, "h2", { targetUid: g.players[0].active.uid });
  check("Wally heals all + returns Energy", g.players[0].active.damage === 0 && g.players[0].active.energy.length === 0 && g.players[0].hand.length === handBefore + 1);
}
{
  let g = duel(filler(["totodile", "totodile", "totodile", "totodile"]), filler(["snorlax", "snorlax", "snorlax", "snorlax"]));
  g.turnCount = 3;
  g.players[0].hand = [{ uid: "h3", cardId: "surfer" }];
  if (!g.players[0].bench[0]) g.players[0].bench = [{ uid: "b9", stack: [{ uid: "b9", cardId: "totodile" }], energy: [], tool: null, damage: 0, statuses: [], statusTurn: {}, playedTurn: 0, evolvedTurn: 0, abilityUsedTurn: 0, cooldownAttack: "", cooldownUntilTurn: 0, shield: 0, shieldUntilTurn: 0, cantRetreatUntilTurn: 0, inkLockUntilTurn: 0, reloadUsedTurn: 0 }];
  const benchUid = g.players[0].bench[0].uid;
  g = engine.playTrainer(g, 0, "h3", { targetUid: benchUid });
  check("Surfer switches + draws to 5", g.players[0].active.uid === benchUid && g.players[0].hand.length === 5);
}
// Bubbly protection
{
  let g = duel(filler(["seel", "seel", "seel", "seel"]), filler(["snorlax", "snorlax", "snorlax", "snorlax"]));
  g.players[0].active.energy.push({ uid: "e5", cardId: "bubbly-water-energy" });
  g.players[0].active.statuses = ["Asleep"];
  g.players[0].hand.push({ uid: "h4", cardId: "bubbly-water-energy" });
  g.players[0].energyAttached = false;
  g = engine.attachEnergy(g, 0, "h4", g.players[0].active.uid);
  check("Bubbly cures on attach", g.players[0].active.statuses.length === 0);
}

// ---- Starter overhaul: Kanto trio ----
check("starters are blastoise/charizard/venusaur", cards.STARTERS.map((x) => x.key).join(",") === "blastoise,charizard,venusaur");
for (const st of cards.STARTERS) {
  const counts = {};
  for (const id of st.deck) counts[cards.cardDef(id).name] = (counts[cards.cardDef(id).name] ?? 0) + 1;
  const over = Object.entries(counts).filter(([n, c]) => c > 4 && !n.startsWith("Basic "));
  const headlineCount = st.deck.filter((id) => cards.cardDef(id).name === st.headline).length;
  const golds = st.deck.filter((id) => id.endsWith("-gold")).length;
  check(`starter ${st.key} 60/legal/2x headline/no gold`, st.deck.length === 60 && over.length === 0 && headlineCount === 2 && golds === 0,
    `${st.deck.length} headline=${headlineCount} gold=${golds} ${JSON.stringify(over)}`);
}
check("old starter cards still in pool", ["mega-greninja-ex", "mega-lucario-ex", "mega-charizard-x-ex"].every((id) => cards.CARD_MAP[id]));
check("economy pools include new cards", economy.PACK_POOL.Ultra.includes("mega-charizard-y-ex")
  && economy.PACK_POOL.Gold.includes("mega-charizard-y-ex-gold")
  && economy.PACK_POOL.Rare.includes("blastoise")
  && economy.PACK_POOL.Common.includes("squirtle") && economy.PACK_POOL.Common.includes("wartortle")
  && economy.CARD_RARITY["blastoise"] === "Rare");
// Explosion Y: 280 to chosen Bench (no Weakness), discard 3; Weakness vs Active
{
  let g = duel(filler(["charmander", "charmander", "charmander", "charmander"]), filler(["bulbasaur", "bulbasaur", "bulbasaur", "bulbasaur", "snorlax"]));
  g.turnCount = 3;
  g.players[0].active.stack.push({ uid: "xy", cardId: "mega-charizard-y-ex" });
  g.players[0].active.energy.push({ uid: "f1", cardId: "fire-energy" }, { uid: "f2", cardId: "fire-energy" }, { uid: "f3", cardId: "fire-energy" });
  if (!g.players[1].bench[0]) g.players[1].bench = [{ uid: "bt1", stack: [{ uid: "bt1", cardId: "snorlax" }], energy: [], tool: null, damage: 0, statuses: [], statusTurn: {}, playedTurn: 0, evolvedTurn: 0, abilityUsedTurn: 0, cooldownAttack: "", cooldownUntilTurn: 0, shield: 0, shieldUntilTurn: 0, cantRetreatUntilTurn: 0, inkLockUntilTurn: 0, reloadUsedTurn: 0 }];
  const benchTarget = g.players[1].bench[0];
  const g2 = engine.doAttack(g, 0, 0, { targetUid: benchTarget.uid });
  const bt = g2.players[1].bench.find((b) => b.uid === benchTarget.uid);
  check("Explosion Y bench 280 no weakness + discard 3", (bt ? bt.damage : 999) >= 280 && g2.players[0].active.energy.length === 0,
    `bench dmg=${bt?.damage} energy left=${g2.players[0].active.energy.length}`);
  let g3 = duel(filler(["charmander", "charmander", "charmander", "charmander"]), filler(["bulbasaur", "bulbasaur", "bulbasaur", "bulbasaur"]));
  g3.turnCount = 3;
  g3.players[0].active.stack.push({ uid: "xy2", cardId: "mega-charizard-y-ex" });
  g3.players[0].active.energy.push({ uid: "f4", cardId: "fire-energy" }, { uid: "f5", cardId: "fire-energy" }, { uid: "f6", cardId: "fire-energy" });
  const est = engine.estimateAttackDamage(g3, 0, cards.cardDef("mega-charizard-y-ex").attacks[0]);
  check("Explosion Y estimate 560 vs Grass weakness", est === 560, String(est));
}
// Gushing Pump: Squirtle Splatter 10 -> 40 on Bench with Blastoise in play; 10 without
{
  const mk = (uid, cardId) => ({ uid, stack: [{ uid, cardId }], energy: [], tool: null, damage: 0, statuses: [], statusTurn: {}, playedTurn: 0, evolvedTurn: 0, abilityUsedTurn: 0, cooldownAttack: "", cooldownUntilTurn: 0, shield: 0, shieldUntilTurn: 0, cantRetreatUntilTurn: 0, inkLockUntilTurn: 0, reloadUsedTurn: 0 });
  for (const [label, withBlastoise, expect] of [["with", true, 40], ["without", false, 10]]) {
    let g = duel(filler(["squirtle", "squirtle", "squirtle", "squirtle"]), filler(["snorlax", "snorlax", "snorlax", "snorlax", "snorlax"]));
    g.turnCount = 3;
    g.players[0].active.energy.push({ uid: "w1", cardId: "water-energy" });
    if (withBlastoise) g.players[0].bench = [mk("blast1", "blastoise")];
    if (!g.players[1].bench[0]) g.players[1].bench = [mk("bt2", "snorlax")];
    const target = g.players[1].bench[0];
    g = engine.doAttack(g, 0, 0, { targetUid: target.uid });
    const bt = g.players[1].bench.find((b) => b.uid === target.uid);
    check(`Gushing Pump Splatter bench ${label} Blastoise = ${expect}`, bt?.damage === expect, `dmg=${bt?.damage}`);
  }
}

// ---- AI vs AI with harbor decks finish ----
function aiGame(deckA, deckB, skill = 2) {
  let g = engine.createGame(deckA, deckB, "AI-B", skill);
  const basics = g.players[0].hand.filter((c) => cards.cardDef(c.cardId).sub === "Basic");
  g = engine.confirmSetup(g, basics[0].uid, basics.slice(1, 6).map((c) => c.uid));
  for (let step = 0; step < 4000 && g.phase !== "over"; step++) {
    const before = g;
    g = engine.aiStep(g, g.phase === "promote" ? (g.promoteQueue[0] ?? g.turn) : g.turn);
    if (g === before) { // stuck: end turn / promote manually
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
  ["Marina vs Reef", cards.HARBOR_MEMBER1_DECK, cards.HARBOR_MEMBER2_DECK],
  ["Reef vs Coralie", cards.HARBOR_MEMBER2_DECK, cards.HARBOR_MASTER_DECK],
  ["Coralie vs Greninja starter", cards.HARBOR_MASTER_DECK, cards.GRENINJA_DECK],
  ["Marina vs Verdant master", cards.HARBOR_MEMBER1_DECK, cards.MASTER_DECK],
  ["Blastoise starter vs Charizard Y starter", cards.STARTERS[0].deck, cards.STARTERS[1].deck],
  ["Charizard Y starter vs Venusaur starter", cards.STARTERS[1].deck, cards.STARTERS[2].deck],
  ["Venusaur starter vs Blastoise starter", cards.STARTERS[2].deck, cards.STARTERS[0].deck],
  ["Blastoise starter vs Fern (member)", cards.STARTERS[0].deck, cards.MEMBER_DECK],
  ["Charizard Y starter vs Marina", cards.STARTERS[1].deck, cards.HARBOR_MEMBER1_DECK],
  ["Venusaur starter vs Marina", cards.STARTERS[2].deck, cards.HARBOR_MEMBER1_DECK],
];
for (const [name, a, b] of matchups) {
  let finished = 0;
  for (let i = 0; i < 5; i++) if (aiGame(a, b).phase === "over") finished++;
  check(`AI-vs-AI ${name} finishes 5/5`, finished === 5, `${finished}/5`);
}

console.log(failures ? `\n${failures} FAILURE(S)` : "\nALL PASS");
process.exit(failures ? 1 : 0);
