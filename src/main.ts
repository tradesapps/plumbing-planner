import { exploreLayouts, type LayoutChoice } from "./alternatives";
import { analyze } from "./analyze";
import {
  fillJobForm,
  jobFormHtml,
  maybeResetFixtureZ,
  readJobForm,
  refreshFeetHints,
  refreshRimNote,
  refreshSummaries,
  renderFixtures,
  renderHoles,
  renderProblems,
  setBanner,
  showFieldErrors,
  showBumpOuts,
  showFixtureNotes,
  syncDrainFields,
} from "./job-form";
import { evaluateDwv } from "./dwv/rules";
import { wallVariants } from "./dwv/variants";
import { collectProblems } from "./problems";
import { joistCenters } from "./framing";
import { blankFixture, buildJobProject, defaultJob, type ExistingHoleInput, type JobInput } from "./job";
import { defaultOutlet } from "./openings";
import { createSampleProject } from "./sample";
import { ANNOTATIONS_KEY, annotationsShown, Viewer } from "./scene";
import { bundledExampleIds, listExampleChoices, openExample } from "./examples";
import { ensureImportInput, importFailureMessage, readImportedProject } from "./import-file";
import { deleteExample, exportJson, loadLocal, saveExample, saveLocal, saveRemote, type PlannerSave } from "./storage";
import type { FixtureKind, PlannerProblem, Project } from "./types";
import { renderPanel } from "./ui";
import { lane3ControlsHtml, renderLane3Panel, type Lane3PanelState } from "./lane3-panel";
import { lane3ViewSvg } from "./lane3-views";
import {
  checkSavedLane3Network,
  estimatedAsBuiltFile,
  LANE3_PREVIEW_MAX_BOXES,
  runLane3Preview,
  type Lane3PreviewOutcome,
} from "./lane3-preview";
import {
  restoreEditorFormValues,
  restoreEditorHold,
  restoreEditorValidationUi,
  snapshotEditorHold,
  type Lane3EditorHold,
} from "./lane3-editor-bridge";
import {
  Lane3RouteViewer,
  bindLane3ViewerChrome,
  lane3ViewerRequested,
  requestedLane3Preset,
} from "./lane3-viewer";
import "./style.css";

const app = document.querySelector<HTMLElement>("#app");
if (!app) throw new Error("Missing #app");

app.innerHTML = `
  <header>
    <div>
      <h1>DWV framing planner</h1>
      <p>Lay out fixtures in feet. Z is up, and the grid sits on the subfloor. Guidance, not a code ruling.</p>
    </div>
    <div class="header-actions">
      <div class="row">
        <button type="button" id="sample">Load sample</button>
        <button type="button" id="save">Save locally</button>
        <button type="button" id="load">Load</button>
        <button type="button" id="export">Export JSON</button>
        <button type="button" id="import">Import</button>
        <button type="button" id="remote">Save to server</button>
        <button type="button" id="lane3-preview" aria-pressed="false">Lane 3 preview</button>
        <button type="button" id="lane3-enter">Lane 3 viewer</button>
        <button type="button" id="lane3-exit" hidden>Exit viewer</button>
      </div>
      <div class="row examples-row hidden" id="lane3-viewer-controls">
        <label for="lane3-route">Lane 3 route</label>
        <select id="lane3-route"></select>
        <button type="button" id="lane3-bathroom">Load measured bathroom</button>
        <button type="button" id="lane3-import">Import route JSON</button>
      </div>
      <div class="row examples-row">
        <label for="examples">Examples</label>
        <select id="examples"></select>
        <button type="button" id="load-example">Load example</button>
        <input id="example-name" type="text" placeholder="Example name" aria-label="Example name" autocomplete="off" />
        <button type="button" id="save-example">Save example</button>
        <button type="button" id="delete-example" title="Remove the copy saved in this browser. A file in examples/ stays.">Remove saved</button>
      </div>
      <p id="example-status" class="example-status" role="status"></p>
    </div>
  </header>
  <div class="layout">
    <aside class="controls" id="controls"></aside>
    <div class="viewport" id="viewport">
      <div class="view-toolbar" id="lane3-editor-toolbar">
        <button type="button" data-view="job">Iso</button>
        <button type="button" data-view="front">Front</button>
        <button type="button" id="annotations" aria-pressed="true">Annotations</button>
        <button type="button" data-view="side">Side</button>
        <button type="button" data-view="room">Room</button>
        <button type="button" data-view="under">Under joists</button>
        <button type="button" data-focus="fixture-2" data-mode="below">WC below</button>
        <button type="button" data-focus="fixture-2" data-mode="section">WC section</button>
        <button type="button" data-focus="fixture-2" data-mode="iso">WC iso</button>
        <button type="button" data-view="joists">Joist crossings</button>
        <button type="button" data-view="clash" data-angle="front">Clash check</button>
        <button type="button" data-view="clash" data-angle="side">Clash side</button>
        <button type="button" data-view="lane3-top" class="lane3-only">Lane 3 top</button>
        <button type="button" data-view="lane3-side" class="lane3-only">Lane 3 side</button>
        <label class="layouts">Alternatives <select id="layouts"><option value="">Router pick</option></select></label>
      </div>
      <div class="lane3-drawing hidden" id="lane3-drawing"></div>
      <div class="view-toolbar hidden" id="lane3-viewer-toolbar">
        <button type="button" data-lane3-view="room">Iso</button>
        <button type="button" data-lane3-view="front">Front</button>
        <button type="button" data-lane3-view="side">Side</button>
        <button type="button" data-lane3-view="under">Under joists</button>
        <button type="button" data-lane3-view="wall">Wall / stack</button>
      </div>
      <div class="legend">
        <span><i class="swatch pass"></i> Bore passes</span>
        <span><i class="swatch warn"></i> Tight</span>
        <span><i class="swatch fail"></i> Fails</span>
        <span><i class="swatch cross"></i> Crossing</span>
        <span><i class="swatch stud-grid"></i> Stud centers on the subfloor</span>
        <span><i class="swatch joist-grid"></i> Joist centers</span>
        <span class="editor-only"><i class="swatch existing"></i> Existing</span>
        <span class="viewer-only"><i class="swatch drain"></i> Drain</span>
        <span class="viewer-only"><i class="swatch dry-vent"></i> Dry vent</span>
        <span class="viewer-only"><i class="swatch supplemental"></i> Shared drain / wet vent</span>
        <span class="viewer-only"><i class="swatch existing"></i> Existing main / stack</span>
        <span class="viewer-only"><i class="swatch existing"></i> Existing opening</span>
        <span class="viewer-only"><i class="swatch proposed"></i> Proposed opening</span>
        <span class="viewer-only"><i class="swatch moved"></i> Moved hole</span>
        <span class="viewer-only"><i class="swatch proposed"></i> Schematic fitting marker</span>
        <span>Grid is 1 ft. Arrows are +X +Y +Z.</span>
      </div>
    </div>
    <aside class="results" id="results"></aside>
  </div>
`;

const controls = document.querySelector<HTMLElement>("#controls")!;
const viewport = document.querySelector<HTMLElement>("#viewport")!;
const results = document.querySelector<HTMLElement>("#results")!;
const viewer = new Viewer(viewport);
const annotationsButton = document.querySelector<HTMLButtonElement>("#annotations");
let lane3Viewer: Lane3RouteViewer | null = null;

function applyAnnotations(shown: boolean): void {
  localStorage.setItem(ANNOTATIONS_KEY, shown ? "1" : "0");
  viewer.setAnnotations(shown);
  document.body.classList.toggle("annotations-off", !shown);
  if (annotationsButton) annotationsButton.setAttribute("aria-pressed", shown ? "true" : "false");
}

applyAnnotations(annotationsShown(localStorage.getItem(ANNOTATIONS_KEY)));
annotationsButton?.addEventListener("click", () => {
  applyAnnotations(annotationsButton.getAttribute("aria-pressed") !== "true");
});

let job: JobInput = defaultJob();
let mode: PlannerSave["mode"] = "job";
const opened = openJob(job);
let project: Project = opened.project;
let panel = renderPanel(results, analyze(project), panelActions());
let autosaveTimer = 0;
let layouts: LayoutChoice[] = [];
let lane3Enabled = new URLSearchParams(location.search).get("router") === "lane3";
let lane3State: Lane3PanelState = { busy: false, stale: false, maxBoxes: LANE3_PREVIEW_MAX_BOXES };
let lane3SearchId = 0;
let lane3Worker: Worker | null = null;
let lane3DrawingKind: "top" | "side" | null = null;
let editorHold: Lane3EditorHold | null = null;

controls.innerHTML = jobFormHtml(job);
fillJobForm(controls, job);
show(project, opened.problems);
viewer.setPreset("room");

function openJob(input: JobInput): { project: Project; problems: PlannerProblem[] } {
  const built = buildJobProject(input);
  if (!built.ok) throw new Error(built.errors.map((error) => error.message).join(" "));
  return { project: built.project, problems: built.problems };
}

function currentSave(): PlannerSave {
  return { version: 3, mode, autosaveSeconds: job.autosaveSeconds, job, project };
}

function editorLocked(): boolean {
  return !!lane3Viewer?.isActive();
}

function show(next: Project, extras: PlannerProblem[] = []): void {
  if (editorLocked()) return;
  project = next;
  const analysis = analyze(project);
  const known = collectProblems(project, analysis, extras);
  if (!known.some((problem) => problem.severity === "fail")) project.markers = [];
  const renderErrors: PlannerProblem[] = [];
  try {
    const drawn = viewer.setAnalysis(analysis);
    for (const message of drawn) {
      renderErrors.push({ id: `render-${renderErrors.length}`, severity: "fail", message, sectionId: "fixtures" });
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown rendering error";
    renderErrors.push({ id: "render", severity: "fail", message: `The 3D view failed: ${message}`, sectionId: "fixtures" });
  }
  const problems = collectProblems(project, analysis, [...extras, ...renderErrors]);
  renderProblems(controls, problems, project.routeMoves ?? []);
  if (lane3Enabled) {
    const host = controls.querySelector<HTMLElement>('[data-role="problems"]');
    if (host) {
      host.className = "problems warn";
      host.replaceChildren();
      const title = document.createElement("strong");
      title.textContent = "Lane 3 preview is on.";
      const note = document.createElement("p");
      note.textContent = "The left-hand job inputs still drive the classic router in the background. The route and findings on the right, and the pipes in the 3D view, are Lane 3. Classic problem text is hidden here so it is not read as a Lane 3 result.";
      host.append(title, note);
    }
  }
  showBumpOuts(controls, project.bumpOuts);
  if (!lane3Enabled) showFixtureNotes(controls, problems, analysis.built);
  const tab = results.querySelector<HTMLButtonElement>('.tabs button[aria-pressed="true"]')?.textContent ?? "Overview";
  const dwv = evaluateDwv(project, analysis);
  if (lane3Enabled) {
    renderLane3Panel(results, lane3State);
    applyLane3Overlay();
    refreshLane3Drawing();
  } else {
    panel = renderPanel(results, analysis, panelActions(), { graph: dwv.graph, hits: dwv.hits });
    panel.setTab(tab);
    viewer.setLane3Preview(null);
  }
  mountLane3Controls();
  const marginHost = controls.querySelector<HTMLElement>('[data-role="problems"]');
  const margins = project.trapMargins ?? [];
  if (!lane3Enabled && marginHost && margins.length) {
    const note = document.createElement("p");
    note.className = "moves";
    note.textContent = margins
      .map((margin) => {
        const bore =
          margin.boreEdgeIn === undefined
            ? "no joist bore"
            : `bore ${margin.boreEdgeIn.toFixed(2)}" from the ${margin.boreSide} (${margin.boreOffsetIn?.toFixed(2)}" from mid-depth)`;
        return `${margin.name}: trap bottom ${margin.bottomMarginIn.toFixed(2)}" above the joist bottom, ${bore}.`;
      })
      .join(" ");
    marginHost.append(note);
  }
  controls.classList.toggle("watching", mode !== "job");
  if (mode === "job") setBanner(controls, null);
  const holeId = new URLSearchParams(location.search).get("hole");
  const hole = holeId ? project.existingHoles?.find((item) => item.id === holeId) : undefined;
  if (hole) viewer.focusHole(pipeThroughJoist(project, hole.center.x) ?? hole.center);
}

/** Where a drain actually crosses this joist, so the close-up shows the pipe in the bore. */
function pipeThroughJoist(project: Project, x: number): { x: number; y: number; z: number } | undefined {
  for (const run of project.runs) {
    if (run.service !== "drain" || run.id === "main-drain") continue;
    for (let i = 1; i < run.points.length; i++) {
      const a = run.points[i - 1];
      const b = run.points[i];
      const dx = b.x - a.x;
      if (Math.abs(dx) < 0.4) continue;
      const t = (x - a.x) / dx;
      if (t <= 0.02 || t >= 0.98) continue;
      return { x, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t };
    }
  }
  return undefined;
}

function fillLayouts(): void {
  const all = exploreLayouts(job);
  const pick = all[0];
  const rest = all.filter((layout, index) => index > 0 && layout.red === 0).sort((a, b) => a.cost - b.cost);
  layouts = pick ? [pick, ...rest] : rest;
  if (!layoutSelect) return;
  layoutSelect.replaceChildren();
  layouts.forEach((layout, index) => {
    const option = document.createElement("option");
    option.value = String(index);
    option.textContent = `${index === 0 ? "Router pick" : `Alt ${index}`}: ${layout.red} red, ${layout.amber} amber, cost ${Math.round(layout.cost)}. ${layout.fact || layout.summary}`;
    layoutSelect.append(option);
  });
}

function absorb(next: JobInput): JobInput {
  next.frozenRuns = job.frozenRuns;
  next.cleanoutByRun = job.cleanoutByRun;
  return next;
}

function panelActions() {
  return {
    onHighlight: (runIds: string[]) => viewer.highlight(runIds),
    onFreeze: (runId: string, done: boolean) => freezeRun(runId, done),
    onCleanout: (runId: string, mode: "auto" | "none" | "user") => {
      if (editorLocked()) return;
      job.cleanoutByRun = { ...job.cleanoutByRun, [runId]: mode };
      const built = buildJobProject(job);
      if (built.ok) show(built.project, built.problems);
    },
  };
}

function applyForm(): void {
  if (editorLocked()) return;
  const next = absorb(readJobForm(controls));
  job = next;
  layouts = [];
  if (layoutSelect) {
    layoutSelect.replaceChildren();
    const option = document.createElement("option");
    option.value = "";
    option.textContent = "Router pick";
    layoutSelect.append(option);
  }
  scheduleAutosave();
  syncDrainFields(controls);
  refreshRimNote(controls);
  const built = buildJobProject(next);
  if (!built.ok) {
    showFieldErrors(controls, built.errors);
    renderProblems(controls, built.problems);
    setBanner(controls, "Fix the highlighted length before the model updates.");
    return;
  }
  mode = "job";
  refreshFeetHints(controls);
  refreshSummaries(controls, next);
  if (lane3Enabled && (lane3State.outcome || lane3State.saved)) lane3State = { ...lane3State, stale: true, saved: undefined };
  show(built.project, built.problems);
}

controls.addEventListener("input", (event) => {
  if (editorLocked()) return;
  syncKindChange(event.target);
  applyForm();
});

controls.addEventListener("change", (event) => {
  if (editorLocked()) return;
  syncKindChange(event.target);
  applyForm();
});

controls.addEventListener("click", (event) => {
  if (editorLocked()) return;
  const target = event.target;
  if (!(target instanceof HTMLElement)) return;
  const jump = target.closest<HTMLElement>("[data-jump]");
  if (jump) {
    const id = jump.dataset.jump ?? "";
    const kind = jump.dataset.jumpKind;
    const card =
      kind === "fixture"
        ? controls.querySelector<HTMLElement>(`[data-fixture="${id}"]`)
        : controls.querySelector<HTMLElement>(`[data-section="${id}"]`);
    if (kind === "fixture") {
      const parent = controls.querySelector<HTMLElement>('[data-section="fixtures"]');
      if (parent) parent.dataset.open = "true";
    }
    if (card) {
      card.dataset.open = "true";
      card.querySelector<HTMLButtonElement>(".section-toggle")?.setAttribute("aria-expanded", "true");
      refreshSummaries(controls, readJobForm(controls));
      card.scrollIntoView({ block: "nearest" });
    }
    return;
  }
  const toggle = target.closest<HTMLElement>("[data-toggle]");
  if (toggle) {
    const card = toggle.closest<HTMLElement>("[data-hole], [data-fixture], [data-section]");
    if (!card) return;
    const open = card.dataset.open === "false";
    card.dataset.open = String(open);
    toggle.setAttribute("aria-expanded", String(open));
    job = absorb(readJobForm(controls));
    refreshSummaries(controls, job);
    return;
  }
  if (target.closest("#add-hole")) {
    const current = absorb(readJobForm(controls));
    current.holes = [...(current.holes ?? []), blankHole(current.holes ?? [])];
    renderHoles(controls, current.holes);
    job = current;
    refreshSummaries(controls, job);
    applyForm();
    return;
  }
  const removeHole = target.closest<HTMLElement>("[data-remove-hole]");
  if (removeHole) {
    const current = absorb(readJobForm(controls));
    current.holes = (current.holes ?? []).filter((hole) => hole.id !== removeHole.dataset.removeHole);
    renderHoles(controls, current.holes);
    job = current;
    refreshSummaries(controls, job);
    applyForm();
    return;
  }
  if (target.closest("#add-fixture")) {
    const current = absorb(readJobForm(controls));
    current.fixtures = [...current.fixtures, blankFixture(current.fixtures)];
    renderFixtures(controls, current.fixtures);
    refreshFeetHints(controls);
    refreshRimNote(controls);
    job = current;
    refreshSummaries(controls, job);
    applyForm();
    return;
  }
  const remove = target.closest<HTMLElement>("[data-remove]");
  if (!remove) return;
  const current = absorb(readJobForm(controls));
  current.fixtures = current.fixtures.filter((fixture) => fixture.id !== remove.dataset.remove);
  renderFixtures(controls, current.fixtures);
  refreshFeetHints(controls);
  refreshRimNote(controls);
  job = current;
  refreshSummaries(controls, job);
  applyForm();
});

document.querySelector("#sample")?.addEventListener("click", () => {
  if (editorLocked()) return;
  mode = "sample";
  setBanner(controls, "Showing the sample hall bath. Change any job input to design your own.");
  show(createSampleProject());
  setExampleStatus("");
});

document.querySelector("#save")?.addEventListener("click", () => {
  if (editorLocked()) return;
  if (mode === "job") {
    const built = buildJobProject(readJobForm(controls));
    if (built.ok) project = built.project;
  }
  saveLocal(currentSave());
  setExampleStatus("");
});

document.querySelector("#save-example")?.addEventListener("click", () => {
  if (editorLocked()) return;
  saveNamedExample();
});
document.querySelector("#load-example")?.addEventListener("click", () => {
  if (editorLocked()) return;
  loadSelectedExample();
});
document.querySelector("#delete-example")?.addEventListener("click", () => {
  if (editorLocked()) return;
  removeSelectedExample();
});
document.querySelector("#examples")?.addEventListener("change", () => syncExampleButtons());
document.querySelector("#example-name")?.addEventListener("keydown", (event) => {
  if (!(event instanceof KeyboardEvent) || event.key !== "Enter") return;
  if (editorLocked()) return;
  event.preventDefault();
  saveNamedExample();
});
refreshExamples();

document.querySelector("#load")?.addEventListener("click", () => {
  if (editorLocked()) return;
  const stored = loadLocal();
  if (!stored) return;
  adopt(stored);
  setExampleStatus("");
});

document.querySelector("#export")?.addEventListener("click", () => {
  const blob = new Blob([exportJson(currentSave())], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "dwv-project.json";
  link.click();
  URL.revokeObjectURL(url);
});

const importFile = ensureImportInput();
document.querySelector("#import")?.addEventListener("click", () => {
  if (editorLocked()) return;
  importFile.value = "";
  importFile.click();
});
importFile.addEventListener("change", async () => {
  if (editorLocked()) return;
  const file = importFile.files?.[0];
  if (!file) return;
  try {
    adopt(await readImportedProject(file));
    setExampleStatus("");
  } catch (error) {
    const message = `Import failed. ${importFailureMessage(error)}`;
    setBanner(controls, message);
    window.alert(message);
  }
});

document.querySelector("#remote")?.addEventListener("click", async () => {
  if (editorLocked()) return;
  const result = await saveRemote(project);
  const message = result.ok ? `Saved on the server as ${result.id}.` : `Server save did not run. ${result.reason ?? ""} Local save still works.`;
  window.alert(message);
});

viewport.querySelectorAll<HTMLButtonElement>("[data-view]").forEach((button) => {
  button.addEventListener("click", () => {
    const view = button.dataset.view;
    if (view === "joists") viewer.focusJoists();
    else if (view === "job") viewer.focusJob();
    else if (view === "clash") viewer.focusClash(button.dataset.angle === "side" ? "side" : "front");
    else if (view === "lane3-top" || view === "lane3-side") showLane3Drawing(view === "lane3-side" ? "side" : "top");
    else if (view === "room" || view === "under" || view === "side" || view === "front") {
      hideLane3Drawing();
      viewer.setPreset(view);
    }
  });
});

viewport.querySelectorAll<HTMLButtonElement>("[data-focus]").forEach((button) => {
  button.addEventListener("click", () => {
    const mode = button.dataset.mode;
    const fixture = button.dataset.focus;
    if (fixture && (mode === "below" || mode === "section" || mode === "iso")) viewer.focusFixture(fixture, mode);
  });
});

const layoutSelect = document.querySelector<HTMLSelectElement>("#layouts");
layoutSelect?.addEventListener("focus", () => {
  if (!layouts.length) fillLayouts();
});
layoutSelect?.addEventListener("change", () => {
  const choice = layouts[Number(layoutSelect.value)];
  if (!choice) {
    const reset = openJob(job);
    show(reset.project, reset.problems);
    return;
  }
  show(choice.project, choice.problems);
});

window.addEventListener("resize", () => viewer.resize());
requestAnimationFrame(() => viewer.resize());

function freezeRun(runId: string, done: boolean): void {
  if (editorLocked()) return;
  const run = project.runs.find((item) => item.id === runId);
  job.frozenRuns = job.frozenRuns ?? [];
  if (!done) {
    job.frozenRuns = job.frozenRuns.filter((item) => item.id !== runId);
    job.holes = (job.holes ?? []).filter((hole) => !hole.id.startsWith(`frozen-${runId}-`));
  } else if (run && !job.frozenRuns.some((item) => item.id === runId)) {
    job.frozenRuns.push({
      id: run.id,
      name: run.name,
      service: run.service === "vent" ? "vent" : "drain",
      size: run.size,
      points: run.points.map((point) => ({ ...point })),
    });
    const analysis = analyze(project);
    const centers = joistCenters(project.floor);
    analysis.holes
      .filter((hole) => hole.runId === runId && hole.memberKind === "joist")
      .forEach((hole, index) => {
        const which = centers.findIndex((center) => Math.abs(center - hole.center.x) < 1.2);
        const fromTop = hole.center.y - project.floor.topIn;
        job.holes = job.holes ?? [];
        job.holes.push({
          id: `frozen-${runId}-${index + 1}`,
          member: "joist",
          which: which >= 0 ? String(which + 1) : "1",
          x: String(hole.center.x / 12),
          y: `${Math.round(hole.center.z * 1000) / 1000}"`,
          z: `${Math.round(fromTop * 1000) / 1000}"`,
          diameter: String(Math.round(hole.diameterIn * 1000) / 1000),
          open: true,
        });
      });
  }
  controls.innerHTML = jobFormHtml(job);
  fillJobForm(controls, job);
  const built = buildJobProject(job);
  if (built.ok) show(built.project, built.problems);
  panel.setTab("Runs");
}

async function loadStartupJob(): Promise<void> {
const params = new URLSearchParams(location.search);
const fixtureName = params.get("fixture");
if (fixtureName === "real" || fixtureName === "real-30" || fixtureName === "real-lower" || fixtureName === "bath") {
  const file =
    fixtureName === "real-30"
      ? "/fixtures/thomas-job-real-30.json"
      : fixtureName === "real-lower"
        ? "/fixtures/thomas-job-real-main-lower.json"
        : fixtureName === "bath"
          ? "/fixtures/thomas-bathroom-2026-12-08.json"
          : "/fixtures/thomas-job-real.json";
  const response = await fetch(file);
  const loaded = (await response.json()) as JobInput & { job?: JobInput };
  job = loaded.job ?? loaded;
  if (params.get("drainZ")) job.drainZ = params.get("drainZ") ?? job.drainZ;
  if (params.get("fromJoist")) job.drainFromJoist = params.get("fromJoist") ?? job.drainFromJoist;
  const subfloor = Number(params.get("subfloor"));
  if (Number.isFinite(subfloor) && subfloor > 0) {
    job.subfloorLayers = 1;
    job.subfloorLayerIn = subfloor;
  }
  const layers = Number(params.get("layers"));
  if (Number.isFinite(layers) && layers >= 1) job.subfloorLayers = Math.round(layers);
  if (params.get("catalog") === "1") job.catalogFittings = true;
  const variantId = params.get("variant");
  if (variantId) {
    const found = wallVariants(job).find((item) => item.name === variantId || item.name.startsWith(`${variantId} `));
    if (found) job = found.job;
  }
  applyRouterQuery(job);
  if (lane3Requested()) lane3Enabled = true;
  controls.innerHTML = jobFormHtml(job);
  fillJobForm(controls, job);
  const loadedJob = openJob(job);
  show(loadedJob.project, loadedJob.problems);
  const view = params.get("view");
  const focus = params.get("focus") ?? "fixture-2";
  const tab = params.get("tab");
  if (params.get("shot") === "1") document.body.classList.add("shot");
  if (params.get("chrome") === "frame") document.body.classList.add("frame");
  const freeze = params.get("freeze");
  if (freeze) freezeRun(freeze, true);
  const applyView = () => {
    if (view === "job") viewer.focusJob();
    else if (view === "tie") {
      const stack = project.runs.find((item) => item.id === "air-stack");
      const ties = project.runs.filter((item) => {
        if (item.service !== "vent" || item.id === "air-stack" || !stack?.points.length) return false;
        const end = item.points[item.points.length - 1];
        return Math.hypot(end.x - stack.points[0].x, end.z - stack.points[0].z) < 1.2;
      });
      const points = ties.flatMap((item) => item.points.slice(-3));
      const mid = points[0] ?? { x: stack?.points[0]?.x ?? 52, y: 48, z: 0 };
      viewer.focusAround(points.length ? points : [mid], { x: mid.x + 26, y: mid.y - 6, z: mid.z + 32 });
      ties.forEach((tie, index) => {
        const end = tie.points[tie.points.length - 1];
        const offWall = Math.abs(end.z - (stack?.points[0]?.z ?? 0));
        const where = offWall < 0.5 ? "on the wall" : `${end.z.toFixed(1)}" from the wall`;
        viewer.mark(end, `${end.y.toFixed(1)}" above the floor, ${where}`, { y: 5 + index * 6, x: 3 });
      });
    } else if (view === "wye") {
      const run = project.runs.find((item) => item.id === "fixture-3-drain");
      const points = run?.points.slice(-2) ?? [];
      const end = points[points.length - 1] ?? { x: 54, y: -5, z: 16 };
      viewer.focusAround(points.length ? points : [end], { x: end.x - 9, y: end.y + 4, z: end.z + 9 });
    } else if (view === "vanity") {
      const run = project.runs.find((item) => item.id === "fixture-1-drain");
      const points = run?.points ?? [];
      const mid = points[Math.floor(points.length / 2)] ?? { x: 20, y: 16, z: 2 };
      viewer.focusAround(points, { x: mid.x + 28, y: mid.y + 10, z: mid.z + 28 });
    } else if (view === "below" || view === "section" || view === "iso") viewer.focusFixture(focus, view);
    else if (view === "joists") viewer.focusJoists();
    else if (view === "spot") viewer.focusSpot();
    else if (view === "clash") viewer.focusClash(params.get("angle") === "side" ? "side" : "front");
    else if (view === "room" || view === "under" || view === "side" || view === "front") viewer.setPreset(view);
    if (tab && !lane3Enabled) panel.setTab(tab);
  };
  applyView();
  if (lane3Enabled) {
    document.querySelector("#lane3-preview")?.setAttribute("aria-pressed", "true");
    document.body.classList.add("lane3-preview");
    if (params.get("lane3") === "as-built" || params.get("view") === "as-built") showEstimatedAsBuilt();
    else runLane3Search();
  }
  if (params.get("alt")) {
    fillLayouts();
    const index = Number(params.get("alt"));
    if (layoutSelect && layouts[index]) {
      layoutSelect.value = String(index);
      show(layouts[index].project, layouts[index].problems);
      applyView();
    }
  }
} else {
  const stored = loadLocal();
  if (stored) adopt(stored);
  else scheduleAutosave();
  if (lane3Requested()) setLane3Enabled(true);
}
}

function setExampleStatus(message: string): void {
  const status = document.querySelector("#example-status");
  if (status) status.textContent = message;
}

function refreshExamples(prefer?: string): void {
  const select = document.querySelector<HTMLSelectElement>("#examples");
  if (!select) return;
  try {
    const choices = listExampleChoices();
    const current = prefer ?? select.value;
    select.replaceChildren();
    for (const choice of choices) {
      const option = document.createElement("option");
      option.value = choice.id;
      option.textContent = choice.id;
      option.dataset.source = choice.source;
      option.title = choice.source === "saved" ? "Saved in this browser" : "File in examples/";
      select.append(option);
    }
    if (Array.from(select.options).some((option) => option.value === current)) select.value = current;
  } catch (error) {
    setExampleStatus(error instanceof Error ? error.message : "Examples could not be listed.");
  }
  syncExampleButtons();
}

function syncExampleButtons(): void {
  const select = document.querySelector<HTMLSelectElement>("#examples");
  const remove = document.querySelector<HTMLButtonElement>("#delete-example");
  const load = document.querySelector<HTMLButtonElement>("#load-example");
  const source = select?.selectedOptions[0]?.dataset.source;
  if (remove) remove.disabled = source !== "saved";
  if (load) load.disabled = !select?.value;
}

function saveNamedExample(): void {
  if (editorLocked()) return;
  const input = document.querySelector<HTMLInputElement>("#example-name");
  const raw = input?.value ?? "";
  if (!raw.trim()) {
    setExampleStatus("Name the example first.");
    return;
  }
  if (mode === "job") {
    const built = buildJobProject(readJobForm(controls));
    if (built.ok) project = built.project;
  }
  try {
    const key = saveExample(raw, currentSave());
    if (input) input.value = "";
    refreshExamples(key);
    setExampleStatus(`Saved ${key}.`);
  } catch (error) {
    setExampleStatus(error instanceof Error ? error.message : "Could not save that example.");
  }
}

function loadSelectedExample(): void {
  const id = document.querySelector<HTMLSelectElement>("#examples")?.value;
  if (!id) {
    setExampleStatus("No example selected.");
    return;
  }
  try {
    const opened = openExample(id);
    adopt(opened.save);
    const where = opened.source === "saved" ? " from this browser" : "";
    setExampleStatus(`Loaded ${id}${where}.`);
  } catch (error) {
    setExampleStatus(error instanceof Error ? error.message : "Could not load that example.");
  }
}

function removeSelectedExample(): void {
  const id = document.querySelector<HTMLSelectElement>("#examples")?.value;
  if (!id) return;
  try {
    deleteExample(id);
    refreshExamples();
    const fileRemains = bundledExampleIds().includes(id);
    setExampleStatus(fileRemains ? `Removed the saved copy of ${id}. The file in examples/ is still listed.` : `Removed ${id}.`);
  } catch (error) {
    setExampleStatus(error instanceof Error ? error.message : "Could not remove that example.");
  }
}

function syncKindChange(target: EventTarget | null): void {
  if (!(target instanceof HTMLSelectElement) || target.dataset.field !== "kind") return;
  const card = target.closest<HTMLElement>("[data-fixture]");
  const previous = job.fixtures.find((fixture) => fixture.id === card?.dataset.fixture);
  if (!previous || previous.kind === target.value) return;
  maybeResetFixtureZ(target, previous.kind);
  const outlet = card?.querySelector<HTMLSelectElement>('[data-field="outlet"]');
  const next = target.value as FixtureKind;
  if (outlet && outlet.value === defaultOutlet(previous.kind)) outlet.value = defaultOutlet(next);
}

function blankHole(existing: ExistingHoleInput[]): ExistingHoleInput {
  const base = `hole-${existing.length + 1}`;
  const id = existing.some((hole) => hole.id === base) ? `hole-${Date.now().toString(36)}` : base;
  return { id, member: "joist", which: "1", x: "4", y: "1", z: "-0.5", diameter: "2.5", open: true };
}

function applyRouterQuery(input: JobInput): void {
  const router = new URLSearchParams(location.search).get("router");
  if (router === "lane" || router === "classic") input.router = router;
}

function lane3Requested(): boolean {
  const params = new URLSearchParams(location.search);
  return params.get("router") === "lane3" || params.get("lane3") === "1";
}

function setLane3Query(on: boolean): void {
  const url = new URL(location.href);
  if (on) url.searchParams.set("router", "lane3");
  else if (url.searchParams.get("router") === "lane3") url.searchParams.delete("router");
  if (!on) url.searchParams.delete("lane3");
  history.replaceState(null, "", url);
}

function setLane3Enabled(on: boolean): void {
  lane3Enabled = on;
  setLane3Query(on);
  document.querySelector("#lane3-preview")?.setAttribute("aria-pressed", on ? "true" : "false");
  document.body.classList.toggle("lane3-preview", on);
  if (!on) {
    lane3State = { busy: false, stale: false, maxBoxes: lane3State.maxBoxes };
    viewer.setLane3Preview(null);
    hideLane3Drawing();
  }
  show(project);
}

function mountLane3Controls(): void {
  const existing = controls.querySelector("[data-role='lane3-controls']");
  if (!lane3Enabled) {
    existing?.remove();
    return;
  }
  if (!existing) controls.insertAdjacentHTML("afterbegin", lane3ControlsHtml());
  const status = controls.querySelector<HTMLElement>("[data-role='lane3-status']");
  if (status) {
    status.textContent = lane3State.busy
      ? (lane3State.message ?? "Lane 3 is searching.")
      : lane3State.stale
        ? "The job changed. Run Lane 3 again to refresh."
        : lane3State.saved
          ? "Showing the estimated as-built network and its checker findings."
          : lane3State.outcome
            ? "Lane 3 result is shown on the right, in the 3D view, and in the top and side drawings."
            : "Lane 3 has not been run on this job yet.";
  }
  const budget = controls.querySelector<HTMLSelectElement>("#lane3-budget");
  if (budget) budget.value = String(lane3State.maxBoxes);
}

function currentLane3Drawing(): { network: import("./lane3/port-network-checker").PortNetwork; site: import("./lane3/site").Lane3Site; check: import("./lane3/port-network-checker").PortNetworkCheck; title: string } | undefined {
  if (lane3State.saved) {
    return { network: lane3State.saved.network, site: lane3State.saved.site, check: lane3State.saved.check, title: lane3State.saved.title };
  }
  const displayed = lane3State.outcome?.kind === "search" ? lane3State.outcome.displayed : undefined;
  const site = lane3State.outcome?.kind === "search" ? lane3State.outcome.site : undefined;
  if (!displayed || !site) return undefined;
  return {
    network: displayed.network,
    site,
    check: displayed.check,
    title: displayed.accepted ? "Accepted Lane 3 route" : "Closest rejected candidate",
  };
}

function hideLane3Drawing(): void {
  lane3DrawingKind = null;
  document.querySelector("#lane3-drawing")?.classList.add("hidden");
}

function showLane3Drawing(kind: "top" | "side"): void {
  const host = document.querySelector<HTMLElement>("#lane3-drawing");
  const drawing = currentLane3Drawing();
  if (!host || !drawing) return;
  lane3DrawingKind = kind;
  host.classList.remove("hidden");
  host.replaceChildren();
  const close = document.createElement("button");
  close.type = "button";
  close.id = "lane3-drawing-close";
  close.textContent = "Close drawing";
  close.addEventListener("click", hideLane3Drawing);
  host.append(close);
  host.insertAdjacentHTML("beforeend", lane3ViewSvg(drawing.network, drawing.site, [...drawing.check.violations, ...drawing.check.needsReview, ...drawing.check.warnings], kind, drawing.title));
}

function refreshLane3Drawing(): void {
  if (lane3DrawingKind) showLane3Drawing(lane3DrawingKind);
}

function applyLane3Overlay(): void {
  if (lane3State.saved) {
    viewer.setLane3Preview(lane3State.saved.network, [
      ...lane3State.saved.check.violations,
      ...lane3State.saved.check.warnings,
      ...lane3State.saved.check.needsReview,
    ], lane3State.saved.check.status === "screened");
    return;
  }
  const displayed = lane3State.outcome?.kind === "search" ? lane3State.outcome.displayed : undefined;
  if (!displayed) {
    viewer.setLane3Preview(null);
    return;
  }
  viewer.setLane3Preview(displayed.network, [
    ...displayed.check.violations,
    ...displayed.check.warnings,
    ...displayed.check.needsReview,
  ], displayed.accepted);
}

function currentLane3Job(): JobInput {
  return absorb(readJobForm(controls));
}

async function loadMeasuredBathroom(): Promise<void> {
  const response = await fetch("/fixtures/thomas-bathroom-2026-12-08.json");
  const loaded = (await response.json()) as JobInput & { job?: JobInput };
  job = loaded.job ?? loaded;
  applyRouterQuery(job);
  mode = "job";
  controls.innerHTML = jobFormHtml(job);
  fillJobForm(controls, job);
  const loadedJob = openJob(job);
  lane3State = { ...lane3State, stale: false, outcome: undefined, saved: undefined, message: undefined };
  show(loadedJob.project, loadedJob.problems);
}

function lane3WorkerInstance(): Worker {
  if (!lane3Worker) {
    lane3Worker = new Worker(new URL("./lane3-preview.worker.ts", import.meta.url), { type: "module" });
  }
  return lane3Worker;
}

function runLane3Search(): void {
  const next = currentLane3Job();
  job = next;
  const built = buildJobProject(next);
  if (!built.ok) {
    showFieldErrors(controls, built.errors);
    return;
  }
  const budget = Number(controls.querySelector<HTMLSelectElement>("#lane3-budget")?.value ?? lane3State.maxBoxes);
  lane3State = { busy: true, stale: false, maxBoxes: budget, message: "Lane 3 is searching. Classic routing is unchanged." };
  hideLane3Drawing();
  show(built.project, built.problems);
  const id = ++lane3SearchId;
  const worker = lane3WorkerInstance();
  const onMessage = (event: MessageEvent<{ id: number; ok: boolean; result?: Lane3PreviewOutcome; error?: string }>) => {
    if (event.data.id !== id) return;
    worker.removeEventListener("message", onMessage);
    if (!event.data.ok || !event.data.result) {
      lane3State = { busy: false, stale: false, maxBoxes: budget, message: event.data.error ?? "Lane 3 preview failed." };
    } else {
      lane3State = { busy: false, stale: false, maxBoxes: budget, outcome: event.data.result };
    }
    show(project);
  };
  worker.addEventListener("message", onMessage);
  worker.addEventListener("error", () => {
    worker.removeEventListener("message", onMessage);
    try {
      lane3State = { busy: false, stale: false, maxBoxes: budget, outcome: runLane3Preview(next, { maxBoxes: budget }) };
    } catch (error) {
      lane3State = { busy: false, stale: false, maxBoxes: budget, message: error instanceof Error ? error.message : "Lane 3 preview failed." };
    }
    show(project);
  }, { once: true });
  worker.postMessage({ id, job: next, maxBoxes: budget });
}

function showEstimatedAsBuilt(): void {
  const next = currentLane3Job();
  job = next;
  const framing = controls.querySelector<HTMLSelectElement>("#lane3-asbuilt-framing")?.value === "current-job"
    ? "current-job"
    : "estimated-sidecar";
  const checked = checkSavedLane3Network(next, estimatedAsBuiltFile(), framing);
  if ("kind" in checked) {
    lane3State = { busy: false, stale: false, maxBoxes: lane3State.maxBoxes, message: `Lane 3 is missing inputs: ${checked.missingInputs.join(", ")}.` };
  } else {
    lane3State = { busy: false, stale: false, maxBoxes: lane3State.maxBoxes, saved: checked };
  }
  const built = buildJobProject(next);
  if (built.ok) show(built.project, built.problems);
  else show(project);
}

document.querySelector("#lane3-preview")?.addEventListener("click", () => {
  setLane3Enabled(!lane3Enabled);
});

controls.addEventListener("click", (event) => {
  const target = event.target;
  if (!(target instanceof HTMLElement)) return;
  if (target.closest("#lane3-load-bath")) {
    void loadMeasuredBathroom();
    return;
  }
  if (target.closest("#lane3-run")) {
    runLane3Search();
    return;
  }
  if (target.closest("#lane3-asbuilt")) {
    showEstimatedAsBuilt();
  }
});

controls.addEventListener("change", (event) => {
  const target = event.target;
  if (target instanceof HTMLSelectElement && target.id === "lane3-budget") {
    lane3State = { ...lane3State, maxBoxes: Number(target.value) };
  }
});

function adopt(save: PlannerSave): void {
  if (editorLocked()) return;
  job = save.job;
  applyRouterQuery(job);
  if (lane3Requested()) lane3Enabled = true;
  mode = save.mode;
  controls.innerHTML = jobFormHtml(job);
  fillJobForm(controls, job);
  scheduleAutosave();
  if (mode === "sample") setBanner(controls, "Showing the sample hall bath. Change any job input to design your own.");
  else if (mode === "imported") setBanner(controls, "Showing an imported project. Change any job input to design your own.");
  else setBanner(controls, null);
  if (mode === "job") {
    const built = buildJobProject(job);
    show(built.ok ? built.project : save.project, built.ok ? built.problems : built.problems);
    if (!built.ok) showFieldErrors(controls, built.errors);
  } else {
    show(save.project);
  }
}

function scheduleAutosave(): void {
  window.clearInterval(autosaveTimer);
  if (job.autosaveSeconds === null || job.autosaveSeconds <= 0) return;
  autosaveTimer = window.setInterval(() => {
    if (editorLocked()) return;
    if (mode === "job") {
      const built = buildJobProject(job);
      if (built.ok) project = built.project;
    }
    saveLocal(currentSave());
  }, job.autosaveSeconds * 1000);
}

async function bootstrapApp(): Promise<void> {
  await loadStartupJob();
  lane3Viewer = new Lane3RouteViewer({
    viewer,
    results,
    controls,
    getJob: () => job,
    snapshotEditor: () => {
      editorHold = snapshotEditorHold({ job, mode, project, layouts }, controls);
    },
    restoreEditor: () => {
      const held = editorHold ? restoreEditorHold(editorHold) : null;
      if (held) {
        job = held.session.job;
        mode = held.session.mode;
        project = held.session.project;
        layouts = held.session.layouts;
        editorHold = null;
      }
      controls.classList.toggle("watching", mode !== "job");
      controls.innerHTML = jobFormHtml(job);
      fillJobForm(controls, job);
      if (held) restoreEditorFormValues(controls, held.ui);
      show(project);
      if (held) restoreEditorValidationUi(controls, held.ui);
      viewer.setPreset("room");
      viewer.resize();
    },
    setBanner: (message) => setBanner(controls, message),
  });
  bindLane3ViewerChrome(lane3Viewer);

  if (lane3ViewerRequested()) {
    await lane3Viewer.enter({
      preset: requestedLane3Preset(),
      loadBathroom: new URLSearchParams(location.search).get("fixture") !== "bath",
    });
    const view = new URLSearchParams(location.search).get("lane3view") ?? new URLSearchParams(location.search).get("view");
    lane3Viewer.applyView(view);
  }
}

void bootstrapApp();
