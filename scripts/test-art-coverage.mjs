// Art coverage guard: every card printing in the pool must have a
// built-in art entry (BUILT_IN_ART_IDS in src/default-art.ts), and
// every ART_V2_IDS entry (src/supabase.ts) must be a real printing
// with built-in art. Fails if a future card ships without art —
// that bug rendered placeholders for all 40 Tidehaven cards.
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
const { ART_V2_IDS, ART_V3_IDS, ART_V4_IDS, ART_V5_IDS, ART_V6_IDS, cloudArtUrl } = require(join(tmp, "supabase.js"));

let failures = 0;
const check = (name, cond, extra = "") => { console.log(`${cond ? "PASS" : "FAIL"} ${name}${extra ? " — " + extra : ""}`); if (!cond) failures++; };

const poolIds = CARDS.map((c) => c.id);
check("pool ids unique", new Set(poolIds).size === poolIds.length, `${poolIds.length} printings`);

const missing = poolIds.filter((id) => !BUILT_IN_ART_IDS.has(id) || !hasDefaultArt(id) || !defaultArtFor(id));
check("every printing has built-in art", missing.length === 0, missing.length ? `missing: ${missing.join(", ")}` : `${poolIds.length}/${poolIds.length}`);

const stale = [...BUILT_IN_ART_IDS].filter((id) => !poolIds.includes(id));
check("no stale built-in art ids", stale.length === 0, stale.join(", "));
check("built-in count equals pool", BUILT_IN_ART_IDS.size === poolIds.length, `${BUILT_IN_ART_IDS.size} vs ${poolIds.length}`);

const v2Orphans = [...ART_V2_IDS].filter((id) => !poolIds.includes(id) || !BUILT_IN_ART_IDS.has(id));
check("ART_V2_IDS all real printings with built-in art", v2Orphans.length === 0, v2Orphans.join(", "));
const v2BadUrl = [...ART_V2_IDS].filter((id) => !(cloudArtUrl(id, "thumb") ?? "").includes("/v2/thumb/"));
check("ART_V2_IDS resolve to v2/ paths", v2BadUrl.length === 0, v2BadUrl.join(", "));
const v3Orphans = [...ART_V3_IDS].filter((id) => !poolIds.includes(id) || !BUILT_IN_ART_IDS.has(id));
check("ART_V3_IDS all real printings with built-in art", v3Orphans.length === 0, v3Orphans.join(", "));
const v3BadUrl = [...ART_V3_IDS].filter((id) => !(cloudArtUrl(id, "thumb") ?? "").includes("/v3/thumb/"));
check("ART_V3_IDS resolve to v3/ paths", v3BadUrl.length === 0, v3BadUrl.join(", "));
check("ART_V2/V3 disjoint", [...ART_V3_IDS].every((id) => !ART_V2_IDS.has(id)));
const v4Orphans = [...ART_V4_IDS].filter((id) => !poolIds.includes(id) || !BUILT_IN_ART_IDS.has(id));
check("ART_V4_IDS all real printings with built-in art", v4Orphans.length === 0, v4Orphans.join(", "));
check("ART_V4_IDS count 44 (Zygarde pair moved to v5)", ART_V4_IDS.size === 44, `${ART_V4_IDS.size}`);
const v4BadUrl = [...ART_V4_IDS].filter((id) => !(cloudArtUrl(id, "thumb") ?? "").includes("/v4/thumb/"));
check("ART_V4_IDS resolve to v4/ paths", v4BadUrl.length === 0, v4BadUrl.join(", "));
check("ART_V4 disjoint from V2/V3", [...ART_V4_IDS].every((id) => !ART_V2_IDS.has(id) && !ART_V3_IDS.has(id)));
const v5Orphans = [...ART_V5_IDS].filter((id) => !poolIds.includes(id) || !BUILT_IN_ART_IDS.has(id));
check("ART_V5_IDS all real printings with built-in art", v5Orphans.length === 0, v5Orphans.join(", "));
check("ART_V5_IDS count 49 (42 Emberloft + 5 golds + Zygarde pair)", ART_V5_IDS.size === 49, `${ART_V5_IDS.size}`);
check("Zygarde pair in ART_V5_IDS, not ART_V4_IDS",
  ART_V5_IDS.has("mega-zygarde-ex") && ART_V5_IDS.has("mega-zygarde-ex-gold") &&
  !ART_V4_IDS.has("mega-zygarde-ex") && !ART_V4_IDS.has("mega-zygarde-ex-gold"));
const v5BadUrl = [...ART_V5_IDS].filter((id) => !(cloudArtUrl(id, "thumb") ?? "").includes("/v5/thumb/"));
check("ART_V5_IDS resolve to v5/ paths", v5BadUrl.length === 0, v5BadUrl.join(", "));
check("ART_V5 disjoint from V2/V3/V4", [...ART_V5_IDS].every((id) => !ART_V2_IDS.has(id) && !ART_V3_IDS.has(id) && !ART_V4_IDS.has(id)));
const v6Orphans = [...ART_V6_IDS].filter((id) => !poolIds.includes(id) || !BUILT_IN_ART_IDS.has(id));
check("ART_V6_IDS all real printings with built-in art", v6Orphans.length === 0, v6Orphans.join(", "));
check("ART_V6_IDS count 117 (93 megaTier + 24 bases)", ART_V6_IDS.size === 117, `${ART_V6_IDS.size}`);
const v6BadUrl = [...ART_V6_IDS].filter((id) => !(cloudArtUrl(id, "thumb") ?? "").includes("/v6/thumb/"));
check("ART_V6_IDS resolve to v6/ paths", v6BadUrl.length === 0, v6BadUrl.join(", "));
check("ART_V6 disjoint from V2/V3/V4/V5", [...ART_V6_IDS].every((id) => !ART_V2_IDS.has(id) && !ART_V3_IDS.has(id) && !ART_V4_IDS.has(id) && !ART_V5_IDS.has(id)));
const v1BadUrl = poolIds.filter((id) => !ART_V2_IDS.has(id) && !ART_V3_IDS.has(id) && !ART_V4_IDS.has(id) && !ART_V5_IDS.has(id) && !ART_V6_IDS.has(id) && !(cloudArtUrl(id, "thumb") ?? "").includes("/v1/thumb/"));
check("non-v2/v3/v4/v5/v6 printings resolve to v1/ paths", v1BadUrl.length === 0, v1BadUrl.join(", "));

console.log(failures ? `\n${failures} FAILURE(S)` : "\nAll art coverage checks passed");
process.exit(failures ? 1 : 0);
