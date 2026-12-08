import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { analyze } from "../src/analyze";
import { buildJobProject, type JobInput } from "../src/job";
import { closetGeometry } from "../src/wc-stack";

function realJob(): JobInput {
  return JSON.parse(readFileSync(new URL("./fixtures/thomas-job-real.json", import.meta.url), "utf8")) as JobInput;
}

function stackAt(inches: number) {
  const job = realJob();
  job.subfloorLayers = 1;
  job.subfloorLayerIn = inches;
  job.catalogFittings = true;
  const built = buildJobProject(job);
  if (!built.ok) throw new Error(built.errors.map((error) => error.message).join(" "));
  const analysis = analyze(built.project);
  const stack = analysis.wcStack;
  if (!stack) throw new Error("no water closet stack");
  return { stack, main: built.project.runs.find((run) => run.id === "main-drain"), rules: analysis.rules };
}

describe("water closet stack", () => {
  it("hangs the outlet from the flange and the closet bend, not from the joists", () => {
    const geometry = closetGeometry("ABS");
    const spigot = 2 + 13 / 32;
    const socket = 1.75;
    expect(geometry.spigotBelowFloor).toBeCloseTo(spigot, 5);
    expect(geometry.socketIn).toBeCloseTo(socket, 5);
    expect(geometry.hubFaceY).toBeCloseTo(-(spigot - socket), 5);
    expect(geometry.radiusIn).toBeCloseTo(5 - socket, 5);
    expect(geometry.outletCenterY).toBeCloseTo(-(spigot - socket) - 5, 5);
    expect(geometry.spigotReachIn).toBeCloseTo(3 + 11 / 32, 5);
    expect(geometry.ringIn).toBeCloseTo(0.25, 5);
  });

  it("misses the stated main by the same 0.75 inch at both subfloor thicknesses", () => {
    const thin = stackAt(0.75);
    const thick = stackAt(1.5);
    // The outlet is fixed to the floor. The stated drain stays at drainZ.
    expect(thin.stack.outletCenterY).toBeCloseTo(thick.stack.outletCenterY, 3);
    expect(thin.stack.outletCenterY).toBeCloseTo(-5.656, 2);
    expect(thin.main?.points[0].y).toBeCloseTo(-6, 2);
    expect(thick.main?.points[0].y).toBeCloseTo(-6, 2);
    expect(thin.stack.marginIn).toBeCloseTo(-0.753, 2);
    expect(thick.stack.marginIn).toBeCloseTo(-0.753, 2);
    expect(thin.stack.shortfallIn).toBeCloseTo(0.753, 2);
    expect(thin.stack.planIn).toBeCloseTo(76.7, 0);
    expect(thin.stack.requiredCenterY).toBeCloseTo(-7.25, 2);
    expect(thin.stack.mainCenterY).toBeCloseTo(-6.5, 2);
    expect(thin.stack.tieGapIn).toBeLessThan(2);
    // The extra sheet lowers the joists under a bend that already clears them.
    expect(thin.stack.outletClearanceIn).toBeCloseTo(2.59, 1);
    expect(thick.stack.outletClearanceIn).toBeCloseTo(3.34, 1);
    expect(thin.rules.find((rule) => rule.ruleId === "dwv.wc-tie")?.status).toBe("fail");
    expect(thick.rules.find((rule) => rule.ruleId === "dwv.wc-tie")?.status).toBe("fail");
    expect(thin.stack.note).toMatch(/below the main/);
    expect(thin.stack.note).toMatch(/part 501/);
  });
});
