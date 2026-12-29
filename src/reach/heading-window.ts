import { circleWindow } from "./aim";
import { assemblyCheck } from "./assembly-check";
import { intersect } from "./fall-band";
import { inset } from "./fall-range";
import { build, DEPTH, fixedBy, RAD, type Pose, wrap } from "./model";
import { adopt, recall, type Session } from "./session";
import type { LabRequest, Mode } from "./lab-connector";
import type { Span } from "./segment";

function sorted(xs: Span[]) {
  const out: Span[] = [];
  for (const [a, b] of xs.sort(([u], [v]) => u - v)) {
    const tail = out.at(-1);
    if (tail && a <= tail[1]) tail[1] = Math.max(tail[1], b);
    else out.push([a, b]);
  }
  return out;
}

export function headingWindow(
  s: Session,
  r: LabRequest,
  mode: Mode,
  trapError: number,
  budget = 48,
  resolution = 1e-5,
) {
  if (
    !Number.isInteger(budget) ||
    budget < 0 ||
    budget > 512 ||
    !Number.isFinite(resolution) ||
    resolution < 1e-7 ||
    resolution > 360
  )
    throw Error(
      "Use 0–512 heading cells and a positive resolution of 0.0000001° to 360°.",
    );
  const current = assemblyCheck(s, r, mode, trapError);
  const t = recall(s),
    p = s.pose,
    held = !!fixedBy(s.locks, "trap"),
    heading = current.heading;
  const offsets = (n: number) => [...new Set([-n, 0, n])];
  // A grade miss at any actual setting is independent of heading.
  const grade = current.checks.some(
    (c) => c.failure && c.failure.part !== "outlet",
  );
  const chord = 2 * Math.sin((r.limits.direction * RAD) / 2);
  function allowed(x: Pose) {
    const at = (trap: number) => build({ ...x, trap });
    const points = circleWindow(
      (a) => at(a).point,
      t.point,
      r.limits.position + 1e-9,
    );
    const axes = circleWindow((a) => at(a).axis, t.axis, chord + 1e-9);
    return sorted(intersect(points?.spans ?? [], axes?.spans ?? []));
  }
  let domain: Span[] = grade ? [] : [[-180, 180]];
  for (const c of current.checks)
    for (const da of offsets(current.first))
      for (const db of offsets(current.second)) {
        if (!domain.length) break;
        const pose = {
          ...p,
          roll: wrap(p.roll + da),
          turn: wrap(p.turn + db),
          gap: c.cut - 2 * DEPTH,
        };
        domain = sorted(intersect(domain, allowed(pose)));
      }
  const error = current.trap;
  const possible: Span[] = held
    ? current.status === "miss"
      ? []
      : [[heading, heading]]
    : inset(domain, Math.max(0, error - 1e-8));
  const queue = possible.slice(),
    covered: Span[] = [],
    open: Span[] = [];
  let tested = 0;
  let best: number | undefined =
    current.status === "covered" ? heading : undefined;
  if (held && best !== undefined) covered.push(...queue.splice(0));
  function check(trap: number, drift: number) {
    return assemblyCheck({ ...s, pose: { ...p, trap } }, r, mode, drift);
  }
  while (queue.length && tested < budget) {
    const [a, b] = queue.shift()!,
      mid = (a + b) / 2;
    const width = b - a;
    tested++;
    const full = check(mid, Math.min(180, error + Math.max(mid - a, b - mid)));
    if (full.status === "covered") {
      covered.push([a, b]);
      best ??= mid;
      continue;
    }
    if (best === undefined && check(mid, error).status === "covered")
      best = mid;
    // A failed roll/cut is a necessary test for every nominal heading.
    // Clip by its exact circular locus instead of extrapolating the miss.
    if (full.failure) {
      const { failure: f, cut } = full.failure;
      const arcs = allowed({
        ...p,
        roll: f.roll,
        turn: f.turn,
        gap: cut - 2 * DEPTH,
      });
      const parts = intersect([[a, b]], inset(arcs, Math.max(0, error - 1e-8)));
      if (!parts.length) continue;
      if (parts.reduce((n, [u, v]) => n + v - u, 0) < width - 1e-9) {
        queue.push(...parts);
        continue;
      }
    }
    if (width <= resolution) open.push([a, b]);
    else queue.push([a, mid], [mid, b]);
  }
  const intervals = sorted(covered),
    pending = sorted([...queue, ...open]);
  return {
    held,
    heading,
    error,
    mode,
    gradeMiss: grade,
    possible,
    intervals,
    pending,
    best,
    budget,
    tested,
    resolution,
    status:
      best !== undefined
        ? "found"
        : !pending.length
          ? "excluded"
          : queue.length
            ? "budget_exhausted"
            : "unresolved",
  };
}

export function placeHeading(
  s: Session,
  r: LabRequest,
  mode: Mode,
  error: number,
  trap: number,
  pin = false,
) {
  if (!Number.isFinite(trap) || Math.abs(trap) > 180)
    throw Error("Use a heading within ±180°.");
  const x = adopt(s, { ...s.pose, trap });
  if (
    s.pose.trap === null ||
    assemblyCheck(x, r, mode, error).status !== "covered"
  )
    throw Error("Heading does not pass the full check.");
  return pin ? adopt(s, x.pose, "trap") : x;
}
