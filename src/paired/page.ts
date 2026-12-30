import "../wall/style.css";
import "../study/style.css";
import "./style.css";
import { findPair, original } from "./search";
import { svg } from "../wall/icons";
import { downloadJSON } from "../reach/outlet-handoff";
import { pairScene, views, type PickId, type View, type Layer } from "./scene";
import { layouts, type Layout, type TubeId } from "./assembly";
import {
  openPlan,
  changePin,
  selectRow,
  pack,
  unpack,
  type Plan,
} from "./plan";
import {
  heading,
  explore,
  cuts,
  evidence,
  title,
  size,
  pinButton,
  cycle,
} from "./panel";

const $ = (id: string) => document.getElementById(id)!;
const query = new URLSearchParams(location.search).get("case") || "";
const offsetDemo = query === "offset";
let plan = offsetDemo
  ? openPlan(
      "fixed",
      [],
      { A: { x: 24, grade: 0.375 }, B: { x: 30, grade: 0.375 } },
      2,
    )
  : openPlan(Object.hasOwn(layouts, query) ? (query as Layout) : "fixed");
let mode: View = offsetDemo ? "detail" : "both",
  tab = "explore";
$("app").innerHTML = `<header>
 <div class="brand"><span>${svg("logo")}</span>Reach</div><div class="crumb">Shared drain</div>
 <div class="tools"><button id="reset" aria-label="Reset">${svg("reset")}<span>Reset</span></button>
 <button id="open" aria-label="Open trial">${svg("open")}<span>Open</span></button><input id="file" type="file" accept=".json,application/json" hidden>
 <button id="save" aria-label="Export">${svg("export")}<span>Export</span></button></div></header>
 <main><section class="stage" aria-label="Two lavatory walls"><div id="world"></div>
 <div class="top"><div class="glass row" id="layerSwitch">${svg("layers")}<select id="layer" aria-label="Framing"><option value="cut">Cutaway</option><option value="full">Full frame</option><option value="off">Pipes only</option></select></div>
 <button class="glass" id="labels" aria-pressed="true">${svg("labels")}Labels</button></div>
 <div class="zoom glass"><button id="plus" aria-label="Zoom in">${svg("plus")}</button><button id="minus" aria-label="Zoom out">${svg("minus")}</button><button id="focus" aria-label="Recenter">${svg("focus")}</button></div>
 <div id="selected" class="glass" hidden></div>
 <button id="sectionButton" class="glass" data-view="detail">Inspect wyes ${svg("arrow")}</button>
 <nav id="views" class="glass">${Object.entries(views)
   .map(([k, v]) => `<button data-view="${k}">${v}</button>`)
   .join("")}</nav></section>
 <aside><div class="intro"><div class="eyebrow"><i></i>Two lavatories · PVC</div><h1>One shared main</h1>
 <select id="demo" aria-label="Framing trial">${Object.entries(layouts)
   .map(([k, v]) => `<option value="${k}">${v.label}</option>`)
   .join("")}</select>
 <div id="info"></div><p id="message" role="alert" hidden></p></div>
 <nav id="tabs"><button data-tab="explore">Options</button><button data-tab="cuts">Cut list</button><button data-tab="evidence">Evidence</button></nav>
 <div id="details"></div>
 <footer>Nominal geometry on a synthetic site. Confirm structure, venting and actual parts before use.</footer></aside></main>`;
const selector = $("demo") as HTMLSelectElement,
  layer = $("layer") as HTMLSelectElement,
  file = $("file") as HTMLInputElement;
const stage = pairScene($("world"), pick);
function pick(id: PickId | null) {
  stage.highlight(id, plan.pins);
  $("selected").hidden = !id;
  $("sectionButton").hidden = !!id || mode === "detail";
  if (!id) {
    $("selected").replaceChildren();
    return;
  }
  const key = id as TubeId,
    p = plan.chosen.cuts[key];
  const summary = p
    ? `${size(p.cut)} cut · ${size(p.gap)} exposed`
    : "Illustrative fitting profile";
  $("selected").innerHTML =
    `<div><strong>${title(id)}</strong><small>${summary}</small></div>${p ? pinButton(plan, key) : ""}<button id="clear" aria-label="Deselect">${svg("close")}</button>`;
  $("clear").onclick = () => pick(null);
}
function camera(v: View) {
  mode = v;
  if ((mode === "main" || mode === "detail") && layer.value === "full") {
    layer.value = "cut";
    stage.showWood("cut");
  }
  stage.view(v);
  pick(null);
  document
    .querySelectorAll<HTMLElement>("#views button")
    .forEach((b) =>
      b.setAttribute("aria-pressed", String(b.dataset.view === mode)),
    );
}
let results: ReturnType<typeof findPair> | undefined,
  cacheKey = "";
function alternatives() {
  const key = JSON.stringify(plan.pins);
  if (!results || cacheKey !== key) {
    results = findPair(original, 100, plan.pins);
    cacheKey = key;
  }
  return results;
}
function panel() {
  selector.value = plan.site;
  $("info").innerHTML = heading(plan);
  $("details").innerHTML =
    tab === "explore"
      ? explore(plan, plan.site === "fixed" ? alternatives() : undefined)
      : tab === "cuts"
        ? cuts(plan)
        : evidence(plan, plan.site === "fixed" ? alternatives() : undefined);
  document
    .querySelectorAll<HTMLElement>("#tabs button")
    .forEach((b) =>
      b.setAttribute("aria-pressed", String(b.dataset.tab === tab)),
    );
}
let revision = 0;
function warn(e: unknown) {
  selector.value = plan.site;
  $("message").textContent =
    e instanceof Error ? e.message : "Cannot load this trial.";
  $("message").hidden = false;
}
function apply(next: Plan) {
  revision++;
  plan = next;
  $("message").hidden = true;
  stage.load(plan.chosen, plan.pins);
  pick(null);
  panel();
}
function change(site: Layout) {
  try {
    apply(openPlan(site, plan.pins));
  } catch (e) {
    warn(e);
  }
}
$("app").addEventListener("click", (e) => {
  const b = (e.target as Element).closest("button");
  if (!b) return;
  const d = b.dataset;
  if (d.view) camera(d.view as View);
  if (d.tab) {
    tab = d.tab;
    panel();
    document.querySelector("aside")!.scrollTop = 0;
  }
  if (d.part) pick(d.part as PickId);
  if (d.pin) apply(changePin(plan, d.pin as TubeId));
  if (d.row) apply(selectRow(plan, plan.rows[Number(d.row)]));
  if (d.cycle) apply(selectRow(plan, cycle(plan, Number(d.cycle))));
  if (d.find !== undefined && plan.site === "fixed") {
    const best = alternatives().fit[0];
    if (best) {
      apply(openPlan(plan.site, plan.pins, best, best.cut));
      camera("detail");
    }
  }
  if (d.cut !== undefined) {
    const r = plan.chosen;
    try {
      apply(
        openPlan(
          plan.site,
          plan.pins,
          { A: r.A.placement, B: r.B.placement },
          Number(d.cut),
        ),
      );
      if (mode !== "detail" && mode !== "main") camera("detail");
    } catch (e) {
      warn(e);
    }
  }
  if (d.trial) change(d.trial as Layout);
});
selector.onchange = () => {
  tab = "explore";
  change(selector.value as Layout);
};
$("labels").onclick = () => {
  const on = $("labels").getAttribute("aria-pressed") !== "true";
  $("labels").setAttribute("aria-pressed", String(on));
  stage.showTags(on);
};
layer.onchange = () => stage.showWood(layer.value as Layer);
$("plus").onclick = () => stage.zoom(1.33);
$("minus").onclick = () => stage.zoom(1 / 1.33);
$("focus").onclick = () => camera(mode);
$("reset").onclick = () => {
  if (
    plan.pins.length &&
    !confirm("Release all held pipes and return to fixed openings?")
  )
    return;
  tab = "explore";
  layer.value = "cut";
  stage.showWood("cut");
  if ($("labels").getAttribute("aria-pressed") !== "true") $("labels").click();
  apply(openPlan("fixed"));
  camera("both");
};
$("save").onclick = () =>
  downloadJSON(pack(plan), "shared-main-" + plan.site + ".json");
$("open").onclick = () => file.click();
file.onchange = async () => {
  const f = file.files?.[0];
  file.value = "";
  if (!f) return;
  const ticket = ++revision;
  try {
    if (f.size > 500000) throw Error();
    const data = await f.text();
    if (ticket !== revision) return;
    const next = unpack(JSON.parse(data));
    if (
      plan.pins.length &&
      !confirm("Replace the current trial and its pins with the saved trial?")
    )
      return;
    tab = "explore";
    apply(next);
    camera("both");
  } catch {
    if (ticket === revision)
      warn("Cannot verify that file. The current plan is unchanged.");
  }
};
apply(plan);
camera(mode);
