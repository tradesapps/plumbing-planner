import { apply, fresh, remember } from "./session";
import { targetAt } from "./solve";

// Same steps as examples/center-window.json. The accepted parts start
// elsewhere. Only six outlet coordinates survive from the plant.
export function recoverDemo() {
  const target = apply(fresh(), {
    type: "place",
    change: { trap: 65, lead: 1, roll: 23.456, turn: -115.5 },
  });
  const saved = remember(target, targetAt(target.pose));
  return apply(saved, { type: "place", change: { roll: 10.15, turn: 0 } });
}
