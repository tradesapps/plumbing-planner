import { describe, expect, it } from "vitest";
import { BASE_WEIGHTS } from "../src/cost";
import type { JobInput } from "../src/job";
import { adaptJobToLane3 } from "../src/lane3/job-input-adapter";
import { checkPortNetwork, type PortNetwork } from "../src/lane3/port-network-checker";
import { assignWallDrops, searchPortNetworks, type PortNetworkSearchInput } from "../src/lane3/port-network-search";
import bathroom from "./fixtures/thomas-bathroom-2026-12-08.json";

// Stop at the first independently checked network. This tests the actual
// bounded fallback without claiming that a rejected prefix solves the job.
function firstBundle(job: JobInput, configure?: (input: PortNetworkSearchInput) => void) {
  const adapted = adaptJobToLane3(job, { maxBoxes: 1 });
  if (adapted.status !== "ready") throw new Error(adapted.missingInputs.join(", "));
  configure?.(adapted.input);
  const stop = new Error("first bundled route checked");
  let route: PortNetwork | undefined;
  try {
    searchPortNetworks({ ...adapted.input, onCandidateEvaluated(network, _report, context) {
      if (context?.stage !== "bundled-tier1-coarse") return;
      route = network;
      throw stop;
    } });
  } catch (error) {
    if (error !== stop) throw error;
  }
  if (!route) throw new Error("No bundled candidate reached the checker");
  return { route, input: adapted.input, checked: checkPortNetwork(route, adapted.site) };
}

describe("wall runs on a fixed main", () => {
  it("carries coordinated drops into the first bounded candidate and pairs both bores on one sister", () => {
    const { route, input, checked } = firstBundle(bathroom.job as unknown as JobInput);
    const drops = assignWallDrops(input);
    expect(drops.size).toBe(2);
    const ports = new Map(route.ports.map((p) => [p.id, p.point]));
    for (const [id, along] of drops) {
      const drop = route.pipes.find((p) => p.id === `drop.${id}`)!;
      expect(ports.get(drop.fromPortId)!.x).toBeCloseTo(along);
    }
    expect(checked.violations.filter((v) => v.rule === "stud sister overlap" || v.rule === "site framing data" ||
      v.rule === "stud sister paired bore" || (v.rule === "pipe clearance" &&
        v.objectId?.split("/").every((id) => id.startsWith("wall-run."))))).toEqual([]);
    const changes = route.modifications!.filter((m) => m.kind === "stud-sister" && m.memberId === "stud-3");
    expect(changes).toHaveLength(1);
    const sister = changes[0];
    expect(sister.cost).toBe(2 * BASE_WEIGHTS.stud);
    expect(sister.openingIds).toHaveLength(4);
    const pairs = route.pipes.map((p) => p.penetrations?.filter((use) =>
      sister.openingIds!.includes(use.openingId)) ?? []).filter((uses) => uses.length);
    expect(pairs).toHaveLength(2);
    for (const pair of pairs) {
      expect(pair.map((use) => use.memberId).sort()).toEqual(["stud-3",
        `stud-3:sister:${sister.sisterSide === -1 ? "negative" : "positive"}`]);
    }
    expect(checked.unsupportedRules).toEqual([]);
    const vanity = route.modifications!.find((m) => m.kind === "stud-sister" && m.memberId === "stud-5");
    expect(vanity?.sisterSide).toBe(-1);
    expect(checked.violations.filter((v) => v.objectId?.includes("/stud-5"))).toEqual([]);
  });

  it("places a dry washer after the wet shower before scoring the early bundle", () => {
    const { route, checked } = firstBundle(bathroom.job as unknown as JobInput, (input) => {
      input.fixtures.find((f) => f.kind === "shower")!.dryVentAllowed = false;
      input.fixtures.find((f) => f.kind === "clothes-washer")!.wetVentAllowed = false;
    });
    const order = route.fixtures.map((f) => f.kind);
    expect(order).toHaveLength(4);
    expect(order.indexOf("shower")).toBeLessThan(order.indexOf("clothes-washer"));
    expect(route.fixtures.find((f) => f.kind === "shower")?.ventMode).toBe("wet");
    expect(route.fixtures.find((f) => f.kind === "clothes-washer")?.ventMode).toBe("dry");
    expect(checked.unsupportedRules).toEqual([]);
  });

  it("does not duplicate wood when two drains at different elevations cross the same stud", () => {
    const job = structuredClone(bathroom.job) as unknown as JobInput;
    const lav = job.fixtures.find((f) => f.kind === "lavatory")!;
    lav.x = '18"';
    lav.z = '18"';
    const { route, checked } = firstBundle(job);
    const sisters = route.modifications!.filter((m) => m.kind === "stud-sister" && m.memberId === "stud-3");
    expect(sisters).toHaveLength(1);
    const through = route.pipes.filter((p) => p.id.startsWith("wall-run.") &&
      p.penetrations?.some((use) => use.memberId === "stud-3"));
    expect(through).toHaveLength(2);
    for (const pipe of through) {
      expect(pipe.penetrations!.filter((use) => sisters[0].openingIds!.includes(use.openingId))).toHaveLength(2);
    }
    expect(checked.violations.filter((v) => ["stud sister overlap", "site framing data"].includes(v.rule))).toEqual([]);
  });
});
