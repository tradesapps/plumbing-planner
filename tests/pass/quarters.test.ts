import { it, expect } from "vitest";
import { throughThree } from "../../src/pass/three-bound";
import { throughFive } from "../../src/pass/five-bound";
import { streetBound } from "../../src/triple/headroom";
import { port } from "../../src/pass/tandem";
const d = 0.75 - port.y;
it("retains all compatible internal quarter bends in the wider catalog check", () => {
  const r = throughThree(d, 0.375, 8192, true);
  expect(r.counts).toEqual([5, 65, 765]);
  expect(r.excluded).toBe(true);
  expect(throughThree(d + 0.00945, 0.375, 8192, true).open).toContain(
    "319/320R/324",
  );
});
it("preserves the prefix and adds 56 more table endings", () => {
  const h = streetBound(46.25, d, "table", true);
  expect(h.rows.some((p) => p.prefix[0] === "300")).toBe(false);
  expect(h.rows.some((p) => p.prefix[1] === "302 reversed")).toBe(true);
  expect(h.rows.some((p) => p.prefix[2] === "304")).toBe(true);
  expect(h.possible).toEqual(streetBound(46.25, d, "table").possible);
  const r = throughFive(d, 0.375, 6000, true)!;
  expect(r.orders).toBe(101);
  expect(r.excluded).toBe(true);
  expect(throughFive(d + 0.00011, 0.375, 6000, true)!.pending).toContain(
    "321/326R",
  );
  expect(throughFive(d, 0.375, 10, true)!.excluded).toBe(false);
});
