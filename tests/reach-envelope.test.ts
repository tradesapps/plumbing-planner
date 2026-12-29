import { it, expect } from "vitest";
import { fresh, apply } from "../src/reach/session";
import { type Pose } from "../src/reach/model";
import { envelope, chooseEnvelope, radialSection } from "../src/reach/envelope";
import { replay } from "./reach/reference";

function independent(p: Pose) {
  const end = replay(p),
    yaw = (p.trap! * Math.PI) / 180,
    extra = (p.lead ?? 1) - 1;
  return [
    end[0] + extra * Math.cos(yaw) + (p.tail ?? 0) * end[3],
    end[1] + extra * Math.sin(yaw) + (p.tail ?? 0) * end[4],
    end[2] + (p.tail ?? 0) * end[5],
    ...end.slice(3),
  ];
}
const job = () =>
  apply(fresh(), { type: "place", change: { trap: 0, lead: 1, gap: 2.75 } });
const point = [16.5, 2, -4.5];
it("recovers four poses, two with a trap pin and one after the first elbow is pinned", () => {
  const s = job(),
    x = envelope(s, point);
  expect(x.options).toHaveLength(4);
  expect(new Set(x.options.map((y) => y.axis.join())).size).toBe(4);
  for (const [i, row] of x.options.entries()) {
    expect(row.miss).toBeLessThan(1e-10);
    const trap = chooseEnvelope(s, point, i + 1, "trap");
    expect(envelope(trap, point).options).toHaveLength(2);
    const first = chooseEnvelope(s, point, i + 1, "first");
    expect(envelope(first, point).options).toHaveLength(1);
    expect(chooseEnvelope(first, point, 1).pose.roll).toBe(first.pose.roll);
    first.locks.first = "installed";
    const another = independent({ ...first.pose, turn: 42.8 }).slice(0, 3);
    const placed = chooseEnvelope(first, another, 1);
    expect(placed.pose.roll).toBe(first.pose.roll);
    expect(placed.pose.turn).toBeCloseTo(42.8, 8);
    expect(placed.locks.first).toBe("installed");
    expect(envelope(first, [16.55, 2, -4.5]).status).toBe("held");
  }
  expect(() => chooseEnvelope(s, point, 5)).toThrow();
  expect(() => envelope(fresh(), point)).toThrow();
});
it("recovers independent off-grid points and every alternative with the original lengths", () => {
  let max = 0,
    count = 0;
  for (const angle of [45, 22.5] as const)
    for (let i = 0; i < 80; i++) {
      const s = job();
      s.pose = {
        ...s.pose,
        angle,
        lead: 1 + (i % 7) * 0.75,
        gap: i % 13,
        tail: i % 3 ? 1.25 + (i % 11) : null,
      };
      const target = independent({
        ...s.pose,
        trap: i === 0 ? 180 : ((i * 77.777) % 360) - 180,
        turn: ((i * 43.135) % 360) - 179.99,
        roll: ((i * 23.567) % 360) - 179.99,
      });
      const xyz = target.slice(0, 3),
        result = envelope(s, xyz);
      expect(result.status).toBe("found");
      expect(
        result.options.some(
          (x) => Math.hypot(...x.axis.map((v, j) => v - target[j + 3])) < 1e-7,
        ),
      ).toBe(true);
      for (const row of result.options) {
        expect(row.pose.gap).toBe(s.pose.gap);
        expect(row.pose.lead).toBe(s.pose.lead);
        expect(row.pose.tail).toBe(s.pose.tail);
        const end = independent(row.pose);
        const error = Math.hypot(
          ...end.map((v, j) => v - (j < 3 ? xyz[j] : row.axis[j - 3])),
        );
        count++;
        max = Math.max(max, error);
      }
    }
  console.log({ count, max });
  expect(max).toBeLessThan(1e-7);
});
it("finds both radial tangencies and the vertical limit without double-counting", () => {
  const s = job();
  const { top, bottom } = radialSection(s.pose, 1.75);
  for (const z of [top, bottom]) {
    const [a, b] = radialSection(s.pose, z).radii!;
    expect(a).toBeCloseTo(b, 8);
    expect(envelope(s, [a, 0, z]).options).toHaveLength(1);
  }
  const [lo, hi] = radialSection(s.pose, 1.75).radii!;
  expect(envelope(s, [lo, 0, 1.75]).options).toHaveLength(2);
  expect(envelope(s, [hi, 0, 1.75]).options).toHaveLength(2);
  expect(envelope(s, [lo - 0.001, 0, 1.75]).status).toBe("outside");
  expect(envelope(s, [hi + 0.001, 0, 1.75]).status).toBe("outside");
  expect(envelope(s, [hi, 0, top + 0.001]).status).toBe("outside");
  expect(envelope(s, [17, 2, -4.5]).status).toBe("outside");
});
