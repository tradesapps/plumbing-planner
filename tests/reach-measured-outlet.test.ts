import { it, expect } from "vitest";
import d from "../examples/measured-outlet.json";
import same from "../examples/resume-bend.json";
import { read } from "../src/reach/session";
import { finishCut } from "../src/reach/finish";
import { readPending } from "../src/reach/pending-finish";
import { measuredOutlet } from "../src/reach/measured-outlet";
import { replay } from "./reach/reference";
const raw = JSON.stringify(d.start),
  s = read(raw),
  pending = readPending(raw)!.pending;
const measure = (cut: number) => measuredOutlet(s, pending, cut);
it("uses the entire measured cut and supplies a command only for a fit", () => {
  const r = measure(7);
  expect(r.common).toBeNull();
  expect(r.options[1].difference).toBeCloseTo(-0.49387980868, 9);
  expect(r.options[1].plan).toBeNull();
  const a = r.options[0].plan!,
    b = measure(7.5).options[1].plan!;
  expect(a.shown).toBe(6.25);
  expect(b.shown).toBe(6.75);
  const v = replay(s.pose);
  for (const p of [a, b]) {
    expect(p.next.locks).toEqual(s.locks);
    expect(p.next.pose.turn).toBe(s.pose.turn);
    expect(finishCut(s, p.replay.commands[0]).next).toEqual(p.next);
    for (let i = 0; i < 3; i++) {
      expect(p.face[i]).toBeCloseTo(v[i], 10);
      expect(p.stop[i]).toBeCloseTo(v[i] - 0.75 * v[i + 3], 10);
      expect(p.tip[i]).toBeCloseTo(v[i] + p.shown * v[i + 3], 10);
      expect(b.tip[i] - a.tip[i]).toBeCloseTo(0.5 * v[i + 3], 10);
    }
  }
});
it("distinguishes the boundary, shortfall, excess and inside the hub", () => {
  const r = measure(7);
  for (const [i, o] of r.options.entries()) {
    const [lo, hi] = o.range;
    for (const x of [lo, hi]) expect(measure(x).options[i].plan).not.toBeNull();
    expect(measure(lo - 1e-7).options[i].state).toBe("short");
    expect(measure(hi + 1e-7).options[i].state).toBe("long");
    expect(measure(hi + 1e-7).options[i].plan).toBeNull();
    expect(measure(0.75).options[i].state).toBe("inside hub");
  }
  expect(() => measure(NaN)).toThrow();
  expect(() => measure(0)).toThrow();
  expect(() =>
    measuredOutlet({ ...s, pose: { ...s.pose, turn: 65 } }, pending, 7),
  ).toThrow();
});
it("keeps an exact existing piece between tape marks", () => {
  const raw = JSON.stringify(same.start);
  const r = measuredOutlet(read(raw), readPending(raw)!.pending, 7.019);
  expect(r.common![0]).toBeLessThan(r.cut);
  expect(r.common![1]).toBeGreaterThan(r.cut);
  expect(r.options.map((x) => x.plan?.shown)).toEqual([6.269, 6.269]);
});
