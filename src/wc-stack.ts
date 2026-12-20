import { designGrade } from "./dwv/slope";
import { PIPE_OD, sizeRow, socketDepth } from "./data/fittings";
import { joistDepth } from "./framing";
import { v } from "./geom";
import type { Material, Project, Vec3, WcStackReport } from "./types";

/**
 * Charlotte ABS closet stack, DC-DWV April 7, 2026.
 *
 * Flange: part 812, 4×4, adjustable metal ring, spigot, page 62.
 * Its 4" spigot is the end that enters a hub. Part 801 is a 3" spigot and does not
 * enter the 4" hub. Part 800 is a hub flange, so it would need a pipe stub between
 * two hubs. 812 is the one-piece ABS flange that actually mates with part 330.
 *
 * Bend: part 330, 3×4, hub × spigot, page 35. The hub is 4" and the spigot is 3".
 * Letter A (5") is the hub face down to the outlet centerline. Letter B (3 11/32")
 * is the inlet centerline out to the spigot end. The catalog does not letter a
 * radius. The 4" socket (page 10, column C) is 1.75", and 5 − 1.75 = 3.25, which
 * is 3/32" short of letter B, so the sweep is a 3.25" centerline radius with a
 * short spigot past the tangent.
 *
 * The spigot is bottomed in the socket. Any gap between the flange and the hub
 * would drop the outlet further. This is the highest the outlet can sit.
 */
export interface ClosetGeometry {
  hubFaceY: number;
  outletCenterY: number;
  outletInvertY: number;
  radiusIn: number;
  spigotReachIn: number;
  spigotBelowFloor: number;
  socketIn: number;
  ringIn: number;
}

const ABS_3_WALL_IN = 0.216;

export function closetGeometry(material: Material): ClosetGeometry {
  const flange = sizeRow("closet-flange", "4x4-spigot", material);
  const bend = sizeRow("closet-bend", "3x4", material);
  const spigotBelowFloor = flange?.letters?.spigotBelowFloor ?? 2 + 13 / 32;
  const ringIn = flange?.letters?.ring ?? 1 / 4;
  const socketIn = socketDepth(4, material);
  const hubFaceToOutlet = bend?.centerToEnd ?? 5;
  const spigotReachIn = bend?.spigotToEnd ?? 3 + 11 / 32;
  const hubFaceY = -(spigotBelowFloor - socketIn);
  const outletCenterY = hubFaceY - hubFaceToOutlet;
  const insideRadius = PIPE_OD[3] / 2 - ABS_3_WALL_IN;
  return {
    hubFaceY,
    outletCenterY,
    outletInvertY: outletCenterY - insideRadius,
    radiusIn: hubFaceToOutlet - socketIn,
    spigotReachIn,
    spigotBelowFloor,
    socketIn,
    ringIn,
  };
}

/** Vertical drop, then the bend's level leg, for a water closet when catalog fittings are on. */
export function appendClosetStack(drain: Vec3[], toward: Vec3, material: Material): void {
  const here = drain[drain.length - 1];
  if (!here) return;
  const stack = closetGeometry(material);
  const dx = toward.x - here.x;
  const dz = toward.z - here.z;
  const span = Math.hypot(dx, dz) || 1;
  drain.push(v(here.x, stack.hubFaceY, here.z));
  drain.push(v(here.x, stack.outletCenterY, here.z));
  drain.push(
    v(here.x + (dx / span) * stack.spigotReachIn, stack.outletCenterY, here.z + (dz / span) * stack.spigotReachIn),
  );
}

function projectOnMain(main: Vec3[], point: Vec3): { at: Vec3; gap: number } {
  let best = { at: main[0], gap: Infinity };
  for (let i = 1; i < main.length; i++) {
    const a = main[i - 1];
    const b = main[i];
    const abx = b.x - a.x;
    const abz = b.z - a.z;
    const ab2 = abx * abx + abz * abz;
    const t = ab2 < 1e-8 ? 0 : Math.max(0, Math.min(1, ((point.x - a.x) * abx + (point.z - a.z) * abz) / ab2));
    const at = v(a.x + abx * t, a.y + (b.y - a.y) * t, a.z + abz * t);
    const gap = Math.hypot(point.x - at.x, point.z - at.z);
    if (gap < best.gap) best = { at, gap };
  }
  return best;
}

/** Index of the point where the sloping 3" starts: after the vertical drop and the bend's level leg. */
function slopeStart(points: Vec3[]): number {
  let index = 0;
  while (
    index + 1 < points.length &&
    Math.hypot(points[index + 1].x - points[index].x, points[index + 1].z - points[index].z) < 0.5
  ) {
    index += 1;
  }
  if (index + 1 < points.length) {
    const plan = Math.hypot(points[index + 1].x - points[index].x, points[index + 1].z - points[index].z);
    const level = Math.abs(points[index + 1].y - points[index].y) < 0.15;
    if (level && plan > 2 && plan < 6) index += 1;
  }
  return index;
}

export function wcStackReport(project: Project): WcStackReport | undefined {
  if (project.catalogFittings !== true) return undefined;
  const fixture = project.fixtures.find((item) => item.kind === "water-closet");
  if (!fixture) return undefined;
  const drain = project.runs.find((run) => run.id === fixture.drainRunId);
  const main = project.runs.find((run) => run.id === "main-drain");
  if (!drain || drain.points.length < 2 || !main || main.points.length < 2) return undefined;

  const stack = closetGeometry(project.material);
  const start = slopeStart(drain.points);
  const outlet = drain.points[start];
  let planIn = 0;
  for (let i = start + 1; i < drain.points.length; i++) {
    planIn += Math.hypot(drain.points[i].x - drain.points[i - 1].x, drain.points[i].z - drain.points[i - 1].z);
  }
  const end = drain.points[drain.points.length - 1];
  const requiredCenterY = outlet.y - (planIn / 12) * designGrade(project);
  const tie = projectOnMain(main.points, end);
  const marginIn = requiredCenterY - tie.at.y;
  const joistTopY = project.floor.topIn;
  const joistBottomY = joistTopY - joistDepth(project.floor);
  const outsideBottom = stack.outletCenterY - PIPE_OD[3] / 2;
  const combo = sizeRow("combo", "3", project.material);
  const branch = combo?.branch;
  const partners = project.runs.filter((run) => {
    if (run.service !== "drain" || run.id === drain.id || run.points.length < 2) return false;
    const last = run.points[run.points.length - 1];
    return drain.points.some((point, index) => index >= start && Math.hypot(point.x - last.x, point.y - last.y, point.z - last.z) < 1.5);
  });
  const partnerNote = partners.length
    ? ` ${partners.map((run) => run.name).join(" and ")} joins this 3" and continues on the same 2% line.`
    : "";
  const fittingNote = branch
    ? ` A 3" ${project.material.toUpperCase()} combo (part 501) branch is ${branch.toFixed(3)}" long and meets the main on the centerline, so the fitting adds length and no extra fall.`
    : "";
  const reached = tie.gap < 2 ? "The run reaches the main." : `The run stops ${tie.gap.toFixed(1)}" short of the main in plan.`;
  const marginNote =
    marginIn >= -0.05
      ? `A true 2% arrives ${marginIn.toFixed(2)}" above the main.`
      : `A true 2% arrives ${(-marginIn).toFixed(2)}" below the main.`;

  return {
    lines: [
      { label: "Floor surface", y: 0, detail: "Finished subfloor top. The plastic body of the flange sits on this." },
      { label: "Flange ring", y: stack.ringIn, detail: `Charlotte ABS 812 metal ring, ${stack.ringIn.toFixed(3)}" thick, above the floor. Page 62, letter C.` },
      {
        label: "Flange spigot end",
        y: -stack.spigotBelowFloor,
        detail: `Letter B, ${stack.spigotBelowFloor.toFixed(3)}" from the floor down to the end of the 4" spigot.`,
      },
      {
        label: "Bend hub face",
        y: stack.hubFaceY,
        detail: `The spigot is bottomed in the 4" hub. Socket depth is ${stack.socketIn.toFixed(2)}" (page 10, column C), so the hub face is ${(stack.spigotBelowFloor - stack.socketIn).toFixed(3)}" below the floor.`,
      },
      {
        label: "Centerline radius",
        y: stack.outletCenterY + stack.radiusIn,
        detail: `Letter A is 5" from the hub face to the outlet centerline. The socket takes ${stack.socketIn.toFixed(2)}" of that, leaving a ${stack.radiusIn.toFixed(2)}" centerline radius. The catalog does not letter the radius separately.`,
      },
      {
        label: "Outlet centerline",
        y: stack.outletCenterY,
        detail: `3" horizontal starts here, ${stack.spigotReachIn.toFixed(3)}" (letter B) out from the inlet centerline. The outlet is measured from the finished floor, so it rises with an added subfloor sheet.`,
      },
      {
        label: "Outlet invert",
        y: stack.outletInvertY,
        detail: `Inside bottom of the 3". Charlotte ABS 3300 foam core, page 7, OD 3.500" and wall 0.216". The tie comparison uses centerlines, so the wall cancels against the 3" main.`,
      },
      { label: "Joist top", y: joistTopY, detail: "The joists stay put. In these coordinates the finished floor is 0, so a thicker subfloor puts the joist top lower." },
      { label: "Joist bottom", y: joistBottomY, detail: `2x10 joist, ${joistDepth(project.floor).toFixed(2)}" deep, hung from the joist top.` },
    ],
    inletAt: { ...drain.points[0] },
    outletAt: { ...outlet },
    tieAt: { ...tie.at },
    outletCenterY: stack.outletCenterY,
    outletInvertY: stack.outletInvertY,
    radiusIn: stack.radiusIn,
    joistTopY,
    joistBottomY,
    outletClearanceIn: outsideBottom - joistBottomY,
    marginIn,
    shortfallIn: Math.max(0, -marginIn),
    planIn,
    requiredCenterY,
    mainCenterY: tie.at.y,
    tieGapIn: tie.gap,
    note:
      `${reached} From the outlet centerline, ${planIn.toFixed(1)}" at ${designGrade(project).toFixed(3)} in/ft needs to arrive at ${requiredCenterY.toFixed(2)}". ` +
      `The main centerline there is ${tie.at.y.toFixed(2)}". ${marginNote}${fittingNote}${partnerNote}`,
  };
}
