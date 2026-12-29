import { twoError, type Errors } from "./two-error";
import { twoSlice } from "./two-windows";
import { fixedBy } from "./model";
import { adopt, type Session } from "./session";
import { coneCuts, type ConeQuery } from "./cone-window";
import { DEPTH } from "./model";
export type PlaceOutlet = ConeQuery & {
  point: number[];
  turn: number;
  cut: number;
} & (
    | { type: "placeOutlet"; pin?: "last" | "tail" }
    | {
        type: "placeTwo";
        errors?: Errors;
        minConnector: number;
        maxConnector: number;
        connector: number;
        pin?: "last" | "tail" | "pipe";
      }
  );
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
    (cmd.type !== "placeOutlet" && cmd.type !== "placeTwo") ||
    Object.keys(cmd).some(
      (k) =>
        !keys.has(k) &&
        !(
          cmd.type === "placeTwo" &&
          ["connector", "minConnector", "maxConnector", "errors"].includes(k)
        ),
    ) ||
    !Number.isFinite(cmd.cut) ||
    !Number.isFinite(cmd.turn) ||
    (cmd.pin !== undefined &&
      cmd.pin !== "last" &&
      cmd.pin !== "tail" &&
      !(cmd.type === "placeTwo" && cmd.pin === "pipe"))
  )
    throw Error("Use explicit cuts and turn with an available downstream pin.");
  if (s.locks.tail !== "free" && cmd.cut !== s.pose.tail! + DEPTH)
    throw Error("Cannot change the held outlet cut.");
  if (cmd.type === "placeTwo") {
    if (!Number.isFinite(cmd.connector) || fixedBy(s.locks, "pipe"))
      throw Error("Choose a free connector and specify its cut.");
    const { fit } = twoSlice(
      s,
      cmd.point,
      cmd,
      cmd.turn,
      cmd.connector,
      cmd.cut,
    );
    if (
      Math.abs(fit.connector - cmd.connector) > 1e-10 ||
      Math.abs(fit.outlet - cmd.cut) > 1e-10
    )
      throw Error("Cuts disagree with the verified placement.");
    if (cmd.errors !== undefined) {
      const guard = twoError(s, cmd.point, cmd, fit.pose, cmd.errors);
      if (!guard.covered)
        throw Error("Selected errors exceed " + guard.reason + ".");
    }
    return adopt(s, fit.pose, cmd.pin);
  }
  const { fit } = coneCuts(s, cmd.point, cmd, cmd.turn, cmd.cut);
  if (Math.abs(fit.cut - cmd.cut) > 1e-10)
    throw Error("Cut disagrees with the verified placement.");
  return adopt(s, fit.pose, cmd.pin);
}
export function outletProposal(s: Session, cmd: PlaceOutlet) {
  const next = placeOutlet(s, cmd);
  return { next, replay: { start: s, commands: [cmd] } };
}
