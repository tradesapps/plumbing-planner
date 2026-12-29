import { fixedBy, RAD, wrap, type Target } from "./model";
import { fitEnds } from "./ends";
import type { Choice } from "./compare";
import type { Session } from "./session";

export const families = [45, 22.5] as const;
export type HeadingReport = {
  coverage: "sampled" | "locked";
  tested: number;
  step: number | null;
  choices: Choice[];
};

// The trap axis is horizontal. Include the exact outlet bearing and
// cone tangencies even when they fall between grid headings.
export function specialHeadings(t: Target) {
  const u = t.axis.clone().normalize();
  const h = Math.hypot(u.x, u.y);
  const result: number[] = [];
  if (h > 1e-12) {
    const bearing = Math.atan2(u.y, u.x) / RAD;
    result.push(bearing);
    for (const angle of families) {
      const k = Math.cos(2 * angle * RAD) / h;
      if (k > 1 + 1e-12) continue;
      const span = Math.acos(Math.min(1, k)) / RAD;
      result.push(bearing + span, bearing - span);
    }
  }
  // When the outlet is vertical the pair must lie in the vertical
  // plane through the trap inlet and the final outlet.
  if (Math.hypot(t.point.x, t.point.y) > 1e-12)
    result.push(Math.atan2(t.point.y, t.point.x) / RAD);
  return result.map(wrap);
}

export function headings(s: Session, target: Target, step = 1): HeadingReport {
  const current = s.pose.trap;
  if (current === null) throw Error("Add a trap before comparing headings.");
  if (![0.25, 0.5, 1, 2, 5, 10, 15, 30].includes(step))
    throw Error("Choose a supported heading step.");
  const locked = !!fixedBy(s.locks, "trap");
  const candidates = new Map<number, number>();
  const add = (yaw: number) => {
    const key = Math.round(wrap(yaw) * 1e10);
    if (!candidates.has(key)) candidates.set(key, yaw);
  };
  add(current);
  if (!locked) {
    specialHeadings(target).forEach(add);
    for (let a = -180; a < 180; a += step) add(a);
  }
  const choices: Choice[] = [];
  for (const trap of candidates.values()) {
    const trial = { ...s, pose: { ...s.pose, trap } };
    for (const angle of families) {
      const r = fitEnds(trial, target, angle);
      if ("pose" in r) choices.push(r);
    }
  }
  rankFits(choices, current);
  return {
    coverage: locked ? "locked" : "sampled",
    tested: candidates.size,
    step: locked ? null : step,
    choices,
  };
}

export function rankFits(choices: Choice[], current: number) {
  choices.sort(
    (a, b) =>
      b.margin - a.margin ||
      Math.abs(wrap(a.pose.trap! - current)) -
        Math.abs(wrap(b.pose.trap! - current)) ||
      b.angle - a.angle,
  );
}
