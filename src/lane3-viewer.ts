import * as THREE from "three";
import { IMPORT_FILE_ACCEPT } from "./import-file";
import type { JobInput } from "./job";
import { drawLane3Scene, lane3Frame } from "./lane3-scene";
import { renderLane3Inspector } from "./lane3-inspector";
import { isLane3ViewerPresetId, loadBuiltinLane3Route } from "./lane3/builtin-routes";
import { adaptJobToLane3 } from "./lane3/job-input-adapter";
import { inspectLane3Route, type Lane3Inspection } from "./lane3/route-inspect";
import { LANE3_VIEWER_PRESETS, readImportedLane3Route, type Lane3ViewerPresetId, type LoadedLane3Route } from "./lane3/route-load";
import { wallStackView, type WallStackView } from "./lane3/route-view";
import type { Viewer } from "./scene";

export const LANE3_BATHROOM_JOB_URL = "/fixtures/thomas-bathroom-2026-12-08.json";

export interface Lane3ViewerHost {
  viewer: Pick<Viewer, "setLane3Scene" | "clearLane3Scene" | "setLane3Preset" | "focusLane3" | "resize">;
  results: HTMLElement;
  controls: HTMLElement;
  getJob: () => JobInput;
  snapshotEditor?: () => void;
  restoreEditor: () => void;
  setBanner: (message: string | null) => void;
}

export function cloneJob(job: JobInput): JobInput {
  return structuredClone(job);
}

export function jobCanInspectLane3(job: JobInput): boolean {
  return (job.holes ?? []).length > 0 && job.fixtures.length > 0 && adaptJobToLane3(job).status === "ready";
}

export class Lane3RouteViewer {
  private active = false;
  private loaded: LoadedLane3Route | null = null;
  private inspection: Lane3Inspection | null = null;
  private inspectionJob: JobInput | null = null;
  private inspectionSource: "editor" | "bathroom" = "editor";
  private preset: Lane3ViewerPresetId | "imported" = "shared-drain";
  private sessionGeneration = 0;
  private routeGeneration = 0;
  private importGeneration = 0;
  private lastWallStack: WallStackView | null = null;
  private readonly importInput: HTMLInputElement;

  constructor(private readonly host: Lane3ViewerHost) {
    this.importInput = ensureLane3ImportInput();
    this.importInput.addEventListener("change", () => {
      void this.importSelectedFile();
    });
  }

  isActive(): boolean {
    return this.active;
  }

  currentInspection(): Lane3Inspection | null {
    return this.inspection;
  }

  currentInspectionJob(): JobInput | null {
    return this.inspectionJob;
  }

  currentLoaded(): LoadedLane3Route | null {
    return this.loaded;
  }

  currentWallStack(): WallStackView | null {
    return this.lastWallStack;
  }

  async enter(options: { preset?: Lane3ViewerPresetId; loadBathroom?: boolean } = {}): Promise<void> {
    this.host.snapshotEditor?.();
    const session = ++this.sessionGeneration;
    this.routeGeneration += 1;
    this.active = true;
    this.loaded = null;
    document.body.classList.add("lane3-viewer");
    this.syncChrome(true);
    this.host.viewer.resize();
    try {
      if (options.loadBathroom) await this.loadBathroomJob(session);
      else await this.ensureInspectableJob(session);
      if (!this.sessionCurrent(session)) return;
      if (this.loaded) this.paint();
      else {
        const preset = options.preset ?? (this.preset === "imported" ? "shared-drain" : this.preset);
        this.loadPreset(preset);
      }
      const view = new URLSearchParams(location.search).get("lane3view") ?? new URLSearchParams(location.search).get("view");
      if (view) this.applyView(view);
    } catch (error) {
      if (!this.sessionCurrent(session)) return;
      const message = error instanceof Error ? error.message : "The Lane 3 viewer could not start.";
      this.host.setBanner(message);
      throw error;
    }
  }

  exit(): void {
    if (!this.active) return;
    this.sessionGeneration += 1;
    this.routeGeneration += 1;
    this.active = false;
    this.loaded = null;
    this.inspection = null;
    this.inspectionJob = null;
    this.lastWallStack = null;
    document.body.classList.remove("lane3-viewer");
    this.syncChrome(false);
    this.host.viewer.clearLane3Scene();
    this.host.restoreEditor();
    this.host.viewer.resize();
    this.writeUrl(false);
  }

  loadPreset(id: Lane3ViewerPresetId): void {
    if (!this.active) return;
    this.routeGeneration += 1;
    this.commitLoaded(id, loadBuiltinLane3Route(id));
    this.writeUrl(true);
  }

  async importFile(file: Blob, name = "imported route"): Promise<void> {
    if (!this.active) return;
    const generation = ++this.routeGeneration;
    this.importGeneration = generation;
    let next: LoadedLane3Route;
    try {
      next = await readImportedLane3Route(file, name);
    } catch (error) {
      if (!this.routeCurrent(generation)) return;
      throw error;
    }
    if (!this.routeCurrent(generation)) return;
    this.commitLoaded("imported", next);
    this.writeUrl(true);
  }

  async useMeasuredBathroom(): Promise<void> {
    if (!this.active) await this.enter({ loadBathroom: true });
    else {
      const session = this.sessionGeneration;
      await this.loadBathroomJob(session);
      if (!this.sessionCurrent(session)) return;
      this.paint();
    }
  }

  refresh(): void {
    this.paint();
  }

  applyView(view: string | null): void {
    if (!this.active) return;
    if (view === "under") this.focusUnderJoists();
    else if (view === "wall") this.focusWallStack();
    else if (view === "side" || view === "front" || view === "room") {
      this.host.viewer.setLane3Preset(view);
      this.writeUrl(true, view);
    } else this.host.viewer.setLane3Preset("room");
  }

  focusUnderJoists(): void {
    const openings = this.inspection?.openings ?? [];
    const holes = openings.filter((row) => row.memberKind === "joist");
    const points = holes.map((row) => row.center);
    const midZ = points.length ? points.reduce((sum, point) => sum + point.z, 0) / points.length : 35;
    const midX = points.length ? points.reduce((sum, point) => sum + point.x, 0) / points.length : 72;
    this.host.viewer.focusLane3(points, { x: midX - 22, y: -58, z: midZ - 52 }, { x: midX, y: -5.2, z: midZ });
    this.writeUrl(true, "under");
  }

  focusWallStack(): WallStackView {
    const view = wallStackView(this.loaded?.network);
    this.lastWallStack = view;
    this.host.viewer.focusLane3(
      view.points.length ? view.points : [view.target],
      view.eye,
      view.target,
    );
    this.writeUrl(true, "wall");
    return view;
  }

  private sessionCurrent(generation: number): boolean {
    return this.active && generation === this.sessionGeneration;
  }

  private routeCurrent(generation: number): boolean {
    return this.active && generation === this.routeGeneration;
  }

  private async ensureInspectableJob(session: number): Promise<void> {
    const editor = cloneJob(this.host.getJob());
    if (jobCanInspectLane3(editor)) {
      this.inspectionJob = editor;
      this.inspectionSource = "editor";
      return;
    }
    await this.loadBathroomJob(session);
  }

  private async loadBathroomJob(session: number): Promise<void> {
    const response = await fetch(LANE3_BATHROOM_JOB_URL);
    if (!this.sessionCurrent(session)) return;
    if (!response.ok) throw new Error("The measured bathroom job could not be loaded.");
    const raw = (await response.json()) as JobInput & { job?: JobInput };
    if (!this.sessionCurrent(session)) return;
    this.inspectionJob = cloneJob(raw.job ?? raw);
    this.inspectionSource = "bathroom";
    if (this.loaded) this.paint();
  }

  private commitLoaded(preset: Lane3ViewerPresetId | "imported", loaded: LoadedLane3Route): void {
    if (!this.inspectionJob) {
      this.preset = preset;
      this.loaded = loaded;
      this.host.setBanner("Lane 3 viewer is loading the measured bathroom framing.");
      this.fillPresetSelect();
      return;
    }
    const staged = this.stageLoaded(loaded);
    this.preset = preset;
    this.loaded = loaded;
    this.inspection = staged.inspection;
    this.presentStaged(staged);
  }

  private paint(): void {
    if (!this.active || !this.loaded || !this.inspectionJob) return;
    const staged = this.stageLoaded(this.loaded);
    this.inspection = staged.inspection;
    this.presentStaged(staged);
  }

  private stageLoaded(loaded: LoadedLane3Route): { inspection: Lane3Inspection; inspector: HTMLElement; frame: ReturnType<typeof lane3Frame> | null } {
    const job = this.inspectionJob ?? cloneJob(this.host.getJob());
    const inspection = inspectLane3Route(job, loaded);
    if (inspection.site) {
      const probe = new THREE.Group();
      drawLane3Scene(probe, { site: inspection.site, route: loaded });
    }
    const inspector = document.createElement("div");
    renderLane3Inspector(inspector, loaded, inspection);
    const frame = inspection.site ? lane3Frame(inspection.site, loaded.network) : null;
    return { inspection, inspector, frame };
  }

  private presentStaged(staged: { inspection: Lane3Inspection; inspector: HTMLElement; frame: ReturnType<typeof lane3Frame> | null }): void {
    if (!this.active || !this.loaded) return;
    const site = staged.inspection.site;
    if (!site || !staged.frame) {
      this.host.setBanner(staged.inspection.inspectError ?? "The Lane 3 site could not be built.");
      this.host.results.replaceChildren(...Array.from(staged.inspector.childNodes));
      return;
    }
    this.host.viewer.setLane3Scene((root) => {
      drawLane3Scene(root, { site, route: this.loaded! });
    }, staged.frame);
    this.host.results.replaceChildren(...Array.from(staged.inspector.childNodes));
    this.host.controls.classList.add("watching");
    const framing = this.inspectionSource === "bathroom"
      ? " Inspection framing uses the measured bathroom; the editor job is unchanged."
      : "";
    this.host.setBanner(`Lane 3 viewer: ${this.loaded.title}. Read-only inspection of the saved route.${framing}`);
    this.fillPresetSelect();
    this.host.viewer.resize();
  }

  private async importSelectedFile(): Promise<void> {
    const file = this.importInput.files?.[0];
    if (!file) return;
    try {
      await this.importFile(file, file.name);
    } catch (error) {
      if (!this.active || this.importGeneration !== this.routeGeneration) return;
      const message = error instanceof Error ? error.message : "The Lane 3 route could not be imported.";
      this.host.setBanner(message);
      window.alert(message);
      this.fillPresetSelect();
    }
  }

  private fillPresetSelect(): void {
    const select = document.querySelector<HTMLSelectElement>("#lane3-route");
    if (!select) return;
    if (!select.options.length) {
      for (const preset of LANE3_VIEWER_PRESETS) {
        const option = document.createElement("option");
        option.value = preset.id;
        option.textContent = preset.label;
        select.append(option);
      }
      const imported = document.createElement("option");
      imported.value = "imported";
      imported.textContent = "Imported file";
      select.append(imported);
    }
    select.value = this.preset;
  }

  private syncChrome(active: boolean): void {
    document.querySelector("#lane3-viewer-controls")?.classList.toggle("hidden", !active);
    document.querySelector("#lane3-editor-toolbar")?.classList.toggle("hidden", active);
    document.querySelector("#lane3-viewer-toolbar")?.classList.toggle("hidden", !active);
    const enter = document.querySelector<HTMLButtonElement>("#lane3-enter");
    const exit = document.querySelector<HTMLButtonElement>("#lane3-exit");
    if (enter) enter.hidden = active;
    if (exit) exit.hidden = !active;
    const legend = document.querySelector(".legend");
    if (legend) legend.classList.toggle("lane3-legend", active);
    document.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLButtonElement | HTMLTextAreaElement>(
      "#controls input, #controls select, #controls textarea, #controls button, .header-actions button, .header-actions input, .header-actions select",
    ).forEach((el) => {
      if (el.id === "lane3-enter" || el.id === "lane3-exit" || el.id === "lane3-import" || el.id === "lane3-bathroom" || el.id === "lane3-route") return;
      if (el.closest("#lane3-viewer-controls") || el.closest("#lane3-viewer-toolbar")) return;
      el.disabled = active;
    });
  }

  private writeUrl(active: boolean, view?: string): void {
    const url = new URL(location.href);
    if (active) {
      url.searchParams.set("viewer", "lane3");
      if (this.preset !== "imported") url.searchParams.set("route", this.preset);
      else url.searchParams.delete("route");
      if (view) url.searchParams.set("lane3view", view);
    } else {
      url.searchParams.delete("viewer");
      url.searchParams.delete("route");
      url.searchParams.delete("lane3view");
    }
    history.replaceState(null, "", url);
  }
}

export function lane3ViewerRequested(params = new URLSearchParams(location.search)): boolean {
  return params.get("viewer") === "lane3";
}

export function requestedLane3Preset(params = new URLSearchParams(location.search)): Lane3ViewerPresetId {
  const route = params.get("route");
  return isLane3ViewerPresetId(route) ? route : "shared-drain";
}

export function ensureLane3ImportInput(doc: Document = document): HTMLInputElement {
  const existing = doc.querySelector<HTMLInputElement>("#lane3-import-file");
  if (existing) {
    existing.accept = IMPORT_FILE_ACCEPT;
    return existing;
  }
  const input = doc.createElement("input");
  input.id = "lane3-import-file";
  input.className = "import-file";
  input.type = "file";
  input.accept = IMPORT_FILE_ACCEPT;
  input.tabIndex = -1;
  input.setAttribute("aria-hidden", "true");
  doc.body.append(input);
  return input;
}

export function bindLane3ViewerChrome(controller: Lane3RouteViewer): void {
  document.querySelector("#lane3-enter")?.addEventListener("click", () => {
    void controller.enter({ loadBathroom: false });
  });
  document.querySelector("#lane3-exit")?.addEventListener("click", () => controller.exit());
  document.querySelector("#lane3-import")?.addEventListener("click", () => {
    const input = ensureLane3ImportInput();
    input.value = "";
    input.click();
  });
  document.querySelector("#lane3-route")?.addEventListener("change", (event) => {
    const value = (event.target as HTMLSelectElement).value;
    if (isLane3ViewerPresetId(value)) controller.loadPreset(value);
  });
  document.querySelector("#lane3-bathroom")?.addEventListener("click", () => {
    void controller.useMeasuredBathroom();
  });
  document.querySelectorAll<HTMLButtonElement>("[data-lane3-view]").forEach((button) => {
    button.addEventListener("click", () => controller.applyView(button.dataset.lane3View ?? null));
  });
}
