import { labBend } from "./lab-bend";
import { read, restore, type Session } from "./session";

export const bendInput = "dwv.reach.trial.input";
export const bendOutput = "dwv.reach.trial.result";

export function returnBend(
  current: Session,
  source: string,
  record: string | null,
) {
  if (!record) throw Error("Pin the bend first.");
  const expected = JSON.stringify(read(source));
  if (JSON.stringify(read(JSON.stringify(current))) !== expected)
    throw Error("Assembly changed. Start another comparison.");
  const saved = JSON.parse(record);
  if (
    saved?.source !== expected ||
    !["pin", "A", "B"].includes(saved.request?.stage)
  )
    throw Error("Use an accepted result from this comparison.");
  const report = labBend(expected, saved.request);
  if (JSON.stringify(report.steps) !== JSON.stringify(saved.steps))
    throw Error("Accepted steps changed. Start another comparison.");
  return restore(current, JSON.stringify(report.accepted));
}
