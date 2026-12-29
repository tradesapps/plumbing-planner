import { residual } from "./aim";
import { fixedBy, type Target } from "./model";
import { markedPairs } from "./marks";
import { apply, type Session } from "./session";
import { tape } from "./tape";

// Tape marks are at the pipe ends. Convert back to exposed lengths before
// searching the two rolls. Do not even re-round-trip a held length.
export function markedCuts(
  s: Session,
  t: Target,
  position = 1 / 16,
  direction = 1,
  step = 1,
  division = 16,
  holdConnector = false,
  alternatives = false,
) {
  const plan = tape(s, division, holdConnector);
  if (
    ![1, 5, 15].includes(step) ||
    !Number.isFinite(position) ||
    position < 0 ||
    !Number.isFinite(direction) ||
    direction < 0 ||
    direction > 180
  )
    throw Error("Use 1°, 5° or 15° marks and valid outlet limits.");
  const groups = plan.sets.map(({ changes, minimum }) => {
    const pose = { ...s.pose };
    for (const c of changes)
      if (!c.held) {
        if (c.part === "lead") pose.lead = c.exposed;
        if (c.part === "pipe") pose.gap = c.exposed;
        if (c.part === "tail") pose.tail = c.exposed;
      }
    const state = apply(s, { type: "place", change: pose });
    const cuts = changes.map(({ part, label, nominal, cut, held }) => ({
      part,
      label,
      nominal,
      cut,
      held,
    }));
    const result = { cuts, minimum };
    // A held last bend permits only the free downstream cut to change.
    if (fixedBy(state.locks, "last")) {
      const { distance, degrees } = residual(state.pose, t);
      const fits = distance <= position + 1e-9 && degrees <= direction + 1e-8;
      const fraction = Math.max(
        position ? distance / position : 0,
        direction ? degrees / direction : 0,
      );
      return {
        ...result,
        count: fits ? 1 : 0,
        pairs: fits ? [{ pose: state.pose, distance, degrees, fraction }] : [],
      };
    }
    const r = markedPairs(state, t, position, direction, step);
    const pairs = r.choices.slice(0, alternatives ? 6 : 1).map((c) => {
      const fit = apply(state, {
        type: "place",
        change: { roll: c.roll, turn: c.turn },
      });
      return { ...residual(fit.pose, t), fraction: c.fraction };
    });
    return { ...result, count: r.count, pairs };
  });
  const choices = groups
    .flatMap((g) =>
      g.pairs.map((c) => ({
        ...c,
        cuts: g.cuts,
        minimum: g.minimum,
        count: g.count,
      })),
    )
    .sort(
      (a, b) =>
        a.fraction - b.fraction ||
        a.distance - b.distance ||
        b.minimum - a.minimum,
    );
  return {
    position,
    direction,
    step,
    division,
    holdConnector,
    coverage: "adjacent cuts and marked angles only",
    tested: plan.tested,
    valid: plan.valid,
    count: groups.reduce((n, g) => n + g.count, 0),
    choices,
  };
}
