// Door entry/exit transition (Lena + Quinn, Dec 31).
//
// Before: stepping on a door tile instantly swapped screens —
// the character "teleported" through the door, and in iso view
// the depth flip at the threshold painted the door OVER the
// character for a frame (Rusty's Card Center screenshot).
//
// Now every building entry/exit is a short choreographed walk:
//   enter: align to the door front, walk north through the
//          threshold while the screen fades to black, THEN swap
//          to the interior. The player depth-sorts in front of
//          the door slice for the whole walk (depthOverride in
//          iso-town), and the fade is fully black before the
//          threshold crossing would flip depth anyway.
//   exit:  fade in from black at the threshold, walk south out
//          to the door front, hand control back.
//   fadeOnly: dialogue teleports ("To the Lab!") fade in place
//          instead of walking across town.
//
// Pure math, no DOM: Overworld drives it from its tick loop and
// Quinn's tests assert the timing/depth contract here.

export interface DoorPoint { x: number; y: number }

export interface DoorTransitionSpec {
  kind: "enter" | "exit";
  dest: string;
  startAt: number;
  durMs: number;
  /** Center positions in tile units. */
  from: DoorPoint;
  via: DoorPoint | null;
  to: DoorPoint;
  fadeOnly: boolean;
}

export interface DoorTransitionFrame {
  pos: DoorPoint;
  /** 0 = clear, 1 = fully black. */
  fade: number;
  /** True while the character is visibly walking. */
  walking: boolean;
  done: boolean;
}

export const DOOR_ENTER_MS = 680;
export const DOOR_EXIT_MS = 620;
export const DOOR_FADE_MS = 380;

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const smooth = (t: number) => t * t * (3 - 2 * t);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const lerpPt = (a: DoorPoint, b: DoorPoint, t: number): DoorPoint => ({
  x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t),
});

export function doorTransitionAt(
  spec: DoorTransitionSpec, now: number,
): DoorTransitionFrame {
  const t = clamp01((now - spec.startAt) / spec.durMs);
  const done = t >= 1;
  if (spec.fadeOnly) {
    return {
      pos: spec.from,
      fade: spec.kind === "enter" ? smooth(t) : 1 - smooth(t),
      walking: false,
      done,
    };
  }
  // Walk the from -> via -> to polyline; via (door front) is
  // reached at 45% so the threshold leg gets the slower,
  // fade-covered half.
  let pos: DoorPoint;
  if (spec.via && t < 0.45) {
    pos = lerpPt(spec.from, spec.via, smooth(t / 0.45));
  } else if (spec.via) {
    pos = lerpPt(spec.via, spec.to, smooth((t - 0.45) / 0.55));
  } else {
    pos = lerpPt(spec.from, spec.to, smooth(t));
  }
  // Enter: fade only over the threshold leg (starts once the
  // character is aligned at the front, black before the swap).
  // Exit: fade in over the first leg, clear by the front.
  const fade = spec.kind === "enter"
    ? smooth(clamp01((t - 0.5) / 0.5))
    : 1 - smooth(clamp01(t / 0.5));
  return { pos, fade, walking: !done, done };
}

/** Threshold point just inside the door tile (center x, south
 *  portion of the door tile) — where enter walks to and exit
 *  walks from. South of the wall base line, so with the depth
 *  override the character reads as stepping through the doorway,
 *  never clipped by it. */
export function doorThreshold(doorX: number, doorY: number): DoorPoint {
  return { x: doorX + 0.5, y: doorY + 0.72 };
}

export function doorFrontPoint(frontX: number, frontY: number): DoorPoint {
  return { x: frontX + 0.5, y: frontY + 0.5 };
}
