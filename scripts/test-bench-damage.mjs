// Bench-damage / Rule Box regression matrix (Rusty 2026-12-28: "all
// Bench damage blocked, game doesn't understand Rule Box").
// Rule Box = ex/Mega ex/GX/V/VMAX/VSTAR/Tag Team/LEGEND (not
// Prime/BREAK/LV.X/Shining/regular). Flower Curtain protects Benched NON-Rule-Box;
// Tera ex are Bench-immune by the Tera rule; plain ex/Mega ex take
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

const filler = (ids, energy = "water-energy") => { const d = [...ids]; while (d.length < 60) d.push(energy); return d.slice(0, 60); };
const mk = (uid, cardId) => ({ uid, stack: [{ uid, cardId }], energy: [], tool: null, damage: 0, statuses: [], statusTurn: {}, playedTurn: 0, evolvedTurn: 0, abilityUsedTurn: 0, cooldownAttack: "", cooldownUntilTurn: 0, shield: 0, shieldUntilTurn: 0, cantRetreatUntilTurn: 0, inkLockUntilTurn: 0, reloadUsedTurn: 0, punchBonusUntilTurn: 0 });
const en = (uid, cardId) => ({ uid, cardId });
function board({ active, bench = [], oppActive = "snorlax", oppBench = ["snorlax"] }) {
  let g = engine.createGame(filler(["squirtle", "squirtle", "squirtle", "squirtle"]), filler(["snorlax", "snorlax", "snorlax", "snorlax"]), "AI", 2, { firstPlayer: 0 });
  const basics = g.players[0].hand.filter((c) => cards.cardDef(c.cardId).sub === "Basic");
  g = engine.confirmSetup(g, basics[0].uid, []);
  g.turnCount = 3; g.turn = 0; g.phase = "main";
  g.players[0].active = mk("me-active", active);
  g.players[0].bench = bench.map((id, i) => mk(`me-bench-${i}`, id));
  g.players[1].active = mk("opp-active", oppActive);
  g.players[1].bench = oppBench.map((id, i) => mk(`opp-bench-${i}`, id));
  return g;
}
const give = (ip, ...ids) => ids.forEach((id, i) => ip.energy.push(en(`${ip.uid}-e${i}`, id)));
const logHas = (g, s) => g.log.some((l) => l.includes(s));
// Jetting Blow: 120 Active + 50 to 1 Bench (Mega Starmie ex, Water)
const jet = (g, targetUid) => { give(g.players[0].active, "water-energy"); return engine.doAttack(g, 0, 0, { targetUid }); };

// --- Rule Box definition, pool-wide ---
{
  let bad = 0;
  for (const c of cards.CARDS) {
    if (c.category !== "Pokemon") continue;
    // Explicit ruleBox wins; legacy printings encode it in prize.
    const expected = c.ruleBox ?? c.prize >= 2;
    if (cards.hasRuleBox(c) !== expected) { bad++; console.log("  rulebox mismatch", c.id, c.name, c.prize); }
    // No-Rule-Box classes must never report one, whatever the prize.
    if (["Prime", "BREAK", "LV.X"].includes(c.sub) && cards.hasRuleBox(c)) { bad++; console.log("  rulebox false-positive", c.id, c.sub); }
  }
  check("hasRuleBox matches ruleBox/prize pool-wide (372 pool)", bad === 0, `bad=${bad}`);
  for (const id of ["classic-buzzwole-gx", "classic-pikachu-zekrom-gx", "mew-v",
    "classic-mew-vmax", "classic-arceus-vstar", "classic-legend-top", "classic-legend-bottom"])
    check(`${id} IS Rule Box (GX/Tag Team/V/VMAX/VSTAR/LEGEND)`, cards.hasRuleBox(cards.cardDef(id)));
  for (const id of ["classic-gengar-prime", "classic-greninja-break", "classic-palkia-lvx", "classic-shining-celebi"])
    check(`${id} is NOT Rule Box (Prime/BREAK/LV.X/Shining)`, !cards.hasRuleBox(cards.cardDef(id)));
  check("Ogerpon ex IS Rule Box", cards.hasRuleBox(cards.cardDef("ogerpon-ex")));
  check("Shaymin is NOT Rule Box", !cards.hasRuleBox(cards.cardDef("shaymin")));
  check("Mega Venusaur ex IS Rule Box", cards.hasRuleBox(cards.cardDef("mega-venusaur-ex")));
}

// --- No protector: bench damage always lands ---
{
  let g = jet(board({ active: "mega-starmie-ex", oppBench: ["bulbasaur"] }), "opp-bench-0");
  check("no protector: regular takes 50", g.players[1].bench[0].damage === 50, `dmg=${g.players[1].bench[0].damage}`);
  g = jet(board({ active: "mega-starmie-ex", oppBench: ["meowth-ex"] }), "opp-bench-0");
  check("no protector: ex takes 50", g.players[1].bench[0].damage === 50);
  g = jet(board({ active: "mega-starmie-ex", oppBench: ["mega-venusaur-ex"] }), "opp-bench-0");
  check("no protector: Mega ex takes 50 (no Weakness/Resistance on Bench)", g.players[1].bench[0].damage === 50);
}

// --- Shaymin Flower Curtain on defender's side ---
{
  let g = jet(board({ active: "mega-starmie-ex", oppBench: ["shaymin", "bulbasaur"] }), "opp-bench-1");
  check("Flower Curtain: regular protected", g.players[1].bench[1].damage === 0 && logHas(g, "Flower Curtain"));
  g = jet(board({ active: "mega-starmie-ex", oppBench: ["shaymin", "shaymin"] }), "opp-bench-1");
  check("Flower Curtain: Shaymin itself protected", g.players[1].bench[1].damage === 0);
  g = jet(board({ active: "mega-starmie-ex", oppBench: ["shaymin", "meowth-ex"] }), "opp-bench-1");
  check("Flower Curtain: ex NOT protected", g.players[1].bench[1].damage === 50, `dmg=${g.players[1].bench[1].damage}`);
  g = jet(board({ active: "mega-starmie-ex", oppBench: ["shaymin", "mega-venusaur-ex"] }), "opp-bench-1");
  check("Flower Curtain: Mega ex NOT protected", g.players[1].bench[1].damage === 50);
  // Fern's actual bench shape: regulars + Ogerpon (Tera) + Mega Venusaur
  g = board({ active: "mega-starmie-ex", oppBench: ["shaymin", "bulbasaur", "ogerpon-ex", "mega-venusaur-ex"] });
  const prot = g.players[1].bench.map((b) => engine.benchDamageProtection(g, 1, b, g.players[0].active));
  check("Fern bench: protection reasons labeled",
    /Flower Curtain/.test(prot[0]) && /Flower Curtain/.test(prot[1]) && /Tera/.test(prot[2]) && prot[3] === null,
    JSON.stringify(prot));
  g = jet(g, "opp-bench-3");
  check("Fern bench: Mega Venusaur ex takes 50", g.players[1].bench[3].damage === 50);
  g = jet(board({ active: "mega-starmie-ex", oppBench: ["shaymin", "ogerpon-ex"] }), "opp-bench-1");
  check("Ogerpon ex: Tera rule prevents (not Flower Curtain)",
    g.players[1].bench[1].damage === 0 && logHas(g, "Tera rule"));
  // Shaymin on ATTACKER's side must not protect defender
  g = jet(board({ active: "mega-starmie-ex", bench: ["shaymin"], oppBench: ["bulbasaur"] }), "opp-bench-0");
  check("attacker's Shaymin does not protect defender", g.players[1].bench[0].damage === 50);
  // Shaymin Active still protects its Bench (no position requirement)
  g = jet(board({ active: "mega-starmie-ex", oppActive: "shaymin", oppBench: ["bulbasaur"] }), "opp-bench-0");
  check("Active Shaymin protects Bench regular", g.players[1].bench[0].damage === 0);
}

// --- Gushing Pump interaction ---
{
  let g = board({ active: "mega-starmie-ex", bench: ["blastoise"], oppBench: ["shaymin", "mega-venusaur-ex"] });
  g = jet(g, "opp-bench-1");
  check("Gushing + Flower Curtain: Mega ex takes 80", g.players[1].bench[1].damage === 80, `dmg=${g.players[1].bench[1].damage}`);
  g = board({ active: "mega-starmie-ex", bench: ["blastoise"], oppBench: ["shaymin", "bulbasaur"] });
  g = jet(g, "opp-bench-1");
  check("Gushing + Flower Curtain: regular still 0", g.players[1].bench[1].damage === 0);
}

// --- eachBenchDamage (Chilling Wings 20 to each) ---
{
  let g = board({ active: "frosmoth", oppBench: ["shaymin", "bulbasaur", "mega-venusaur-ex", "ogerpon-ex"] });
  give(g.players[0].active, "water-energy", "water-energy");
  const idx = cards.cardDef("frosmoth").attacks.findIndex((a) => (a.effects ?? []).some((e) => e.kind === "eachBenchDamage"));
  g = engine.doAttack(g, 0, idx, {});
  const dmg = g.players[1].bench.map((b) => b.damage);
  check("eachBench: regular/Tera 0, Mega ex 20", JSON.stringify(dmg) === "[0,0,20,0]", JSON.stringify(dmg));
}

// --- Safeguard / Diamond Coat on Bench (previously ignored) ---
{
  let g = jet(board({ active: "mega-starmie-ex", oppBench: ["mimikyu"] }), "opp-bench-0");
  check("Safeguard bench: ex attacker blocked", g.players[1].bench[0].damage === 0 && logHas(g, "Safeguard"));
  // non-ex attacker (Keldeo Shoot Through 20 bench) vs Mimikyu
  g = board({ active: "keldeo", oppBench: ["mimikyu"] });
  give(g.players[0].active, "water-energy");
  g = engine.doAttack(g, 0, 0, { targetUid: "opp-bench-0" });
  check("Safeguard bench: non-ex attacker lands 20", g.players[1].bench[0].damage === 20, `dmg=${g.players[1].bench[0].damage}`);
  g = jet(board({ active: "mega-starmie-ex", oppBench: ["mega-diancie-ex"] }), "opp-bench-0");
  check("Diamond Coat bench: 50-30=20", g.players[1].bench[0].damage === 20, `dmg=${g.players[1].bench[0].damage}`);
}

// --- Damage counters bypass prevention ---
{
  let g = board({ active: "dragapult-ex", oppBench: ["shaymin", "bulbasaur"] });
  give(g.players[0].active, "fire-energy", "psychic-energy");
  const idx = cards.cardDef("dragapult-ex").attacks.findIndex((a) => a.name === "Phantom Dive");
  g = engine.doAttack(g, 0, idx, { targetUid: "opp-bench-1" });
  check("counters bypass Flower Curtain (6 counters=60)", g.players[1].bench[1].damage === 60, `dmg=${g.players[1].bench[1].damage}`);
  g = board({ active: "dragapult-ex", oppBench: ["ogerpon-ex"] });
  give(g.players[0].active, "fire-energy", "psychic-energy");
  g = engine.doAttack(g, 0, idx, { targetUid: "opp-bench-0" });
  check("counters bypass Tera rule", g.players[1].bench[0].damage === 60);
}

console.log(failures ? `\n${failures} FAILURE(S)` : "\nALL PASS");
process.exit(failures ? 1 : 0);
