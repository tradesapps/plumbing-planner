import {
  add,
  div,
  mul,
  real,
  one,
  sub,
  square,
  sqrt,
  unit,
  type I,
} from "../bay/bounds";
import { PIPE_OD } from "../data/fittings";
import { parseFeet } from "../units";
import { control, fromJob, type Gate, type Profile } from "./profile";

export type Main = {
  x: number;
  z: number;
  depth: number;
  length: number;
  sign: 1 | -1;
};
export type Receiver = {
  main: Main;
  boresZ: number;
  fixtureZ?: number;
  extent: number;
  section: Profile;
};
export type Allow = {
  centerError: number;
  mainError: number;
  shift: number;
  extra: number;
};
export const exact: Allow = {
  centerError: 0,
  mainError: 0,
  shift: 0,
  extra: 0,
};
export function demo(): Receiver {
  return {
    main: { x: 38, z: 72, depth: 5.25, length: 144, sign: 1 },
    boresZ: 30,
    fixtureZ: 30,
    extent: 144,
    section: control(),
  };
}
const inches = (v: unknown) => {
  const f = typeof v === "string" ? parseFeet(v) : null;
  if (f === null || !Number.isFinite(f))
    throw Error("A wall, opening or drain dimension is missing.");
  return f * 12;
};
export function receiverFromJob(data: unknown): Receiver {
  const section = fromJob(data);
  const { job } = data as { job: Record<string, unknown> };
  const main: Main = {
    x: section.extent.main,
    z: inches(job.drainY),
    depth: -inches(job.drainFromJoist),
    length: inches(job.drainLength),
    sign: job.drainDir === "+Y" ? 1 : -1,
  };
  const hole = (job.holes as Record<string, unknown>[]).find(
    (h) => h.member === "joist" && Number(h.which) === section.gates[0].index,
  )!;
  const boresZ = inches(hole.y),
    extent = inches(job.joistExtent);
  if (
    (job.holes as Record<string, unknown>[]).some(
      (h) =>
        h.member === "joist" &&
        section.gates.some((v) => v.index === Number(h.which)) &&
        inches(h.y) !== boresZ,
    )
  )
    throw Error("This test needs exactly aligned bore stations.");
  if (
    main.length <= 0 ||
    main.depth <= 0 ||
    !(extent > 0) ||
    boresZ <= 0 ||
    boresZ >= extent
  )
    throw Error("Check the main length, joist top datum and opening position.");
  const shower = (job.fixtures as Record<string, unknown>[]).find(
    (f) => f.kind === "shower" && f.outlet === "floor",
  );
  return {
    section,
    main,
    boresZ,
    extent,
    fixtureZ: shower?.y === undefined ? undefined : inches(shower.y),
  };
}

const asInches = (n: bigint) => Number(n) / Number(unit);
const interval = (x: I) => ({ low: asInches(x.lo), high: asInches(x.hi) });
// A successful route to any earlier point can continue on the graded
// main to its far end. Give the branch that entire length for free.
// At the gate plane a straight OD circle lies inside any oblique cut,
// so the branch center stays in a disk of radius slack. The fall cost
// d + g * horizontal distance can improve by at most slack*sqrt(1+g²).
export function toMain(
  gate: Gate,
  z: number,
  main: Main,
  grade: number,
  woodDepth: number,
  a: Allow = exact,
) {
  if (!(
    grade > 0 &&
    grade <= 1 &&
    woodDepth > 0 &&
    gate.diameter > 0 &&
    main.length > 0 &&
    [1, -1].includes(main.sign) &&
    a.centerError >= 0 &&
    a.mainError >= 0 &&
    a.extra >= 0
  ))
    throw Error("Invalid crossing assumptions.");
  const g = div(real(grade), real(12));
  const slack = div(
    sub(real(gate.diameter), add(real(PIPE_OD[2]), real(a.extra))),
    real(2),
  );
  const x = sub(real(gate.x), real(main.x));
  const end = add(real(main.z), real(main.sign * main.length));
  const span = sqrt(add(square(x), square(sub(end, real(z)))));
  const maxDepth = add(
    add(add(real(main.depth), real(a.shift)), real(a.mainError)),
    mul(g, real(main.length)),
  );
  const cost = add(sub(real(gate.depth), real(a.centerError)), mul(g, span));
  const discount = mul(slack, sqrt(add(one, square(g))));
  const difference = sub(sub(cost, discount), maxDepth);
  // Relax the underside even to the centerline touching wood.
  const under = sub(add(real(woodDepth), mul(g, sqrt(square(x)))), maxDepth);
  const blocked = slack.hi < 0n || difference.lo > 0n;
  return {
    index: gate.index,
    x: gate.x,
    slack: interval(slack),
    under: interval(under),
    hole: interval(difference),
    endDepth: interval(maxDepth),
    span: interval(span),
    blocked,
    barrier: blocked && under.lo > 0n,
  };
}
// At either end, relax the route to a point on or beyond the joist
// end, with zero starting depth. Extra room above the floor is excluded.
// End losses include no turn penalty, joist radius or upstream costs.
export function endLoss(x: number, r: Receiver, a: Allow, far: boolean) {
  const { main: m, section: p } = r;
  const g = div(real(p.grade), real(12));
  const end = add(real(m.z), real(m.sign * m.length));
  const along = far ? sub(real(r.extent), end) : end;
  const dz =
    along.hi <= 0n ? real(0) : along.lo < 0n ? { lo: 0n, hi: along.hi } : along;
  const cheapest = sqrt(add(square(sub(real(x), real(m.x))), square(dz)));
  const limit = add(
    add(add(real(m.depth), real(a.mainError)), real(a.shift)),
    mul(g, real(m.length)),
  );
  return interval(sub(mul(g, cheapest), limit));
}
export function receiver(r: Receiver, a: Allow = exact) {
  const { section: p, main } = r;
  const rows = p.gates.map((h) => ({
    ...toMain(h, r.boresZ, main, p.grade, p.joistDepth, a),
    near: endLoss(h.x, r, a, false),
    far: endLoss(h.x, r, a, true),
  }));
  return {
    rows,
    endZ: main.z + main.sign * main.length,
    endDepth: main.depth + (main.length * p.grade) / 12 + a.shift,
    sealedBothEnds: rows.filter(
      (v) => v.barrier && v.near.low > 0 && v.far.low > 0,
    ).length,
    blocked: rows.filter((row) => row.barrier).length,
  };
}
