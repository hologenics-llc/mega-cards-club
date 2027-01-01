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

const filler = (ids, reagent = "aelder-0367") => { const d = [...ids]; while (d.length < 60) d.push(reagent); return d.slice(0, 60); };
const mk = (uid, cardId) => ({ uid, stack: [{ uid, cardId }], reagent: [], gear: null, damage: 0, statuses: [], statusTurn: {}, playedTurn: 0, evolvedTurn: 0, abilityUsedTurn: 0, cooldownAttack: "", cooldownUntilTurn: 0, shield: 0, shieldUntilTurn: 0, cantRetreatUntilTurn: 0, inkLockUntilTurn: 0, reloadUsedTurn: 0, punchBonusUntilTurn: 0 });
const en = (uid, cardId) => ({ uid, cardId });

// Fresh duel, player to move on turn 3 (past first-turn restrictions),
// with fully controlled boards. oppBench: array of cardIds.
function board({ active, bench = [], oppActive = "aelder-0061", oppBench = ["aelder-0061"], hand = [], deckTop = [] }) {
  let g = engine.createGame(
    filler(["aelder-0062", "aelder-0062", "aelder-0062", "aelder-0062"]),
    filler(["aelder-0061", "aelder-0061", "aelder-0061", "aelder-0061"]),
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
const give = (ip, ...ids) => { ids.forEach((id, i) => ip.reagent.push(en(`${ip.uid}-e${i}`, id))); };
const logHas = (g, s) => g.log.some((l) => l.includes(s));

// ================= Deep Sea Serpent starter =================
// Gushing Pump: +30 ONLY to Bench damage an attack already does.
{
  // Splatter (damageAnyOpponent) into Bench: 10 -> 40
  let g = board({ active: "aelder-0062", bench: ["aelder-0064"] });
  give(g.players[0].active, "aelder-0367");
  g = engine.doAttack(g, 0, 0, { targetUid: "opp-bench-0" });
  check("Gushing: Splatter bench 10->40", g.players[1].bench[0].damage === 40, `dmg=${g.players[1].bench[0].damage}`);
  check("Gushing: log explains boost", logHas(g, "Gushing Pump added 30"));
}
{
  // Splatter into Active: no boost (10 only)
  let g = board({ active: "aelder-0062", bench: ["aelder-0064"] });
  give(g.players[0].active, "aelder-0367");
  g = engine.doAttack(g, 0, 0, { targetUid: "opp-active" });
  check("Gushing: Splatter active stays 10", g.players[1].active.damage === 10, `dmg=${g.players[1].active.damage}`);
}
{
  // Jetting Blow (benchDamage): Active 120, Bench 50 -> 80
  let g = board({ active: "aelder-0054", bench: ["aelder-0064"] });
  give(g.players[0].active, "aelder-0367");
  g = engine.doAttack(g, 0, 0, { targetUid: "opp-bench-0" });
  check("Gushing: Jetting Blow bench 50->80", g.players[1].bench[0].damage === 80, `dmg=${g.players[1].bench[0].damage}`);
  check("Jetting Blow active 120", g.players[1].active.damage === 120, `dmg=${g.players[1].active.damage}`);
}
{
  // Chilling Wings (eachBenchDamage): Active 20, each Bench 20 -> 50, Asleep
  let g = board({ active: "aelder-0095", bench: ["aelder-0064"], oppBench: ["aelder-0061", "aelder-0061"] });
  give(g.players[0].active, "aelder-0367");
  g = engine.doAttack(g, 0, 0, {});
  check("Gushing: Chilling Wings each bench 20->50",
    g.players[1].bench.every((b) => b.damage === 50), JSON.stringify(g.players[1].bench.map((b) => b.damage)));
  // Asleep may wake on the between-turns coin flip; the log proves it applied.
  check("Chilling Wings active 20 + Asleep applied",
    g.players[1].active.damage === 20 && logHas(g, "now Asleep"));
}
{
  // Heavy Splash (Deep Sea Serpent itself, Active-only): NO splash granted,
  // and the log must say why so the player isn't confused.
  let g = board({ active: "aelder-0064", bench: ["aelder-0062"] });
  give(g.players[0].active, "aelder-0367", "aelder-0367", "aelder-0367");
  g = engine.doAttack(g, 0, 0, {});
  check("Gushing: Heavy Splash grants no splash", g.players[1].bench[0].damage === 0 && g.players[1].active.damage === 140,
    `active=${g.players[1].active.damage} bench=${g.players[1].bench[0].damage}`);
  check("Gushing: log clarifies no Bench damage to boost", logHas(g, "no Bench damage"));
}
{
  // No Deep Sea Serpent: Jetting Blow bench stays 50. Two Deep Sea Serpent: still +30 once.
  let g = board({ active: "aelder-0054", bench: ["aelder-0062"] });
  give(g.players[0].active, "aelder-0367");
  g = engine.doAttack(g, 0, 0, { targetUid: "opp-bench-0" });
  check("No Deep Sea Serpent: Jetting bench 50", g.players[1].bench[0].damage === 50);
  let g2 = board({ active: "aelder-0054", bench: ["aelder-0064", "aelder-0064"] });
  give(g2.players[0].active, "aelder-0367");
  g2 = engine.doAttack(g2, 0, 0, { targetUid: "opp-bench-0" });
  check("Two Deep Sea Serpent: no stacking (80)", g2.players[1].bench[0].damage === 80, `dmg=${g2.players[1].bench[0].damage}`);
}
{
  // Non-Water attacker with Deep Sea Serpent in play: no boost.
  // (One-Eyed Tom, Alley Alpha Tuck Tail is Active-only; use Fezandipiti Cruel Arrow snipe.)
  let g = board({ active: "aelder-0035", bench: ["aelder-0064"] });
  give(g.players[0].active, "aelder-0367", "aelder-0367", "aelder-0367");
  g = engine.doAttack(g, 0, 0, { targetUid: "opp-bench-0" });
  check("Gushing: non-Water snipe unboosted (100)", g.players[1].bench[0].damage === 100, `dmg=${g.players[1].bench[0].damage}`);
}
{
  // Bubble Beam: 50 to Active (coin flip Paralyzed either way is fine)
  let g = board({ active: "aelder-0063", bench: ["aelder-0064"] });
  give(g.players[0].active, "aelder-0367", "aelder-0367");
  g = engine.doAttack(g, 0, 0, {});
  check("Bubble Beam 50 active, no splash", g.players[1].active.damage === 50 && g.players[1].bench[0].damage === 0);
}
{
  // Tide Ray Call of the Shoal: player-chosen Basics to Bench
  let g = board({ active: "aelder-0055", deckTop: ["aelder-0062", "aelder-0053", "aelder-0367"] });
  give(g.players[0].active, "aelder-0367");
  g = engine.doAttack(g, 0, 0, { cardIds: ["aelder-0062", "aelder-0053"] });
  const names = g.players[0].bench.map((b) => engine.nameOf(b));
  check("Call of the Shoal benches chosen Basics", names.includes("River Serpent Fry") && names.includes("Lesser Gazer"), names.join(","));
}
{
  // One-Eyed Tom, Alley Alpha Last-Ditch Catch: play to Bench, search Patron to hand
  let g = board({ active: "aelder-0062", hand: ["aelder-0056"], deckTop: ["aelder-0210", "aelder-0367"] });
  const handBefore = g.players[0].hand.length;
  g = engine.playBasic(g, 0, "me-hand-0", { cardId: "aelder-0210" });
  check("Last-Ditch Catch searches Patron",
    g.players[0].bench.some((b) => engine.nameOf(b) === "One-Eyed Tom, Alley Alpha") &&
    g.players[0].hand.some((c) => c.cardId === "aelder-0210") &&
    g.players[0].hand.length === handBefore, // -Alley Cat +Lillie
    JSON.stringify(g.players[0].hand.map((c) => c.cardId)));
}
{
  // Rime Grub Hide / Cave Burrower Gnaw resolve without error (coin either way)
  let g = board({ active: "aelder-0094" });
  give(g.players[0].active, "aelder-0367");
  g = engine.doAttack(g, 0, 0, {});
  check("Rime Grub Hide resolves, turn passes", g.turn === 1 || g.phase !== "main");
  let g2 = board({ active: "aelder-0038" });
  give(g2.players[0].active, "aelder-0367");
  g2 = engine.doAttack(g2, 0, 0, {});
  check("Cave Burrower Gnaw 10", g2.players[1].active.damage === 10);
}

// ================= Greater Dragon Y starter =================
{
  // Explosion Y: 280 to chosen Bench, discard 3 Reagent
  let g = board({ active: "aelder-0021" });
  give(g.players[0].active, "aelder-0366", "aelder-0366", "aelder-0366");
  g = engine.doAttack(g, 0, 0, { targetUid: "opp-bench-0" });
  check("Explosion Y bench 280 + discard 3",
    (g.players[1].bench[0]?.damage ?? 999) >= 280 && g.players[0].active.reagent.length === 0,
    `bench=${g.players[1].bench[0]?.damage} reagent=${g.players[0].active.reagent.length}`);
}
{
  // Phoenix Dancer Alpha Excited Turbo: needs Ember Ascended Alpha in play; attaches
  // Basic Fire from hand to Benched Fire, as often as you like.
  let g = board({ active: "aelder-0018", bench: ["aelder-0022", "aelder-0021", "aelder-0024"],
    hand: ["aelder-0366", "aelder-0366"] });
  const oricorio = g.players[0].bench[0];
  check("Excited Turbo usable with Ember Ascended Alpha", engine.abilityUsable(g, 0, oricorio));
  g = engine.useAbility(g, 0, oricorio.uid, { targetUid: "me-bench-2" });
  check("Excited Turbo attaches to chosen Benched Fire",
    g.players[0].bench[2].reagent.length === 1 && g.players[0].hand.length === 1);
  g = engine.useAbility(g, 0, oricorio.uid, { targetUid: "me-bench-2" });
  check("Excited Turbo as-often (2nd use same turn)",
    g.players[0].bench[2].reagent.length === 2 && g.players[0].hand.length === 0);
  // Without a Ember Ascended Alpha in play it must NOT be usable.
  const g2 = board({ active: "aelder-0018", bench: ["aelder-0022", "aelder-0024"], hand: ["aelder-0366"] });
  check("Excited Turbo locked without Ember Ascended Alpha", !engine.abilityUsable(g2, 0, g2.players[0].bench[0]));
}
{
  // Steam Beast of the Emberdeep Singe burns; Backfire returns 2 Fire to hand
  let g = board({ active: "aelder-0023" });
  give(g.players[0].active, "aelder-0366");
  g = engine.doAttack(g, 0, 0, {});
  // Burn may cure on the between-turns coin flip; log proves it applied.
  check("Singe burns Active", g.players[1].active.statuses.includes("Burned") || logHas(g, "Burned"));
  let g2 = board({ active: "aelder-0023" });
  give(g2.players[0].active, "aelder-0366", "aelder-0366", "aelder-0366");
  g2 = engine.doAttack(g2, 0, 1, {});
  check("Backfire 130 + 2 Fire to hand",
    g2.players[1].active.damage === 130 && g2.players[0].active.reagent.length === 1 &&
    g2.players[0].hand.filter((c) => c.cardId === "aelder-0366").length === 2,
    `dmg=${g2.players[1].active.damage} attached=${g2.players[0].active.reagent.length} hand=${g2.players[0].hand.length}`);
}
{
  // Magma Elemental Buddy Boost: Fire from hand onto Magma Elemental (starter has
  // no Storm Ogre Elder / Storm Reagent — Fire half must still work)
  let g = board({ active: "aelder-0018", bench: ["aelder-0025"], hand: ["aelder-0366"] });
  const mag = g.players[0].bench[0];
  check("Buddy Boost usable", engine.abilityUsable(g, 0, mag));
  g = engine.useAbility(g, 0, mag.uid, { targetUid: mag.uid, secondaryUid: "__skip" });
  check("Buddy Boost attaches Fire to Magma Elemental",
    g.players[0].bench[0].reagent.length === 1 && g.players[0].hand.length === 0);
  check("Buddy Boost once per turn", !engine.abilityUsable(g, 0, g.players[0].bench[0]));
}
{
  // Drake Agile: no Retreat Cost with no Reagent; normal with Reagent
  const g = board({ active: "aelder-0018", bench: ["aelder-0024"] });
  check("Agile free retreat (no Reagent)", engine.retreatCostOf(g, 0, g.players[0].active) === 0);
  give(g.players[0].active, "aelder-0366");
  check("Agile normal retreat (with Reagent)", engine.retreatCostOf(g, 0, g.players[0].active) === 2);
}
{
  // Lava Lizard Gather Strength: chosen Basic Reagent to hand
  let g = board({ active: "aelder-0024", deckTop: ["aelder-0366", "aelder-0366", "aelder-0018"] });
  give(g.players[0].active, "aelder-0366");
  g = engine.doAttack(g, 0, 0, { cardIds: ["aelder-0366", "aelder-0366"] });
  check("Gather Strength takes 2 Reagent", g.players[0].hand.filter((c) => c.cardId === "aelder-0366").length === 2);
}

// ================= Venusaur starter =================
{
  // Elder Reaper Sapflow: move Basic Wild between creature, as often
  let g = board({ active: "aelder-0030", bench: ["aelder-0028"] });
  give(g.players[0].bench[0], "aelder-0365");
  const venusaur = g.players[0].active;
  check("Sapflow usable", engine.abilityUsable(g, 0, venusaur));
  g = engine.useAbility(g, 0, venusaur.uid, { targetUid: "me-bench-0", secondaryUid: "me-active" });
  check("Sapflow moves Wild bench->active",
    g.players[0].active.reagent.length === 1 && g.players[0].bench[0].reagent.length === 0);
  g = engine.useAbility(g, 0, venusaur.uid, { targetUid: "me-active", secondaryUid: "me-bench-0" });
  check("Sapflow as-often (move back)", g.players[0].bench[0].reagent.length === 1);
}
{
  // Jungle Dump: 240 + heal 30 self
  let g = board({ active: "aelder-0030", oppActive: "aelder-0054" });
  g.players[0].active.damage = 100;
  give(g.players[0].active, "aelder-0365", "aelder-0365", "aelder-0365", "aelder-0365");
  g = engine.doAttack(g, 0, 0, {});
  check("Jungle Dump 240 + heal 30",
    g.players[1].active.damage === 240 && g.players[0].active.damage === 70,
    `opp=${g.players[1].active.damage} self=${g.players[0].active.damage}`);
}
{
  // Grove Warden Alpha Dance of the Grove: attach Wild to self + draw; Myriad scaling
  let g = board({ active: "aelder-0031", hand: ["aelder-0365"], deckTop: ["aelder-0028"] });
  const ogerpon = g.players[0].active;
  check("Dance of the Grove usable", engine.abilityUsable(g, 0, ogerpon));
  g = engine.useAbility(g, 0, ogerpon.uid, {});
  check("Dance of the Grove attaches + draws",
    g.players[0].active.reagent.length === 1 && g.players[0].hand.some((c) => c.cardId === "aelder-0028"));
  check("Dance of the Grove once per turn", !engine.abilityUsable(g, 0, g.players[0].active));
  let g2 = board({ active: "aelder-0031" });
  give(g2.players[0].active, "aelder-0365", "aelder-0365", "aelder-0365");
  give(g2.players[1].active, "aelder-0367");
  g2 = engine.doAttack(g2, 0, 0, {});
  check("Myriad Leaf Shower 30+30x4=150", g2.players[1].active.damage === 150, `dmg=${g2.players[1].active.damage}`);
}
{
  // Grove Sprite Petal Ward: prevents Bench damage to non-Rule-Box;
  // Rule Box (ex) Bench still takes it; Active unaffected.
  let g = board({ active: "aelder-0054", oppActive: "aelder-0061", oppBench: ["aelder-0032", "aelder-0028"] });
  // opponent has Grove Sprite on Bench protecting their Bench
  give(g.players[0].active, "aelder-0367");
  g = engine.doAttack(g, 0, 0, { targetUid: "opp-bench-1" });
  check("Petal Ward prevents bench damage (non-Rule-Box)",
    g.players[1].bench[1].damage === 0 && logHas(g, "Petal Ward"), `dmg=${g.players[1].bench[1].damage}`);
  let g2 = board({ active: "aelder-0054", oppBench: ["aelder-0032", "aelder-0056"] });
  give(g2.players[0].active, "aelder-0367");
  g2 = engine.doAttack(g2, 0, 0, { targetUid: "opp-bench-1" });
  check("Petal Ward does not protect Rule Box", g2.players[1].bench[1].damage === 50,
    `dmg=${g2.players[1].bench[1].damage}`);
}
{
  // Old Groveback Curative Bower: Wild-attached creature can't be Confused.
  // Attacker Corpser Sprout Bind Down is retreat-lock, so use a Confuse
  // source: Wraith has none here; use status via engine path —
  // Ancient Lich? Simpler: verify cure on evolve/play check path by
  // setting Confused + Wild, then using any Ability (cureConfusionCheck).
  let g = board({ active: "aelder-0031", bench: ["aelder-0033", "aelder-0028"], hand: ["aelder-0365"] });
  g.players[0].bench[1].statuses = ["Confused"];
  give(g.players[0].bench[1], "aelder-0365");
  g = engine.useAbility(g, 0, g.players[0].active.uid, {});
  check("Curative Bower cures Confusion (Wild attached)",
    !g.players[0].bench[1].statuses.includes("Confused"));
}
{
  // Leafmane Leaflet Blessings: attach Wild from hand to Bench + heal all
  let g = board({ active: "aelder-0034", bench: ["aelder-0028"], hand: ["aelder-0365"] });
  g.players[0].bench[0].damage = 60;
  give(g.players[0].active, "aelder-0365");
  g = engine.doAttack(g, 0, 0, { targetUid: "me-bench-0" });
  check("Leaflet Blessings attaches + full heal",
    g.players[0].bench[0].reagent.length === 1 && g.players[0].bench[0].damage === 0,
    `reagent=${g.players[0].bench[0].reagent.length} dmg=${g.players[0].bench[0].damage}`);
}
{
  // Wildwood Kit Boosted Evolution: Active Wildwood Kit evolves turn 1 / turn played
  let g = board({ active: "aelder-0045", hand: ["aelder-0034"] });
  g.turnCount = 1;
  check("Boosted Evolution allows turn-1 evolve (Active)",
    engine.canEvolveNow(g, 0, g.players[0].active, "aelder-0034"));
  g = engine.evolve(g, 0, "me-hand-0", "me-active", {});
  check("Wildwood Kit evolves into Leafmane turn 1", engine.nameOf(g.players[0].active) === "Leafmane");
  const g2 = board({ active: "aelder-0028", bench: ["aelder-0045"] });
  g2.turnCount = 1;
  check("Boosted Evolution does not apply on Bench",
    !engine.canEvolveNow(g2, 0, g2.players[0].bench[0], "aelder-0034"));
}
{
  // Corpser Sprout Bind Down: 10 + can't retreat next turn
  let g = board({ active: "aelder-0028", oppBench: ["aelder-0061"] });
  give(g.players[0].active, "aelder-0365");
  g = engine.doAttack(g, 0, 0, {});
  check("Bind Down 10 + retreat lock",
    g.players[1].active.damage === 10 && g.players[1].active.cantRetreatUntilTurn >= g.turnCount,
    `dmg=${g.players[1].active.damage} lockUntil=${g.players[1].active.cantRetreatUntilTurn} turn=${g.turnCount}`);
}

// ================= Elixir of Growth (all lines) =================
// Regression: hardcoded Stage2->Basic map missed Deep Sea Serpent/Greater Dragon Y/
// Archmage of Runemere/Elder Salt Golem/Elder Coal Golem/Sand Wyrm. Chain now derived from data.
{
  const lines = [
    ["aelder-0062", "aelder-0064", "Deep Sea Serpent"], ["aelder-0018", "aelder-0021", "Ancient Wyrm"],
    ["aelder-0018", "aelder-0020", "White Wyrm"], ["aelder-0028", "aelder-0030", "Elder Reaper"],
    ["aelder-0010", "aelder-0012", "Pixie Queen"], ["aelder-0010", "aelder-0013", "Pixie Courtier"],
    ["aelder-0097", "aelder-0099", "Archmage of Runemere"], ["aelder-0113", "aelder-0115", "Elder Salt Golem"],
    ["aelder-0116", "aelder-0118", "Elder Coal Golem"], ["aelder-0127", "aelder-0129", "Sand Wyrm"],
    ["aelder-0065", "aelder-0067", "Elder Alligator"], ["aelder-0040", "aelder-0042", "Harpy Queen"],
    ["aelder-0047", "aelder-0049", "Ancient Lich"], ["aelder-0050", "aelder-0052", "Serpentfolk Matriarch"],
    ["aelder-0058", "aelder-0060", "Skeletal Knight Commander"],
  ];
  for (const [basic, stage2, name] of lines) {
    let g = board({ active: basic, hand: ["aelder-0215", stage2] });
    const targets = engine.rareCandyTargets(g, 0);
    check(`Elixir of Growth target ${basic}->${name}`, targets.length === 1);
    g = engine.playAlly(g, 0, "me-hand-0", { targetUid: "me-active", secondaryUid: "me-hand-1" });
    check(`Elixir of Growth evolves ${basic}->${name}`, engine.nameOf(g.players[0].active) === name,
      g.log[g.log.length - 1]);
  }
  // Every Stage 2 in pool resolves to a Basic name
  const unresolved = cards.CARDS.filter((d) => d.sub === "Stage 2" && !engine.stage2BasicName(d));
  check("All Stage 2 chains resolve", unresolved.length === 0, unresolved.map((d) => d.name).join(","));
  // Both White Wyrms in hand = two options for one Drake
  const g2 = board({ active: "aelder-0018", hand: ["aelder-0215", "aelder-0020", "aelder-0021"] });
  check("Elixir of Growth offers X and Y", engine.rareCandyTargets(g2, 0).length === 2);
}
{
  // Block reasons, specific not generic
  let g = board({ active: "aelder-0062", hand: ["aelder-0215", "aelder-0064"] });
  g.turnCount = 1;
  check("Elixir of Growth first-turn reason", (engine.rareCandyBlockReason(g, 0) ?? "").includes("first turn"));
  g = board({ active: "aelder-0062", hand: ["aelder-0215"] });
  check("Elixir of Growth no-Stage2 reason", (engine.rareCandyBlockReason(g, 0) ?? "").includes("No Stage 2"));
  g = board({ active: "aelder-0062", hand: ["aelder-0215", "aelder-0099"] });
  check("Elixir of Growth mismatch reason", (engine.rareCandyBlockReason(g, 0) ?? "").includes("Archmage of Runemere needs Runemere Apprentice"));
  g = board({ active: "aelder-0062", hand: ["aelder-0215", "aelder-0064"] });
  g.players[0].active.playedTurn = g.turnCount;
  check("Elixir of Growth played-this-turn reason", (engine.rareCandyBlockReason(g, 0) ?? "").includes("played this turn"));
  check("Elixir of Growth no targets when played this turn", engine.rareCandyTargets(g, 0).length === 0);
  // Legal: no block reason
  g = board({ active: "aelder-0062", hand: ["aelder-0215", "aelder-0064"] });
  check("Elixir of Growth legal has no block reason", engine.rareCandyBlockReason(g, 0) === null);
}

console.log(failures ? `\n${failures} FAILURE(S)` : "\nALL PASS");
process.exit(failures ? 1 : 0);
