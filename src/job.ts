import type { CostWeights } from "./cost";
import { joistClearBand, placeSlopedDrain } from "./envelope";
import { fromJoistIn, resolveObstacles, type ObstacleInput } from "./obstacles";
import { PIPE_OD } from "./data/fittings";
import { applyTopology, designFixtureRoute, designSharedGroup, measureTrapMargins, refreshCleanout, sharedGroups, type FixtureRouteInput, type Lane } from "./fixture-route";
import { routeLane } from "./lane/router";
import { clearPipeClashes, pinExisting, searchMoves } from "./moves";
import { cavityCenterZ, defaultOutlet, effectiveJoist, freshJoistBores, furringExtra, holeLimitProblems, memberCenters, newJoistBoresAllowed, planBumpOuts, subfloorCrossings, underWall } from "./openings";
import { dfuFor, UPC_TRAP_ARM } from "./rules";
import { buildMembers, joistDepth, perpAxis, wallTopIn } from "./framing";
import { buildCandidates } from "./route";
import type { DrainOutlet, ExistingHole, FixtureKind, JoistChoice, JoistKind, Nominal, PlannerConstraints, PlannerProblem, Project, RouteOptions, StudKind, Vec3 } from "./types";
import { cadToInternal, parseFeet } from "./units";
import { hostIsHorizontal, commitEntryRoll } from "./dwv/orient";
import { crossings, formatSquareNote, squareRuns } from "./dwv/square";
import { dist, formatFtIn, segmentProximity, v } from "./geom";

/**
 * Flood-rim heights above the subfloor, in inches.
 * Lavatory, water closet, washer, and tub match the sample project.
 * A kitchen sink is not in the sample; 36 inches is a typical counter rim.
 */
export const FLOOD_RIM_IN: Record<FixtureKind, number> = {
  lavatory: 31,
  "water-closet": 15,
  "clothes-washer": 42,
  bathtub: 14,
  "kitchen-sink": 36,
  shower: 6,
  "floor-drain": 0,
};

export type JobDirection = "+X" | "-X" | "+Y" | "-Y";

export type SectionId = "job" | "wall" | "joists" | "drain" | "vent" | "constraints" | "openings" | "fixtures" | "code" | "autosave";

export interface FixtureInput {
  id: string;
  kind: FixtureKind;
  x: string;
  y: string;
  z: string;
  /** False when this fixture card is collapsed. */
  open?: boolean;
  /** Omitted uses the type's default: floor for tub, shower, water closet, and floor drain. */
  outlet?: DrainOutlet;
  /** Omitted or "default" follows the job constraint. */
  joistPenetrations?: JoistChoice;
  /**
   * "auto" groups nearby wall outlets on this wall. "none" keeps a private
   * riser. A fixture id shares with that fixture even when it is farther away.
   * Omitted means auto.
   */
  shareRiser?: string;
  /**
   * Lavatory only. "wall" is a wall-mount and does not slide. "vanity" may.
   * Omitted on a lavatory means vanity.
   */
  mount?: "vanity" | "wall";
  /**
   * Inches this fixture may slide along the wall, either way. Blank means the
   * default: 3 for a vanity lavatory, 0 for a wall-mount lavatory and everything else.
   */
  flexIn?: string;
}

export interface ExistingHoleInput {
  id: string;
  member: "joist" | "stud" | "bottom-plate" | "top-plate" | "subfloor";
  /** Member number, or a feet position along that grid. */
  which: string;
  x: string;
  y: string;
  z: string;
  /** Inches. */
  diameter: string;
  open?: boolean;
}

export interface JobInput {
  name: string;
  wallLength: string;
  studKind: StudKind;
  studSpacingIn: number;
  /** First stud center along X, in feet. 0 puts that center on the origin. */
  studOffset: string;
  bearing: boolean;
  /** Floor to the top of the double top plate, in feet. */
  wallHeight: string;
  joistRun: "parallel" | "perpendicular";
  joistKind: JoistKind;
  joistSpacingIn: number;
  /**
   * First joist center, in feet. Along X when the joists are perpendicular to the wall,
   * and along Y when they run parallel to it.
   */
  joistOffset: string;
  /** How far the floor reaches in +Y, in feet. */
  joistExtent: string;
  /**
   * Subfloor layers over the joists. Omitted means one layer.
   * Fixture outlets, flanges, and trap heights are measured from the top of the finished subfloor.
   * Adding a layer raises that floor. Joists, the existing main, and an existing stack stay where they are.
   */
  subfloorLayers?: number;
  /** Thickness of one subfloor layer, inches. Omitted means 0.75. */
  subfloorLayerIn?: number;
  /**
   * Charlotte Pipe DC-DWV dimensions for the tub or shower trap, the closet bend, and quarter bends.
   * Omitted or false keeps the generic trap and hub.
   */
  catalogFittings?: boolean;
  drainSize: Nominal;
  drainOrientation: "horizontal" | "vertical";
  drainX: string;
  drainY: string;
  drainTopZ: string;
  drainBottomZ: string;
  /**
   * Horizontal main centerline, measured from the joist top. Negative is below the joists.
   * Omitted on older jobs: `drainZ` is the finished-floor elevation, read at this job's subfloor thickness.
   */
  drainFromJoist?: string;
  /** Existing stack bottom, from the joist top. Omitted: `drainBottomZ` is finished-floor, read at this subfloor. */
  drainBottomFromJoist?: string;
  /** Existing stack top, from the joist top. Omitted: `drainTopZ` is finished-floor, read at this subfloor. */
  drainTopFromJoist?: string;
  /** Elevation of a horizontal drain above the finished floor. Kept so older jobs still import. */
  drainZ: string;
  /** Blocking or strongbacks on the joist bottom. Omitted means none. */
  obstacles?: ObstacleInput[];
  drainDir: JobDirection;
  drainLength: string;
  ventX: string;
  ventY: string;
  ventSize: Nominal;
  /**
   * Existing stack base, from the joist top, the same datum as the main.
   * Omitted: the stack starts in the joist band.
   */
  ventBaseFromJoist?: string;
  /**
   * Existing stack top, from the joist top. Omitted when the stack goes through the roof,
   * and the top is the wall height.
   */
  ventTopFromJoist?: string;
  /** False stops the stack at ventTopFromJoist. Omitted or true runs it up through the roof line. */
  ventThroughRoof?: boolean;
  /** Omitted is a vertical stack. Horizontal is a run at the base elevation. */
  ventOrientation?: "vertical" | "horizontal";
  /** Length of a horizontal existing stack, in feet. */
  ventLength?: string;
  ventDir?: JobDirection;
  fixtures: FixtureInput[];
  holes: ExistingHoleInput[];
  constraints: PlannerConstraints;
  /** Set by the alternatives search. The form leaves this empty. */
  routeOptions?: RouteOptions;
  /** Absent means the built-in costs. A check run sets this to move the plan, not the rules. */
  costWeights?: CostWeights;
  /** Runs the router must keep. Checking "done" writes one. Unchecking removes it. */
  frozenRuns?: FrozenRun[];
  /** Per-run cleanout choice. Omitted runs stay on auto. */
  cleanoutByRun?: Record<string, "auto" | "none" | "user">;
  /** Missing keys stay open. */
  sections?: Partial<Record<SectionId, boolean>>;
  material: Project["material"];
  profile: Project["profile"];
  slopeInPerFt: number;
  /** Null turns autosave off. */
  autosaveSeconds: number | null;
  /**
   * classic keeps today's router. lane runs the lane graph beside it.
   * Omitted means classic, which stays the default until the lane router wins.
   */
  router?: "classic" | "lane";
}

/** A routed run saved back into the job. The points stay, and the router plans around them. */
export interface FrozenRun {
  id: string;
  name: string;
  service: "drain" | "vent";
  size: Nominal;
  points: Vec3[];
}

export interface FieldError {
  field: string;
  message: string;
}

export type JobBuild =
  | { ok: true; project: Project; problems: PlannerProblem[] }
  | { ok: false; errors: FieldError[]; problems: PlannerProblem[] };

export function defaultConstraints(): PlannerConstraints {
  return {
    allowJoistPenetrations: false,
    allowStudPenetrations: true,
    allowSixteenthBends: false,
    allowBumpOut: false,
    minHoleClearanceAbovePlateIn: 2,
  };
}

export function clampHoleClearance(value: number): number {
  if (!Number.isFinite(value)) return 2;
  return Math.max(1, value);
}

/** Vanity lavatories may slide ±3". A wall-mount lavatory, and every other fixture, stays put unless the card says otherwise. */
export function fixtureFlex(fixture: FixtureInput): number {
  const raw = fixture.flexIn?.trim() ?? "";
  if (raw !== "") {
    const parsed = Number(raw);
    if (Number.isFinite(parsed)) return Math.max(0, parsed);
  }
  if (fixture.kind === "lavatory" && fixture.mount !== "wall") return 3;
  return 0;
}

const DEFAULT_LAYER_IN = 0.75;
const PLATES_IN = 4.5;

/** Finished subfloor thickness. One 3/4" layer unless the job says otherwise. */
export function subfloorThickness(job: Pick<JobInput, "subfloorLayers" | "subfloorLayerIn">): number {
  const layers = Number(job.subfloorLayers);
  const layer = Number(job.subfloorLayerIn);
  const count = Number.isFinite(layers) && layers >= 1 ? Math.round(layers) : 1;
  const each = Number.isFinite(layer) && layer > 0 ? layer : DEFAULT_LAYER_IN;
  return count * each;
}

export function defaultJob(): JobInput {
  return {
    name: "New job",
    wallLength: "12",
    studKind: "2x4",
    studSpacingIn: 16,
    studOffset: "0",
    bearing: false,
    wallHeight: "8",
    joistRun: "perpendicular",
    joistKind: "2x10",
    joistSpacingIn: 16,
    joistOffset: "0",
    joistExtent: "12",
    subfloorLayers: 1,
    subfloorLayerIn: 0.75,
    drainSize: 3,
    drainOrientation: "vertical",
    drainX: "8",
    drainY: '1.75"',
    drainTopZ: "8",
    drainBottomZ: "-1.5",
    drainZ: "-1",
    drainDir: "+X",
    drainLength: "12",
    ventX: "6",
    ventY: '1.75"',
    ventSize: 2,
    fixtures: [
      {
        id: "fixture-1",
        kind: "lavatory",
        x: "4",
        y: "2",
        z: "2'7\"",
        open: true,
      },
    ],
    holes: [],
    constraints: defaultConstraints(),
    sections: {},
    material: "ABS",
    profile: "upc-wa",
    slopeInPerFt: 0.25,
    autosaveSeconds: 30,
  };
}

export function floodRimFeet(kind: FixtureKind): number {
  return FLOOD_RIM_IN[kind] / 12;
}

export function buildJobProject(job: JobInput): JobBuild {
  const errors: FieldError[] = [];
  const feet = (field: string, raw: string, label: string): number => {
    const parsed = parseFeet(raw);
    if (parsed === null) {
      errors.push({ field, message: `${label} needs feet, like 12 or 3'6".` });
      return 0;
    }
    return parsed;
  };
  const positive = (field: string, raw: string, label: string): number => {
    const parsed = feet(field, raw, label);
    if (errors.some((error) => error.field === field)) return 0;
    if (parsed <= 0) {
      errors.push({ field, message: `${label} has to be greater than zero.` });
      return 0;
    }
    return parsed;
  };

  const wallLengthFt = positive("wallLength", job.wallLength, "Wall length");
  const wallHeightFt = positive("wallHeight", job.wallHeight, "Wall height");
  const extentFt = positive("joistExtent", job.joistExtent, "Joist extent");
  const studOffsetFt = feet("studOffset", job.studOffset ?? "0", "Stud offset");
  const joistOffsetFt = feet("joistOffset", job.joistOffset ?? "0", "Joist offset");
  const drainX = feet("drainX", job.drainX, "Drain X");
  const drainY = feet("drainY", job.drainY, "Drain Y");
  const vertical = job.drainOrientation === "vertical";
  const drainTop = vertical && !job.drainTopFromJoist?.trim() ? feet("drainTopZ", job.drainTopZ, "Drain top Z") : 0;
  const drainBottom = vertical && !job.drainBottomFromJoist?.trim() ? feet("drainBottomZ", job.drainBottomZ, "Drain bottom Z") : 0;
  if (!vertical && !job.drainFromJoist?.trim()) feet("drainZ", job.drainZ, "Drain Z");
  if (job.drainFromJoist?.trim()) feet("drainFromJoist", job.drainFromJoist, "Main from joist top");
  if (vertical && job.drainBottomFromJoist?.trim()) feet("drainBottomFromJoist", job.drainBottomFromJoist, "Stack bottom from joist top");
  if (vertical && job.drainTopFromJoist?.trim()) feet("drainTopFromJoist", job.drainTopFromJoist, "Stack top from joist top");
  const drainLengthFt = vertical ? 0 : positive("drainLength", job.drainLength, "Drain length");
  const ventX = feet("ventX", job.ventX, "Air stack X");
  const ventY = feet("ventY", job.ventY, "Air stack Y");
  const fixtures = job.fixtures ?? [];
  if (!fixtures.length) errors.push({ field: "fixtures", message: "Add a fixture." });
  const parsedFixtures = fixtures.map((fixture) => ({
    fixture,
    x: feet(`fixture:${fixture.id}:x`, fixture.x, "Fixture X"),
    y: feet(`fixture:${fixture.id}:y`, fixture.y, "Fixture Y"),
    z: feet(`fixture:${fixture.id}:z`, fixture.z, "Fixture Z"),
  }));
  if (vertical && !job.drainTopFromJoist?.trim() && !errors.some((error) => error.field === "drainTopZ" || error.field === "drainBottomZ") && drainTop <= drainBottom) {
    errors.push({ field: "drainTopZ", message: "Drain top Z has to be above bottom Z." });
  }
  if (vertical && job.drainTopFromJoist?.trim() && job.drainBottomFromJoist?.trim()) {
    const top = fromJoistIn(job.drainTopFromJoist, job.drainTopZ, subfloorThickness(job));
    const bottom = fromJoistIn(job.drainBottomFromJoist, job.drainBottomZ, subfloorThickness(job));
    if (top <= bottom) errors.push({ field: "drainTopFromJoist", message: "Stack top has to be above the stack bottom." });
  }
  const structural = errors.filter((error) => !error.field.startsWith("fixture:"));
  const fixtureErrors = errors.filter((error) => error.field.startsWith("fixture:"));
  if (structural.length) {
    return { ok: false, errors: structural, problems: errors.map((error, index) => fieldProblem(error, index)) };
  }

  const wallLengthIn = wallLengthFt * 12;
  const wallHeightIn = wallHeightFt * 12;
  const extentIn = extentFt * 12;
  const studHeightIn = Math.max(1, wallHeightIn - PLATES_IN);
  const parallel = job.joistRun === "parallel";
  const spaced = gridAlong(parallel ? extentIn : wallLengthIn, job.joistSpacingIn, joistOffsetFt * 12);

  const project: Project = {
    name: job.name.trim() || "New job",
    material: job.material,
    profile: job.profile,
    slopeInPerFt: job.slopeInPerFt,
    holeClearanceIn: 0.125,
    pipeClearanceIn: 0.25,
    catalogFittings: job.catalogFittings === true,
    subfloorIn: subfloorThickness(job),
    floor: {
      joistKind: job.joistKind,
      iJoistDepthIn: 11.875,
      iJoistFlangeIn: 2.5,
      spacingIn: job.joistSpacingIn,
      runAxis: parallel ? "x" : "z",
      firstCenterIn: spaced.first,
      count: spaced.count,
      runStartIn: 0,
      runEndIn: parallel ? wallLengthIn : extentIn,
      // Finished floor stays at internal Y = 0, which is where flanges and traps are measured.
      // Joists are the fixed structure, so a thicker subfloor puts them lower in these coordinates.
      // That is the finished floor rising. The existing main uses the same joist datum.
      topIn: -subfloorThickness(job),
    },
    wall: {
      studKind: job.studKind,
      spacingIn: job.studSpacingIn,
      along: "x",
      startIn: 0,
      lengthIn: wallLengthIn,
      faceIn: 0,
      bearing: job.bearing,
      studHeightIn,
      firstCenterIn: studOffsetFt * 12,
    },
    stack: {
      size: job.drainOrientation === "vertical" ? job.drainSize : job.ventSize,
      alongIn: 0,
      bottomIn: 0,
      topIn: wallHeightIn,
    },
    blocking: [],
    runs: [],
    fixtures: [],
    constraints: {
      ...(job.constraints ?? defaultConstraints()),
      minHoleClearanceAbovePlateIn: clampHoleClearance(job.constraints?.minHoleClearanceAbovePlateIn ?? 2),
      allowBumpOut: job.constraints?.allowBumpOut === true,
    },
    existingHoles: [],
    markers: [],
    routeOptions: job.routeOptions,
    costWeights: job.costWeights,
    obstacles: [],
  };
  project.obstacles = resolveObstacles(project, job.obstacles ?? []);
  project.existingHoles = parseHoles(project, job);

  const ventPlan = cadToInternal({ xFt: ventX, yFt: ventY, zFt: 0 });
  const ventRadius = PIPE_OD[job.ventSize] / 2;
  const ventBand = joistClearBand(project, job.ventSize);
  const ventBottom = ventBand ? ventBand.low : project.floor.topIn;
  const ventTop = wallTopIn(project) - ventRadius;

  let drainStart: Vec3;
  let drainEnd: Vec3;
  if (job.drainOrientation === "vertical") {
    const bottomFromJoist = fromJoistIn(job.drainBottomFromJoist, job.drainBottomZ, project.subfloorIn);
    const topFromJoist = fromJoistIn(job.drainTopFromJoist, job.drainTopZ, project.subfloorIn);
    drainStart = cadToInternal({ xFt: drainX, yFt: drainY, zFt: 0 });
    drainEnd = cadToInternal({ xFt: drainX, yFt: drainY, zFt: 0 });
    drainStart.y = project.floor.topIn + bottomFromJoist;
    drainEnd.y = project.floor.topIn + topFromJoist;
    const band = joistClearBand(project, job.drainSize);
    const radius = PIPE_OD[job.drainSize] / 2;
    if (band) drainStart.y = Math.max(drainStart.y, band.low);
    drainEnd.y = Math.min(drainEnd.y, wallTopIn(project) - radius);
    if (drainEnd.y <= drainStart.y) drainEnd.y = drainStart.y + 12;
    if (project.constraints?.allowBumpOut && furringExtra(project, job.drainSize) > 0) {
      const z = cavityCenterZ(project, job.drainSize);
      drainStart.z = z;
      drainEnd.z = z;
    }
    project.stack = {
      size: job.drainSize,
      alongIn: drainStart.x,
      perpIn: drainStart.z,
      bottomIn: drainStart.y,
      topIn: drainEnd.y,
    };
  } else {
    const mainFromJoist = fromJoistIn(job.drainFromJoist, job.drainZ, project.subfloorIn);
    drainStart = cadToInternal({ xFt: drainX, yFt: drainY, zFt: 0 });
    drainStart.y = project.floor.topIn + mainFromJoist;
    const fallIn = drainLengthFt * job.slopeInPerFt;
    drainEnd = addDir(drainStart, job.drainDir, drainLengthFt * 12, fallIn);
    // Keep the stated elevation when the outside diameter fits the joists
    // inside the floor. The run may leave the joist depth after it passes the floor.
    const radius = PIPE_OD[job.drainSize] / 2;
    const wood = {
      low: project.floor.topIn - joistDepth(project.floor) + radius,
      high: project.floor.topIn - radius,
    };
    if (wood.high >= wood.low) {
      const axis = project.floor.runAxis;
      const span = drainEnd[axis] - drainStart[axis];
      const edge = span >= 0 ? Math.min(drainEnd[axis], project.floor.runEndIn) : Math.max(drainEnd[axis], project.floor.runStartIn);
      const t = Math.abs(span) < 1e-6 ? 1 : Math.max(0, Math.min(1, (edge - drainStart[axis]) / span));
      const fallInside = (drainStart.y - drainEnd.y) * t;
      const placed = placeSlopedDrain(drainStart.y, fallInside, wood);
      const shift = placed.startY - drainStart.y;
      drainStart.y += shift;
      drainEnd.y += shift;
    }
    const stackRun = existingStack(job, project, ventPlan, ventBottom, ventTop, ventRadius, wallHeightIn);
    project.stack = stackRun.stack;
    project.runs = [
      {
        id: "main-drain",
        name: `${job.drainSize}" horizontal drain`,
        service: "drain",
        size: job.drainSize,
        points: [drainStart, drainEnd],
      },
      stackRun.run,
    ];
  }

  if (job.drainOrientation === "vertical") {
    const airBottom = v(drainStart.x, drainStart.y, drainStart.z);
    const airTop = v(drainEnd.x, drainEnd.y, drainEnd.z);
    project.runs = [
      {
        id: "main-drain",
        name: `${job.drainSize}" main drain`,
        service: "drain",
        size: job.drainSize,
        points: [drainStart, drainEnd],
        existing: true,
      },
      {
        id: "air-stack",
        name: `${job.drainSize}" air stack`,
        service: "vent",
        size: job.drainSize,
        points: [airBottom, airTop],
        existing: true,
      },
    ];
  }
  project.fixtures = [];
  const routeProblems: PlannerProblem[] = fixtureErrors.map((error, index) => fieldProblem(error, index));
  const lanes: Lane[] = [];
  const ready = parsedFixtures.filter((parsed) => !fixtureErrors.some((error) => error.field.startsWith(`fixture:${parsed.fixture.id}:`)));
  const inputs = new Map<string, FixtureRouteInput>();
  for (const parsed of ready) {
    const entry = dfuFor(parsed.fixture.kind, "private");
    inputs.set(parsed.fixture.id, {
      project,
      fixtureId: parsed.fixture.id,
      name: entry.label,
      kind: parsed.fixture.kind,
      outlet: parsed.fixture.outlet ?? defaultOutlet(parsed.fixture.kind),
      at: cadToInternal({ xFt: parsed.x, yFt: parsed.y, zFt: parsed.z }),
      floodRimIn: FLOOD_RIM_IN[parsed.fixture.kind],
      drainSize: entry.minDrain,
      ventSize: parsed.fixture.kind === "water-closet" ? 2 : entry.trap >= 1.5 ? entry.trap : 1.5,
      mainStart: drainStart,
      mainEnd: drainEnd,
      verticalMain: job.drainOrientation === "vertical",
      allowJoist: effectiveJoist(project, parsed.fixture.joistPenetrations),
      lanes,
      shareWith: parsed.fixture.shareRiser ?? "auto",
      flexIn: fixtureFlex(parsed.fixture),
    });
  }
  if (job.router === "lane") {
    applyFrozen(project, job.frozenRuns ?? []);
    const lane = routeLane(
      project,
      [...inputs.values()].map((input) => ({
        fixtureId: input.fixtureId,
        name: input.name,
        kind: input.kind,
        outlet: input.outlet,
        at: input.at,
        floodRimIn: input.floodRimIn,
        drainSize: input.drainSize,
        ventSize: input.ventSize,
        allowJoist: input.allowJoist,
      })),
    );
    const keep = new Set(["main-drain", "air-stack", ...(job.frozenRuns ?? []).map((item) => item.id)]);
    project.runs = project.runs.filter((run) => keep.has(run.id));
    project.runs.push(...lane.runs);
    project.fixtures = lane.fixtures;
    project.guides = lane.guides;
    project.routeMoves = lane.moves;
    project.lane = lane.report;
    project.markers = lane.markers;
    routeProblems.push(...lane.problems, ...holeLimitProblems(project));
    enforceSquare(project, routeProblems);
    return { ok: true, project, problems: routeProblems };
  }
  const grouped = new Set<string>();
  for (const group of sharedGroups([...inputs.values()])) {
    for (const member of group) grouped.add(member.fixtureId);
    try {
      const designed = designSharedGroup(group);
      routeProblems.push(...designed.problems);
      const stackId = `${designed.id}-drain`;
      const ventId = `${designed.id}-vent`;
      const plateId = `${designed.id}-vent-riser`;
      project.runs.push({
        id: stackId,
        name: "Shared drain",
        service: "drain",
        size: designed.stackSize,
        points: designed.stack,
        omitTrap: true,
        search: {
          mode: "drain-to-stack",
          from: designed.stack[0],
          joinY: designed.stack[designed.stack.length - 1]?.y ?? 0,
          target: designed.stack[designed.stack.length - 1] ?? designed.stack[0],
          locked: true,
        },
      });
      if (designed.vent.length >= 2) {
        project.runs.push({
          id: ventId,
          name: "Shared vent",
          service: "vent",
          size: designed.ventSize,
          points: designed.vent,
          search: {
            mode: "vent-to-stack",
            from: designed.vent[0],
            joinY: designed.vent[designed.vent.length - 1].y,
            floodRimIn: Math.max(...group.map((item) => item.floodRimIn)),
            target: designed.vent[designed.vent.length - 1],
            locked: true,
          },
        });
      }
      if (designed.plateVent.length >= 2) {
        project.runs.push({
          id: plateId,
          name: "Shared vent riser",
          service: "vent",
          size: designed.ventSize,
          points: designed.plateVent,
          search: {
            mode: "vent-to-stack",
            from: designed.plateVent[0],
            joinY: designed.plateVent[designed.plateVent.length - 1].y,
            floodRimIn: Math.max(...group.map((item) => item.floodRimIn)),
            target: designed.plateVent[designed.plateVent.length - 1],
            locked: true,
          },
        });
      }
      if (designed.cleanout.length >= 2) {
        project.runs.push({
          id: `${designed.id}-cleanout`,
          name: "Cleanout",
          service: "drain",
          size: designed.stackSize,
          points: designed.cleanout,
          omitTrap: true,
          search: {
            mode: "drain-to-stack",
            from: designed.cleanout[0],
            joinY: designed.cleanout[0].y,
            target: designed.cleanout[designed.cleanout.length - 1],
            locked: true,
          },
        });
      }
      for (const arm of designed.arms) {
        const source = inputs.get(arm.fixtureId);
        if (!source) continue;
        if (arm.guide) {
          project.guides = project.guides ?? [];
          project.guides.push(arm.guide);
        }
        if (arm.washerBox) {
          project.washerBoxes = project.washerBoxes ?? [];
          project.washerBoxes.push(arm.washerBox);
        }
        project.runs.push({
          id: `${arm.fixtureId}-drain`,
          name: `${source.name} drain`,
          service: "drain",
          size: source.drainSize,
          points: arm.drain,
          armFrom: arm.armFrom,
          omitTrap: arm.omitTrap,
          cleanoutAt: arm.cleanoutAt ? [arm.cleanoutAt] : undefined,
          search: {
            mode: "drain-to-stack",
            from: arm.drain[0],
            joinY: arm.drain[arm.drain.length - 1]?.y ?? 0,
            target: arm.drain[arm.drain.length - 1] ?? arm.drain[0],
            locked: true,
          },
        });
        project.fixtures.push({
          id: arm.fixtureId,
          name: source.name,
          kind: source.kind,
          occupancy: "private",
          drainRunId: `${arm.fixtureId}-drain`,
          ventRunId: designed.vent.length >= 2 ? ventId : undefined,
          ventTie: arm.ventTie,
          floodRimIn: source.floodRimIn,
          outlet: source.outlet,
          allowJoist: source.allowJoist,
        });
        if (arm.problems.some((item) => item.severity === "fail") || designed.problems.some((item) => item.severity === "fail" && item.fixtureId === arm.fixtureId)) {
          project.markers?.push({ fixtureId: arm.fixtureId, at: source.at });
        }
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unknown routing error";
      for (const member of group) {
        routeProblems.push({
          id: `${member.fixtureId}:threw`,
          severity: "fail",
          fixtureId: member.fixtureId,
          sectionId: "fixtures",
          message: `${member.name} failed while routing: ${message}`,
        });
        project.markers?.push({ fixtureId: member.fixtureId, at: member.at });
      }
    }
  }

  for (const parsed of parsedFixtures) {
    if (fixtureErrors.some((error) => error.field.startsWith(`fixture:${parsed.fixture.id}:`))) continue;
    if (grouped.has(parsed.fixture.id)) continue;
    const fixture = cadToInternal({ xFt: parsed.x, yFt: parsed.y, zFt: parsed.z });
    const floodRimIn = FLOOD_RIM_IN[parsed.fixture.kind];
    const entry = dfuFor(parsed.fixture.kind, "private");
    const fixtureDrainSize = entry.minDrain;
    const fixtureVentSize: Nominal = parsed.fixture.kind === "water-closet" ? 2 : entry.trap >= 1.5 ? entry.trap : 1.5;
    const drainId = `${parsed.fixture.id}-drain`;
    const ventId = `${parsed.fixture.id}-vent`;
    const prepared = inputs.get(parsed.fixture.id);
    try {
      const routed = designFixtureRoute(
        prepared ?? {
        project,
        fixtureId: parsed.fixture.id,
        name: entry.label,
        kind: parsed.fixture.kind,
        outlet: parsed.fixture.outlet ?? defaultOutlet(parsed.fixture.kind),
        at: fixture,
        floodRimIn,
        drainSize: fixtureDrainSize,
        ventSize: fixtureVentSize,
        mainStart: drainStart,
        mainEnd: drainEnd,
        verticalMain: job.drainOrientation === "vertical",
        allowJoist: effectiveJoist(project, parsed.fixture.joistPenetrations),
        lanes,
      },
      );
      routeProblems.push(...routed.problems);
      if (routed.failed || routed.drain.length < 2) {
        project.markers?.push({ fixtureId: parsed.fixture.id, at: fixture });
        if (!routed.problems.length) {
          routeProblems.push({
            id: `${parsed.fixture.id}:route`,
            severity: "fail",
            fixtureId: parsed.fixture.id,
            sectionId: "fixtures",
            message: `${entry.label} could not be routed.`,
          });
        }
        continue;
      }
      const connection = routed.drain[routed.drain.length - 1];
      if (routed.guide) {
        project.guides = project.guides ?? [];
        project.guides.push(routed.guide);
      }
      if (routed.washerBox) {
        project.washerBoxes = project.washerBoxes ?? [];
        project.washerBoxes.push(routed.washerBox);
      }
      project.runs.push({
        id: drainId,
        name: `${entry.label} drain`,
        service: "drain",
        size: fixtureDrainSize,
        points: routed.drain,
        armFrom: routed.armFrom,
        omitTrap: routed.omitTrap,
        search: {
          mode: "drain-to-stack",
          from: routed.drain[0],
          joinY: connection.y,
          target: connection,
          locked: true,
        },
      });
      if (routed.vent.length >= 2) {
        const ventTarget = routed.vent[routed.vent.length - 1];
        project.runs.push({
          id: ventId,
          name: `${entry.label} vent`,
          service: "vent",
          size: fixtureVentSize,
          points: routed.vent,
          search: {
            mode: "vent-to-stack",
            from: routed.ventTie,
            joinY: ventTarget.y,
            floodRimIn,
            target: ventTarget,
            locked: true,
          },
        });
      }
      project.fixtures.push({
        id: parsed.fixture.id,
        name: entry.label,
        kind: parsed.fixture.kind,
        occupancy: "private",
        drainRunId: drainId,
        ventRunId: routed.vent.length >= 2 ? ventId : undefined,
        ventTie: routed.ventTie,
        floodRimIn,
        outlet: parsed.fixture.outlet ?? defaultOutlet(parsed.fixture.kind),
        allowJoist: prepared?.allowJoist ?? effectiveJoist(project, parsed.fixture.joistPenetrations),
      });
      if (routed.problems.some((problem) => problem.severity === "fail")) {
        project.markers?.push({ fixtureId: parsed.fixture.id, at: fixture });
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unknown routing error";
      routeProblems.push({
        id: `${parsed.fixture.id}:threw`,
        severity: "fail",
        fixtureId: parsed.fixture.id,
        sectionId: "fixtures",
        message: `${entry.label} failed while routing: ${message}`,
      });
      project.markers?.push({ fixtureId: parsed.fixture.id, at: fixture });
    }
  }

  applyTopology(project);
  const closet = project.fixtures.find((fixture) => fixture.kind === "water-closet");
  if (closet?.ventRunId) {
    for (let i = routeProblems.length - 1; i >= 0; i--) {
      if (routeProblems[i].fixtureId === closet.id && /no legal vent/i.test(routeProblems[i].message)) routeProblems.splice(i, 1);
    }
  }
  applyRecommended(project);
  seatVentTies(project);
  applyRecommended(project);
  for (const run of project.runs) {
    const choice = job.cleanoutByRun?.[run.id];
    if (choice) run.cleanout = choice;
  }
  applyFrozen(project, job.frozenRuns ?? []);
  pinExisting(project);
  project.bumpOuts = planBumpOuts(project);
  routeProblems.push(...holeLimitProblems(project));
  routeProblems.push(...floorHoleProblems(project));
  const options = project.routeOptions;
  const lockTopology = options?.wcVent === "dry" || (!!options?.tubJoin && options.tubJoin !== "auto") || (!!options?.group && options.group !== "auto");
  const searched = searchMoves(project, routeProblems, lockTopology);
  refreshCleanout(project);
  clearPipeClashes(project);
  refreshCleanout(project);
  clearPipeClashes(project);
  project.trapMargins = measureTrapMargins(project);
  const stillFailed = new Set(searched.filter((problem) => problem.severity === "fail" && problem.fixtureId).map((problem) => problem.fixtureId));
  project.markers = (project.markers ?? []).filter((marker) => stillFailed.has(marker.fixtureId));
  for (const margin of project.trapMargins) {
    if (margin.status !== "fail") continue;
    searched.push({
      id: `trap-bottom:${margin.runId}`,
      severity: "fail",
      message: `${margin.name}: the trap bottom is ${(-margin.bottomMarginIn).toFixed(2)}" past the joist bottom. The U would stick into the ceiling below.`,
    });
  }
  enforceDrainRolls(project, searched);
  enforceSquare(project, searched);
  refreshCleanout(project);
  return { ok: true, project, problems: searched };
}

/**
 * A hole through a joist, stud, or plate is square to that member.
 * When the bay can hold the elbows, the bend moves out of the bore. When it cannot, the run is dropped.
 */
function enforceSquare(project: Project, problems: PlannerProblem[]): void {
  const notes = squareRuns(project);
  const members = buildMembers(project);
  const dropped = new Set<string>();
  for (const run of [...project.runs]) {
    if (run.existing || run.id === "main-drain" || run.id === "air-stack") continue;
    const bad = crossings(project, run.points, members).filter((item) => item.reason === "angle");
    if (!bad.length) continue;
    const hit = bad[0];
    project.runs = project.runs.filter((item) => item.id !== run.id);
    dropped.add(run.id);
    const fixture = project.fixtures.find((item) => item.drainRunId === run.id || item.ventRunId === run.id);
    const name = fixture?.name ?? run.name;
    const message = `${name} has no valid route. The pipe would cross ${hit.member.label} ${hit.skewDeg.toFixed(0)}° off square, and the bay is too short for the bend to sit outside the bore.`;
    problems.push({ id: `${run.id}:square`, severity: "fail", fixtureId: fixture?.id, sectionId: "fixtures", message });
    if (fixture && run.service === "drain" && project.lane) {
      project.lane.broken = [...project.lane.broken, message];
      project.markers = [...(project.markers ?? []), { fixtureId: fixture.id, at: run.points[0] ?? { x: 0, y: 0, z: 0 } }];
    }
  }
  project.routeChoices = {
    ...project.routeChoices,
    square: notes.filter((note) => note.kind === "tight" || !dropped.has(note.runId)).map(formatSquareNote),
  };
}

/**
 * A branch into a horizontal drain is rolled 45° when the fall is there, and 22.5° when it is not.
 * Below 22.5° the run is dropped. The note on a 22.5° roll says what blocked 45°.
 */
function enforceDrainRolls(project: Project, problems: PlannerProblem[]): void {
  const pins = (project.existingHoles ?? []).map((hole) => hole.center);
  const pending = new Set(
    project.runs.filter((run) => run.service === "drain" && !run.existing && run.id !== "main-drain").map((run) => run.id),
  );
  for (let guard = 0; pending.size && guard < 8; guard++) {
    let progressed = false;
    for (const id of [...pending]) {
      const run = project.runs.find((item) => item.id === id);
      if (!run || run.points.length < 2) {
        pending.delete(id);
        continue;
      }
      const tie = run.points[run.points.length - 1];
      const host = project.runs.find(
        (other) =>
          other.id !== run.id &&
          other.service === "drain" &&
          !pending.has(other.id) &&
          other.points.length > 1 &&
          hostIsHorizontal(other.points, tie) &&
          other.points.some((point, index) => index > 0 && segmentProximity(other.points[index - 1], point, tie, tie).gap < 1.6),
      );
      if (!host) continue;
      pending.delete(id);
      progressed = true;
      const held = run.points.map((point) => ({ ...point }));
      const ceiling = project.floor.topIn - PIPE_OD[run.size] / 2 - 1;
      const squareMembers = buildMembers(project);
      const pitched = commitEntryRoll(run.points, ceiling, pins, (line) => !crossings(project, line, squareMembers).some((item) => item.reason === "angle"));
      const fixture = project.fixtures.find((item) => item.drainRunId === run.id);
      const bored = Boolean(pitched) && !newJoistBoresAllowed(project, fixture?.allowJoist === true) && freshJoistBores(project, run.points, run.size).length > 0;
      if (!pitched || pitched.rollDeg < 22.5 || bored) {
        run.points = held;
        project.runs = project.runs.filter((item) => item.id !== run.id);
        const name = run.name.replace(/ drain$/, "");
        problems.push({
          id: `${run.id}:roll`,
          severity: "fail",
          fixtureId: fixture?.id,
          sectionId: "fixtures",
          message: `${name} has no valid route. The branch would enter ${host.name} below 22.5° above horizontal, and the bay does not have the fall for a 22.5° roll.`,
        });
        if (fixture) {
          project.markers = [...(project.markers ?? []), { fixtureId: fixture.id, at: held[0] ?? { x: 0, y: 0, z: 0 } }];
        }
        continue;
      }
      if (pitched.rollDeg < 45) {
        run.entryLimit = pitched.why ?? "A 45° roll does not fit between this pipe and the host, so the branch is rolled 22.5°.";
      }
    }
    if (!progressed) break;
  }
}

function parseHoles(project: Project, job: JobInput): ExistingHole[] {
  const holes: ExistingHole[] = [];
  for (const hole of job.holes ?? []) {
    const x = parseFeet(hole.x);
    const y = parseFeet(hole.y);
    const z = parseFeet(hole.z);
    const diameter = Number(hole.diameter);
    if (x === null || y === null || z === null || !Number.isFinite(diameter) || diameter <= 0) continue;
    const center = cadToInternal({ xFt: x, yFt: y, zFt: z });
    // A joist hole is drilled in the joist, so Z is from the joist top, the same datum as the main.
    // The hole moves with the joists when the subfloor thickness changes. Stud and plate holes stay on the finished floor.
    if (hole.member === "joist") center.y = project.floor.topIn + z * 12;
    const which = hole.which.trim();
    const asNumber = Number(which);
    const index = Number.isFinite(asNumber) && asNumber >= 1 && !which.includes("'") && !which.includes("ft") ? Math.round(asNumber) : 0;
    const axis = hole.member === "joist" ? perpAxis(project.floor.runAxis) : "x";
    const centers = memberCenters(project, hole.member);
    if (index >= 1 && centers[index - 1] !== undefined) center[axis] = centers[index - 1];
    else {
      const positioned = parseFeet(which);
      if (positioned !== null && (hole.member === "joist" || hole.member === "stud")) center[axis] = positioned * 12;
    }
    holes.push({ id: hole.id, member: hole.member, index, center, diameterIn: diameter });
  }
  return holes;
}

function existingStack(
  job: JobInput,
  project: Project,
  ventPlan: Vec3,
  ventBottom: number,
  ventTop: number,
  ventRadius: number,
  wallHeightIn: number,
): { stack: Project["stack"]; run: Project["runs"][number] } {
  const baseIn = job.ventBaseFromJoist?.trim()
    ? fromJoistIn(job.ventBaseFromJoist, "", project.subfloorIn)
    : ventBottom - project.floor.topIn;
  const through = job.ventThroughRoof !== false && !job.ventTopFromJoist?.trim();
  const topInches = job.ventTopFromJoist?.trim()
    ? fromJoistIn(job.ventTopFromJoist, "", project.subfloorIn)
    : ventTop - project.floor.topIn;
  const bottomY = project.floor.topIn + baseIn;
  let topY = through ? Math.min(wallHeightIn, wallTopIn(project) - ventRadius) : project.floor.topIn + topInches;
  if (topY < bottomY + 1) topY = bottomY + 12;
  const horizontal = job.ventOrientation === "horizontal";
  if (horizontal) {
    const lengthFt = parseFeet(job.ventLength ?? "") ?? 4;
    const start = v(ventPlan.x, bottomY, ventPlan.z);
    const end = addDir(start, job.ventDir ?? "+X", Math.max(lengthFt, 0.5) * 12, 0);
    return {
      stack: { size: job.ventSize, alongIn: start.x, perpIn: start.z, bottomIn: bottomY, topIn: bottomY },
      run: {
        id: "air-stack",
        name: `${job.ventSize}" air stack`,
        service: "vent",
        size: job.ventSize,
        points: [start, end],
        existing: true,
      },
    };
  }
  const start = v(ventPlan.x, bottomY, ventPlan.z);
  const end = v(ventPlan.x, topY, ventPlan.z);
  return {
    stack: { size: job.ventSize, alongIn: start.x, perpIn: start.z, bottomIn: bottomY, topIn: topY },
    run: {
      id: "air-stack",
      name: `${job.ventSize}" air stack`,
      service: "vent",
      size: job.ventSize,
      points: [start, end],
      existing: true,
    },
  };
}

function applyFrozen(project: Project, frozen: FrozenRun[]): void {
  for (const item of frozen) {
    if (!item.points || item.points.length < 2) continue;
    const points = item.points.map((point) => ({ ...point }));
    const run = project.runs.find((candidate) => candidate.id === item.id);
    if (run) {
      run.points = points;
      run.existing = true;
      run.name = item.name || run.name;
      if (run.search) run.search = { ...run.search, locked: true };
      continue;
    }
    project.runs.push({
      id: item.id,
      name: item.name || item.id,
      service: item.service,
      size: item.size,
      points,
      existing: true,
      omitTrap: true,
      search: {
        mode: item.service === "vent" ? "vent-to-stack" : "drain-to-stack",
        from: points[0],
        joinY: points[points.length - 1].y,
        target: points[points.length - 1],
        locked: true,
      },
    });
  }
}

function floorHoleProblems(project: Project): PlannerProblem[] {
  const problems: PlannerProblem[] = [];
  const crossings = subfloorCrossings(project);
  for (const fixture of project.fixtures) {
    const outlet = fixture.outlet ?? defaultOutlet(fixture.kind);
    const drainId = fixture.drainRunId;
    const drainHoles = crossings.filter((crossing) => crossing.runId === drainId);
    const fixturePoint = project.runs.find((run) => run.id === drainId)?.points[0];
    const atFixture = (crossing: { x: number; z: number }) =>
      fixturePoint !== undefined && Math.hypot(crossing.x - fixturePoint.x, crossing.z - fixturePoint.z) < 6;
    if (outlet === "floor") {
      const outside = drainHoles.filter((crossing) => !underWall(project, crossing));
      const extras = drainHoles.filter((crossing) => underWall(project, crossing) || !atFixture(crossing));
      if (outside.length !== 1 || !outside.every(atFixture) || extras.length) {
        problems.push({
          id: `${fixture.id}:floor-hole`,
          severity: "fail",
          fixtureId: fixture.id,
          sectionId: "fixtures",
          message:
            outside.length === 0
              ? `${fixture.name} needs one subfloor penetration at the fixture, and this route does not have it.`
              : `${fixture.name} has ${drainHoles.length} subfloor penetrations. A floor outlet gets one hole at the fixture and nowhere else.`,
        });
      }
    } else {
      const outside = crossings.filter((crossing) => crossing.runId === drainId && !underWall(project, crossing));
      if (outside.length) {
        problems.push({
          id: `${fixture.id}:floor-hole`,
          severity: "fail",
          fixtureId: fixture.id,
          sectionId: "fixtures",
          message: `${fixture.name} is a wall outlet and its drain penetrates the subfloor in the room. The drop belongs under the wall.`,
        });
      }
    }
  }
  return problems;
}

function fieldProblem(error: FieldError, index: number): PlannerProblem {
  const fixture = /^fixture:([^:]+)/.exec(error.field);
  return {
    id: `field-${index}-${error.field}`,
    severity: "fail",
    message: error.message,
    fixtureId: fixture?.[1],
    sectionId: fixture ? "fixtures" : sectionForField(error.field),
  };
}

function sectionForField(field: string): PlannerProblem["sectionId"] {
  if (field.startsWith("drain")) return "drain";
  if (field.startsWith("vent")) return "vent";
  if (field.startsWith("joist") || field === "joistExtent") return "joists";
  if (field.startsWith("wall") || field.startsWith("stud")) return "wall";
  return "job";
}

/** Put each vent on the drain, far enough along to be a real trap arm and still inside the table maximum. */
function seatVentTies(project: Project): void {
  for (const fixture of project.fixtures) {
    if (fixture.kind === "water-closet") continue;
    const drain = project.runs.find((run) => run.id === fixture.drainRunId);
    const vent = project.runs.find((run) => run.id === fixture.ventRunId);
    if (!drain || drain.points.length < 2 || !vent?.search || vent.search.locked) continue;
    const min = UPC_TRAP_ARM.minIn[drain.size] ?? drain.size * 2;
    const max = UPC_TRAP_ARM.maxIn[drain.size] ?? 60;
    const first = dist(drain.points[0], drain.points[1]);
    const arm = Math.min(Math.max(first, min + 0.5), Math.max(min + 0.5, max - 0.5));
    const tie = pointAtLength(drain.points, arm);
    fixture.ventTie = tie;
    const target = vent.search.target ?? vent.points[vent.points.length - 1];
    vent.search = { ...vent.search, from: tie };
    vent.points = [{ ...tie }, { ...target }];
  }
}

function pointAtLength(points: Vec3[], distance: number): Vec3 {
  let left = Math.max(0, distance);
  for (let i = 1; i < points.length; i++) {
    const step = dist(points[i - 1], points[i]);
    if (step >= left || i === points.length - 1) {
      const t = step < 1e-6 ? 0 : Math.min(1, left / step);
      return {
        x: points[i - 1].x + (points[i].x - points[i - 1].x) * t,
        y: points[i - 1].y + (points[i].y - points[i - 1].y) * t,
        z: points[i - 1].z + (points[i].z - points[i - 1].z) * t,
      };
    }
    left -= step;
  }
  return { ...points[points.length - 1] };
}

/** Replace searchable runs with the candidate the existing scorer ranks first. */
export function applyRecommended(project: Project): void {
  const members = buildMembers(project);
  for (const run of project.runs) {
    if (!run.search) continue;
    const options = buildCandidates(project, run, members);
    const winner = options.find((option) => option.recommended) ?? options[0];
    if (!winner) continue;
    run.points = winner.points.map((point) => ({ ...point }));
  }
}

function addDir(start: Vec3, dir: JobDirection, lengthIn: number, fallIn: number): Vec3 {
  const end =
    dir === "+X"
      ? v(start.x + lengthIn, start.y, start.z)
      : dir === "-X"
        ? v(start.x - lengthIn, start.y, start.z)
        : dir === "+Y"
          ? v(start.x, start.y, start.z + lengthIn)
          : v(start.x, start.y, start.z - lengthIn);
  end.y -= fallIn;
  return end;
}

export function blankFixture(existing: { id: string }[]): FixtureInput {
  const base = `fixture-${existing.length + 1}`;
  const id = existing.some((fixture) => fixture.id === base) ? `fixture-${Date.now().toString(36)}` : base;
  return {
    id,
    kind: "lavatory",
    x: String(4 + existing.length),
    y: "2",
    z: formatFtIn(FLOOD_RIM_IN.lavatory),
    open: true,
  };
}

function gridAlong(lengthIn: number, spacingIn: number, offsetIn: number): { first: number; count: number } {
  const spacing = spacingIn > 0 ? spacingIn : 16;
  let first = offsetIn;
  if (first < -1e-6) {
    const steps = Math.ceil((0 - first) / spacing - 1e-9);
    first += steps * spacing;
  }
  let count = 0;
  for (let at = first; at <= lengthIn + 1e-6; at += spacing) count += 1;
  if (count < 1) return { first: Math.min(Math.max(offsetIn, 0), lengthIn), count: 1 };
  return { first, count };
}
