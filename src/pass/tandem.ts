import { Vector3 as V } from "three";
import { farTurn } from "./bypass";
import { siteSeed, seam } from "./section";
import { fixedPosts, fixedPacket } from "./fixed-posts";
import rows from "../stack/bim.json";
const part = rows["601"].row;
// Far-turn geometry uses horizontal stations along +Z. Fitting lengths
// and socket allowances on the main are measured on the slanted axis.
const upper = part.A - part.B,
  lower = part.B,
  hub = part.HL;
export const minimum = part.A + 2 * hub;
const padding = 2 * 2.25 + 0.25;
export const screened = Math.max(
  minimum,
  upper + hub + padding,
  lower + hub + Math.SQRT2 * padding,
);
export const port = new V(24, -4.629156996358521, 48);
const home = siteSeed();
const r = home.base.h.r;
const shower = home.base.h.q;
const sinkSite = {
  ...r,
  section: { ...r.section, extent: { ...r.section.extent, shower: port.x } },
};
const second = (b?: number) =>
  farTurn(sinkSite, { depth: -port.y, z: port.z, reach: 0 }, "table", b);
const other = second();
const { c } = shower;
export const windows = {
  a: [shower.lower, shower.upper],
  b: [other.lower, other.upper],
};
const eps = 1e-8;
export type Held = "a" | "b" | "both" | "free";
export type Positions = { a: number; b: number };
export type Pipe = { a: V; b: V; length: number };
const at = (a: V, v: V, d: number) => a.clone().addScaledVector(v, d);
const cut = (a: V, b: V): Pipe => ({ a, b, length: a.distanceTo(b) });
function wallAt(a: number) {
  const seed = siteSeed((a - shower.lower) / (shower.upper - shower.lower));
  const row = fixedPosts(seed, 0);
  const head = row.fixed;
  seam(head, home);
  if (
    head.status !== "conditional" ||
    !head.end.equals(home.end) ||
    !head.seat.equals(home.seat) ||
    !head.base.t.trial.h.far.equals(home.base.t.trial.h.far) ||
    !row.posts.every((hole, i) => hole.p.equals(home.hits[i].p))
  )
    throw Error("Wall or return moved");
  return row;
}
// Additional sufficient screen for a flat-ended cylindrical barrel.
// Retain full spherical end caps for the feeds and branch legs. Work in
// the sloping plane spanned by the actual common main and branch rays.
export const flatMinimum = minimum + 0.25;
function flatSpacing(
  a: ReturnType<typeof farTurn>,
  b: ReturnType<typeof farTurn>,
  delta: number,
) {
  if (
    !a.v.equals(a.u) ||
    !b.v.equals(b.u) ||
    !a.v.equals(b.v) ||
    !a.b.equals(b.b) ||
    Math.abs(a.v.dot(a.b) - Math.SQRT1_2) > 1e-10 ||
    a.join.distanceTo(at(b.join, b.v, delta)) > 1e-8
  )
    throw Error("Check flat barrel basis");
  const radius = 2.25;
  const station = upper + hub,
    out = lower + hub;
  // Every segment of each 321 lies on one of the two rays, with a
  // 2.25" envelope at the common corner. Unrelated components only.
  const gaps = {
    lips: delta - station - out,
    feeds: (a.L - b.L) * Math.SQRT1_2 - 2 * radius,
    parallel: delta * Math.SQRT1_2 - 2 * radius,
    upstreamBarrel: delta - station - radius,
    downstreamBarrel: (delta - out - radius) * Math.SQRT1_2 - radius,
  };
  return { gaps, margin: Math.min(...Object.values(gaps)) - 0.25 };
}
export function tandem({ a, b }: Positions, flat = false) {
  if (
    !Number.isFinite(a + b) ||
    a < windows.a[0] ||
    a > windows.a[1] ||
    b < windows.b[0] ||
    b > windows.b[1]
  )
    throw Error("Outside station limits");
  const row = wallAt(a);
  const A = row.fixed.base.t.trial.h.q,
    B = second(b);
  if (
    !A.valid ||
    !B.valid ||
    B.inlet.distanceTo(port) > eps ||
    !A.b.equals(B.b) ||
    !A.v.equals(B.v) ||
    Math.abs(A.t - a) > eps
  )
    throw Error("Check the two independent branches");
  const delta = (a - b) / c;
  const D = port.x - A.inlet.x;
  const span = delta - part.A;
  const exposed = span - 2 * hub;
  // For B farther downstream, the two lines meet. Confirm the
  // point is inside *exposed straight pipe*, not a virtual corner.
  const crossing = at(A.turn, A.b, D / A.b.x);
  const miss = crossing.distanceTo(at(B.turn, B.v, delta));
  const inside = (p: Pipe) =>
    Math.min(p.a.distanceTo(crossing), p.b.distanceTo(crossing)) > 0.75 &&
    Math.abs(p.a.distanceTo(crossing) + p.b.distanceTo(crossing) - p.length) <
      eps;
  const collision =
    delta < 0 && miss < eps && inside(A.pipes.diagonal) && inside(B.pipes.feed);
  const coarse =
    Math.min(D, delta - upper - hub, (delta - lower - hub) / Math.SQRT2) -
    padding;
  const extent = flat ? flatSpacing(A, B, delta) : undefined;
  const margin = extent?.margin ?? coarse;
  const kind = collision
    ? "crossing"
    : Math.abs(delta) < minimum - eps
      ? "short"
      : margin >= 0
        ? "screened"
        : "unresolved";
  // Do not sum two solitary main BOMs. Keep the upstream B stub, one
  // shared middle cut and the downstream A stub.
  const main =
    kind === "screened"
      ? [
          B.pipes.upstream,
          cut(B.pipes.downstream.a, A.pipes.upstream.b),
          A.pipes.downstream,
        ]
      : null;
  if (main && Math.abs(main[1].length - span) > eps)
    throw Error("Main stops moved");
  return {
    a,
    b,
    A,
    B,
    row,
    delta,
    exposed,
    extent,
    coarse,
    span,
    margin,
    crossing,
    collision,
    kind,
    main,
  };
}
export type Tandem = ReturnType<typeof tandem>;
export function solveTandem(p: Positions, hold: Held) {
  const initial = tandem(p);
  const minB = hold === "b" || hold === "both" ? p.b : windows.b[0];
  const maxA = hold === "a" || hold === "both" ? p.a : windows.a[1];
  const best = (maxA - minB) / c;
  const shortage = minimum - best;
  // Ordered straight legs force A downstream. Reversing the order
  // by >=8 puts the crossing inside both 2 inch straight pieces.
  const state =
    shortage > eps ? "excluded" : best < screened ? "unresolved" : "found";
  const gap = (screened + 0.01) * c;
  let a = p.a,
    b = p.b;
  if (initial.kind !== "screened" && state === "found") {
    b = Math.max(minB, Math.min(b, a - gap));
    a = Math.min(maxA, Math.max(a, b + gap));
    if (a - b < screened * c) {
      a = maxA;
      b = minB;
    }
  }
  const result = state === "found" ? tandem({ a, b }) : null;
  if (result) {
    const same = (x: Pipe, y: Pipe) => x.a.equals(y.a) && x.b.equals(y.b);
    if (
      result.kind !== "screened" ||
      ((hold === "a" || hold === "both") &&
        !same(result.A.pipes.diagonal, initial.A.pipes.diagonal)) ||
      ((hold === "b" || hold === "both") &&
        !same(result.B.pipes.diagonal, initial.B.pipes.diagonal))
    )
      throw Error("Check held pipe or station");
  }
  return { hold, initial, result, shortage, best, state };
}
// Preserve all earlier certified results and exclusions. Use the new
// trial only in the unresolved interval, with B and its feed fixed.
export function solveHeldB(p: Positions, flat = false) {
  const original = solveTandem(p, "b");
  if (
    !flat ||
    original.state !== "unresolved" ||
    original.best <= flatMinimum + 1e-8
  )
    return original;
  // Split spare space equally between barrel separation and tail reserve.
  const a = p.b + (c * (flatMinimum + original.best)) / 2;
  const result = tandem({ a, b: p.b }, true);
  if (!result.main || result.margin < 0) return original;
  for (const key of ["feed", "diagonal"] as const) {
    const first = original.initial.B.pipes[key],
      now = result.B.pipes[key];
    if (!first.a.equals(now.a) || !first.b.equals(now.b))
      throw Error("Held B moved");
  }
  return { ...original, result, state: "found" as const };
}
// Preview only. Neither main.result nor the passing cut list is modified.
export function closeMain(b: number, tail: number) {
  if (!Number.isFinite(tail) || tail < 0 || tail > 0.25)
    throw Error("Check tail reserve");
  const q = tandem({ a: windows.a[1] - tail * c, b }, true);
  const space = q.exposed;
  const shell = q.extent!;
  if (
    q.main ||
    space >= 0.25 ||
    Math.abs(q.A.pipes.downstream.length - 1.5 - tail) > eps
  )
    throw Error("Outside near case");
  const contact = Math.min(...Object.values(shell.gaps));
  const deficit = 0.25 - contact;
  // Plan distance times slope factor gives pipe-axis travel.
  return {
    q,
    tail,
    space,
    contact,
    deficit,
    planChange: deficit * c,
    clear: contact > eps,
  };
}
export function tandemPacket(t: Tandem) {
  if (!t.main) throw Error("No combined cut list");
  const h = fixedPacket(t.row);
  const { cuts, ...anchor } = h;
  const branch = (q: Tandem["A"]) => ({
    turn: q.turn,
    join: q.join,
    diagonal: q.pipes.diagonal,
  });
  return {
    ...anchor,
    scope:
      "Two same-side 321 to 601 connections. Shower assumes inclined inlet and open framing ends. Additional branch starts at a free pre-graded pipe. Proposed openings and unverified profiles. No upstream fixture, vent, supports, assembly access or code verdict for B.",
    // Replace the solitary main pieces. The 401 vent stub is
    // the last item of the original reverse-packet cut array.
    showerCuts: {
      drop: cuts[0],
      arm: cuts[1],
      tail: cuts[2],
      bridge: cuts[3],
      feed: cuts[4],
      diagonal: cuts[5],
      vent: cuts[8],
    },
    shared: {
      a: branch(t.A),
      b: { ...branch(t.B), feed: cut(port, t.B.pipes.feed.b) },
      main: t.main,
      exposed: t.exposed,
      margin: t.margin,
      flatBarrels: t.extent
        ? { ...t.extent, coarse: t.coarse, radius: 2.25, required: 0.25 }
        : undefined,
    },
  };
}
