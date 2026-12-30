import { audit, type Mode } from "./audit";
import type { Job } from "./model";
import type { Limit, Plan } from "./search";

export function coverage(
  job: Job,
  limit: Limit,
  mode: Mode,
  plans: Plan[],
  finished: boolean,
  angular = false,
) {
  const a = audit(job, limit, mode, angular);
  const remaining = new Set(a.open.map((g) => JSON.stringify(g)));
  let contradiction = false;
  for (const p of plans)
    if (!remaining.delete(JSON.stringify(p.groups)) && a.complete)
      contradiction = true;
  const state = contradiction
    ? "disagreement"
    : !finished || !a.complete
      ? "incomplete"
      : !plans.length
        ? a.excluded
          ? "excluded"
          : "unresolved"
        : remaining.size
          ? "partial"
          : "accounted";
  const { open, ...counts } = a;
  return {
    ...counts,
    excluded: state === "excluded",
    state,
    unresolved: remaining.size,
    considered: open.length,
    examples: plans.length,
  };
}

export function explain(summary: ReturnType<typeof coverage>, k: number) {
  const { rejects: r, state, visited, unresolved, examples, mode } = summary;
  const target =
    mode === "center"
      ? "centered crossing"
      : mode === "allowance"
        ? "full allowance"
        : "physical clearance";
  const heading = {
    disagreement: "Checks disagree · unresolved",
    incomplete: "Stopped early · coverage incomplete",
    excluded: `Ruled out in this plane · ${target}`,
    unresolved: "No witness yet · still open",
    partial: `${unresolved} arrangements remain open`,
    accounted: "All arrangements accounted for",
  }[state];
  const scope = `Up to ${k} bends · ${target} · ${summary.angular ? "0° or ±22½° through the joists" : "straight across each joist"}.`;
  const ledger = `<div class="ledger">${[
    ["Assignments checked", visited],
    ["Fall too low", r.grade],
    ["Too short for fittings", r.length],
    ["Bore too small", r.bore],
    ["Cannot reach next station", r.shift],
    ["Reconstructed", examples],
  ]
    .map(([label, count]) => `<span>${label}</span><b>${count}</b>`)
    .join("")}</div>`;
  const caution =
    state === "excluded"
      ? "Different crossing angles, parts or more bends may work."
      : state === "incomplete"
        ? "The first few assignments cannot rule out a path."
        : "Openings and cuts only. Verify clearance around fittings separately.";
  return `<details ${state === "accounted" ? "" : "open"}><summary>${heading}</summary><p>${scope}</p>${ledger}<p>${caution}</p></details>`;
}
