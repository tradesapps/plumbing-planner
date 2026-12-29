import { it, expect } from "vitest";
import { jobCopy, changedSource, readJobCopy } from "../src/reach/sweep-job";
import { restore, fresh, remember } from "../src/reach/session";
import { useThreeFamily } from "../src/reach/three-families";
import { targetFrom } from "../src/reach/solve";
import { replay } from "./reach/reference";
import pairs from "../examples/three-families.json";
function job() {
  const s = fresh();
  s.pose = { ...s.pose, trap: 30, lead: 1, tail: 2 };
  s.locks.trap = "installed";
  return s;
}
it("re-solves from a saved held trap, then returns through guarded restore", () => {
  const t = targetFrom(pairs.commands[1].target!),
    s = remember(job(), t);
  const raw = JSON.stringify(s),
    copy = jobCopy(raw);
  expect(copy.values).toEqual(s.outlet);
  const next = useThreeFamily(copy.s, t, 22.5, 30, "first");
  const reloaded = readJobCopy(
    JSON.stringify({ ...copy, s: next, minimum: 0.25 }),
  );
  expect(reloaded.s).toEqual(next);
  const pose = restore(s, JSON.stringify(reloaded.s)).pose,
    check = replay(pose);
  check[0] += (pose.lead! - 1) * Math.cos(Math.PI / 6);
  check[1] += (pose.lead! - 1) * Math.sin(Math.PI / 6);
  for (let i = 0; i < 3; i++) check[i] += pose.tail! * check[i + 3];
  check.forEach((x, i) => expect(x).toBeCloseTo(s.outlet![i], 8));
  expect(next.locks.trap).toBe("installed");
  expect(next.locks.first).toBe("pin");
  expect(changedSource(copy.source, raw)).toBe(false);
  expect(changedSource(copy.source, JSON.stringify(next))).toBe(true);
  expect(() => jobCopy(raw, next)).toThrow();
  expect(JSON.stringify(s)).toBe(raw);
});
it("refuses damaged, incomplete, stale and lock-losing replacements", () => {
  for (const raw of [
    null,
    "{",
    JSON.stringify(fresh()),
    JSON.stringify({ ...job(), pose: { ...job().pose, tail: null } }),
  ])
    expect(() => jobCopy(raw)).toThrow();
  const s = job(),
    copy = jobCopy(JSON.stringify(s));
  expect(copy.values).toHaveLength(6);
  s.locks.trap = "free";
  expect(() => readJobCopy(JSON.stringify({ ...copy, s }))).toThrow();
  expect(() => readJobCopy(JSON.stringify({ ...copy, minimum: -2 }))).toThrow();
  expect(changedSource(copy.source, null)).toBe(true);
});
