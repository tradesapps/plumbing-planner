import { it, expect } from "vitest";
import { fresh, apply } from "../src/reach/session";
import { envelope } from "../src/reach/envelope";
import { outletGuide } from "../src/reach/outlet-guide";
import { replay } from "./reach/reference";
import { Vector3 } from "three";
for (const angle of [45, 22.5] as const) {
  it("keeps all guide vertices on the reachable set at " + angle, () => {
    const s = apply(fresh(), {
      type: "place",
      change: {
        angle,
        trap: 179.1,
        lead: 1,
        gap: 2.75,
        roll: 12.73,
        turn: -77,
      },
    });
    for (const mode of ["volume", "band", "circle"]) {
      if (mode === "band") s.locks.trap = "installed";
      if (mode === "circle") s.locks.first = "pin";
      const snapshot = JSON.stringify(s),
        g = outletGuide(s);
      expect(g.mode).toBe(mode);
      expect(JSON.stringify(s)).toEqual(snapshot);
      let max = 0,
        count = 0;
      for (const curve of g.curves) {
        if (mode !== "band" || curve.length > 50)
          expect(curve[0].distanceTo(curve.at(-1)!)).toBeLessThan(1e-7);
        for (const pt of curve) {
          const found = envelope(s, pt.toArray());
          if (!found.options.length)
            throw Error(mode + " " + found.status + " " + pt.toArray());
          const p = found.options[0].pose;
          if (
            p.gap !== s.pose.gap ||
            p.lead !== 1 ||
            p.tail !== null ||
            p.angle !== angle ||
            (mode !== "volume" && p.trap !== s.pose.trap) ||
            (mode === "circle" && p.roll !== s.pose.roll)
          )
            throw Error("moved fixed part");
          max = Math.max(
            max,
            pt.distanceTo(new Vector3(...replay(p).slice(0, 3))),
          );
          count++;
        }
      }
      console.log({ angle, mode, count, max });
      expect(max).toBeLessThan(1e-7);
      if (mode === "volume") {
        const r = Math.max(
          ...g.curves.flat().map((pt) => Math.hypot(pt.x, pt.y)),
        );
        const pose = { ...s.pose, trap: 0, turn: 0, roll: 90 };
        const [x, y] = replay(pose);
        expect(r).toBeCloseTo(Math.hypot(x, y), 9);
      }
    }
    s.locks.last = "pin";
    expect(() => outletGuide(s)).toThrow();
  });
}
it("collapses a false split at a parallel 22.5 degree exit and preserves a pinned first roll", () => {
  const s = apply(fresh(), {
    type: "place",
    change: {
      angle: 22.5,
      trap: 179.1,
      lead: 1,
      gap: 2.75,
      roll: 12.73,
      turn: 0,
    },
  });
  const point = replay(s.pose).slice(0, 3);
  s.locks.trap = "pin";
  expect(envelope(s, point).options).toHaveLength(1);
  s.locks.first = "pin";
  for (const turn of [0, -0.00002, 0.00002, 179.99999]) {
    const xyz = replay({ ...s.pose, turn }).slice(0, 3);
    const paths = envelope(s, xyz).options;
    expect(paths).toHaveLength(1);
    expect(paths[0].pose.turn).toBeCloseTo(turn, 8);
    expect(paths[0].pose.roll).toBe(s.pose.roll);
  }
});
