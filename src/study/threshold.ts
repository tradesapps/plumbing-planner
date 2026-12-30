import { minGrade, stationRange, validate, type Site } from "./site";

// Translate deck center to zero, g = wall rise/run. The extreme face
// aims lie among 0, .75g, offset, offset-1.5g (discard a common shift).
// The range is max(1.5g, offset, 2.25g-offset). Both this spread and
// the projected OD are nondecreasing. So the diagonal's grade floor
// minimizes the required common diameter, including for a stepped bore.
export function openingLimit(s: Site, reserve = true) {
  validate(s);
  const grade = minGrade,
    g = grade / 12;
  const diameter =
    (reserve ? 2.5 : 2.375) * Math.hypot(1, g) +
    Math.max(1.5 * g, s.offset, 2.25 * g - s.offset);
  const station = stationRange(s, grade, reserve).mid;
  return { grade, station, diameter, delta: s.diameter - diameter };
}
