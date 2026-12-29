import { expect, it } from "vitest";
import { aim } from "../src/reach/aim";
import { pairAt, pairMap, choosePair } from "../src/reach/pair-map";
import { apply, fresh, remember } from "../src/reach/session";
import { targetFrom } from "../src/reach/solve";
import { replay, witnesses } from "./reach/reference";

function planted(i = 8) {
  const p = {
    ...witnesses[i],
    roll: -18.97515448368597,
    turn: 91.21949755184448,
  };
  const e = replay(p);
  const t = targetFrom(e.map((x, j) => (j < 3 ? x + 4 * e[j + 3] : x)));
  const s = remember(fresh(), t);
  s.pose = {
    ...p,
    angle: p.angle as 45 | 22.5,
    lead: p.trap === null ? null : 1,
    tail: 4,
    roll: 0,
    turn: 0,
  };
  if (p.trap !== null) s.locks.trap = "pin";
  return { p, s, t };
}
for (const [i, w] of witnesses.entries())
  it("retains the independent off-grid pair " + i, () => {
    const { s, t, p } = planted(i);
    const r = pairMap(s, t, 0, 0, 15);
    expect(aim(s, t).choices).toHaveLength(0);
    expect(r.coverage).toBe("sampled · unresolved");
    expect(r.hits).toBe(0);
    expect(r.tested).toBe(24);
    expect(r.exact!.roll).toBeCloseTo(p.roll, 8);
    expect(r.exact!.turn).toBeCloseTo(p.turn, 8);
    const result = choosePair(s, t, r.exact!.roll, 0, 0, 1);
    const changed = apply(s, { type: "place", change: result.pose });
    expect(changed.outlet).toEqual(s.outlet);
    expect(changed.locks).toEqual(s.locks);
    expect(changed.pose.gap).toBe(w.gap);
    expect(changed.pose.trap).toBe(w.trap);
    const e = replay(changed.pose);
    for (let j = 0; j < 3; j++) {
      expect(e[j] + 4 * e[j + 3]).toBeCloseTo(t.point.getComponent(j), 9);
      expect(e[j + 3]).toBeCloseTo(t.axis.getComponent(j), 9);
    }
  });
it("shows conditional windows, checks arbitrary angles and rejects misses", () => {
  const { s, t, p } = planted();
  const r = pairMap(s, t);
  expect(r.rows.length).toBeGreaterThan(12);
  const roll = p.roll + 0.13;
  const rc = pairAt(s, t, roll);
  expect(rc.choices.length).toBe(1);
  for (const x of rc.choices[0].span) {
    const trial = choosePair(s, t, roll, undefined, undefined, 1, x);
    const end = replay(trial.pose);
    expect(
      Math.hypot(
        ...[0, 1, 2].map(
          (j) => end[j] + 4 * end[j + 3] - t.point.getComponent(j),
        ),
      ),
    ).toBeLessThan(0.06250001);
  }
  expect(() => choosePair(s, t, roll, 0.0625, 1, 1, 0)).toThrow();
  expect(() => pairAt(s, t, NaN)).toThrow();
  expect(() => pairMap(s, t, 0, 0, 0)).toThrow();
  s.pose.gap += 0.001;
  expect(pairMap(s, t, 0, 0).exact).toBeUndefined();
});
it("honors installed connectors, pinned first elbows and fixed second joints", () => {
  const { s, t, p } = planted();
  s.locks.first = "pin";
  expect(pairMap(s, t).rows).toHaveLength(0);
  expect(() => pairAt(s, t, p.roll)).toThrow();
  s.pose.roll = p.roll;
  s.locks.pipe = "installed";
  const r = pairMap(s, t);
  expect(r.rows).toHaveLength(1);
  expect(r.exact!.roll).toBe(p.roll);
  expect(r.exact!.gap).toBe(p.gap);
  s.locks.last = "pin";
  expect(pairMap(s, t).coverage).toBe("locked");
  expect(pairMap(s, t).rows).toHaveLength(0);
});
it("retains both sides of the second seam and wraps first roll samples", () => {
  const { s, p } = planted();
  const e = replay({ ...p, roll: 179.99, turn: 179.95 });
  const t = targetFrom(e.map((x, j) => (j < 3 ? x + 4 * e[j + 3] : x)));
  const r = pairMap(s, t);
  expect(r.rows[0].roll).toBeLessThan(-179);
  expect(r.rows.at(-1)!.roll).toBeGreaterThan(179);
  expect(pairAt(s, t, 179.99).choices).toHaveLength(2);
});
