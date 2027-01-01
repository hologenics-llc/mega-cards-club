// Thirtieth Celebration cards + engine (2026-12-29).
// 93 artTier printings (18 IR / 10 SIR / 2 FUR / 30 Classic /
// 30 Forest Strider / 3 RGB), evolution bases in the regular pool, Legend
// two-card, Sundered/Ascendant inheritance, Lost Zone, GX/Legendary flags, dual
// types, Crystal Type, Helix of Memory / Cross Fusion copy, Fainting
// Spell, Golden Vault Lord exactly-30, Shining 1-per-deck, Forest Strider 4-per-
// printing, and the documented dead-text adaptations (Mistress of the Harbor,
// Genesect Red Signal, Trinity Nova, Cross Fusion).
// Run: node scripts/test-celebration.mjs
import { execSync } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const tmp = mkdtempSync(join(tmpdir(), "mcc-ascended-"));
execSync(`npx tsc src/game/cards.ts src/game/engine.ts src/game/card-economy.ts --outDir ${tmp} --rootDir src --module commonjs --target es2022 --moduleResolution node --skipLibCheck --esModuleInterop`, { cwd: root, stdio: "pipe" });
const require = createRequire(import.meta.url);
const cards = require(join(tmp, "game/cards.js"));
const engine = require(join(tmp, "game/engine.js"));
const { CARDS, cardDef, hasRuleBox, isAlphaCreature, validateDeckCounts, PACK_POOL, CELEBRATION_BASE_IDS } = cards;

let failures = 0;
const check = (name, cond, extra = "") => { console.log(`${cond ? "PASS" : "FAIL"} ${name}${extra ? " — " + extra : ""}`); if (!cond) failures++; };
const logHas = (g, s) => g.log.some((l) => l.includes(s));

// Deterministic coins: queue of Math.random values (coin = <0.5 heads).
const realRandom = Math.random;
let coinQueue = [];
Math.random = () => (coinQueue.length ? coinQueue.shift() : 0.25);
const heads = (n = 1) => { coinQueue = Array(n).fill(0.1); };
const tails = (n = 1) => { coinQueue = Array(n).fill(0.9); };

// ---------- Counts / contract ----------
{
  const ascended = CARDS.filter((c) => c.artTier);
  check("93 artTier printings", ascended.length === 93, `${ascended.length}`);
  const tiers = {};
  for (const c of ascended) tiers[c.artTier] = (tiers[c.artTier] ?? 0) + 1;
  check("tier counts 18/10/2/30/30/3",
    tiers.Illustrated === 18 && tiers["Special Illustrated"] === 10 && tiers.Visionary === 2 &&
    tiers.Heritage === 30 && tiers.Celebration === 30 && tiers.Prism === 3,
    JSON.stringify(tiers));
  const ids = new Set(CARDS.map((c) => c.id));
  check("no duplicate card ids", ids.size === CARDS.length);
  const expected = [
    "aelder-0268","aelder-0269","aelder-0270","aelder-0271","aelder-0272","aelder-0273","aelder-0274","aelder-0275","aelder-0276","aelder-0277","aelder-0278","aelder-0279","aelder-0280","aelder-0281","aelder-0282","aelder-0283","aelder-0284","aelder-0285",
    "aelder-0286","aelder-0287","aelder-0288","aelder-0289","aelder-0290","aelder-0291","aelder-0292","aelder-0293","aelder-0294","aelder-0295",
    "aelder-0296","aelder-0297",
    "aelder-0301","aelder-0302","aelder-0303","aelder-0304","aelder-0305","aelder-0306","aelder-0307","aelder-0308","aelder-0309","aelder-0310","aelder-0311","aelder-0312","aelder-0313","aelder-0314","aelder-0315","aelder-0316","aelder-0317","aelder-0318","aelder-0319","aelder-0320","aelder-0321","aelder-0322","aelder-0323","aelder-0324","aelder-0325","aelder-0326","aelder-0327","aelder-0328","aelder-0329","aelder-0330",
    ...Array.from({ length: 30 }, (_, i) => `aelder-${String(331 + i).padStart(4, "0")}`),
    "aelder-0298","aelder-0299","aelder-0300",
  ];
  check("all contract ids present with artTier",
    expected.length === 93 && expected.every((id) => cardDef(id).artTier),
    expected.filter((id) => !ids.has(id)).join(","));
  check("bases present, no artTier",
    CELEBRATION_BASE_IDS.length === 24 &&
    CELEBRATION_BASE_IDS.every((id) => ids.has(id) && !cardDef(id).artTier));
  const poolIds = Object.values(PACK_POOL).flat();
  check("artTier excluded from regular pack pool", !poolIds.some((id) => cardDef(id).artTier));
  check("bases enter regular pack pool",
    CELEBRATION_BASE_IDS.every((id) => poolIds.includes(id)));
  // Rule Box / prizes
  const rb = (id) => hasRuleBox(cardDef(id));
  check("Rule Box yes: ex/EX/GX/V/Legendary Ascendant/Legendary/TagTeam/Legend",
    ["aelder-0290","aelder-0319","aelder-0324","aelder-0326",
     "aelder-0328","aelder-0329","aelder-0325","aelder-0316"].every(rb));
  check("Rule Box no: Prime/Sundered/Ascendant/Shining/Crystal/SP/delta",
    ["aelder-0315","aelder-0322","aelder-0312","aelder-0306",
     "aelder-0307","aelder-0314","aelder-0311"].every((id) => !rb(id)));
  check("prizes: Legend 2, Tag Team/Legendary Ascendant 3, GX/V/Legendary/EX 2, Prime 1",
    cardDef("aelder-0316").prize === 2 && cardDef("aelder-0325").prize === 3 &&
    cardDef("aelder-0328").prize === 3 && cardDef("aelder-0323").prize === 2 &&
    cardDef("aelder-0326").prize === 2 && cardDef("aelder-0329").prize === 2 &&
    cardDef("aelder-0320").prize === 2 && cardDef("aelder-0315").prize === 1);
  check("isAlphaCreature distinguishes ex from GX/V",
    isAlphaCreature(cardDef("aelder-0290")) && isAlphaCreature(cardDef("aelder-0319")) &&
    !isAlphaCreature(cardDef("aelder-0324")) && !isAlphaCreature(cardDef("aelder-0326")));
  // Adaptations documented in card text
  check("adaptations documented in card text",
    cardDef("aelder-0303").allyText.includes("Adapted") &&
    cardDef("aelder-0320").ability.text.includes("Adapted") &&
    cardDef("aelder-0329").attacks[0].text.includes("Adapted") &&
    cardDef("aelder-0328").attacks[0].text.includes("Adapted") &&
    cardDef("aelder-0321").attacks[0].text.includes("Arcane in Aeldermark"));
}

// ---------- Deck copy limits ----------
{
  const pikaDeck = [
    ...Array(4).fill("aelder-0331"), ...Array(4).fill("aelder-0332"),
    ...Array(4).fill("aelder-0288"), ...Array(4).fill("aelder-0289"),
    "aelder-0306",
    "aelder-0316","aelder-0316","aelder-0317","aelder-0317",
  ];
  check("Forest Strider 4-per-printing + Day/Night + Shining 1 + Legend 2+2 legal",
    validateDeckCounts(pikaDeck).length === 0, validateDeckCounts(pikaDeck).join("; "));
  check("5 of one Forest Strider printing illegal",
    validateDeckCounts(Array(5).fill("aelder-0331")).length > 0);
  check("2 Radiant Grove Sprite illegal (1-per-deck)",
    validateDeckCounts(["aelder-0306","aelder-0306"]).length > 0);
  check("3 Legend tops illegal",
    validateDeckCounts(Array(3).fill("aelder-0316")).length > 0);
  check("name limit still applies (classic + regular Forest Strider)",
    validateDeckCounts([...Array(3).fill("aelder-0301"), ...Array(2).fill("aelder-0043")]).length > 0);
  check("Imp Prince Alpha SIR+FUR share name limit",
    validateDeckCounts([...Array(3).fill("aelder-0291"), ...Array(2).fill("aelder-0297")]).length > 0);
}

// ---------- Board helper ----------
let uidN = 0;
const inst = (cardId) => ({ uid: `t${++uidN}`, cardId });
const inPlay = (cardId, reagent = [], damage = 0) => ({
  uid: `ip${++uidN}`, stack: [inst(cardId)],
  reagent: reagent.map(inst), gear: null, damage, statuses: [], statusTurn: {},
  playedTurn: 0, evolvedTurn: 0, abilityUsedTurn: 0, cooldownAttack: "",
  cooldownUntilTurn: 0, shield: 0, shieldUntilTurn: 0, cantRetreatUntilTurn: 0,
  inkLockUntilTurn: 0, reloadUsedTurn: 0, punchBonusUntilTurn: 0,
});
const player = (name, active, opts = {}) => ({
  name, deck: (opts.deck ?? Array(20).fill("aelder-0367")).map(inst),
  hand: (opts.hand ?? []).map(inst), discard: (opts.discard ?? []).map(inst),
  prizes: Array(opts.prizes ?? 6).fill(0).map(() => inst("aelder-0367")),
  active, bench: opts.bench ?? [], patronUsed: false, reagentAttached: false,
  retreated: false, lostZone: [],
});
function board(me, opp, turnCount = 5) {
  return {
    players: [me, opp], turn: 0, turnCount, firstPlayer: 0, phase: "main",
    promoteQueue: [], afterPromote: "main", grounds: null, winner: null,
    winReason: "", lastPrizeTaken: null, log: [], coinFlip: "", aiSkill: 2,
    usedAbilityNames: [[], []], kosThisTurn: [false, false],
    kosLastTurn: [false, false], retreatedThisGame: [false, false],
    deedAttackUsed: [false, false], deedAbilityUsed: [false, false],
  };
}
const LUM = Array(8).fill("aelder-0362");

// ---------- Legend ----------
{
  const me = player("You", inPlay("aelder-0061"), { hand: ["aelder-0316", "aelder-0317"] });
  const g0 = board(me, player("Opp", inPlay("aelder-0061")));
  const topUid = me.hand[0].uid;
  let g = engine.playBasic(g0, 0, topUid);
  check("Legend both halves Bench together as 1 creature",
    g.players[0].bench.length === 1 && g.players[0].bench[0].stack.length === 2 &&
    g.players[0].hand.length === 0);
  const lone = player("You", inPlay("aelder-0061"), { hand: ["aelder-0316"] });
  const gLone = board(lone, player("Opp", inPlay("aelder-0061")));
  check("lone Legend half can't be played",
    engine.playBasic(gLone, 0, lone.hand[0].uid) === gLone);
  // KO: prize 2, both halves + Reagent to Lost Zone
  const legend = g.players[0].bench[0];
  legend.damage = 140; legend.reagent = [inst("aelder-0371")];
  const oppActive = inPlay("aelder-0324", ["aelder-0370"]);
  g.players[1].active = oppActive; g.turn = 1;
  const prizesBefore = g.players[1].prizes.length;
  g = engine.doAttack(g, 1, 0); // Jet Punch 30 to Bench (weakness n/a on Bench)
  check("Legend KO: 2 Prizes, both halves to Lost Zone",
    g.players[1].prizes.length === prizesBefore - 2 &&
    g.players[0].lostZone.filter((c) => ["aelder-0316","aelder-0317"].includes(c.cardId)).length === 2 &&
    g.players[0].lostZone.some((c) => c.cardId === "aelder-0371") &&
    g.players[0].bench.length === 0,
    g.log.slice(-4).join(" | "));
}

// ---------- Sundered / Ascendant inheritance ----------
{
  const presetOne = inPlay("aelder-0263", ["aelder-0367", "aelder-0367"]);
  const me = player("You", presetOne, { hand: ["aelder-0322", "aelder-0367"] });
  let g = board(me, player("Opp", inPlay("aelder-0061"), { bench: [inPlay("aelder-0339")] }));
  g = engine.evolve(g, 0, me.hand[0].uid, presetOne.uid);
  const brk = g.players[0].active;
  check("Lizardman Battle-Shaman evolves from plain Lizardman Shaman, inherits attack+Ability",
    engine.defOf(brk).id === "aelder-0322" &&
    engine.attacksOf(g, 0, brk).some((a) => a.name === "Mist-Cut") &&
    engine.abilitiesOf(brk).map((a) => a.name).join(",").includes("Tide Throwing-Star") &&
    engine.abilitiesOf(brk).map((a) => a.name).includes("Great Tide Throwing-Star"));
  check("Sundered inherits Weakness (Wild) via effectiveDef",
    engine.effectiveDef(brk).weakness === "Wild" && engine.maxHp(brk) === 170);
  // Both shuriken Abilities usable in one turn (3 + 6 counters)
  const oppDamage = () => [g.players[1].active, ...g.players[1].bench]
    .reduce((sum, x) => sum + (x?.damage ?? 0), 0);
  g = engine.useAbility(g, 0, brk.uid, { abilityName: "Tide Throwing-Star", targetUid: g.players[1].active.uid });
  const afterFirst = oppDamage();
  g.players[0].hand.push(inst("aelder-0367"));
  g = engine.useAbility(g, 0, brk.uid, { abilityName: "Great Tide Throwing-Star", targetUid: g.players[1].active.uid });
  check("Tide Throwing-Star (3) and Great Tide Throwing-Star (6) both fire",
    afterFirst === 30 && oppDamage() === 90,
    `${afterFirst} -> ${oppDamage()}`);

  const seaWyrm = inPlay("aelder-0261", ["aelder-0367", "aelder-0367", "aelder-0367"]);
  const me2 = player("You", inPlay("aelder-0061"), { bench: [seaWyrm], hand: ["aelder-0312"] });
  const g2 = board(me2, player("Opp", inPlay("aelder-0061")));
  check("Pearl Sea Wyrm Ascendant can't level up on the Bench",
    !engine.canEvolveNow(g2, 0, seaWyrm, "aelder-0312"));
  const me3 = player("You", seaWyrm, { hand: ["aelder-0312"], bench: [inPlay("aelder-0339")] });
  let g3 = board(me3, player("Opp", inPlay("aelder-0061"), { bench: [inPlay("aelder-0339", [], 40)] }));
  g3 = engine.evolve(g3, 0, me3.hand[0].uid, seaWyrm.uid);
  const lvx = g3.players[0].active;
  check("Pearl Sea Wyrm Ascendant retains Pearl Sea Wyrm attack + gains Tides Reshaped/Reflecting Deep",
    engine.attacksOf(g3, 0, lvx).map((a) => a.name).join(",").includes("Rending of the Deep") &&
    engine.attacksOf(g3, 0, lvx).map((a) => a.name).includes("Reflecting Deep") &&
    engine.abilitiesOf(lvx).map((a) => a.name).includes("Tides Reshaped"));
  const oppBenchUid = g3.players[1].bench[0].uid;
  g3 = engine.useAbility(g3, 0, lvx.uid, { abilityName: "Tides Reshaped", targetUid: oppBenchUid });
  check("Tides Reshaped switches both Actives",
    g3.players[1].active.uid === oppBenchUid && g3.players[0].active.uid !== lvx.uid);
}

// ---------- Lost Zone: Catastrophe + Hurl ----------
{
  const gengar = inPlay("aelder-0315", ["aelder-0369", "aelder-0369"]);
  const me = player("You", gengar);
  const opp = player("Opp", inPlay("aelder-0339", [], 40), {
    bench: [inPlay("aelder-0061")], hand: ["aelder-0326", "aelder-0367", "aelder-0338"],
  });
  let g = board(me, opp);
  g = engine.doAttack(g, 0, 1); // Cursed Drop 4 counters -> KO Forest Strider (50 HP, 40 dmg)
  check("Catastrophe: KO'd creature goes to Lost Zone, not discard",
    g.players[1].lostZone.some((c) => c.cardId === "aelder-0339") &&
    !g.players[1].discard.some((c) => c.cardId === "aelder-0339"));
  // Hurl into Grave: 2 Arcane attached -> up to 2 creature from hand
  const me2 = player("You", inPlay("aelder-0315", ["aelder-0369", "aelder-0369"]));
  const opp2 = player("Opp", inPlay("aelder-0061"), { hand: ["aelder-0326", "aelder-0367", "aelder-0338"] });
  let g2 = board(me2, opp2);
  g2 = engine.doAttack(g2, 0, 0);
  check("Hurl into Grave puts hand creature in Lost Zone",
    g2.players[1].lostZone.length === 2 &&
    g2.players[1].hand.every((c) => c.cardId === "aelder-0367"));
}

// ---------- GX / Legendary once-per-game, separate flags ----------
{
  const sol = inPlay("aelder-0323", ["aelder-0372"]);
  const me = player("You", sol, { deck: Array(10).fill("aelder-0372") });
  let g = board(me, player("Opp", inPlay("aelder-0061")));
  g = engine.doAttack(g, 0, 1); // Sol Burst-GX
  check("Sol Burst-GX attaches searched Reagent and sets GX flag",
    g.deedAttackUsed[0] === true &&
    g.players[0].active.reagent.length >= 5, g.log.slice(-3).join(" | "));
  // Next turn: another GX attack is unusable, Legendary Power still fine.
  g.turn = 0; g.phase = "main"; g.turnCount += 2;
  g.players[0].active = inPlay("aelder-0324", ["aelder-0370", "aelder-0370", "aelder-0370"]);
  const absorption = engine.attacksOf(g, 0, g.players[0].active)[2];
  check("second GX attack blocked", !engine.attackUsable(g, 0, absorption).ok);
  const arceus = inPlay("aelder-0329");
  g.players[0].bench = [arceus];
  check("Legendary Power still usable after GX (separate flags)",
    engine.abilityUsable(g, 0, arceus, "Birth of Stars"));
  g = engine.useAbility(g, 0, arceus.uid, { abilityName: "Birth of Stars", cardId: engine.SEARCH_FAIL });
  check("Birth of Stars SEARCH_FAIL = committed, took no card, flag set",
    g.deedAbilityUsed[0] === true && logHas(g, "took no card"));
  const arceus2 = inPlay("aelder-0329");
  g.players[0].bench.push(arceus2);
  check("second Legendary Power blocked", !engine.abilityUsable(g, 0, arceus2, "Birth of Stars"));
}

// ---------- Dual types / Crystal ----------
{
  const meta = inPlay("aelder-0311", ["aelder-0368", "aelder-0372"]);
  check("Lodestone Elder is Storm/Forge dual type",
    engine.typesOf(meta).join("/") === "Storm/Forge");
  const legend = inPlay("aelder-0316");
  check("Legend dual type + dual Weakness",
    engine.typesOf(legend).join("/") === "Grave/Arcane" &&
    cardDef("aelder-0316").weaknesses.join("/") === "War/Arcane");
  // War attacker doubles vs Legend (one of its Weaknesses)
  const me = player("You", inPlay("aelder-0324", ["aelder-0370"]));
  const opp = player("Opp", inPlay("aelder-0316"), { bench: [inPlay("aelder-0061")] });
  let g = board(me, opp);
  g = engine.doAttack(g, 0, 0); // Jet Punch 30 -> 60 with Weakness
  check("dual Weakness applies (War vs Legend)", g.players[1].active.damage === 60,
    `${g.players[1].active.damage}`);
  // Crystal Type
  const lugia = inPlay("aelder-0307");
  const me2 = player("You", lugia, { hand: ["aelder-0366"] });
  let g2 = board(me2, player("Opp", inPlay("aelder-0061")));
  g2 = engine.attachReagent(g2, 0, me2.hand[0].uid, lugia.uid);
  check("Crystal Type: attaching Basic Fire makes Silver Roc of the Strait Fire",
    engine.typesOf(g2.players[0].active).join("/") === "Ember");
  g2 = engine.endTurn(g2, 0);
  check("Crystal Type expires at end of turn",
    engine.typesOf(g2.players[0].active).join("/") === "Mundane");
}

// ---------- Helix of Memory / Cross Fusion copy ----------
{
  const mew = inPlay("aelder-0291", ["aelder-0370", "aelder-0370", "aelder-0370"]);
  const buzz = inPlay("aelder-0324");
  const me = player("You", mew, { bench: [buzz] });
  let g = board(me, player("Opp", inPlay("aelder-0061"), { bench: [inPlay("aelder-0061")] }));
  const names = engine.attacksOf(g, 0, mew).map((a) => a.name);
  check("Helix of Memory lists Benched attacks", names.includes("Brute Knuckle") && names.includes("Draining Absorption"));
  const idx = names.indexOf("Draining Absorption");
  g = engine.doAttack(g, 0, idx); // 40 x 6 prizes = 240
  check("Helix of Memory copied GX attack KOs (240) + sets GX flag",
    g.players[0].prizes.length === 5 && g.deedAttackUsed[0] === true &&
    logHas(g, "took 240 damage"));

  const vmax = inPlay("aelder-0328", ["colorless-reagent", "colorless-reagent"].map((x) => x === "colorless-reagent" ? "aelder-0369" : x));
  const pika = inPlay("aelder-0338");
  const me2 = player("You", vmax, { bench: [pika] });
  let g2 = board(me2, player("Opp", inPlay("aelder-0061")));
  g2 = engine.doAttack(g2, 0, 0, { secondaryUid: pika.uid, count: 0 }); // copy Mach Bolt 30
  check("Cross The Guildbond copies any Benched attack (adapted)",
    g2.players[1].active.damage === 30 && logHas(g2, "copied"));
}

// ---------- Fainting Spell ----------
{
  const attacker = inPlay("aelder-0324", ["aelder-0370", "aelder-0370", "aelder-0370"]);
  const me = player("You", attacker, { bench: [inPlay("aelder-0061")] });
  const opp = player("Opp", inPlay("aelder-0293", [], 200), { bench: [inPlay("aelder-0061")] });
  let g = board(me, opp);
  heads(1);
  g = engine.doAttack(g, 0, 1); // Brute Knuckle 160, Weakness War x2 = 320 -> KO
  check("Fainting Spell heads: attacker KO'd too, both take Prizes",
    logHas(g, "Fainting Spell Knocked Out") &&
    g.players[0].prizes.length === 4 && g.players[1].prizes.length === 4,
    g.log.slice(-5).join(" | "));
  // Counters don't trigger it
  const me2 = player("You", inPlay("aelder-0293", ["aelder-0371", "aelder-0371"]));
  const opp2 = player("Opp", inPlay("aelder-0293", [], 200), { bench: [inPlay("aelder-0061")] });
  let g2 = board(me2, opp2);
  heads(1);
  g2 = engine.doAttack(g2, 0, 0); // Chaotic Pain 13 counters -> KO by counters
  check("Fainting Spell does NOT trigger on damage counters",
    !logHas(g2, "Fainting Spell Knocked Out") && g2.players[0].active !== null);
}

// ---------- Golden Vault Lord exactly 30 / Scale Up / birds ----------
{
  const mk = (handN) => {
    const me = player("You", inPlay("aelder-0281", ["aelder-0372"]),
      { hand: Array(handN).fill("aelder-0367"), deck: Array(10).fill("aelder-0367") });
    return board(me, player("Opp", inPlay("aelder-0061")));
  };
  let g = engine.doAttack(mk(30), 0, 0);
  check("Celebration at exactly 30: take 2 Prizes, shuffle hand in",
    g.players[0].prizes.length === 4 && g.players[0].hand.length === 0);
  g = engine.doAttack(mk(29), 0, 0);
  check("Celebration at 29 does nothing",
    g.players[0].prizes.length === 6 && logHas(g, "not exactly 30"));

  const egg = inPlay("aelder-0268", Array(6).fill("aelder-0365"));
  check("Scale Up +250 HP with 6 Wild", engine.maxHp(egg) === 400);
  egg.reagent.pop();
  check("Scale Up off below 6 Wild", engine.maxHp(egg) === 150);

  const phoenix = inPlay("aelder-0269");
  const me = player("You", phoenix, {
    bench: [inPlay("aelder-0271"), inPlay("aelder-0272")], hand: ["aelder-0366"],
  });
  let g2 = board(me, player("Opp", inPlay("aelder-0061")));
  check("bird trio Ability usable with other two birds in play",
    engine.abilityUsable(g2, 0, phoenix, "Ember Wingbeats"));
  g2 = engine.useAbility(g2, 0, phoenix.uid, { abilityName: "Ember Wingbeats" });
  check("Ember Wingbeats attaches Basic Fire from hand",
    g2.players[0].active.reagent.length === 1);
  const solo = player("You", inPlay("aelder-0269"), { hand: ["aelder-0366"] });
  check("bird Ability unusable without the trio",
    !engine.abilityUsable(board(solo, player("Opp", inPlay("aelder-0061"))), 0, solo.active, "Ember Wingbeats"));
}

// ---------- Adaptations: Mistress of the Harbor / Red Signal / Trinity Nova ----------
{
  const lapras = inPlay("aelder-0270", ["aelder-0367", "aelder-0367", "aelder-0367"]);
  const me = player("You", lapras, { hand: ["aelder-0303", "aelder-0217", "aelder-0216"] });
  let g = board(me, player("Opp", inPlay("aelder-0061")));
  g = engine.playAlly(g, 0, me.hand[0].uid);
  check("Mistress of the Harbor discards 2, sets Water bonus", g.players[0].hand.length === 0);
  tails(1);
  g = engine.doAttack(g, 0, 1); // Ice Beam 80 + 20 Mistress of the Harbor = 100 (no Weakness)
  check("Mistress of the Harbor +20 to Tide attacks this turn (adapted)",
    g.players[1].active.damage === 100, `${g.players[1].active.damage}`);

  const genesect = inPlay("aelder-0320");
  const me2 = player("You", genesect, { hand: ["aelder-0365"] });
  const oppBench = inPlay("aelder-0339");
  let g2 = board(me2, player("Opp", inPlay("aelder-0061"), { bench: [oppBench] }));
  g2 = engine.useAbility(g2, 0, genesect.uid, { abilityName: "Red Signal", targetUid: oppBench.uid });
  check("Red Signal attaches Basic Wild + gusts (adapted)",
    g2.players[0].active.reagent.length === 1 && g2.players[1].active.uid === oppBench.uid);

  const arceus = inPlay("aelder-0329", ["aelder-0369", "aelder-0369", "aelder-0369"]);
  const benchPika = inPlay("aelder-0339");
  const me3 = player("You", arceus, { bench: [benchPika], deck: Array(10).fill("aelder-0368") });
  let g3 = board(me3, player("Opp", inPlay("aelder-0061"), { bench: [inPlay("aelder-0061")] }));
  g3 = engine.doAttack(g3, 0, 0);
  check("Trinity Nova attaches to any creature (adapted), 200 damage",
    logHas(g3, "took 200 damage") &&
    g3.players[0].bench[0].reagent.length >= 1);
}

// ---------- Committed searches ----------
{
  const lapras = inPlay("aelder-0270", ["aelder-0369"]);
  const me = player("You", lapras, { deck: ["aelder-0208", ...Array(9).fill("aelder-0367")] });
  let g = board(me, player("Opp", inPlay("aelder-0061")));
  g = engine.doAttack(g, 0, 0, { cardId: engine.SEARCH_FAIL });
  check("Ferry Across SEARCH_FAIL: looked, took no card, no substitute",
    g.players[0].hand.length === 0 && logHas(g, "took no card"));
  const meta = inPlay("aelder-0311");
  const me2 = player("You", meta, { deck: ["aelder-0208", "aelder-0367", "aelder-0217", "aelder-0216", "aelder-0369"] });
  let g2 = board(me2, player("Opp", inPlay("aelder-0061")));
  g2 = engine.useAbility(g2, 0, meta.uid, { abilityName: "Elder's Control", cardId: "aelder-0208" });
  check("Elder's Control takes chosen top-4 card, rest to bottom",
    g2.players[0].hand.some((c) => c.cardId === "aelder-0208") &&
    g2.players[0].deck[g2.players[0].deck.length - 1].cardId === "aelder-0216");
}

// ---------- Every Thirtieth Celebration card resolves without crashing ----------
{
  let crashed = [];
  for (const def of CARDS.filter((c) => c.artTier && c.category === "Creature")) {
    for (let ai = 0; ai < def.attacks.length; ai++) {
      try {
        const attacker = inPlay(def.id, LUM, 30);
        const me = player("You", attacker, {
          bench: [inPlay("aelder-0338"), inPlay("aelder-0324")],
          hand: ["aelder-0366", "aelder-0365", "aelder-0367", "aelder-0208", "aelder-0339"],
          deck: ["aelder-0208", "aelder-0339", "aelder-0253", ...Array(12).fill("aelder-0368")],
          discard: ["aelder-0253", "aelder-0295", "aelder-0368", "aelder-0368"],
        });
        const opp = player("Opp", inPlay("aelder-0290", ["aelder-0369"], 20), {
          bench: [inPlay("aelder-0339", [], 10), inPlay("aelder-0061")],
          hand: ["aelder-0326", "aelder-0338", "aelder-0367"],
        });
        const g = board(me, opp);
        const atk = engine.attacksOf(g, 0, attacker)[ai];
        if (atk && engine.attackUsable(g, 0, atk).ok) engine.doAttack(g, 0, ai);
      } catch (e) { crashed.push(`${def.id}[${ai}]: ${e.message}`); }
    }
    // Activated Abilities
    try {
      const ip = inPlay(def.id, LUM);
      const me = player("You", ip, {
        bench: [inPlay("aelder-0269"), inPlay("aelder-0271"), inPlay("aelder-0272"), inPlay("aelder-0061")],
        hand: ["aelder-0366", "aelder-0367", "aelder-0368", "aelder-0365"],
        deck: Array(12).fill("aelder-0372"),
      });
      const g = board(me, player("Opp", inPlay("aelder-0061"), { bench: [inPlay("aelder-0339")] }));
      for (const ab of engine.usableAbilities(g, 0, ip)) {
        engine.useAbility(g, 0, ip.uid, { abilityName: ab.name });
      }
    } catch (e) { crashed.push(`${def.id} ability: ${e.message}`); }
  }
  check("every Thirtieth Celebration attack/Ability resolves (no crash, no silent throw)",
    crashed.length === 0, crashed.slice(0, 5).join("; "));
}

// ---------- AI handles new cards ----------
{
  const aiDeck = [
    "aelder-0316", "aelder-0317", "aelder-0331", "aelder-0342", "aelder-0357",
    "aelder-0324", "aelder-0326", "aelder-0269", "aelder-0271", "aelder-0272",
    "aelder-0249", "aelder-0281", "aelder-0303", "aelder-0318", "aelder-0253", "aelder-0254",
    ...Array(20).fill("aelder-0368"), ...Array(10).fill("aelder-0366"),
    ...Array(14).fill("aelder-0372"),
  ].slice(0, 60);
  const playerDeck = Array(60).fill("aelder-0061").map((x, i) => i < 20 ? x : "aelder-0367");
  let g = engine.createGame(playerDeck, aiDeck, "AI", 2, { firstPlayer: 1 });
  const basic = g.players[0].hand.find((c) => cardDef(c.cardId).sub === "Basic");
  g = engine.confirmSetup(g, basic.uid, []);
  let steps = 0;
  while (g.phase !== "over" && steps < 400) {
    steps++;
    if (g.phase === "promote") {
      const pi = g.promoteQueue[0];
      const bench = g.players[pi].bench[0];
      if (!bench) break;
      g = engine.promote(g, pi, bench.uid);
    } else if (g.turn === 1) {
      const before = JSON.stringify(g.log.length) + g.turnCount;
      g = engine.aiStep(g, 1);
      if (JSON.stringify(g.log.length) + g.turnCount === before && g.turn === 1) {
        g = engine.endTurn(g, 1); // safety: never spin forever
      }
    } else {
      g = engine.endTurn(g, 0);
    }
  }
  check("AI plays a full game with Thirtieth Celebration cards without crashing",
    steps < 400, `steps=${steps} phase=${g.phase} turn=${g.turnCount}`);
}

Math.random = realRandom;
console.log(failures === 0 ? "\nAll Thirtieth Celebration checks passed." : `\n${failures} FAILURES`);
process.exit(failures ? 1 : 0);
