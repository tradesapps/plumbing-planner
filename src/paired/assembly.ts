import { offsetPose, connectorCuts } from "./offset";
import { fittingCheck } from "./clear";
import { Vector3 as V } from "three";
import {
  grades,
  stations,
  construct,
  assess,
  type Pose,
  type Pipe,
  type Id,
} from "../wall/model";
import { bodies, support } from "../wall/bodies";
import { separate, project } from "../shower/clearance";
import { jobFor, existing } from "../study/site";
import { replay } from "../study/replay";

export type Side = "A" | "B";
export type Placement = { x: number; grade: number };
export const mount = { A: { shift: 0, wallZ: 14 }, B: { shift: 6, wallZ: 46 } };
export const layouts = {
  fixed: { label: "Fixed openings", a: [24], b: [30], bDiameter: 2.625 },
  keepA: {
    label: "Keep A • place B",
    a: [24],
    b: [26, 28, 30, 32],
    bDiameter: 2.625,
  },
  flexible: {
    label: "New openings",
    a: stations,
    b: [26, 28, 30, 32],
    bDiameter: 2.625,
  },
  reserve: { label: "Tight B openings", a: stations, b: [30], bDiameter: 2.5 },
};
export type Layout = keyof typeof layouts;
export const sides: Side[] = ["A", "B"];
export const branchIds = [
  "stub",
  "arm",
  "vent",
  "wall",
  "drop",
  "branch",
] as const;
export type BranchId = (typeof branchIds)[number];
export type ExtraId = `${Side}.before` | `${Side}.middle`;
export type TubeId = DirectId | ExtraId;
export type DirectId = `${Side}.${BranchId}` | "inlet" | "bridge" | "outlet";
export type Pin = { id: TubeId; size: number; a: V; z: V };
const directions = [
  new V(1, 0, 0),
  new V(0, 1, 0),
  new V(0, 0, 1),
  new V(48, -1, 0).normalize(),
];
const regular = (p: Pipe) => p.id !== "lead" && p.id !== "tail";

function framing(side: Side) {
  const { shift, wallZ } = mount[side];
  const job = jobFor(existing);
  const studs = job.site.members.slice(1, 4);
  for (const w of studs) {
    for (const p of [w.box.min, w.box.max]) {
      p.x += shift;
      p.z += wallZ - 14;
    }
  }
  return studs;
}
export function branch(
  side: Side,
  placement: Placement,
  diameter = 2.625,
  proposed = false,
  cut = 0,
  boreX = placement.x,
) {
  const { x, grade } = placement;
  const terminal = mount[side];
  if (
    !terminal ||
    !Number.isFinite(grade) ||
    grade < 0.25 ||
    grade > 0.5 ||
    boreX < 20 + terminal.shift ||
    boreX > 26 + terminal.shift ||
    !Number.isFinite(boreX) ||
    Math.round(boreX * 1e6) / 1e6 !== boreX ||
    Math.abs(x - boreX) > 0.25 ||
    !Number.isFinite(x)
  )
    throw Error("Outside branch range");
  // Both rough-ins share world coordinates. Only the terminal and its
  // wall move. The joist and the graded main are not translated.
  const site = { ...existing, center: boreX, diameter };
  const job = jobFor({
    ...site,
    center: Math.round((boreX - terminal.shift) * 1e6) / 1e6,
  });
  job.site.members.splice(1, 3, ...framing(side));
  for (const w of framing(side === "A" ? "B" : "A"))
    job.site.members.push({ ...w, id: "opposite-" + w.id });
  for (const p of [
    job.fixtures[0].drainOutlet,
    job.ventStackTerminal,
    job.site.fixtureOutletPoints.lav,
  ]) {
    p.x += terminal.shift;
    p.z = terminal.wallZ;
  }
  for (const o of job.site.openings.slice(0, 2)) {
    o.center.x = boreX;
    o.center.z = terminal.wallZ;
    if (proposed) o.status = "proposed";
  }
  const pose = construct(
    { trial: "layout", station: x, grade },
    job,
    x,
    side === "A" ? -1 : 1,
  );

  const model = assess<Pose>(cut === 0 ? pose : offsetPose(pose, cut));
  const hardware = fittingCheck(model);
  if (hardware.gap < 0) {
    model.issues.push("Fitting spacing unresolved");
    model.ok = false;
  }
  const independent = replay(site, model.pipe, [], terminal, model.offset);
  const ok = model.ok && independent.ok;
  const reserve =
    !ok &&
    independent.errors.join() === "allowance" &&
    model.issues.every((m) => m.endsWith("below reserve"));
  const tubes = model.parts.filter(regular);
  const items = [
    ...tubes,
    ...bodies(model).filter(
      (b) => b.type !== "cylinder" || b.finish !== "seam",
    ),
  ];
  const ranges = items.map((item) =>
    directions.map((n) =>
      "od" in item
        ? project(item, n)
        : { lo: -support(item, n.clone().negate()), hi: support(item, n) },
    ),
  );
  return {
    side,
    placement,
    site,
    model,
    independent,
    hardware,
    ok,
    reserve,
    tubes,
    ranges,
  };
}
export type Branch = ReturnType<typeof branch>;

// All actual cuts in world coordinates. Use the two outside segments
// and just one two-ended connector. Never render a negative connector.
export function common(a: Branch, b: Branch) {
  const [first, last] =
    a.model.centers.J.x <= b.model.centers.J.x ? [a, b] : [b, a];
  const inlet = first.model.pipe.lead,
    outlet = last.model.pipe.tail;
  const begin = first.model.pipe.tail,
    end = last.model.pipe.lead;
  const separation = last.model.centers.J.clone()
    .sub(first.model.centers.J)
    .dot(inlet.axis);
  const cut = end.z.clone().sub(begin.a).dot(inlet.axis);
  const gap = cut - begin.entry - end.exit;
  const bridge: Pipe = {
    ...begin,
    z: end.z,
    exit: end.exit,
    last: end.last,
    cut,
    gap,
  };
  return {
    first: first.side,
    last: last.side,
    inlet,
    bridge,
    outlet,
    separation,
    gap,
  };
}
function crossChecks(a: Branch, b: Branch) {
  let space = Infinity,
    profile = Infinity;
  for (const p of a.tubes)
    for (const q of b.tubes) space = Math.min(space, separate(p, q).lower);
  for (const p of a.ranges)
    for (const q of b.ranges) {
      let gap = -Infinity;
      for (let i = 0; i < p.length; i++)
        gap = Math.max(gap, p[i].lo - q[i].hi, q[i].lo - p[i].hi);
      profile = Math.min(profile, gap);
    }
  return { space, profile };
}
export function assemble(a: Branch, b: Branch, allowTwoOffsets = false) {
  if (a.side !== "A" || b.side !== "B")
    throw Error("Expected one branch on each wall");
  const main = common(a, b);
  const cross = main.gap >= 0 ? crossChecks(a, b) : null;
  const cuts = {} as Record<DirectId, Pipe> & Partial<Record<ExtraId, Pipe>>;
  for (const side of [a, b])
    for (const id of branchIds)
      cuts[`${side.side}.${id}`] = side.model.pipe[id];
  if (a.model.offset && b.model.offset && !allowTwoOffsets)
    throw Error("Only one pair of elbows supported");
  for (const { side, model } of [a, b])
    if (model.offset) {
      cuts[`${side}.before`] = model.offset.before;
      cuts[`${side}.middle`] = model.offset.middle;
    }
  cuts.inlet = main.inlet;
  cuts.bridge = main.bridge;
  cuts.outlet = main.outlet;
  const status =
    a.tubes.some((q) => q.gap < 0) || b.tubes.some((q) => q.gap < 0)
      ? ("branch" as const)
      : a.hardware.gap < 0 || b.hardware.gap < 0
        ? ("unresolved" as const)
        : (!a.ok && !a.reserve) || (!b.ok && !b.reserve)
          ? ("branch" as const)
          : main.gap < 0
            ? ("overlap" as const)
            : !cross || cross.space < 0.25 || cross.profile < 0
              ? ("unresolved" as const)
              : a.reserve || b.reserve
                ? ("reserve" as const)
                : ("fit" as const);
  return { A: a, B: b, main, cross, cuts, status };
}
export type Assembly = ReturnType<typeof assemble>;
export function pin(r: Assembly, id: TubeId): Pin {
  const p = r.cuts[id];
  if (!p || r.status !== "fit") throw Error("Pin a verified cut");
  return { id, size: p.size, a: p.a.clone(), z: p.z.clone() };
}
export function holds(r: Assembly, pins: Pin[]) {
  return pins.every((q) => {
    const p = r.cuts[q.id];
    return (
      !!p &&
      p.size === q.size &&
      p.a.distanceTo(q.a) < 1e-9 &&
      p.z.distanceTo(q.z) < 1e-9
    );
  });
}
export function choices(site: Layout, cut = 0) {
  if (cut !== 0 && (site !== "fixed" || !connectorCuts.some((c) => c === cut)))
    throw Error("Select the original openings and a listed connector.");
  const x = layouts[site];
  const A = x.a.flatMap((station) =>
    grades.map((grade) =>
      branch("A", { x: station, grade }, 2.625, x.a.length > 1, cut),
    ),
  );
  const B = x.b.flatMap((station) =>
    grades.map((grade) =>
      branch("B", { x: station, grade }, x.bDiameter, x.b.length > 1),
    ),
  );
  return { A, B, rows: A.flatMap((a) => B.map((b) => assemble(a, b))) };
}
export function survivors(rows: Assembly[], pins: Pin[]) {
  return rows
    .filter((r) => holds(r, pins))
    .sort((a, b) => {
      const rank = { fit: 0, reserve: 1, overlap: 2, unresolved: 3, branch: 4 };
      return rank[a.status] - rank[b.status] || b.main.gap - a.main.gap;
    });
}
export function localId(id: Id): id is BranchId {
  return id !== "lead" && id !== "tail";
}
