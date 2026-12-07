import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { analyze } from "../src/analyze";
import { disconnectedSegments } from "../src/fixture-route";
import { angleDeg, dot, norm, sub } from "../src/geom";
import { buildJobProject, type JobInput } from "../src/job";
import { platePenetrations } from "../src/openings";
import type { Vec3 } from "../src/types";

function thomasJob(): JobInput {
  return JSON.parse(readFileSync(new URL("./fixtures/thomas-job.json", import.meta.url), "utf8")) as JobInput;
}

function touches(a: Vec3[], b: Vec3[]): boolean {
  return a.some((point) => b.some((other) => Math.hypot(point.x - other.x, point.y - other.y, point.z - other.z) < 0.8));
}

/** First trap in the run: the outlet leg continues into the next pipe, not back at the inlet. */
function trapPointsOnward(points: Vec3[]): boolean {
  for (let i = 1; i < points.length - 1; i++) {
    if (points[i].y > points[i - 1].y - 0.4) continue;
    let bottom = i;
    while (bottom + 1 < points.length && points[bottom + 1].y <= points[bottom].y + 0.15) bottom += 1;
    if (bottom + 1 >= points.length || points[bottom + 1].y < points[bottom].y + 1) continue;
    const toward = sub(points[bottom + 1], points[i - 1]);
    const next = points[bottom + 2] ?? points[bottom + 1];
    return dot(toward, sub(next, points[bottom + 1])) > 0;
  }
  return false;
}

function connected(projectRuns: { id: string; points: Vec3[] }[], seeds: string[]): string[] {
  const runs = projectRuns.filter((run) => run.id !== "main-drain" && run.id !== "air-stack");
  const selected = new Set(runs.filter((run) => seeds.some((seed) => run.id === seed || run.id.includes(seed))).map((run) => run.id));
  let grew = true;
  while (grew) {
    grew = false;
    for (const run of runs) {
      if (selected.has(run.id)) continue;
      if (runs.some((other) => selected.has(other.id) && touches(run.points, other.points))) {
        selected.add(run.id);
        grew = true;
      }
    }
  }
  const polylines = runs.filter((run) => selected.has(run.id)).map((run) => run.points);
  return disconnectedSegments(polylines[0] ?? [], polylines[1] ?? [], ...polylines.slice(2));
}

describe("Thomas's wall", () => {
  it("shares one drain hole and one vent hole, aims the traps, and enters downstream", () => {
    const built = buildJobProject(thomasJob());
    expect(built.ok).toBe(true);
    if (!built.ok) return;
    const project = built.project;
    const pair = project.runs.filter((run) => run.id.includes("fixture-1") || run.id.includes("fixture-3") || run.id.includes("riser-fixture-3-fixture-1"));
    const plates = platePenetrations(project).filter((hole) => pair.some((run) => run.id === hole.runId));
    const drains = plates.filter((hole) => hole.service === "drain");
    const vents = plates.filter((hole) => hole.service === "vent");
    expect(drains).toHaveLength(1);
    expect(vents).toHaveLength(1);
    expect(Math.hypot(drains[0].x - vents[0].x, drains[0].z - vents[0].z)).toBeGreaterThan(2.5);

    const washer = project.runs.find((run) => run.id === "fixture-3-drain")!;
    const tub = project.runs.find((run) => run.id === "fixture-4-drain")!;
    const stack = project.runs.find((run) => run.id === "riser-fixture-3-fixture-1-drain")!;
    expect(trapPointsOnward(washer.points)).toBe(true);
    expect(trapPointsOnward(tub.points)).toBe(true);
    expect(dot(sub(washer.points[washer.points.length - 1], washer.points[0]), { x: 1, y: 0, z: 0 })).toBeGreaterThan(0);

    const main = project.runs.find((run) => run.id === "main-drain")!;
    const flow = norm(sub(main.points[1], main.points[0]));
    for (const run of [stack, project.runs.find((item) => item.id === "fixture-2-drain")!, tub]) {
      const last = run.points[run.points.length - 1];
      const prev = run.points[run.points.length - 2];
      const approach = sub(last, prev);
      expect(angleDeg(approach, flow), run.id).toBeLessThanOrEqual(45.1);
      expect(dot(norm(approach), flow), run.id).toBeGreaterThan(0);
    }

    expect(connected(project.runs, ["fixture-1", "fixture-3", "riser-fixture-3-fixture-1"])).toEqual([]);
    expect(connected(project.runs, ["fixture-2-drain"])).toEqual([]);
    expect(connected(project.runs, ["fixture-4"])).toEqual([]);

    for (const run of project.runs) {
      if (run.service !== "vent" || run.id === "air-stack") continue;
      for (let i = 1; i < run.points.length; i++) {
        const a = run.points[i - 1];
        const b = run.points[i];
        const horizontal = Math.abs(b.y - a.y) < Math.hypot(b.x - a.x, b.z - a.z);
        const low = Math.min(a.y, b.y);
        if (horizontal && low < 60 && low > 36) {
          expect(Math.hypot(b.x - a.x, b.z - a.z), run.id).toBeLessThan(8);
        }
      }
    }

    const analysis = analyze(project);
    expect(analysis.built.some((run) => run.fittings.some((fitting) => fitting.kind === "cleanout"))).toBe(true);
    const washerBox = project.washerBoxes?.[0];
    expect(washerBox).toBeTruthy();
    expect(washer.points[0].y).toBeGreaterThanOrEqual(42);
  });
});
