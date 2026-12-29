import { it, expect } from "vitest";
import { labPair } from "../src/reach/lab-pair";
import { retarget } from "../src/reach/retarget";
import { minimumMiss } from "../src/reach/minimum-miss";
import d from "../examples/lab-pair.json";
import { replay } from "./reach/reference";
const q = d.commands[0],
  s = labPair(JSON.stringify(d.start), q, 1).accepted;
it.each([45, 22.5] as const)(
  "bounds independent stock and turn samples at %s",
  (angle) => {
    const pose = { ...s.pose, angle };
    const target = replay({ ...pose, turn: 55 });
    const xyz = target.slice(0, 3).map((x, i) => x + 5.01 * target[i + 3]);
    const job = { ...s, pose, outlet: [...xyz, ...target.slice(3)] };
    for (const delta of [
      [0, 0, 0],
      [0.25, 0, 0],
      [5, 0, 0],
      [-0.35, 0.12, -0.1],
    ]) {
      const result = retarget(job, q, delta);
      const { best, kept } = result.minimum;
      const { point, axis } = result.goal;
      const errors = (l: number, t: number) => {
        const ds = [];
        for (const dt of [-0.25, 0.25]) {
          for (const dc of [-0.01, 0.01]) {
            const p = replay({ ...pose, turn: t + dt, gap: pose.gap + dc });
            if (
              p.slice(3).reduce((a, x, j) => a + x * axis[j], 0) <
              Math.cos(Math.PI / 180) - 1e-10
            )
              return [Infinity];
            for (const dl of [-0.01, 0.01])
              ds.push(
                Math.hypot(
                  ...p
                    .slice(0, 3)
                    .map((x, j) => x + (l + dl - 0.75) * p[j + 3] - point[j]),
                ),
              );
          }
        }
        return ds;
      };
      for (const v of [kept!, best!]) {
        const sides = errors(v.cut, v.turn);
        expect(Math.max(...sides)).toBeCloseTo(v.radius, 9);
        if (delta[0] === 0)
          expect(
            sides.filter((x) => x >= v.radius - 1e-8).length,
          ).toBeGreaterThan(1);
      }
      expect(best!.radius).toBeLessThanOrEqual(kept!.radius);
      if (delta[0] === 5) expect(best!.cut).toBeCloseTo(8.74, 10);
      const ceiling = best!.radius + 1e-6;
      expect(
        retarget(job, { ...q, tolerance: ceiling }, delta).plan,
      ).toBeTruthy();
      expect(
        retarget(job, { ...q, tolerance: best!.radius - 1e-6 }, delta).plan,
      ).toBeNull();
      let rival = Infinity;
      for (let i = 0; i <= 40; i++)
        for (let j = 0; j <= 64; j++) {
          const l = 0.8225 + ((8.74 - 0.8225) * j) / 64;
          rival = Math.min(rival, Math.max(...errors(l, 52 + i * 0.15)));
        }
      expect(rival).toBeGreaterThanOrEqual(best!.radius - 1e-10);
    }
  },
);
it("keeps diagnostics separate from permission to move", () => {
  const trial = retarget(s, q, [0.25, 0, 0]);
  expect(trial.plan).toBeNull();
  expect(trial.minimum.best?.radius).toBeCloseTo(0.044806784671, 10);
  expect(trial.minimum.best?.shortfall).toBeCloseTo(0.010306784671, 10);
  expect(trial.minimum.best).not.toHaveProperty("replay");
  expect(
    retarget(s, { ...q, maxConnector: 4.563 }, [0, 0, 0]).minimum.reason,
  ).toContain("stock");
  expect(
    retarget(s, { ...q, minimumFall: 10 }, [0, 0, 0]).minimum.reason,
  ).toContain("fall");
  expect(
    minimumMiss(s, trial.goal.point, { ...q, axis: [0, 0, 1] }, q.errors)
      .reason,
  ).toContain("direction");
});
