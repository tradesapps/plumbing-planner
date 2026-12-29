import { firstSteps, type firstMap } from "./first-map";
import { connectorBounds } from "./connector-search";
import { build, DEPTH, leg, fixedBy, RAD } from "./model";
import { recall, type Session } from "./session";
import type { LabRequest } from "./lab-connector";

export function markBounds(s: Session, r: LabRequest) {
  if (fixedBy(s.locks, "pipe"))
    throw Error("Leave the connector and second elbow free.");
  connectorBounds(s, r);
  const t = recall(s),
    p = s.pose,
    f = leg(p.angle),
    length = f + (p.tail ?? 0);
  const center = t.point
    .clone()
    .addScaledVector(t.axis, -length)
    .distanceTo(build(p).first);
  const radius =
    r.limits.position +
    2 * length * Math.sin((r.limits.direction * RAD) / 2) +
    1e-8 +
    length * RAD * 1e-7;
  // Switching the turn can move the last center only inside a ball
  // about the backed-out target. Both actual saw extremes must fit.
  const aligned = center - 2 * (f - DEPTH);
  const low = Math.max(2 * DEPTH, aligned - radius) + r.saw,
    high = Math.min(r.maxCut, aligned + radius) - r.saw;
  const candidates: number[] = [];
  for (let k = Math.ceil(low * 16); k <= Math.floor(high * 16); k++) {
    const cut = k / 16;
    if (cut - r.saw >= 2 * DEPTH && cut + r.saw <= r.maxCut)
      candidates.push(cut);
  }
  candidates.sort(
    (a, b) => Math.abs(a - aligned) - Math.abs(b - aligned) || a - b,
  );
  return { aligned, radius, low, high, candidates };
}
type MapResult = ReturnType<typeof firstMap>;
type Row = {
  cut: number;
  status: "found" | "excluded" | "unresolved";
  best: MapResult["probe"];
  pending: MapResult["pending"];
  tested: number;
  turnCells: number;
};
export function* markSteps(
  s: Session,
  r: LabRequest,
  marks = 12,
  budget = 48,
  inner = 8,
) {
  if (
    !Number.isInteger(marks) ||
    marks < 0 ||
    marks > 193 ||
    !Number.isInteger(budget) ||
    budget < 0 ||
    budget > 128 ||
    !Number.isInteger(inner) ||
    inner < 1 ||
    inner > 32
  )
    throw Error("Use 0–193 marks, 0–128 first cells and 1–32 turn cells.");
  const bounds = markBounds(s, r),
    rows: Row[] = [];
  let cells = 0;
  for (const cut of bounds.candidates.slice(0, marks)) {
    const iter = firstSteps(s, r, budget, inner, 0.001, "new", cut, true);
    let x = iter.next();
    while (!x.done) {
      yield {
        cut,
        done: rows.length,
        total: Math.min(marks, bounds.candidates.length),
        cells: ++cells,
        candidates: bounds.candidates,
        row: undefined,
      };
      x = iter.next();
    }
    const m = x.value,
      best = m.probe ?? m.covered[0]?.pair;
    rows.push({
      cut,
      status: best
        ? "found"
        : m.status === "excluded"
          ? "excluded"
          : "unresolved",
      best,
      pending: best ? [] : m.pending,
      tested: m.tested,
      turnCells: m.turnCells,
    });
    yield {
      cut,
      done: rows.length,
      total: Math.min(marks, bounds.candidates.length),
      cells,
      candidates: bounds.candidates,
      row: rows.at(-1)!,
    };
  }
  const deferred = bounds.candidates.slice(rows.length);
  const found = rows.filter((row) => row.best).length;
  const complete =
    !deferred.length && rows.every((x) => x.status !== "unresolved");
  return {
    bounds,
    marks,
    budget,
    inner,
    cells,
    rows,
    found,
    deferred,
    complete,
    status: found
      ? "found"
      : deferred.length
        ? "budget_exhausted"
        : complete
          ? "excluded"
          : "unresolved",
  };
}
export function markSearch(...args: Parameters<typeof markSteps>) {
  const iter = markSteps(...args);
  let x = iter.next();
  while (!x.done) x = iter.next();
  return x.value;
}
