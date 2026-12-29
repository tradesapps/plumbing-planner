import { it, expect } from "vitest";
import data from "../examples/lab-bend.json";
import { chooseDemo } from "../src/reach/choose-demo";
import { labBend } from "../src/reach/lab-bend";
import { attachFinish, readPending } from "../src/reach/pending-finish";
import { replay } from "./reach/reference";

it("preserves both planted outlets across the installed upgrade", () => {
  const s = chooseDemo(),
    q = data.commands[0],
    raw = JSON.stringify(s);
  const r = labBend(raw, q);
  expect(r.selected).toBe("either");
  expect(r.choices.single).toBeNull();
  expect(r.choices.reuse).toBeNull();
  const saved = attachFinish(raw, q);
  saved.locks.last = "installed";
  const restored = readPending(JSON.stringify(saved))!;
  const [a, b] = restored.plans;
  expect(a.cut).toBe(7);
  expect(b.cut).toBe(7.5);
  for (const [i, p] of restored.plans.entries()) {
    const turn = i ? 60.4 : 60;
    const v = replay({ ...s.pose, turn });
    const goal = r.ends[i];
    goal.point.forEach((n, j) =>
      expect(n).toBeCloseTo(v[j] + (p.cut - 0.75) * v[j + 3], 10),
    );
    goal.axis.forEach((n, j) => expect(n).toBeCloseTo(v[j + 3], 10));
    expect(p.next.locks).toEqual(saved.locks);
    expect(p.next.pose).toEqual({ ...saved.pose, tail: p.cut - 0.75 });
    expect(p.worst.miss).toBeLessThan(0.0345);
  }
});
