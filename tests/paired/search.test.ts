import { it, expect } from "vitest";
import { findPair, original, reproduce } from "../../src/paired/search";
import { pin } from "../../src/paired/assembly";

it("discovers a better fitting pattern without any grade, cut or layout hint", () => {
  const s = structuredClone(original);
  const r = findPair(s);
  expect(s).toEqual(original);
  expect(r.tried).toBe(64);
  expect(r.counts.map((x) => x.fit)).toEqual([0, 9, 9, 9]);
  expect(r.directBound?.excluded).toBe(true);
  expect(r.answer).toBe("found");
  expect(r.fit[0]).toMatchObject({
    A: { grade: 0.375 },
    B: { grade: 0.375 },
    cut: 2,
  });
  for (const q of r.fit) {
    const { c, r: row } = reproduce(s, q);
    expect(c.ok).toBe(true);
    expect(
      row.A.model.job.site.openings.every((h) => h.status === "existing"),
    ).toBe(true);
    expect(
      row.B.model.job.site.openings.every((h) => h.status === "existing"),
    ).toBe(true);
  }
});
it("does not present a direct exclusion or spent budget as an empty site", () => {
  const cutoff = findPair(original, 21);
  expect(cutoff.tried).toBe(21);
  expect(cutoff.answer).toBe("cutoff");
  expect(cutoff.fit).toHaveLength(0);
  expect(cutoff.directBound?.excluded).toBe(true);
  const early = findPair(original, 22);
  expect(early.fit).toHaveLength(1);
  expect(early.cutoff).toBe(true);
  expect(early.answer).toBe("found");
  expect(findPair(original, 0).tried).toBe(0);
  expect(() => findPair(original, 1.5)).toThrow();
});
it("tests narrow openings beyond the four buttons and distinguishes allowance-only results", () => {
  const narrow = findPair({ ...original, A: { x: 24, diameter: 2.57 } });
  expect(narrow.fit.length).toBeGreaterThan(0);
  expect(
    narrow.fit.every((v) => v.A.grade > 0.3536 && v.A.grade < 0.3671),
  ).toBe(true);
  const small = findPair({ ...original, A: { x: 24, diameter: 2.5 } });
  expect(small.answer).toBe("allowance-blocks-patterns");
  expect(small.near).toHaveLength(27);
  expect(small.fit).toHaveLength(0);
  expect(reproduce(small.site, small.near[0]).c.errors).toEqual([
    "A allowance",
  ]);
  const blocked = findPair({ ...original, B: { x: 30, diameter: 2.38 } });
  expect(blocked.answer).toBe("openings-block-patterns");
  expect(blocked.near).toHaveLength(0);
});
it("enforces held ends during automatic pattern selection", () => {
  const p = findPair(original).fit[0];
  const { r } = reproduce(original, p);
  const locked = pin(r, "A.middle");
  const same = findPair(original, 100, [locked]);
  expect(same.fit).toHaveLength(3);
  expect(same.fit.every((q) => q.A.grade === p.A.grade && q.cut === 2)).toBe(
    true,
  );
  locked.z.x += 0.045;
  const miss = findPair(original, 100, [locked]);
  expect(miss.answer).toBe("menu-miss");
  expect(miss.fit).toHaveLength(0);
});
it("does not use the 2⅝″ station bound with larger bores", () => {
  const s = {
    A: { x: 20.598765, diameter: 2.75 },
    B: { x: 31.5, diameter: 2.75 },
  };
  const r = findPair(s);
  expect(r.directBound).toBeNull();
  expect(r.fit[0].cut).toBe(0);
  expect(reproduce(s, r.fit[0]).r.B.site.center).toBe(31.5);
});
