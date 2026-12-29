import { pinWindow } from "./pin-window";
import { intersect } from "./fall-band";
import type { Session } from "./session";
import { type FinishRequest, finish } from "./finish";
import { wrap } from "./model";
import type { Span } from "./segment";

export function rollCenter(turns: Span[]) {
  const spans = [...turns].sort((a, b) => a[0] - b[0]);
  if (!spans.length) return null;
  if (spans.length > 1 && spans[0][0] === -180 && spans.at(-1)![1] === 180) {
    const right = spans.pop()!,
      left = spans.shift()!;
    spans.push([right[0], left[1] + 360]);
  }
  const [a, b] = spans.sort(([a, b], [c, d]) => d - c - (b - a))[0];
  return { turn: wrap((a + b) / 2), room: (b - a) / 2 };
}

export function sharedBend(
  s: Session,
  ends: FinishRequest[],
  denominator?: number,
) {
  if (!Array.isArray(ends) || ends.length !== 2)
    throw Error("Specify two alternative ends.");
  const windows = ends.map((r) => {
    const { turns, common, failure } = pinWindow(
      s,
      r,
      s.pose.turn,
      denominator,
    );
    return { turns, common, failure };
  });
  const turns = intersect(windows[0].turns, windows[1].turns);
  const center = rollCenter(turns);
  const base = { windows, turns };
  if (!center)
    return {
      ...base,
      failure: windows.some((w) => w.failure)
        ? "At least one end is blocked."
        : "The two roll windows are disjoint.",
      plan: null,
    };
  const choices = ends.map(
    (r) => pinWindow(s, r, center.turn, denominator).plan!,
  );
  if (
    choices.some((c) => !c || Math.abs(wrap(c.turn - center.turn)) > 1e-9) ||
    choices[0].turn !== choices[1].turn
  )
    throw Error("Cannot reproduce the shared angle.");
  const { locked } = choices[0];
  const lo = Math.max(...choices.map((p) => p.range.span![0]));
  const hi = Math.min(...choices.map((p) => p.range.span![1]));
  const cut = denominator
    ? Math.ceil((lo - 1e-12) * denominator) / denominator
    : (lo + hi) / 2;
  const same = cut <= hi + 1e-12 && cut >= lo - 1e-12 ? cut : null;
  const plans = choices.map((p, i) => {
    const out = finish(locked, ends[i], same ?? windows[i].common!)!.plan!;
    return {
      cut: out.cut,
      worst: out.worst,
      next: out.next,
      replay: {
        start: s,
        commands: [...p.replay.commands.slice(0, 2), ...out.replay.commands],
      },
    };
  });
  return {
    ...base,
    failure: null,
    plan: { turn: locked.pose.turn, room: center.room, locked, same, plans },
  };
}
