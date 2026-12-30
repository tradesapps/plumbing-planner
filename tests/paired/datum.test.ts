import { expect, it } from "vitest";
import { compareStops } from "../../src/paired/datum";
import { pin } from "../../src/paired/assembly";
import {
  solve,
  select,
  settings,
  examples,
  serialize,
  restore,
} from "../../src/paired/trial";
import { original } from "../../src/paired/search";
import data from "../../src/paired/bim.json";

it("identifies manufacturer, family revision and size for the five lookups", () => {
  for (const v of Object.values(data)) {
    expect(v.manufacturer).toBe("Charlotte Pipe and Foundry");
    expect(v.sha256).toMatch(/^[0-9a-f]{64}$/);
    expect(v.url).toMatch(/^https:\/\/charlottepipe\.archbase\.io\/products\//);
  }
  expect(data[401].size).toBe("2x2x1.5");
  expect(data[601].size).toBe("3x3x2");
  for (const id of [300, 304, 321] as const) expect(data[id].row.ND).toBe(2);
  expect(data[300].row["Hub Length"]).toBe(1.375);
});

it("checks each stop independently and distinguishes rigid translation from recutting", () => {
  const trial = solve({ ...settings, site: original });
  const { r } = select(trial)!;
  const held = [pin(r, "bridge"), pin(r, "A.middle"), pin(r, "A.arm")];
  const before = JSON.stringify(r.cuts);
  const comparison = compareStops(r, held);
  expect(comparison.heldConflicts).toEqual(["A.arm", "bridge"]);
  expect(comparison.changed).toBe(10);
  expect(comparison.shifted).toBe(11);
  expect(comparison.rows).toHaveLength(17);
  const find = (k: string) => comparison.rows.find((q) => q.id === k)!;
  const bridge = find("bridge");
  expect(bridge.delta).toBe(0);
  expect(bridge.first).toBeCloseTo(0.005, 11);
  expect(bridge.last).toBeCloseTo(0.005, 11);
  expect(bridge.alternate.a.distanceTo(r.A.model.centers.J)).toBeCloseTo(
    0.88,
    11,
  );
  expect(bridge.alternate.z.distanceTo(r.B.model.centers.J)).toBeCloseTo(
    4.12,
    11,
  );
  expect(find("B.branch").delta).toBeCloseTo(7 / 24, 10);
  expect(find("A.arm").delta).toBeCloseTo(1.09375 - (3.125 - 17 / 9), 10);
  expect(find("A.arm").gap - find("A.arm").stressGap).toBeCloseTo(0.625, 11);
  expect(find("A.wall").delta).toBeCloseTo(1.9375 - 17 / 9, 10);
  expect(find("B.vent").delta).toBeCloseTo(-0.0125, 10);
  for (const q of comparison.rows)
    expect(q.alternate.a.distanceTo(q.alternate.z)).toBeCloseTo(
      q.cut + q.delta,
      10,
    );
  expect(JSON.stringify(r.cuts)).toEqual(before);
  held[0].a.x += 0.01;
  expect(() => compareStops(r, held)).toThrow();
});
it("uses only the straight legs for direct pairs and recomputes saved comparisons", () => {
  const trial = solve({ ...settings, site: examples.narrow.site });
  const data = serialize(trial);
  expect(data.comparison?.rows).toHaveLength(15);
  data.comparison!.changed = 0;
  const { t, index } = restore(data);
  expect(serialize(t, index).comparison!.changed).toBe(10);
});
it("keeps a near miss a near miss even if the alternate stock could be cut", () => {
  const trial = solve({ ...settings, site: examples.near.site });
  const { r } = select(trial)!;
  expect(compareStops(r).negative).toHaveLength(0);
  expect(r.status).toBe("reserve");
  expect(trial.query.answer).toBe("allowance-blocks-patterns");
});
