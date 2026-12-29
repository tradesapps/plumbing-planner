import { fixedExit } from "./fixed-exit";
import { fallTurns } from "./fall-turn";
import { apply, adopt, type Session } from "./session";
import {
  build,
  fixedBy,
  inletCut,
  type Target,
  type Part,
  type Pose,
} from "./model";

// Each family starts from the same accepted job. Never let a trial
// displace either stock reference or clear an upstream hold.
const spare = (v: number) => (Math.abs(v) < 1e-9 ? 0 : v);
export function exitFamilies(s: Session, target: Target, both = true) {
  const held = fixedBy(s.locks, "first");
  const inlet = inletCut(s.pose)!,
    connector = build(s.pose).cut;
  const families: Pose["angle"][] = both ? [22.5, 45] : [s.pose.angle];
  const groups = families.map((angle) => {
    if (held && s.pose.angle !== angle)
      return { angle, blockedBy: held, choices: [] };
    const trial = apply(s, { type: "place", change: { angle } });
    const choices = fixedExit(trial, target).choices.map((m) => {
      const grades = fallTurns({ ...trial, pose: m.pose });
      return {
        ...m,
        inletSpare: spare(inlet - m.leadCut),
        connectorSpare: spare(connector - m.connectorCut),
        connectorGrade: grades.connector,
        exitGrade: grades.exit,
      };
    });
    return { angle, blockedBy: null, choices };
  });
  const choices = groups.flatMap((g) => g.choices);
  return {
    savedInlet: inlet,
    savedConnector: connector,
    summary: groups.map((g) => ({
      angle: g.angle,
      blockedBy: g.blockedBy,
      paths: g.choices.length,
    })),
    choices,
    note: "Spare = saved minus proposed, before kerf. Grade in in/ft, positive down, null vertical. Inlet link level. Exit is a direction when no tail is present.",
  };
}
export function useExitFamily(
  s: Session,
  target: Target,
  rank: number,
  pin?: Part,
) {
  const row = exitFamilies(s, target).choices[rank - 1];
  if (!Number.isInteger(rank) || !row)
    throw Error("Choose an available family fit.");
  return adopt(s, row.pose, pin);
}
