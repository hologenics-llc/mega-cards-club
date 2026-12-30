// Mega Celebrations cards + engine (2026-12-29).
// 93 megaTier printings (18 IR / 10 SIR / 2 FUR / 30 Classic /
// 30 Pikachu / 3 RGB), evolution bases in the regular pool, LEGEND
// two-card, BREAK/LV.X inheritance, Lost Zone, GX/VSTAR flags, dual
// types, Crystal Type, Memory Helix / Cross Fusion copy, Fainting
// Spell, Gholdengo exactly-30, Shining 1-per-deck, Pikachu 4-per-
// printing, and the documented dead-text adaptations (Misty,
// Genesect Red Signal, Trinity Nova, Cross Fusion).
// Run: node scripts/test-mega-celebrations.mjs
import { execSync } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const tmp = mkdtempSync(join(tmpdir(), "mcc-mega-"));
execSync(`npx tsc src/game/cards.ts src/game/engine.ts src/game/card-economy.ts --outDir ${tmp} --rootDir src --module commonjs --target es2022 --moduleResolution node --skipLibCheck --esModuleInterop`, { cwd: root, stdio: "pipe" });
const require = createRequire(import.meta.url);
const cards = require(join(tmp, "game/cards.js"));
const engine = require(join(tmp, "game/engine.js"));
const { CARDS, cardDef, hasRuleBox, isPokemonEx, validateDeckCounts, PACK_POOL, MEGA_CELEBRATIONS_BASE_IDS } = cards;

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
  const mega = CARDS.filter((c) => c.megaTier);
  check("93 megaTier printings", mega.length === 93, `${mega.length}`);
  const tiers = {};
  for (const c of mega) tiers[c.megaTier] = (tiers[c.megaTier] ?? 0) + 1;
  check("tier counts 18/10/2/30/30/3",
    tiers.IR === 18 && tiers.SIR === 10 && tiers.FUR === 2 &&
    tiers.Classic === 30 && tiers.Pikachu === 30 && tiers.RGB === 3,
    JSON.stringify(tiers));
  const ids = new Set(CARDS.map((c) => c.id));
  check("no duplicate card ids", ids.size === CARDS.length);
  const expected = [
    "alolan-exeggutor-ir","moltres-ir","lapras-ir","articuno-ir","zapdos-ir","toxtricity-ir","morpeko-ir","drifloon-ir","chandelure-ir","lycanroc-ir","alolan-meowth-ir","scraggy-ir","galarian-meowth-ir","gholdengo-ir","kommo-o-ir","meowth-ir","hisuian-zorua-ir","maushold-ir",
    "fuecoco-ex-sir","greninja-ex-sir","pikachu-ex-day","pikachu-ex-night","mewtwo-ex-sir","mew-ex-sir","sylveon-ex-sir","gengar-ex-sir","jirachi-ex-sir","salamence-ex-sir",
    "mewtwo-ex-fur","mew-ex-fur",
    "classic-pikachu","classic-charizard","classic-misty","classic-erikas-jigglypuff","classic-sneasel","classic-shining-celebi","classic-lugia","classic-delcatty","classic-dark-tyranitar","classic-scizor-ex","classic-metagross","classic-palkia-lvx","classic-uxie","classic-crobat-g","classic-gengar-prime","classic-legend-top","classic-legend-bottom","classic-n","classic-rayquaza-ex","classic-genesect-ex","classic-m-gardevoir-ex","classic-greninja-break","classic-solgaleo-gx","classic-buzzwole-gx","classic-pikachu-zekrom-gx","classic-zacian-v","classic-raikou","classic-mew-vmax","classic-arceus-vstar","classic-magikarp",
    ...Array.from({ length: 30 }, (_, i) => `pikachu-${String(i + 1).padStart(2, "0")}`),
    "rgb-mew-r","rgb-mew-g","rgb-mew-b",
  ];
  check("all contract ids present with megaTier",
    expected.length === 93 && expected.every((id) => cardDef(id).megaTier),
    expected.filter((id) => !ids.has(id)).join(","));
  check("bases present, no megaTier",
    MEGA_CELEBRATIONS_BASE_IDS.length === 24 &&
    MEGA_CELEBRATIONS_BASE_IDS.every((id) => ids.has(id) && !cardDef(id).megaTier));
  const poolIds = Object.values(PACK_POOL).flat();
  check("megaTier excluded from regular pack pool", !poolIds.some((id) => cardDef(id).megaTier));
  check("bases enter regular pack pool",
    MEGA_CELEBRATIONS_BASE_IDS.every((id) => poolIds.includes(id)));
  // Rule Box / prizes
  const rb = (id) => hasRuleBox(cardDef(id));
  check("Rule Box yes: ex/EX/GX/V/VMAX/VSTAR/TagTeam/LEGEND",
    ["mewtwo-ex-sir","classic-rayquaza-ex","classic-buzzwole-gx","classic-zacian-v",
     "classic-mew-vmax","classic-arceus-vstar","classic-pikachu-zekrom-gx","classic-legend-top"].every(rb));
  check("Rule Box no: Prime/BREAK/LV.X/Shining/Crystal/SP/delta",
    ["classic-gengar-prime","classic-greninja-break","classic-palkia-lvx","classic-shining-celebi",
     "classic-lugia","classic-crobat-g","classic-metagross"].every((id) => !rb(id)));
  check("prizes: LEGEND 2, Tag Team/VMAX 3, GX/V/VSTAR/EX 2, Prime 1",
    cardDef("classic-legend-top").prize === 2 && cardDef("classic-pikachu-zekrom-gx").prize === 3 &&
    cardDef("classic-mew-vmax").prize === 3 && cardDef("classic-solgaleo-gx").prize === 2 &&
    cardDef("classic-zacian-v").prize === 2 && cardDef("classic-arceus-vstar").prize === 2 &&
    cardDef("classic-genesect-ex").prize === 2 && cardDef("classic-gengar-prime").prize === 1);
  check("isPokemonEx distinguishes ex from GX/V",
    isPokemonEx(cardDef("mewtwo-ex-sir")) && isPokemonEx(cardDef("classic-rayquaza-ex")) &&
    !isPokemonEx(cardDef("classic-buzzwole-gx")) && !isPokemonEx(cardDef("classic-zacian-v")));
  // Adaptations documented in card text
  check("adaptations documented in card text",
    cardDef("classic-misty").trainerText.includes("Adapted") &&
    cardDef("classic-genesect-ex").ability.text.includes("Adapted") &&
    cardDef("classic-arceus-vstar").attacks[0].text.includes("Adapted") &&
    cardDef("classic-mew-vmax").attacks[0].text.includes("Adapted") &&
    cardDef("classic-m-gardevoir-ex").attacks[0].text.includes("Fairy is Psychic"));
}

// ---------- Deck copy limits ----------
{
  const pikaDeck = [
    ...Array(4).fill("pikachu-01"), ...Array(4).fill("pikachu-02"),
    ...Array(4).fill("pikachu-ex-day"), ...Array(4).fill("pikachu-ex-night"),
    "classic-shining-celebi",
    "classic-legend-top","classic-legend-top","classic-legend-bottom","classic-legend-bottom",
  ];
  check("Pikachu 4-per-printing + Day/Night + Shining 1 + LEGEND 2+2 legal",
    validateDeckCounts(pikaDeck).length === 0, validateDeckCounts(pikaDeck).join("; "));
  check("5 of one Pikachu printing illegal",
    validateDeckCounts(Array(5).fill("pikachu-01")).length > 0);
  check("2 Shining Celebi illegal (1-per-deck)",
    validateDeckCounts(["classic-shining-celebi","classic-shining-celebi"]).length > 0);
  check("3 LEGEND tops illegal",
    validateDeckCounts(Array(3).fill("classic-legend-top")).length > 0);
  check("name limit still applies (classic + regular Pikachu)",
    validateDeckCounts([...Array(3).fill("classic-pikachu"), ...Array(2).fill("pikachu")]).length > 0);
  check("Mew ex SIR+FUR share name limit",
    validateDeckCounts([...Array(3).fill("mew-ex-sir"), ...Array(2).fill("mew-ex-fur")]).length > 0);
}

// ---------- Board helper ----------
let uidN = 0;
const inst = (cardId) => ({ uid: `t${++uidN}`, cardId });
const inPlay = (cardId, energy = [], damage = 0) => ({
  uid: `ip${++uidN}`, stack: [inst(cardId)],
  energy: energy.map(inst), tool: null, damage, statuses: [], statusTurn: {},
  playedTurn: 0, evolvedTurn: 0, abilityUsedTurn: 0, cooldownAttack: "",
  cooldownUntilTurn: 0, shield: 0, shieldUntilTurn: 0, cantRetreatUntilTurn: 0,
  inkLockUntilTurn: 0, reloadUsedTurn: 0, punchBonusUntilTurn: 0,
});
const player = (name, active, opts = {}) => ({
  name, deck: (opts.deck ?? Array(20).fill("water-energy")).map(inst),
  hand: (opts.hand ?? []).map(inst), discard: (opts.discard ?? []).map(inst),
  prizes: Array(opts.prizes ?? 6).fill(0).map(() => inst("water-energy")),
  active, bench: opts.bench ?? [], supporterUsed: false, energyAttached: false,
  retreated: false, lostZone: [],
});
function board(me, opp, turnCount = 5) {
  return {
    players: [me, opp], turn: 0, turnCount, firstPlayer: 0, phase: "main",
    promoteQueue: [], afterPromote: "main", stadium: null, winner: null,
    winReason: "", lastPrizeTaken: null, log: [], coinFlip: "", aiSkill: 2,
    usedAbilityNames: [[], []], kosThisTurn: [false, false],
    kosLastTurn: [false, false], retreatedThisGame: [false, false],
    gxUsed: [false, false], vstarUsed: [false, false],
  };
}
const LUM = Array(8).fill("luminous-energy");

// ---------- LEGEND ----------
{
  const me = player("You", inPlay("snorlax"), { hand: ["classic-legend-top", "classic-legend-bottom"] });
  const g0 = board(me, player("Opp", inPlay("snorlax")));
  const topUid = me.hand[0].uid;
  let g = engine.playBasic(g0, 0, topUid);
  check("LEGEND both halves Bench together as 1 Pokémon",
    g.players[0].bench.length === 1 && g.players[0].bench[0].stack.length === 2 &&
    g.players[0].hand.length === 0);
  const lone = player("You", inPlay("snorlax"), { hand: ["classic-legend-top"] });
  const gLone = board(lone, player("Opp", inPlay("snorlax")));
  check("lone LEGEND half can't be played",
    engine.playBasic(gLone, 0, lone.hand[0].uid) === gLone);
  // KO: prize 2, both halves + Energy to Lost Zone
  const legend = g.players[0].bench[0];
  legend.damage = 140; legend.energy = [inst("darkness-energy")];
  const oppActive = inPlay("classic-buzzwole-gx", ["fighting-energy"]);
  g.players[1].active = oppActive; g.turn = 1;
  const prizesBefore = g.players[1].prizes.length;
  g = engine.doAttack(g, 1, 0); // Jet Punch 30 to Bench (weakness n/a on Bench)
  check("LEGEND KO: 2 Prizes, both halves to Lost Zone",
    g.players[1].prizes.length === prizesBefore - 2 &&
    g.players[0].lostZone.filter((c) => c.cardId.startsWith("classic-legend")).length === 2 &&
    g.players[0].lostZone.some((c) => c.cardId === "darkness-energy") &&
    g.players[0].bench.length === 0,
    g.log.slice(-4).join(" | "));
}

// ---------- BREAK / LV.X inheritance ----------
{
  const greninja = inPlay("greninja", ["water-energy", "water-energy"]);
  const me = player("You", greninja, { hand: ["classic-greninja-break", "water-energy"] });
  let g = board(me, player("Opp", inPlay("snorlax"), { bench: [inPlay("pikachu-09")] }));
  g = engine.evolve(g, 0, me.hand[0].uid, greninja.uid);
  const brk = g.players[0].active;
  check("Greninja BREAK evolves from plain Greninja, inherits attack+Ability",
    engine.defOf(brk).id === "classic-greninja-break" &&
    engine.attacksOf(g, 0, brk).some((a) => a.name === "Mist Slash") &&
    engine.abilitiesOf(brk).map((a) => a.name).join(",").includes("Water Shuriken") &&
    engine.abilitiesOf(brk).map((a) => a.name).includes("Giant Water Shuriken"));
  check("BREAK inherits Weakness (Grass) via effectiveDef",
    engine.effectiveDef(brk).weakness === "Grass" && engine.maxHp(brk) === 170);
  // Both shuriken Abilities usable in one turn (3 + 6 counters)
  const oppDamage = () => [g.players[1].active, ...g.players[1].bench]
    .reduce((sum, x) => sum + (x?.damage ?? 0), 0);
  g = engine.useAbility(g, 0, brk.uid, { abilityName: "Water Shuriken", targetUid: g.players[1].active.uid });
  const afterFirst = oppDamage();
  g.players[0].hand.push(inst("water-energy"));
  g = engine.useAbility(g, 0, brk.uid, { abilityName: "Giant Water Shuriken", targetUid: g.players[1].active.uid });
  check("Water Shuriken (3) and Giant Water Shuriken (6) both fire",
    afterFirst === 30 && oppDamage() === 90,
    `${afterFirst} -> ${oppDamage()}`);

  const palkia = inPlay("palkia", ["water-energy", "water-energy", "water-energy"]);
  const me2 = player("You", inPlay("snorlax"), { bench: [palkia], hand: ["classic-palkia-lvx"] });
  const g2 = board(me2, player("Opp", inPlay("snorlax")));
  check("Palkia LV.X can't level up on the Bench",
    !engine.canEvolveNow(g2, 0, palkia, "classic-palkia-lvx"));
  const me3 = player("You", palkia, { hand: ["classic-palkia-lvx"], bench: [inPlay("pikachu-09")] });
  let g3 = board(me3, player("Opp", inPlay("snorlax"), { bench: [inPlay("pikachu-09", [], 40)] }));
  g3 = engine.evolve(g3, 0, me3.hand[0].uid, palkia.uid);
  const lvx = g3.players[0].active;
  check("Palkia LV.X retains Palkia attack + gains Restructure/Hydro Reflect",
    engine.attacksOf(g3, 0, lvx).map((a) => a.name).join(",").includes("Spacial Rend") &&
    engine.attacksOf(g3, 0, lvx).map((a) => a.name).includes("Hydro Reflect") &&
    engine.abilitiesOf(lvx).map((a) => a.name).includes("Restructure"));
  const oppBenchUid = g3.players[1].bench[0].uid;
  g3 = engine.useAbility(g3, 0, lvx.uid, { abilityName: "Restructure", targetUid: oppBenchUid });
  check("Restructure switches both Actives",
    g3.players[1].active.uid === oppBenchUid && g3.players[0].active.uid !== lvx.uid);
}

// ---------- Lost Zone: Catastrophe + Hurl ----------
{
  const gengar = inPlay("classic-gengar-prime", ["psychic-energy", "psychic-energy"]);
  const me = player("You", gengar);
  const opp = player("Opp", inPlay("pikachu-09", [], 40), {
    bench: [inPlay("snorlax")], hand: ["classic-zacian-v", "water-energy", "pikachu-08"],
  });
  let g = board(me, opp);
  g = engine.doAttack(g, 0, 1); // Cursed Drop 4 counters -> KO Pikachu (50 HP, 40 dmg)
  check("Catastrophe: KO'd Pokémon goes to Lost Zone, not discard",
    g.players[1].lostZone.some((c) => c.cardId === "pikachu-09") &&
    !g.players[1].discard.some((c) => c.cardId === "pikachu-09"));
  // Hurl into Darkness: 2 Psychic attached -> up to 2 Pokémon from hand
  const me2 = player("You", inPlay("classic-gengar-prime", ["psychic-energy", "psychic-energy"]));
  const opp2 = player("Opp", inPlay("snorlax"), { hand: ["classic-zacian-v", "water-energy", "pikachu-08"] });
  let g2 = board(me2, opp2);
  g2 = engine.doAttack(g2, 0, 0);
  check("Hurl into Darkness puts hand Pokémon in Lost Zone",
    g2.players[1].lostZone.length === 2 &&
    g2.players[1].hand.every((c) => c.cardId === "water-energy"));
}

// ---------- GX / VSTAR once-per-game, separate flags ----------
{
  const sol = inPlay("classic-solgaleo-gx", ["metal-energy"]);
  const me = player("You", sol, { deck: Array(10).fill("metal-energy") });
  let g = board(me, player("Opp", inPlay("snorlax")));
  g = engine.doAttack(g, 0, 1); // Sol Burst-GX
  check("Sol Burst-GX attaches searched Energy and sets GX flag",
    g.gxUsed[0] === true &&
    g.players[0].active.energy.length >= 5, g.log.slice(-3).join(" | "));
  // Next turn: another GX attack is unusable, VSTAR Power still fine.
  g.turn = 0; g.phase = "main"; g.turnCount += 2;
  g.players[0].active = inPlay("classic-buzzwole-gx", ["fighting-energy", "fighting-energy", "fighting-energy"]);
  const absorption = engine.attacksOf(g, 0, g.players[0].active)[2];
  check("second GX attack blocked", !engine.attackUsable(g, 0, absorption).ok);
  const arceus = inPlay("classic-arceus-vstar");
  g.players[0].bench = [arceus];
  check("VSTAR Power still usable after GX (separate flags)",
    engine.abilityUsable(g, 0, arceus, "Starbirth"));
  g = engine.useAbility(g, 0, arceus.uid, { abilityName: "Starbirth", cardId: engine.SEARCH_FAIL });
  check("Starbirth SEARCH_FAIL = committed, took no card, flag set",
    g.vstarUsed[0] === true && logHas(g, "took no card"));
  const arceus2 = inPlay("classic-arceus-vstar");
  g.players[0].bench.push(arceus2);
  check("second VSTAR Power blocked", !engine.abilityUsable(g, 0, arceus2, "Starbirth"));
}

// ---------- Dual types / Crystal ----------
{
  const meta = inPlay("classic-metagross", ["lightning-energy", "metal-energy"]);
  check("Metagross δ is Lightning/Metal dual type",
    engine.typesOf(meta).join("/") === "Lightning/Metal");
  const legend = inPlay("classic-legend-top");
  check("LEGEND dual type + dual Weakness",
    engine.typesOf(legend).join("/") === "Darkness/Psychic" &&
    cardDef("classic-legend-top").weaknesses.join("/") === "Fighting/Psychic");
  // Fighting attacker doubles vs LEGEND (one of its Weaknesses)
  const me = player("You", inPlay("classic-buzzwole-gx", ["fighting-energy"]));
  const opp = player("Opp", inPlay("classic-legend-top"), { bench: [inPlay("snorlax")] });
  let g = board(me, opp);
  g = engine.doAttack(g, 0, 0); // Jet Punch 30 -> 60 with Weakness
  check("dual Weakness applies (Fighting vs LEGEND)", g.players[1].active.damage === 60,
    `${g.players[1].active.damage}`);
  // Crystal Type
  const lugia = inPlay("classic-lugia");
  const me2 = player("You", lugia, { hand: ["fire-energy"] });
  let g2 = board(me2, player("Opp", inPlay("snorlax")));
  g2 = engine.attachEnergy(g2, 0, me2.hand[0].uid, lugia.uid);
  check("Crystal Type: attaching Basic Fire makes Lugia Fire",
    engine.typesOf(g2.players[0].active).join("/") === "Fire");
  g2 = engine.endTurn(g2, 0);
  check("Crystal Type expires at end of turn",
    engine.typesOf(g2.players[0].active).join("/") === "Colorless");
}

// ---------- Memory Helix / Cross Fusion copy ----------
{
  const mew = inPlay("mew-ex-sir", ["fighting-energy", "fighting-energy", "fighting-energy"]);
  const buzz = inPlay("classic-buzzwole-gx");
  const me = player("You", mew, { bench: [buzz] });
  let g = board(me, player("Opp", inPlay("snorlax"), { bench: [inPlay("snorlax")] }));
  const names = engine.attacksOf(g, 0, mew).map((a) => a.name);
  check("Memory Helix lists Benched attacks", names.includes("Knuckle Impact") && names.includes("Absorption-GX"));
  const idx = names.indexOf("Absorption-GX");
  g = engine.doAttack(g, 0, idx); // 40 x 6 prizes = 240
  check("Memory Helix copied GX attack KOs (240) + sets GX flag",
    g.players[0].prizes.length === 5 && g.gxUsed[0] === true &&
    logHas(g, "took 240 damage"));

  const vmax = inPlay("classic-mew-vmax", ["colorless-energy", "colorless-energy"].map((x) => x === "colorless-energy" ? "psychic-energy" : x));
  const pika = inPlay("pikachu-08");
  const me2 = player("You", vmax, { bench: [pika] });
  let g2 = board(me2, player("Opp", inPlay("snorlax")));
  g2 = engine.doAttack(g2, 0, 0, { secondaryUid: pika.uid, count: 0 }); // copy Mach Bolt 30
  check("Cross Fusion Strike copies any Benched attack (adapted)",
    g2.players[1].active.damage === 30 && logHas(g2, "copied"));
}

// ---------- Fainting Spell ----------
{
  const attacker = inPlay("classic-buzzwole-gx", ["fighting-energy", "fighting-energy", "fighting-energy"]);
  const me = player("You", attacker, { bench: [inPlay("snorlax")] });
  const opp = player("Opp", inPlay("gengar-ex-sir", [], 200), { bench: [inPlay("snorlax")] });
  let g = board(me, opp);
  heads(1);
  g = engine.doAttack(g, 0, 1); // Knuckle Impact 160, Weakness Fighting x2 = 320 -> KO
  check("Fainting Spell heads: attacker KO'd too, both take Prizes",
    logHas(g, "Fainting Spell Knocked Out") &&
    g.players[0].prizes.length === 4 && g.players[1].prizes.length === 4,
    g.log.slice(-5).join(" | "));
  // Counters don't trigger it
  const me2 = player("You", inPlay("gengar-ex-sir", ["darkness-energy", "darkness-energy"]));
  const opp2 = player("Opp", inPlay("gengar-ex-sir", [], 200), { bench: [inPlay("snorlax")] });
  let g2 = board(me2, opp2);
  heads(1);
  g2 = engine.doAttack(g2, 0, 0); // Chaotic Pain 13 counters -> KO by counters
  check("Fainting Spell does NOT trigger on damage counters",
    !logHas(g2, "Fainting Spell Knocked Out") && g2.players[0].active !== null);
}

// ---------- Gholdengo exactly 30 / Scale Up / birds ----------
{
  const mk = (handN) => {
    const me = player("You", inPlay("gholdengo-ir", ["metal-energy"]),
      { hand: Array(handN).fill("water-energy"), deck: Array(10).fill("water-energy") });
    return board(me, player("Opp", inPlay("snorlax")));
  };
  let g = engine.doAttack(mk(30), 0, 0);
  check("Celebration at exactly 30: take 2 Prizes, shuffle hand in",
    g.players[0].prizes.length === 4 && g.players[0].hand.length === 0);
  g = engine.doAttack(mk(29), 0, 0);
  check("Celebration at 29 does nothing",
    g.players[0].prizes.length === 6 && logHas(g, "not exactly 30"));

  const egg = inPlay("alolan-exeggutor-ir", Array(6).fill("grass-energy"));
  check("Scale Up +250 HP with 6 Grass", engine.maxHp(egg) === 400);
  egg.energy.pop();
  check("Scale Up off below 6 Grass", engine.maxHp(egg) === 150);

  const moltres = inPlay("moltres-ir");
  const me = player("You", moltres, {
    bench: [inPlay("articuno-ir"), inPlay("zapdos-ir")], hand: ["fire-energy"],
  });
  let g2 = board(me, player("Opp", inPlay("snorlax")));
  check("bird trio Ability usable with other two birds in play",
    engine.abilityUsable(g2, 0, moltres, "Fiery Flapping"));
  g2 = engine.useAbility(g2, 0, moltres.uid, { abilityName: "Fiery Flapping" });
  check("Fiery Flapping attaches Basic Fire from hand",
    g2.players[0].active.energy.length === 1);
  const solo = player("You", inPlay("moltres-ir"), { hand: ["fire-energy"] });
  check("bird Ability unusable without the trio",
    !engine.abilityUsable(board(solo, player("Opp", inPlay("snorlax"))), 0, solo.active, "Fiery Flapping"));
}

// ---------- Adaptations: Misty / Red Signal / Trinity Nova ----------
{
  const lapras = inPlay("lapras-ir", ["water-energy", "water-energy", "water-energy"]);
  const me = player("You", lapras, { hand: ["classic-misty", "potion", "switch"] });
  let g = board(me, player("Opp", inPlay("snorlax")));
  g = engine.playTrainer(g, 0, me.hand[0].uid);
  check("Misty discards 2, sets Water bonus", g.players[0].hand.length === 0);
  tails(1);
  g = engine.doAttack(g, 0, 1); // Ice Beam 80 + 20 Misty = 100 (no Weakness)
  check("Misty +20 to Water attacks this turn (adapted)",
    g.players[1].active.damage === 100, `${g.players[1].active.damage}`);

  const genesect = inPlay("classic-genesect-ex");
  const me2 = player("You", genesect, { hand: ["grass-energy"] });
  const oppBench = inPlay("pikachu-09");
  let g2 = board(me2, player("Opp", inPlay("snorlax"), { bench: [oppBench] }));
  g2 = engine.useAbility(g2, 0, genesect.uid, { abilityName: "Red Signal", targetUid: oppBench.uid });
  check("Red Signal attaches Basic Grass + gusts (adapted)",
    g2.players[0].active.energy.length === 1 && g2.players[1].active.uid === oppBench.uid);

  const arceus = inPlay("classic-arceus-vstar", ["psychic-energy", "psychic-energy", "psychic-energy"]);
  const benchPika = inPlay("pikachu-09");
  const me3 = player("You", arceus, { bench: [benchPika], deck: Array(10).fill("lightning-energy") });
  let g3 = board(me3, player("Opp", inPlay("snorlax"), { bench: [inPlay("snorlax")] }));
  g3 = engine.doAttack(g3, 0, 0);
  check("Trinity Nova attaches to any Pokémon (adapted), 200 damage",
    logHas(g3, "took 200 damage") &&
    g3.players[0].bench[0].energy.length >= 1);
}

// ---------- Committed searches ----------
{
  const lapras = inPlay("lapras-ir", ["psychic-energy"]);
  const me = player("You", lapras, { deck: ["boss-orders", ...Array(9).fill("water-energy")] });
  let g = board(me, player("Opp", inPlay("snorlax")));
  g = engine.doAttack(g, 0, 0, { cardId: engine.SEARCH_FAIL });
  check("Ferry Across SEARCH_FAIL: looked, took no card, no substitute",
    g.players[0].hand.length === 0 && logHas(g, "took no card"));
  const meta = inPlay("classic-metagross");
  const me2 = player("You", meta, { deck: ["boss-orders", "water-energy", "potion", "switch", "psychic-energy"] });
  let g2 = board(me2, player("Opp", inPlay("snorlax")));
  g2 = engine.useAbility(g2, 0, meta.uid, { abilityName: "Delta Control", cardId: "boss-orders" });
  check("Delta Control takes chosen top-4 card, rest to bottom",
    g2.players[0].hand.some((c) => c.cardId === "boss-orders") &&
    g2.players[0].deck[g2.players[0].deck.length - 1].cardId === "switch");
}

// ---------- Every Mega Celebrations card resolves without crashing ----------
{
  let crashed = [];
  for (const def of CARDS.filter((c) => c.megaTier && c.category === "Pokemon")) {
    for (let ai = 0; ai < def.attacks.length; ai++) {
      try {
        const attacker = inPlay(def.id, LUM, 30);
        const me = player("You", attacker, {
          bench: [inPlay("pikachu-08"), inPlay("classic-buzzwole-gx")],
          hand: ["fire-energy", "grass-energy", "water-energy", "boss-orders", "pikachu-09"],
          deck: ["boss-orders", "pikachu-09", "bagon", ...Array(12).fill("lightning-energy")],
          discard: ["bagon", "salamence-ex-sir", "lightning-energy", "lightning-energy"],
        });
        const opp = player("Opp", inPlay("mewtwo-ex-sir", ["psychic-energy"], 20), {
          bench: [inPlay("pikachu-09", [], 10), inPlay("snorlax")],
          hand: ["classic-zacian-v", "pikachu-08", "water-energy"],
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
        bench: [inPlay("moltres-ir"), inPlay("articuno-ir"), inPlay("zapdos-ir"), inPlay("snorlax")],
        hand: ["fire-energy", "water-energy", "lightning-energy", "grass-energy"],
        deck: Array(12).fill("metal-energy"),
      });
      const g = board(me, player("Opp", inPlay("snorlax"), { bench: [inPlay("pikachu-09")] }));
      for (const ab of engine.usableAbilities(g, 0, ip)) {
        engine.useAbility(g, 0, ip.uid, { abilityName: ab.name });
      }
    } catch (e) { crashed.push(`${def.id} ability: ${e.message}`); }
  }
  check("every Mega Celebrations attack/Ability resolves (no crash, no silent throw)",
    crashed.length === 0, crashed.slice(0, 5).join("; "));
}

// ---------- AI handles new cards ----------
{
  const aiDeck = [
    "classic-legend-top", "classic-legend-bottom", "pikachu-01", "pikachu-12", "pikachu-27",
    "classic-buzzwole-gx", "classic-zacian-v", "moltres-ir", "articuno-ir", "zapdos-ir",
    "gimmighoul", "gholdengo-ir", "classic-misty", "classic-n", "bagon", "shelgon",
    ...Array(20).fill("lightning-energy"), ...Array(10).fill("fire-energy"),
    ...Array(14).fill("metal-energy"),
  ].slice(0, 60);
  const playerDeck = Array(60).fill("snorlax").map((x, i) => i < 20 ? x : "water-energy");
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
  check("AI plays a full game with Mega Celebrations cards without crashing",
    steps < 400, `steps=${steps} phase=${g.phase} turn=${g.turnCount}`);
}

Math.random = realRandom;
console.log(failures === 0 ? "\nAll Mega Celebrations checks passed." : `\n${failures} FAILURES`);
process.exit(failures ? 1 : 0);
