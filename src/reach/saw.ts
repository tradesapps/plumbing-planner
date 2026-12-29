import { cutPlan } from "./cuts";
import { MAX_GAP, type Target } from "./model";
import { setting } from "./setting";
import type { Session } from "./session";

// At fixed rolls the outlet depends affinely on the three exposed lengths.
// The Euclidean norm is convex. A bound at every length vertex therefore
// holds throughout the cut box, including simultaneous interior errors.
export function saw(
  s: Session,
  t: Target,
  error = 0,
  holdConnector = false,
  position = 1 / 16,
  direction = 1,
  first = 0.1,
  second = 0.1,
  budget = 512,
) {
  if (
    !Number.isFinite(error) ||
    error < 0 ||
    typeof holdConnector !== "boolean"
  )
    throw Error("Use a nonnegative saw error and a boolean connector hold.");
  const free = cutPlan(s).rows.filter(
    (c) =>
      c.state === "free" && !c.heldBy && !(c.part === "pipe" && holdConnector),
  );
  const pieces = free.map((c) => c.label);
  const vertices = error ? 2 ** free.length : 1;
  const scope = {
    error,
    holdConnector,
    position,
    direction,
    budgetPerVertex: budget,
    pieces,
    vertices,
  };
  for (const r of free) {
    const lo = r.exposed - error,
      hi = r.exposed + error,
      link = r.part === "pipe";
    const short = link ? lo < 0 : lo <= 0;
    if (short || hi > (link ? MAX_GAP : 36))
      return {
        ...scope,
        status: "length" as const,
        boundary: {
          piece: r.label,
          cut: r.cut + (short ? -error : error),
          exposed: short ? lo : hi,
          short,
        },
      };
  }
  let distance = 0,
    degrees = 0,
    tested = 0,
    pending = 0;
  for (let i = 0; i < vertices; i++) {
    const pose = { ...s.pose };
    const cuts = free.map((r, j) => {
      const delta = i & (1 << j) ? error : -error;
      if (delta !== 0) {
        if (r.part === "pipe") pose.gap += delta;
        else if (r.part === "lead") pose.lead = r.exposed + delta;
        else pose.tail = r.exposed + delta;
      }
      return { piece: r.label, cut: r.cut + delta };
    });
    const r = setting(
      { ...s, pose },
      t,
      position,
      direction,
      first,
      second,
      budget,
    );
    tested += r.tested;
    if (r.failure)
      return {
        ...scope,
        status: "miss" as const,
        tested,
        failure: {
          ...r.failure,
          cuts,
          pose: { ...pose, roll: r.failure.roll, turn: r.failure.turn },
        },
      };
    if (!r.upper) pending++;
    else {
      distance = Math.max(distance, r.upper.distance);
      degrees = Math.max(degrees, r.upper.degrees);
    }
  }
  if (pending)
    return { ...scope, status: "unresolved" as const, tested, pending };
  return {
    ...scope,
    status: "covered" as const,
    tested,
    upper: { distance, degrees },
  };
}
