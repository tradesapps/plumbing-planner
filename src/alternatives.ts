import { analyze } from "./analyze";
import { buildJobProject, type JobInput } from "./job";
import { scoreProject } from "./moves";
import { collectProblems } from "./problems";
import type { LayoutFacts, PlannerProblem, Project, RouteOptions } from "./types";

export interface LayoutChoice {
  id: string;
  summary: string;
  signature: string;
  red: number;
  amber: number;
  cost: number;
  project: Project;
  problems: PlannerProblem[];
}

const OPTIONS: { id: string; options?: RouteOptions }[] = [
  { id: "best" },
  { id: "separate", options: { shareDrains: false } },
  { id: "tub-wall", options: { tubHeading: "wall" } },
  { id: "tub-main", options: { tubHeading: "main" } },
  { id: "ceiling-vents", options: { ventRise: "ceiling" } },
  { id: "flush-cleanout", options: { cleanout: "stub" } },
];

/** The best route, then up to three cheaper layouts whose structure actually differs. */
export function exploreLayouts(job: JobInput): LayoutChoice[] {
  const built: LayoutChoice[] = [];
  for (const option of OPTIONS) {
    const next: JobInput = { ...job, fixtures: job.fixtures.map((fixture) => ({ ...fixture })), constraints: { ...job.constraints }, routeOptions: option.options };
    const result = buildJobProject(next);
    if (!result.ok) continue;
    const analysis = analyze(result.project);
    const problems = collectProblems(result.project, analysis, result.problems);
    const facts = layoutFacts(result.project);
    result.project.layout = facts;
    const red = problems.filter((problem) => problem.severity === "fail").length;
    const amber = problems.filter((problem) => problem.severity === "deviation").length;
    built.push({
      id: option.id,
      summary: facts.summary,
      signature: facts.signature,
      red,
      amber,
      cost: scoreProject(result.project, problems),
      project: result.project,
      problems,
    });
  }
  const rank = (choice: LayoutChoice) => choice.red * 1e9 + choice.cost;
  const primary = built.find((choice) => choice.id === "best") ?? built[0];
  const rest = built
    .filter((choice) => choice !== primary && choice.signature !== primary?.signature)
    .sort((a, b) => rank(a) - rank(b) || a.amber - b.amber);
  const kept: LayoutChoice[] = [];
  const seen = new Set<string>(primary ? [primary.signature] : []);
  if (primary) kept.push(primary);
  for (const choice of rest) {
    if (seen.has(choice.signature)) continue;
    if (choice.red > 0 && kept.filter((item) => item.red === 0).length < 3 && rest.some((item) => item.red === 0 && !seen.has(item.signature))) continue;
    seen.add(choice.signature);
    kept.push(choice);
    if (kept.length === 4) break;
  }
  return kept;
}

export function layoutFacts(project: Project): LayoutFacts {
  const sharedRun = project.runs.find((run) => run.name === "Shared drain");
  const onShared = project.fixtures.filter((fixture) => {
    const drain = project.runs.find((run) => run.id === fixture.drainRunId);
    if (!drain) return false;
    if (sharedRun && drain.points.some((point) => sharedRun.points.some((other) => Math.hypot(point.x - other.x, point.y - other.y, point.z - other.z) < 1.2))) return true;
    return false;
  });
  const shared = onShared.length >= 2 ? onShared.map((fixture) => fixture.name).join(" + ") : "each fixture on its own drain";
  const drops = new Set<string>();
  for (const run of project.runs) {
    if (run.service !== "drain" || run.id === "main-drain" || run.id.includes("cleanout")) continue;
    for (let i = 1; i < run.points.length; i++) {
      const drop = Math.abs(run.points[i].x - run.points[i - 1].x) < 0.4 && Math.abs(run.points[i].z - run.points[i - 1].z) < 0.4;
      if (!drop || run.points[i].y > -1 || run.points[i - 1].y < 0) continue;
      drops.add(`${Math.round(run.points[i].x)}"`);
    }
  }
  const drop = drops.size ? `drops at x ${[...drops].join(", ")}` : "no floor drop";
  const byVent = new Map<string, string[]>();
  for (const fixture of project.fixtures) {
    if (!fixture.ventRunId) continue;
    const names = byVent.get(fixture.ventRunId) ?? [];
    names.push(fixture.id);
    byVent.set(fixture.ventRunId, names);
  }
  const wet = project.fixtures
    .filter((fixture) => {
      if (!fixture.ventRunId) return true;
      const sharing = byVent.get(fixture.ventRunId) ?? [];
      return sharing.length > 1 && !fixture.ventRunId.includes(fixture.id);
    })
    .map((fixture) => fixture.kind.replaceAll("-", " "));
  const wetVent = wet.length ? `${wet.join(" and ")} wet-vented` : "each fixture dry-vented";
  const risers = project.runs
    .filter((run) => run.service === "vent" && run.id !== "air-stack" && run.points.length > 1 && Math.abs(run.points[1].y - run.points[0].y) > 12)
    .map((run) => `${Math.round(run.points[0].x)}"`);
  const riserText = risers.length ? `vent risers at x ${[...new Set(risers)].join(", ")}` : "no separate vent riser";
  const tubHeading = project.routeChoices?.tubHeading ?? "no tub";
  const cleanout = project.routeChoices?.cleanout === "riser" ? "extended cleanout riser" : "flush cleanout";
  const summary = `${shared}; ${drop}; ${wetVent}; ${riserText}; tub heads ${tubHeading}; ${cleanout}`;
  const signature = [shared, drop, wetVent, riserText, tubHeading, cleanout].join("|");
  return { signature, summary, shared, drop, wetVent, risers: riserText, tubHeading, cleanout };
}
