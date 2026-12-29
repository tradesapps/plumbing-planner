import { it, expect } from "vitest";
import { marksDemo } from "../src/reach/marks-demo";
import { compareErrors } from "../src/reach/compare-errors";
import { targetAt } from "../src/reach/solve";
import { recall } from "../src/reach/session";
import { replay } from "./reach/reference";

it("includes the second angle pair on the same cut set", () => {
  const s = marksDemo(),
    r = compareErrors(s, recall(s), 1 / 16, 1, 1, 16, false, 0.012);
  expect(r.count).toBe(3);
  expect(r.failed).toBe(3);
  expect(r.choices[0].pose.tail).toBe(r.choices[1].pose.tail);
  expect(r.choices[0].pose.roll).not.toBe(r.choices[1].pose.roll);
  expect(s).toEqual(marksDemo());
});
it("keeps an alternative that tolerates the errors where the top nominal plan misses", () => {
  const s = marksDemo();
  s.pose.tail = 3.88;
  const t = targetAt({ ...s.pose, roll: -19.49, turn: 2.15 });
  const r = compareErrors(s, t, 1 / 16, 1, 1, 16, false, 0.01);
  expect(r.choices[0].status).toBe("miss");
  const c = r.choices.find((c) => c.status === "covered")!;
  expect(c.pose).toMatchObject({ roll: -20, turn: 3, tail: 3.875 });
  for (let i = 0; i < 32; i++) {
    const sign = (k: number) => (i & (1 << k) ? 1 : -1);
    const end = replay({
      ...c.pose,
      roll: c.pose.roll + sign(0) * 0.1,
      turn: c.pose.turn + sign(1) * 0.1,
      gap: c.pose.gap + sign(2) * 0.01,
    });
    const d = Math.hypot(
      ...[0, 1, 2].map(
        (j) =>
          end[j] +
          sign(3) *
            0.01 *
            [Math.cos((65 * Math.PI) / 180), Math.sin((65 * Math.PI) / 180), 0][
              j
            ] +
          (c.pose.tail! + sign(4) * 0.01) * end[j + 3] -
          t.point.getComponent(j),
      ),
    );
    expect(d).toBeLessThanOrEqual(c.upper!.distance);
  }
});
it("separates unseen and unresolved pairs and holds the installed prefix", () => {
  const s = marksDemo(),
    t = recall(s);
  const r = compareErrors(s, t, 100, 180, 15, 16, false, 0, 0, 0, 3, 0);
  expect(r.count).toBe(2 * 24 * 24);
  expect(r.untested).toBe(r.count - 3);
  expect(r.unresolved).toBe(3);
  s.locks.pipe = "installed";
  expect(
    compareErrors(s, t, 100, 180, 15).choices.every((c) => c.pose.roll === 0),
  ).toBe(true);
});
