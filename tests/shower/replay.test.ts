import { it, expect } from "vitest";
import { Vector3 as V } from "three";
import { site, trial, inspect, defaults } from "../../src/shower/layout";
import { closest, separate } from "../../src/shower/clearance";
import { witness, replay } from "../../src/shower/replay";

it("independently checks the control and rejects it on the untouched site", () => {
  const l = trial("control"),
    data = JSON.parse(JSON.stringify(witness(l)));
  expect(replay(l.job, data)).toEqual({
    checkedPairs: 15,
    failed: [],
    ok: true,
  });
  expect(replay(site(), data).failed).toEqual([
    "drop bore clearance",
    "vent bore clearance",
  ]);
  expect(replay(site(), witness(trial("original"))).failed).toEqual([
    "trap angle",
    "vent angle",
    "wye angle",
    "vent bore clearance",
  ]);
});
it("checks every cut and every plane independently of reported status", () => {
  const l = trial("control");
  for (const p of l.pipes) {
    const w = witness(l);
    w.pipes.find((c) => c.id === p.id)!.end[0] += 0.01;
    expect(replay(l.job, w).ok).toBe(false);
  }
  const w = witness(l);
  w.separation[1].normal = [0, 0, 0];
  expect(() => replay(l.job, w)).toThrow(/direction/);
  const changed = structuredClone(l.job);
  changed.site.pipeClearanceIn = 1;
  expect(replay(changed, witness(l)).ok).toBe(false);
  expect(
    inspect(changed, { ...defaults, family: "square" }).findings.map(
      (e) => e.label,
    ),
  ).toContain("branch / before");
});
it("tests all displayed grades and tee orientations against reconstructed lengths and constraints", () => {
  for (const grade of [0, 0.125, 0.25, 0.26, 0.3, 0.375, 0.5]) {
    for (const mode of ["original", "larger", "rigid", "control"] as const)
      for (const reverse of [false, true]) {
        const l = trial(mode, grade, reverse);
        expect(l.space.pairs).toHaveLength(15);
        expect(replay(l.job, witness(l)).ok).toBe(!l.findings.length);
      }
  }
});
it("finds interior, parallel and cap-limited separations without extending finite axes", () => {
  const start = new V(-2, 0, 0),
    end = new V(2, 0, 0);
  const [p, q] = closest(start, end, new V(0, -4, 1), new V(0, 4, 1));
  expect(p.distanceTo(q)).toBe(1);
  expect(p.length()).toBe(0);
  const a = { id: "drop" as const, a: start, z: end, od: 2 };
  expect(
    separate(a, { ...a, a: new V(3, 0, 0), z: new V(5, 0, 0) }).lower,
  ).toBe(1);
  expect(
    separate(a, { ...a, a: new V(0, 3, 0), z: new V(5, 3, 0) }).lower,
  ).toBe(1);
  expect(
    separate(a, { ...a, a: new V(0, 3, 0), z: new V(0, -3, 0) }).lower,
  ).toBeLessThan(0);
});
