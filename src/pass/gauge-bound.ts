import {
  add,
  sub,
  mul,
  div,
  square,
  one,
  sqrt,
  bound,
  real as R,
  unit,
  lower,
  type I,
} from "../bay/bounds";
import { armFrame } from "./roll-screen";
import type { Reverse } from "./reverse";
import type { Gauge } from "./gauge";
import type { Dimensions } from "./fall-budget";
const factor = (s: I) => sqrt(add(one, square(s)));
const abs = (t: I) => sqrt(square(t));
const both = (radius: bigint) => bound(-radius, radius);
const n = (x: bigint) => Number(x) / Number(unit);
export type Envelope = "pipe" | "allowance";
export type Widths = { span: [number, number]; tail: [number, number] };
export const variable: Widths = { span: [8, 10], tail: [1.5, 2] };
// Necessary sections in the two wall coordinates. For each coordinate
// the horizontal pipe half-width is r*hypot(1,slope). At the more distant
// face, center error is |mid error| + height/2 * |slope - drill slope|.
// Start with an overestimate of possible midpoints, contract only by
// necessary conditions, and keep an inconclusive result if the box survives.
export function passage(
  h: Reverse,
  q: Gauge,
  error: number,
  source: Dimensions,
  test: Envelope,
  widths?: Widths,
  passes = 12,
) {
  if (!(
    Number.isFinite(error) &&
    error >= 0 &&
    error <= 1 &&
    Number.isInteger(passes) &&
    passes >= 0 &&
    passes <= 32
  ))
    throw Error("Check error and pass limit");
  const size = widths ?? {
    span: [h.choice.span, h.choice.span],
    tail: [h.choice.tail, h.choice.tail],
  };
  function range([a, b]: [number, number]) {
    if (!(a > 0 && b >= a)) throw Error("Expected ordered cut range");
    return bound(R(a).lo, R(b).hi);
  }
  const k = armFrame(
    { ...h, settings: { ...h.settings, source } },
    range(size.span),
    range(size.tail),
  );
  const H = mul(add(R(h.settings.deck), R(h.low.bay.plate)), R(0.5));
  const radius = mul(R(q.m.diameter), R(0.5));
  const r = test === "pipe" ? R(0.95) : R(1.0125);
  const reading = both(R(error).hi);
  function coordinate(key: "x" | "z") {
    const lo = R(q.bottom[key]),
      hi = R(q.top[key]);
    const middle = add(mul(add(lo, hi), R(0.5)), reading);
    const slope = div(sub(hi, lo), mul(H, R(2)));
    const width = mul(radius, factor(slope));
    return { middle, slope, width, slack: sub(width, r).hi };
  }
  const x = coordinate("x"),
    z = coordinate("z");
  const denom = add(square(k.c), mul(k.s, k.rate));
  const trace: { x: number; z: number }[] = [];
  function result(why: "x" | "z" | "open" | "unsupported", gap = 0n) {
    return { why, short: n(gap), trace, test, size, error, source };
  }
  if (denom.lo <= 0n) return result("unsupported");
  if (x.slack < 0n) return result("x", -x.slack);
  if (z.slack < 0n) return result("z", -z.slack);
  for (let i = 0; i < passes; i++) {
    const cx = add(x.middle, both(x.slack)),
      cz = add(z.middle, both(z.slack));
    // C is a feasible pipe point on the mid-plane. T(l) is the
    // affine tap. The 90 degree branch gives w dot (C-T(l)) = 0.
    const L = div(
      sub(
        add(mul(k.wx, sub(cx, k.refX)), mul(k.wz, sub(cz, k.refZ))),
        mul(k.s, add(H, k.tap0)),
      ),
      denom,
    );
    const rise = add(H, add(k.tap0, mul(k.rate, L)));
    if (rise.lo <= 0n) return result("unsupported");
    const along = (p: I, v: I, c: I) => div(sub(c, add(p, mul(v, L))), rise);
    function tighten(a: typeof x, s: I) {
      const remaining = sub(
        sub(a.width, mul(r, factor(s))),
        mul(H, abs(sub(s, a.slope))),
      );
      return lower(a.slack, remaining.hi);
    }
    const a = tighten(x, along(k.refX, k.wx, cx)),
      b = tighten(z, along(k.refZ, k.wz, cz));
    trace.push({ x: n(a), z: n(b) });
    if (a < 0n) return result("x", -a);
    if (b < 0n) return result("z", -b);
    if (a === x.slack && b === z.slack) break;
    x.slack = a;
    z.slack = b;
  }
  return result("open");
}

export function continuous(
  h: Reverse,
  q: Gauge,
  error: number,
  source: Dimensions,
) {
  const results = ([undefined, variable] as const).flatMap((size) =>
    (["pipe", "allowance"] as const).map((test) =>
      passage(h, q, error, source, test, size),
    ),
  );
  return {
    bottom: q.bottom,
    top: q.top,
    diameter: q.m.diameter,
    error,
    source,
    results,
  };
}
