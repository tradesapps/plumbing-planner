import { expect, it } from "vitest";
import { compareDatums, elbowDXF, type Point } from "../src/reach/elbow-datums";
import { build, initial } from "../src/reach/model";

const dist = ([x, y]: Point, [a, b]: Point) => Math.hypot(x - a, y - b);

for (const model of ["321", "324"] as const) {
  it.each([1.5, 4.5, 7.25, 13.5])(
    `${model} keeps the cut and socket datums at %s inches`,
    (cut) => {
      const { catalog, table, angle } = compareDatums(model, cut);
      for (const { points: p, a } of [catalog, table]) {
        const lengths = p.slice(1).map((v, i) => dist(v, p[i]));
        [0.75, a, a, 0.75, cut - 1.5, 0.75, a, a, 0.75].forEach((l, i) =>
          expect(lengths[i]).toBeCloseTo(l, 12),
        );
        expect(dist(p[3], p[6])).toBeCloseTo(cut, 12);
        expect(p[9][1]).toBe(p[7][1]);
      }
      const lab = build({
        ...initial,
        angle,
        roll: 0,
        turn: 0,
        gap: cut - 1.5,
      });
      expect(catalog.forward).toBeCloseTo(-lab.point.z, 12);
      expect(catalog.side).toBeCloseTo(lab.point.x, 12);
      if (model === "321") expect(catalog).toEqual(table);
      else {
        expect(table.forward - catalog.forward).toBeCloseTo(
          0.7310742223542874,
          12,
        );
        expect(table.side - catalog.side).toBeCloseTo(0.145419704298734, 12);
      }
    },
  );
}
it.each([NaN, Infinity, -1, 1.49999, 13.5001])("rejects invalid cut %s", (x) =>
  expect(() => compareDatums("324", x)).toThrow(/Full cut/),
);
it("exports inches and skips coincident face segments on both layers", () => {
  const d = elbowDXF(compareDatums("324", 1.5));
  expect(d).toContain("$INSUNITS\r\n70\r\n1\r\n");
  expect(d.match(/\r\nLINE\r\n/g)).toHaveLength(32);
  expect(d).toContain("8\r\nTABLE\r\n");
  expect(d).toContain("8\r\nCATALOG\r\n");
});
