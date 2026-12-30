// Independent reconstruction from stop-to-stop endpoints. No pose, search,
// fitting generator, bore routines or measured verdicts are used here.
import type { Analysis, Id, Hold } from "../wall/model";
import type { Site } from "./site";
type Point = { x: number; y: number; z: number };
type Tube = { a: Point; z: Point; size: number };
type Route = Record<Id, Tube>;
const diff = (a: Point, b: Point) => ({
  x: a.x - b.x,
  y: a.y - b.y,
  z: a.z - b.z,
});
const length = (v: Point) => Math.hypot(v.x, v.y, v.z);
const mul = (v: Point, k: number) => ({ x: v.x * k, y: v.y * k, z: v.z * k });
const direction = (p: Tube) => {
  const v = diff(p.z, p.a);
  return mul(v, 1 / length(v));
};
const dot = (u: Point, v: Point) => u.x * v.x + u.y * v.y + u.z * v.z;
const at = (p: Tube, d: number) =>
  diff(d < 0 ? p.a : p.z, mul(direction(p), -d));
const pt = (x: number, y: number, z: number) => ({ x, y, z });
const ids: Id[] = [
  "stub",
  "arm",
  "vent",
  "wall",
  "drop",
  "branch",
  "lead",
  "tail",
];
const eps = 1e-8;
export function replay(
  site: Site,
  route: Route,
  pins: Hold[] = [],
  terminal = { shift: 0, wallZ: 14 },
  offset?: { before: Tube; middle: Tube },
) {
  const errors: string[] = [];
  let maxResidual = 0;
  function close(a: Point, b: Point, label: string) {
    const r = length(diff(a, b));
    maxResidual = Math.max(maxResidual, r);
    if (!(r <= eps)) errors.push(label);
  }
  function pair(a: Tube, b: Tube, cos: number, name: string) {
    const error = Math.abs(dot(direction(a), direction(b)) - cos);
    if (!(error <= 1e-10)) errors.push(name + " angle");
  }
  const { stub, arm, vent, wall, drop, branch, lead, tail } = route;
  const pieces: [string, Tube][] = ids.map((id) => [id, route[id]]);
  if (offset) pieces.push(["before", offset.before], ["middle", offset.middle]);
  for (const [id, p] of pieces) {
    const size = id === "vent" ? 1.5 : id === "lead" || id === "tail" ? 3 : 2;
    if (
      !p ||
      p.size !== size ||
      ![p.a?.x, p.a?.y, p.a?.z, p.z?.x, p.z?.y, p.z?.z].every(
        Number.isFinite,
      ) ||
      !length(diff(p.z, p.a))
    )
      throw Error("Invalid " + id + " endpoints");
    const sockets =
      id === "arm" ||
      id === "wall" ||
      id === "drop" ||
      id === "branch" ||
      id === "before" ||
      id === "middle"
        ? 2
        : 1;
    if (
      length(diff(p.z, p.a)) + eps <
      sockets * (size === 3 ? 1.5 : size === 2 ? 0.75 : 0.687)
    )
      errors.push(id + " hubs");
    const u = direction(p);
    if (id !== "vent" && -48 * u.y + 1e-10 < Math.hypot(u.x, u.z))
      errors.push(id + " fall");
  }
  for (const pin of pins) {
    const p = route[pin.id];
    if (p.size !== pin.size) errors.push(pin.id + " size");
    close(p.a, pin.a, "pin start");
    close(p.z, pin.z, "pin end");
  }
  close(arm.a, pt(10 + terminal.shift, 24, terminal.wallZ), "arm point");
  close(vent.z, pt(16 + terminal.shift, 72, terminal.wallZ), "vent point");
  close(lead.a, pt(0, -5, 30), "main start");
  close(tail.z, pt(52, -5 - 52 / 48, 30), "main end");
  close(at(stub, 37 / 16), at(arm, -37 / 16), "stub elbow");
  close(at(arm, 35 / 32), at(vent, -35 / 16), "tee side");
  close(at(arm, 35 / 32), at(wall, -31 / 16), "tee through");
  close(at(wall, 37 / 16), at(drop, -37 / 16), "wall elbow");
  const first = offset?.before ?? branch;
  close(at(drop, 13 / 4), at(first, -13 / 4), "sweep");
  if (offset) {
    const middle = offset.middle;
    close(at(first, 1.5), at(middle, -1.5), "first 45");
    close(at(middle, 1.5), at(branch, -1.5), "second 45");
    pair(first, middle, Math.SQRT1_2, "first 45");
    pair(middle, branch, Math.SQRT1_2, "second 45");
    close(direction(first), direction(branch), "parallel");
  }
  close(at(branch, 37 / 8), at(lead, 33 / 8), "wye inlet");
  close(at(branch, 37 / 8), at(tail, -7 / 8), "wye outlet");
  pair(stub, arm, 0, "stub");
  pair(vent, arm, 0, "vent");
  pair(arm, wall, 1, "tee");
  pair(wall, drop, 0, "wall");
  pair(drop, first, 0, "sweep");
  pair(branch, lead, Math.SQRT1_2, "wye");
  pair(lead, tail, 1, "main");
  const u = direction(drop),
    v = direction(lead);
  if (site.plumb && Math.hypot(u.x, u.z) > 1e-10) errors.push("plumb");
  if (
    Math.max(
      Math.abs(drop.a.z - terminal.wallZ),
      Math.abs(drop.z.z - terminal.wallZ),
      Math.abs(lead.a.z - 30),
      Math.abs(lead.z.z - 30),
    ) > eps
  )
    errors.push("plane");
  // In these two axial planes the farthest point is the major-axis tip.
  // Interpolate from the actual cut ends, checking both faces, in inches.
  const dropAt = (y: number) => drop.a.x + ((y - drop.a.y) * u.x) / u.y;
  const mainAt = (x: number) => lead.a.y + ((x - lead.a.x) * v.y) / v.x;
  const plateX = site.center + site.offset;
  const d = Math.max(
    Math.abs(dropAt(-0.75) - site.center),
    Math.abs(dropAt(0) - site.center),
    Math.abs(dropAt(0) - plateX),
    Math.abs(dropAt(1.5) - plateX),
  );
  const j = Math.max(
    ...[7.25, 8.75].map((x) => Math.abs(mainAt(x) + 5 + 8 / 48)),
  );
  const clearance = (add: number) => [
    (site.diameter - (2.375 + add) / Math.abs(u.y)) / 2 - d,
    ((site.shallow ? 2.5 : 3.75) - (3.5 + add) / Math.abs(v.x)) / 2 - j,
  ];
  const physical = clearance(0),
    reserve = clearance(0.125);
  if (physical.some((r) => r < -1e-10)) errors.push("collision");
  if (reserve.some((r) => r < -1e-10)) errors.push("allowance");
  return { errors, maxResidual, physical, reserve, ok: !errors.length };
}
export function assertReplay(site: Site, m: Analysis, pins: Hold[] = []) {
  const r = replay(site, m.pipe, pins);
  if (
    !r.ok ||
    Math.abs(
      Math.min(...m.bores.map((o) => o.radialGap)) - Math.min(...r.physical),
    ) > eps
  )
    throw Error("Independent geometry disagrees: " + r.errors.join(", "));
  return r;
}
