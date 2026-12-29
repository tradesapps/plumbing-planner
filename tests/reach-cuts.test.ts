import { it, expect } from "vitest";
import { apply, fresh, read } from "../src/reach/session";
import { cutPlan, cutSheet } from "../src/reach/cuts";
import ex from "../examples/cuts.json";
it("counts only modeled straight pieces and adds a socket for each hub", () => {
  const s = fresh();
  expect(cutPlan(s).rows.map((r) => r.cut)).toEqual([4.5]);
  const entered = apply(s, { type: "place", change: { lead: 2, tail: 3 } });
  expect(cutPlan(entered).rows.map((r) => r.cut)).toEqual([2.75, 4.5, 3.75]);
  expect(
    cutPlan(apply(entered, { type: "place", change: { trap: 0 } })).rows[0].cut,
  ).toBe(3.5);
});
it("counts the held link and pinned outlet while excluding the installed connector", () => {
  const s = read(JSON.stringify(ex.start));
  const c = cutPlan(s);
  expect(c.rows.map((r) => r.cut)).toEqual([
    1.9127282176991454 + 1.5,
    10.732237434719718 + 1.5,
    1.9127280829238043 + 0.75,
  ]);
  expect(c.remaining).toBeCloseTo(6.07545630062295, 12);
  expect(c.rows[0].heldBy).toEqual("pipe");
  expect(cutSheet(s)).toContain("Remaining · 6.0755");
  s.locks.tail = s.locks.lead = "installed";
  expect(cutPlan(s).remaining).toBe(0);
});
