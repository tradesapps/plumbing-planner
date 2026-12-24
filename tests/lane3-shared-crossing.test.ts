import { expect, it } from "vitest";
import type { JobInput } from "../src/job";
import { adaptJobToLane3 } from "../src/lane3/job-input-adapter";
import { checkPortNetwork } from "../src/lane3/port-network-checker";
import { searchPortNetworks } from "../src/lane3/port-network-search";
import bathroom from "./fixtures/thomas-bathroom-2026-12-08.json";

it.each([30, 34.5])("tries dry arms and selects the wall-vented collector for shower z = %s", (z) => {
  const job = structuredClone(bathroom.job);
  const shower = job.fixtures.find((fixture) => fixture.kind === "shower")!;
  shower.y = `${z}"`;
  for (const hole of job.holes) hole.y = `${z}"`;
  // Neither the fixture IDs nor the opening IDs select this family.
  for (const fixture of job.fixtures) fixture.id = fixture.kind;
  for (const hole of job.holes) hole.id = `existing-${hole.which}`;
  const adapted = adaptJobToLane3(job as unknown as JobInput, { maxBoxes: 6 });
  if (adapted.status !== "ready") throw new Error(adapted.missingInputs.join(", "));
  const { input, site } = adapted;
  const before = structuredClone(site.openings);
  let dryCrossings = 0;
  const crossingRoutes: Array<Parameters<NonNullable<typeof input.onCandidateEvaluated>>[0]> = [];
  const collectorRoutes: Array<Parameters<NonNullable<typeof input.onCandidateEvaluated>>[0]> = [];
  const result = searchPortNetworks({ ...input, onCandidateEvaluated(network, _check, context) {
    if (context?.candidateFamily === "shared-crossing" && network.fixtures.every(f => f.ventMode === "dry"))
      dryCrossings++;
    if (context?.candidateFamily === "shared-crossing") crossingRoutes.push(network);
    collectorRoutes.push(network);
  } });
  expect(dryCrossings).toBeGreaterThan(0);
  expect(result.status).not.toBe("feasible");
  const route = collectorRoutes.find((candidate) =>
    candidate.fixtures.length === 4
    && candidate.fixtures.filter((f) => f.ventMode === "dry").map((f) => f.kind).sort().join() === "clothes-washer,lavatory"
    && candidate.modifications?.some((modification) => modification.kind === "move-hole"))
    ?? crossingRoutes.find((candidate) =>
      candidate.modifications?.some((modification) => modification.kind === "move-hole")
      && candidate.fixtures.length === 4)
    ?? crossingRoutes[0];
  expect(route).toBeDefined();
  const check = checkPortNetwork(route, site);
  expect(check.status).toBe("rejected");
  expect(check.violations.some((finding) => finding.rule === "move-hole new penetration"
    || finding.rule === "horizontal dry vent slope" || finding.rule === "fitting space"
    || finding.rule === "wall face breakout")).toBe(true);
  expect(check.unsupportedRules).toEqual([]);
  expect(route.fixtures).toHaveLength(4);
  expect(route.fixtures.filter(f => f.ventMode === "dry").map(f => f.kind).sort())
    .toEqual(["clothes-washer", "lavatory"]);
  expect(site.openings).toEqual(before);
  expect(route.modifications?.some((m) => m.kind === "joist-bore")).toBe(false);
  const moves = route.modifications!.filter((m) => m.kind === "move-hole");
  expect(moves.map((m) => m.replacesOpeningId).sort()).toEqual(["existing-4", "existing-5", "existing-6"]);
  for (const m of moves) {
    const hole = before.find((o) => o.id === m.replacesOpeningId)!;
    expect(m.from).toEqual(hole.center);
    expect(m.to!.x).toBe(hole.center.x);
    expect(m.to!.z).toBeCloseTo(z + 10.75);
    expect(m.cost).toBeGreaterThan(0);
    const uses = route.pipes.filter((p) => p.penetrations?.some((u) => u.openingId === m.openingId));
    expect(uses).toHaveLength(1);
    if (hole.id === "existing-4") expect(uses[0].id).toMatch(/^shared\.shower\./);
  }
  const ports = new Map(route.ports.map((p) => [p.id, p.point]));
  const join = ports.get("wye.lavatory.branch")!;
  expect(join.z).toBeCloseTo(z + 10.75);
  expect(join.x).toBeGreaterThan(moves.find((m) => m.replacesOpeningId === "existing-4")!.to!.x);
  expect(join.x).toBeLessThan(moves.find((m) => m.replacesOpeningId === "existing-5")!.to!.x);
  const joist = site.members.find((m) => m.id === "joist-3")!;
  expect(ports.get("drop.clothes-washer.to")!.x).toBeGreaterThan(joist.box.max.x);
  for (const pipe of route.pipes.filter((p) => p.drainFlow)) {
    const a = ports.get(pipe.fromPortId)!, b = ports.get(pipe.toPortId)!;
    const run = Math.hypot(a.x - b.x, a.z - b.z);
    if (run > 0) expect((a.y - b.y) * 12 / run).toBeCloseTo(0.25, 6);
  }
});
