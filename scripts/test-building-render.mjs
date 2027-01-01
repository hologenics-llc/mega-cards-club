// Building-interior render smoke test.
//
// Regression: Strider's Chronicle shipped `totalUnopened` as an
// infinitely self-recursive helper, so every building screen that
// renders the unopened-pack count (shop, clubs, center, house)
// stack-overflowed to a white screen. Typecheck and the logic
// suites all passed because nothing ever rendered those screens.
//
// This harness SSR-renders every building interior with a realistic
// save (react-dom/server via an esbuild bundle) and fails on any
// throw or empty output. It also unit-checks totalUnopened and
// scans src for self-recursive const-arrow helpers.
// Run: node scripts/test-building-render.mjs
import { execSync } from "node:child_process";
import { mkdtempSync, writeFileSync, readFileSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
let failures = 0;
const check = (name, cond, extra = "") => {
  console.log(`${cond ? "PASS" : "FAIL"} ${name}${extra ? " — " + extra : ""}`);
  if (!cond) failures++;
};

// ---- Static guard: no const-arrow helper may call itself as its
// first expression (the exact totalUnopened shape). ----
const srcFiles = [];
const walk = (dir) => {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) walk(p);
    else if (/\.(ts|tsx)$/.test(e.name)) srcFiles.push(p);
  }
};
walk(join(root, "src"));
let selfRecursive = [];
for (const f of srcFiles) {
  const src = readFileSync(f, "utf8");
  for (const m of src.matchAll(/const (\w+) = \([^)]*\)(?:\s*:\s*[^=]+)?=>\s*\n?\s*(\w+)\(/g)) {
    if (m[1] === m[2]) selfRecursive.push(`${f.replace(root + "/", "")}:${m[1]}`);
  }
}
check("no self-recursive const-arrow helpers in src", selfRecursive.length === 0, selfRecursive.join(", "));

// ---- SSR render every building interior ----
const tmp = mkdtempSync(join(tmpdir(), "mcc-buildings-"));
const entry = join(tmp, "entry.tsx");
writeFileSync(entry, `
import React from "react";
import { renderToString } from "react-dom/server";
import {
  LabScreen, HouseScreen, ShopScreen, ClubScreen, StillfistClubScreen,
  AshenmereClubScreen, CenterScreen, LighthouseScreen, CottageScreen,
  PacksScreen, QuestLogScreen, totalUnopened,
} from ${JSON.stringify(join(root, "src/App.tsx"))};
import { Interior } from ${JSON.stringify(join(root, "src/Interior.tsx"))};
import { normalizeSave } from ${JSON.stringify(join(root, "src/local-api.ts"))};

// Browser globals touched at module/render time (effects don't run in SSR).
const store = {};
(globalThis as any).window = {
  localStorage: {
    getItem: (k) => store[k] ?? null,
    setItem: (k, v) => { store[k] = v; },
    removeItem: (k) => { delete store[k]; },
  },
  location: { hash: "", origin: "https://example.test", pathname: "/", search: "" },
  history: { replaceState() {} },
  matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
  addEventListener() {}, removeEventListener() {},
  innerWidth: 390, innerHeight: 800, devicePixelRatio: 2,
};
(globalThis as any).document = { querySelector: () => null, addEventListener() {}, removeEventListener() {} };
(globalThis as any).fetch = async () => { throw new Error("offline in harness"); };

const save = normalizeSave({
  epoch: 2, starter: "aelder-0064", playerName: "Rusty", character: "ace",
  currency: 250, packsOpened: 12, totalWins: 5, totalLosses: 3,
  unopenedPacks: 2, unopenedStillfistPacks: 1, unopenedEmberloftPacks: 3, unopenedCelebrationPacks: 4,
  medal: true, harborMedal: true, stillfistMedal: true, emberMedal: true,
  collection: { "aelder-0062": 4, "aelder-0064": 1, "aelder-0331": 2 },
  flags: { story: 6 },
});
if (!save) throw new Error("normalizeSave returned null for fixture");
const noop = () => {};
const results = [];
const render = (name, el) => {
  try {
    const html = renderToString(el);
    results.push({ name, ok: html.length > 200, len: html.length });
  } catch (e) {
    results.push({ name, ok: false, error: String(e && e.message || e).slice(0, 200) });
  }
};

render("home Interior (bedroom)", <Interior playerName="Rusty" character="ace" storyStage={6}
  medal harborMedal hasDeck initialRoom="bedroom" spawn="stairs"
  onAdvanceStory={noop} onExitTown={noop} onOpenDeckLab={noop} onOpenProfile={noop} />);
render("home Interior (downstairs)", <Interior playerName="Rusty" character="ace" storyStage={6}
  medal harborMedal hasDeck initialRoom="downstairs" spawn="door"
  onAdvanceStory={noop} onExitTown={noop} onOpenDeckLab={noop} onOpenProfile={noop} />);
render("Master Aldric Lab", <LabScreen save={save} onStartTutorial={noop} onSkipTutorial={noop} onHelp={noop} onBack={noop} />);
render("House profile", <HouseScreen save={save} go={noop} onEditCharacter={noop} onBack={noop} />);
render("Packwright", <ShopScreen save={save} onDuelMilo={noop} onCollection={noop} onPacks={noop}
  onBuyPack={noop} onBuyAscendedPack={noop} buyBusy={false} onBack={noop} />);
render("Mind & Muscle Shop", <ShopScreen save={save} stillfist onDuelMilo={noop} onCollection={noop} onPacks={noop}
  onBuyPack={noop} onBuyAscendedPack={noop} buyBusy={false} onBack={noop} />);
render("Kiln & Feather Shop", <ShopScreen save={save} emberloft onDuelMilo={noop} onCollection={noop} onPacks={noop}
  onBuyPack={noop} onBuyAscendedPack={noop} buyBusy={false} onBack={noop} />);
render("Kingsport Grove Club", <ClubScreen save={save} club="verdant" onDuel={noop} onPacks={noop} onBack={noop} />);
render("Oreholm Tide Club", <ClubScreen save={save} club="tidal" onDuel={noop} onPacks={noop} onBack={noop} />);
render("Stillfist Tower", <StillfistClubScreen save={save} onDuel={noop} onPacks={noop} onBack={noop} />);
render("Ashenmere Heights Club", <AshenmereClubScreen save={save} onDuel={noop} onPacks={noop} onBack={noop} />);
render("Album Hall", <CenterScreen save={save} go={noop} onBack={noop} />);
render("Lyceum Hall", <CenterScreen save={save} scrollHall go={noop} onBack={noop} />);
render("Roost Hall", <CenterScreen save={save} roostHall go={noop} onBack={noop} />);
render("Lighthouse", <LighthouseScreen save={save} onBack={noop} />);
render("Fisher Cottage", <CottageScreen save={save} onBack={noop} />);
render("My Packs", <PacksScreen save={save} onOpenPack={noop} openBusy={false}
  onBuyPack={noop} buyBusy={false} onCollection={noop} onBack={noop} />);
render("Quest Log", <QuestLogScreen save={save} onAccept={noop} onClaim={noop} onBack={noop} />);

console.log(JSON.stringify({ results, total: totalUnopened(save) }));
`);

const bundle = join(tmp, "bundle.cjs");
execSync(
  `npx esbuild ${JSON.stringify(entry)} --bundle --platform=node --format=cjs --jsx=automatic ` +
  `--loader:.css=empty --loader:.webp=file --outfile=${JSON.stringify(bundle)} --log-level=error`,
  { cwd: root, stdio: "pipe", env: { ...process.env, NODE_PATH: join(root, "node_modules") } },
);
const out = execSync(`node ${JSON.stringify(bundle)}`, { cwd: root, encoding: "utf8" });
const { results, total } = JSON.parse(out.trim().split("\n").pop());

for (const r of results) {
  check(`renders ${r.name}`, r.ok, r.error ?? `${r.len} chars`);
}
check("totalUnopened sums all four pack types (2+1+3+4=10)", total === 10, `got ${total}`);

console.log(failures === 0 ? "\nALL PASS" : `\n${failures} FAILURES`);
process.exit(failures === 0 ? 0 : 1);
