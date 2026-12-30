import { suggestedGrade } from "./bridge";
import { fromHeld } from "./infer";
import { fitHeld } from "./held-space";
import type { Pin } from "./assembly";
import type { PairSite } from "./search";
import { connectorWindow } from "./window";
import { minGrade } from "../study/site";

// Parallel, coaxial deck and plate bores. At the common midplane, an
// in-plane shift spends exactly that much of the worst face clearance.
export function radius(diameter: number, grade: number, strict = true) {
  const g = grade / 12;
  return diameter / 2 - (strict ? 1.25 : 1.1875) * Math.hypot(1, g) - 1.125 * g;
}

// For one grade pair and exposed gap d, each free pipe can move at most
// R-d. The wye spacing grows linearly when A moves left and B right.
// If the outermost permitted pair cannot leave d on the link, no other
// pair can for these grades and this order. These roots propose witnesses
// only. They do not prove that a rejected proposal rules out the site.
export function balance(
  site: PairSite,
  ga: number,
  gb: number,
  pins: Pin[] = [],
  strict = true,
) {
  if (ga < minGrade || gb < minGrade || ga > 0.5 || gb > 0.5) return null;
  const a = radius(site.A.diameter, ga, strict),
    b = radius(site.B.diameter, gb, strict);
  if (a < 0 || b < 0) return null;
  if (pins.length) return fitHeld(site, ga, gb, a, b, pins);
  function candidate(d: number) {
    const x = site.A.x - a + d,
      y = site.B.x + b - d;
    if (
      !Number.isFinite(x) ||
      !Number.isFinite(y) ||
      Math.abs(x - site.A.x) > a - d + 1e-10 ||
      Math.abs(y - site.B.x) > b - d + 1e-10
    )
      return null;
    const window = connectorWindow({ x, grade: ga }, { x: y, grade: gb });
    if (!window || window.spare < d) return null;
    return { ga, gb, ax: x, bx: y, cut: window.best, slack: d };
  }

  let best = candidate(0);
  if (!best) return null;
  let hi = Math.min(a, b);
  for (let i = 0; i < 44; i++) {
    const mid = (best.slack + hi) / 2;
    const test = candidate(mid);
    if (test) best = test;
    else hi = mid;
  }
  return best;
}

export function stations(site: PairSite, pins: Pin[], strict: boolean) {
  const rows = [];
  // Put the promising corners first, with interior choices to give the
  // user alternatives that are not sitting at the minimum branch grade.
  const levels = [0.5, 0.375, 0.4375, minGrade];
  for (const ga of site.vents?.A == null ? levels : [site.vents.A])
    for (const gb of site.vents?.B == null
      ? [...levels].reverse()
      : [site.vents.B]) {
      const row = balance(site, ga, gb, pins, strict);
      if (row) rows.push(row);
    }
  return rows.sort((a, b) => b.slack - a.slack);
}

// Joint station search. In the constrained case use only the exact
// prescribed pair. A budget limits final assembled trials, not LP work.
export function arrangements(
  site: PairSite,
  pins: Pin[],
  strict: boolean,
  values: { A: number[]; B: number[] },
  useLink = false,
) {
  const proposals = [];
  const candidates = (wall: "A" | "B") => {
    const lean = site.vents?.[wall];
    if (lean != null) return [lean];
    const held = fromHeld(wall, pins);
    if (held.length) return held;
    const root = useLink ? suggestedGrade(pins, wall, site[wall].x) : null;
    const all = [...values[wall], minGrade];
    if (root !== null && !all.some((g) => Math.abs(g - root) < 1e-11))
      all.unshift(root);
    return [...new Set(all)].filter((v) => v >= minGrade);
  };
  for (const ga of candidates("A"))
    for (const gb of candidates("B")) {
      const a = radius(site.A.diameter, ga, strict),
        b = radius(site.B.diameter, gb, strict);
      if (a < 0 || b < 0) continue;
      for (const pattern of ["direct", "A", "B"] as const) {
        const q = fitHeld(site, ga, gb, a, b, pins, pattern, true);
        if (q) proposals.push({ ...q, pattern });
      }
    }
  return proposals.sort(
    (x, y) => y.slack - x.slack || Number(!!x.cut) - Number(!!y.cut),
  );
}
