import { proposalReader } from "./proposal-file";
import { outletProposal, type PlaceOutlet } from "./outlet-proposal";
import { conePicker } from "./cone-picker";
import { exampleDialog } from "./examples";
import { changesPanel } from "./changes-panel";
import { nearestOutlet } from "./outlet-cone";
import { coneGuide, within } from "./cone-guide";
import { fresh, restore, availablePins } from "./session";
import {
  fixedSummary,
  exportPlacement,
  partLabel,
  downloadJSON,
} from "./outlet-handoff";
import { build } from "./model";
import { View } from "./view";
import "./reach.css";
import "./volume.css";
import "./sweep.css";
import "./cone.css";

const get = (id: string) => document.getElementById(id)!;
const field = (id: string) => get(id) as HTMLInputElement;
const fmt = (n: number) => String(+n.toFixed(5));
const key = "dwv.reach.v1.demo.cone";
const start = fresh();
start.pose = { ...start.pose, trap: 0, lead: 1, tail: 2, roll: 0 };
start.locks.pipe = "pin";
let s = start,
  selected = false;
const values: Record<string, number> = {
  x: 22,
  y: 2,
  z: -4,
  minCut: 2,
  maxCut: 10,
  fall: 0.25,
  tolerance: 0,
};
try {
  const saved = JSON.parse(sessionStorage.getItem(key) ?? "null");
  if (saved) {
    const copy = restore(start, JSON.stringify(saved.s));
    if (copy.pose.tail !== null) {
      s = copy;
      selected = saved.selected === true;
      for (const k of Object.keys(values))
        if (Number.isFinite(saved.fields[k])) values[k] = saved.fields[k];
      if (saved.fields.fall === null) delete values.fall;
    }
  }
} catch {}
const num = (id: string, text: string) =>
  "<label>" +
  text +
  '<input type="number" step="any" id="' +
  id +
  '" value="' +
  (values[id] ?? "") +
  '" placeholder="Off"></label>';
document.body.className = "volume sweep cone";
document.title = "Reach · Free outlet";
get("app").innerHTML =
  `<header><div class="brand">Reach <span>Free outlet</span></div><div class="tools"><button id="examplesButton">Examples</button><button id="reset">Reset example</button><a href="./">Return to lab</a></div></header>
<main><section class="stage"><div id="viewport"></div>
<div class="float top"><div><div class="kicker">2 IN · ABS · 45° PAIR</div><h1>Last bend</h1></div><div class="switch views"><button id="cone">Cone</button><button id="front">Front</button><button id="top">Top</button></div></div>
<div class="float lower"><span id="legend"></span><label><input id="ghost" type="checkbox" checked> Show accepted</label></div>
<div class="metrics">${["Last roll", "Outlet cut", "Miss", "Allowed"].map((t, i) => "<div><small>" + t + '</small><strong id="m' + i + '"></strong></div>').join("")}</div></section>
<aside><div class="block">
<div class="row"><h2>Reach a point</h2><button id="accepted">Use accepted end</button></div>
<p>The connector stays put. Only the last bend and outlet cut can change. Direction is free.</p>
<div class="coords">${num("x", "X (in)")}${num("y", "Y (in)")}${num("z", "Z (in)")}</div>
<div class="coords">${num("minCut", "Min cut (in)")}${num("maxCut", "Max cut (in)")}${num("fall", "Fall (in/ft)")}</div>
<small>Include ¾″ insertion. Minimum fall applies to the connector and outlet. Clear it to allow any slope.</small></div>
<div class="block"><div class="row"><h2 id="endTitle">Closest end</h2><button id="loadProposal">Open proposal</button></div>
<input hidden type="file" id="proposalFile" accept=".json,application/json">
<p id="importNote" role="status"></p>
<div id="direction"></div>
<div class="row">${num("tolerance", "Allow miss (in)")}<button id="eighth">Allow ⅛″</button></div>
<div id="status" role="status"></div><div id="conePicker" hidden></div><div id="changeReport"></div>
<div class="actions"><select id="pin" aria-label="Part to pin"></select><button id="apply">Accept end</button></div>
<p id="holds"></p><div class="actions"><button id="proposal">Download proposal</button><button id="export">Export accepted JSON</button></div>
<small>The proposal replays this preview and pin choice from the accepted job. Downloading changes nothing.</small><p id="receipt" role="status"></p>
<small>Separate example in this tab. The lines show where the tip can land. Check the direction, clearance and code separately.</small>
</div></aside></main>`;
exampleDialog(get("examplesButton"));
const changes = changesPanel(get("changeReport"));
const view = new View(
  get("viewport"),
  () => {},
  () => {},
);
const pins = get("pin") as HTMLSelectElement;
const coord = ["x", "y", "z"];
const point = () => coord.map((k) => field(k).valueAsNumber);
const read = () => ({
  minCut: field("minCut").valueAsNumber,
  maxCut: field("maxCut").valueAsNumber,
  minimumFall:
    field("fall").value === "" && !field("fall").validity.badInput
      ? undefined
      : field("fall").valueAsNumber,
});
const tol = () => field("tolerance").valueAsNumber;
const vector = (v: number[]) => v.map(fmt).join("   ");
const picker = conePicker(get("conePicker"), draw);
let preview: PlaceOutlet | undefined;
const reader = proposalReader();
function draw() {
  reader.cancel();
  get("importNote").textContent = "";
  preview = undefined;
  field("proposal").disabled = true;
  get("endTitle").textContent = picker.custom ? "Selected end" : "Closest end";
  get("receipt").textContent = "";
  get("holds").textContent = fixedSummary(s);
  get("direction").textContent = "";
  field("apply").disabled = true;
  get("status").className = "stop";
  for (let i = 0; i < 4; i++) get("m" + i).textContent = "—";
  const current = pins.value;
  pins.replaceChildren(new Option("No new pin", ""));
  for (const part of availablePins(s, s.pose))
    if (part === "last" || part === "tail")
      pins.add(new Option("Pin " + partLabel[part], part));
  pins.value = current;
  if (!pins.value) pins.selectedIndex = 0;
  try {
    const r = read(),
      p = point(),
      t = tol();
    const { domain, fit: nearest } = nearestOutlet(s, p, r);
    if (!nearest) throw Error("No allowed end · " + domain.failure);
    const choice =
      Number.isFinite(t) && t >= 0
        ? picker.options(s, p, { ...r, tolerance: t }, nearest.pose.turn)
        : undefined;
    const fit = choice ?? nearest;
    const guide = coneGuide(s, r);
    view.showOutlet(
      { ...s, pose: fit.pose },
      field("ghost").checked ? s.pose : undefined,
      guide,
      fit.miss > 1e-9 ? p : undefined,
    );
    get("legend").textContent = guide.caption;
    changes(s, fit.pose);
    const valid = Number.isFinite(t) && t >= 0;
    [
      fmt(fit.pose.turn) + "°",
      fmt(fit.cut) + "″",
      fit.miss > 1e-9 && fit.miss < 0.00001 ? "<0.00001″" : fmt(fit.miss) + "″",
      valid ? fmt(t) + "″" : "—",
    ].forEach((v, i) => (get("m" + i).textContent = v));
    get("direction").textContent = [
      "Tip (in)   " + vector(fit.point),
      "Tip − target   " + vector(fit.delta),
      "Axis   " + vector(fit.axis),
      ...(!choice && nearest.tied !== "unique"
        ? ["Tied rolls · " + nearest.tied]
        : []),
    ].join("\n");
    const ok = within(fit.miss, t);
    field("apply").disabled = !ok;
    get("status").textContent = !valid
      ? "Enter a nonnegative position allowance."
      : !ok
        ? "Outside allowance · preview only"
        : fit.miss <= 1e-9
          ? "Point reached · check direction"
          : "Within allowance · check direction";
    if (ok) {
      preview = {
        type: "placeOutlet",
        point: p,
        ...r,
        tolerance: t,
        turn: fit.pose.turn,
        cut: fit.cut,
      };
      outletProposal(s, preview);
      field("proposal").disabled = false;
      get("status").className = "";
    }
  } catch (e) {
    field("apply").disabled = true;
    get("status").textContent = (e as Error).message;
    changes(s);
    get("legend").textContent = "Accepted only";
    view.showOutlet(s, undefined, { mode: "cone", curves: [], caption: "" });
  }
}
function proposed() {
  if (!preview) throw Error("Choose a valid outlet first.");
  return outletProposal(s, {
    ...preview,
    pin: (pins.value || undefined) as "last" | "tail" | undefined,
  });
}
get("proposal").onclick = () =>
  downloadJSON(proposed().replay, "reach-proposal.json");
get("apply").onclick = () => {
  const { next } = proposed();
  const fields = Object.fromEntries(
    [...coord, "minCut", "maxCut", "fall", "tolerance"].map((k) => [
      k,
      field(k).valueAsNumber,
    ]),
  );
  sessionStorage.setItem(
    key,
    JSON.stringify({ s: next, fields, selected: picker.custom }),
  );
  s = next;
  if (picker.custom) picker.showAccepted(s);
  pins.value = "";
  draw();
  get("receipt").textContent = "Accepted in this tab.";
};
get("reset").onclick = () => {
  sessionStorage.removeItem(key);
  location.reload();
};
get("export").onclick = () => exportPlacement(s);
get("eighth").onclick = () => {
  picker.reset();
  field("tolerance").value = "0.125";
  draw();
};
get("accepted").onclick = () => {
  picker.reset();
  build(s.pose)
    .point.toArray()
    .forEach((n, i) => (field(coord[i]).value = String(n)));
  draw();
};
for (const id of ["cone", "top", "front"])
  get(id).onclick = () => view.preset(id);
document.querySelectorAll("input").forEach((x) => {
  if (!x.closest("#conePicker") && x.type !== "file")
    x.oninput = () => {
      if (x.id !== "ghost") picker.reset();
      draw();
    };
});
const fileInput = field("proposalFile");
get("loadProposal").onclick = () => fileInput.click();
pins.onchange = () => {
  reader.cancel();
  get("importNote").textContent = "";
};
fileInput.onchange = async () => {
  const file = fileInput.files?.[0];
  fileInput.value = "";
  if (!file) return;
  const notice = get("importNote");
  notice.textContent = "Checking proposal…";
  try {
    const result = await reader.open(s, file);
    if (!result) return;
    const { cmd, next } = result;
    coord.forEach((id, i) => (field(id).value = String(cmd.point[i])));
    for (const id of ["minCut", "maxCut", "tolerance"] as const)
      field(id).value = String(cmd[id]);
    field("fall").value = String(cmd.minimumFall ?? "");
    picker.reset();
    picker.showAccepted(next);
    pins.value = cmd.pin ?? "";
    draw();
    notice.textContent =
      "Preview only · " +
      (cmd.pin ? "requests a pin on the " + partLabel[cmd.pin] : "no new pin") +
      ". Check the allowance and cuts before accepting.";
  } catch (e) {
    notice.textContent = "Proposal skipped · " + (e as Error).message;
  }
};
if (selected) picker.showAccepted(s);
draw();
view.preset("cone");
