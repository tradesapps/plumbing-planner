import { expect, it } from "vitest";
import fixture from "../examples/finish.json";
import { read, type Session } from "../src/reach/session";
import { finish } from "../src/reach/finish";
import { outletFrame, returnFinish } from "../src/reach/finish-return";
import { build } from "../src/reach/model";

const start = read(JSON.stringify(fixture.start));
function trial(s: Session, along = 0.25, across = 0.001, cut = 7.251) {
  const source = JSON.stringify(s),
    limits = fixture.commands[0].request;
  const { plan } = finish(
    s,
    outletFrame(s).request(limits, along, across),
    cut,
  );
  return { source, limits, along, across, command: plan!.replay.commands[0] };
}
it.each(["installed", "pin"] as const)(
  "retains a %s elbow and the actual remembered point despite trial shifts",
  (last) => {
    const s = { ...start, locks: { ...start.locks, last } };
    const x = trial(s);
    const next = returnFinish(s, x.source, JSON.stringify(x));
    expect(next).toEqual({ ...s, pose: { ...s.pose, tail: 6.501 } });
    const point = build(next.pose).point;
    expect(point.distanceTo(outletFrame(s).end.point)).toBeCloseTo(0.251, 11);
    expect(next.outlet).toEqual(s.outlet);
  },
);
it("fits an existing outlet on a vertical pair without a trap", () => {
  const pose = { ...start.pose, trap: null, lead: null, turn: 0, tail: 6.25 };
  const { point, axis } = build(pose);
  const s = { ...start, pose, outlet: [...point.toArray(), ...axis.toArray()] };
  const x = trial(s, 0, 0, 7);
  expect(outletFrame(s).sideAxis.toArray()).toEqual([1, 0, 0]);
  expect(returnFinish(s, x.source, JSON.stringify(x))).toEqual(s);
});
it("rejects a changed source, offsets, command, direction, stock, or missing acceptance", () => {
  const x = trial(start);
  const verify = (record: unknown, s = start) =>
    returnFinish(s, x.source, JSON.stringify(record));
  expect(() => verify(x, { ...start, outlet: undefined })).toThrow();
  for (const change of [
    { source: "{}" },
    { along: 0 },
    { across: 0 },
    { across: null },
    { command: { ...x.command, cut: 7.15 } },
    {
      command: {
        ...x.command,
        request: { ...x.command.request, axis: [1, 0, 0] },
      },
    },
    { limits: { ...x.limits, maxCut: 7 } },
  ]) {
    expect(() => verify({ ...x, ...change })).toThrow();
  }
  expect(() => returnFinish(start, x.source, null)).toThrow();
});
