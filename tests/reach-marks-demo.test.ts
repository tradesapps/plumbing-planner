import { expect, it } from "vitest";
import { marksDemo } from "../src/reach/marks-demo";
import { markedCuts } from "../src/reach/marked-cuts";
import { saw } from "../src/reach/saw";
import { recall, apply } from "../src/reach/session";
it("opens an unaccepted trial that reproduces both independent passes and the shared miss", () => {
  const s = marksDemo(),
    t = recall(s);
  const r = markedCuts(s, t);
  expect(s.pose.roll).toBe(0);
  expect(s.pose.turn).toBe(0);
  expect(s.locks.trap).toBe("pin");
  expect(r.count).toBe(3);
  const trial = apply(s, { type: "place", change: r.choices[0].pose });
  expect(saw(trial, t, 0.012, false, 1 / 16, 1, 0, 0).status).toBe("covered");
  expect(saw(trial, t, 0).status).toBe("covered");
  const both = saw(trial, t, 0.012);
  expect(both.status).toBe("miss");
  if (both.status === "miss")
    expect(both.failure.distance).toBeCloseTo(0.063517473, 8);
  expect(s).toEqual(marksDemo());
});
