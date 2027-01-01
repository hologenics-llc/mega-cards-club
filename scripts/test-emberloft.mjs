// Ashenmere Heights (City 3) logic harness: Open Palm Medal travel gate,
// sequential club rewards + Updraft Medal, typed Ashenmere Packs,
// no-shared-species duelist decks, quests (Cold Column / Glass
// Feathers / Post Haste), Ash Roost secret, Zygarde pack-pool fix,
// new-card effects, AI-vs-AI, epoch-2 save compat.
// Run: node scripts/test-emberloft.mjs
import { execSync } from "node:child_process";
import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const tmp = mkdtempSync(join(tmpdir(), "mcc-emberloft-"));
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
const api = require(join(tmp, "local-api.js")).localApi;

let failures = 0;
const check = (name, cond, extra = "") => { console.log(`${cond ? "PASS" : "FAIL"} ${name}${extra ? " — " + extra : ""}`); if (!cond) failures++; };

// ---- Pool / decks / species ----
check("372 printings unique", cards.CARDS.length === 372 && new Set(cards.CARDS.map((c) => c.id)).size === 372);
check("42 Ashenmere Heights printings + 5 golds",
  cards.ASHENMERE_NEW_IDS.length === 42 && cards.ASHENMERE_GOLD_IDS.length === 5 &&
  new Set(cards.ASHENMERE_NEW_IDS).size === 42);
{
  const fire = cards.ASHENMERE_NEW_IDS.filter((id) => cards.cardDef(id).type === "Ember").length;
  const colorless = cards.ASHENMERE_NEW_IDS.filter((id) => cards.cardDef(id).type === "Mundane").length;
  const duelists = cards.ASHENMERE_NEW_IDS.filter((id) => cards.cardDef(id).category === "Ally").length;
  check("Ashenmere Heights 24 Fire / 14 Mundane / 4 Duelists", fire === 24 && colorless === 14 && duelists === 4, `${fire}/${colorless}/${duelists}`);
  const rar = {};
  for (const id of cards.ASHENMERE_NEW_IDS) rar[cards.cardDef(id).rarity] = (rar[cards.cardDef(id).rarity] ?? 0) + 1;
  check("Ashenmere Heights rarities 18C/11U/8R/5UR",
    rar.Common === 18 && rar.Uncommon === 11 && rar.Rare === 8 && rar["Ultra Rare"] === 5, JSON.stringify(rar));
}
const DECKS = {
  Pippa: cards.EMBER_PIPPA_DECK, Dario: cards.EMBER_DARIO_DECK,
  Juno: cards.EMBER_JUNO_DECK, Aurelia: cards.EMBER_AURELIA_DECK,
  Roost: cards.EMBER_ROOST_DECK,
};
const speciesOf = (name) => name.replace(/^Ascended /, "").replace(/ ex$/, "").replace(/^(Ethan's|Larry's|Hop's) /, "");
const deckSpecies = (deck) => new Set(deck.filter((id) => cards.cardDef(id).category === "Creature")
  .map((id) => speciesOf(cards.cardDef(id).name)));
for (const [name, deck] of Object.entries(DECKS)) {
  const counts = {};
  for (const id of deck) counts[cards.cardDef(id).name] = (counts[cards.cardDef(id).name] ?? 0) + 1;
  const over = Object.entries(counts).filter(([n, c]) => c > 4 && !cards.CARDS.some((d) => d.name === n && d.sub === "Basic Reagent"));
  check(`${name} deck 60/legal`, deck.length === 60 && over.length === 0, `${deck.length} ${JSON.stringify(over)}`);
}
{
  const master = deckSpecies(DECKS.Aurelia);
  check("Aurelia shell species", ["Drake", "Dragon", "White Wyrm", "Phoenix Dancer Alpha", "Steam Beast of the Emberdeep", "Lava Lizard", "Magma Elemental"]
    .every((n) => master.has(n)) && master.size === 7, [...master].join(","));
  for (const name of ["Pippa", "Dario", "Juno"]) {
    const shared = [...deckSpecies(DECKS[name])].filter((n) => master.has(n));
    check(`${name} shares NO species with Master Aurelia`, shared.length === 0, shared.join(","));
  }
}

// ---- Zygarde fix ----
{
  const inPool = (pool, id) => Object.values(pool).some((ids) => ids.includes(id));
  check("Zygarde not in Stillfist pack pool (client+economy)",
    !inPool(cards.STILLFIST_PACK_POOL, "aelder-0132") && !inPool(cards.STILLFIST_PACK_POOL, "aelder-0200") &&
    !inPool(economy.STILLFIST_PACK_POOL, "aelder-0132") && !inPool(economy.STILLFIST_PACK_POOL, "aelder-0200"));
  check("Zygarde still in regular pool Ultra+Gold (save compat)",
    cards.PACK_POOL.Ultra.includes("aelder-0132") && cards.PACK_POOL.Gold.includes("aelder-0200") &&
    economy.PACK_POOL.Ultra.includes("aelder-0132") && economy.PACK_POOL.Gold.includes("aelder-0200"));
  const sfDecks = [cards.STILLFIST_WREN_DECK, cards.STILLFIST_PELL_DECK, cards.STILLFIST_BRAM_DECK,
    cards.STILLFIST_AYA_DECK, cards.STILLFIST_SERENE_DECK, cards.STILLFIST_KAITO_DECK];
  check("no Stillfist deck uses Zygarde", sfDecks.every((d) => !d.some((id) => id.startsWith("ascended-zygarde"))));
}

// ---- Typed pack contents + odds boundaries ----
{
  const newIds = new Set(cards.ASHENMERE_NEW_IDS);
  const goldIds = new Set(cards.ASHENMERE_GOLD_IDS);
  let ok = true, detail = "";
  for (let i = 0; i < 3000 && ok; i++) {
    for (const roll of [cards.rollAshenmerePack, economy.rollAshenmerePackServer]) {
      const pack = roll();
      if (pack.length !== 10) { ok = false; detail = "length"; break; }
      for (let slot = 0; slot < 8; slot++) {
        const d = cards.cardDef(pack[slot]);
        if (!newIds.has(pack[slot])) { ok = false; detail = `slot ${slot} ${pack[slot]}`; }
        if (d.category === "Creature" && !["Ember", "Mundane"].includes(d.type)) { ok = false; detail = `type ${pack[slot]}`; }
      }
      if (pack[8] !== "aelder-0366") { ok = false; detail = `reagent ${pack[8]}`; }
      const chase = pack[9];
      if (!newIds.has(chase) && !goldIds.has(chase)) { ok = false; detail = `chase ${chase}`; }
      if (cards.cardDef(chase).rarity === "Gilded Chase" && !goldIds.has(chase)) { ok = false; detail = `gold ${chase}`; }
    }
  }
  check("Ashenmere Heights packs: Fire/Mundane new printings only", ok, detail);
  const chaseRng = (chaseRoll) => { const seq = [...Array(9).fill(0), chaseRoll, 0]; return () => seq.shift() ?? 0; };
  for (const [name, roll] of [["rollAshenmerePack", cards.rollAshenmerePack], ["rollAshenmerePackServer", economy.rollAshenmerePackServer]]) {
    const gold = roll(chaseRng(economy.GOLD_CHASE_RATE / 2))[9];
    check(`${name} gold below rate is Ashenmere Heights gold`, goldIds.has(gold), gold);
    check(`${name} Ultra at exactly gold rate (0.001%)`, cards.cardDef(roll(chaseRng(economy.GOLD_CHASE_RATE))[9]).rarity === "Ultra Rare");
    check(`${name} Rare above Ultra band`, cards.cardDef(roll(chaseRng(economy.GOLD_CHASE_RATE + 0.30 + 0.000001))[9]).rarity === "Rare");
  }
  check("gold chase rate is 0.001%", economy.GOLD_CHASE_RATE === 0.00001 && economy.PACK_PRICE === 60);
  check("economy Ashenmere Heights pools match client",
    JSON.stringify(economy.ASHENMERE_PACK_POOL) === JSON.stringify(cards.ASHENMERE_PACK_POOL));
}

// ---- Save flow: travel gate, rewards, medal, quests, secret ----
store["mcc-local-guest-id"] = "ember-guest";
store["mcc-supabase-session"] = JSON.stringify({ accessToken: "x", refreshToken: "y", expiresAt: Date.now() + 3600e3, userId: "ember-account", email: null, isAnonymous: true });
const starter = cards.STARTERS[0];
const collection = {}; for (const id of starter.deck) collection[id] = (collection[id] ?? 0) + 1;
collection["aelder-0132"] = 1; // owned pre-fix copy must survive
let save = (await api.startGame({ starter: starter.key, collection, deck: starter.deck, character: "ace", playerName: "Tester" })).save;
check("fresh save Ashenmere Heights defaults, epoch 2", save.epoch === 2 && save.city === "town" &&
  save.emberMedal === false && save.unopenedEmberloftPacks === 0 &&
  Object.keys(save.emberWins).length === 0 && save.emberPosX === 14 && save.emberPosY === 17 &&
  save.collection["aelder-0132"] === 1);

let locked = false;
try { await api.ashenmereDeparture({}); } catch { locked = true; }
check("lift locked without Open Palm Medal", locked);
locked = false;
try { await api.travelToCity({ city: "emberloft" }); } catch { locked = true; }
check("travelToCity emberloft gated on Open Palm Medal", locked);

await api.recordResult({ opponent: "stillfistSerene", won: true, resultId: "em-serene" });
locked = false;
try { await api.ashenmereDeparture({}); } catch { locked = true; }
check("lift locked with one Stillfist master beaten", locked);
await api.recordResult({ opponent: "stillfistKaito", won: true, resultId: "em-kaito" });
let lift = await api.ashenmereDeparture({});
check("lift rises to Ashenmere Heights with Open Palm Medal", lift.ready === true && lift.save.city === "emberloft" &&
  lift.save.emberPosX === 14 && lift.save.emberPosY === 17 && lift.save.stillfistMedal === true);
await api.savePosition({ posX: 6, posY: 13, facing: "left", city: "emberloft" });
let down = await api.returnFromAshenmere({});
check("return lift free to Warhaven dock", down.save.city === "stillfist" && down.save.stillfistPosX === 14);
lift = await api.ashenmereDeparture({});
check("lift back up (dock spawn, per-city position kept in save)",
  lift.save.city === "emberloft" && lift.save.emberPosX === 14);

// Quests accepted up front; claim gates hold.
check("accept emberMain/glassFeathers/postHaste",
  (await api.acceptQuest({ quest: "emberMain" })).accepted &&
  (await api.acceptQuest({ quest: "glassFeathers" })).accepted &&
  (await api.acceptQuest({ quest: "postHaste" })).accepted);
check("accept emberMain again idempotent", (await api.acceptQuest({ quest: "emberMain" })).accepted === false);
check("emberMain claim blocked before medal/braziers/glider", (await api.claimQuest({ quest: "emberMain" })).claimed === false);
check("glassFeathers claim blocked without birds", (await api.claimQuest({ quest: "glassFeathers" })).claimed === false);
check("postHaste claim blocked without parcels", (await api.claimQuest({ quest: "postHaste" })).claimed === false);
locked = false;
try { await api.buyEmberPellet({}); } catch { locked = true; }
check("Cinder Pellet sale locked before Glass Feathers", locked);

// Braziers + glider gates.
{
  let b = await api.lightBrazier({ brazier: 1 });
  check("light brazier 1", b.lit === 1);
  b = await api.lightBrazier({ brazier: 1 });
  check("light brazier idempotent", b.lit === 1);
  let g = await api.repairGlider({});
  check("glider repair blocked (braziers + wins missing)", g.repaired === false);
  await api.lightBrazier({ brazier: 2 });
  b = await api.lightBrazier({ brazier: 3 });
  check("all 3 braziers lit", b.lit === 3);
  g = await api.repairGlider({});
  check("glider repair still blocked without Pippa/Dario wins", g.repaired === false);
}

// Club rewards: tokens + Ashenmere Pack, medal on Aurelia.
const expectReward = async (opp, tokens) => {
  const before = (await api.getSave({})).save;
  const res = await api.recordResult({ opponent: opp, won: true, resultId: `em-${opp}-1` });
  check(`${opp} reward ${tokens} + Ashenmere Pack`,
    res.reward.coinsGranted === tokens && res.reward.packGranted === true &&
    res.save.currency === before.currency + tokens &&
    res.save.unopenedEmberloftPacks === before.unopenedEmberloftPacks + 1 &&
    res.save.unopenedPacks === before.unopenedPacks &&
    res.save.unopenedStillfistPacks === before.unopenedStillfistPacks &&
    res.save.emberWins[opp] === 1,
    JSON.stringify(res.reward));
  return res;
};
await expectReward("emberPippa", 35);
{
  const before = (await api.getSave({})).save;
  const retry = await api.recordResult({ opponent: "emberPippa", won: true, resultId: "em-emberPippa-1" });
  check("Ashenmere Heights result retry idempotent", retry.save.currency === before.currency &&
    retry.save.unopenedEmberloftPacks === before.unopenedEmberloftPacks && retry.save.emberWins.emberPippa === 1);
  const cooldown = await api.recordResult({ opponent: "emberPippa", won: true, resultId: "em-pippa-2" });
  check("Ashenmere Heights cooldown rematch pays 0, win counts", cooldown.reward.coinsGranted === 0 &&
    cooldown.save.emberWins.emberPippa === 2 && cooldown.save.currency === before.currency);
}
await expectReward("emberDario", 40);
{
  const g = await api.repairGlider({});
  check("glider repaired after braziers + Pippa/Dario", g.repaired === true && !!g.save.flags.gliderRepaired);
  const again = await api.repairGlider({});
  check("glider repair idempotent", again.repaired === true);
}
await expectReward("emberJuno", 45);
check("no Updraft Medal before Aurelia", (await api.getSave({})).save.emberMedal === false);
const aurelia = await expectReward("emberAurelia", 90);
check("Updraft Medal after Aurelia", aurelia.save.emberMedal === true);

// Cold Column claim: 60 tokens + Ashenmere Pack, once.
{
  const before = (await api.getSave({})).save;
  const claim = await api.claimQuest({ quest: "emberMain" });
  check("Cold Column reward 60 tokens + Ashenmere Pack", claim.claimed === true &&
    claim.save.currency === before.currency + 60 &&
    claim.save.unopenedEmberloftPacks === before.unopenedEmberloftPacks + 1);
  check("Cold Column claim once only", (await api.claimQuest({ quest: "emberMain" })).claimed === false);
}

// Glass Feathers: own the 3 birds (any printing), pellets + shop unlock.
{
  const cur = (await api.getSave({})).save;
  const boosted = { ...cur, collection: { ...cur.collection, "aelder-0163": 1, "aelder-0166": 1, "aelder-0156": 1 } };
  await api.importSave({ save: boosted, force: true });
  const before = (await api.getSave({})).save;
  const claim = await api.claimQuest({ quest: "glassFeathers" });
  check("Glass Feathers reward Cinder Pellet x2", claim.claimed === true &&
    claim.save.collection["aelder-0229"] === (before.collection["aelder-0229"] ?? 0) + 2);
  check("Glass Feathers claim once only", (await api.claimQuest({ quest: "glassFeathers" })).claimed === false);
  const bought = await api.buyEmberPellet({});
  check("Old Tam sells Cinder Pellet for 10 tokens after quest",
    bought.save.currency === claim.save.currency - 10 &&
    bought.save.collection["aelder-0229"] === claim.save.collection["aelder-0229"] + 1);
}

// Post Haste: soft timer reset, then clean run, claim, daily errand.
{
  let d = await api.deliverParcel({ recipient: "Wicket" });
  check("parcel 1 delivered", d.delivered === 1 && d.reset === false);
  d = await api.deliverParcel({ recipient: "Wicket" });
  check("parcel delivery idempotent per recipient", d.delivered === 1);
  const cur = (await api.getSave({})).save;
  await api.importSave({ save: { ...cur, flags: { ...cur.flags, questPostHasteDeadline: Date.now() - 1000 } }, force: true });
  d = await api.deliverParcel({ recipient: "Bell" });
  check("late delivery resets run with fresh window (soft timer)", d.reset === true && d.delivered === 0 &&
    d.save.flags.questPostHasteDeadline > Date.now());
  await api.deliverParcel({ recipient: "Wicket" });
  await api.deliverParcel({ recipient: "Bell" });
  d = await api.deliverParcel({ recipient: "Fenn" });
  check("all 3 parcels delivered", d.delivered === 3);
  const before = (await api.getSave({})).save;
  const claim = await api.claimQuest({ quest: "postHaste" });
  check("Post Haste reward Forge-Tender's Stoke", claim.claimed === true &&
    claim.save.collection["aelder-0230"] === (before.collection["aelder-0230"] ?? 0) + 1);
  check("Post Haste claim once only", (await api.claimQuest({ quest: "postHaste" })).claimed === false);
  const daily = await api.dailyParcel({});
  check("daily parcel +10 tokens", daily.claimed === true && daily.save.currency === claim.save.currency + 10);
  const daily2 = await api.dailyParcel({});
  check("daily parcel 24h cooldown", daily2.claimed === false && daily2.save.currency === daily.save.currency);
}

// Fenn gift once.
{
  const before = (await api.getSave({})).save;
  const gift = await api.claimFennGift({});
  check("Fenn gift Harpy Feather Talisman", gift.claimed === true &&
    gift.save.collection["aelder-0237"] === (before.collection["aelder-0237"] ?? 0) + 1);
  check("Fenn gift once only", (await api.claimFennGift({})).claimed === false);
}

// Ash Roost secret: Ash Phoenix once, no tokens/pack/cooldown.
{
  const before = (await api.getSave({})).save;
  const win = await api.recordResult({ opponent: "emberRoost", won: true, resultId: "em-roost-1" });
  check("Ash Roost first win grants Ash Phoenix, no tokens/pack",
    win.save.collection["aelder-0133"] === (before.collection["aelder-0133"] ?? 0) + 1 &&
    win.reward.coinsGranted === 0 && win.reward.packGranted === false &&
    win.save.currency === before.currency &&
    win.save.unopenedEmberloftPacks === before.unopenedEmberloftPacks &&
    win.save.emberWins.emberRoost === 1);
  const retry = await api.recordResult({ opponent: "emberRoost", won: true, resultId: "em-roost-1" });
  check("Ash Roost retry idempotent", retry.save.collection["aelder-0133"] === win.save.collection["aelder-0133"]);
  const rematch = await api.recordResult({ opponent: "emberRoost", won: true, resultId: "em-roost-2" });
  check("Ash Roost rematch grants nothing, win counts",
    rematch.save.collection["aelder-0133"] === win.save.collection["aelder-0133"] && rematch.save.emberWins.emberRoost === 2);
}

// Typed pack buy/open through the api.
{
  const before = (await api.getSave({})).save;
  const bought = await api.buyPack({ packType: "emberloft" });
  check("buy Ashenmere Pack 60 tokens", bought.save.currency === before.currency - 60 &&
    bought.save.unopenedEmberloftPacks === before.unopenedEmberloftPacks + 1 &&
    bought.save.unopenedPacks === before.unopenedPacks);
  const opened = await api.openPack({ packType: "emberloft" });
  const all = new Set([...cards.ASHENMERE_NEW_IDS, ...cards.ASHENMERE_GOLD_IDS]);
  check("open Ashenmere Pack contents typed", opened.cards.length === 10 &&
    opened.cards.slice(0, 8).every((id) => cards.ASHENMERE_NEW_IDS.includes(id)) &&
    opened.cards[8] === "aelder-0366" && all.has(opened.cards[9]) &&
    opened.save.unopenedEmberloftPacks === bought.save.unopenedEmberloftPacks - 1,
    opened.cards.join(","));
}

// Epoch-2 pre-Ashenmere Heights save keeps progress (incl. Zygarde), defaults new fields.
{
  const cur = (await api.getSave({})).save;
  const pre = { ...cur };
  for (const k of ["emberWins", "emberMedal", "medals", "activeTitle", "emberPosX", "emberPosY", "emberFacing", "unopenedEmberloftPacks"]) delete pre[k];
  const imported = await api.importSave({ save: pre, force: true });
  check("pre-Ashenmere Heights epoch-2 save defaults, progress + Zygarde kept", imported.save.epoch === 2 &&
    imported.save.currency === cur.currency && imported.save.totalWins === cur.totalWins &&
    imported.save.emberMedal === false && imported.save.unopenedEmberloftPacks === 0 &&
    Object.keys(imported.save.emberWins).length === 0 &&
    imported.save.collection["aelder-0132"] === 1);
}

// ---- Engine effects ----
const filler = (ids, reagent = "aelder-0366") => { const d = [...ids]; while (d.length < 60) d.push(reagent); return d.slice(0, 60); };
function duel(playerDeck, aiDeck) {
  let g = engine.createGame(playerDeck, aiDeck, "AI", 2, { firstPlayer: 0 });
  const basics = g.players[0].hand.filter((c) => cards.cardDef(c.cardId).sub === "Basic");
  g = engine.confirmSetup(g, basics[0].uid, basics.slice(1, 4).map((c) => c.uid));
  g.turnCount = 3; g.turn = 0; g.phase = "main";
  return g;
}
let uidN = 5000;
const mk = (cardId, over = {}) => ({
  uid: `t${uidN++}`, stack: [{ uid: `t${uidN}`, cardId }], reagent: [], gear: null,
  damage: 0, statuses: [], statusTurn: {}, playedTurn: 0, evolvedTurn: 0,
  abilityUsedTurn: 0, cooldownAttack: "", cooldownUntilTurn: 0, shield: 0,
  shieldUntilTurn: 0, cantRetreatUntilTurn: 0, inkLockUntilTurn: 0,
  reloadUsedTurn: 0, punchBonusUntilTurn: 0, attackDebuff: 0, attackDebuffUntilTurn: 0, ...over,
});
const reagent = (cardId) => ({ uid: `e${uidN++}`, cardId });
const setActive = (g, pi, cardId, over) => { g.players[pi].active = mk(cardId, over); return g.players[pi].active; };
const sleeperDeck = filler(["aelder-0061", "aelder-0061", "aelder-0061", "aelder-0061"], "aelder-0370");

// Knight of Cinders Infernal Slash hand-Reagent gate.
{
  const g = duel(filler(["aelder-0135", "aelder-0135", "aelder-0135", "aelder-0135"]), sleeperDeck);
  setActive(g, 0, "aelder-0136", { reagent: [reagent("aelder-0366")] });
  g.players[0].hand = [reagent("aelder-0366"), reagent("aelder-0366"), reagent("aelder-0366")];
  check("Infernal Slash estimate 0 under gate",
    engine.estimateAttackDamage(g, 0, cards.cardDef("aelder-0136").attacks[0]) === 0);
  const gFail = engine.doAttack(g, 0, 0, {});
  check("Infernal Slash fails under gate, hand kept",
    gFail.players[1].active.damage === 0 && gFail.players[0].hand.length === 3);
  const g2 = duel(filler(["aelder-0135", "aelder-0135", "aelder-0135", "aelder-0135"]), sleeperDeck);
  setActive(g2, 0, "aelder-0136", { reagent: [reagent("aelder-0366")] });
  setActive(g2, 1, "aelder-0148");
  g2.players[0].hand = Array.from({ length: 5 }, () => reagent("aelder-0366"));
  const g3 = engine.doAttack(g2, 0, 0, {});
  check("Infernal Slash discards exactly 4 Fire for 220",
    g3.players[1].active.damage === 220 && g3.players[0].hand.length === 1);
}
// Elder Foxfire Nine-Tailed Transfer counter-moving.
{
  const g = duel(filler(["aelder-0137", "aelder-0137", "aelder-0137", "aelder-0137"]), sleeperDeck);
  setActive(g, 0, "aelder-0138", { reagent: [reagent("aelder-0366")] });
  const hurt = mk("aelder-0135", { damage: 90 });
  g.players[0].bench = [hurt, mk("aelder-0137", { damage: 30 })];
  const est = engine.estimateAttackDamage(g, 0, cards.cardDef("aelder-0138").attacks[0]);
  const g2 = engine.doAttack(g, 0, 0, { targetUid: hurt.uid });
  check("Nine-Tailed Transfer moves chosen Bench damage to opp Active",
    est === 90 && g2.players[1].active.damage === 90 &&
    g2.players[0].bench.find((b) => b.uid === hurt.uid).damage === 0 &&
    g2.players[0].bench[1].damage === 30, `${est}`);
}
// Cinder Oracle Energized Storm scale + Flaring Magic.
{
  const g = duel(filler(["aelder-0139", "aelder-0139", "aelder-0139", "aelder-0139"]), sleeperDeck);
  setActive(g, 0, "aelder-0141", { reagent: [reagent("aelder-0366"), reagent("aelder-0366")] });
  g.players[0].bench = [mk("aelder-0137", { reagent: [reagent("aelder-0366")] })];
  setActive(g, 1, "aelder-0148", { reagent: [reagent("aelder-0370"), reagent("aelder-0370")] });
  const est = engine.estimateAttackDamage(g, 0, cards.cardDef("aelder-0141").attacks[0]);
  const g2 = engine.doAttack(g, 0, 0, {});
  check("Energized Storm 30 x Reagent in play (both sides)", est === 150 && g2.players[1].active.damage === 150, `${est}`);
  const g3 = duel(filler(["aelder-0139", "aelder-0139", "aelder-0139", "aelder-0139"]), sleeperDeck);
  const del = setActive(g3, 0, "aelder-0141");
  g3.players[0].hand = [reagent("aelder-0366"), { uid: "x1", cardId: "aelder-0217" }];
  check("Flaring Magic usable with Fire in hand, hand <= 7", engine.abilityUsable(g3, 0, del) === true);
  const g4 = engine.useAbility(g3, 0, del.uid, { discardUids: [g3.players[0].hand[0].uid] });
  check("Flaring Magic discards Fire, draws to 7", g4.players[0].hand.length === 7 &&
    g4.players[0].discard.some((c) => c.cardId === "aelder-0366"));
  const g5 = duel(filler(["aelder-0139", "aelder-0139", "aelder-0139", "aelder-0139"]), sleeperDeck);
  const del5 = setActive(g5, 0, "aelder-0141");
  g5.players[0].hand = Array.from({ length: 8 }, () => reagent("aelder-0366"));
  check("Flaring Magic unusable at 8 cards", engine.abilityUsable(g5, 0, del5) === false);
}
// Hell Cat Alpha debuff + minus-per-counter.
{
  const g = duel(filler(["aelder-0142", "aelder-0142", "aelder-0142", "aelder-0142"]), filler(["aelder-0120", "aelder-0120", "aelder-0120", "aelder-0120"], "aelder-0370"));
  setActive(g, 0, "aelder-0143", { reagent: [reagent("aelder-0366"), reagent("aelder-0366")] });
  setActive(g, 1, "aelder-0120", { reagent: [reagent("aelder-0370"), reagent("aelder-0370")] });
  const before = engine.estimateAttackDamage(g, 1, cards.cardDef("aelder-0120").attacks[0]);
  const g2 = engine.doAttack(g, 0, 0, {});
  const after = engine.estimateAttackDamage(g2, 1, cards.cardDef("aelder-0120").attacks[0]);
  check("Ferocious Bellow 80 + next-turn -50 debuff",
    g2.players[1].active.damage === 80 && before === 60 && after === 10, `${before}->${after}`);
  const g3 = duel(filler(["aelder-0142", "aelder-0142", "aelder-0142", "aelder-0142"]), sleeperDeck);
  setActive(g3, 0, "aelder-0143", { damage: 100, reagent: [reagent("aelder-0366"), reagent("aelder-0366"), reagent("aelder-0366")] });
  setActive(g3, 1, "aelder-0148");
  const est = engine.estimateAttackDamage(g3, 0, cards.cardDef("aelder-0143").attacks[1]);
  const g4 = engine.doAttack(g3, 0, 1, {});
  check("Fiery Big Bang 290 -10/counter on self", est === 190 && g4.players[1].active.damage === 190, `${est}`);
}
// Lava Beast bonus vs Burned.
{
  const g = duel(filler(["aelder-0144", "aelder-0144", "aelder-0144", "aelder-0144"]), sleeperDeck);
  setActive(g, 0, "aelder-0145", { reagent: [reagent("aelder-0366")] });
  setActive(g, 1, "aelder-0148");
  const clean = engine.estimateAttackDamage(g, 0, cards.cardDef("aelder-0145").attacks[0]);
  g.players[1].active.statuses = ["Burned"];
  const burned = engine.estimateAttackDamage(g, 0, cards.cardDef("aelder-0145").attacks[0]);
  const g2 = engine.doAttack(g, 0, 0, {});
  check("Roasting Heat 80, +160 vs Burned (+20 burn tick)", clean === 80 && burned === 240 && g2.players[1].active.damage === 260);
}
// Starling Hawk Facade bonus while Burned/Poisoned.
{
  const g = duel(filler(["aelder-0161", "aelder-0161", "aelder-0161", "aelder-0161"]), sleeperDeck);
  const star = setActive(g, 0, "aelder-0163", { reagent: [reagent("aelder-0366")] });
  const clean = engine.estimateAttackDamage(g, 0, cards.cardDef("aelder-0163").attacks[0]);
  star.statuses = ["Poisoned"];
  const sick = engine.estimateAttackDamage(g, 0, cards.cardDef("aelder-0163").attacks[0]);
  check("Facade 60, +100 while Burned/Poisoned", clean === 60 && sick === 160, `${clean}/${sick}`);
}
// Phoenix Alpha Golden Flame + Shining Feathers heal-all.
{
  const g = duel(filler(["aelder-0150", "aelder-0150", "aelder-0150", "aelder-0150"]), sleeperDeck);
  const hooh = setActive(g, 0, "aelder-0152", { damage: 30, reagent: Array.from({ length: 4 }, () => reagent("aelder-0366")) });
  setActive(g, 1, "aelder-0148");
  const slug = mk("aelder-0150", { damage: 70 });
  g.players[0].bench = [slug];
  g.players[0].hand = [reagent("aelder-0366"), reagent("aelder-0366"), reagent("aelder-0366")];
  check("Golden Flame usable with Benched Ethan's + Fire in hand", engine.abilityUsable(g, 0, hooh) === true);
  const g2 = engine.useAbility(g, 0, hooh.uid, { targetUid: slug.uid });
  check("Golden Flame attaches up to 2 Fire to Benched Ethan's",
    g2.players[0].bench[0].reagent.length === 2 && g2.players[0].hand.length === 1);
  const g3 = engine.doAttack(g2, 0, 0, {});
  check("Shining Feathers 160 + heal 50 from each own Creature",
    g3.players[1].active.damage === 160 && g3.players[0].active.damage === 0 && g3.players[0].bench[0].damage === 20);
}
// Salamander Queen Nasty Plot search-2 (revealed) + Dire Nails burn/poison/switch.
{
  const g = duel(filler(["aelder-0153", "aelder-0153", "aelder-0153", "aelder-0153"]), sleeperDeck);
  setActive(g, 0, "aelder-0154", { reagent: [reagent("aelder-0366"), reagent("aelder-0366")] });
  g.players[0].deck = [{ uid: "d1", cardId: "aelder-0217" }, { uid: "d2", cardId: "aelder-0216" }, ...g.players[0].deck];
  g.players[0].hand = [];
  const g2 = engine.doAttack(g, 0, 0, { cardIds: ["aelder-0217", "aelder-0216"] });
  const handIds = g2.players[0].hand.map((c) => c.cardId);
  check("Nasty Plot searches 2 chosen cards, revealed in log",
    handIds.includes("aelder-0217") && handIds.includes("aelder-0216") &&
    g2.log.some((l) => JSON.stringify(l).includes("Healing Draught")));
  // Burn recovery is a coin flip between turns; loop until it sticks.
  let direOk = false;
  for (let i = 0; i < 20 && !direOk; i++) {
    const g3 = duel(filler(["aelder-0153", "aelder-0153", "aelder-0153", "aelder-0153"]), sleeperDeck);
    const sal = setActive(g3, 0, "aelder-0154", { reagent: [reagent("aelder-0366"), reagent("aelder-0366")] });
    const bench = mk("aelder-0153");
    g3.players[0].bench = [bench];
    const g4 = engine.doAttack(g3, 0, 1, { secondaryUid: bench.uid });
    direOk = g4.players[1].active.damage === 130 && // 100 + poison 10 + burn 20 ticks
      g4.players[1].active.statuses.includes("Burned") &&
      g4.players[1].active.statuses.includes("Poisoned") &&
      g4.players[0].active.uid === bench.uid &&
      g4.players[0].bench.some((b) => b.uid === sal.uid);
  }
  check("Dire Nails 100 + Burned + Poisoned + switch self", direOk);
}
// Hedge Sparrow Pluck discards Gears; Hearth Imp grounds gate; Cramorant Prize gate.
{
  const g = duel(filler(["aelder-0158", "aelder-0158", "aelder-0158", "aelder-0158"]), sleeperDeck);
  setActive(g, 0, "aelder-0158", { reagent: [reagent("aelder-0366")] });
  g.players[1].active.gear = { uid: "gear1", cardId: "aelder-0232" };
  const g2 = engine.doAttack(g, 0, 0, {});
  check("Pluck discards opponent Active Gear",
    g2.players[1].active.gear === null && g2.players[1].discard.some((c) => c.cardId === "aelder-0232"));
}
{
  const g = duel(filler(["aelder-0164", "aelder-0164", "aelder-0164", "aelder-0164"]), sleeperDeck);
  setActive(g, 0, "aelder-0164", { reagent: [reagent("aelder-0366")] });
  const noGrounds = engine.estimateAttackDamage(g, 0, cards.cardDef("aelder-0164").attacks[0]);
  g.grounds = { inst: { uid: "stad1", cardId: "aelder-0243" }, owner: 0, usedBy: [false, false] };
  const withGrounds = engine.estimateAttackDamage(g, 0, cards.cardDef("aelder-0164").attacks[0]);
  check("Assault Landing needs a Grounds in play", noGrounds === 0 && withGrounds === 70, `${noGrounds}/${withGrounds}`);
}
{
  const g = duel(filler(["aelder-0167", "aelder-0167", "aelder-0167", "aelder-0167"]), sleeperDeck);
  setActive(g, 0, "aelder-0167", { reagent: [reagent("aelder-0366")] });
  const six = engine.estimateAttackDamage(g, 0, cards.cardDef("aelder-0167").attacks[0]);
  g.players[1].prizes = g.players[1].prizes.slice(0, 3);
  const three = engine.estimateAttackDamage(g, 0, cards.cardDef("aelder-0167").attacks[0]);
  g.players[1].prizes = g.players[1].prizes.slice(0, 2);
  const two = engine.estimateAttackDamage(g, 0, cards.cardDef("aelder-0167").attacks[0]);
  check("Fickle Spitting only at opponent 3-4 Prizes left", six === 0 && three === 120 && two === 0, `${six}/${three}/${two}`);
}
// Hearth Robin Chirp Resistance filter.
{
  const g = duel(filler(["aelder-0157", "aelder-0157", "aelder-0157", "aelder-0157"]), sleeperDeck);
  setActive(g, 0, "aelder-0157", { reagent: [reagent("aelder-0366")] });
  g.players[0].deck = [{ uid: "d1", cardId: "aelder-0156" }, { uid: "d2", cardId: "aelder-0133" }, ...g.players[0].deck];
  g.players[0].hand = [];
  const g2 = engine.doAttack(g, 0, 0, { cardIds: ["aelder-0156", "aelder-0133"] });
  const handIds = g2.players[0].hand.map((c) => c.cardId);
  check("Chirp only fetches War-Resistance Creature",
    handIds.includes("aelder-0156") && !handIds.includes("aelder-0133"), handIds.join(","));
}
// Flame Falcon Sky Hunt shape; Hearth Imp Fan Call first-turn only.
{
  let sawDiscard = false, shape = true;
  for (let i = 0; i < 30; i++) {
    const g = duel(filler(["aelder-0157", "aelder-0157", "aelder-0157", "aelder-0157"]), sleeperDeck);
    const tal = setActive(g, 0, "aelder-0156");
    g.players[1].hand = [{ uid: "o1", cardId: "aelder-0217" }, { uid: "o2", cardId: "aelder-0216" }, { uid: "o3", cardId: "aelder-0213" }];
    const g2 = engine.useAbility(g, 0, tal.uid, {});
    if (![2, 3].includes(g2.players[1].hand.length)) shape = false;
    if (g2.players[1].hand.length === 2) {
      sawDiscard = true;
      if (!g2.log.some((l) => /Healing Draught|Recall Rune|Herdsman's Call/.test(JSON.stringify(l)))) shape = false;
    }
  }
  check("Sky Hunt coin: discard random opp hand card, named in log", shape && sawDiscard);
}
{
  const g = duel(filler(["aelder-0164", "aelder-0164", "aelder-0164", "aelder-0164"]), sleeperDeck);
  const rotom = setActive(g, 0, "aelder-0164");
  g.turnCount = 1; g.firstPlayer = 0; g.turn = 0;
  g.players[0].deck = [{ uid: "d1", cardId: "aelder-0158" }, { uid: "d2", cardId: "aelder-0168" },
    { uid: "d3", cardId: "aelder-0170" }, { uid: "d4", cardId: "aelder-0133" }, ...g.players[0].deck];
  g.players[0].hand = [];
  check("Fan Call usable on first turn", engine.abilityUsable(g, 0, rotom) === true);
  const g2 = engine.useAbility(g, 0, rotom.uid, { cardIds: ["aelder-0158", "aelder-0168", "aelder-0170"] });
  check("Fan Call fetches up to 3 Mundane <=100HP (Grandfather Wyrm 130 rejected)",
    g2.players[0].hand.map((c) => c.cardId).sort().join(",") === "aelder-0158,aelder-0168",
    g2.players[0].hand.map((c) => c.cardId).join(","));
  const g3 = duel(filler(["aelder-0164", "aelder-0164", "aelder-0164", "aelder-0164"]), sleeperDeck);
  const rotom3 = setActive(g3, 0, "aelder-0164");
  check("Fan Call unusable after first turn", engine.abilityUsable(g3, 0, rotom3) === false);
}
// Library Night Owl Seeker of Bright Things on evolve: picks respected, decline respected.
{
  const g = duel(filler(["aelder-0168", "aelder-0168", "aelder-0168", "aelder-0168"]), sleeperDeck);
  const hoot = setActive(g, 0, "aelder-0168");
  g.players[0].deck = [{ uid: "d1", cardId: "aelder-0217" }, { uid: "d2", cardId: "aelder-0216" }, ...g.players[0].deck];
  g.players[0].hand = [{ uid: "evo1", cardId: "aelder-0169" }];
  const g2 = engine.evolve(g, 0, "evo1", hoot.uid, { cardIds: ["aelder-0217", "aelder-0216"] });
  check("Seeker of Bright Things searches 2 chosen Allies on evolve",
    g2.players[0].hand.map((c) => c.cardId).sort().join(",") === "aelder-0216,aelder-0217");
  const g3 = duel(filler(["aelder-0168", "aelder-0168", "aelder-0168", "aelder-0168"]), sleeperDeck);
  const hoot3 = setActive(g3, 0, "aelder-0168");
  g3.players[0].deck = [{ uid: "d3", cardId: "aelder-0217" }, ...g3.players[0].deck];
  g3.players[0].hand = [{ uid: "evo2", cardId: "aelder-0169" }];
  const g4 = engine.evolve(g3, 0, "evo2", hoot3.uid, { cardIds: [] });
  check("Seeker of Bright Things decline (empty picks) searches nothing", g4.players[0].hand.length === 0);
}
// Duelists: Cinder Pellet, Forge-Tender's Stoke, Harpy Feather Talisman, Thermals of the Ash Roost.
{
  const g = duel(filler(["aelder-0137", "aelder-0137", "aelder-0137", "aelder-0137"]), sleeperDeck);
  const active = g.players[0].active;
  active.damage = 50; active.statuses = ["Poisoned", "Burned"];
  g.players[0].hand = [{ uid: "pel1", cardId: "aelder-0229" }];
  const g2 = engine.playAlly(g, 0, "pel1", { targetUid: active.uid });
  check("Cinder Pellet heal 40 + cure", g2.players[0].active.damage === 10 && g2.players[0].active.statuses.length === 0);
}
{
  const g = duel(filler(["aelder-0146", "aelder-0146", "aelder-0146", "aelder-0146"]), sleeperDeck);
  g.players[0].discard = [reagent("aelder-0366"), reagent("aelder-0366"), reagent("aelder-0366")];
  g.players[0].hand = [{ uid: "stoke1", cardId: "aelder-0230" }];
  const picks = g.players[0].discard.slice(0, 2).map((c) => c.uid);
  const g2 = engine.playAlly(g, 0, "stoke1", { recoverUids: picks });
  check("Forge-Tender's Stoke returns 2 Basic Reagent from discard",
    g2.players[0].hand.filter((c) => c.cardId === "aelder-0366").length === 2);
}
{
  const g = duel(filler(["aelder-0158", "aelder-0158", "aelder-0158", "aelder-0158"]), sleeperDeck);
  const sparrow = setActive(g, 0, "aelder-0158", { gear: { uid: "fc1", cardId: "aelder-0237" } });
  check("Harpy Feather Talisman +20 HP, Retreat -1",
    engine.maxHp(sparrow) === cards.cardDef("aelder-0158").hp + 20 &&
    engine.retreatCostOf(g, 0, sparrow) === Math.max(0, cards.cardDef("aelder-0158").retreat - 1));
}
{
  const g = duel(filler(["aelder-0137", "aelder-0137", "aelder-0137", "aelder-0137"]), filler(["aelder-0097", "aelder-0097", "aelder-0097", "aelder-0097"], "aelder-0369"));
  const foxKit = setActive(g, 0, "aelder-0137");
  const sprite = setActive(g, 1, "aelder-0097");
  const beforeFire = engine.retreatCostOf(g, 0, foxKit);
  const beforeArcane = engine.retreatCostOf(g, 1, sprite);
  g.grounds = { inst: { uid: "stad2", cardId: "aelder-0243" }, owner: 0, usedBy: [false, false] };
  check("Thermals of the Ash Roost Fire/Mundane retreat -1 only",
    engine.retreatCostOf(g, 0, foxKit) === Math.max(0, beforeFire - 1) &&
    engine.retreatCostOf(g, 1, sprite) === beforeArcane);
}
// First-turn rules still hold with Ashenmere Heights cards.
{
  const g = duel(filler(["aelder-0146", "aelder-0146", "aelder-0146", "aelder-0146"]), sleeperDeck);
  setActive(g, 0, "aelder-0146", { reagent: [reagent("aelder-0366")] });
  g.turnCount = 1; g.firstPlayer = 0; g.turn = 0;
  check("first player cannot attack turn one", engine.attackUsable(g, 0, cards.cardDef("aelder-0146").attacks[0]).ok === false);
  g.turnCount = 2;
  check("no evolution on either player's first turn",
    engine.canEvolveNow(g, 0, g.players[0].active, "aelder-0147") === false);
}

// ---- AI vs AI Ashenmere Heights decks ----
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
  ["Pippa vs Dario", DECKS.Pippa, DECKS.Dario],
  ["Juno vs Aurelia", DECKS.Juno, DECKS.Aurelia],
  ["Aurelia vs Juno", DECKS.Aurelia, DECKS.Juno],
  ["Pippa vs Aurelia", DECKS.Pippa, DECKS.Aurelia],
  ["Roost vs Aurelia", DECKS.Roost, DECKS.Aurelia],
  ["Aurelia vs Roost", DECKS.Aurelia, DECKS.Roost],
  ["Aurelia vs Kaito", DECKS.Aurelia, cards.STILLFIST_KAITO_DECK],
  ["Dario vs Coralie", DECKS.Dario, cards.HARBOR_MASTER_DECK],
];
for (const [name, a, b] of matchups) {
  let finished = 0;
  for (let i = 0; i < 5; i++) if (aiGame(a, b).phase === "over") finished++;
  check(`AI-vs-AI ${name} finishes 5/5`, finished === 5, `${finished}/5`);
}

console.log(failures ? `\n${failures} FAILURE(S)` : "\nALL PASS");
process.exit(failures ? 1 : 0);
