// Losses counter + committed deck searches + forfeit penalty
// (Rusty 2026-12-28). Rules under test:
//  - Per-opponent losses mirror wins; resultId idempotent.
//  - Once a deck search is committed (cost paid / confirm), taking
//    no card = fail to find: card/Ability/attack still spent,
//    Patron consumed, deck shuffles, log says took no card.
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
  let save = (await api.startGame({ starter: "aelder-0064", collection, deck: starter, character: "ace", playerName: "Tester" })).save;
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
  const legacy = localApiModule.normalizeSave({ epoch: 2, starter: "aelder-0064", flags: { story: 6 } });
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
    await api.importSave({ save: { ...legacy, epoch: 2, playerName: "Tester", starter: "aelder-0064" } });
  } catch { threw = true; }
  check("stale import (fewer losses) refused", threw);
  const after = (await api.getSave({})).save;
  check("lockout survives refused import", (after.forfeitLockouts.master ?? 0) === until);
}

// ---------- Committed searches (engine) ----------
const filler = (ids, reagent = "aelder-0367") => { const d = [...ids]; while (d.length < 60) d.push(reagent); return d.slice(0, 60); };
const mk = (uid, cardId) => ({ uid, stack: [{ uid, cardId }], reagent: [], gear: null, damage: 0, statuses: [], statusTurn: {}, playedTurn: 0, evolvedTurn: 0, abilityUsedTurn: 0, cooldownAttack: "", cooldownUntilTurn: 0, shield: 0, shieldUntilTurn: 0, cantRetreatUntilTurn: 0, inkLockUntilTurn: 0, reloadUsedTurn: 0, punchBonusUntilTurn: 0 });
let uidN = 0;
const inst = (cardId) => ({ uid: `t${++uidN}`, cardId });
function board({ active = "aelder-0061", bench = [], hand = [], deck = [], oppActive = "aelder-0061" } = {}) {
  let g = engine.createGame(filler(["aelder-0062", "aelder-0062", "aelder-0062", "aelder-0062"]), filler(["aelder-0061", "aelder-0061", "aelder-0061", "aelder-0061"]), "AI", 2, { firstPlayer: 0 });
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
  g.players[0].patronUsed = false;
  return g;
}
const handIds = (g) => g.players[0].hand.map((c) => c.cardId);
const discardIds = (g) => g.players[0].discard.map((c) => c.cardId);
const deckIds = (g) => g.players[0].deck.map((c) => c.cardId);
const sorted = (a) => [...a].sort().join(",");
const DECK20 = ["aelder-0028", "aelder-0029", "aelder-0018", "aelder-0019", "aelder-0062", "aelder-0063",
  "aelder-0043", "aelder-0045", "aelder-0038", "aelder-0208", "aelder-0207", "aelder-0209", "aelder-0212", "aelder-0213",
  "aelder-0365", "aelder-0366", "aelder-0367", "aelder-0368", "aelder-0369", "aelder-0370"];

// Summoning Crystal fail: cost + card spent, nothing taken, deck shuffled.
{
  let g = board({ hand: ["aelder-0212", "aelder-0217", "aelder-0216", "aelder-0061"], deck: DECK20 });
  const ultra = g.players[0].hand[0];
  const discards = [g.players[0].hand[1].uid, g.players[0].hand[2].uid];
  g = engine.playAlly(g, 0, ultra.uid, { cardId: FAIL, discardUids: discards });
  check("Summoning Crystal fail: card + 2 discards spent",
    sorted(discardIds(g)) === sorted(["aelder-0212", "aelder-0217", "aelder-0216"]) &&
    sorted(handIds(g)) === "aelder-0061", JSON.stringify(handIds(g)));
  check("Summoning Crystal fail: deck intact + shuffled + logged",
    sorted(deckIds(g)) === sorted(DECK20) && deckIds(g).join() !== DECK20.join() &&
    logHas(g, "played Summoning Crystal") && logHas(g, "took no card"));
}
// Master Aldric / Quartermaster Blythe fail: Patron consumed.
for (const sup of ["aelder-0211", "aelder-0209", "aelder-0228"]) {
  let g = board({ hand: [sup, "aelder-0061"], deck: DECK20 });
  const card = g.players[0].hand[0];
  g = engine.playAlly(g, 0, card.uid, sup === "aelder-0228" ? { cardIds: [] } : { cardId: FAIL });
  check(`${sup} fail: Patron spent, nothing taken`,
    g.players[0].patronUsed === true && discardIds(g).includes(sup) &&
    sorted(handIds(g)) === "aelder-0061" && logHas(g, "took no card"));
}
// Herdsman's Call / Adventurers' Guild Roster fail.
for (const item of ["aelder-0213", "aelder-0222"]) {
  let g = board({ hand: [item, "aelder-0061"], deck: DECK20 });
  g = engine.playAlly(g, 0, g.players[0].hand[0].uid, { cardId: FAIL });
  check(`${item} fail: spent, Bench/hand unchanged`,
    discardIds(g).includes(item) && g.players[0].bench.length === 0 &&
    sorted(handIds(g)) === "aelder-0061" && logHas(g, "took no card"));
}
// Stablehand's Mash / Soul Vessel take-none.
{
  let g = board({ hand: ["aelder-0214", "aelder-0061"], deck: DECK20 });
  g = engine.playAlly(g, 0, g.players[0].hand[0].uid, { cardIds: [] });
  check("Stablehand's Mash take-none: spent, no Bench",
    discardIds(g).includes("aelder-0214") && g.players[0].bench.length === 0);
  g = board({ hand: ["aelder-0220", "aelder-0217", "aelder-0061"], deck: DECK20 });
  g = engine.playAlly(g, 0, g.players[0].hand[0].uid,
    { cardIds: [], discardUids: [g.players[0].hand[1].uid] });
  check("Soul Vessel take-none: cost paid, nothing taken",
    sorted(discardIds(g)) === sorted(["aelder-0220", "aelder-0217"]) &&
    sorted(handIds(g)) === "aelder-0061" && logHas(g, "took no card"));
  // Take fewer than max still works.
  g = board({ hand: ["aelder-0220", "aelder-0217"], deck: DECK20 });
  g = engine.playAlly(g, 0, g.players[0].hand[0].uid,
    { cardIds: ["aelder-0365"], discardUids: [g.players[0].hand[1].uid] });
  check("Soul Vessel take 1 of 2", sorted(handIds(g)) === "aelder-0365");
}
// AI / no explicit choice still auto-searches (undefined != FAIL).
{
  let g = board({ hand: ["aelder-0211"], deck: DECK20 });
  g = engine.playAlly(g, 0, g.players[0].hand[0].uid, {});
  check("AI Master Aldric auto-picks Evolution", handIds(g).length === 1 &&
    cards.cardDef(handIds(g)[0]).sub !== "Basic" && cards.cardDef(handIds(g)[0]).category === "Creature",
    JSON.stringify(handIds(g)));
}
// Abilities: Keen Search / Seeker of Courage / Hearth Call fail = used.
{
  let g = board({ active: "aelder-0042", hand: ["aelder-0061"], deck: DECK20 });
  g = engine.useAbility(g, 0, "me-active", { cardId: FAIL });
  check("Keen Search fail: Ability used, nothing taken",
    g.players[0].active.abilityUsedTurn === 5 &&
    g.usedAbilityNames[0].includes("Keen Search") &&
    sorted(handIds(g)) === "aelder-0061" && logHas(g, "took no card"));
  g = board({ active: "aelder-0003", hand: ["aelder-0061"], deck: DECK20 });
  g = engine.useAbility(g, 0, "me-active", { cardId: FAIL });
  check("Seeker of Courage fail: Ability used, Patron stays in deck",
    g.players[0].active.abilityUsedTurn === 5 && deckIds(g).includes("aelder-0208") &&
    sorted(handIds(g)) === "aelder-0061");
  g = board({ active: "aelder-0164", hand: ["aelder-0061"], deck: DECK20 });
  g.turnCount = 1;
  g = engine.useAbility(g, 0, "me-active", { cardIds: [] });
  check("Hearth Call take-none: used, nothing taken",
    g.usedAbilityNames[0].includes("Hearth Call") && sorted(handIds(g)) === "aelder-0061" &&
    logHas(g, "Hearth Call and took no card"));
  // Recon Directive: committed look takes exactly 1, other to bottom.
  g = board({ active: "aelder-0059", hand: [], deck: ["aelder-0208", "aelder-0207", "aelder-0061"] });
  g = engine.useAbility(g, 0, "me-active", { cardId: "aelder-0207" });
  check("Recon Directive takes chosen, other bottomed",
    sorted(handIds(g)) === "aelder-0207" && deckIds(g)[deckIds(g).length - 1] === "aelder-0208");
}
// Grounds search fail = grounds use spent.
{
  let g = board({ hand: ["aelder-0061"], deck: DECK20 });
  g.grounds = { inst: inst("aelder-0238"), owner: 0, usedBy: [false, false] };
  g = engine.useGrounds(g, 0, { cardId: FAIL });
  check("East Forest Grove fail: grounds use spent, no Bench",
    g.grounds.usedBy[0] === true && g.players[0].bench.length === 0 &&
    logHas(g, "took no card"));
}
// Attacks: Call of the Shoal take-none; Shinobi skip vs fail; Postman's Gift fail.
{
  let g = board({ active: "aelder-0055", hand: [], deck: DECK20 });
  g.players[0].active.reagent.push(inst("aelder-0367"));
  const idx = cards.cardDef("aelder-0055").attacks.findIndex((a) => a.name === "Call of the Shoal");
  g = engine.doAttack(g, 0, idx, { cardIds: [] });
  check("Call of the Shoal take-none: attack spent, no Bench",
    g.players[0].bench.length === 0 && g.turn === 1 && logHas(g, "found no Basic"));
  // AI Call of the Shoal auto-benches.
  g = board({ active: "aelder-0055", hand: [], deck: DECK20 });
  g.players[0].active.reagent.push(inst("aelder-0367"));
  g = engine.doAttack(g, 0, idx, {});
  check("AI Call of the Shoal auto-benches 2", g.players[0].bench.length === 2);

  const shinobi = cards.cardDef("aelder-0057").attacks.findIndex((a) => a.name === "Shaman's Blade");
  g = board({ active: "aelder-0057", hand: [], deck: DECK20, oppActive: "aelder-0030" });
  g.players[0].active.reagent.push(inst("aelder-0367"));
  const deckBefore = deckIds(g).join();
  g = engine.doAttack(g, 0, shinobi, { cardId: "__skip" });
  check("Shinobi skip: damage dealt, deck untouched, no search",
    g.players[1].active.damage > 0 && deckIds(g).join() === deckBefore &&
    handIds(g).length === 0 && !logHas(g, "took no card"));
  g = board({ active: "aelder-0057", hand: [], deck: DECK20, oppActive: "aelder-0030" });
  g.players[0].active.reagent.push(inst("aelder-0367"));
  g = engine.doAttack(g, 0, shinobi, { cardId: FAIL });
  check("Shinobi fail: damage dealt, searched, took none, shuffled",
    g.players[1].active.damage > 0 && handIds(g).length === 0 &&
    sorted(deckIds(g)) === sorted(DECK20) && logHas(g, "took no card"));

  const postBird = cards.CARDS.find((c) => (c.attacks ?? []).some((a) => a.name === "Postman's Gift"));
  const qg = postBird.attacks.findIndex((a) => a.name === "Postman's Gift");
  g = board({ active: postBird.id, hand: [], deck: DECK20 });
  g.players[0].active.reagent.push(inst("aelder-0367"));
  g = engine.doAttack(g, 0, qg, { cardId: FAIL });
  check("Postman's Gift fail: attack spent, nothing taken",
    handIds(g).length === 0 && g.turn === 1 && logHas(g, "took no card"));
}
// Triggered: Last-Ditch / Jewel / Ruler's Roar skip vs fail.
{
  let g = board({ active: "aelder-0061", hand: ["aelder-0056"], deck: DECK20 });
  g = engine.playBasic(g, 0, g.players[0].hand[0].uid, { cardId: FAIL });
  check("Last-Ditch fail: Benched, Patron stays, logged",
    g.players[0].bench.length === 1 && deckIds(g).includes("aelder-0208") &&
    logHas(g, "Last-Ditch Catch") && logHas(g, "took no card"));
  g = board({ active: "aelder-0061", hand: ["aelder-0056"], deck: DECK20 });
  g = engine.playBasic(g, 0, g.players[0].hand[0].uid, { cardId: "__skip" });
  check("Last-Ditch skip: no search at all",
    g.players[0].bench.length === 1 && !logHas(g, "Last-Ditch Catch"));

  g = board({ active: "aelder-0061", bench: ["aelder-0168"], hand: ["aelder-0169"], deck: DECK20 });
  g.players[0].bench[0].playedTurn = 0;
  g = engine.evolve(g, 0, g.players[0].hand[0].uid, "me-bench-0", { cardIds: [] });
  check("Seeker of Bright Things take-none: evolved, nothing taken, logged",
    cards.cardDef(g.players[0].bench[0].stack.at(-1).cardId).name === "Library Night Owl" &&
    handIds(g).length === 0 && logHas(g, "Seeker of Bright Things and took no card"));
  g = board({ active: "aelder-0061", bench: ["aelder-0168"], hand: ["aelder-0169"], deck: DECK20 });
  g = engine.evolve(g, 0, g.players[0].hand[0].uid, "me-bench-0", { cardId: "__skip" });
  check("Seeker of Bright Things skip: evolved, no search log",
    handIds(g).length === 0 && !logHas(g, "Seeker of Bright Things"));

  g = board({ active: "aelder-0061", hand: ["aelder-0036"],
    deck: ["aelder-0366", "aelder-0061", "aelder-0217", "aelder-0216", ...DECK20] });
  g = engine.playBasic(g, 0, g.players[0].hand[0].uid, { cardId: FAIL });
  check("Ruler's Roar attach-none: looked, attached nothing",
    g.players[0].bench[0].reagent.length === 0 && logHas(g, "attached no Reagent"));
  g = board({ active: "aelder-0061", hand: ["aelder-0036"],
    deck: ["aelder-0366", "aelder-0061", "aelder-0217", "aelder-0216", ...DECK20] });
  g = engine.playBasic(g, 0, g.players[0].hand[0].uid, { cardId: "__skip" });
  check("Ruler's Roar skip: never looked",
    g.players[0].bench[0].reagent.length === 0 && !logHas(g, "Ruler's Roar"));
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
    app.includes("commitSearchDuelist"));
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
