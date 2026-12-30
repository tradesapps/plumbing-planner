import { it, expect } from "vitest";
import { postRange } from "../../src/pass/post-range";
import { template, tapeRows } from "../../src/pass/fixed-posts";
import { direct } from "../../src/pass/direct";
import { headerSite } from "../../src/pass/head";
const seed = template(direct(headerSite().site, "inclined", "table", 1, 2.625));
it("recovers a physical fit between nine blocked tape marks", () => {
  const x = -1 / 64,
    z = -7 / 64;
  expect(tapeRows(seed, x, z).every((r) => r.fixed.status === "blocked")).toBe(
    true,
  );
  const q = postRange(x, z, false);
  expect(q.witness!.cut).toBe(4.59375);
  expect(q.witness!.physical.gap).toBeCloseTo(0.00002142, 8);
  expect(postRange(x, z, true).status).toBe("excluded");
});
it("recovers full allowance in an off-grid gap", () => {
  const x = -1 / 128,
    z = -10 / 256;
  expect(
    tapeRows(seed, x, z).every((r) => r.fixed.status !== "conditional"),
  ).toBe(true);
  const q = postRange(x, z, true);
  expect(q.witness!.cut).toBe(4.59375);
  expect(q.witness!.extra.reserve).toBeCloseTo(0.00100325, 8);
});
it("keeps budget stops distinct from full coverage", () => {
  expect(postRange(0, 1 / 8, false, 1).status).toBe("unfinished");
  const q = postRange(0, 1 / 8, false);
  expect(q.status).toBe("excluded");
  expect(q.open).toBe(0);
  expect(q.checked).toBe(q.removed * 2 - 1);
});
