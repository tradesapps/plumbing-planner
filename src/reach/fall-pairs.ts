import { ticks } from "./wrap-pairs";
import { fallTicks } from "./fall-ticks";
import { wrapMark } from "./wrap-mark";
import { recall, type Session } from "./session";
import { fallError } from "./fall-error";
import type { Limits } from "./fall-aim";

export function fallPairs(
  s: Session,
  minimum: number,
  first: number,
  second: number,
  limits: Limits,
  lead?: number,
  connector?: number,
  division = 16,
  budget = 100000,
  retain = 6,
) {
  if (!Number.isInteger(budget) || budget < 0 || budget > 100000)
    throw Error("Choose a budget from 0 to 100000 pairs.");
  if (!Number.isInteger(retain) || retain < 1 || retain > 512)
    throw Error("Keep 1–512 settings.");
  const a = ticks(s, "first", lead, division),
    b = ticks(s, "last", connector, division);
  const total = a.rows.length * b.rows.length;
  if (total > 100000)
    throw Error(
      "Over 100,000 pairs. Check circumferences or use coarser ticks.",
    );
  recall(s);
  fallError(s, minimum, first, second, limits);
  type Choice = ReturnType<typeof fallTicks>["choices"][number] & {
    roll: number;
    lead: number | null;
  };
  let tested = 0,
    verified = 0,
    rejected = 0,
    unresolved = 0;
  const choices: Choice[] = [];
  for (const tick of a.rows) {
    if (tested + b.rows.length > budget) break;
    const row = { ...s, pose: { ...s.pose, roll: tick.angle } };
    const r = fallTicks(
      row,
      minimum,
      first,
      second,
      limits,
      connector,
      division,
    );
    tested += r.tested;
    verified += r.choices.length;
    rejected += r.rejected;
    unresolved += r.unresolved.length;
    for (const c of r.choices)
      choices.push({ ...c, roll: tick.angle, lead: tick.inches });
    choices.sort(
      (x, y) =>
        x.distance - y.distance ||
        x.degrees - y.degrees ||
        x.roll - y.roll ||
        x.turn - y.turn,
    );
    choices.splice(retain);
  }
  return {
    division,
    lead: wrapMark(s, "first", lead, division),
    connector: wrapMark(s, "last", connector, division),
    firstHeld: a.held,
    secondHeld: b.held,
    total,
    tested,
    pending: total - tested,
    verified,
    rejected,
    unresolved,
    choices,
  };
}
