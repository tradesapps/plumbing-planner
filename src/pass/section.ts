import { direct } from "./direct";
import { headerSite, type Head } from "./head";
import {
  template,
  tapeRows,
  fixedPacket,
  type fixedPosts,
} from "./fixed-posts";
import { postRange } from "./post-range";
import { measurements, reading } from "./reading";
import { insert, shell } from "./riser";

export type Row = ReturnType<typeof fixedPosts>;
export const siteSeed = (fraction = 0.5) =>
  template(direct(headerSite().site, "inclined", "table", 1, 2.625, fraction));

// Valid only for this three-post synthetic section. At the shared pipe
// compare both stops against the original pin, then split the remaining
// fittings into disjoint vertical bands. Each band keeps its own checks.
export function seam(q: Head, pin: Head) {
  const { t } = q.base;
  const h = t.trial.h;
  const f = q.fitting;
  if (
    !f ||
    t.e.name !== "321" ||
    h.mode !== "inclined" ||
    !t.seat.equals(pin.base.t.seat) ||
    !t.end.equals(pin.start) ||
    !q.start.equals(t.end) ||
    t.seat.x !== q.start.x ||
    t.seat.z !== q.start.z ||
    !h.tip.equals(t.stop) ||
    !t.pass ||
    t.trial.fails.length
  )
    throw Error("Check the shared riser and lower branch");
  const exposed = q.start.y - t.seat.y - 2 * insert;
  const lowTop = Math.max(
    ...[h.shower, h.inlet, h.tap, h.near, h.far, h.q.turn, h.q.join].map(
      (v) => v.y + 3,
    ),
    t.seat.y + shell,
  );
  const highBottom = Math.min(
    ...[q.start, q.first, q.corner, q.seat, q.end, f.third, f.join].map(
      (v) => v.y - shell,
    ),
    f.below.y - 7 - 1.5,
  );
  if (!(exposed >= 0 && highBottom > lowTop))
    throw Error("Overlapping bands need an additional check");
  return { exposed, lowTop, highBottom };
}

export function section(index: number, between: boolean, header: boolean) {
  const m = measurements[index];
  const pin = siteSeed();
  const rows = tapeRows(pin, m.shift, m.error);
  const ranked = [...rows].sort(
    (a, b) =>
      Number(a.fixed.status === "blocked") -
        Number(b.fixed.status === "blocked") || b.physical.gap - a.physical.gap,
  );
  const checks = [false, true].map((full) => postRange(m.shift, m.error, full));
  const row =
    (between && (checks[1].witness ?? checks[0].witness)) || ranked[0];
  const q = row.fixed;
  const join = seam(q, pin);
  const lower = q.base.t.trial;
  // A scenario change only. The two sweeps straddle the first
  // joist. Its centerline crosses the header at z=0 on both runs.
  const { near, far, shower, w, b, v } = lower.h;
  const crossing = [
    { a: near, d: w },
    { a: far, d: v },
  ].map(({ a, d }) => a.clone().addScaledVector(d, -a.z / d.z));
  const depth = lower.h.r.section.joistDepth;
  if (!(
    near.z < 0 &&
    far.z < 0 &&
    shower.z > 0 &&
    Math.abs(b.x) > 0.99 &&
    crossing.every(
      (p) =>
        Math.abs(p.x - (near.x + far.x) / 2) < 16 && p.y < 0 && p.y > -depth,
    )
  ))
    throw Error("Check header intersection");
  const status =
    header || q.status === "blocked"
      ? "blocked"
      : q.status === "allowance" || lower.status === "allowance"
        ? "allowance"
        : "conditional";
  return {
    pin,
    row,
    join,
    status,
    header,
    crossing,
    between,
    checks,
    readings: [false, true].map((full) => reading(m, full, 1 / 32).status),
    marked: rows.filter((x) => x.fixed.status !== "blocked").length,
    full: rows.filter((x) => x.fixed.status === "conditional").length,
  };
}
export type Section = ReturnType<typeof section>;
export function sectionPacket(s: Section) {
  if (s.header || s.status === "blocked") throw Error("No connected proposal");
  const q = s.row.fixed;
  return {
    ...fixedPacket(s.row),
    scope:
      "Synthetic section. Hold both plumb stops. Tilted shower, new deck and plate bores, fixed square stud bores and free stack wye height. Existing joist holes bypassed. No headers assumed. Check space at both ends, vent use, framing, pitches, molded profiles and assembly access.",
    section: {
      join: seam(q, s.pin),
      status: s.status,
      search: s.between ? "between" : "marks",
      readingsAtOneThirtySecond: s.readings,
      header: s.header,
      stackStub: 7,
    },
  };
}
