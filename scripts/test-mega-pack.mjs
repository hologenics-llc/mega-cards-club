// Mega Celebrations pack/economy harness: slot odds (seeded Monte
// Carlo), slot guarantees, exclusion from every other grant pool,
// tier sell values, legacy save normalization, buy/open idempotency.
// Run: node scripts/test-mega-pack.mjs
import { execSync } from "node:child_process";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const tmp = mkdtempSync(join(tmpdir(), "mcc-mega-"));
execSync(`npx tsc src/game/cards.ts src/game/card-economy.ts src/local-api.ts src/supabase.ts --outDir ${tmp} --module commonjs --target es2022 --moduleResolution node --skipLibCheck --esModuleInterop`, { cwd: root, stdio: "pipe" });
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
const economy = require(join(tmp, "game/card-economy.js"));
const localApiModule = require(join(tmp, "local-api.js"));
const api = localApiModule.localApi;

let failures = 0;
const check = (name, cond, extra = "") => { console.log(`${cond ? "PASS" : "FAIL"} ${name}${extra ? " — " + extra : ""}`); if (!cond) failures++; };

// Seeded RNG (mulberry32) so the odds sim is reproducible.
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---- Contract constants ----
check("price 100, size 10", economy.MEGA_PACK_PRICE === 100 && economy.MEGA_PACK_SIZE === 10);
check("sell values Pikachu6/IR15/Classic20/SIR40/FUR80/RGB300",
  JSON.stringify(economy.MEGA_SELL_VALUE) === JSON.stringify({ Pikachu: 6, IR: 15, Classic: 20, SIR: 40, FUR: 80, RGB: 300 }));
for (const [tier, value] of Object.entries(economy.MEGA_SELL_VALUE)) {
  check(`sellValueFor tier ${tier} beats rarity`, economy.sellValueFor({ id: "x", rarity: "Common", megaTier: tier }) === value);
}
check("sellValueFor regular rarity untouched",
  economy.sellValueFor({ id: "x", rarity: "Rare" }) === 6 &&
  economy.sellValueFor({ id: "x", rarity: "Mega Hyper Rare" }) === 150);
check("slot odds table sums to 1 per slot, 10 slots",
  economy.MEGA_PACK_SLOTS.length === 10 &&
  economy.MEGA_PACK_SLOTS.every((slot) => Math.abs(slot.reduce((a, e) => a + e.rate, 0) - 1) < 1e-9));

// ---- Odds simulation on the contract pool shape (93 printings) ----
// Synthetic ids with the real tier sizes, so odds are tested exactly
// even before/without depending on which printings landed.
const SIZES = { Pikachu: 30, IR: 18, Classic: 30, SIR: 10, FUR: 2, RGB: 3 };
const synthCards = Object.entries(SIZES).flatMap(([tier, n]) =>
  Array.from({ length: n }, (_, i) => ({ id: `synth-${tier}-${i}`, rarity: "Rare", sub: "Basic", megaTier: tier })));
const synthPool = economy.buildMegaPool(synthCards);
check("synthetic pool 93 across tiers",
  Object.values(synthPool).reduce((a, ids) => a + ids.length, 0) === 93 &&
  Object.entries(SIZES).every(([t, n]) => synthPool[t].length === n));
const tierOfSynth = (id) => id.split("-")[1];

const N = 200_000;
const rng = mulberry32(0xCE1EB);
const tierCounts = { Pikachu: 0, IR: 0, Classic: 0, SIR: 0, FUR: 0, RGB: 0 };
const slotTier = Array.from({ length: 10 }, () => ({}));
const pikachuPicks = {};
let guaranteeOk = true;
for (let p = 0; p < N; p++) {
  const pack = economy.rollMegaCelebrationsPack(synthPool, rng);
  if (pack.length !== 10 || tierOfSynth(pack[0]) !== "Pikachu") guaranteeOk = false;
  pack.forEach((id, slot) => {
    const t = tierOfSynth(id);
    tierCounts[t]++;
    slotTier[slot][t] = (slotTier[slot][t] ?? 0) + 1;
  });
  pikachuPicks[pack[0]] = (pikachuPicks[pack[0]] ?? 0) + 1;
}
check("every pack 10 cards, slot 1 guaranteed Pikachu", guaranteeOk);
const expectedPerPack = { Pikachu: 1, IR: 5.075, Classic: 2.85, SIR: 0.95, FUR: 0.12, RGB: 0.005 };
const tolerances = { Pikachu: 0, IR: 0.02, Classic: 0.02, SIR: 0.01, FUR: 0.005, RGB: 0.0008 };
for (const tier of Object.keys(expectedPerPack)) {
  const perPack = tierCounts[tier] / N;
  check(`odds ${tier} ~${expectedPerPack[tier]}/pack`, Math.abs(perPack - expectedPerPack[tier]) <= tolerances[tier],
    `got ${perPack.toFixed(4)} (${tierCounts[tier]} in ${N})`);
}
const slotRate = (slot, tier) => (slotTier[slot][tier] ?? 0) / N;
for (let slot = 1; slot <= 5; slot++) {
  check(`slot ${slot + 1} 70% IR / 30% Classic`,
    Math.abs(slotRate(slot, "IR") - 0.70) < 0.01 && Math.abs(slotRate(slot, "Classic") - 0.30) < 0.01,
    `IR ${slotRate(slot, "IR").toFixed(3)} Classic ${slotRate(slot, "Classic").toFixed(3)}`);
}
for (let slot = 6; slot <= 8; slot++) {
  check(`slot ${slot + 1} 50% IR / 35% Classic / 15% SIR`,
    Math.abs(slotRate(slot, "IR") - 0.50) < 0.01 && Math.abs(slotRate(slot, "Classic") - 0.35) < 0.01 &&
    Math.abs(slotRate(slot, "SIR") - 0.15) < 0.01,
    `IR ${slotRate(slot, "IR").toFixed(3)} Classic ${slotRate(slot, "Classic").toFixed(3)} SIR ${slotRate(slot, "SIR").toFixed(3)}`);
}
check("slot 10 chase 50 SIR/30 Classic/12 FUR/7.5 IR/0.5 RGB",
  Math.abs(slotRate(9, "SIR") - 0.50) < 0.01 && Math.abs(slotRate(9, "Classic") - 0.30) < 0.01 &&
  Math.abs(slotRate(9, "FUR") - 0.12) < 0.01 && Math.abs(slotRate(9, "IR") - 0.075) < 0.01 &&
  Math.abs(slotRate(9, "RGB") - 0.005) < 0.001,
  `SIR ${slotRate(9, "SIR").toFixed(3)} Classic ${slotRate(9, "Classic").toFixed(3)} FUR ${slotRate(9, "FUR").toFixed(3)} IR ${slotRate(9, "IR").toFixed(3)} RGB ${slotRate(9, "RGB").toFixed(4)}`);
check("no Pikachu/RGB/FUR outside their slots",
  slotTier.every((counts, slot) =>
    (slot === 0 || !counts.Pikachu) && (slot === 9 || (!counts.RGB && !counts.FUR))));
{
  const picks = Object.values(pikachuPicks);
  const mean = N / 30;
  check("uniform within Pikachu tier (30 printings)",
    picks.length === 30 && picks.every((c) => Math.abs(c - mean) < mean * 0.06),
    `min ${Math.min(...picks)} max ${Math.max(...picks)} mean ${mean.toFixed(0)}`);
}
{
  let threw = false;
  try { economy.rollMegaCelebrationsPack({ ...synthPool, RGB: [] }, mulberry32(1)); } catch { threw = true; }
  check("incomplete mega pool throws instead of substituting", threw);
}

// ---- Exclusion: regular/city pools, starters, fixed grants ----
const realMega = cards.CARDS.filter((c) => economy.isMegaCelebrationsCard(c));
const realMegaIds = new Set(realMega.map((c) => c.id));
console.log(`INFO megaTier printings in CARDS: ${realMega.length}` +
  (realMega.length ? ` (${Object.entries(realMega.reduce((m, c) => ((m[c.megaTier] = (m[c.megaTier] ?? 0) + 1), m), {})).map(([t, n]) => `${t} ${n}`).join(", ")})` : " (cards not landed yet — synthetic-pool checks cover the logic)"));
{
  // Dynamic regular pool: synthetic mega excluded, synthetic base included.
  const mixed = [
    ...synthCards,
    { id: "synth-base-common", rarity: "Common", sub: "Basic" },
    { id: "synth-base-ultra", rarity: "Ultra Rare", sub: "Stage 2" },
    { id: "synth-base-energy", rarity: "Common", sub: "Basic Energy" },
  ];
  const pool = economy.buildRegularPackPool(mixed);
  const all = Object.values(pool).flat();
  check("regular pool excludes every megaTier, includes bases",
    all.every((id) => !id.startsWith("synth-") || id.startsWith("synth-base")) &&
    pool.Common.includes("synth-base-common") && pool.Ultra.includes("synth-base-ultra") &&
    pool.Energy.includes("synth-base-energy"));
  const r = mulberry32(42);
  let leaked = false;
  for (let i = 0; i < 5000; i++) {
    if (economy.rollRegularPackFromCards(mixed, r).some((id) => tierOfSynth(id) in SIZES && !id.startsWith("synth-base"))) leaked = true;
  }
  check("5000 regular rolls from mixed pool: no mega leak", !leaked);
  const city = economy.withoutMegaCards(
    { Common: ["synth-base-common", "synth-IR-0"], Rare: ["synth-RGB-0"] }, mixed);
  check("city pool strip removes megaTier ids",
    JSON.stringify(city) === JSON.stringify({ Common: ["synth-base-common"], Rare: [] }));
}
{
  const inPool = (pool) => Object.values(pool).flat().filter((id) => realMegaIds.has(id));
  check("economy static pools contain no megaTier ids",
    inPool(economy.PACK_POOL).length === 0 && inPool(economy.STILLFIST_PACK_POOL).length === 0 &&
    inPool(economy.EMBERLOFT_PACK_POOL).length === 0);
  check("client cards.ts pools contain no megaTier ids",
    inPool(cards.PACK_POOL).length === 0 && inPool(cards.STILLFIST_PACK_POOL).length === 0 &&
    inPool(cards.EMBERLOFT_PACK_POOL).length === 0,
    inPool(cards.PACK_POOL).join(","));
  const r = mulberry32(7);
  let leaked = [];
  for (let i = 0; i < 3000; i++) {
    leaked.push(...economy.rollRegularPackFromCards(cards.CARDS, r).filter((id) => realMegaIds.has(id)));
    leaked.push(...economy.rollCityPackFromCards(economy.STILLFIST_PACK_POOL, cards.CARDS, r).filter((id) => realMegaIds.has(id)));
    leaked.push(...economy.rollCityPackFromCards(economy.EMBERLOFT_PACK_POOL, cards.CARDS, r).filter((id) => realMegaIds.has(id)));
  }
  check("9000 regular/city rolls: no megaTier grant", leaked.length === 0, leaked.slice(0, 3).join(","));
  check("starter decks contain no megaTier ids",
    cards.STARTERS.every((st) => st.deck.every((id) => !realMegaIds.has(id))));
  // Fixed grant ids (quests/gifts/shop singles/secrets/roost) by audit.
  const fixedGrants = ["boss-orders", "arven", "iono", "ultra-ball", "gardevoir-ex", "mega-lucario-ex",
    "focus-sash", "meditation-bell", "ember-pellet", "stoke-the-flames", "meditite", "feather-charm", "moltres"];
  check("fixed quest/gift/shop/secret grant ids are not megaTier",
    fixedGrants.every((id) => !realMegaIds.has(id)));
  // Source audit: win rewards grant pack types by opponent only, and
  // "mega" is never assigned there; claimGift grants a regular pack.
  const src = readFileSync(join(root, "src/local-api.ts"), "utf8");
  const recordResult = src.slice(src.indexOf("async recordResult"), src.indexOf("async unlockGreninja"));
  check("duel rewards never grant Mega packs (source audit)",
    !recordResult.includes("unopenedMegaPacks: current.unopenedMegaPacks +"));
  check("gift grants regular pack only (source audit)",
    src.slice(src.indexOf("async claimGift"), src.indexOf("async buyPack")).includes("unopenedPacks: current.unopenedPacks + 1"));
}

// ---- Legacy save normalization ----
{
  const legacy = localApiModule.normalizeSave({ epoch: 2, starter: "none", collection: {}, deck: [], currency: 250 });
  check("legacy save (no mega fields) normalizes to 0/null",
    legacy.unopenedMegaPacks === 0 && legacy.lastPackOpen === null && legacy.currency === 250);
  const weird = localApiModule.normalizeSave({
    epoch: 2, unopenedMegaPacks: -3, lastPackOpen: { hash: "x", cards: [1] },
  });
  check("negative/garbage mega fields normalize safe",
    weird.unopenedMegaPacks === 0 && weird.lastPackOpen === null);
  const kept = localApiModule.normalizeSave({
    epoch: 2, unopenedMegaPacks: 4.9, lastPackOpen: { hash: 123, cards: ["pikachu"] },
  });
  check("valid mega fields survive normalization",
    kept.unopenedMegaPacks === 4 && kept.lastPackOpen.hash === 123 && kept.lastPackOpen.cards[0] === "pikachu");
}

// ---- Buy/open/sell integration + idempotency ----
{
  const starter = cards.STARTERS[0];
  const collection = {};
  for (const id of starter.deck) collection[id] = (collection[id] ?? 0) + 1;
  let save = (await api.startGame({ starter: starter.key, collection, deck: starter.deck, character: "ace", playerName: "Tester" })).save;
  check("fresh save mega defaults", save.unopenedMegaPacks === 0 && save.lastPackOpen === null);

  // Seed coins via import (force), keeping everything else.
  save = (await api.importSave({ save: { ...save, currency: 250 }, force: true })).save;

  let threw = false;
  try { await api.openPack({ packType: "mega" }); } catch { threw = true; }
  check("open with no Mega pack throws, grants nothing", threw &&
    (await api.getSave({})).save.packsOpened === save.packsOpened);

  const bought = await api.buyPack({ packType: "mega", requestId: "mega-buy-1" });
  check("buy Mega pack: -100 coins, +1 unopened, other packs untouched",
    bought.save.currency === 150 && bought.save.unopenedMegaPacks === 1 &&
    bought.save.unopenedPacks === save.unopenedPacks);
  const rebought = await api.buyPack({ packType: "mega", requestId: "mega-buy-1" });
  check("buy retry same requestId is idempotent (no double charge)",
    rebought.save.currency === 150 && rebought.save.unopenedMegaPacks === 1);
  const bought2 = await api.buyPack({ packType: "mega", requestId: "mega-buy-2" });
  check("buy with fresh requestId charges again",
    bought2.save.currency === 50 && bought2.save.unopenedMegaPacks === 2);
  threw = false;
  try { await api.buyPack({ packType: "mega", requestId: "mega-buy-3" }); } catch { threw = true; }
  const afterFail = (await api.getSave({})).save;
  check("buy without 100 coins throws, no charge/pack",
    threw && afterFail.currency === 50 && afterFail.unopenedMegaPacks === 2);

  if (realMega.length > 0 && economy.megaPoolComplete(economy.buildMegaPool(cards.CARDS))) {
    const before = (await api.getSave({})).save;
    const opened = await api.openPack({ packType: "mega", requestId: "mega-open-1" });
    check("open Mega pack: 10 megaTier cards, slot 1 Pikachu tier",
      opened.cards.length === 10 && opened.cards.every((id) => realMegaIds.has(id)) &&
      economy.megaTierOf(cards.cardDef(opened.cards[0])) === "Pikachu",
      opened.cards.join(","));
    check("open decrements inventory + packsOpened, grants to collection",
      opened.save.unopenedMegaPacks === before.unopenedMegaPacks - 1 &&
      opened.save.packsOpened === before.packsOpened + 1 &&
      opened.cards.every((id) => (opened.save.collection[id] ?? 0) >= (before.collection[id] ?? 0) + opened.cards.filter((c) => c === id).length));
    const reopened = await api.openPack({ packType: "mega", requestId: "mega-open-1" });
    check("open retry same requestId replays, no double grant/decrement",
      JSON.stringify(reopened.cards) === JSON.stringify(opened.cards) &&
      reopened.save.unopenedMegaPacks === opened.save.unopenedMegaPacks &&
      reopened.save.packsOpened === opened.save.packsOpened &&
      JSON.stringify(reopened.save.collection) === JSON.stringify(opened.save.collection));

    // Sell by tier: seed 6 copies of one printing per tier, sell 2.
    for (const tier of Object.keys(SIZES)) {
      const def = realMega.find((c) => economy.megaTierOf(c) === tier);
      if (!def) { check(`sell ${tier}: printing exists`, false); continue; }
      const cur = (await api.getSave({})).save;
      await api.importSave({
        save: { ...cur, deck: cur.deck.filter((id) => id !== def.id).concat(Array(cur.deck.filter((id) => id === def.id).length).fill("grass-energy")),
                collection: { ...cur.collection, [def.id]: 6 } },
        force: true,
      });
      const sold = await api.sellCards({ items: [{ cardId: def.id, count: 2 }] });
      check(`sell beyond 4: ${tier} pays ${economy.MEGA_SELL_VALUE[tier]}/copy`,
        sold.coinsGained === 2 * economy.MEGA_SELL_VALUE[tier] && sold.save.collection[def.id] === 4,
        `${def.id} gained ${sold.coinsGained}`);
    }
    // Starter/quest guard rejects a real mega id.
    threw = false;
    try {
      await api.chooseStarter({ starter: "x", collection: { [realMega[0].id]: 1 }, deck: starter.deck });
    } catch { threw = true; }
    check("starter grant guard rejects megaTier id", threw);
  } else {
    // Cards not landed: opening must fail cleanly and keep the pack.
    threw = false;
    try { await api.openPack({ packType: "mega", requestId: "mega-open-1" }); } catch { threw = true; }
    const after = (await api.getSave({})).save;
    check("open before mega cards land: throws, pack kept, nothing granted",
      threw && after.unopenedMegaPacks === 2 && after.packsOpened === 0);
    console.log("INFO real-card open/sell/guard integration skipped until megaTier cards land");
  }

  // Regular pack still 60 and never mega, through the API.
  const cur = (await api.getSave({})).save;
  await api.importSave({ save: { ...cur, currency: 60, unopenedPacks: 1 }, force: true });
  const reg = await api.openPack({ packType: "regular", requestId: "reg-open-1" });
  check("regular pack opens 10, no megaTier",
    reg.cards.length === 10 && reg.cards.every((id) => !realMegaIds.has(id)));
}

console.log(failures === 0 ? "\nALL PASS" : `\n${failures} FAILURE(S)`);
process.exit(failures === 0 ? 0 : 1);
