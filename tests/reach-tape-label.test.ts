import { expect, it } from "vitest";
import { tapeLabel, movementLabel } from "../src/reach/tape-label";
it("reduces every tape cut to its smallest exact denominator", () => {
  expect(tapeLabel(7.28125)).toBe("7 9/32″");
  expect(tapeLabel(5.7421875)).toBe("5 95/128″");
  expect(tapeLabel(0.875)).toBe("7/8″");
  expect(tapeLabel(7)).toBe("7″");
  for (let n = 97; n <= 4704; n++) {
    const x = n / 128;
    if (Number.isInteger(x)) continue;
    const m = tapeLabel(x).match(/^(?:(\d+) )?(\d+)\/(\d+)″$/)!;
    expect(Number(m[2]) % 2).toBe(1);
    expect(Number(m[1] ?? 0) + Number(m[2]) / Number(m[3])).toBe(x);
  }
  expect(tapeLabel(7.281255)).toBe("7.281255″");
});
it("keeps signs and small changes visible", () => {
  expect(movementLabel([0, -0.5, 0.000000001])).toBe(
    "X 0″  ·  Y -0.5″  ·  Z +1.0e-9″",
  );
});
