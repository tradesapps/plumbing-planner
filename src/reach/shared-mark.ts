import { Vector3 } from "three";
import { build, fixedBy } from "./model";
import { apply, type Session } from "./session";
import { type FinishRequest, finish } from "./finish";
import { intersect } from "./fall-band";
import { rollCenter } from "./shared-bend";
import { keptTurns } from "./kept-turns";
import { twoGeometry } from "./two-cuts";
import { validateErrors } from "./two-error";
export function sharedMark(
  s: Session,
  ends: FinishRequest[],
  denominator: number,
  requested?: number,
) {
  if (!Array.isArray(ends) || ends.length !== 2)
    throw Error("Specify two alternative ends.");
  if (![16, 32, 64, 128].includes(denominator))
    throw Error("Choose 16, 32, 64 or 128.");
  if (!fixedBy(s.locks, "pipe") || fixedBy(s.locks, "last"))
    throw Error("Hold the connector and leave the last elbow loose.");
  const trial =
    s.pose.tail === null ? { ...s, pose: { ...s.pose, tail: 1 } } : s;
  const m = build(s.pose);
  let lo = -Infinity,
    hi = Infinity;
  for (const r of ends) {
    validateErrors(r.errors);
    const g = twoGeometry(trial, r.point, r);
    // The nominal tip lies on a sphere about the last bend. The distance
    // to that sphere is a lower bound on miss at every allowed setting.
    const radius = new Vector3(...r.point).distanceTo(m.last);
    lo = Math.max(lo, r.minCut + r.errors.outlet, radius - g.f - r.tolerance);
    hi = Math.min(hi, r.maxCut - r.errors.outlet, radius - g.f + r.tolerance);
  }
  const marks = [];
  for (
    let i = Math.ceil((lo - 1e-12) * denominator);
    i <= Math.floor((hi + 1e-12) * denominator);
    i++
  ) {
    const cut = i / denominator;
    const windows = ends.map(
      (r) => keptTurns(trial, r.point, r, m.cut, cut, r.errors).turns,
    );
    const turns = intersect(windows[0], windows[1]);
    const center = rollCenter(turns);
    if (center) marks.push({ cut, windows, turns, ...center });
  }
  const best = marks
    .slice()
    .sort((a, b) => b.room - a.room || a.cut - b.cut)[0];
  const choice =
    requested === undefined ? best : marks.find((x) => x.cut === requested);
  const base = { denominator, marks, best: best?.cut ?? null };
  if (!choice)
    return {
      ...base,
      plan: null,
      failure: best
        ? "This mark cannot serve both ends."
        : "No common cut and roll on this grid.",
    };
  const { turn, cut, room } = choice;
  return { ...base, plan: commonPlan(s, ends, turn, cut, room), failure: null };
}
export function commonPlan(
  s: Session,
  ends: FinishRequest[],
  turn: number,
  cut: number,
  room: number,
) {
  const place = { type: "place" as const, change: { turn } },
    pin = {
      type: "lock" as const,
      part: "last" as const,
      state: "pin" as const,
    };
  const locked = apply(apply(s, place), pin);
  const plans = ends.map((r) => {
    const out = finish(locked, r, cut).plan;
    if (!out) throw Error("Cannot replay the shared cut.");
    return {
      cut,
      worst: out.worst,
      next: out.next,
      replay: { start: s, commands: [place, pin, ...out.replay.commands] },
    };
  });
  return { turn, room, locked, same: cut, plans };
}
