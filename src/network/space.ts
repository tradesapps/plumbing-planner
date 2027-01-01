import { PIPE_OD } from "../data/fittings";
import { segmentProximity } from "../geom";
import type { Result, Site } from "./model";
export function screen(_site: Site, r: Result) {
  for (const [i, a] of r.legs.entries())
    for (const b of r.legs.slice(i + 1)) {
      if ([a.from, a.to].some((k) => k === b.from || k === b.to)) continue;
      if (
        segmentProximity(a.a, a.b, b.a, b.b).gap <
        (PIPE_OD[a.size] + PIPE_OD[b.size]) / 2 - 1e-7
      )
        r.conflicts.push("Pipe collision " + a.from + " / " + b.from);
    }
}
