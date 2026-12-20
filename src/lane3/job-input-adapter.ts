import { buildMembers, perpAxis, stackAt } from "../framing";
import { PIPE_OD } from "../data/fittings";
import { buildJobProject, defaultJob, defaultConstraints, fixtureFlex, FLOOD_RIM_IN, type JobInput } from "../job";
import { dfuFor } from "../rules";
import { cavityCenterZ } from "../openings";
import type { Member, Project, Vec3 } from "../types";
import { cadToInternal, parseFeet } from "../units";
import type { PortNetworkSearchInput } from "./port-network-search";
import type { Lane3Opening, Lane3Site } from "./site";

export interface Lane3AdapterOptions {
  maxTopologies?: number;
  maxBoxes?: number;
  coarseStepIn?: number;
  stationToleranceIn?: number;
}

export type Lane3JobAdaptation =
  | {
      status: "ready";
      input: PortNetworkSearchInput;
      site: Lane3Site;
      project: Project;
      notes: string[];
    }
  | { status: "missing_inputs"; missingInputs: string[] };

const supportedKinds = new Set(["lavatory", "water-closet", "shower", "clothes-washer"]);
const finitePoint = (point: Vec3): boolean => Number.isFinite(point.x) && Number.isFinite(point.y) && Number.isFinite(point.z);

function missing(...fields: string[]): Lane3JobAdaptation {
  return { status: "missing_inputs", missingInputs: [...new Set(fields)] };
}

function parseFeetField(value: unknown): number | undefined {
  if (typeof value !== "string") return undefined;
  const parsed = parseFeet(value);
  return parsed !== null && Number.isFinite(parsed) ? parsed : undefined;
}

function memberForOpening(member: string, index: number, center: Vec3, members: Member[]): Member | undefined {
  const expectedKind: Member["kind"] = member === "joist" ? "joist"
    : member === "stud" ? "stud"
      : member === "subfloor" ? "subfloor"
        : member === "blocking" ? "blocking" : "plate";
  const candidates = members.filter((item) => item.kind === expectedKind);
  if (index > 0) {
    const byId = member === "joist" ? `joist-${index}`
      : member === "stud" ? `stud-${index}`
        : member === "bottom-plate" ? "plate-bottom"
          : member === "top-plate" ? `plate-top-${index}` : undefined;
    const found = byId ? candidates.find((item) => item.id === byId) : undefined;
    if (found) return found;
  }
  const contains = candidates.filter((item) => center.x >= item.box.min.x - 1e-6 && center.x <= item.box.max.x + 1e-6 &&
    center.y >= item.box.min.y - 1e-6 && center.y <= item.box.max.y + 1e-6 &&
    center.z >= item.box.min.z - 1e-6 && center.z <= item.box.max.z + 1e-6);
  if (contains.length) return contains.sort((a, b) => Math.abs(a.box.min.y + a.box.max.y - 2 * center.y) -
    Math.abs(b.box.min.y + b.box.max.y - 2 * center.y))[0];
  return undefined;
}

/**
 * Convert the saved form job into lane3's centerline inputs and a structural
 * sidecar. The authored `job.holes` list is authoritative: project snapshots
 * can lag that list (the reference bathroom snapshot omits hole-4), so holes
 * are rebuilt through buildJobProject rather than copied from the snapshot.
 */
export function adaptJobToLane3(job: JobInput, options: Lane3AdapterOptions = {}): Lane3JobAdaptation {
  if (!job || typeof job !== "object") return missing("job");
  const requiredStrings: Array<keyof JobInput> = [
    "wallLength", "wallHeight", "joistOffset", "joistExtent", "drainX", "drainY", "ventX", "ventY",
  ];
  const required = requiredStrings.filter((key) => parseFeetField(job[key]) === undefined).map(String);
  if (!Array.isArray(job.fixtures) || job.fixtures.length === 0) required.push("fixtures");
  if (!Array.isArray(job.holes)) required.push("holes");
  if (!job.constraints || typeof job.constraints.allowJoistPenetrations !== "boolean" ||
      typeof job.constraints.allowStudPenetrations !== "boolean" || typeof job.constraints.allowBumpOut !== "boolean") {
    required.push("constraints");
  }
  if (!job.drainSize || !job.ventSize || !["horizontal", "vertical"].includes(job.drainOrientation) ||
      !["parallel", "perpendicular"].includes(job.joistRun)) required.push("drain/vent/framing configuration");
  for (const fixture of Array.isArray(job.fixtures) ? job.fixtures : []) {
    if (!fixture || typeof fixture.id !== "string" || !fixture.id.trim()) required.push("fixture ID");
    else if (!supportedKinds.has(fixture.kind)) required.push(`fixture ${fixture.id} kind (${fixture.kind})`);
    for (const axis of ["x", "y", "z"] as const) {
      if (parseFeetField(fixture?.[axis]) === undefined) required.push(`fixture ${fixture?.id ?? "?"}.${axis}`);
    }
  }
  if (required.length) return missing(...required);

  let built: ReturnType<typeof buildJobProject>;
  try {
    built = buildJobProject({ ...job, router: "lane" });
  } catch (error) {
    return missing(`job could not be built: ${error instanceof Error ? error.message : "invalid job"}`);
  }
  if (!built.ok) return missing(...built.errors.map((error) => error.field));
  const project = built.project;
  const drainRun = project.runs.find((run) => run.id === "main-drain");
  const airRun = project.runs.find((run) => run.id === "air-stack");
  if (!drainRun?.points?.length || !airRun?.points?.length) return missing("main drain terminal", "vent stack terminal");
  const mainDrainTerminal = drainRun.points.at(-1)!;
  const ventStackTerminal = airRun.points.at(-1)!;
  const mainStart = drainRun.points[0];
  if (!finitePoint(mainDrainTerminal) || !finitePoint(ventStackTerminal) || !finitePoint(mainStart)) return missing("finite drain/vent terminals");
  const mainLength = Math.hypot(mainDrainTerminal.x - mainStart.x, mainDrainTerminal.z - mainStart.z);
  if (mainLength <= 1e-7) return missing("horizontal main drain direction");
  const frame = {
    origin: { x: mainStart.x, z: mainStart.z },
    axis: { x: (mainDrainTerminal.x - mainStart.x) / mainLength,
      z: (mainDrainTerminal.z - mainStart.z) / mainLength },
  };
  const toLocal = (point: Vec3): Vec3 => {
    const dx = point.x - frame.origin.x;
    const dz = point.z - frame.origin.z;
    return { x: dx * frame.axis.x + dz * frame.axis.z, y: point.y,
      z: dx * frame.axis.z - dz * frame.axis.x };
  };

  const fixtureInputs = job.fixtures.map((fixture) => {
    const x = parseFeetField(fixture.x)!;
    const z = parseFeetField(fixture.z)!;
    const planY = parseFeetField(fixture.y)!;
    const fixtureSpec = project.fixtures.find((entry) => entry.id === fixture.id);
    const drainRun = project.runs.find((run) => run.id === fixtureSpec?.drainRunId);
    const planPoint = cadToInternal({ xFt: x, yFt: planY, zFt: z });
    const outlet = fixture.outlet ?? (fixture.kind === "water-closet" || fixture.kind === "shower" ? "floor" : "wall");
    const sizeIn = drainRun?.size ?? (fixture.kind === "water-closet" ? 3 : 2);
    const outletPoint = outlet === "wall"
      ? { ...planPoint, [perpAxis(project.wall.along)]: cavityCenterZ(project, sizeIn as 1.5 | 2 | 3 | 4) }
      : planPoint;
    const trapSize = dfuFor(fixture.kind, "private").trap;
    return {
      id: fixture.id,
      kind: fixture.kind as "lavatory" | "water-closet" | "shower" | "clothes-washer",
      outlet,
      planPosition: toLocal(planPoint),
      drainOutlet: toLocal(outletPoint),
      outletPosition: { ...outletPoint },
      flexIn: fixtureFlex(fixture),
      floodRimElevationIn: fixtureSpec?.floodRimIn ?? FLOOD_RIM_IN[fixture.kind],
      sizeIn,
      // Match the existing fixture router's required air branch size. This
      // keeps a water closet's 2-inch branch explicit instead of silently
      // emitting every Lane 3 dry vent as 1.5 inches.
      ventSizeIn: fixture.kind === "water-closet" ? 2 : Math.max(1.5, trapSize),
    };
  });
  if (fixtureInputs.some((fixture) => !finitePoint(fixture.drainOutlet) || !Number.isFinite(fixture.floodRimElevationIn))) {
    return missing("finite fixture positions and flood rims");
  }

  let members = buildMembers(project);
  for (const obstacle of project.obstacles ?? []) {
    if (obstacle.removed) continue;
    const size = [obstacle.box.max.x - obstacle.box.min.x, obstacle.box.max.y - obstacle.box.min.y,
      obstacle.box.max.z - obstacle.box.min.z].sort((a, b) => a - b);
    members.push({ id: obstacle.id, kind: "blocking", label: obstacle.label, box: obstacle.box,
      engineered: false, bearing: false, depthIn: Math.max(size[1], size[2]), thicknessIn: size[0] });
  }
  const parsedHoles = project.existingHoles ?? [];
  const openings: Lane3Opening[] = [];
  const openingErrors: string[] = [];
  for (const hole of parsedHoles) {
    const member = memberForOpening(hole.member, hole.index, hole.center, members);
    if (!member) { openingErrors.push(`hole ${hole.id} member`); continue; }
    const axis = hole.member === "joist" ? perpAxis(project.floor.runAxis)
      : hole.member === "subfloor" ? "y" : "x";
    openings.push({ id: hole.id, memberId: member.id, memberKind: member.kind, memberIndex: hole.index,
      center: { ...hole.center }, diameterIn: hole.diameterIn, axis, status: "existing" });
  }
  if (openingErrors.length) return missing(...openingErrors);

  for (const fixture of fixtureInputs.filter((item) => item.outlet === "floor")) {
    const sourceFixture = job.fixtures.find((item) => item.id === fixture.id)!;
    const worldPoint = cadToInternal({ xFt: parseFeetField(sourceFixture.x)!, yFt: parseFeetField(sourceFixture.y)!,
      zFt: parseFeetField(sourceFixture.z)! });
    const floorMember = members.find((member) => member.kind === "subfloor");
    if (!floorMember) { openingErrors.push(`floor outlet ${fixture.id} subfloor member`); continue; }
    const pipeOd = PIPE_OD[fixture.sizeIn as keyof typeof PIPE_OD];
    openings.push({ id: `floor-outlet-${fixture.id}`, memberId: floorMember.id, memberKind: "subfloor", memberIndex: 0,
      center: { x: worldPoint.x, y: (floorMember.box.min.y + floorMember.box.max.y) / 2, z: worldPoint.z },
      diameterIn: pipeOd + project.holeClearanceIn, axis: "y", status: "existing" });
  }
  // The entered vent stack is an existing physical pipe. Preserve its known
  // penetrations through plates/subfloor so a newly routed air header can
  // rise inside the wall and connect to the stack above the top plates.
  const stackCenter = stackAt(project, 0);
  const stackOd = PIPE_OD[project.stack.size as keyof typeof PIPE_OD] ?? project.stack.size;
  for (const member of members.filter((item) => item.kind === "plate" || item.kind === "subfloor")) {
    const crossesStack = stackCenter.x >= member.box.min.x - 1e-6 && stackCenter.x <= member.box.max.x + 1e-6 &&
      stackCenter.z >= member.box.min.z - 1e-6 && stackCenter.z <= member.box.max.z + 1e-6 &&
      member.box.max.y >= member.box.min.y;
    if (!crossesStack) continue;
    openings.push({ id: `existing-stack:${member.id}`, memberId: member.id, memberKind: member.kind,
      memberIndex: 0, center: { x: stackCenter.x, y: (member.box.min.y + member.box.max.y) / 2, z: stackCenter.z },
      diameterIn: stackOd, axis: "y", status: "existing" });
  }
  if (openingErrors.length) return missing(...openingErrors);

  const site: Lane3Site = {
    members,
    openings,
    wallAlong: project.wall.along,
    fixtureOutlets: Object.fromEntries(fixtureInputs.map((fixture) => [fixture.id, fixture.outlet])),
    fixtureOutletPoints: Object.fromEntries(fixtureInputs.map((fixture) => [fixture.id, fixture.outletPosition])),
    fixtureFlexIn: Object.fromEntries(fixtureInputs.map((fixture) => [fixture.id, fixture.flexIn])),
    washerBoxes: (project.washerBoxes ?? []).map((item) => ({ ...item, min: { ...item.min }, max: { ...item.max } })),
    constraints: project.constraints ?? defaultConstraints(),
    pipeClearanceIn: project.pipeClearanceIn,
    holeClearanceIn: project.holeClearanceIn,
  };
  const input: PortNetworkSearchInput = {
    fixtures: fixtureInputs,
    mainDrainStart: toLocal(mainStart),
    mainDrainTerminal: { point: toLocal(mainDrainTerminal), sizeIn: drainRun.size },
    ventStackTerminal: toLocal(ventStackTerminal),
    maxTopologies: options.maxTopologies ?? 10000,
    maxBoxes: options.maxBoxes ?? 100000,
    coarseStepIn: options.coarseStepIn ?? 12,
    stationToleranceIn: options.stationToleranceIn,
    site,
    frame,
  };
  return { status: "ready", input, site, project,
    notes: ["Fixture and framing coordinates are internal inches; existing openings are derived from job.holes, not a saved preview project's existingHoles list."] };
}

export function defaultLane3Job(): JobInput {
  return { ...defaultJob(), constraints: { ...defaultConstraints() } };
}
