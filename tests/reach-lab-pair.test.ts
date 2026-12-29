import { it, expect } from "vitest";
import sample from "../examples/lab-pair.json";
import { replay } from "./reach/reference";
import { placeOutlet } from "../src/reach/outlet-proposal";
import { labPair, advancePair, loadPair } from "../src/reach/lab-pair";
const raw = JSON.stringify(sample.start),
  q = sample.commands[0];
it.each([22.5, 45] as const)(
  "keeps off-grid lengths and independently checks both ends at %s",
  (angle) => {
    const pose = { ...sample.start.pose, angle, tail: 5.021, gap: 3.029 };
    const b = replay({ ...pose, turn: 47 });
    const goal = [
      ...b.slice(0, 3).map((v, i) => v + pose.tail * b[i + 3]),
      ...b.slice(3),
    ];
    for (const pipe of ["free", "installed", "pin"]) {
      const source = JSON.stringify({
        ...sample.start,
        pose,
        locks: { ...sample.start.locks, pipe },
        outlet: goal,
      });
      for (const error of [0, 0.01]) {
        const bounds = {
          ...q,
          tolerance: error ? 0.05 : 0,
          degrees: error ? 1 : 0,
          errors: { connector: error, outlet: error, turn: error ? 0.2 : 0 },
        };
        const p = labPair(source, bounds);
        expect(p.plan).toMatchObject({ keepConnector: true, keepOutlet: true });
        expect(p.steps.commands).toEqual([]);
        expect(p.accepted.locks.pipe).toBe(pipe);
        const a = advancePair(p, source),
          z = advancePair(a, source);
        expect(z.steps.commands.reduce(placeOutlet, z.steps.start)).toEqual(
          z.accepted,
        );
        expect(a.accepted.pose.gap).toBe(pose.gap);
        expect(z.accepted.pose.tail).toBe(pose.tail);
        expect(z.accepted.locks.pipe).toBe(pipe === "free" ? "pin" : pipe);
        for (const [i, state] of [a, z].entries()) {
          const p = state.accepted.pose;
          expect(p.trap).toBe(pose.trap);
          expect(p.roll).toBe(pose.roll);
          for (const dc of [-error, error])
            for (const dl of [-error, error])
              for (const dt of [-bounds.errors.turn, bounds.errors.turn]) {
                const v = replay({ ...p, gap: p.gap + dc, turn: p.turn + dt });
                const xyz = v
                  .slice(0, 3)
                  .map((x, j) => x + (p.tail! + dl) * v[j + 3]);
                expect(
                  Math.hypot(...xyz.map((x, j) => x - state.ends[i].point[j])),
                ).toBeLessThanOrEqual(bounds.tolerance + 1e-10);
                expect(
                  v
                    .slice(3)
                    .reduce((d, x, k) => d + x * state.ends[i].axis[k], 0),
                ).toBeGreaterThanOrEqual(
                  Math.cos((bounds.degrees * Math.PI) / 180) - 1e-11,
                );
                expect(-12 * v[5]).toBeGreaterThan(bounds.minimumFall);
              }
        }
      }
    }
  },
);
it("retains the connector even when B needs another outlet", () => {
  const p = labPair(raw, q);
  expect(p.plan!.outlets).toEqual([5.75, 7.03125]);
  expect(p.plan!.sameOutlet).toBe(false);
  const a = advancePair(p, raw);
  expect(a.steps.commands).toHaveLength(1);
  expect(() => advancePair(a, null)).toThrow(/changed/);
  expect(() =>
    advancePair(
      a,
      JSON.stringify({
        ...sample.start,
        pose: { ...sample.start.pose, turn: 7 },
      }),
    ),
  ).toThrow(/changed/);
  expect(a.accepted.locks.pipe).toBe("pin");
  expect(a.accepted.pose.tail).toBe(5);
});
it("identifies unsupported inputs and preserves an unreachable job", () => {
  const encode = (obj: object) => JSON.stringify({ ...sample.start, ...obj });
  expect(() => loadPair(null)).toThrow(/Save/);
  expect(() => loadPair(encode({ outlet: undefined }))).toThrow(/Remember/);
  expect(() =>
    loadPair(encode({ locks: { ...sample.start.locks, last: "installed" } })),
  ).toThrow(/loose/);
  const bad = encode({ outlet: [100, 100, 100, 1, 0, 0] });
  const p = labPair(bad, q);
  expect(p.plan).toBeNull();
  expect(p.accepted.outlet).toEqual(JSON.parse(bad).outlet);
  expect(() => advancePair(p, bad)).toThrow();
  expect(() => labPair(bad, q, 1)).toThrow();
});
