import { Vector3 } from "three";
import { cutRegion } from "./two-covered";
import { guardedRoll } from "./two-guarded-marks";
import { twoGeometry, type TwoRequest } from "./two-cuts";
import { inset } from "./fall-range";
import { heldRegion } from "./held-cuts";
import { placeOutlet, type PlaceOutlet } from "./outlet-proposal";
import type { EndChoice } from "./shared-connector";
import type { Session } from "./session";
import type { Errors } from "./two-error";
import type { Span } from "./segment";
type Band = { span: Span; connector: number; outlet: number };

export function sharedTravel(
  s: Session,
  ends: EndChoice[],
  r: TwoRequest,
  e: Errors,
  travel: Span,
  requested: number,
) {
  if (
    !Array.isArray(travel) ||
    travel.length !== 2 ||
    ![...travel, requested].every(Number.isFinite) ||
    requested < travel[0] ||
    requested > travel[1]
  )
    throw Error("Request an offset within finite travel limits.");
  if (
    !Array.isArray(ends) ||
    ends.length !== 2 ||
    ends.some((x) => !x?.axis) ||
    r.degrees === undefined
  )
    throw Error("Supply both end poses and a direction allowance.");
  const [a, b] = ends,
    first = cutRegion(s, a.point, { ...r, axis: a.axis }, e);
  const limits = { ...r, axis: b.axis };
  const g = twoGeometry(s, b.point, limits),
    turns = inset(g.domain.turns, e.turn, 1e-10);
  if (!first.span || g.failure || !turns.length)
    return {
      failure: first.failure ?? g.failure ?? "No guarded roll at B",
      grids: [],
    };
  const { axis } = guardedRoll(g, e, turns);
  const { q, v, f } = g;
  // Translation along v adds the same projection to every possible roll.
  // Intersect four axial chords of the tolerance ball at the limiting roll.
  function interval(link: number, cut: number): Span | null {
    let [lo, hi] = travel;
    for (const dl of [-e.outlet, e.outlet]) {
      const gap = axis
        .clone()
        .multiplyScalar(cut + f + dl)
        .sub(q);
      const z = gap.dot(v);
      const distance = gap.addScaledVector(v, -z).length();
      if (distance > r.tolerance + 1e-12) return null;
      const half = Math.sqrt(
        Math.max(0, (r.tolerance - distance) * (r.tolerance + distance)),
      );
      const center = link + 2 * f + z;
      lo = Math.max(lo, center + e.connector - half);
      hi = Math.min(hi, center - e.connector + half);
    }
    if (lo > hi + 1e-12) return null;
    return lo > hi ? [(lo + hi) / 2, (lo + hi) / 2] : [lo, hi];
  }
  function verify(row: Band) {
    const {
      connector,
      outlet,
      span: [l, h],
    } = row;
    const shift = Math.max(l, Math.min(h, requested));
    const point = new Vector3(...b.point).addScaledVector(v, shift).toArray();
    const firstCmd: PlaceOutlet = {
      ...first.preview!(connector, outlet).cmd,
      pin: "pipe",
    };
    const next = placeOutlet(s, firstCmd);
    const last = heldRegion(next, point, limits, e);
    if (!last.witness) throw Error("Shift did not reproduce a valid outlet.");
    const secondCmd = last.witness(outlet).cmd;
    const result = placeOutlet(next, secondCmd);
    if (
      next.pose.tail !== result.pose.tail ||
      next.pose.gap !== result.pose.gap
    )
      throw Error("Changed a shared length.");
    return {
      shift,
      adjust: shift - requested,
      connector,
      outlet,
      replay: { start: s, commands: [firstCmd, secondCmd] },
    };
  }
  const grids = [];
  for (const denominator of [16, 32, 64, 128]) {
    const n = denominator;
    let tested = 0,
      complete = true;
    const bands: Band[] = [];
    rows: for (
      let i = Math.ceil(n * (first.span[0] - 1e-11));
      i <= n * (first.span[1] + 1e-11);
      i++
    ) {
      const connector = Math.max(first.span[0], Math.min(first.span[1], i / n));
      const [lo, hi] = first.section(connector);
      for (let j = Math.ceil(n * (lo - 1e-11)); j <= n * (hi + 1e-11); j++) {
        if (tested >= 50000) {
          complete = false;
          break rows;
        }
        tested++;
        const span = interval(connector, j / n);
        if (span) bands.push({ span, connector, outlet: j / n });
      }
    }
    bands.sort((a, b) => a.span[0] - b.span[0]);
    const union: Span[] = [];
    let nearest: Band | undefined,
      least = Infinity;
    for (const band of bands) {
      const [l, h] = band.span,
        prev = union.at(-1);
      if (prev && prev[1] >= l) prev[1] = Math.max(prev[1], h);
      else union.push([l, h]);
      const d = Math.max(l - requested, requested - h, 0);
      if (d < least) {
        nearest = band;
        least = d;
      }
    }
    grids.push({
      denominator,
      tested,
      complete,
      pairs: bands.length,
      union,
      width: union.reduce((a, [l, h]) => a + h - l, 0),
      nearest: nearest ? verify(nearest) : null,
    });
  }
  return { failure: null, grids };
}
