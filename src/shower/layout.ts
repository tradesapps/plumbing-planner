import { Vector3 as V } from "three";
import { elbowStop, type StackHold } from "./offset";
import { clearances } from "./clearance";
import original from "./floor-abs.json";
import { PIPE_OD } from "../data/fittings";
import { DEPTH, RISE, TRAP_FACE, RAD } from "../reach/model";
import { inspectBore, type Bore } from "./opening";

// Lane 3 world inches, Y up. The POSE functions in Reach use Z up.
// Never pass Lane 3 vectors to pose functions without transforming them.
const point = (v: { x: number; y: number; z: number }) => new V(v.x, v.y, v.z);
export const site = () => structuredClone(original);
export type Job = ReturnType<typeof site>;
export const minGrade = 1 / 48;
// Charlotte DC-DWV ABS, pp 10, 37, 52, 57. Each distance stops at
// the shoulder. Add socket depth along the port's outward normal.
const tee = { A: 2 + 3 / 16, B: 3, C: 1 + 15 / 16 };
const wye = { A: 5, B: 13 / 16, C: 4 + 21 / 32 };
export const depth = { 1.5: 0.687, 2: DEPTH, 3: 1.5 };
export type Size = keyof typeof depth;
export const extraVent = ["lower", "link", "upper", "stack"] as const;
export type PipeId =
  | (typeof extraVent)[number]
  | "drop"
  | "arm"
  | "branch"
  | "vent"
  | "before"
  | "after";
const at = (p: V, u: V, d: number) => p.clone().addScaledVector(u, d);
const delta = (a: V, b: V) => b.clone().sub(a);
export type Family = "plumb" | "square";
export type Settings = {
  family: Family;
  grade: number;
  reverse: boolean;
  plumbDrop?: boolean;
  held?: StackHold;
};
export const defaults: Settings = {
  family: "plumb",
  grade: 0.25,
  reverse: false,
};

export function solveFrame(job: Job, options: Settings) {
  const { family, grade } = options;
  if (!Number.isFinite(grade) || grade < 0 || grade > 1)
    throw Error("Use 0 to 1 inch of fall per foot.");
  const shower = point(job.fixtures[0].drainOutlet),
    stack = point(job.ventStackTerminal);
  const start = point(job.mainDrainStart),
    end = point(job.mainDrainTerminal.point);
  const m = delta(start, end).normalize();
  if (m.x <= 0 || m.z !== 0)
    throw Error("This family requires a main directed along +X in plan.");
  const tilt = Math.atan(grade / 12),
    cos = Math.cos(tilt),
    sin = Math.sin(tilt);
  // Plumb mode connects the centers of both holes in plan. Square mode
  // fixes the true 3D wye angle and derives the bearing from b dot m.
  const h = delta(shower, stack).setY(0).normalize();
  if (family === "square") {
    const x = (Math.SQRT1_2 + sin * m.y) / (cos * m.x);
    if (Math.abs(x) >= 1) throw Error("No forward bearing in this family.");
    h.set(x, 0, Math.sqrt(1 - x * x));
  }
  if (h.z <= 0) throw Error("The vent must lie toward the main.");
  const b = h.clone().multiplyScalar(cos).setY(-sin);
  const join = at(
    start,
    m,
    (shower.x + ((start.z - shower.z) * h.x) / h.z - start.x) / m.x,
  );
  const down = new V(0, -1, 0);
  const k =
    family === "square" ? h.clone().multiplyScalar(-sin).setY(-cos) : down;
  const length =
    family === "square"
      ? delta(shower, join).dot(b)
      : (join.z - shower.z) / b.z;
  const trap = at(join, b, -length);
  const run =
    family === "square" ? delta(stack, join).dot(b) : (join.z - stack.z) / b.z;
  const tap = at(join, b, -run);
  const q = delta(tap, stack).normalize();
  const inlet = at(trap, k, RISE);
  return {
    shower,
    stack,
    start,
    end,
    m,
    join,
    b,
    trap,
    k,
    tap,
    q,
    inlet,
    bends: [] as V[],
  };
}
export type Frame = ReturnType<typeof solveFrame>;

function segment(
  id: PipeId,
  size: Size,
  from: V,
  to: V,
  axis: V,
  up: number,
  down: number,
) {
  const a = at(from, axis, up),
    z = at(to, axis, -down);
  const cut = delta(a, z).dot(axis);
  const entry = up > 0 ? depth[size] : 0,
    exit = down > 0 ? depth[size] : 0;
  const first = at(a, axis, entry),
    last = at(z, axis, -exit);
  return {
    id,
    size,
    od: PIPE_OD[size],
    axis,
    from,
    to,
    a,
    z,
    cut,
    first,
    last,
    entry,
    exit,
    gap: cut - entry - exit,
  };
}
export function cutList(f: Frame, reverse: boolean) {
  const { shower, stack, start, end, m, join, b, trap, k, tap, q, inlet } = f;
  const bends = f.bends;
  const upstream = reverse ? tee.C : tee.B - tee.C;
  return [
    segment("drop", 2, shower, inlet, k, 0, 0),
    segment("arm", 2, trap, tap, b, TRAP_FACE - DEPTH, upstream),
    segment("branch", 2, tap, join, b, tee.B - upstream, wye.C),
    segment(
      "vent",
      1.5,
      tap,
      bends[0] ?? stack,
      q,
      tee.A,
      bends.length ? elbowStop : 0,
    ),
    segment("before", 3, start, join, m, 0, wye.A - wye.B),
    segment("after", 3, join, end, m, wye.B, 0),
    ...bends.map((start, i) => {
      const end = bends[i + 1] ?? stack;
      return segment(
        extraVent[i],
        1.5,
        start,
        end,
        delta(start, end).normalize(),
        elbowStop,
        bends[i + 1] ? elbowStop : 0,
      );
    }),
  ].map((p) =>
    p.id === "drop"
      ? {
          ...p,
          z: at(inlet, k, DEPTH),
          last: inlet,
          cut: p.cut + DEPTH,
          exit: DEPTH,
        }
      : p,
  );
}
export type Pipe = ReturnType<typeof cutList>[number];
export function holes(job: Job, f: Frame) {
  const [drain, vent] = job.site.openings;
  const check = (bore: Bore, point: V, axis: V, size: Size) =>
    inspectBore(
      bore,
      job.site.members[0].thicknessIn,
      point,
      axis,
      PIPE_OD[size],
      job.site.holeClearanceIn,
    );
  return [check(drain, f.shower, f.k, 2), check(vent, f.tap, f.q, 1.5)];
}
export type Finding = {
  label: string;
  residual: number;
  unit: "in" | "°" | "in/ft";
  detail: string;
};
export function inspect(job: Job, options: Settings) {
  return assess(job, options, solveFrame(job, options));
}
export function assess(job: Job, options: Settings, f: Frame) {
  const pipes = cutList(f, options.reverse);
  const openings = holes(job, f);
  const findings: Finding[] = [];
  function need(
    label: string,
    residual: number,
    unit: Finding["unit"],
    detail: string,
  ) {
    if (residual > 1e-9) findings.push({ label, residual, unit, detail });
  }
  for (const [i, o] of openings.entries())
    need(
      i ? "Vent opening" : "Drain opening",
      -o.diameterMargin,
      "in",
      o.radialGap < 0
        ? "The pipe intersects the deck."
        : "The pipe clears the wood but lacks the specified extra diameter.",
    );
  need(
    "Trap outlet",
    Math.abs(f.k.angleTo(f.b) / RAD - 90),
    "°",
    "The nominal 90° trap cannot make this turn.",
  );
  need(
    "Vent takeoff",
    Math.abs(f.q.angleTo(f.b) / RAD - 90),
    "°",
    "A square vent branch cannot meet the riser at this angle.",
  );
  need(
    "Main wye",
    Math.abs(f.m.angleTo(f.b) / RAD - 45),
    "°",
    "The true 3D branch angle differs from 45°.",
  );
  if (options.plumbDrop)
    need(
      "Shower direction",
      Math.acos(Math.min(1, -f.k.y)) / RAD,
      "°",
      "The trap needs a tilted drop. This conflicts with the plumb shower port.",
    );
  if (f.bends.length) {
    const risers = [pipes[3], ...pipes.slice(6)];
    for (let i = 1; i < risers.length; i++) {
      need(
        "Vent bend " + i,
        Math.abs(risers[i - 1].axis.angleTo(risers[i].axis) / RAD - 45),
        "°",
        "The two axes need to meet at 45°.",
      );
    }
    need(
      "Stack direction",
      risers[4].axis.angleTo(new V(0, 1, 0)) / RAD,
      "°",
      "Terminal must be plumb.",
    );
  }
  for (const p of pipes) {
    need(
      p.id + " hub overlap",
      -p.gap,
      "in",
      "There is no room between the two faces.",
    );
    if (["arm", "branch", "before", "after"].includes(p.id))
      need(
        p.id + " fall",
        12 * (minGrade + p.axis.y / Math.hypot(p.axis.x, p.axis.z)),
        "in/ft",
        "This run needs at least ¼ inch per foot.",
      );
  }
  need(
    "Main inlet",
    f.start.x - f.join.x,
    "in",
    "Wye is upstream of the main.",
  );
  need(
    "Main outlet",
    f.join.x - f.end.x,
    "in",
    "Wye is downstream of the main.",
  );
  const space = clearances(pipes, job.site);
  for (const pair of space.pairs)
    need(
      pair.first + " / " + pair.last,
      space.needed - pair.lower,
      "in",
      "Pipe separation is unverified. The conservative bound falls short.",
    );
  for (const p of space.below)
    need(
      p.id + " at deck",
      -p.lower,
      "in",
      "This pipe reaches the deck outside its assigned penetration.",
    );
  return { job, options, f, pipes, openings, findings, space };
}
export type Layout = ReturnType<typeof inspect>;

export type Trial = "original" | "larger" | "rigid" | "control";
export function jobFor(which: Trial | "wider") {
  const job = site();
  if (which === "larger") job.site.openings[1].diameterIn = 2.125;
  if (which === "wider") {
    job.site.openings.forEach((o) => {
      o.diameterIn += 1 / 16;
      o.status = "trial";
    });
  }
  // A fixed synthetic deck prepared ONCE for the 1/4 per foot control.
  // Varying grade never drags an opening along with the proposed pipe.
  if (which === "control") {
    const ref = [
      [13.994476721426611, 13.994474735295865],
      [20.932661476708066, 20.934969186979068],
    ];
    job.site.openings.forEach((o, i) => {
      o.center = { x: ref[i][0], y: o.center.y, z: ref[i][1] };
      o.diameterIn = i === 0 ? 2.625 : 2.125;
      o.status = "trial";
    });
  }
  return job;
}
export function trial(which: Trial, grade = 0.25, reverse = false) {
  const settings: Settings = {
    family: which === "rigid" || which === "control" ? "square" : "plumb",
    grade,
    reverse,
  };
  return inspect(jobFor(which), settings);
}
