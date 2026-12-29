import { adopt, apply, fresh, remember, type Session } from "./session";
import { targetAt } from "./solve";
import { gridAllowance } from "./grid-allowance";
import { matchedPair } from "./fall-scan";
import { fallError } from "./fall-error";
import { fixedBy } from "./model";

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
