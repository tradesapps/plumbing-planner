import { Vector3 } from "three";
import { build, DEPTH } from "./model";
import { nearestHeld } from "./nearest-held";
import { retarget } from "./retarget";
import { placeOutlet } from "./outlet-proposal";
import type { Session } from "./session";
import type { LabLimits } from "./lab-pair";

type Choice = NonNullable<ReturnType<typeof nearestHeld>["best"]>;

export function nearestMark(
  s: Session,
  limits: LabLimits,
  shift: number[],
  denominator: number,
) {
  if (![16, 32, 64, 128].includes(denominator))
    throw Error("Choose a denominator of 16, 32, 64 or 128.");
  const start = retarget(s, limits, shift);
  const same = nearestHeld(s, limits, shift);
  const { minCut, maxCut, errors: e, tolerance } = limits;
  const lo = Math.max(
    1 + DEPTH * denominator,
    Math.ceil((minCut + e.outlet - 1e-12) * denominator),
  );
  const hi = Math.floor((maxCut - e.outlet + 1e-12) * denominator);
  const total = Math.max(0, hi - lo + 1);
  let best: Choice | null = null,
    examined = 0,
    unknown = 0;
  let pending = Infinity;
  const result = (
    status: "nearest" | "incomplete" | "blocked" | "empty",
    reason: string | null = null,
  ) => ({
    denominator,
    status,
    reason,
    total,
    examined,
    skipped: total - examined,
    unknown,
    same,
    best,
    lower:
      Math.min(pending, best?.distance ?? Infinity) === Infinity
        ? null
        : Math.min(pending, best?.distance ?? Infinity),
  });
  if (!total)
    return result("empty", "No marks within outlet stock after saw error.");
  if (!start.minimum.best) return result("blocked", start.minimum.reason);
  const turn = start.minimum.best.turn;
  const point = new Vector3(...start.goal.point);
  // A viable tip must include the nominal setting. This turn has the
  // nearest nominal azimuth amongst all turns that survive the error band.
  const order = Array.from({ length: total }, (_, i) => {
    const cut = (lo + i) / denominator;
    const end = build({ ...s.pose, turn, tail: cut - DEPTH });
    const lower = Math.max(0, end.point.distanceTo(point) - tolerance - 2e-9);
    return { cut, lower };
  }).sort(
    (a, b) =>
      a.lower - b.lower ||
      Math.abs(a.cut - start.originalOutlet) -
        Math.abs(b.cut - start.originalOutlet),
  );
  for (const { cut, lower } of order) {
    if (best && lower >= best.distance) break;
    examined++;
    const trial = { ...s, pose: { ...s.pose, tail: cut - DEPTH } };
    const r = nearestHeld(trial, limits, shift);
    if (!r.best) {
      if (r.status !== "empty") {
        unknown++;
        pending = Math.min(pending, lower);
      }
      continue;
    }
    const b = r.best;
    if (best && b.distance >= best.distance) continue;
    // Only the projection uses a temporary tail. Replay the winning
    // physical mark from A with the input job and unmodified stock.
    const commands = b.plan.replay.commands;
    const state = commands.reduce(placeOutlet, s);
    if (state.pose.tail !== cut - DEPTH || state.pose.gap !== s.pose.gap)
      throw Error("Mark did not replay.");
    best = {
      ...b,
      plan: {
        ...b.plan,
        state,
        keep: cut === start.originalOutlet,
        replay: { start: s, commands },
      },
    };
  }
  if (pending < (best?.distance ?? Infinity))
    return result("incomplete", "An unresolved mark may be closer.");
  return best
    ? result("nearest")
    : result("empty", "All eligible marks have incompatible error balls.");
}
