import { fixedBy, leg, RAD, type Target, type Pose } from "./model";
import { solve } from "./solve";
import { pairAt } from "./pair-map";
import type { Session } from "./session";
import type { Span } from "./segment";

export type RollBand = { span: Span } & (
  { state: "excluded" | "unresolved" } | { state: "covered"; turn: number }
);

// Projection onto the first angle. For a fixed second turn the entire
// suffix rotates rigidly about the inlet. The last axis can tilt at most
// 2a from that inlet, where 2a <= 90°. Bound every possible suffix.
export function boundRolls(
  s: Session,
  t: Target,
  position = 1 / 16,
  direction = 1,
  budget = 1024,
  resolution = 0.001,
) {
  if (
    !Number.isInteger(budget) ||
    budget < 0 ||
    budget > 8192 ||
    !Number.isFinite(resolution) ||
    resolution < 1e-6 ||
    resolution > 360
  )
    throw Error("Use 0–8192 nodes and a resolution from 0.000001° to 360°.");
  const at = (roll: number, p = position, d = direction) =>
    pairAt(s, t, roll, p, d);
  const current = at(s.pose.roll);
  const held = fixedBy(s.locks, "first");
  const p = s.pose,
    a = p.angle * RAD,
    f = leg(p.angle);
  const radius =
    (2 * f + p.gap) * Math.sin(a) + (f + (p.tail ?? 0)) * Math.sin(2 * a);
  const queue: Span[] = held ? [] : [[-180, 180]];
  const bands: RollBand[] = [];
  let tested = 0;
  let candidate: Pose | undefined = current.choices[0]?.pose;
  let best = candidate ? current.choices[0].distance : Infinity;
  // A zero-width exact fit can lie between all bisection midpoints.
  // Re-evaluate the inverse roll with the original cuts and locks.
  if (!held) {
    const seed = solve(p, { ...s.locks, trap: "pin" }, t);
    if (seed.status === "fit") {
      const witness = at(seed.pose.roll).choices[0];
      if (witness && witness.distance < best) {
        candidate = witness.pose;
        best = witness.distance;
      }
    }
  }
  while (tested < queue.length && tested < budget) {
    const span = queue[tested++],
      [lo, hi] = span;
    const m = (lo + hi) / 2,
      h = (hi - lo) / 2;
    // Widen outward and tighten inward beyond aim's numerical replay guards.
    const shift = 2 * radius * Math.sin((h * RAD) / 2) + 1e-8;
    const tilt = h + 1e-7;
    const wider = at(m, position + shift, Math.min(180, direction + tilt));
    if (!wider.overlap) {
      bands.push({ span, state: "excluded" });
      continue;
    }
    const trial = at(m).choices[0];
    if (trial && trial.distance < best) {
      candidate = trial.pose;
      best = trial.distance;
    }
    if (position >= shift && (direction === 180 || direction >= tilt)) {
      const safe = at(
        m,
        position - shift,
        direction === 180 ? 180 : direction - tilt,
      ).choices[0];
      if (safe) {
        bands.push({ span, state: "covered", turn: safe.pose.turn });
        continue;
      }
    }
    if (hi - lo <= resolution) bands.push({ span, state: "unresolved" });
    else queue.push([lo, m], [m, hi]);
  }
  for (const span of queue.slice(tested))
    bands.push({ span, state: "unresolved" });
  bands.sort((a, b) => a.span[0] - b.span[0]);
  const widths = { covered: 0, excluded: 0, unresolved: 0 };
  for (const b of bands) widths[b.state] += b.span[1] - b.span[0];
  return {
    position,
    direction,
    budget,
    resolution,
    tested,
    pending: queue.length - tested,
    held,
    widths,
    bands,
    candidate,
  };
}
