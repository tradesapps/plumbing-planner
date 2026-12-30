import { it, expect } from "vitest";
import type { Challenge } from "../../src/triple/return-batch";
import { heldDepth } from "../../src/triple/held-depth";
import { flexFour } from "../../src/triple/flex-four";
import { outletBox } from "../../src/triple/outlet-box";
import { heightRange } from "../../src/triple/height-range";
import a from "./returns/A-inputs.json";
import b from "./returns/B-inputs.json";
function trial(id: string) {
  const q = ([...a, ...b] as Challenge[]).find((q) => q.id === id)!;
  return { q, d: outletBox(q, heightRange(q).p!, true).fixed };
}
it("separates the high outlet from the two-reading exclusion", () => {
  const { q, d } = trial("A17"),
    x = heldDepth(q, d);
  expect(x.status).toBe("range");
  expect(x.possible.map((v) => [v.a, v.b])).toEqual([[60, 60]]);
  expect(x.excess!.needed).toBeGreaterThan(0.09611);
  expect(x.excess!.available).toBeLessThan(0.08993);
  expect(heldDepth(q, d + 0.03).status).toBe("high");
  expect(heldDepth(q, 5.442644366758039).status).toBe("open");
  expect(flexFour(q, d).tried).toBe(0);
});
it("does not reuse the proof if the window changes", () => {
  const { q, d } = trial("A17");
  expect(heldDepth({ ...q, gate: null }, d).status).toBe("open");
  expect(
    heldDepth(
      { ...q, gate: { left: q.gate!.left, right: q.gate!.right + 0.1 } },
      d,
    ).status,
  ).toBe("open");
});
it("keeps B26 open on a failed finer search", () => {
  const { q, d } = trial("B26");
  const v = flexFour(q, d);
  expect(v.box).toBeNull();
  expect(v.tried).toBeGreaterThan(100000);
  expect(v.status).toBe("open");
});
it("can actually recut inside the placement window", () => {
  const { q, d } = trial("A15");
  const solution = flexFour(q, d);
  expect(solution.box?.status).toBe("pinned");
  const v = solution.box!.at([1 / 16, 0, -1 / 16], "family");
  expect(v.build.cuts[0]).toBe(d);
  expect(v.check.centers[1].x).toBeGreaterThan(q.gate!.left);
  expect(v.check.centers[1].x).toBeLessThan(q.gate!.right);
});
it("reports a work stop on A14 even though holding the center can fit", () => {
  const { q, d } = trial("A14");
  const partial = flexFour(q, d);
  expect(partial.checked).toBe(12);
  expect(partial.status).toBe("open");
});
