import { describe, expect, it } from "vitest";
import { annotationsShown } from "../src/scene";

describe("annotation toggle", () => {
  it("shows the helper overlays unless the stored value is off", () => {
    expect(annotationsShown(null)).toBe(true);
    expect(annotationsShown("1")).toBe(true);
    expect(annotationsShown("0")).toBe(false);
  });
});
