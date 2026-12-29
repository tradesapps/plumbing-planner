import { build, DEPTH, fixedBy, inletExposure, MAX_GAP, RAD } from "./model";
import { apply, read, recall, type Session } from "./session";
import { pipeDatums, type Straight } from "./pipe-datums";
import { socketReport } from "./fitting-datums";

export type PieceCommand = {
  type: "placePiece";
  part: Straight;
  cut: number;
  before: Session;
};

export function pieceLimits(s: Session, part: Straight) {
  if (!["lead", "pipe", "tail"].includes(part)) throw Error("Select a pipe.");
  const hubs =
    part === "pipe" || (part === "lead" && s.pose.trap !== null) ? 2 : 1;
  const buried = hubs * DEPTH,
    max = buried + (part === "pipe" ? MAX_GAP : 36);
  const current =
    part === "pipe"
      ? s.pose.gap
      : part === "lead"
        ? inletExposure(s.pose)
        : s.pose.tail;
  return {
    part,
    hubs,
    buried,
    max,
    current: current === null ? null : current + buried,
    heldBy: fixedBy(s.locks, part) ?? null,
  };
}

export function tryPiece(s: Session, part: Straight, cut: number) {
  if (!Number.isFinite(cut) || cut < 0)
    throw Error("Enter a nonnegative cut length.");
  const limits = pieceLimits(s, part);
  const shown = cut - limits.buried;
  const info = { ...limits, cut, shown };
  const reject = (reason: string) => ({ ...info, reason, plan: null });
  if (limits.heldBy) return reject("Held by " + limits.heldBy + ".");
  if (shown < 0) return reject("Too short for full insertion.");
  if (!shown && part !== "pipe")
    return reject("Leave a positive exposed length.");
  if (cut > limits.max) return reject("Above this model’s length limit.");
  const key = part === "pipe" ? "gap" : part;
  const next =
    cut === limits.current
      ? s
      : apply(s, { type: "place", change: { [key]: shown } });
  const actual = pipeDatums(next.pose, next.locks, part);
  if (Math.abs(actual.length - cut) > 1e-10)
    throw Error("Check the seated pipe length.");
  const { fittings } = socketReport(next);
  const occupied = fittings
    .flatMap((f) => [f.inlet, f.outlet])
    .filter((p) => p.connection?.pipe === part);
  if (occupied.length !== limits.hubs) throw Error("Unexpected socket count.");
  const end = build(next.pose),
    movement = end.point.clone().sub(build(s.pose).point);
  const goal = s.outlet ? recall(s) : null;
  const command: PieceCommand = { type: "placePiece", part, cut, before: s };
  return {
    ...info,
    reason: null,
    plan: {
      next,
      start: actual.cutStart.toArray(),
      end: actual.cutEnd.toArray(),
      point: end.point.toArray(),
      axis: end.axis.toArray(),
      movement: movement.toArray(),
      travel: movement.length(),
      miss: goal ? goal.point.distanceTo(end.point) : null,
      degrees: goal
        ? Math.atan2(
            goal.axis.clone().cross(end.axis).length(),
            goal.axis.dot(end.axis),
          ) / RAD
        : null,
      replay: { start: s, commands: [command] },
    },
  };
}

export function placePiece(s: Session, command: PieceCommand) {
  if (
    command.type !== "placePiece" ||
    Object.keys(command).some(
      (k) => !["type", "part", "cut", "before"].includes(k),
    ) ||
    JSON.stringify(read(JSON.stringify(command.before))) !==
      JSON.stringify(read(JSON.stringify(s)))
  )
    throw Error("Assembly changed. Preview the piece again.");
  const r = tryPiece(s, command.part, command.cut);
  if (!r.plan) throw Error(r.reason);
  return r.plan.next;
}
