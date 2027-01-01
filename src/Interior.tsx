// GBC-style house interior: upstairs bedroom + downstairs, where the
// story opening happens. The player wakes in the bedroom (plushies in
// the corner, bed in the middle, TV on a table against the top wall
// with a game system under it, PC in the corner for deck building,
// wooden plank floor, stairs a few tiles right of the bed), Mother calls
// them downstairs, and she sends them to Master Aldric.
//
// Same control language as the town overworld: arrows/WASD + Enter/Z,
// on-screen D-pad + A/B, and tap-to-move with BFS pathfinding.

import { useEffect, useRef, useState } from "react";
import {
  characterById, drawDuelist, DuelistSprite,
  type Appearance, type Facing,
} from "./sprites";
import {
  AutoQuality, BG_SCALES, PLAYER_STEP_MS, PaintMeter,
  SMOOTH_PLAYER_STEP_MS, STEP_BUCKETS,
  fitOverlayCanvas, getQualityPref, isSmooth,
} from "./perf";
import {
  classicIdlePoseAt, classicSpriteCacheKey,
  classicWalkFrameFromDistance, type ClassicIdleOptions,
} from "./classic-anim";

export type HomeRoom = "bedroom" | "downstairs";
export type HomeSpawn = "bed" | "stairs" | "door";

const MAP_W = 12;
const MAP_H = 9;
const TILE = 40;

const MOM_APPEARANCE: Appearance = {
  skin: "#f2c49b", hair: "#6a4c2f", top: "#ef6aa5", bottom: "#4361ee",
  accent: "#ffd60a", shoes: "#4a3220", hairStyle: "bun", dress: true,
};

type ObjKind =
  | "plushies" | "tv" | "pc" | "bookshelf" | "bed" | "plant"
  | "stairsDown" | "stairsUp" | "kitchen" | "fridge" | "table"
  | "couch" | "doorMat" | "rug";

interface RoomObj {
  kind: ObjKind; x: number; y: number; w: number; h: number;
  label: string; walkable?: boolean;
}

const BEDROOM: RoomObj[] = [
  { kind: "plushies", x: 1, y: 1, w: 2, h: 1, label: "Plushies" },
  { kind: "tv", x: 4, y: 1, w: 2, h: 2, label: "TV" },
  { kind: "bookshelf", x: 7, y: 1, w: 1, h: 1, label: "Bookshelf" },
  { kind: "pc", x: 10, y: 1, w: 1, h: 2, label: "PC" },
  { kind: "bed", x: 5, y: 4, w: 2, h: 2, label: "Bed" },
  { kind: "rug", x: 4, y: 6, w: 4, h: 2, label: "Rug", walkable: true },
  { kind: "stairsDown", x: 9, y: 5, w: 1, h: 1, label: "Stairs down", walkable: true },
  { kind: "plant", x: 1, y: 7, w: 1, h: 1, label: "Plant" },
];

const DOWNSTAIRS: RoomObj[] = [
  { kind: "kitchen", x: 1, y: 1, w: 3, h: 1, label: "Kitchen" },
  { kind: "fridge", x: 1, y: 2, w: 1, h: 1, label: "Fridge" },
  { kind: "table", x: 4, y: 3, w: 2, h: 1, label: "Table" },
  { kind: "stairsUp", x: 9, y: 2, w: 1, h: 1, label: "Stairs up", walkable: true },
  { kind: "plant", x: 10, y: 1, w: 1, h: 1, label: "Plant" },
  { kind: "rug", x: 3, y: 5, w: 5, h: 2, label: "Rug", walkable: true },
  { kind: "couch", x: 7, y: 6, w: 3, h: 1, label: "Couch" },
  { kind: "doorMat", x: 5, y: 7, w: 1, h: 1, label: "Front door", walkable: true },
  { kind: "bookshelf", x: 1, y: 6, w: 1, h: 1, label: "Bookshelf" },
];

const MOM_POS: [number, number] = [4, 2];

interface Dialogue {
  speaker: string;
  appearance?: Appearance;
  lines: string[];
  choices?: { label: string; action: () => void }[];
  onDone?: () => void;
}

const DIRS: Record<Facing, [number, number]> = {
  up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0],
};

// One tile-to-tile step in flight (see Overworld/perf.ts).
interface Step {
  fx: number; fy: number; startAt: number; dur: number; bucket: number;
  baseDist: number; // classic walk distance at step start
}

interface Engine {
  paint: () => number;
  tryStartPlayer: (now: number) => void;
  ensureLoop: () => void;
  tick: (now: number) => void;
}

export interface InteriorProps {
  playerName: string;
  character: string;
  storyStage: number;
  hasDeck: boolean;
  // Optional: island medal progress, for Mother's dialogue. The parent
  // can pass save.medal / save.harborMedal; undefined = unknown.
  medal?: boolean;
  harborMedal?: boolean;
  initialRoom: HomeRoom;
  spawn: HomeSpawn;
  onAdvanceStory: (stage: number) => void;
  onExitTown: () => void;
  onOpenDeckLab: () => void;
  onOpenProfile: () => void;
}

export function objectiveFor(stage: number): string {
  switch (stage) {
    case 1: return "Objective: Go downstairs — Mother is calling!";
    case 2: return "Objective: Talk to Mother downstairs.";
    case 3: return "Objective: Visit Master Aldric at his hall (west side of town, red roof). Then: two clubs on this island, two medals, and the ferry.";
    case 5: return "Objective: Choose your starter deck from Master Aldric — then earn both island medals (Grove + Tide) for Captain June's ferry.";
    default: return "";
  }
}

export function Interior(props: InteriorProps) {
  // Two stacked canvases: low-res static room + crisp
  // display-resolution overlay (sprites, name tags, TV text).
  const bgCanvasRef = useRef<HTMLCanvasElement>(null);
  const fgCanvasRef = useRef<HTMLCanvasElement>(null);
  const [room, setRoom] = useState<HomeRoom>(props.initialRoom);
  const [dialogue, setDialogue] = useState<Dialogue | null>(null);
  const [lineIdx, setLineIdx] = useState(0);
  const [typedDone, setTypedDone] = useState(false);
  const typedCountRef = useRef(0);
  const typeSpanRef = useRef<HTMLSpanElement>(null);
  const [prompt, setPrompt] = useState("");
  const promptRef = useRef("");
  const qualityRef = useRef<AutoQuality | null>(null);
  if (!qualityRef.current) qualityRef.current = new AutoQuality(getQualityPref());
  const smooth = isSmooth(qualityRef.current.pref);
  const [tier, setTier] = useState(qualityRef.current.tier);
  const tierRef = useRef(tier);
  tierRef.current = tier;
  const meterRef = useRef<PaintMeter | null>(null);
  if (!meterRef.current) meterRef.current = new PaintMeter();
  const sched = useRef({ raf: 0, detailTimer: 0, lastTickAt: 0, frozenAt: 0 });
  const engineRef = useRef<Engine | null>(null);
  const propsRef = useRef(props);
  propsRef.current = props;
  const dialogueRef = useRef(dialogue);
  dialogueRef.current = dialogue;
  const dialogueSyncRef = useRef(false);
  const roomRef = useRef(room);
  roomRef.current = room;

  const spawnFor = (r: HomeRoom, spawn: HomeSpawn): { x: number; y: number; facing: Facing } => {
    if (r === "bedroom") {
      return spawn === "stairs"
        ? { x: 8, y: 5, facing: "left" }
        : { x: 4, y: 5, facing: "right" }; // beside the bed
    }
    return spawn === "door"
      ? { x: 5, y: 6, facing: "up" }
      : { x: 8, y: 2, facing: "left" }; // foot of the stairs
  };

  const world = useRef<{
    px: number; py: number; tx: number; ty: number; facing: Facing;
    moving: boolean; frame: number; step: Step | null; walkDist: number;
    held: Facing[]; queuedDir: Facing | null; pathQueue: [number, number][];
    pendingIncrystalct: [number, number] | null; wakeDone: boolean; left: boolean;
  } | null>(null);
  if (!world.current) {
    const s = spawnFor(props.initialRoom, props.spawn);
    world.current = {
      px: s.x, py: s.y, tx: s.x, ty: s.y, facing: s.facing,
      moving: false, frame: 0, step: null, walkDist: 0,
      held: [], queuedDir: null, pathQueue: [], pendingIncrystalct: null,
      wakeDone: false, left: false,
    };
  }

  const objects = () => (roomRef.current === "bedroom" ? BEDROOM : DOWNSTAIRS);
  const objAt = (x: number, y: number): RoomObj | undefined =>
    objects().find((o) => x >= o.x && x < o.x + o.w && y >= o.y && y < o.y + o.h);

  function isWalkable(x: number, y: number): boolean {
    if (x < 1 || y < 1 || x >= MAP_W - 1 || y >= MAP_H - 1) return false;
    const o = objAt(x, y);
    if (o && !o.walkable) return false;
    if (roomRef.current === "downstairs" && x === MOM_POS[0] && y === MOM_POS[1]) return false;
    return true;
  }

  const openDialogue = (d: Dialogue) => { dialogueSyncRef.current = true; setDialogue(d); setLineIdx(0); setTypedDone(false); typedCountRef.current = 0; };
  const closeDialogue = () => {
    const done = dialogueRef.current?.onDone;
    dialogueSyncRef.current = false;
    setDialogue(null); setLineIdx(0); setTypedDone(false); typedCountRef.current = 0;
    done?.();
  };

  // Wake-up scene: a beat after loading into the bedroom at story
  // stage 1, Mother calls from downstairs.
  useEffect(() => {
    const w = world.current;
    if (!w || w.wakeDone) return;
    if (propsRef.current.storyStage !== 1 || roomRef.current !== "bedroom") return;
    w.wakeDone = true;
    const name = propsRef.current.playerName || "Ally";
    const t = setTimeout(() => {
      openDialogue({
        speaker: "Mother (downstairs)",
        lines: [
          "…Morning already? Sunlight, plushies, and that game system blinking at you. Another perfect day in Kingsport.",
          `${name}! Breakfast is ready — come downstairs! Today's the day we talk about your journey — two clubs, two medals, one ferry!`,
        ],
        onDone: () => propsRef.current.onAdvanceStory(2),
      });
    }, 900);
    return () => clearTimeout(t);
    // Depends on storyStage: on a fresh start the save (stage 1) can
    // arrive a beat after the bedroom first mounts.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.storyStage]);

  // Mother's dialogue (edit here): opening beats first, then island
  // advice — two clubs, both medals, ferry — with medal-aware
  // variants when the parent passes medal/harborMedal props.
  const momDialogue = (): Dialogue => {
    const p = propsRef.current;
    const name = p.playerName || "Ally";
    if (p.storyStage <= 2) {
      return {
        speaker: "Mother", appearance: MOM_APPEARANCE,
        lines: [
          `There you are, ${name}! Sit, eat. You've been talking about the clubs all year — well, today's the day your journey begins.`,
          "Here's the shape of it: two clubs on our island. The Kingsport Grove Club here in Kingsport, and the Oreholm Tide Club in Oreholm Harbour, Oreholm Harbour east along the main street — you can walk there any time, it's the same island.",
          "Earn both medals — Master Skyler's Grove and Master Coralie's Tide — and Captain June's ferry at the Oreholm pier will sail you off the island. But first: Master Aldric, at his hall on the west side of town. He'll teach you to duel properly and let you pick your first deck.",
          "No deck of your own until then, so no dueling Milo in the street on the way! Off you go — and come home and tell me everything.",
        ],
        onDone: () => propsRef.current.onAdvanceStory(3),
      };
    }
    if (p.storyStage < 6) {
      return {
        speaker: "Mother", appearance: MOM_APPEARANCE,
        lines: [
          `The Master Aldric's Hall, ${name} — west side of town, red roof. He'll teach you the game and give you your first deck. The Oreholm Tide Club in Oreholm Harbour can wait until you have one.`,
          "I'll keep breakfast warm. Duelists duel better fed.",
        ],
      };
    }
    const both = p.medal && p.harborMedal;
    const progress = both
      ? "Both medals! Grove AND Tide. Captain June's ferry at the Oreholm pier is ready whenever you are — east to the harbour, then south to the pier. Pack a sandwich for the mainland, hm?"
      : p.medal
        ? "The Grove Medal looks lovely on you. One to go: the Oreholm Tide Club in Oreholm Harbour, east along the main street. Marina and Reef, then Master Coralie — and read the printed Weakness, dear, Tide lines fear Storm and Forge."
        : p.harborMedal
          ? "The Tide Medal! Oreholm Harbour must be talking. One to go: Master Skyler at the Kingsport Grove Club, north of here. His Wild club is weak to Ember — Weakness doubles damage, remember."
          : "Two clubs, two medals, remember: Grove here in town (Fern, then Master Skyler), Tide in Oreholm Harbour to the east (Marina, Reef, then Master Coralie). Both medals earn you Captain June's ferry at the harbour pier.";
    return {
      speaker: "Mother", appearance: MOM_APPEARANCE,
      lines: [
        `How's the journey going, ${name}? Your room's just as you left it — PC upstairs if you want to tinker with your deck at home. Exactly 60 cards, complete evolution lines, that's what Master Aldric always said.`,
        progress,
        "And mind the tokens: packs are 60 at either shop, spare copies beyond 4 sell from your Collection, and duel rewards refresh every 24 hours. Win a pack for your mother sometime, hm?",
      ],
    };
  };

  const objectDialogue = (o: RoomObj): Dialogue => {
    const p = propsRef.current;
    const name = p.playerName || "Ally";
    switch (o.kind) {
      case "plushies":
        return { speaker: "Plushies", lines: ["A whole corner of plushies, arranged by size and emotional importance. The big one has seen things. Mostly naps."] };
      case "tv":
        return { speaker: "TV", lines: ["Your TV on its table, game system tucked underneath, controller exactly where you left it. A duelist's journey starts after one more level… no. Mother's calling. Journey first."] };
      case "pc":
        if (p.hasDeck) {
          return {
            speaker: "PC",
            lines: [`${name}'s PC — deck lists, saved presets, and far too many tabs open. Build your deck right here at home?`],
            choices: [
              { label: "Open Deck Atelier", action: () => { closeDialogue(); propsRef.current.onOpenDeckLab(); } },
              { label: "Not now", action: closeDialogue },
            ],
          };
        }
        return { speaker: "PC", lines: ["Your PC. Once Master Aldric gives you a starter deck, you can build and rebuild it right here at home."] };
      case "bed":
        return { speaker: "Bed", lines: [p.storyStage < 6 ? "Your bed, still warm. No going back to sleep — Mother, Master Aldric, destiny, in that order." : "Your bed. A quick rest and the town sounds like booster packs again."] };
      case "bookshelf":
        return { speaker: "Bookshelf", lines: ["Dueling guides, a well-thumbed rulebook, and one book with a gold-foil spine you swear you didn't buy."] };
      case "kitchen":
        return { speaker: "Kitchen", lines: ["Breakfast smells amazing. Mother's cooking could restore 60 HP, easy."] };
      case "fridge":
        return { speaker: "Fridge", lines: ["Inside: leftovers, juice, and a note in Mother's handwriting — “DUELISTS EAT SunderedFAST.”"] };
      case "table":
        return { speaker: "Table", lines: ["The kitchen table. A hundred practice duels happened here, and Mother won at least half of them."] };
      case "couch":
        return { speaker: "Couch", lines: ["The good couch. Prime napping real estate, fiercely contested."] };
      case "plant":
        return { speaker: "Plant", lines: ["A very healthy houseplant. Someone in this house has a Wild-type heart."] };
      case "stairsDown":
        return { speaker: "Stairs", lines: ["Downstairs — kitchen, Mother, and the start of everything."] };
      case "stairsUp":
        return { speaker: "Stairs", lines: ["Upstairs — your bedroom, plushies, and PC."] };
      case "doorMat":
        return { speaker: "Front door", lines: ["Kingsport is right outside — Kingsport Grove Club north, Master Aldric's Hall west, and the main street east walks all the way to Oreholm Harbour and the Oreholm Tide Club."] };
      default:
        return { speaker: o.label, lines: ["Home sweet home."] };
    }
  };

  const changeRoom = (next: HomeRoom, spawn: HomeSpawn) => {
    const w = world.current;
    if (!w) return;
    const s = spawnFor(next, spawn);
    roomRef.current = next;
    setRoom(next);
    w.px = s.x; w.py = s.y; w.tx = s.x; w.ty = s.y; w.facing = s.facing;
    w.moving = false; w.step = null; w.frame = 0;
    w.pathQueue = []; w.pendingIncrystalct = null; w.held = []; w.queuedDir = null;
    engineRef.current?.paint(); // new room, painted at once
  };

  const onArriveTile = (x: number, y: number) => {
    const o = objAt(x, y);
    if (!o) return;
    if (o.kind === "stairsDown") { changeRoom("downstairs", "stairs"); return; }
    if (o.kind === "stairsUp") { changeRoom("bedroom", "stairs"); return; }
    if (o.kind === "doorMat") {
      if (propsRef.current.storyStage < 3) {
        openDialogue({
          speaker: "Mother", appearance: MOM_APPEARANCE,
          lines: ["Not so fast! Talk to me before you run off — today's a big day and I get the first word."],
        });
      } else {
        const w = world.current;
        if (w) w.left = true;
        propsRef.current.onExitTown();
      }
    }
  };

  const incrystalct = () => {
    const w = world.current;
    if (!w || w.moving) return;
    const [dx, dy] = DIRS[w.facing];
    const fx = w.tx + dx, fy = w.ty + dy;
    if (roomRef.current === "downstairs" && fx === MOM_POS[0] && fy === MOM_POS[1]) {
      openDialogue(momDialogue());
      return;
    }
    const o = objAt(fx, fy);
    if (o) {
      if (o.kind === "stairsDown") { changeRoom("downstairs", "stairs"); return; }
      if (o.kind === "stairsUp") { changeRoom("bedroom", "stairs"); return; }
      if (o.kind === "doorMat") { onArriveTile(fx, fy); return; }
      openDialogue(objectDialogue(o));
    }
  };

  const advanceDialogue = () => {
    if (!dialogue) return;
    const line = dialogue.lines[lineIdx] ?? "";
    if (!typedDone) {
      typedCountRef.current = line.length;
      if (typeSpanRef.current) typeSpanRef.current.textContent = line;
      setTypedDone(true);
      return;
    }
    if (lineIdx < dialogue.lines.length - 1) { setLineIdx(lineIdx + 1); setTypedDone(false); typedCountRef.current = 0; return; }
    if (!dialogue.choices) closeDialogue();
  };

  // Typewriter writes straight to the DOM node (no per-character
  // React re-render of the whole room).
  useEffect(() => {
    if (!dialogue) return;
    const line = dialogue.lines[lineIdx] ?? "";
    typedCountRef.current = 0;
    if (typeSpanRef.current) typeSpanRef.current.textContent = "";
    if (!line.length) { setTypedDone(true); return; }
    const iv = window.setInterval(() => {
      typedCountRef.current = Math.min(line.length, typedCountRef.current + 3);
      if (typeSpanRef.current) {
        typeSpanRef.current.textContent = line.slice(0, typedCountRef.current);
      }
      if (typedCountRef.current >= line.length) {
        window.clearInterval(iv);
        setTypedDone(true);
      }
    }, 16);
    return () => window.clearInterval(iv);
  }, [dialogue, lineIdx]);

  // Keyboard.
  useEffect(() => {
    const dirFor = (k: string): Facing | null => {
      switch (k.toLowerCase()) {
        case "arrowup": case "w": return "up";
        case "arrowdown": case "s": return "down";
        case "arrowleft": case "a": return "left";
        case "arrowright": case "d": return "right";
        default: return null;
      }
    };
    const down = (e: KeyboardEvent) => {
      const w = world.current;
      if (!w) return;
      const k = e.key;
      if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", " "].includes(k)) e.preventDefault();
      if (dialogueRef.current) {
        if (k === "Enter" || k === " " || k.toLowerCase() === "z") advanceRef.current();
        else if (k === "Escape" || k.toLowerCase() === "x") closeRef.current();
        return;
      }
      const dir = dirFor(k);
      if (dir) {
        w.pathQueue = [];
        w.pendingIncrystalct = null;
        if (!e.repeat) { w.facing = dir; w.queuedDir = dir; }
        if (!w.held.includes(dir)) w.held.push(dir);
        engineRef.current?.tryStartPlayer(performance.now());
        return;
      }
      if (k === "Enter" || k === " " || k.toLowerCase() === "z") incrystalctRef.current();
    };
    const up = (e: KeyboardEvent) => {
      const w = world.current;
      if (!w) return;
      const dir = dirFor(e.key);
      if (dir) w.held = w.held.filter((d) => d !== dir);
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    return () => { window.removeEventListener("keydown", down); window.removeEventListener("keyup", up); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const advanceRef = useRef(advanceDialogue);
  advanceRef.current = advanceDialogue;
  const closeRef = useRef(closeDialogue);
  closeRef.current = closeDialogue;
  const incrystalctRef = useRef(incrystalct);
  incrystalctRef.current = incrystalct;

  // Tap-to-move (BFS).
  const tapTile = (legendaryDeed: number, gy: number) => {
    const w = world.current;
    if (!w || dialogueRef.current) return;
    const isMom = roomRef.current === "downstairs" && legendaryDeed === MOM_POS[0] && gy === MOM_POS[1];
    const o = objAt(legendaryDeed, gy);
    let goal: [number, number] | null = null;
    let incrystalctTarget: [number, number] | null = null;
    if (isMom || (o && !o.walkable)) incrystalctTarget = [legendaryDeed, gy];
    else if (isWalkable(legendaryDeed, gy)) goal = [legendaryDeed, gy];
    else return;
    if (legendaryDeed === w.tx && gy === w.ty) return;

    const bfs = (goals: Set<string>): [number, number][] | null => {
      const start = `${w.tx},${w.ty}`;
      if (goals.has(start)) return [];
      const prev = new Map<string, string>();
      const queue: [number, number][] = [[w.tx, w.ty]];
      const seen = new Set([start]);
      while (queue.length) {
        const [cx, cy] = queue.shift() as [number, number];
        for (const dir of ["up", "down", "left", "right"] as Facing[]) {
          const [ddx, ddy] = DIRS[dir];
          const nx = cx + ddx, ny = cy + ddy, nk = `${nx},${ny}`;
          if (seen.has(nk) || !isWalkable(nx, ny)) continue;
          seen.add(nk);
          prev.set(nk, `${cx},${cy}`);
          if (goals.has(nk)) {
            const path: [number, number][] = [[nx, ny]];
            let cur = nk;
            while (prev.get(cur) && prev.get(cur) !== start) {
              cur = prev.get(cur) as string;
              const [pxx, pyy] = cur.split(",").map(Number) as [number, number];
              path.unshift([pxx, pyy]);
            }
            return path;
          }
          queue.push([nx, ny]);
        }
      }
      return null;
    };

    if (incrystalctTarget) {
      const [ix, iy] = incrystalctTarget;
      const adjacent = new Set(
        (["up", "down", "left", "right"] as Facing[])
          .map((d) => [ix + DIRS[d][0], iy + DIRS[d][1]] as [number, number])
          .filter(([x, y]) => isWalkable(x, y) || (x === w.tx && y === w.ty))
          .map(([x, y]) => `${x},${y}`),
      );
      const path = bfs(adjacent);
      if (!path) return;
      w.pathQueue = path;
      w.pendingIncrystalct = incrystalctTarget;
    } else if (goal) {
      const path = bfs(new Set([`${goal[0]},${goal[1]}`]));
      if (!path) return;
      w.pathQueue = path;
      w.pendingIncrystalct = null;
    }
    engineRef.current?.tryStartPlayer(performance.now());
  };

  const onCanvasTap = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = fgCanvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const legendaryDeed = Math.floor(((e.clientX - rect.left) / rect.width) * MAP_W);
    const gy = Math.floor(((e.clientY - rect.top) / rect.height) * MAP_H);
    tapTile(legendaryDeed, gy);
  };

  // ---- step engine (perf round 3, same model as town) ----
  // Discrete tile stepping in Auto/Lite (12 painted sub-frames per
  // step, then stop; no rAF while idle), smooth in Full. Held
  // direction and tap-to-move chain steps by schedule.
  const isFrozen = () => dialogueSyncRef.current || (world.current?.left ?? false);

  const updatePrompt = () => {
    const w = world.current;
    if (!w) return;
    const [dx, dy] = DIRS[w.facing];
    const fx = w.tx + dx, fy = w.ty + dy;
    const o = objAt(fx, fy);
    const isMom = roomRef.current === "downstairs" && fx === MOM_POS[0] && fy === MOM_POS[1];
    const text = isMom ? "A: Talk to Mother"
      : o && !o.walkable ? `A: ${o.label}`
      : o?.kind === "stairsDown" ? "Stairs down — walk on, or press A"
      : o?.kind === "stairsUp" ? "Stairs up — walk on, or press A"
      : o?.kind === "doorMat" ? "Front door — walk out to town"
      : "";
    if (promptRef.current !== text) { promptRef.current = text; setPrompt(text); }
  };

  const paint = (): number => {
    const w = world.current;
    const bg = bgCanvasRef.current;
    const fg = fgCanvasRef.current;
    if (!w || !bg || !fg) return 0;
    const t0 = performance.now();
    drawRoomBackground(bg, roomRef.current, BG_SCALES[tierRef.current] as number);
    drawRoomForeground(fg, roomRef.current, w, propsRef.current, t0, smooth);
    const ms = performance.now() - t0;
    (meterRef.current as PaintMeter).record(t0, ms);
    if (!isFrozen()) updatePrompt();
    return ms;
  };

  const ensureLoop = () => {
    const s = sched.current;
    if (!s.raf && !isFrozen()) {
      s.lastTickAt = performance.now();
      s.raf = requestAnimationFrame((now) => engineRef.current?.tick(now));
    }
  };

  const tryStartPlayer = (now: number) => {
    const w = world.current;
    if (!w || w.moving || isFrozen()) return;
    let nextTile: [number, number] | null = null;
    const heldDir = w.queuedDir ?? w.held[w.held.length - 1];
    w.queuedDir = null;
    const facingBefore = w.facing;
    if (heldDir) {
      w.facing = heldDir;
      const [dx, dy] = DIRS[heldDir];
      const nx = w.tx + dx, ny = w.ty + dy;
      if (isWalkable(nx, ny)) nextTile = [nx, ny];
    } else if (w.pathQueue.length) {
      const [nx, ny] = w.pathQueue[0] as [number, number];
      if (isWalkable(nx, ny)) {
        w.pathQueue.shift();
        w.facing = nx > w.tx ? "right" : nx < w.tx ? "left" : ny > w.ty ? "down" : "up";
        nextTile = [nx, ny];
      } else {
        w.pathQueue = [];
        w.pendingIncrystalct = null;
      }
    } else if (w.pendingIncrystalct) {
      const [ix, iy] = w.pendingIncrystalct;
      w.pendingIncrystalct = null;
      w.facing = ix > w.tx ? "right" : ix < w.tx ? "left" : iy > w.ty ? "down" : "up";
      paint();
      incrystalctRef.current();
      return;
    }
    if (nextTile) {
      w.step = {
        fx: w.tx, fy: w.ty, startAt: now,
        dur: smooth ? SMOOTH_PLAYER_STEP_MS : PLAYER_STEP_MS, bucket: 0,
        baseDist: w.walkDist,
      };
      w.tx = nextTile[0]; w.ty = nextTile[1];
      w.moving = true;
      w.frame = classicWalkFrameFromDistance(w.walkDist, TILE, w.facing);
      paint(); // first sub-frame now: zero input latency
      ensureLoop();
    } else if (w.facing !== facingBefore) {
      paint(); // turned in place
    }
  };

  const tick = () => {
    const s = sched.current;
    s.raf = 0;
    const w = world.current;
    if (!w || isFrozen()) return;
    // Step clocks run on performance.now() (the same clock input
    // handlers stamp startAt with), never the rAF timestamp: a
    // throttled/backgrounded webview can deliver rAF timestamps far
    // behind performance.now(), which would send the step fraction
    // hugely negative and paint the sprite offscreen.
    const now = performance.now();
    const frameDt = now - s.lastTickAt;
    s.lastTickAt = now;
    let dirty = smooth;
    let paintedMs = 0;
    if (w.step) {
      const step = w.step;
      const f = Math.max(0, Math.min(1, (now - step.startAt) / step.dur));
      w.px = step.fx + (w.tx - step.fx) * f;
      w.py = step.fy + (w.ty - step.fy) * f;
      w.walkDist = step.baseDist + f * TILE;
      w.frame = classicWalkFrameFromDistance(w.walkDist, TILE, w.facing);
      const bucket = f >= 1 ? STEP_BUCKETS - 1 : Math.floor(f * STEP_BUCKETS);
      if (bucket !== step.bucket) { step.bucket = bucket; dirty = true; }
      if (f >= 1) {
        w.walkDist = step.baseDist + TILE;
        w.px = w.tx; w.py = w.ty;
        w.moving = false; w.frame = 0; w.step = null;
        dirty = true;
        if (w.pathQueue.length === 0 && w.pendingIncrystalct) {
          const [ix, iy] = w.pendingIncrystalct;
          w.pendingIncrystalct = null;
          w.facing = ix > w.tx ? "right" : ix < w.tx ? "left" : iy > w.ty ? "down" : "up";
          paintedMs = paint();
          incrystalctRef.current();
          dirty = false;
        } else {
          const roomBefore = roomRef.current;
          onArriveRef.current(w.tx, w.ty);
          if (roomRef.current !== roomBefore || isFrozen()) {
            dirty = false; // changeRoom/dialogue already painted
          } else {
            tryStartPlayer(now);
            if (w.moving) dirty = false; // tryStartPlayer painted
          }
        }
      }
    }
    if (dirty) paintedMs = paint();
    const quality = qualityRef.current as AutoQuality;
    if (paintedMs > 0 && quality.observe(paintedMs, frameDt, now)) {
      setTier(quality.tier);
    }
    if (w.moving) ensureLoop();
  };

  engineRef.current = { paint, tryStartPlayer, ensureLoop, tick };

  // Mount: one paint. Full pref swaps TV LED / kitchen steam at
  // most once a second while idle. Cleanup stops everything and
  // persists paint stats for Help diagnostics.
  useEffect(() => {
    const s = sched.current;
    engineRef.current?.paint();
    if (smooth) {
      s.detailTimer = window.setInterval(() => {
        const w = world.current;
        if (!w || isFrozen() || w.moving) return;
        engineRef.current?.paint();
      }, 1000);
    }
    return () => {
      if (s.raf) cancelAnimationFrame(s.raf);
      if (s.detailTimer) window.clearInterval(s.detailTimer);
      (meterRef.current as PaintMeter).persist(
        tierRef.current, (qualityRef.current as AutoQuality).pref,
      );
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Dialogue freeze: stop the loop, paint once; on close, shift
  // the step clock by the paused duration and resume.
  useEffect(() => {
    const s = sched.current;
    const w = world.current;
    if (!w) return;
    if (dialogue) {
      if (s.raf) cancelAnimationFrame(s.raf);
      s.raf = 0;
      s.frozenAt = performance.now();
      engineRef.current?.paint();
    } else if (s.frozenAt) {
      const delta = performance.now() - s.frozenAt;
      s.frozenAt = 0;
      if (w.step) w.step.startAt += delta;
      engineRef.current?.paint();
      if (w.moving) engineRef.current?.ensureLoop();
      engineRef.current?.tryStartPlayer(performance.now());
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dialogue]);

  // Background resolution changed (auto tier): repaint at new size.
  const tierPaintSkip = useRef(true);
  useEffect(() => {
    if (tierPaintSkip.current) { tierPaintSkip.current = false; return; }
    engineRef.current?.paint();
  }, [tier]);

  const onArriveRef = useRef(onArriveTile);
  onArriveRef.current = onArriveTile;

  const p = props;
  const objective = objectiveFor(p.storyStage);

  const dpad = (dir: Facing, label: string, glyph: string, style: React.CSSProperties) => (
    <button
      type="button" aria-label={label}
      className="gbc-btn"
      style={{ width: 52, height: 52, padding: 0, fontSize: 20, touchAction: "none", userSelect: "none", WebkitUserSelect: "none", ...style }}
      onPointerDown={(e) => {
        e.preventDefault();
        const w = world.current;
        if (!w || dialogueRef.current) return;
        w.pathQueue = []; w.pendingIncrystalct = null;
        w.facing = dir; w.queuedDir = dir;
        if (!w.held.includes(dir)) w.held.push(dir);
        engineRef.current?.tryStartPlayer(performance.now());
      }}
      onPointerUp={() => { const w = world.current; if (w) w.held = w.held.filter((d) => d !== dir); }}
      onPointerLeave={() => { const w = world.current; if (w) w.held = w.held.filter((d) => d !== dir); }}
      onPointerCancel={() => { const w = world.current; if (w) w.held = w.held.filter((d) => d !== dir); }}
      onContextMenu={(e) => e.preventDefault()}
    >{glyph}</button>
  );

  return (
    <div className="pt-2">
      <div className="gbc-screen p-2.5 sm:p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h1 className="gbc-title text-base sm:text-lg" style={{ color: "#1a1c2c" }}>
            {room === "bedroom" ? `${p.playerName}'s Bedroom` : "Downstairs"}
          </h1>
          <div className="flex items-center gap-1.5">
            <span className="gbc-box inline-flex items-center gap-1.5 px-2 py-0.5 text-xs font-black">
              <DuelistSprite character={p.character} size={20} label={`${p.playerName} sprite`} />
              {p.playerName}
            </span>
            <button type="button" className="gbc-btn" style={{ padding: "4px 12px", minHeight: 38 }}
              aria-label="Open profile and save status" onClick={p.onOpenProfile}>Profile</button>
          </div>
        </div>
        {objective && (
          <div className="gbc-box mt-1.5 px-2.5 py-1 text-[13px] font-black" role="status"
            style={{ background: "linear-gradient(180deg,#fff3b0,#ffe873)" }}>
            {objective}
          </div>
        )}

        <div className="relative mx-auto mt-2" style={{ maxWidth: 680 }}>
          {/* Background: static room at tier resolution. Overlay:
              sprites/name tags/TV text at display resolution. */}
          <canvas
            ref={bgCanvasRef}
            width={Math.round(MAP_W * TILE * (BG_SCALES[tier] as number))}
            height={Math.round(MAP_H * TILE * (BG_SCALES[tier] as number))}
            aria-hidden="true"
            className="town-canvas"
            style={{
              width: "100%", height: "auto", display: "block", borderRadius: 10,
              border: "4px solid #1b2340", background: "#b07a45",
            }}
          />
          <canvas
            ref={fgCanvasRef}
            role="img"
            aria-label={room === "bedroom"
              ? `Your upstairs bedroom: plushies in the corner, bed in the middle, TV and game system against the top wall, PC in the corner, stairs down to the right of the bed. Use arrow keys or the D-pad to walk, A to incrystalct.`
              : `Downstairs at home: Mother by the kitchen table, stairs up, front door to town. Use arrow keys or the D-pad to walk, A to talk.`}
            onPointerDown={onCanvasTap}
            className="town-canvas"
            style={{
              position: "absolute", top: 4, left: 4,
              width: "calc(100% - 8px)", height: "calc(100% - 8px)",
              display: "block", borderRadius: 6,
              touchAction: "manipulation", cursor: "pointer",
            }}
          />
          {dialogue && (
            <div className="absolute inset-x-2 bottom-2">
              <div className="gbc-box" style={{ padding: "10px 14px", position: "relative", background: "linear-gradient(180deg,#fffdf2,#fdf6df)", color: "#1b2340" }}
                role="dialog" aria-label={`${dialogue.speaker} dialogue`}>
                <div style={{
                  position: "absolute", top: -13, left: 12,
                  background: "linear-gradient(180deg,#ffe873,#ffd60a)",
                  border: "3px solid #1b2340", borderRadius: "6px 12px 6px 6px",
                  padding: "1px 10px", fontWeight: 900, fontSize: 12, letterSpacing: 1,
                  textTransform: "uppercase", boxShadow: "2px 2px 0 rgba(10,16,40,.4)", color: "#1b2340",
                }}>{dialogue.speaker}</div>
                <button type="button" aria-label="Advance dialogue" onClick={advanceDialogue}
                  style={{ display: "flex", gap: 12, alignItems: "flex-start", width: "100%", textAlign: "left", background: "transparent", border: "none", cursor: "pointer", padding: "6px 0 0", color: "#1b2340" }}>
                  {dialogue.appearance && <DuelistSprite appearance={dialogue.appearance} size={44} label={`${dialogue.speaker} sprite`} />}
                  <span style={{ fontSize: 15, lineHeight: 1.45, minHeight: 44, color: "#1b2340" }}>
                    <span ref={typeSpanRef} />
                    {typedDone &&
                      (lineIdx < dialogue.lines.length - 1 || !dialogue.choices) &&
                      <span className="gbc-blink"> ▼</span>}
                  </span>
                </button>
                {dialogue.choices && lineIdx === dialogue.lines.length - 1 &&
                  typedDone && (
                  <div className="mt-2 flex flex-wrap gap-2">
                    {dialogue.choices.map((c) => (
                      <button key={c.label} type="button" className="gbc-btn gbc-btn-primary flex-1"
                        style={{ minHeight: 44 }} onClick={c.action}>{c.label}</button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        <div className="mt-2 flex min-h-[34px] items-center justify-between gap-2">
          <span className="gbc-box px-2.5 py-1 text-[13px] font-black" role="status">
            {prompt || (room === "bedroom"
              ? "Walk with the D-pad, arrows/WASD, or tap where to go. Stairs are right of the bed."
              : "Walk with the D-pad, arrows/WASD, or tap where to go.")}
          </span>
          <span className="hidden text-[11px] font-black sm:block" style={{ color: "#26330a" }}>
            Enter/Z: incrystalct
          </span>
        </div>

        <div className="mt-1 flex items-end justify-between gap-2 pb-1">
          <div className="relative" style={{ width: 156, height: 156 }} aria-label="Movement D-pad">
            {dpad("up", "Move up", "▲", { position: "absolute", left: 52, top: 0 })}
            {dpad("left", "Move left", "◀", { position: "absolute", left: 0, top: 52 })}
            {dpad("right", "Move right", "▶", { position: "absolute", left: 104, top: 52 })}
            {dpad("down", "Move down", "▼", { position: "absolute", left: 52, top: 104 })}
            <span aria-hidden="true" style={{
              position: "absolute", left: 52, top: 52, width: 52, height: 52,
              background: "linear-gradient(180deg,#ffffff,#f3e9c8)", border: "3px solid #1b2340",
            }} />
          </div>
          <div className="flex items-end gap-3 pb-2 pr-1">
            <div className="text-center">
              <button type="button" aria-label="B button: close dialogue" onClick={() => dialogue && closeDialogue()}
                className="gbc-btn"
                style={{ width: 58, height: 58, borderRadius: "50%", padding: 0, fontSize: 18, background: "linear-gradient(180deg,#f26d8d,#ef476f)", color: "#fff" }}>B</button>
              <div className="text-[10px] font-black" style={{ color: "#26330a" }}>CANCEL</div>
            </div>
            <div className="text-center" style={{ marginBottom: 26 }}>
              <button type="button" aria-label="A button: incrystalct" onClick={() => (dialogue ? advanceDialogue() : incrystalct())}
                className="gbc-btn"
                style={{ width: 64, height: 64, borderRadius: "50%", padding: 0, fontSize: 20, background: "linear-gradient(180deg,#ffe873,#ffd60a)" }}>A</button>
              <div className="text-[10px] font-black" style={{ color: "#26330a" }}>INTERACT</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// ---------------- Canvas drawing ----------------

interface WorldView {
  px: number; py: number; facing: Facing; frame: number; moving: boolean;
}

// Two layers, same model as town. Background: the room (floor,
// walls, furniture) painted once per room at STATIC_SCALE, blitted
// at the tier's background scale. Overlay: TV text, animated
// details (Full only), Mother/player sprites, name tags, shadows —
// from SPRITE_SCALE pre-renders onto a display-resolution canvas,
// crisp at every tier.
const STATIC_SCALE = 2;
const SPRITE_SCALE = 4;
const staticRooms = new Map<HomeRoom, HTMLCanvasElement>();
function renderStaticRoom(room: HomeRoom): HTMLCanvasElement {
  let c = staticRooms.get(room);
  if (c) return c;
  c = document.createElement("canvas");
  c.width = MAP_W * TILE * STATIC_SCALE;
  c.height = MAP_H * TILE * STATIC_SCALE;
  const ctx = c.getContext("2d") as CanvasRenderingContext2D;
  ctx.scale(STATIC_SCALE, STATIC_SCALE);
  paintRoom(ctx, room);
  staticRooms.set(room, c);
  return c;
}

function drawRoomBackground(canvas: HTMLCanvasElement, room: HomeRoom, bgScale: number) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.setTransform(bgScale, 0, 0, bgScale, 0, 0);
  ctx.drawImage(renderStaticRoom(room), 0, 0, MAP_W * TILE, MAP_H * TILE);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
}

let momTagCache: HTMLCanvasElement | null = null;
let playerTagCache: { name: string; tag: HTMLCanvasElement } | null = null;
let playerAppearanceCache: { id: string; appearance: Appearance } | null = null;

function drawRoomForeground(
  canvas: HTMLCanvasElement, room: HomeRoom, w: WorldView,
  p: InteriorProps, now: number, animated: boolean,
) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const scale = fitOverlayCanvas(canvas, MAP_W * TILE, MAP_H * TILE);
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  ctx.clearRect(0, 0, MAP_W * TILE, MAP_H * TILE);

  if (room === "bedroom") {
    // TV screen text, crisp on the overlay (TV at tile 4,1, 2 wide).
    ctx.fillStyle = "#ffd60a";
    ctx.font = "900 9px Verdana, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("CREATURES", 5 * TILE, TILE + 24);
    ctx.fillText("AELDERMARK", 5 * TILE, TILE + 37);
    ctx.textAlign = "left";
    if (animated) {
      // TV console LED blink.
      ctx.fillStyle = Math.floor(now / 1000) % 2 ? "#2e9e5b" : "#ffd60a";
      ctx.beginPath(); ctx.arc(4 * TILE + 17, TILE + TILE + 20, 2.6, 0, Math.PI * 2); ctx.fill();
    }
  }
  if (animated && room === "downstairs") {
    // Kitchen steam (kitchen counter at tile 1,1, 3 wide).
    const px = TILE, py = TILE, pw = 3 * TILE;
    ctx.fillStyle = "#f7d9a0";
    ctx.fillRect(px + pw - 31, py + 2, 18, 12);
    ctx.fillStyle = "rgba(255,255,255,.8)";
    const steam = Math.sin(now / 400) * 2;
    ctx.beginPath(); ctx.arc(px + pw - 22 + steam, py + 8, 3.4, 0, Math.PI * 2); ctx.fill();
  }

  // Mother.
  if (room === "downstairs") {
    ctx.drawImage(shadowSprite(), MOM_POS[0] * TILE + 7, MOM_POS[1] * TILE + 31, 26, 10);
    ctx.drawImage(spriteFor("mom", MOM_APPEARANCE, "down", 0,
      classicIdlePoseAt(now, "mom")), MOM_POS[0] * TILE + 4, MOM_POS[1] * TILE - 6, 32, 36);
    if (!momTagCache) momTagCache = nameTagSprite("Mother", false);
    const tw = momTagCache.width / SPRITE_SCALE;
    ctx.drawImage(momTagCache, Math.round(MOM_POS[0] * TILE + 20 - tw / 2), MOM_POS[1] * TILE - 15, tw, 13);
  }

  // Player.
  ctx.drawImage(shadowSprite(), Math.round(w.px * TILE + 7), Math.round(w.py * TILE + 31), 26, 10);
  if (!playerAppearanceCache || playerAppearanceCache.id !== p.character) {
    playerAppearanceCache = { id: p.character, appearance: characterById(p.character).appearance };
  }
  ctx.drawImage(
    spriteFor(`player:${p.character}`, playerAppearanceCache.appearance,
      w.facing, w.moving ? w.frame : 0,
      w.moving ? undefined : classicIdlePoseAt(now, "player")),
    Math.round(w.px * TILE + 4), Math.round(w.py * TILE - 6), 32, 36,
  );
  if (!playerTagCache || playerTagCache.name !== p.playerName) {
    playerTagCache = { name: p.playerName, tag: nameTagSprite(p.playerName, true) };
  }
  const tw = playerTagCache.tag.width / SPRITE_SCALE;
  ctx.drawImage(playerTagCache.tag, Math.round(w.px * TILE + 20 - tw / 2), Math.round(w.py * TILE - 15), tw, 13);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
}

let shadowCanvas: HTMLCanvasElement | null = null;
function shadowSprite(): HTMLCanvasElement {
  if (!shadowCanvas) {
    shadowCanvas = document.createElement("canvas");
    shadowCanvas.width = 26 * SPRITE_SCALE;
    shadowCanvas.height = 10 * SPRITE_SCALE;
    const ctx = shadowCanvas.getContext("2d") as CanvasRenderingContext2D;
    ctx.scale(SPRITE_SCALE, SPRITE_SCALE);
    ctx.fillStyle = "rgba(60,35,15,.35)";
    ctx.beginPath();
    ctx.ellipse(13, 5, 13, 5, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  return shadowCanvas;
}

const spriteCache = new Map<string, HTMLCanvasElement>();
const SPRITE_CACHE_MAX = 256; // bounded, oldest-first eviction
function spriteFor(
  id: string, a: Appearance, dir: Facing, frame: number,
  idle?: ClassicIdleOptions,
): HTMLCanvasElement {
  const k = `${id}|${classicSpriteCacheKey(dir, frame, idle)}`;
  let c = spriteCache.get(k);
  if (!c) {
    c = document.createElement("canvas");
    c.width = 32 * SPRITE_SCALE;
    c.height = 36 * SPRITE_SCALE;
    const ctx = c.getContext("2d") as CanvasRenderingContext2D;
    ctx.scale(SPRITE_SCALE, SPRITE_SCALE);
    const qIdle = idle && frame === 0
      ? { ...idle, idlePhase: Math.round(idle.idlePhase * 8) / 8 }
      : idle;
    drawDuelist(ctx, a, dir, frame, qIdle);
    spriteCache.set(k, c);
    while (spriteCache.size > SPRITE_CACHE_MAX) {
      const oldest = spriteCache.keys().next().value;
      if (oldest === undefined) break;
      spriteCache.delete(oldest);
    }
  }
  return c;
}

function nameTagSprite(name: string, isPlayer: boolean): HTMLCanvasElement {
  const measure = document.createElement("canvas").getContext("2d") as CanvasRenderingContext2D;
  measure.font = "900 10px Verdana, sans-serif";
  const w = Math.ceil(measure.measureText(name).width + 9);
  const c = document.createElement("canvas");
  c.width = w * SPRITE_SCALE;
  c.height = 13 * SPRITE_SCALE;
  const ctx = c.getContext("2d") as CanvasRenderingContext2D;
  ctx.scale(SPRITE_SCALE, SPRITE_SCALE);
  ctx.fillStyle = isPlayer ? "#ffd60a" : "rgba(253,246,223,.94)";
  ctx.strokeStyle = "#1b2340";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(0.75, 0.75, w - 1.5, 11.5, 3);
  ctx.fill(); ctx.stroke();
  ctx.font = "900 10px Verdana, sans-serif";
  ctx.fillStyle = "#1b2340";
  ctx.textAlign = "center";
  ctx.fillText(name, w / 2, 10);
  return c;
}

// Static room paint (runs once per room): floor, walls, window,
// furniture. Animated details bake at their t=0 state; the overlay
// overpaints them in Full quality only.
function paintRoom(ctx: CanvasRenderingContext2D, room: HomeRoom) {
  const objs = room === "bedroom" ? BEDROOM : DOWNSTAIRS;
  // Wooden plank tile floor.
  for (let y = 0; y < MAP_H; y++) {
    for (let x = 0; x < MAP_W; x++) {
      const px = x * TILE, py = y * TILE;
      const wall = x === 0 || y === 0 || x === MAP_W - 1 || y === MAP_H - 1;
      if (wall) {
        ctx.fillStyle = room === "bedroom" ? "#8ecae6" : "#f7d9a0";
        ctx.fillRect(px, py, TILE, TILE);
        ctx.fillStyle = "rgba(27,35,64,.18)";
        ctx.fillRect(px, py + TILE - 6, TILE, 6);
        ctx.strokeStyle = "rgba(27,35,64,.35)";
        ctx.lineWidth = 1;
        ctx.strokeRect(px + 0.5, py + 0.5, TILE - 1, TILE - 1);
        continue;
      }
      ctx.fillStyle = (x + y) % 2 ? "#c98d54" : "#bd8049";
      ctx.fillRect(px, py, TILE, TILE);
      // Plank seams + grain.
      ctx.strokeStyle = "rgba(90,58,34,.55)";
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(px, py + TILE / 2); ctx.lineTo(px + TILE, py + TILE / 2);
      ctx.moveTo(px + ((x * 13 + y * 7) % TILE), py);
      ctx.lineTo(px + ((x * 13 + y * 7) % TILE), py + TILE / 2);
      ctx.moveTo(px + ((x * 29 + y * 11) % TILE), py + TILE / 2);
      ctx.lineTo(px + ((x * 29 + y * 11) % TILE), py + TILE);
      ctx.stroke();
      ctx.strokeStyle = "rgba(90,58,34,.35)";
      ctx.strokeRect(px + 0.5, py + 0.5, TILE - 1, TILE - 1);
    }
  }

  // Window on the top wall (bedroom) / picture (downstairs).
  ctx.fillStyle = "#fdf6df";
  ctx.strokeStyle = "#1b2340";
  ctx.lineWidth = 2.4;
  const winX = room === "bedroom" ? 8 * TILE + 4 : 6 * TILE + 4;
  ctx.fillRect(winX, 4, TILE - 8, TILE - 8);
  ctx.strokeRect(winX, 4, TILE - 8, TILE - 8);
  ctx.fillStyle = room === "bedroom" ? "#a8dcf7" : "#ffd60a";
  ctx.fillRect(winX + 4, 8, TILE - 16, TILE - 16);
  if (room === "bedroom") {
    ctx.fillStyle = "#ffd60a";
    ctx.beginPath(); ctx.arc(winX + 12, 15, 5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#58b368";
    ctx.fillRect(winX + 4, TILE - 14, TILE - 16, 6);
  }

  // Rugs first (under everything).
  for (const o of objs) if (o.kind === "rug") drawObj(ctx, o, 0);
  for (const o of objs) if (o.kind !== "rug") drawObj(ctx, o, 0);

}

function box(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, fill: string) {
  ctx.fillStyle = fill;
  ctx.strokeStyle = "#1b2340";
  ctx.lineWidth = 2.2;
  ctx.fillRect(x, y, w, h);
  ctx.strokeRect(x, y, w, h);
}

function drawObj(ctx: CanvasRenderingContext2D, o: RoomObj, now: number) {
  const px = o.x * TILE, py = o.y * TILE, pw = o.w * TILE, ph = o.h * TILE;
  switch (o.kind) {
    case "rug": {
      box(ctx, px + 3, py + 3, pw - 6, ph - 6, "#7b2ff7");
      box(ctx, px + 11, py + 11, pw - 22, ph - 22, "#9d4edd");
      ctx.fillStyle = "#ffd60a";
      ctx.beginPath();
      ctx.arc(px + pw / 2, py + ph / 2, 7, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case "plushies": {
      // A corner pile of round plushies.
      const plush: [number, number, number, string][] = [
        [px + 18, py + 26, 14, "#f28ba0"],
        [px + 42, py + 28, 16, "#ffd60a"],
        [px + 64, py + 25, 13, "#8ecae6"],
        [px + 30, py + 13, 11, "#c77dff"],
        [px + 55, py + 12, 10, "#95d5b2"],
      ];
      for (const [cx, cy, r, color] of plush) {
        ctx.fillStyle = color;
        ctx.strokeStyle = "#1b2340";
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(cx - r * 0.62, cy - r * 0.78, r * 0.36, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.beginPath(); ctx.arc(cx + r * 0.62, cy - r * 0.78, r * 0.36, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = "#1b2340";
        ctx.beginPath(); ctx.arc(cx - r * 0.34, cy - 1, 1.8, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(cx + r * 0.34, cy - 1, 1.8, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = "#1b2340";
        ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.arc(cx, cy + 2, r * 0.36, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();
      }
      break;
    }
    case "tv": {
      // Table with the game system under the TV.
      box(ctx, px + 4, py + TILE + 8, pw - 8, TILE - 12, "#8a5a33");
      box(ctx, px + 10, py + TILE + 14, 30, 13, "#23263f"); // console
      ctx.fillStyle = Math.floor(now / 700) % 2 ? "#2e9e5b" : "#ffd60a";
      ctx.beginPath(); ctx.arc(px + 17, py + TILE + 20, 2.6, 0, Math.PI * 2); ctx.fill();
      box(ctx, px + pw - 34, py + TILE + 15, 20, 10, "#d93a3a"); // controller
      // TV against the top wall.
      box(ctx, px + 6, py + 3, pw - 12, TILE + 2, "#23263f");
      const grad = ctx.createLinearGradient(px, py, px, py + TILE);
      grad.addColorStop(0, "#4361ee");
      grad.addColorStop(1, "#7b2ff7");
      ctx.fillStyle = grad;
      ctx.fillRect(px + 11, py + 8, pw - 22, TILE - 8);
      // Screen text ("CREATURES / AELDERMARK") renders crisp on the
      // overlay, never on this low-res background.
      break;
    }
    case "pc": {
      // Corner desk + monitor + tower.
      box(ctx, px + 2, py + TILE + 4, TILE - 4, TILE - 8, "#8a5a33");
      box(ctx, px + 5, py + 4, TILE - 10, TILE - 8, "#23263f");
      ctx.fillStyle = "#dff3fb";
      ctx.fillRect(px + 9, py + 8, TILE - 18, TILE - 16);
      ctx.fillStyle = "#4361ee";
      ctx.fillRect(px + 12, py + 12, TILE - 24, 4);
      ctx.fillRect(px + 12, py + 19, TILE - 30, 4);
      ctx.fillStyle = "#2e9e5b";
      ctx.fillRect(px + 12, py + 26, 9, 6);
      box(ctx, px + 8, py + TILE + 10, TILE - 16, 9, "#f8f7ee"); // keyboard
      break;
    }
    case "bookshelf": {
      box(ctx, px + 4, py + 2, TILE - 8, TILE - 4, "#7a4a21");
      const colors = ["#d93a3a", "#4361ee", "#2e9e5b", "#ffd60a", "#c77dff"];
      for (let row = 0; row < 2; row++) {
        for (let i = 0; i < 5; i++) {
          ctx.fillStyle = colors[(i + row * 2) % colors.length] as string;
          ctx.fillRect(px + 8 + i * 6, py + 7 + row * 16, 4.5, 12);
        }
        ctx.fillStyle = "#5a3a22";
        ctx.fillRect(px + 6, py + 20 + row * 16, TILE - 12, 3);
      }
      break;
    }
    case "bed": {
      // Bed in the middle of the room: frame, blanket, pillow.
      box(ctx, px + 2, py + 2, pw - 4, ph - 4, "#7a4a21");
      box(ctx, px + 6, py + 6, pw - 12, ph - 12, "#4361ee");
      box(ctx, px + 6, py + 6, pw - 12, 22, "#f8f7ee"); // pillow end
      ctx.fillStyle = "#ffd60a";
      ctx.beginPath(); ctx.arc(px + pw / 2, py + ph / 2 + 12, 9, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = "#1b2340";
      ctx.lineWidth = 1.8;
      ctx.stroke();
      ctx.fillStyle = "#4361ee";
      ctx.fillRect(px + 10, py + ph - 20, pw - 20, 5);
      break;
    }
    case "plant": {
      box(ctx, px + 11, py + 24, 18, 13, "#c96f2e");
      ctx.fillStyle = "#2e9e5b";
      ctx.strokeStyle = "#1b2340";
      ctx.lineWidth = 1.8;
      for (const [lx, ly, r] of [[14, 16, 9], [26, 12, 10], [20, 22, 9]] as [number, number, number][]) {
        ctx.beginPath(); ctx.arc(px + lx, py + ly, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      }
      break;
    }
    case "stairsDown":
    case "stairsUp": {
      box(ctx, px + 3, py + 3, TILE - 6, TILE - 6, "#8a5a33");
      for (let i = 0; i < 4; i++) {
        ctx.fillStyle = i % 2 ? "#a9743f" : "#c98d54";
        ctx.fillRect(px + 6, py + 6 + i * 8, TILE - 12, 6);
        ctx.strokeStyle = "#1b2340";
        ctx.lineWidth = 1.4;
        ctx.strokeRect(px + 6, py + 6 + i * 8, TILE - 12, 6);
      }
      ctx.fillStyle = "#ffd60a";
      ctx.font = "900 13px Verdana, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(o.kind === "stairsDown" ? "▼" : "▲", px + TILE / 2, py + TILE / 2 + 5);
      ctx.textAlign = "left";
      break;
    }
    case "kitchen": {
      box(ctx, px + 2, py + 8, pw - 4, TILE - 10, "#f8f7ee");
      box(ctx, px + 2, py + 4, pw - 4, 9, "#8a5a33");
      // Stove burners + a pot.
      ctx.fillStyle = "#23263f";
      for (const bx of [px + 16, px + 36]) {
        ctx.beginPath(); ctx.arc(bx, py + 24, 7, 0, Math.PI * 2); ctx.fill();
      }
      box(ctx, px + pw - 34, py + 13, 24, 16, "#8d99ae");
      ctx.fillStyle = "rgba(255,255,255,.8)";
      const steam = Math.sin(now / 400) * 2;
      ctx.beginPath(); ctx.arc(px + pw - 22 + steam, py + 8, 3.4, 0, Math.PI * 2); ctx.fill();
      break;
    }
    case "fridge": {
      box(ctx, px + 6, py + 2, TILE - 12, TILE - 4, "#dff3fb");
      ctx.fillStyle = "#1b2340";
      ctx.fillRect(px + TILE - 13, py + 10, 3, 12);
      ctx.fillStyle = "#ffd60a";
      ctx.fillRect(px + 11, py + 9, 11, 9);
      break;
    }
    case "table": {
      box(ctx, px + 2, py + 8, pw - 4, TILE - 14, "#a9743f");
      ctx.fillStyle = "#f8f7ee";
      ctx.beginPath(); ctx.ellipse(px + 24, py + 21, 11, 6, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = "#1b2340";
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.fillStyle = "#ffd60a";
      ctx.beginPath(); ctx.ellipse(px + pw - 24, py + 21, 10, 5.5, 0, 0, Math.PI * 2); ctx.fill();
      ctx.stroke();
      break;
    }
    case "couch": {
      box(ctx, px + 2, py + 6, pw - 4, TILE - 10, "#2a9d8f");
      box(ctx, px + 8, py + 11, pw / 2 - 12, TILE - 20, "#21867a");
      box(ctx, px + pw / 2 + 4, py + 11, pw / 2 - 12, TILE - 20, "#21867a");
      ctx.fillStyle = "#ffd60a";
      ctx.fillRect(px + 16, py + 14, 14, 12);
      ctx.strokeStyle = "#1b2340";
      ctx.lineWidth = 1.8;
      ctx.strokeRect(px + 16, py + 14, 14, 12);
      break;
    }
    case "doorMat": {
      box(ctx, px + 4, py + 16, TILE - 8, TILE - 18, "#d93a3a");
      ctx.fillStyle = "#fdf6df";
      ctx.font = "900 9px Verdana, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("OUT", px + TILE / 2, py + 31);
      ctx.textAlign = "left";
      // Door in the wall below.
      box(ctx, px + 7, py + TILE - 2, TILE - 14, 8, "#5a3a22");
      break;
    }
    default:
      box(ctx, px + 3, py + 3, pw - 6, ph - 6, "#c98d54");
  }
}
