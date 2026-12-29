import { expect, it } from "vitest";
import { findCut, stockDifference } from "../src/reach/find-cut";
import { targetFrom } from "../src/reach/solve";
import { adopt, fresh } from "../src/reach/session";
import { replay, witnesses } from "./reach/reference";

function job(angle = 45, lead = 1) {
  const s = fresh();
  s.pose = { ...s.pose, trap: 91, lead, angle: angle as 45 | 22.5 };
  return s;
}
const demo = targetFrom([
  7, 18, -8, -0.24860025897202082, 0.6558717662627125, -0.7127623288716051,
]);
it("finds the cut without the stock or the heading", () => {
  const s = job();
  const result = findCut(s, demo);
  expect(result.choices).toHaveLength(2);
  expect(result.choices[0].margin).toBe(1);
  expect(result.choices[1].pose.trap).toBeCloseTo(31.922871987818553, 9);
  expect(result.choices[1].margin).toBeCloseTo(0.0005721298229541816, 9);
  const fit = result.choices.find((c) => Math.abs(c.pose.trap! - 65) < 1e-7)!;
  expect(fit.connectorCut).toBeCloseTo(5, 9);
  expect(stockDifference(fit, 5.01)).toBeCloseTo(0.01, 9);
  expect(stockDifference(fit, 4.97)).toBeCloseTo(-0.03, 9);
  expect(s).toEqual(job());
  const pinned = adopt(s, fit.pose, "pipe");
  pinned.locks.pipe = "installed";
  const held = findCut(pinned, demo);
  expect(held.coverage).toBe("held");
  expect(held.choices).toHaveLength(1);
  expect(held.choices[0].pose.gap).toBe(fit.pose.gap);
  expect(held.choices[0].pose.trap).toBe(fit.pose.trap);
  expect(
    findCut(pinned, targetFrom([7, 18, -8, 0, 0, 1])).choices,
  ).toHaveLength(0);
});
for (const [j, w] of witnesses.entries())
  it("isolates unseen heading " + j, () => {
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
    const { choices } = findCut(job(w.angle, lead), target);
    const fit = choices.find(
      (c) =>
        Math.abs(Math.sin(((c.pose.trap! - pose.trap) * Math.PI) / 360)) < 1e-7,
    );
    expect(fit, JSON.stringify(choices.map((c) => c.pose.trap))).toBeDefined();
    expect(fit!.connectorCut).toBeCloseTo(pose.gap + 1.5, 6);
    expect(fit!.pose.tail).toBeCloseTo(tail, 6);
    for (const c of choices) {
      const r = replay(c.pose),
        a = (c.pose.trap! * Math.PI) / 180;
      const off = [Math.cos(a) * (lead - 1), Math.sin(a) * (lead - 1), 0];
      for (let i = 0; i < 3; i++) {
        expect(r[i] + off[i] + r[i + 3] * c.pose.tail!).toBeCloseTo(
          target.point.getComponent(i),
          6,
        );
        expect(r[i + 3]).toBeCloseTo(target.axis.getComponent(i), 6);
      }
    }
  });
it("recovers both equal cuts at the twin headings", () => {
  const twin = targetFrom([
    18.03634348765545, 0, -9.583709716977893, 0.20324158175903426, 0,
    -0.9791286225231524,
  ]);
  const fits = findCut(job(), twin).choices;
  expect(fits).toHaveLength(2);
  for (const [i, c] of fits.entries()) {
    expect(c.pose.trap).toBeCloseTo(i ? 12 : -12, 8);
    expect(c.connectorCut).toBeCloseTo(5, 9);
  }
});
it("recovers synthetic targets across the two charts including parallel outlets", () => {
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
    const { choices } = findCut(job(w.angle), t);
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
