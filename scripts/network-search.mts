// Run with npx vite-node scripts/network-search.mts
import { readFileSync } from "node:fs";
import { buildJobProject, type JobInput } from "../src/job";
import { analyze } from "../src/analyze";
import { collectProblems } from "../src/problems";
import { parseFeet } from "../src/units";

// Add each outlet to an existing group or open a new one, once per partition.
function* partitions(ids: string[], groups: string[][] = []): Generator<string[][]> {
  if (!ids.length) {
    yield groups;
    return;
  }
  const [id, ...rest] = ids;
  for (const group of groups) {
    yield* partitions(rest, groups.map(g => g === group ? [...g, id] : g));
  }
  yield* partitions(rest, [...groups, [id]]);
}

const bath: JobInput = JSON.parse(readFileSync("tests/fixtures/thomas-bathroom-2026-12-08.json", "utf8")).job;
const wall = bath.fixtures.filter(f => f.outlet === "wall").map(f => f.id);
function shift(value: string, inches: number) {
  const feet = parseFeet(value);
  if (feet === null) throw Error(value);
  return (feet * 12 + inches) + '"';
}

function evaluate(grid: number, dx: number, groups?: string[][]) {
  const job = structuredClone(bath);
  job.joistOffset = shift(job.joistOffset, grid);
  job.drainX = shift(job.drainX, dx);
  for (const group of groups ?? []) {
    for (const id of group) {
      job.fixtures.find(f => f.id === id)!.shareRiser = group.length === 1 ? "none" : group[0];
    }
  }
  const result = buildJobProject(job);
  if (!result.ok) throw Error(JSON.stringify(result.errors));
  const analysis = analyze(result.project);
  const problems = collectProblems(result.project, analysis, result.problems);
  const failures = problems.filter(p => p.severity === "fail");
  return {grid, dx, groups: groups ?? "saved", failures: failures.length,
    other: problems.length - failures.length, messages: problems.map(p => p.message)};
}

for (const grid of [-1, 0, 1]) {
  const baseline = evaluate(grid, 0);
  const candidates = [...partitions(wall)].flatMap(groups =>
    Array.from({length: 13}, (_, i) => evaluate(grid, i - 6, groups)));
  const ranked = [baseline, ...candidates].sort((a,b) =>
    a.failures - b.failures || a.other - b.other || Math.abs(a.dx) - Math.abs(b.dx));
  console.log(JSON.stringify({baseline, best: ranked[0], candidates}));
}
