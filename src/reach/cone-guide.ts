import { build, DEPTH } from "./model";
import type { OutletGuide } from "./outlet-guide";
import { coneDomain, nearestOutlet, type OutletRange } from "./outlet-cone";
import { adopt, type Session } from "./session";

export function coneGuide(s: Session, r: OutletRange): OutletGuide {
  const { minCut, maxCut, turns, failure } = coneDomain(s, r);
  const curves: OutletGuide["curves"] = [];
  const at = (turn: number, cut: number) =>
    build({ ...s.pose, turn, tail: cut - DEPTH }).point;
  const radial = minCut < maxCut,
    angular = turns.some(([a, b]) => a < b);
  if (!failure)
    for (const [a, b] of turns) {
      const arc = (i: number, n: number) => a + ((b - a) * i) / n;
      if (a < b)
        for (const cut of radial ? [minCut, maxCut] : [minCut]) {
          const steps = Math.ceil((b - a) / 3);
          curves.push(
            Array.from({ length: steps + 1 }, (_, i) => at(arc(i, steps), cut)),
          );
        }
      if (radial) {
        const steps = Math.ceil((b - a) / 20);
        for (let i = 0; i <= steps; i++) {
          const turn = steps ? arc(i, steps) : a;
          curves.push([at(turn, minCut), at(turn, maxCut)]);
        }
      }
    }
  return {
    mode: "cone",
    curves,
    caption: failure
      ? "No allowed end"
      : angular
        ? radial
          ? "Reachable surface"
          : "Fixed cut · arc"
        : radial
          ? "Fixed turn · line"
          : "Fixed end",
  };
}
export function acceptOutlet(
  s: Session,
  point: number[],
  r: OutletRange,
  tolerance: number,
  pin?: "last" | "tail",
) {
  const { fit } = nearestOutlet(s, point, r);
  if (!fit || !within(fit.miss, tolerance))
    throw Error("Outside the position allowance.");
  return adopt(s, fit.pose, pin);
}
export function within(miss: number, tolerance: number) {
  return (
    Number.isFinite(tolerance) && tolerance >= 0 && miss <= tolerance + 1e-9
  );
}
