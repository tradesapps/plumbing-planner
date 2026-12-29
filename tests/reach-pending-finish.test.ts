import { it, expect } from "vitest";
import d from "../examples/lab-bend.json";
import {
  attachFinish,
  pendingOptions,
  readPending,
} from "../src/reach/pending-finish";
import { finishCut } from "../src/reach/finish";
import { apply, read } from "../src/reach/session";
const doc = attachFinish(JSON.stringify(d.start), d.commands[0]);
const raw = JSON.stringify(doc);
const job = read(raw);
it("saves just the record needed for two independent outlet choices", () => {
  expect(job.pose.tail).toBeNull();
  expect(job.locks.last).toBe("pin");
  expect(readPending(JSON.stringify(job))).toBeNull();
  const r = readPending(raw)!;
  expect(r.plans).toHaveLength(2);
  for (const p of r.plans) {
    expect(p.replay.start).toEqual(job);
    expect(p.replay.commands.length).toBe(1);
    expect(finishCut(job, p.replay.commands[0]).next).toEqual(p.next);
    expect(p.next.pose).toEqual({ ...job.pose, tail: d.start.pose.tail });
    expect(p.next.locks).toEqual(job.locks);
    expect(p.next.outlet).toEqual(job.outlet);
  }
});
it("supports an installed upgrade and leaves it installed", () => {
  const current = apply(job, {
    type: "lock",
    part: "last",
    state: "installed",
  });
  const r = pendingOptions(current, doc.pendingFinish);
  for (const p of r.plans) {
    expect(p.replay.start.locks.last).toBe("installed");
    expect(p.next.locks.last).toBe("installed");
    expect(() =>
      apply(p.next, { type: "place", change: { turn: 60 } }),
    ).toThrow();
  }
});
it("discards unusable metadata without losing the saved assembly", () => {
  for (const override of [
    { pendingFinish: {} },
    {
      pendingFinish: {
        ...doc.pendingFinish,
        request: { ...d.commands[0], strategy: "missing" },
      },
    },
    { locks: { ...job.locks, last: "free" } },
    { locks: { ...job.locks, pipe: "pin" } },
    { pose: { ...job.pose, turn: 60.02 } },
    { pose: { ...job.pose, tail: 1 } },
    { outlet: [0, 0, 0, 1, 0, 0] },
  ]) {
    const raw = JSON.stringify({ ...doc, ...override });
    expect(readPending(raw)).toBeNull();
    expect(read(raw).version).toBe(4);
  }
});
it("puts different pipe lengths on the very same bare pin", () => {
  const original = { ...d.start, pose: { ...d.start.pose, tail: 6.25 } };
  const v = d.start.outlet;
  original.outlet = v.map((n, i) => (i < 3 ? n + (7.5 - 7.019) * v[i + 3] : n));
  const separate = attachFinish(JSON.stringify(original), d.commands[0]);
  const r = readPending(JSON.stringify(separate))!;
  expect(r.plans.map((x) => x.cut)).toEqual([7, 7.5]);
  expect(r.plans[0].replay.start).toEqual(r.plans[1].replay.start);
});
