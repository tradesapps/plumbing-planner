import { it, expect } from "vitest";
import { headerSite } from "../../src/pass/head";
import { direct } from "../../src/pass/direct";
import {
  template,
  fixedPacket,
  fixedPosts,
  tapeRows,
} from "../../src/pass/fixed-posts";
const seed = template(direct(headerSite().site, "inclined", "table", 1, 2.625));
it("preserves three centers and both endpoints exactly across nine tape choices", () => {
  const rows = tapeRows(seed, 2 / 64, 3 / 32);
  for (const row of rows) {
    expect(row.fixed.base.t.seat).toEqual(seed.base.t.seat);
    expect(row.fixed.start).toEqual(seed.start);
    expect(row.posts.map((p) => p.p)).toEqual(rows[0].posts.map((p) => p.p));
  }
  expect(rows[0].posts[2].p.z - seed.hits[2].p.z).toBeCloseTo(3 / 32, 12);
  expect(rows[0].posts[0].p).toEqual(seed.hits[0].p);
});
it("reproduces the original centered opening and its extra margin", () => {
  const q = fixedPosts(seed, 0);
  for (const [i, h] of seed.hits.entries()) {
    expect(q.posts[i].gap).toBeCloseTo(h.gap, 10);
    expect(q.posts[i].reserve).toBeCloseTo(h.reserve, 10);
  }
});
it("keeps the fixed bore clash visible even when a proposed new bore would fit", () => {
  const q = fixedPosts(seed, 0, 4.6875, 3 / 32);
  expect(q.fixed.issues).toEqual(["Pipe hits wood"]);
  expect(q.fresh.status).toBe("conditional");
  expect(q.physical.i).toBe(2);
  expect(q.physical.side).toBe("entry");
  expect(q.physical.gap).toBeCloseTo(-0.00173, 5);
  expect(() => fixedPacket(q)).toThrow();
  const r = fixedPosts(seed, 0, 4.625, 3 / 32);
  expect(r.fixed.status).toBe("allowance");
  expect(r.physical.gap).toBeCloseTo(0.00201, 5);
  expect(r.extra.reserve).toBeCloseTo(-0.0605, 4);
  expect(fixedPacket(r).upper.holes.map((o) => o.p)).toEqual(
    q.posts.map((p) => p.p),
  );
});
it("checks both slab faces and distinguishes a separate end-envelope conflict", () => {
  const plus = fixedPosts(seed, 2 / 64);
  expect(plus.extra.side).toBe("exit");
  expect(fixedPosts(seed, -2 / 64).extra.side).toBe("entry");
  const blocked = fixedPosts(seed, 3 / 64);
  expect(blocked.physical.gap).toBeGreaterThan(0.05);
  expect(blocked.fixed.issues).toEqual(["Branch bend outside wall"]);
});
