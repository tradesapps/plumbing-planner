import { expect, it } from "vitest";
import { compareBench } from "../src/reach/bench";
import { benchScene } from "../src/reach/bench-scene";
import { build } from "../src/reach/model";
import { replay } from "./reach/reference";
import sample from "../examples/bench.json";

it.each(["321", "324"])(
  "keeps one inlet and the original physical cut for %s",
  (model) => {
    for (const gap of [2.875, 3, 3.625, 3.75]) {
      const t = Object.freeze({ ...sample, model, gap });
      const r = compareBench(t);
      const scene = benchScene(r);
      expect(r.record.cut).toBe(4.5);
      expect(scene.reading.point.toArray()).toEqual([5.75, 0, -10.25]);
      const a = build(scene.gap),
        b = build(scene.full!);
      expect(a.first.equals(b.first)).toBe(true);
      expect(a.face1.equals(b.face1)).toBe(true);
      const p = replay(scene.gap),
        q = replay(scene.full!);
      for (let k = 0; k < 3; k++) {
        expect(p[k]).toBeCloseTo(r.faces.usingGap[k], 11);
        expect(q[k]).toBeCloseTo(r.faces.full![k], 11);
        expect(q[k] - p[k]).toBeCloseTo(r.faces.toFull!.xyz[k], 11);
      }
      expect(r.faces.toFull!.distance).toBeCloseTo(Math.abs(gap - 3), 12);
      expect(r.faces.toFull!.offset).toBeCloseTo(
        (3 - gap) * Math.sin((r.angle * Math.PI) / 180),
        12,
      );
      expect(r.faces.toFull!.advance).toBeCloseTo(
        (3 - gap) * Math.cos((r.angle * Math.PI) / 180),
        12,
      );
    }
  },
);
it("leaves a short piece without a full-depth overlay", () => {
  const r = compareBench({ ...sample, cut: 1.25, gap: 0.25 });
  expect(r.faces.full).toBeNull();
  expect(r.faces.toFull).toBeNull();
  expect(benchScene(r).full).toBeNull();
  expect(benchScene(r).gap.gap).toBe(0.25);
});
it("keeps impossible or unsupported views out of the viewer", () => {
  expect(() => benchScene(compareBench({ ...sample, gap: 5 }))).toThrow(
    /Recheck/,
  );
  expect(() =>
    benchScene(compareBench({ ...sample, cut: 17, gap: 16 })),
  ).toThrow(/12/);
  expect(() => benchScene(compareBench({ ...sample, advance: 180 }))).toThrow(
    /36/,
  );
});
