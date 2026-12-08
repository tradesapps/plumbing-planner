import { buildMembers, misalignment } from "./framing";
import { activeRuns, buildParts, comparisonsFor, findCrossings, findHoles, slopeBudgets } from "./route";
import { evaluateRules } from "./rules";
import type { Analysis, Project } from "./types";
import { wcStackReport } from "./wc-stack";

export function analyze(project: Project): Analysis {
  const members = buildMembers(project);
  const built = activeRuns(project);
  const holes = findHoles(project, members, built.flatMap((run) => run.segments), built);
  for (const run of built) {
    const mine = holes.filter((hole) => hole.runId === run.spec.id && hole.memberKind !== "subfloor");
    const fails = mine.filter((hole) => hole.status === "fail").length;
    run.score.holes = mine.length;
    run.score.hardFails = fails;
    run.score.score = mine.length * 1000 + run.score.fittings * 10 + run.score.lengthIn * 0.01;
  }
  const crossings = findCrossings(project, built);
  const budgets = slopeBudgets(project, built, holes, crossings);
  const comparisons = comparisonsFor(project, members);
  const ghosts = comparisons.flatMap((comparison) => {
    const pick = comparison.options.find((option) => option.recommended && !option.manual);
    if (!pick) return [];
    return [{ runId: comparison.runId, label: pick.label, points: pick.points }];
  });
  const parts = buildParts(project, built);
  const rules = evaluateRules(project, { built, holes, budgets, crossings });
  const wcStack = wcStackReport(project);
  return {
    project,
    members,
    built,
    holes,
    crossings,
    budgets,
    comparisons,
    ghosts,
    parts,
    rules,
    wcStack,
    misalignment: misalignment(project),
  };
}
