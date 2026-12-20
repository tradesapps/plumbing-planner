import bathroom from "./fixtures/thomas-bathroom-2026-12-08.json";
import { describe, expect, it } from "vitest";
import { buildMembers } from "../src/framing";
import type { JobInput } from "../src/job";
import { adaptJobToLane3 } from "../src/lane3/job-input-adapter";

describe("lane3 JobInput adapter", () => {
  it("adapts the measured bathroom and keeps every authored existing hole", () => {
    const adapted = adaptJobToLane3(bathroom.job as unknown as JobInput);
    expect(adapted.status).toBe("ready");
    if (adapted.status !== "ready") throw new Error(adapted.missingInputs.join(", "));

    expect(adapted.input.fixtures).toHaveLength(4);
    expect(adapted.input.fixtures.map((fixture) => fixture.kind).sort()).toEqual([
      "clothes-washer", "lavatory", "shower", "water-closet",
    ]);
    expect(adapted.input.fixtures.find((fixture) => fixture.id === "fixture-2")?.outlet).toBe("floor");
    expect(adapted.input.fixtures.find((fixture) => fixture.id === "fixture-2")?.ventSizeIn).toBe(2);
    expect(adapted.input.fixtures.find((fixture) => fixture.id === "fixture-3")?.ventSizeIn).toBe(1.5);
    expect(adapted.input.fixtures.find((fixture) => fixture.id === "fixture-4")?.ventSizeIn).toBe(1.5);
    expect(adapted.input.fixtures.find((fixture) => fixture.id === "fixture-1")?.outlet).toBe("wall");
    expect(adapted.input.fixtures.find((fixture) => fixture.id === "fixture-1")?.flexIn).toBe(3);
    const washer = adapted.input.fixtures.find((fixture) => fixture.id === "fixture-3")!;
    expect(washer.planPosition).toBeDefined();
    expect(Math.hypot(washer.planPosition!.x - washer.drainOutlet.x,
      washer.planPosition!.y - washer.drainOutlet.y, washer.planPosition!.z - washer.drainOutlet.z)).toBeCloseTo(22.25);
    expect(adapted.input.fixtures.find((fixture) => fixture.id === "fixture-2")?.planPosition)
      .toEqual(adapted.input.fixtures.find((fixture) => fixture.id === "fixture-2")?.drainOutlet);

    expect(adapted.site.openings.map((opening) => opening.id)).toEqual([
      "hole-1", "hole-2", "hole-3", "hole-4", "floor-outlet-fixture-2", "floor-outlet-fixture-4",
      "existing-stack:subfloor", "existing-stack:plate-bottom", "existing-stack:plate-top-1", "existing-stack:plate-top-2",
    ]);
    expect(adapted.site.openings.find((opening) => opening.id === "hole-1")).toMatchObject({
      memberId: "joist-7", diameterIn: 2.25, status: "existing",
    });
    expect(adapted.project.existingHoles).toHaveLength(4);
    expect(adapted.site.members).toEqual(expect.arrayContaining(buildMembers(adapted.project)));
    expect(adapted.site.constraints.allowJoistPenetrations).toBe(false);
  });

  it("uses an authored per-fixture vent size when supplied", () => {
    const job = structuredClone(bathroom.job) as unknown as JobInput;
    job.fixtures = job.fixtures.map((fixture) => fixture.id === "fixture-4"
      ? { ...fixture, ventSizeIn: 2 } : fixture);
    const adapted = adaptJobToLane3(job);
    expect(adapted.status).toBe("ready");
    if (adapted.status === "ready") {
      expect(adapted.input.fixtures.find((fixture) => fixture.id === "fixture-4")?.ventSizeIn).toBe(2);
    }
  });

  it.each([
    ["empty job", {}],
    ["fixture with malformed coordinates", { ...bathroom.job, fixtures: [{ ...bathroom.job.fixtures[0], x: "not a coordinate" }] }],
    ["unsupported fixture", { ...bathroom.job, fixtures: [{ ...bathroom.job.fixtures[0], kind: "bathtub" }] }],
  ])("returns missing_inputs for %s without throwing", (_label, job) => {
    expect(() => adaptJobToLane3(job as unknown as JobInput)).not.toThrow();
    expect(adaptJobToLane3(job as unknown as JobInput).status).toBe("missing_inputs");
  });
});
