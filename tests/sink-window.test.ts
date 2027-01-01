import { expect, it } from "vitest";
import { elevationWindows } from "../src/grade";
import { v } from "../src/geom";
import {
  compareMoves,
  toleratesSettingError,
  boreMargins,
  reference,
  sinkWindow,
  stud,
  teeWindow,
} from "../src/sink/window";

it("projects upstream and downstream constraints without pinning a preferred bend", () => {
  const points = [0, 12, 24, 36].map((x) => v(x, 0, 0));
  const s = elevationWindows(points, 0.25, [
    { low: 0, high: 0 },
    { low: -2, high: 0 },
    { low: -1, high: -0.75 },
    { low: -1.25, high: -1.25 },
  ]);
  if (!s.ok) throw Error("Expected a path");
  expect(s.windows).toEqual([
    { low: 0, high: 0 },
    { low: -0.75, high: -0.25 },
    { low: -1, high: -0.75 },
    { low: -1.25, high: -1.25 },
  ]);
  expect(s.points.map((p) => p.y)).toEqual([0, -0.25, -0.75, -1.25]);
  expect(points.every((p) => p.y === 0)).toBe(true);
});
it("keeps the tee fixed and distinguishes a movable entry from a fixed one", () => {
  const loose = sinkWindow(reference);
  expect(loose.lowerTee).toBe(0.75);
  expect(loose.band).toBeNull();
  expect(
    sinkWindow({ ...reference, entry: { low: 3, high: 3 } }).lowerTee,
  ).toBe(3);
  expect(sinkWindow({ ...reference, tee: 1.25 }).full).toEqual({
    low: 0.75,
    high: 0.75,
  });
  expect(sinkWindow({ ...reference, tee: 2 }).full).toEqual({
    low: 0.75,
    high: 1.5,
  });
  expect(sinkWindow({ ...reference, start: 3 }).lowerTee).toBeNull();
});
it("an endpoint error cannot be spent as a move", () => {
  expect(sinkWindow({ ...reference, tee: 1.25, error: 1 / 16 }).lowerTee).toBe(
    0.125,
  );
  expect(sinkWindow({ ...reference, tee: 1.375, error: 1 / 16 }).full).toEqual({
    low: 0.8125,
    high: 0.8125,
  });
});
it("includes both bore faces and separates a pipe fit from extra clearance", () => {
  const s = { ...reference, tee: 1.5, bore: 1.25 };
  const q = sinkWindow(s);
  expect(q.full).not.toBeNull();
  expect(q.physical!.low).toBeLessThan(q.full!.low);
  const edge = q.full!.low;
  expect(boreMargins(s, edge, stud.allowance).top).toBeCloseTo(0, 11);
  expect(boreMargins(s, edge - 0.00001, stud.allowance).top).toBeLessThan(0);
  const measured = sinkWindow({ ...s, error: 1 / 32 });
  expect(measured.physical).not.toBeNull();
  expect(measured.full).toBeNull();
  expect(sinkWindow({ ...s, error: 1 / 16 }).physical).toBeNull();
});
it("a fixed bore can turn extra fall into a conflict", () => {
  expect(
    sinkWindow({ ...reference, tee: 1.5, bore: 1.25 }).physical,
  ).not.toBeNull();
  const far = sinkWindow({ ...reference, tee: 2, bore: 1.25 });
  expect(far.band).not.toBeNull();
  expect(far.physical).toBeNull();
});
it("bounds the tee move on both sides and retests a tape mark", () => {
  const s = { ...reference, bore: 1.25 };
  const w = teeWindow(s, 3, "full")!;
  expect(w.low).toBeCloseTo(0.9658447, 5);
  expect(w.mark).toBe(1);
  expect(w.high).toBeLessThan(1.5);
  for (const x of [w.low, w.mark!, w.high]) {
    expect(sinkWindow({ ...s, tee: s.tee + x }).full).not.toBeNull();
  }
  for (const x of [w.low - 0.000001, w.high + 0.000001]) {
    expect(sinkWindow({ ...s, tee: s.tee + x }).full).toBeNull();
  }
  expect(teeWindow({ ...s, error: 1 / 32 }, 3, "full")).toBeNull();
  expect(teeWindow({ ...s, error: 1 / 32 }, 3, "physical")!.mark).toBe(1);
});
it("does not offer extra tee travel when the front arm is blocked", () => {
  expect(
    teeWindow({ ...reference, entry: { low: 0, high: 0.625 } }, 3, "physical"),
  ).toBeNull();
  expect(teeWindow(reference, 0.7499, "full")).toBeNull();
  expect(
    teeWindow({ ...reference, entry: { low: 3, high: 3 } }, 3, "full"),
  ).toEqual({ low: 3, high: 3, mark: 3 });
});
it("does not substitute an off-mark entry for a verified pair of tape marks", () => {
  const s = { ...reference, bore: 1.25, error: 1 / 64 };
  const c = compareMoves(s, "full");
  expect(c.travel!.mark).toBe(1);
  expect(c.pairs).toEqual([
    { move: 1.0625, depth: 0.9375 },
    { move: 1.125, depth: 0.875 },
  ]);
  expect(compareMoves({ ...s, error: 1 / 32 }, "physical").pairs).toHaveLength(
    10,
  );
});
it("finds the narrow physical window between tee marks and preserves the shortfall", () => {
  const s = { ...reference, bore: 1.25, error: 1 / 16 };
  const c = compareMoves(s, "physical");
  expect(c.pairs).toEqual([]);
  expect(c.travel!.mark).toBeNull();
  const { move, depth } = c.exact!;
  const trial = sinkWindow({
    ...s,
    tee: s.tee + move,
    entry: { low: depth, high: depth },
  });
  expect(trial.physical).not.toBeNull();
  expect(trial.full).toBeNull();
  expect(compareMoves(s, "full").exact).toBeNull();
});
it("separates setting error from survey error at both loose ends", () => {
  const s = { ...reference, bore: 1.25 };
  const choices = compareMoves(s, "full");
  expect(choices.pairs).toHaveLength(7);
  const keep = choices.pairs.filter((p) => toleratesSettingError(s, p, "full"));
  expect(keep).toHaveLength(3);
  expect(keep[0]).toEqual({ move: 1.0625, depth: 0.9375 });
  const surveyed = { ...s, error: 1 / 64 };
  expect(
    compareMoves(surveyed, "full").pairs.filter((p) =>
      toleratesSettingError(surveyed, p, "full"),
    ),
  ).toEqual([]);
  const narrow = { ...s, error: 1 / 16 };
  expect(
    toleratesSettingError(
      narrow,
      compareMoves(narrow, "physical").exact!,
      "physical",
    ),
  ).toBe(false);
});
