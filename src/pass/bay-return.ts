import { Vector3 as V } from "three";
import { PIPE_OD } from "../data/fittings";
import { parts, type Dimensions } from "./fall-budget";
import { type Receiver } from "./receiver";
export type Side = 1 | -1;
export type Range = { lo: number; hi: number };
type Constraint = { name: string; at0: number; slope: number };
const point = (a: V, u: V, d: number) => a.clone().addScaledVector(u, d);

// Rolls fixed by three equal pitch conditions and a parallel middle run.
// The branch aims toward the near face (−1) or back from beyond the main (+1).
export function axes(r: Receiver, side: Side, source: Dimensions) {
  const p = r.section,
    m = r.main,
    last = p.gates.at(-1)!;
  const g = p.grade / 12;
  const c = 1 / Math.hypot(1, g),
    s = c * g;
  const uz = (-s * s) / c,
    bz = (Math.SQRT1_2 - s * s) / c;
  const ux = Math.sqrt(c * c - uz * uz),
    bx = Math.sqrt(c * c - bz * bz);
  const sign = Math.sign(m.x - last.x);
  const u = new V(sign * ux, -s, m.sign * uz);
  const v = new V(0, -s, m.sign * c);
  const b = new V(-side * sign * bx, -s, m.sign * bz);
  const W = Math.abs(m.x - last.x);
  const along = (m.z - r.boresZ) * m.sign;
  if (!(
    W > 0 &&
    g > 0 &&
    g <= 1 / 12 &&
    m.length > 0 &&
    (side === 1 || side === -1)
  ))
    throw Error("Unsupported parallel run");
  const C = parts(source).wyeC,
    B = source === "print" ? 13 / 16 : 0.88,
    A = 5;
  const station = { lo: c * (A - B + 1.5), hi: m.length - c * (B + 1.5) };
  const profile = (cut: number) => {
    const link = 1.5 + cut + C;
    const incoming = (W + side * link * bx) / ux;
    const fixedRun = along - incoming * uz - link * bz;
    const depth = m.depth - s * (incoming + fixedRun / c + link);
    const minStation = 6.25 * c - fixedRun;
    return { link, incoming, depth, minStation, fixedRun };
  };
  return {
    source,
    side,
    u,
    v,
    b,
    ux,
    uz,
    bx,
    bz,
    along,
    W,
    last,
    g,
    c,
    s,
    A,
    B,
    C,
    station,
    profile,
  };
}
export type Layout = ReturnType<typeof axes>;

// Linear clipping in cut length. Open or empty here refers only to
// this construction, including its declared cut interval and face screen.
function clip(start: Range, rules: Constraint[]) {
  const r = { ...start };
  for (const { name, at0, slope } of rules) {
    if (slope === 0) {
      if (at0 < 0) return { window: null, why: name };
    } else if (slope > 0) r.lo = Math.max(r.lo, -at0 / slope);
    else r.hi = Math.min(r.hi, -at0 / slope);
    if (r.hi < r.lo) return { window: null, why: name };
  }
  return { window: r, why: "" };
}
export function gateFaces(r: Receiver, k: Layout) {
  const { u, ux, last } = k;
  const envelope = PIPE_OD[2] / (2 * ux);
  return r.section.gates.map((h) => {
    const center = (h.x - last.x) / u.x;
    const dz = center * u.z,
      dd = center * -u.y;
    let lo = -Infinity,
      hi = Infinity;
    const radius = h.diameter / 2 - envelope;
    const faces = [-1, 1].map((side) => {
      const length = center + (side * r.section.width) / (2 * ux);
      const lateral = length * u.z;
      const drop = length * -u.y;
      const square = radius * radius - lateral * lateral;
      const band = radius >= 0 && square >= 0 ? Math.sqrt(square) : null;
      lo = Math.max(lo, h.depth - drop - (band ?? -Infinity));
      hi = Math.min(hi, h.depth - drop + (band ?? -Infinity));
      return { lateral, drop };
    });
    return { h, lo, hi, dz, dd, faces, radius };
  });
}
export function probeReturn(
  r: Receiver,
  side: Side,
  source: Dimensions,
  domain: Range = { lo: 1.5, hi: 12 },
  heldStation?: number,
) {
  const k = axes(r, side, source);
  const { ux, station, profile } = k;
  if (!(
    domain.lo >= 1.5 &&
    domain.hi >= domain.lo &&
    Number.isFinite(domain.hi)
  ))
    throw Error("Check connector cut range");
  if (heldStation !== undefined && !Number.isFinite(heldStation))
    throw Error("Check tie-in distance");
  const floor = heldStation ?? station.lo,
    ceiling = heldStation ?? station.hi;
  const hubMin = r.section.width / (2 * ux) + 4;
  const rule = (
    name: string,
    f: (q: ReturnType<typeof profile>) => number,
  ): Constraint => ({
    name,
    at0: f(profile(0)),
    slope: f(profile(1)) - f(profile(0)),
  });
  const lengths = clip(domain, [
    {
      name: "Main ends",
      at0: Math.min(floor - station.lo, station.hi - ceiling, ceiling - floor),
      slope: 0,
    },
    rule("First hub crosses the wood", (q) => q.incoming - hubMin),
    rule("Main too short for parallel pipe", (q) => ceiling - q.minStation),
  ]);
  const rows = gateFaces(r, k);
  const limits = lengths.window
    ? clip(
        lengths.window,
        rows.flatMap((q) => [
          { name: "Bore too narrow", at0: q.hi >= q.lo ? 1 : -1, slope: 0 },
          rule("J" + q.h.index + " too low", (h) => h.depth - q.lo),
          rule("J" + q.h.index + " too high", (h) => q.hi - h.depth),
        ]),
      )
    : lengths;
  function stations(cut: number) {
    return { lo: Math.max(floor, profile(cut).minStation), hi: ceiling };
  }
  const window = limits.window;
  const cut = window ? (window.lo + window.hi) / 2 : null;
  const limitsAt = cut === null ? null : stations(cut);
  const t = limitsAt ? (limitsAt.lo + limitsAt.hi) / 2 : null;
  const plan = cut !== null && t !== null ? assemble(r, k, cut, t) : null;
  return {
    k,
    rows,
    window,
    why: limits.why,
    mechanical: lengths.window,
    stations,
    plan: plan?.accepted ? plan : null,
  };
}

export function assemble(r: Receiver, k: Layout, cut: number, station: number) {
  const { u, v, b, c, s, ux, last, profile, A, B, C } = k;
  const { incoming, depth, link, fixedRun } = profile(cut);
  const run = (fixedRun + station) / c;
  const entry = new V(last.x, -depth, r.boresZ);
  const first = point(entry, u, incoming);
  const second = point(first, v, run);
  const joint = point(second, b, link);
  const m = r.main;
  const start = new V(m.x, -m.depth, m.z);
  const end = point(start, v, m.length / c);
  const target = point(start, v, station / c);
  const residual = joint.distanceTo(target);
  const outer = r.section.gates[0];
  // Local free inlet three inches upstream of the first opening.
  const inlet = point(entry, u, (outer.x - last.x) / u.x - 3);
  const pipe = (id: string, a: V, b: V) => ({
    id,
    a,
    b,
    length: a.distanceTo(b),
  });
  const pipes = {
    feed: pipe("feed", inlet, point(first, u, -3.25)),
    parallel: pipe("parallel", point(first, v, 3.25), point(second, v, -1.5)),
    link: pipe("link", point(second, b, 1.5), point(joint, b, -C)),
    upstream: pipe("upstream", start, point(joint, v, B - A)),
    downstream: pipe("downstream", point(joint, v, B), end),
  };
  const rows = gateFaces(r, k).map(({ h, dz, dd, faces, radius }) => {
    const margin = Math.min(
      ...faces.map(
        (f) => radius - Math.hypot(f.lateral, depth + f.drop - h.depth),
      ),
    );
    return {
      index: h.index,
      x: h.x,
      nominal: h.depth,
      planned: depth + dd,
      z: r.boresZ + dz,
      shift: depth + dd - h.depth,
      margin,
    };
  });
  const hub = (incoming - 4) * ux - r.section.width / 2;
  const margins = [
    hub,
    cut - 1.5,
    run - 6.25,
    station - k.station.lo,
    k.station.hi - station,
    ...rows.map((q) => q.margin),
  ];
  const min = Math.min(...margins);
  const angles = [u.dot(v), v.dot(b) - Math.SQRT1_2, u.y + s, b.y + s, v.y + s];
  const accepted =
    min >= -1e-9 && residual < 1e-8 && angles.every((t) => Math.abs(t) < 1e-10);
  return {
    side: k.side,
    source: k.source,
    cut,
    station,
    depth,
    entry,
    first,
    second,
    joint,
    target,
    axes: { u, v, b },
    pipes,
    rows,
    hub,
    residual,
    min,
    accepted,
  };
}
export type ReturnPlan = ReturnType<typeof assemble>;
export function recenter(r: Receiver, plan: ReturnPlan): Receiver {
  return {
    ...r,
    section: {
      ...r.section,
      gates: r.section.gates.map((h, i) => ({
        ...h,
        depth: plan.rows[i].planned,
      })),
    },
  };
}
