import { inspect, survey, type Survey, type Candidate } from "./search";
import { names, type Id } from "../wall/model";
import { openingLimit } from "./threshold";
import { verify } from "./proof";
import { replay } from "./replay";

// Hand off inputs and endpoints. Do not require a viewer, mesh or trusted
// cached answer. The inspected grade can be different from the best grade.
export function record(s: Survey, r: Candidate) {
  const ends = {} as Parameters<typeof replay>[1];
  for (const { id, size, a, z } of r.model.parts)
    ends[id] = { size, a: a.clone(), z: z.clone() };
  return {
    schema: "reach-study-1",
    units: "in",
    site: s.s,
    budget: s.budget,
    gradeWindow: s.window,
    proof: s.proof,
    openingOnly: {
      physical: openingLimit(s.s, false),
      withAllowance: openingLimit(s.s),
    },
    answer: s.answer,
    selected: { grade: r.grade, station: r.station, ends, status: r.status },
    probes: s.samples.map(({ station, grade, margin, status }) => ({
      station,
      grade,
      margin,
      status,
    })),
    limits:
      "Single unpinned rigid pattern, free terminal axes except where stated. Recompute from site and ends. No authorization for installation.",
  };
}
export function audit(x: ReturnType<typeof record>) {
  if (
    !x ||
    x.schema !== "reach-study-1" ||
    x.units !== "in" ||
    !Number.isInteger(x.budget)
  )
    throw Error("Expected reach-study-1 in inches");
  const s = survey(x.site, x.budget);
  if (
    x.answer !== s.answer ||
    (x.proof?.scope ?? null) !== (s.proof?.scope ?? null) ||
    (x.proof && !verify(x.site, x.proof))
  )
    throw Error("Unverified search claim");
  const { grade, station, ends, status } = x.selected;
  const independent = replay(x.site, ends);
  const r = inspect(x.site, grade, station);
  for (const id of Object.keys(names) as Id[]) {
    const p = r.model.pipe[id],
      q = ends[id];
    if (
      q.size !== p.size ||
      p.a.distanceTo(q.a) > 1e-9 ||
      p.z.distanceTo(q.z) > 1e-9
    )
      throw Error("Changed pipe " + id);
  }
  if (status !== r.status || (status === "fit" && !independent.ok))
    throw Error("Unverified selected route");
  return {
    answer: s.answer,
    selected: r.status,
    grade,
    station,
    independent,
    air: r.air,
    allowance: r.margin,
    proof: s.proof?.scope ?? null,
    gradeBands: s.proof?.cover.length ?? 0,
    probeCount: s.samples.length,
    fits: s.candidates.length,
    allowanceOnly: s.near.length,
  };
}
