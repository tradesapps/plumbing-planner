import { it, expect } from "vitest";
import doc from "../examples/held-check.json";
import { read } from "../src/reach/session";
import { placeOutlet, type PlaceOutlet } from "../src/reach/outlet-proposal";
import { previewProposal } from "../src/reach/proposal-file";
import { heldError } from "../src/reach/two-error";
import { heldMarks, twoGuardedMarks } from "../src/reach/two-guarded-marks";
import { replay } from "./reach/reference";
const s = read(JSON.stringify(doc.start));
const [start, cmd] = doc.commands as PlaceOutlet[];
const pinned = placeOutlet(s, start);
const h = doc.commands[1].held!,
  r = { ...cmd, ...h },
  e = h.errors;
it("pins the connector, changes target and outlet and replays without moving the connector", () => {
  const x = heldMarks(pinned, cmd.point, r, e);
  expect(x.count).toBe(1);
  expect(x.best!.fit.outlet).toBe(6.0625);
  const free = twoGuardedMarks(s, cmd.point, { ...r, minConnector: 4.48 }, e);
  expect(free.count).toBe(x.count);
  expect(free.best!.range.position!.miss).toBeCloseTo(
    x.best!.range.position!.miss,
    12,
  );
  const proposal = JSON.stringify({ start: pinned, commands: [cmd] });
  expect(() => previewProposal(s, proposal)).toThrow(/different job/);
  const { next } = previewProposal(pinned, proposal);
  expect(next.pose).toEqual({ ...pinned.pose, tail: 5.3125 });
  expect(next.locks).toEqual({ ...pinned.locks, last: "pin" });
  expect(() => placeOutlet(next, cmd)).toThrow(/free last bend/);
  expect(() => heldMarks(next, cmd.point, r, e)).toThrow(/free last bend/);
});
it("preserves an off-grid installed connector and bounds its uncertainty independently", () => {
  const a = structuredClone(pinned);
  a.pose.gap += 0.008238;
  a.locks.pipe = "installed";
  const ok = { ...r, tolerance: 0.1 };
  const x = heldMarks(a, cmd.point, ok, e);
  expect(x.best!.fit.pose.gap).toBe(a.pose.gap);
  expect(x.best!.range.covered).toBe(true);
  let worst = 0;
  for (const dc of [-0.01, 0.01])
    for (const dl of [-0.01, 0.01])
      for (let k = -50; k <= 50; k++) {
        const p = x.best!.fit.pose,
          z = replay({ ...p, gap: p.gap + dc, turn: p.turn + k * 0.005 });
        worst = Math.max(
          worst,
          Math.hypot(
            ...cmd.point.map((n, i) => z[i] + (p.tail! + dl) * z[i + 3] - n),
          ),
        );
      }
  expect(x.best!.range.position!.miss).toBeCloseTo(worst, 10);
  expect(() => placeOutlet(a, cmd)).toThrow(/exact held/);
  const next = placeOutlet(a, {
    ...cmd,
    tolerance: 0.1,
    held: { ...h, connector: a.pose.gap + 1.5 },
  } as PlaceOutlet);
  expect(next.pose.gap).toBe(a.pose.gap);
  expect(next.locks.pipe).toBe("installed");
});
it("prevents malformed or failed checks from becoming nominal adoptions", () => {
  const initial = JSON.stringify(pinned);
  expect(() =>
    heldError(pinned, cmd.point, r, { ...pinned.pose, gap: 3.0000001 }, e),
  ).toThrow();
  for (const held of [
    null,
    { ...h, x: 1 },
    { ...h, errors: null },
    { ...h, errors: { ...e, turn: 1 } },
    { ...h, errors: { ...e, connector: 0.1 } },
  ]) {
    expect(() =>
      placeOutlet(pinned, { ...cmd, held } as PlaceOutlet),
    ).toThrow();
  }
  expect(JSON.stringify(pinned)).toBe(initial);
  expect(() => heldMarks(s, cmd.point, r, e)).toThrow();
  expect(heldMarks(pinned, cmd.point, r, { ...e, connector: 0.1 }).count).toBe(
    0,
  );
});
