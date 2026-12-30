import { checkFamily } from "./audit";
import { search, type Bend, type Scheme, type Set3 } from "./mixed";
import { instructions, reconstruct } from "./check";
import { control, type Option3 } from "./catalog";
import { separation } from "./interference";

export type SetName = "all" | "large" | "single";
export type Window = {
  offset: number;
  depth: number;
  room: number;
  set: SetName;
};
export const ordersFor = (set: SetName): Set3[] => {
  if (set === "single") return [[60, 45, 45]];
  const b: Bend[] = set === "large" ? [45, 60] : [22.5, 45, 60];
  return b.flatMap((a) => b.flatMap((d) => b.map((f) => [a, d, f] as Set3)));
};
export const wallCase: Window = {
  offset: 0.125,
  depth: 8.75,
  room: 0.125,
  set: "all",
};

// Translating the drop along X is equivalent to translating the target
// in the opposite direction for these necessary conditions. Allow every
// separation in [0,span]. Both intermediate X runs must be nonnegative.
export function straightOnly(
  span: number,
  depth: number,
  set: SetName,
  shell = false,
) {
  if (!(span >= 0 && span <= 4 && depth >= 4 && depth <= 9))
    throw Error("Outside the trial");
  const end = { ...control.end, x: 36 + span, y: -depth };
  return ordersFor(set).map((turns) =>
    checkFamily(turns, "print", end, 36, end.x, 10000, 24, {
      left: 36,
      right: end.x,
      shell,
      backtrack: 0,
    }),
  );
}
export function evaluateWindow(w: Window, boxLimit = 5000, step = 0.25) {
  if (!(
    w.offset >= 0 &&
    w.offset <= 4 &&
    w.depth >= 4 &&
    w.depth <= 9 &&
    w.room >= 0 &&
    w.room <= 5
  ))
    throw Error("Outside the return control");
  const end = { ...control.end, x: 36 + w.offset, y: -w.depth };
  const corridor = { left: 36 - w.room, right: end.x + w.room };
  const rows = ordersFor(w.set).map((turns) => {
    const s: Scheme = { ...control, end, turns };
    const proof = checkFamily(
      turns,
      "print",
      end,
      36,
      36,
      boxLimit,
      24,
      corridor,
    );
    let option: Option3 | undefined;
    let margin = 0;
    if (proof.status !== "excluded") {
      for (const sample of search(s, step, corridor)) {
        const build = instructions(sample.path);
        const check = reconstruct(s, build);
        if (
          !check.agrees ||
          check.centers[1].x < corridor.left ||
          check.centers[1].x > corridor.right
        )
          continue;
        const clearance = separation(check);
        if (!clearance.separate) continue;
        option = {
          s,
          check,
          build,
          clearance,
          roll: sample.path.b.roll,
          sign: sample.path.b.sign,
        };
        margin = Math.min(check.margin, clearance.margin);
        break;
      }
    }
    return { turns, proof, option, margin };
  });
  const plans = rows
    .filter((r) => !!r.option)
    .sort((a, b) => b.margin - a.margin)
    .map((r) => r.option!);
  const excluded = rows.filter((r) => r.proof.status === "excluded").length;
  const budget = rows.filter(
    (r) => !r.option && r.proof.status === "budget",
  ).length;
  const open = rows.length - excluded - plans.length - budget;
  return { rows, plans, excluded, budget, open };
}
export function trace(plan: Option3) {
  const mid = plan.check.centers[1].x - plan.s.x;
  const span = plan.s.end.x - plan.s.x;
  const outside = Math.max(0, -mid, mid - span);
  return {
    mid,
    span,
    first: mid,
    second: span - mid,
    outside,
    total: Math.abs(mid) + Math.abs(mid - span),
  };
}
