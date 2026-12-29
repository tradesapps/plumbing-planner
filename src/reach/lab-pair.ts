import { labMargin } from "./lab-margin";
import { build, fixedBy } from "./model";
import { apply, read, recall } from "./session";
import { sharedConnector } from "./shared-connector";
import { sharedPieces } from "./shared-pieces";
import { placeOutlet } from "./outlet-proposal";
import type { TwoRequest } from "./two-cuts";
import type { Errors } from "./two-error";
import { changedSource } from "./sweep-job";

export type LabLimits = Omit<TwoRequest, "axis"> & {
  degrees: number;
  errors: Errors;
};
export function loadPair(raw: string | null) {
  if (!raw) throw Error("Save an assembly in the lab first.");
  const start = read(raw);
  if (start.pose.trap === null || start.pose.tail === null)
    throw Error("Add a rigid trap and an outlet pipe, then save.");
  if (fixedBy(start.locks, "last"))
    throw Error(
      "This job holds the last elbow. Only a loose elbow can switch ends.",
    );
  if (!start.outlet)
    throw Error("Remember an end in the lab, change the assembly and save.");
  const a = build(start.pose),
    b = recall(start);
  const ends = [a, b].map((x) => ({
    point: x.point.toArray(),
    axis: x.axis.toArray(),
  }));
  return { start, ends, source: JSON.stringify(start) };
}

export function labPair(raw: string | null, request: LabLimits, step = 0) {
  if (![0, 1, 2].includes(step))
    throw Error("Choose preview, accept A or accept B.");
  const { start, ends, source } = loadPair(raw);
  const {
    minCut,
    maxCut,
    minConnector,
    maxConnector,
    tolerance,
    minimumFall,
    degrees,
    errors,
  } = request;
  const bounds = {
    minCut,
    maxCut,
    minConnector,
    maxConnector,
    tolerance,
    minimumFall,
    degrees,
  };
  const before = build(start.pose);
  const cuts = { connector: before.cut, outlet: before.tailCut! };
  // First test the existing connector as a singleton. This avoids
  // intersecting two rounded center distances when tolerances are zero.
  const held = !!fixedBy(start.locks, "pipe");
  const kept = held
    ? start
    : apply(start, { type: "lock", part: "pipe", state: "pin" });
  const exact = sharedConnector(kept, ends, bounds, errors);
  const link =
    held || exact.plan ? exact : sharedConnector(start, ends, bounds, errors);
  const summary = {
    source,
    ends,
    limits: { ...bounds, errors },
    cuts,
    step,
    held,
    windows: link.windows,
  };
  if (!link.plan) {
    if (step) throw Error("Cannot accept a missing plan.");
    return {
      ...summary,
      accepted: start,
      plan: null,
      failure: link.failure,
      steps: { start, commands: [] },
    };
  }
  const existing = exact.plan ? sharedPieces(kept, ends, bounds, errors) : null;
  // A single shared pair is preferable to replacing the outlet. If only
  // the connector can be shared, prefer the one already in the job.
  const same =
    existing?.plan || held
      ? existing!
      : sharedPieces(start, ends, bounds, errors);
  const pair = same.plan;
  const reuse =
    existing?.plan &&
    cuts.outlet >= existing.plan.interval[0] - 1e-12 &&
    cuts.outlet <= existing.plan.interval[1] + 1e-12;
  const usesCurrent = !!existing?.plan || (!pair && !!exact.plan);
  const commands = (pair ?? link.plan).replay.commands.map((cmd) =>
    reuse ? { ...cmd, cut: cuts.outlet } : cmd,
  );
  if (usesCurrent && !held) {
    const cmd = commands[0];
    if (cmd.type !== "placeOutlet" || !cmd.held)
      throw Error("Expected an anchored placement.");
    const { held: measure, pin: _, ...outlet } = cmd;
    commands[0] = { ...outlet, ...measure, type: "placeTwo", pin: "pipe" };
  }
  const a = placeOutlet(start, commands[0]);
  const b = placeOutlet(a, commands[1]);
  const states = [a, b];
  const [first, second] = states.map((s) => build(s.pose));
  if (first.cut !== second.cut || (pair && first.tailCut !== second.tailCut))
    throw Error("Shared cuts changed during replay.");
  return {
    ...summary,
    failure: null,
    accepted: step ? states[step - 1] : start,
    steps: { start, commands: commands.slice(0, step) },
    plan: {
      states,
      measurements: states.map((state, i) =>
        labMargin(state, ends[i], summary.limits),
      ),
      connector: first.cut,
      outlets: [first.tailCut!, second.tailCut!],
      keepConnector: first.cut === cuts.connector,
      keepOutlet:
        first.tailCut === cuts.outlet && second.tailCut === cuts.outlet,
      sameOutlet: first.tailCut === second.tailCut,
      connectorSpan: usesCurrent ? link.span : same.connectorOnly,
      pairSpan: same.span,
      replay: { start, commands },
    },
  };
}

export function advancePair(
  current: ReturnType<typeof labPair>,
  raw: string | null,
) {
  if (changedSource(current.source, raw))
    throw Error("Lab save changed. Open a new copy.");
  if (!current.plan || current.step >= 2)
    throw Error("No further step to accept.");
  const next = labPair(current.source, current.limits, current.step + 1);
  if (
    JSON.stringify(next.accepted) !==
    JSON.stringify(current.plan.states[current.step])
  )
    throw Error("Preview changed. Compare again.");
  return next;
}
