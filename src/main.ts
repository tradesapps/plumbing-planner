import { analyze } from "./analyze";
import { createSampleProject } from "./sample";
import { Viewer } from "./scene";
import { exportJson, importJson, loadLocal, saveLocal, saveRemote } from "./storage";
import type { Project } from "./types";
import { fillControls, readControls, renderPanel } from "./ui";
import "./style.css";

const app = document.querySelector<HTMLElement>("#app");
if (!app) throw new Error("Missing #app");

app.innerHTML = `
  <header>
    <div>
      <h1>DWV framing planner</h1>
      <p>Residential drain and vent runs through joists and studs. Guidance, not a code ruling.</p>
    </div>
    <div class="row">
      <button type="button" id="sample" class="primary">Sample project</button>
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
        <span>Dashed line is the recommended route</span>
      </div>
    </div>
    <aside class="results" id="results"></aside>
  </div>
`;

const controls = document.querySelector<HTMLElement>("#controls")!;
controls.innerHTML = `
  <div class="card">
    <h2>Framing</h2>
    <label><span>Joists</span>
      <select data-field="joist">
        <option>2x8</option><option>2x10</option><option>2x12</option><option>i-joist</option>
      </select>
    </label>
    <label><span>Joist spacing (in)</span>
      <select data-field="joist-space">
        <option>12</option><option>16</option><option>19.2</option><option>24</option>
      </select>
    </label>
    <label><span>First joist center (in)</span>
      <input data-field="joist-offset" type="number" step="0.5" />
    </label>
    <label><span>Studs</span>
      <select data-field="stud"><option>2x4</option><option>2x6</option></select>
    </label>
    <label><span>Stud spacing (in)</span>
      <select data-field="stud-space"><option>12</option><option>16</option><option>24</option></select>
    </label>
    <label><span><input data-field="bearing" type="checkbox" /> Bearing wall</span></label>
  </div>
  <div class="card">
    <h2>Code profile</h2>
    <label><span>Plumbing</span>
      <select data-field="profile">
        <option value="upc-wa">Washington UPC 2021</option>
        <option value="irc">IRC / IPC (secondary)</option>
      </select>
    </label>
    <label><span>Slope (in/ft)</span>
      <select data-field="slope">
        <option value="0.25">1/4</option>
        <option value="0.125">1/8</option>
      </select>
    </label>
    <label><span>Material</span>
      <select data-field="material"><option>ABS</option><option>PVC</option></select>
    </label>
    <p class="note">Washington houses use the UPC for plumbing and the IRC for framing. Changing the slope redraws the check against the runs as drawn; it does not move the pipes.</p>
  </div>
`;

const viewport = document.querySelector<HTMLElement>("#viewport")!;
const results = document.querySelector<HTMLElement>("#results")!;
const viewer = new Viewer(viewport);
let project: Project = createSampleProject();
let panel = renderPanel(results, analyze(project));

function refresh(): void {
  readControls(controls, project);
  const analysis = analyze(project);
  viewer.setAnalysis(analysis);
  const tab = results.querySelector<HTMLButtonElement>('.tabs button[aria-pressed="true"]')?.textContent ?? "Overview";
  panel = renderPanel(results, analysis);
  panel.setTab(tab);
}

fillControls(controls, project);
refresh();
viewer.setPreset("side");
viewer.resize();
window.addEventListener("resize", () => viewer.resize());

controls.addEventListener("change", () => refresh());

document.querySelector("#sample")?.addEventListener("click", () => {
  project = createSampleProject();
  fillControls(controls, project);
  refresh();
});

document.querySelector("#save")?.addEventListener("click", () => {
  readControls(controls, project);
  saveLocal(project);
});

document.querySelector("#load")?.addEventListener("click", () => {
  const stored = loadLocal();
  if (!stored) return;
  project = stored;
  fillControls(controls, project);
  refresh();
});

document.querySelector("#export")?.addEventListener("click", () => {
  readControls(controls, project);
  const blob = new Blob([exportJson(project)], { type: "application/json" });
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
    project = importJson(await file.text());
    fillControls(controls, project);
    refresh();
  });
  input.click();
});

document.querySelector("#remote")?.addEventListener("click", async () => {
  readControls(controls, project);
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

requestAnimationFrame(() => viewer.resize());
