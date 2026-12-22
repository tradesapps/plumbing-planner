import { beforeAll, describe, expect, it } from "vitest";
import bathroom from "./fixtures/thomas-bathroom-2026-12-08.json";
import type { JobInput } from "../src/job";
import { adaptJobToLane3 } from "../src/lane3/job-input-adapter";
import { checkPortNetwork, type PortNetwork } from "../src/lane3/port-network-checker";
import { searchPortNetworks } from "../src/lane3/port-network-search";
import { toCheckerNetwork, toSavedRoute, type SavedRoute } from "../src/lane3/saved-route";

describe("saving shared drains", () => {
  const adapted = adaptJobToLane3(bathroom.job as unknown as JobInput, { maxBoxes: 8 });
  if (adapted.status !== "ready") throw new Error("Missing measured site");
  const { input, site } = adapted;
  let original: PortNetwork;
  let saved: SavedRoute;

  beforeAll(() => {
    const result = searchPortNetworks(input);
    if (result.status !== "feasible") throw new Error(result.status);
    original = structuredClone(result.route);
    saved = JSON.parse(JSON.stringify(toSavedRoute(result)));
    expect(result.route).toEqual(original);
  }, 120000);

  it("saves the six physical drains and reproduces both graphs and every finding", () => {
    const shared = saved.pipes.filter(p => p.supplementalVent);
    expect(shared.map(p => p.id).sort()).toEqual([
      "arm.fixture-1.downstream.1", "arm.fixture-1.downstream.2", "drop.fixture-1",
      "shared.fixture-4.1", "shared.fixture-4.2", "wall-run.fixture-1",
    ]);
    expect(shared.every(p => p.service === "drain" && p.sizeIn === 2 && p.drainFlow)).toBe(true);
    expect(saved.pipes.some(p => p.service === "wet-vent")).toBe(false);
    expect(saved.selection).toMatchObject({ yellowAlternative: true, stationSweepScope: "local", optimizationComplete: false });
    const restored = toCheckerNetwork(saved);
    // JSON serializes -0 in port axes as 0. Compare both networks in JSON
    // form, then compare the actual checker results without normalization.
    expect(restored).toEqual(JSON.parse(JSON.stringify(original)));
    const checked = checkPortNetwork(restored, site);
    expect(checked).toEqual(checkPortNetwork(original, site));
    expect(checked.needsReview).toHaveLength(11);
    expect(checked.violations).toEqual([]);
    expect(checked.unsupportedRules).toEqual([]);
  });

  it("does not infer missing air links or turn a dry vent into a drain", () => {
    const edited = structuredClone(saved);
    delete edited.pipes.find(p => p.id === "drop.fixture-1")!.supplementalVent;
    expect(checkPortNetwork(toCheckerNetwork(edited), site).needsReview)
      .toContainEqual(expect.objectContaining({ rule: "wet-vent air path" }));
    edited.pipes.find(p => p.service === "dry-vent")!.supplementalVent = true;
    expect(() => toCheckerNetwork(edited)).toThrow(/expected a drain/);
  });

  it("preserves old graph tags and separate takeoff declarations", () => {
    const legacy = { ...original, supplementalVentPipeIds: ["arm.fixture-4.upstream"] };
    expect(toCheckerNetwork(legacy)).toEqual(legacy);
  });
});
