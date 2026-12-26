import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { BASE_WEIGHTS } from "../src/cost";
import type { JobInput } from "../src/job";
import { adaptJobToLane3 } from "../src/lane3/job-input-adapter";
import { checkPortNetwork, type PortNetworkCheck } from "../src/lane3/port-network-checker";
import { inspectLane3Route } from "../src/lane3/route-inspect";
import { parseLane3RouteText } from "../src/lane3/route-load";
import bathroom from "./fixtures/thomas-bathroom-2026-12-08.json";

const plates = ["plate-bottom", "plate-top-1", "plate-top-2"];
const expected = plates.map(id => ["existing-stack:" + id, -1.1875, 0]);

function stackBreakouts(result: PortNetworkCheck) {
  return result.violations
    .filter(v => v.rule === "wall face breakout" && v.objectId?.startsWith("existing-stack:"))
    .map(v => [v.objectId, v.measured, v.required]).sort();
}

function load(name: string) {
  const loaded = parseLane3RouteText(readFileSync(`findings/phase6/${name}-route.json`, "utf8"));
  if (!loaded.checkerNetwork) throw new Error(loaded.conversionError ?? name);
  // The estimated as-built file carries alternate studs. Always use the measured framing here.
  return { ...loaded, checkerNetwork: loaded.checkerNetwork, siteOverride: undefined };
}

describe.each(["ABS", "PVC"] as const)("Issue 24 · measured site (%s)", material => {
  const job = { ...bathroom.job, material } as unknown as JobInput;
  const adapted = adaptJobToLane3(job);
  if (adapted.status !== "ready") throw new Error(adapted.missingInputs.join(", "));
  const { site } = adapted;

  it("locates the three existing plate conflicts before selecting a route", () => {
    expect(adapted.project.material).toBe(material);
    expect(site.constraints.allowBumpOut).toBe(false);
    for (const id of plates) {
      const plate = site.members.find(m => m.id === id)!;
      const hole = site.openings.find(o => o.id === "existing-stack:" + id)!;
      expect(hole).toMatchObject({ memberId: id, status: "existing", axis: "y",
        center: { x: 52, z: 0 }, diameterIn: 2.375 });
      expect([plate.box.min.z, plate.box.max.z]).toEqual([0, 3.5]);
      expect(hole.center.z - hole.diameterIn / 2 - plate.box.min.z).toBe(-1.1875);
    }
  });

  it.each(["shared-drain", "as-built-estimated"])(
    "reproduces all three in the viewer and direct replay of %s", name => {
      const loaded = load(name);
      const route = loaded.checkerNetwork;
      expect(route.fixtures.map(f => f.kind).sort()).toEqual(["clothes-washer", "lavatory", "shower", "water-closet"]);
      const result = checkPortNetwork(route, site, material);
      expect(result.status).toBe("rejected");
      expect(stackBreakouts(result)).toEqual(expected);
      expect(inspectLane3Route(job, loaded).check).toEqual(result);
      if (name === "shared-drain") expect(result.violations).toHaveLength(material === "ABS" ? 16 : 17);
    });

  it("isolates the permission check with the same covering chase", () => {
    const route = load("shared-drain").checkerNetwork;
    const id = "stack-chase";
    route.modifications = [...(route.modifications ?? []), {
      id, kind: "bump-out", tier: 1, yellowLabel: "wall-bump-out", amountIn: 3.5,
      from: { x: 49, y: 0, z: -3.5 }, to: { x: 55, y: 98, z: 3.5 }, cost: BASE_WEIGHTS.bump,
    }];
    const result = checkPortNetwork(route, site, material);
    expect(result.violations).toContainEqual(expect.objectContaining({ rule: "bump-out permission", objectId: id }));
    expect(stackBreakouts(result)).toEqual(expected);

    // Counterfactual diagnostic only. The measured job and baseline site stay unchanged.
    const withPermission = { ...site, constraints: { ...site.constraints, allowBumpOut: true } };
    const control = checkPortNetwork(route, withPermission, material);
    expect(control.needsReview).toContainEqual(expect.objectContaining({ rule: "yellow wall bump-out", objectId: id }));
    expect(control.status).toBe("rejected");
    expect(control.violations).toHaveLength(material === "ABS" ? 11 : 12);
    expect(control.violations).toEqual(result.violations.filter(v =>
      v.rule !== "wall face breakout" && v.rule !== "bump-out permission"));
    expect(site.constraints.allowBumpOut).toBe(false);
  });
});

// This negative control records a failed attempt. A passing test here is
// evidence of reproducible rejection, not the acceptance gate in issue 24.
describe.each(["ABS", "PVC"] as const)("Issue 24 · priced chase trial (%s)", material => {
  it("changes only chase permission and isolates the WC fall after JSON import", () => {
    const job = { ...bathroom.job, material } as unknown as JobInput;
    const adapted = adaptJobToLane3(job);
    if (adapted.status !== "ready") throw new Error(adapted.missingInputs.join(", "));
    const site = { ...adapted.site, constraints: { ...adapted.site.constraints, allowBumpOut: true } };
    const loaded = parseLane3RouteText(readFileSync("findings/issue24/yellow-chase.json", "utf8"));
    expect(loaded.siteOverride).toEqual(site);
    const route = loaded.checkerNetwork!;
    expect(route.fixtures.map(f => f.kind).sort()).toEqual(["clothes-washer", "lavatory", "shower", "water-closet"]);
    const at = (id: string) => route.ports.find(p => p.id === id)!.point;
    expect(at(route.terminals.upstreamDrainPortId!)).toEqual({ x: 54, y: -6, z: 72 });
    expect(at(route.terminals.drainPortId)).toEqual({ x: 54, y: -9, z: 216 });
    expect(at(route.terminals.airPortId)).toEqual({ x: 52, y: 96.05, z: 0 });
    expect(route.modifications).toContainEqual(expect.objectContaining({
      kind: "bump-out", yellowLabel: "wall-bump-out", cost: BASE_WEIGHTS.bump, amountIn: 3.5,
    }));
    expect(route.modifications!.some(m => m.kind === "joist-bore" || m.kind === "move-hole")).toBe(false);
    expect(loaded.saved.pipes.filter(p => p.service === "drain" && p.supplementalVent)).toHaveLength(6);
    const result = checkPortNetwork(route, site, material);
    const inspected = inspectLane3Route(job, loaded);
    expect(inspected.check).toEqual(result);
    expect(inspected.fittingSpace?.blockers).toEqual([]);
    expect(result.status).toBe("rejected");
    expect(result.unsupportedRules).toEqual([]);
    expect(result.violations).toEqual([expect.objectContaining({
      rule: "trap arm fall", objectId: "fixture-2", required: 3,
    })]);
    const drop = at("fixture-2.outlet").y - at("closet-bend.in").y;
    const arm = at("closet-bend.out").y - at("wc-wet.run-in").y;
    expect(drop).toBeGreaterThan(3);
    expect(result.violations[0].measured).toBeCloseTo(drop + arm, 8);
    expect(result.violations[0].measured).toBeCloseTo(5.180811, 6);
    expect(result.needsReview).toHaveLength(13);
    expect(result.warnings).toHaveLength(18);
  });
});
