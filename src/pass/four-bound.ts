import {
  add,
  sub,
  div,
  mul,
  real,
  one,
  unit,
  ray,
  sqrt,
  square,
  type I,
} from "../bay/bounds";
import { streetBound } from "../triple/headroom";

const lo = (value: I) => Number(value.lo) / Number(unit),
  hi = (value: I) => Number(value.hi) / Number(unit);
const hundredths = (v: number) => div(real(v), real(100));

// The axes need only satisfy the vertical depth budget and angle cones.
// Do not constrain turn planes, rolls, overshoot, or extra straight cuts.
// Return no bound outside the unique two-direct-spigot prefix regime.
export function throughFour(depth: number, offset: number, expand = false) {
  if (!Number.isFinite(offset)) throw Error("Check wall offset");
  const heads = streetBound(46.25, depth, "table", expand);
  if (
    heads.possible.length !== 1 ||
    heads.possible[0].prefix.join("/") !== "319/326 reversed/326 reversed"
  )
    return null;
  const spare = sub(real(depth), real(heads.minimum));
  const d1 = hundredths(281),
    d2 = hundredths(219);
  const cos = ray(1).x,
    sin = ray(1).z;
  const half = real(0.5),
    r = sqrt(real(0.75)),
    g = div(one, real(48));
  // y_i is positive downwards. y2 >= sin(7.5°) and z2 <= cos(7.5°).
  // Assign *all* remaining excess to each new axis separately.
  const y2min = sub(mul(half, cos), mul(r, sin));
  const h2max = sqrt(sub(one, square(y2min)));
  const y2max = add(y2min, div(spare, d2));
  const y3max = add(g, div(spare, d2)); // all fourth inlets are >=2.19" away
  // The last intermediate axis makes at least 22.5° with the graded
  // outlet. For 90° it points back by at most g*y, also inside ±zMax.
  const zMax = mul(cos, sqrt(add(one, square(g))));
  const zMin = sub(expand ? zMax : half, mul(g, y2max));
  const x2sq = sub(sub(one, square(y2max)), square(zMax));
  const x3sq = sub(sub(one, square(y3max)), square(zMax));
  // In a four-bend path, x2*x3 must be positive. Reflect the horizontal
  // coordinate if needed, so that x2 and the final lateral leg are positive.
  const sharedSign = sub(sub(cos, mul(y2max, y3max)), mul(h2max, zMax));
  if (
    zMin.lo <= 0 ||
    y3max.hi >= y2max.lo ||
    sharedSign.lo <= 0 ||
    x2sq.lo <= 0 ||
    x3sq.lo <= 0
  )
    return null;
  // Even if x1 points the other way, z1*z2 alone then has to cover
  // the residual dot product. Bound |z1| below and hence |x1| above.
  const dot = sub(cos, mul(half, y2max));
  if (dot.lo <= 0) return null;
  const against = sqrt(sub(real(0.75), square(div(dot, h2max))));
  const firstCost = mul(d1, against);
  const three = sub(mul(d2, sqrt(x2sq)), firstCost);
  const four = sub(mul(d2, sqrt(x3sq)), firstCost);
  const excluded = Math.min(lo(three), lo(four)) > Math.abs(offset);
  return {
    excluded,
    spare: hi(spare),
    y2max: hi(y2max),
    y3max: hi(y3max),
    opposing: hi(against),
    sameSign: lo(sharedSign),
    three: lo(three),
    four: lo(four),
    next: heads.rows[1].depth,
  };
}
