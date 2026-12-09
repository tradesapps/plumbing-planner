import { pipeThroughSmallHole } from "./openings";
import type { Analysis, PlannerProblem, Project } from "./types";

/** Turn route failures, rule failures, deviations, and crossings into the list the screen shows. */
export function collectProblems(project: Project, analysis: Analysis, extras: PlannerProblem[] = []): PlannerProblem[] {
  const strict = project.constraints?.strictUpc === true;
  const problems: PlannerProblem[] = [...extras, ...(project.deviations ?? [])].map((problem) =>
    problem.severity === "deviation" && strict ? { ...problem, severity: "fail" as const } : problem,
  );
  for (const rule of analysis.rules) {
    if (rule.status !== "fail" && rule.status !== "deviation") continue;
    const hole = analysis.holes.find((item) => item.id === rule.subjectId);
    const subject = hole?.runId ?? rule.subjectId;
    const located = locate(project, subject);
    const note =
      hole?.notes.find((line) => line.includes("another hole")) ??
      hole?.notes.find((line) => /Hole /.test(line)) ??
      hole?.notes[0];
    const detail = hole ? `${located.name}: ${hole.memberLabel}. ${note ?? rule.explanation}` : rule.explanation;
    const deviation = rule.status === "deviation" && !strict;
    problems.push({
      id: `rule:${rule.ruleId}:${rule.subjectId}`,
      severity: deviation ? "deviation" : "fail",
      message: detail,
      fixtureId: located.fixtureId,
      sectionId: located.sectionId,
    });
  }
  problems.push(...pipeThroughSmallHole(project));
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
  return dedupe(collapseIssues(project, problems));
}

/** One flat vent is one red, with the length of the low run. Repeated copies of that same miss are the same issue. */
function collapseIssues(project: Project, problems: PlannerProblem[]): PlannerProblem[] {
  const ventRise = /flat in the joists|horizontally in the joists|turns horizontal|45° climb|not laid flat|below 6" over the flood rim|below the underside of the subfloor/;
  const seen = new Set<string>();
  const kept: PlannerProblem[] = [];
  for (const problem of problems) {
    if (problem.severity === "fail" && problem.message.includes("another hole in the same joist")) {
      const member = /joist \d+/.exec(problem.message)?.[0] ?? problem.message;
      const key = `close-hole:${member}`;
      if (seen.has(key)) continue;
      seen.add(key);
      kept.push(problem);
      continue;
    }
    if (problem.severity !== "fail" || !ventRise.test(problem.message)) {
      kept.push(problem);
      continue;
    }
    const key = `vent-rise:${problem.fixtureId ?? problem.message.slice(0, 48)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const length = lowVentLength(project, problem.fixtureId);
    const message = length > 0.5 && !/low run is/.test(problem.message) ? `${problem.message} The low run is ${length.toFixed(1)}" long.` : problem.message;
    kept.push({ ...problem, message });
  }
  return kept;
}

function lowVentLength(project: Project, fixtureId: string | undefined): number {
  const fixture = project.fixtures.find((item) => item.id === fixtureId);
  const run = project.runs.find((item) => item.id === fixture?.ventRunId);
  if (!fixture || !run) return 0;
  const rim = fixture.floodRimIn + 6;
  let length = 0;
  for (let i = 1; i < run.points.length; i++) {
    const a = run.points[i - 1];
    const b = run.points[i];
    const plan = Math.hypot(b.x - a.x, b.z - a.z);
    const rise = Math.abs(b.y - a.y);
    const steep = rise > 0.4 && rise + 0.15 >= plan;
    if (!steep && plan >= rise && Math.min(a.y, b.y) < rim - 0.15) length += Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
  }
  return length;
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
