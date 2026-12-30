import { bound, unit, sub, real, type I } from "../bay/bounds";
import { reverse, checkReverse, type Reverse, type WallEntry } from "./reverse";
import { armBounds, marginKeys, margins, type Reason } from "./roll-screen";

type Box = { u: I; span: I };
export type Block = Box & { reason: Reason };
const half = (x: I) => (x.lo + x.hi) / 2n;
const width = (x: I) => x.hi - x.lo;
const num = (n: bigint) => Number(n) / Number(unit);
const angle = (n: bigint) => (180 * Math.atan(num(n))) / Math.PI;
export const fullBridge = {
  u: bound(-unit, unit),
  span: bound(8n * unit, 10n * unit),
};
export type BridgeSearch = ReturnType<typeof searchBridge>;

// The search can stop on the first witness. A negative needs a covering
// partition, with one failing required check over every closed box.
export function searchBridge(
  h: Reverse,
  entry: WallEntry,
  behind: number,
  reserve: number,
  budget = 2048,
) {
  if (!(
    reserve >= 0 &&
    reserve <= 1 &&
    Number.isInteger(budget) &&
    budget >= 0 &&
    budget <= 32768
  ))
    throw Error("Check reserve and search budget");
  const threshold = real(reserve);
  const blocked: Block[] = [];
  const pending: Box[] = [fullBridge];
  const memo = new Map<string, ReturnType<typeof armBounds>>();
  let visits = 0,
    trials = 0,
    open = 0;
  let hit: ReturnType<typeof checkReverse> | null = null;
  function tryAt(span: number, roll: number) {
    trials++;
    const t = checkReverse(
      reverse(h.r, h.settings, h.low, { span, roll, tail: h.choice.tail }),
      entry,
      behind,
    );
    return !t.fails.length && margins(t).min >= reserve ? t : null;
  }
  for (; visits < budget && visits < pending.length && !hit; visits++) {
    const cell = pending[visits];
    const { u, span } = cell;
    const id = span.lo + "/" + span.hi;
    if (!memo.has(id)) memo.set(id, armBounds(h, entry, span));
    const gap = memo.get(id)!(u);
    for (const k of marginKeys) gap[k] = sub(gap[k], threshold);
    const reason = (Object.keys(gap) as Reason[]).find((k) => gap[k].hi < 0n);
    if (reason) {
      blocked.push({ ...cell, reason });
      continue;
    }
    const clear = Object.values(gap).every((g) => g.lo >= 0n);
    // Test shop marks when available, then the exact box center. These
    // samples can only supply a witness. They never prune the search.
    const middle = num(half(span)),
      roll = angle(half(u));
    const mark = Math.round(middle * 16) / 16;
    if (mark >= num(span.lo) && mark <= num(span.hi)) {
      const tick = Math.round(roll * 8) / 8;
      if (tick >= angle(u.lo) && tick <= angle(u.hi)) hit = tryAt(mark, tick);
    }
    hit ??= tryAt(middle, roll);
    if (hit) break;
    if (
      clear ||
      (width(u) <= unit / 1048576n && width(span) <= unit / 32768n)
    ) {
      open++;
      continue;
    }
    // Roll usually moves the vent through the studs faster than a cut.
    // If the inlet lip limits the cut, split that dimension earlier.
    const k =
      width(u) * (gap.lip.lo < 0n ? 8n : 64n) > width(span) ? "u" : "span";
    const z = cell[k],
      mid = half(z);
    pending.push(
      { ...cell, [k]: bound(z.lo, mid) },
      { ...cell, [k]: bound(mid, z.hi) },
    );
  }
  const visited = visits + (hit ? 1 : 0);
  const left = pending.length - visited;
  const status = hit
    ? "found"
    : left
      ? "budget"
      : open
        ? "unresolved"
        : "excluded";
  return { hit, status, visits: visited, blocked, left, open, trials };
}
