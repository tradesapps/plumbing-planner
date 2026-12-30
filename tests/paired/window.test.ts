import { expect, it } from "vitest";
import { connectorWindow } from "../../src/paired/window";
import { assemble, branch } from "../../src/paired/assembly";
import { findPair, reproduce } from "../../src/paired/search";
import { checkAssembly } from "../../src/paired/verify";

const narrow = {
  A: { x: 24.790802, diameter: 2.625 },
  B: { x: 26.553093, diameter: 2.625 },
};
const a = { x: narrow.A.x, grade: 0.5 },
  b = { x: narrow.B.x, grade: 0.375 };
it("fits a real-valued cut even when there is no sixteenth in the band", () => {
  const w = connectorWindow(a, b)!;
  expect(w.lo).toBeCloseTo(3.188344275, 8);
  expect(w.hi).toBeCloseTo(3.194042419, 8);
  expect(w.tape).toBeNull();
  const pose = (cut: number) =>
    assemble(branch("A", a, 2.625, false, cut), branch("B", b));
  expect(pose(3.1875).status).toBe("overlap");
  expect(pose(w.hi + 0.0001).status).toBe("branch");
  const best = pose(w.best);
  expect(best.status).toBe("fit");
  expect(best.main.gap).toBeCloseTo(0.0023593424, 9);
  expect(best.A.model.offset!.before.gap).toBeCloseTo(best.main.gap, 10);
  expect(checkAssembly(best).ok).toBe(true);
});
it("predicts all socket gaps directly from the two grades", () => {
  for (const A of [{ x: 20.125, grade: 0.375 }, a, { x: 24, grade: 0.4375 }])
    for (const B of [{ x: 32, grade: 0.5 }, b]) {
      const w = connectorWindow(A, B)!;
      const other = branch("B", B);
      for (const cut of [
        w.best,
        (w.hi + w.lo) / 2,
        w.lo + 0.0002,
        w.hi - 0.0002,
      ]) {
        const r = assemble(branch("A", A, 2.625, false, cut), other);
        const spare = Math.min(
          r.main.gap,
          r.A.model.offset!.middle.gap,
          r.A.model.offset!.before.gap,
          r.A.model.pipe.branch.gap,
        );
        expect(spare).toBeLessThanOrEqual(w.spare + 1e-10);
        if (cut === w.best) {
          expect(spare).toBeCloseTo(w.spare, 10);
          expect(r.A.model.offset!.before.gap).toBeCloseTo(w.gaps.outer, 10);
          expect(r.A.model.pipe.branch.gap).toBeCloseTo(w.gaps.outer, 10);
          expect(r.main.gap).toBeCloseTo(w.gaps.link, 10);
        }
      }
    }
});
it("preserves budget limits and recovers by adjusting another variable for tape", () => {
  expect(findPair(narrow, 100, [], "menu").answer).toBe("menu-miss");
  const limited = findPair(narrow, 64);
  expect(limited.tried).toBe(64);
  expect(limited.answer).toBe("cutoff");
  const real = findPair(narrow, 100, [], "length");
  expect(
    real.fit.some(
      (q) => q.A.grade === a.grade && q.B.grade === b.grade && !q.window?.tape,
    ),
  ).toBe(true);
  const tape = findPair(narrow, 100, [], "tape");
  expect(tape.fit.length).toBeGreaterThan(0);
  for (const q of tape.fit) {
    expect((q.cut * 16) % 1).toBe(0);
    expect(q.B.grade).not.toBe(0.375);
    expect(reproduce(narrow, q).c.ok).toBe(true);
  }
});
it("leaves untested patterns open even if the cut interval is empty", () => {
  const tight = {
    A: { x: 26, diameter: 2.625 },
    B: { x: 26, diameter: 2.625 },
  };
  expect(
    connectorWindow({ x: 26, grade: 0.5 }, { x: 26, grade: 0.375 }),
  ).toBeNull();
  const r = findPair(tight);
  expect(r.directBound?.excluded).toBe(true);
  expect(r.answer).toBe("menu-miss");
});
