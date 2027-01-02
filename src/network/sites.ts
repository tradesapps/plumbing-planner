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

export function offset(shift = 0.25): Site {
  const axis = v(0, -1, 0);
  return {
    sources: [{ point: v(0, 12, 0), size: 1.5, id: "In", axis, dfu: 1 }],
    out: { point: v(shift, 0, 0), id: "Exit", axis, size: 1.5 },
    extraGap: 0.25,
    wood: [],
  };
}
export function obstruction(): Site {
  const s = collector();
  s.wood.push({
    kind: "blocking",
    id: "Pad",
    min: v(30, 0, 23),
    max: v(34, 9, 27),
  });
  return s;
}

export function crossing(size: 1.5 | 2 | 3 = 2): Site {
  const a = v(6, -4.5, 24),
    b = v(50, -4.5 - 44 / 48, 24),
    axis = sub(b, a);
  return {
    sources: [{ point: a, axis, id: "Up", size, dfu: 1 }],
    out: { point: b, id: "Down", axis, size },
    floor: {
      top: -0.75,
      bottom: -10,
      width: 64,
      depth: 48,
      wall: 3.5,
      allowBores: true,
    },
    wood: [16, 32, 48].map((x) => ({
      kind: "joist",
      id: "J" + x,
      min: v(x - 0.75, -10, 0),
      max: v(x + 0.75, -0.75, 48),
    })),
  };
}
