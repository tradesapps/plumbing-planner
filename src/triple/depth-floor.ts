import { add, div, mul, real, sqrt, sub, unit } from "../bay/bounds";
import { type Scheme, type Bend } from "./mixed";

// Charge 1/48 of forward progress on the whole route. Every straight
// contributes a nonnegative excess drop. On each of the first two legs
// its maximum tilt away from plumb is at most the sum of bends so far.
const one = real(1),
  two = real(2),
  minGrade = div(one, real(48));
const sincos = (a: Bend) => {
  const root = div(sqrt(two), two);
  if (a === 60) return { s: sqrt(real(0.75)), c: real(0.5) };
  if (a === 45) return { s: root, c: root };
  return {
    s: sqrt(div(sub(one, root), two)),
    c: sqrt(div(add(one, root), two)),
  };
};
const choices: Bend[] = [60, 45, 22.5];
function setback(a: Bend) {
  return a === 60
    ? div(real(131), real(100))
    : a === 45
      ? real(1.5)
      : div(real(69), real(100));
}
export function depthFloor(s: Scheme, gap: number) {
  if (
    s.source !== "family" ||
    !(gap >= 0 && gap <= 2) ||
    s.end.grade < 0.25 ||
    s.end.z <= 0
  )
    throw Error("Use a forward Revit challenge at or above minimum grade");
  const spacing = (a: Bend, b: Bend) =>
    add(add(setback(a), setback(b)), real(1.5 + gap));
  const rows = choices.flatMap((a) =>
    choices.map((b) => {
      const A = sincos(a),
        B = sincos(b);
      const first = sub(A.c, mul(minGrade, A.s));
      const c = sub(mul(A.c, B.c), mul(A.s, B.s)),
        sn = add(mul(A.s, B.c), mul(A.c, B.s));
      const second = a + b >= 90 ? real(0) : sub(c, mul(minGrade, sn));
      // A two-elbow route cannot reach the outgoing slope if its
      // maximum deflection is smaller than the required angle.
      const canEnd =
        a + b >= 90 ||
        c.lo <=
          div(
            real(s.end.grade),
            sqrt(add(real(144), mul(real(s.end.grade), real(s.end.grade)))),
          ).hi;
      const firstCenter = add(real(1.5), setback(a));
      const minimum = add(
        add(firstCenter, mul(minGrade, real(s.end.z))),
        add(
          mul(first, spacing(a, b)),
          canEnd ? real(0) : mul(second, spacing(b, 22.5)),
        ),
      );
      return {
        a,
        b,
        minimum: Number(minimum.lo) / Number(unit),
        short: Number(add(minimum, real(s.end.y)).lo) / Number(unit),
      };
    }),
  );
  const least = rows.reduce((best, v) => (v.short < best.short ? v : best));
  // Zero or one fitting cannot reach a terminal inclined >60° from down.
  return { rows, least, excluded: least.short > 0 && s.end.grade <= 1 };
}

// For a minimum-grade outlet, account for the vector sum of the first
// two mandatory lengths before charging the rest of the horizontal run.
// The 3D length of that sum is fixed by the included turn. More drop can
// only decrease its horizontal reach. Extra lengths cost at least 1/48.
export function lateralFloor(s: Scheme, gap: number) {
  if (s.end.grade !== 0.25) throw Error("Use the minimum-grade outlet");
  const base = depthFloor(s, gap);
  const h = div(one, sqrt(add(one, mul(real(48), real(48)))));
  const w = mul(real(48), h);
  const dx = sub(real(s.end.x), real(s.x)),
    z = real(s.end.z);
  const span = sqrt(add(mul(dx, dx), mul(z, z)));
  const spacing = (a: Bend, b: Bend) =>
    add(add(setback(a), setback(b)), add(real(1.5), real(gap)));
  const rows = base.rows.map(({ a, b, short }) => {
    const d = spacing(a, b),
      e = spacing(b, 22.5);
    const A = sincos(a),
      B = sincos(b);
    const initial = add(real(s.end.y), add(real(1.5), setback(a)));
    const down = add(mul(A.c, d), mul(h, e));
    const squared = add(
      add(mul(d, d), mul(e, e)),
      mul(two, mul(B.c, mul(d, e))),
    );
    const reach = sqrt(sub(squared, mul(down, down)));
    const diff = add(initial, add(down, mul(minGrade, sub(span, reach))));
    const longer = Math.max(short, Number(diff.lo) / Number(unit));

    // With just two bends, the first ray's forward component follows
    // from its dot product against the known outlet. X fixes its length.
    const uz = div(sub(B.c, mul(A.c, h)), w);
    const lateral = sub(mul(A.s, A.s), mul(uz, uz));
    let pairClosed = short > 0 || lateral.hi < 0n;
    if (!pairClosed && lateral.lo > 0n) {
      const dist = div(sqrt(mul(dx, dx)), sqrt(lateral));
      const left = sub(z, mul(uz, dist));
      const deficit = add(initial, add(mul(dist, A.c), mul(left, minGrade)));
      pairClosed = dist.hi < d.lo || left.hi < 0n || deficit.lo > 0n;
    }
    return { a, b, pairClosed, longer };
  });
  const least = Math.min(...rows.map((r) => r.longer));
  return {
    rows,
    least,
    excluded: least > 0 && rows.every((r) => r.pairClosed),
  };
}
