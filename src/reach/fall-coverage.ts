import { recoverCenter } from "./center-window";
import { fallMap } from "./fall-map";
import { matchedPair, matchedRow } from "./fall-scan";
import { fallBand, outletWindows } from "./fall-band";
import { leg, RAD } from "./model";
import type { Limits } from "./fall-aim";
import type { Session } from "./session";
import type { Span } from "./segment";
import type { RollBand } from "./pair-bounds";

// A projection, not an area fraction of angle pairs. Covered means one
// relative turn works over the whole cell. Adjacent cells share boundaries.
export function fallCoverage(
  s: Session,
  minimum: number,
  limits: Limits,
  budget = 512,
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
    throw Error("Use 0–8192 cells and a resolution from 0.000001° to 360°.");
  const map = fallMap(s, minimum);
  const outer = recoverCenter(s, minimum, limits);
  const p = s.pose,
    a = p.angle * RAD,
    f = leg(p.angle);
  const radius =
    (2 * f + p.gap) * Math.sin(a) + (f + (p.tail ?? 0)) * Math.sin(2 * a);
  const z = -minimum / Math.hypot(12, minimum);
  const cells: RollBand[] = [];
  const queue: Span[] = [];
  let tested = 0;
  let example = outer.best;
  const range = map.range;
  if (range) {
    let cursor = range[0];
    for (const span of outer.spans) {
      if (span[0] > cursor)
        cells.push({ span: [cursor, span[0]], state: "excluded" });
      queue.push(span);
      cursor = span[1];
    }
    if (cursor < range[1])
      cells.push({ span: [cursor, range[1]], state: "excluded" });
  }
  // First held, or the minimum fall leaves only one connector setting.
  // A direct replay is conclusive about this row even with no subdivision.
  const single = range !== null && range[0] === range[1];
  if (single) {
    queue.length = 0;
    const roll = range[0];
    const row = matchedRow(s, minimum, limits, roll);
    const interval = row.intervals[0];
    if (interval) {
      const turn = (interval[0] + interval[1]) / 2;
      example = matchedPair(s, minimum, limits, roll, turn);
      cells.push({ span: range, state: "covered", turn });
    } else cells.push({ span: range, state: "excluded" });
  }
  while (tested < budget && tested < queue.length) {
    const span = queue[tested++],
      [lo, hi] = span,
      m = (lo + hi) / 2,
      h = (hi - lo) / 2;
    // Move an arbitrary feasible pair to m, holding its relative turn.
    // Displacement <= radius × unit chord. Tilt <= h. The same chord
    // bounds change in the z component. Pad beyond replay roundoff.
    const chord = 2 * Math.sin((h * RAD) / 2);
    const wide = outletWindows(
      s,
      "turn",
      m,
      {
        position: limits.position + radius * chord + 1e-8,
        direction: Math.min(180, limits.direction + h + 1e-7),
      },
      Math.min(1, z + chord + 1e-9),
    );
    if (!wide.length) {
      cells.push({ span, state: "excluded" });
      continue;
    }
    let covered = false;
    for (const [u, v] of matchedRow(s, minimum, limits, m).intervals) {
      const turn = (u + v) / 2;
      const match = matchedPair(s, minimum, limits, m, turn);
      example ??= match;
      const band = fallBand(s, minimum, limits, turn);
      if (!band.intervals.some(([l, r]) => l <= lo && hi <= r)) continue;
      cells.push({ span, state: "covered", turn });
      covered = true;
      break;
    }
    if (covered) continue;
    if (hi - lo <= resolution) cells.push({ span, state: "unresolved" });
    else queue.push([lo, m], [m, hi]);
  }
  for (const span of queue.slice(tested))
    cells.push({ span, state: "unresolved" });
  cells.sort((a, b) => a.span[0] - b.span[0]);
  const widths = { covered: 0, excluded: 0, unresolved: 0 };
  for (const {
    span: [lo, hi],
    state,
  } of cells)
    widths[state] += hi - lo;
  return {
    ...map,
    ...limits,
    budget,
    resolution,
    tested,
    pending: queue.length - tested,
    single,
    example,
    widths,
    cells,
  };
}

export function coveredPair(
  s: Session,
  r: ReturnType<typeof fallCoverage>,
  roll: number,
) {
  const cell = r.cells.find(
    (c) => c.state === "covered" && c.span[0] <= roll && roll <= c.span[1],
  );
  if (!cell || cell.state !== "covered")
    throw Error("Choose a first roll in a covered interval.");
  return matchedPair(s, r.minimum, r, roll, cell.turn);
}
