import type { labPair } from "./lab-pair";
import { moveAfterA, acceptMoved } from "./retarget";

type Report = ReturnType<typeof labPair>;
export function shiftedPair(
  a: Report,
  shift: number[],
  commit = false,
  raw: string | null = a.source,
  requestedCut?: number,
) {
  const trial = moveAfterA(a, shift, requestedCut);
  const result = commit ? acceptMoved(a, trial, raw) : null;
  const base = { ...a, minimum: trial.minimum, ends: [a.ends[0], trial.goal] };
  const prev = a.plan!,
    next = trial.plan;
  if (!next) {
    if (commit) throw Error("No moved end to restore.");
    return {
      ...base,
      plan: null,
      failure: trial.failure,
      windows: [a.windows[0], { span: null, reason: trial.failure }],
    };
  }
  const plan = {
    ...prev,
    states: [a.accepted, next.state],
    outlets: [prev.outlets[0], next.outlet],
    measurements: [prev.measurements[0], next.measurement],
    keepOutlet: next.keep,
    sameOutlet: next.keep,
    replay: trial.replay!,
  };
  return { ...base, plan, ...(result ? { ...result, step: 2 } : {}) };
}
export function shiftQuery(a: Report, shift: number[], requestedCut?: number) {
  if (a.step !== 1) throw Error("Accept A first.");
  return {
    start: a.steps.start,
    commands: [
      ...a.steps.commands,
      { ...a.limits, type: "retarget", shift, requestedCut },
    ],
  };
}
