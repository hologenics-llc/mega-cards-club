// Bench-damage / Rule Box regression matrix (Rusty 2026-12-28: "all
// Bench damage blocked, game doesn't understand Rule Box").
// Rule Box = ex/Ascended Alpha/GX/V/Legendary Ascendant/Legendary/Tag Team/Legend (not
// Prime/Sundered/Ascendant/Shining/regular). Petal Ward protects Benched NON-Rule-Box;
// Crystal ex are Bench-immune by the Crystal rule; plain ex/Ascended Alpha take
// Bench damage normally. Counters bypass prevention. No Weakness/
// Resistance on the Bench. Run: node scripts/test-bench-damage.mjs
import { execSync } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const tmp = mkdtempSync(join(tmpdir(), "mcc-bench-"));
execSync(`npx tsc src/game/cards.ts src/game/engine.ts --outDir ${tmp} --module commonjs --target es2022 --moduleResolution node --skipLibCheck --esModuleInterop`, { cwd: root, stdio: "pipe" });
const require = createRequire(import.meta.url);
const cards = require(join(tmp, "cards.js"));
const engine = require(join(tmp, "engine.js"));

let failures = 0;
const check = (name, cond, extra = "") => { console.log(`${cond ? "PASS" : "FAIL"} ${name}${extra ? " — " + extra : ""}`); if (!cond) failures++; };

const filler = (ids, reagent = "aelder-0367") => { const d = [...ids]; while (d.length < 60) d.push(reagent); return d.slice(0, 60); };
const mk = (uid, cardId) => ({ uid, stack: [{ uid, cardId }], reagent: [], gear: null, damage: 0, statuses: [], statusTurn: {}, playedTurn: 0, evolvedTurn: 0, abilityUsedTurn: 0, cooldownAttack: "", cooldownUntilTurn: 0, shield: 0, shieldUntilTurn: 0, cantRetreatUntilTurn: 0, inkLockUntilTurn: 0, reloadUsedTurn: 0, punchBonusUntilTurn: 0 });
const en = (uid, cardId) => ({ uid, cardId });
function board({ active, bench = [], oppActive = "aelder-0061", oppBench = ["aelder-0061"] }) {
  let g = engine.createGame(filler(["aelder-0062", "aelder-0062", "aelder-0062", "aelder-0062"]), filler(["aelder-0061", "aelder-0061", "aelder-0061", "aelder-0061"]), "AI", 2, { firstPlayer: 0 });
  const basics = g.players[0].hand.filter((c) => cards.cardDef(c.cardId).sub === "Basic");
  g = engine.confirmSetup(g, basics[0].uid, []);
  g.turnCount = 3; g.turn = 0; g.phase = "main";
  g.players[0].active = mk("me-active", active);
  g.players[0].bench = bench.map((id, i) => mk(`me-bench-${i}`, id));
  g.players[1].active = mk("opp-active", oppActive);
  g.players[1].bench = oppBench.map((id, i) => mk(`opp-bench-${i}`, id));
  return g;
}
const give = (ip, ...ids) => ids.forEach((id, i) => ip.reagent.push(en(`${ip.uid}-e${i}`, id)));
const logHas = (g, s) => g.log.some((l) => l.includes(s));
// Jetting Blow: 120 Active + 50 to 1 Bench (Ascended Gazer, Water)
const jet = (g, targetUid) => { give(g.players[0].active, "aelder-0367"); return engine.doAttack(g, 0, 0, { targetUid }); };

// --- Rule Box definition, pool-wide ---
{
  let bad = 0;
  for (const c of cards.CARDS) {
    if (c.category !== "Creature") continue;
    // Explicit ruleBox wins; legacy printings encode it in prize.
    const expected = c.ruleBox ?? c.prize >= 2;
    if (cards.hasRuleBox(c) !== expected) { bad++; console.log("  rulebox mismatch", c.id, c.name, c.prize); }
    // No-Rule-Box classes must never report one, whatever the prize.
    if (["Prime", "Sundered", "Ascendant"].includes(c.sub) && cards.hasRuleBox(c)) { bad++; console.log("  rulebox false-positive", c.id, c.sub); }
  }
  check("hasRuleBox matches ruleBox/prize pool-wide (372 pool)", bad === 0, `bad=${bad}`);
  for (const id of ["aelder-0324", "aelder-0325", "aelder-0266",
    "aelder-0328", "aelder-0329", "aelder-0316", "aelder-0317"])
    check(`${id} IS Rule Box (GX/Tag Team/V/Legendary Ascendant/Legendary/Legend)`, cards.hasRuleBox(cards.cardDef(id)));
  for (const id of ["aelder-0315", "aelder-0322", "aelder-0312", "aelder-0306"])
    check(`${id} is NOT Rule Box (Prime/Sundered/Ascendant/Shining)`, !cards.hasRuleBox(cards.cardDef(id)));
  check("Grove Warden Alpha IS Rule Box", cards.hasRuleBox(cards.cardDef("aelder-0031")));
  check("Grove Sprite is NOT Rule Box", !cards.hasRuleBox(cards.cardDef("aelder-0032")));
  check("Elder Reaper IS Rule Box", cards.hasRuleBox(cards.cardDef("aelder-0030")));
}

// --- No protector: bench damage always lands ---
{
  let g = jet(board({ active: "aelder-0054", oppBench: ["aelder-0028"] }), "opp-bench-0");
  check("no protector: regular takes 50", g.players[1].bench[0].damage === 50, `dmg=${g.players[1].bench[0].damage}`);
  g = jet(board({ active: "aelder-0054", oppBench: ["aelder-0056"] }), "opp-bench-0");
  check("no protector: ex takes 50", g.players[1].bench[0].damage === 50);
  g = jet(board({ active: "aelder-0054", oppBench: ["aelder-0030"] }), "opp-bench-0");
  check("no protector: Ascended Alpha takes 50 (no Weakness/Resistance on Bench)", g.players[1].bench[0].damage === 50);
}

// --- Grove Sprite Petal Ward on defender's side ---
{
  let g = jet(board({ active: "aelder-0054", oppBench: ["aelder-0032", "aelder-0028"] }), "opp-bench-1");
  check("Petal Ward: regular protected", g.players[1].bench[1].damage === 0 && logHas(g, "Petal Ward"));
  g = jet(board({ active: "aelder-0054", oppBench: ["aelder-0032", "aelder-0032"] }), "opp-bench-1");
  check("Petal Ward: Grove Sprite itself protected", g.players[1].bench[1].damage === 0);
  g = jet(board({ active: "aelder-0054", oppBench: ["aelder-0032", "aelder-0056"] }), "opp-bench-1");
  check("Petal Ward: ex NOT protected", g.players[1].bench[1].damage === 50, `dmg=${g.players[1].bench[1].damage}`);
  g = jet(board({ active: "aelder-0054", oppBench: ["aelder-0032", "aelder-0030"] }), "opp-bench-1");
  check("Petal Ward: Ascended Alpha NOT protected", g.players[1].bench[1].damage === 50);
  // Fern's actual bench shape: regulars + Grove Warden (Crystal) + Ascended Venusaur
  g = board({ active: "aelder-0054", oppBench: ["aelder-0032", "aelder-0028", "aelder-0031", "aelder-0030"] });
  const prot = g.players[1].bench.map((b) => engine.benchDamageProtection(g, 1, b, g.players[0].active));
  check("Fern bench: protection reasons labeled",
    /Petal Ward/.test(prot[0]) && /Petal Ward/.test(prot[1]) && /Crystal/.test(prot[2]) && prot[3] === null,
    JSON.stringify(prot));
  g = jet(g, "opp-bench-3");
  check("Fern bench: Elder Reaper takes 50", g.players[1].bench[3].damage === 50);
  g = jet(board({ active: "aelder-0054", oppBench: ["aelder-0032", "aelder-0031"] }), "opp-bench-1");
  check("Grove Warden Alpha: Crystal rule prevents (not Petal Ward)",
    g.players[1].bench[1].damage === 0 && logHas(g, "Crystal rule"));
  // Grove Sprite on ATTACKER's side must not protect defender
  g = jet(board({ active: "aelder-0054", bench: ["aelder-0032"], oppBench: ["aelder-0028"] }), "opp-bench-0");
  check("attacker's Grove Sprite does not protect defender", g.players[1].bench[0].damage === 50);
  // Grove Sprite Active still protects its Bench (no position requirement)
  g = jet(board({ active: "aelder-0054", oppActive: "aelder-0032", oppBench: ["aelder-0028"] }), "opp-bench-0");
  check("Active Grove Sprite protects Bench regular", g.players[1].bench[0].damage === 0);
}

// --- Gushing Pump incrystalction ---
{
  let g = board({ active: "aelder-0054", bench: ["aelder-0064"], oppBench: ["aelder-0032", "aelder-0030"] });
  g = jet(g, "opp-bench-1");
  check("Gushing + Petal Ward: Ascended Alpha takes 80", g.players[1].bench[1].damage === 80, `dmg=${g.players[1].bench[1].damage}`);
  g = board({ active: "aelder-0054", bench: ["aelder-0064"], oppBench: ["aelder-0032", "aelder-0028"] });
  g = jet(g, "opp-bench-1");
  check("Gushing + Petal Ward: regular still 0", g.players[1].bench[1].damage === 0);
}

// --- eachBenchDamage (Chilling Wings 20 to each) ---
{
  let g = board({ active: "aelder-0095", oppBench: ["aelder-0032", "aelder-0028", "aelder-0030", "aelder-0031"] });
  give(g.players[0].active, "aelder-0367", "aelder-0367");
  const idx = cards.cardDef("aelder-0095").attacks.findIndex((a) => (a.effects ?? []).some((e) => e.kind === "eachBenchDamage"));
  g = engine.doAttack(g, 0, idx, {});
  const dmg = g.players[1].bench.map((b) => b.damage);
  check("eachBench: regular/Crystal 0, Ascended Alpha 20", JSON.stringify(dmg) === "[0,0,20,0]", JSON.stringify(dmg));
}

// --- Shroud Guard / Crystal Coat on Bench (previously ignored) ---
{
  let g = jet(board({ active: "aelder-0054", oppBench: ["aelder-0017"] }), "opp-bench-0");
  check("Shroud Guard bench: ex attacker blocked", g.players[1].bench[0].damage === 0 && logHas(g, "Shroud Guard"));
  // non-ex attacker (Kelpie of the Oreholm Strait Shoot Through 20 bench) vs Strider-Shrouded Imp
  g = board({ active: "aelder-0084", oppBench: ["aelder-0017"] });
  give(g.players[0].active, "aelder-0367");
  g = engine.doAttack(g, 0, 0, { targetUid: "opp-bench-0" });
  check("Shroud Guard bench: non-ex attacker lands 20", g.players[1].bench[0].damage === 20, `dmg=${g.players[1].bench[0].damage}`);
  g = jet(board({ active: "aelder-0054", oppBench: ["aelder-0103"] }), "opp-bench-0");
  check("Crystal Coat bench: 50-30=20", g.players[1].bench[0].damage === 20, `dmg=${g.players[1].bench[0].damage}`);
}

// --- Damage counters bypass prevention ---
{
  let g = board({ active: "aelder-0060", oppBench: ["aelder-0032", "aelder-0028"] });
  give(g.players[0].active, "aelder-0366", "aelder-0369");
  const idx = cards.cardDef("aelder-0060").attacks.findIndex((a) => a.name === "Phantom Command Dive");
  g = engine.doAttack(g, 0, idx, { targetUid: "opp-bench-1" });
  check("counters bypass Petal Ward (6 counters=60)", g.players[1].bench[1].damage === 60, `dmg=${g.players[1].bench[1].damage}`);
  g = board({ active: "aelder-0060", oppBench: ["aelder-0031"] });
  give(g.players[0].active, "aelder-0366", "aelder-0369");
  g = engine.doAttack(g, 0, idx, { targetUid: "opp-bench-0" });
  check("counters bypass Crystal rule", g.players[1].bench[0].damage === 60);
}

console.log(failures ? `\n${failures} FAILURE(S)` : "\nALL PASS");
process.exit(failures ? 1 : 0);
