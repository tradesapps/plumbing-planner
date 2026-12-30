import { it, expect } from "vitest";
import {
  assess,
  options,
  basic,
  lock,
  names,
  type Piece,
} from "../../src/stack/choices";
const base = assess(basic, 36, undefined, 21.127);
it("holds each cut even when the free solve would pick a different station", () => {
  for (const id of Object.keys(names) as Piece[]) {
    const next = assess(basic, 36, lock(base, id));
    expect(next.matches).toBe(true);
    expect(next.status).toBe("nominal");
    if (next.forced) expect(next.x).toBeCloseTo(21.127, 9);
  }
});
it("leaves the cleanout free when both stack link ends are held", () => {
  const pin = lock(base, "link");
  const a = options(basic, pin);
  expect(a.filter((t) => t.status === "nominal").map((t) => t.stackX)).toEqual([
    36,
  ]);
  expect(assess(basic, 36, pin, 22).movable).toBe(true);
  expect(assess({ ...basic, source: "revit" }, 36, pin).matches).toBe(false);
  expect(assess({ ...basic, connector: 3 }, 36, pin).matches).toBe(true);
  expect(
    assess({ ...basic, connector: 3 }, 36, lock(base, "diagonal")).matches,
  ).toBe(false);
});
it("distinguishes unmeasured profiles, clearance requests, wood and pitch", () => {
  expect(options(basic).map((t) => t.status)).toEqual([
    "unverified",
    "nominal",
    "nominal",
    "nominal",
    "unverified",
  ]);
  const shifted = (shift: number) =>
    assess({ ...basic, jig: { ...basic.jig, shift } }, 36);
  expect(shifted(1 / 16).status).toBe("allowance");
  expect(shifted(1 / 8).status).toBe("blocked");
  expect(assess({ ...basic, plumb: true }, 36).reasons).toContain(
    "Riser leans",
  );
});
