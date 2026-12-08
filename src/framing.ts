import { I_JOIST_NOTE, JOISTS, STUDS } from "./data/lumber";
import { box, v } from "./geom";
import type { Box, FloorSpec, Member, Project, Vec3, WallSpec } from "./types";
import { subfloorTopIn } from "./units";

export function perpAxis(along: "x" | "z"): "x" | "z" {
  return along === "x" ? "z" : "x";
}

export function wallThickness(wall: WallSpec): number {
  return STUDS[wall.studKind].depthIn;
}

export function wallCenterPerp(wall: WallSpec): number {
  return wall.faceIn + wallThickness(wall) / 2;
}

/** Top of the double top plate. The stud cavity ends here. */
export function wallTopIn(project: Project): number {
  return subfloorTopIn(project) + 1.5 + project.wall.studHeightIn + 3;
}

export function stackPerp(project: Project): number {
  return project.stack.perpIn ?? wallCenterPerp(project.wall);
}

export function stackAt(project: Project, y: number): Vec3 {
  const along = project.wall.along;
  const perp = perpAxis(along);
  const point = v(0, y, 0);
  point[along] = project.stack.alongIn;
  point[perp] = stackPerp(project);
  return point;
}

export function joistDepth(floor: FloorSpec): number {
  if (floor.joistKind === "i-joist") return floor.iJoistDepthIn;
  return JOISTS[floor.joistKind].depthIn;
}

export function joistThickness(floor: FloorSpec): number {
  if (floor.joistKind === "i-joist") return floor.iJoistFlangeIn;
  return JOISTS[floor.joistKind].thicknessIn;
}

export function joistCenters(floor: FloorSpec): number[] {
  const out: number[] = [];
  for (let i = 0; i < floor.count; i++) out.push(floor.firstCenterIn + i * floor.spacingIn);
  return out;
}

export function studCenters(wall: WallSpec): number[] {
  const spacing = wall.spacingIn > 0 ? wall.spacingIn : 16;
  const start = wall.startIn;
  const end = start + wall.lengthIn;
  let x = wall.firstCenterIn ?? start;
  if (x < start - 1e-6) {
    const steps = Math.ceil((start - x) / spacing - 1e-9);
    x += steps * spacing;
  }
  const out: number[] = [];
  for (; x <= end + 1e-6; x += spacing) out.push(x);
  return out;
}

/** Center of the bay on `axis` that contains `at`. Bays sit halfway between grid lines. */
export function bayCenter(centers: number[], at: number): number {
  if (centers.length === 0) return at;
  const sorted = [...centers].sort((a, b) => a - b);
  if (at <= sorted[0]) return sorted[0];
  if (at >= sorted[sorted.length - 1]) return sorted[sorted.length - 1];
  for (let i = 0; i < sorted.length - 1; i++) {
    if (at >= sorted[i] && at <= sorted[i + 1]) return (sorted[i] + sorted[i + 1]) / 2;
  }
  return at;
}

export function misalignment(project: Project): {
  stackAlongIn: number;
  studBayCenterIn: number;
  joistBayCenterIn: number;
  offsetIn: number;
} {
  const stackAlongIn = project.stack.alongIn;
  const studBayCenterIn = bayCenter(studCenters(project.wall), stackAlongIn);
  const spacingAxis = perpAxis(project.floor.runAxis);
  const joistBay = bayCenter(joistCenters(project.floor), stackAlongIn);
  // When joists are spaced on the same axis as the studs, the two bay centers compare directly.
  const joistBayCenterIn = spacingAxis === project.wall.along ? joistBay : stackPerp(project);
  const offsetIn =
    spacingAxis === project.wall.along ? joistBayCenterIn - studBayCenterIn : joistBay - wallCenterPerp(project.wall);
  return { stackAlongIn, studBayCenterIn, joistBayCenterIn, offsetIn };
}

function member(
  id: string,
  kind: Member["kind"],
  label: string,
  region: Box,
  extras: Pick<Member, "engineered" | "bearing" | "depthIn" | "thicknessIn">,
): Member {
  return { id, kind, label, box: region, ...extras };
}

export function buildMembers(project: Project): Member[] {
  const members: Member[] = [];
  const floor = project.floor;
  const depth = joistDepth(floor);
  const thick = joistThickness(floor);
  const engineered = floor.joistKind === "i-joist";
  const spacingAxis = perpAxis(floor.runAxis);
  const half = thick / 2;
  joistCenters(floor).forEach((center, index) => {
    const min = v(floor.runStartIn, floor.topIn - depth, floor.runStartIn);
    const max = v(floor.runEndIn, floor.topIn, floor.runEndIn);
    min[spacingAxis] = center - half;
    max[spacingAxis] = center + half;
    min[floor.runAxis] = floor.runStartIn;
    max[floor.runAxis] = floor.runEndIn;
    const label = engineered
      ? `I-joist ${index + 1} (${I_JOIST_NOTE})`
      : `${floor.joistKind} joist ${index + 1}`;
    members.push(
      member(`joist-${index + 1}`, "joist", label, box(min, max), {
        engineered,
        bearing: false,
        depthIn: depth,
        thicknessIn: thick,
      }),
    );
  });

  const subMin = v(floor.runStartIn, floor.topIn, floor.runStartIn);
  const subMax = v(floor.runEndIn, floor.topIn + project.subfloorIn, floor.runEndIn);
  const wall = project.wall;
  // Subfloor covers the joist plan.
  subMin[floor.runAxis] = floor.runStartIn;
  subMax[floor.runAxis] = floor.runEndIn;
  subMin[spacingAxis] = Math.min(...joistCenters(floor)) - half;
  subMax[spacingAxis] = Math.max(...joistCenters(floor)) + half;
  members.push(
    member("subfloor", "subfloor", "Subfloor", box(subMin, subMax), {
      engineered: false,
      bearing: false,
      depthIn: project.subfloorIn,
      thicknessIn: project.subfloorIn,
    }),
  );

  const plateThick = 1.5;
  const stud = STUDS[wall.studKind];
  const along = wall.along;
  const perp = perpAxis(along);
  const yPlate0 = floor.topIn + project.subfloorIn;
  const bottomMin = v(0, yPlate0, 0);
  const bottomMax = v(0, yPlate0 + plateThick, 0);
  bottomMin[along] = wall.startIn;
  bottomMax[along] = wall.startIn + wall.lengthIn;
  bottomMin[perp] = wall.faceIn;
  bottomMax[perp] = wall.faceIn + stud.depthIn;
  members.push(
    member("plate-bottom", "plate", "Bottom plate", box(bottomMin, bottomMax), {
      engineered: false,
      bearing: wall.bearing,
      depthIn: stud.depthIn,
      thicknessIn: plateThick,
    }),
  );

  const studBottom = yPlate0 + plateThick;
  const studTop = studBottom + wall.studHeightIn;
  const halfStud = stud.thicknessIn / 2;
  studCenters(wall).forEach((center, index) => {
    const reframe = (project.reframes ?? []).find((item) => Math.abs(item.at - center) < 0.8);
    const studBox = (id: string, label: string, y0: number, y1: number, x: number) => {
      if (y1 - y0 < 0.4) return;
      const min = v(0, y0, 0);
      const max = v(0, y1, 0);
      min[along] = x - halfStud;
      max[along] = x + halfStud;
      min[perp] = wall.faceIn;
      max[perp] = wall.faceIn + stud.depthIn;
      members.push(
        member(id, "stud", label, box(min, max), {
          engineered: false,
          bearing: wall.bearing,
          depthIn: stud.depthIn,
          thicknessIn: stud.thicknessIn,
        }),
      );
    };
    if (!reframe) {
      studBox(`stud-${index + 1}`, `Stud ${index + 1} @ ${center}"`, studBottom, studTop, center);
      return;
    }
    const y0 = Math.max(studBottom, Math.min(reframe.y0, studTop));
    const y1 = Math.max(y0, Math.min(reframe.y1, studTop));
    const header = 1.5;
    studBox(`cripple-${index + 1}-a`, `Cripple @ ${center}"`, studBottom, y0, center - halfStud);
    studBox(`cripple-${index + 1}-b`, `Cripple @ ${center}"`, studBottom, y0, center + halfStud);
    const headerMin = v(0, y1, 0);
    const headerMax = v(0, Math.min(studTop, y1 + header), 0);
    const reach = Math.max(wall.spacingIn, stud.thicknessIn);
    headerMin[along] = center - reach;
    headerMax[along] = center + reach;
    headerMin[perp] = wall.faceIn;
    headerMax[perp] = wall.faceIn + stud.depthIn;
    if (headerMax.y - headerMin.y > 0.3) {
      members.push(
        member(`header-${index + 1}`, "blocking", `Header @ ${center}"`, box(headerMin, headerMax), {
          engineered: false,
          bearing: false,
          depthIn: stud.depthIn,
          thicknessIn: header,
        }),
      );
    }
    studBox(`stud-${index + 1}-above`, `Stud ${index + 1} above header @ ${center}"`, y1 + header, studTop, center);
  });

  for (let i = 0; i < 2; i++) {
    const min = v(0, studTop + i * plateThick, 0);
    const max = v(0, studTop + (i + 1) * plateThick, 0);
    min[along] = wall.startIn;
    max[along] = wall.startIn + wall.lengthIn;
    min[perp] = wall.faceIn;
    max[perp] = wall.faceIn + stud.depthIn;
    members.push(
      member(`plate-top-${i + 1}`, "plate", i === 0 ? "Top plate" : "Double top plate", box(min, max), {
        engineered: false,
        bearing: wall.bearing,
        depthIn: stud.depthIn,
        thicknessIn: plateThick,
      }),
    );
  }

  for (const obstacle of project.obstacles ?? []) {
    if (obstacle.removed) continue;
    members.push(
      member(`obstacle-${obstacle.id}`, "blocking", obstacle.label, obstacle.box, {
        engineered: false,
        bearing: false,
        depthIn: obstacle.heightFromBottomIn,
        thicknessIn: obstacle.thicknessIn,
      }),
    );
  }

  for (const block of project.blocking) {
    const sizeY = block.box.max.y - block.box.min.y;
    const sizePerp = block.box.max[perp] - block.box.min[perp];
    members.push(
      member(block.id, "blocking", block.label, block.box, {
        engineered: false,
        bearing: false,
        depthIn: Math.max(sizeY, sizePerp),
        thicknessIn: Math.min(sizeY, sizePerp),
      }),
    );
  }

  return members;
}
