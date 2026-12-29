import { Vector3 } from "three";
import { build, fixedBy, RAD } from "./model";
import type { Session } from "./session";

export type Elbow = "first" | "last";

// Eye upstream, looking along the incoming axis. The viewer's right is
// axis × up. Thus a positive signed angle about the axis reads clockwise.
export function clocking(s: Session, part: Elbow) {
  const m = build(s.pose);
  const first = part === "first";
  const inlet = first ? m.i : m.v;
  const outlet = first ? m.v : m.axis;
  const origin = first ? m.start : m.face2;
  const vertical = s.pose.trap === null;
  const zero = first
    ? vertical
      ? new Vector3(1, 0, 0)
      : new Vector3(0, 0, -1)
    : m.i.clone().projectOnPlane(inlet).normalize();
  const toward = outlet.clone().projectOnPlane(inlet).normalize();
  const right = inlet.clone().cross(zero);
  const raw = Math.atan2(toward.dot(right), toward.dot(zero)) / RAD;
  const clockwise =
    Math.abs(raw) < 1e-10
      ? 0
      : Math.abs(Math.abs(raw) - 180) < 1e-10
        ? 180
        : raw;
  const reference = first
    ? vertical
      ? "Room +X"
      : "Straight down"
    : "First inlet axis projected onto the connector cross-section";
  const turn =
    clockwise === 0
      ? "On zero"
      : clockwise === 180
        ? "Opposite zero (180°)"
        : Number(Math.abs(clockwise).toFixed(6)) +
          "° " +
          (clockwise > 0 ? "clockwise" : "counterclockwise");
  const holder = fixedBy(s.locks, part);
  return {
    part,
    origin,
    inlet,
    outlet,
    zero,
    toward,
    right,
    clockwise,
    reference,
    turn,
    holder,
    state: holder ? s.locks[holder] : "free",
    roll: first ? s.pose.roll : s.pose.turn,
  };
}
export function clockSheet(s: Session) {
  return [
    "Look downstream into each elbow with its zero mark at 12 o’clock.",
    ...(["first", "last"] as const).map((part, i) => {
      const c = clocking(s, part);
      return (
        "Elbow " +
        (i + 1) +
        " · zero = " +
        c.reference +
        " · " +
        c.turn +
        (c.holder ? " · held by " + c.holder + " (" + c.state + ")" : "")
      );
    }),
    "At elbow 2, zero returns the exit parallel to the first inlet. Mark the bend plane before rotating.",
  ].join("\n");
}
