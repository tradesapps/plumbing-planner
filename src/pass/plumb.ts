import { Vector3 as V } from "three";
import {
  add,
  div,
  mul,
  one,
  real,
  sqrt,
  square,
  sub,
  unit,
} from "../bay/bounds";
import { evaluate, farTurn } from "./bypass";
import type { Dimensions } from "./fall-budget";
import type { Receiver } from "./receiver";

const at = (p: V, u: V, d: number) => p.clone().addScaledVector(u, d);
const down = new V(0, -1, 0);

// Plumb pipe in, near-vertical 706X socket out. Hold the trap upright
// relative to the sloping outlet. Test arbitrary downhill chains of
// 319/320/321/323, with 300/304 allowed after the first bend.
export function plumbBound(
  r: Receiver,
  source: Dimensions,
  required = 0,
  radius = 1.25,
) {
  const grade = r.section.grade;
  if (!(grade > 0 && grade <= 1 && required >= 0 && radius >= 0))
    throw Error("Check clearance or grade");
  const g = div(real(grade), real(12));
  const c = div(one, sqrt(add(one, square(g))));
  const B = source === "print" ? real(4.75) : div(real(488), real(100));
  // Favor every dimension independently, in both references. A 90°
  // first turn is level. Every other first turn consumes ≥2″ before
  // its corner and ≥1/2 of a 3.375″ minimum link in depth.
  const first = real(2),
    link = real(3.375),
    last = real(2.125);
  const low = add(first, mul(real(0.5), link));
  const d = add(low, mul(sub(last, real(2.5)), c));
  const level = sub(real(r.section.joistDepth), real(required));
  const floor = add(d, mul(B, c));
  const margin = sub(add(floor, real(radius)), level);
  const n = (a: bigint) => Number(a) / Number(unit);
  return {
    minCorner: n(d.lo),
    minLow: n(floor.lo),
    loss: n(margin.lo),
    excluded: margin.lo > 0n,
    maxRadius: n(sub(level, floor).hi),
  };
}

export type Hand = -1 | 1;
export type InletSetting = {
  source: Dimensions;
  side: Hand;
  pitch: number;
  fraction: number;
  deck: number;
  hole: number;
  required: number;
  header: boolean;
};
export const initial: InletSetting = {
  source: "table",
  side: 1,
  pitch: 0.5,
  fraction: 0.5,
  deck: 0.75,
  hole: 2.5,
  required: 0,
  header: false,
};

export function plumb(r: Receiver, settings: InletSetting) {
  const { source, side, pitch, fraction, deck, hole, required, header } =
    settings;
  if (
    r.fixtureZ === undefined ||
    ![-1, 1].includes(side) ||
    !(deck > 0 && hole > 0)
  )
    throw Error("Need a shower, deck and two-way offset");
  const p = r.section,
    m = r.main;
  const shower = new V(p.extent.shower, deck, r.fixtureZ);
  const sign = m.sign;
  const grade = p.grade / 12;
  const c = 1 / Math.hypot(1, grade),
    s = c * grade;
  const k = new V(0, -c, -s * sign);
  const theta = Math.PI / 8,
    h = Math.cos(theta);
  const A = source === "print" ? 11 / 16 : 0.69,
    B = 1.5;
  const lateral = Math.sign(m.x - shower.x) * side;
  // w dot down = w dot k = cos theta. Keep both reflected solutions.
  const z = (-h * s) / (1 + c);
  const w = new V(
    lateral * Math.sqrt(Math.sin(theta) ** 2 - z * z),
    -h,
    sign * z,
  );
  const run = A + B;
  const shift = w
    .clone()
    .multiplyScalar(run)
    .addScaledVector(k, B - 2.5);
  const axis = shower.clone().add(shift);
  const projected: Receiver = {
    ...r,
    section: { ...p, extent: { ...p.extent, shower: axis.x } },
  };
  const choice = { vary: "diagonal", inPerFt: pitch } as const;
  const target = farTurn(
    projected,
    { z: axis.z, depth: 0, reach: 0 },
    source,
    undefined,
    choice,
  );
  const depth = target.interval[0];
  // Intersect the required trap centerline with the virtual deck.
  // This point is for algebra only. The real pipe crosses plumb.
  projected.fixtureZ = axis.z + sign * grade * (depth + deck);
  const base = evaluate(
    projected,
    source,
    fraction,
    header ? "header" : "unknown",
    deck,
    10,
    choice,
    required,
  );
  const { trial, body } = base,
    { q } = trial;
  const second = at(trial.inletStop, k, -B);
  const first = at(second, w, -run);
  const meet = at(first, w, B);
  const start = at(first, down, -A);
  const cut = deck - start.y;
  const lip = -start.y - 0.75;
  const error = Math.max(
    Math.hypot(first.x - shower.x, first.z - shower.z),
    Math.abs(w.dot(k) - h),
    Math.abs(w.dot(down) - h),
    Math.abs(w.length() - 1),
    trial.residual,
    meet.distanceTo(at(second, w, -A)),
    at(second, k, B).distanceTo(trial.inletStop),
  );
  const limit = p.gates[0];
  const toward = Math.sign(m.x - shower.x);
  // Partial bay screen. The opposite member is outside the imported
  // section. State the corridor required on that side explicitly.
  const stretch = Math.max(0, (axis.x - shower.x) * toward);
  const away = Math.max(0, (shower.x - axis.x) * toward);
  const sideGap = Math.abs(limit.x - shower.x) - stretch - 1.5 - p.width / 2;
  const outside = away + 1.5;
  const gap = (hole - 2.375) / 2;
  const wood = gap < 0 || sideGap < 0;
  const lipOK = lip >= 0;
  const seated = body.state === "within";
  const axial = error < 1e-8 && q.valid && q.meetsGrade && trial.feed >= 1.5;
  const status = !axial
    ? "geometry"
    : !lipOK
      ? "lip"
      : wood
        ? "wood"
        : !seated
          ? "height"
          : header
            ? base.header.hit
              ? "header"
              : "unverified"
            : gap < 0.0625
              ? "allowance"
              : !p.limits.smallBends
                ? "preference"
                : "trial";
  const exportable =
    status === "allowance" || status === "trial" || status === "preference";
  return {
    r,
    settings,
    shower,
    k,
    w,
    first,
    second,
    meet,
    start,
    A,
    B,
    cut,
    lip,
    gap,
    sideGap,
    outside,
    base,
    error,
    status,
    exportable,
    bound: plumbBound(r, source, required),
    shift,
  } as const;
}
export type Plumb = ReturnType<typeof plumb>;
export function plumbPacket(a: Plumb) {
  if (!a.exportable) throw Error("No supported inlet");
  const { q } = a.base.trial;
  return {
    scope:
      "Plumb trial only. Requires two 326 elbows, full insertion, unknown outside bay space and an open end. Check venting, assembly and actual trap body independently.",
    site: a.r,
    settings: a.settings,
    exception: !a.r.section.limits.smallBends,
    station: q.t,
    lengths: [
      a.cut,
      q.pipes.feed.length,
      q.pipes.diagonal.length,
      q.pipes.upstream.length,
      q.pipes.downstream.length,
    ],
  };
}
