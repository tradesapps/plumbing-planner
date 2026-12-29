import { it, expect } from "vitest";
import { sectionView } from "../src/reach/volume-section";
import { envelope, radialSection } from "../src/reach/envelope";
import { fresh } from "../src/reach/session";
it("converts the section to a point along the chosen bearing, for both pairs", () => {
  const s = fresh();
  for (const angle of [22.5, 45] as const) {
    s.pose = { ...s.pose, angle, trap: 0, lead: 1, gap: 2.75 };
    const { top, radii } = radialSection(s.pose, 1.75);
    const lo = radialSection(s.pose, top).radii![0];
    const center = (radii![0] + radii![1]) / 2;
    const v = sectionView(s.pose, [3, -4, 1.75]);
    const point = v.pick(44 + (270 * (center - lo)) / (radii![1] - lo), 79);
    expect(point[0]).toBeCloseTo(0.6 * center);
    expect(point[1]).toBeCloseTo(-0.8 * center);
    expect(envelope(s, point).options).toHaveLength(4);
    expect(envelope(s, v.pick(44, 79)).status).toBe("outside");
    expect(v.svg).not.toContain("NaN");
  }
});
