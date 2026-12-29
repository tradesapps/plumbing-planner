import { fixedTurn } from "./fixed-turn";
import { firstAt } from "./pair-map";
import { intersect } from "./fall-band";
import { connectorError } from "./connector-error";
import { commonPair } from "./common-pair";
import { connectorBounds } from "./connector-search";
import { inset } from "./fall-range";
import { fixedBy, build, wrap, DEPTH } from "./model";
import type { LabRequest, Mode } from "./lab-connector";
import type { Session } from "./session";
import type { Span } from "./segment";

type Pair = Omit<NonNullable<ReturnType<typeof commonPair>["best"]>, "mode"> & {
  mode: Mode;
};

// The measured length has no saw uncertainty. Only disjoint necessary
// turn arcs rule out a cell. Surviving arcs need a full-box check.
function fixedPair(
  s: Session,
  r: LabRequest,
  roll: number,
  inner: number,
  mark?: number,
) {
  const mode = mark === undefined ? "existing" : "new";
  const gap = mark === undefined ? s.pose.gap : mark - 2 * DEPTH;
  const saw = mode === "new" ? r.saw : 0;
  const e = r.firstError ?? 0;
  const slices = new Set([
    roll,
    ...(e ? [wrap(roll - e), wrap(roll + e)] : []),
  ]);
  let possible: Span[] = [[-180, 180]];
  for (const x of slices)
    for (const delta of new Set([-saw, saw])) {
      const allowed = fixedTurn(
        firstAt({ ...s, pose: { ...s.pose, gap: gap + delta } }, x),
        Math.max(0, r.minimum - 1e-9),
        {
          position: r.limits.position + 1e-9,
          direction: Math.min(180, r.limits.direction + 1e-8),
        },
        Math.max(0, r.error - 1e-9),
      );
      possible = intersect(possible, allowed.intervals);
    }
  const queue = possible.slice();
  let tested = 0,
    best: Pair | undefined;
  while (queue.length && tested < inner) {
    const [a, b] = queue.shift()!,
      turn = (a + b) / 2;
    tested++;
    const proof = connectorError(s, { ...s.pose, roll, turn, gap }, mode, r);
    if (proof.status === "covered") {
      best = {
        mode,
        roll,
        turn,
        cut: mark ?? build(s.pose).cut,
        checks: proof.checks,
      };
      break;
    }
    if (b - a > 1e-6) queue.push([a, turn], [turn, b]);
  }
  return {
    best,
    possible,
    tested,
    checks: tested,
    status: best ? "found" : possible.length ? "unresolved" : "excluded",
  };
}
type Cover = { arc: Span; allowance: number; pair: Pair };
type Exclusion = { arc: Span; shared: number; reason: "turn" | "length" };

// Each yield completes one nominal first-angle cell. A caller can abandon
// the generator between cells without changing the current assembly.
export function* firstSteps(
  s: Session,
  r: LabRequest,
  budget = 64,
  inner = 16,
  resolution = 0.001,
  mode: Mode = "new",
  mark?: number,
  stopOnFit = false,
) {
  if (mode !== "existing" && mode !== "new")
    throw Error("Choose existing or new pipe.");
  if (mode === "new" && fixedBy(s.locks, "pipe"))
    throw Error("Leave the connector and second elbow free.");
  if (
    !Number.isInteger(budget) ||
    budget < 0 ||
    budget > 512 ||
    !Number.isInteger(inner) ||
    inner < 1 ||
    inner > 128 ||
    !Number.isFinite(resolution) ||
    resolution < 1e-7 ||
    resolution > 360
  )
    throw Error(
      "Use 0–512 first cells, 1–128 turn cells per search and resolution from 0.0000001° to 360°.",
    );
  const existing = mode === "existing";
  const bounds = connectorBounds(
    s,
    existing ? { ...r, saw: 0, maxCut: build(s.pose).cut } : r,
  );
  const drift = bounds.firstHeld ? 0 : (r.firstError ?? 0);
  let domain = existing ? bounds.measured : bounds.replacement;
  if (mark !== undefined) {
    if (
      existing ||
      !Number.isFinite(mark) ||
      mark - r.saw < 2 * DEPTH ||
      mark + r.saw > r.maxCut
    )
      throw Error("Use a new cut inside the stock and saw limits.");
    for (const delta of new Set([-r.saw, r.saw])) {
      const pose = { ...s.pose, gap: mark - 2 * DEPTH + delta };
      domain = intersect(domain, connectorBounds({ ...s, pose }, r).measured);
    }
  }
  const possible = inset(domain, Math.max(0, drift - 1e-8));
  const covered: Cover[] = [],
    excluded: Exclusion[] = [],
    open: Span[] = [],
    queue = possible.slice();
  let tested = 0,
    searches = 0,
    turnCells = 0,
    checks = 0;
  function solve(roll: number, firstError: number) {
    const x =
      existing || mark !== undefined
        ? fixedPair(s, { ...r, firstError }, roll, inner, mark)
        : commonPair(s, { ...r, firstError }, roll, inner);
    searches++;
    turnCells += x.tested;
    checks += x.checks;
    return x;
  }
  const phase = bounds.phase;
  const probe =
    budget &&
    !bounds.firstHeld &&
    phase !== undefined &&
    possible.some(([a, b]) => a <= phase && phase <= b)
      ? solve(phase, drift).best
      : undefined;
  while (
    queue.length &&
    tested < budget &&
    !(stopOnFit && (probe || covered.length))
  ) {
    const arc = queue.shift()!,
      [a, b] = arc,
      m = (a + b) / 2,
      h = Math.max(m - a, b - m);
    // All nominal rolls in the cell see at least these same actual rolls.
    // If even those permit no shared pair, no nominal roll can work.
    const shared = h === 0 ? drift : Math.max(0, drift - h - 1e-8);
    const narrow = h <= drift ? solve(m, shared) : undefined;
    if (narrow?.status === "excluded") {
      excluded.push({
        arc,
        shared,
        reason: narrow.possible.length ? "length" : "turn",
      });
    } else {
      // Conversely a fixed pair that covers the union works everywhere.
      const allowance = Math.min(180, drift + h + (h ? 1e-9 : 0));
      const wide = h === 0 ? narrow! : solve(m, allowance);
      if (wide.best) covered.push({ arc, allowance, pair: wide.best });
      else if (b - a <= resolution) open.push(arc);
      else queue.push([a, m], [m, b]);
    }
    yield ++tested;
  }
  const pending = [...open, ...queue].sort(([a], [b]) => a - b);
  covered.sort((a, b) => a.arc[0] - b.arc[0]);
  excluded.sort((a, b) => a.arc[0] - b.arc[0]);
  const complete = !pending.length;
  return {
    mode,
    measuredCut: existing ? build(s.pose).cut : undefined,
    drift,
    held: bounds.firstHeld,
    possible,
    covered,
    excluded,
    pending,
    probe,
    budget,
    inner,
    resolution,
    tested,
    searches,
    turnCells,
    checks,
    complete,
    status:
      stopOnFit && (probe || covered.length)
        ? "found"
        : complete
          ? covered.length || probe
            ? "mapped"
            : "excluded"
          : queue.length
            ? "budget_exhausted"
            : "unresolved",
  };
}
export function firstMap(...args: Parameters<typeof firstSteps>) {
  const steps = firstSteps(...args);
  let next = steps.next();
  while (!next.done) next = steps.next();
  return next.value;
}
