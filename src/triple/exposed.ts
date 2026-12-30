import { ordersFor } from "./overshoot";
import { recoverReturn, type Challenge } from "./return-batch";
import { shoulder } from "./shoulder";
import type { Option3 } from "./catalog";

export function visible(p: Option3) {
  return Math.min(p.build.cuts[1], p.build.cuts[2]) - 1.5;
}
export function room(q: Challenge, gap: number, budget = 4096) {
  if (![1 / 16, 1 / 8, 1 / 4].includes(gap)) throw Error("Check requested gap");
  const original = recoverReturn(q).p;
  if (!original) throw Error("Use a recovered control");
  if (visible(original) >= gap)
    return { original, p: original, kind: "kept", tested: [] } as const;
  const seq = [
    q.s.turns,
    ...ordersFor("all").filter((order) => order.join() !== q.s.turns.join()),
  ];
  const tested = [];
  for (const turns of seq) {
    const v = shoulder({ ...q, s: { ...q.s, turns } }, budget, gap);
    tested.push({ turns, status: v.status, boxes: v.proof.boxes });
    if (v.p)
      return {
        original,
        p: v.p,
        kind: tested.length === 1 ? "same" : "changed",
        tested,
      } as const;
  }
  return {
    original,
    p: null,
    kind: tested.every((r) => r.status === "excluded")
      ? "excluded"
      : "unfinished",
    tested,
  } as const;
}
