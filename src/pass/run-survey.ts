import { locked, type Setup } from "./locked";
import { postRange } from "./post-range";
import { ventSite } from "./vent-choice";

export const holeError = 1 / 64,
  wallError = 1 / 32;
export function surveyRun(input: Setup, gain: number, limit = 2048, shift = 0) {
  if (
    ![0, 1 / 32, 1 / 16].includes(gain) ||
    !input.locks.vent ||
    !input.locks.drop ||
    (input.pitch ?? 0.25) !== 0.25 ||
    input.depth < 1.56 ||
    input.depth > 1.6
  )
    throw Error("Expected an original pinned wall");
  if (!Number.isInteger(shift * 64) || Math.abs(shift) > 1 / 16)
    throw Error("Check stack mark");
  const initial = locked(input);
  const first = initial.pick.q.row.fixed.fitting!;
  const depth = input.depth + gain - wallError;
  const wall = ventSite(depth);
  function assess(full: boolean) {
    return postRange(0, 0, full, limit, holeError, false, {
      height: first.join.y + shift,
      depth,
      accept(cut, pitch) {
        const t = wall.trial(cut, 0, pitch);
        return (
          (t.status === "conditional" || (!full && t.status === "allowance")) &&
          t.floor < depth - 1e-10
        );
      },
    });
  }
  const full = assess(true);
  const physical = full.witness ? undefined : assess(false);
  const status = full.witness
    ? "pass"
    : full.status !== "excluded"
      ? "unfinished"
      : physical?.witness
        ? "allowance"
        : physical?.status === "excluded"
          ? "excluded"
          : "unfinished";
  const candidate = full.witness ?? physical?.witness;
  const shapeOnly = full.status === "excluded" && full.blockedByVent === 0;
  const details = { status, shapeOnly, depth, gain, full, physical, first };
  if (!candidate) return { ...details, proof: null };
  const { fixed, cut } = candidate;
  const pitch = fixed.pitch;
  const result = locked({
    depth,
    between: false,
    pitch,
    locks: {
      drop: input.locks.drop,
      vent: { cut, ends: [fixed.seat.toArray(), fixed.end.toArray()] },
    },
  });
  const row = result.pick;
  const next = row.q.row.fixed.fitting!;
  const moved = (stop: typeof first.above) => stop.clone().setY(stop.y + shift);
  const drift = Math.max(
    next.below.distanceTo(moved(first.below)),
    next.above.distanceTo(moved(first.above)),
  );
  const gap = row.q.row.physical.gap - holeError,
    reserve = row.reserve - holeError;
  if (
    drift > 1e-10 ||
    row.index !== initial.pick.index ||
    !row.seat?.pass ||
    gap <= 0 ||
    row.q.row.posts.some((h) => h.wood <= holeError) ||
    (full.witness && reserve <= 0)
  )
    throw Error("Survey witness failed to replay");
  return {
    ...details,
    proof: { drift, cut, pitch, gap, reserve, row, result },
  };
}

// A wye may be shifted only in this separate loose-stack comparison.
// Search both signs at each distance before selecting a winner.
export function heightMarks(input: Setup, limit = 2048) {
  const tried = [];
  let open = false;
  for (let tick = 0; tick <= 4; tick++) {
    const batch = (tick ? [tick, -tick] : [0]).map((n) => ({
      shift: n / 64,
      study: surveyRun(input, 1 / 16, limit, n / 64),
    }));
    tried.push(...batch);
    const found = batch.filter((v) => v.study.status === "pass");
    if (found.length)
      return { tried, found, status: open ? "closer-unknown" : "nearest" };
    open ||= batch.some((v) => v.study.status === "unfinished");
  }
  return { tried, found: [], status: open ? "unfinished" : "excluded" };
}
