import { v, sub } from "../geom";
import type { Site } from "./model";

// A synthetic collector. Directions on B–D are free. No trunk, join
// order, elbow, pipe length, size change station or tee is an input.
export function collector(): Site {
  const a = v(0, 2.5, 0),
    b = v(0, 0, 120),
    axis = sub(b, a);
  return {
    sources: [
      { id: "A", point: a, size: 3, axis, dfu: 32 },
      { id: "B", point: v(32, 4, 8), size: 2, dfu: 4 },
      { id: "C", point: v(50, 6, 25), size: 2, dfu: 1 },
      { id: "D", point: v(-20, 4, 80), size: 2, dfu: 2 },
    ],
    out: { id: "End", point: b, axis, size: 4 },
    wood: [],
  };
}
