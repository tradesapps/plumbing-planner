import { expect, it } from "vitest";
import {
  comparePins,
  comparisonPacket,
  reopenLocked,
} from "../../src/pass/locked-replay";
import { stayLevel, levelPacket } from "../../src/pass/run-stops";
import { cutForHeight } from "../../src/pass/fixed-b";
import { ventSite } from "../../src/pass/vent-choice";
const setup = (key: string) => comparePins(key)[0].s;

it("keeps both run stops and the B drop while solving the vent cut from elevation", () => {
  for (const key of ["P02-2", "P05-4", "P15-3", "P10-3"]) {
    const s = setup(key);
    const r = stayLevel(s);
    expect(r.pick.pins.drop).toEqual(s.locks.drop);
    expect(r.drift).toBeLessThan(1e-10);
    expect(r.move).toBeGreaterThan(0);
    expect(r.pick.cut).toBeCloseTo(
      cutForHeight(ventSite(s.depth), r.height, r.config.pitch!),
      10,
    );
  }
});
it("keeps an unfinished search distinct from a verified allowance-only trial", () => {
  const s = setup("P01-4");
  const t = stayLevel(s, 0);
  expect(t.status).toBe("unfinished");
  expect(t.full!.open).toBeGreaterThan(0);
  const r = stayLevel(s);
  expect(r.status).toBe("allowance");
  expect(r.full!.status).toBe("excluded");
  expect(r.bare!.status).toBe("found");
  expect(() => levelPacket(s)).toThrow();
});
it("retains a clear original and detects a moved side stop on reopen", () => {
  const s = setup("P02-1");
  const r = stayLevel(s);
  expect(r.move).toBe(0);
  expect(r.pick.pins).toEqual(s.locks);
  const saved = JSON.stringify(comparisonPacket("P02-2"));
  const reloaded = reopenLocked(saved);
  expect(reloaded.key).toBe("P02-2");
  expect(reloaded.level!.status).toBe("pass");
  const old = JSON.parse(saved);
  old.rotation.branch.z += 1e-9;
  expect(() => reopenLocked(JSON.stringify(old))).toThrow();
});
