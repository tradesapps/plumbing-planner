import { PIPE_OD } from "../data/fittings";
import { hubDepth } from "../route-fit";
import {
  add,
  sub,
  mul,
  dot,
  dist,
  len,
  norm,
  v,
  segmentProximity,
} from "../geom";
import type { Vec3 } from "../types";
import { unit, at, cross } from "./geometry";
import type { Result, Site, Shell, Wood, Bore } from "./model";

const xyz = [v(1, 0, 0), v(0, 1, 0), v(0, 0, 1)];
const eps = 1e-7;
function projection(s: Shell, n: Vec3) {
  const u = unit(s.a, s.b),
    r = s.radius * Math.sqrt(Math.max(0, 1 - dot(u, n) ** 2));
  const a = dot(n, s.a),
    b = dot(n, s.b);
  return [Math.min(a, b) - r, Math.max(a, b) + r];
}
// Positive separation certifies a gap. Failure to find a plane is only
// interference in this conservative screen. Axial ends are flat.
export function clearMember(s: Shell, b: Wood, travel = v(0, 0, 0)) {
  for (const k of ["x", "y", "z"] as const) {
    if (
      Math.min(s.a[k], s.b[k]) + Math.min(0, travel[k]) - s.radius > b.max[k] ||
      Math.max(s.a[k], s.b[k]) + Math.max(0, travel[k]) + s.radius < b.min[k]
    )
      return true;
  }
  const u = unit(s.a, s.b);
  const mid = mul(add(b.min, b.max), 0.5),
    half = mul(sub(b.max, b.min), 0.5);
  for (const q of [...xyz, u, ...xyz.map((n) => cross(n, u))]) {
    if (len(q) < 1e-8) continue;
    const n = norm(q),
      [a, z] = projection(s, n),
      m = dot(mid, n);
    const r = dot(half, v(Math.abs(n.x), Math.abs(n.y), Math.abs(n.z)));
    if (
      a + Math.min(0, dot(travel, n)) >= m + r - eps ||
      z + Math.max(0, dot(travel, n)) <= m - r + eps
    )
      return true;
  }
  return false;
}
export function apart(s: Shell, t: Shell, travel = v(0, 0, 0)) {
  for (const k of ["x", "y", "z"] as const) {
    if (
      Math.min(s.a[k], s.b[k]) + Math.min(0, travel[k]) - s.radius >
        Math.max(t.a[k], t.b[k]) + t.radius ||
      Math.max(s.a[k], s.b[k]) + Math.max(0, travel[k]) + s.radius <
        Math.min(t.a[k], t.b[k]) - t.radius
    )
      return true;
  }
  const u = unit(s.a, s.b),
    w = unit(t.a, t.b);
  const axes = [...xyz, u, w, cross(u, w)];
  if (len(u) && len(w)) {
    const { pointA, pointB } = segmentProximity(s.a, s.b, t.a, t.b);
    axes.push(sub(pointA, pointB));
  }
  for (const a of [s.a, s.b])
    for (const b of [t.a, t.b]) {
      const d = sub(a, b);
      axes.push(d, at(d, u, -dot(d, u)), at(d, w, -dot(d, w)));
    }
  for (const q of axes) {
    if (len(q) < 1e-8) continue;
    const n = norm(q),
      [a, b] = projection(s, n),
      [c, d] = projection(t, n);
    if (
      b + Math.max(0, dot(travel, n)) <= c + eps ||
      a + Math.min(0, dot(travel, n)) >= d - eps
    )
      return true;
  }
  return false;
}

// Trial round hole drilled normal to the framing face. Enclose the
// oblique ellipse and full centerline drift from near to far face.
export function opening(
  site: Site,
  wood: Wood,
  s: Shell,
  size: number,
): Bore | undefined {
  const joist = wood.kind === "joist";
  if (
    joist
      ? !site.floor?.allowBores || size > 2
      : !(wood.kind === "stud" && site.studBores)
  )
    return;
  const d = sub(wood.max, wood.min);
  const key = joist || d.x < d.z ? "x" : "z",
    side = key === "x" ? "z" : "x";
  const u = unit(s.a, s.b),
    cos = Math.abs(u[key]);
  if (cos < 1e-6) return;
  const tilt = Math.sqrt(Math.max(0, 1 - cos * cos)),
    t = ((wood.max[key] + wood.min[key]) / 2 - s.a[key]) / u[key];
  const extra = (d[key] / 2 + tilt * s.radius) / cos;
  if (t < extra || dist(s.a, s.b) - t < extra) return;
  const center = at(s.a, u, t),
    diameter = (2 * s.radius + tilt * d[key]) / cos + 0.125;
  const reserve = joist
    ? Math.min(
        d.y / 3 - diameter,
        Math.min(center.y - wood.min.y, wood.max.y - center.y) -
          2 -
          diameter / 2,
        Math.min(center.z - wood.min.z, wood.max.z - center.z) - diameter / 2,
      )
    : Math.min(
        0.6 * d[side] - diameter,
        Math.min(center[side] - wood.min[side], wood.max[side] - center[side]) -
          0.625 -
          diameter / 2,
        Math.min(center.y - wood.min.y, wood.max.y - center.y) - diameter / 2,
      );
  if (reserve < -eps) return;
  return {
    wood: wood.id,
    at: center,
    axis: key === "x" ? xyz[0] : xyz[2],
    diameter,
    reserve,
  };
}
// Upper mouth of the 1½″ #400 trap tee. B minus A is the upper stop.
export const ventFace = (p: Vec3) =>
  at(p, xyz[1], 2 + 21 / 32 - (1 + 23 / 32) + hubDepth[1.5]);
type Item = Shell & { leg: number };
export function screen(site: Site, r: Result) {
  const items: Item[] = [];
  const bad = new Set(r.conflicts),
    yellow = new Set(r.warnings);
  const centers = new Map<string, Item>();
  function hub(node: string, a: Vec3, b: Vec3, radius: number, leg: number) {
    items.push({ node, a, b, radius, leg, role: "hub" });
    if (
      !node.startsWith("@@") &&
      (!centers.has(node) || centers.get(node)!.radius < radius)
    )
      centers.set(node, { node, a, b: a, radius, leg, role: "body" });
  }
  for (const [leg, e] of r.legs.entries()) {
    const u = unit(e.a, e.b),
      radius = PIPE_OD[e.size] / 2;
    const a = at(e.a, u, e.start),
      b = at(e.b, u, -e.end);
    if (e.start) hub(e.from, e.a, a, radius + 0.25, leg);
    if (e.end) hub(e.to, e.b, b, radius + 0.25, leg);
    if (e.exposed > eps)
      items.push({
        a,
        b,
        node: e.from + " → " + e.to,
        radius,
        role: "barrel",
        leg,
      });
    if (e.start && e.end && e.exposed < 0.25 - eps)
      yellow.add("Less than ¼″ between mouths");
    if (e.start && e.end && e.exposed < (site.extraGap ?? 0) - eps)
      bad.add("Required assembly gap lost on " + e.from);
  }
  items.push(...centers.values());
  for (const c of r.bends.filter((x) => x.trap)) {
    const up = ventFace(c.at);
    items.push({
      a: c.at,
      b: up,
      radius: 1.2,
      node: c.id,
      leg: -1,
      role: "hub",
    });
    if (r.legs.some((l) => l.vent && dist(l.a, up) < eps)) {
      r.cutLength += hubDepth[1.5];
      yellow.add(
        site.ventOut
          ? "Check wet vent eligibility and independent upper terminal"
          : "Confirm vent loop closure and wet vent eligibility",
      );
    } else yellow.add("Trap tee vent remains open");
  }
  const links = (s: Item) =>
    s.role === "barrel" ? [r.legs[s.leg].from, r.legs[s.leg].to] : [s.node];
  for (const [i, s] of items.entries()) {
    for (const b of site.wood) {
      if (clearMember(s, b)) continue;
      const hole =
        s.role === "barrel"
          ? opening(site, b, s, r.legs[s.leg].size)
          : undefined;
      if (!hole) {
        bad.add(b.id + " overlaps " + s.node);
        continue;
      }
      if (
        r.bores.some(
          (o) =>
            o.wood === b.id &&
            dist(o.at, hole.at) < (o.diameter + hole.diameter) / 2 + 2 - eps,
        )
      )
        bad.add("Bore spacing on " + b.id);
      r.bores.push(hole);
      yellow.add(
        b.kind === "stud"
          ? "Check nonbearing stud holes and plates"
          : "Check proposed joist holes",
      );
    }
    if (site.floor) {
      const [y] = projection(s, xyz[1]);
      const stack = site.sources.find((p) => p.fixture === "stack");
      const leg = r.legs[s.leg];
      const f = site.floor;
      const tee = r.bends.find((c) => c.trap);
      // Check plan containment for runs beyond the trap tee. The fixture
      // arm intentionally projects into the room. A diagonal around an
      // inside corner can clip drywall even when its endpoints are inside.
      if (
        leg &&
        tee &&
        (leg.vent || (leg.run === tee.run && leg.a.y <= tee.at.y + eps))
      ) {
        const room: Wood = {
          id: "Room",
          kind: "blocking",
          min: v(f.wall, 0, f.wall),
          max: v(f.width - f.wall, 64, f.depth - f.wall),
        };
        if (!clearMember(s, room) && s.node !== tee.id)
          bad.add("Projects into room · " + s.node);
      }
      const terminal =
        stack && leg && leg.run === stack.id && leg.to === site.out.id;
      if (!terminal && y < site.floor.bottom - eps)
        bad.add("Below joist limit · " + s.node);
      for (const k of [0, 2]) {
        const [a, b] = projection(s, xyz[k]);
        if (
          a < -eps ||
          b > (k === 0 ? site.floor.width : site.floor.depth) + eps
        ) {
          if (
            stack &&
            leg &&
            (leg.run === stack.id || s.node === "@" + leg.run) &&
            Math.min(s.a.z, s.b.z) <= site.floor.wall / 2 + eps
          )
            yellow.add("Check stack enclosure and floor opening");
          else bad.add("Outside room · " + s.node);
        }
      }
    }
    for (let j = 0; j < i; j++) {
      const t = items[j];
      if (
        s.node === t.node ||
        (s.leg === t.leg && s.role !== "body" && t.role !== "body")
      )
        continue;
      if (
        (s.role === "barrel" || t.role === "barrel") &&
        links(s).some((k) => links(t).includes(k)) &&
        !(s.role === "barrel" && t.role === "barrel")
      )
        continue;
      if (!apart(s, t)) bad.add("Shells · " + s.node + " / " + t.node);
    }
  }
  // Feed one fitting at a time onto the downstream pipe. Only that pipe
  // and its downstream path are installed. Every stroke has to clear
  // framing; adding sibling assemblies and hand/tool access is separate.
  for (const node of new Set(
    items.filter((t) => t.role !== "barrel").map((s) => s.node),
  )) {
    const parts = items.filter((t) => t.node === node);
    const tail = r.legs.find((l) => l.from === node)!;
    const direction = unit(tail.b, tail.a),
      travel = hubDepth[tail.size];
    const move = mul(direction, travel);
    const blocked = new Set<string>();
    for (const p of parts) {
      for (const w of site.wood)
        if (!clearMember(p, w, move)) blocked.add(w.id);
      let id = tail.to;
      while (id !== site.out.id) {
        const next = r.legs.find((l) => l.from === id)!;
        for (const other of items)
          if (
            (other.node === id ||
              (other.role === "barrel" && r.legs[other.leg] === next)) &&
            !apart(p, other, move)
          )
            blocked.add(other.node);
        id = next.to;
      }
    }
    if (blocked.size) yellow.add("Check seating stroke at " + node);
    r.strokes.push({ node, direction, travel, blocked: [...blocked] });
  }
  r.shells = items;
  r.warnings = [...yellow];
  r.conflicts = [...bad];
}
