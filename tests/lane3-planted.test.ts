import { readFileSync } from "node:fs";
import { describe, it, expect } from "vitest";
import { cases } from "../scripts/planted/cases";
import { defaultJob, type JobInput } from "../src/job";
import { checkPortNetwork, type PortNetwork, type PortNetworkCheck } from "../src/lane3/port-network-checker";
import { adaptJobToLane3 } from "../src/lane3/job-input-adapter";
import { inspectLane3Route } from "../src/lane3/route-inspect";
import { parseLane3RouteText } from "../src/lane3/route-load";
import { loadBuiltinLane3Route } from "../src/lane3/builtin-routes";
import { searchPortNetworks } from "../src/lane3/port-network-search";
import bathroom from "./fixtures/thomas-bathroom-2026-12-08.json";

const suite = cases();
const read = (file: string) => readFileSync("findings/planted/" + file, "utf8");

function checkJob(network: PortNetwork, job: typeof suite[number]["job"]) {
  const point = (id: string) => network.ports.find(p => p.id === id)!.point;
  expect(point(network.terminals.upstreamDrainPortId!)).toEqual(job.mainDrainStart);
  expect(point(network.terminals.drainPortId)).toEqual(job.mainDrainTerminal.point);
  expect(point(network.terminals.airPortId)).toEqual(job.ventStackTerminal);
  expect(network.fixtures).toHaveLength(job.fixtures.length);
  for (const f of job.fixtures) {
    const built = network.fixtures.find(v => v.id === f.id)!;
    expect(built.kind).toBe(f.kind);
    expect(point(built.drainPortId)).toEqual(f.drainOutlet);
    expect(built.floodRimElevationIn).toBe(f.floodRimElevationIn);
  }
}

describe("known positive jobs for #24", () => {
  for (const { name, network, job } of suite) {
    const editor = { ...defaultJob(), drainOrientation: "horizontal" as const, material: job.material };
    it(name + " replays its witness through viewer import", () => {
      expect(JSON.parse(read(name + "/input.json"))).toEqual(job);
      const loaded = parseLane3RouteText(read(name + "/planted.json"));
      expect(loaded.siteOverride).toEqual(job.site);
      expect(loaded.checkerNetwork).toEqual(network);
      checkJob(network, job);
      const checked = checkPortNetwork(network, job.site, job.material);
      expect(checked.violations).toEqual([]);
      expect(checked.unsupportedRules).toEqual([]);
      expect(checked.needsReview.every(f => f.rule !== "wet-vent air path")).toBe(true);
      expect(inspectLane3Route(editor, loaded).check).toEqual(checked);
      const { graphs, ...report } = checked;
      expect(JSON.parse(read(name + "/preflight.json"))).toEqual(report);
    });

    it(name + " replays saved returns and diagnostics for every budget", () => {
      type Sample = { file: string; replay: Omit<PortNetworkCheck, "graphs"> };
      const runs: Array<{ maxBoxes: number; returned?: Sample; partial?: Sample;
        outcome: string; recovered: boolean; searchVerdict?: string; agrees?: boolean }> =
        JSON.parse(read(name + "/runs.json"));
      const budgets = [25, 3000, 12000, 100000, 400000];
      if (job.fixtures.length === 4) budgets.push(6000);
      expect(runs.map(r => r.maxBoxes)).toEqual(budgets);
      for (const run of runs) {
        const sample = run.returned ?? run.partial;
        if (!run.returned) {
          expect(run.recovered).toBe(false);
          expect(["miss", "budget_exhausted"]).toContain(run.outcome);
        }
        if (!sample) continue;
        const loaded = parseLane3RouteText(read(sample.file));
        expect(loaded.siteOverride).toEqual(job.site);
        const { graphs, ...report } = checkPortNetwork(loaded.checkerNetwork!, job.site, job.material);
        expect(report).toEqual(sample.replay);
        expect(inspectLane3Route(editor, loaded).check?.status).toBe(report.status);
        if (run.returned) {
          checkJob(loaded.checkerNetwork!, job);
          expect(run.agrees).toBe(true);
          expect(run.searchVerdict).toBe(report.status);
          expect(run.recovered).toBe(true);
          expect(report.violations).toEqual([]);
          expect(report.unsupportedRules).toEqual([]);
        }
      }
    });
  }

  for (const { name, job } of suite.slice(0, 2)) {
    it(name + " can be rediscovered from inputs alone", () => {
      const result = searchPortNetworks({ ...structuredClone(job), maxBoxes: 100000,
        maxTopologies: 10000, coarseStepIn: 12 });
      if (result.status !== "feasible") throw Error(result.status);
      checkJob(result.route, job);
      const replay = checkPortNetwork(result.route, job.site, job.material);
      expect(replay.status).toBe("screened");
      expect(result.verification.status).toBe(replay.status);
    });
  }

  it("requires the crossing and the yellow exception on the shallow joist", () => {
    for (const { name, network, job } of suite.filter(c => c.job.site.wallAlong)) {
      const plain = structuredClone(network);
      plain.pipes.find(p => p.id === "main.lead")!.penetrations = [];
      expect(checkPortNetwork(plain, job.site, job.material).violations.some(v =>
        v.rule === "framing collision" && v.objectId?.includes("joist"))).toBe(true);
      if (name !== "bracket-pvc") continue;
      const unbracketed = structuredClone(network);
      const change = unbracketed.modifications![0];
      expect(change.yellowLabel).toBe("metal-bracket");
      expect(checkPortNetwork(network, job.site, job.material).status).toBe("needs_review");
      change.kind = "enlarge-hole";
      delete change.yellowLabel;
      expect(checkPortNetwork(unbracketed, job.site, job.material).violations.some(v =>
        v.rule === "joist hole diameter")).toBe(true);
    }
  });

  it("leaves the measured shared drain rejected independently", () => {
    const adapted = adaptJobToLane3(bathroom.job as unknown as JobInput);
    if (adapted.status !== "ready") throw Error(adapted.status);
    const result = checkPortNetwork(loadBuiltinLane3Route("shared-drain").checkerNetwork!,
      adapted.site, adapted.project.material);
    expect(result.status).toBe("rejected");
    expect(result.violations).toHaveLength(16);
  });
});
