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
import { collectProblems } from "./problems";
import { blankFixture, buildJobProject, defaultJob, type ExistingHoleInput, type JobInput } from "./job";
import { defaultOutlet } from "./openings";
import { createSampleProject } from "./sample";
import { Viewer } from "./scene";
import { exportJson, importJson, loadLocal, saveLocal, saveRemote, type PlannerSave } from "./storage";
import type { FixtureKind, PlannerProblem, Project } from "./types";
import { renderPanel } from "./ui";
import "./style.css";

const app = document.querySelector<HTMLElement>("#app");
if (!app) throw new Error("Missing #app");

app.innerHTML = `
  <header>
    <div>
      <h1>DWV framing planner</h1>
      <p>Lay out fixtures in feet. Z is up, and the grid sits on the subfloor. Guidance, not a code ruling.</p>
    </div>
    <div class="row">
      <button type="button" id="sample">Load sample</button>
      <button type="button" id="save">Save locally</button>
      <button type="button" id="load">Load</button>
      <button type="button" id="export">Export JSON</button>
      <button type="button" id="import">Import</button>
      <button type="button" id="remote">Save to server</button>
    </div>
  </header>
  <div class="layout">
    <aside class="controls" id="controls"></aside>
    <div class="viewport" id="viewport">
      <div class="view-toolbar">
        <button type="button" data-view="side">Side</button>
        <button type="button" data-view="room">Room</button>
        <button type="button" data-view="under">Under joists</button>
      </div>
      <div class="legend">
        <span><i class="swatch pass"></i> Bore passes</span>
        <span><i class="swatch warn"></i> Tight</span>
        <span><i class="swatch fail"></i> Fails</span>
        <span><i class="swatch cross"></i> Crossing</span>
        <span><i class="swatch stud-grid"></i> Stud centers on the subfloor</span>
        <span><i class="swatch joist-grid"></i> Joist centers</span>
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

let job: JobInput = defaultJob();
let mode: PlannerSave["mode"] = "job";
let project: Project = mustProject(job);
let panel = renderPanel(results, analyze(project));
let autosaveTimer = 0;

controls.innerHTML = jobFormHtml(job);
fillJobForm(controls, job);
show(project);
viewer.setPreset("room");

function mustProject(input: JobInput): Project {
  const built = buildJobProject(input);
  if (!built.ok) throw new Error(built.errors.map((error) => error.message).join(" "));
  return built.project;
}

function currentSave(): PlannerSave {
  return { version: 2, mode, autosaveSeconds: job.autosaveSeconds, job, project };
}

function show(next: Project, extras: PlannerProblem[] = []): void {
  project = next;
  const analysis = analyze(project);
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
  showBumpOuts(controls, project.bumpOuts);
  showFixtureNotes(controls, problems, analysis.built);
  const tab = results.querySelector<HTMLButtonElement>('.tabs button[aria-pressed="true"]')?.textContent ?? "Overview";
  panel = renderPanel(results, analysis);
  panel.setTab(tab);
  controls.classList.toggle("watching", mode !== "job");
  if (mode === "job") setBanner(controls, null);
}

function applyForm(): void {
  const next = readJobForm(controls);
  job = next;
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
  show(built.project, built.problems);
}

controls.addEventListener("input", (event) => {
  syncKindChange(event.target);
  applyForm();
});

controls.addEventListener("change", (event) => {
  syncKindChange(event.target);
  applyForm();
});

controls.addEventListener("click", (event) => {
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
    job = readJobForm(controls);
    refreshSummaries(controls, job);
    return;
  }
  if (target.closest("#add-hole")) {
    const current = readJobForm(controls);
    current.holes = [...(current.holes ?? []), blankHole(current.holes ?? [])];
    renderHoles(controls, current.holes);
    job = current;
    refreshSummaries(controls, job);
    applyForm();
    return;
  }
  const removeHole = target.closest<HTMLElement>("[data-remove-hole]");
  if (removeHole) {
    const current = readJobForm(controls);
    current.holes = (current.holes ?? []).filter((hole) => hole.id !== removeHole.dataset.removeHole);
    renderHoles(controls, current.holes);
    job = current;
    refreshSummaries(controls, job);
    applyForm();
    return;
  }
  if (target.closest("#add-fixture")) {
    const current = readJobForm(controls);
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
  const current = readJobForm(controls);
  current.fixtures = current.fixtures.filter((fixture) => fixture.id !== remove.dataset.remove);
  renderFixtures(controls, current.fixtures);
  refreshFeetHints(controls);
  refreshRimNote(controls);
  job = current;
  refreshSummaries(controls, job);
  applyForm();
});

document.querySelector("#sample")?.addEventListener("click", () => {
  mode = "sample";
  setBanner(controls, "Showing the sample hall bath. Change any job input to design your own.");
  show(createSampleProject());
});

document.querySelector("#save")?.addEventListener("click", () => {
  if (mode === "job") {
    const built = buildJobProject(readJobForm(controls));
    if (built.ok) project = built.project;
  }
  saveLocal(currentSave());
});

document.querySelector("#load")?.addEventListener("click", () => {
  const stored = loadLocal();
  if (!stored) return;
  adopt(stored);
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

document.querySelector("#import")?.addEventListener("click", () => {
  const input = document.createElement("input");
  input.type = "file";
  input.accept = "application/json";
  input.addEventListener("change", async () => {
    const file = input.files?.[0];
    if (!file) return;
    adopt(importJson(await file.text()));
  });
  input.click();
});

document.querySelector("#remote")?.addEventListener("click", async () => {
  const result = await saveRemote(project);
  const message = result.ok ? `Saved on the server as ${result.id}.` : `Server save did not run. ${result.reason ?? ""} Local save still works.`;
  window.alert(message);
});

viewport.querySelectorAll<HTMLButtonElement>("[data-view]").forEach((button) => {
  button.addEventListener("click", () => {
    const view = button.dataset.view;
    if (view === "room" || view === "under" || view === "side") viewer.setPreset(view);
  });
});

window.addEventListener("resize", () => viewer.resize());
requestAnimationFrame(() => viewer.resize());

const stored = loadLocal();
if (stored) adopt(stored);
else scheduleAutosave();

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

function adopt(save: PlannerSave): void {
  job = save.job;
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
    if (mode === "job") {
      const built = buildJobProject(job);
      if (built.ok) project = built.project;
    }
    saveLocal(currentSave());
  }, job.autosaveSeconds * 1000);
}
