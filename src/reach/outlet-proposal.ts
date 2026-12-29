import { adopt, type Session } from "./session";
import { coneCuts, type ConeQuery } from "./cone-window";
import { DEPTH } from "./model";
export type PlaceOutlet = ConeQuery & {
  type: "placeOutlet";
  point: number[];
  turn: number;
  cut: number;
  pin?: "last" | "tail";
};
const keys = new Set([
  "type",
  "point",
  "turn",
  "cut",
  "minCut",
  "maxCut",
  "minimumFall",
  "tolerance",
  "axis",
  "degrees",
  "pin",
]);
export function placeOutlet(s: Session, cmd: PlaceOutlet) {
  if (
    !cmd ||
    cmd.type !== "placeOutlet" ||
    Object.keys(cmd).some((k) => !keys.has(k)) ||
    !Number.isFinite(cmd.cut) ||
    !Number.isFinite(cmd.turn) ||
    (cmd.pin !== undefined && cmd.pin !== "last" && cmd.pin !== "tail")
  )
    throw Error(
      "Use a concrete turn and cut. Only the second elbow or outlet pipe can be pinned.",
    );
  if (s.locks.tail !== "free" && cmd.cut !== s.pose.tail! + DEPTH)
    throw Error("Cannot change the held outlet cut.");
  const { fit } = coneCuts(s, cmd.point, cmd, cmd.turn, cmd.cut);
  if (Math.abs(fit.cut - cmd.cut) > 1e-10)
    throw Error("Cut disagrees with the verified placement.");
  return adopt(s, fit.pose, cmd.pin);
}
export function outletProposal(s: Session, cmd: PlaceOutlet) {
  const next = placeOutlet(s, cmd);
  return { next, replay: { start: s, commands: [cmd] } };
}
