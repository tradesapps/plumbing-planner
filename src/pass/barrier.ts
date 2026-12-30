import {
  add,
  sub,
  mul,
  div,
  real as R,
  square,
  sqrt,
  one,
  two,
  unit,
  bound,
  lower,
  type I,
} from "../bay/bounds";
import { siteSeed } from "./section";
import { port } from "./tandem";
// Geometry anchored at the last joist end. Compare accumulated fall per
// inch of plan travel. This supports reversals and arbitrary headings.
const branch = siteSeed().base.t.trial.h;
const r = branch.r;
const g = div(one, R(48)),
  c = div(one, sqrt(add(one, square(g))));
const offset = (depth: I, z: I) => sub(depth, mul(g, z));
const low = (x: I) => Number(x.lo) / Number(unit);
const high = (x: I) => Number(x.hi) / Number(unit);
const startZ = R(r.extent);
const actual = offset(R(-branch.far.y), R(branch.far.z));
const inner = offset(R(-port.y), R(port.z));
const downstream = offset(R(r.main.depth), R(r.main.z));
const dx = sub(R(r.main.x), R(branch.far.x));
const sep = mul(R(8), c);
export function barrier(station: number, shallower = 0, keepOut = 1) {
  if (!(
    station >= 90 &&
    station <= 141.5 &&
    Math.abs(shallower) <= 2 &&
    keepOut > 0 &&
    keepOut <= 4
  ))
    throw Error("Outside barrier trial");
  const a = sub(actual, R(shallower));
  const end = add(R(r.main.z), R(station));
  const span = sub(sub(end, sep), startZ);
  const head = sub(downstream, a);
  const width = sub(
    downstream,
    bound(lower(a.lo, inner.lo), lower(a.hi, inner.hi)),
  );
  const travel = add(span, div(head, g));
  // Latest possible upstream station. Any earlier target can be
  // extended along the main axis to this station, preserving grade.
  const remaining = sub(square(travel), square(dx));
  const direct = sub(sqrt(add(square(dx), square(span))), travel);
  const maxZ = sqrt(
    bound(
      remaining.lo < 0n ? 0n : remaining.lo,
      remaining.hi < 0n ? 0n : remaining.hi,
    ),
  );
  const extra = div(sub(maxZ, span), two);
  const near = sub(sub(startZ, extra), R(port.z));
  const far = sub(sep, extra);
  const cross = sub(R(keepOut), width);
  const last = sub(R(10.38), div(sub(R(r.main.length), R(station)), c));
  const before =
    direct.lo > 0n
      ? "grade"
      : near.lo > 0n && far.lo > 0n && cross.lo > 0n
        ? "barrier"
        : "open";
  const after = last.lo > 0n ? "spacing" : "open";
  return {
    station,
    shallower,
    keepOut,
    before,
    after,
    closed: before !== "open" && after !== "open",
    bounds: {
      head: high(head),
      zOnly: high(div(head, mul(two, g))),
      extra: high(extra),
      depthSpread: high(width),
      near: low(near),
      far: low(far),
      separation: low(cross),
      shortage: low(last),
      direct: low(direct),
    },
    anchor: {
      x: branch.far.x,
      z: r.extent,
      depth: high(add(a, mul(startZ, g))),
      b: port,
      join: high(end),
      xMain: r.main.x,
      latest: high(sub(end, sep)),
    },
  };
}

// Keep the uncertainty in the remaining length correlated when read
// directly. A common change of station origin cancels in a difference.
export function surveyBarrier(
  station: number,
  lift: number,
  stationError: number,
  endError: number,
  directTail: boolean,
  mainOccupied: boolean,
) {
  if (!(
    station >= 90 &&
    station <= 141 &&
    lift >= 0 &&
    lift <= 1 &&
    stationError >= 0 &&
    stationError <= 0.5 &&
    endError >= 0 &&
    endError <= 0.5
  ))
    throw Error("Check reading limits");
  const tail = sub(R(r.main.length), R(station));
  const error = add(R(endError), R(directTail ? 0 : stationError));
  const least = sub(tail, error),
    most = add(tail, error);
  // Extend the barrier only if even the shortest branch retains its
  // outlet and socket, to the measured main end. Main remains graded.
  if (least.lo < mul(R(2.38), c).hi) throw Error("Unsupported end");
  const q = barrier(high(add(R(station), R(stationError))), lift);
  const forward = mainOccupied ? least : R(0);
  const margin = add(R(q.bounds.far), forward);
  const earlier =
    q.before === "grade"
      ? "grade"
      : q.bounds.near > 0 && q.bounds.separation > 0 && margin.lo > 0n
        ? "barrier"
        : "open";
  const shortage = sub(R(10.38), div(most, c));
  const later = shortage.lo > 0n ? "spacing" : "open";
  return {
    station,
    lift,
    stationError,
    endError,
    directTail,
    mainOccupied,
    tailMin: low(least),
    tailMax: high(most),
    gap: low(shortage),
    far: low(margin),
    extra: q.bounds.extra,
    earlier,
    later,
    closed: earlier !== "open" && later !== "open",
  };
}
