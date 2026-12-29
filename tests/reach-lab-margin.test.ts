import { it, expect } from "vitest";
import demo from "../examples/lab-pair.json";
import { labPair } from "../src/reach/lab-pair";
import { replay } from "./reach/reference";
const raw = JSON.stringify(demo.start),
  q = demo.commands[0];
it.each([22.5, 45] as const)(
  "relates stock and extreme coordinates to the target for %s",
  (angle) => {
    const pose = { ...demo.start.pose, angle, turn: 75 };
    const beyond = replay({ ...pose, turn: 53 });
    const outlet = [
      ...beyond.slice(0, 3).map((v, i) => v + 6.25 * beyond[i + 3]),
      ...beyond.slice(3),
    ];
    const report = labPair(
      JSON.stringify({
        ...demo.start,
        pose,
        outlet,
        locks: { ...demo.start.locks, pipe: "installed" },
      }),
      { ...q, tolerance: 0.06 },
    );
    const plan = report.plan!;
    for (const [i, m] of plan.measurements.entries()) {
      const p = plan.states[i].pose;
      const { point, axis } = report.ends[i];
      const coords = (c: number, l: number, t: number) => {
        const v = replay({ ...p, turn: t, gap: c - 1.5 });
        return v.slice(0, 3).map((x, k) => x + (l - 0.75) * v[k + 3]);
      };
      const tip = coords(plan.connector, plan.outlets[i], p.turn);
      for (const [k, x] of tip.entries()) {
        expect(m.nominal.point[k]).toBeCloseTo(x, 11);
        expect(m.nominal.delta[k]).toBeCloseTo(x - point[k], 11);
      }
      const { position: pos, direction: d, fall } = m;
      const miss = (c: number, l: number, t: number) =>
        Math.hypot(...coords(c, l, t).map((x, j) => x - point[j]));
      expect(pos.miss).toBeCloseTo(
        miss(pos.connector, pos.outlet, pos.turn),
        11,
      );
      expect(pos.miss + m.margins[0].remaining).toBeCloseTo(0.06, 11);
      const dir = replay({ ...p, turn: d.turn }).slice(3);
      expect(d.degrees).toBeCloseTo(
        (Math.acos(axis.reduce((a, x, j) => a + x * dir[j], 0)) * 180) /
          Math.PI,
        7,
      );
      const v = replay({ ...p, turn: fall!.exit.turn }).slice(3);
      expect(fall!.exit.rate).toBeCloseTo(
        (-12 * v[2]) / Math.hypot(v[0], v[1]),
        10,
      );
      for (const a of [-0.01, 0.01])
        for (const b of [-0.01, 0.01])
          for (let j = -8; j <= 8; j++)
            expect(
              miss(plan.connector + a, plan.outlets[i] + b, p.turn + j / 32),
            ).toBeLessThanOrEqual(pos.miss + 1e-10);
    }
  },
);
it("keeps zero budgets and absent grade separate", () => {
  const report = labPair(raw, {
    ...q,
    errors: { turn: 0, outlet: 0, connector: 0 },
    minimumFall: undefined,
    degrees: 0,
  });
  for (const m of report.plan!.measurements) {
    expect(m.fall).toBeNull();
    expect(m.margins[1].fraction).toBeNull();
    expect(m.position.miss).toBeCloseTo(m.nominal.miss, 10);
  }
});
