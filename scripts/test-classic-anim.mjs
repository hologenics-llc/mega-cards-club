// Classic-only + 16-frame walk cycle guard (Nina/Quinn, Jan 1 2027):
// Rusty turned the isometric toggle off (Classic only, iso code
// dormant) and asked for recreated, more fluid walking animations
// for all characters with more frames.
//
// Quinn checks: pose math is continuous over 16 frames, the
// cycle is distance-tied (one footfall per tile at any paint
// rate), every player option / hair style / dress / glasses
// combination draws idle + all 16 walk frames without throwing
// and with distinct poses, idle breathing/blink is seeded and
// cache-bounded, and no UI/save/render path can enter isometric.
// Run: node scripts/test-classic-anim.mjs
import { execSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
let failures = 0;
const check = (name, cond, extra = "") => {
  console.log(`${cond ? "PASS" : "FAIL"} ${name}${extra ? " — " + extra : ""}`);
  if (!cond) failures++;
};

const tmp = mkdtempSync(join(tmpdir(), "mcc-classic-anim-"));
const entry = join(tmp, "entry.tsx");
writeFileSync(entry, `
import {
  CLASSIC_WALK_FRAMES, CLASSIC_STRIDE_PX, classicWalkFrameFromDistance,
  classicWalkPhaseFromDistance, classicWalkPoseParams,
  classicIdlePoseAt, classicSpriteCacheKey, quantizeClassicIdlePhase,
} from ${JSON.stringify(join(root, "src/classic-anim.ts"))};
import { CHARACTERS, drawDuelist } from ${JSON.stringify(join(root, "src/sprites.tsx"))};
import { normalizeSave } from ${JSON.stringify(join(root, "src/local-api.ts"))};
import { STEP_BUCKETS } from ${JSON.stringify(join(root, "src/perf.ts"))};

// Recording ctx: captures every primitive with style + transform
// so pose distinctness is measurable without a real canvas.
function recordingCtx() {
  const prims = [];
  let path = [];
  let m = [1, 0, 0, 1, 0, 0];
  const stack = [];
  const apply = (x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
  const ctx = {
    fillStyle: "", strokeStyle: "", lineWidth: 1, lineCap: "", lineJoin: "",
    save() { stack.push([...m]); },
    restore() { m = stack.pop() ?? m; },
    translate(x, y) { m = [m[0], m[1], m[2], m[3], m[4] + m[0] * x + m[2] * y, m[5] + m[1] * x + m[3] * y]; },
    scale(x, y) { m = [m[0] * x, m[1] * x, m[2] * y, m[3] * y, m[4], m[5]]; },
    beginPath() { path = []; },
    moveTo(x, y) { path.push(["M", ...apply(x, y)]); },
    lineTo(x, y) { path.push(["L", ...apply(x, y)]); },
    closePath() { path.push(["Z"]); },
    ellipse(x, y, rx, ry) { path.push(["E", ...apply(x, y), rx, ry]); },
    arc(x, y, r, a0, a1) { path.push(["A", ...apply(x, y), r, a0, a1]); },
    fillRect(x, y, w, h) {
      prims.push(["rect", ...apply(x, y), w, h, ctx.fillStyle]);
    },
    strokeRect(x, y, w, h) {
      prims.push(["srect", ...apply(x, y), w, h, ctx.strokeStyle]);
    },
    fill() { prims.push(["fill", JSON.stringify(path), ctx.fillStyle]); },
    stroke() { prims.push(["stroke", JSON.stringify(path), ctx.strokeStyle, ctx.lineWidth]); },
  };
  return { ctx, prims };
}
const signature = (prims) => JSON.stringify(prims.map((p) =>
  p.map((v) => typeof v === "number" ? Math.round(v * 100) / 100 : v)));

const out = {};
out.frames = CLASSIC_WALK_FRAMES;
out.stride = CLASSIC_STRIDE_PX;
out.stepBuckets = STEP_BUCKETS;
out.frameAt = [0, 3.9, 4, 28, 32, 60, 63.9, 64, 128, -4]
  .map((d) => classicWalkFrameFromDistance(d, 32));
out.frameAtInterior = [0, 5, 40, 75, 80]
  .map((d) => classicWalkFrameFromDistance(d, 40));
out.phaseAt = [0, 16, 32, 64].map((d) => classicWalkPhaseFromDistance(d, 32));
const poses = Array.from({ length: 16 }, (_, i) => classicWalkPoseParams(i + 1));
out.poses = poses;
out.poseDistinct = new Set(poses.map((p) => JSON.stringify(p))).size;
out.maxLegDelta = Math.max(...poses.map((p, i) =>
  Math.abs(p.legSwing - poses[(i + 1) % 16].legSwing)));
out.maxBobDelta = Math.max(...poses.map((p, i) =>
  Math.abs(p.bobY - poses[(i + 1) % 16].bobY)));

// Every player option, every facing, idle + 16 walk frames.
out.draws = 0;
out.drawErrors = [];
const aceSigs = { down: new Set(), left: new Set(), up: new Set() };
for (const c of CHARACTERS) {
  for (const dir of ["down", "up", "left", "right"]) {
    for (let frame = 0; frame <= 16; frame++) {
      try {
        const { ctx, prims } = recordingCtx();
        drawDuelist(ctx, c.appearance, dir, frame,
          frame === 0 ? { idlePhase: 0.3, blink: false } : undefined);
        out.draws++;
        if (c.id === "ace" && frame > 0 && aceSigs[dir]) {
          aceSigs[dir].add(signature(prims));
        }
        if (prims.length < 30) out.drawErrors.push(c.id + dir + frame + " sparse");
      } catch (e) {
        out.drawErrors.push(c.id + dir + frame + " " + String(e));
      }
    }
  }
}
out.aceDistinct = Object.fromEntries(
  Object.entries(aceSigs).map(([d, s]) => [d, s.size]));

// Every hair style + dress + glasses combination draws cleanly.
const HAIRS = ["cap", "long", "beanie", "ponytail", "bun", "spiky", "bob", "bucket", "swept"];
out.comboDraws = 0;
for (const hairStyle of HAIRS) {
  for (const dress of [false, true]) {
    for (const glasses of [false, true]) {
      const a = { skin: "#f2c49b", hair: "#5a3a22", top: "#2f6fd0",
        bottom: "#33415c", accent: "#d93a3a", shoes: "#f8f7ee",
        hairStyle, dress, glasses };
      for (const dir of ["down", "up", "left", "right"]) {
        for (const frame of [0, 1, 5, 9, 13]) {
          const { ctx } = recordingCtx();
          drawDuelist(ctx, a, dir, frame,
            frame === 0 ? { idlePhase: 0.6, blink: true } : undefined);
          out.comboDraws++;
        }
      }
    }
  }
}
// Idle blink actually changes the face; breath changes the pose.
const idleSig = (idle) => {
  const { ctx, prims } = recordingCtx();
  drawDuelist(ctx, CHARACTERS[4].appearance, "down", 0, idle);
  return signature(prims);
};
out.blinkDiffers = idleSig({ idlePhase: 0.2, blink: true })
  !== idleSig({ idlePhase: 0.2, blink: false });
out.breathDiffers = idleSig({ idlePhase: 0, blink: false })
  !== idleSig({ idlePhase: 0.5, blink: false });

// Idle seeding + cache keys.
out.idleSeeded = JSON.stringify(classicIdlePoseAt(123456, "milo"))
  === JSON.stringify(classicIdlePoseAt(123456, "milo"));
out.idleDesync = JSON.stringify(classicIdlePoseAt(123456, "milo"))
  !== JSON.stringify(classicIdlePoseAt(123456, "fern"));
let blinkSeen = false;
for (let t = 0; t < 20000; t += 40) {
  if (classicIdlePoseAt(t, "player").blink) { blinkSeen = true; break; }
}
out.blinkSeen = blinkSeen;
out.quantized = [0, 0.13, 0.5, 0.99, 1.2].map(quantizeClassicIdlePhase);
const keys = new Set();
for (const dir of ["down", "up", "left", "right"]) {
  for (let f = 1; f <= 16; f++) keys.add(classicSpriteCacheKey(dir, f));
  for (let q = 0; q < 8; q++) for (const blink of [false, true]) {
    keys.add(classicSpriteCacheKey(dir, 0, { idlePhase: q / 8, blink }));
  }
}
out.cacheKeysPerCharacter = keys.size;

// Classic-only save migration: even explicit isometric -> classic.
const base = { epoch: 2, flags: { story: 6 }, currency: 77, medal: true };
out.isoSaveClassic = normalizeSave({ ...base,
  settings: { townView: "isometric", townViewDefaultVersion: 1 },
})?.settings.townView === "classic";
out.progressKept = normalizeSave({ ...base,
  settings: { townView: "isometric", townViewDefaultVersion: 1 },
})?.currency === 77;
console.log(JSON.stringify(out));
`);

const bundle = join(tmp, "bundle.cjs");
execSync(
  `npx esbuild ${JSON.stringify(entry)} --bundle --platform=node --format=cjs --jsx=automatic ` +
  `--loader:.css=empty --loader:.webp=file --outfile=${JSON.stringify(bundle)} --log-level=error`,
  { cwd: root, stdio: "pipe", env: { ...process.env, NODE_PATH: join(root, "node_modules") } },
);
const out = JSON.parse(
  execSync(`node ${JSON.stringify(bundle)}`, { cwd: root, encoding: "utf8" })
    .trim().split("\n").pop(),
);

check("walk cycle is 16 frames over a two-tile stride",
  out.frames === 16 && out.stride === 64);
check("discrete mode paints 8 sub-frames/tile (every walk frame once per stride)",
  out.stepBuckets === 8);
check("frame is distance-tied: 4px/frame, wraps at stride, negative safe",
  JSON.stringify(out.frameAt) === JSON.stringify([1, 1, 2, 8, 9, 16, 16, 1, 1, 16]),
  JSON.stringify(out.frameAt));
check("interior tile size (40px) keeps one footfall per tile",
  JSON.stringify(out.frameAtInterior) === JSON.stringify([1, 2, 9, 16, 1]),
  JSON.stringify(out.frameAtInterior));
check("phase wraps per stride",
  JSON.stringify(out.phaseAt) === JSON.stringify([0, 0.25, 0.5, 0]));
check("all 16 poses distinct and continuous (no pose jumps)",
  out.poseDistinct === 16 && out.maxLegDelta < 0.4 && out.maxBobDelta < 0.2,
  `legΔ=${out.maxLegDelta.toFixed(3)} bobΔ=${out.maxBobDelta.toFixed(3)}`);
check("contact/passing map: leg extremes at 1/9, knee peaks at 5/13, bob 2/cycle",
  out.poses[0].legSwing === 1 && out.poses[8].legSwing === -1
    && out.poses[4].kneeR === 1 && out.poses[12].kneeL === 1
    && out.poses[0].bobY < out.poses[4].bobY
    && Math.abs(out.poses[0].bobY - out.poses[8].bobY) < 1e-9);
check("arms counter-swing the legs; hair/hem lag the sway",
  out.poses.every((p) => Math.sign(p.armSwing) !== Math.sign(p.legSwing)
    || Math.abs(p.legSwing) < 0.4)
    && out.poses[4].hairSway !== out.poses[4].swayX);
check(`all 5 players x 4 facings x idle+16 frames draw clean (${out.draws})`,
  out.draws === 5 * 4 * 17 && out.drawErrors.length === 0,
  out.drawErrors.slice(0, 4).join("; "));
check("Ace walk poses are visually distinct every frame (down/left/up)",
  out.aceDistinct.down === 16 && out.aceDistinct.left === 16
    && out.aceDistinct.up === 16, JSON.stringify(out.aceDistinct));
check(`every hair/dress/glasses combo draws clean (${out.comboDraws})`,
  out.comboDraws === 9 * 2 * 2 * 4 * 5);
check("idle blink + breathing change the sprite",
  out.blinkDiffers && out.breathDiffers);
check("idle is seeded per character and blinks on schedule",
  out.idleSeeded && out.idleDesync && out.blinkSeen);
check("idle breath quantizes to 8 cache steps",
  JSON.stringify(out.quantized) === JSON.stringify([0, 0.125, 0.5, 0.875, 0.125]),
  JSON.stringify(out.quantized));
check("sprite cache bounded per character (4 dirs x 16 walk + 16 idle = 128)",
  out.cacheKeysPerCharacter === 128, String(out.cacheKeysPerCharacter));
check("explicit isometric save migrates to Classic, progress kept",
  out.isoSaveClassic && out.progressKept);

// Source guards: no way to enter isometric.
const overworld = readFileSync(join(root, "src/Overworld.tsx"), "utf8");
const app = readFileSync(join(root, "src/App.tsx"), "utf8");
const localApi = readFileSync(join(root, "src/local-api.ts"), "utf8");
check("render layer forces Classic (isoActive constant false, code dormant)",
  overworld.includes("const isoActive = false;")
    && !overworld.includes('props.townView === "isometric"'));
check("no toggle UI anywhere (Help + quick menu)",
  !app.includes("Isometric (optional)") && !app.includes("onTownViewChange")
    && !overworld.includes("tap to switch"));
check("save layer forces Classic; setTownView cannot select isometric",
  localApi.includes('townView: "classic" as const')
    && !localApi.includes('args.townView === "isometric" ? "isometric"'));
check("classic idle paints zero frames (idle timer iso-gated, iso off)",
  overworld.includes("isoActiveRef.current && !isFrozen() && tierRef.current < 2")
    && overworld.includes("const isoActive = false;"));
check("walk frame derives from travelled distance in town + interior",
  overworld.includes("classicWalkFrameFromDistance(ent.walkDist, TILE)")
    && readFileSync(join(root, "src/Interior.tsx"), "utf8")
      .includes("classicWalkFrameFromDistance(w.walkDist, TILE)"));

console.log(failures ? `\n${failures} FAILURES` : "\nALL PASS");
process.exit(failures ? 1 : 0);
