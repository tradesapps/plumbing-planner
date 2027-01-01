import { PIPE_OD } from "../data/fittings";
import { add, dist, dot, len, mul, norm, segmentProximity, sub } from "../geom";
import { conditionalDrainPath, drainPath } from "../grade";
import {
  sizes,
  sizeTree,
  type Edge,
  type Link,
  type Join,
  type Junction,
  type Port,
  type Sizing,
  type Increaser,
} from "./junction-sizes";
export type { Port, Size, Sizing } from "./junction-sizes";
import type { Vec3 } from "../types";

const eps = 1e-8;
function follows(edge: Link, axis?: Vec3) {
  return !axis || dist(norm(sub(edge.b, edge.a)), norm(axis)) < eps;
}
function splice(e: Link, p: Port) {
  const u = norm(sub(e.b, e.a)),
    r = sub(p.point, e.a);
  const along = dot(u, r);
  // At 45 degrees the perpendicular offset equals the remaining axial run.
  const offset = len(sub(r, mul(u, along)));
  const station = along + offset;
  if (offset < eps || station <= 0 || station >= dist(e.a, e.b)) return;
  const point = add(e.a, mul(u, station)),
    id = "@" + p.id;
  const side = {
    a: p.point,
    b: point,
    from: p.id,
    to: id,
    run: p.id,
  };
  if (!follows(side, p.axis)) return;
  return {
    edges: [{ ...e, b: point, to: id }, { ...e, a: point, from: id }, side],
    join: { child: p.id, parent: e.run, point },
  };
}
function conflict(a: Edge, b: Edge) {
  if ([a.from, a.to].some((n) => n === b.from || n === b.to)) return false;
  const limit = (PIPE_OD[a.size] + PIPE_OD[b.size]) / 2;
  const hit = segmentProximity(a.a, a.b, b.a, b.b);
  if (hit.gap < limit) return true;
  // For parallel segments the helper projects only the first endpoint.
  return (
    hit.parallel &&
    [
      segmentProximity(a.b, a.a, b.a, b.b),
      segmentProximity(b.a, b.b, a.a, a.b),
      segmentProximity(b.b, b.a, a.a, a.b),
    ].some((h) => h.gap < limit)
  );
}
function inspect(
  edges: Edge[],
  joins: Join[],
  increasers: Increaser[],
  ports: Port[],
  out: Port,
  allowEighth: boolean,
  inches: number,
) {
  const legs = [];
  for (const [i, e] of edges.entries()) {
    if (edges.slice(0, i).some((b) => conflict(e, b))) return;
    const path = [e.a, e.b];
    const yellow = !drainPath(path, 0.25).ok;
    if (
      yellow &&
      !(allowEighth && conditionalDrainPath(path, 0.25, e.size, "upc-wa")?.ok)
    )
      return;
    const horizontal = Math.hypot(e.a.x - e.b.x, e.a.z - e.b.z);
    legs.push({
      ...e,
      yellow,
      grade: horizontal ? (12 * (e.a.y - e.b.y)) / horizontal : null,
      feeds: [] as string[],
    });
  }
  const next = new Map(legs.map((e) => [e.from, e]));
  for (const p of ports) {
    let node = p.id;
    while (node !== out.id) {
      const leg = next.get(node)!;
      leg.feeds.push(p.id);
      node = leg.to;
    }
  }
  return {
    legs,
    joins,
    increasers,
    fittingCount: joins.length + increasers.length,
    sizeLength: legs.reduce((n, e) => n + dist(e.a, e.b) * e.size, 0),
    yellow: legs.some((l) => l.yellow),
    inches,
  };
}

/** Find 45° junction points from endpoints alone. Without sizing, keep
 * the original fixed diameters. With loads, try catalog increases per link. */
export function searchJunctions(
  ports: Port[],
  out: Port,
  options: { trunkOnly?: boolean; allowEighth?: boolean; sizing?: Sizing } = {},
) {
  const all = [...ports, out];
  const sizing = options.sizing;
  if (
    sizing &&
    (ports.some(
      (p) =>
        !Object.hasOwn(sizing.loads, p.id) ||
        !Number.isFinite(sizing.loads[p.id]) ||
        sizing.loads[p.id] < 0,
    ) ||
      Object.keys(sizing.loads).length !== ports.length ||
      sizing.largerOutlets?.some((n) => !sizes.includes(n) || n <= out.size))
  )
    throw Error(
      "Supply each inlet load once and only larger optional outlet sizes",
    );
  if (
    !ports.length ||
    ports.length > 5 ||
    new Set(all.map((p) => p.id)).size !== all.length ||
    all.some(
      (p) =>
        !p.id ||
        p.id.startsWith("@") ||
        !sizes.includes(p.size) ||
        !Number.isFinite(len(p.point)) ||
        (p.axis && !(len(p.axis) > 0 && Number.isFinite(len(p.axis)))),
    )
  )
    throw Error("Expected one to five valid inlets and a distinct outlet");
  const seen = new Set<string>();
  const choices: NonNullable<ReturnType<typeof inspect>>[] = [];
  let trials = 0;
  function visit(
    trunk: string,
    edges: Link[],
    joins: Junction[],
    left: Port[],
  ) {
    if (!left.length) {
      const key = JSON.stringify(
        edges
          .map((e) => [e.from, e.to])
          .sort((a, b) => a[0].localeCompare(b[0])),
      );
      if (seen.has(key)) return;
      seen.add(key);
      // All diameter assignments on this tree have the same centerline.
      // Summing after splitting at adapters can break ties by roundoff.
      const inches = edges.reduce((n, e) => n + dist(e.a, e.b), 0);
      for (const built of sizeTree(edges, joins, ports, out, sizing)) {
        // Preserve the geometric discovery order in the public result.
        const ordered = joins.map((j) =>
          built.joins.find((b) => b.child === j.child)!,
        );
        const fit = inspect(
          built.edges,
          ordered,
          built.increasers,
          ports,
          out,
          !!options.allowEighth,
          inches,
        );
        if (fit) choices.push(fit);
      }
      return;
    }
    for (const p of left)
      for (const e of edges) {
        if (options.trunkOnly && e.run !== trunk) continue;
        trials++;
        const split = splice(e, p);
        if (split)
          visit(
            trunk,
            [...edges.filter((other) => other !== e), ...split.edges],
            [...joins, split.join],
            left.filter((q) => q !== p),
          );
      }
  }
  for (const p of ports) {
    const edge = {
      a: p.point,
      b: out.point,
      from: p.id,
      to: out.id,
      run: p.id,
    };
    if (
      (sizing || p.size === out.size) &&
      dist(edge.a, edge.b) > eps &&
      follows(edge, out.axis) &&
      follows(edge, p.axis)
    )
      visit(
        p.id,
        [edge],
        [],
        ports.filter((q) => q !== p),
      );
  }
  choices.sort(
    (a, b) =>
      Number(a.yellow) - Number(b.yellow) ||
      a.fittingCount - b.fittingCount ||
      a.inches - b.inches ||
      a.sizeLength - b.sizeLength,
  );
  return { choices, trials };
}
