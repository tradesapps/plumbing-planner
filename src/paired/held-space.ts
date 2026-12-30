import { assemble, branch, type Assembly, type Pin } from "./assembly";
import type { PairSite } from "./search";

// For fixed grades, every center and stop in this offset construction
// depends affinely on (delta A, delta B, cut - 2.5). Add a fourth
// variable for the minimum free space. Solve a tiny linear program by
// enumerating vertices. Only replay can accept the generated witness.
type Plane = { v: number[]; b: number };
const dot = (a: number[], b: number[]) =>
  a.reduce((s, k, i) => s + k * b[i], 0);
type Basis = { pivot: number; row: Plane }[];
function reduce(basis: Basis, plane: Plane) {
  const v = plane.v.slice();
  let b = plane.b;
  for (const { pivot, row } of basis) {
    const factor = v[pivot];
    for (let i = 0; i < 4; i++) v[i] -= row.v[i] * factor;
    b -= row.b * factor;
  }
  const pivot = v.reduce(
    (k, x, i) => (Math.abs(x) > Math.abs(v[k]) ? i : k),
    0,
  );
  const d = v[pivot];
  if (Math.abs(d) < 1e-10) return Math.abs(b) < 1e-8 ? basis : null;
  return [...basis, { pivot, row: { v: v.map((x) => x / d), b: b / d } }];
}
function optimize(locked: Plane[], limits: Plane[]) {
  let equal: Basis = [];
  for (const e of locked) {
    const next = reduce(equal, e);
    if (!next) return null;
    equal = next;
  }
  let best: number[] | null = null;
  function vertex(basis: Basis, start: number) {
    if (basis.length === 4) {
      const x = [0, 0, 0, 0];
      for (const { pivot, row } of [...basis].reverse())
        x[pivot] = row.b - dot(row.v, x);
      if (!x.every(Number.isFinite) || (best && best[3] >= x[3])) return;
      if (limits.some((q) => dot(q.v, x) > q.b + 1e-10)) return;
      if (locked.some((q) => Math.abs(dot(q.v, x) - q.b) > 1e-9)) return;
      best = x;
      return;
    }
    for (let i = start; i <= limits.length - (4 - basis.length); i++) {
      const next = reduce(basis, limits[i]);
      if (next && next !== basis) vertex(next, i + 1);
    }
  }
  vertex(equal, 0);
  return best as number[] | null;
}

export function fitHeld(
  site: PairSite,
  ga: number,
  gb: number,
  a: number,
  b: number,
  pins: Pin[],
) {
  if (pins.some((p) => p.id === "B.before" || p.id === "B.middle")) return null;
  const { A, B } = site;
  // Every sampled assembly uses A's offset branch before B's wye.
  // The probe values need not individually be feasible. They yield the
  // coefficients of the same rigid geometry used by the final replay.
  const left = (dx: number, cut: number) =>
    branch("A", { x: A.x + dx, grade: ga }, A.diameter, false, cut, A.x);
  const right = (dx: number) =>
    branch("B", { x: B.x + dx, grade: gb }, B.diameter, false, 0, B.x);
  const step = 0.125;
  const l = left(0, 2.5),
    r = right(0);
  const origin = assemble(l, r);
  const samples = [
    assemble(left(step, 2.5), r),
    assemble(l, right(step)),
    assemble(left(0, 2.5 + step), r),
  ];
  if ([origin, ...samples].some((p) => p.main.first !== "A")) return null;
  function linear(measure: (p: Assembly) => number) {
    const constant = measure(origin);
    return { constant, v: samples.map((p) => (measure(p) - constant) / step) };
  }
  const locked: Plane[] = [];
  for (const pin of pins) {
    for (const end of ["a", "z"] as const)
      for (const axis of ["x", "y", "z"] as const) {
        const { v, constant } = linear((p) => p.cuts[pin.id]![end][axis]);
        locked.push({ v: [...v, 0], b: pin[end][axis] - constant });
      }
  }
  const limits: Plane[] = [
    { v: [1, 0, 0, 1], b: a },
    { v: [-1, 0, 0, 1], b: a },
    { v: [0, 1, 0, 1], b: b },
    { v: [0, -1, 0, 1], b: b },
    { v: [0, 0, 0, -1], b: 0 },
  ];
  for (const id of ["A.before", "A.middle", "A.branch", "bridge"] as const) {
    const { v, constant } = linear((p) => p.cuts[id]!.gap);
    limits.push({ v: [...v.map((x) => -x), 1], b: constant });
  }
  const opt = optimize(locked, limits);
  if (!opt) return null;
  const [da, db, dc, slack] = opt;
  if (dc < -1 - 1e-10 || dc > 1 + 1e-10) return null;
  return {
    ga,
    gb,
    ax: A.x + da,
    bx: B.x + db,
    cut: Math.max(1.5, Math.min(3.5, 2.5 + dc)),
    slack,
  };
}
