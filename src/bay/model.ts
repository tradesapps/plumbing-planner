import { DEPTH, leg } from "../reach/model";

export const OD = 2.375,
  allowance = 0.125,
  reserve = 2.5,
  halfWood = 0.75,
  minGrade = 0.25;
export const rad = Math.PI / 180;
export type Turn = 45 | -45 | 22.5 | -22.5;
export type Point = { x: number; z: number };
export type Hole = Point & { diameter: number };
export type Job = { grade: number; holes: Hole[]; end: Point };
export type Recipe = { turns: Turn[]; cuts: number[] };
export const origin = { x: 0, z: 0 };
export const doors = (job: Job) => [origin, ...job.holes, job.end];
export const scale = (grade: number) => Math.hypot(1, grade / 12);
export const face = (a: Turn | undefined) =>
  a ? leg(Math.abs(a) === 45 ? 45 : 22.5) : 0;
export const seat = (a: Turn | undefined) => (a ? face(a) - DEPTH : 0);
export const fall = (angle: number, grade: number) =>
  (grade * Math.cos(rad * angle)) /
  Math.hypot(Math.cos(rad * angle), scale(grade) * Math.sin(rad * angle));
export const height = (x: number, grade: number) => -3.5 - (x * grade) / 12;
export function validate(job: Job) {
  if (!Number.isFinite(job.grade) || job.grade < 0.25 || job.grade > 1)
    throw Error("Use ¼ to 1 inch per foot on the straight pipe.");
  if (job.holes.length > 4) throw Error("Use up to four crossings.");
  let prior = 0;
  for (const p of doors(job).slice(1)) {
    if (
      !Number.isFinite(p.x) ||
      !Number.isFinite(p.z) ||
      p.x - prior < 5 ||
      p.x > 120 ||
      Math.abs(p.z) > 50
    )
      throw Error(
        "Expected ordered crossings at least 5 inches apart, within 120 by ±50 inches.",
      );
    prior = p.x;
  }
  for (const b of job.holes)
    if (!Number.isFinite(b.diameter) || b.diameter <= 0 || b.diameter > 9.25)
      throw Error("Check bore diameter.");
}

// A circular pipe through a horizontal cylindrical bore presents an ellipse on each face.
// At the centered station the worst edge is on the major axis on either face.
export function opening(job: Job, h: Hole) {
  const gap =
    (h.diameter - OD * scale(job.grade)) / 2 - (halfWood * job.grade) / 12;
  const spare = gap - (allowance * scale(job.grade)) / 2;
  return {
    gap,
    spare,
    needed: h.diameter - 2 * spare,
    kind: gap < 0 ? "wood" : spare < 0 ? "allowance" : "clear",
  };
}
