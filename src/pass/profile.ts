import { parseFeet } from "../units";

export type Gate = {
  index: number;
  x: number;
  depth: number;
  diameter: number;
};
export type Profile = {
  source: "control" | "job";
  joistDepth: number;
  width: number;
  grade: number;
  gates: Gate[];
  extent: { shower: number; main: number };
  limits: { newBores: boolean; smallBends: boolean };
};
export function control(): Profile {
  return {
    source: "control",
    joistDepth: 9.25,
    width: 1.5,
    grade: 0.25,
    gates: [0, 16, 32].map((x, i) => ({
      index: i + 1,
      x,
      depth: 4.5,
      diameter: 2.5,
    })),
    extent: { shower: -6, main: 38 },
    limits: { newBores: false, smallBends: false },
  };
}

function inches(text: unknown) {
  const parsed = typeof text === "string" ? parseFeet(text) : null;
  if (parsed === null || !Number.isFinite(parsed))
    throw Error("Missing or unsupported distance in job.");
  return parsed * 12;
}
function positive(x: unknown) {
  if (typeof x !== "number" || !Number.isFinite(x) || x <= 0)
    throw Error("Invalid or missing dimension.");
  return x;
}
type RecordValue = Record<string, unknown>;
function fields(v: unknown): RecordValue {
  if (!v || Array.isArray(v) || typeof v !== "object")
    throw Error("Expected a job file.");
  return v as RecordValue;
}
function list(v: unknown) {
  if (!Array.isArray(v)) throw Error("No fixture or hole list.");
  return v.map(fields);
}
// Deliberately read only the authored job. The project snapshot can omit a
// drilled opening, and contains a prior proposed design that is not evidence.
export function fromJob(input: unknown): Profile {
  const job = fields(fields(input).job);
  if (
    job.joistRun !== "perpendicular" ||
    job.drainOrientation !== "horizontal" ||
    !["+Y", "-Y"].includes(String(job.drainDir))
  )
    throw Error(
      "Expected perpendicular joists and a main running along the bay.",
    );
  if (job.joistKind !== "2x10" && job.joistKind !== "2x12")
    throw Error("Use a solid 2×10 or 2×12 section.");
  const joistDepth = job.joistKind === "2x10" ? 9.25 : 11.25;
  const fixtures = list(job.fixtures).filter(
    (f) => f.kind === "shower" && f.outlet === "floor",
  );
  if (fixtures.length !== 1) throw Error("Expected one floor shower.");
  const showers = fixtures[0],
    shower = inches(showers.x),
    main = inches(job.drainX);
  const lower = Math.min(shower, main),
    upper = Math.max(shower, main);
  const step = positive(job.joistSpacingIn);
  if (
    step < 4 ||
    step > 48 ||
    lower < 0 ||
    upper > inches(job.wallLength) ||
    upper - lower > 240
  )
    throw Error("Unsupported section extent.");
  const start = inches(job.joistOffset);
  const first =
    start < 0 ? start + Math.ceil(-start / step - 1e-9) * step : start;
  const holes = list(job.holes).filter((h) => h.member === "joist");
  if (
    holes.some((h) => !Number.isInteger(Number(h.which)) || Number(h.which) < 1)
  )
    throw Error("Use joist numbers for the holes.");
  const gates: Gate[] = [];
  let lateral: number | undefined;
  for (let index = 1; index <= 1000; index++) {
    const x = first + (index - 1) * step;
    if (x >= upper) break;
    if (x <= lower) continue;
    const candidates = holes.filter((h) => Number(h.which) === index);
    if (candidates.length !== 1)
      throw Error(
        "Expected one recorded opening per crossed joist. Missing data or alternatives need separate analysis.",
      );
    const h = candidates[0],
      diameter = positive(Number(h.diameter));
    // The authored member number locates X. Z is a signed elevation from
    // the joist top. Preserve the original center/top convention.
    const depth =
      -inches(h.z) + (job.holeElevation === "top" ? diameter / 2 : 0);
    const along = inches(h.y);
    if (lateral !== undefined && Math.abs(along - lateral) > 1e-8)
      throw Error("Only aligned horizontal coordinates are supported.");
    lateral = along;
    if (depth <= diameter / 2 || depth + diameter / 2 >= joistDepth)
      throw Error("Opening outside the solid joist.");
    gates.push({ index, x, depth, diameter });
  }
  if (gates.length < 2 || gates.length > 8)
    throw Error("Use two to eight crossings.");
  if (shower > main) gates.reverse();
  const grade = positive(job.slopeInPerFt);
  if (grade > 1) throw Error("Unsupported slope.");
  const constraints = fields(job.constraints);
  return {
    source: "job",
    grade,
    joistDepth,
    width: 1.5,
    gates,
    extent: { shower, main },
    limits: {
      newBores:
        constraints.allowJoistPenetrations === true ||
        !!(job.routeOptions && fields(job.routeOptions).joistRelief),
      smallBends: constraints.allowSixteenthBends === true,
    },
  };
}
