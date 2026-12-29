import { it, expect } from "vitest";
import { threeCutsAt, threeCuts, useThreeCuts } from "../src/reach/three-cuts";
import { fresh, read } from "../src/reach/session";
import { targetFrom } from "../src/reach/solve";
import { type Pose } from "../src/reach/model";
import { replay } from "./reach/reference";
import sample from "../examples/three-cuts.json";
function target(p: Pose) {
  const t = replay(p),
    a = (p.trap! * Math.PI) / 180;
  t[0] += (p.lead! - 1) * Math.cos(a);
  t[1] += (p.lead! - 1) * Math.sin(a);
  for (let j = 0; j < 3; j++) t[j] += p.tail! * t[j + 3];
  return targetFrom(t);
}
function job(angle: 45 | 22.5 = 45) {
  const s = fresh();
  s.pose = { ...s.pose, angle, trap: 0, lead: 1, tail: 2 };
  return s;
}
for (const angle of [45, 22.5] as const)
  it("recovers three unknown lengths independently at " + angle, () => {
    const s = job(angle);
    let max = 0;
    for (let i = 0; i < 1500; i++) {
      const p = {
        ...s.pose,
        trap: ((i * 23.4567) % 360) - 180,
        lead: i % 7 === 0 ? 36 : 0.1 + ((i * 7.51) % 35),
        tail: i % 13 === 0 ? 36 : 0.12 + ((i * 3.43) % 35),
        roll: ((i * 67.89) % 360) - 180,
        turn: (i % 2 ? 1 : -1) * (0.2 + ((i * 49.765) % 179.6)),
        gap: i % 11 === 0 ? 12 : (i * 2.41) % 12,
      };
      const t = target(p),
        r = threeCutsAt(s, t, p.trap);
      if (r.status !== "found") throw Error(JSON.stringify({ p, r }));
      const q = r.choice.pose,
        check = target(q);
      if (
        Math.max(
          Math.abs(p.lead - q.lead!),
          Math.abs(p.tail - q.tail!),
          Math.abs(p.gap - q.gap),
        ) > 1e-6 ||
        check.axis.distanceTo(t.axis) > 2e-8
      )
        throw Error("failed at " + i);
      max = Math.max(max, check.point.distanceTo(t.point));
    }
    console.log({ angle, max });
    expect(max).toBeLessThan(1e-7);
  });
it("labels sampled results and off-grid queries and preserves installed parts", () => {
  const s = job(),
    t = targetFrom(sample.commands[1].target!);
  const r = threeCuts(s, t, 1, [23.456, 45]);
  expect(r.choices).toHaveLength(37);
  expect(r.probes.map((x) => x.status)).toEqual(["found", "length limits"]);
  const a = useThreeCuts(s, t, 23.456, "pipe");
  expect(a.pose.tail).toBeCloseTo(9, 10);
  expect(a.pose.lead).toBeCloseTo(8, 10);
  expect(a.pose.gap).toBeCloseTo(6, 10);
  expect(threeCuts(a, t).choices).toHaveLength(1);
  expect(() => useThreeCuts(a, t, 20)).toThrow("held");
  a.locks.tail = "installed";
  expect(read(JSON.stringify(useThreeCuts(a, t, 23.456)))).toEqual(a);
  a.pose.tail = 8;
  expect(threeCutsAt(a, t, 23.456).status).toBe("held");
});
it("separates singular axes and unsupported inputs", () => {
  const s = job();
  for (const [turn, status] of [
    [0, "parallel"],
    [180, "tangent"],
  ] as const)
    expect(threeCutsAt(s, target({ ...s.pose, turn }), 0).status).toBe(status);
  const t = target({ ...s.pose, turn: 74 });
  expect(threeCutsAt(s, t, 180).status).toBe("outside angle");
  expect(() => threeCuts(s, t, 0)).toThrow();
  expect(() => threeCutsAt(s, t, NaN)).toThrow();
  expect(() =>
    threeCutsAt(s, { ...t, axis: t.axis.clone().setScalar(0) }, 0),
  ).toThrow();
  s.pose.tail = null;
  expect(() => threeCutsAt(s, t, 0)).toThrow();
});
for (const angle of [45, 22.5] as const)
  for (const turn of [0, 180])
    it(
      "recovers a continuous trade and stations at " + angle + " turn " + turn,
      () => {
        const s = job(angle);
        let checks = 0;
        for (const roll of [0, 32, 90, -90, 180, -12.3])
          for (const trap of [-174.256, 23.456, 0, 180])
            for (const gap of [0, 6, 12]) {
              const p = { ...s.pose, trap, lead: 8, tail: 9, turn, roll, gap };
              const t = target(p),
                scan = threeCuts(s, t, 90);
              const r = scan.trades[0];
              if (!r || !("span" in r))
                throw Error("missed " + JSON.stringify(p));
              const { min, max, minOpen, maxOpen } = r.span;
              expect(min).toBeLessThanOrEqual(9.5 + 1e-8);
              expect(max).toBeGreaterThanOrEqual(9.5 - 1e-8);
              for (const x of [
                min,
                (min * 3 + max) / 4,
                (min + 3 * max) / 4,
                max,
              ]) {
                if ((x === min && minOpen) || (x === max && maxOpen)) {
                  expect(() =>
                    useThreeCuts(s, t, r.heading, undefined, x),
                  ).toThrow();
                  continue;
                }
                const a = useThreeCuts(s, t, r.heading, "lead", x),
                  v = target(a.pose);
                expect(v.point.distanceTo(t.point)).toBeLessThan(1e-7);
                expect(v.axis.distanceTo(t.axis)).toBeLessThan(2e-8);
                expect(a.pose.lead! + 1.5).toBeCloseTo(x, 8);
                const held = threeCutsAt(a, t, r.heading);
                if (!("span" in held)) throw Error("lost pin");
                expect(held.span.min).toEqual(held.span.max);
                expect(() =>
                  useThreeCuts(a, t, r.heading, undefined, x + 1),
                ).toThrow();
                a.locks.tail = "installed";
                expect(useThreeCuts(a, t, r.heading, undefined, x)).toEqual(a);
                checks++;
              }
            }
        console.log({ angle, turn, checks });
      },
    );
it("rejects out-of-plane tangent and tests nominal end limits", () => {
  const s = job(),
    p = { ...s.pose, trap: 0, turn: 180, roll: 0, lead: 36, tail: 36, gap: 12 },
    t = target(p);
  const r = threeCutsAt(s, t, 0);
  if (!("span" in r)) throw Error("expected singleton");
  expect(r.span.min).toBeCloseTo(37.5, 8);
  expect(r.span.max).toBeCloseTo(37.5, 8);
  t.point.y += 0.25;
  expect(threeCutsAt(s, t, 0).status).toBe("off plane");
  expect(() =>
    useThreeCuts(s, target({ ...p, turn: 90 }), 0, undefined, 5),
  ).toThrow();
});
