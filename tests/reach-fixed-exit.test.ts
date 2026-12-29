import { expect, it } from "vitest";
import { fixedExit, useFixedExit } from "../src/reach/fixed-exit";
import { fresh, read } from "../src/reach/session";
import { targetFrom } from "../src/reach/solve";
import { wrap, type Pose } from "../src/reach/model";
import { replay } from "./reach/reference";
import example from "../examples/fixed-exit.json";
function target(p: Pose) {
  const t = replay(p),
    a = (p.trap! * Math.PI) / 180;
  t[0] += (p.lead! - 1) * Math.cos(a);
  t[1] += (p.lead! - 1) * Math.sin(a);
  for (let j = 0; j < 3; j++) t[j] += (p.tail ?? 0) * t[j + 3];
  return targetFrom(t);
}
function job(angle: 22.5 | 45) {
  const s = fresh();
  s.pose = { ...s.pose, angle, trap: 0, lead: 1, gap: 2.75 };
  return s;
}
for (const angle of [45, 22.5] as const) {
  it(
    "recovers two unknown cuts from independent XYZ and axis at " + angle,
    () => {
      let max = 0,
        checks = 0;
      for (let i = 0; i < 1500; i++) {
        const s = job(angle);
        s.pose.tail = i % 3 === 0 ? null : 0.317 + (i % 29);
        const p = {
          ...s.pose,
          trap: ((i * 27.36) % 360) - 180,
          lead: 0.223 + ((i * 1.23) % 24),
          gap: (i * 0.736) % 12,
          roll: ((i * 73.68) % 360) - 180,
          turn: i % 8 === 0 ? 0 : ((i * 27.4) % 360) - 180,
        };
        const t = target(p);
        const r = fixedExit(s, t);
        if (
          !r.choices.some(
            (q) =>
              Math.abs(q.pose.gap - p.gap) < 1e-6 &&
              Math.abs(q.pose.lead! - p.lead) < 1e-6,
          )
        )
          throw Error("lost witness " + i);
        for (const { pose } of r.choices) {
          if (pose.tail !== s.pose.tail) throw Error("exit length changed");
          const q = target(pose);
          const position = q.point.distanceTo(t.point),
            direction = q.axis.distanceTo(t.axis);
          if (direction > 2e-8 || position > 1e-7)
            throw Error("failed replay " + i);
          max = Math.max(max, position);
          checks++;
        }
      }
      console.log({ angle, max, checks });
    },
  );
  it(
    "keeps distinct choices at horizontal, parallel and vertical limits at " +
      angle,
    () => {
      const s = job(angle);
      for (const trap of [0, 13.142, 90, 179.999, 180])
        for (const turn of [-180, -90, 0, 43.572, 90, 180])
          for (const roll of [0, 90, -90, -180, 23.48, -144.32]) {
            const p = { ...s.pose, trap, turn, roll, gap: 4.5 };
            const r = fixedExit(s, target(p));
            expect(
              r.choices.some((q) => Math.abs(q.pose.gap - p.gap) < 1e-5),
            ).toBe(true);
            for (const [i, q] of r.choices.entries())
              for (const other of r.choices.slice(i + 1))
                expect(
                  Math.abs(wrap(other.pose.trap! - q.pose.trap!)),
                ).toBeGreaterThan(5e-6);
          }
    },
  );
}
it("adopts either path without adding a tail, and respects the complete installed chain", () => {
  const s = job(22.5),
    t = targetFrom(example.commands[1].target!);
  expect(fixedExit(s, t).choices).toHaveLength(2);
  const a = useFixedExit(s, t, 1, "pipe");
  expect(a.pose.lead!).toBeCloseTo(3.913, 9);
  expect(a.pose.gap).toBeCloseTo(2.208, 9);
  expect(a.pose.tail).toBeNull();
  expect(fixedExit(a, t).choices).toHaveLength(1);
  const b = useFixedExit(s, t, 2, "lead");
  expect(read(JSON.stringify(b))).toEqual(b);
  expect(b.pose.trap).toBeCloseTo(-86.57429392867, 8);
  a.locks.last = "installed";
  expect(useFixedExit(a, t, 1)).toEqual(a);
  const bad = targetFrom([0, 0, 0, 0, 0, 1]);
  expect(fixedExit(a, bad).choices).toHaveLength(0);
  expect(() => useFixedExit(s, bad, 1)).toThrow();
  expect(() => fixedExit(s, targetFrom([0, 0, 1, 0, 0, 0]))).toThrow();
});
