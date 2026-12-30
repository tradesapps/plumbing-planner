import { fitSpace } from "./bodies";
import { Vector3 as V } from "three";
import wall from "./wall-pvc.json";
import shallow from "./bracket-pvc.json";
import { PIPE_OD } from "../data/fittings";
import { inspectBore } from "../shower/opening";
import { project, separate } from "../shower/clearance";

// #26 inches, Y up. Catalog stop offsets (not lip distances), DC-DWV
// PVC 300, 304, 401, 601 and hub depths, pp 26, 29, 37, 52 and 10.
const elbow = 2 + 5 / 16,
  sweep = 3.25,
  tee = { in: 3 + 1 / 32 - (1 + 15 / 16), out: 1 + 15 / 16, side: 2 + 3 / 16 };
const wye = { in: 5 - 7 / 8, out: 7 / 8, side: 4 + 5 / 8 },
  depth = { 1.5: 0.687, 2: 0.75, 3: 1.5 };
export type Size = keyof typeof depth;
export type Trial = "original" | "layout" | "shallow";
export const grades = [0.25, 0.375, 0.4375, 0.5] as const;
export const stations = [20, 22, 24, 26] as const;
export type Choice = {
  trial: Trial;
  grade: (typeof grades)[number];
  station: (typeof stations)[number];
};
export const initial: Choice = { trial: "original", grade: 0.375, station: 24 };
export function input(c: Choice) {
  const job = structuredClone(c.trial === "shallow" ? shallow : wall);
  if (c.trial === "layout")
    for (const h of job.site.openings)
      if (h.axis === "y") {
        h.center.x = c.station;
        h.diameterIn = 2.625;
        h.status = "proposed";
      }
  return job;
}
const vec = (p: { x: number; y: number; z: number }) => new V().copy(p);
export const at = (a: V, u: V, d: number) => a.clone().addScaledVector(u, d);
const delta = (a: V, b: V) => b.clone().sub(a);
const axes = [new V(1, 0, 0), new V(0, 1, 0), new V(0, 0, 1)];
export const names = {
  stub: "Lavatory stub",
  arm: "Fixture arm",
  vent: "Dry vent",
  wall: "Wall run",
  drop: "Floor drop",
  branch: "Drain branch",
  lead: "Main inlet",
  tail: "Main outlet",
};
export type Id = keyof typeof names;
export function segment(
  id: Id,
  size: Size,
  from: V,
  to: V,
  axis: V,
  inset: number,
  outset: number,
) {
  const a = at(from, axis, inset),
    z = at(to, axis, -outset);
  const entry = inset ? depth[size] : 0,
    exit = outset ? depth[size] : 0,
    cut = delta(a, z).dot(axis);
  const first = at(a, axis, entry),
    last = at(z, axis, -exit);
  return {
    id,
    size,
    od: PIPE_OD[size],
    axis,
    a,
    z,
    first,
    last,
    entry,
    exit,
    cut,
    gap: cut - entry - exit,
    fall: (-12 * axis.y) / Math.hypot(axis.x, axis.z),
  };
}
export type Pipe = ReturnType<typeof segment>;
export type Hold = Pick<Pipe, "id" | "a" | "z" | "size">;
export function preserve(p: Pipe): Hold {
  return { id: p.id, a: p.a.clone(), z: p.z.clone(), size: p.size };
}
export function pose(c: Choice) {
  return construct(c, input(c));
}
export type Setting = { trial: Trial; grade: number; station: number };
export function construct<C extends Setting>(
  c: C,
  job: ReturnType<typeof input>,
  midX = job.site.openings[0].center.x,
  roomSide: 1 | -1 = 1,
) {
  const A = vec(job.fixtures[0].drainOutlet),
    Vt = vec(job.ventStackTerminal),
    start = vec(job.mainDrainStart),
    end = vec(job.mainDrainTerminal.point);
  const m = delta(start, end).normalize(),
    g = c.grade / 12;
  const b = new V(1, -g, 0).normalize(),
    k = new V(-g, -1, 0).normalize();
  // Aim through the middle of the two coaxial holes taken together.
  const [deck, plate] = job.site.members;
  const D = vec(job.site.openings[0].center)
    .setX(midX)
    .setY((deck.box.min.y + plate.box.max.y) / 2);
  const T = at(A, b, delta(A, Vt).dot(b)),
    H = at(A, b, delta(A, D).dot(b));
  // k·v=0 and v·m=cos(45°). Aim towards the main from either wall.
  const x = Math.SQRT1_2 / (m.x - g * m.y);
  const v = new V(
    x,
    -g * x,
    Math.sign(start.z - D.z) * Math.sqrt(1 - x * x * (1 + g * g)),
  );
  const L = (start.z - D.z) / v.z;
  const n = new V(-m.y, m.x, 0);
  const S = at(D, k, (delta(D, start).dot(n) - L * v.dot(n)) / k.dot(n));
  const J = at(S, v, L);
  // Optional room-side rough-in detail upstream of the fixed cut end A.
  // 90° to the arm, with 1/4 in/ft fall into the wall.
  const K = at(A, b, -elbow),
    h = Math.sin(Math.atan(1 / 48));
  const r = new V(-g * h, -h, -roomSide * Math.sqrt(1 - h * h * (1 + g * g)));
  const F = at(K, r, -10);
  const parts = [
    segment("stub", 2, F, K, r, 0, elbow),
    segment("arm", 2, K, T, b, elbow, tee.in),
    segment("vent", 1.5, T, Vt, k.clone().negate(), tee.side, 0),
    segment("wall", 2, T, H, b, tee.out, elbow),
    segment("drop", 2, H, S, k, elbow, sweep),
    segment("branch", 2, S, J, v, sweep, wye.side),
    segment("lead", 3, start, J, m, 0, wye.in),
    segment("tail", 3, J, end, m, wye.out, 0),
  ];
  const pipe = Object.fromEntries(parts.map((p) => [p.id, p])) as Record<
    Id,
    Pipe
  >;
  return { job, parts, pipe, centers: { K, T, H, S, J }, choice: c };
}
export type Pose = ReturnType<typeof construct> & {
  offset?: { before: Pipe; middle: Pipe; original: V };
};
function openings({ job, pipe }: Pose) {
  return job.site.openings.map((o) => {
    const p = o.axis === "y" ? pipe.drop : pipe.lead;
    const wood = job.site.members.find((w) => w.id === o.memberId)!;
    const map = (v: typeof o.center) =>
      o.axis === "y" ? vec(v) : new V(v.y, v.x, v.z);
    const r = inspectBore(
      { ...o, center: map(o.center) },
      wood.thicknessIn,
      map(p.a),
      map(p.axis),
      p.od,
      job.site.holeClearanceIn,
    );
    const mid = map(o.center).y,
      half = wood.thicknessIn / 2;
    const reach = [p.first, p.last].map((q) => map(q).y).sort((a, b) => a - b);
    // Project a flat pipe end onto the bore axis, including its outside rim.
    const rim = (p.od / 2) * Math.sqrt(Math.max(0, 1 - map(p.axis).y ** 2));
    const span = Math.min(mid - half - reach[0], reach[1] - mid - half) - rim;
    return {
      ...r,
      bore: o,
      pierce: map(r.pierce),
      id: p.id,
      span,
      ok: r.diameterMargin >= -1e-9 && span >= 0,
    };
  });
}
function frameChecks({ job, parts }: Pose) {
  // Prove separation from unpierced members with axis-aligned support planes.
  // Crossings themselves are checked through both bore faces above.
  return parts
    .flatMap((p) =>
      job.site.members.flatMap((w) => {
        if (
          (p.id === "drop" && ["deck", "plate-bottom"].includes(w.id)) ||
          (p.id === "lead" && w.id === "joist")
        )
          return [];
        const lo = vec(w.box.min),
          hi = vec(w.box.max);
        const gap = Math.max(
          ...axes.map((u) => {
            const r = project(p, u);
            return Math.max(lo.dot(u) - r.hi, r.lo - hi.dot(u));
          }),
        );
        return [{ pipe: p.id, wood: w.id, gap }];
      }),
    )
    .sort((a, b) => a.gap - b.gap);
}
export function evaluate(c: Choice, held: Hold[] = []) {
  return assess(pose(c), held);
}
export function assess<P extends Pose>(frame: P, held: Hold[] = []) {
  const { parts, pipe, job } = frame;
  const bores = openings(frame);
  const pairs = parts
    .flatMap((p, i) => parts.slice(i + 1).map((q) => separate(p, q)))
    .sort((a, b) => a.lower - b.lower);
  const timber = frameChecks(frame);
  const profile = fitSpace(frame)[0];
  const conflicts = held.filter((h) => {
    const p = pipe[h.id];
    return (
      p.size !== h.size ||
      p.a.distanceTo(h.a) > 1e-9 ||
      p.z.distanceTo(h.z) > 1e-9
    );
  });
  const issues: string[] = [];
  if (conflicts.length) issues.push("Pinned ends would move");
  if (parts.some((p) => p.gap < 0)) issues.push("Overlapping socket faces");
  if (parts.some((p) => p.id !== "vent" && p.fall < 0.25 - 1e-9))
    issues.push("Branch below ¼″ per foot");
  if (pairs[0].lower < job.site.pipeClearanceIn)
    issues.push("Pipe spacing unresolved");
  if (timber[0].gap < 0) issues.push("Frame clearance unresolved");
  if (profile.gap < 0) issues.push("Fitting clearance unresolved");
  for (const o of bores)
    if (!o.ok)
      issues.push(
        o.bore.memberId +
          (o.span < 0
            ? " socket at opening"
            : o.radialGap < 0
              ? " interference"
              : " below reserve"),
      );
  return {
    ...frame,
    pairs,
    bores,
    timber,
    profile,
    conflicts,
    issues,
    ok: issues.length === 0,
  };
}
export type Analysis = ReturnType<typeof assess>;
export type Result = ReturnType<typeof evaluate>;
export function options(trial: Trial, held: Hold[] = []) {
  const rows = trial === "layout" ? stations : ([24] as const);
  return rows.flatMap((station) =>
    grades.map((grade) => evaluate({ trial, grade, station }, held)),
  );
}
