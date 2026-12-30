import { it, expect } from "vitest";
import { room, visible } from "../../src/triple/exposed";
import { recoverReturn, type Challenge } from "../../src/triple/return-batch";
import a from "./returns/A-inputs.json";
import b from "./returns/B-inputs.json";
const cases = [...a, ...b] as Challenge[];
function sample(key: string) {
  return cases.find((q) => q.id === key)!;
}
it("solves A05 from exactly the same two port frames with more pipe between hubs", () => {
  const q = sample("A05"),
    original = recoverReturn(q).p!;
  expect(visible(original)).toBeCloseTo(0.00256, 5);
  const x = room(q, 0.25);
  expect(x.kind).toBe("changed");
  expect(x.tested[0].status).toBe("excluded");
  expect(x.p!.s.turns).toEqual([60, 22.5, 22.5]);
  expect(x.p!.s.end).toEqual(q.s.end);
  expect(visible(x.p!)).toBeGreaterThanOrEqual(0.25);
  expect(recoverReturn(q).p!.build).toEqual(original.build);
});
it("establishes the requested shortfall only within the original placement window and orders", () => {
  for (const key of ["B26", "B29"]) {
    const q = sample(key);
    const x = room(q, 1 / 16);
    expect(x.kind).toBe("excluded");
    expect(x.tested).toHaveLength(27);
    expect(x.tested.every((t) => t.status === "excluded")).toBe(true);
    expect(x.p).toBeNull();
    expect(visible(x.original)).toBeGreaterThan(0);
    expect(room(q, 1 / 16, 0).kind).toBe("unfinished");
  }
});
it("retains the first fitting order if its visible pipe is already sufficient", () => {
  const q = cases.find(
    (q) => q.group !== "shallow" && visible(recoverReturn(q).p!) >= 0.25,
  )!;
  expect(room(q, 0.25).kind).toBe("kept");
  expect(() => room(q, -1)).toThrow();
});
