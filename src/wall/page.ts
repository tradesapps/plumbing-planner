import { snapshot, reopen } from "./plan";
import { section } from "./section";
import { viewport, views, type View, type Layer } from "./scene";
import {
  initial,
  grades,
  stations,
  input,
  names,
  evaluate,
  options,
  preserve,
  type Hold,
  type Id,
  type Trial,
  type Choice,
} from "./model";
import { fittingLabels, type Part, type Fitting } from "./pvc";
import { svg } from "./icons";
import { downloadJSON } from "../reach/outlet-handoff";
import "./style.css";

const $ = (id: string) => document.getElementById(id)!;
const trialNames = {
  original: "Existing",
  layout: "New layout",
  shallow: "Shallow joist",
};
const parts = { ...names, ...fittingLabels };
const gradeText = ["¼", "⅜", "⁷⁄₁₆", "½"];
const inch = (n: number) => n.toFixed(3) + "″";
const selected = (flag: boolean) => `aria-pressed="${flag}"`;
const icon = (id: Parameters<typeof svg>[0], name: string) =>
  `<button id="${id}" title="${name}" aria-label="${name}">${svg(id)}</button>`;
const buttons = (values: Record<string, string>, attr: string) =>
  Object.entries(values)
    .map(([id, label]) => `<button data-${attr}="${id}">${label}</button>`)
    .join("");
document.title = "Reach · Wall to main";
$("app").innerHTML = `
<header>
 <div class="brand"><span>${svg("logo")}</span>Reach</div>
 <div class="crumb">Wall to main</div>
 <div class="tools"><button id="reset" aria-label="Reset">${svg("reset")}<span>Reset</span></button>
 <input type="file" id="file" accept=".json,application/json" hidden/>
 <button id="open" aria-label="Open wall plan" title="Open wall plan">${svg("open")}<span>Open</span></button><button id="save" title="Export route as JSON" aria-label="Export route as JSON">${svg("export")}<span>Export</span></button></div>
</header><p id="notice" role="alert" hidden></p>
<main>
 <section class="stage" aria-label="3D viewer">
  <div id="world"></div>
  <div class="top">
   <div class="glass row" id="layerSwitch">${svg("layers")}<select id="layer" aria-label="Framing"><option value="cut">Cutaway</option><option value="full">Full frame</option><option value="off">Pipes only</option></select></div>
   <button class="glass" id="labels" aria-pressed="true">${svg("labels")}Labels</button>
   <button class="glass" id="trace" aria-pressed="false" title="Show schematic flow on the selected geometry">${svg("flow")}Flow</button>
  </div>
  <div class="zoom glass">${icon("plus", "Zoom in")}${icon("minus", "Zoom out")}${icon("focus", "Recenter view")}</div>
  <button id="sectionButton" class="glass" hidden></button>
  <dialog id="slice"><form method="dialog"><button aria-label="Close section">${svg("close")}</button></form><div id="axial"></div></dialog>
  <div id="selected" class="glass" hidden></div>
  <nav class="glass" id="views" aria-label="Camera">${buttons(views, "view")}</nav>
 </section>
 <aside>
  <div class="intro">
   <div class="eyebrow"><i></i> PVC &nbsp; / &nbsp; Single fixture</div>
   <h1>Lavatory rough-in</h1>
   <p>2″ drain · 1½″ vent · 3″ main</p>
  </div>
  <nav id="tabs" aria-label="Inspector">${buttons({ route: "Route", parts: "Cut list", proof: "Checks" }, "tab")}</nav>
  <div id="details"></div>
  <footer>Nominal geometry only. Verify fittings and framing before construction.</footer>
 </aside>
</main>`;

const original = evaluate(initial);
let current = original;
let overlay = false;
let holds: Hold[] = [];
let tab = "route",
  active: Part | null = null,
  camera: View = "overview";
const layer = $("layer") as HTMLSelectElement;
const scene = viewport($("world"), pick, view);
const viewNav = () =>
  document
    .querySelectorAll<HTMLElement>("[data-view]")
    .forEach((b) =>
      b.setAttribute("aria-pressed", String(b.dataset.view === camera)),
    );
const slice = $("slice") as HTMLDialogElement;
$("sectionButton").onclick = () => {
  $("axial").innerHTML = section(current, camera === "joist");
  slice.showModal();
};
slice.onclick = (e) => {
  if (e.target === slice) slice.close();
};
function boreButton() {
  const button = $("sectionButton");
  button.hidden =
    active !== null || !(camera === "plate" || camera === "joist");
  if (button.hidden) return;
  const item = current.bores[camera === "joist" ? 2 : 1];
  button.innerHTML =
    inch(Math.abs(item.radialGap)) +
    (item.radialGap < 0 ? " overlap" : " gap") +
    "<span>See section</span>" +
    svg("arrow");
}
function view(v: View) {
  if ((v === "plate" || v === "joist") && active) pick(null);

  camera = v;
  if (
    (v === "below" && layer.value === "full") ||
    (["plate", "joist"].includes(v) && layer.value === "off")
  ) {
    layer.value = "cut";
    scene.showWood("cut");
  }
  scene.view(v);
  viewNav();
  boreButton();
}
function picked() {
  const card = $("selected");
  card.hidden = !active;
  boreButton();
  scene.emphasize(
    active,
    holds.map((h) => h.id),
  );
  if (!active) return;
  const p = current.pipe[active as Id];
  const locked = holds.some((h) => h.id === active);
  const fitInfo: Record<Fitting, string> = {
    K: "PVC 300 · 2″ · room-side extension",
    T: "PVC 401 · 2 × 2 × 1½″ · vent proxy",
    H: "PVC 300 · 2″ · 90°",
    S: "PVC 304 · 2″ · 90°",
    J: "PVC 601 · 3 × 3 × 2″ · 45°",
  };
  const subtitle = p
    ? `${p.size}″ PVC · ${inch(p.cut)} cut · ${inch(p.gap)} exposed`
    : fitInfo[active as Fitting];
  card.innerHTML = `<div><strong>${parts[active]}</strong><small>${subtitle}</small></div>
 ${p ? `<button class="freeze" data-hold="${p.id}" ${selected(locked)}>${svg("pin")}${locked ? "Unpin" : "Pin"}</button>` : ""}<button aria-label="Close selection" id="dismiss">${svg("close")}</button>`;
  $("dismiss").onclick = () => pick(null);
}
function pick(id: Part | null) {
  active = id;
  picked();
  panel();
}
function reveal() {
  if (matchMedia("(max-width:780px)").matches)
    $("world").scrollIntoView({ block: "start" });
}
function tag(text: string, tone = "good") {
  return `<span class="badge ${tone}">${text}</span>`;
}
function status() {
  const { choice: c, bores, pipe: p, ok } = current;
  const tight = bores[2].radialGap < 0,
    slow = p.branch.fall < 0.25;
  const near = ok && current.profile.gap < 1 / 8;
  const issue = near
    ? "Check the elbow at the stud"
    : tight
      ? "Joist interference"
      : p.wall.gap < 0
        ? "Sockets overlap"
        : slow
          ? "Branch too flat"
          : ok
            ? "Nominal checks pass"
            : "Two tight openings";
  const details = near
    ? `The modeled elbow clears the right stud by only ${inch(current.profile.gap)}. Check the molded body or try the 24″ drop.`
    : tight
      ? `The 3½″ pipe cannot pass through this 2½″ bore. The joist stays fixed.`
      : p.wall.gap < 0
        ? `The wall sockets overlap by ${inch(-p.wall.gap)}. The branch is also too flat.`
        : slow
          ? `The branch falls ${inch(p.branch.fall)}/ft. Try ⅜″/ft at the wall to reach ¼″/ft below.`
          : ok
            ? `The ${c.station}″ drop clears both proposed 2⅝″ holes. The joist bore stays unchanged.`
            : `Both 2½″ holes clear the pipe. Each needs ${inch(bores[0].required)} to keep the ⅛″ allowance.`;
  return `<section class="verdict ${tight || p.wall.gap < 0 ? "bad" : ok && !near ? "good" : "warn"}">
 <div>${svg(ok && !near ? "check" : "warn")}<b>${issue}</b></div>
 <p>${details}</p></section>`;
}
function boreList() {
  const labels = ["Subfloor", "Bottom plate", "Joist"];
  return `<div class="boregrid">
 <div class="colheads"><span>Opening</span><span>Hole Ø</span><span>Min. Ø</span><span></span></div>
 ${[1, 0, 2]
   .map((i) => {
     const o = current.bores[i];
     return `<button data-detail="${i === 2 ? "joist" : "plate"}" aria-label="Inspect ${labels[i]}">
 <span><i class="${o.ok ? "good" : o.radialGap < 0 ? "bad" : "warn"}"></i>${labels[i]}</span><span>${inch(o.bore.diameterIn)}</span><span>${inch(o.required)}</span>${svg("arrow")}</button>`;
   })
   .join("")}</div>`;
}
function fixed() {
  return holds.length
    ? `<div class="pinned"><p>Both ends fixed · tap to release</p>${holds.map((h) => `<button data-hold="${h.id}">${svg("pin")}${names[h.id]} ${svg("close")}</button>`).join("")}</div>`
    : "";
}
const stationChange = (t: Trial): Choice => ({
  ...current.choice,
  trial: t,
  station: t === "layout" ? current.choice.station : 24,
});
const locked = (c: Choice) =>
  holds.length && evaluate(c, holds).conflicts.length > 0
    ? 'disabled title="Release the pin to move this pipe"'
    : "";
function comparison() {
  const diff = current.centers.J.x - original.centers.J.x;
  const dw = current.pipe.wall.cut - original.pipe.wall.cut;
  const same =
    current.choice.station === 24 && current.choice.grade === initial.grade;
  return `<button class="compare" id="compare" ${selected(overlay)}>${svg("eye")}${overlay ? "Hide" : "Show"} original drain path</button>
 ${
   !overlay
     ? ""
     : same
       ? "<p>Same path. Only the two drop bores change.</p>"
       : `<p>Gold shows the original ⅜″/ft path. The wye moves ${inch(Math.abs(diff))} ${diff > 0 ? "right" : "left"} along X. The wall cut is ${inch(Math.abs(dw))} ${dw > 0 ? "longer" : "shorter"}.</p>`
 }`;
}
function route() {
  const c = current.choice,
    layout = c.trial === "layout";
  const rows = layout ? options(c.trial, holds).filter((v) => v.ok) : [];
  const choices = Object.entries(trialNames)
    .map(
      ([key, name]) =>
        `<button data-trial="${key}" ${selected(key === c.trial)} ${locked(stationChange(key as Trial))}>${name}</button>`,
    )
    .join("");
  const gradeOpts = grades
    .map(
      (g, i) =>
        `<button data-grade="${i}" ${selected(c.grade === g)} ${locked({ ...c, grade: g })}>${gradeText[i]}″</button>`,
    )
    .join("");
  const stationOpts = stations
    .map(
      (x) =>
        `<button data-x="${x}" ${selected(x === c.station)} ${locked({ ...c, station: x })}>${x}″</button>`,
    )
    .join("");
  const act = layout
    ? `<button class="primary" id="next" ${!rows.length || (rows.length === 1 && current.ok) ? "disabled" : ""}>${rows.length === 1 && current.ok ? "Only fit with pins" : rows.length ? "Next fit · " + rows.length + " available" : "No fit with pins"} ${svg("go")}</button>`
    : `<button class="primary" id="trial">Try new layout ${svg("go")}</button>`;
  return `<div class="segments trials">${choices}</div>
 ${status()}
 ${act}
 ${fixed()}
 <section class="settings">
 <h2>Fall along wall <small>per foot</small></h2>
 <div class="segments">${gradeOpts}</div>
 ${layout ? `<h2>Drop position <small>from left edge</small></h2><div class="segments">${stationOpts}</div>${comparison()}` : ""}
 <div class="metric"><span>Branch fall</span><strong>${inch(current.pipe.branch.fall)}/ft</strong>${tag(current.pipe.branch.fall >= 0.25 ? "≥ ¼″" : "< ¼″", current.pipe.branch.fall >= 0.25 ? "good" : "warn")}</div></section>
 ${boreList()}
 <div class="tip">${svg("pin")}<span>${holds.length ? "Pinned pipes stay fixed. Release them to unlock more layouts." : "Select a pipe in 3D or the cut list to pin both ends."}</span></div>`;
}
function cuts() {
  return `<h2>Pipe cuts <small>inches · stop to stop</small></h2>
 <p>${current.ok ? "Nominal layout trial" : "Diagnostic only · unresolved checks"}</p>
 <div class="cuts"><div class="colheads"><span>Pipe</span><span>Cut</span><span>Exposed</span><span></span></div>
 ${current.parts.map((p) => `<div class="cut"><button data-pick="${p.id}" ${selected(active === p.id)}><span>${names[p.id]}</span><span>${inch(p.cut)}</span><span>${inch(p.gap)}</span></button><button data-hold="${p.id}" ${selected(holds.some((h) => h.id === p.id))} aria-label="Pin ${names[p.id]}">${svg("pin")}</button></div>`).join("")}</div>
 <h2>Fittings <small>Charlotte PVC · nominal</small></h2>
 <div class="fittings">${Object.entries(fittingLabels)
   .map(
     ([id, name], i) =>
       `<button data-pick="${id}" ${selected(active === id)}>${name} <span>${[300, 401, 300, 304, 601][i]} ${svg("arrow")}</span></button>`,
   )
   .join("")}</div>
 <p>Includes a room-side stub and elbow ahead of the benchmark outlet. A negative exposed length means the hubs overlap.</p>`;
}
function proof() {
  const m = current,
    b = m.bores,
    lower = m.pairs[0],
    job = input(m.choice);
  return `${status()}
 <h2>Site <small>${trialNames[m.choice.trial]}</small></h2>
 <p>${job.site.members[4].depthIn}″ deep joist. ${m.choice.trial === "layout" ? "Two proposed holes replace the original vertical openings in this trial." : "All three existing openings are fixed."} The test adds ⅛″ to the pipe diameter, then checks the tilted section at both faces.</p>
 ${boreList()}
 <h2>Smallest radial gap</h2>
 <p>Plate and deck <b>${inch(b[0].radialGap)}</b> · Joist <b>${inch(b[2].radialGap)}</b>. Negative means interference.</p>
 <h2>Assembly</h2>
 <p>Floor branch ${inch(m.pipe.branch.fall)}/ft · main ¼″/ft. The vent and drop lean ${((Math.atan(m.choice.grade / 12) * 180) / Math.PI).toFixed(2)}° in the plane of the wall. The 90° sweep and 45° wye mate without joint play.</p>
 <p>${m.pairs.length} pipe pairs. Minimum separation bound ${inch(lower.lower)} between ${names[lower.first].toLowerCase()} and ${names[lower.last].toLowerCase()}, against ¼″ required.</p>
 <h2>Modeled fitting clearance</h2>
 <p>The closest bound to lumber is ${inch(m.profile.gap)} at the ${fittingLabels[m.profile.fitting].toLowerCase()} near the ${m.profile.wood === "deck" ? "deck" : m.profile.wood === "stud-5" ? "left stud" : "right stud"}. This uses the illustrated hub and sweep profiles. A gap under ⅛″ is highlighted for inspection.</p>
 <h2>Scope</h2>
 <p>Photo-inspired example using the fixed terminal points of the <a href="https://github.com/tradesapps/plumbing-planner/issues/26" target="_blank" rel="noopener">#26 sites</a>. Directions are free. Each layout tests one of four grades. Only the trial changes the drop station. This model starts after the trap.</p>
 <p>The <a href="https://www.charlottepipe.com/uploads/documents/technical/Plastic_Pipe_Fittings_DC-DWV609.pdf" target="_blank" rel="noopener">catalog</a> sets nominal pipe stops. Molded shapes, pitch, vent tee use, nail plates, structural changes and code compliance need separate verification. Flow is schematic.</p>`;
}
function panel() {
  document
    .querySelectorAll<HTMLElement>("[data-tab]")
    .forEach((b) =>
      b.setAttribute("aria-pressed", String(b.dataset.tab === tab)),
    );
  $("details").innerHTML =
    tab === "route" ? route() : tab === "parts" ? cuts() : proof();
}
function change(c: Choice) {
  $("notice").hidden = true;
  const next = evaluate(c, holds);
  if (next.conflicts.length) return;
  current = next;
  scene.load(current);
  if (c.trial !== "layout") overlay = false;
  scene.compare(overlay ? original : null);
  if (camera === "plate") view("plate");
  picked();
  panel();
}
function pin(id: Id) {
  $("notice").hidden = true;
  if (holds.some((p) => p.id === id)) holds = holds.filter((p) => p.id !== id);
  else holds.push(preserve(current.pipe[id]));
  picked();
  panel();
}
$("app").addEventListener("click", (e) => {
  const btn = (e.target as Element).closest("button");
  if (!btn) return;
  const d = btn.dataset,
    c = current.choice;
  if (btn.id === "compare") {
    overlay = !overlay;
    scene.compare(overlay ? original : null);
    panel();
  } else if (d.hold) pin(d.hold as Id);
  else if (d.pick) {
    pick(d.pick as Part);
    reveal();
  } else if (d.trial) change(stationChange(d.trial as Trial));
  else if (d.grade) change({ ...c, grade: grades[Number(d.grade)] });
  else if (d.x) change({ ...c, station: Number(d.x) as Choice["station"] });
  else if (d.tab) {
    tab = d.tab;
    panel();
    document.querySelector("aside")!.scrollTop = 0;
  } else if (d.view || d.detail) {
    view((d.view || d.detail) as View);
    if (d.detail) reveal();
  } else if (btn.id === "trial") change(stationChange("layout"));
  else if (btn.id === "next") {
    const list = options(c.trial, holds)
      .filter((r) => r.ok)
      .sort(
        (a, b) =>
          a.choice.grade - b.choice.grade ||
          a.choice.station - b.choice.station,
      );
    const at = list.findIndex(
      (o) => o.choice.grade === c.grade && o.choice.station === c.station,
    );
    if (list.length) {
      change(list[(at + 1) % list.length].choice);
      reveal();
    }
  }
});
function toggle(id: string, apply: (flag: boolean) => void) {
  $(id).onclick = () => {
    const b = $(id).getAttribute("aria-pressed") !== "true";
    $(id).setAttribute("aria-pressed", String(b));
    apply(b);
  };
}
toggle("labels", scene.showTags);
toggle("trace", scene.trace);
layer.onchange = () => scene.showWood(layer.value as Layer);
$("plus").onclick = () => scene.zoom(1.33);
$("minus").onclick = () => scene.zoom(1 / 1.33);
$("focus").onclick = () => view(camera);
$("reset").onclick = () => {
  holds = [];
  active = null;
  tab = "route";
  layer.value = "cut";
  scene.showWood("cut");
  if ($("trace").getAttribute("aria-pressed") === "true") $("trace").click();
  if ($("labels").getAttribute("aria-pressed") !== "true") $("labels").click();
  change(initial);
  view("overview");
};
$("save").onclick = () =>
  downloadJSON(
    snapshot(current, holds),
    "wall-" + current.choice.trial + ".json",
  );
const file = $("file") as HTMLInputElement;
$("open").onclick = () => file.click();
file.onchange = async () => {
  const blob = file.files?.[0];
  file.value = "";
  if (!blob) return;
  try {
    if (blob.size > 250000)
      throw Error("Choose a JSON plan exported from the wall viewer.");
    const state = reopen(JSON.parse(await blob.text()));
    overlay = false;
    holds = state.holds;
    active = null;
    tab = "route";
    change(state.choice);
    view("overview");
    document.querySelector("aside")!.scrollTop = 0;
  } catch (err) {
    $("notice").textContent =
      (err instanceof Error && !(err instanceof SyntaxError)
        ? err.message
        : "Could not read this wall plan.") + " Current layout kept.";
    $("notice").hidden = false;
  }
};
change(initial);
view("overview");
