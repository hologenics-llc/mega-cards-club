// Roaming island battlers + Island Circuit quest harness:
// deck legality/weakness guardrails, per-opponent pack+tokens with
// 24h cooldown + result idempotency, distinct-win quest progress
// (pre-accept wins count), Duelist choice claim (exactly once,
// no default), and AI-vs-AI games finishing with each deck.
// Run: node scripts/test-island-battlers.mjs
import { execSync } from "node:child_process";
import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const tmp = mkdtempSync(join(tmpdir(), "mcc-island-"));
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

let failures = 0;
const check = (name, cond, extra = "") => { console.log(`${cond ? "PASS" : "FAIL"} ${name}${extra ? " — " + extra : ""}`); if (!cond) failures++; };

const BATTLERS = [
  ["islandSasha", "Sasha/Fire", cards.ISLAND_SASHA_DECK, 10, "Ember"],
  ["islandTess", "Tess/Storm", cards.ISLAND_TESS_DECK, 12, "Storm"],
  ["islandHollis", "Hollis/Mundane", cards.ISLAND_HOLLIS_DECK, 10, "Mundane"],
  ["islandSable", "Sable/Grave", cards.ISLAND_SABLE_DECK, 15, "Grave"],
  ["islandOpal", "Opal/Arcane", cards.ISLAND_OPAL_DECK, 12, "Arcane"],
  ["islandKade", "Kade/War", cards.ISLAND_KADE_DECK, 15, "War"],
];

// ---- Deck legality + weaker-than-club guardrails ----
for (const [, label, deck, , type] of BATTLERS) {
  const defs = deck.map((id) => cards.cardDef(id));
  const nameCounts = {};
  for (const d of defs) nameCounts[d.name] = (nameCounts[d.name] ?? 0) + 1;
  const over = Object.entries(nameCounts).filter(([n, c]) => c > 4 && !cards.CARDS.some((d) => d.name === n && d.sub === "Basic Reagent") );
  const basics = defs.filter((d) => d.category === "Creature" && d.sub === "Basic").length;
  const reagent = defs.filter((d) => d.category === "Reagent").length;
  const ascendeds = defs.filter((d) => d.prize >= 3).length;
  const exs = defs.filter((d) => d.prize === 2).length;
  const names = new Set(defs.map((d) => d.name));
  const orphans = defs.filter((d) => d.evolvesFrom && !names.has(d.evolvesFrom));
  const typed = defs.filter((d) => d.category === "Creature" && d.type === type).length;
  check(`${label} deck 60/legal`, deck.length === 60 && over.length === 0, `${deck.length} ${JSON.stringify(over)}`);
  check(`${label} basics/reagent sane`, basics >= 10 && reagent >= 15 && reagent <= 22, `basics=${basics} reagent=${reagent}`);
  check(`${label} weaker than club (no Ascended, <=1 ex)`, ascendeds === 0 && exs <= 1, `ascendeds=${ascendeds} ex=${exs}`);
  check(`${label} evolution lines complete`, orphans.length === 0, orphans.map((d) => d.name).join(","));
  check(`${label} on-type core`, typed >= 8, `typed=${typed}`);
}
for (const id of ["aelder-0208", "aelder-0209", "aelder-0207", "aelder-0212"]) {
  check(`quest Duelist ${id} exists`, !!cards.CARD_MAP[id] && cards.cardDef(id).category === "Ally");
}
check("ISLAND_BATTLERS export matches", JSON.stringify(localApiModule.ISLAND_BATTLERS) ===
  JSON.stringify(BATTLERS.map(([o]) => o)));

// ---- Rewards, cooldown, quest flow via local api ----
const starter = cards.STARTERS[0].deck;
const collection = {}; for (const id of starter) collection[id] = (collection[id] ?? 0) + 1;
let save = (await api.startGame({ starter: "aelder-0064", collection, deck: starter, character: "ace", playerName: "Tester" })).save;
check("fresh save islandWins empty", Object.keys(save.islandWins).length === 0);

// Win Sasha BEFORE accepting the quest: progress must still count.
let r = await api.recordResult({ opponent: "islandSasha", won: true, resultId: "isl-1" });
check("Sasha reward pack+10", r.reward.packGranted && r.reward.coinsGranted === 10 &&
  r.save.unopenedPacks === 1 && r.save.currency === 10 && r.save.islandWins.islandSasha === 1,
  JSON.stringify(r.reward));
const retry = await api.recordResult({ opponent: "islandSasha", won: true, resultId: "isl-1" });
check("same resultId idempotent (no double pay)", retry.save.currency === 10 && retry.save.unopenedPacks === 1 &&
  retry.save.islandWins.islandSasha === 1);
r = await api.recordResult({ opponent: "islandSasha", won: true, resultId: "isl-2" });
check("cooldown: rematch win counts, no second pack/tokens", !r.reward.packGranted && r.reward.coinsGranted === 0 &&
  r.save.unopenedPacks === 1 && r.save.islandWins.islandSasha === 2 && r.reward.nextRewardAt > Date.now());
r = await api.recordResult({ opponent: "islandTess", won: false, resultId: "isl-3" });
check("loss pays nothing, no win recorded", !r.reward.packGranted && !r.save.islandWins.islandTess);

// Accept quest; 1 distinct so far -> claim must fail.
let q = await api.acceptQuest({ quest: "islandCircuit" });
check("accept Island Circuit", q.accepted === true && q.save.flags.questIslandCircuit === 1);
q = await api.acceptQuest({ quest: "islandCircuit" });
check("accept idempotent", q.accepted === false);
let c = await api.claimQuest({ quest: "islandCircuit", choice: "aelder-0208" });
check("claim blocked at 1 distinct", c.claimed === false);

// Beat Tess (12) — still only 2 distinct (Sasha twice doesn't double-count).
r = await api.recordResult({ opponent: "islandTess", won: true, resultId: "isl-4" });
check("Tess reward pack+12", r.reward.packGranted && r.reward.coinsGranted === 12);
c = await api.claimQuest({ quest: "islandCircuit", choice: "aelder-0208" });
check("claim blocked at 2 distinct", c.claimed === false);

// Beat Hollis (10) -> 3 distinct. No choice / bad choice = no claim.
r = await api.recordResult({ opponent: "islandHollis", won: true, resultId: "isl-5" });
check("Hollis reward pack+10", r.reward.packGranted && r.reward.coinsGranted === 10);
const bossBefore = r.save.collection["aelder-0208"] ?? 0;
c = await api.claimQuest({ quest: "islandCircuit" });
check("claim without choice refused (no default)", c.claimed === false &&
  (c.save.collection["aelder-0208"] ?? 0) === bossBefore && c.save.flags.questIslandCircuit === 1);
c = await api.claimQuest({ quest: "islandCircuit", choice: "aelder-0013" });
check("claim with non-quest choice refused", c.claimed === false);
c = await api.claimQuest({ quest: "islandCircuit", choice: "aelder-0208" });
check("claim Captain Rowan's Orders grants exactly 1", c.claimed === true && c.rewardText === "Captain Rowan's Orders" &&
  (c.save.collection["aelder-0208"] ?? 0) === bossBefore + 1 && c.save.flags.questIslandCircuit === 2);
c = await api.claimQuest({ quest: "islandCircuit", choice: "aelder-0207" });
check("second claim refused (idempotent)", c.claimed === false &&
  (c.save.collection["aelder-0207"] ?? 0) === (collection["aelder-0207"] ?? 0));

// Remaining battlers pay their listed tokens.
for (const [opp, , , tokens] of BATTLERS.slice(3)) {
  r = await api.recordResult({ opponent: opp, won: true, resultId: `isl-${opp}` });
  check(`${opp} reward pack+${tokens}`, r.reward.packGranted && r.reward.coinsGranted === tokens &&
    r.save.islandWins[opp] === 1);
}

// Old save without islandWins normalizes cleanly.
const legacy = localApiModule.normalizeSave({ epoch: 2, starter: "aelder-0064", flags: { story: 6 } });
check("legacy save islandWins defaults {}", !!legacy && Object.keys(legacy.islandWins).length === 0);

// ---- AI vs AI: every battler deck finishes games ----
function aiGame(deckA, deckB, skill = 1) {
  let g = engine.createGame(deckA, deckB, "AI-B", skill);
  const basics = g.players[0].hand.filter((c) => cards.cardDef(c.cardId).sub === "Basic");
  g = engine.confirmSetup(g, basics[0].uid, basics.slice(1, 6).map((c) => c.uid));
  for (let step = 0; step < 4000 && g.phase !== "over"; step++) {
    const before = g;
    g = engine.aiStep(g, g.phase === "promote" ? (g.promoteQueue[0] ?? g.turn) : g.turn);
    if (g === before) {
      if (g.phase === "promote") {
        const pi = g.promoteQueue[0];
        const b = g.players[pi].bench[0];
        if (!b) break;
        g = engine.promote(g, pi, b.uid);
      } else g = engine.endTurn(g, g.turn);
      if (g === before) break;
    }
  }
  return g;
}
for (const [, label, deck] of BATTLERS) {
  let finished = 0;
  for (let i = 0; i < 3; i++) {
    if (aiGame(cards.STARTERS[i % 3].deck, deck).phase === "over") finished++;
  }
  check(`AI-vs-AI vs ${label} finishes 3/3`, finished === 3, `${finished}/3`);
}

console.log(failures ? `\n${failures} FAILURE(S)` : "\nALL PASS");
process.exit(failures ? 1 : 0);
