import {
  add,
  div,
  mul,
  real,
  sqrt,
  square,
  sub,
  one,
  unit,
} from "../bay/bounds";
import { PIPE_OD } from "../data/fittings";
import type { Profile, Gate } from "./profile";

export type Trial = {
  grade: number;
  uncertainty: number;
  extra: number;
  size: 1.5 | 2;
  model: "as-entered" | "regraded";
};
export const first: Trial = {
  grade: 0.25,
  uncertainty: 0,
  extra: 0,
  size: 2,
  model: "as-entered",
};
export const distance = (p: Profile, i: number) =>
  Math.abs(p.gates[i].x - p.gates[0].x);
export function derive(p: Profile, t: Trial) {
  const pivot = distance(p, p.gates.length - 1) / 2;
  const center = p.gates.reduce((sum, g) => sum + g.depth, 0) / p.gates.length;
  return p.gates.map((g, i) => ({
    ...g,
    s: distance(p, i),
    depth:
      t.model === "as-entered"
        ? g.depth
        : center + ((distance(p, i) - pivot) * t.grade) / 12,
  }));
}

// For any two required crossings, the minimum horizontal travel is the
// distance between X planes. Give the pipe its most favorable possible
// depth at BOTH stations. A deficit even then cannot be solved with turns.
// "faces" also assumes circular horizontal bores through the whole member
// and plain pipe at at least the requested grade at both wood faces.
function deficit(a: Gate, b: Gate, t: Trial, width: number, faces: boolean) {
  const g = div(real(t.grade), real(12));
  const base = sub(real(b.x), real(a.x));
  const distance = b.x < a.x ? sub(real(a.x), real(b.x)) : base;
  const projected = faces ? sqrt(add(one, square(g))) : one;
  const run = add(distance, real(faces ? width : 0));
  const required = mul(g, run);
  const bore = div(add(real(a.diameter), real(b.diameter)), real(2));
  const occupied = mul(add(real(PIPE_OD[t.size]), real(t.extra)), projected);
  const possible = add(sub(real(b.depth), real(a.depth)), sub(bore, occupied));
  // A single bore cannot take opposite errors on its two faces.
  const generous = add(possible, real(a === b ? 0 : t.uncertainty * 2));
  const shortage = sub(required, generous);
  return {
    shortfall: Number(shortage.lo) / Number(unit),
    upper: Number(shortage.hi) / Number(unit),
    required: Number(required.lo) / Number(unit),
    available: Number(generous.hi) / Number(unit),
  };
}
export function check(p: Profile, t: Trial) {
  if (
    ![t.grade, t.uncertainty, t.extra].every(Number.isFinite) ||
    t.grade <= 0 ||
    t.grade > 1 ||
    t.uncertainty < 0 ||
    t.uncertainty > 2 ||
    t.extra < 0 ||
    t.extra > 0.5 ||
    ![1.5, 2].includes(t.size)
  )
    throw Error("Invalid trial dimensions.");
  const gates = derive(p, t);
  const pairs = gates.flatMap((a, i) =>
    gates.slice(i).map((b) => ({
      start: a.index,
      end: b.index,
      center: deficit(a, b, t, p.width, false),
      faces: deficit(a, b, t, p.width, true),
    })),
  );
  const center = pairs.reduce((a, b) =>
    a.center.shortfall >= b.center.shortfall ? a : b,
  );
  const faces = pairs.reduce((a, b) =>
    a.faces.shortfall >= b.faces.shortfall ? a : b,
  );
  // Solve for the intercept of a constant-slope straight pipe. Unlike
  // independent pair tests, the same line has to pass through every gate.
  const slope = t.grade / 12;
  const span = distance(p, gates.length - 1);
  const OD = PIPE_OD[t.size],
    projected = (OD + t.extra) * Math.hypot(1, slope);
  const bands = gates.map((g) => {
    const spare = (g.diameter - projected - p.width * slope) / 2;
    const level = g.depth - g.s * slope;
    return { ...g, level, spare, lo: level - spare, hi: level + spare };
  });
  const lo = Math.max(...bands.map((b) => b.lo)),
    hi = Math.min(...bands.map((b) => b.hi));
  const origin = (lo + hi) / 2;
  const rows = bands.map((b) => {
    const depth = origin + b.s * slope,
      offset = depth - b.depth;
    const need = Math.sign(offset) * Math.max(0, Math.abs(offset) - b.spare);
    const margin = b.spare - Math.abs(offset);
    return { ...b, depthAtPipe: depth, offset, margin, need };
  });
  const individual = rows.some((r) => r.spare < 0);
  const estimate = individual ? null : Math.max(0, (lo - hi) / 2);
  const edge = Math.min(...rows.map((r) => r.margin));
  const state =
    center.center.shortfall > 0
      ? "center-blocked"
      : faces.faces.shortfall > 0
        ? "face-blocked"
        : edge > 1e-9
          ? "straight"
          : estimate !== null && estimate <= t.uncertainty && t.uncertainty > 0
            ? "uncertain"
            : "open";
  return {
    state,
    OD,
    projected,
    span,
    slope,
    origin,
    edge,
    estimate,
    rows,
    pairs,
    center,
    faces,
  };
}
export type Pass = ReturnType<typeof check>;
