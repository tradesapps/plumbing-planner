import { fixedBy, LINK, parts, initial, conflict, MAX_GAP } from "./model";
import type { Pose, Part, Locks, State, Target } from "./model";
import { solve, targetFrom } from "./solve";

export type Session = {
  version: 4;
  pose: Pose;
  locks: Locks;
  outlet?: number[];
};
export function fresh(): Session {
  return {
    version: 4,
    pose: { ...initial },
    locks: {
      lead: "free",
      trap: "free",
      first: "free",
      pipe: "free",
      last: "free",
      tail: "free",
    },
  };
}
export type Command =
  | { type: "place"; change: Partial<Pose> }
  | { type: "lock"; part: Part; state: State }
  | { type: "correct"; part: Part }
  | { type: "solve"; target: Target };
export const KEY = "dwv.reach.v1";
function checkedEnd(xs: unknown): number[] {
  if (
    !Array.isArray(xs) ||
    xs.length !== 6 ||
    !xs.every(Number.isFinite) ||
    Math.hypot(...xs.slice(3)) < 1e-9 ||
    !Number.isFinite(targetFrom(xs).axis.length())
  )
    throw Error("Expected an outlet point and a nonzero axis.");
  return [...xs];
}
export function remember(s: Session, t: Target): Session {
  return { ...s, outlet: checkedEnd([...t.point, ...t.axis]) };
}
export function recall(s: Session): Target {
  if (!s.outlet) throw Error("No remembered outlet.");
  return targetFrom(checkedEnd(s.outlet));
}
export function forget(s: Session): Session {
  const next = { ...s };
  delete next.outlet;
  return next;
}
export function read(raw: string): Session {
  const obj = JSON.parse(raw);
  const p = obj?.pose;
  if (
    obj?.version === 1 &&
    p &&
    obj.locks &&
    !("tail" in p) &&
    !("tail" in obj.locks)
  ) {
    obj.version = 2;
    obj.locks.tail = "free";
    p.tail = null;
  }
  if (
    obj?.version === 2 &&
    p &&
    obj.locks &&
    !("lead" in p) &&
    !("lead" in obj.locks)
  ) {
    obj.version = 3;
    obj.locks.lead = "free";
    p.lead = null;
  }
  if (obj?.version === 3 && p && (p.trap === null || p.lead === null))
    obj.version = 4;
  if (obj?.version === 4 && p && p.trap !== null && p.lead === null)
    p.lead = LINK;
  if (
    obj?.version !== 4 ||
    (p?.lead === null
      ? obj.locks?.lead !== "free"
      : !Number.isFinite(p?.lead) || p.lead <= 0 || p.lead > 36) ||
    !p ||
    ![22.5, 45].includes(p.angle) ||
    !Number.isFinite(p.gap) ||
    p.gap < 0 ||
    p.gap > MAX_GAP ||
    ![p.roll, p.turn, p.trap === null ? 0 : p.trap].every(
      (n) => Number.isFinite(n) && Math.abs(n) <= 180,
    ) ||
    parts.some((k) => !["free", "pin", "installed"].includes(obj.locks?.[k])) ||
    (p.trap === null && obj.locks.trap !== "free") ||
    (p.tail === null
      ? obj.locks.tail !== "free"
      : !Number.isFinite(p.tail) || p.tail <= 0 || p.tail > 36)
  )
    throw Error("Invalid assembly. Original retained.");
  return {
    version: 4,
    pose: {
      angle: p.angle,
      roll: p.roll,
      turn: p.turn,
      gap: p.gap,
      trap: p.trap,
      lead: p.lead,
      tail: p.tail,
    },
    locks: { ...obj.locks },
    ...("outlet" in obj ? { outlet: checkedEnd(obj.outlet) } : {}),
  };
}
export function apply(session: Session, cmd: Command): Session {
  const { pose, locks } = session;
  if (cmd.type === "lock" || cmd.type === "correct") {
    if (cmd.type === "lock" && locks[cmd.part] === "installed")
      throw Error("Correct the installed record separately.");
    if (cmd.type === "correct" && locks[cmd.part] !== "installed")
      throw Error("Part is not installed.");
    return read(
      JSON.stringify({
        ...session,
        locks: {
          ...locks,
          [cmd.part]: cmd.type === "correct" ? "pin" : cmd.state,
        },
      }),
    );
  }
  if (cmd.type === "solve") {
    const result = solve(pose, locks, cmd.target);
    if (result.status !== "fit") throw Error(result.reason);
    return apply(session, { type: "place", change: result.pose });
  }
  if (
    cmd.change.trap !== undefined &&
    cmd.change.trap !== null &&
    !Number.isFinite(cmd.change.trap)
  )
    throw Error("Invalid trap rotation");
  if (cmd.change.tail != null && !Number.isFinite(cmd.change.tail))
    throw Error("Invalid outlet length");
  if (cmd.change.lead != null && !Number.isFinite(cmd.change.lead))
    throw Error("Invalid inlet length");
  const proposed = { ...pose, ...cmd.change };
  const fixed = conflict(pose, proposed, locks);
  if (fixed) throw Error("Blocked by fixed " + fixed + ".");
  return read(JSON.stringify({ ...session, pose: proposed }));
}

export function restore(s: Session, raw: string): Session {
  const next = read(raw);
  const fixed = conflict(s.pose, next.pose, s.locks);
  if (fixed) throw Error("Cannot replace locked " + fixed + ".");
  for (const part of parts) {
    const state = s.locks[part];
    if (state !== "free" && next.locks[part] !== state)
      throw Error("Cannot replace " + state + " record for " + part + ".");
  }
  return next;
}

// A single user action adopts the entire proposed fit. Only the selected
// record is newly pinned. Earlier parts are held by the serial connection.
export function availablePins(s: Session, p: Pose) {
  return parts.filter(
    (part) =>
      !fixedBy(s.locks, part) &&
      (part !== "trap" || p.trap !== null) &&
      (part !== "lead" || p.lead !== null) &&
      (part !== "tail" || p.tail !== null),
  );
}
export function adopt(s: Session, p: Pose, pin?: Part) {
  const next = apply(s, { type: "place", change: p });
  if (pin === undefined) return next;
  if (!availablePins(s, next.pose).includes(pin))
    throw Error("Choose an adjustable part present in the fit.");
  return apply(next, { type: "lock", part: pin, state: "pin" });
}
