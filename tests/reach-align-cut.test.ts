import { expect, it } from "vitest";
import { alignCut } from "../src/reach/align-cut";
import { targetFrom } from "../src/reach/solve";
import { adopt, fresh } from "../src/reach/session";
import { replay, witnesses } from "./reach/reference";
const job = () => {
  const s = fresh();
  s.pose = { ...s.pose, trap: -78, lead: 1 };
  return s;
};
const twin = targetFrom([
  18.03634348765545, 0, -9.583709716977893, 0.20324158175903426, 0,
  -0.9791286225231524,
]);
it("replays both sides of a symmetric fixed pipe end and respects the held prefix", () => {
  const s = job();
  const { choices } = alignCut(s, twin, 5);
  expect(choices).toHaveLength(2);
  for (const [i, fit] of choices.entries()) {
    expect(fit.pose.trap).toBeCloseTo(i ? 12 : -12, 8);
    expect(fit.pose.tail).toBeCloseTo(4.75, 9);
    expect(fit.connectorCut).toBe(5);
    const end = replay(fit.pose);
    for (let j = 0; j < 3; j++) {
      expect(end[j + 3]).toBeCloseTo(twin.axis.getComponent(j), 9);
      expect(end[j] + 4.75 * end[j + 3]).toBeCloseTo(
        twin.point.getComponent(j),
        9,
      );
    }
    const pinned = adopt(s, fit.pose, "trap");
    expect(alignCut(pinned, twin, 5).choices.map((c) => c.pose.trap)).toEqual([
      fit.pose.trap,
    ]);
    pinned.locks.pipe = "installed";
    expect(alignCut(pinned, twin, 5).choices[0].pose.roll).toBe(fit.pose.roll);
    expect(alignCut(pinned, twin, 5.001).choices).toHaveLength(0);
  }
  expect(s).toEqual(job());
});
it.each([
  [-0.24860025897202082, 0.6558717662627125, -0.7127623288716051, -18.97515448],
  [0.4825992822031437, 0.31490782057331257, -0.8172704554544823, 33.73666802],
])(
  "distinguishes both observed directions at the same point %f",
  (x, y, z, roll) => {
    const target = targetFrom([7, 18, -8, 2 * x, 2 * y, 2 * z]);
    const s = job(),
      { choices } = alignCut(s, target, 5);
    expect(choices).toHaveLength(1);
    expect(choices[0].pose.trap).toBeCloseTo(65, 9);
    expect(choices[0].pose.roll).toBeCloseTo(roll, 7);
    expect(alignCut(s, target, 5.01).choices).toHaveLength(0);
    s.locks.trap = "installed";
    expect(alignCut(s, target, 5).choices).toHaveLength(0);
  },
);
it("keeps the job on misses and rejects missing measurements", () => {
  const s = job();
  expect(alignCut(s, targetFrom([7, 18, -8, 0, 0, 1]), 5).choices).toHaveLength(
    0,
  );
  expect(() => alignCut(s, targetFrom([7, 18, -8, 0, 0, 0]), 5)).toThrow();
  expect(() => alignCut(s, twin, 1.499)).toThrow();
  expect(s).toEqual(job());
});
for (const [j, w] of witnesses.entries())
  it("finds a planted outlet without a heading grid " + j, () => {
    const pose = {
      ...w,
      trap: -176.137 + j * 30.326,
      gap: j === 2 ? 0 : j === 4 ? 12 : w.gap,
    };
    const end = replay(pose),
      tail = j === 4 ? 0.25 : j === 2 ? 36 : 6.125;
    const target = targetFrom(
      end.map((v, i) => (i < 3 ? v + tail * end[i + 3] : v)),
    );
    const s = job();
    s.pose.angle = w.angle as 45 | 22.5;
    const { choices } = alignCut(s, target, pose.gap + 1.5);
    const fit = choices.find((c) => Math.abs(c.pose.trap! - pose.trap) < 1e-6);
    expect(fit).toBeDefined();
    expect(fit!.pose.gap).toBe(pose.gap);
    expect(fit!.pose.tail).toBeCloseTo(tail, 8);
    expect(fit!.error).toBeLessThan(1e-8);
    expect(fit!.degrees).toBeLessThan(1e-7);
  });
