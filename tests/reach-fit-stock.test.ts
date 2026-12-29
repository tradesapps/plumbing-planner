import { expect, it } from "vitest";
import { fitStock, moveLink } from "../src/reach/fit-stock";
import { targetFrom } from "../src/reach/solve";
import { adopt, fresh } from "../src/reach/session";
import { replay, witnesses } from "./reach/reference";

function job(angle = 45) {
  const s = fresh();
  s.pose = { ...s.pose, trap: 91, lead: 1, angle: angle as 45 | 22.5 };
  return s;
}
const demo = targetFrom([
  7, 18, -8, -0.24860025897202082, 0.6558717662627125, -0.7127623288716051,
]);
it("tries the same stock against a moving and held link", () => {
  const s = job();
  const result = fitStock(s, demo, 5.01);
  expect(result.choices).toHaveLength(1);
  const c = result.choices[0];
  expect(c.pose.trap).toBeCloseTo(65.03225612087, 9);
  expect(c.connectorCut).toBe(5.01);
  expect(c.leadCut).toBeCloseTo(2.49581732222, 9);
  expect(c.tailCut).toBeCloseTo(4.66590581814, 9);
  const orig = fitStock(s, demo, 5).choices.find(
    (c) => Math.abs(c.pose.trap! - 65) < 1e-7,
  )!;
  const held = adopt(s, orig.pose, "lead");
  held.locks.lead = "installed";
  expect(fitStock(held, demo, 5.01).choices).toHaveLength(0);
  expect(fitStock(held, demo, 5).choices[0].pose.lead).toBe(held.pose.lead);
  const trap = adopt(s, c.pose, "trap");
  trap.pose.lead = 1;
  const moved = fitStock(trap, demo, 5.01).choices[0];
  expect(moved.pose.trap).toBe(trap.pose.trap);
  expect(moved.pose.lead).toBeCloseTo(c.pose.lead!, 9);
  const attached = adopt(s, c.pose, "pipe");
  attached.locks.pipe = "installed";
  expect(fitStock(attached, demo, 5).choices).toHaveLength(0);
  expect(fitStock(attached, demo, 5.01).choices[0].pose.gap).toBe(c.pose.gap);
  expect(() => fitStock(s, demo, 1.499)).toThrow();
  expect(s).toEqual(job());
});
for (const [j, w] of witnesses.entries())
  it("recovers both free outer lengths " + j, () => {
    const pose = {
      ...w,
      trap: j === 0 ? -180 : -156.2321567 + j * 28.15337,
      gap: j === 1 ? 0 : j === 4 ? 12 : w.gap,
    };
    const lead = 1 + j / 4,
      tail = j === 1 ? 0.25 : j === 3 ? 36 : 6.125;
    const t = (pose.trap * Math.PI) / 180,
      offset = [Math.cos(t) * (lead - 1), Math.sin(t) * (lead - 1), 0];
    const end = replay(pose);
    const target = targetFrom(
      end.map((x, i) => (i < 3 ? x + end[i + 3] * tail + offset[i] : x)),
    );
    const s = job(w.angle);
    const { choices } = fitStock(s, target, pose.gap + 1.5);
    const fit = choices.find(
      (c) =>
        Math.abs(Math.sin(((c.pose.trap! - pose.trap) * Math.PI) / 360)) < 1e-7,
    );
    expect(fit, JSON.stringify(choices.map((c) => c.pose.trap))).toBeDefined();
    if (w.turn === 0) {
      expect(fit!.interval).toBeDefined();
      const moved = moveLink(s, target, fit!, lead);
      if ("reason" in moved) throw Error(moved.reason);
      expect(moved.pose.tail).toBeCloseTo(tail, 8);
      expect(moved.pose.lead).toBe(lead);
      expect(moveLink(s, target, fit!, 37)).toHaveProperty("reason");
    } else {
      expect(fit!.pose.tail).toBeCloseTo(tail, 6);
      expect(fit!.pose.lead).toBeCloseTo(lead, 6);
    }
    for (const c of choices) {
      expect(c.pose.gap).toBe(pose.gap);
      const r = replay(c.pose),
        a = (c.pose.trap! * Math.PI) / 180;
      const off = [
        Math.cos(a) * (c.pose.lead! - 1),
        Math.sin(a) * (c.pose.lead! - 1),
        0,
      ];
      for (let i = 0; i < 3; i++) {
        expect(r[i] + off[i] + r[i + 3] * c.pose.tail!).toBeCloseTo(
          target.point.getComponent(i),
          6,
        );
        expect(r[i + 3]).toBeCloseTo(target.axis.getComponent(i), 6);
      }
    }
  });
it.each([45, 22.5])("recovers full-turn placements with %f° bends", (angle) => {
  const w = { trap: 32.54321, angle, turn: 180, roll: 0, gap: 3.5 },
    end = replay(w);
  const target = targetFrom(
    end.map((x, i) => (i < 3 ? x + 6 * end[i + 3] : x)),
  );
  const result = fitStock(job(angle), target, 5);
  const c = result.choices.find((c) => Math.abs(c.pose.trap! - w.trap) < 1e-6)!;
  expect(c.pose.lead).toBeCloseTo(1, 7);
  expect(c.pose.tail).toBeCloseTo(6, 7);
});
it("keeps independent off-grid targets through a stock solve", () => {
  const misses = [];
  for (let j = 0; j < 240; j++) {
    const w = {
      angle: j % 2 ? 45 : 22.5,
      roll: ((j * 127.345) % 360) - 180,
      turn: j % 7 === 0 ? 0 : ((j * 39.6789) % 360) - 180,
      gap: 0.3 + (j % 11),
      trap: ((j * 91.3) % 360) - 180,
    };
    const end = replay(w);
    const t = targetFrom(end.map((v, i) => (i < 3 ? v + 5 * end[i + 3] : v)));
    const { choices } = fitStock(job(w.angle), t, w.gap + 1.5);
    if (
      !choices.some(
        (c) =>
          Math.abs(Math.sin(((c.pose.trap! - w.trap) * Math.PI) / 360)) <
            1e-7 && Math.abs(c.pose.gap - w.gap) < 1e-6,
      )
    )
      misses.push(j);
  }
  expect(misses).toEqual([]);
});
