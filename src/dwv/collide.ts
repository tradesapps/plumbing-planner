import { PIPE_OD } from "../data/fittings";
import type { Analysis, Project, Vec3 } from "../types";
import type { DwvGraph, DwvNode, GraphHit } from "./graph";

/** Centerline distance to an axis-aligned box. Zero when the centerline is inside the box. */
export function segmentBoxDistance(a: Vec3, b: Vec3, box: { min: Vec3; max: Vec3 }): number {
  let best = Infinity;
  const steps = 20;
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

/**
 * Pipe-to-pipe clashes use the clearance already in the search (outside of the pipe to the other pipe).
 * A fail crossing is a red. A pipe body inside a stud, plate, or joist with no recorded penetration is a red.
 */
export function collisionHits(project: Project, analysis: Analysis, graph: DwvGraph): GraphHit[] {
  const hits: GraphHit[] = [];
  for (const crossing of analysis.crossings) {
    if (crossing.status === "pass") continue;
    const pipes = graph.nodes.filter((node) => node.kind === "pipe" && (node.runId === crossing.aRunId || node.runId === crossing.bRunId));
    const near = pipes.filter((node) => node.a && node.b && (closeTo(node, crossing.point) || closeTo(node, crossing.point)));
    hits.push({
      ruleId: "dwv.collision",
      title: "Pipe clearance",
      status: crossing.status === "fail" ? "red" : "amber",
      classic: false,
      section: "Clearance",
      explanation: `${nameOf(project, crossing.aRunId)} and ${nameOf(project, crossing.bRunId)} ${crossing.note}`,
      nodeIds: (near.length ? near : pipes).slice(0, 4).map((node) => node.id),
    });
  }
  const pipes = graph.nodes.filter((node) => node.kind === "pipe" && node.a && node.b);
  const members = analysis.members.filter((member) => member.kind === "stud" || member.kind === "plate" || member.kind === "joist");
  for (const pipe of pipes) {
    const radius = PIPE_OD[pipe.size ?? 2] / 2;
    const clearance = project.pipeClearanceIn ?? 0.25;
    for (const member of members) {
      const gap = segmentBoxDistance(pipe.a as Vec3, pipe.b as Vec3, member.box);
      if (gap >= radius + clearance - 1e-3) continue;
      const intended = analysis.holes.some((hole) => {
        if (hole.runId !== pipe.runId || !holeTouches(hole.center, pipe)) return false;
        if (hole.memberId === member.id) return true;
        // A stack recorded on one plate of a double top plate is the same penetration.
        return member.kind === "plate" && hole.memberKind === "plate";
      });
      if (intended) continue;
      if (gap >= radius - 0.05) continue;
      hits.push({
        ruleId: "dwv.collision",
        title: "Pipe in the framing",
        status: "red",
        classic: false,
        section: "Clearance",
        explanation: `${pipe.name} runs through ${member.label} with no penetration on this segment. The pipe body is inside the member.`,
        nodeIds: [pipe.id],
      });
    }
  }
  return hits;
}

function nameOf(project: Project, runId: string): string {
  return project.runs.find((run) => run.id === runId)?.name ?? runId;
}

function closeTo(node: DwvNode, point: Vec3): boolean {
  if (!node.a || !node.b) return false;
  return segmentBoxDistance(node.a, node.b, {
    min: { x: point.x - 1.5, y: point.y - 1.5, z: point.z - 1.5 },
    max: { x: point.x + 1.5, y: point.y + 1.5, z: point.z + 1.5 },
  }) < 1.5;
}

function holeTouches(center: Vec3, pipe: DwvNode): boolean {
  if (!pipe.a || !pipe.b) return false;
  return segmentBoxDistance(pipe.a, pipe.b, {
    min: { x: center.x - 2, y: center.y - 2, z: center.z - 2 },
    max: { x: center.x + 2, y: center.y + 2, z: center.z + 2 },
  }) < 2;
}
