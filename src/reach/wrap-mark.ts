import { clocking, type Elbow } from "./clocking";
import { inletExposure } from "./model";
import type { Session } from "./session";

// OD of the modeled straight pipe, independent of the fitting hub.
export const pipeWrap = Math.PI * 2.375;

export function wrapMark(
  s: Session,
  part: Elbow,
  circumference = pipeWrap,
  division = 16,
) {
  if (
    !Number.isFinite(circumference) ||
    circumference < 1 ||
    circumference > 100
  )
    throw Error("Enter a full circumference from 1 to 100 inches.");
  if (division !== 16 && division !== 32)
    throw Error("Choose 1/16″ or 1/32″ marks.");
  const exposed = part === "first" ? inletExposure(s.pose) : s.pose.gap;
  const { clockwise, reference, state, holder } = clocking(s, part);
  const base = {
    part,
    exposed,
    reference,
    state,
    holder,
    clockwise,
    circumference,
    division,
  };
  if (exposed === null)
    return {
      ...base,
      mark: null,
      note: "No inlet pipe in this model. Add a lead to measure around it.",
    };
  const distance = (Math.abs(clockwise) / 360) * circumference;
  const other = distance === 0 ? 0 : circumference - distance;
  const nearest = Math.round(distance * division) / division;
  const rounded = ((clockwise < 0 ? -1 : 1) * nearest * 360) / circumference;
  const mark = {
    cw: clockwise >= 0 ? distance : other,
    ccw: clockwise < 0 ? distance : other,
    distance,
    nearest,
    rounded,
    error: rounded - clockwise,
  };
  return {
    ...base,
    mark,
    note:
      exposed === 0
        ? "Hidden between sockets. Reference on loose pipe only."
        : "Straight pipe only. Do not use the hub circumference.",
  };
}
