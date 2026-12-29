import { heldError, twoError, type Errors } from "./two-error";
import { twoSlice } from "./two-windows";
import { build, fixedBy, DEPTH, MAX_GAP } from "./model";
import { adopt, type Session } from "./session";
import { coneCuts, type ConeQuery } from "./cone-window";
export type PlaceOutlet = ConeQuery & {
  point: number[];
  turn: number;
  cut: number;
} & (
    | {
        type: "placeOutlet";
        pin?: "last" | "tail";
        held?: {
          connector: number;
          minConnector: number;
          maxConnector: number;
          errors: Errors;
        };
      }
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
        !(cmd.type === "placeOutlet" && k === "held") &&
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
      // The projection can round a singleton boundary differently at
      // each end. Replay the commanded physical lengths, not that rounding.
      const pose = {
        ...fit.pose,
        gap:
          cmd.connector === s.pose.gap + 2 * DEPTH
            ? s.pose.gap
            : cmd.connector - 2 * DEPTH,
        tail:
          s.pose.tail !== null && cmd.cut === s.pose.tail + DEPTH
            ? s.pose.tail
            : cmd.cut - DEPTH,
      };
      if (
        pose.gap < 0 ||
        pose.gap > MAX_GAP ||
        pose.tail <= 0 ||
        pose.tail > 36
      )
        throw Error("Invalid physical cut.");
      const guard = twoError(s, cmd.point, cmd, pose, cmd.errors);
      if (!guard.covered)
        throw Error("Selected errors exceed " + guard.reason + ".");
      return adopt(s, pose, cmd.pin);
    }
    return adopt(s, fit.pose, cmd.pin);
  }
  const { fit } = coneCuts(s, cmd.point, cmd, cmd.turn, cmd.cut);
  if (Math.abs(fit.cut - cmd.cut) > 1e-10)
    throw Error("Cut disagrees with the verified placement.");
  if (cmd.held !== undefined) {
    const h = cmd.held;
    if (
      !h ||
      Object.keys(h).some(
        (k) =>
          !["connector", "minConnector", "maxConnector", "errors"].includes(k),
      ) ||
      h.connector !== build(s.pose).cut
    )
      throw Error("Specify the exact held connector.");
    const pose = {
      ...fit.pose,
      tail:
        s.pose.tail !== null && cmd.cut === s.pose.tail + DEPTH
          ? s.pose.tail
          : cmd.cut - DEPTH,
    };
    if (pose.tail <= 0 || pose.tail > 36) throw Error("Invalid outlet cut.");
    const guard = heldError(s, cmd.point, { ...cmd, ...h }, pose, h.errors);
    if (!guard.covered)
      throw Error("Selected errors exceed " + guard.reason + ".");
    return adopt(s, pose, cmd.pin);
  }
  return adopt(s, fit.pose, cmd.pin);
}
export function outletProposal(s: Session, cmd: PlaceOutlet) {
  const next = placeOutlet(s, cmd);
  return { next, replay: { start: s, commands: [cmd] } };
}
