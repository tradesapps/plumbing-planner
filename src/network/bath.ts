import { proxy, type Variant } from "../forecast/rooms";
import { v, add, sub, mul, dist, angleDeg } from "../geom";
import type { Vec3 } from "../types";
import type { Site, Wood, Report, Endpoint, Tree } from "./model";
import type { Angle, Path } from "./geometry";
import { append, blank, compile } from "./tree";
import { screen, ventFace } from "./space";
import { begin, compare, retain, setup } from "./search";

const down = v(0, -1, 0);
const plan = (p: Vec3) => v(p.x, 0, p.z);
const span = (a: Vec3, b: Vec3) => dist(plan(a), plan(b));

export function bathroom(k: Variant, sidePhase = 12): Site {
  const { width, depth, wcX, wcZ, sinkX, datumY, top, bottom, first } = proxy;
  const w = 1.75;
  const wood: Wood[] = [];
  for (let x = first; x < width; x += 16)
    wood.push({
      id: "J" + x,
      kind: "joist",
      min: v(x - 0.75, bottom, 0),
      max: v(x + 0.75, top, depth),
    });
  for (const [edge, extent] of [
    ["Front", width],
    ["Rear", width],
    ["Left", depth],
    ["Right", depth],
  ] as const) {
    for (
      let i = edge === "Left" || edge === "Right" ? sidePhase : 12;
      i <= extent - 4;
      i += 16
    ) {
      const x = edge === "Left" ? w : edge === "Right" ? width - w : i;
      const z = edge === "Front" ? w : edge === "Rear" ? depth - w : i;
      const half = x === i ? v(0.75, 0, w) : v(w, 0, 0.75);
      wood.push({
        kind: "stud",
        id: edge + i,
        min: sub(v(x, 1.5, z), half),
        max: add(v(x, 64, z), half),
      });
    }
  }
  const trap =
    k === "swap"
      ? v(wcX, datumY, w + 12)
      : k === "side"
        ? v(w + 12, datumY, sinkX)
        : v(sinkX, datumY, depth - w - 12);
  return {
    wood,
    rim: 36,
    floor: { width, depth, top, bottom, wall: w * 2, allowBores: true },
    studBores: true,
    sources: [
      {
        id: "Stack",
        fixture: "stack",
        point: v(wcX, 60, w),
        axis: down,
        size: 3,
        dfu: 0,
      },
      {
        id: "WC",
        fixture: "closet",
        point: v(k === "swap" ? sinkX : wcX, 0, wcZ),
        axis: down,
        size: 3,
        dfu: 3,
      },
      { id: "Lav", fixture: "lavatory", point: trap, size: 1.5, dfu: 1 },
    ],
    out: { id: "Drain", size: 3, axis: down, point: v(wcX, bottom - 5, w) },
  };
}

// The only separating proof used for a room requires a continuous,
// unbored joist reaching both boundaries of the permitted underfloor zone.
export function barrier(site: Site, fixture: Endpoint) {
  const f = site.floor;
  if (
    !f ||
    fixture.size <= 2 ||
    fixture.fixture !== "closet" ||
    fixture.point.y > 0 ||
    site.out.point.y > f.top
  )
    return;
  const a = Math.min(fixture.point.x, site.out.point.x),
    b = Math.max(fixture.point.x, site.out.point.x);
  return site.wood.find(
    (w) =>
      w.kind === "joist" &&
      w.min.x > a &&
      w.max.x < b &&
      w.min.z <= 0 &&
      w.max.z >= f.depth &&
      w.min.y <= f.bottom &&
      w.max.y >= f.top,
  );
}
export function pitch(planPoints: Vec3[], y: number) {
  const out: Vec3[] = [];
  for (const [i, p] of planPoints.entries()) {
    if (i) y -= span(planPoints[i - 1], p) / 48;
    out.push(v(p.x, y, p.z));
  }
  return out;
}
function* floorRoutes(a: Vec3, b: Vec3): Generator<Vec3[]> {
  // Direct chord, dogleg and a pair of 45s in either order.
  yield [a, b];
  if (Math.abs(a.x - b.x) < 1 || Math.abs(a.z - b.z) < 1) return;
  for (const p of [v(a.x, 0, b.z), v(b.x, 0, a.z)]) {
    yield [a, p, b];
    for (const t of [3, 5, 8]) {
      if (t >= Math.min(span(p, a), span(p, b))) continue;
      yield [
        a,
        add(p, mul(sub(a, p), t / span(a, p))),
        add(p, mul(sub(b, p), t / span(b, p))),
        b,
      ];
    }
  }
}
// A visibility graph on the four wall centerlines. Both directions
// along the perimeter are searched. No fixture receives a saved route.
export function* perimeter(site: Site, a: Vec3, b: Vec3): Generator<Vec3[]> {
  const f = site.floor!,
    w = f.wall / 2,
    x = f.width - w,
    z = f.depth - w;
  const corners = [v(w, 0, w), v(x, 0, w), v(x, 0, z), v(w, 0, z)];
  const pts = [a, b, ...corners];
  function* walk(path: Vec3[]): Generator<Vec3[]> {
    const last = path[path.length - 1];
    if (last === b) {
      yield path;
      return;
    }
    for (const q of pts) {
      if (path.includes(q)) continue;
      const vertical =
        Math.abs(q.x - last.x) < 1e-6 && (q.x === w || q.x === x);
      const horizontal =
        Math.abs(q.z - last.z) < 1e-6 && (q.z === w || q.z === z);
      if (!horizontal && !vertical) continue;
      if (
        pts.some(
          (p) =>
            p !== q &&
            p !== last &&
            span(p, q) + span(p, last) < span(q, last) + 1e-7,
        )
      )
        continue;
      yield* walk([...path, q]);
    }
  }
  for (const way of walk([a])) {
    yield way;
    if (way.length < 3) continue;
    for (const t of [2.625, 3.5]) {
      const route = [a];
      for (let i = 1; i < way.length - 1; i++)
        for (const neighbor of [way[i - 1], way[i + 1]]) {
          const p = way[i];
          route.push(
            add(
              plan(p),
              mul(sub(plan(neighbor), plan(p)), t / span(neighbor, p)),
            ),
          );
        }
      yield [...route, b];
    }
  }
}
export function fromPoints(points: Vec3[]): Path {
  const angles: Angle[] = points.slice(1, -1).map((p, i) => {
    const d = angleDeg(sub(p, points[i]), sub(points[i + 2], p));
    return d > 67.5 ? 90 : 45;
  });
  return { points, angles };
}
function* arms(site: Site, p: Vec3) {
  const { width, depth, wall } = site.floor!,
    w = wall / 2;
  const nearest = [
    v(w, 0, p.z),
    v(width - w, 0, p.z),
    v(p.x, 0, w),
    v(p.x, 0, depth - w),
  ].sort((a, b) => span(a, p) - span(b, p))[0];
  const across = mul(sub(nearest, plan(p)), 1 / span(nearest, p));
  const side = v(across.z, 0, -across.x);
  yield pitch([p, nearest], p.y);
  for (const shift of [-4, 4, -3, 3]) {
    const start = add(plan(p), mul(across, 3));
    const end = add(nearest, mul(side, shift));
    yield pitch(
      [
        p,
        start,
        add(add(start, mul(across, Math.abs(shift))), mul(side, shift)),
        end,
      ],
      p.y,
    );
  }
}
function* branchPaths(site: Site, p: Endpoint, stack: Endpoint) {
  for (const arm of arms(site, p.point)) {
    const a = arm[arm.length - 1];
    if (span(a, stack.point) < 1e-6) {
      yield { path: fromPoints(arm), trap: -1 };
      continue;
    }
    for (const course of perimeter(site, a, stack.point)) {
      for (const y of [11, 8]) {
        yield {
          path: fromPoints([...arm, ...pitch(course, y)]),
          trap: arm.length - 2,
        };
      }
    }
    for (const course of floorRoutes(a, stack.point)) {
      for (const y of [-4.25, -5, -5.75, -6.5]) {
        yield {
          path: fromPoints([...arm, ...pitch(course, y)]),
          trap: arm.length - 2,
        };
      }
    }
  }
}
function attach(
  tree: Tree,
  s: Endpoint,
  path: Path,
  stack: Endpoint,
  out: string,
  trap = -1,
) {
  const y = path.points.at(-1)!.y;
  const host = tree.links.find(
    (l) => l.run === stack.id && l.a.y > y && l.b.y < y,
  );
  if (host) return append(tree, s, path, out, host, true, trap);
}

function* vents(site: Site, tree: Tree, stack: Endpoint) {
  if (site.ventOut) return;
  const tee = tree.corners.find((c) => c.trap);
  if (!tee) return;
  const start = ventFace(tee.at);
  const dry: Endpoint = {
    id: "Vent",
    vent: true,
    point: start,
    axis: v(0, 1, 0),
    size: 1.5,
    dfu: 0,
    fixture: "vent",
  };
  for (const route of perimeter(site, start, stack.point)) {
    const low = (site.rim ?? 36) + 8;
    const points = [
      start,
      ...pitch(route, 0).map((p) => v(p.x, low - p.y, p.z)),
    ];
    const graph = attach(tree, dry, fromPoints(points), stack, site.out.id);
    if (graph) yield { graph, dry };
  }
}
export function fitRoom(site: Site): Report {
  setup(site);
  const r = begin(),
    orders = new Set<string>();
  const [stack, wc, lav] = (["stack", "closet", "lavatory"] as const).map((k) =>
    site.sources.find((p) => p.fixture === k)!,
  );
  if (
    !site.floor ||
    !stack ||
    !wc ||
    !lav ||
    site.sources.length !== 3 ||
    span(stack.point, site.out.point) > 1e-7
  )
    throw Error("Supply a plumb stack, closet and lavatory");
  const stop = barrier(site, wc);
  if (stop)
    r.blocked.push(
      stop.id +
        " separates the closet and stack. No crossing at 3″ within the floor, with no holes, end run or drop below.",
    );
  const seed = append(
    blank(),
    stack,
    { points: [stack.point, site.out.point], angles: [] },
    site.out.id,
  );
  function submit(tree: Tree, inputs: Endpoint[]) {
    r.stats.paths++;
    let accepted = false;
    for (const q of compile(site, tree, inputs)) {
      r.stats.assemblies++;
      const tee = q.bends.find((b) => b.trap);
      const high = site.ventOut;
      if (high && tee && inputs.length === 3) {
        const a = ventFace(tee.at),
          b = high.point;
        if (
          span(a, b) < 1e-7 &&
          high.size === tee.size &&
          b.y > a.y &&
          b.y >= (site.rim ?? 36) + 6 &&
          high.axis &&
          high.axis.y > 0 &&
          high.axis.x === 0 &&
          high.axis.z === 0
        ) {
          const length = dist(a, b);
          const link = {
            a,
            b,
            from: "Vent",
            to: high.id,
            run: "Vent",
            size: high.size,
            start: 0,
            end: 0,
            dfu: 0,
          };
          q.edges.push(link);
          q.legs.push({
            ...link,
            grade: null,
            vent: true,
            feeds: [],
            exposed: length,
          });
          q.length += length;
          q.cutLength += length;
          q.space = Math.min(q.space, length);
          q.order += " · Vent→" + high.id;
          q.warnings.push(
            "Confirm the separate vent destination and its continuation",
          );
        }
      }
      screen(site, q);
      if (!q.conflicts.length) {
        accepted = true;
        r.stats.connections++;
      }
      if (inputs.length < 3) {
        if (!q.conflicts.length && (!r.partial || compare(q, r.partial) < 0))
          r.partial = q;
        continue;
      }
      orders.add(q.order);
      retain(q.conflicts.length ? r.rejected : r.solutions, q);
    }
    if (!accepted) r.stats.cuts++;
    return accepted;
  }
  const options = [...branchPaths(site, lav, stack)];
  const f = site.floor;
  for (const route of floorRoutes(wc.point, stack.point)) {
    for (let y = f.top - 5.75; y >= f.bottom + 2; y -= 0.5) {
      const main = attach(
        seed,
        wc,
        fromPoints([wc.point, ...pitch(route, y)]),
        stack,
        site.out.id,
      );
      if (!main || !submit(main, [stack, wc])) continue;
      for (const branch of lateralTrees(site, main, wc, lav)) {
        if (!submit(branch, site.sources)) continue;
        for (const { graph, dry } of vents(site, branch, stack))
          submit(graph, [...site.sources, dry]);
      }
      for (const { path, trap } of options) {
        const tree = attach(main, lav, path, stack, site.out.id, trap);
        if (tree) {
          // Only a fitting drain can be extended into a loop. Keep drain
          // candidates as diagnostics if every dry path fails.
          if (!submit(tree, site.sources)) continue;
          for (const { graph, dry } of vents(site, tree, stack))
            submit(graph, [...site.sources, dry]);
        }
      }
    }
  }
  const full = r.solutions.filter(
    (q) => !q.warnings.includes("Trap tee vent remains open"),
  );
  if (full.length)
    r.solutions.sort(
      (a, b) =>
        Number(a.warnings.includes("Trap tee vent remains open")) -
          Number(b.warnings.includes("Trap tee vent remains open")) ||
        compare(a, b),
    );
  if (!r.solutions.length) {
    for (const { path, trap } of options) {
      const tree = attach(seed, lav, path, stack, site.out.id, trap);
      if (tree) submit(tree, [stack, lav]);
    }
    if (!stop)
      r.notes.push(
        "No complete stack choice on this menu. Other routing families remain open.",
      );
  } else delete r.partial;
  r.stats.orders = orders.size;
  r.notes.push(
    "Synthetic 16″ centers · assumed stack, stud phase, nonbearing stud bores and open corners. Confirm chase, floor penetrations and vent route.",
  );
  return r;
}

// On a long closet leg the arriving fixture can meet a reducing wye
// before the closet tee. Work backwards from candidate stations, deriving
// every cut elevation from the actual host instead of a separate datum.
function* lateralTrees(site: Site, main: Tree, wc: Endpoint, lav: Endpoint) {
  const host = main.links.find((e) => e.run === wc.id && e.to === "@" + wc.id);
  if (!host || host.a.x !== host.b.x || host.a.z <= host.b.z) return;
  const toward = host.b.z - host.a.z;
  // 3″ #304, #601 3×3×1½ and #400. The actual sizes, stops and
  // clearances will still be re-evaluated in compile().
  const high = host.a.z - (5.5 + 5.1875) / Math.hypot(1, 1 / 48);
  const low = host.b.z + (2 + 4.53125) / Math.hypot(1, 1 / 48);
  if (high < low) return;
  const stations = [(low + high) / 2, low, high];
  for (const arm of arms(site, lav.point)) {
    const a = arm.at(-1)!;
    if (Math.abs(a.x - host.a.x) < 8) continue;
    for (const z of stations) {
      const x = host.a.x;
      const join = v(
        x,
        host.a.y + ((z - host.a.z) / toward) * (host.b.y - host.a.y),
        z,
      );
      for (const trim of [5.5, 7, 9]) {
        const first = v(x + Math.sign(a.x - x) * trim, 0, z + trim);
        const pivot = v(a.x, 0, first.z);
        if (span(a, pivot) < 8 || span(first, pivot) < 5) continue;
        const path = [join, first, pivot, a];
        const projected = pitch(path, 0)
          .map((p) => v(p.x, join.y - p.y, p.z))
          .reverse();
        if (projected[0].y + 3.437 > site.floor!.top + 1e-7) continue;
        yield append(
          main,
          lav,
          fromPoints([...arm, ...projected]),
          site.out.id,
          host,
          false,
          arm.length - 2,
        );
      }
    }
  }
}

export function customRoom(
  k: Variant,
  sidePhase: number,
  wcX: number,
  wcZ: number,
  lavStation: number,
  bores: boolean,
  overhead = false,
) {
  const s = bathroom(k, sidePhase);
  const wc = s.sources[1],
    lav = s.sources[2];
  wc.point.x = wcX;
  wc.point.z = wcZ;
  if (k === "side") lav.point.z = lavStation;
  else lav.point.x = lavStation;
  s.floor!.allowBores = bores;
  if (overhead) {
    const f = s.floor!,
      w = f.wall / 2;
    const point =
      k === "side"
        ? v(w, 60, lavStation)
        : v(lavStation, 60, k === "swap" ? w : f.depth - w);
    s.ventOut = { id: "Upper", point, axis: v(0, 1, 0), size: 1.5 };
  }
  return s;
}
