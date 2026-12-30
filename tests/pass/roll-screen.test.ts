import { expect, it } from "vitest";
import { real, bound, unit } from "../../src/bay/bounds";
import {
  reverse,
  reverseExample,
  reverseInput,
  nearTurn,
  checkReverse,
} from "../../src/pass/reverse";
import {
  discoverRoll,
  rollScreen,
  armBounds,
  angles,
} from "../../src/pass/roll-screen";
import { initial } from "../../src/pass/plumb";
import { exampleWall } from "../../src/pass/vent";
const r = reverseExample();
const low = reverseInput(r, exampleWall);
function arm(
  gap?: number,
  source: "print" | "table" = "table",
  side: 1 | -1 = -1,
) {
  const x = r.section.extent.shower;
  return reverse(
    r,
    { ...initial, source, side, pitch: 0.25 },
    gap ? { ...low, bay: { ...low.bay, studs: [x - gap, x, x + 12.75] } } : low,
    { ...nearTurn, roll: 0 },
  );
}
it("covers both directions without the hand-picked answer", () => {
  const q = discoverRoll(arm(), "angled", 6);
  expect(q.coarse).toEqual([-40]);
  expect(q.witnesses).toHaveLength(2);
  expect(q.stopped).toBe(false);
  expect(q.bands[0].a).toBe(-unit);
  expect(q.bands.at(-1)?.b).toBe(unit);
  q.bands.slice(1).forEach((b, i) => expect(b.a).toBe(q.bands[i].b));
  expect(q.bands.filter((b) => b.state === "unknown").length).toBe(4);
  for (const b of q.bands.filter((b) => b.state === "unknown")) {
    const [l, h] = angles(b);
    expect(h - l).toBeLessThan(0.01);
  }
});
it("recovers an interval skipped by 5 degree marks", () => {
  const q = discoverRoll(arm(15), "angled", 6);
  expect(q.coarse).toEqual([]);
  expect(q.witnesses).toHaveLength(1);
  const o = q.witnesses[0];
  expect(o.lo).toBeCloseTo(37.359, 3);
  expect(o.hi).toBeCloseTo(37.656, 3);
  expect(o.result.h.residual).toBeLessThan(1e-8);
  expect(o.result.h.choice.roll).toBe(o.center);
});
it("requires every continuous cell to be blocked before excluding the angle family", () => {
  for (const [h, m] of [
    [arm(14.8), "angled"],
    [arm(), "square"],
  ] as const) {
    const q = discoverRoll(h, m, 6);
    expect(q.excluded).toBe(true);
    expect(q.coarse.length).toBe(0);
    expect(q.cells.every((b) => b.state === "blocked")).toBe(true);
    const early = discoverRoll(h, m, 6, 3);
    expect(early.stopped).toBe(true);
    expect(early.excluded).toBe(false);
    expect(early.bands.some((b) => b.state === "unknown")).toBe(true);
  }
  const blocked = discoverRoll(arm(), "angled", 0);
  expect(blocked.excluded).toBe(false);
  expect(blocked.witnesses).toHaveLength(0);
  expect(blocked.options.every((t) => t.result.fails.includes("rear"))).toBe(
    true,
  );
});
it("contains independently recomputed full-precision gap values", () => {
  for (const side of [1, -1] as const)
    for (const source of ["table", "print"] as const)
      for (const mode of ["square", "angled"] as const) {
        const h = arm(undefined, source, side),
          test = armBounds(h, mode);
        for (let i = -16; i <= 16; i++) {
          const roll = (i * 45) / 16;
          const a = reverse(h.r, h.settings, h.low, { ...h.choice, roll });
          const t = checkReverse(a, mode, 6);
          const x = test(real(Math.tan((roll * Math.PI) / 180)));
          const gaps = {
            lip: a.lip,
            direction: r.main.x - a.far.x,
            stud: t.stud,
            seat: t.studSeat,
            hub: a.ventTop,
            rise: t.rise,
            edge: t.edge,
            bore: t.boreGap,
            wall: t.wallGap,
          };
          for (const k of Object.keys(gaps) as (keyof typeof gaps)[]) {
            const n = gaps[k] * Number(unit);
            expect(n).toBeGreaterThanOrEqual(Number(x[k].lo) - 0.1);
            expect(n).toBeLessThanOrEqual(Number(x[k].hi) + 0.1);
          }
          const bay =
            Number((x.bay.hi < x.deck.hi ? x.bay : x.deck).hi) / Number(unit);
          expect(bay).toBeCloseTo(t.ventRoom, 7);
        }
      }
});
it("replays every raw exclusion with an outward negative bound even when mirrored", () => {
  const h = arm();
  const mirror = reverse(
    {
      ...r,
      main: { ...r.main, x: -r.main.x },
      section: {
        ...r.section,
        extent: { shower: -r.section.extent.shower, main: -r.main.x },
        gates: r.section.gates.map((g) => ({ ...g, x: -g.x })),
      },
    },
    h.settings,
    {
      ...low,
      bay: {
        ...low.bay,
        far: -low.bay.far,
        studs: low.bay.studs.map((x) => -x),
      },
    },
    h.choice,
  );
  const screen = rollScreen(mirror, "angled");
  const test = armBounds(mirror, "angled");
  for (const c of screen.cells)
    if (c.reason) expect(test(bound(c.a, c.b))[c.reason].hi).toBeLessThan(0n);
  expect(screen.bands).toEqual(rollScreen(h, "angled").bands);
});

import { compareMargin, margins } from "../../src/pass/roll-screen";
it("keeps the limited fit and ranks the two hands without changing the source drawing", () => {
  const h = arm(15);
  const t = checkReverse(
    reverse(h.r, h.settings, h.low, { ...nearTurn, roll: 37.5 }),
    "angled",
    6,
  );
  const original = JSON.stringify(t);
  expect(t.fails).toEqual([]);
  expect(margins(t).limiting).toBe("hub");
  expect(margins(t).min).toBeLessThan(1 / 64);
  for (const reserve of [1 / 32, 1 / 16]) {
    const rows = compareMargin(t, reserve);
    for (const row of rows) {
      const ok =
        row.side === 1 && (row.source === "print" || reserve === 1 / 32);
      expect(row.screen.excluded).toBe(!ok);
      expect(!!row.pick).toBe(ok);
      if (row.pick) {
        expect(row.pick.result.h.settings.source).toBe(row.source);
        expect(row.pick.result.h.settings.side).toBe(row.side);
        expect(margins(row.pick.result).min).toBeGreaterThanOrEqual(reserve);
        expect(row.pick.result.h.q.terminalError).toBeLessThan(1e-8);
      }
    }
  }
  expect(JSON.stringify(t)).toBe(original);
});
it("reserve cannot supply missing turn space or change the vent bore", () => {
  const h = arm(15);
  for (const trial of [
    checkReverse(h, "angled", 5),
    checkReverse(h, "square", 6),
  ]) {
    const rows = compareMargin(trial, 1 / 32);
    expect(rows.every((r) => !r.pick)).toBe(true);
    if (trial.entry === "angled")
      expect(rows.some((r) => !r.screen.excluded)).toBe(true);
  }
  expect(() => discoverRoll(h, "angled", 6, 4096, -0.1)).toThrow();
});
