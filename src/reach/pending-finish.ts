import { finish, finishCut } from "./finish";
import { labBend, type BendRequest } from "./lab-bend";
import { parts, type State } from "./model";
import { read, type Session } from "./session";

export type PendingFinish = { original: Session; request: BendRequest };
const rank: Record<State, number> = { free: 0, pin: 1, installed: 2 };

export function attachFinish(source: string, request: BendRequest) {
  const pin = labBend(source, { ...request, stage: "pin" });
  const { limits, denominator } = request;
  const pendingFinish: PendingFinish = {
    original: pin.steps.start,
    request: { limits, denominator, strategy: pin.selected },
  };
  return { ...pin.accepted, pendingFinish };
}

export function stillPinned(current: Session, bare: Session) {
  return (
    current.pose.tail === null &&
    current.locks.tail === "free" &&
    JSON.stringify(current.pose) === JSON.stringify(bare.pose) &&
    JSON.stringify(current.outlet) === JSON.stringify(bare.outlet) &&
    parts.every((k) => rank[current.locks[k]] >= rank[bare.locks[k]])
  );
}

// Rebuild both choices from the pre-pin data. Never restore old lock
// states. All commands below start at the current (possibly glued) elbow.
export function pendingOptions(current: Session, pending: PendingFinish) {
  const original = read(JSON.stringify(pending.original));
  const pin = labBend(JSON.stringify(original), {
    ...pending.request,
    stage: "pin",
  });
  if (!stillPinned(current, pin.accepted))
    throw Error("This pin no longer matches the saved alternatives.");
  const plans = pin.plan!.plans.map(({ cut, command }) => {
    const r = finish(current, command.request, cut).plan;
    if (!r) throw Error("Saved cut cannot be reproduced.");
    const step = {
      ...r.replay.commands[0],
      ...(command.exposure !== undefined ? { exposure: command.exposure } : {}),
    };
    const result = finishCut(current, step);
    return { ...result, cut, replay: { start: current, commands: [step] } };
  });
  return {
    bare: pin.accepted,
    pending,
    strategy: pin.selected,
    ends: pin.ends,
    plans,
  };
}
export function readPending(raw: string) {
  const current = read(raw);
  const record = JSON.parse(raw).pendingFinish;
  if (!record) return null;
  try {
    return pendingOptions(current, record);
  } catch {
    return null;
  }
}
