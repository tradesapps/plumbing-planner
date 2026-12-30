import { it, expect } from "vitest";
import { fromHeld } from "../../src/paired/infer";
import {
  assemble,
  branch,
  holds,
  pin,
  type TubeId,
  type Side,
} from "../../src/paired/assembly";
import {
  solve,
  settings,
  examples,
  select,
  serialize,
  restore,
} from "../../src/paired/trial";
import { findPair } from "../../src/paired/search";
import { minGrade } from "../../src/study/site";

function planted(side: Side, g: number, h: number) {
  const site = side === "A" ? examples.original.site : examples.tight.site;
  const make = (s: Side, grade: number) =>
    branch(
      s,
      { x: site[s].x, grade },
      site[s].diameter,
      false,
      s === side ? (s === "A" ? 2.213 : 4.0625) : 0,
    );
  const r = assemble(make("A", g), make("B", h));
  expect(r.status).toBe("fit");
  return { r, site };
}
it("extracts both offset directions from exact ends at off-grid grades", () => {
  for (const side of ["A", "B"] as const)
    for (const grade of [minGrade, 0.359771, 0.375, 0.420001, 0.4941, 0.5]) {
      const { r } = planted(side, grade, grade);
      for (const id of Object.keys(r.cuts) as TubeId[]) {
        if (!id.startsWith(side + ".")) continue;
        const list = fromHeld(side, [pin(r, id)]);
        expect(
          list.some((g) => Math.abs(g - grade) < 1e-9),
          id + " " + grade,
        ).toBe(true);
      }
    }
});
it("finds an unchanged offset even when the vent direction is no longer given", () => {
  for (const side of ["A", "B"] as const) {
    const { r, site } = planted(side, 0.39, 0.42);
    const key = `${side}.middle` as const;
    const pins = [pin(r, key)];
    const t = solve({ ...settings, site, pins, policy: "combined" });
    expect(t.query.fit.length).toBeGreaterThan(0);
    for (const q of t.query.fit) {
      expect(q[side].grade).toBeCloseTo(side === "B" ? 0.42 : 0.39, 9);
      expect(q.cut).toBeCloseTo(r.cuts[key]!.cut, 9);
    }
    const { t: reopened } = restore(JSON.parse(JSON.stringify(serialize(t))));
    expect(holds(select(reopened)!.r, pins)).toBe(true);
  }
});
it("a pair of off-grid arms leaves a single admissible grade pair, without fitting hints", () => {
  const { r, site } = planted("B", 0.419001, 0.413009);
  const pins = [pin(r, "A.arm"), pin(r, "B.arm")];
  const res = findPair(site, 100, pins, "combined");
  expect(res.fit.length).toBeGreaterThan(0);
  for (const q of res.fit) {
    expect(q.A.grade).toBeCloseTo(0.419001, 9);
    expect(q.B.grade).toBeCloseTo(0.413009, 9);
  }
  expect(
    findPair({ ...site, vents: { A: 0.419, B: null } }, 100, pins, "combined")
      .fit,
  ).toHaveLength(0);
});
it("never restores inconsistent held ends by guessing the nearest grade", () => {
  const { r, site } = planted("A", 0.39, 0.42);
  const q = pin(r, "A.middle");
  q.a.y += 1e-4;
  const result = findPair(site, 100, [q], "combined");
  expect(result.fit).toHaveLength(0);
  expect(result.near).toHaveLength(0);
});
it("does not assign a wall grade solely from a straight main pin", () => {
  const { r } = planted("A", 0.39, 0.42);
  for (const k of ["inlet", "bridge", "outlet"] as const)
    expect(fromHeld("A", [pin(r, k)])).toEqual([]);
});
