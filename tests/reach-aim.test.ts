import { it, expect } from "vitest";
import { aim, chooseAim, wholeMark } from "../src/reach/aim";
import { fresh, apply } from "../src/reach/session";
import { replay, witnesses } from "./reach/reference";
import { targetFrom } from "../src/reach/solve";

for (const [i, w] of witnesses.entries())
  it("recovers unobserved rotations with absolute circle windows " + i, () => {
    const s = fresh();
    const r = replay(w);
    const t = targetFrom(r.map((x, j) => (j < 3 ? x + 3 * r[j + 3] : x)));
    for (const joint of ["trap", "roll", "turn"] as const) {
      if (w[joint] === null) continue;
      s.pose = {
        ...w,
        angle: w.angle as 45 | 22.5,
        lead: w.trap === null ? null : 1,
        tail: 3,
        [joint]: 52,
      };
      const exact = aim(s, t, 0, 0);
      const c = exact.choices.find((c) => c.joint === joint);
      expect(c!.pose[joint]).toBeCloseTo(w[joint]!, 7);
      const report = aim(s, t, 0.1, 1);
      for (const f of report.choices.filter((f) => f.joint === joint)) {
        for (const angle of f.span) {
          const end = replay({ ...w, [joint]: angle });
          const distance = Math.hypot(
            ...[0, 1, 2].map(
              (j) => end[j] + 3 * end[j + 3] - t.point.getComponent(j),
            ),
          );
          const chord = Math.hypot(...[3, 4, 5].map((j) => end[j] - r[j]));
          expect(distance).toBeLessThanOrEqual(0.10000001);
          expect(chord).toBeLessThanOrEqual(2 * Math.sin(Math.PI / 360) + 1e-8);
        }
      }
    }
  });
it("keeps an installed connector and both halves across the seam", () => {
  const s = fresh();
  s.locks.pipe = "installed";
  const raw = replay({ ...s.pose, turn: 179.95 });
  const target = targetFrom(raw);
  const r = aim(s, target, 0.1, 1);
  expect(r.choices.map((c) => c.joint)).toEqual(["turn", "turn"]);
  const result = chooseAim(s, target, r, 2);
  const next = apply(s, { type: "place", change: result.pose });
  expect(next.pose.turn).toBeCloseTo(179.95, 7);
  expect(next.locks.pipe).toBe("installed");
  expect(() => chooseAim(s, target, r, 1, 0)).toThrow();
  const opposite = replay({ ...s.pose, turn: 0 });
  expect(
    aim(s, targetFrom([...raw.slice(0, 3), ...opposite.slice(3)])).choices,
  ).toHaveLength(0);
  s.locks.last = "pin";
  expect(aim(s, target).choices).toHaveLength(0);
});
it("reports real position residuals and exact targets at the angular seam", () => {
  const s = fresh();
  s.locks.pipe = "pin";
  const raw = replay({ ...s.pose, turn: 180 });
  const exact = aim(s, targetFrom(raw), 0, 0);
  expect(exact.choices).toHaveLength(1);
  expect(Math.abs(exact.choices[0].pose.turn)).toBeCloseTo(180, 9);
  raw[0] += 0.02;
  expect(aim(s, targetFrom(raw), 0, 0).choices).toHaveLength(0);
  const r = aim(s, targetFrom(raw), 0.025, 1);
  expect(r.choices.length).toBeGreaterThan(0);
  for (const c of r.choices) {
    expect(c.distance).toBeGreaterThan(0);
    expect(c.distance).toBeLessThanOrEqual(0.025000001);
    expect(c.degrees).toBeLessThanOrEqual(1.00000001);
  }
});
it("checks the proposed whole degree before applying and handles isolated angles", () => {
  const s = fresh();
  s.locks.pipe = "pin";
  const t = targetFrom(replay({ ...s.pose, turn: 91.219498 }));
  const r = aim(s, t, 0.0625, 1);
  expect(wholeMark(r.choices[0])).toBe(91);
  expect(chooseAim(s, t, r, 1, 91).distance).toBeGreaterThan(0);
  expect(() => chooseAim(s, t, r, 1, 86)).toThrow();
  expect(wholeMark(aim(s, t, 0, 0).choices[0])).toBeUndefined();
  const target = targetFrom(replay({ ...s.pose, turn: -27 }));
  expect(wholeMark(aim(s, target, 0, 0).choices[0])).toBe(-27);
});
