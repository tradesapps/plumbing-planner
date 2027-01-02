import { bounds } from "./bounds";
import { len } from "../geom";
import { paths, vertical, unit } from "./geometry";
import type { Endpoint, Options, Report, Result, Site, Tree } from "./model";
import { append, blank, compile } from "./tree";
import { screen } from "./space";

export function compare(a: Result, b: Result) {
  return (
    a.conflicts.length - b.conflicts.length ||
    a.warnings.length - b.warnings.length ||
    a.pieces - b.pieces ||
    a.bores.length - b.bores.length ||
    Math.round(a.length * 1000) - Math.round(b.length * 1000) ||
    b.space - a.space
  );
}
export function begin(): Report {
  return {
    solutions: [],
    rejected: [],
    stats: {
      paths: 0,
      connections: 0,
      assemblies: 0,
      cuts: 0,
      budget: false,
      orders: 0,
      pruned: 0,
    },
    blocked: [],
    notes: [],
  };
}
export function signature(r: Result) {
  return (
    r.order +
    "|" +
    r.bends.map((b) => b.run + b.part).join(",") +
    "|" +
    r.joins.map((j) => j.sizes).join(",") +
    "|" +
    r.increasers.map((i) => i.run).join(",")
  );
}
export function retain(list: Result[], candidate: Result, max = 12) {
  const key = signature(candidate);
  const i = list.findIndex((r) => signature(r) === key);
  if (i >= 0 && compare(candidate, list[i]) >= 0) return;
  if (i >= 0) list.splice(i, 1);
  list.push(candidate);
  list.sort(compare);
  list.splice(max);
}
export function setup(site: Site) {
  const all = [...site.sources, site.out];
  if (
    site.sources.length < 1 ||
    site.sources.length > 5 ||
    !site.out.axis ||
    new Set(all.map((x) => x.id)).size !== all.length ||
    all.some(
      (p) =>
        !p.id ||
        !/^\w+$/.test(p.id) ||
        ![1.5, 2, 3, 4].includes(p.size) ||
        !Number.isFinite(len(p.point)) ||
        (p.axis && !(len(p.axis) > 1e-8 && Number.isFinite(len(p.axis)))),
    ) ||
    site.sources.some(
      (p) => p.dfu !== undefined && (!Number.isFinite(p.dfu) || p.dfu < 0),
    )
  )
    throw Error("Supply distinct terminals and an outlet direction");
}
type State = { tree: Tree; inputs: Endpoint[]; r: Result };
function key(s: State) {
  return s.r.order + "|" + s.r.bends.map((b) => b.part).join(",");
}
function shortlist(pool: State[], limit: number) {
  const byKey = new Map<string, State[]>();
  for (const s of pool.sort((x, y) => compare(x.r, y.r))) {
    const k = key(s);
    if (!byKey.has(k)) byKey.set(k, []);
    byKey.get(k)!.push(s);
  }
  const result: State[] = [];
  for (let i = 0; result.length < Math.min(pool.length, limit); i++)
    for (const group of byKey.values()) {
      if (group[i]) result.push(group[i]);
      if (result.length === limit) return result;
    }
  return result;
}
export function solve(site: Site, opts: Options = {}): Report {
  setup(site);
  const step = opts.step ?? 15,
    beam = opts.beam ?? 32,
    work = opts.work ?? 24000,
    turns = opts.maxBends ?? 3;
  if (
    ![step, beam, work, turns].every(Number.isFinite) ||
    step < 1 ||
    step > 90 ||
    !Number.isInteger(beam) ||
    beam < 1 ||
    !Number.isInteger(work) ||
    work < 1 ||
    turns < 0 ||
    turns > 3
  )
    throw Error("Invalid search limits");
  const report = begin(),
    { stats } = report,
    orders = new Set<string>();
  const { out, sources } = site;
  let pool: State[] = [];
  let depth = 0;
  function accept(tree: Tree, inputs: Endpoint[]) {
    if (stats.paths >= work) {
      stats.budget = true;
      return;
    }
    stats.paths++;
    let best: Result | undefined;
    let good = false;
    for (const r of compile(site, tree, inputs)) {
      stats.assemblies++;
      if (r.conflicts.length) {
        if (inputs.length === sources.length) {
          screen(site, r);
          retain(report.rejected, r);
        }
        continue;
      }
      screen(site, r);
      if (!best || compare(r, best) < 0) best = r;
      if (inputs.length === sources.length) {
        orders.add(r.order);
        retain(r.conflicts.length ? report.rejected : report.solutions, r);
      }
      if (!r.conflicts.length) good = true;
    }
    if (!best) {
      stats.cuts++;
      return;
    }
    if (!good) return;
    stats.connections++;
    if (inputs.length < sources.length) {
      if (
        inputs.length > depth ||
        (inputs.length === depth &&
          report.partial &&
          compare(best, report.partial) < 0)
      ) {
        depth = inputs.length;
        report.partial = best;
      }
      pool.push({ tree, inputs, r: best });
    }
  }
  const seed = blank();
  for (const p of sources)
    if (!p.vent) {
      for (const n of [0, 1, 2, 3] as const) {
        if (n > turns || stats.budget) break;
        for (const path of paths(
          p,
          { end: out.point, axis: out.axis! },
          n,
          step,
          site.extraGap,
          site.nominalPitch,
        )) {
          accept(append(seed, p, path, out.id), [p]);
          if (stats.budget) break;
        }
      }
    }
  for (
    let level = 1;
    level < sources.length && pool.length && !stats.budget;
    level++
  ) {
    const states = shortlist(pool, beam);
    stats.pruned += pool.length - states.length;
    pool = [];
    const cap = Math.ceil(
      stats.paths + (work - stats.paths) / (sources.length - level),
    );
    pathsAtLevel: for (const n of [0, 1, 2] as const) {
      if (n > turns || stats.budget) break;
      for (const { tree, inputs } of states) {
        if (stats.budget) break;
        for (const p of sources) {
          if (inputs.includes(p) || stats.budget) continue;
          if (
            !p.axis &&
            n > 0 &&
            report.solutions.some((r) => !r.warnings.length && !r.bends.length)
          ) {
            stats.pruned++;
            continue;
          }
          for (const host of tree.links) {
            if (stats.budget || sources.find((s) => s.id === host.run)?.vent)
              continue;
            const w = unit(host.a, host.b);
            for (const angle of vertical(w) ? [90, 45] : [45]) {
              if (p.vent && angle !== 90) continue;
              const target = {
                end: host.a,
                host,
                axis: w,
                angle,
                hostReach: p.size * 0.75,
              };
              for (const path of paths(
                p,
                target,
                n,
                step,
                site.extraGap,
                site.nominalPitch,
              )) {
                if (stats.paths >= cap && level + 1 < sources.length) {
                  stats.pruned++;
                  break pathsAtLevel;
                }
                accept(append(tree, p, path, out.id, host, angle === 90), [
                  ...inputs,
                  p,
                ]);
                if (stats.budget) break;
              }
            }
          }
        }
      }
    }
  }
  stats.orders = orders.size;
  bounds(site, report);
  if (report.solutions.length) delete report.partial;
  if (!report.solutions.length)
    report.notes.push(
      "No complete choice found in the sampled families. Other layouts remain open.",
    );
  if (stats.budget || stats.pruned)
    report.notes.push("Bounded search · some placements were left unexplored.");
  return report;
}
