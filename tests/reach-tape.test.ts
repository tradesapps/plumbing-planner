import { expect, it } from "vitest";
import { tape } from "../src/reach/tape";
import { fresh } from "../src/reach/session";
import { replay } from "./reach/reference";

function job() {
  const s = fresh();
  s.pose = {
    angle: 45,
    roll: 15,
    turn: 0,
    trap: 0,
    lead: 1.035,
    gap: 3.5,
    tail: 3.035,
  };
  return s;
}
it("offsets correlated errors instead of independently rounding the outer cuts", () => {
  const s = job(),
    report = tape(s);
  expect(report.tested).toBe(4);
  expect(report.nearest.distance).toBeCloseTo(0.055, 12);
  expect(report.best!.distance).toBeCloseTo(0.0075, 12);
  expect(report.best!.minimum).toBe(1.0625);
  expect(report.best!.changes[2].cut).toBe(3.75);
  expect(s).toEqual(job());
});
it("preserves a held prefix and can keep a loose connector exact", () => {
  const s = job();
  s.pose.gap = 3.51;
  expect(tape(s).tested).toBe(8);
  expect(tape(s, 16, true).best!.changes[1].cut).toBe(5.01);
  s.locks.first = "installed";
  expect(tape(s).best!.changes[0].delta).toBe(0);
  s.locks.pipe = "pin";
  expect(tape(s).tested).toBe(2);
  s.locks.tail = "installed";
  expect(tape(s).best!.distance).toBe(0);
  expect(tape(s).tested).toBe(1);
});
it("warns about a disappearing outlet and reports hub contact", () => {
  const s = job();
  s.pose.tail = 0.01;
  s.pose.gap = 0;
  const r = tape(s);
  expect(r.nearest.valid).toBe(false);
  expect(r.best!.minimum).toBe(0);
  expect(r.best!.changes[2].cut).toBe(0.8125);
  expect(r.valid).toBe(2);
  expect(() => tape(s, 0)).toThrow();
});
it("moves the outlet by the predicted XYZ with #52's connector and two outside pieces", () => {
  const s = job();
  s.pose = {
    angle: 45,
    trap: 65.0322561208717,
    lead: 0.9958173222227167,
    tail: 3.915905818148386,
    gap: 3.51,
    roll: -19.005343240464413,
    turn: 91.1870824230109,
  };
  for (const hold of [true, false]) {
    const { best, nearest } = tape(s, 16, hold);
    for (const r of [best!, nearest]) {
      const [a, b, c] = r.changes;
      const end = replay({ ...s.pose, gap: b.cut - 1.5 });
      const h = (s.pose.trap! * Math.PI) / 180,
        offset = [Math.cos(h) * (a.cut - 2.5), Math.sin(h) * (a.cut - 2.5), 0];
      const target = [7, 18, -8];
      for (let i = 0; i < 3; i++)
        expect(r.xyz[i]).toBeCloseTo(
          end[i] + end[i + 3] * (c.cut - 0.75) + offset[i] - target[i],
          10,
        );
    }
  }
});
it("does not invent cuts at bare bend faces", () => {
  const s = fresh();
  s.pose.gap = 0.13;
  const r = tape(s, 8);
  expect(r.best!.changes.map((c) => c.part)).toEqual(["pipe"]);
  expect(r.best!.distance).toBeCloseTo(0.005, 12);
});
