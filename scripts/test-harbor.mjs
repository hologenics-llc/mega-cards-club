// Tidehaven logic harness: travel unlock, club rewards/cooldown/
// idempotency, new-card effects, AI-vs-AI with harbor decks, and
// pre-city save compatibility. Run: node scripts/test-harbor.mjs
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
const api = require(join(tmp, "local-api.js")).localApi;

let failures = 0;
const check = (name, cond, extra = "") => { console.log(`${cond ? "PASS" : "FAIL"} ${name}${extra ? " — " + extra : ""}`); if (!cond) failures++; };

// Pool sanity
check("157 printings", cards.CARDS.length === 157, String(cards.CARDS.length));
check("unique ids", new Set(cards.CARDS.map((c) => c.id)).size === 157);
for (const [name, deck] of [["member1", cards.HARBOR_MEMBER1_DECK], ["member2", cards.HARBOR_MEMBER2_DECK], ["master", cards.HARBOR_MASTER_DECK]]) {
  const counts = {};
  for (const id of deck) counts[cards.cardDef(id).name] = (counts[cards.cardDef(id).name] ?? 0) + 1;
  const over = Object.entries(counts).filter(([n, c]) => c > 4 && n !== "Basic Water Energy" && n !== "Basic Darkness Energy");
  check(`${name} deck 60/legal`, deck.length === 60 && over.length === 0, `${deck.length} ${JSON.stringify(over)}`);
}
check("gold pool 23", cards.PACK_POOL.Gold.length === 23);
check("pack roll 10 with harbor possible", (() => {
  let sawHarbor = false;
  for (let i = 0; i < 400 && !sawHarbor; i++) {
    const p = cards.rollPack();
    if (p.length !== 10) return false;
    if (p.some((id) => ["totodile", "snorunt", "carvanha", "psyduck", "seel", "mega-feraligatr-ex-gold"].includes(id))) sawHarbor = true;
  }
  return sawHarbor;
})());

// ---- Save / travel / rewards via local api ----
const collection = {}; for (const id of cards.GRENINJA_DECK) collection[id] = (collection[id] ?? 0) + 1;
const save0 = (await api.startGame({ starter: "greninja", collection, deck: cards.GRENINJA_DECK, character: "ace", playerName: "Tester" })).save;
check("fresh save defaults harbor fields", save0.city === "town" && save0.harborMedal === false && save0.harbor1Wins === 0);
let travelLocked = false;
try { await api.travelToCity({ city: "harbor" }); } catch { travelLocked = true; }
check("travel locked without Verdant Medal", travelLocked && (await api.getSave({})).save.city === "town");

// Win Verdant master -> medal, then travel
let r = await api.recordResult({ opponent: "master", won: true, resultId: "t-master-1" });
check("verdant master reward 40+pack", r.reward?.coinsGranted === 40 && r.save.medal === true, JSON.stringify(r.reward));
let travel = await api.travelToCity({ city: "harbor" });
check("travel unlocked with medal", travel.save?.city === "harbor");
await api.savePosition({ posX: 9, posY: 13, facing: "left", city: "harbor" });
travel = await api.travelToCity({ city: "town" });
check("return free + harbor pos kept", travel.save?.city === "town" && travel.save?.harborPosX === 9 && travel.save?.harborPosY === 13);
travel = await api.travelToCity({ city: "harbor" });
check("sail back to harbor", travel.save?.city === "harbor");

const coinsBefore = travel.save.currency, packsBefore = travel.save.unopenedPacks;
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

// Pre-city save shape loads with defaults (import code path uses same normalize)
const oldSave = { ...r.save };
for (const k of ["harborMemberWins", "harbor1Wins", "harbor2Wins", "harborMasterWins", "harborMedal", "city", "harborPosX", "harborPosY", "harborFacing"]) delete oldSave[k];
const imported = await api.importSave({ save: oldSave, force: true });
check("pre-city save imports with defaults", imported.save?.city === "town" && imported.save?.harborMedal === false && imported.save?.currency === r.save.currency);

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
];
for (const [name, a, b] of matchups) {
  let finished = 0;
  for (let i = 0; i < 5; i++) if (aiGame(a, b).phase === "over") finished++;
  check(`AI-vs-AI ${name} finishes 5/5`, finished === 5, `${finished}/5`);
}

console.log(failures ? `\n${failures} FAILURE(S)` : "\nALL PASS");
process.exit(failures ? 1 : 0);
