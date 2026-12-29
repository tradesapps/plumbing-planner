import { apply, fresh } from "./session";

// Intentionally rising connector. Hold just the rigid trap so both dry
// elbows can move. The 4-inch exposed outlet makes their motion visible.
export function fallDemo() {
  const s = apply(fresh(), {
    type: "place",
    change: { trap: 0, lead: 1, roll: 135, turn: 0, gap: 3, tail: 4 },
  });
  return apply(s, { type: "lock", part: "trap", state: "pin" });
}
