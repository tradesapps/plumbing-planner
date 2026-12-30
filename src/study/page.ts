import { record } from "./record";
import "../wall/style.css";
import { openingLimit } from "./threshold";
import "./style.css";
import { svg } from "../wall/icons";
import { section } from "../wall/section";
import { names } from "../wall/model";
import { fittingLabels, type Part } from "../wall/pvc";
import { viewport, views, type View, type Layer } from "../wall/scene";
import { sites, stationRange, type Site } from "./site";
import { inspect, survey, type Candidate } from "./search";
import { summary, explanation, labels, inch, chart, tone } from "./chart";
import { downloadJSON } from "../reach/outlet-handoff";

const $ = (id: string) => document.getElementById(id)!;
const titles = {
  narrow: "Between grades",
  existing: "Existing wall",
  eccentric: "Offset holes",
  wider: "New framing",
  shallow: "Small joist bore",
  plumb: "Plumb drop",
};
type Demo = keyof typeof titles;
const query = new URLSearchParams(location.search).get("case") || "";
let demo: Demo | "custom" = Object.hasOwn(titles, query)
  ? (query as Demo)
  : "narrow";
let study = survey(sites[demo]),
  shown = study.best!,
  mode: View = "overview",
  tab = "route";
const cameraNav = Object.entries(views)
  .map(([id, name]) => `<button data-view="${id}">${name}</button>`)
  .join("");
$("app").innerHTML = `<header>
<div class="brand"><span>${svg("logo")}</span>Reach</div><div class="crumb">Route evidence</div>
<div class="tools"><button id="reset" aria-label="Reset">${svg("reset")}<span>Reset</span></button><button id="save" aria-label="Export evidence">${svg("export")}<span>Export</span></button></div></header>
<main>
<section class="stage" aria-label="3D route">
<div id="world"></div>
<div class="top"><div class="glass row" id="layerSwitch">${svg("layers")}<select id="layer" aria-label="Framing"><option value="cut">Cutaway</option><option value="full">Full frame</option><option value="off">Pipes only</option></select></div>
<button class="glass" id="labels" aria-pressed="true">${svg("labels")}Labels</button>
<button class="glass" id="trace" aria-pressed="false">${svg("flow")}Flow</button></div>
<div class="zoom glass"><button id="plus" aria-label="Zoom in">${svg("plus")}</button><button id="minus" aria-label="Zoom out">${svg("minus")}</button><button id="focus" aria-label="Recenter">${svg("focus")}</button></div>
<div id="selected" class="glass" hidden></div>
<button class="glass" id="sectionButton">See section</button>
<dialog id="slice"><form method="dialog"><button aria-label="Close">${svg("close")}</button></form><div id="sectionBody"></div></dialog>
<nav class="glass" id="views" aria-label="Camera">${cameraNav}</nav>
</section>
<aside><div class="intro"><div class="eyebrow"><i></i>Single lavatory · PVC</div>
<h1>Will it fit?</h1>
<select id="demo" aria-label="Example">${Object.entries(titles)
  .map(([k, label]) => `<option value="${k}">${label}</option>`)
  .join("")}<option value="custom" disabled>Custom holes</option></select>
<p id="dims"></p></div>
<nav id="tabs"><button data-tab="route">Explore</button><button data-tab="choices">Options</button><button data-tab="evidence">Evidence</button></nav>
<div id="details"></div>
<footer>One rigid assembly in a synthetic wall. Verify field dimensions, pitch, vent use and structure separately.</footer></aside>
</main>`;
const layer = $("layer") as HTMLSelectElement,
  selector = $("demo") as HTMLSelectElement;
const stage = viewport($("world"), pick, view);
function pick(id: Part | null) {
  stage.emphasize(id, []);
  $("selected").hidden = !id;
  $("sectionButton").hidden = !!id;
  if (!id) return;
  const p = shown.model.parts.find((q) => q.id === id);
  $("selected").innerHTML =
    `<div><strong>${{ ...names, ...fittingLabels }[id]}</strong><small>${p ? `${inch(p.cut, 3)} cut · ${inch(p.gap, 3)} exposed` : "Illustrated fitting profile"}</small></div><button id="clear" aria-label="Deselect">${svg("close")}</button>`;
  $("clear").onclick = () => pick(null);
}
function view(v: View) {
  mode = v;
  if (
    (v === "below" && layer.value === "full") ||
    (["plate", "joist"].includes(v) && layer.value === "off")
  ) {
    layer.value = "cut";
    stage.showWood("cut");
  }
  stage.view(v);
  pick(null);
  document
    .querySelectorAll<HTMLElement>("[data-view]")
    .forEach((el) =>
      el.setAttribute("aria-pressed", String(el.dataset.view === mode)),
    );
  updateSection();
}
function updateSection() {
  const joist = mode === "joist" || (study.s.shallow && mode !== "plate");
  $("sectionButton").innerHTML =
    `${joist ? "Joist" : "Plate & deck"} <span>See section</span> ${svg("arrow")}`;
  $("sectionButton").onclick = () => {
    $("sectionBody").innerHTML = section(shown.model, joist);
    ($("slice") as HTMLDialogElement).showModal();
  };
}
function show(next: Candidate) {
  shown = next;
  stage.load(shown.model);
  if (mode === "plate") view("plate");
  pick(null);
  updateSection();
  panel();
}
function change(s: Site, k: Demo | "custom") {
  study = survey(s);
  demo = k;
  selector.value = k;
  $("dims").textContent =
    `Ø${s.diameter}″ · ${s.offset ? `${s.offset}″ plate offset` : "Aligned holes"} · ${s.plumb ? "Plumb required" : "Free tilt"}`;
  tab = "route";
  show(study.best!);
}
function sectionTitle() {
  const [title, desc, color] = summary(study);
  return `<div class="verdict ${color}"><div>${svg(color === "good" ? "check" : "warn")}<b>${title}</b></div><p>${desc}</p></div>`;
}
const option = (b: Candidate, i: number) =>
  `<button data-probe="${i}" aria-pressed="${b.grade === shown.grade && Math.abs(shown.station - b.station) < 1e-9}"><b>${b.grade.toFixed(4)}″</b><span>${inch(b.fall, 4)}</span><span class="badge ${tone(b)}">${labels[b.status]}</span></button>`;
function rows(list: Candidate[], start: number) {
  return `<div class="probe"><div><span>Wall / ft</span><span>Branch / ft</span><span>Check</span></div>${list.map((r, i) => option(r, i + start)).join("")}</div>`;
}
function selectedReadout() {
  const r = shown;
  return `<div class="now"><h2>Shown route <span class="badge ${tone(r)}">${labels[r.status]}</span></h2><p>${explanation(study, r)}</p>
 <dl><dt>Drop X</dt><dd>${inch(r.station, 5)}</dd><dt>Branch fall</dt><dd>${inch(r.fall, 5)}/ft</dd><dt>Pipe to wood</dt><dd>${inch(r.air, 5)}</dd><dt>Beyond allowance</dt><dd>${inch(r.margin, 5)}</dd></dl>
 ${r.model.issues.length || study.s.plumb ? `<p class="reason">${[...r.model.issues, ...(study.s.plumb ? ["drop direction"] : [])].join(" · ")}</p>` : ""}
 </div>`;
}
function explore() {
  const s = study.s,
    w = study.window;
  return `${sectionTitle()}
 <div class="ribbon">${chart(study, shown)}
 <div class="key"><span>Grade + openings</span><span>Clearance short</span></div>
 <p>${s.shallow ? "A fixed 3″ main must cross the undersized bore." : s.plumb ? "Displayed route requires tilt." : w ? `Possible band ${w.lo.toFixed(5)}–${w.hi.toFixed(5)}″/ft before other checks.` : "The full allowance closes the grade window."}</p></div>
 <div class="dial"><button data-action="best">Best probe</button><input id="probe" aria-label="Wall fall per foot" type="number" min=".25" max=".5" step="any" value="${Number(shown.grade.toFixed(8))}"/><button data-action="test">Try grade</button></div>
 ${selectedReadout()}
 <button class="primary" data-tab="choices">Compare alternatives ${svg("go")}</button>
 <details><summary>Edit opening measurements</summary>
 <form id="setup">
 <label>Both diameters (in)<input required name="d" type="number" step=".000001" min="2.375" max="2.75" value="${s.diameter}"/></label>
 <label>Deck center X (in)<input required name="x" type="number" step=".000001" min="20" max="26" value="${s.center}"/></label>
 <label>Plate offset X (in)<input required name="dx" type="number" step=".000001" min="-.25" max=".25" value="${s.offset}"/></label>
 <p>Changes are a separate trial. The joist and direction stay as selected.</p><button class="primary">Check trial</button></form></details>`;
}
function choices() {
  const alt = study.samples.filter(
    (c) =>
      !study.baseline.some(
        (b) => c.grade === b.grade && c.station === b.station,
      ),
  );
  const compact = alt.filter(
    (a, i) =>
      !alt
        .slice(0, i)
        .some(
          (b) => Math.abs(a.grade - b.grade) < 1e-8 && a.status === b.status,
        ),
  );
  return `<h2>Original four settings</h2>${rows(study.baseline, 0)}
 <h2>Other settings <small>one per grade and status, including shifted centers</small></h2>
 <div class="probe">${compact.map((r) => option(r, study.samples.indexOf(r) + 4)).join("")}</div>
 ${selectedReadout()}<p>Only a fit passes the modeled tests. An allowance miss is listed separately. A physical clash or insufficient fall stays blocked.</p>
 <button class="primary" data-tab="route">Inspect this setting ${svg("go")}</button>`;
}
function openingNote(s: Site) {
  if (s.plumb || s.shallow) return "";
  const full = openingLimit(s),
    bare = openingLimit(s, false);
  return `<h2>What would change the answer?</h2>
 <p>For the two wall openings alone, each needs at least Ø${inch(bare.diameter, 6)} for pipe contact or Ø${inch(full.diameter, 6)} with allowance, optimizing position and grade for each limit. These are rounded geometric thresholds.</p>
 <p>At the best grade for the allowance (${inch(full.grade, 6)}/ft), the diameter difference is ${inch(full.delta, 6)}. Negative means short. Other parts still need checking. Changing a hole requires a separate structural decision.</p>`;
}
function evidence() {
  const r = shown,
    s = study.s;
  return `${sectionTitle()}
 <h2>How far the answer reaches</h2>
 <p>${study.proof ? `${study.proof.cover.length} verified band(s) cover every grade from ¼″ to ½″/ft and every in-plane drop X. ${s.shallow ? "The 3½″ OD exceeds the joist hole." : s.plumb ? "A plumb inlet to a rigid quarter turn produces a level exit." : "The branch minimum and the projected opening widths exclude a full fit."}` : `The continuous window covers only branch fall and vertical openings. ${study.candidates.length ? "A checked probe establishes one layout." : "No passing probe yet."} Other layouts may exist.`}</p>
 <p>${study.candidates.length} fits and ${study.near.length} allowance-only misses in ${study.samples.length} probes. Counts describe this search, not the number of possible installations.</p>
 <h2>Selected probe</h2><p>Drop center at Y 0.375″ is X ${inch(r.station, 6)}. Tilt ${((Math.atan(r.grade / 12) * 180) / Math.PI).toFixed(4)}°. Main ¼″/ft. No joint play.</p>
 <p>Independent cut-end reconstruction gives a maximum position error of ${r.check.maxResidual.toExponential(2)}″. ${r.check.errors.length ? "Flags include " + r.check.errors.join(", ") + "." : "Stops, axes, grades and opening measurements agree."}</p>
 ${openingNote(s)}
 <h2>Center uncertainty</h2><p>With either bore center off by up to 1/32″ along the wall, this fixed drop has ${inch(Math.min(...r.model.bores.slice(0, 2).map((o) => o.diameterMargin / 2)) - 1 / 32, 5)} of worst-case radial allowance left. A negative value calls for better measurements or a different placement.</p>
 <h2>Outside this test</h2><p>Other bend patterns, routing around a member and changes to existing structure are outside the proof. Terminal directions are free unless a plumb drop is specified. Body profiles are illustrative.</p>
 <a href="/wall.html">Open the original wall viewer</a>`;
}
function panel() {
  document
    .querySelectorAll<HTMLElement>("#tabs button")
    .forEach((b) =>
      b.setAttribute("aria-pressed", String(b.dataset.tab === tab)),
    );
  $("details").innerHTML =
    tab === "route" ? explore() : tab === "choices" ? choices() : evidence();
  const setup = $("setup") as HTMLFormElement | null;
  if (setup)
    setup.onsubmit = (e) => {
      e.preventDefault();
      const fields = new FormData(setup);
      change(
        {
          ...study.s,
          diameter: Number(fields.get("d")),
          center: Number(fields.get("x")),
          offset: Number(fields.get("dx")),
        },
        "custom",
      );
    };
  const input = $("probe") as HTMLInputElement | null;
  if (input)
    input.onkeydown = (e) => {
      if (e.key === "Enter") testGrade();
    };
}
function testGrade() {
  const input = $("probe") as HTMLInputElement;
  input.required = true;
  if (!input.reportValidity()) return;
  const g = input.valueAsNumber;
  show(inspect(study.s, g, stationRange(study.s, g).mid));
}
$("app").addEventListener("click", (e) => {
  const b = (e.target as Element).closest("button");
  if (!b) return;
  const d = b.dataset;
  if (d.view) view(d.view as View);
  if (d.tab) {
    tab = d.tab;
    panel();
    document.querySelector("aside")!.scrollTop = 0;
  }
  if (d.probe) {
    show([...study.baseline, ...study.samples][Number(d.probe)]);
  }
  if (d.action === "best") show(study.best!);
  if (d.action === "test") testGrade();
});
selector.onchange = () => {
  const k = selector.value as Demo;
  change(sites[k], k);
};
function toggle(id: string, apply: (on: boolean) => void) {
  $(id).onclick = () => {
    const flag = $(id).getAttribute("aria-pressed") !== "true";
    $(id).setAttribute("aria-pressed", String(flag));
    apply(flag);
  };
}
toggle("labels", stage.showTags);
toggle("trace", stage.trace);
$("reset").onclick = () => {
  if ($("trace").getAttribute("aria-pressed") === "true") $("trace").click();
  if ($("labels").getAttribute("aria-pressed") !== "true") $("labels").click();
  layer.value = "cut";
  stage.showWood("cut");
  change(sites.narrow, "narrow");
  view("overview");
};
layer.onchange = () => stage.showWood(layer.value as Layer);
$("plus").onclick = () => stage.zoom(1.33);
$("minus").onclick = () => stage.zoom(1 / 1.33);
$("focus").onclick = () => view(mode);
$("save").onclick = () =>
  downloadJSON(record(study, shown), "wall-study-" + demo + ".json");
change(study.s, demo);
view("overview");
