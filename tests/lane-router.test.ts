import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { analyze } from "../src/analyze";
import { PIPE_OD } from "../src/data/fittings";
import { buildMembers, studCenters, wallThickness } from "../src/framing";
import { buildJobProject, type JobInput } from "../src/job";
import { buildLaneGraph } from "../src/lane/graph";
import { searchLane } from "../src/lane/search";
import { collectProblems } from "../src/problems";
import type { Box, Nominal, Project, RunSpec, Vec3 } from "../src/types";

function bath(layers: number): JobInput {
  const save = JSON.parse(readFileSync(new URL("./fixtures/thomas-bathroom-2026-12-08.json", import.meta.url), "utf8")) as {
    job: JobInput;
  };
  const job = structuredClone(save.job);
  job.subfloorLayers = layers;
  job.router = "lane";
  return job;
}

function project(layers: number): Project {
  const result = buildJobProject(bath(layers));
  if (!result.ok) throw new Error(result.errors.map((error) => error.message).join(" "));
  return result.project;
}

/** Distance from a segment to an axis-aligned box. Zero when the centerline enters the box. */
function segmentBoxDistance(a: Vec3, b: Vec3, box: Box): number {
  let best = Infinity;
  const steps = 24;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const p = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t };
    const dx = p.x < box.min.x ? box.min.x - p.x : p.x > box.max.x ? p.x - box.max.x : 0;
    const dy = p.y < box.min.y ? box.min.y - p.y : p.y > box.max.y ? p.y - box.max.y : 0;
    const dz = p.z < box.min.z ? box.min.z - p.z : p.z > box.max.z ? p.z - box.max.z : 0;
    best = Math.min(best, Math.hypot(dx, dy, dz));
  }
  return best;
}

function onRun(point: Vec3, run: RunSpec): boolean {
  const radius = PIPE_OD[run.size] / 2 + 0.6;
  for (let i = 1; i < run.points.length; i++) {
    if (segmentBoxDistance(run.points[i - 1], run.points[i], { min: point, max: point }) <= radius) return true;
  }
  return false;
}

describe("lane router on Thomas's bathroom", () => {
  for (const layers of [1, 2]) {
    const inches = layers === 1 ? "0.75" : "1.50";
    const built = () => project(layers);

    it(`routes ${inches}" subfloor with no pipe body inside a member unless the centerline bores it`, () => {
      const job = built();
      const members = buildMembers(job).filter((member) => member.kind !== "subfloor");
      const clips: string[] = [];
      for (const run of job.runs) {
        if (run.existing) continue;
        const radius = PIPE_OD[run.size as Nominal] / 2;
        for (let i = 1; i < run.points.length; i++) {
          const a = run.points[i - 1];
          const b = run.points[i];
          for (const member of members) {
            const gap = segmentBoxDistance(a, b, member.box);
            if (gap >= radius - 0.05 || gap <= 0.05) continue;
            const bored = run.points.some((point, index) => index > 0 && segmentBoxDistance(run.points[index - 1], point, member.box) <= 0.05);
            if (bored) continue;
            clips.push(`${run.name} clips ${member.label} (${gap.toFixed(2)}" from the centerline)`);
          }
        }
      }
      expect(clips).toEqual([]);
    });

    it(`has no reds at ${inches}" subfloor`, () => {
      const result = buildJobProject(bath(layers));
      expect(result.ok).toBe(true);
      if (!result.ok) return;
      const analysis = analyze(result.project);
      const fails = collectProblems(result.project, analysis, result.problems).filter((problem) => problem.severity === "fail");
      expect(fails.map((problem) => problem.message)).toEqual([]);
      expect(result.project.markers ?? []).toEqual([]);
    });

    it(`rises vents only inside the wall at ${inches}" subfloor`, () => {
      const job = built();
      const face = job.wall.faceIn;
      const depth = wallThickness(job.wall);
      const outside: string[] = [];
      for (const run of job.runs) {
        if (run.service !== "vent" || run.existing) continue;
        for (let i = 1; i < run.points.length; i++) {
          const a = run.points[i - 1];
          const b = run.points[i];
          if (b.y - a.y < 2 || Math.hypot(b.x - a.x, b.z - a.z) > 1) continue;
          const z = (a.z + b.z) / 2;
          if (z < face - 0.3 || z > face + depth + 0.3) outside.push(`${run.name} rises at z ${z.toFixed(1)}`);
        }
      }
      expect(outside).toEqual([]);
    });

    it(`uses hole-2, hole-3, and hole-4 at ${inches}" subfloor`, () => {
      const holes = built().lane?.holes ?? [];
      expect(holes).toContain("hole-2");
      expect(holes).toContain("hole-3");
      expect(holes).toContain("hole-4");
      expect(holes).not.toContain("hole-1");
    });

    it(`ends every vent on the stack or another vent at ${inches}" subfloor`, () => {
      const job = built();
      const stack = job.runs.find((run) => run.id === "air-stack");
      expect(stack).toBeTruthy();
      const vents = job.runs.filter((run) => run.service === "vent" && run.id !== "air-stack");
      expect(vents.length).toBeGreaterThan(0);
      for (const vent of vents) {
        const end = vent.points[vent.points.length - 1];
        const onStack = Math.hypot(end.x - stack!.points[0].x, end.z - stack!.points[0].z) < 1;
        const onVent = vents.some((other) => other.id !== vent.id && onRun(end, other));
        expect(onStack || onVent, vent.name).toBe(true);
      }
    });

    it(`keeps vertical pipe at least 1" off the stud face at ${inches}" subfloor`, () => {
      const job = built();
      const centers = studCenters(job.wall);
      const face = job.wall.faceIn;
      const depth = wallThickness(job.wall);
      const tight: string[] = [];
      for (const run of job.runs) {
        if (run.existing) continue;
        const radius = PIPE_OD[run.size as Nominal] / 2;
        for (let i = 1; i < run.points.length; i++) {
          const a = run.points[i - 1];
          const b = run.points[i];
          if (Math.hypot(b.x - a.x, b.z - a.z) > 0.5) continue;
          const z = (a.z + b.z) / 2;
          if (z < face - 0.2 || z > face + depth + 0.2) continue;
          const x = (a.x + b.x) / 2;
          let nearest = Infinity;
          for (const center of centers) nearest = Math.min(nearest, Math.abs(x - center));
          const toFace = nearest - 0.75;
          if (toFace < 0) continue;
          const clearance = toFace - radius;
          if (clearance < 1 - 0.05) tight.push(`${run.name} at x ${x.toFixed(1)} is ${clearance.toFixed(2)}" off the stud`);
        }
      }
      expect(tight).toEqual([]);
    });

    it(`drops wall drains straight through the plate at ${inches}" subfloor`, () => {
      const job = built();
      const face = job.wall.faceIn;
      const depth = wallThickness(job.wall);
      for (const name of ["lavatory drain", "domestic clothes washer drain"]) {
        const run = job.runs.find((item) => item.name === name);
        expect(run, name).toBeTruthy();
        const dropped = run!.points.some((point, index) => {
          if (index === 0) return false;
          const prev = run!.points[index - 1];
          const plan = Math.hypot(point.x - prev.x, point.z - prev.z);
          const z = (point.z + prev.z) / 2;
          return plan < 0.5 && z >= face - 0.2 && z <= face + depth + 0.2 && Math.max(prev.y, point.y) > 1.5 && Math.min(prev.y, point.y) < 0;
        });
        expect(dropped, name).toBe(true);
      }
    });
  }
});

describe("plate drop lane", () => {
  it("takes the vertical plate drop instead of a detour when the goal is directly below", () => {
    const job = project(1);
    const graph = buildLaneGraph(job, [{ at: { x: 24, y: 0, z: 2 }, outlet: "wall", size: 2, floodRimIn: 42 }]);
    const drop = graph.edges.find((edge) => edge.kind === "drop");
    expect(drop).toBeTruthy();
    const wallId = graph.nodes.get(drop!.a)?.level === "wall" ? drop!.a : drop!.b;
    const joistId = wallId === drop!.a ? drop!.b : drop!.a;
    const path = searchLane(graph, wallId, {
      service: "drain",
      size: 2,
      holeClearance: job.holeClearanceIn,
      allowJoist: false,
      allowStud: true,
      allowWall: true,
      penalties: new Map(),
      occupied: new Set(),
      extra: [],
      goals: new Set([joistId]),
    });
    expect(path).toBeTruthy();
    expect(path!.nodes.map((node) => node.id)).toEqual([wallId, joistId]);
    expect(path!.edges.map((edge) => edge.kind)).toEqual(["drop"]);
  });

  it("has no vertical edge from a joist bay out past the wall", () => {
    const job = project(1);
    const graph = buildLaneGraph(job, [{ at: { x: 24, y: 0, z: 2 }, outlet: "wall", size: 2, floodRimIn: 42 }]);
    const face = job.wall.faceIn;
    const depth = wallThickness(job.wall);
    const outside = graph.edges.filter((edge) => {
      if (edge.axis !== "y") return false;
      return [edge.a, edge.b].some((id) => {
        const node = graph.nodes.get(id);
        return node?.level === "joist" && (node.z < face - 0.2 || node.z > face + depth + 0.2);
      });
    });
    expect(outside).toEqual([]);
  });
});
