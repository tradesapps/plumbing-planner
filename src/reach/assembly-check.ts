import { connectorError } from "./connector-error";
import type { LabRequest, Mode } from "./lab-connector";
import { fixedBy, DEPTH, MAX_GAP } from "./model";
import type { Session } from "./session";

export function assemblyCheck(
  s: Session,
  r: LabRequest,
  mode: Mode,
  trapError: number,
) {
  if (s.pose.trap === null) throw Error("Add a trap to check its heading.");
  if (!Number.isFinite(trapError) || trapError < 0 || trapError > 180)
    throw Error("Use a trap allowance from 0° to 180°.");
  if (mode !== "new" && mode !== "existing")
    throw Error("Choose existing or new pipe.");
  if (
    mode === "new" &&
    (fixedBy(s.locks, "pipe") ||
      !Number.isFinite(r.maxCut) ||
      r.maxCut > MAX_GAP + 2 * DEPTH)
  )
    throw Error("Check the stock limit and leave the connector loose.");
  if (!r.limits) throw Error("Supply point and axis limits.");
  const trap = fixedBy(s.locks, "trap") ? 0 : trapError;
  const result = connectorError(s, s.pose, mode, r, trap);
  return {
    ...result,
    mode,
    trap,
    heading: s.pose.trap,
    second: fixedBy(s.locks, "last") ? 0 : r.error,
  };
}
