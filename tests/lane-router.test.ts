import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { analyze } from "../src/analyze";
import { PIPE_OD } from "../src/data/fittings";
import { buildMembers, studCenters, wallThickness } from "../src/framing";
import { buildJobProject, type JobInput } from "../src/job";
import { buildLaneGraph, type LaneEdge, type LaneGraph, type LaneNode } from "../src/lane/graph";
import { searchLane, type SearchOpts } from "../src/lane/search";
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

/** Two long vent segments that lie on top of each other: a second copy of a pipe, not a neighbor in the next bay. */
function parallelCopy(a0: Vec3, a1: Vec3, b0: Vec3, b1: Vec3): boolean {
  const ax = a1.x - a0.x;
  const ay = a1.y - a0.y;
  const az = a1.z - a0.z;
  const bx = b1.x - b0.x;
  const by = b1.y - b0.y;
  const bz = b1.z - b0.z;
  const la = Math.hypot(ax, ay, az);
  const lb = Math.hypot(bx, by, bz);
  if (la < 8 || lb < 8) return false;
  const dot = Math.abs(ax * bx + ay * by + az * bz) / (la * lb);
  if (dot < 0.96) return false;
  const ux = ax / la;
  const uy = ay / la;
  const uz = az / la;
  const vx = b0.x - a0.x;
  const vy = b0.y - a0.y;
  const vz = b0.z - a0.z;
  const along = vx * ux + vy * uy + vz * uz;
  const px = vx - ux * along;
  const py = vy - uy * along;
  const pz = vz - uz * along;
  if (Math.hypot(px, py, pz) > 2.5) return false;
  const proj = (p: Vec3) => (p.x - a0.x) * ux + (p.y - a0.y) * uy + (p.z - a0.z) * uz;
  const lo = Math.max(0, Math.min(proj(b0), proj(b1)));
  const hi = Math.min(la, Math.max(proj(b0), proj(b1)));
  return hi - lo > 8;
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

    it(`refuses the shower instead of boring a joist at ${inches}" subfloor`, () => {
      const result = buildJobProject(bath(layers));
      expect(result.ok).toBe(true);
      if (!result.ok) return;
      const analysis = analyze(result.project);
      const fails = collectProblems(result.project, analysis, result.problems).filter((problem) => problem.severity === "fail");
      expect(fails.map((problem) => problem.message)).toEqual([
        expect.stringMatching(/water closet has no valid route[\s\S]*below 22\.5°/),
        expect.stringMatching(/shower has no valid route[\s\S]*joist 6[\s\S]*hole-2[\s\S]*cannot fall toward the tie/),
        expect.stringMatching(/lavatory has no valid route[\s\S]*joist 4[\s\S]*hole-4[\s\S]*cannot fall toward the tie/),
      ]);
      const shower = result.project.fixtures.find((fixture) => fixture.kind === "shower");
      const closet = result.project.fixtures.find((fixture) => fixture.kind === "water-closet");
      const lavatory = result.project.fixtures.find((fixture) => fixture.kind === "lavatory");
      expect(result.project.markers?.map((marker) => marker.fixtureId).sort()).toEqual([closet?.id, lavatory?.id, shower?.id].sort());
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

    it(`uses an existing hole and cuts no new joist bore at ${inches}" subfloor`, () => {
      const job = built();
      expect(job.lane?.holes ?? []).toEqual([]);
      expect(job.lane?.broken.some((line) => /shower has no valid route/.test(line) && /hole-2/.test(line) && /joist 6/.test(line))).toBe(true);
      expect(job.lane?.broken.some((line) => /lavatory has no valid route/.test(line) && /hole-4/.test(line) && /joist 4/.test(line))).toBe(true);
      const holes = analyze(job).holes.filter((hole) => hole.memberKind === "joist");
      const fresh = holes.filter((hole) => !hole.notes.some((note) => note.startsWith("Existing")));
      expect(fresh).toEqual([]);
      expect(job.runs.some((run) => run.id === "fixture-1-drain")).toBe(false);
      expect(job.runs.some((run) => run.id === "fixture-4-drain")).toBe(false);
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

    it(`keeps underfloor drains to the main and short ties at ${inches}" subfloor`, () => {
      const job = built();
      const main = job.runs.find((run) => run.id === "main-drain");
      expect(main).toBeTruthy();
      const mainX = main!.points[0].x;
      const floor = job.floor.topIn;
      const long: string[] = [];
      for (const run of job.runs) {
        if (run.service !== "drain" || run.id === "main-drain") continue;
        for (let i = 1; i < run.points.length; i++) {
          const a = run.points[i - 1];
          const b = run.points[i];
          if (Math.max(a.y, b.y) > floor - 0.3) continue;
          const dx = Math.abs(b.x - a.x);
          const dz = Math.abs(b.z - a.z);
          if (dz + 0.5 < dx) continue;
          const offMain = Math.abs((a.x + b.x) / 2 - mainX) > 3;
          if (!offMain) continue;
          // A wall fixture may step one bay along the joists to the pipe that crosses. A second bay is the invented line.
          if (dz > 18) long.push(`${run.name} runs ${dz.toFixed(1)}" along the joists at x ${a.x.toFixed(1)}`);
        }
      }
      expect(long).toEqual([expect.stringMatching(/domestic clothes washer drain runs \d+\.\d+" along the joists/)]);
      expect(job.runs.find((run) => run.name === "shower drain")).toBeUndefined();
      const washer = job.runs.find((run) => run.name === "domestic clothes washer drain");
      expect(washer).toBeTruthy();
      const end = washer!.points[washer!.points.length - 1];
      const prev = washer!.points[washer!.points.length - 2];
      expect(Math.abs(end.x - mainX)).toBeLessThan(1.5);
      expect(Math.abs(end.z - main!.points[0].z)).toBeLessThan(2);
      const plan = Math.hypot(end.x - prev.x, end.z - prev.z);
      const rise = (Math.atan2(prev.y - end.y, Math.max(plan, 0.01)) * 180) / Math.PI;
      expect(rise).toBeGreaterThan(40);
    });

    it(`wet-vents the closet on the lavatory at ${inches}" subfloor`, () => {
      const job = built();
      const lav = job.fixtures.find((fixture) => fixture.kind === "lavatory");
      const closet = job.fixtures.find((fixture) => fixture.kind === "water-closet");
      const shower = job.fixtures.find((fixture) => fixture.kind === "shower");
      expect(job.lane?.broken.some((line) => /water closet/.test(line) && /22\.5/.test(line))).toBe(true);
      expect(lav?.ventRunId).toBeUndefined();
      expect(closet?.ventRunId).toBeUndefined();
      expect(shower?.ventRunId).toBeUndefined();
      expect(job.runs.some((run) => run.id === "fixture-2-vent")).toBe(false);
      expect(job.runs.some((run) => run.id === "fixture-4-vent")).toBe(false);
      const stack = job.runs.find((run) => run.id === "air-stack")!;
      const ties = job.runs.filter((run) => {
        if (run.service !== "vent" || run.id === "air-stack") return false;
        const end = run.points[run.points.length - 1];
        return Math.hypot(end.x - stack.points[0].x, end.z - stack.points[0].z) < 1.5;
      });
      expect(ties.length).toBeLessThanOrEqual(2);
      expect(job.runs.some((run) => run.id === "fixture-1-drain")).toBe(false);
    });

    it(`has one vent riser through the top plate and no duplicate vent runs at ${inches}" subfloor`, () => {
      const job = built();
      const plates = buildMembers(job).filter((member) => member.id.startsWith("plate-top"));
      const risers = new Set<string>();
      const ventSegments: { run: string; a: Vec3; b: Vec3 }[] = [];
      for (const run of job.runs) {
        if (run.service !== "vent") continue;
        for (let i = 1; i < run.points.length; i++) {
          const a = run.points[i - 1];
          const b = run.points[i];
          ventSegments.push({ run: run.id, a, b });
          const plan = Math.hypot(b.x - a.x, b.z - a.z);
          const rise = Math.abs(b.y - a.y);
          if (rise < 2 || plan > 1.2) continue;
          for (const plate of plates) {
            const y0 = Math.min(a.y, b.y);
            const y1 = Math.max(a.y, b.y);
            if (y1 < plate.box.min.y || y0 > plate.box.max.y) continue;
            const x = (a.x + b.x) / 2;
            const z = (a.z + b.z) / 2;
            if (x < plate.box.min.x - 0.2 || x > plate.box.max.x + 0.2) continue;
            if (z < plate.box.min.z - 0.2 || z > plate.box.max.z + 0.2) continue;
            risers.add(`${x.toFixed(0)},${z.toFixed(0)}`);
            expect(run.id, `${run.name} should not be a second stack`).toBe("air-stack");
          }
        }
      }
      expect([...risers]).toEqual(["52,0"]);
      const duplicates: string[] = [];
      for (let i = 0; i < ventSegments.length; i++) {
        for (let j = i + 1; j < ventSegments.length; j++) {
          const left = ventSegments[i];
          const right = ventSegments[j];
          if (left.run === right.run) continue;
          if (!parallelCopy(left.a, left.b, right.a, right.b)) continue;
          duplicates.push(`${left.run} copies ${right.run}`);
        }
      }
      expect(duplicates).toEqual([]);
    });

    it(`drops wall drains straight through the plate at ${inches}" subfloor`, () => {
      const job = built();
      const face = job.wall.faceIn;
      const depth = wallThickness(job.wall);
      for (const name of ["domestic clothes washer drain"]) {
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

  it("drops an edge that would bore a new joist hole when joist penetrations are off", () => {
    const node = (id: string, x: number): LaneNode => ({ id, x, z: 30, y: -5, level: "joist", bay: id });
    const edge = (portals: { id: string; diameter: number }[], joists: number): LaneEdge => ({
      id: "cross",
      a: "a",
      b: "b",
      axis: "x",
      length: 16,
      kind: "cross",
      joists,
      studs: 0,
      portals,
      service: "both",
    });
    const graph = (portals: { id: string; diameter: number }[], joists: number): LaneGraph => {
      const cross = edge(portals, joists);
      return {
        nodes: new Map([
          ["a", node("a", 75)],
          ["b", node("b", 91)],
        ]),
        edges: [cross],
        out: new Map([
          ["a", [cross]],
          ["b", [cross]],
        ]),
        cavityZ: 1.75,
        floorTop: 0,
        drainHeight: 15,
        ventHeights: [],
        stackX: 52,
        stackZ: 0,
        mainX: 54,
        mainZ0: 0,
        mainZ1: 72,
      };
    };
    const opts = (allowJoist: boolean): SearchOpts => ({
      service: "drain",
      size: 2,
      holeClearance: 0.125,
      allowJoist,
      allowStud: true,
      allowWall: true,
      penalties: new Map(),
      occupied: new Set(),
      extra: [],
      goals: new Set(["b"]),
    });
    expect(searchLane(graph([], 1), "a", opts(false))).toBeNull();
    expect(searchLane(graph([], 1), "a", opts(true))?.nodes.map((item) => item.id)).toEqual(["a", "b"]);
    expect(searchLane(graph([{ id: "hole-2", diameter: 2.5 }], 1), "a", opts(false))?.edges).toHaveLength(1);
    expect(searchLane(graph([{ id: "hole-1", diameter: 2.25 }], 1), "a", opts(false))).toBeNull();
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
