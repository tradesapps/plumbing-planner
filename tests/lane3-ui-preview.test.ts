import { describe, expect, it } from "vitest";
import bathroom from "./fixtures/thomas-bathroom-2026-12-08.json";
import { defaultJob, type JobInput } from "../src/job";
import { checkPortNetwork } from "../src/lane3/port-network-checker";
import {
  checkSavedLane3Network,
  displayedRouteAccepted,
  estimatedAsBuiltFile,
  findingCount,
  rankRejected,
  runLane3Preview,
  searchStatusExplanation,
  searchStatusLabel,
  type RankedRejectedCandidate,
} from "../src/lane3-preview";
import { lane3ViewSvg } from "../src/lane3-views";
import { adaptJobToLane3 } from "../src/lane3/job-input-adapter";

const measured = bathroom.job as unknown as JobInput;

describe("Lane 3 UI preview", () => {
  it("keeps classic as the default job router", () => {
    expect(defaultJob().router).toBeUndefined();
    expect(measured.router === undefined || measured.router === "classic" || measured.router === "lane").toBe(true);
    expect(measured.fixtures.some((fixture) => fixture.kind === "shower")).toBe(true);
  });

  it("labels a capped search as unresolved rather than infeasible", () => {
    expect(searchStatusLabel("budget_exhausted")).toMatch(/Unresolved/);
    expect(searchStatusLabel("budget_exhausted")).not.toMatch(/[Ii]nfeasible/);
    expect(searchStatusExplanation("budget_exhausted")).toMatch(/not infeasible/);
    expect(searchStatusLabel("infeasible")).toMatch(/Infeasible/);
    expect(displayedRouteAccepted("budget_exhausted", {
      status: "rejected",
      violations: [],
      warnings: [],
      needsReview: [],
      unsupportedRules: [],
      graphs: { drain: [], air: [] },
    })).toBe(false);
    expect(displayedRouteAccepted("feasible", {
      status: "rejected",
      violations: [{ rule: "pipe clearance", severity: "violation", message: "overlap" }],
      warnings: [],
      needsReview: [],
      unsupportedRules: [],
      graphs: { drain: [], air: [] },
    })).toBe(false);
  });

  it("ranks the closest rejected candidate by hard findings first", () => {
    const worse: RankedRejectedCandidate = {
      network: { ports: [], pipes: [], fittings: [], connections: [], fixtures: [], terminals: { drainPortId: "d", airPortId: "a" } },
      check: {
        status: "rejected",
        violations: [
          { rule: "a", severity: "violation", message: "a" },
          { rule: "b", severity: "violation", message: "b" },
        ],
        warnings: [],
        needsReview: [],
        unsupportedRules: [],
        graphs: { drain: [], air: [] },
      },
      findingCount: 2,
    };
    const closer: RankedRejectedCandidate = {
      ...worse,
      check: { ...worse.check, violations: [{ rule: "a", severity: "violation", message: "a" }] },
      findingCount: 1,
    };
    expect(rankRejected(closer, worse)).toBeLessThan(0);
    expect(findingCount(closer.check)).toBe(1);
  });

  it("checks the estimated as-built network with the independent checker", () => {
    const file = estimatedAsBuiltFile();
    expect(file.network.fixtures.some((fixture) => fixture.kind === "shower")).toBe(true);
    const sidecar = checkSavedLane3Network(measured, file, "estimated-sidecar");
    expect("kind" in sidecar).toBe(false);
    if ("kind" in sidecar) return;
    expect(sidecar.check.status).toBe("rejected");
    expect(sidecar.check.violations).toHaveLength(19);
    expect(sidecar.check.warnings).toHaveLength(19);
    expect(sidecar.check.needsReview).toHaveLength(0);
    expect(sidecar.check.unsupportedRules).toHaveLength(0);
    const baseline = checkSavedLane3Network(measured, file, "current-job");
    expect("kind" in baseline).toBe(false);
    if ("kind" in baseline) return;
    expect(baseline.check.violations).toHaveLength(22);
    const again = checkPortNetwork(file.network, file.siteOverride);
    expect(again.violations).toHaveLength(sidecar.check.violations.length);
    const svg = lane3ViewSvg(file.network, sidecar.site, sidecar.check.violations, "top", sidecar.title);
    expect(svg).toContain("<svg");
    expect(svg).toContain("#e66a00");
  });

  it("runs a capped measured-bathroom preview and keeps a rejected candidate unaccepted", () => {
    const adapted = adaptJobToLane3(measured, { maxTopologies: 10000, maxBoxes: 1, coarseStepIn: 12 });
    expect(adapted.status).toBe("ready");
    if (adapted.status !== "ready") return;
    expect(adapted.input.fixtures.some((fixture) => fixture.kind === "shower")).toBe(true);
    const preview = runLane3Preview(measured, { maxBoxes: 1 });
    expect(preview.kind).toBe("search");
    if (preview.kind !== "search") return;
    expect(preview.search.status).not.toBe("infeasible");
    expect(["budget_exhausted", "unresolved", "unsupported", "feasible"]).toContain(preview.search.status);
    if (preview.search.status !== "feasible") {
      expect(preview.displayed?.accepted).not.toBe(true);
      expect(preview.displayed?.source).toBe("closest-rejected");
      expect(preview.displayed?.check.violations.length ?? 0).toBeGreaterThan(0);
    }
    if (preview.displayed) {
      const independent = checkPortNetwork(preview.displayed.network, preview.site);
      expect(independent.status).toBe(preview.displayed.check.status);
      expect(independent.violations).toHaveLength(preview.displayed.check.violations.length);
    }
  }, 30000);
});
