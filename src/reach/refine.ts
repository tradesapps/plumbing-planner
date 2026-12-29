import { type Target } from "./model";
import { boundHeading, type Arc, type Coverage } from "./heading-bounds";
import { fitEnds } from "./ends";
import { families, headings, rankFits, type HeadingReport } from "./headings";
import type { Session } from "./session";

export type Band = Arc & { state: Coverage };
export type Refined = HeadingReport & {
  refinement: {
    status: "locked" | "budget_exhausted" | "bounded" | "unresolved";
    examined: number;
    budget: number;
    bands: Band[];
    openDegrees: number;
  };
};
export function refine(
  s: Session,
  t: Target,
  step = 1,
  budget = 8192,
): Refined {
  if (!Number.isInteger(budget) || budget < 0 || budget > 50000)
    throw Error("Choose an integer interval budget from 0 to 50000.");
  const base = headings(s, t, step);
  const queue: Arc[] = [],
    leaves: Band[] = [];
  if (base.coverage !== "locked")
    for (let lo = -180; lo < 180; lo += 5)
      for (const angle of families) queue.push({ angle, lo, hi: lo + 5 });
  let examined = 0;
  const known = new Set(base.choices.map((c) => c.angle + "/" + c.pose.trap));
  // Breadth first preserves both families if a budget interrupts the pass.
  while (examined < queue.length && examined < budget) {
    const arc = queue[examined++],
      { angle, lo, hi } = arc;
    const mid = (lo + hi) / 2;
    const state = boundHeading(t, arc);
    if (state === "open" && hi - lo > 0.001) {
      queue.push({ angle, lo, hi: mid }, { angle, lo: mid, hi });
      continue;
    }
    if (state !== "outside" && !known.has(angle + "/" + mid)) {
      const got = fitEnds({ ...s, pose: { ...s.pose, trap: mid } }, t, angle);
      if ("pose" in got) base.choices.push(got);
      else if (state === "interior") {
        leaves.push({ ...arc, state: "open" });
        continue;
      }
    }
    leaves.push({ ...arc, state });
  }
  for (const arc of queue.slice(examined))
    leaves.push({ ...arc, state: "open" });
  // Keep a lossless partition of the original two turns, including work
  // never examined. Independent point solutions can sit in open arcs.
  leaves.sort((a, b) => b.angle - a.angle || a.lo - b.lo);
  const bands: Band[] = [];
  for (const arc of leaves) {
    const prev = bands.at(-1);
    if (
      prev &&
      prev.angle === arc.angle &&
      prev.state === arc.state &&
      prev.hi === arc.lo
    )
      prev.hi = arc.hi;
    else bands.push(arc);
  }
  const openDegrees = bands.reduce(
    (n, a) => n + (a.state === "open" ? a.hi - a.lo : 0),
    0,
  );
  const status =
    base.coverage === "locked"
      ? "locked"
      : examined < queue.length
        ? "budget_exhausted"
        : openDegrees > 0
          ? "unresolved"
          : "bounded";
  rankFits(base.choices, s.pose.trap!);
  return {
    ...base,
    refinement: { status, examined, budget, bands, openDegrees },
  };
}
