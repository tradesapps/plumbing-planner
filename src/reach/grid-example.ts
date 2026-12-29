import { fallAim } from "./fall-aim";
import { adopt, apply, fresh, recall, remember, type Session } from "./session";
import { targetAt } from "./solve";
import { gridAllowance } from "./grid-allowance";
import { matchedPair } from "./fall-scan";
import { fallError } from "./fall-error";
import { build, conflict, fixedBy, RAD, wrap } from "./model";

export const exampleLimits = {
  minimum: 0.25,
  first: 0.5,
  second: 0.5,
  division: 16,
  connector: 7.5,
  lead: 7.5,
  limits: { position: 1.2, direction: 20 },
};
export function gridExample() {
  const s = apply(fresh(), {
    type: "place",
    change: { trap: 0, lead: 1, roll: 0, turn: -15 },
  });
  return remember(s, targetAt(s.pose));
}
export function gridStudy(s: Session) {
  const result = gridAllowance(s, exampleLimits);
  const rows = result.rows.map((row) => {
    // Retain the signed upstream coordinate even after it is pinned.
    const { lead, inches, turn, roll } = row.choice;
    return {
      ...row,
      x: inches === null ? -turn / 3 : inches * 16,
      y: lead === null ? roll / 3 : lead * 16,
    };
  });
  const current = rows.find(
    (r) => r.choice.roll === s.pose.roll && r.choice.turn === s.pose.turn,
  );
  return {
    source: s,
    result,
    rows,
    initial: current ?? rows[0],
    nearest: rows.find((r) => r.nominalRank === 1),
    held: fixedBy(s.locks, "first"),
  };
}
export type Study = ReturnType<typeof gridStudy>;
export function gridTrial(
  s: Session,
  study: Study,
  row: Study["rows"][number],
) {
  if (study.source !== s || !study.rows.includes(row))
    throw Error("Refresh the options for the current assembly.");
  const { minimum, limits, first, second } = exampleLimits;
  const pose = matchedPair(
    s,
    minimum,
    limits,
    row.choice.roll,
    row.choice.turn,
  ).pose;
  const check = fallError({ ...s, pose }, minimum, first, second, limits);
  if (
    !check.connector.meets ||
    !check.exit.meets ||
    check.end?.status !== "covered"
  )
    throw Error("Could not replay this setting.");
  return { pose, check };
}
export function keepGrid(
  s: Session,
  study: Study,
  row: Study["rows"][number],
  pin = false,
) {
  return adopt(s, gridTrial(s, study, row).pose, pin ? "first" : undefined);
}

// Replay an actual witness. Neither a cap nor a loose interval bound
// identifies a physical variation of the assembly.
export function gridMiss(s: Session, study: Study, row: Study["rows"][number]) {
  const { pose: trial } = gridTrial(s, study, row);
  if (!row.failure) return;
  const {
    reason,
    witness: { roll, turn },
    width,
  } = row.failure;
  const pose = { ...trial, roll, turn };
  const first = wrap(roll - trial.roll),
    second = wrap(turn - trial.turn);
  if (
    conflict(s.pose, pose, s.locks) ||
    Math.max(Math.abs(first), Math.abs(second)) > width + 1e-10
  )
    throw Error("Setting outside the checked range.");
  const { v, axis, point } = build(pose),
    target = recall(s);
  const { limits, minimum } = exampleLimits;
  const grade = reason === "connector" || reason === "exit";
  const dir = reason === "connector" ? v : axis;
  const value = grade
    ? (-12 * dir.z) / Math.hypot(dir.x, dir.y)
    : reason === "position"
      ? point.distanceTo(target.point)
      : axis.angleTo(target.axis) / RAD;
  const limit = grade ? minimum : limits[reason];
  if (!(grade ? value < limit : value > limit))
    throw Error("Cannot reproduce the reported miss.");
  return { pose, first, second, value, limit, reason, grade };
}

// A measurement records the real first joint even when there is no
// possible matching second tick. Never substitute a suggested turn here.
export function measuredFirst(s: Session, roll: number) {
  if (fixedBy(s.locks, "first")) throw Error("First elbow already held.");
  if (!Number.isFinite(roll) || Math.abs(roll) > 180)
    throw Error("Use a first roll from −180° to 180°.");
  const measured = apply(s, { type: "place", change: { roll } });
  return apply(measured, { type: "lock", part: "first", state: "installed" });
}
export function remainingTurns(s: Session) {
  const { minimum, limits } = exampleLimits;
  return fallAim(s, minimum, limits);
}
