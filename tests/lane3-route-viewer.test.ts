/**
 * @vitest-environment jsdom
 */
import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import bathroom from "./fixtures/thomas-bathroom-2026-12-08.json";
import realFixture from "../public/fixtures/thomas-job-real.json";
import { defaultJob, type JobInput } from "../src/job";
import { adaptJobToLane3 } from "../src/lane3/job-input-adapter";
import { loadBuiltinLane3Route } from "../src/lane3/builtin-routes";
import { inspectLane3Route, inspectOpenings } from "../src/lane3/route-inspect";
import { parseLane3RouteJson, parseLane3RouteText, readImportedLane3Route } from "../src/lane3/route-load";
import { connectedPipeSizes, schematicFittingSizeIn, shiftNetworkX, stackLabelFromRoute, wallStackView } from "../src/lane3/route-view";
import { lane3ToScene, sceneToLane3 } from "../src/lane3/viewer-coords";
import { disp } from "../src/scene";
import { renderLane3Inspector } from "../src/lane3-inspector";
import { Lane3RouteViewer, ensureLane3ImportInput, type Lane3ViewerHost } from "../src/lane3-viewer";
import { IMPORT_FILE_ACCEPT } from "../src/import-file";
import { coerceSave, loadLocal, saveLocal } from "../src/storage";
import { buildJobProject } from "../src/job";
import { createSampleProject } from "../src/sample";
import { restoreEditorSession, snapshotEditorSession, type Lane3EditorSession } from "../src/lane3-editor-bridge";
import { observeViewportResize, viewportCssSize } from "../src/viewport-resize";
import * as inspectorModule from "../src/lane3-inspector";

const job = bathroom.job as unknown as JobInput;
const realJob = realFixture as unknown as JobInput;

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
      ports: [
        { id: "a", componentId: "a", role: "out", point: { x: 0, y: 0, z: 0 }, axis: { x: 1, y: 0, z: 0 } },
        { id: "b", componentId: "b", role: "in", point: { x: 12, y: 0, z: 0 }, axis: { x: -1, y: 0, z: 0 } },
      ],
      pipes: [{ id: "p", fromPortId: "a", toPortId: "b", sizeIn: 2, service: "wet-vent" }],
      fittings: [],
      connections: [],
      fixtures: [],
      terminals: { drainPortId: "a", airPortId: "b" },
    });
    expect(wet.network.pipes[0].service).toBe("wet-vent");
  });

  it("keeps checker-rejected built-in networks inspectable after drawable validation", () => {
    const hand = parseLane3RouteJson(JSON.parse(readFileSync("findings/phase6/hand-built-route.json", "utf8")));
    const estimated = parseLane3RouteJson(JSON.parse(readFileSync("findings/phase6/as-built-estimated-route.json", "utf8")));
    expect(hand.saved.ports.every((port) => port && Number.isFinite(port.point.x))).toBe(true);
    expect(estimated.saved.fittings.every((fitting) => Array.isArray(fitting.ports))).toBe(true);
  });

  it("rejects undrawable imports before they can replace a route", () => {
    expect(() => parseLane3RouteJson({ ports: [null], pipes: [], fittings: [] })).toThrow(/drawable|finite 3D point/i);
    expect(() => parseLane3RouteJson({
      ports: [{ id: "a", componentId: "a", role: "out", point: { x: 0, y: 0, z: 0 }, axis: { x: 1, y: 0, z: 0 } }],
      pipes: [],
      fittings: [{}],
      connections: [],
    })).toThrow(/fitting/i);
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
    for (const id of ["existing-stack:plate-top-1", "existing-stack:plate-top-2"]) {
      const row = rows.find((item) => item.id === id);
      expect(row?.edgeMarginIn).toBeCloseTo(-1.1875, 6);
      expect(row?.pipeClearanceIn).toBeCloseTo(0, 6);
      expect(row?.breakout).toBe(true);
    }
  });
});

function mockHost(editorJob: JobInput): Lane3ViewerHost & { editorJob: JobInput; banners: string[] } {
  const results = document.createElement("div");
  const controls = document.createElement("div");
  const banners: string[] = [];
  const host: Lane3ViewerHost & { editorJob: JobInput; banners: string[] } = {
    editorJob,
    banners,
    viewer: {
      setLane3Scene(draw) {
        const root = new THREE.Group();
        draw(root);
      },
      clearLane3Scene() {},
      setLane3Preset() {},
      focusLane3() {},
      resize() {},
    },
    results,
    controls,
    getJob: () => host.editorJob,
    restoreEditor() {},
    setBanner(message) {
      if (message) banners.push(message);
    },
  };
  return host;
}

function stubBathroomFetch(delay?: Promise<void>): void {
  vi.stubGlobal("fetch", async (input: RequestInfo | URL) => {
    const url = String(input);
    if (!url.includes("thomas-bathroom-2026-12-08.json")) throw new Error(`unexpected fetch ${url}`);
    if (delay) await delay;
    return {
      ok: true,
      json: async () => bathroom,
    } as Response;
  });
}

describe("Lane 3 viewer isolation and review fixes", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    localStorage.clear();
    document.body.classList.remove("lane3-viewer");
  });

  it.each([
    ["lane", "real"],
    ["classic", "real"],
    ["lane", null],
  ] as const)("keeps the live editor job through a ?router=%s fixture=%s round-trip", async (router, fixture) => {
    stubBathroomFetch();
    const search = fixture ? `?fixture=${fixture}&router=${router}` : `?router=${router}`;
    history.replaceState(null, "", search);
    const editorJob = { ...structuredClone(realJob), name: "Edited real job", router };
    const host = mockHost(editorJob);
    const viewer = new Lane3RouteViewer(host);
    await viewer.enter({ loadBathroom: fixture !== "bath" });
    expect(viewer.isActive()).toBe(true);
    expect(host.editorJob.name).toBe("Edited real job");
    expect(host.editorJob.router).toBe(router);
    expect(viewer.currentInspectionJob()?.name).toBe("New job");
    viewer.exit();
    expect(viewer.isActive()).toBe(false);
    expect(host.editorJob.name).toBe("Edited real job");
    expect(host.editorJob.router).toBe(router);
    expect(host.editorJob.holes).toEqual(realJob.holes);
    expect(new URLSearchParams(location.search).get("router")).toBe(router);
    if (fixture) expect(new URLSearchParams(location.search).get("fixture")).toBe(fixture);
    const built = buildJobProject(host.editorJob);
    saveLocal({
      version: 3,
      mode: "job",
      autosaveSeconds: host.editorJob.autosaveSeconds,
      job: host.editorJob,
      project: built.ok ? built.project : ({ floor: {}, wall: {}, runs: [] } as never),
    });
    expect(loadLocal()?.job.name).toBe("Edited real job");
    expect(loadLocal()?.job.router).toBe(router);
  });

  it("loads the measured bathroom into the inspection job only", async () => {
    stubBathroomFetch();
    const editorJob = { ...defaultJob(), name: "Edited classic job", router: "classic" as const };
    const host = mockHost(editorJob);
    const viewer = new Lane3RouteViewer(host);
    await viewer.enter();
    await viewer.useMeasuredBathroom();
    expect(host.editorJob.name).toBe("Edited classic job");
    expect(host.editorJob.router).toBe("classic");
    expect(viewer.currentInspectionJob()?.name).toBe("New job");
    expect(viewer.currentInspectionJob()?.holes.length).toBeGreaterThan(0);
    viewer.exit();
    expect(host.editorJob.name).toBe("Edited classic job");
  });

  it("ignores a late bathroom fetch after exiting during the pending load", async () => {
    let release!: () => void;
    const pending = new Promise<void>((resolve) => {
      release = resolve;
    });
    stubBathroomFetch(pending);
    const editorJob = { ...structuredClone(realJob), name: "Edited real job", router: "lane" as const };
    const host = mockHost(editorJob);
    const viewer = new Lane3RouteViewer(host);
    const entering = viewer.enter({ loadBathroom: true });
    expect(viewer.isActive()).toBe(true);
    viewer.exit();
    expect(viewer.isActive()).toBe(false);
    release();
    await entering;
    expect(viewer.isActive()).toBe(false);
    expect(viewer.currentInspectionJob()).toBeNull();
    expect(host.editorJob.name).toBe("Edited real job");
    expect(host.editorJob.router).toBe("lane");
  });

  it("keeps the prior route interactive after undrawable imports", async () => {
    stubBathroomFetch();
    const host = mockHost(structuredClone(job));
    const viewer = new Lane3RouteViewer(host);
    await viewer.enter({ loadBathroom: false });
    const prior = viewer.currentLoaded()?.title;
    expect(prior).toBeTruthy();
    await expect(viewer.importFile(new Blob([JSON.stringify({ ports: [null], pipes: [], fittings: [] })]), "bad-ports.json"))
      .rejects.toThrow(/drawable|finite 3D point/i);
    expect(viewer.currentLoaded()?.title).toBe(prior);
    expect(() => viewer.focusWallStack()).not.toThrow();
    expect(() => viewer.refresh()).not.toThrow();
    await expect(viewer.importFile(new Blob([JSON.stringify({
      ports: [{ id: "a", componentId: "a", role: "out", point: { x: 0, y: 0, z: 0 }, axis: { x: 1, y: 0, z: 0 } }],
      pipes: [],
      fittings: [{}],
      connections: [],
    })]), "bad-fitting.json")).rejects.toThrow(/fitting/i);
    expect(viewer.currentLoaded()?.title).toBe(prior);
    expect(() => viewer.focusWallStack()).not.toThrow();
    expect(() => viewer.refresh()).not.toThrow();
  });

  it("resolves fitting sizes through connections on the three built-in routes", () => {
    for (const preset of ["shared-drain", "hand-built", "as-built"] as const) {
      const loaded = loadBuiltinLane3Route(preset);
      expect(loaded.network.fittings.length).toBeGreaterThan(0);
      for (const fitting of loaded.network.fittings) {
        expect(connectedPipeSizes(loaded.network, fitting).length).toBeGreaterThan(0);
        expect(schematicFittingSizeIn(loaded.network, fitting)).toBe(Math.max(...connectedPipeSizes(loaded.network, fitting)));
      }
    }
    const hand = loadBuiltinLane3Route("hand-built");
    expect(schematicFittingSizeIn(hand.network, hand.network.fittings.find((fitting) => fitting.id === "wye.fixture-2")!)).toBe(3);
  });

  it("derives the stack label and Wall / stack target from the loaded route", () => {
    const hand = loadBuiltinLane3Route("hand-built");
    const handLabel = stackLabelFromRoute(hand.network);
    expect(handLabel.sizeIn).toBe(1.5);
    expect(handLabel.label).toContain("1½");
    expect(handLabel.zIn).toBeCloseTo(0, 6);
    const handView = wallStackView(hand.network);
    expect(handView.sizeIn).toBe(1.5);
    expect(handView.target.x).toBeGreaterThan(40);
    expect(handView.target.x).toBeLessThan(64);

    const estimated = loadBuiltinLane3Route("as-built");
    const estimatedView = wallStackView(estimated.network);
    expect(estimatedView.target.x).toBeLessThan(40);
    expect(Math.abs(estimatedView.target.z - 70)).toBeLessThan(8);

    const shared = loadBuiltinLane3Route("shared-drain");
    const shifted = shiftNetworkX(shared.network, 80);
    const shiftedView = wallStackView(shifted);
    expect(shiftedView.target.x).toBeGreaterThan(64);
    expect(shiftedView.points.every((point) => point.x > 64)).toBe(true);
  });

  it("surfaces fitting-audit status and the three shared-drain review caveats", () => {
    const loaded = loadBuiltinLane3Route("shared-drain");
    const inspection = inspectLane3Route(job, loaded);
    expect(inspection.fittingSpace?.status).toBe("needs_review");
    expect(inspection.fittingSpace?.review).toEqual([
      "takeoff.fixture-1 uses a tee envelope pending actual takeoff selection",
      "takeoff.fixture-3 uses a tee envelope pending actual takeoff selection",
      "air-tee.stack reserves a 2 in tee and flush bushing envelopes pending vent fitting selection",
    ]);
    const host = document.createElement("div");
    renderLane3Inspector(host, loaded, inspection);
    expect(host.textContent).toContain("Fitting-space audit");
    expect(host.textContent).toContain("needs_review");
    for (const item of inspection.fittingSpace!.review) expect(host.textContent).toContain(item);
    expect(host.textContent).toContain('-1.1875"');
    expect(host.textContent).toContain('0"');
    expect(host.textContent).toContain("breakout");
  });
});

function realEditorHost(session: Lane3EditorSession): Lane3ViewerHost & { session: Lane3EditorSession } {
  let hold: Lane3EditorSession | null = null;
  const results = document.createElement("div");
  const controls = document.createElement("div");
  return {
    session,
    viewer: {
      setLane3Scene(draw) {
        const root = new THREE.Group();
        draw(root);
      },
      clearLane3Scene() {},
      setLane3Preset() {},
      focusLane3() {},
      resize() {},
    },
    results,
    controls,
    getJob: () => session.job,
    snapshotEditor() {
      hold = snapshotEditorSession(session);
    },
    restoreEditor() {
      if (!hold) return;
      const restored = restoreEditorSession(hold);
      session.job = restored.job;
      session.mode = restored.mode;
      session.project = restored.project;
      session.layouts = restored.layouts;
      hold = null;
    },
    setBanner() {},
  };
}

describe("Lane 3 real editor host round-trips", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    localStorage.clear();
    document.body.classList.remove("lane3-viewer");
  });

  it("keeps the sample project, mode, and runs through enter, exit, and Save locally", async () => {
    stubBathroomFetch();
    const sample = createSampleProject();
    const session: Lane3EditorSession = {
      job: defaultJob(),
      mode: "sample",
      project: sample,
      layouts: [],
    };
    const host = realEditorHost(session);
    saveLocal({
      version: 3,
      mode: session.mode,
      autosaveSeconds: session.job.autosaveSeconds,
      job: session.job,
      project: session.project,
    });
    const viewer = new Lane3RouteViewer(host);
    await viewer.enter({ loadBathroom: true });
    viewer.exit();
    saveLocal({
      version: 3,
      mode: session.mode,
      autosaveSeconds: session.job.autosaveSeconds,
      job: session.job,
      project: session.project,
    });
    const saved = loadLocal();
    expect(saved?.mode).toBe("sample");
    expect(saved?.project.name).toBe("Hall bath wet wall");
    expect(saved?.project.runs).toHaveLength(7);
    expect(saved?.project.runs[0]?.id).toBe("stack");
  });

  it("keeps a bare imported project through enter, exit, and Save locally", async () => {
    stubBathroomFetch();
    const imported = coerceSave(createSampleProject());
    expect(imported.mode).toBe("imported");
    const session: Lane3EditorSession = {
      job: imported.job,
      mode: imported.mode,
      project: imported.project,
      layouts: [],
    };
    const host = realEditorHost(session);
    const viewer = new Lane3RouteViewer(host);
    await viewer.enter({ loadBathroom: true });
    viewer.exit();
    saveLocal({
      version: 3,
      mode: session.mode,
      autosaveSeconds: session.job.autosaveSeconds,
      job: session.job,
      project: session.project,
    });
    const saved = loadLocal();
    expect(saved?.mode).toBe("imported");
    expect(saved?.project.name).toBe("Hall bath wet wall");
    expect(saved?.project.runs).toHaveLength(7);
    expect(saved?.project.runs[0]?.id).toBe("stack");
  });

  it.each(["lane", "classic"] as const)("leaves the live ?fixture=real job identical after enter and exit with router=%s", async (router) => {
    stubBathroomFetch();
    const live = structuredClone(realJob);
    live.router = router;
    live.fixtures[0] = { ...live.fixtures[0], ventSizeIn: 2 };
    const before = structuredClone(live);
    const session: Lane3EditorSession = {
      job: live,
      mode: "job",
      project: createSampleProject(),
      layouts: [],
    };
    const host = realEditorHost(session);
    const viewer = new Lane3RouteViewer(host);
    await viewer.enter({ loadBathroom: true });
    expect(session.job).toEqual(before);
    viewer.exit();
    expect(session.job).toEqual(before);
    expect(session.job.fixtures[0]?.ventSizeIn).toBe(2);
  });

  it("keeps non-form job fields when exiting during a delayed bathroom load", async () => {
    let release!: () => void;
    const pending = new Promise<void>((resolve) => {
      release = resolve;
    });
    stubBathroomFetch(pending);
    const live = structuredClone(realJob);
    live.fixtures[0] = { ...live.fixtures[0], ventSizeIn: 2 };
    const before = structuredClone(live);
    const session: Lane3EditorSession = {
      job: live,
      mode: "job",
      project: createSampleProject(),
      layouts: [],
    };
    const host = realEditorHost(session);
    const viewer = new Lane3RouteViewer(host);
    const entering = viewer.enter({ loadBathroom: true });
    viewer.exit();
    release();
    await entering;
    expect(session.job).toEqual(before);
    expect(session.job.fixtures[0]?.ventSizeIn).toBe(2);
    expect(viewer.isActive()).toBe(false);
  });
});

describe("Lane 3 viewport resize and staged imports", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    document.body.classList.remove("lane3-viewer");
  });

  it("syncs viewport CSS size through ResizeObserver without a window resize event", () => {
    const host = document.createElement("div");
    let width = 640;
    let height = 709;
    host.getBoundingClientRect = () => ({
      width,
      height,
      top: 0,
      left: 0,
      bottom: height,
      right: width,
      x: 0,
      y: 0,
      toJSON() { return {}; },
    });
    const seen: Array<{ width: number; height: number }> = [];
    let notify: (() => void) | undefined;
    class FakeResizeObserver {
      constructor(callback: () => void) {
        notify = callback;
      }
      observe() {}
      disconnect() {}
    }
    vi.stubGlobal("ResizeObserver", FakeResizeObserver);
    const stop = observeViewportResize(host, () => seen.push(viewportCssSize(host)));
    width = 560;
    height = 668;
    notify?.();
    expect(seen.at(-1)).toEqual({ width: 560, height: 668 });
    stop();
  });

  it("falls back safely when ResizeObserver is unavailable", () => {
    vi.stubGlobal("ResizeObserver", undefined);
    const stop = observeViewportResize(document.createElement("div"), () => {
      throw new Error("should not run");
    });
    expect(() => stop()).not.toThrow();
  });

  it("safely renders shared-drain after modifications[0].amountIn is removed", async () => {
    stubBathroomFetch();
    const host = mockHost(structuredClone(job));
    const viewer = new Lane3RouteViewer(host);
    await viewer.enter({ loadBathroom: false });
    const priorRows = host.results.querySelectorAll("tbody tr").length;
    expect(priorRows).toBeGreaterThan(0);
    const raw = JSON.parse(readFileSync("findings/phase6/shared-drain-route.json", "utf8")) as {
      modifications: Array<{ amountIn?: number }>;
    };
    delete raw.modifications[0].amountIn;
    await viewer.importFile(new Blob([JSON.stringify(raw)]), "shared-drain-missing-amount.json");
    expect(viewer.currentLoaded()?.title).toBe("shared-drain-missing-amount.json");
    expect(host.results.querySelectorAll("tbody tr")).toHaveLength(priorRows);
    expect(host.results.textContent).toContain("—");
  });

  it.each(["resolve", "reject"] as const)("ignores a late %s of a pending file read after exit, re-enter, and Hand-built", async (settle) => {
    stubBathroomFetch();
    const host = mockHost(structuredClone(job));
    const select = document.createElement("select");
    select.id = "lane3-route";
    document.body.append(select);
    const alerts: string[] = [];
    vi.stubGlobal("alert", (message: string) => {
      alerts.push(String(message));
    });
    const viewer = new Lane3RouteViewer(host);
    await viewer.enter({ loadBathroom: false });
    const delayedText = readFileSync("findings/phase6/shared-drain-route.json", "utf8");
    let release!: (value: string) => void;
    let fail!: (reason: Error) => void;
    const pendingRead = new Promise<string>((resolve, reject) => {
      release = resolve;
      fail = reject;
    });
    const blob = new Blob([delayedText]);
    blob.text = () => pendingRead;
    const pending = viewer.importFile(blob, "delayed.json");
    viewer.exit();
    await viewer.enter({ loadBathroom: false });
    viewer.loadPreset("hand-built");
    const priorTitle = viewer.currentLoaded()?.title;
    const priorRows = host.results.querySelectorAll("tbody tr").length;
    expect(priorTitle).toContain("candidate 1835");
    expect(priorRows).toBeGreaterThan(0);
    expect(select.value).toBe("hand-built");
    expect(new URLSearchParams(location.search).get("route")).toBe("hand-built");
    if (settle === "resolve") release(delayedText);
    else fail(new Error("late read failed"));
    await pending;
    expect(viewer.currentLoaded()?.title).toBe(priorTitle);
    expect(host.results.querySelectorAll("tbody tr")).toHaveLength(priorRows);
    expect(host.results.textContent).toContain("candidate 1835");
    expect(host.results.textContent).not.toContain("delayed.json");
    expect(select.value).toBe("hand-built");
    expect(new URLSearchParams(location.search).get("route")).toBe("hand-built");
    expect(alerts).toEqual([]);
    select.remove();
  });

  it("imports a route while the measured bathroom fetch is pending and checks it against that bathroom", async () => {
    let release!: () => void;
    const pending = new Promise<void>((resolve) => {
      release = resolve;
    });
    stubBathroomFetch(pending);
    const editorJob = { ...defaultJob(), name: "Unfinished editor", router: "lane" as const, wallLength: "0" };
    const host = mockHost(editorJob);
    const viewer = new Lane3RouteViewer(host);
    const entering = viewer.enter({ loadBathroom: true });
    expect(viewer.isActive()).toBe(true);
    await viewer.importFile(new Blob([readFileSync("findings/phase6/shared-drain-route.json")]), "shared-drain-route.json");
    expect(viewer.currentLoaded()?.title).toBe("shared-drain-route.json");
    expect(viewer.currentInspectionJob()).toBeNull();
    expect(host.editorJob.wallLength).toBe("0");
    release();
    await entering;
    expect(viewer.currentInspectionJob()?.name).toBe("New job");
    expect(viewer.currentInspectionJob()?.holes.length).toBeGreaterThan(0);
    expect(viewer.currentLoaded()?.title).toBe("shared-drain-route.json");
    expect(viewer.currentInspection()?.jobReady).toBe(true);
    expect(viewer.currentInspection()?.check).toBeTruthy();
    expect(viewer.currentInspection()?.inspectError).toBeNull();
    expect(viewer.currentInspection()?.conversionError).toBeNull();
    expect(host.results.textContent).toContain("Lane 3 route viewer");
    expect(host.results.textContent).toContain("shared-drain-route.json");
    expect(host.results.textContent).not.toContain("Overview");
    expect(host.editorJob.wallLength).toBe("0");
    expect(host.editorJob.name).toBe("Unfinished editor");
  });

  it("shows the supplemental wet-vent diagnostic without a DOMTokenList error", async () => {
    stubBathroomFetch();
    const host = mockHost(structuredClone(job));
    const viewer = new Lane3RouteViewer(host);
    await viewer.enter({ loadBathroom: false });
    const raw = JSON.parse(readFileSync("findings/phase6/shared-drain-route.json", "utf8")) as {
      pipes: Array<{ id: string; service: string; supplementalVent?: true }>;
    };
    const pipe = raw.pipes.find((item) => item.supplementalVent);
    expect(pipe).toBeTruthy();
    pipe!.service = "dry-vent";
    await expect(viewer.importFile(new Blob([JSON.stringify(raw)]), "shared-drain-dry-vent.json")).resolves.toBeUndefined();
    expect(host.results.textContent).toContain(`Invalid supplemental wet vent on ${pipe!.id}: expected a drain with directed flow`);
    expect(host.results.textContent).toContain("unavailable");
    expect(host.results.querySelector(".fail")?.textContent).toContain("Invalid supplemental wet vent");
  });

  it("keeps the prior filename, scene source, and openings table when inspector rendering throws", async () => {
    stubBathroomFetch();
    const host = mockHost(structuredClone(job));
    const viewer = new Lane3RouteViewer(host);
    await viewer.enter({ loadBathroom: false });
    const priorTitle = viewer.currentLoaded()?.title;
    const priorRows = host.results.querySelectorAll("tbody tr").length;
    expect(priorRows).toBeGreaterThan(0);
    const spy = vi.spyOn(inspectorModule, "renderLane3Inspector").mockImplementation(() => {
      throw new Error("inspector boom");
    });
    await expect(viewer.importFile(new Blob([readFileSync("findings/phase6/hand-built-route.json")]), "hand-built-route.json"))
      .rejects.toThrow(/inspector boom/);
    spy.mockRestore();
    expect(viewer.currentLoaded()?.title).toBe(priorTitle);
    expect(host.results.querySelectorAll("tbody tr")).toHaveLength(priorRows);
    expect(() => viewer.focusWallStack()).not.toThrow();
  });
});
