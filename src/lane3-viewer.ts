import { IMPORT_FILE_ACCEPT } from "./import-file";
import type { JobInput } from "./job";
import { drawLane3Scene, lane3Frame } from "./lane3-scene";
import { renderLane3Inspector } from "./lane3-inspector";
import { isLane3ViewerPresetId, loadBuiltinLane3Route } from "./lane3/builtin-routes";
import { inspectLane3Route, type Lane3Inspection } from "./lane3/route-inspect";
import { LANE3_VIEWER_PRESETS, readImportedLane3Route, type Lane3ViewerPresetId, type LoadedLane3Route } from "./lane3/route-load";
import type { Viewer } from "./scene";

export const LANE3_BATHROOM_JOB_URL = "/fixtures/thomas-bathroom-2026-12-08.json";

export interface Lane3ViewerHost {
  viewer: Viewer;
  results: HTMLElement;
  controls: HTMLElement;
  getJob: () => JobInput;
  setJob: (job: JobInput) => void;
  restoreEditor: () => void;
  setBanner: (message: string | null) => void;
  syncEditorForm: () => void;
}

export class Lane3RouteViewer {
  private active = false;
  private loaded: LoadedLane3Route | null = null;
  private inspection: Lane3Inspection | null = null;
  private preset: Lane3ViewerPresetId | "imported" = "shared-drain";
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

  async enter(options: { preset?: Lane3ViewerPresetId; loadBathroom?: boolean } = {}): Promise<void> {
    this.active = true;
    document.body.classList.add("lane3-viewer");
    this.syncChrome(true);
    if (options.loadBathroom) await this.loadBathroomJob();
    else await this.ensureInspectableJob();
    const preset = options.preset ?? (this.preset === "imported" ? "shared-drain" : this.preset);
    this.loadPreset(preset);
    const view = new URLSearchParams(location.search).get("lane3view") ?? new URLSearchParams(location.search).get("view");
    if (view) this.applyView(view);
  }

  exit(): void {
    if (!this.active) return;
    this.active = false;
    this.loaded = null;
    this.inspection = null;
    document.body.classList.remove("lane3-viewer");
    this.syncChrome(false);
    this.host.viewer.clearLane3Scene();
    this.host.restoreEditor();
    this.writeUrl(false);
  }

  loadPreset(id: Lane3ViewerPresetId): void {
    this.preset = id;
    this.loaded = loadBuiltinLane3Route(id);
    this.refresh();
    this.writeUrl(true);
  }

  async importFile(file: Blob, name = "imported route"): Promise<void> {
    this.preset = "imported";
    this.loaded = await readImportedLane3Route(file, name);
    this.refresh();
    this.writeUrl(true);
  }

  async useMeasuredBathroom(): Promise<void> {
    if (!this.active) await this.enter({ loadBathroom: true });
    else {
      await this.loadBathroomJob();
      this.refresh();
    }
  }

  refresh(): void {
    if (!this.active || !this.loaded) return;
    const job = this.host.getJob();
    this.host.syncEditorForm();
    this.inspection = inspectLane3Route(job, this.loaded);
    const site = this.inspection.site;
    if (!site) {
      this.host.setBanner(this.inspection.inspectError ?? "The Lane 3 site could not be built.");
      return;
    }
    const frame = lane3Frame(site, this.loaded.network);
    this.host.viewer.setLane3Scene((root) => {
      drawLane3Scene(root, { site, route: this.loaded! });
    }, frame);
    renderLane3Inspector(this.host.results, this.loaded, this.inspection);
    this.host.controls.classList.add("watching");
    this.host.setBanner(`Lane 3 viewer: ${this.loaded.title}. Read-only inspection of the saved route.`);
    this.fillPresetSelect();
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

  focusWallStack(): void {
    const ports = this.loaded?.network.ports ?? [];
    const stack = ports.filter((port) => Math.abs(port.point.z) < 1.2 && port.point.x > 40 && port.point.x < 64);
    const points = stack.map((port) => port.point);
    this.host.viewer.focusLane3(
      points.length ? points : [{ x: 52, y: 24, z: 0 }],
      { x: 86, y: 38, z: 118 },
      { x: 52, y: 50, z: 2 },
    );
    this.writeUrl(true, "wall");
  }

  private async ensureInspectableJob(): Promise<void> {
    const job = this.host.getJob();
    if ((job.holes ?? []).length && job.fixtures.length) return;
    await this.loadBathroomJob();
  }

  private async loadBathroomJob(): Promise<void> {
    const response = await fetch(LANE3_BATHROOM_JOB_URL);
    if (!response.ok) throw new Error("The measured bathroom job could not be loaded.");
    const raw = (await response.json()) as JobInput & { job?: JobInput };
    this.host.setJob(raw.job ?? raw);
  }

  private async importSelectedFile(): Promise<void> {
    const file = this.importInput.files?.[0];
    if (!file) return;
    try {
      await this.importFile(file, file.name);
    } catch (error) {
      const message = error instanceof Error ? error.message : "The Lane 3 route could not be imported.";
      this.host.setBanner(message);
      window.alert(message);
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
