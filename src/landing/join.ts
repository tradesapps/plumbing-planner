import { type Trial, assess, basic, type Setup } from "../stack/choices";
import { half, shell, spans } from "../stack/studs";
import { dimensions } from "../stack/parts";
import { held, type Cut } from "../stack/section";
import {
  landing,
  bands,
  type Band,
  type Terminal,
  type Deck,
  type Fall,
} from "./model";
import { crosscheck, fromCuts } from "./replay";
export type Hold = { id: "link" | "drop" | "outlet"; cut: Cut };
export type Job = { end: Terminal; wall: Setup; deck?: Deck; pin?: Hold };
export function selected(t: Trial, f: Fall, id: Hold["id"]) {
  return id === "link" ? t.c.cuts.link : f[id];
}
export function trial(job: Job, x: number) {
  const { wall, end, deck, pin } = job;
  const t = assess(wall, x);
  const f = landing(end, t.c.cuts.bottom.a, deck);
  const fixed = !pin || held(pin.cut, selected(t, f, pin.id));
  const checked = crosscheck(end, f);
  const pose = checked.pose;
  const rebuilt = pose
    ? fromCuts(
        f.drop.a,
        (pose.roll * Math.PI) / 180,
        (pose.turn * Math.PI) / 180,
        f.drop.length,
        f.link.length,
        f.outlet.length,
      )
    : undefined;
  const error = rebuilt
    ? Math.max(
        rebuilt.a.distanceTo(f.first),
        rebuilt.b.distanceTo(f.last),
        rebuilt.end.distanceTo(f.target),
        rebuilt.axis.distanceTo(f.axis),
        checked.error!,
        t.checked.error,
      )
    : null;
  const status = !fixed
    ? "pin"
    : f.issue !== "fits" && f.issue !== "allowance"
      ? f.issue
      : t.status === "blocked"
        ? "wall"
        : t.status === "unverified"
          ? "envelope"
          : error === null || error > 1e-8
            ? "unresolved"
            : t.status === "allowance" || f.issue === "allowance"
              ? "allowance"
              : "fits";
  return { x, t, f, pose, error, status, fixed };
}
export type Result = ReturnType<typeof trial>;
export function retain(r: Result, id: Hold["id"]): Hold {
  const p = selected(r.t, r.f, id);
  return { id, cut: { ...p, a: p.a.clone(), b: p.b.clone() } };
}
// Project the two sanitary tee profile screens onto X. The four stud
// intersections, access interval and cleanout lean are invariant across
// this domain. The shortest cleanout-to-tee cut is still ample at X=32.
export function frameLimits(wall: Setup) {
  const d = dimensions(wall.source);
  const x = (s: number) => (d.branch + d.socket) / Math.hypot(1, s / 12);
  return {
    low: 28 + half + shell + x(wall.pitch.washer),
    high: 44 - half - shell - x(wall.pitch.vanity),
  };
}
export function placements(job: Job, allowance = true) {
  const { pin, end, wall } = job;
  const screen = frameLimits(wall);
  const raw = bands(end, job.deck, allowance);
  const choices: Band[] = [];
  for (const b of raw.list) {
    let low = Math.max(b.low, screen.low),
      high = Math.min(b.high, screen.high);
    if (pin) {
      // Either a plumb cut freezes X directly or the held outlet
      // length fixes both candidates for the second elbow position.
      const x =
        pin.id === "outlet"
          ? end.x -
            (b.sign *
              (end.z - (pin.cut.length + 1.5) / Math.hypot(1, end.grade / 12)) *
              raw.side) /
              (Math.SQRT1_2 / (Math.hypot(1, end.grade / 12) + end.grade / 12))
          : pin.cut.a.x;
      if (x < low - 1e-9 || x > high + 1e-9) continue;
      low = high = x;
    }
    if (low > high) continue;
    const mid = trial(job, (low + high) / 2);
    if (mid.fixed) choices.push({ sign: b.sign, low, high });
  }
  return { raw, screen, choices };
}
export const baseline = (end: Terminal): Job => ({ wall: basic, end });
export const grid = (job: Job) => spans.map((x) => trial(job, x));
