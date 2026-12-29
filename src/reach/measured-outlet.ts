import { finish, finishWindow, finishCut } from "./finish";
import { build, DEPTH } from "./model";
import { pipeDatums } from "./pipe-datums";
import { pendingOptions, type PendingFinish } from "./pending-finish";
import type { Session } from "./session";
import type { Span } from "./segment";

export function measuredOutlet(
  current: Session,
  pending: PendingFinish,
  cut: number,
) {
  if (!Number.isFinite(cut) || cut <= 0)
    throw Error("Enter a positive whole pipe length in inches.");
  const { plans } = pendingOptions(current, pending);
  const options = plans.map((p) => {
    const r = p.replay.commands[0].request;
    const range = finishWindow(current, r).span;
    if (!range) throw Error("Cannot reproduce the pinned finish.");
    const [lo, hi] = range;
    const difference =
      cut < lo - 1e-12 ? cut - lo : cut > hi + 1e-12 ? cut - hi : 0;
    const state =
      cut <= DEPTH
        ? "inside hub"
        : difference < 0
          ? "short"
          : difference > 0
            ? "long"
            : "fits";
    if (state !== "fits") return { range, state, difference, plan: null };
    // Preserve the original stored exposure even where adding and
    // subtracting socket depth would perturb a previously recorded value.
    const existing = pending.original.pose.tail;
    const original = existing !== null && existing + DEPTH === cut;
    const proposed = finish(current, r, cut).plan;
    if (!proposed) throw Error("Measured piece did not replay.");
    const matched = original
      ? { ...proposed.replay.commands[0], exposure: existing }
      : proposed.replay.commands[0];
    const checked = finishCut(current, matched);
    const d = pipeDatums(checked.next.pose, checked.next.locks, "tail");
    return {
      range,
      state,
      difference,
      plan: {
        ...checked,
        cut,
        shown: d.shown,
        depth: d.before,
        stop: d.cutStart.toArray(),
        face: d.start.toArray(),
        tip: d.cutEnd.toArray(),
        replay: { start: current, commands: [matched] },
      },
    };
  });
  const lo = Math.max(...options.map((o) => o.range[0]));
  const hi = Math.min(...options.map((o) => o.range[1]));
  const common: Span | null =
    lo <= hi
      ? [lo, hi]
      : lo - hi <= 1e-12
        ? [(lo + hi) / 2, (lo + hi) / 2]
        : null;
  return {
    cut,
    connector: build(current.pose).cut,
    depth: DEPTH,
    common,
    options,
  };
}
