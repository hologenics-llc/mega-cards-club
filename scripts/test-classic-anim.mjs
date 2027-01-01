// Classic-only + 16-frame walk cycle guard (Nina/Quinn, Jan 1 2027):
// Rusty turned the isometric toggle off (Classic only, iso code
// dormant) and asked for recreated, more fluid walking animations
// for all characters with more frames.
//
// Quinn checks: pose math is continuous over 16 frames, the
// cycle is distance-tied (front/back two footfalls per tile;
// profile east/west a 1.5-tile/24-frame cycle so it does not
// read as running in place — Rusty Jan 1 2027), the stance
// foot is ground-locked in both (relative velocity
// exactly -ground speed, sampled world position constant
// through stance — the Jan 1 2027 foot-skate regression),
// every player option / hair style / dress / glasses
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
  CLASSIC_WALK_FRAMES, CLASSIC_STRIDE_PX, CLASSIC_FRAME_PX,
  CLASSIC_FOOT_AMP_GROUND_PX, CLASSIC_FOOT_AMP_SPRITE_PX,
  CLASSIC_PROFILE_WALK_FRAMES, CLASSIC_PROFILE_STRIDE_TILES,
  CLASSIC_PROFILE_STANCE_FRACTION,
  CLASSIC_PROFILE_FOOT_AMP_GROUND_PX,
  CLASSIC_PROFILE_FOOT_AMP_SPRITE_PX, classicWalkFramesFor,
  classicWalkFrameFromDistance,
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
out.frameAt = [0, 1.9, 2, 14, 16, 30, 31.9, 32, 64, -2]
  .map((d) => classicWalkFrameFromDistance(d, 32));
out.frameAtInterior = [0, 2.5, 20, 37.5, 40]
  .map((d) => classicWalkFrameFromDistance(d, 40));
out.phaseAt = [0, 8, 16, 32].map((d) => classicWalkPhaseFromDistance(d, 32));
out.framePx = CLASSIC_FRAME_PX;
out.footAmpGround = CLASSIC_FOOT_AMP_GROUND_PX;
out.footAmpSprite = CLASSIC_FOOT_AMP_SPRITE_PX;
const poses = Array.from({ length: 16 }, (_, i) => classicWalkPoseParams(i + 1));
out.poses = poses;
out.poseDistinct = new Set(poses.map((p) => JSON.stringify(p))).size;
out.maxLegDelta = Math.max(...poses.map((p, i) =>
  Math.abs(p.legSwing - poses[(i + 1) % 16].legSwing)));
out.maxBobDelta = Math.max(...poses.map((p, i) =>
  Math.abs(p.bobY - poses[(i + 1) % 16].bobY)));
// Ground-lock: for every frame where a foot is in stance and
// stays in stance next frame, relative velocity in ground px
// per ground px travelled must be exactly -1 (foot world
// position constant). Also sample world position directly:
// body distance + travel*AMP is constant through stance.
out.stanceVelocities = [];
out.stanceWorldSpread = 0;
for (const side of ["footL", "footR"]) {
  let world0 = null;
  poses.forEach((p, i) => {
    const foot = p[side];
    const next = poses[(i + 1) % 16][side];
    if (foot.stance) {
      const world = i * CLASSIC_FRAME_PX
        + foot.travel * CLASSIC_FOOT_AMP_GROUND_PX;
      if (world0 === null) world0 = world;
      out.stanceWorldSpread = Math.max(out.stanceWorldSpread,
        Math.abs(world - world0));
      if (next.stance) {
        out.stanceVelocities.push(
          (next.travel - foot.travel) * CLASSIC_FOOT_AMP_GROUND_PX
            / CLASSIC_FRAME_PX);
      }
    } else {
      world0 = null;
    }
  });
}
out.swingLiftPeak = Math.max(...poses.map((p) =>
  Math.max(p.footL.lift, p.footR.lift)));
out.stanceLiftMax = Math.max(...poses.flatMap((p) =>
  [p.footL, p.footR].filter((f) => f.stance).map((f) => f.lift)));

// Profile (east/west): 24 frames over 1.5 tiles, stance 40%,
// drawn amp capped 6.5px (legs too long at exact lock),
// calmer arms/bob. Normalized stance trajectory stays linear.
out.profileFrames = CLASSIC_PROFILE_WALK_FRAMES;
out.profileStrideTiles = CLASSIC_PROFILE_STRIDE_TILES;
out.profileStance = CLASSIC_PROFILE_STANCE_FRACTION;
out.profileAmpGround = CLASSIC_PROFILE_FOOT_AMP_GROUND_PX;
out.profileAmpSprite = CLASSIC_PROFILE_FOOT_AMP_SPRITE_PX;
out.framesFor = ["down", "up", "left", "right"].map(classicWalkFramesFor);
out.profileFrameAt = [0, 2, 30, 46, 47.9, 48, 96, -2]
  .map((d) => classicWalkFrameFromDistance(d, 32, "left"));
out.profileFrameAtInterior = [0, 20, 40, 59, 60]
  .map((d) => classicWalkFrameFromDistance(d, 40, "right"));
out.profilePhaseAt = [0, 24, 48].map((d) =>
  classicWalkPhaseFromDistance(d, 32, "left"));
const pposes = Array.from({ length: 24 }, (_, i) =>
  classicWalkPoseParams(i + 1, "left"));
out.profilePoses = pposes;
out.profileDistinct = new Set(pposes.map((p) => JSON.stringify(p))).size;
out.profileMaxLegDelta = Math.max(...pposes.map((p, i) =>
  Math.abs(p.legSwing - pposes[(i + 1) % 24].legSwing)));
out.profileStanceVelocities = [];
out.profileStanceWorldSpread = 0;
for (const side of ["footL", "footR"]) {
  let world0 = null;
  // Walk two cycles so stance runs crossing the wrap are sampled.
  for (let i = 0; i < 48; i++) {
    const foot = pposes[i % 24][side];
    const next = pposes[(i + 1) % 24][side];
    if (foot.stance) {
      const world = i * CLASSIC_FRAME_PX
        + foot.travel * CLASSIC_PROFILE_FOOT_AMP_GROUND_PX;
      if (world0 === null) world0 = world;
      out.profileStanceWorldSpread = Math.max(
        out.profileStanceWorldSpread, Math.abs(world - world0));
      if (next.stance) {
        out.profileStanceVelocities.push(
          (next.travel - foot.travel)
            * CLASSIC_PROFILE_FOOT_AMP_GROUND_PX / CLASSIC_FRAME_PX);
      }
    } else {
      world0 = null;
    }
  }
}
out.profileArmPeak = Math.max(...pposes.map((p) => Math.abs(p.armSwing)));
out.frontArmPeak = Math.max(...poses.map((p) => Math.abs(p.armSwing)));
out.profileBobRange = Math.max(...pposes.map((p) => p.bobY))
  - Math.min(...pposes.map((p) => p.bobY));
out.frontBobRange = Math.max(...poses.map((p) => p.bobY))
  - Math.min(...poses.map((p) => p.bobY));
out.profileSwingLiftPeak = Math.max(...pposes.map((p) =>
  Math.max(p.footL.lift, p.footR.lift)));
out.profileStanceLiftMax = Math.max(...pposes.flatMap((p) =>
  [p.footL, p.footR].filter((f) => f.stance).map((f) => f.lift)));

// Every player option, every facing, idle + 16 walk frames.
out.draws = 0;
out.drawErrors = [];
const aceSigs = { down: new Set(), left: new Set(), up: new Set(),
  right: new Set() };
for (const c of CHARACTERS) {
  for (const dir of ["down", "up", "left", "right"]) {
    const maxFrame = (dir === "left" || dir === "right") ? 24 : 16;
    for (let frame = 0; frame <= maxFrame; frame++) {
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
        const frames = (dir === "left" || dir === "right")
        ? [0, 1, 7, 13, 19, 24] : [0, 1, 5, 9, 13];
      for (const frame of frames) {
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
  const maxFrame = (dir === "left" || dir === "right") ? 24 : 16;
  for (let f = 1; f <= maxFrame; f++) keys.add(classicSpriteCacheKey(dir, f));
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

check("walk cycle is 16 frames over a one-tile stride (two footfalls/tile)",
  out.frames === 16 && out.stride === 32 && out.framePx === 2);
check("discrete mode paints 12 sub-frames/tile (2.7px body jumps)",
  out.stepBuckets === 12);
check("frame is distance-tied: 2px/frame, wraps at stride, negative safe",
  JSON.stringify(out.frameAt) === JSON.stringify([1, 1, 2, 8, 9, 16, 16, 1, 1, 16]),
  JSON.stringify(out.frameAt));
check("interior tile size (40px) keeps two footfalls per tile",
  JSON.stringify(out.frameAtInterior) === JSON.stringify([1, 2, 9, 16, 1]),
  JSON.stringify(out.frameAtInterior));
check("profile cycle: 24 frames over 1.5 tiles, stance 40%, capped amp",
  out.profileFrames === 24 && out.profileStrideTiles === 1.5
    && out.profileStance === 0.40
    && Math.abs(out.profileAmpGround - 9.6) < 1e-9
    && Math.abs(out.profileAmpSprite - 6.5) < 1e-9
    && JSON.stringify(out.framesFor) === JSON.stringify([16, 16, 24, 24]));
check("profile frame distance-tied: 2px/frame, wraps at 48px (1.5 tiles)",
  JSON.stringify(out.profileFrameAt) === JSON.stringify([1, 2, 16, 24, 24, 1, 1, 24])
    && JSON.stringify(out.profilePhaseAt) === JSON.stringify([0, 0.5, 0]),
  JSON.stringify(out.profileFrameAt));
check("profile interior (40px tile): 1.5-tile cycle wraps at 60px",
  JSON.stringify(out.profileFrameAtInterior) === JSON.stringify([1, 9, 17, 24, 1]),
  JSON.stringify(out.profileFrameAtInterior));
check("profile stance foot ground-locked: velocity exactly -ground speed",
  out.profileStanceVelocities.length >= 16
    && out.profileStanceVelocities.every((v) => Math.abs(v + 1) < 1e-9),
  JSON.stringify(out.profileStanceVelocities));
check("profile stance world position constant through stance (no skate)",
  out.profileStanceWorldSpread < 1e-9,
  String(out.profileStanceWorldSpread));
check("profile swing lifts, stance never lifts; poses distinct/continuous",
  out.profileSwingLiftPeak > 0.98 && out.profileStanceLiftMax === 0
    && out.profileDistinct === 24 && out.profileMaxLegDelta < 0.35,
  `legΔ=${out.profileMaxLegDelta.toFixed(3)}`);
check("profile contacts at 1/13, arms + bob calmer than front/back",
  out.profilePoses[0].footL.stance && out.profilePoses[0].legSwing > 0.90
    && out.profilePoses[12].footR.stance
    && out.profilePoses[12].legSwing < -0.90
    && out.profileArmPeak < out.frontArmPeak * 0.7
    && out.profileBobRange < out.frontBobRange,
  `arm ${out.profileArmPeak.toFixed(2)} vs ${out.frontArmPeak.toFixed(2)}`);
check("profile drawn amp capped for chibi legs: town ~63% / interior ~54% ground-lock (documented skate tradeoff)",
  Math.abs(out.profileAmpSprite * (30 / 32) / out.profileAmpGround - 0.63) < 0.01
    && Math.abs(out.profileAmpSprite / (40 * 1.5 * 0.40 / 2) - 0.54) < 0.01
    && 2 * out.profileAmpSprite + 1.2 < 15); // max shoe split px
check("stance foot ground-locked: relative velocity exactly -ground speed",
  out.stanceVelocities.length >= 12
    && out.stanceVelocities.every((v) => Math.abs(v + 1) < 1e-9),
  JSON.stringify(out.stanceVelocities));
check("stance foot world position constant through stance (no skate)",
  out.stanceWorldSpread < 1e-9, String(out.stanceWorldSpread));
check("swing foot lifts, stance foot never lifts",
  out.swingLiftPeak === 1 && out.stanceLiftMax === 0);
check("drawn amplitude near ground-lock (town 96%, interior 82%)",
  Math.abs(out.footAmpSprite * (30 / 32) / out.footAmpGround - 0.96) < 0.01
    && Math.abs(out.footAmpSprite / 10 - 0.82) < 0.01,
  String(out.footAmpSprite));
check("phase wraps per stride",
  JSON.stringify(out.phaseAt) === JSON.stringify([0, 0.25, 0.5, 0]));
check("all 16 poses distinct and continuous (no pose jumps)",
  out.poseDistinct === 16 && out.maxLegDelta < 0.4 && out.maxBobDelta < 0.2,
  `legΔ=${out.maxLegDelta.toFixed(3)} bobΔ=${out.maxBobDelta.toFixed(3)}`);
check("contact/passing map: leg extremes at 1/9, knee peaks at 5/13, bob 2/cycle",
  out.poses[0].legSwing === 1 && out.poses[8].legSwing === -1
    && out.poses[0].footL.stance && out.poses[8].footR.stance
    && out.poses[4].kneeR === 1 && out.poses[12].kneeL === 1
    && out.poses[0].bobY < out.poses[4].bobY
    && Math.abs(out.poses[0].bobY - out.poses[8].bobY) < 1e-9);
check("arms counter-swing the legs; hair/hem lag the sway",
  out.poses.every((p) => Math.sign(p.armSwing) !== Math.sign(p.legSwing)
    || Math.abs(p.legSwing) < 0.4)
    && out.poses[4].hairSway !== out.poses[4].swayX);
check(`all 5 players x 4 facings x idle+walk frames draw clean (${out.draws})`,
  out.draws === 5 * (2 * 17 + 2 * 25) && out.drawErrors.length === 0,
  out.drawErrors.slice(0, 4).join("; "));
check("Ace walk poses visually distinct every frame (16 front, 24 profile)",
  out.aceDistinct.down === 16 && out.aceDistinct.left === 24
    && out.aceDistinct.right === 24
    && out.aceDistinct.up === 16, JSON.stringify(out.aceDistinct));
check(`every hair/dress/glasses combo draws clean (${out.comboDraws})`,
  out.comboDraws === 9 * 2 * 2 * (2 * 5 + 2 * 6));
check("idle blink + breathing change the sprite",
  out.blinkDiffers && out.breathDiffers);
check("idle is seeded per character and blinks on schedule",
  out.idleSeeded && out.idleDesync && out.blinkSeen);
check("idle breath quantizes to 8 cache steps",
  JSON.stringify(out.quantized) === JSON.stringify([0, 0.125, 0.5, 0.875, 0.125]),
  JSON.stringify(out.quantized));
check("sprite cache bounded per character (2x32 front + 2x40 profile = 144)",
  out.cacheKeysPerCharacter === 144, String(out.cacheKeysPerCharacter));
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
check("walk frame derives from travelled distance + facing (profile cycle)",
  overworld.includes("classicWalkFrameFromDistance(ent.walkDist, TILE, ent.facing)")
    && readFileSync(join(root, "src/Interior.tsx"), "utf8")
      .includes("classicWalkFrameFromDistance(w.walkDist, TILE, w.facing)"));

console.log(failures ? `\n${failures} FAILURES` : "\nALL PASS");
process.exit(failures ? 1 : 0);
