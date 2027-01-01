import { PIPE_OD, sizeRow } from "../data/fittings";
import { add, dist, dot, len, mul, norm, segmentProximity, sub } from "../geom";
import { conditionalDrainPath, drainPath } from "../grade";
import { hubDepth } from "../route-fit";
import type { Vec3 } from "../types";

type Size = 2 | 3 | 4;
export type Port = { id: string; point: Vec3; size: Size; axis?: Vec3 };
type Edge = {
  a: Vec3;
  b: Vec3;
  from: string;
  to: string;
  run: string;
  size: Size;
  start: number;
  end: number;
};
type Join = {
  child: string;
  parent: string;
  point: Vec3;
  part: string;
  sizes: string;
};
const eps = 1e-8;
function follows(edge: Edge, axis?: Vec3) {
  return !axis || dist(norm(sub(edge.b, edge.a)), norm(axis)) < eps;
}
function splice(e: Edge, p: Port) {
  if (p.size > e.size) return;
  const equal = p.size === e.size;
  const row = sizeRow(
    equal ? "wye" : "wye-reducing",
    equal ? String(e.size) : e.size + "x" + p.size,
    "ABS",
  );
  if (!row?.runUp || !row.runDown || !row.branch) return;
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
    size: p.size,
    start: 0,
    end: row.branch + hubDepth[p.size],
  };
  if (!follows(side, p.axis)) return;
  const edges = [
    { ...e, b: point, to: id, end: row.runUp - row.runDown + hubDepth[e.size] },
    { ...e, a: point, from: id, start: row.runDown + hubDepth[e.size] },
    side,
  ];
  if (edges.some((k) => dist(k.a, k.b) + eps < k.start + k.end)) return;
  return {
    edges,
    join: {
      child: p.id,
      parent: e.run,
      point,
      part: equal ? "600" : "601",
      sizes: [e.size, e.size, p.size].join("×"),
    },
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
  ports: Port[],
  out: Port,
  allowEighth: boolean,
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
    yellow: legs.some((l) => l.yellow),
    inches: legs.reduce((n, e) => n + dist(e.a, e.b), 0),
  };
}

/** Enumerate straight, constant-size runs with ABS 45° wyes. No offsets, reducers or fixed junctions. */
export function searchJunctions(
  ports: Port[],
  out: Port,
  options: { trunkOnly?: boolean; allowEighth?: boolean } = {},
) {
  const all = [...ports, out];
  if (
    !ports.length ||
    ports.length > 5 ||
    new Set(all.map((p) => p.id)).size !== all.length ||
    all.some(
      (p) =>
        !p.id ||
        p.id.startsWith("@") ||
        ![2, 3, 4].includes(p.size) ||
        !Number.isFinite(len(p.point)) ||
        (p.axis && !(len(p.axis) > 0 && Number.isFinite(len(p.axis)))),
    )
  )
    throw Error("Expected one to five valid inlets and a distinct outlet");
  const results = new Map<string, NonNullable<ReturnType<typeof inspect>>>();
  let trials = 0;
  function visit(trunk: string, edges: Edge[], joins: Join[], left: Port[]) {
    if (!left.length) {
      const key = JSON.stringify(
        edges
          .map((e) => [e.from, e.to])
          .sort((a, b) => a[0].localeCompare(b[0])),
      );
      if (!results.has(key)) {
        const fit = inspect(edges, joins, ports, out, !!options.allowEighth);
        if (fit) results.set(key, fit);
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
      size: p.size,
      start: 0,
      end: 0,
    };
    if (
      p.size === out.size &&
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
  const choices = [...results.values()].sort(
    (a, b) => Number(a.yellow) - Number(b.yellow) || a.inches - b.inches,
  );
  return { choices, trials };
}
