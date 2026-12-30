import {
  doors,
  face,
  fall,
  minGrade,
  opening,
  rad,
  reserve,
  scale,
  seat,
  validate,
  type Job,
  type Point,
  type Recipe,
} from "./model";

export type Run = {
  from: Point;
  to: Point;
  start: Point;
  end: Point;
  grade: number;
  angle: number;
  exposed: number;
  cut: number;
};
export type Trace = {
  runs: Run[];
  error: number;
  crossings: { run: number; error: number; z: number }[];
};

// No construction coordinates from discovery. Rebuild the virtual intersections from
// the two socket stops on each cut, then check the center and straight zone at every crossing.
export function replay(
  job: Job,
  parts: Recipe,
  headings = job.holes.map(() => 0),
): Trace {
  validate(job);
  const { turns, cuts } = parts;
  const tolerance = 1e-8;
  if (
    turns.length > 6 ||
    turns.some((t) => ![22.5, 45].includes(Math.abs(t))) ||
    cuts.length !== turns.length + 1
  )
    throw Error("Invalid assembly");
  const h = scale(job.grade);
  let angle = 0,
    from = doors(job)[0];
  const runs: Run[] = cuts.map((cut, i) => {
    const a = turns[i - 1],
      b = turns[i];
    angle += a ?? 0;
    const grade = fall(angle, job.grade);
    if (Math.abs(angle) >= 90 || grade < minGrade)
      throw Error("Insufficient fall");
    const length = cut + seat(a) + seat(b),
      exposed = length - face(a) - face(b);
    if (!Number.isFinite(cut) || cut <= 0 || exposed < -tolerance)
      throw Error("Socket overlap");
    const advance = (amount: number) => ({
      x: from.x + (Math.cos(angle * rad) * amount) / h,
      z: from.z + Math.sin(angle * rad) * amount,
    });
    const run = {
      from,
      to: advance(length),
      start: advance(face(a)),
      end: advance(length - face(b)),
      grade,
      angle,
      exposed,
      cut,
    };
    from = run.to;
    return run;
  });
  const error = Math.hypot((job.end.x - from.x) * h, job.end.z - from.z);
  if (angle !== 0 || error > tolerance) throw Error("Fixed outlet missed");
  const crossings = job.holes.map((b, i) => {
    const theta = headings[i] * rad,
      along = h / Math.cos(theta);
    const run = runs.findIndex(
      (r) =>
        r.angle === headings[i] &&
        (b.x - r.start.x) * along >= reserve - tolerance &&
        (r.end.x - b.x) * along >= reserve - tolerance,
    );
    if (run === -1) throw Error("Missing straight pipe through bore");
    const anchor = runs[run].from;
    const z = anchor.z + (b.x - anchor.x) * along * Math.sin(theta);
    const error = Math.abs(z - b.z);
    if (error > tolerance) throw Error("Bore center missed");
    return { run, error, z };
  });
  return { runs, error, crossings };
}
export function assess(job: Job) {
  const margins = job.holes.map((b) => opening(job, b));
  const kind = margins.some((m) => m.kind === "wood")
    ? "wood"
    : margins.some((m) => m.kind === "allowance")
      ? "allowance"
      : "clear";
  return { kind, margins } as const;
}
