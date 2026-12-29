import { expect, it } from "vitest";
import { replay, witnesses } from "./reach/reference";
import { solve, targetFrom } from "../src/reach/solve";
import { fresh, apply, read } from "../src/reach/session";
import type { Session } from "../src/reach/session";

for (const [idx, w] of witnesses.entries()) {
  it("independent recovery " + (idx + 1), () => {
    const values = replay(w);
    const target = targetFrom(values);
    const s: Session = fresh();
    s.pose.angle = w.angle === 45 ? 45 : 22.5;
    s.pose.trap = w.trap === null ? null : 0;
    if (idx % 4 === 3) s.locks.first = "pin";
    const start = performance.now();
    const result = solve(s.pose, s.locks, target);
    const elapsed = performance.now() - start;
    if (result.status !== "fit") throw Error(result.reason);
    const out = replay(result.pose);
    const dist = Math.hypot(...out.slice(0, 3).map((n, j) => n - values[j]));
    const axisError =
      (2 *
        Math.asin(
          Math.hypot(...out.slice(3).map((n, j) => n - values[j + 3])) / 2,
        ) *
        180) /
      Math.PI;
    console.log(
      idx + 1,
      elapsed.toFixed(3) + "ms",
      dist.toExponential(2) + "in",
      axisError.toExponential(2) + "deg",
    );
    expect(dist).toBeLessThanOrEqual(0.01);
    expect(axisError).toBeLessThanOrEqual(0.1);
    expect(elapsed).toBeLessThan(2000);
    const roundtrip = read(JSON.stringify(apply(s, { type: "solve", target })));
    expect(roundtrip).toEqual({ ...s, pose: result.pose });
  });
}
