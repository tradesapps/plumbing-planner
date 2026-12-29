import { apply, fresh, remember } from "./session";
import { targetAt } from "./solve";

// Same geometry as examples/saw.json, just before the proposed cut set.
// Keep the exact destination but leave both elbows dry at zero.
export function marksDemo() {
  const p = apply(fresh(), {
    type: "place",
    change: {
      angle: 45,
      trap: 65,
      lead: 1,
      gap: 3.5,
      tail: 3.923924923367718,
      roll: -19.49,
      turn: 30.51,
    },
  });
  const pinned = apply(remember(p, targetAt(p.pose)), {
    type: "lock",
    part: "trap",
    state: "pin",
  });
  return apply(pinned, { type: "place", change: { roll: 0, turn: 0 } });
}
