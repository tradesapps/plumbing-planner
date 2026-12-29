import { it, expect } from "vitest";
import { apply, fresh, remember, recall, read } from "../src/reach/session";
import { markedCuts } from "../src/reach/marked-cuts";
import { targetAt } from "../src/reach/solve";
import { replay } from "./reach/reference";

function markJob() {
  const s = fresh();
  s.pose = {
    angle: 45,
    trap: 65,
    lead: 1,
    gap: 3.5,
    tail: 3.923924923367718,
    roll: 0,
    turn: 0,
  };
  s.locks.trap = "pin";
  return remember(s, targetAt({ ...s.pose, roll: -19.49, turn: 30.51 }));
}
it("matches an independent complete grid for both outlet cuts", () => {
  const s = markJob(),
    t = recall(s);
  const r = markedCuts(s, t);
  function works(roll: number, turn: number, tail: number) {
    const e = replay({ ...s.pose, roll, turn });
    const d = Math.hypot(
      ...[0, 1, 2].map((j) => e[j] + tail * e[j + 3] - t.point.getComponent(j)),
    );
    const a = Math.hypot(
      ...[0, 1, 2].map((j) => e[j + 3] - t.axis.getComponent(j)),
    );
    return d <= 1 / 16 && a <= 2 * Math.sin(Math.PI / 360);
  }
  expect(works(-19, 31, 3.9375)).toBe(false);
  expect(r.count).toBe(3);
  expect(r.choices).toHaveLength(2);
  expect(r.choices[0].pose).toMatchObject({
    roll: -20,
    turn: 31,
    tail: 3.9375,
  });
  for (const { pose, count } of r.choices) {
    let total = 0;
    for (let i = -180; i < 180; i++)
      for (let j = -180; j < 180; j++) if (works(i, j, pose.tail!)) total++;
    expect(count).toBe(total);
    expect(works(pose.roll, pose.turn, pose.tail!)).toBe(true);
    const n = apply(s, { type: "place", change: pose });
    expect(read(JSON.stringify(n))).toEqual(n);
    expect(n.outlet).toEqual(s.outlet);
  }
  expect(s).toEqual(markJob());
});
it("keeps fractional connector and held angle without freezing a free outlet", () => {
  const s = markJob();
  s.pose.roll = -19.49;
  s.pose.turn = 30.51;
  s.pose.gap = 3.501;
  const t = targetAt(s.pose);
  expect(
    markedCuts(s, t, 0.1, 1, 1, 16, true).choices.every(
      (c) => c.pose.gap === 3.501,
    ),
  ).toBe(true);
  s.locks.pipe = "installed";
  const r = markedCuts(s, t, 0.1, 1);
  expect(r.choices.length).toBeGreaterThan(0);
  expect(
    r.choices.every((c) => c.pose.gap === 3.501 && c.pose.roll === -19.49),
  ).toBe(true);
  s.locks.last = "pin";
  expect(markedCuts(s, t).choices[0].pose).toEqual({ ...s.pose, tail: 3.9375 });
  s.locks.tail = "installed";
  expect(markedCuts(s, t, 0, 0).choices[0].pose).toEqual(s.pose);
});
it("keeps absent parts absent, rejects disappearing lengths and counts all eight combinations", () => {
  const s = fresh();
  s.pose.gap = 0;
  const r = markedCuts(s, targetAt(s.pose), 1 / 16, 1, 15);
  expect(r.choices[0].cuts).toHaveLength(1);
  expect(r.choices[0].minimum).toBe(0);
  s.pose.tail = 0.01;
  s.pose.lead = 0.01;
  s.pose.gap = 11.999;
  const result = markedCuts(s, targetAt(s.pose), 1, 5, 15);
  expect(result.tested).toBe(8);
  expect(result.valid).toBe(2);
  expect(
    result.choices.every((c) => c.pose.tail! > 0 && c.pose.lead! > 0),
  ).toBe(true);
  expect(() => markedCuts(s, targetAt(s.pose), 1, 1, 123)).toThrow();
});
