import { dfuFor } from "./rules";
import { buildMembers, joistDepth } from "./framing";
import { buildCandidates } from "./route";
import type { FixtureKind, JoistKind, Nominal, Project, StudKind, Vec3 } from "./types";
import { cadToInternal, parseFeet } from "./units";
import { v } from "./geom";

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
};

export type JobDirection = "+X" | "-X" | "+Y" | "-Y";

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
  drainSize: Nominal;
  drainOrientation: "horizontal" | "vertical";
  drainX: string;
  drainY: string;
  drainTopZ: string;
  drainBottomZ: string;
  /** Elevation of a horizontal drain. */
  drainZ: string;
  drainDir: JobDirection;
  drainLength: string;
  ventX: string;
  ventY: string;
  ventSize: Nominal;
  fixtureKind: FixtureKind;
  fixtureX: string;
  fixtureY: string;
  fixtureZ: string;
  material: Project["material"];
  profile: Project["profile"];
  slopeInPerFt: number;
  /** Null turns autosave off. */
  autosaveSeconds: number | null;
}

export interface FieldError {
  field: string;
  message: string;
}

export type JobBuild = { ok: true; project: Project } | { ok: false; errors: FieldError[] };

const SUBFLOOR_IN = 0.75;
const PLATES_IN = 4.5;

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
    fixtureKind: "lavatory",
    fixtureX: "4",
    fixtureY: "2",
    fixtureZ: "2'7\"",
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
  const drainTop = vertical ? feet("drainTopZ", job.drainTopZ, "Drain top Z") : 0;
  const drainBottom = vertical ? feet("drainBottomZ", job.drainBottomZ, "Drain bottom Z") : 0;
  const drainZ = vertical ? 0 : feet("drainZ", job.drainZ, "Drain Z");
  const drainLengthFt = vertical ? 0 : positive("drainLength", job.drainLength, "Drain length");
  const ventX = feet("ventX", job.ventX, "Air stack X");
  const ventY = feet("ventY", job.ventY, "Air stack Y");
  const fixtureX = feet("fixtureX", job.fixtureX, "Fixture X");
  const fixtureY = feet("fixtureY", job.fixtureY, "Fixture Y");
  const fixtureZ = feet("fixtureZ", job.fixtureZ, "Fixture Z");
  if (vertical && !errors.some((error) => error.field === "drainTopZ" || error.field === "drainBottomZ") && drainTop <= drainBottom) {
    errors.push({ field: "drainTopZ", message: "Drain top Z has to be above bottom Z." });
  }
  if (errors.length) return { ok: false, errors };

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
    subfloorIn: SUBFLOOR_IN,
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
      // Subfloor top stays at internal Y = 0, which is CAD Z = 0.
      topIn: -SUBFLOOR_IN,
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
  };

  const fixture = cadToInternal({ xFt: fixtureX, yFt: fixtureY, zFt: fixtureZ });
  const ventPlan = cadToInternal({ xFt: ventX, yFt: ventY, zFt: 0 });
  const floodRimIn = FLOOD_RIM_IN[job.fixtureKind];
  const entry = dfuFor(job.fixtureKind, "private");
  const fixtureDrainSize = entry.minDrain;
  const fixtureVentSize: Nominal = job.fixtureKind === "water-closet" ? 2 : entry.trap >= 1.5 ? entry.trap : 1.5;

  let drainStart: Vec3;
  let drainEnd: Vec3;
  if (job.drainOrientation === "vertical") {
    drainStart = cadToInternal({ xFt: drainX, yFt: drainY, zFt: drainBottom });
    drainEnd = cadToInternal({ xFt: drainX, yFt: drainY, zFt: drainTop });
    project.stack = {
      size: job.drainSize,
      alongIn: drainStart.x,
      perpIn: drainStart.z,
      bottomIn: drainStart.y,
      topIn: drainEnd.y,
    };
  } else {
    drainStart = cadToInternal({ xFt: drainX, yFt: drainY, zFt: drainZ });
    const fallIn = drainLengthFt * job.slopeInPerFt;
    drainEnd = addDir(drainStart, job.drainDir, drainLengthFt * 12, fallIn);
    project.stack = {
      size: job.ventSize,
      alongIn: ventPlan.x,
      perpIn: ventPlan.z,
      bottomIn: cadToInternal({ xFt: 0, yFt: 0, zFt: -1.5 }).y,
      topIn: wallHeightIn,
    };
  }

  const airBottom = v(ventPlan.x, project.stack.bottomIn, ventPlan.z);
  const airTop = v(ventPlan.x, wallHeightIn, ventPlan.z);
  if (job.drainOrientation === "vertical") {
    airBottom.y = drainStart.y;
    airTop.y = Math.max(drainEnd.y, wallHeightIn);
  }

  const connection = job.drainOrientation === "vertical"
    ? verticalTie(project, fixture, drainStart, drainEnd)
    : onSlopedRun(drainStart, drainEnd, fixture);

  const ventRise = Math.max(fixture.y, floodRimIn + 6);
  const ventTarget = v(ventPlan.x, ventRise, ventPlan.z);

  project.runs = [
    {
      id: "main-drain",
      name: job.drainOrientation === "vertical" ? `${job.drainSize}" main drain` : `${job.drainSize}" horizontal drain`,
      service: "drain",
      size: job.drainSize,
      points: [drainStart, drainEnd],
    },
    {
      id: "air-stack",
      name: `${job.ventSize}" air stack`,
      service: "vent",
      size: job.ventSize,
      points: [airBottom, airTop],
    },
    {
      id: "fixture-drain",
      name: `${entry.label} drain`,
      service: "drain",
      size: fixtureDrainSize,
      points: [fixture, connection],
      search: {
        mode: "drain-to-stack",
        from: fixture,
        joinY: connection.y,
        target: connection,
      },
    },
    {
      id: "fixture-vent",
      name: `${entry.label} vent`,
      service: "vent",
      size: fixtureVentSize,
      points: [fixture, ventTarget],
      search: {
        mode: "vent-to-stack",
        from: fixture,
        joinY: ventTarget.y,
        floodRimIn,
        target: ventTarget,
      },
    },
  ];
  project.fixtures = [
    {
      id: "fixture-1",
      name: entry.label,
      kind: job.fixtureKind,
      occupancy: "private",
      drainRunId: "fixture-drain",
      ventRunId: "fixture-vent",
      ventTie: fixture,
      floodRimIn,
    },
  ];

  applyRecommended(project);
  return { ok: true, project };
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

function verticalTie(project: Project, fixture: Vec3, bottom: Vec3, top: Vec3): Vec3 {
  const depth = joistDepth(project.floor);
  const joistBottom = project.floor.topIn - depth;
  let y = joistBottom + 2;
  y = Math.min(y, fixture.y - 2);
  const low = Math.min(bottom.y, top.y);
  const high = Math.max(bottom.y, top.y);
  y = Math.min(Math.max(y, low + 0.5), high - 0.5);
  return v(bottom.x, y, bottom.z);
}

/** Plan projection onto the main, then the elevation of the sloped centerline at that station. */
function onSlopedRun(start: Vec3, end: Vec3, near: Vec3): Vec3 {
  const dx = end.x - start.x;
  const dz = end.z - start.z;
  const plan2 = dx * dx + dz * dz;
  if (plan2 < 1e-8) return { ...start };
  const t = Math.max(0, Math.min(1, ((near.x - start.x) * dx + (near.z - start.z) * dz) / plan2));
  return {
    x: start.x + dx * t,
    y: start.y + (end.y - start.y) * t,
    z: start.z + dz * t,
  };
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
