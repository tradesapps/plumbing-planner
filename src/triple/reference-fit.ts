import { type Option3 } from "./catalog";
import { reconstruct } from "./check";
import { room, visible } from "./exposed";
import { separation } from "./interference";
import { stop, type Scheme } from "./mixed";
import { ordersFor } from "./overshoot";
import type { Challenge } from "./return-batch";
import { shoulder } from "./shoulder";

// Hold the three theoretical intersections fixed. Each pipe loses the
// two changes in takeoff adjacent to it. There is no slack at the joints.
export function transfer(q: Challenge, printed: Option3, gap: number) {
  const s: Scheme = { ...printed.s, source: "family" };
  const raw = reconstruct(s, printed.build);
  const difference = [
    0,
    ...s.turns.map((t) => stop(t, s.source) - stop(t, "print")),
    0,
  ];
  const cuts = printed.build.cuts.map(
    (v, i) => v - difference[i] - difference[i + 1],
  );
  const build = { rolls: [...printed.build.rolls], cuts };
  const check = reconstruct(s, build);
  const clearance = separation(check);
  const proposed = { ...printed, s, build, check, clearance };
  const x = check.centers[1].x;
  const fail = check.exposures.some((v) => v < -1e-9)
    ? "seating"
    : visible(proposed) < gap
      ? "gap"
      : !check.agrees
        ? "frame"
        : q.gate && (x < q.gate.left || x > q.gate.right)
          ? "window"
          : !clearance.separate
            ? "unconfirmed"
            : null;
  return { error: raw.error, fail, cuts, p: fail ? null : proposed };
}

export function referenceFit(q: Challenge, gap: number, limit = 4096) {
  if (q.s.source !== "print") throw Error("Start with printed dimensions");
  const start = room(q, gap);
  const printed = start.p;
  const held = printed ? transfer(q, printed, gap) : null;
  const initial = printed?.s.turns ?? q.s.turns;
  const tested = [];
  if (held?.p)
    return {
      original: start.original,
      printed,
      held,
      p: held.p,
      kind: held.error < 1e-8 ? "kept" : "recut",
      tested: [],
    } as const;
  const orders = [
    initial,
    ...ordersFor("all").filter((o) => o.join() !== initial.join()),
  ];
  for (const turns of orders) {
    const v = shoulder(
      { ...q, s: { ...q.s, turns, source: "family" } },
      limit,
      gap,
    );
    tested.push({ turns, status: v.status, boxes: v.proof.boxes });
    if (v.p)
      return {
        original: start.original,
        printed,
        held,
        p: v.p,
        kind: tested.length === 1 ? "same" : "changed",
        tested,
      } as const;
  }
  return {
    original: start.original,
    printed,
    held,
    p: null,
    kind: tested.every((t) => t.status === "excluded")
      ? "excluded"
      : "unfinished",
    tested,
  } as const;
}
