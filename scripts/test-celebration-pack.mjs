// Thirtieth Celebration pack/economy harness: slot odds (seeded Monte
// Carlo), slot guarantees, exclusion from every other grant pool,
// tier sell values, legacy save normalization, buy/open idempotency.
// Run: node scripts/test-ascended-pack.mjs
import { execSync } from "node:child_process";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const tmp = mkdtempSync(join(tmpdir(), "mcc-ascended-"));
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
check("price 100, size 10", economy.CELEBRATION_PACK_PRICE === 100 && economy.CELEBRATION_PACK_SIZE === 10);
check("sell values by tier",
  JSON.stringify(economy.CELEBRATION_SELL_VALUE) === JSON.stringify({ Celebration: 6, Illustrated: 15, Heritage: 20, "Special Illustrated": 40, Visionary: 80, Prism: 300 }));
for (const [tier, value] of Object.entries(economy.CELEBRATION_SELL_VALUE)) {
  check(`sellValueFor tier ${tier} beats rarity`, economy.sellValueFor({ id: "x", rarity: "Common", artTier: tier }) === value);
}
check("sellValueFor regular rarity untouched",
  economy.sellValueFor({ id: "x", rarity: "Rare" }) === 6 &&
  economy.sellValueFor({ id: "x", rarity: "Gilded Hyper Rare" }) === 150);
check("slot odds table sums to 1 per slot, 10 slots",
  economy.CELEBRATION_PACK_SLOTS.length === 10 &&
  economy.CELEBRATION_PACK_SLOTS.every((slot) => Math.abs(slot.reduce((a, e) => a + e.rate, 0) - 1) < 1e-9));

// ---- Odds simulation on the contract pool shape (93 printings) ----
// Synthetic ids with the real tier sizes, so odds are tested exactly
// even before/without depending on which printings landed.
const SIZES = { Celebration: 30, Illustrated: 18, Heritage: 30, "Special Illustrated": 10, Visionary: 2, Prism: 3 };
const synthCards = Object.entries(SIZES).flatMap(([tier, n]) =>
  Array.from({ length: n }, (_, i) => ({ id: `synth-${tier}-${i}`, rarity: "Rare", sub: "Basic", artTier: tier })));
const synthPool = economy.buildCelebrationPool(synthCards);
check("synthetic pool 93 across tiers",
  Object.values(synthPool).reduce((a, ids) => a + ids.length, 0) === 93 &&
  Object.entries(SIZES).every(([t, n]) => synthPool[t].length === n));
const tierOfSynth = (id) => id.split("-")[1];

const N = 200_000;
const rng = mulberry32(0xCE1EB);
const tierCounts = { Celebration: 0, Illustrated: 0, Heritage: 0, "Special Illustrated": 0, Visionary: 0, Prism: 0 };
const slotTier = Array.from({ length: 10 }, () => ({}));
const pikachuPicks = {};
let guaranteeOk = true;
for (let p = 0; p < N; p++) {
  const pack = economy.rollCelebrationPack(synthPool, rng);
  if (pack.length !== 10 || tierOfSynth(pack[0]) !== "Celebration") guaranteeOk = false;
  pack.forEach((id, slot) => {
    const t = tierOfSynth(id);
    tierCounts[t]++;
    slotTier[slot][t] = (slotTier[slot][t] ?? 0) + 1;
  });
  pikachuPicks[pack[0]] = (pikachuPicks[pack[0]] ?? 0) + 1;
}
check("every pack 10 cards, slot 1 guaranteed Forest Strider", guaranteeOk);
const expectedPerPack = { Celebration: 1, Illustrated: 5.075, Heritage: 2.85, "Special Illustrated": 0.95, Visionary: 0.12, Prism: 0.005 };
const tolerances = { Celebration: 0, Illustrated: 0.02, Heritage: 0.02, "Special Illustrated": 0.01, Visionary: 0.005, Prism: 0.0008 };
for (const tier of Object.keys(expectedPerPack)) {
  const perPack = tierCounts[tier] / N;
  check(`odds ${tier} ~${expectedPerPack[tier]}/pack`, Math.abs(perPack - expectedPerPack[tier]) <= tolerances[tier],
    `got ${perPack.toFixed(4)} (${tierCounts[tier]} in ${N})`);
}
const slotRate = (slot, tier) => (slotTier[slot][tier] ?? 0) / N;
for (let slot = 1; slot <= 5; slot++) {
  check(`slot ${slot + 1} 70% IR / 30% Classic`,
    Math.abs(slotRate(slot, "Illustrated") - 0.70) < 0.01 && Math.abs(slotRate(slot, "Heritage") - 0.30) < 0.01,
    `IR ${slotRate(slot, "Illustrated").toFixed(3)} Classic ${slotRate(slot, "Heritage").toFixed(3)}`);
}
for (let slot = 6; slot <= 8; slot++) {
  check(`slot ${slot + 1} 50% IR / 35% Classic / 15% SIR`,
    Math.abs(slotRate(slot, "Illustrated") - 0.50) < 0.01 && Math.abs(slotRate(slot, "Heritage") - 0.35) < 0.01 &&
    Math.abs(slotRate(slot, "Special Illustrated") - 0.15) < 0.01,
    `IR ${slotRate(slot, "Illustrated").toFixed(3)} Classic ${slotRate(slot, "Heritage").toFixed(3)} SIR ${slotRate(slot, "Special Illustrated").toFixed(3)}`);
}
check("slot 10 chase 50 SIR/30 Classic/12 FUR/7.5 IR/0.5 RGB",
  Math.abs(slotRate(9, "Special Illustrated") - 0.50) < 0.01 && Math.abs(slotRate(9, "Heritage") - 0.30) < 0.01 &&
  Math.abs(slotRate(9, "Visionary") - 0.12) < 0.01 && Math.abs(slotRate(9, "Illustrated") - 0.075) < 0.01 &&
  Math.abs(slotRate(9, "Prism") - 0.005) < 0.001,
  `SIR ${slotRate(9, "Special Illustrated").toFixed(3)} Classic ${slotRate(9, "Heritage").toFixed(3)} FUR ${slotRate(9, "Visionary").toFixed(3)} IR ${slotRate(9, "Illustrated").toFixed(3)} RGB ${slotRate(9, "Prism").toFixed(4)}`);
check("no Forest Strider/RGB/FUR outside their slots",
  slotTier.every((counts, slot) =>
    (slot === 0 || !counts.Celebration) && (slot === 9 || (!counts.Prism && !counts.Visionary))));
{
  const picks = Object.values(pikachuPicks);
  const mean = N / 30;
  check("uniform within Forest Strider tier (30 printings)",
    picks.length === 30 && picks.every((c) => Math.abs(c - mean) < mean * 0.06),
    `min ${Math.min(...picks)} max ${Math.max(...picks)} mean ${mean.toFixed(0)}`);
}
{
  let threw = false;
  try { economy.rollCelebrationPack({ ...synthPool, Prism: [] }, mulberry32(1)); } catch { threw = true; }
  check("incomplete ascended pool throws instead of substituting", threw);
}

// ---- Exclusion: regular/city pools, starters, fixed grants ----
const realAscended = cards.CARDS.filter((c) => economy.isCelebrationCard(c));
const realAscendedIds = new Set(realAscended.map((c) => c.id));
console.log(`INFO artTier printings in CARDS: ${realAscended.length}` +
  (realAscended.length ? ` (${Object.entries(realAscended.reduce((m, c) => ((m[c.artTier] = (m[c.artTier] ?? 0) + 1), m), {})).map(([t, n]) => `${t} ${n}`).join(", ")})` : " (cards not landed yet — synthetic-pool checks cover the logic)"));
{
  // Dynamic regular pool: synthetic ascended excluded, synthetic base included.
  const mixed = [
    ...synthCards,
    { id: "synth-base-common", rarity: "Common", sub: "Basic" },
    { id: "synth-base-ultra", rarity: "Ultra Rare", sub: "Stage 2" },
    { id: "synth-base-reagent", rarity: "Common", sub: "Basic Reagent" },
  ];
  const pool = economy.buildRegularPackPool(mixed);
  const all = Object.values(pool).flat();
  check("regular pool excludes every artTier, includes bases",
    all.every((id) => !id.startsWith("synth-") || id.startsWith("synth-base")) &&
    pool.Common.includes("synth-base-common") && pool.Ultra.includes("synth-base-ultra") &&
    pool.Reagent.includes("synth-base-reagent"));
  const r = mulberry32(42);
  let leaked = false;
  for (let i = 0; i < 5000; i++) {
    if (economy.rollRegularPackFromCards(mixed, r).some((id) => tierOfSynth(id) in SIZES && !id.startsWith("synth-base"))) leaked = true;
  }
  check("5000 regular rolls from mixed pool: no ascended leak", !leaked);
  const city = economy.withoutAscendedCards(
    { Common: ["synth-base-common", "synth-Illustrated-0"], Rare: ["synth-Prism-0"] }, mixed);
  check("city pool strip removes artTier ids",
    JSON.stringify(city) === JSON.stringify({ Common: ["synth-base-common"], Rare: [] }));
}
{
  const inPool = (pool) => Object.values(pool).flat().filter((id) => realAscendedIds.has(id));
  check("economy static pools contain no artTier ids",
    inPool(economy.PACK_POOL).length === 0 && inPool(economy.STILLFIST_PACK_POOL).length === 0 &&
    inPool(economy.EMBERLOFT_PACK_POOL).length === 0);
  check("client cards.ts pools contain no artTier ids",
    inPool(cards.PACK_POOL).length === 0 && inPool(cards.STILLFIST_PACK_POOL).length === 0 &&
    inPool(cards.EMBERLOFT_PACK_POOL).length === 0,
    inPool(cards.PACK_POOL).join(","));
  const r = mulberry32(7);
  let leaked = [];
  for (let i = 0; i < 3000; i++) {
    leaked.push(...economy.rollRegularPackFromCards(cards.CARDS, r).filter((id) => realAscendedIds.has(id)));
    leaked.push(...economy.rollCityPackFromCards(economy.STILLFIST_PACK_POOL, cards.CARDS, r).filter((id) => realAscendedIds.has(id)));
    leaked.push(...economy.rollCityPackFromCards(economy.EMBERLOFT_PACK_POOL, cards.CARDS, r).filter((id) => realAscendedIds.has(id)));
  }
  check("9000 regular/city rolls: no artTier grant", leaked.length === 0, leaked.slice(0, 3).join(","));
  check("starter decks contain no artTier ids",
    cards.STARTERS.every((st) => st.deck.every((id) => !realAscendedIds.has(id))));
  // Fixed grant ids (quests/gifts/shop singles/secrets/roost) by audit.
  const fixedGrants = ["aelder-0208", "aelder-0209", "aelder-0207", "aelder-0212", "aelder-0013", "aelder-0002",
    "aelder-0231", "aelder-0227", "aelder-0229", "aelder-0230", "aelder-0123", "aelder-0237", "aelder-0133"];
  check("fixed quest/gift/shop/secret grant ids are not artTier",
    fixedGrants.every((id) => !realAscendedIds.has(id)));
  // Source audit: win rewards grant pack types by opponent only, and
  // "ascended" is never assigned there; claimGift grants a regular pack.
  const src = readFileSync(join(root, "src/local-api.ts"), "utf8");
  const recordResult = src.slice(src.indexOf("async recordResult"), src.indexOf("async unlockPreset1"));
  check("duel rewards never grant Ascended packs (source audit)",
    !recordResult.includes("unopenedCelebrationPacks: current.unopenedCelebrationPacks +"));
  check("gift grants regular pack only (source audit)",
    src.slice(src.indexOf("async claimGift"), src.indexOf("async buyPack")).includes("unopenedPacks: current.unopenedPacks + 1"));
}

// ---- Legacy save normalization ----
{
  const legacy = localApiModule.normalizeSave({ epoch: 2, starter: "none", collection: {}, deck: [], currency: 250 });
  check("legacy save (no ascended fields) normalizes to 0/null",
    legacy.unopenedCelebrationPacks === 0 && legacy.lastPackOpen === null && legacy.currency === 250);
  const weird = localApiModule.normalizeSave({
    epoch: 2, unopenedCelebrationPacks: -3, lastPackOpen: { hash: "x", cards: [1] },
  });
  check("negative/garbage ascended fields normalize safe",
    weird.unopenedCelebrationPacks === 0 && weird.lastPackOpen === null);
  const kept = localApiModule.normalizeSave({
    epoch: 2, unopenedCelebrationPacks: 4.9, lastPackOpen: { hash: 123, cards: ["aelder-0043"] },
  });
  check("valid ascended fields survive normalization",
    kept.unopenedCelebrationPacks === 4 && kept.lastPackOpen.hash === 123 && kept.lastPackOpen.cards[0] === "aelder-0043");
}

// ---- Buy/open/sell integration + idempotency ----
{
  const starter = cards.STARTERS[0];
  const collection = {};
  for (const id of starter.deck) collection[id] = (collection[id] ?? 0) + 1;
  let save = (await api.startGame({ starter: starter.key, collection, deck: starter.deck, character: "ace", playerName: "Tester" })).save;
  check("fresh save ascended defaults", save.unopenedCelebrationPacks === 0 && save.lastPackOpen === null);

  // Seed coins via import (force), keeping everything else.
  save = (await api.importSave({ save: { ...save, currency: 250 }, force: true })).save;

  let threw = false;
  try { await api.openPack({ packType: "ascended" }); } catch { threw = true; }
  check("open with no Ascended pack throws, grants nothing", threw &&
    (await api.getSave({})).save.packsOpened === save.packsOpened);

  const bought = await api.buyPack({ packType: "ascended", requestId: "ascended-buy-1" });
  check("buy Ascended pack: -100 coins, +1 unopened, other packs untouched",
    bought.save.currency === 150 && bought.save.unopenedCelebrationPacks === 1 &&
    bought.save.unopenedPacks === save.unopenedPacks);
  const rebought = await api.buyPack({ packType: "ascended", requestId: "ascended-buy-1" });
  check("buy retry same requestId is idempotent (no double charge)",
    rebought.save.currency === 150 && rebought.save.unopenedCelebrationPacks === 1);
  const bought2 = await api.buyPack({ packType: "ascended", requestId: "ascended-buy-2" });
  check("buy with fresh requestId charges again",
    bought2.save.currency === 50 && bought2.save.unopenedCelebrationPacks === 2);
  threw = false;
  try { await api.buyPack({ packType: "ascended", requestId: "ascended-buy-3" }); } catch { threw = true; }
  const afterFail = (await api.getSave({})).save;
  check("buy without 100 coins throws, no charge/pack",
    threw && afterFail.currency === 50 && afterFail.unopenedCelebrationPacks === 2);

  if (realAscended.length > 0 && economy.celebrationPoolComplete(economy.buildCelebrationPool(cards.CARDS))) {
    const before = (await api.getSave({})).save;
    const opened = await api.openPack({ packType: "ascended", requestId: "ascended-open-1" });
    check("open Ascended pack: 10 artTier cards, slot 1 Forest Strider tier",
      opened.cards.length === 10 && opened.cards.every((id) => realAscendedIds.has(id)) &&
      economy.artTierOf(cards.cardDef(opened.cards[0])) === "Celebration",
      opened.cards.join(","));
    check("open decrements inventory + packsOpened, grants to collection",
      opened.save.unopenedCelebrationPacks === before.unopenedCelebrationPacks - 1 &&
      opened.save.packsOpened === before.packsOpened + 1 &&
      opened.cards.every((id) => (opened.save.collection[id] ?? 0) >= (before.collection[id] ?? 0) + opened.cards.filter((c) => c === id).length));
    const reopened = await api.openPack({ packType: "ascended", requestId: "ascended-open-1" });
    check("open retry same requestId replays, no double grant/decrement",
      JSON.stringify(reopened.cards) === JSON.stringify(opened.cards) &&
      reopened.save.unopenedCelebrationPacks === opened.save.unopenedCelebrationPacks &&
      reopened.save.packsOpened === opened.save.packsOpened &&
      JSON.stringify(reopened.save.collection) === JSON.stringify(opened.save.collection));

    // Sell by tier: seed 6 copies of one printing per tier, sell 2.
    for (const tier of Object.keys(SIZES)) {
      const def = realAscended.find((c) => economy.artTierOf(c) === tier);
      if (!def) { check(`sell ${tier}: printing exists`, false); continue; }
      const cur = (await api.getSave({})).save;
      await api.importSave({
        save: { ...cur, deck: cur.deck.filter((id) => id !== def.id).concat(Array(cur.deck.filter((id) => id === def.id).length).fill("aelder-0365")),
                collection: { ...cur.collection, [def.id]: 6 } },
        force: true,
      });
      const sold = await api.sellCards({ items: [{ cardId: def.id, count: 2 }] });
      check(`sell beyond 4: ${tier} pays ${economy.CELEBRATION_SELL_VALUE[tier]}/copy`,
        sold.coinsGained === 2 * economy.CELEBRATION_SELL_VALUE[tier] && sold.save.collection[def.id] === 4,
        `${def.id} gained ${sold.coinsGained}`);
    }
    // Starter/quest guard rejects a real ascended id.
    threw = false;
    try {
      await api.chooseStarter({ starter: "x", collection: { [realAscended[0].id]: 1 }, deck: starter.deck });
    } catch { threw = true; }
    check("starter grant guard rejects artTier id", threw);
  } else {
    // Cards not landed: opening must fail cleanly and keep the pack.
    threw = false;
    try { await api.openPack({ packType: "ascended", requestId: "ascended-open-1" }); } catch { threw = true; }
    const after = (await api.getSave({})).save;
    check("open before ascended cards land: throws, pack kept, nothing granted",
      threw && after.unopenedCelebrationPacks === 2 && after.packsOpened === 0);
    console.log("INFO real-card open/sell/guard integration skipped until artTier cards land");
  }

  // Regular pack still 60 and never ascended, through the API.
  const cur = (await api.getSave({})).save;
  await api.importSave({ save: { ...cur, currency: 60, unopenedPacks: 1 }, force: true });
  const reg = await api.openPack({ packType: "regular", requestId: "reg-open-1" });
  check("regular pack opens 10, no artTier",
    reg.cards.length === 10 && reg.cards.every((id) => !realAscendedIds.has(id)));
}

console.log(failures === 0 ? "\nALL PASS" : `\n${failures} FAILURE(S)`);
process.exit(failures === 0 ? 0 : 1);
