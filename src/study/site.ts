import {
  assess,
  construct,
  input,
  initial,
  type Hold,
  type Analysis,
} from "../wall/model";

export type Site = {
  diameter: number; // the two vertical bores, in
  center: number; // deck center x
  offset: number; // plate x minus deck x
  shallow: boolean;
  plumb: boolean;
};
export const existing: Site = {
  diameter: 2.5,
  center: 24,
  offset: 0,
  shallow: false,
  plumb: false,
};
export const sites = {
  narrow: { ...existing, diameter: 2.57 },
  existing,
  eccentric: { ...existing, diameter: 2.625, offset: -0.055 },
  wider: { ...existing, diameter: 2.625 },
  shallow: { ...existing, shallow: true },
  plumb: { ...existing, diameter: 2.625, plumb: true },
};
export function validate(s: Site) {
  if (!s || typeof s.shallow !== "boolean" || typeof s.plumb !== "boolean")
    throw Error("Specify a site and terminal mode.");
  for (const [v, lo, hi] of [
    [s.diameter, 2.375, 2.75],
    [s.center, 20, 26],
    [s.offset, -0.25, 0.25],
  ]) {
    if (
      !Number.isFinite(v) ||
      v < lo ||
      v > hi ||
      Math.round(v * 1e6) / 1e6 !== v
    )
      throw Error("Use the displayed range and up to six decimal places.");
  }
}
export function jobFor(site: Site) {
  validate(site);
  const job = input({
    ...initial,
    trial: site.shallow ? "shallow" : "original",
  });
  const [deck, plate] = job.site.openings;
  deck.diameterIn = plate.diameterIn = site.diameter;
  deck.center.x = site.center;
  plate.center.x = site.center + site.offset;
  return job;
}
export function build(
  site: Site,
  grade: number,
  station: number,
  held: Hold[] = [],
): Analysis {
  if (
    !Number.isFinite(grade) ||
    grade < 0.25 ||
    grade > 0.5 ||
    !Number.isFinite(station) ||
    station < 19 ||
    station > 27
  )
    throw Error("Outside the study domain.");
  return assess(
    construct(
      { trial: site.shallow ? "shallow" : "original", grade, station },
      jobFor(site),
      station,
    ),
    held,
  );
}
export const minGrade = (576 * Math.SQRT2) / (2305 - Math.SQRT2);
// The main falls 1:48. The 45° condition fixes the branch x component,
// and the bottom elbow requires v.y = -g v.x. Meeting 1:48 on the branch
// reduces to 2305*grade >= sqrt(2)*(576+grade), grade in inches per foot.
export const midY = 0.375;
export function faces(s: Site) {
  return [-0.75, 0, 0, 1.5].map((y, i) => ({
    y,
    x: s.center + (i >= 2 ? s.offset : 0),
  }));
}
export function stationRange(s: Site, grade: number, reserve = true) {
  const g = grade / 12,
    r = (s.diameter - (reserve ? 2.5 : 2.375) * Math.hypot(1, g)) / 2;
  const aims = faces(s).map((f) => f.x - (f.y - midY) * g);
  const lo = Math.max(...aims) - r,
    hi = Math.min(...aims) + r;
  return { lo, hi, mid: (lo + hi) / 2 };
}
