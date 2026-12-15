import { describe, expect, it } from "vitest";
import { checkUPC708Grade } from "../src/lane3/upc/grade-708";

const segment = (size: number, fall: number) => ({
  from: { x: 0, y: 10, z: 0 },
  to: { x: 48, y: 10 - fall, z: 0 },
  nominalSizeIn: size,
});

describe("UPC 708.1 grade checker leaf", () => {
  it("accepts exactly 1/4 inch per foot and rejects any lower grade", () => {
    expect(checkUPC708Grade(segment(3, 1)).passes).toBe(true);
    expect(checkUPC708Grade(segment(3, 0.99)).passes).toBe(false);
  });

  it("does not apply the 1 percent exception to 3 inch pipe", () => {
    const result = checkUPC708Grade(segment(3, 0.5), {
      impracticalFourInchSlopeException: true,
      approvedFourInchSlopeException: true,
    });
    expect(result.minimumSlopeInPerFoot).toBe(0.25);
    expect(result.passes).toBe(false);
  });

  it("applies 1/8 inch per foot only to 4 inch plus pipe with both findings explicit", () => {
    const exception = { impracticalFourInchSlopeException: true, approvedFourInchSlopeException: true };
    expect(checkUPC708Grade(segment(4, 0.5), exception).passes).toBe(true);
    expect(checkUPC708Grade(segment(4, 0.5), { impracticalFourInchSlopeException: true }).passes).toBe(false);
    expect(checkUPC708Grade(segment(3, 0.5), exception).passes).toBe(false);
  });
});
