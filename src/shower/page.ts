import type { StackHold } from "./offset";
import { compare } from "./compare";
import { witness, replay } from "./replay";
import { downloadJSON } from "../reach/outlet-handoff";
import { ventRoutes } from "./routes";
import { site, trial, jobFor, type Layout, type PipeId } from "./layout";
import { createScene, type View } from "./scene";
import "./style.css";

const n = (v: number, d = 3) =>
  (Math.abs(v) < 1e-10 ? 0 : Number(v.toFixed(10))).toFixed(d);
const get = (key: string) => document.getElementById(key)!;
const gradeList = [0.25, 0.125, 0, 0.26, 0.3, 0.375, 0.5];
const modes = {
  original: [
    "Existing holes",
    "Plumb risers",
    "The drain and vent stay plumb. The pipe axes show the connections the fittings would need to make.",
  ],
  larger: [
    "Wider vent hole",
    "2⅛″ trial",
    "Only the vent diameter changes. Check which fitting conflicts remain.",
  ],
  rigid: [
    "Rigid angles",
    "Existing deck",
    "The trap and vent tee use 90° axes. The wye uses a true 45°. The two risers can tilt about their fixed endpoints.",
  ],
  offset: [
    "Return to stack",
    "4 × 45°",
    "The vent crosses the original hole center and ends plumb. Only the shower direction can tilt. Both hole centers stay fixed.",
  ],
  control: [
    "New deck",
    "Control only",
    "Trial openings are centered on the rigid ¼″/ft layout. The shower and vent terminals are points with free direction. The original deck stays unchanged.",
  ],
};
const names: Record<PipeId, string> = {
  drop: "Shower drop",
  arm: "Trap arm",
  branch: "To wye",
  vent: "Vent",
  lower: "Lower offset",
  link: "Vent link",
  upper: "Upper offset",
  stack: "Stack",
  before: "Main inlet",
  after: "Main outlet",
};
const direct = new URLSearchParams(location.search).get("vent") === "return";
let selected: keyof typeof modes = direct ? "offset" : "original",
  view: View = direct ? "return" : "iso",
  active: PipeId | undefined;
document.title = "Reach · Floor shower";
get("app").innerHTML =
  `<header><nav><a href="./">Reach</a><span>Routing study</span></nav><a href="https://github.com/tradesapps/plumbing-planner/issues/230">Issue #230 ↗</a></header>
<main><div class="intro"><div><small>01 &nbsp; / &nbsp; FLOOR SHOWER</small><h1>From shower to main</h1><p>2″ ABS drain · 1½″ vent · 3″ graded main</p></div><button id="reset">Reset to original</button></div>
<div class="trials" aria-label="Choose layout">${Object.entries(modes)
    .map(
      ([id, [label, detail]], i) =>
        `<button data-trial="${id}"><small>0${i + 1}</small><span>${label}</span><i>${detail}</i></button>`,
    )
    .join("")}</div>
<div class="panels"><section class="drawing">
<div class="cameras">${Object.entries({
    iso: "3D",
    plan: "Plan",
    drain: "Trap",
    vent: "Vent hole",
    return: "Offsets",
    all: "Full height",
  })
    .map(([name, label]) => `<button data-view="${name}">${label}</button>`)
    .join(
      "",
    )}<label><input type="checkbox" id="deck" checked> Deck</label></div>
<div id="scene"></div>
<div class="key"><span>Drain</span><span>Vent</span><span>Main & fittings</span><span>Hole conflict</span></div>
<p class="hint">Drag to orbit · Scroll to zoom · Select a view to recenter. Bodies are schematic.</p></section>
<section class="diagnosis">
<div id="summary" aria-live="polite"></div>
<div class="adjust"><label>Branch fall<select id="grade">${gradeList.map((g) => `<option value="${g}">${g}″ / ft</option>`).join("")}</select></label>
<label>Vent tee run<select id="reverse"><option value="0">Short end first</option><option value="1">Long end first</option></select></label></div>
<div id="alternatives" hidden><label>Lower cut &amp; side<select id="route"></select></label>
<label><input type="checkbox" id="wider"> Trial · add 1/16″ to both diameters</label>
<label><input type="checkbox" id="plumb"> Require a plumb shower outlet</label>
<p id="routes"></p><div class="holder"><button id="hold">Hold stack pipe</button><p id="anchor">Keep both ends of the straight stack while trying another path. This hold lasts for this page only.</p></div></div>
<div id="issues"></div></section></div>
<div class="panels lower"><section><h2>Pipe lengths</h2><p>Inches · Select a pipe to highlight it in 3D. Calculations only.</p><table><thead><tr><th>Run</th><th>Full cut</th><th>Exposed</th><th>OD</th></tr></thead><tbody id="cuts"></tbody></table></section>
<section><h2>Through the deck</h2><p>¾″ subfloor · ⅛″ extra diameter required</p><div id="bores"></div></section></div>
<section class="replay"><div class="intro"><h2>Independent replay</h2><button id="export">Download cuts · JSON</button></div>
<div id="results"></div><p>Rebuilt from cut endpoints. Pipe clearance includes the embedded ends. Fitting bodies and installation space remain unchecked.</p></section>
<details id="sources"><summary>Catalog vs. Revit · Do these cuts still fit?</summary>
<p>We compared Charlotte Pipe’s ABS <a href="https://charlottepipe.archbase.io/products/4b76fc43-f85d-4ee4-b990-71dba48919f6">706X trap</a>, <a href="https://charlottepipe.archbase.io/products/0c705438-6ce9-4e73-84bc-c4dc5756c4ea">601 wye</a> and <a href="https://charlottepipe.archbase.io/products/618e014b-1699-4491-a48f-f37efec3b430">321 bend</a> tables with the print catalog. The 401 tee stays at its catalog dimensions. SMARTBIM, LLC created these families.</p>
<div id="comparison"></div>
<p>Both trap references put the inlet stop 2.5″ below the outlet axis. Neither lookup lengths nor the Revit placement flag establish the molded angle. This comparison assumes the same square trap and tee, identical sockets and fixed fitting centers. The scene and download use catalog dimensions throughout.</p>
</details>
<details><summary>What changed from Lane 3?</summary><p>Lane 3’s saved shower has coincident trap ports. Here the 706 X outlet face sits 7.34375″ from the inlet axis and the inlet face sits 1.75″ below the outlet axis. The point model also offsets the vent vertically by ⅛″. Here the tee axes intersect.</p><p>The 401 reducing tee and 601 wye use the dimensions in <a href="https://www.charlottepipe.com/uploads/documents/technical/Plastic_Pipe_Fittings_DC-DWV609.pdf">DC-DWV</a> on pages 10, 37, 52 and 57. A square tee and trap are explicit assumptions. A factory pitch would need confirmation. No allowance for joint movement. Main fall is fixed at ¼″ per foot.</p></details>
<footer>Geometry experiment only. Verify fitting selection, body clearance, terminal directions, assembly access, venting and code separately. No drilling or cut instructions.</footer></main>`;
const grade = get("grade") as HTMLSelectElement,
  reverse = get("reverse") as HTMLSelectElement,
  deck = get("deck") as HTMLInputElement;
const route = get("route") as HTMLSelectElement,
  wider = get("wider") as HTMLInputElement,
  plumb = get("plumb") as HTMLInputElement;
let current: Layout | undefined;
let held: StackHold | undefined;
const hold = get("hold") as HTMLButtonElement;
let show: ReturnType<typeof createScene> | undefined;
try {
  show = createScene(get("scene"));
} catch {
  get("scene").textContent =
    "3D unavailable. See the dimensions and checks below.";
}
function render(reset = false) {
  const bent = selected === "offset";
  get("alternatives").hidden = !bent;
  document.querySelector<HTMLButtonElement>('[data-view="return"]')!.hidden =
    !bent;
  get("sources").hidden = false;
  get("scene").style.visibility = "";
  get("export").removeAttribute("disabled");
  const fall = Number(grade.value),
    flip = reverse.value === "1";
  const previous = route.value;
  if (selected === "offset") {
    const result = ventRoutes(
      jobFor(wider.checked ? "wider" : "original"),
      fall,
      flip,
      plumb.checked,
      held,
    );
    const id = (p: (typeof result.routes)[number]["plan"]) =>
      [p.firstCut, p.side, p.root].join("/");
    route.replaceChildren(
      ...result.routes.map(
        ({ plan }) =>
          new Option(
            n(plan.firstCut, 4) + "″ · " + (plan.side < 0 ? "A" : "B"),
            id(plan),
          ),
      ),
    );
    const choice =
      result.routes.find((r) => id(r.plan) === previous) ?? result.routes[0];
    if (choice) route.value = id(choice.plan);
    route.disabled = !choice;
    hold.disabled = !choice && !held;
    hold.textContent = held ? "Release stack" : "Hold stack pipe";
    hold.setAttribute("aria-pressed", String(!!held));
    get("anchor").textContent = held
      ? "Stack fixed at X " +
        n(held.start[0], 2) +
        "″, Z " +
        n(held.start[2], 2) +
        "″ from Y " +
        n(held.start[1], 4) +
        "″ to " +
        n(held.end[1], 2) +
        "″. This page only."
      : "Keep both ends of the straight stack while trying another path. This hold lasts for this page only.";
    current = choice?.layout;
    get("routes").textContent =
      result.passing +
      " of " +
      result.routes.length +
      " layouts pass · 9 lower cuts tested · upper cut 2″. " +
      (choice
        ? "Shower tilt " + n((Math.atan(fall / 12) * 180) / Math.PI) + "°."
        : "");
  } else current = trial(selected, fall, flip);
  get("reset").textContent = held ? "Release and reset" : "Reset to original";
  for (const b of Array.from(
    document.querySelectorAll<HTMLButtonElement>("[data-trial]"),
  ))
    b.disabled = !!held && b.dataset.trial !== "offset";
  const l = current;
  document
    .querySelectorAll<HTMLButtonElement>("[data-trial]")
    .forEach((b) =>
      b.setAttribute("aria-pressed", String(b.dataset.trial === selected)),
    );
  document
    .querySelectorAll<HTMLButtonElement>("[data-view]")
    .forEach((b) =>
      b.setAttribute("aria-pressed", String(b.dataset.view === view)),
    );
  if (!l) {
    get("summary").innerHTML = held
      ? "<h2>No match for this stack</h2><p>No tested return at this fall keeps both pipe ends fixed. Restore the prior fall or release the stack.</p>"
      : "<h2>No return in this family</h2><p>Zero fall misses the grade requirement. Choose ¼″/ft to compare the offsets.</p>";
    get("scene").style.visibility = "hidden";
    get("sources").hidden = true;
    get("comparison").replaceChildren();
    get("export").setAttribute("disabled", "");
    get("export").onclick = null;
    for (const key of ["cuts", "bores", "issues", "results"])
      get(key).replaceChildren();
    return;
  }
  const data = witness(l);
  const check = replay(l.job, data);
  const original = replay(site(), data);
  const report = (r: typeof check) =>
    r.ok ? "Checked dimensions fit" : "Failed checks · " + r.failed.join(" · ");
  const other = compare(l);
  get("comparison").innerHTML = `
   <p><b>Keep the cuts and endpoints</b> · ${report(other.original)}</p>
   <p><b>Recalculate lengths only</b> · ${report(other.recut)}</p>
   <table><caption>Calculated cuts in inches · table values are hypothetical</caption><thead><tr><th>Pipe</th><th>Catalog</th><th>Revit</th><th>Change</th></tr></thead><tbody>
   ${other.rows.map((r) => `<tr><th>${names[r.id]}</th><td>${n(r.catalog, 4)}</td><td>${n(r.hypothetical, 4)}</td><td>${r.delta > 1e-9 ? "+" : ""}${n(r.delta, 5)}</td></tr>`).join("")}</tbody></table>`;
  const tight = l.space.pairs[0];
  get("results").innerHTML =
    `<article><b>Selected deck</b><p class="${check.ok ? "" : "bad"}">${report(check)}</p></article>
  ${(bent && wider.checked) || selected === "larger" || selected === "control" ? `<article><b>Same cuts through the original holes</b><p class="${original.ok ? "" : "bad"}">${report(original)}</p></article>` : ""}
  <article><b>${check.checkedPairs} pipe pairs</b><p>Smallest separation bound · ${names[tight.first]} / ${names[tight.last]} · ${n(tight.lower)}″ (need ${n(l.space.needed)}″)</p></article>`;
  get("export").onclick = () =>
    downloadJSON(data, "shower-" + selected + ".json");
  const count = l.findings.length;
  get("summary").innerHTML =
    `<small>${selected === "control" ? "SYNTHETIC CONTROL" : selected === "original" && grade.value === "0.25" && reverse.value === "0" ? "ORIGINAL SITE" : "TRIAL"}</small>
 <h2>${count ? `${count} conflict${count > 1 ? "s" : ""}` : check.ok ? "Checked dimensions fit" : "Replay unresolved"}</h2><p>${modes[selected][2]}</p>`;
  get("issues").innerHTML =
    l.findings
      .map(
        (e) =>
          `<article><div><b>${e.label}</b><strong>${n(e.residual, 4)}${e.unit === "in" ? "″" : e.unit === "°" ? "°" : "″/ft"}</strong></div><p>${e.detail}</p></article>`,
      )
      .join("") ||
    (check.ok
      ? '<p class="clear">Axes, holes, fall and pipe spacing fit. Fitting bodies remain unchecked.</p>'
      : '<p class="bad">See replay details below.</p>');
  get("cuts").innerHTML = l.pipes
    .map(
      (p) =>
        `<tr><th><button data-pipe="${p.id}" aria-pressed="${p.id === active}">${names[p.id]}</button></th><td>${n(p.cut, 4)}</td><td class="${p.gap < 0 ? "bad" : ""}">${n(p.gap, 4)}</td><td>${n(p.od)}</td></tr>`,
    )
    .join("");
  get("bores").innerHTML = l.openings
    .map(
      (o, i) =>
        `<article><div><b>${i ? "Vent" : "Drain"} · Ø ${n(o.bore.diameterIn, 4)}″</b><span class="${o.diameterMargin < -1e-9 ? "bad" : ""}">${n(o.diameterMargin)}″ margin</span></div><p>Center (${n(o.bore.center.x)}, ${n(o.bore.center.z)}) · Axis shift ${n(o.centerShift)}″</p><p>Pipe needs Ø ${n(o.physical)}″ at this center. Including clearance, Ø ${n(o.required)}″.</p></article>`,
    )
    .join("");
  show?.(l, view, deck.checked, active, reset);
}
get("cuts").onclick = (e) => {
  const button = (e.target as HTMLElement).closest("button");
  if (!button) return;
  const part = button.dataset.pipe as PipeId;
  active = part === active ? undefined : part;
  for (const b of Array.from(get("cuts").querySelectorAll("button")))
    b.setAttribute("aria-pressed", String(b.dataset.pipe === active));
  if (current) show?.(current, view, deck.checked, active, false);
};
document.querySelectorAll<HTMLButtonElement>("[data-trial]").forEach(
  (b) =>
    (b.onclick = () => {
      const prior = selected;
      selected = b.dataset.trial as keyof typeof modes;
      active = undefined;
      if (selected === "offset") view = "return";
      else if (view === "return") view = "iso";
      render(prior === "offset" || selected === "offset");
    }),
);
document.querySelectorAll<HTMLButtonElement>("[data-view]").forEach(
  (b) =>
    (b.onclick = () => {
      view = b.dataset.view as View;
      render(true);
    }),
);
route.onchange = grade.onchange = () => render(view === "return");
wider.onchange =
  plumb.onchange =
  reverse.onchange =
  deck.onchange =
    () => render();
hold.onclick = () => {
  if (held) held = undefined;
  else if (current?.f.bends.length) {
    const p = current.pipes.find((p) => p.id === "stack")!;
    held = { start: p.a.toArray(), end: p.z.toArray() };
  }
  render();
};
get("reset").onclick = () => {
  held = undefined;
  selected = "original";
  view = "iso";
  active = undefined;
  grade.value = "0.25";
  reverse.value = "0";
  deck.checked = true;
  plumb.checked = wider.checked = false;
  route.replaceChildren();
  (get("sources") as HTMLDetailsElement).open = false;
  render(true);
};
render(true);
