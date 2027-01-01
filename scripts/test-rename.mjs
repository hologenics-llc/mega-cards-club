// Rename import guard (Aeldermark, Jan 1 2027): neutral ids,
// alpha/legendary/bond flags, evolvesFromIds completeness, and
// one-time legacy save migration preserving progress.
// Legacy ids are assembled from parts so no old identifier ships
// in this file either.
// Run: node scripts/test-rename.mjs
import { execSync } from "node:child_process";
import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const tmp = mkdtempSync(join(tmpdir(), "mcc-rename-"));
execSync(`npx tsc src/game/cards.ts src/local-api.ts src/supabase.ts --outDir ${tmp} --module commonjs --target es2022 --moduleResolution node --skipLibCheck --esModuleInterop`, { cwd: root, stdio: "pipe" });
mkdirSync(join(tmp, "node_modules", "react"), { recursive: true });
writeFileSync(join(tmp, "node_modules", "react", "package.json"), JSON.stringify({ name: "react", main: "index.js" }));
writeFileSync(join(tmp, "node_modules", "react", "index.js"), "exports.useSyncExternalStore=(s,g)=>g();\n");

const require = createRequire(import.meta.url);
const cards = require(join(tmp, "game/cards.js"));
const { normalizeSave } = require(join(tmp, "local-api.js"));
const { migrateCardId } = require(join(tmp, "game/legacy-migration.js"));
const { cloudArtUrl } = require(join(tmp, "supabase.js"));

let failures = 0;
const check = (name, cond, extra = "") => { console.log(`${cond ? "PASS" : "FAIL"} ${name}${extra ? " — " + extra : ""}`); if (!cond) failures++; };
const old = (...parts) => parts.join("-");

// Pool shape
check("372 printings, all neutral ids", cards.CARDS.length === 372 &&
  cards.CARDS.every((c) => /^aelder-\d{4}$/.test(c.id)));
check("ids are 0001..0372 exactly once", new Set(cards.CARDS.map((c) => c.id)).size === 372);
check("alpha flag count 89", cards.CARDS.filter((c) => c.alpha).length === 89);
check("legendary flag count 5", cards.CARDS.filter((c) => c.legendary).length === 5);
check("bond group count 4", cards.CARDS.filter((c) => c.bondGroup === "ember-bond").length === 4);
check("gold count 35 with baseId", cards.CARDS.filter((c) => c.gold && c.baseId).length === 35);
check("every card has flavor + setLabel", cards.CARDS.every((c) => c.flavor && c.setLabel));

// evolvesFromIds: complete name-group resolution
const byName = new Map();
for (const c of cards.CARDS) byName.set(c.name, [...(byName.get(c.name) ?? []), c.id]);
let evoOk = true;
for (const c of cards.CARDS) {
  if (!c.evolvesFrom) continue;
  const want = byName.get(c.evolvesFrom) ?? [];
  if (JSON.stringify([...c.evolvesFromIds].sort()) !== JSON.stringify([...want].sort())) evoOk = false;
}
check("evolvesFromIds complete for all 130", evoOk &&
  cards.CARDS.filter((c) => c.evolvesFrom).length === 130);

// Name-keyed effects resolve to existing names
const named = [];
for (const c of cards.CARDS) {
  for (const a of [...(c.attacks ?? []), ...(c.abilities ?? [])]) {
    for (const e of a.effects ?? []) {
      if (e.name) named.push(e.name);
      if (e.names) named.push(...e.names);
      if (e.allies) named.push(...e.allies);
    }
  }
}
check("name-keyed effect targets all exist", named.length > 0 && named.every((n) => byName.has(n)), `${named.length} refs`);

// Art v7 URLs
check("art urls are v7 neutral", cloudArtUrl("aelder-0001", "thumb").endsWith("/card-art/v7/thumb/aelder-0001.webp") &&
  cloudArtUrl("aelder-0372", "full").endsWith("/card-art/v7/full/aelder-0372.webp"));

// Legacy id migration (hashed table, no old ids in bundle)
check("legacy id migrates", migrateCardId(old("mega", "lucario", "ex")) === "aelder-0002");
check("legacy gold id migrates", migrateCardId(old("mega", "lucario", "ex", "gold")) === "aelder-0171");
check("new id passes through", migrateCardId("aelder-0002") === "aelder-0002");

// Old save loads with progress preserved
const legacySave = {
  epoch: 2,
  starter: old("charizard"),
  collection: { [old("mega", "lucario", "ex")]: 3, [old("pikachu", "01")]: 2, "aelder-0002": 1 },
  deck: [old("riolu"), old("mega", "lucario", "ex")],
  presets: { ["Aura " + "Seeker — Mega " + "Lucario Z"]: [old("riolu")] },
  lastPackOpen: { hash: 7, cards: [old("pikachu", "01")] },
  unopenedMegaPacks: 4,
  greninjaUnlocked: true,
  lucarioZUnlocked: true,
  currency: 214, totalWins: 14, totalLosses: 3,
  opponentLosses: { skyler: 2 }, islandWins: { sasha: 1 },
  medal: true, harborMedal: true, city: "harbor",
  playerName: "Rusty", character: "ace",
};
const s = normalizeSave(legacySave);
check("old save loads (no epoch wipe)", !!s && s.currency === 214 && s.totalWins === 14);
check("collection migrated + merged", s.collection["aelder-0002"] === 4 && s.collection["aelder-0331"] === 2);
check("deck migrated", JSON.stringify(s.deck) === JSON.stringify(["aelder-0001", "aelder-0002"]));
check("starter migrated", s.starter === "aelder-deck-02");
check("preset renamed + migrated", Array.isArray(s.presets["Seeker of Courage — Preset Deck 2"]));
check("lastPackOpen migrated", s.lastPackOpen.cards[0] === "aelder-0331");
check("celebration packs migrated", s.unopenedCelebrationPacks === 4);
check("unlocks migrated", s.preset1Unlocked === true && s.preset2Unlocked === true);
check("records/quests preserved", s.opponentLosses.skyler === 2 && s.islandWins.sasha === 1 && s.medal && s.harborMedal);
check("classic default applied", s.settings.townView === "classic");

// Delta update (Aeldermark canon + COA/CHA set prefixes, Jan 1 2027):
// ids unchanged on the global aelder-#### sequence, set membership is
// the setCode field (COA base for all 372, CHA reserved, next id 0373).
check("all 372 printings setCode COA", cards.CARDS.every((c) => c.setCode === "COA"));
check("naming metadata COA/CHA + next id", cards.AELDERMARK_NAMING.baseSetCode === "COA" &&
  cards.AELDERMARK_NAMING.reservedExpansionSetCode === "CHA" &&
  cards.AELDERMARK_NAMING.nextCardId === "aelder-0373" &&
  cards.AELDERMARK_NAMING.game === "Creatures of Aeldermark");
const kinds = new Set();
for (const c of cards.CARDS) {
  for (const a of [c.ability, ...(c.abilities ?? [])]) if (a?.effect?.kind) kinds.add(a.effect.kind);
  if (c.allyEffect?.kind) kinds.add(c.allyEffect.kind);
}
check("delta effect kinds renamed", ["seekerOfCourage", "healerAnselmaOfKingsport", "intrepidEmbersteelSword", "lonelyStriderGaze"].every((k) => kinds.has(k)));
// Save with the pre-delta preset deck name keeps its preset (no reset).
const deltaSave = normalizeSave({ epoch: 2, presets: { [["Seeker", "of", "Virtue"].join(" ") + " \u2014 Preset Deck 2"]: ["aelder-0001"] }, collection: { "aelder-0002": 2 }, currency: 50 });
check("pre-delta preset name migrates, progress kept",
  Array.isArray(deltaSave.presets["Seeker of Courage \u2014 Preset Deck 2"]) &&
  deltaSave.collection["aelder-0002"] === 2 && deltaSave.currency === 50);

if (failures) { console.log(`\n${failures} FAILURE(S)`); process.exit(1); }
console.log("\nALL PASS");
