import type { Survey, Candidate } from "./search";
import { minGrade } from "./site";

const pos = (g: number) => 35 + 316 * (g - 0.25) * 4;
export function chart(s: Survey, r: Candidate) {
  const band = (start: number, end: number, y: number, fill: string) =>
    `<rect x="${pos(start)}" y="${y}" width="${Math.max(0, pos(end) - pos(start))}" height="13" fill="${fill}"/>`;
  const w = s.window,
    physical = s.airWindow;
  const x = pos(r.grade);
  const end = !!w && !s.s.shallow && !s.s.plumb;
  return `<svg class="gradeChart" viewBox="0 0 386 107" role="img" aria-label="Wall grades from one quarter to half an inch per foot. The marks show the original four grades.">
 <rect x="35" y="44" width="316" height="13" rx="2" fill="#e1e6e8"/>
 ${!s.s.shallow && !s.s.plumb ? band(0.25, minGrade, 44, "#ecdcd4") : ""}
 ${physical && !s.s.shallow && !s.s.plumb ? band(physical.lo, physical.hi, 44, "#efa84d") : ""}
 ${end ? band(w.lo, w.hi, 44, "#008570") : ""}
 ${s.baseline
   .map(
     (
       b,
     ) => `<circle cx="${pos(b.grade)}" cy="50.5" r="5" stroke="white" stroke-width="1.6" fill="${b.status === "fit" ? "#006552" : b.status === "reserve" ? "#954900" : "#a1362b"}"/>
 <text x="${pos(b.grade)}" y="80" font-size="13">${b.grade}</text>`,
   )
   .join("")}
 <path d="M${x} 27V64" stroke="#1b3540" stroke-width="2"/>
 <rect x="${x - 33}" y="3" width="66" height="25" rx="6" fill="#193742"/>
 <text x="${x}" y="20" fill="white" font-weight="700" font-size="13">${r.grade.toFixed(5)}</text>
 <text x="193" y="102" fill="#526971" font-size="12">Wall fall in inches per foot</text></svg>`;
}

export const labels = {
  fit: "Nominal fit",
  reserve: "Allowance short",
  fall: "Too little fall",
  collision: "Interference",
  axis: "Axis conflict",
  hubs: "Hubs overlap",
  pinned: "Pinned",
  unresolved: "Unresolved",
};
export const tone = (r: Candidate) =>
  r.status === "reserve"
    ? "warn"
    : r.status === "fit"
      ? r.tight || r.margin < 1 / 32 || r.fall < 0.250001
        ? "warn"
        : "good"
      : "bad";
export const inch = (n: number, d = 4) =>
  (Math.abs(n) < 0.5 * 10 ** -d ? 0 : n).toFixed(d) + "″";
export function explanation(s: Survey, r: Candidate) {
  const m = r.model;
  if (s.s.shallow)
    return "A 3.500″ pipe cannot pass through a 2.500″ joist bore. The red section marks interference.";
  if (s.s.plumb)
    return "The displayed tilt violates the plumb constraint. A plumb drop and a rigid 90° sweep force a level branch. No grade adjustment fixes this pattern.";
  if (r.status === "reserve")
    return `Wood clears the pipe by ${inch(r.air)}. The requested ⅛″ extra diameter is short by ${inch(-r.margin * 2)} in the limiting face plane. No allowance has been waived.`;
  if (r.status === "fit" && r.tight)
    return `Check the actual elbow. The illustrated body comes within ${inch(m.profile.gap)} of framing.`;
  if (r.status === "fit" && r.margin < 1 / 32)
    return `Only ${inch(r.margin, 5)} per side remains beyond the allowance at the tightest edge. Recheck the openings before relying on this fit.`;
  if (r.status === "fit" && r.fall < 0.250001)
    return "The diagonal sits on the minimum grade. Even a small loss of fall changes this result.";
  if (r.status === "fit")
    return "The checked geometry closes. Fitting shape, field pitch, vent use and structural approval remain open.";
  if (r.status === "axis" || r.status === "pinned")
    return "This diagnostic position is unavailable under the current constraints.";
  if (r.status === "collision")
    return `The pipe overlaps framing by ${inch(-r.air)}. A clearance preference cannot fix that overlap.`;
  if (r.status === "hubs")
    return "The sockets run into each other. A negative exposed length cannot be cut.";
  if (r.status === "fall")
    return `The branch is short by ${inch(r.shortfall)} per foot. This is a required fall, so the layout stays blocked.`;
  return "Additional clearance checks are needed. No physical exclusion follows from an unresolved bound.";
}
export function summary(r: Survey) {
  if (r.s.shallow)
    return [
      "Main blocked",
      "Even the outside diameter exceeds the fixed bore.",
      "bad",
    ];
  if (r.s.plumb)
    return [
      "This bend cannot work",
      "The 90° exit cannot fall with a plumb drop.",
      "bad",
    ];
  if (r.answer === "found") {
    const n = r.baseline.filter((x) => x.status === "fit").length;
    if (!n && r.baseline.some((v) => v.grade === r.best?.grade))
      return [
        "Shifted drop fits",
        "The centered settings miss. A different drop position clears both openings.",
        "good",
      ];
    return [
      n ? "Fit recovered" : "Between the four grades",
      n
        ? `${n} of 4 preset grades pass. Other settings are available.`
        : "All four preset grades miss. A rigid route fits between them.",
      "good",
    ];
  }
  if (r.answer === "allowance-only")
    return [
      "No fit with full allowance",
      r.near.length
        ? "The pipe can still clear the wood. Inspect the shortfall."
        : "The opening constraint excludes this pattern at every allowed grade.",
      "warn",
    ];
  if (r.answer === "excluded")
    return [
      "Drop blocked",
      "The pipe cannot clear both layers in this pattern.",
      "bad",
    ];
  return [
    "Search incomplete",
    "Remaining possibilities are unresolved.",
    "warn",
  ];
}
