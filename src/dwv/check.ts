import { analyze } from "../analyze";
import { buildJobProject, type JobInput } from "../job";
import { connectedCount, evaluateDwv, tally } from "./rules";

export interface CheckRow {
  variant: string;
  router: string;
  red: number;
  amber: number;
  connected: string;
  failures: string;
  collisions: number;
  /** Elbows added for a square bore, and bays too short to hold them. */
  square: string[];
  /** Why a fixture has no drain. Empty when every fixture is connected. */
  reasons: string[];
}

/** Both routers on each case. Variants are added beside Thomas's fixture. */
export function checkCases(cases: { name: string; job: JobInput }[]): CheckRow[] {
  const rows: CheckRow[] = [];
  for (const item of cases) {
    for (const router of ["lane", "classic"] as const) {
      const job = structuredClone(item.job);
      job.router = router;
      rows.push(checkOne(item.name, router, job));
    }
  }
  return rows;
}

export function checkOne(variant: string, router: string, job: JobInput): CheckRow {
  const built = buildJobProject(job);
  if (!built.ok) {
    return {
      variant,
      router,
      red: built.problems.filter((problem) => problem.severity === "fail").length || 1,
      amber: 0,
      connected: "0/0",
      failures: built.errors.map((error) => error.message).join("; ") || "did not build",
      collisions: 0,
      square: [],
      reasons: built.errors.map((error) => error.message),
    };
  }
  const analysis = analyze(built.project);
  const report = evaluateDwv(built.project, analysis);
  const counts = tally(report.hits);
  const fixtures = connectedCount(built.project, report.hits);
  const short = fixtures.connected < fixtures.total;
  const failures = short && !counts.failures.includes("dwv.connected") ? [...counts.failures, "dwv.connected"] : counts.failures;
  const reasons = [
    ...new Set([
      ...(built.project.lane?.broken ?? []),
      ...built.problems.filter((problem) => problem.severity === "fail").map((problem) => problem.message),
    ]),
  ];
  return {
    variant,
    router,
    red: counts.red + (short && !counts.failures.includes("dwv.fixture-path") ? 1 : 0),
    amber: counts.amber,
    connected: `${fixtures.connected}/${fixtures.total}`,
    failures: failures.join(", ") || "—",
    collisions: counts.collisions,
    square: built.project.routeChoices?.square ?? [],
    reasons: short ? reasons : [],
  };
}

export function formatTable(rows: CheckRow[]): string {
  const header = ["variant", "router", "red", "amber", "connected", "collisions", "rule failures"];
  const body = rows.map((row) => [row.variant, row.router, String(row.red), String(row.amber), row.connected, String(row.collisions), row.failures]);
  const width = header.map((cell, index) => Math.max(cell.length, ...body.map((line) => line[index].length)));
  const line = (cells: string[]) => cells.map((cell, index) => cell.padEnd(width[index])).join("  ");
  return [line(header), ...body.map(line)].join("\n");
}

