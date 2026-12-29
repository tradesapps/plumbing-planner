import { expect, it } from "vitest";
import { keptTurns } from "../src/reach/kept-turns";
import { placeOutlet, type PlaceOutlet } from "../src/reach/outlet-proposal";
import { read } from "../src/reach/session";
import { replay } from "./reach/reference";
import doc from "../examples/kept-turns.json";
const s = read(JSON.stringify(doc.start)),
  pinned = placeOutlet(s, doc.commands[0] as PlaceOutlet);
const r = doc.commands[1],
  zero = { connector: 0, outlet: 0, turn: 0 };
it("reaches each limit while keeping the exact connector and outlet cuts", () => {
  const x = keptTurns(pinned, r.point, r, r.connector, r.cut, r.errors, 64);
  expect(x.turns[0][0]).toBeCloseTo(59.847966705, 8);
  expect(x.best!.pose.turn).toBeCloseTo(60.152033295, 8);
  expect(x.best!.range.position!.margin).toBeCloseTo(0, 10);
  for (const prefer of [58, 60, 64]) {
    const fit = keptTurns(
      pinned,
      r.point,
      r,
      r.connector,
      r.cut,
      r.errors,
      prefer,
    ).best!;
    expect(fit.pose.tail).toBe(r.cut - 0.75);
    expect(fit.pose.gap).toBe(pinned.pose.gap);
    expect(fit.range.covered).toBe(true);
  }
  expect(() => keptTurns(pinned, r.point, r, 4.51, r.cut, r.errors)).toThrow();
  expect(
    keptTurns(pinned, r.point, r, 4.5, r.cut, { ...r.errors, connector: 0.1 })
      .failure,
  ).toMatch(/stock/);
  expect(
    keptTurns(pinned, r.point, r, 4.5, r.cut, { ...r.errors, turn: 1 }).failure,
  ).toMatch(/roll/);
});
it("checks every half degree independently and probes both sides of all boundaries", () => {
  for (const angle of [22.5, 45] as const)
    for (const center of [179.97, 62.5, -45.2]) {
      const job = { ...s, pose: { ...s.pose, angle } };
      const end = (t: number, c: number, l: number) => {
        const v = replay({ ...job.pose, turn: t, gap: c - 1.5 });
        return v.slice(0, 3).map((z, i) => z + (l - 0.75) * v[i + 3]);
      };
      const point = end(center, 4.5, 6);
      const q = {
        minCut: 5,
        maxCut: 8,
        minConnector: 3,
        maxConnector: 6,
        tolerance: 0.27,
      };
      const x = keptTurns(job, point, q, 4.5, 6, r.errors, -180);
      if (center > 170) expect(x.turns.length).toBe(2);
      const check = (turn: number) => {
        let worst = 0;
        for (const c of [4.49, 4.51])
          for (const l of [5.99, 6.01])
            for (const t of [turn - 0.25, turn, turn + 0.25]) {
              const d = end(t, c, l);
              worst = Math.max(
                worst,
                Math.hypot(...d.map((z, i) => z - point[i])),
              );
            }
        return worst <= q.tolerance + 1e-10;
      };
      for (let a = -180; a <= 180; a += 0.5)
        expect(x.turns.some(([l, h]) => l <= a && a <= h)).toBe(check(a));
      for (const [a, b] of x.turns) {
        expect(check(a) && check(b)).toBe(true);
        if (a > -180) expect(check(a - 0.00001)).toBe(false);
        if (b < 180) expect(check(b + 0.00001)).toBe(false);
      }
      expect(
        keptTurns(job, point, { ...q, tolerance: 0 }, 4.5, 6, zero).best!.pose
          .turn,
      ).toBeCloseTo(center, 9);
      expect(
        keptTurns(job, point, { ...q, tolerance: 50 }, 4.5, 6, {
          ...zero,
          turn: 180,
        }).turns,
      ).toEqual([[-180, 180]]);
    }
});
