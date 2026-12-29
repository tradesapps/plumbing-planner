import { expect, it } from "vitest";
import { exitFamilies, useExitFamily } from "../src/reach/exit-families";
import { targetFrom } from "../src/reach/solve";
import { apply, fresh } from "../src/reach/session";
import example from "../examples/exit-families.json";
import single from "../examples/fixed-exit.json";
import { replay } from "./reach/reference";

const job = () =>
  apply(fresh(), {
    type: "place",
    change: { trap: 23, angle: 22.5, lead: 6.5, gap: 8 },
  });
const t = targetFrom(example.commands[1].target!);
it("replays one 22.5 and two 45 paths with signed stock differences and grade", () => {
  const s = job();
  const r = exitFamilies(s, t);
  expect(r.summary.map((x) => x.paths)).toEqual([1, 2]);
  const [a, b, c] = r.choices;
  expect(a.inletSpare).toBe(0);
  expect(a.connectorSpare).toBe(0);
  expect(b.inletSpare).toBeCloseTo(1.7457987253, 8);
  expect(b.connectorSpare).toBeCloseTo(0.6476963164, 8);
  expect(c.inletSpare).toBeLessThan(-2.8);
  for (const [i, row] of r.choices.entries()) {
    const installed = useExitFamily(s, t, i + 1, "first");
    const p = installed.pose;
    expect(p.tail).toBeNull();
    const xyz = replay(p);
    const h = (p.trap! * Math.PI) / 180;
    xyz[0] += (p.lead! - 1) * Math.cos(h);
    xyz[1] += (p.lead! - 1) * Math.sin(h);
    xyz.forEach((v, j) =>
      expect(v).toBeCloseTo(example.commands[1].target![j], 8),
    );
    const drop =
      Math.cos((p.roll * Math.PI) / 180) * Math.sin((p.angle * Math.PI) / 180);
    expect(row.connectorGrade).toBeCloseTo(
      (12 * drop) / Math.sqrt(1 - drop ** 2),
      8,
    );
    expect(row.exitGrade).toBeCloseTo(5.04809775695, 8);
    installed.locks.first = "installed";
    const q = exitFamilies(installed, t);
    expect(q.summary.find((v) => v.angle !== p.angle)?.blockedBy).toBe("first");
    expect(q.choices).toHaveLength(1);
    expect(q.choices[0].pose.roll).toBe(p.roll);
    expect(q.choices[0].pose.angle).toBe(p.angle);
    expect(() => useExitFamily(installed, t, 2)).toThrow();
  }
  expect(job()).toEqual(s);
});
it("retains a supplied outlet pipe, includes no verified fit and no hidden replacement", () => {
  const s = job();
  const t2 = targetFrom(single.commands[1].target!);
  expect(exitFamilies(s, t2).summary.map((x) => x.paths)).toEqual([2, 0]);
  expect(
    exitFamilies(s, targetFrom([0.1, 0, 0, 1, 0, 0])).choices,
  ).toHaveLength(0);
  s.pose.tail = 4;
  const end = {
    axis: t.axis.clone(),
    point: t.point.clone().addScaledVector(t.axis, 4),
  };
  const r = exitFamilies(s, end);
  expect(r.choices).toHaveLength(3);
  for (const row of r.choices) expect(row.tailCut).toBe(4.75);
});
