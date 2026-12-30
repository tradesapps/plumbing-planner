import { Vector3 as V } from "three";
import { bodies, support, type Body } from "../wall/bodies";
import { project } from "../shower/clearance";
import type { Pose, Pipe } from "../wall/model";

// A plane separating each pair of continuous solids is sufficient. There
// is no requirement that the same plane work for an entire fitting.
// Missing a plane gives an unresolved bound. Seam paint is decorative.
type Primitive = Body | Pipe;
const lower = (p: Primitive, d: V) =>
  "od" in p ? project(p, d).lo : -support(p, d.clone().negate());
const upper = (p: Primitive, d: V) =>
  "od" in p ? project(p, d).hi : support(p, d);
const socketOwners: Record<string, string[]> = {
  stub: ["K"],
  arm: ["K", "T"],
  vent: ["T"],
  wall: ["T", "H"],
  drop: ["H", "S"],
  before: ["S", "turn1"],
  middle: ["turn1", "turn2"],
  branch: ["S", "J"],
  lead: ["J"],
  tail: ["J"],
};
export function fittingCheck(p: Pose) {
  const axes = [
    new V(1, 0, 0),
    new V(0, 1, 0),
    new V(0, 0, 1),
    ...p.parts.map((q) => q.axis),
  ];
  function intervals(o: Primitive) {
    return axes.map((d) => ({ lo: lower(o, d), hi: upper(o, d) }));
  }
  const hulls = bodies(p)
    .filter((b) => b.type !== "cylinder" || b.finish !== "seam")
    .map((b) => ({ name: b.feature ?? b.id, span: intervals(b) }));
  const tubes = p.parts.map((q) => {
    const name =
      q === p.offset?.before
        ? "before"
        : q === p.offset?.middle
          ? "middle"
          : q.id;
    const insert =
      name === "branch" && p.offset ? ["turn2", "J"] : socketOwners[name];
    return { name, insert, span: intervals(q) };
  });
  let closest = { first: "", last: "", gap: Infinity },
    checks = 0;
  function check(
    a: (typeof hulls)[number],
    b: { name: string; span: ReturnType<typeof intervals> },
  ) {
    let gap = -Infinity;
    for (let i = 0; i < axes.length; i++) {
      const x = a.span[i],
        y = b.span[i];
      gap = Math.max(gap, x.lo - y.hi, y.lo - x.hi);
    }
    if (gap < closest.gap) closest = { first: a.name, last: b.name, gap };
    checks++;
  }
  hulls.forEach((h, i) => {
    for (const q of tubes) if (!q.insert.includes(h.name)) check(h, q);
    for (let j = 0; j < i; j++)
      if (hulls[j].name !== h.name) check(h, hulls[j]);
  });
  return { ...closest, checks };
}
