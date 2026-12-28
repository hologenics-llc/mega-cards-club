// Starter-deck Ability/effect regression harness: every Ability and
// signature attack in the three Kanto-trio starters, resolved through
// the real engine paths (doAttack / useAbility / playBasic / evolve /
// retreatCostOf) — not helper functions.
// Run: node scripts/test-starters.mjs
import { execSync } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const tmp = mkdtempSync(join(tmpdir(), "mcc-starters-"));
execSync(`npx tsc src/game/cards.ts src/game/engine.ts --outDir ${tmp} --module commonjs --target es2022 --moduleResolution node --skipLibCheck --esModuleInterop`, { cwd: root, stdio: "pipe" });
const require = createRequire(import.meta.url);
const cards = require(join(tmp, "cards.js"));
const engine = require(join(tmp, "engine.js"));

let failures = 0;
const check = (name, cond, extra = "") => { console.log(`${cond ? "PASS" : "FAIL"} ${name}${extra ? " — " + extra : ""}`); if (!cond) failures++; };

const filler = (ids, energy = "water-energy") => { const d = [...ids]; while (d.length < 60) d.push(energy); return d.slice(0, 60); };
const mk = (uid, cardId) => ({ uid, stack: [{ uid, cardId }], energy: [], tool: null, damage: 0, statuses: [], statusTurn: {}, playedTurn: 0, evolvedTurn: 0, abilityUsedTurn: 0, cooldownAttack: "", cooldownUntilTurn: 0, shield: 0, shieldUntilTurn: 0, cantRetreatUntilTurn: 0, inkLockUntilTurn: 0, reloadUsedTurn: 0, punchBonusUntilTurn: 0 });
const en = (uid, cardId) => ({ uid, cardId });

// Fresh duel, player to move on turn 3 (past first-turn restrictions),
// with fully controlled boards. oppBench: array of cardIds.
function board({ active, bench = [], oppActive = "snorlax", oppBench = ["snorlax"], hand = [], deckTop = [] }) {
  let g = engine.createGame(
    filler(["squirtle", "squirtle", "squirtle", "squirtle"]),
    filler(["snorlax", "snorlax", "snorlax", "snorlax"]),
    "AI", 2, { firstPlayer: 0 });
  const basics = g.players[0].hand.filter((c) => cards.cardDef(c.cardId).sub === "Basic");
  g = engine.confirmSetup(g, basics[0].uid, []);
  g.turnCount = 3; g.turn = 0; g.phase = "main";
  g.players[0].active = mk("me-active", active);
  g.players[0].bench = bench.map((id, i) => mk(`me-bench-${i}`, id));
  g.players[0].hand = hand.map((id, i) => en(`me-hand-${i}`, id));
  if (deckTop.length) g.players[0].deck = [...deckTop.map((id, i) => en(`me-deck-${i}`, id)), ...g.players[0].deck];
  g.players[1].active = mk("opp-active", oppActive);
  g.players[1].bench = oppBench.map((id, i) => mk(`opp-bench-${i}`, id));
  return g;
}
const give = (ip, ...ids) => { ids.forEach((id, i) => ip.energy.push(en(`${ip.uid}-e${i}`, id))); };
const logHas = (g, s) => g.log.some((l) => l.includes(s));

// ================= Blastoise starter =================
// Gushing Pump: +30 ONLY to Bench damage an attack already does.
{
  // Splatter (damageAnyOpponent) into Bench: 10 -> 40
  let g = board({ active: "squirtle", bench: ["blastoise"] });
  give(g.players[0].active, "water-energy");
  g = engine.doAttack(g, 0, 0, { targetUid: "opp-bench-0" });
  check("Gushing: Splatter bench 10->40", g.players[1].bench[0].damage === 40, `dmg=${g.players[1].bench[0].damage}`);
  check("Gushing: log explains boost", logHas(g, "Gushing Pump added 30"));
}
{
  // Splatter into Active: no boost (10 only)
  let g = board({ active: "squirtle", bench: ["blastoise"] });
  give(g.players[0].active, "water-energy");
  g = engine.doAttack(g, 0, 0, { targetUid: "opp-active" });
  check("Gushing: Splatter active stays 10", g.players[1].active.damage === 10, `dmg=${g.players[1].active.damage}`);
}
{
  // Jetting Blow (benchDamage): Active 120, Bench 50 -> 80
  let g = board({ active: "mega-starmie-ex", bench: ["blastoise"] });
  give(g.players[0].active, "water-energy");
  g = engine.doAttack(g, 0, 0, { targetUid: "opp-bench-0" });
  check("Gushing: Jetting Blow bench 50->80", g.players[1].bench[0].damage === 80, `dmg=${g.players[1].bench[0].damage}`);
  check("Jetting Blow active 120", g.players[1].active.damage === 120, `dmg=${g.players[1].active.damage}`);
}
{
  // Chilling Wings (eachBenchDamage): Active 20, each Bench 20 -> 50, Asleep
  let g = board({ active: "frosmoth", bench: ["blastoise"], oppBench: ["snorlax", "snorlax"] });
  give(g.players[0].active, "water-energy");
  g = engine.doAttack(g, 0, 0, {});
  check("Gushing: Chilling Wings each bench 20->50",
    g.players[1].bench.every((b) => b.damage === 50), JSON.stringify(g.players[1].bench.map((b) => b.damage)));
  // Asleep may wake on the between-turns coin flip; the log proves it applied.
  check("Chilling Wings active 20 + Asleep applied",
    g.players[1].active.damage === 20 && logHas(g, "now Asleep"));
}
{
  // Heavy Splash (Blastoise itself, Active-only): NO splash granted,
  // and the log must say why so the player isn't confused.
  let g = board({ active: "blastoise", bench: ["squirtle"] });
  give(g.players[0].active, "water-energy", "water-energy", "water-energy");
  g = engine.doAttack(g, 0, 0, {});
  check("Gushing: Heavy Splash grants no splash", g.players[1].bench[0].damage === 0 && g.players[1].active.damage === 140,
    `active=${g.players[1].active.damage} bench=${g.players[1].bench[0].damage}`);
  check("Gushing: log clarifies no Bench damage to boost", logHas(g, "no Bench damage"));
}
{
  // No Blastoise: Jetting Blow bench stays 50. Two Blastoise: still +30 once.
  let g = board({ active: "mega-starmie-ex", bench: ["squirtle"] });
  give(g.players[0].active, "water-energy");
  g = engine.doAttack(g, 0, 0, { targetUid: "opp-bench-0" });
  check("No Blastoise: Jetting bench 50", g.players[1].bench[0].damage === 50);
  let g2 = board({ active: "mega-starmie-ex", bench: ["blastoise", "blastoise"] });
  give(g2.players[0].active, "water-energy");
  g2 = engine.doAttack(g2, 0, 0, { targetUid: "opp-bench-0" });
  check("Two Blastoise: no stacking (80)", g2.players[1].bench[0].damage === 80, `dmg=${g2.players[1].bench[0].damage}`);
}
{
  // Non-Water attacker with Blastoise in play: no boost.
  // (Meowth ex Tuck Tail is Active-only; use Fezandipiti Cruel Arrow snipe.)
  let g = board({ active: "rayquaza", bench: ["blastoise"] });
  give(g.players[0].active, "water-energy", "water-energy", "water-energy");
  g = engine.doAttack(g, 0, 0, { targetUid: "opp-bench-0" });
  check("Gushing: non-Water snipe unboosted (100)", g.players[1].bench[0].damage === 100, `dmg=${g.players[1].bench[0].damage}`);
}
{
  // Bubble Beam: 50 to Active (coin flip Paralyzed either way is fine)
  let g = board({ active: "wartortle", bench: ["blastoise"] });
  give(g.players[0].active, "water-energy", "water-energy");
  g = engine.doAttack(g, 0, 0, {});
  check("Bubble Beam 50 active, no splash", g.players[1].active.damage === 50 && g.players[1].bench[0].damage === 0);
}
{
  // Mantine Call for Family: player-chosen Basics to Bench
  let g = board({ active: "mantine", deckTop: ["squirtle", "staryu", "water-energy"] });
  give(g.players[0].active, "water-energy");
  g = engine.doAttack(g, 0, 0, { cardIds: ["squirtle", "staryu"] });
  const names = g.players[0].bench.map((b) => engine.nameOf(b));
  check("Call for Family benches chosen Basics", names.includes("Squirtle") && names.includes("Staryu"), names.join(","));
}
{
  // Meowth ex Last-Ditch Catch: play to Bench, search Supporter to hand
  let g = board({ active: "squirtle", hand: ["meowth-ex"], deckTop: ["lillie", "water-energy"] });
  const handBefore = g.players[0].hand.length;
  g = engine.playBasic(g, 0, "me-hand-0", { cardId: "lillie" });
  check("Last-Ditch Catch searches Supporter",
    g.players[0].bench.some((b) => engine.nameOf(b) === "Meowth ex") &&
    g.players[0].hand.some((c) => c.cardId === "lillie") &&
    g.players[0].hand.length === handBefore, // -Meowth +Lillie
    JSON.stringify(g.players[0].hand.map((c) => c.cardId)));
}
{
  // Snom Hide / Dunsparce Gnaw resolve without error (coin either way)
  let g = board({ active: "snom" });
  give(g.players[0].active, "water-energy");
  g = engine.doAttack(g, 0, 0, {});
  check("Snom Hide resolves, turn passes", g.turn === 1 || g.phase !== "main");
  let g2 = board({ active: "dunsparce" });
  give(g2.players[0].active, "water-energy");
  g2 = engine.doAttack(g2, 0, 0, {});
  check("Dunsparce Gnaw 10", g2.players[1].active.damage === 10);
}

// ================= Charizard Y starter =================
{
  // Explosion Y: 280 to chosen Bench, discard 3 Energy
  let g = board({ active: "mega-charizard-y-ex" });
  give(g.players[0].active, "fire-energy", "fire-energy", "fire-energy");
  g = engine.doAttack(g, 0, 0, { targetUid: "opp-bench-0" });
  check("Explosion Y bench 280 + discard 3",
    (g.players[1].bench[0]?.damage ?? 999) >= 280 && g.players[0].active.energy.length === 0,
    `bench=${g.players[1].bench[0]?.damage} energy=${g.players[0].active.energy.length}`);
}
{
  // Oricorio ex Excited Turbo: needs Fire Mega ex in play; attaches
  // Basic Fire from hand to Benched Fire, as often as you like.
  let g = board({ active: "charmander", bench: ["oricorio-ex", "mega-charizard-y-ex", "magmar"],
    hand: ["fire-energy", "fire-energy"] });
  const oricorio = g.players[0].bench[0];
  check("Excited Turbo usable with Fire Mega ex", engine.abilityUsable(g, 0, oricorio));
  g = engine.useAbility(g, 0, oricorio.uid, { targetUid: "me-bench-2" });
  check("Excited Turbo attaches to chosen Benched Fire",
    g.players[0].bench[2].energy.length === 1 && g.players[0].hand.length === 1);
  g = engine.useAbility(g, 0, oricorio.uid, { targetUid: "me-bench-2" });
  check("Excited Turbo as-often (2nd use same turn)",
    g.players[0].bench[2].energy.length === 2 && g.players[0].hand.length === 0);
  // Without a Fire Mega ex in play it must NOT be usable.
  const g2 = board({ active: "charmander", bench: ["oricorio-ex", "magmar"], hand: ["fire-energy"] });
  check("Excited Turbo locked without Fire Mega ex", !engine.abilityUsable(g2, 0, g2.players[0].bench[0]));
}
{
  // Volcanion Singe burns; Backfire returns 2 Fire to hand
  let g = board({ active: "volcanion" });
  give(g.players[0].active, "fire-energy");
  g = engine.doAttack(g, 0, 0, {});
  // Burn may cure on the between-turns coin flip; log proves it applied.
  check("Singe burns Active", g.players[1].active.statuses.includes("Burned") || logHas(g, "Burned"));
  let g2 = board({ active: "volcanion" });
  give(g2.players[0].active, "fire-energy", "fire-energy", "fire-energy");
  g2 = engine.doAttack(g2, 0, 1, {});
  check("Backfire 130 + 2 Fire to hand",
    g2.players[1].active.damage === 130 && g2.players[0].active.energy.length === 1 &&
    g2.players[0].hand.filter((c) => c.cardId === "fire-energy").length === 2,
    `dmg=${g2.players[1].active.damage} attached=${g2.players[0].active.energy.length} hand=${g2.players[0].hand.length}`);
}
{
  // Magmortar Buddy Boost: Fire from hand onto Magmortar (starter has
  // no Electivire / Lightning Energy — Fire half must still work)
  let g = board({ active: "charmander", bench: ["magmortar"], hand: ["fire-energy"] });
  const mag = g.players[0].bench[0];
  check("Buddy Boost usable", engine.abilityUsable(g, 0, mag));
  g = engine.useAbility(g, 0, mag.uid, { targetUid: mag.uid, secondaryUid: "__skip" });
  check("Buddy Boost attaches Fire to Magmortar",
    g.players[0].bench[0].energy.length === 1 && g.players[0].hand.length === 0);
  check("Buddy Boost once per turn", !engine.abilityUsable(g, 0, g.players[0].bench[0]));
}
{
  // Charmander Agile: no Retreat Cost with no Energy; normal with Energy
  const g = board({ active: "charmander", bench: ["magmar"] });
  check("Agile free retreat (no Energy)", engine.retreatCostOf(g, 0, g.players[0].active) === 0);
  give(g.players[0].active, "fire-energy");
  check("Agile normal retreat (with Energy)", engine.retreatCostOf(g, 0, g.players[0].active) === 2);
}
{
  // Magmar Gather Strength: chosen Basic Energy to hand
  let g = board({ active: "magmar", deckTop: ["fire-energy", "fire-energy", "charmander"] });
  give(g.players[0].active, "fire-energy");
  g = engine.doAttack(g, 0, 0, { cardIds: ["fire-energy", "fire-energy"] });
  check("Gather Strength takes 2 Energy", g.players[0].hand.filter((c) => c.cardId === "fire-energy").length === 2);
}

// ================= Venusaur starter =================
{
  // Mega Venusaur ex Solar Transfer: move Basic Grass between Pokémon, as often
  let g = board({ active: "mega-venusaur-ex", bench: ["bulbasaur"] });
  give(g.players[0].bench[0], "grass-energy");
  const venusaur = g.players[0].active;
  check("Solar Transfer usable", engine.abilityUsable(g, 0, venusaur));
  g = engine.useAbility(g, 0, venusaur.uid, { targetUid: "me-bench-0", secondaryUid: "me-active" });
  check("Solar Transfer moves Grass bench->active",
    g.players[0].active.energy.length === 1 && g.players[0].bench[0].energy.length === 0);
  g = engine.useAbility(g, 0, venusaur.uid, { targetUid: "me-active", secondaryUid: "me-bench-0" });
  check("Solar Transfer as-often (move back)", g.players[0].bench[0].energy.length === 1);
}
{
  // Jungle Dump: 240 + heal 30 self
  let g = board({ active: "mega-venusaur-ex", oppActive: "mega-starmie-ex" });
  g.players[0].active.damage = 100;
  give(g.players[0].active, "grass-energy", "grass-energy", "grass-energy", "grass-energy");
  g = engine.doAttack(g, 0, 0, {});
  check("Jungle Dump 240 + heal 30",
    g.players[1].active.damage === 240 && g.players[0].active.damage === 70,
    `opp=${g.players[1].active.damage} self=${g.players[0].active.damage}`);
}
{
  // Ogerpon ex Teal Dance: attach Grass to self + draw; Myriad scaling
  let g = board({ active: "ogerpon-ex", hand: ["grass-energy"], deckTop: ["bulbasaur"] });
  const ogerpon = g.players[0].active;
  check("Teal Dance usable", engine.abilityUsable(g, 0, ogerpon));
  g = engine.useAbility(g, 0, ogerpon.uid, {});
  check("Teal Dance attaches + draws",
    g.players[0].active.energy.length === 1 && g.players[0].hand.some((c) => c.cardId === "bulbasaur"));
  check("Teal Dance once per turn", !engine.abilityUsable(g, 0, g.players[0].active));
  let g2 = board({ active: "ogerpon-ex" });
  give(g2.players[0].active, "grass-energy", "grass-energy", "grass-energy");
  give(g2.players[1].active, "water-energy");
  g2 = engine.doAttack(g2, 0, 0, {});
  check("Myriad Leaf Shower 30+30x4=150", g2.players[1].active.damage === 150, `dmg=${g2.players[1].active.damage}`);
}
{
  // Shaymin Flower Curtain: prevents Bench damage to non-Rule-Box;
  // Rule Box (ex) Bench still takes it; Active unaffected.
  let g = board({ active: "mega-starmie-ex", oppActive: "snorlax", oppBench: ["shaymin", "bulbasaur"] });
  // opponent has Shaymin on Bench protecting their Bench
  give(g.players[0].active, "water-energy");
  g = engine.doAttack(g, 0, 0, { targetUid: "opp-bench-1" });
  check("Flower Curtain prevents bench damage (non-Rule-Box)",
    g.players[1].bench[1].damage === 0 && logHas(g, "Flower Curtain"), `dmg=${g.players[1].bench[1].damage}`);
  let g2 = board({ active: "mega-starmie-ex", oppBench: ["shaymin", "meowth-ex"] });
  give(g2.players[0].active, "water-energy");
  g2 = engine.doAttack(g2, 0, 0, { targetUid: "opp-bench-1" });
  check("Flower Curtain does not protect Rule Box", g2.players[1].bench[1].damage === 50,
    `dmg=${g2.players[1].bench[1].damage}`);
}
{
  // Tropius Curative Bower: Grass-attached Pokémon can't be Confused.
  // Attacker Bulbasaur Bind Down is retreat-lock, so use a Confuse
  // source: Haunter has none here; use status via engine path —
  // Mega Gengar ex? Simpler: verify cure on evolve/play check path by
  // setting Confused + Grass, then using any Ability (cureConfusionCheck).
  let g = board({ active: "ogerpon-ex", bench: ["tropius", "bulbasaur"], hand: ["grass-energy"] });
  g.players[0].bench[1].statuses = ["Confused"];
  give(g.players[0].bench[1], "grass-energy");
  g = engine.useAbility(g, 0, g.players[0].active.uid, {});
  check("Curative Bower cures Confusion (Grass attached)",
    !g.players[0].bench[1].statuses.includes("Confused"));
}
{
  // Leafeon Leaflet Blessings: attach Grass from hand to Bench + heal all
  let g = board({ active: "leafeon", bench: ["bulbasaur"], hand: ["grass-energy"] });
  g.players[0].bench[0].damage = 60;
  give(g.players[0].active, "grass-energy");
  g = engine.doAttack(g, 0, 0, { targetUid: "me-bench-0" });
  check("Leaflet Blessings attaches + full heal",
    g.players[0].bench[0].energy.length === 1 && g.players[0].bench[0].damage === 0,
    `energy=${g.players[0].bench[0].energy.length} dmg=${g.players[0].bench[0].damage}`);
}
{
  // Eevee Boosted Evolution: Active Eevee evolves turn 1 / turn played
  let g = board({ active: "eevee", hand: ["leafeon"] });
  g.turnCount = 1;
  check("Boosted Evolution allows turn-1 evolve (Active)",
    engine.canEvolveNow(g, 0, g.players[0].active, "leafeon"));
  g = engine.evolve(g, 0, "me-hand-0", "me-active", {});
  check("Eevee evolves into Leafeon turn 1", engine.nameOf(g.players[0].active) === "Leafeon");
  const g2 = board({ active: "bulbasaur", bench: ["eevee"] });
  g2.turnCount = 1;
  check("Boosted Evolution does not apply on Bench",
    !engine.canEvolveNow(g2, 0, g2.players[0].bench[0], "leafeon"));
}
{
  // Bulbasaur Bind Down: 10 + can't retreat next turn
  let g = board({ active: "bulbasaur", oppBench: ["snorlax"] });
  give(g.players[0].active, "grass-energy");
  g = engine.doAttack(g, 0, 0, {});
  check("Bind Down 10 + retreat lock",
    g.players[1].active.damage === 10 && g.players[1].active.cantRetreatUntilTurn >= g.turnCount,
    `dmg=${g.players[1].active.damage} lockUntil=${g.players[1].active.cantRetreatUntilTurn} turn=${g.turnCount}`);
}

// ================= Rare Candy (all lines) =================
// Regression: hardcoded Stage2->Basic map missed Blastoise/Charizard Y/
// Alakazam/Garganacl/Coalossal/Flygon. Chain now derived from data.
{
  const lines = [
    ["squirtle", "blastoise", "Blastoise"], ["charmander", "mega-charizard-y-ex", "Mega Charizard Y ex"],
    ["charmander", "mega-charizard-x-ex", "Mega Charizard X ex"], ["bulbasaur", "mega-venusaur-ex", "Mega Venusaur ex"],
    ["ralts", "mega-gardevoir-ex", "Mega Gardevoir ex"], ["ralts", "gardevoir-ex", "Gardevoir ex"],
    ["abra", "alakazam", "Alakazam"], ["nacli", "garganacl", "Garganacl"],
    ["rolycoly", "coalossal", "Coalossal"], ["trapinch", "flygon", "Flygon"],
    ["totodile", "mega-feraligatr-ex", "Mega Feraligatr ex"], ["pidgey", "pidgeot-ex", "Pidgeot ex"],
    ["gastly", "mega-gengar-ex", "Mega Gengar ex"], ["froakie", "mega-greninja-ex", "Mega Greninja ex"],
    ["dreepy", "dragapult-ex", "Dragapult ex"],
  ];
  for (const [basic, stage2, name] of lines) {
    let g = board({ active: basic, hand: ["rare-candy", stage2] });
    const targets = engine.rareCandyTargets(g, 0);
    check(`Rare Candy target ${basic}->${name}`, targets.length === 1);
    g = engine.playTrainer(g, 0, "me-hand-0", { targetUid: "me-active", secondaryUid: "me-hand-1" });
    check(`Rare Candy evolves ${basic}->${name}`, engine.nameOf(g.players[0].active) === name,
      g.log[g.log.length - 1]);
  }
  // Every Stage 2 in pool resolves to a Basic name
  const unresolved = cards.CARDS.filter((d) => d.sub === "Stage 2" && !engine.stage2BasicName(d));
  check("All Stage 2 chains resolve", unresolved.length === 0, unresolved.map((d) => d.name).join(","));
  // Both Charizards in hand = two options for one Charmander
  const g2 = board({ active: "charmander", hand: ["rare-candy", "mega-charizard-x-ex", "mega-charizard-y-ex"] });
  check("Rare Candy offers X and Y", engine.rareCandyTargets(g2, 0).length === 2);
}
{
  // Block reasons, specific not generic
  let g = board({ active: "squirtle", hand: ["rare-candy", "blastoise"] });
  g.turnCount = 1;
  check("Rare Candy first-turn reason", (engine.rareCandyBlockReason(g, 0) ?? "").includes("first turn"));
  g = board({ active: "squirtle", hand: ["rare-candy"] });
  check("Rare Candy no-Stage2 reason", (engine.rareCandyBlockReason(g, 0) ?? "").includes("No Stage 2"));
  g = board({ active: "squirtle", hand: ["rare-candy", "alakazam"] });
  check("Rare Candy mismatch reason", (engine.rareCandyBlockReason(g, 0) ?? "").includes("Alakazam needs Abra"));
  g = board({ active: "squirtle", hand: ["rare-candy", "blastoise"] });
  g.players[0].active.playedTurn = g.turnCount;
  check("Rare Candy played-this-turn reason", (engine.rareCandyBlockReason(g, 0) ?? "").includes("played this turn"));
  check("Rare Candy no targets when played this turn", engine.rareCandyTargets(g, 0).length === 0);
  // Legal: no block reason
  g = board({ active: "squirtle", hand: ["rare-candy", "blastoise"] });
  check("Rare Candy legal has no block reason", engine.rareCandyBlockReason(g, 0) === null);
}

console.log(failures ? `\n${failures} FAILURE(S)` : "\nALL PASS");
process.exit(failures ? 1 : 0);
