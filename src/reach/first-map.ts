import { commonPair } from "./common-pair";
import { connectorBounds } from "./connector-search";
import { inset } from "./fall-range";
import { fixedBy } from "./model";
import type { LabRequest } from "./lab-connector";
import type { Session } from "./session";
import type { Span } from "./segment";

type Pair = NonNullable<ReturnType<typeof commonPair>["best"]>;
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
) {
  if (fixedBy(s.locks, "pipe"))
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
  const bounds = connectorBounds(s, r);
  const drift = bounds.firstHeld ? 0 : (r.firstError ?? 0);
  const possible = inset(bounds.replacement, Math.max(0, drift - 1e-8));
  const covered: Cover[] = [],
    excluded: Exclusion[] = [],
    open: Span[] = [],
    queue = possible.slice();
  let tested = 0,
    searches = 0,
    turnCells = 0,
    checks = 0;
  function solve(roll: number, firstError: number) {
    const x = commonPair(s, { ...r, firstError }, roll, inner);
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
  while (queue.length && tested < budget) {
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
    status: complete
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
