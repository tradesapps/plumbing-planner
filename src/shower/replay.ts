import { Vector3 as V } from "three";
import tables from "./bim.json";
import type { Job, Layout, PipeId } from "./layout";

// Use only reported pipe cuts and separating directions. Reconstruct the
// fitting centers from each adjacent cut independently, without using
// solveFrame, its verdict, its point coordinates or its calculated gaps.
export function witness(l: Layout) {
  return {
    schema: l.f.bends.length
      ? "reach.floor-shower.offset.v1"
      : "reach.floor-shower.v1",
    units: "in" as const,
    grade: l.options.grade,
    held: l.options.held ? structuredClone(l.options.held) : undefined,
    plumbDrop: l.options.plumbDrop ?? false,
    reverseTee: l.options.reverse,
    pipes: l.pipes.map((p) => ({
      id: p.id,
      nominal: p.size,
      length: p.cut,
      start: p.a.toArray(),
      end: p.z.toArray(),
    })),
    separation: l.space.pairs.map((p) => ({
      first: p.first,
      last: p.last,
      normal: p.normal.toArray(),
    })),
  };
}
export type Witness = ReturnType<typeof witness>;
const dims = {
  drop: [2, 2.375, 0.75],
  arm: [2, 2.375, 1.5],
  branch: [2, 2.375, 1.5],
  vent: [1.5, 1.9, 0.687],
  before: [3, 3.5, 1.5],
  after: [3, 3.5, 1.5],
  lower: [1.5, 1.9, 1.374],
  link: [1.5, 1.9, 1.374],
  upper: [1.5, 1.9, 1.374],
  stack: [1.5, 1.9, 0.687],
} as const;
const eps = 1e-8;
const v = (a: number[]) => {
  if (
    !Array.isArray(a) ||
    a.length !== 3 ||
    !a.every((x) => Number.isFinite(x) && Math.abs(x) < 10000)
  )
    throw Error("Invalid coordinates.");
  return new V(...a);
};
function read(data: Witness, id: PipeId) {
  const p = data.pipes.find((t) => t.id === id);
  if (!p || p.nominal !== dims[id][0] || !Number.isFinite(p.length))
    throw Error("Missing or invalid pipe " + id);
  const start = v(p.start),
    end = v(p.end);
  const u = end.clone().sub(start);
  if (u.length() < eps) throw Error("Zero length " + id);
  u.normalize();
  return {
    id,
    start,
    end,
    u,
    r: dims[id][1] / 2,
    length: p.length,
    past: (s: number) => end.clone().addScaledVector(u, s),
    back: (s: number) => start.clone().addScaledVector(u, -s),
  };
}
type Item = ReturnType<typeof read>;
function extrema(p: Item, n: V) {
  const x = n.dot(p.start),
    y = n.dot(p.end);
  const cos = p.u.dot(n);
  const r = p.r * Math.sqrt(Math.max(0, 1 - cos * cos));
  return [Math.min(x, y) - r, Math.max(x, y) + r];
}

// A circle enclosing the oblique section gives a sufficient check.
// An actual support point outside the bore is an independent failure.
// Ambiguous near-tangencies stay unresolved rather than rounding to fit.
function boreCheck(p: Item, i: number, site: Job["site"]) {
  const o = site.openings[i],
    box = site.members[0].box;
  if (Math.abs(p.u.y) < eps) return "axis";
  const radius = p.r + site.holeClearanceIn / 2;
  const major = radius / Math.abs(p.u.y);
  const p0 = Math.min(p.start.y, p.end.y),
    p1 = Math.max(p.start.y, p.end.y);
  if (p0 > box.min.y + eps || p1 < box.max.y - eps) return "span";
  for (const y of [box.min.y, box.max.y]) {
    const offset = p.start
      .clone()
      .addScaledVector(p.u, (y - p.start.y) / p.u.y)
      .sub(new V().copy(o.center))
      .setY(0);
    const d = offset.length();
    if (d + major <= o.diameterIn / 2 + eps) continue;
    const u = d === 0 ? 0 : p.u.dot(offset) / d;
    const extent = radius * Math.hypot(1, u / p.u.y);
    if (d + extent > o.diameterIn / 2 + eps || major > o.diameterIn / 2 + eps)
      return "clearance";
    return "unresolved";
  }
  return "";
}

export function replay(
  job: Job,
  data: Witness,
  requirePlumb = false,
  reference: "catalog" | "table" = "catalog",
) {
  const useTable = reference === "table";
  const trap = useTable
    ? tables["706X"].row
    : { A: 6 + 19 / 32, B: 4.75, C: 2.25 };
  const wye = useTable
    ? tables["601"].row
    : { A: 5, B: 13 / 16, C: 4 + 21 / 32 };
  const elbow = useTable ? tables["321"].row.A : 1.125;
  const failed: string[] = [];
  const bent = data.schema === "reach.floor-shower.offset.v1";
  const count = bent ? 10 : 6;
  const checkedPairs = (count * (count - 1)) / 2;
  if (
    (!bent && data.schema !== "reach.floor-shower.v1") ||
    data.units !== "in" ||
    (data.plumbDrop !== undefined && typeof data.plumbDrop !== "boolean") ||
    typeof data.reverseTee !== "boolean" ||
    !Number.isFinite(data.grade) ||
    data.grade < 0 ||
    data.grade > 1 ||
    data.pipes.length !== count ||
    data.separation.length !== checkedPairs
  )
    throw Error(
      "Invalid shower file or incomplete cuts and separating directions.",
    );
  const items = (Object.keys(dims) as PipeId[])
    .slice(0, count)
    .map((id) => read(data, id));
  const [drop, arm, branch, vent, before, after] = items;
  const close = (label: string, a: V, b: V) => {
    if (a.distanceTo(b) > eps) failed.push(label);
  };
  const match = (label: string, a: number, b: number) => {
    if (Math.abs(a - b) > eps) failed.push(label);
  };
  close("shower", drop.start, new V().copy(job.fixtures[0].drainOutlet));
  if (requirePlumb || data.plumbDrop)
    close("plumb shower", drop.u, new V(0, -1, 0));
  if (data.held !== undefined) {
    if (!bent || !data.held) throw Error("Invalid stack hold.");
    if (
      !items[9].start.equals(v(data.held.start)) ||
      !items[9].end.equals(v(data.held.end))
    )
      failed.push("held stack endpoints");
  }
  if (bent) {
    const riser = [vent, ...items.slice(6)];
    for (let i = 1; i < riser.length; i++) {
      const a = riser[i - 1],
        b = riser[i];
      close("bend " + i + " center", a.past(elbow), b.back(elbow));
      match("bend " + i + " turn", a.u.dot(b.u), Math.SQRT1_2);
      if (b.u.y <= 0) failed.push(b.id + " rise");
      if (extrema(b, new V(0, 1, 0))[0] < job.site.members[0].box.max.y - eps)
        failed.push(b.id + " deck");
    }
    close("plumb stack", riser[4].u, new V(0, 1, 0));
    if (vent.length + eps < 1.374) failed.push("vent seat overlap");
  }
  close(
    "stack",
    bent ? items[9].end : vent.end,
    new V().copy(job.ventStackTerminal),
  );
  close("main inlet", before.start, new V().copy(job.mainDrainStart));
  close("main outlet", after.end, new V().copy(job.mainDrainTerminal.point));
  // The trap inlet stop is B-C below the virtual corner.
  close("trap centers", drop.past(trap.C - trap.B), arm.back(trap.A));
  match("trap angle", drop.u.dot(arm.u), 0);
  close("drain direction", arm.u, branch.u);
  const leg = data.reverseTee ? 1 + 15 / 16 : 1 + 1 / 16;
  close("tee run", arm.past(leg), branch.back(3 - leg));
  close("vent center", arm.past(leg), vent.back(2 + 3 / 16));
  match("vent angle", arm.u.dot(vent.u), 0);
  close("main direction", before.u, after.u);
  close("wye run", before.past(wye.A - wye.B), after.back(wye.B));
  close("wye branch", branch.past(wye.C), after.back(wye.B));
  match("wye angle", before.u.dot(branch.u), Math.SQRT1_2);
  if (drop.u.y >= 0 || vent.u.y <= 0) failed.push("riser direction");
  for (const [i, p] of [drop, vent].entries()) {
    const issue = boreCheck(p, i, job.site);
    if (issue) failed.push(p.id + " bore " + issue);
  }
  for (const [i, p] of items.entries()) {
    match(p.id + " cut", p.length, p.start.distanceTo(p.end));
    if (p.length + eps < dims[p.id][2]) failed.push(p.id + " seat overlap");
    if (i < 6 && p !== drop && p !== vent) {
      const run = Math.hypot(p.end.x - p.start.x, p.end.z - p.start.z);
      if (run < eps || p.start.y - p.end.y + eps < run / 48)
        failed.push(p.id + " fall");
      if (p === arm || p === branch)
        match(
          p.id + " requested grade",
          p.start.y - p.end.y,
          (data.grade * run) / 12,
        );
      if (extrema(p, new V(0, 1, 0))[1] > job.site.members[0].box.min.y + eps)
        failed.push(p.id + " deck");
    }
    for (const q of items.slice(i + 1)) {
      const w = data.separation.find(
        (t) => t.first === p.id && t.last === q.id,
      );
      if (!w) throw Error("Missing separating plane.");
      const normal = v(w.normal);
      if (Math.abs(normal.length() - 1) > eps)
        throw Error("Invalid separating direction.");
      normal.normalize();
      const [x, y] = extrema(p, normal),
        [a, b] = extrema(q, normal);
      if (Math.max(x - b, a - y) + eps < job.site.pipeClearanceIn)
        failed.push(p.id + " / " + q.id + " separation");
    }
  }
  return { checkedPairs, failed, ok: failed.length === 0 };
}
