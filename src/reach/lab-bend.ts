import { build, fixedBy, wrap } from "./model";
import { apply } from "./session";
import { loadPair, type LabLimits } from "./lab-pair";
import { changedSource } from "./sweep-job";
import { finish, finishCut } from "./finish";
import { keptTurns } from "./kept-turns";
import { intersect } from "./fall-band";
import { sharedBend, rollCenter } from "./shared-bend";
import { sharedMark } from "./shared-mark";
import { commonWindow } from "./common-window";

export type Strategy = "reuse" | "single" | "either";
export type BendStage = "preview" | "pin" | "A" | "B";
export type BendRequest = {
  limits: LabLimits;
  denominator?: number;
  strategy?: Strategy;
  stage?: BendStage;
};
export function labBend(raw: string | null, request: BendRequest) {
  const { start, ends, source } = loadPair(raw);
  const { limits, denominator: d, strategy, stage = "preview" } = request;
  if (!["preview", "pin", "A", "B"].includes(stage))
    throw Error("Choose preview, pin, A or B.");
  if (
    strategy !== undefined &&
    !["reuse", "single", "either"].includes(strategy)
  )
    throw Error("Unknown pipe strategy.");
  const q = ends.map((x) => ({ ...limits, ...x }));
  const { cut: connector, tailCut } = build(start.pose),
    outlet = tailCut!;
  // The trial pin keeps the connector exact during the query. In the
  // exported job the last-elbow lock holds it without changing its record.
  const held = fixedBy(start.locks, "pipe")
    ? start
    : apply(start, { type: "lock", part: "pipe", state: "pin" });
  const [a, b] = q.map(
    (r) => keptTurns(held, r.point, r, connector, outlet, r.errors).turns,
  );
  const reuse = intersect(a, b),
    center = rollCenter(reuse);
  const separate = sharedBend(held, q, d);
  const single =
    d === undefined ? commonWindow(held, q) : sharedMark(held, q, d);
  function candidate(turn: number, cuts: number[]) {
    const place = { type: "place" as const, change: { tail: null, turn } },
      pin = {
        type: "lock" as const,
        part: "last" as const,
        state: "pin" as const,
      };
    const bare = apply(apply(start, place), pin);
    const plans = q.map((r, i) => {
      const cut = cuts[i];
      const result = finish(bare, r, cut).plan;
      if (!result) throw Error("Could not replay the bare pin.");
      const command = {
        ...result.replay.commands[0],
        ...(cut === outlet ? { exposure: start.pose.tail! } : {}),
      };
      const next = finishCut(bare, command);
      return { ...next, cut, command };
    });
    return {
      turn,
      change: wrap(turn - start.pose.turn),
      bare,
      plans,
      commands: [place, pin],
    };
  }
  const choices = {
    reuse: center ? candidate(center.turn, [outlet, outlet]) : null,
    single: single.plan
      ? candidate(single.plan.turn, [single.plan.same, single.plan.same])
      : null,
    either: separate.plan
      ? candidate(
          separate.plan.turn,
          separate.plan.plans.map((p) => p.cut),
        )
      : null,
  };
  const reasons = {
    reuse: center
      ? null
      : "This loose pipe cannot serve both ends at one roll.",
    single: single.failure,
    either: separate.failure,
  };
  const selected =
    strategy ??
    (choices.reuse ? "reuse" : choices.single ? "single" : "either");
  const plan = choices[selected];
  if (!plan && stage !== "preview") throw Error("No verified plan to accept.");
  const branch = stage === "A" ? 0 : stage === "B" ? 1 : null;
  const accepted =
    stage === "preview"
      ? start
      : branch === null
        ? plan!.bare
        : plan!.plans[branch].next;
  const commands =
    stage === "preview"
      ? []
      : branch === null
        ? plan!.commands
        : [...plan!.commands, plan!.plans[branch].command];
  return {
    source,
    ends,
    connector,
    outlet,
    choices,
    reasons,
    selected,
    stage,
    plan,
    accepted,
    steps: { start, commands },
    reuse,
    keepsCurrent: reuse.some(
      ([x, y]) => x <= start.pose.turn && start.pose.turn <= y,
    ),
  };
}
export function advanceBend(
  report: ReturnType<typeof labBend>,
  raw: string | null,
  request: BendRequest,
  stage: Exclude<BendStage, "preview">,
) {
  if (changedSource(report.source, raw))
    throw Error("Lab save changed. Open a fresh copy.");
  if (!(
    (report.stage === "preview" && stage === "pin") ||
    (report.stage === "pin" && (stage === "A" || stage === "B"))
  ))
    throw Error("Pin the bend before choosing one finish.");
  const next = labBend(raw, { ...request, stage });
  if (
    !report.plan ||
    report.selected !== next.selected ||
    JSON.stringify(report.plan) !== JSON.stringify(next.plan)
  )
    throw Error("The proposal changed. Check the preview.");
  return next;
}
