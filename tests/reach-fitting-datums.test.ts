import { expect, it } from "vitest";
import { fittingDatums, socketReport } from "../src/reach/fitting-datums";
import { fresh, read } from "../src/reach/session";
import { replay, witnesses } from "./reach/reference";
import job from "../examples/fixed-lab.json";

it.each([45, 22.5] as const)(
  "walks the parallel %s pair from the shoulder",
  (angle) => {
    const s = fresh();
    s.pose = { ...s.pose, angle, roll: 0, gap: 3, turn: 0 };
    const [a, b] = socketReport(s).fittings;
    const leg = angle === 45 ? 2.25 : 1.25,
      D = angle === 45 ? 7.5 : 5.5;
    const theta = (Math.PI * angle) / 180;
    expect(a.inlet.stop).toEqual([0, 0, -0.75]);
    expect(a.inlet.connection).toBeNull();
    expect(a.intersection).toEqual([0, 0, -leg]);
    expect(a.outlet.connection?.length).toBe(4.5);
    expect(b.inlet.connection?.cutEnd).toBe("end");
    expect(b.outlet.face[0]).toBeCloseTo(D * Math.sin(theta), 12);
    expect(b.outlet.stop[2]).toBeCloseTo(
      -2 * leg - D * Math.cos(theta) + 0.75,
      12,
    );
    expect(b.outlet.connection).toBeNull();
    expect(() => fittingDatums(s, "trap")).toThrow();
  },
);
it("walks all twelve independent rolled assemblies and every fitted socket without changing the job", () => {
  for (const p of witnesses) {
    const s = fresh();
    s.pose = {
      ...s.pose,
      ...p,
      angle: p.angle as 45 | 22.5,
      lead: p.trap === null ? null : 1,
      tail: 7.031,
    };
    const raw = JSON.stringify(s);
    const r = socketReport(s),
      out = r.fittings.at(-1)!.outlet;
    expect(JSON.stringify(s)).toBe(raw);
    const v = replay(p);
    for (let j = 0; j < 3; j++) {
      expect(out.face[j]).toBeCloseTo(v[j], 11);
      expect(out.normal[j]).toBeCloseTo(v[3 + j], 11);
      expect(out.stop[j]).toBeCloseTo(v[j] - 0.75 * v[3 + j], 11);
    }
    for (const f of r.fittings)
      for (const port of [f.inlet, f.outlet]) {
        expect(Math.hypot(...port.normal)).toBeCloseTo(1, 12);
        for (let j = 0; j < 3; j++)
          expect(port.stop[j] + 0.75 * port.normal[j]).toBeCloseTo(
            port.face[j],
            12,
          );
        if (port.connection) {
          const { stopError, faceError, axisError } = port.connection;
          expect(Math.max(stopError, faceError, axisError)).toBeLessThan(1e-11);
        }
      }
  }
});
it("distinguishes a rigid trap, an installed open elbow and a free cut", () => {
  const s = read(JSON.stringify(job));
  const [t, a, b] = socketReport(s).fittings;
  expect(t.intersection).toBeNull();
  expect(t.inlet.stop).toEqual([0, 0, -0.75]);
  expect(t.outlet.stop).toEqual([6.59375, 0, 1.75]);
  expect(t.outlet.face).toEqual([7.34375, 0, 1.75]);
  expect(t.outlet.connection?.length).toBe(2.5);
  expect(a.inlet.stop).toEqual([9.09375, 0, 1.75]);
  expect(b.held).toBe("installed");
  expect(b.outlet.connection).toBeNull();
  expect(t.heldBy).toBe("first");
  expect(s.locks.tail).toBe("free");
});
it("can identify the entire buried connector and separate inlet on a vertical job", () => {
  const s = fresh();
  s.pose.gap = 0;
  s.pose.lead = 1.125;
  const [a, b] = socketReport(s).fittings;
  expect(a.inlet.connection?.length).toBe(1.875);
  expect(a.inlet.connection?.cutEnd).toBe("end");
  expect(a.outlet.connection?.length).toBe(1.5);
  expect(a.outlet.face).toEqual(b.inlet.face);
});
