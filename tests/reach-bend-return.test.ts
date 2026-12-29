import { it, expect } from "vitest";
import { returnBend } from "../src/reach/bend-return";
import { labBend, type BendStage } from "../src/reach/lab-bend";
import { read } from "../src/reach/session";
import data from "../examples/lab-bend.json";
const raw = JSON.stringify(data.start),
  s = read(raw);
function saved(stage: BendStage) {
  const request = { ...data.commands[0], stage };
  const { source, steps, accepted } = labBend(raw, request);
  return { source, steps, accepted, request };
}
it.each(["pin", "A", "B"] as const)(
  "only adopts a re-derived %s result",
  (stage) => {
    const doc = saved(stage);
    const copy = returnBend(s, raw, JSON.stringify({ ...doc, accepted: s }));
    expect(copy).toEqual(doc.accepted);
    expect(copy.locks).toEqual({ ...s.locks, last: "pin" });
    expect(copy.pose.tail).toBe(stage === "pin" ? null : s.pose.tail);
  },
);
it("rejects a preview, old source, changed target or altered steps", () => {
  const x = saved("B");
  expect(() => returnBend(s, raw, JSON.stringify(saved("preview")))).toThrow();
  expect(() => returnBend(s, raw, null)).toThrow();
  expect(() =>
    returnBend({ ...s, outlet: undefined }, raw, JSON.stringify(x)),
  ).toThrow();
  expect(() =>
    returnBend(s, raw, JSON.stringify({ ...x, source: "{}" })),
  ).toThrow();
  x.steps.commands.pop();
  expect(() => returnBend(s, raw, JSON.stringify(x))).toThrow();
});
