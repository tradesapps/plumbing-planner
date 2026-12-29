import { Vector3 } from "three";
import { build, RAD } from "./model";
import { retarget } from "./retarget";
import { projectBalls } from "./ball-projection";
import type { Session } from "./session";
import type { LabLimits } from "./lab-pair";

export function nearestHeld(s: Session, limits: LabLimits, shift: number[]) {
  const initial = retarget(s, limits, shift);
  const kept = initial.minimum.kept;
  const none = (
    status: "blocked" | "unsupported" | "unresolved" | "empty",
    reason: string,
  ) => ({ status, reason, best: null });
  if (!kept)
    return none(
      "blocked",
      initial.minimum.reason ??
        "Existing outlet outside stock with uncertainty.",
    );
  const target = new Vector3(...initial.goal.point);
  const { errors: e, tolerance } = limits;
  const turn = kept.turn;
  // For any fixed axial coordinate and radial distance from the connector,
  // the feasible azimuth interval is centered on the nominal turn. Hence the
  // admissible roll closest to the request also minimizes distance to the set.
  const centers: Vector3[] = [];
  const pose = s.pose;
  const last = build(pose);
  const radial = last.point.distanceTo(last.last) * Math.sin(pose.angle * RAD);
  // In this half-space azimuth differs by <90°, so the farthest roll in
  // the error arc is at an endpoint. Endpoint balls force that half-space.
  const supported =
    e.turn === 0 ||
    (e.turn < 90 &&
      tolerance <
        (radial - e.outlet * Math.sin(pose.angle * RAD)) *
          Math.cos(e.turn * RAD));
  if (!initial.plan?.keep && !supported)
    return none(
      "unsupported",
      "Roll or position allowance too large for endpoint projection.",
    );
  for (const dc of new Set([-e.connector, e.connector]))
    for (const dl of new Set([-e.outlet, e.outlet]))
      for (const dt of new Set([-e.turn, e.turn]))
        centers.push(
          build({
            ...pose,
            gap: pose.gap + dc,
            tail: pose.tail! + dl,
            turn: turn + dt,
          }).point,
        );
  const p = initial.plan?.keep
    ? target
    : projectBalls(target, centers, tolerance);
  if (!p) {
    if (
      centers.some((a) =>
        centers.some((b) => a.distanceTo(b) > 2 * tolerance + 1e-10),
      )
    )
      return none(
        "empty",
        "Two possible tips are farther apart than the allowed diameter.",
      );
    return none("unresolved", "No stable point in the intersection.");
  }
  const delta = p.clone().sub(target);
  const corrected = shift.map((x, i) => x + delta.getComponent(i));
  const replay = retarget(s, limits, corrected);
  if (!replay.plan?.keep)
    return none("unresolved", "Boundary did not replay with the same outlet.");
  return {
    status: "nearest" as const,
    reason: null,
    best: {
      adjust: delta.toArray(),
      distance: delta.length(),
      shift: corrected,
      goal: replay.goal.point,
      plan: replay.plan,
    },
  };
}
