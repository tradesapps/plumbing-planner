/**
 * @vitest-environment jsdom
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import bathroom from "./fixtures/thomas-bathroom-2026-12-08.json";
import type { JobInput } from "../src/job";
import { adaptJobToLane3 } from "../src/lane3/job-input-adapter";
import { loadBuiltinLane3Route } from "../src/lane3/builtin-routes";
import { inspectLane3Route, inspectOpenings } from "../src/lane3/route-inspect";
import { parseLane3RouteJson, parseLane3RouteText, readImportedLane3Route } from "../src/lane3/route-load";
import { lane3ToScene, sceneToLane3 } from "../src/lane3/viewer-coords";
import { disp } from "../src/scene";
import { ensureLane3ImportInput } from "../src/lane3-viewer";
import { IMPORT_FILE_ACCEPT } from "../src/import-file";

const job = bathroom.job as unknown as JobInput;

describe("Lane 3 viewer coordinates", () => {
  it("maps Lane 3 world inches onto the same Three.js frame as scene.ts", () => {
    const adapted = adaptJobToLane3(job);
    expect(adapted.status).toBe("ready");
    if (adapted.status !== "ready") return;
    const hole = adapted.site.openings.find((opening) => opening.id === "hole-1");
    expect(hole).toBeTruthy();
    expect(hole!.center.z).toBeCloseTo(30, 6);
    const sceneHole = lane3ToScene(hole!.center);
    const drawn = disp(hole!.center);
    expect(sceneHole).toEqual({ x: drawn.x, y: drawn.y, z: drawn.z });
    expect(sceneHole.x).toBeCloseTo(hole!.center.x, 9);
    expect(sceneHole.y).toBeCloseTo(30, 6);
    expect(sceneHole.z).toBeCloseTo(hole!.center.y, 9);
    expect(sceneToLane3(sceneHole)).toEqual(hole!.center);

    const stackMember = adapted.site.members.find((member) => member.id === "joist-1");
    expect(stackMember).toBeTruthy();
    const memberScene = lane3ToScene({
      x: (stackMember!.box.min.x + stackMember!.box.max.x) / 2,
      y: (stackMember!.box.min.y + stackMember!.box.max.y) / 2,
      z: (stackMember!.box.min.z + stackMember!.box.max.z) / 2,
    });
    expect(memberScene.y).toBeCloseTo((stackMember!.box.min.z + stackMember!.box.max.z) / 2, 9);
    expect(memberScene.z).toBeCloseTo((stackMember!.box.min.y + stackMember!.box.max.y) / 2, 9);
  });

  it("keeps the measured stack at plan z = 0 and the moved holes at z = 40.75", () => {
    const loaded = loadBuiltinLane3Route("shared-drain");
    const stack = loaded.network.ports.find((port) => port.id === "stack.terminal");
    expect(stack?.point).toMatchObject({ x: 52, z: 0 });
    expect(lane3ToScene(stack!.point).y).toBe(0);
    const moved = (loaded.saved.proposedOpenings ?? []).filter((opening) => opening.id.startsWith("moved:"));
    expect(moved.length).toBeGreaterThanOrEqual(3);
    expect(moved.every((opening) => Math.abs(opening.center.z - 40.75) < 1e-6)).toBe(true);
    const adapted = adaptJobToLane3(job);
    if (adapted.status !== "ready") throw new Error("bathroom job");
    const existing = adapted.site.openings.filter((opening) => /^hole-[1-4]$/.test(opening.id));
    expect(existing).toHaveLength(4);
    expect(existing.every((opening) => Math.abs(opening.center.z - 30) < 1e-6)).toBe(true);
  });
});

describe("Lane 3 route loading", () => {
  it("loads the three built-in phase 6 routes, including wrapped sidecars", () => {
    const shared = loadBuiltinLane3Route("shared-drain");
    expect(shared.saved.selection?.searchTier).toBe(1);
    expect(shared.checkerNetwork).toBeTruthy();
    expect(shared.saved.pipes.some((pipe) => pipe.supplementalVent)).toBe(true);

    const hand = loadBuiltinLane3Route("hand-built");
    expect(hand.title).toMatch(/candidate 1835/i);
    expect(hand.network.pipes.length).toBeGreaterThan(0);

    const asBuilt = loadBuiltinLane3Route("as-built");
    expect(asBuilt.siteOverride?.members.length).toBeGreaterThan(0);
    expect(asBuilt.coordinateNotes.length).toBeGreaterThan(0);
  });

  it("accepts a raw PortNetwork and a SavedRoute from disk text", async () => {
    const raw = readFileSync("findings/phase6/shared-drain-route.json", "utf8");
    const parsed = parseLane3RouteText(raw, "shared-drain-route.json");
    expect(parsed.saved.ports.length).toBeGreaterThan(0);
    const imported = await readImportedLane3Route(new Blob([raw], { type: "application/json" }), "shared-drain-route.json");
    expect(imported.checkerNetwork?.pipes.length).toBe(parsed.network.pipes.length);
    const wet = parseLane3RouteJson({
      ports: [],
      pipes: [{ id: "p", fromPortId: "a", toPortId: "b", sizeIn: 2, service: "wet-vent" }],
      fittings: [],
      connections: [],
      fixtures: [],
      terminals: { drainPortId: "a", airPortId: "b" },
    });
    expect(wet.network.pipes[0].service).toBe("wet-vent");
  });

  it("keeps a Safari-compatible Lane 3 file picker in the document", () => {
    const input = ensureLane3ImportInput(document);
    expect(input.isConnected).toBe(true);
    expect(input.accept).toBe(IMPORT_FILE_ACCEPT);
    expect(ensureLane3ImportInput(document)).toBe(input);
  });
});

describe("Lane 3 live inspection", () => {
  it("runs the checker and fitting-space audit on the shared drain against the measured bathroom", () => {
    const loaded = loadBuiltinLane3Route("shared-drain");
    const inspection = inspectLane3Route(job, loaded);
    expect(inspection.jobReady).toBe(true);
    expect(inspection.check).toBeTruthy();
    expect(["screened", "needs_review", "rejected", "unsupported"]).toContain(inspection.check!.status);
    expect(inspection.selection).toMatchObject({
      searchTier: 1,
      yellowAlternative: true,
      stationSweepScope: "local",
      stationSweepStatus: "unresolved",
      optimizationComplete: false,
    });
    expect(inspection.fittingSpace?.pieces.length).toBeGreaterThan(0);
    const moved = inspection.openings.filter((row) => row.moved);
    expect(moved.some((row) => row.id === "hole-2" && row.status === "existing")).toBe(true);
    expect(moved.some((row) => row.status === "proposed" && Math.abs(row.center.z - 40.75) < 1e-6)).toBe(true);
    expect(inspection.modifications.some((change) => change.kind === "move-hole" && change.replacesOpeningId === "hole-2")).toBe(true);
    expect(inspection.modifications.some((change) => change.kind === "stud-sister")).toBe(true);
  });

  it("lists existing openings beside proposed bores and flags zero-spare rows", () => {
    const loaded = loadBuiltinLane3Route("shared-drain");
    const adapted = adaptJobToLane3(job);
    if (adapted.status !== "ready") throw new Error("bathroom job");
    const rows = inspectOpenings(adapted.site, loaded.network);
    expect(rows.some((row) => row.status === "existing" && row.id === "hole-1")).toBe(true);
    expect(rows.some((row) => row.status === "proposed")).toBe(true);
    expect(rows.every((row) => row.spareIn === null || Number.isFinite(row.spareIn))).toBe(true);
  });
});
