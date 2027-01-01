// Aeldermark rename guard (Jan 1, 2027 package): town/club/building
// names, Duel Tokens, Grove/Tide medals + titles, Strider's
// Chronicle, rewritten Help. Banned old terms must not appear in
// shipped src/index text; internal save keys (city "emberloft",
// unopenedEmberloftPacks, Supabase coins column) deliberately stay.
// Run: node scripts/test-aeldermark-names.mjs
import { execSync } from "node:child_process";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, readdirSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
let failures = 0;
const check = (name, cond, extra = "") => { console.log(`${cond ? "PASS" : "FAIL"} ${name}${extra ? " — " + extra : ""}`); if (!cond) failures++; };

// ---- Banned old terms in shipped code/text ----
const banned = [
  "Pokémon", "Poké", "Kanto", "Thirtieth", "Card Club", "Club Coins",
  "Tidehaven", "Stillfist Sanctuary", "Emberloft", "Game Boy",
  "Britannia", "Minoc", "Moongate", "Verdant", "Tidal",
  "Professor", "Deck Lab", "Art Studio", "Card Shop", "Card Center",
  "Scroll Hall", "Gilded Hyper Rare",
];
const walk = (dir) => readdirSync(dir).flatMap((f) => {
  const p = join(dir, f);
  return statSync(p).isDirectory() ? walk(p) : [p];
});
const shipped = [...walk(join(root, "src")), join(root, "index.html")]
  .filter((p) => /\.(ts|tsx|css|html)$/.test(p));
for (const term of banned) {
  // Legacy save key unopenedEmberloftPacks is the one allowed
  // old-name identifier (renaming it would orphan pack counts).
  const hits = shipped.filter((p) =>
    readFileSync(p, "utf8").replaceAll("unopenedEmberloftPacks", "").includes(term));
  check(`zero "${term}" in shipped text`, hits.length === 0, hits.map((h) => h.slice(root.length + 1)).join(","));
}
// "Gym" as a word (set labels), not substrings.
check('zero "Gym" word in shipped text',
  shipped.every((p) => !/\bGym\b/.test(readFileSync(p, "utf8"))));

// ---- New canon present ----
const all = shipped.map((p) => readFileSync(p, "utf8")).join("\n");
for (const term of [
  "Kingsport", "Oreholm Harbour", "Warhaven Sanctuary", "Ashenmere Heights",
  "Kingsport Grove Club", "Oreholm Tide Club", "Stillfist Tower",
  "Ashenmere Roost Club", "Master Aldric's Hall", "Album Hall",
  "Deck Atelier", "Portrait Studio", "Packwright", "Lyceum Hall",
  "Duel Tokens", "Grove Medal", "Tide Medal", "Warhaven Packs",
  "Ashenmere Packs", "Strider's Chronicle", "Friend of the Grove",
  "Voice of the Strait", "Stillfist Adept", "Rider of the Updraft",
  "medal-grove", "medal-tide", "medal-open-palm", "medal-updraft",
]) check(`canon "${term}" present`, all.includes(term));

// Help carries the rewritten package text.
check("help: Kingsport walkable", all.includes("Kingsport is walkable, tile-step style"));
check("help: ferry gate Grove+Tide", all.includes("only once you hold BOTH island medals, Grove and Tide"));
check("help: tokens buy packs", all.includes("Tokens buy packs"));

// ---- Medal ledger migration (compiled local-api) ----
const tmp = mkdtempSync(join(tmpdir(), "coa-names-"));
execSync(`npx tsc src/game/cards.ts src/game/engine.ts src/game/card-economy.ts src/local-api.ts src/supabase.ts --outDir ${tmp} --module commonjs --target es2022 --moduleResolution node --skipLibCheck --esModuleInterop`, { cwd: root, stdio: "pipe" });
mkdirSync(join(tmp, "node_modules", "react"), { recursive: true });
writeFileSync(join(tmp, "node_modules", "react", "package.json"), JSON.stringify({ name: "react", main: "index.js" }));
writeFileSync(join(tmp, "node_modules", "react", "index.js"), "exports.useSyncExternalStore=(s,g)=>g();\n");
globalThis.window = {
  localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
  location: { hash: "", origin: "https://example.test", pathname: "/" },
  history: { replaceState() {} },
};
globalThis.fetch = async () => { throw new Error("offline in harness"); };
const require = createRequire(import.meta.url);
const { normalizeSave, MEDAL_DEFS } = require(join(tmp, "local-api.js"));
const cards = require(join(tmp, "game/cards.js"));

check("4 canonical medals", MEDAL_DEFS.length === 4 &&
  MEDAL_DEFS.map((d) => d.id).join(",") === "medal-grove,medal-tide,medal-open-palm,medal-updraft");

// Legacy save: all booleans, no ledger -> ledger + titles derived.
const legacy = {
  epoch: 2, starter: "none", collection: { "aelder-0001": 2 }, deck: [],
  medal: true, harborMedal: true, stillfistMedal: true, emberMedal: true,
  currency: 123, city: "emberloft", emberPosX: 9, emberPosY: 8,
  unopenedEmberloftPacks: 3, totalWins: 40,
  settings: { townView: "isometric", townViewDefaultVersion: 1 },
};
const migrated = normalizeSave(legacy);
check("legacy medals -> ledger", Object.keys(migrated.medals).length === 4 &&
  migrated.medals["medal-grove"].title === "Friend of the Grove" &&
  migrated.medals["medal-updraft"].title === "Rider of the Updraft");
check("legacy activeTitle = highest", migrated.activeTitle === "Rider of the Updraft");
check("legacy progress preserved", migrated.currency === 123 && migrated.city === "emberloft" &&
  migrated.unopenedEmberloftPacks === 3 && migrated.totalWins === 40 &&
  migrated.collection["aelder-0001"] === 2 && migrated.emberPosX === 9);
check("Classic-only: explicit isometric save loads classic", migrated.settings.townView === "classic");
// Idempotent: second normalization is a no-op for the ledger.
const again = normalizeSave(JSON.parse(JSON.stringify(migrated)));
check("migration idempotent", JSON.stringify(again.medals) === JSON.stringify(migrated.medals) &&
  again.activeTitle === migrated.activeTitle);
// Ledger-only entry never revokes / re-locks.
const ledgerOnly = normalizeSave({ ...legacy, medal: false, harborMedal: false, stillfistMedal: false, emberMedal: false, medals: migrated.medals, activeTitle: "Voice of the Strait" });
check("ledger entry keeps medal + chosen title", ledgerOnly.medal && ledgerOnly.harborMedal &&
  ledgerOnly.activeTitle === "Voice of the Strait");
// Fresh save: no medals, Classic default.
const fresh = normalizeSave({ epoch: 2 });
check("fresh: no medals/title, Classic default", Object.keys(fresh.medals).length === 0 &&
  fresh.activeTitle === "" && fresh.settings.townView === "classic");

// Cards untouched: neutral ids, COA set code, 372 printings.
check("372 COA printings, neutral ids", cards.CARDS.length === 372 &&
  cards.CARDS.every((c) => /^aelder-\d{4}$/.test(c.id) && c.setCode === "COA"));

console.log(failures === 0 ? "\nAll Aeldermark name checks passed." : `\n${failures} FAILURES`);
process.exit(failures === 0 ? 0 : 1);
