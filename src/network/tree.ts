import { angleDeg, dist, sub, norm } from "../geom";
import { sizeTree, type Size, type Link } from "../forecast/junction-sizes";
import { sizeRow } from "../data/fittings";
import { hubDepth } from "../route-fit";
import { drainPath, conditionalDrainPath } from "../grade";
import { along, bendInfo, vertical, type Path } from "./geometry";
import type { Corner, Site, Endpoint, Result, Tree } from "./model";

export const blank = (): Tree => ({ links: [], joints: [], corners: [] });
export function append(
  tree: Tree,
  source: Endpoint,
  path: Path,
  out: string,
  host?: Link,
  tee = false,
  trap = -1,
): Tree {
  const p = path.points;
  if (p.length !== path.angles.length + 2) throw Error("Missing turn data");
  const corners = path.angles.map((angle, i) => ({
    angle,
    at: p[i + 1],
    run: source.id,
    id: "~" + source.id + ":" + i,
    trap: i === trap,
  }));
  const end = host ? "@" + source.id : out;
  const ids = [source.id, ...corners.map((c) => c.id), end];
  const links = p.slice(1).map((b, i) => ({
    a: p[i],
    b,
    from: ids[i],
    to: ids[i + 1],
    run: source.id,
  }));
  const joints = [...tree.joints];
  if (host) {
    const point = p[p.length - 1];
    links.push(
      { ...host, b: point, to: end },
      { ...host, a: point, from: end },
    );
    joints.push({
      point,
      parent: host.run,
      child: source.id,
      inverted: tee && source.vent,
      tee,
    });
  }
  return {
    corners: [...tree.corners, ...corners],
    links: [...tree.links.filter((l) => l !== host), ...links],
    joints,
  };
}

function fitting(c: Corner, size: Size, p: Endpoint, down = false) {
  if (c.trap) {
    const tee = sizeRow("san-tee", String(size), "ABS")!;
    return {
      part: "400",
      before: tee.branch! + hubDepth[size],
      after: tee.branch! + hubDepth[size],
    };
  }
  if (p.vent && c.angle === 90 && size < 4) {
    const row = sizeRow("vent-ell", String(size), "ABS")!;
    const reach = row.centerToEnd! + hubDepth[size];
    return { part: row.note.part, before: reach, after: reach };
  }
  const bend = bendInfo(size, c.angle, down || p.vent);
  return { part: bend.part, before: bend.reach, after: bend.reach };
}

export function* compile(
  site: Site,
  tree: Tree,
  subset = site.sources,
): Generator<Result> {
  const ports = new Map(subset.map((p) => [p.id, p]));
  const corners = new Map(tree.corners.map((c) => [c.id, c]));
  const loads = Object.fromEntries(subset.map((p) => [p.id, p.dfu ?? 0]));
  const sizing = { loads, largerOutlets: site.extraOutlets };
  const falls = (c: Corner) => {
    const e = tree.links.find((e) => e.from === c.id)!;
    return vertical(norm(sub(e.b, e.a))) && e.b.y < e.a.y;
  };
  const getCorner = (id: string, size: Size) => {
    const c = corners.get(id);
    return c ? fitting(c, size, ports.get(c.run)!, falls(c)) : undefined;
  };
  // Check directional evidence after graph insertion, including every cut
  // crossing a junction. A straight chord can't stand in for a required turn.
  const base: string[] = [];
  const input = (id: string, run: string) =>
    tree.links.find((e) => e.to === id && e.run === run)!;
  const output = (id: string) => tree.links.find((e) => e.from === id)!;
  const dir = (e: Link) => norm(sub(e.b, e.a));
  if (tree.links.some((e) => !(dist(e.a, e.b) > 1e-6))) return;
  for (const p of subset) {
    const e = output(p.id);
    if (!e || dist(e.a, p.point) > 1e-7 || (p.axis && !along(p.axis, dir(e))))
      return;
    if (p.dfu === undefined && !p.vent)
      base.push("Loads unknown · geometry only");
    if (p.vent)
      base.push(
        p.fixture === "vent"
          ? "Check vent tie-in and flood rim"
          : "Vent walk only · confirm service, rim and drainage",
      );
  }
  const last = tree.links.find((e) => e.to === site.out.id);
  if (
    !last ||
    dist(last.b, site.out.point) > 1e-7 ||
    (site.out.axis && !along(site.out.axis, dir(last)))
  )
    return;
  for (const c of tree.corners) {
    const a = dir(input(c.id, c.run)),
      b = dir(output(c.id));
    const error = Math.abs(angleDeg(a, b) - c.angle);
    if (error > 1e-5) {
      if (!(site.floor || site.nominalPitch) || error > 1.194) return;
      base.push("Nominal turn only · check actual port angles");
    }
  }
  for (const j of tree.joints) {
    const id = "@" + j.child,
      run = dir(output(id)),
      lateral = dir(input(id, j.child));
    if (!along(run, dir(input(id, j.parent)))) return;
    if (j.tee && (!vertical(run) || run.y > 0)) return;
    const err = Math.abs(angleDeg(lateral, run) - (j.tee ? 90 : 45));
    if (err > 1e-5) {
      if (!(site.floor || site.nominalPitch) || err > 1.194) return;
      base.push("Nominal junction angle · verify socket pitch");
    }
    if (ports.get(j.parent)?.vent) return;
  }
  for (const built of sizeTree(
    tree.links,
    tree.joints,
    subset,
    site.out,
    sizing,
    getCorner,
  )) {
    if (built.increasers.some((i) => ports.get(i.run)?.vent)) continue;
    const warnings = base.slice(),
      conflicts: string[] = [];
    const legs = built.edges.map((e) => {
      const vent = !!ports.get(e.run)?.vent;
      const h = Math.hypot(e.b.x - e.a.x, e.b.z - e.a.z);
      if (
        vent &&
        ports.get(e.run)?.fixture === "vent" &&
        (!drainPath([e.b, e.a], 0.25).ok ||
          (h > 1e-7 && e.a.y < (site.rim ?? 36) + 6))
      )
        conflicts.push("Vent cannot drain back above the rim");
      if (!vent && !drainPath([e.a, e.b], 0.25).ok) {
        if (
          site.allowEighth &&
          conditionalDrainPath([e.a, e.b], 0.25, e.size, "upc-wa")?.ok
        )
          warnings.push("4″ at ⅛″/ft needs local approval");
        else conflicts.push(e.from + " → " + e.to + " lacks fall");
      }
      return {
        ...e,
        vent,
        grade: h > 1e-8 ? (12 * (e.a.y - e.b.y)) / h : null,
        feeds: [] as string[],
        exposed: dist(e.a, e.b) - e.start - e.end,
      };
    });
    const next = new Map(legs.map((e) => [e.from, e]));
    const order: string[] = [];
    for (const p of subset) {
      let id = p.id;
      const route = [];
      while (id !== site.out.id) {
        const e = next.get(id)!;
        if (!e || route.length > legs.length) throw Error("Broken path");
        if (!p.vent && p.fixture !== "stack") e.feeds.push(p.id);
        id = e.to;
        route.push(id);
      }
      order.push(
        p.id +
          "→" +
          route
            .filter((s) => !s.startsWith("~") && !s.startsWith("@@"))
            .join("→"),
      );
    }
    const bends = tree.corners.map((c) => {
      const size = next.get(c.id)!.size;
      return {
        ...c,
        size,
        part: fitting(c, size, ports.get(c.run)!, falls(c)).part,
      };
    });
    for (const b of bends) {
      if (b.part === "304" && b.run !== "Stack") {
        const d = dir(input(b.id, b.run));
        if (!vertical(d) && !vertical(dir(output(b.id))))
          warnings.push("Verify long sweep on horizontal turn");
      }
    }
    const length = legs.reduce((t, e) => t + dist(e.a, e.b), 0);
    const pieces = bends.length + built.increasers.length + built.joins.length;
    yield {
      ...built,
      bends,
      legs,
      length,
      pieces,
      order: order.sort().join(" · "),
      warnings: [...new Set(warnings)],
      conflicts,
      bores: [],
      shells: [],
      strokes: [],
      cutLength: legs.reduce(
        (n, l) =>
          n +
          l.exposed +
          hubDepth[l.size] * ((l.start > 0 ? 1 : 0) + (l.end > 0 ? 1 : 0)),
        0,
      ),
      space: Math.min(...legs.map((l) => l.exposed)),
    };
  }
}
