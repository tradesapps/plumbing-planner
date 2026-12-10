import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { analyze } from "../src/analyze";
import { buildJobProject, type JobInput } from "../src/job";
import { fromJoistIn, inchesField } from "../src/obstacles";
import { closetGeometry } from "../src/wc-stack";

function realJob(): JobInput {
  return JSON.parse(readFileSync(new URL("./fixtures/thomas-job-real.json", import.meta.url), "utf8")) as JobInput;
}

function stackAt(inches: number, fromJoist?: string) {
  const job = realJob();
  // Read the file's finished-floor drainZ at the file's own subfloor, then change the floor.
  job.drainFromJoist = fromJoist ?? inchesField(fromJoistIn(job.drainFromJoist, job.drainZ, 1.5));
  job.subfloorLayers = 1;
  job.subfloorLayerIn = inches;
  job.catalogFittings = true;
  const built = buildJobProject(job);
  if (!built.ok) throw new Error(built.errors.map((error) => error.message).join(" "));
  const analysis = analyze(built.project);
  return {
    stack: analysis.wcStack,
    main: built.project.runs.find((run) => run.id === "main-drain"),
    rules: analysis.rules,
    problems: built.problems,
  };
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

  it("moves the stated main with the joists, so the extra sheet closes the tie by 0.75 inch", () => {
    const thin = stackAt(0.75);
    const thick = stackAt(1.5);
    // The closet outlet is fixed by the bend. The run to this main has no fall left for a 22.5° entry, so the branch is not built.
    expect(thin.stack).toBeUndefined();
    expect(thick.stack).toBeUndefined();
    expect(thin.main?.points[0].y).toBeCloseTo(-5.25, 2);
    expect(thick.main?.points[0].y).toBeCloseTo(-6, 2);
    expect(thin.problems.some((problem) => /water closet has no valid route[\s\S]*22\.5°/.test(problem.message))).toBe(true);
    expect(thick.problems.some((problem) => /water closet has no valid route[\s\S]*22\.5°/.test(problem.message))).toBe(true);
  });
});
