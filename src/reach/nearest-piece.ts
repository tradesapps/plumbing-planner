import { build, RAD } from "./model";
import { recall, type Session } from "./session";
import { pieceLimits, tryPiece } from "./place-piece";
import type { Straight } from "./pipe-datums";

// Varying one exposed length x translates the free end by (x-x0)u.
// The normal displacement is constant, so the only grid contenders
// bracket the clamped scalar projection onto that one pipe.
export function nearestPiece(s: Session, division = 16) {
  if (![16, 32, 64, 128].includes(division))
    throw Error("Use 16, 32, 64 or 128 divisions per inch.");
  const goal = recall(s),
    m = build(s.pose),
    delta = goal.point.clone().sub(m.point);
  const keep = {
    point: m.point.toArray(),
    axis: m.axis.toArray(),
    miss: delta.length(),
    degrees:
      Math.atan2(
        goal.axis.clone().cross(m.axis).length(),
        goal.axis.dot(m.axis),
      ) / RAD,
  };
  if (!Number.isFinite(keep.miss)) throw Error("Check target coordinates.");
  const compare = (part: Straight) => {
    const limits = pieceLimits(s, part);
    const lowerOpen = part !== "pipe";
    const bounds = { ...limits, lowerOpen };
    if (limits.heldBy)
      return { ...bounds, continuous: null, marks: [], limit: null };
    const direction = part === "lead" ? m.i : part === "pipe" ? m.v : m.axis;
    const base = limits.current ?? limits.buried;
    const raw = base + direction.dot(delta) / direction.lengthSq();
    const cut = Math.min(limits.max, Math.max(limits.buried, raw));
    function evaluate(value: number) {
      const r = tryPiece(s, part, value);
      if (!r.plan) throw Error(r.reason);
      return {
        part,
        cut: value,
        change: limits.current === null ? null : value - limits.current,
        miss: r.plan.miss!,
        point: r.plan.point,
        replay: r.plan.replay,
      };
    }
    const open = lowerOpen && cut === limits.buried;
    const limit = open
      ? {
          cut,
          miss: delta
            .clone()
            .addScaledVector(direction, base - cut)
            .length(),
        }
      : null;
    const minTick = limits.buried * division + (lowerOpen ? 1 : 0);
    const lo = Math.max(minTick, Math.floor(cut * division));
    const hi = Math.max(minTick, Math.ceil(cut * division));
    const marks = [...new Set([lo, hi])]
      .filter(
        (k) =>
          Math.abs(k / division - cut) <= 0.5 / division + 1e-12 || lo === hi,
      )
      .map((k) => evaluate(k / division));
    return { ...bounds, continuous: open ? null : evaluate(cut), limit, marks };
  };
  const rows = (["lead", "pipe", "tail"] as const).map(compare);
  function best(grid: boolean) {
    const choices = rows.flatMap((row) =>
      grid ? row.marks : row.continuous ? [row.continuous] : [],
    );
    const miss = Math.min(
      keep.miss,
      ...choices.map((c) => c.miss),
      ...rows.flatMap((r) => (!grid && r.limit ? [r.limit.miss] : [])),
    );
    const matched = choices.filter((c) => c.miss <= miss + 1e-10);
    const unchanged = keep.miss <= miss + 1e-10;
    return {
      miss,
      unchanged,
      attained: unchanged || matched.length > 0,
      parts: [...new Set(matched.map((c) => c.part))],
    };
  }
  return { keep, division, rows, continuous: best(false), tape: best(true) };
}
