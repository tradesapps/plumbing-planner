import {
  add,
  sub,
  div,
  mul,
  sqrt,
  square,
  real as R,
  one,
  bound,
  unit,
  type I,
} from "../bay/bounds";
import { pinFor } from "./wye-pin";
import type { BranchStudy } from "./fixed-b";

// A necessary passage at the fixed 323. Only for a straight through
// the last stud and trial parts containing a swept 0.95 inch radius.
// The first new corner carries a trial ball (default radius 1.25). A cap can enter the hole.
// This check does not presume how many more bends follow that corner.
export function tailBlock(
  s: BranchStudy,
  rotated: boolean,
  limit = 2048,
  radius = 1.25,
  allGrades = false,
) {
  if (!Number.isSafeInteger(limit) || limit < 0) throw Error("Check work cap");
  if (!(radius > 1.0625 && radius <= 1.25)) throw Error("Check corner ball");
  const r = s.at(0, true, rotated ? 0.257 : 0.25);
  const { axis, stop } = pinFor(r);
  const corner = stop.clone().addScaledVector(axis, -1.88);
  const tube = r.over.pipes[2];
  const last = r.t.q.row.posts[2].p;
  const pad = R(1e-10);
  const p = (x: number) => add(R(x), bound(-pad.hi, pad.hi));
  const X = p(corner.x),
    Y = p(corner.y),
    Z = p(corner.z);
  const x = p(tube.a.x),
    z = p(tube.a.z),
    bottom = p(tube.a.y),
    top = p(tube.b.y);
  const px = p(axis.x),
    pz = p(axis.z);
  if (
    last.x !== 27.25 ||
    !tube.a.clone().setY(tube.b.y).equals(tube.b) ||
    !(corner.x > 30)
  )
    throw Error("Only for this terminal");
  const inside = (y: I) => y.lo > bottom.hi && y.hi < top.lo;
  const prior = R(24.6);
  // Even if a spherical cap enters the bore, its section on the
  // stud face cannot exceed the bore radius. Ignore decentering here,
  // which deliberately allows extra room to turn.
  const reach = sub(R(26.5), sqrt(sub(square(R(radius)), square(R(1.0625)))));
  const center = bound(prior.lo, reach.hi);
  function test(grade: I, sign: number) {
    const sine = div(grade, sqrt(add(R(144), square(grade))));
    const t = mul(R(sign), sqrt(div(mul(R(2), sine), sub(one, sine))));
    const dx = sub(px, mul(t, pz)),
      dz = add(pz, mul(t, px));
    if (dx.lo <= 0n) return null;
    const k = div(dz, dx),
      scale = add(one, square(k));
    const rise = mul(div(grade, R(12)), sqrt(scale));
    const depth = (at: I) => add(Z, mul(sub(at, X), k));
    const height = (at: I) => add(Y, mul(sub(at, X), rise));
    const bore = sub(depth(R(last.x)), p(last.z));
    if (square(bore).lo > square(R(0.1125)).hi) return "hole";
    // A straight entering the hole ends before X=25.842.
    // If it extends to X=24.6 it includes the perpendicular foot.
    // Otherwise test ONLY the corner ball against the vertical B.
    const gap = sub(depth(x), z);
    const foot = sub(x, div(mul(k, gap), scale));
    const straight =
      foot.lo > prior.hi &&
      foot.hi < R(26.5).lo &&
      inside(height(foot)) &&
      square(gap).hi < mul(square(R(2.1375)), scale).lo;
    const body =
      inside(height(center)) &&
      add(square(sub(center, x)), square(sub(depth(center), z))).hi <
        square(add(R(radius), R(1.1875))).lo;
    return body && straight ? "both" : null;
  }
  // Each bore face confines the center to a 0.1125 radius disk.
  // Rise over 1.5 of horizontal run is at most 0.225.
  const maximum = allGrades ? div(mul(R(12), R(0.225)), R(1.5)) : R(0.26);
  const queue = [-1, 1].map((sign) => ({
    sign,
    g: bound(R(0.25).lo, maximum.hi),
  }));
  let open = 0,
    hole = 0,
    both = 0,
    checked = 0;
  while (queue.length && checked < limit) {
    const { g, sign } = queue.shift()!;
    checked++;
    const closure = test(g, sign);
    if (closure === "hole") hole++;
    else if (closure === "both") both++;
    else if (g.hi - g.lo <= unit / 1000000n) open++;
    else {
      const m = (g.lo + g.hi) / 2n;
      queue.push({ sign, g: bound(g.lo, m) }, { sign, g: bound(m, g.hi) });
    }
  }
  open += queue.length;
  return {
    status: open ? "unfinished" : "excluded",
    checked,
    hole,
    both,
    open,
    maxGrade: Number(maximum.hi) / Number(unit),
    maxX: Number(reach.hi) / Number(unit),
    corner,
    last,
    tube,
    axis,
  };
}

// One placement for the plan view. Separate from the interval test.
// Check at the bend's own elevation along B's finite vertical piece.
export function tailExample(
  t: ReturnType<typeof tailBlock>,
  pitch: number,
  x: number,
) {
  if (!(pitch >= 0.25 && pitch <= 0.26 && x >= 24.6 && x <= t.maxX))
    throw Error("Outside last-turn view");
  const theta =
    Math.atan2(t.axis.z, t.axis.x) +
    Math.acos(
      (1 - Math.sin(Math.atan(pitch / 12))) * Math.hypot(1, pitch / 12),
    );
  const k = Math.tan(theta);
  const at = (u: number) => t.corner.z + (u - t.corner.x) * k;
  const y = t.corner.y + ((x - t.corner.x) * pitch) / 12 / Math.cos(theta);
  const z = at(x),
    b = t.tube.a;
  if (!(b.y < y && y < t.tube.b.y)) throw Error("Outside upright");
  const wall = Math.max(0, x + 1.25 - 26.5);
  return {
    x,
    z,
    y,
    k,
    wall,
    at,
    gap: Math.hypot(x - b.x, z - b.z) - 2.4375,
    straight: (at(b.x) - b.z) * Math.cos(theta) - 2.1375,
  };
}
