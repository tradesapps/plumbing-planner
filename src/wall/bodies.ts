import { Vector3 as V } from "three";
import type { Pipe, Pose } from "./model";
import { project } from "../shower/clearance";

export const fittingLabels = {
  K: "Inlet elbow",
  T: "Reducing tee",
  H: "Wall elbow",
  S: "Long sweep",
  J: "Reducing wye",
};
export type Fitting = keyof typeof fittingLabels;
type Straight = {
  type: "cylinder";
  a: V;
  z: V;
  radius: number;
  finish: "white" | "seam";
};
type Arc = {
  angle?: number;
  type: "bend";
  center: V;
  x: V;
  y: V;
  R: number;
  radius: number;
};
export type Body = { id: Fitting; feature?: "turn1" | "turn2" } & (
  Straight | Arc
);

// The drawings locate the stops. These external profiles describe only the
// viewer model. Their clearances are explicitly separate from catalog data.
export function bodies({ pipe: p, centers: c, offset }: Pose) {
  const all: Body[] = [];
  function barrel(
    id: Fitting,
    a: V,
    z: V,
    radius: number,
    finish: Straight["finish"] = "white",
  ) {
    all.push({ id, type: "cylinder", a, z, radius, finish });
  }
  function socket(id: Fitting, q: Pipe, start: boolean) {
    const dir = q.axis.clone().multiplyScalar(start ? 1 : -1),
      stop = start ? q.a : q.z;
    const d = start ? q.entry : q.exit,
      r = q.od / 2;
    const edge = (x: number) => stop.clone().addScaledVector(dir, x);
    barrel(id, edge(-0.08), edge(d), r + 0.18);
    barrel(id, edge(d - 0.16), edge(d - 0.045), r + 0.205);
    barrel(id, edge(-0.07), edge(0.045), r + 0.19);
    barrel(id, edge(d), edge(d + 0.047), r + 0.013, "seam");
  }
  function turn(id: Fitting, i: V, o: V, R: number, radius: number) {
    const center = c[id].clone().addScaledVector(i, -R).addScaledVector(o, R);
    all.push({
      id,
      type: "bend",
      center,
      x: o.clone().negate(),
      y: i,
      R,
      radius,
    });
  }
  function bend(id: "K" | "H" | "S", a: Pipe, b: Pipe) {
    turn(id, a.axis, b.axis, c[id].distanceTo(a.z), a.od / 2 + 0.055);
    socket(id, a, false);
    socket(id, b, true);
  }
  bend("K", p.stub, p.arm);
  bend("H", p.wall, p.drop);
  bend("S", p.drop, offset?.before ?? p.branch);
  if (offset) {
    function eighth(first: Pipe, last: Pipe, feature: "turn1" | "turn2") {
      const start = all.length;
      const i = first.axis,
        o = last.axis;
      const inward = o.clone().addScaledVector(i, -o.dot(i)).normalize();
      const R = 1.5 / Math.tan(Math.PI / 8);
      all.push({
        type: "bend",
        id: "S",
        angle: Math.PI / 4,
        center: first.z.clone().addScaledVector(inward, R),
        x: inward.negate(),
        y: i,
        R,
        radius: first.od / 2 + 0.055,
      });
      socket("S", first, false);
      socket("S", last, true);
      for (let j = start; j < all.length; j++) all[j].feature = feature;
    }
    eighth(offset.before, offset.middle, "turn1");
    eighth(offset.middle, p.branch, "turn2");
  }
  barrel("T", p.arm.z, p.wall.a, p.arm.od / 2 + 0.07);
  barrel("T", c.T, p.vent.a, p.vent.od / 2 + 0.075);
  turn(
    "T",
    p.vent.axis.clone().negate(),
    p.wall.axis,
    1.92,
    p.vent.od / 2 + 0.07,
  );
  socket("T", p.arm, false);
  socket("T", p.wall, true);
  socket("T", p.vent, true);
  barrel("J", p.lead.z, p.tail.a, p.lead.od / 2 + 0.06);
  barrel("J", p.branch.z, c.J, p.branch.od / 2 + 0.07);
  socket("J", p.branch, false);
  socket("J", p.lead, false);
  socket("J", p.tail, true);
  return all;
}

// Maximum dot(n,point) on a quarter torus. At angle t, the rim adds
// r*hypot(q,n·normal) to the centerline R*q, q = X*cos(t)+Y*sin(t).
// R > r makes the total monotone in q over the entire quadrant.
export function support(body: Body, n: V) {
  if (body.type === "cylinder")
    return project({ ...body, od: 2 * body.radius }, n).hi;
  const { x, y, R, radius, center } = body,
    X = n.dot(x),
    Y = n.dot(y);
  const q =
    body.angle === Math.PI / 4
      ? Y >= 0 && X >= Y
        ? Math.hypot(X, Y)
        : Math.max(X, (X + Y) * Math.SQRT1_2)
      : X >= 0 && Y >= 0
        ? Math.hypot(X, Y)
        : Math.max(X, Y);
  return (
    n.dot(center) +
    R * q +
    radius * Math.hypot(q, n.dot(new V().crossVectors(x, y)))
  );
}
const axes = [new V(1, 0, 0), new V(0, 1, 0), new V(0, 0, 1)];
export function fitSpace(frame: Pose) {
  const members = frame.job.site.members.map((w) => ({
    id: w.id,
    lo: new V().copy(w.box.min),
    hi: new V().copy(w.box.max),
  }));
  return bodies(frame)
    .flatMap((b) => {
      const bounds = axes.map((n) => ({
        min: -support(b, n.clone().negate()),
        max: support(b, n),
      }));
      return members.map((w) => ({
        fitting: b.id,
        wood: w.id,
        gap: Math.max(
          ...bounds.map((r, i) =>
            Math.max(
              w.lo.getComponent(i) - r.max,
              r.min - w.hi.getComponent(i),
            ),
          ),
        ),
      }));
    })
    .sort((a, b) => a.gap - b.gap);
}
