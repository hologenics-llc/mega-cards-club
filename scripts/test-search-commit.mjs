// Losses counter + committed deck searches + forfeit penalty
// (Rusty 2026-12-28). Rules under test:
//  - Per-opponent losses mirror wins; resultId idempotent.
//  - Once a deck search is committed (cost paid / confirm), taking
//    no card = fail to find: card/Ability/attack still spent,
//    Supporter consumed, deck shuffles, log says took no card.
//    SEARCH_FAIL never auto-substitutes a card (AI undefined does).
//  - Optional searches decline BEFORE looking ("__skip").
//  - Forfeit: loss always; club opponents lock 1 hour, roaming/Milo
//    never lock; idempotent; legacy saves normalize.
// Run: node scripts/test-search-commit.mjs
import { execSync } from "node:child_process";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const tmp = mkdtempSync(join(tmpdir(), "mcc-search-"));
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
const localApiModule = require(join(tmp, "local-api.js"));
const api = localApiModule.localApi;
const FAIL = engine.SEARCH_FAIL;

let failures = 0;
const check = (name, cond, extra = "") => { console.log(`${cond ? "PASS" : "FAIL"} ${name}${extra ? " — " + extra : ""}`); if (!cond) failures++; };
const logHas = (g, s) => g.log.some((l) => l.includes(s));

// ---------- Losses + forfeit lockout (local api) ----------
{
  const starter = cards.STARTERS[0].deck;
  const collection = {}; for (const id of starter) collection[id] = (collection[id] ?? 0) + 1;
  let save = (await api.startGame({ starter: "blastoise", collection, deck: starter, character: "ace", playerName: "Tester" })).save;
  check("fresh save losses/lockouts empty",
    Object.keys(save.opponentLosses).length === 0 && save.totalLosses === 0 &&
    Object.keys(save.forfeitLockouts).length === 0 && save.miloWins === 0);

  let r = await api.recordResult({ opponent: "member", won: false, resultId: "loss-1" });
  check("loss vs Fern counted", r.save.opponentLosses.member === 1 && r.save.totalLosses === 1 &&
    !r.reward.packGranted && r.reward.lockoutUntil === 0);
  r = await api.recordResult({ opponent: "member", won: false, resultId: "loss-1" });
  check("same resultId loss idempotent", r.save.opponentLosses.member === 1 && r.save.totalLosses === 1);
  r = await api.recordResult({ opponent: "member", won: false, resultId: "loss-2" });
  check("second loss counts", r.save.opponentLosses.member === 2 && r.save.totalLosses === 2);
  check("plain loss sets no lockout", !r.save.forfeitLockouts.member);

  // Club forfeit: loss + ~1h lockout, idempotent retry keeps same expiry.
  const before = Date.now();
  r = await api.recordResult({ opponent: "master", won: false, forfeited: true, resultId: "ff-1" });
  const until = r.save.forfeitLockouts.master ?? 0;
  check("club forfeit = loss + 1h lockout",
    r.save.opponentLosses.master === 1 &&
    until >= before + 59 * 60 * 1000 && until <= Date.now() + 61 * 60 * 1000 &&
    r.reward.lockoutUntil === until, `until-now=${until - before}ms`);
  const retry = await api.recordResult({ opponent: "master", won: false, forfeited: true, resultId: "ff-1" });
  check("forfeit retry idempotent (no double loss, same lockout)",
    retry.save.opponentLosses.master === 1 && retry.save.forfeitLockouts.master === until &&
    retry.reward.lockoutUntil === until);
  // Other club families lock too.
  for (const opp of ["harborMaster", "stillfistSerene", "emberAurelia", "harbor1", "stillfistWren", "emberPippa"]) {
    r = await api.recordResult({ opponent: opp, won: false, forfeited: true, resultId: `ff-${opp}` });
    check(`club forfeit locks ${opp}`, (r.save.forfeitLockouts[opp] ?? 0) > Date.now() &&
      r.save.opponentLosses[opp] === 1);
  }
  // Roaming / Milo / Roost: loss only, never lock.
  for (const opp of ["islandSasha", "milo", "emberRoost"]) {
    r = await api.recordResult({ opponent: opp, won: false, forfeited: true, resultId: `ff-${opp}` });
    check(`non-club forfeit loss-only ${opp}`,
      r.save.opponentLosses[opp] === 1 && !r.save.forfeitLockouts[opp] &&
      r.reward.lockoutUntil === 0);
  }
  r = await api.recordResult({ opponent: "milo", won: true, resultId: "milo-win-1" });
  check("Milo win counter", r.save.miloWins === 1);
  check("totalLosses sums all", r.save.totalLosses === 2 + 1 + 6 + 3, `total=${r.save.totalLosses}`);

  // Legacy save: no losses/lockouts fields -> defaults; junk sanitized.
  const legacy = localApiModule.normalizeSave({ epoch: 2, starter: "blastoise", flags: { story: 6 } });
  check("legacy save losses/lockouts default",
    !!legacy && Object.keys(legacy.opponentLosses).length === 0 && legacy.totalLosses === 0 &&
    Object.keys(legacy.forfeitLockouts).length === 0 && legacy.miloWins === 0);
  const junk = localApiModule.normalizeSave({
    epoch: 2, opponentLosses: { member: -3, master: 2.9, milo: "x" },
    totalLosses: -1, forfeitLockouts: { member: 123, master: -5 },
  });
  check("normalize sanitizes losses/lockouts",
    !!junk && !junk.opponentLosses.member && junk.opponentLosses.master === 2 &&
    junk.totalLosses === 0 && junk.forfeitLockouts.member === 123 && !junk.forfeitLockouts.master);

  // Stale cloud import cannot revert losses/lockout.
  let threw = false;
  try {
    await api.importSave({ save: { ...legacy, epoch: 2, playerName: "Tester", starter: "blastoise" } });
  } catch { threw = true; }
  check("stale import (fewer losses) refused", threw);
  const after = (await api.getSave({})).save;
  check("lockout survives refused import", (after.forfeitLockouts.master ?? 0) === until);
}

// ---------- Committed searches (engine) ----------
const filler = (ids, energy = "water-energy") => { const d = [...ids]; while (d.length < 60) d.push(energy); return d.slice(0, 60); };
const mk = (uid, cardId) => ({ uid, stack: [{ uid, cardId }], energy: [], tool: null, damage: 0, statuses: [], statusTurn: {}, playedTurn: 0, evolvedTurn: 0, abilityUsedTurn: 0, cooldownAttack: "", cooldownUntilTurn: 0, shield: 0, shieldUntilTurn: 0, cantRetreatUntilTurn: 0, inkLockUntilTurn: 0, reloadUsedTurn: 0, punchBonusUntilTurn: 0 });
let uidN = 0;
const inst = (cardId) => ({ uid: `t${++uidN}`, cardId });
function board({ active = "snorlax", bench = [], hand = [], deck = [], oppActive = "snorlax" } = {}) {
  let g = engine.createGame(filler(["squirtle", "squirtle", "squirtle", "squirtle"]), filler(["snorlax", "snorlax", "snorlax", "snorlax"]), "AI", 2, { firstPlayer: 0 });
  const basics = g.players[0].hand.filter((c) => cards.cardDef(c.cardId).sub === "Basic");
  g = engine.confirmSetup(g, basics[0].uid, []);
  g.turnCount = 5; g.turn = 0; g.phase = "main";
  g.players[0].active = mk("me-active", active);
  g.players[0].bench = bench.map((id, i) => mk(`me-bench-${i}`, id));
  g.players[1].active = mk("opp-active", oppActive);
  g.players[1].bench = [];
  g.players[0].hand = hand.map(inst);
  g.players[0].deck = deck.map(inst);
  g.players[0].discard = [];
  g.players[0].supporterUsed = false;
  return g;
}
const handIds = (g) => g.players[0].hand.map((c) => c.cardId);
const discardIds = (g) => g.players[0].discard.map((c) => c.cardId);
const deckIds = (g) => g.players[0].deck.map((c) => c.cardId);
const sorted = (a) => [...a].sort().join(",");
const DECK20 = ["bulbasaur", "ivysaur", "charmander", "charmeleon", "squirtle", "wartortle",
  "pikachu", "eevee", "dunsparce", "boss-orders", "iono", "arven", "ultra-ball", "nest-ball",
  "grass-energy", "fire-energy", "water-energy", "lightning-energy", "psychic-energy", "fighting-energy"];

// Ultra Ball fail: cost + card spent, nothing taken, deck shuffled.
{
  let g = board({ hand: ["ultra-ball", "potion", "switch", "snorlax"], deck: DECK20 });
  const ultra = g.players[0].hand[0];
  const discards = [g.players[0].hand[1].uid, g.players[0].hand[2].uid];
  g = engine.playTrainer(g, 0, ultra.uid, { cardId: FAIL, discardUids: discards });
  check("Ultra Ball fail: card + 2 discards spent",
    sorted(discardIds(g)) === sorted(["ultra-ball", "potion", "switch"]) &&
    sorted(handIds(g)) === "snorlax", JSON.stringify(handIds(g)));
  check("Ultra Ball fail: deck intact + shuffled + logged",
    sorted(deckIds(g)) === sorted(DECK20) && deckIds(g).join() !== DECK20.join() &&
    logHas(g, "played Ultra Ball") && logHas(g, "took no card"));
}
// Dawn / Arven fail: Supporter consumed.
for (const sup of ["dawn", "arven", "masters-lesson"]) {
  let g = board({ hand: [sup, "snorlax"], deck: DECK20 });
  const card = g.players[0].hand[0];
  g = engine.playTrainer(g, 0, card.uid, sup === "masters-lesson" ? { cardIds: [] } : { cardId: FAIL });
  check(`${sup} fail: Supporter spent, nothing taken`,
    g.players[0].supporterUsed === true && discardIds(g).includes(sup) &&
    sorted(handIds(g)) === "snorlax" && logHas(g, "took no card"));
}
// Nest Ball / Poké Pad fail.
for (const item of ["nest-ball", "poke-pad"]) {
  let g = board({ hand: [item, "snorlax"], deck: DECK20 });
  g = engine.playTrainer(g, 0, g.players[0].hand[0].uid, { cardId: FAIL });
  check(`${item} fail: spent, Bench/hand unchanged`,
    discardIds(g).includes(item) && g.players[0].bench.length === 0 &&
    sorted(handIds(g)) === "snorlax" && logHas(g, "took no card"));
}
// Poffin / Earthen Vessel take-none.
{
  let g = board({ hand: ["buddy-poffin", "snorlax"], deck: DECK20 });
  g = engine.playTrainer(g, 0, g.players[0].hand[0].uid, { cardIds: [] });
  check("Poffin take-none: spent, no Bench",
    discardIds(g).includes("buddy-poffin") && g.players[0].bench.length === 0);
  g = board({ hand: ["earthen-vessel", "potion", "snorlax"], deck: DECK20 });
  g = engine.playTrainer(g, 0, g.players[0].hand[0].uid,
    { cardIds: [], discardUids: [g.players[0].hand[1].uid] });
  check("Earthen Vessel take-none: cost paid, nothing taken",
    sorted(discardIds(g)) === sorted(["earthen-vessel", "potion"]) &&
    sorted(handIds(g)) === "snorlax" && logHas(g, "took no card"));
  // Take fewer than max still works.
  g = board({ hand: ["earthen-vessel", "potion"], deck: DECK20 });
  g = engine.playTrainer(g, 0, g.players[0].hand[0].uid,
    { cardIds: ["grass-energy"], discardUids: [g.players[0].hand[1].uid] });
  check("Earthen Vessel take 1 of 2", sorted(handIds(g)) === "grass-energy");
}
// AI / no explicit choice still auto-searches (undefined != FAIL).
{
  let g = board({ hand: ["dawn"], deck: DECK20 });
  g = engine.playTrainer(g, 0, g.players[0].hand[0].uid, {});
  check("AI Dawn auto-picks Evolution", handIds(g).length === 1 &&
    cards.cardDef(handIds(g)[0]).sub !== "Basic" && cards.cardDef(handIds(g)[0]).category === "Pokemon",
    JSON.stringify(handIds(g)));
}
// Abilities: Quick Search / Aura Seeker / Fan Call fail = used.
{
  let g = board({ active: "pidgeot-ex", hand: ["snorlax"], deck: DECK20 });
  g = engine.useAbility(g, 0, "me-active", { cardId: FAIL });
  check("Quick Search fail: Ability used, nothing taken",
    g.players[0].active.abilityUsedTurn === 5 &&
    g.usedAbilityNames[0].includes("Quick Search") &&
    sorted(handIds(g)) === "snorlax" && logHas(g, "took no card"));
  g = board({ active: "mega-lucario-z-ex", hand: ["snorlax"], deck: DECK20 });
  g = engine.useAbility(g, 0, "me-active", { cardId: FAIL });
  check("Aura Seeker fail: Ability used, Supporter stays in deck",
    g.players[0].active.abilityUsedTurn === 5 && deckIds(g).includes("boss-orders") &&
    sorted(handIds(g)) === "snorlax");
  g = board({ active: "fan-rotom", hand: ["snorlax"], deck: DECK20 });
  g.turnCount = 1;
  g = engine.useAbility(g, 0, "me-active", { cardIds: [] });
  check("Fan Call take-none: used, nothing taken",
    g.usedAbilityNames[0].includes("Fan Call") && sorted(handIds(g)) === "snorlax" &&
    logHas(g, "Fan Call and took no card"));
  // Recon Directive: committed look takes exactly 1, other to bottom.
  g = board({ active: "drakloak", hand: [], deck: ["boss-orders", "iono", "snorlax"] });
  g = engine.useAbility(g, 0, "me-active", { cardId: "iono" });
  check("Recon Directive takes chosen, other bottomed",
    sorted(handIds(g)) === "iono" && deckIds(g)[deckIds(g).length - 1] === "boss-orders");
}
// Stadium search fail = stadium use spent.
{
  let g = board({ hand: ["snorlax"], deck: DECK20 });
  g.stadium = { inst: inst("artazon"), owner: 0, usedBy: [false, false] };
  g = engine.useStadium(g, 0, { cardId: FAIL });
  check("Artazon fail: stadium use spent, no Bench",
    g.stadium.usedBy[0] === true && g.players[0].bench.length === 0 &&
    logHas(g, "took no card"));
}
// Attacks: Call for Family take-none; Shinobi skip vs fail; Quick Gift fail.
{
  let g = board({ active: "mantine", hand: [], deck: DECK20 });
  g.players[0].active.energy.push(inst("water-energy"));
  const idx = cards.cardDef("mantine").attacks.findIndex((a) => a.name === "Call for Family");
  g = engine.doAttack(g, 0, idx, { cardIds: [] });
  check("Call for Family take-none: attack spent, no Bench",
    g.players[0].bench.length === 0 && g.turn === 1 && logHas(g, "found no Basic"));
  // AI Call for Family auto-benches.
  g = board({ active: "mantine", hand: [], deck: DECK20 });
  g.players[0].active.energy.push(inst("water-energy"));
  g = engine.doAttack(g, 0, idx, {});
  check("AI Call for Family auto-benches 2", g.players[0].bench.length === 2);

  const shinobi = cards.cardDef("greninja-ex").attacks.findIndex((a) => a.name === "Shinobi Blade");
  g = board({ active: "greninja-ex", hand: [], deck: DECK20, oppActive: "mega-venusaur-ex" });
  g.players[0].active.energy.push(inst("water-energy"));
  const deckBefore = deckIds(g).join();
  g = engine.doAttack(g, 0, shinobi, { cardId: "__skip" });
  check("Shinobi skip: damage dealt, deck untouched, no search",
    g.players[1].active.damage > 0 && deckIds(g).join() === deckBefore &&
    handIds(g).length === 0 && !logHas(g, "took no card"));
  g = board({ active: "greninja-ex", hand: [], deck: DECK20, oppActive: "mega-venusaur-ex" });
  g.players[0].active.energy.push(inst("water-energy"));
  g = engine.doAttack(g, 0, shinobi, { cardId: FAIL });
  check("Shinobi fail: damage dealt, searched, took none, shuffled",
    g.players[1].active.damage > 0 && handIds(g).length === 0 &&
    sorted(deckIds(g)) === sorted(DECK20) && logHas(g, "took no card"));

  const delibird = cards.CARDS.find((c) => (c.attacks ?? []).some((a) => a.name === "Quick Gift"));
  const qg = delibird.attacks.findIndex((a) => a.name === "Quick Gift");
  g = board({ active: delibird.id, hand: [], deck: DECK20 });
  g.players[0].active.energy.push(inst("water-energy"));
  g = engine.doAttack(g, 0, qg, { cardId: FAIL });
  check("Quick Gift fail: attack spent, nothing taken",
    handIds(g).length === 0 && g.turn === 1 && logHas(g, "took no card"));
}
// Triggered: Last-Ditch / Jewel / Ruler's Roar skip vs fail.
{
  let g = board({ active: "snorlax", hand: ["meowth-ex"], deck: DECK20 });
  g = engine.playBasic(g, 0, g.players[0].hand[0].uid, { cardId: FAIL });
  check("Last-Ditch fail: Benched, Supporter stays, logged",
    g.players[0].bench.length === 1 && deckIds(g).includes("boss-orders") &&
    logHas(g, "Last-Ditch Catch") && logHas(g, "took no card"));
  g = board({ active: "snorlax", hand: ["meowth-ex"], deck: DECK20 });
  g = engine.playBasic(g, 0, g.players[0].hand[0].uid, { cardId: "__skip" });
  check("Last-Ditch skip: no search at all",
    g.players[0].bench.length === 1 && !logHas(g, "Last-Ditch Catch"));

  g = board({ active: "snorlax", bench: ["hoothoot"], hand: ["noctowl"], deck: DECK20 });
  g.players[0].bench[0].playedTurn = 0;
  g = engine.evolve(g, 0, g.players[0].hand[0].uid, "me-bench-0", { cardIds: [] });
  check("Jewel Seeker take-none: evolved, nothing taken, logged",
    cards.cardDef(g.players[0].bench[0].stack.at(-1).cardId).name === "Noctowl" &&
    handIds(g).length === 0 && logHas(g, "Jewel Seeker and took no card"));
  g = board({ active: "snorlax", bench: ["hoothoot"], hand: ["noctowl"], deck: DECK20 });
  g = engine.evolve(g, 0, g.players[0].hand[0].uid, "me-bench-0", { cardId: "__skip" });
  check("Jewel Seeker skip: evolved, no search log",
    handIds(g).length === 0 && !logHas(g, "Jewel Seeker"));

  g = board({ active: "snorlax", hand: ["mega-rayquaza-ex"],
    deck: ["fire-energy", "snorlax", "potion", "switch", ...DECK20] });
  g = engine.playBasic(g, 0, g.players[0].hand[0].uid, { cardId: FAIL });
  check("Ruler's Roar attach-none: looked, attached nothing",
    g.players[0].bench[0].energy.length === 0 && logHas(g, "attached no Energy"));
  g = board({ active: "snorlax", hand: ["mega-rayquaza-ex"],
    deck: ["fire-energy", "snorlax", "potion", "switch", ...DECK20] });
  g = engine.playBasic(g, 0, g.players[0].hand[0].uid, { cardId: "__skip" });
  check("Ruler's Roar skip: never looked",
    g.players[0].bench[0].energy.length === 0 && !logHas(g, "Ruler's Roar"));
}

// ---------- UI commit gates (static audit) ----------
{
  const app = readFileSync(join(root, "src/App.tsx"), "utf8");
  check("UI: committed picker is mandatory (no Cancel)",
    app.includes("mandatory: cfg.committed") && app.includes("Take none — fail to find"));
  check("UI: single search mandatory + take-none",
    app.includes("askSearchOne") && app.includes("key: SEARCH_FAIL"));
  check("UI: confirm-before-look gates present",
    (app.match(/confirmSearch\(\{/g) ?? []).length >= 8 &&
    app.includes("commitSearchTrainer"));
  check("UI: forfeit confirm states penalty + lockout",
    app.includes("club forfeit lockout") && app.includes("counts as a LOSS"));
  check("UI: active-duel marker for abandon detection",
    app.includes("mcc-active-duel") && app.includes("abandoned duel"));
  check("UI: club lockout disables duel + dialogue remaining",
    app.includes("Forfeit lockout — rematch available") &&
    app.includes("isLockedOut(save, key)"));
  // Every askPicks call site is committed except discard recovery
  // (public discard pile — cancelling there leaks nothing).
  const picksCalls = [...app.matchAll(/askPicks\(\{([\s\S]*?)\n\s*\}\)/g)].map((m) => m[1]);
  const uncommitted = picksCalls.filter((c) => !c.includes("committed: true"));
  check("UI: all deck askPicks committed (only discard recovery exempt)",
    uncommitted.length === 1 && uncommitted[0].includes("in your discard pile"),
    `calls=${picksCalls.length} uncommitted=${uncommitted.length}`);
}

console.log(failures ? `\n${failures} FAILURE(S)` : "\nALL PASS");
process.exit(failures ? 1 : 0);
