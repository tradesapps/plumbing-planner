import { it, expect } from "vitest";
import { Vector3 } from "three";
import { rollChange } from "../src/reach/shared-clock";
import { sharedWalk } from "../src/reach/shared-walk";
import { replay } from "./reach/reference";
import { fresh } from "../src/reach/session";
it("reports the downstream rotation and separate cut change", () => {
  for (const mode of ["change", "reuse", "tight"] as const) {
    const { pinned, final } = sharedWalk(false, 1, mode);
    const x = rollChange(pinned, final!);
    expect(x.clockwise).toBeCloseTo(17, 8);
    expect(x.change).toBe(mode === "change" ? 1.28125 : 0);
    expect(rollChange(final!, pinned).clockwise).toBeCloseTo(-17, 8);
    expect(() =>
      rollChange(
        { ...pinned, locks: { ...pinned.locks, last: "installed" } },
        final!,
      ),
    ).toThrow();
  }
});
it.each([22.5, 45] as const)(
  "matches projected downstream directions, including the seam at %s",
  (angle) => {
    for (const trap of [null, 107]) {
      const base = fresh();
      const at = (turn: number) => ({
        ...base,
        pose: {
          ...base.pose,
          turn,
          angle,
          roll: 19,
          tail: 3,
          trap,
          lead: trap === null ? null : 1,
        },
      });
      const dir = (turn: number) =>
        new Vector3(...replay(at(turn).pose).slice(3));
      const v = dir(0).add(dir(180)).normalize();
      for (const [a, b] of [
        [179, -173],
        [-162, 168],
        [61, 77],
        [17, 17],
      ]) {
        const { clockwise } = rollChange(at(a), at(b));
        expect(Math.abs(clockwise)).toBeLessThan(31);
        expect(
          dir(a)
            .applyAxisAngle(v, (clockwise * Math.PI) / 180)
            .distanceTo(dir(b)),
        ).toBeLessThan(1e-10);
      }
    }
  },
);
