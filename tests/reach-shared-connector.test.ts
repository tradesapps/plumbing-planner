import { it, expect } from "vitest";
import { pinStart, replayWalk } from "../src/reach/pin-walk";
import { sharedConnector } from "../src/reach/shared-connector";
import { placeOutlet } from "../src/reach/outlet-proposal";
import { replay } from "./reach/reference";
import doc from "../examples/shared-connector.json";
const r = doc.commands[0],
  e = r.errors,
  ends = r.ends;
it("preserves both targets with one cut where pinning the original piece blocks B", () => {
  const s = pinStart(),
    p = replayWalk([1]).s;
  const blocked = sharedConnector(p, ends, r, e);
  expect(blocked.failure).toBe("Held connector misses B");
  expect(blocked.plan).toBeNull();
  const a = sharedConnector(s, ends, r, e);
  const b = sharedConnector(s, [...ends].reverse(), r, e);
  expect(a.span).toEqual(b.span);
  expect(a.plan!.connector).toBe(4.5625);
  expect(a.plan!.choices.map((x) => x.outlet)).toEqual([5.75, 7.03125]);
  expect(b.plan!.choices.map((x) => x.outlet)).toEqual([7.03125, 5.75]);
  const pinned = placeOutlet(s, a.plan!.replay.commands[0]);
  expect(pinned.locks.pipe).toBe("pin");
  for (const pipe of ["pin", "installed"] as const) {
    const job = { ...pinned, locks: { ...pinned.locks, pipe } };
    const copy = JSON.stringify(job);
    const x = sharedConnector(job, ends, r, e);
    expect(x.span).toEqual([4.5625, 4.5625]);
    const result = x.plan!.replay.commands.reduce(placeOutlet, job);
    expect(result.locks).toEqual(job.locks);
    expect(result.pose.gap).toBe(job.pose.gap);
    expect(JSON.stringify(job)).toBe(copy);
  }
  expect(s.locks.pipe).toBe("free");
});
it.each([45, 22.5] as const)(
  "covers two independent plants and every saw corner at %s",
  (angle) => {
    const start = pinStart(),
      s = { ...start, pose: { ...start.pose, angle } };
    function end(link: number, tail: number, turn: number) {
      const v = replay({ ...s.pose, turn, gap: link - 1.5 });
      return {
        point: v.slice(0, 3).map((n, i) => n + v[i + 3] * tail),
        axis: v.slice(3),
      };
    }
    const goals = [end(4.28, 4.1, 37), end(4.28, 5.7, 74)];
    const bounds = { ...r, tolerance: 0.055 };
    const x = sharedConnector(s, goals, bounds, e);
    expect(x.span![0]).toBeLessThanOrEqual(4.28);
    expect(x.span![1]).toBeGreaterThanOrEqual(4.28);
    let state = s;
    for (const [i, cmd] of x.plan!.replay.commands.entries()) {
      state = placeOutlet(state, cmd);
      expect(state.locks.pipe).toBe("pin");
      expect(state.locks.first).toBe("installed");
      for (const dc of [-0.01, 0.01])
        for (const dl of [-0.01, 0.01])
          for (const dt of [-0.25, 0.25]) {
            const hit = end(
              state.pose.gap + 1.5 + dc,
              state.pose.tail! + dl,
              state.pose.turn + dt,
            );
            expect(
              Math.hypot(...hit.point.map((v, j) => v - goals[i].point[j])),
            ).toBeLessThanOrEqual(bounds.tolerance);
            expect(
              Math.hypot(...hit.axis.map((v, j) => v - goals[i].axis[j])),
            ).toBeLessThan(2 * Math.sin(Math.PI / 360));
          }
    }
    const separate = sharedConnector(s, [goals[0], end(6, 5.7, 74)], bounds, e);
    expect(separate.windows.every((w) => w.span)).toBe(true);
    expect(separate.failure).toContain("disjoint");
    expect(separate.plan).toBeNull();
  },
);
import { sharedWalk } from "../src/reach/shared-walk";
it("keeps rejected and previewed steps out of walkthrough downloads", () => {
  const a = sharedWalk(true, 1);
  expect(a.final).toBeNull();
  expect(a.steps.commands).toHaveLength(1);
  expect(a.accepted.locks.pipe).toBe("pin");
  expect(() => sharedWalk(true, 2)).toThrow();
  expect(() => sharedWalk(false, -1)).toThrow();
  for (const i of [0, 1, 2]) {
    const x = sharedWalk(false, i);
    expect(x.steps.commands.reduce(placeOutlet, x.steps.start)).toEqual(
      x.accepted,
    );
    expect(x.steps.commands.length).toBe(i);
  }
});
