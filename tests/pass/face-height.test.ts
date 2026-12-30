import { expect, it } from "vitest";
import { demo } from "../../src/pass/receiver";
import { initial } from "../../src/pass/plumb";
import { levelReturn, lowReturn, defaultLow } from "../../src/pass/low";
import { faceCheck, nominalFaces } from "../../src/pass/face-height";
import { exampleWall } from "../../src/pass/vent";

const site = demo(),
  low = defaultLow(site, exampleWall);
const base = levelReturn(site, { ...initial, source: "print" }, low);
const trial = base.trial,
  v = nominalFaces(trial);
it("converts outside face readings back to the same direct limits", () => {
  for (const source of ["print", "table"] as const) {
    const a = levelReturn(site, { ...initial, source }, low);
    const b = a.trial,
      q = nominalFaces(b);
    const c = faceCheck(b, q);
    expect(c.nominal.trapGap).toBeCloseTo(b.trap, 10);
    expect(c.nominal.hubGap).toBeCloseTo(b.hub, 10);
    if (a.window) {
      expect(c.nominal.window!.lo).toBeCloseTo(a.window.lo, 10);
      expect(c.nominal.window!.hi).toBeCloseTo(a.window.hi, 10);
    } else expect(c.adjustable).toBe("none");
  }
});
it("checks an installed assembly separately from finding a different pitch", () => {
  const b = lowReturn(site, { ...trial.a.settings, pitch: 0.42 }, low);
  const c = faceCheck(b, v);
  expect(c.locked).toBe("none");
  expect(c.adjustable).toBe("all");
  const range = faceCheck(trial, {
    ...v,
    trapError: 1 / 32,
    turnError: 1 / 32,
  });
  expect(range.locked).toBe("some");
  expect(range.adjustable).toBe("some");
  expect(faceCheck(trial, v, 1 / 32).adjustable).toBe("none");
  expect(
    faceCheck(trial, { ...v, trapError: 1 / 128, turnError: 1 / 128 })
      .adjustable,
  ).toBe("all");
});
it("holds both outside readings when comparing drain dimensions", () => {
  const b = levelReturn(site, initial, low).trial;
  expect(faceCheck(b, v).adjustable).toBe("all");
  expect(faceCheck(b, nominalFaces(b)).adjustable).toBe("none");
  const lim = faceCheck(b, v).nominal.trapLimit!;
  expect(faceCheck(b, { ...v, trap: lim + 0.00001 }).adjustable).toBe("none");
  expect(faceCheck(b, { ...v, trap: lim - 0.00001 }).adjustable).toBe("all");
});
it("walks back from both face centers over independent error combinations", () => {
  const c = faceCheck(trial, { ...v, trapError: 0.02, turnError: 0.018 });
  for (let i = 0; i <= 80; i++) {
    const pitch = 0.41 + i * 0.0004;
    const b = lowReturn(site, { ...trial.a.settings, pitch }, low);
    const { q, shoulder } = b.a.base.trial;
    const end = shoulder.clone().addScaledVector(q.u, 0.75);
    const entry = b.stop.clone().addScaledVector(q.u, 0.687);
    const readings = [-0.02, 0, 0.02].flatMap((t) =>
      [-0.018, 0, 0.018].map(
        (h) => 9.25 + end.y >= v.trap + t && -entry.y >= v.turn + h,
      ),
    );
    for (const [lim, match] of [
      [c.worst, readings.every(Boolean)],
      [c.best, readings.some(Boolean)],
    ] as const) {
      expect(
        !!lim.window && pitch >= lim.window.lo && pitch <= lim.window.hi,
      ).toBe(match);
    }
  }
});
it("keeps missing readings and unreachable height bounds explicit", () => {
  expect(() => faceCheck(trial, { ...v, turn: NaN })).toThrow();
  expect(() => faceCheck(trial, { ...v, trapError: -0.1 })).toThrow();
  expect(faceCheck(trial, { ...v, turn: 15 }).nominal.trapLimit).toBeNull();
});
