import { it, expect } from "vitest";
import { fresh, adopt } from "../src/reach/session";
import { trapCut, atTrapCut, separation } from "../src/reach/trap-cut";
import { replay, witnesses } from "./reach/reference";
const point = [7, 18, -8];
it("finds two ways to use a loose cut and a single held trap heading", () => {
  const s = fresh();
  s.pose.trap = 0;
  s.pose.lead = 1;
  const r = trapCut(s, point, 5);
  expect(r.unresolved).toBe(false);
  expect(r.spans).toHaveLength(1);
  expect(atTrapCut(s, point, 5, 0)).toHaveLength(0);
  const choices = atTrapCut(s, point, 5, 65);
  expect(choices).toHaveLength(2);
  expect(choices[0].axis).not.toEqual(choices[1].axis);
  const next = adopt(s, choices[1].fit!.pose, "trap");
  expect(trapCut(next, point, 5).spans).toEqual([[65, 65]]);
  expect(() => atTrapCut(next, point, 5, 64)).toThrow();
  next.locks.first = "installed";
  expect(atTrapCut(next, point, 5, 65)).toHaveLength(1);
  expect(atTrapCut(next, point, 4, 65)).toHaveLength(0);
});
for (const [j, w] of witnesses.entries())
  it("recovers planted rigid trap cut " + j, () => {
    const trap = w.trap ?? -176 + j * 29;
    const leg = w.trap === null ? 2.5 : 1;
    const p = { ...w, trap },
      target = replay(p);
    const s = fresh();
    s.pose = { ...s.pose, trap: 0, lead: leg, angle: w.angle as 45 | 22.5 };
    const t = (trap * Math.PI) / 180;
    const delta = [Math.cos(t) * (leg - 1), Math.sin(t) * (leg - 1), 0];
    const xyz = target
      .slice(0, 3)
      .map((x, i) => x + target[i + 3] * 5 + delta[i]);
    const cut = w.gap + 1.5,
      r = trapCut(s, xyz, cut);
    expect(r.spans.some(([a, b]) => a <= trap + 1e-6 && b >= trap - 1e-6)).toBe(
      true,
    );
    for (const [a, b] of r.spans)
      for (const yaw of [a, b, (a + b) / 2]) {
        const choices = atTrapCut(s, xyz, cut, yaw);
        expect(choices.length).toBeGreaterThan(0);
        for (const choice of choices) {
          const pose = choice.fit!.pose,
            end = replay(pose);
          expect(pose.gap).toBe(w.gap);
          const y = (yaw * Math.PI) / 180,
            offset = [Math.cos(y) * (leg - 1), Math.sin(y) * (leg - 1), 0];
          for (let i = 0; i < 3; i++)
            expect(end[i] + offset[i] + pose.tail! * end[i + 3]).toBeCloseTo(
              xyz[i],
              6,
            );
        }
      }
    for (let yaw = -180; yaw <= 180; yaw += 2) {
      expect(
        r.spans.some(([a, b]) => a <= yaw + 1e-9 && b >= yaw - 1e-9),
        JSON.stringify([r, yaw]),
      ).toBe(!!atTrapCut(s, xyz, cut, yaw).length);
    }
  });

it("compares the two 65° placements by both independent chord lengths", () => {
  const s = fresh();
  s.pose.trap = 0;
  s.pose.lead = 1;
  const [a, b] = atTrapCut(s, point, 5, 65).map((r) => r.fit!);
  const sep = separation(a.pose, b.pose);
  const rad = Math.PI / 180;
  expect(sep.degrees).toBeCloseTo(48.00355966171586, 9);
  expect(sep.centers).toBeCloseTo(5.02267340433787, 9);
  expect(sep.centers).toBeCloseTo(
    2 *
      8 *
      Math.sin(45 * rad) *
      Math.sin(((b.pose.roll - a.pose.roll) * rad) / 2),
    9,
  );
  expect(sep.centers).toBeCloseTo(
    2 * (4.673924923367718 + 1.5) * Math.sin((sep.degrees * rad) / 2),
    9,
  );
  expect(a.tailCut).toBeCloseTo(b.tailCut, 9);
  expect(separation(b.pose, a.pose)).toEqual(sep);
  expect(separation(a.pose, a.pose)).toEqual({ centers: 0, degrees: 0 });
});
it("compares a 22.5° pair against a separate walk back from both end faces", () => {
  const w = witnesses[9],
    p = replay(w);
  const xyz = p.slice(0, 3).map((x, i) => x + 5 * p[i + 3]);
  const s = fresh();
  s.pose = { ...s.pose, trap: 0, lead: 1, angle: 22.5 };
  const [a, b] = atTrapCut(s, xyz, w.gap + 1.5, w.trap!).map(
    (r) => r.fit!.pose,
  );
  const pa = replay(a),
    pb = replay(b);
  const sep = separation(a, b);
  const dot = pa.slice(3).reduce((sum, x, i) => sum + x * pb[i + 3], 0);
  expect(sep.degrees).toBeCloseTo((Math.acos(dot) * 180) / Math.PI, 9);
  expect(sep.centers).toBeCloseTo(
    Math.hypot(
      ...xyz.map((_, i) => pa[i] - pb[i] - 1.25 * (pa[i + 3] - pb[i + 3])),
    ),
    9,
  );
});
