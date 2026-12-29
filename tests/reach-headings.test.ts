import { expect, it } from "vitest";
import { headings } from "../src/reach/headings";
import { targetFrom } from "../src/reach/solve";
import { apply, fresh, read } from "../src/reach/session";
import { replay } from "./reach/reference";
import example from "../examples/headings.json";
import type { Pose } from "../src/reach/model";

const start = apply(fresh(), { type: "place", change: { trap: 0 } });
const xs = example.commands[1].target!;
const target = targetFrom(xs);
function walk(p: Pose) {
  const dir = [
    Math.cos((p.trap! * Math.PI) / 180),
    Math.sin((p.trap! * Math.PI) / 180),
    0,
  ];
  const end = replay(p);
  return end.map((n, i) =>
    i < 3 ? n + (p.lead! - 1) * dir[i] + end[i + 3] * p.tail! : n,
  );
}
it("ranks a fixed outlet, then independently walks every returned cut", () => {
  const before = JSON.stringify(start);
  const r = headings(start, target);
  expect(r.coverage).toBe("sampled");
  expect(r.tested).toBeGreaterThanOrEqual(360);
  expect(r.choices.length).toBeGreaterThan(10);
  expect(new Set(r.choices.map((c) => c.angle)).size).toBe(2);
  for (const [i, c] of r.choices.entries()) {
    const actual = walk({
      ...c.pose,
      lead: c.leadCut! - 1.5,
      gap: c.connectorCut - 1.5,
      tail: c.tailCut - 0.75,
    });
    actual.forEach((v, j) => expect(v).toBeCloseTo(xs[j], 7));
    if (i) expect(c.margin).toBeLessThanOrEqual(r.choices[i - 1].margin);
  }
  expect(JSON.stringify(start)).toBe(before);
  expect(
    r.choices.some(
      (c) =>
        c.angle === 45 &&
        c.pose.trap === 0 &&
        Math.abs(c.pose.roll - 30) < 1e-7,
    ),
  ).toBe(true);
});
for (const [angle, turn, roll] of [
  [45, 0, 90],
  [45, 180, 0],
  [22.5, 180, 50],
  [45, 180, 90],
] as const) {
  it(
    "includes isolated " +
      angle +
      "/" +
      turn +
      "/" +
      roll +
      " headings between coarse samples",
    () => {
      const p = { angle, turn, roll, lead: 4, tail: 5, gap: 3, trap: 17.375 };
      const t = targetFrom(walk(p));
      const r = headings(start, t, 30);
      const found = r.choices.find(
        (c) => c.angle === angle && Math.abs(c.pose.trap! - 17.375) < 1e-7,
      );
      expect(found).toBeDefined();
      walk(found!.pose).forEach((x, i) => expect(x).toBeCloseTo(walk(p)[i], 7));
    },
  );
}
it("constrains all pin and installed states, including saved downstream locks", () => {
  const pose = headings(start, target).choices[0].pose;
  const s = apply(start, { type: "place", change: pose });
  for (const part of [
    "trap",
    "lead",
    "first",
    "pipe",
    "last",
    "tail",
  ] as const) {
    const pin = read(
      JSON.stringify(apply(s, { type: "lock", part, state: "installed" })),
    );
    const r = headings(pin, target);
    expect(r).toMatchObject({ coverage: "locked", tested: 1 });
    expect(r.choices.length).toBeGreaterThan(0);
    for (const c of r.choices) {
      expect(c.pose.trap).toBe(pose.trap);
      expect(() => apply(pin, { type: "place", change: c.pose })).not.toThrow();
    }
  }
});
it("reports a missed sample without asserting infeasibility", () => {
  const r = headings(start, targetFrom([400, 0, 0, 1, 0, 0]), 10);
  expect(r).toMatchObject({ choices: [], coverage: "sampled" });
  expect(() => headings(start, target, 0)).toThrow();
  expect(() => headings(fresh(), target)).toThrow();
});
