import { build, RAD } from "./model";
import { apply, recall, type Session } from "./session";
import { solve } from "./solve";

export function remainingError(s: Session) {
  const t = recall(s),
    m = build(s.pose);
  return {
    miss: t.point.distanceTo(m.point),
    degrees:
      Math.atan2(t.axis.clone().cross(m.axis).length(), t.axis.dot(m.axis)) /
      RAD,
  };
}
export function lastRoll(s: Session) {
  if (
    s.locks.pipe === "free" ||
    s.locks.last !== "free" ||
    s.locks.tail !== "free"
  )
    throw Error("Hold the connector and leave the final bend and outlet free.");
  const result = solve(s.pose, s.locks, recall(s));
  if (result.status !== "fit") {
    // The outlet axis makes the same angle with the connector at every turn.
    // Rotating it cannot change the displacement along the connector.
    const m = build(s.pose);
    const gap = recall(s).point.clone().sub(m.point).dot(m.v);
    if (Math.abs(gap) > 0.01 + 1e-10)
      throw Error(
        "Fixed cuts leave " +
          Number(Math.abs(gap).toFixed(7)) +
          "″ " +
          (gap > 0 ? "short" : "past the goal") +
          " along the connector at every last roll.",
      );
    throw Error(result.reason);
  }
  // Apply just the recovered roll, even if the inverse solver later gains more freedoms.
  const next = apply(s, { type: "place", change: { turn: result.pose.turn } });
  const after = remainingError(next);
  if (after.miss > 0.01 || after.degrees > 0.1)
    throw Error("Turning just the last elbow misses the goal.");
  return { next, before: remainingError(s), after };
}
