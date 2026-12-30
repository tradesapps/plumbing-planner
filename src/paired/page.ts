import { installGuide } from "./guide";
import { installedDrop, doubleExample } from "./double";
import { exampleLink } from "./bridge";
import { sample } from "./survey";
import { exampleConnector } from "./pin-panel";
import { emptyChart } from "./spacing-panel";
import "../wall/style.css";
import "../study/style.css";
import "./style.css";
import { studyPanel } from "./lab";
import {
  pinInTrial,
  solve,
  serialize,
  restore,
  settings,
  examples,
  type Trial,
} from "./trial";
import { type Assembly } from "./assembly";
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
 <div class="brand"><span>${svg("logo")}</span>Reach</div><button id="guideBtn" aria-haspopup="dialog">Examples <span aria-hidden="true">⌄</span></button>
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
   .join(
     "",
   )}</nav><div id="empty" hidden><strong>No route to display</strong><span>See the search result for this test.</span></div></section>
 <aside id="trial"><div class="intro"><div class="eyebrow"><i></i>Two lavatories · PVC</div><h1>One shared main</h1>
 <select id="demo" aria-label="Framing trial">${Object.entries(layouts)
   .map(([k, v]) => `<option value="${k}">${v.label}</option>`)
   .join("")}</select>
 <div id="info"></div><p id="message" role="alert" hidden></p></div>
 <nav id="tabs"><button data-tab="explore">Options</button><button data-tab="cuts">Cut list</button><button data-tab="evidence">Evidence</button><button id="study">Test site</button></nav>
 <div id="details"></div>
 <footer>Nominal geometry on a synthetic site. Confirm structure, venting and actual parts before use.</footer></aside><aside id="lab" hidden></aside></main>`;
installGuide($("guideBtn"));
const selector = $("demo") as HTMLSelectElement,
  layer = $("layer") as HTMLSelectElement,
  file = $("file") as HTMLInputElement;
const stage = pairScene($("world"), pick);
let labState: { t: Trial; index: number } | undefined;
let current: Assembly | null = null;
function pick(id: PickId | null) {
  stage.highlight(id, labState?.t.s.pins ?? plan.pins);
  $("selected").hidden = !id;
  $("sectionButton").hidden = !!id || mode === "detail" || stage.focused();
  if (!id) {
    $("selected").replaceChildren();
    return;
  }
  const key = id as TubeId,
    p = (labState ? current : plan.chosen)?.cuts[key];
  const summary = p
    ? `${size(p.cut)} cut · ${size(p.gap)} exposed`
    : "Illustrative fitting profile";
  const held = labState?.t.s.pins.some((p) => p.id === key);
  const localButton =
    current?.status === "fit" || held
      ? `<button class="freeze" data-hold="${key}">${svg("pin")}${held ? "Release" : "Pin & solve"}</button>`
      : "";
  $("selected").innerHTML =
    `<div><strong>${title(id)}</strong><small>${summary}</small></div>${p ? (labState ? localButton : pinButton(plan, key)) : ""}<button id="clear" aria-label="Deselect">${svg("close")}</button>`;
  $("clear").onclick = () => pick(null);
}
function camera(v: View, axis: "A" | "B" | null = null) {
  mode = v;
  if ((mode === "main" || mode === "detail") && layer.value === "full") {
    layer.value = "cut";
    stage.showWood("cut");
  }
  stage.view(v, axis);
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
  if (labState) {
    const error = document.createElement("p");
    error.setAttribute("role", "alert");
    error.textContent = typeof e === "string" ? e : "Cannot verify this trial.";
    $("lab").querySelector('[role="alert"]')?.remove();
    $("lab").prepend(error);
    $("lab").scrollTop = 0;
    return;
  }
  selector.value = plan.site;
  $("message").textContent =
    e instanceof Error
      ? e.message
      : typeof e === "string"
        ? e
        : "Cannot load this trial.";
  $("message").hidden = false;
}
function showTest(t: Trial, index = 0) {
  revision++;
  const first = !labState;
  labState = { t, index };
  $("trial").hidden = true;
  $("lab").hidden = false;
  studyPanel(
    $("lab"),
    t,
    index,
    (r) => {
      current = r;
      $("empty").hidden = !!r;
      if (!r) {
        $("empty").innerHTML = emptyChart(t);
        const alt =
          $("empty").querySelector<HTMLButtonElement>("[data-pattern]");
        if (alt)
          alt.onclick = () =>
            showTest(solve({ ...t.s, policy: "both", useLink: true }));
        const tryB = document.getElementById("tryB");
        if (tryB)
          tryB.onclick = () => showTest(solve({ ...t.s, policy: "opposite" }));
      }
      $("world")
        .parentElement!.querySelectorAll<HTMLElement>(".top,.zoom,#views")
        .forEach((el) => {
          el.inert = !r;
        });
      if (r) stage.load(r, t.s.pins);
      pick(null);
    },
    showTest,
    () => {
      if (
        labState?.t.s.pins.length &&
        JSON.stringify(labState.t.s.pins) !== JSON.stringify(plan.pins) &&
        !confirm(
          "Leave the test and its pins? Export first to keep them. The original plan will return.",
        )
      )
        return;
      apply(plan);
    },
  );
  if (first) $("lab").scrollTop = 0;
}
$("study").onclick = () => {
  const { A, B } = plan.chosen;
  showTest(
    solve({
      ...settings,
      pins: plan.pins,
      site: {
        A: { x: A.placement.x, diameter: 2.625 },
        B: { x: B.placement.x, diameter: layouts[plan.site].bDiameter },
      },
    }),
  );
};
function apply(next: Plan) {
  labState = undefined;
  current = null;
  $("trial").hidden = false;
  $("lab").hidden = true;
  $("empty").hidden = true;
  $("world")
    .parentElement!.querySelectorAll<HTMLElement>(".top,.zoom,#views")
    .forEach((el) => {
      el.inert = false;
    });
  revision++;
  plan = next;
  $("message").hidden = true;
  stage.load(plan.chosen, plan.pins);
  if (stage.focused()) camera(mode);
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
  if (d.axis === "A" || d.axis === "B") {
    camera(d.axis, d.axis);
    pick(`${d.axis}.vent`);
    if (innerWidth < 760) $("world").scrollIntoView({ block: "center" });
  }
  if (d.inspect) {
    const id = d.inspect as TubeId;
    const [side, key] = id.split(".");
    camera(
      key && ["arm", "stub", "vent", "wall", "drop"].includes(key)
        ? (side as View)
        : "detail",
    );
    pick(id);
    if (innerWidth < 760) $("world").scrollIntoView({ block: "center" });
  }
  if (d.part) pick(d.part as PickId);
  if (d.hold && labState) {
    try {
      showTest(pinInTrial(labState.t, labState.index, d.hold as TubeId));
    } catch (e) {
      warn(e instanceof Error ? e.message : "Cannot update trial pins.");
    }
  }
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
    (plan.pins.length || labState?.t.s.pins.length) &&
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
  labState
    ? downloadJSON(serialize(labState.t, labState.index), "reach-site.json")
    : downloadJSON(pack(plan), "shared-main-" + plan.site + ".json");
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
    const parsed = JSON.parse(data);
    if (
      parsed?.schema === "reach-site-1" ||
      parsed?.schema === "reach-site-2" ||
      parsed?.schema === "reach-site-3"
    ) {
      const restored = restore(parsed);
      if (
        (plan.pins.length || labState?.t.s.pins.length) &&
        !confirm(
          "Open the saved site with its own pins? Back to plan keeps the original pins.",
        )
      )
        return;
      showTest(restored.t, restored.index);
      camera("detail");
      return;
    }
    const next = unpack(parsed);
    if (
      (plan.pins.length || labState?.t.s.pins.length) &&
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

if (query === "challenge") {
  showTest(solve(settings));
  camera("detail");
}

if (query === "inside") {
  showTest(solve({ ...settings, policy: "slide", site: examples.inside.site }));
  camera("detail");
}

if (query === "proof" || query === "opposite") {
  showTest(
    solve({
      ...settings,
      policy: query === "proof" ? "slide" : "opposite",
      site: examples.tight.site,
    }),
  );
  camera("detail");
}

if (query === "vents") {
  showTest(
    solve({
      ...settings,
      policy: "opposite",
      site: { ...examples.tight.site, vents: { A: 0.39, B: 0.42 } },
    }),
  );
  camera("A", "A");
}

if (query === "outlet") {
  showTest(
    solve({
      ...settings,
      site: { ...examples.outlet.site, vents: { A: 0.45, B: 0.44 } },
      policy: "combined",
    }),
  );
  camera("detail");
}

if (query === "held") {
  showTest(
    solve({
      ...settings,
      site: examples.tight.site,
      policy: "combined",
      pins: [exampleConnector()],
    }),
  );
  camera("detail");
}

if (query === "space") {
  showTest(
    solve({ ...settings, site: examples.original.site, policy: "roomier" }),
  );
  camera("detail");
}
if (query === "trade") {
  showTest(
    solve({ ...settings, site: examples.trade.site, policy: "roomier" }),
  );
  camera("detail");
}

if (query === "tape") {
  showTest(
    solve({
      ...settings,
      site: examples.survey.site,
      reading: sample,
      policy: "roomier",
    }),
  );
  camera("both");
}

if (query === "link" || query === "edge") {
  showTest(
    solve({
      ...settings,
      site: (query === "link" ? examples.bridge : examples.edgeLink).site,
      pins: [exampleLink()],
      useLink: false,
      policy: "roomier",
    }),
  );
  camera("detail");
}

if (query === "four" || query === "scope") {
  showTest(
    solve({
      ...settings,
      site: { ...examples.fourth.site, vents: { A: 0.39, B: 0.42 } },
      policy: query === "four" ? "both" : "roomier",
      pins: [doubleExample()],
      useLink: true,
    }),
  );
  camera("main");
}

if (query === "glued") {
  showTest(
    solve({
      ...settings,
      policy: "both",
      site: { ...examples.glued.site, vents: { A: 0.39, B: 0.42 } },
      pins: [doubleExample(), installedDrop()],
      useLink: true,
    }),
  );
  camera("B");
}
