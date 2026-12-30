import { expect, it } from "vitest";
import { section, matching, layout, held } from "../../src/stack/section";
import { dimensions } from "../../src/stack/parts";
import { split, replaySplit, validSplit } from "../../src/stack/access";
import {
  reference,
  holes,
  stations,
  shell,
  half,
  bodyMargin,
  radius,
} from "../../src/stack/studs";
const trial = layout(section, { source: "print", pitch: matching });
it("uses both faces and the inclined pipe silhouette for each fixed stud", () => {
  const results = holes(trial, reference);
  for (const o of results) {
    const offset = Math.max(
      ...[-half, half].map((dx) => Math.abs(o.y + dx / 48 - o.center)),
    );
    expect(o.physical).toBeCloseTo(
      reference.diameter / 2 - offset - radius / Math.cos(Math.atan(1 / 48)),
      11,
    );
    expect(o.status).toBe("free");
  }
  expect(holes(trial, { ...reference, shift: 0.0625 })[1].status).toBe(
    "allowance",
  );
  expect(holes(trial, { ...reference, shift: 0.125 })[1].status).toBe("wood");
});
it("closes a five-cut arm from both directions while holding the link", () => {
  for (const source of ["print", "revit"] as const)
    for (const grade of [0.25, 0.375, 0.5]) {
      const c = layout(section, {
        source,
        pitch: { ...matching, washer: grade, trap: grade },
      });
      for (const connector of [1.5, 2, 3.25]) {
        const band = stations(c, connector, 7);
        expect(band.empty).toBe(false);
        const positions = [band.min, (band.min + band.max) / 2, band.max].map(
          (x) => split(c, x, connector, 7),
        );
        for (const r of positions) {
          expect(validSplit(r)).toBe(true);
          const check = replaySplit(c, r);
          expect(check.error).toBeLessThan(1e-9);
          expect(check.offPlumb).toBeCloseTo(
            8.5 * Math.sin(Math.atan(grade / 12)),
            10,
          );
          expect(check.offPlumb).toBeCloseTo(band.drift, 10);
          expect(r.diagonal.length).toBeCloseTo(connector, 10);
        }
        expect(held(positions[0].downstream, positions[2].downstream)).toBe(
          false,
        );
        expect(held(c.cuts.link, layout(section, c.parts).cuts.link)).toBe(
          true,
        );
      }
    }
});
it("recovers the station limits against two independent bay faces", () => {
  const band = stations(trial, 2, 7);
  const r = split(trial, band.min, 2, 7),
    s = split(trial, band.max, 2, 7);
  expect(r.elbow.x - shell).toBeCloseTo(12 + half, 10);
  expect(
    s.downstream.a.x + dimensions("print").socket * trial.axes.left.x + shell,
  ).toBeCloseTo(28 - half, 10);
  expect(stations(trial, 1, 7).empty).toBe(true);
  expect(stations(trial, 15, 7).empty).toBe(true);
  expect(bodyMargin(trial)).toBeGreaterThan(0);
  expect(
    bodyMargin(layout({ ...section, stackX: 32 }, trial.parts)),
  ).toBeLessThan(0);
});
it("rejects a tampered diagonal even when stack cuts are untouched", () => {
  const r = split(trial, 22, 2, 7);
  r.diagonal.length += 1 / 32;
  expect(replaySplit(trial, r).error).toBeCloseTo(1 / 32, 10);
});
