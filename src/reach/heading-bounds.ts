import {
  leg,
  MAX_GAP,
  RAD,
  RISE,
  TRAP_FACE,
  type Pose,
  type Target,
} from "./model";

// Small outward pad for catalog-scale floating point arithmetic. This is
// a numerical enclosure, not an exact-real proof or a field tolerance.
class Range {
  constructor(
    readonly lo: number,
    readonly hi: number,
  ) {}
  static span(lo: number, hi: number) {
    const pad = 2e-12 * (1 + Math.max(Math.abs(lo), Math.abs(hi)));
    return new Range(lo - pad, hi + pad);
  }
  minus(y: Range) {
    return Range.span(this.lo - y.hi, this.hi - y.lo);
  }
  times(y: Range) {
    const ends = [
      this.lo * y.lo,
      this.lo * y.hi,
      this.hi * y.lo,
      this.hi * y.hi,
    ];
    return Range.span(Math.min(...ends), Math.max(...ends));
  }
  overPositive(y: Range) {
    return this.times(Range.span(1 / y.hi, 1 / y.lo));
  }
  abs() {
    return new Range(
      this.lo * this.hi <= 0
        ? 0
        : Math.min(Math.abs(this.lo), Math.abs(this.hi)),
      Math.max(Math.abs(this.lo), Math.abs(this.hi)),
    );
  }
}
const exact = (x: number) => new Range(x, x);
export type Arc = { angle: Pose["angle"]; lo: number; hi: number };
export type Coverage = "outside" | "interior" | "open";
export function boundHeading(target: Target, { angle, lo, hi }: Arc): Coverage {
  const mid = ((lo + hi) * RAD) / 2,
    r = ((hi - lo) * RAD) / 2;
  const x = Math.cos(mid),
    y = Math.sin(mid);
  // Enclose a cos(yaw) + b sin(yaw) using its slope at the center
  // and a bound on its second derivative over the whole arc.
  const wave = (a: number, b: number) => {
    const center = a * x + b * y;
    const spread = Math.abs(b * x - a * y) * r + (Math.hypot(a, b) * r * r) / 2;
    return Range.span(center - spread, center + spread);
  };
  const u = target.axis.clone().normalize(),
    p = target.point.clone();
  p.z -= RISE;
  if (![...p, ...u].every(Number.isFinite) || u.lengthSq() < 0.99)
    return "open";
  const d = wave(u.x, u.y),
    limit = Math.cos(2 * angle * RAD);
  if (d.hi < limit - 1e-10) return "outside";
  const normal = u.clone().cross(p);
  const transverse = wave(normal.x, normal.y).abs();
  // Only a coplanar solution can turn from horizontal to exactly vertical.
  if (u.x === 0 && u.y === 0 && angle === 45 && transverse.lo > 1e-7)
    return "outside";
  if (d.lo <= limit + 1e-10 || d.hi >= 1 - 1e-9) return "open";
  const denominator = exact(1)
    .minus(d)
    .times(d.minus(exact(limit)));
  if (denominator.lo <= 0) return "open";
  // D = |P · (i × u)| / sqrt((1-d)(d-cos(2a))). Estimate the
  // two outer runs in the i,u basis before subtracting the hub legs.
  const distance = transverse.overPositive(
    Range.span(Math.sqrt(denominator.lo), Math.sqrt(denominator.hi)),
  );
  const h = p.dot(u);
  const incoming = wave(p.x - h * u.x, p.y - h * u.y).overPositive(
    exact(1).minus(d.times(d)),
  );
  const outgoing = exact(h).minus(d.times(incoming));
  const f = leg(angle);
  const common = distance
    .times(exact(Math.cos(angle * RAD)))
    .overPositive(Range.span(1 + d.lo, 1 + d.hi));
  const exposures: [Range, number, number][] = [
    [incoming.minus(exact(TRAP_FACE + f)).minus(common), 0.25, 36],
    [distance.minus(exact(2 * f)), 0, MAX_GAP],
    [outgoing.minus(exact(f)).minus(common), 0.25, 36],
  ];
  const slack = 1e-7;
  if (
    exposures.some(([v, min, max]) => v.hi < min - slack || v.lo > max + slack)
  )
    return "outside";
  if (
    exposures.every(
      ([v, min, max]) => v.lo >= min + slack && v.hi <= max - slack,
    )
  )
    return "interior";
  return "open";
}
