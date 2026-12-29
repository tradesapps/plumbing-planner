import { connectorError } from "./connector-error";
import { build, DEPTH, MAX_GAP, leg, RAD, fixedBy, type Part } from "./model";
import { circleWindow } from "./aim";
import { intersect } from "./fall-band";
import { fallMap } from "./fall-map";
import { firstAt } from "./pair-map";
import { adopt, recall, type Session } from "./session";
import {
  planConnector,
  previewConnector,
  type LabRequest,
  type Mode,
} from "./lab-connector";
import type { Span } from "./segment";

export function connectorBounds(s: Session, r: LabRequest) {
  const held = !!fixedBy(s.locks, "pipe");
  if (
    !held &&
    (!Number.isFinite(r.saw) ||
      r.saw < 0 ||
      !Number.isFinite(r.maxCut) ||
      r.maxCut < 2 * DEPTH ||
      r.maxCut > MAX_GAP + 2 * DEPTH)
  )
    throw Error("Check stock and saw allowance.");
  if (
    !r.limits ||
    !Number.isFinite(r.firstError ?? 0) ||
    (r.firstError ?? 0) < 0 ||
    (r.firstError ?? 0) > 180 ||
    ![r.limits.position, r.limits.direction, r.error].every(Number.isFinite) ||
    r.limits.position < 0 ||
    r.limits.direction < 0 ||
    r.limits.direction > 180 ||
    r.error < 0 ||
    r.error > 180
  )
    throw Error("Check the outlet limits and second-roll error.");
  const t = recall(s),
    p = s.pose,
    f = leg(p.angle),
    length = f + (p.tail ?? 0);
  const m = build(p);
  const ray = t.point.clone().addScaledVector(t.axis, -length).sub(m.first);
  const radius =
    r.limits.position +
    2 * length * Math.sin((r.limits.direction * RAD) / 2) +
    1e-8 +
    length * RAD * 1e-7;
  const { range, firstHeld, secondHeld } = fallMap(s, r.minimum);
  if (secondHeld) throw Error("Leave the second elbow free.");
  const v = (roll: number) => build({ ...p, roll }).v;
  // The angle from v to the target axis must be within the bend angle
  // plus or minus the allowed exit error. Intersect caps about ±target.
  const cap = (sign: number, degrees: number) =>
    circleWindow(
      v,
      t.axis.clone().multiplyScalar(sign),
      2 *
        Math.sin(
          (Math.min(180, degrees + r.limits.direction + 1e-6) * RAD) / 2,
        ) +
        1e-10,
    )?.spans ?? [];
  const spans = intersect(
    range ? [range] : [],
    intersect(cap(1, p.angle), cap(-1, 180 - p.angle)),
  );
  // |ray - Dv| <= radius iff ray·v >= (D² + |ray|² - radius²)/(2D).
  // Minimize the RHS over all allowed positive center distances. The
  // minimizing D is independent of roll, so one circle covers all cuts.
  function stock(low: number, high: number) {
    const offset = 2 * (f - DEPTH);
    if (low > high) return [];
    const distance = Math.min(
      high + offset,
      Math.max(
        low + offset,
        Math.sqrt(Math.max(0, ray.lengthSq() - radius * radius)),
      ),
    );
    const circle = circleWindow(
      (x) => v(x).multiplyScalar(distance),
      ray,
      radius,
    );
    return intersect(spans, circle?.spans ?? []);
  }
  const measured = stock(m.cut, m.cut);
  // Both possible extremes must reach the ball, though this test
  // alone does not require the same nominal cut or second turn.
  const shortest = 2 * DEPTH;
  const replacement = held
    ? []
    : intersect(
        stock(shortest, r.maxCut - 2 * r.saw),
        stock(shortest + 2 * r.saw, r.maxCut),
      );
  const phase = circleWindow(v, ray, ray.length() + 2)?.phase;
  return { measured, replacement, phase, firstHeld: !!firstHeld };
}
export type Pick = {
  roll: number;
  turn: number;
  cut: number;
  mode: Mode;
  arc: Span;
};
export function rankPicks(a: Pick, b: Pick) {
  const width = (x: Pick) => x.arc[1] - x.arc[0];
  return (
    Number(a.mode === "new") - Number(b.mode === "new") || width(b) - width(a)
  );
}
export function searchConnector(s: Session, r: LabRequest, budget = 41) {
  if (!Number.isInteger(budget) || budget < 0 || budget > 513)
    throw Error("Use a first-roll budget from 0 to 513.");
  const current = firstAt(s, s.pose.roll);
  // Validate even on a zero budget, without trying a second setting.
  const bounds = connectorBounds(s, r);
  const bands = [...bounds.measured, ...bounds.replacement];
  const probes = new Set<number>();
  const seen = new Set<number>();
  const offer = (roll: number | undefined) => {
    if (roll === undefined || !bands.some(([a, b]) => a <= roll && roll <= b))
      return;
    const k = Math.round(roll * 1e11);
    if (!seen.has(k)) {
      seen.add(k);
      probes.add(roll);
    }
  };
  if (!bounds.firstHeld) offer(bounds.phase);
  offer(s.pose.roll);
  for (const [a, b] of bands) offer((a + b) / 2);
  for (const [a, b] of bands) {
    offer(a);
    offer(b);
  }
  for (let n = 4; n <= 1024 && probes.size < budget; n *= 2) {
    for (let i = 1; i < n; i += 2)
      for (const [a, b] of bands) if (a < b) offer(a + ((b - a) * i) / n);
    if (!bands.some(([a, b]) => a < b)) break;
  }
  const rows = [...probes].slice(0, budget).map((roll) => {
    const plan = planConnector(
      roll === s.pose.roll ? current : firstAt(s, roll),
      r,
    );
    const choices: Pick[] = [];
    plan.existing.choices.forEach((c, i) => {
      if (c.status === "covered")
        choices.push({
          mode: "existing",
          roll,
          turn: c.turn,
          cut: plan.current,
          arc: plan.existing.intervals[i],
        });
    });
    const alt = plan.replacement;
    if (alt?.status === "verified")
      alt.choices.forEach((c, i) => {
        if (c.verified)
          choices.push({
            mode: "new",
            roll,
            turn: c.turn,
            cut: alt.cut,
            arc: alt.intervals[i],
          });
      });
    // A midpoint miss says nothing about the other points on that arc.
    const accepted: Pick[] = [];
    let missed = 0,
      unresolved = 0;
    for (const item of choices) {
      if (!r.firstError || bounds.firstHeld) {
        accepted.push(item);
        continue;
      }
      const pose = {
        ...s.pose,
        roll,
        turn: item.turn,
        gap: item.mode === "existing" ? s.pose.gap : item.cut - 2 * DEPTH,
      };
      const result = connectorError(s, pose, item.mode, r);
      if (result.status === "covered") accepted.push(item);
      else if (result.status === "miss") missed++;
      else unresolved++;
    }
    return { roll, choices: accepted, missed, unresolved };
  });
  const best = rows.flatMap((x) => x.choices).sort(rankPicks)[0];
  const firstError = bounds.firstHeld ? 0 : (r.firstError ?? 0);
  const incomplete =
    bands.some(([a, b]) => a < b) ||
    probes.size > rows.length ||
    (firstError > 0 && rows.length > 0);
  return {
    bounds,
    firstError,
    rows,
    best,
    budget,
    tested: rows.length,
    incomplete,
    status: best ? "found" : incomplete ? "budget_exhausted" : "unresolved",
  };
}

export function applyConnectorPick(
  s: Session,
  r: LabRequest,
  choice: Omit<Pick, "arc" | "cut"> & { cut?: number },
  pin?: Part,
) {
  if (!choice) throw Error("Supply a connector choice.");
  const trial = firstAt(s, choice.roll);
  const plan = planConnector(trial, r);
  if (choice.mode !== "existing" && choice.mode !== "new")
    throw Error("Choose existing or new pipe.");
  if (
    choice.mode === "existing" &&
    choice.cut !== undefined &&
    choice.cut !== plan.current
  )
    throw Error("Measured cut changed.");
  const { pose } = previewConnector(
    trial,
    plan,
    choice.mode,
    choice.turn,
    choice.mode === "new" ? choice.cut : undefined,
  );
  const joint = connectorError(s, pose, choice.mode, r);
  if (joint.status !== "covered")
    throw Error(
      joint.status === "miss"
        ? "Combined setting errors miss the limits."
        : "Combined setting errors unresolved.",
    );
  return adopt(s, pose, pin);
}
