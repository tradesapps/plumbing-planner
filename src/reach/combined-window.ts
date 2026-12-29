import { connectorError } from "./connector-error";
import { cutWindow } from "./cut-window";
import { firstAt } from "./pair-map";
import { DEPTH, fixedBy, wrap } from "./model";
import type { LabRequest } from "./lab-connector";
import type { Span } from "./segment";
import type { Session } from "./session";

export function combinedWindow(
  s: Session,
  r: LabRequest,
  roll: number,
  turn: number,
  budget = 32,
) {
  if (fixedBy(s.locks, "pipe"))
    throw Error("A held connector has no adjustable cut.");
  if (!Number.isInteger(budget) || budget < 0 || budget > 64)
    throw Error("Use 0–64 full cut checks.");
  const original = firstAt(s, roll);
  const first = fixedBy(s.locks, "first") ? 0 : (r.firstError ?? 0);
  if (!Number.isFinite(first) || first < 0 || first > 180)
    throw Error("Check the first roll allowance.");
  // Every length that works over the entire first-roll arc must also work
  // at each of these slices. The converse needs a separate full-box check.
  const slices = [
    ...new Set([
      roll,
      ...(first ? [wrap(roll - first), wrap(roll + first)] : []),
    ]),
  ].map((x) => {
    const trial = x === roll ? original : firstAt(s, x);
    const { interval, reason, idealCut } = cutWindow(trial, r, turn);
    return { roll: x, interval, reason, idealCut };
  });
  let possible: Span | null = [2 * DEPTH, r.maxCut];
  for (const slice of slices) {
    if (!slice.interval) {
      possible = null;
      break;
    }
    possible[0] = Math.max(possible[0], slice.interval[0]);
    possible[1] = Math.min(possible[1], slice.interval[1]);
    if (possible[0] > possible[1]) {
      possible = null;
      break;
    }
  }
  const samples = new Map<number, ReturnType<typeof connectorError>>();
  function probe(cut: number) {
    if (!samples.has(cut) && samples.size < budget) {
      const pose = { ...s.pose, roll, turn, gap: cut - 2 * DEPTH };
      samples.set(cut, connectorError(s, pose, "new", r));
    }
    return samples.get(cut)?.status;
  }
  let checked: Span | null = null;
  if (possible) {
    const [a, b] = possible;
    const aligned = Math.min(b, Math.max(a, slices[0].idealCut));
    const mid = (a + b) / 2;
    // A common cut at the center of the intersection is often safer
    // than the aligned cut for a biased assembly.
    for (const x of [mid, aligned, (a + mid) / 2, (mid + b) / 2]) {
      if (probe(x) === "covered") {
        checked = [x, x];
        break;
      }
    }
    if (checked) {
      // At any actual angles the outlet miss is convex in length. Thus
      // checked endpoints certify every cut between them. A difficult
      // boundary only limits refinement, never the outer necessary set.
      const edges: Span = [a, b];
      for (const i of [0, 1] as const) {
        if (probe(edges[i]) === "covered") checked[i] = edges[i];
      }
      for (let j = 0; j < budget && samples.size < budget; j++) {
        const i = checked[0] - edges[0] >= edges[1] - checked[1] ? 0 : 1;
        if (Math.abs(edges[i] - checked[i]) < 1e-8) break;
        const x = (edges[i] + checked[i]) / 2;
        if (probe(x) === "covered") checked[i] = x;
        else edges[i] = x;
      }
    }
  }
  const ticks: number[] = [];
  if (checked)
    for (
      let i = Math.ceil(checked[0] * 16);
      i <= Math.floor(checked[1] * 16);
      i++
    )
      ticks.push(i / 16);
  return {
    roll,
    turn,
    first,
    slices,
    possible,
    checked,
    ticks,
    budget,
    tested: samples.size,
    status: !possible ? "slice miss" : checked ? "checked" : "unresolved",
    unresolved:
      possible && !checked
        ? [possible]
        : possible && checked
          ? (
              [
                [possible[0], checked[0]],
                [checked[1], possible[1]],
              ] as Span[]
            ).filter(([a, b]) => a < b)
          : [],
    witnesses: checked
      ? [...new Set(checked)].map((cut) => ({
          cut,
          checks: samples.get(cut)!.checks,
        }))
      : [],
  };
}
