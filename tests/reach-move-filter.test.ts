import { expect, it } from "vitest";
import { chooseMovement } from "../src/reach/move-filter";
import { nearestMark } from "../src/reach/nearest-mark";
import { nearestFree } from "../src/reach/nearest-free";
import { labPair } from "../src/reach/lab-pair";
import sample from "../examples/lab-pair.json";
function options(shift: number[]) {
  const a = labPair(JSON.stringify(sample.start), sample.commands[0], 1);
  const marks = [16, 32, 64, 128].map((d) =>
    nearestMark(a.accepted, a.limits, shift, d),
  );
  const free = nearestFree(a.accepted, a.limits, shift);
  return [marks[0].same, ...marks, free].map((r, i) => ({
    key: ["keep", "16", "32", "64", "128", "custom"][i],
    label: "",
    distance: r.best?.distance ?? null,
    status: r.status,
    lower: "lower" in r ? r.lower : null,
  }));
}
it("uses the preferred witnessed option inside the cap without rounded comparisons", () => {
  const choices = options([0.25, 0, 0]);
  for (const [cap, k] of [
    [null, "keep"],
    [1 / 32, "16"],
    [1 / 64, "32"],
    [0.01266, "custom"],
  ] as const)
    expect(chooseMovement(choices, cap).pick?.key).toBe(k);
  const d = choices[1].distance!;
  expect(chooseMovement(choices, d).pick?.key).toBe("16");
  expect(chooseMovement(choices, d - 1e-14).pick?.key).toBe("32");
  expect(chooseMovement(choices, 1 / 64).saving).toBeLessThan(0.000063);
  expect(chooseMovement(choices, 0).excluded).toBe(true);
  expect(chooseMovement(choices, 0.0126502)).toMatchObject({
    pick: null,
    excluded: false,
  });
  expect(chooseMovement(options([-1.25, -0.33, 0.12]), 0).pick?.key).toBe("64");
});
it("keeps incomplete alternatives distinct from proof and rejects invalid caps", () => {
  expect(chooseMovement([], 0).excluded).toBe(false);
  expect(
    chooseMovement(
      [
        {
          label: "",
          key: "custom",
          status: "budget exhausted",
          lower: 0,
          distance: null,
        },
      ],
      1,
    ).excluded,
  ).toBe(false);
  for (const cap of [-1, NaN, Infinity])
    expect(() => chooseMovement([], cap)).toThrow();
});
