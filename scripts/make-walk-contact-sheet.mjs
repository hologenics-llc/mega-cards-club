// Walk-animation contact sheet (Nina): renders the classic
// cycle (16f front/back, 24f profile east/west) plus an idle
// breathing/blink strip, as SVG (vector, from the same recording
// ctx the Quinn guard uses) with a JSON sidecar of primitives
// for rasterizing to PNG.
// Run: node scripts/make-walk-contact-sheet.mjs [out.svg]
import { execSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const outSvg = process.argv[2] ?? join(root, "walk-contact-sheet.svg");

const tmp = mkdtempSync(join(tmpdir(), "mcc-walk-sheet-"));
const entry = join(tmp, "entry.tsx");
writeFileSync(entry, `
import { CHARACTERS, drawDuelist } from ${JSON.stringify(join(root, "src/sprites.tsx"))};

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
    fillRect(x, y, w, h) { prims.push(["rect", ...apply(x, y), w, h, ctx.fillStyle]); },
    strokeRect(x, y, w, h) { prims.push(["srect", ...apply(x, y), w, h, ctx.strokeStyle, ctx.lineWidth]); },
    fill() { prims.push(["fill", path, ctx.fillStyle]); },
    stroke() { prims.push(["stroke", path, ctx.strokeStyle, ctx.lineWidth]); },
  };
  return { ctx, prims };
}

const byId = (id) => CHARACTERS.find((c) => c.id === id).appearance;
const dress = { skin: "#f2c49b", hair: "#e8e3d3", top: "#c77dff",
  bottom: "#7b2ff7", accent: "#ffd60a", shoes: "#4a3220",
  hairStyle: "bun", dress: true };
const rows = [
  { label: "Ace — down (16f)", appearance: byId("ace"), dir: "down" },
  { label: "Ace — left profile (24f)", appearance: byId("ace"), dir: "left" },
  { label: "Nova — down, long hair", appearance: byId("nova"), dir: "down" },
  { label: "Skye — left profile, ponytail", appearance: byId("skye"), dir: "left" },
  { label: "Jun — down, glasses", appearance: byId("jun"), dir: "down" },
  { label: "Dress + bun — down", appearance: dress, dir: "down" },
];
const out = { rows: [] };
for (const row of rows) {
  const cells = [];
  const maxFrame = (row.dir === "left" || row.dir === "right") ? 24 : 16;
  for (let frame = 1; frame <= maxFrame; frame++) {
    const { ctx, prims } = recordingCtx();
    drawDuelist(ctx, row.appearance, row.dir, frame);
    cells.push(prims);
  }
  out.rows.push({ label: row.label, cells });
}
// Idle strip: breath phases + blink.
const idleCells = [];
for (const idle of [
  { idlePhase: 0, blink: false }, { idlePhase: 0.25, blink: false },
  { idlePhase: 0.5, blink: false }, { idlePhase: 0.75, blink: false },
  { idlePhase: 0.5, blink: true },
]) {
  const { ctx, prims } = recordingCtx();
  drawDuelist(ctx, byId("jun"), "down", 0, idle);
  idleCells.push(prims);
}
out.rows.push({ label: "Jun — idle + blink", cells: idleCells });
console.log(JSON.stringify(out));
`);

const bundle = join(tmp, "bundle.cjs");
execSync(
  `npx esbuild ${JSON.stringify(entry)} --bundle --platform=node --format=cjs --jsx=automatic ` +
  `--loader:.css=empty --loader:.webp=file --outfile=${JSON.stringify(bundle)} --log-level=error`,
  { cwd: root, stdio: "pipe", env: { ...process.env, NODE_PATH: join(root, "node_modules") } },
);
const data = JSON.parse(
  execSync(`node ${JSON.stringify(bundle)}`, { cwd: root, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 })
    .trim().split("\n").pop(),
);

const SCALE = 3, CELL_W = 32 * SCALE, CELL_H = 36 * SCALE;
const LABEL_W = 190, ROW_H = CELL_H + 18;
const width = LABEL_W + 24 * CELL_W + 12;
const height = data.rows.length * ROW_H + 34;
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;");
function primSvg(prim, ox, oy) {
  const [kind, a, b, c, d, e, f] = prim;
  if (kind === "rect") {
    return `<rect x="${ox + a * SCALE}" y="${oy + b * SCALE}" width="${c * SCALE}" height="${d * SCALE}" fill="${e}"/>`;
  }
  if (kind === "srect") {
    return `<rect x="${ox + a * SCALE}" y="${oy + b * SCALE}" width="${c * SCALE}" height="${d * SCALE}" fill="none" stroke="${e}" stroke-width="${(f ?? 1) * SCALE}"/>`;
  }
  const path = a;
  const parts = [];
  for (const seg of path) {
    if (seg[0] === "M") parts.push(`M${ox + seg[1] * SCALE},${oy + seg[2] * SCALE}`);
    else if (seg[0] === "L") parts.push(`L${ox + seg[1] * SCALE},${oy + seg[2] * SCALE}`);
    else if (seg[0] === "Z") parts.push("Z");
    else if (seg[0] === "E") {
      parts.push(`M${ox + (seg[1] - seg[3]) * SCALE},${oy + seg[2] * SCALE}` +
        `a${seg[3] * SCALE},${seg[4] * SCALE} 0 1,0 ${seg[3] * 2 * SCALE},0` +
        `a${seg[3] * SCALE},${seg[4] * SCALE} 0 1,0 ${-seg[3] * 2 * SCALE},0`);
    } else if (seg[0] === "A") {
      const [, cx, cy, r, a0, a1] = seg;
      const steps = 16;
      for (let i = 0; i <= steps; i++) {
        const t = a0 + (a1 - a0) * i / steps;
        const x = ox + (cx + Math.cos(t) * r) * SCALE;
        const y = oy + (cy + Math.sin(t) * r) * SCALE;
        parts.push(`${i === 0 ? "M" : "L"}${x},${y}`);
      }
    }
  }
  const dAttr = parts.join(" ");
  if (kind === "fill") return `<path d="${dAttr}" fill="${b}"/>`;
  return `<path d="${dAttr}" fill="none" stroke="${b}" stroke-width="${(c ?? 1) * SCALE}" stroke-linecap="round" stroke-linejoin="round"/>`;
}

let svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">`;
svg += `<rect width="${width}" height="${height}" fill="#fdf6df"/>`;
svg += `<text x="12" y="22" font-family="Verdana,sans-serif" font-size="16" font-weight="900" fill="#1b2340">Creatures of Aeldermark — classic walk cycle — 16f front/back, 24f profile</text>`;
data.rows.forEach((row, ri) => {
  const oy = 34 + ri * ROW_H;
  svg += `<text x="12" y="${oy + CELL_H / 2}" font-family="Verdana,sans-serif" font-size="12" font-weight="700" fill="#1b2340">${esc(row.label)}</text>`;
  row.cells.forEach((prims, ci) => {
    const ox = LABEL_W + ci * CELL_W;
    svg += `<rect x="${ox}" y="${oy}" width="${CELL_W}" height="${CELL_H}" fill="${ci % 2 ? "#f3e9c8" : "#fffdf2"}" stroke="#d8c690"/>`;
    // ground line at feet
    svg += `<line x1="${ox}" y1="${oy + 35.4 * SCALE}" x2="${ox + CELL_W}" y2="${oy + 35.4 * SCALE}" stroke="#b7a86a" stroke-width="1"/>`;
    for (const prim of prims) svg += primSvg(prim, ox, oy);
    svg += `<text x="${ox + CELL_W / 2}" y="${oy + CELL_H + 13}" text-anchor="middle" font-family="Verdana,sans-serif" font-size="10" fill="#5a4632">${ci + 1}</text>`;
  });
});
svg += "</svg>";
writeFileSync(outSvg, svg);
writeFileSync(outSvg.replace(/\.svg$/, ".json"), JSON.stringify(data));
console.log(`wrote ${outSvg} (${width}x${height}) + JSON sidecar`);
