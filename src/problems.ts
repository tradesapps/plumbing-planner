import type { Analysis, PlannerProblem, Project } from "./types";

/** Turn route failures, rule failures, and crossings into the list the screen shows. */
export function collectProblems(project: Project, analysis: Analysis, extras: PlannerProblem[] = []): PlannerProblem[] {
  const problems: PlannerProblem[] = [...extras];
  for (const rule of analysis.rules) {
    if (rule.status !== "fail") continue;
    const hole = analysis.holes.find((item) => item.id === rule.subjectId);
    const subject = hole?.runId ?? rule.subjectId;
    const located = locate(project, subject);
    const detail = hole ? `${located.name}: ${hole.memberLabel}. ${hole.notes[0] ?? rule.explanation}` : rule.explanation;
    problems.push({
      id: `rule:${rule.ruleId}:${rule.subjectId}`,
      severity: "fail",
      message: detail,
      fixtureId: located.fixtureId,
      sectionId: located.sectionId,
    });
  }
  for (const crossing of analysis.crossings) {
    if (crossing.status === "pass") continue;
    const a = locate(project, crossing.aRunId);
    const b = locate(project, crossing.bRunId);
    problems.push({
      id: `cross:${crossing.id}`,
      severity: crossing.status === "fail" ? "fail" : "warn",
      message:
        crossing.status === "fail"
          ? `${a.name} crosses ${b.name}. ${crossing.note}`
          : `${a.name} passes close to ${b.name}. ${crossing.note}`,
      fixtureId: a.fixtureId ?? b.fixtureId,
      sectionId: "fixtures",
    });
  }
  return dedupe(problems);
}

function locate(project: Project, subjectId: string): { name: string; fixtureId?: string; sectionId?: PlannerProblem["sectionId"] } {
  const fixture = project.fixtures.find(
    (item) => item.id === subjectId || item.drainRunId === subjectId || item.ventRunId === subjectId,
  );
  if (fixture) return { name: fixture.name, fixtureId: fixture.id, sectionId: "fixtures" };
  if (subjectId === "main-drain") return { name: "Main drain", sectionId: "drain" };
  if (subjectId === "air-stack" || subjectId === "stack") return { name: "Air stack", sectionId: "vent" };
  return { name: subjectId, sectionId: "job" };
}

function dedupe(problems: PlannerProblem[]): PlannerProblem[] {
  const seen = new Set<string>();
  const kept: PlannerProblem[] = [];
  for (const problem of problems) {
    if (seen.has(problem.message)) continue;
    seen.add(problem.message);
    kept.push(problem);
  }
  return kept;
}
