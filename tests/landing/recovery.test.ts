import { expect, it } from "vitest";
import cases from "./frozen.json";
import { fixed, bands } from "../../src/landing/model";
import {
  baseline,
  trial,
  grid,
  placements,
  retain,
} from "../../src/landing/join";

it("finds every forward-built example without receiving the generating cuts or rolls", () => {
  let gridHits = 0,
    referenceError = 0;
  for (const { terminal, truth } of cases) {
    const job = baseline(terminal);
    const found = placements(job);
    expect(
      found.choices.some(
        (b) => trial(job, (b.low + b.high) / 2).status === "fits",
      ),
    ).toBe(true);
    expect(
      found.choices.some((b) => b.low <= truth.x && truth.x <= b.high),
    ).toBe(true);
    const sample = trial(job, truth.x);
    expect(sample.status).toBe("fits");
    expect(sample.f.link.length).toBeCloseTo(truth.bridge, 9);
    expect(sample.f.outlet.length).toBeCloseTo(truth.tail, 9);
    expect(sample.f.first.y).toBeCloseTo(truth.y, 9);
    expect(Math.abs(sample.pose!.turn)).toBeCloseTo(Math.abs(truth.turn), 9);
    if (grid(job).some((k) => k.status === "fits")) gridHits++;
    for (const b of found.choices) {
      for (const x of [b.low, b.high, (b.low + b.high) / 2]) {
        const k = trial(job, x);
        expect(k.status).toBe("fits");
        referenceError = Math.max(referenceError, k.error!);
      }
    }
  }
  console.log({ gridHits, referenceError });
});
it("all five stations miss, two continuous bands remain", () => {
  const job = baseline(fixed);
  expect(grid(job).filter((r) => r.status === "fits")).toHaveLength(0);
  const { choices } = placements(job);
  expect(choices).toHaveLength(2);
  for (const b of choices) {
    expect(b.high - b.low).toBeCloseTo(0.4054791, 6);
    expect(trial(job, b.low - 0.0001).status).not.toBe("fits");
    expect(trial(job, b.high + 0.0001).status).not.toBe("fits");
  }
});
it("can swap handedness without moving either end of the held outlet", () => {
  const job = baseline(fixed);
  const first = trial(job, 35.6);
  for (const id of ["link", "drop", "outlet"] as const) {
    const held = { ...job, pin: retain(first, id) };
    const matches = placements(held).choices;
    expect(matches).toHaveLength(id === "outlet" ? 2 : 1);
    for (const b of matches) {
      expect(b.low).toEqual(b.high);
      expect(trial(held, b.low).status).toBe("fits");
    }
    expect(trial(held, 35.61).status).toBe("pin");
  }
});
it("a hole can admit pipe without the extra requested diameter", () => {
  const left = Math.min(...bands(fixed).list.map((b) => b.low));
  const job = { ...baseline(fixed), deck: { diameter: 2.625, x: left - 0.1 } };
  expect(placements(job).choices).toHaveLength(0);
  expect(placements(job, false).choices).toHaveLength(1);
  expect(trial(job, left + 0.01).status).toBe("allowance");
  expect(trial(job, left + 0.04).status).toBe("wood");
});
it("states which face or pipe bounds a shortfall", () => {
  const j = baseline(fixed);
  expect(trial(j, 36).status).toBe("connector");
  expect(trial(j, 38).status).toBe("deck");
  expect(bands({ ...fixed, y: -6 }).list).toEqual([]);
});
