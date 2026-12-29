import { it, expect } from "vitest";
import { fresh, apply, recall } from "../src/reach/session";
import { marksDemo } from "../src/reach/marks-demo";
import { markedCuts } from "../src/reach/marked-cuts";
import { sawRange } from "../src/reach/saw-range";
import { saw } from "../src/reach/saw";
import { targetAt } from "../src/reach/solve";

it("brackets pure translation even when the midpoint is a numerical tie", () => {
  const s = fresh(),
    t = targetAt(s.pose);
  const r = sawRange(s, t, false, 1 / 16, 1, 0, 0);
  expect(r.status).toBe("bounded");
  expect(r.lower!.error).toBeLessThan(1 / 16);
  expect(r.upper!.error).toBeGreaterThan(1 / 16);
  expect(r.upper!.error - r.lower!.error).toBeLessThanOrEqual(0.0001);
  expect(sawRange(s, t, true).status).toBe("no free cuts");
  s.locks.pipe = "installed";
  expect(sawRange(s, t).status).toBe("no free cuts");
});
it("preserves physical bounds and a verified lower endpoint through budget stops", () => {
  const s = fresh();
  s.pose.gap = 0.015;
  const t = targetAt(s.pose);
  const r = sawRange(s, t, false, 1, 1, 0, 0);
  expect(r.lower!.error).toBeLessThanOrEqual(0.015);
  expect(r.upper!.status).toBe("length");
  expect(sawRange(s, t, false, 1, 1, 0, 0, 0.01).status).toBe("through cap");
  const stop = sawRange(s, t, false, 1, 1, 0, 0, 0.25, 3);
  expect(stop.status).toBe("unresolved");
  expect(stop.tested).toBe(3);
  expect(stop.lower!.status).toBe("covered");
  expect(stop.upper!.status).toBe("length");
  s.pose.gap = 0;
  expect(sawRange(s, t, false, 1, 1, 0, 0).lower?.error).toBe(0);
  expect(sawRange(s, t, false, 1, 1, 0, 0, 0.25, 2, 0).lower).toBeUndefined();
});
it("retains both endpoints and a failing witness in the marked demo", () => {
  const s = marksDemo(),
    t = recall(s);
  const c = markedCuts(s, t).choices[0];
  const state = apply(s, { type: "place", change: c.pose });
  const r = sawRange(state, t);
  expect(r.status).toBe("bounded");
  expect(r.lower!.error).toBeGreaterThan(0.011);
  expect(r.upper!.error).toBeLessThan(0.012);
  expect(saw(state, t, r.lower!.error).status).toBe("covered");
  expect(saw(state, t, r.upper!.error).status).toBe("miss");
  expect(sawRange(state, t, false, 1 / 16, 1, 1, 1).status).toBe("zero fails");
  expect(sawRange(state, t, true).lower!.error).toBeGreaterThan(r.lower!.error);
  expect(() => sawRange(state, t, false, 1, 1, 0, 0, -1)).toThrow();
});
