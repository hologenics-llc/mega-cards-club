// Art coverage guard: every card printing in the pool must have a
// built-in art entry (BUILT_IN_ART_IDS in src/default-art.ts), and
// every ART_V2_IDS entry (src/supabase.ts) must be a real printing
// with built-in art. Fails if a future card ships without art —
// that bug rendered placeholders for all 40 Oreholm Harbour cards.
// Run: node scripts/test-art-coverage.mjs
import { execSync } from "node:child_process";
import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const tmp = mkdtempSync(join(tmpdir(), "mcc-art-"));
execSync(`npx tsc src/game/cards.ts src/default-art.ts src/supabase.ts --outDir ${tmp} --module commonjs --target es2022 --moduleResolution node --skipLibCheck --esModuleInterop`, { cwd: root, stdio: "pipe" });
mkdirSync(join(tmp, "node_modules", "react"), { recursive: true });
writeFileSync(join(tmp, "node_modules", "react", "package.json"), JSON.stringify({ name: "react", main: "index.js" }));
writeFileSync(join(tmp, "node_modules", "react", "index.js"), "exports.useSyncExternalStore=(s,g)=>g();\n");

const require = createRequire(import.meta.url);
const { CARDS } = require(join(tmp, "game/cards.js"));
const { BUILT_IN_ART_IDS, hasDefaultArt, defaultArtFor } = require(join(tmp, "default-art.js"));
const { ART_V7_PREFIX, cloudArtUrl } = require(join(tmp, "supabase.js"));

let failures = 0;
const check = (name, cond, extra = "") => { console.log(`${cond ? "PASS" : "FAIL"} ${name}${extra ? " — " + extra : ""}`); if (!cond) failures++; };

const poolIds = CARDS.map((c) => c.id);
check("pool ids unique", new Set(poolIds).size === poolIds.length, `${poolIds.length} printings`);

const missing = poolIds.filter((id) => !BUILT_IN_ART_IDS.has(id) || !hasDefaultArt(id) || !defaultArtFor(id));
check("every printing has built-in art", missing.length === 0, missing.length ? `missing: ${missing.join(", ")}` : `${poolIds.length}/${poolIds.length}`);

const stale = [...BUILT_IN_ART_IDS].filter((id) => !poolIds.includes(id));
check("no stale built-in art ids", stale.length === 0, stale.join(", "));
check("built-in count equals pool", BUILT_IN_ART_IDS.size === poolIds.length, `${BUILT_IN_ART_IDS.size} vs ${poolIds.length}`);

check("art prefix is v7", ART_V7_PREFIX === "v7");
const badUrl = poolIds.filter((id) => !(cloudArtUrl(id, "thumb") ?? "").includes(`/v7/thumb/${id}.webp`));
check("every printing resolves to v7/thumb/<id>.webp", badUrl.length === 0, badUrl.join(", "));
const badFull = poolIds.filter((id) => !(cloudArtUrl(id, "full") ?? "").includes(`/v7/full/${id}.webp`));
check("every printing resolves to v7/full/<id>.webp", badFull.length === 0, badFull.join(", "));

console.log(failures ? `\n${failures} FAILURE(S)` : "\nAll art coverage checks passed");
process.exit(failures ? 1 : 0);
