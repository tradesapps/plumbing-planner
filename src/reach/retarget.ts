import { minimumMiss } from "./minimum-miss";
import { build, fixedBy } from "./model";
import { recall, type Session } from "./session";
import { heldRegion } from "./held-cuts";
import { placeOutlet } from "./outlet-proposal";
import { labMargin } from "./lab-margin";
import type { LabLimits, labPair } from "./lab-pair";
import { changedSource } from "./sweep-job";

export function retarget(
  s: Session,
  limits: LabLimits,
  shift: number[],
  requestedCut?: number,
) {
  if (!fixedBy(s.locks, "pipe") || fixedBy(s.locks, "last"))
    throw Error("Keep the connector and leave the last elbow free.");
  if (
    !Array.isArray(shift) ||
    shift.length !== 3 ||
    !shift.every(Number.isFinite)
  )
    throw Error("Supply X, Y and Z shifts in inches.");
  if (requestedCut !== undefined && !Number.isFinite(requestedCut))
    throw Error("Choose a finite outlet cut.");
  const { point, axis } = recall(s);
  const goal = {
    point: point.toArray().map((x, i) => x + shift[i]),
    axis: axis.toArray(),
  };
  const before = build(s.pose);
  if (before.tailCut === null) throw Error("Include an outlet pipe.");
  const r = heldRegion(
    s,
    goal.point,
    { ...limits, axis: goal.axis },
    limits.errors,
  );
  const base = {
    shift: [...shift],
    requestedCut,
    goal,
    connector: before.cut,
    originalOutlet: before.tailCut,
    minimum: minimumMiss(
      s,
      goal.point,
      { ...limits, axis: goal.axis },
      limits.errors,
    ),
    span: r.span,
  };
  if (!r.span) return { ...base, failure: r.failure, plan: null };
  const fits = (cut: number) =>
    cut >= r.span[0] - 1e-12 && cut <= r.span[1] + 1e-12;
  const cut =
    requestedCut ?? (fits(before.tailCut) ? before.tailCut : r.choice);
  if (!fits(cut))
    return {
      ...base,
      failure: "Requested outlet cut outside the checked range.",
      plan: null,
    };
  const keep = cut === before.tailCut;
  const { cmd } = r.witness(cut);
  const state = placeOutlet(s, cmd);
  const m = build(state.pose);
  if (
    s.pose.gap !== state.pose.gap ||
    m.cut !== before.cut ||
    state.locks.pipe !== s.locks.pipe
  )
    throw Error("Retargeting changed the held assembly.");
  return {
    ...base,
    failure: null,
    plan: {
      state,
      keep,
      outlet: m.tailCut!,
      measurement: labMargin(state, goal, limits),
      replay: { start: s, commands: [cmd] },
    },
  };
}

type Pair = ReturnType<typeof labPair>;
export function moveAfterA(a: Pair, shift: number[], requestedCut?: number) {
  if (a.step !== 1 || !a.plan || a.steps.commands.length !== 1)
    throw Error("Accept A before moving B.");
  const original = placeOutlet(a.steps.start, a.steps.commands[0]);
  if (JSON.stringify(original) !== JSON.stringify(a.accepted))
    throw Error("The saved pin does not match A.");
  const result = retarget(original, a.limits, shift, requestedCut);
  const replay = result.plan
    ? {
        start: a.steps.start,
        commands: [...a.steps.commands, ...result.plan.replay.commands],
      }
    : null;
  return { ...result, replay };
}

export function acceptMoved(
  a: Pair,
  trial: ReturnType<typeof moveAfterA>,
  source: string | null,
) {
  if (changedSource(a.source, source))
    throw Error("Lab save changed. Open a fresh copy.");
  if (!trial.plan) throw Error("No placement to accept. Keep A.");
  const next = moveAfterA(a, trial.shift, trial.requestedCut);
  if (
    !next.plan ||
    !next.replay ||
    JSON.stringify(next.replay) !== JSON.stringify(trial.replay)
  )
    throw Error("Placement changed. Try again.");
  return { accepted: next.plan.state, steps: next.replay };
}
