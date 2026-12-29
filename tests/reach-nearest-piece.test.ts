import { it, expect } from "vitest";
import { fresh, read } from "../src/reach/session";
import { nearestPiece } from "../src/reach/nearest-piece";
import { placePiece } from "../src/reach/place-piece";
import { witnesses, replay } from "./reach/reference";
import sample from "../examples/nearest-piece.json";
it("compares different translations with an installed first elbow", () => {
  const s = read(JSON.stringify(sample.start)),
    r = nearestPiece(s);
  expect(r.rows[0].heldBy).toBe("first");
  expect(r.rows[1].continuous!.miss).toBeCloseTo(0.1029418433, 9);
  expect(r.rows[2].continuous!.cut).toBeCloseTo(7.019, 11);
  expect(r.continuous.parts).toEqual(["tail"]);
  expect(r.tape.miss).toBeCloseTo(0.019, 12);
  expect(nearestPiece(s, 128).tape.miss).toBeCloseTo(0.003375, 11);
  const c = r.rows[2].continuous!.replay.commands[0];
  expect(placePiece(s, c).pose.tail).toBeCloseTo(6.269, 11);
});
it("matches an independent enumeration of every 1/16 cut on each of three axes", () => {
  for (const p of witnesses) {
    const s = fresh();
    s.pose = {
      ...s.pose,
      ...p,
      angle: p.angle as 45 | 22.5,
      lead: p.trap === null ? null : 1,
      tail: 4,
    };
    const v = replay(p);
    const goal = v
      .slice(0, 3)
      .map((x, j) => x + 4 * v[j + 3] + [0.5, -1, 1.25][j]);
    s.outlet = [...goal, 0, 1, 0];
    const r = nearestPiece(s);
    for (const row of r.rows) {
      let best = Infinity;
      for (
        let i = row.buried * 16 + (row.lowerOpen ? 1 : 0);
        i <= row.max * 16;
        i++
      ) {
        const exposed = i / 16 - row.buried;
        const u = replay(row.part === "pipe" ? { ...p, gap: exposed } : p);
        const tail = row.part === "tail" ? exposed : 4;
        const shift =
          p.trap === null
            ? [0, 0, -exposed]
            : [
                Math.cos((p.trap * Math.PI) / 180) * (exposed - 1),
                Math.sin((p.trap * Math.PI) / 180) * (exposed - 1),
                0,
              ];
        const miss = Math.hypot(
          ...goal.map(
            (g, j) =>
              g - u[j] - tail * u[j + 3] - (row.part === "lead" ? shift[j] : 0),
          ),
        );
        best = Math.min(best, miss);
      }
      for (const mark of row.marks) expect(mark.miss).toBeCloseTo(best, 10);
      expect(row.marks.length).toBeGreaterThan(0);
      if (row.continuous)
        expect(row.continuous.miss).toBeLessThanOrEqual(best + 1e-10);
    }
  }
});
it("returns both tied outlet marks, keeps the direction miss and allows a bare hub", () => {
  const s = fresh();
  s.locks.last = "installed";
  const end = replay(s.pose);
  s.outlet = [
    ...end.slice(0, 3).map((x, i) => x + 3.03125 * end[i + 3]),
    0,
    1,
    0,
  ];
  const r = nearestPiece(s);
  expect(r.rows[2].marks.map((x) => x.cut)).toEqual([3.75, 3.8125]);
  expect(r.keep.degrees).toBeCloseTo(90, 9);
  expect(r.rows[2].continuous!.change).toBeNull();
  expect(r.rows[1].marks).toEqual([]);
});
it("separates a strict limit at the face from a usable cut", () => {
  const s = fresh();
  s.locks.last = "pin";
  s.pose.tail = 2;
  s.outlet = replay(s.pose);
  const r = nearestPiece(s);
  expect(r.continuous.attained).toBe(false);
  expect(r.rows[2].limit?.cut).toBe(0.75);
  expect(r.rows[2].marks[0].cut).toBe(0.8125);
  s.locks.tail = "installed";
  expect(nearestPiece(s).continuous.unchanged).toBe(true);
  expect(() => nearestPiece(fresh())).toThrow();
  expect(() => nearestPiece(s, 0)).toThrow();
});
