import { expect, it } from "vitest";
import { recoverDemo } from "../src/reach/recover-demo";
import { read, adopt, recall } from "../src/reach/session";
import { fallScan } from "../src/reach/fall-scan";
import { fallCoverage, coveredPair } from "../src/reach/fall-coverage";
import { replay } from "./reach/reference";
it("keeps only the six-value outlet and recovers from another start", () => {
  const s = recoverDemo();
  expect(s.pose).toMatchObject({ roll: 10.15, turn: 0 });
  const values = replay({ ...s.pose, roll: 23.456, turn: -115.5 });
  expect(s.outlet).toHaveLength(6);
  values.forEach((v, i) => expect(s.outlet![i]).toBeCloseTo(v, 10));
  const scan = fallScan(s, 0.25, { position: 0, direction: 0 });
  expect(scan.tested).toBe(182);
  expect(scan.rows).toEqual([]);
  expect(scan.recovery.best!.degrees).toBeLessThan(1e-9);
});
it("a wider match can pin at its upper end and reload without changing the target", () => {
  const s = recoverDemo();
  const limits = { position: 0.4, direction: 5 };
  const r = fallCoverage(s, 0.25, limits);
  const hi = r.cells.filter((c) => c.state === "covered").at(-1)!.span[1];
  const pinned = read(
    JSON.stringify(adopt(s, coveredPair(s, r, hi).pose, "first")),
  );
  expect(recall(pinned).point).toEqual(recall(s).point);
  expect(fallScan(pinned, 0.25, limits).rows.map((row) => row.roll)).toEqual([
    hi,
  ]);
  expect(fallScan(pinned, 0.25, { position: 0, direction: 0 }).rows).toEqual(
    [],
  );
});
