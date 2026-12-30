import { Vector3 as V } from "three";
import { checkReverse, reversePacket, type Reverse } from "./reverse";
export type Start = ReturnType<typeof checkReverse>;
export const plumb = new V(0, 1, 0);
export const insert = 0.687,
  shell = 1.25;
const cosine = Math.cos(Math.PI / 8);
const at = (p: V, d: V, l: number) => p.clone().addScaledVector(d, l);
const norm = (v: number) => Math.sqrt(Math.max(0, 1 - v * v));
export type SetName = "321" | "324" | "326-324" | "324-324";
export type Elbows = {
  name: SetName;
  hand: 0 | 1 | -1;
  mid: V | null;
  lead: number;
  spacing: number;
  exit: number;
};
export const riseAngle = (v: V) =>
  (Math.atan2(Math.hypot(v.x, v.z), v.y) * 180) / Math.PI;

// Both dot constraints are the same on the angle bisector. Only the
// component normal to the two end axes has a free sign.
export function elbows(h: Reverse) {
  const v = h.up;
  const parts: Elbows[] = [];
  for (const name of ["321", "324"] as const) {
    const a =
      name === "324" ? 0.5 : h.settings.source === "print" ? 1.125 : 1.13;
    const target = name === "324" ? cosine : Math.SQRT1_2;
    if (Math.abs(v.y - target) <= 2e-13)
      parts.push({ name, hand: 0, mid: null, lead: a, spacing: 0, exit: a });
  }
  if (v.y < Math.SQRT1_2 - 2e-13 || v.y > 1 - 1e-13) return parts;
  const normal = v.clone().cross(plumb).normalize();
  const center = v
    .clone()
    .add(plumb)
    .multiplyScalar(cosine / (1 + v.y));
  const height = 1 - center.lengthSq();
  if (height < -2e-13) return parts;
  const hands: (0 | 1 | -1)[] = Math.abs(height) < 2e-13 ? [0] : [-1, 1];
  for (const name of ["326-324", "324-324"] as const)
    for (const hand of hands) {
      const mid = at(center, normal, hand * Math.sqrt(Math.max(0, height)));
      parts.push({
        name,
        hand,
        mid,
        lead: 0.5,
        spacing: name === "326-324" ? 1.75 : 2.5,
        exit: 0.5,
      });
    }
  return parts;
}
export function singleRoll(deg: 22.5 | 45) {
  return (
    (Math.acos(Math.cos((deg * Math.PI) / 180) * Math.hypot(1, 1 / 48)) * 180) /
    Math.PI
  );
}
export function geometry(h: Reverse, e: Elbows, cut: number) {
  const stop =
    cut === h.root.distanceTo(h.tip) ? h.tip.clone() : at(h.root, h.up, cut);
  const lip = at(stop, h.up, -insert);
  const first = at(stop, h.up, e.lead);
  const second = e.mid ? at(first, e.mid, e.spacing) : first.clone();
  const seat = at(second, plumb, e.exit);
  const end = seat.clone().setY(h.settings.deck + 24);
  return { stop, lip, first, second, seat, end };
}
type Constraint = { label: string; value: number; slope: number };
const slack = (x: Constraint, cut: number) => x.value + x.slope * cut;
const smallest = (rows: Constraint[], cut: number) =>
  rows.reduce((p, q) => (slack(p, cut) <= slack(q, cut) ? p : q));
function limits(start: Start, e: Elbows) {
  const { h, slab, upper } = start,
    { bay, wall } = h.low;
  const { up } = h,
    { lip, first, second, stop, seat, end } = geometry(h, e, 0);
  const x = upper.x;
  const left = Math.max(...bay.studs.filter((n) => n <= x)) + bay.studWidth / 2;
  const right =
    Math.min(...bay.studs.filter((n) => n >= x)) - bay.studWidth / 2;
  const rows: Constraint[] = [];
  const rule = (label: string, value: number, slope: number) =>
    rows.push({ label, value, slope });
  function lateral(p: V, rx: number, rz: number, label: string) {
    rule(label + " · left stud", p.x - left - rx, up.x);
    rule(label + " · right stud", right - p.x - rx, -up.x);
    rule(label + " · front", p.z - rz, up.z);
    rule(label + " · back", wall.face - p.z - rz, -up.z);
  }
  // A horizontal slice through the straight pipe is an ellipse. Its
  // extrema can occur at either endpoint of the height interval.
  const fx = 0.95 * Math.hypot(1, up.x / up.y),
    fz = 0.95 * Math.hypot(1, up.z / up.y);
  lateral(stop, fx, fz, "Pipe");
  rule(
    "Plate · pipe",
    Math.min(
      upper.x - left - fx,
      right - upper.x - fx,
      upper.z - fz,
      wall.face - upper.z - fz,
    ),
    0,
  );
  // Hub lip is a disk perpendicular to the incoming ray. The radius
  // around the turn polyline is a conservative outer proxy.
  lateral(lip, shell * norm(up.x), shell * norm(up.z), "Lip");
  rule("Plate · lip", lip.y - slab - shell * norm(up.y), up.y);
  for (const [label, p] of [
    ["Socket", stop],
    ["First bend", first],
    ["Upright bend", second],
    ["Outlet", seat],
  ] as const) {
    lateral(p, shell, shell, label);
    rule("Plate · " + label, p.y - slab - shell, up.y);
  }
  rule("Seated stub", -2 * insert, 1);
  rule("Upper cut", end.y - seat.y - insert, -up.y);
  return rows;
}
export function riser(
  start: Start,
  e: Elbows,
  held = true,
  requested?: number,
) {
  const { h } = start;
  const original = h.root.distanceTo(h.tip);
  const rows = limits(start, e);
  let min = 0,
    max = original;
  for (const line of rows) {
    if (line.slope > 0) min = Math.max(min, -line.value / line.slope);
    else if (line.slope < 0) max = Math.min(max, -line.value / line.slope);
    else if (line.value < 0) max = -Infinity;
  }
  const independent = start.fails.filter((k) => k !== "wall" && k !== "stud");
  // Choose the available sixteenth nearest the middle of the interval.
  // Preserve continuous sub-tick intervals rather than silently rejecting.
  const window = min <= max && independent.length === 0;
  const center = window ? (min + max) / 2 : original;
  const tick = Math.round(center * 16) / 16;
  const suggested = tick >= min && tick <= max ? tick : center;
  const cut = held ? original : (requested ?? suggested);
  if (!(cut >= 0 && cut <= original))
    throw Error("Cut must be within the supplied pipe");
  const g = geometry(h, e, cut);
  const trial = checkReverse({ ...h, tip: g.stop }, start.entry, start.behind);
  const worst = smallest(rows, cut);
  const gap = slack(worst, cut);
  const pass = gap >= -1e-10 && !trial.fails.length;
  const vertical = g.end.y - g.seat.y;
  const best = window ? slack(smallest(rows, suggested), suggested) : null;
  return {
    start,
    trial,
    e,
    held,
    original,
    cut,
    ...g,
    vertical,
    gap,
    worst: worst.label,
    window,
    min,
    max,
    independent,
    suggested,
    pass,
    best,
  };
}
export type Riser = ReturnType<typeof riser>;
export function riserPacket(t: Riser) {
  if (!t.pass) throw Error("No supported riser");
  return {
    ...reversePacket(t.trial),
    scope:
      "Conditional geometry up to an open upright 24 inches above the floor. Proposed plate bore, unverified fitting shells, vent rules and framing.",
    extension: {
      name: t.e.name,
      hand: t.e.hand,
      held: t.held,
      oldEnd: t.start.h.tip,
      oldCut: t.original,
      upperCut: t.vertical,
      link: t.e.name === "324-324" ? 1.5 : null,
      plumbStop: t.seat,
      terminal: t.end,
    },
  };
}
