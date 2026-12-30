import { fixedPosts, startLink } from "./fixed-posts";
import { postRange } from "./post-range";
import { seam } from "./section";
import { solveHeldB } from "./tandem";
import { dropB, wallPacket } from "./drop-b";
import { chaseLimit, crossB, crossingRecord } from "./cross-b";
import { seatB } from "./seat-b";

// Same A plumb riser, same B feed and diagonal, same circular stud holes.
// The stack position is fixed. Its branch is free to change elevation.
// Hold the middle of B over the same plate hole. Recompute its roll.
export function ventSite(extra: number) {
  const main = solveHeldB({ a: 111, b: 115 });
  const base = main.result!;
  const seed = base.row.fixed;
  const d = dropB(base, undefined, true, "print", "left");
  function trial(cut: number, i: number, pitch = 0.25) {
    const row = fixedPosts(seed, 0, cut, 0, pitch);
    const q = { ...base, row };
    const a = row.fixed;
    seam(a, seed);
    if (
      !row.posts.every((p, j) => p.p.equals(base.row.posts[j].p)) ||
      !d.feedCut.a.equals(main.initial.B.pipes.feed.a) ||
      !d.feedCut.b.equals(main.initial.B.pipes.feed.b) ||
      !a.fitting ||
      Math.hypot(a.fitting.join.x - 36, a.fitting.join.z - 1.53125) > 1e-10
    )
      throw Error("Site moved");
    const floor = chaseLimit(q, d, extra, true).minimum;
    const over = crossB(q, d, 0, extra, "rolled");
    const seat = over.pass ? seatB(over, 13 / 16, "staged") : null;
    const wood = a.status === "blocked" || row.physical.gap < 0;
    const status = wood
      ? "blocked"
      : !seat?.pass
        ? "crossing"
        : row.extra.reserve < 0
          ? "allowance"
          : "conditional";
    const score = Math.min(row.extra.reserve, over.limit!.reserve);
    return { i, cut, floor, q, over, seat, status, score } as const;
  }
  return { main, base, d, trial };
}
export function ventChoice(extra: number, step: number, held: boolean) {
  if (!(extra >= 1.5 && extra <= 2) || ![16, 32, 64, 128, 512].includes(step))
    throw Error("Check site");
  const { main, base, d, trial } = ventSite(extra);
  const trials = [];
  const radius = held ? 0 : step / 4;
  for (let i = -radius; i <= radius; i++)
    trials.push(trial(startLink + i / step, i));
  const best = trials
    .filter((t) => t.status === "conditional")
    .sort((a, b) => b.score - a.score);
  const close = trials
    .filter((t) => t.status === "allowance")
    .sort((a, b) => b.score - a.score);
  const initial = trials[radius];
  const selected = best[0] ?? close[0] ?? initial;
  return {
    main,
    base,
    d,
    extra,
    step,
    held,
    trials,
    best,
    close,
    initial,
    selected,
  };
}

export type VentChoices = ReturnType<typeof ventChoice>;
export type VentTrial = VentChoices["trials"][number];
export function ventPacket(
  extra: number,
  step: number,
  held: boolean,
  i: number,
) {
  const x = ventChoice(extra, step, held);
  const t = x.best.find((t) => t.i === i);
  if (!t?.seat?.pass) throw Error("No screened joint choice");
  return {
    ...ventRecord(x.main, t, held),
    samples: {
      extra,
      step,
      held,
      i,
      count: x.trials.length,
      passing: x.best.length,
      cut: t.cut,
      station: t.q.row.fixed.fitting!.join,
    },
  };
}

export function ventRecord(
  main: VentChoices["main"],
  t: VentTrial,
  held: boolean,
) {
  const { initial } = main;
  if (!t.seat?.pass) throw Error("Incomplete crossing");
  return {
    ...wallPacket(t.q, undefined, true, "print", "left"),
    ...crossingRecord(t.over, t.seat),
    scope:
      "Synthetic shared wall. A riser, three holes, B feed and diagonal fixed. A upper assembly may be recut if released. B top free. Nominal geometry only. Check actual profiles, access, vent use and framing.",
    pins: {
      hold: "b",
      fixedFeed: initial.B.pipes.feed,
      initialB: initial.B.pipes.diagonal,
      riser: [initial.row.fixed.base.t.seat, initial.row.fixed.start],
      holes: initial.row.posts.map((h) => h.p),
      vent: held ? [initial.row.fixed.seat, initial.row.fixed.end] : undefined,
    },
  };
}

export function ventBetween(
  extra: number,
  full: boolean,
  limit = 2048,
  reading = 0,
  pitch = 0.25,
) {
  const { main, base, trial } = ventSite(extra);
  const range = postRange(0, 0, full, limit, reading, false, {
    depth: extra,
    pitch,
    accept(cut) {
      const q = trial(cut, 0, pitch);
      return (
        (q.status === "conditional" || (!full && q.status === "allowance")) &&
        q.floor < extra - 1e-11 &&
        (full ? q.q.row.extra.reserve : q.q.row.physical.gap) > reading + 1e-11
      );
    },
  });
  const t = range.witness ? trial(range.witness.cut, 0, pitch) : null;
  if (
    t &&
    (!t.q.row.fixed.start.equals(range.witness!.fixed.start) ||
      !t.q.row.posts.every((p, j) => p.p.equals(range.witness!.posts[j].p)))
  )
    throw Error("Different pins");
  return { main, base, extra, full, range, t };
}

export function betweenPacket(extra: number, cut: number) {
  const { main, range, t } = ventBetween(extra, true);
  if (!t || t.cut !== cut || t.status !== "conditional")
    throw Error("No matching recovered cut");
  return {
    ...ventRecord(main, t, false),
    continuous: {
      cut,
      extra,
      checked: range.checked,
      station: t.q.row.fixed.fitting!.join,
    },
  };
}
