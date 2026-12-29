import demoChange from "../../examples/bench-change.json";
import { benchChange, changeSchema } from "./bench-change";
import { changePanel } from "./bench-change-panel";
import example from "../../examples/bench.json";
import {
  compareBench,
  inches,
  readBench,
  schema,
  type BenchRecord,
} from "./bench";
import { benchDrawing } from "./bench-drawing";
import { benchReport } from "./bench-report";
import { downloadJSON } from "./outlet-handoff";
import "./bench.css";

const required = {
  cut: "Full cut",
  gap: "Visible gap",
  offset: "Offset",
  advance: "Advance",
  error: "± per reading",
};
const seats = { seatA: "Inlet bend", seatB: "Outlet bend" };
type Reading = keyof typeof required | keyof typeof seats;
const names = { ...required, ...seats };
const readings = Object.keys(names) as Reading[];
const id = <T extends HTMLElement = HTMLElement>(key: string) =>
  document.getElementById(key) as T;
const field = (key: string) => id<HTMLInputElement>(key);
const sourceLabel = {
  example: "Example · simulated",
  observation: "My readings",
};
const key = "dwv.bench.v1";
const measure = (
  name: Reading,
  letter = "",
) => `<label for="${name}">${letter ? "<b>" + letter + "</b> " : ""}${names[name]}
<input id="${name}" name="${name}" type="text" spellcheck="false" autocomplete="off" maxlength="35" aria-describedby="units"></label>`;
document.title = "Reach · Elbow bench check";
id("app").innerHTML =
  `<header><div class="bar"><a href="./">Reach</a><span>Bench check</span>
<nav><button id="load">Open</button><input id="file" type="file" accept=".json,application/json" hidden>
<button id="print">Print</button><button id="save" disabled>Export</button></nav></div></header>
<main>
<div class="top"><div><small>Charlotte Pipe · 2″ ABS · Hub × hub</small><h1>Measure a pair of elbows</h1></div>
<div class="switch"><button id="sample">Example</button><button id="own">My readings</button></div></div>
<p id="notice" role="alert" hidden></p>
<div class="layout">
<section class="measurements">
<div class="title"><h2>Measurements</h2><span id="source"></span></div>
<form autocomplete="off">
<div class="fields">
<label>Elbow pair<select id="model"><option value="321">321 · 45°</option><option value="324">324 · 22.5°</option></select></label>
<label>Assembly<select id="condition"><option value="dry">Dry fit</option><option value="assembled">Assembled</option></select></label>
</div>
<p id="units">Inches · Use decimals or fractions like 4 1/2.</p>
<div class="fields lengths">${(["cut", "gap", "offset", "advance"] as const).map((k, i) => measure(k, "ABCD"[i])).join("")}</div>
<div class="errorRow">${measure("error")}<p>Allow for reading and alignment error on each dimension. Zero treats readings as exact.</p></div>
<details id="more"><summary>Seat marks &amp; notes</summary><p>Optional. From each connector end to its hub face mark. Leave unknown seats blank.</p>
<div class="fields">${measure("seatA")}${measure("seatB")}</div>
<label>Part IDs, date or method<textarea id="note" rows="2" maxlength="240"></textarea></label></details>
</form><div class="paper"><h2>Seat marks &amp; notes</h2><p>Inlet bend _______  Outlet bend _______</p><p id="paperNote"></p></div><div class="bottom"><p id="persistence"></p><button id="clear">Reset</button></div>
</section>
<section class="guide"><div class="title"><h2>Where to measure</h2><small id="family"></small></div>
<div id="drawing"></div>
<button id="see3" disabled>Compare in 3D</button><p id="problem3" role="alert" hidden></p><p id="tip"></p><p id="reference"></p><details id="how"><summary>Set up the pair</summary>
<ol><li>Use two identical bends. Lay them flat in an S with open ends parallel. Check the centerline spacing at two stations with straightedges. If it changes, this check does not apply.</li>
<li>Record the full connector length before assembly. Measure exposed pipe between facing hub lips along the connector. Stripes show hidden pipe schematically.</li>
<li>Measure C between parallel axes. Measure D between open face planes along the inlet direction. A square helps transfer both to paper. Do not include extra stubs.</li>
<li>Use known measurements only. Never force a dry joint to the stop. A dry fit does not establish final insertion.</li></ol>
</details><a href="?demo=bim" target="_blank" rel="noopener">Compare catalog and Revit dimensions ↗</a></section>
<section class="check"><div id="result" aria-live="polite"></div></section>
</div>
<section id="changes"></section>
<footer><span>Nominal comparison only. No change to your lab save. Check fit, grade, access and code separately.</span>
<a href="https://www.charlottepipe.com/uploads/documents/technical/Plastic_Pipe_Fittings_DC-DWV609.pdf" target="_blank" rel="noopener">DC-DWV · pp. 10, 32–33</a></footer>
</main><dialog id="benchPreview" aria-labelledby="viewTitle"></dialog>`;
const tips = {
  cut: "A · Measure the pipe end to end, including both striped portions hidden by the hubs.",
  gap: "B · Measure along the connector between the two facing hub lips.",
  offset:
    "C · Measure perpendicular to the parallel axes, centerline to centerline.",
  advance:
    "D · Measure parallel to the inlet between the two open face planes.",
  seatA:
    "Mark the connector at the first hub face. Measure from the inlet-side cut end to that mark.",
  seatB:
    "Mark the connector at the last hub face. Measure from the outlet-side cut end to that mark.",
  error:
    "Enter the largest plausible error in any one reading. This is not an allowable installation tolerance.",
};
function highlight(k?: Reading) {
  id("tip").textContent = k
    ? tips[k]
    : "Lay the pair flat with open ends parallel. Select a measurement for its guide. Diagram is schematic.";
  document
    .querySelectorAll<SVGGElement>("[data-measure]")
    .forEach((node) =>
      node.classList.toggle("active", node.dataset.measure === k),
    );
}
type Draft = Record<Reading | "model" | "condition" | "note", string>;
const keys = [...readings, "model", "condition", "note"] as const;
function draft(r?: BenchRecord): Draft {
  return Object.fromEntries(
    keys.map((k) => [
      k,
      String(
        r?.[k] ?? (k === "model" ? "321" : k === "condition" ? "dry" : ""),
      ),
    ]),
  ) as Draft;
}
function restoreDraft(): Draft {
  try {
    const d = JSON.parse(sessionStorage.getItem(key) ?? "null");
    if (
      d &&
      keys.every((k) => typeof d[k] === "string") &&
      ["321", "324"].includes(d.model) &&
      ["dry", "assembled"].includes(d.condition)
    )
      return d;
  } catch {
    /* Keep the worksheet usable without storage. */
  }
  return draft();
}
const drafts = {
  example: draft(readBench(example)),
  observation: restoreDraft(),
};
let source: BenchRecord["source"] = "example";
let ready: BenchRecord | undefined;
let revision = 0;
const panel = changePanel(
  id("changes"),
  () => {
    revision++;
  },
  () => {
    panel.set("example", readBench(demoChange.first));
    drafts.example = draft(readBench(demoChange.second));
    show("example");
    id("changes").scrollIntoView();
  },
);
function notice(message = "") {
  id("notice").hidden = !message;
  id("notice").textContent = message;
}
function update() {
  revision++;
  notice();
  const d = drafts[source];
  for (const k of keys) d[k] = field(k).value;
  if (source === "observation") {
    try {
      sessionStorage.setItem(key, JSON.stringify(d));
      id("persistence").textContent =
        "Draft kept in this tab. Export to keep a copy.";
    } catch {
      id("persistence").textContent =
        "Tab storage unavailable. Export before leaving.";
    }
  } else
    id("persistence").textContent =
      "Illustrative values only. Switch to My readings to record a pair.";
  if (id("drawing").dataset.model !== d.model) {
    id("drawing").dataset.model = d.model;
    id("drawing").innerHTML = benchDrawing(d.model as BenchRecord["model"]);
    id("family").textContent = d.model === "321" ? "321 · 45°" : "324 · 22.5°";
    highlight();
  }
  id("paperNote").textContent = d.note;
  const paper = id("paperNote").previousElementSibling!;
  paper.textContent =
    "Inlet bend " +
    (d.seatA || "______") +
    "   ·   Outlet bend " +
    (d.seatB || "______");
  id("reference").innerHTML =
    (d.condition === "dry"
      ? "<strong>Dry fit</strong> · Light pressure, ½–⅔ of each hub depth. For a ¾″ socket, that’s ⅜–½″ per seat."
      : "<strong>Assembled</strong> · The nominal stop is ¾″ into each hub. Geometry cannot verify the joint.") +
    ' <a href="https://www.charlottepipe.com/uploads/documents/technical/TM-PL.pdf#page=57" target="_blank" rel="noopener">TM-PL pp. 57–58</a>';
  ready = undefined;
  field("save").disabled = true;
  const open = id<HTMLDetailsElement>("ranges")?.open;
  const raw: Record<string, unknown> = {
    source,
    schema,
    units: "in",
    condition: d.condition,
    model: d.model,
    note: d.note.trim(),
  };
  const missing: string[] = [];
  try {
    for (const k of readings) {
      if (!d[k].trim()) {
        if (k in required) missing.push(names[k]);
        continue;
      }
      try {
        raw[k] = inches(d[k]);
      } catch {
        throw Error(names[k] + " · Use inches like 4.5, 4 1/2 or 1/32.");
      }
    }
    if (missing.length) {
      id("result").innerHTML =
        '<div class="paper"><h2>Bench checklist</h2><ol><li>Confirm matching fittings and parallel open ends.</li><li>Measure A before assembly and B between the lips.</li><li>Transfer both centerlines and face planes to paper with a square. Record C and D.</li><li>Estimate the reading error. Add optional seat marks and a date.</li></ol><p>Do not force a dry joint to the stop. Enter your readings in Reach to compare.</p></div>' +
        "<div class=screen><h2>Outlet comparison</h2><p>Complete the remaining readings to compare the outlet positions.</p><p>" +
        missing.join(" · ") +
        "</p></div>";
      return;
    }
    const r = compareBench(raw);
    id("result").innerHTML = benchReport(r);
    id<HTMLDetailsElement>("ranges").open = !!open;
    ready = r.record;
    field("save").disabled = false;
  } catch (e) {
    id("result").textContent = (e as Error).message;
  } finally {
    field("see3").disabled = !ready;
    id("problem3").hidden = true;
    panel.display(source, ready);
  }
}
function show(s: BenchRecord["source"]) {
  source = s;
  id("source").textContent = sourceLabel[s];
  id("sample").setAttribute("aria-pressed", String(s === "example"));
  id("own").setAttribute("aria-pressed", String(s === "observation"));
  for (const k of keys) field(k).value = drafts[s][k];
  id<HTMLDetailsElement>("more").open = !!(
    drafts[s].seatA ||
    drafts[s].seatB ||
    (s === "observation" && drafts[s].note)
  );
  update();
  highlight();
}
for (const k of readings) {
  field(k).onfocus = () => highlight(k);
  field(k).onblur = () => highlight();
}
document.querySelector("form")!.onsubmit = (e) => e.preventDefault();
document.querySelector("form")!.oninput = update;
id("own").onclick = () => show("observation");
id("sample").onclick = () => show("example");
id("clear").onclick = () => {
  if (source === "observation" && !confirm("Clear your readings in this tab?"))
    return;
  drafts[source] = draft(source === "example" ? readBench(example) : undefined);
  show(source);
};
id("print").onclick = () => window.print();
id("save").onclick = () => {
  if (ready)
    downloadJSON(ready, "bench-" + ready.model + "-" + source + ".json");
};
id("load").onclick = () => field("file").click();
field("file").onchange = async () => {
  const file = field("file").files?.[0];
  field("file").value = "";
  if (!file) return;
  const current = ++revision;
  try {
    if (file.size > 65536) throw Error("Choose a bench record under 64 KiB.");
    const raw = JSON.parse(await file.text());
    const pair = raw?.schema === changeSchema ? benchChange(raw) : null;
    const r = pair?.second ?? readBench(raw);
    if (current !== revision) return;
    if (
      r.source === "observation" &&
      ([...readings, "note" as const].some((k) => drafts.observation[k]) ||
        (pair && panel.hasFirst(r.source))) &&
      !confirm(
        pair
          ? "Replace the held and current readings with the pair in this file?"
          : "Replace the current reading with this file? Your held reading stays fixed.",
      )
    )
      return;
    if (pair) panel.set(r.source, pair.first);
    drafts[r.source] = draft(r);
    show(r.source);
    if (pair) id("changes").scrollIntoView();
  } catch (e) {
    if (current === revision)
      notice("Could not open this record. " + (e as Error).message);
  }
};
show(
  new URLSearchParams(location.search).get("case") === "new" ||
    drafts.observation.note ||
    readings.some((k) => drafts.observation[k])
    ? "observation"
    : "example",
);

if (new URLSearchParams(location.search).get("case") === "compare")
  id("tryChange").click();

id("see3").onclick = async () => {
  if (!ready) return;
  const record = ready;
  field("see3").disabled = true;
  id("problem3").hidden = true;
  try {
    const { previewBench } = await import("./bench-preview");
    if (ready === record) previewBench(compareBench(record));
  } catch (error) {
    if (record !== ready) return;
    id("problem3").hidden = false;
    const msg = (error as Error).message;
    id("problem3").textContent = /WebGL/i.test(msg)
      ? "3D needs WebGL. The measurements and comparison are still available."
      : msg;
  } finally {
    field("see3").disabled = !ready;
  }
};
