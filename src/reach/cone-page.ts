import { twoErrorPanel } from "./two-error-panel";
import type { Errors } from "./two-error";
import { markPanel } from "./two-mark-panel";
import markDemo from "../../examples/two-marks.json";
import twoDemo from "../../examples/two-cuts.json";
import { nearestTwo } from "./two-cuts";
import { fixedBy } from "./model";
import { read as readSession } from "./session";
import { shortfallPanel } from "./shortfall-panel";
import { jobCopy, changedSource } from "./sweep-job";
import { KEY } from "./session";
import { proposalReader } from "./proposal-file";
import { outletProposal, type PlaceOutlet } from "./outlet-proposal";
import { conePicker } from "./cone-picker";
import { exampleDialog } from "./examples";
import { changesPanel } from "./changes-panel";
import { nearestOutlet, axisError } from "./outlet-cone";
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
const job = new URLSearchParams(location.search).get("case") === "job";
const tape = new URLSearchParams(location.search).get("case") === "marks";
const two = tape || new URLSearchParams(location.search).get("case") === "two";
const key =
  "dwv.reach.v1.demo.cone" +
  (job ? ".job" : tape ? ".marks" : two ? ".two" : "");
const sourceKey = key + ".source";
const source = job
  ? (sessionStorage.getItem(sourceKey) ??
    jobCopy(localStorage.getItem(KEY)).source)
  : undefined;
const copyJob = source ? jobCopy(source) : undefined;
if (source) sessionStorage.setItem(sourceKey, source);
function stale() {
  return (
    source !== undefined && changedSource(source, localStorage.getItem(KEY))
  );
}
const start = fresh();
start.pose = { ...start.pose, trap: 0, lead: 1, tail: 2, roll: 0 };
start.locks.pipe = "pin";
let s =
    copyJob?.s ??
    (two
      ? readSession(JSON.stringify(tape ? markDemo.start : twoDemo.start))
      : start),
  selected = false;
const axes = ["ax", "ay", "az"];
let constrained = job || two,
  coupled = two;
let savedErrors: Errors | undefined;
const values: Record<string, number> = {
  minConnector: 1.5,
  maxConnector: 13.5,
  x: 22,
  y: 2,
  z: -4,
  minCut: 2,
  maxCut: 10,
  fall: 0.25,
  tolerance: 0,
  ax: 1,
  ay: 0,
  az: 0,
  degrees: 0,
};
if (two) {
  const cmd = tape ? markDemo.commands[0] : twoDemo.commands[0];
  const [x, y, z] = cmd.point,
    [ax, ay, az] = cmd.axis;
  Object.assign(values, {
    x,
    y,
    z,
    ax,
    ay,
    az,
    minCut: cmd.minCut,
    maxCut: cmd.maxCut,
    maxConnector: cmd.maxConnector,
    degrees: cmd.degrees,
    tolerance: cmd.tolerance,
  });
}
if (copyJob) {
  const [x, y, z, ax, ay, az] = copyJob.values;
  const cut = build(s.pose).tailCut!;
  Object.assign(values, {
    x,
    y,
    z,
    ax,
    ay,
    az,
    minCut: Math.min(0.8125, cut),
    maxCut: Math.min(36.75, cut + 6),
  });
  delete values.fall;
}
try {
  const saved = JSON.parse(sessionStorage.getItem(key) ?? "null");
  if (saved) {
    const copy = restore(s, JSON.stringify(saved.s));
    if (copy.pose.tail !== null) {
      s = copy;
      selected = saved.selected === true;
      coupled = saved.coupled === true;
      savedErrors = saved.errors;
      if (typeof saved.constrained === "boolean")
        constrained = saved.constrained;
      if (Number.isFinite(saved.fields.fall)) values.fall = saved.fields.fall;
      for (const k of Object.keys(values))
        if (Number.isFinite(saved.fields[k])) values[k] = saved.fields[k];
      if (saved.fields.fall === null) delete values.fall;
    }
  }
} catch (e) {
  if (job) throw e;
}
const num = (id: string, text: string) =>
  "<label>" +
  text +
  '<input type="number" step="any" id="' +
  id +
  '" value="' +
  (values[id] ?? "") +
  '" placeholder="Off"></label>';
document.body.className = "volume sweep cone";
document.title = "Reach · Last bend";
get("app").innerHTML =
  `<header><div class="brand">Reach <span>Last bend</span></div><div class="tools"><button id="examplesButton">Examples</button><button id="reset">Reset example</button><a href="./">Return to lab</a></div></header>
<main><section class="stage"><div id="viewport"></div>
<div class="float top"><div><div class="kicker">2 IN · ABS · ${s.pose.angle}° PAIR</div><h1 id="bench">Last bend</h1></div><div class="switch views"><button id="cone">Cone</button><button id="front">Front</button><button id="top">Top</button></div></div>
<div class="float lower"><span id="legend"></span><label><input id="ghost" type="checkbox" checked> Show accepted</label></div>
<div class="metrics">${["Last roll", "Outlet cut", "Miss", "Allowed"].map((t, i) => "<div><small>" + t + '</small><strong id="m' + i + '"></strong></div>').join("")}</div></section>
<aside><div class="block">
<div id="jobNote" hidden><strong>Saved job · separate copy</strong><p id="jobState" role="status"></p><button id="remembered">Use remembered end</button> <a href="?demo=cone&case=job" target="_blank" rel="noopener">Open fresh copy</a></div>
<div class="row"><h2>Reach a point</h2><button id="accepted">Use accepted end</button></div>
<p id="prefix"></p>
<label id="coupleOption"><input type="checkbox" id="coupled"> Adjust connector cut too</label>
<div id="linkLimits" class="coords">${num("minConnector", "Min link (in)")}${num("maxConnector", "Max link (in)")}<small>Both sockets included</small></div>
<div class="coords">${num("x", "X (in)")}${num("y", "Y (in)")}${num("z", "Z (in)")}</div>
<div class="coords">${num("minCut", "Min cut (in)")}${num("maxCut", "Max cut (in)")}${num("fall", "Fall (in/ft)")}</div>
<small>Include ¾″ insertion. Minimum fall applies to the connector and outlet. Clear it to allow any slope.</small>
<div id="aimControls"><label><input type="checkbox" id="constrained"> Match outlet direction</label>
<div id="axisFields"><div class="coords">${num("ax", "Axis X")}${num("ay", "Axis Y")}${num("az", "Axis Z")}</div>
<div class="row">${num("degrees", "Allow angle (°)")}<button id="aimAccepted">Use current axis</button></div>
<small>Outgoing flow direction. Axis is normalized. Enter 0° for an exact match.</small></div>
<small id="noAxis">Direction is free. Only the point is checked.</small></div></div>
<div class="block"><div class="row"><h2 id="endTitle">Closest end</h2><button id="loadProposal">Open proposal</button></div>
<input hidden type="file" id="proposalFile" accept=".json,application/json">
<p id="importNote" role="status"></p>
<div id="oldCuts" hidden></div><div id="direction"></div>
<div class="row">${num("tolerance", "Allow miss (in)")}<button id="eighth">Allow ⅛″</button></div>
<div id="status" role="status"></div><div id="shortfall" hidden></div><details id="twoMarks" hidden></details><div id="conePicker" hidden></div><div id="twoGuard" hidden></div><div id="changeReport"></div>
<div class="actions"><select id="pin" aria-label="Part to pin"></select><button id="apply">Accept end</button></div>
<p id="holds"></p><div class="actions"><button id="proposal">Download proposal</button><button id="export">Export accepted JSON</button></div>
<small>The proposal replays this preview and pin choice from the accepted job. Downloading changes nothing.</small><p id="receipt" role="status"></p>
<small>Accept changes only this tab. The lines show where the tip can land. Check the direction, clearance and code separately.</small>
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
field("constrained").checked = constrained;
field("coupled").checked = coupled;
get("jobNote").hidden = !job;
get("remembered").hidden = !s.outlet;
get("reset").hidden = job;
const read = () => ({
  ...(field("constrained").checked
    ? {
        axis: axes.map((id) => field(id).valueAsNumber),
        degrees: field("degrees").valueAsNumber,
      }
    : {}),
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
const guard = twoErrorPanel(get("twoGuard"), draw, (pose) => {
  picker.showAccepted({ ...s, pose });
  draw();
});
guard.load(savedErrors);
const marks = markPanel(get("twoMarks"), (pose) => {
  picker.showAccepted({ ...s, pose });
  draw();
});
(get("twoMarks") as HTMLDetailsElement).open = tape;
const panel = shortfallPanel(get("shortfall"), draw);
function resetChoice() {
  picker.reset();
  panel.clear();
}
let preview: PlaceOutlet | undefined;
const reader = proposalReader();
function draw() {
  reader.cancel();
  get("axisFields").hidden = !field("constrained").checked;
  get("noAxis").hidden = field("constrained").checked;
  const linkHeld = !!fixedBy(s.locks, "pipe");
  if (linkHeld) field("coupled").checked = false;
  const pair = field("coupled").checked;
  get("coupleOption").hidden = linkHeld;
  const guarded = field("guard").checked;
  get("linkLimits").hidden = !pair && !(linkHeld && guarded);
  guard.clear(pair || (linkHeld && !fixedBy(s.locks, "last")));
  get("oldCuts").hidden = true;
  get("twoMarks").hidden = true;
  get("bench").textContent = pair ? "Two cuts" : "Last bend";
  get("prefix").textContent = pair
    ? "The first bend stays put. Choose a turn, then a connector and an outlet cut."
    : "The connector stays put. Only the last bend and outlet cut can change.";
  const outdated = stale();
  get("jobState").textContent = outdated
    ? "Lab save changed. Open a fresh copy to continue."
    : "Export your accepted job and open it in the lab to keep it. The original stays unchanged.";
  field("loadProposal").disabled = outdated;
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
    if (part === "last" || part === "tail" || (pair && part === "pipe"))
      pins.add(new Option("Pin " + partLabel[part], part));
  pins.value = current;
  if (!pins.value) pins.selectedIndex = 0;
  try {
    const r = read(),
      p = point(),
      t = tol();
    const bounds = {
      ...r,
      tolerance: t,
      minConnector: field("minConnector").valueAsNumber,
      maxConnector: field("maxConnector").valueAsNumber,
    };
    const joint = pair ? bounds : undefined;
    if (joint) marks(s, p, joint);
    const errors = outdated ? undefined : guard.search(s, p, bounds, pair);
    const trial = joint ? nearestTwo(s, p, joint) : undefined;
    const single = trial ? undefined : nearestOutlet(s, p, r);
    const nearest = trial
      ? trial.fit
        ? { ...trial.fit, cut: trial.fit.outlet, tied: "unique" }
        : null
      : single!.fit;
    if (trial?.fit) {
      get("oldCuts").hidden = false;
      const miss = (x: typeof trial.keepConnector) =>
        x ? fmt(x.miss) + "″" : "outside stock";
      get("oldCuts").textContent =
        "Smallest miss · both cuts " +
        fmt(trial.fit.miss) +
        "″\nKeep connector " +
        miss(trial.keepConnector) +
        " · keep outlet " +
        miss(trial.keepOutlet);
    }
    const comparison =
      !pair &&
      r.axis &&
      Number.isFinite(t) &&
      t >= 0 &&
      (!nearest || !within(nearest.miss, t))
        ? panel.compare(s, p, { ...r, tolerance: t })
        : panel.clear();
    if (comparison) {
      get("endTitle").textContent = "Comparison only";
      get("conePicker").hidden = true;
    }
    if (!nearest && !comparison)
      throw Error(
        "No allowed end · " + (trial?.failure ?? single?.domain.failure),
      );
    const choice =
      !comparison && nearest && Number.isFinite(t) && t >= 0
        ? picker.options(
            s,
            p,
            joint ?? { ...r, tolerance: t },
            nearest.pose.turn,
          )
        : undefined;
    const fit = comparison?.fit ?? choice ?? nearest!;
    const guide = coneGuide(
      pair ? { ...s, pose: fit.pose } : s,
      comparison?.keepPoint ? { ...r, axis: undefined, degrees: undefined } : r,
    );
    view.showOutlet(
      { ...s, pose: fit.pose },
      field("ghost").checked ? s.pose : undefined,
      guide,
      fit.miss > 1e-9 ? p : undefined,
    );
    get("legend").textContent = pair
      ? "Connector " + fmt(build(fit.pose).cut) + "″ · section"
      : comparison
        ? comparison.keepPoint
          ? "Direction exceeds limit"
          : "Miss exceeds limit"
        : guide.caption;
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
      ...(!comparison && !choice && nearest && nearest.tied !== "unique"
        ? ["Tied rolls · " + nearest.tied]
        : []),
    ].join("\n");
    const deviation = axisError(fit.axis, r);
    if (deviation !== null)
      get("direction").textContent +=
        "\nAxis error   " + fmt(deviation) + "° of " + fmt(r.degrees!) + "°";
    const ok = !comparison && within(fit.miss, t) && !outdated;
    field("apply").disabled = !ok;
    get("status").textContent = comparison
      ? "Comparison only · outside requested limits"
      : outdated
        ? "Lab save changed · preview only"
        : !valid
          ? "Enter a nonnegative position allowance."
          : !ok
            ? "Outside allowance · preview only"
            : fit.miss <= 1e-9
              ? r.axis
                ? "Point reached · direction within limit"
                : "Point reached · check direction"
              : r.axis
                ? "Position and direction within limits"
                : "Within allowance · check direction";
    if (ok) {
      const tested = guard.check(s, p, bounds, fit.pose, errors);
      if (tested && !tested.covered) {
        field("apply").disabled = true;
        get("status").textContent = "Nominal fit only · check error range";
        return;
      }
      preview = {
        ...(joint
          ? {
              type: "placeTwo" as const,
              ...joint,
              errors: tested?.errors,
              connector: build(fit.pose).cut,
            }
          : {
              type: "placeOutlet" as const,
              ...(errors
                ? {
                    held: {
                      connector: build(s.pose).cut,
                      minConnector: bounds.minConnector,
                      maxConnector: bounds.maxConnector,
                      errors,
                    },
                  }
                : {}),
            }),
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
    pin: pins.value || undefined,
  } as PlaceOutlet);
}
get("proposal").onclick = () =>
  stale() ? draw() : downloadJSON(proposed().replay, "reach-proposal.json");
get("apply").onclick = () => {
  if (stale()) return draw();
  const { next } = proposed();
  const fields = Object.fromEntries(
    [
      ...coord,
      ...axes,
      "minConnector",
      "maxConnector",
      "degrees",
      "minCut",
      "maxCut",
      "fall",
      "tolerance",
    ].map((k) => [k, field(k).valueAsNumber]),
  );
  sessionStorage.setItem(
    key,
    JSON.stringify({
      s: next,
      fields,
      constrained: field("constrained").checked,
      coupled: field("coupled").checked,
      selected: picker.custom,
      errors:
        preview?.type === "placeTwo" ? preview.errors : preview?.held?.errors,
    }),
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
  resetChoice();
  field("tolerance").value = "0.125";
  draw();
};
function fillAxis(v: number[]) {
  axes.forEach((id, i) => (field(id).value = String(v[i])));
}
function fillEnd(v: number[]) {
  resetChoice();
  coord.forEach((id, i) => (field(id).value = String(v[i])));
  fillAxis(v.slice(3));
  draw();
}
get("accepted").onclick = () => {
  const m = build(s.pose);
  fillEnd([...m.point, ...m.axis]);
};
get("aimAccepted").onclick = () => {
  resetChoice();
  fillAxis(build(s.pose).axis.toArray());
  draw();
};
get("remembered").onclick = () => {
  if (s.outlet) {
    field("constrained").checked = true;
    fillEnd(s.outlet);
  }
};
if (job)
  window.addEventListener("storage", (e) => {
    if (e.key === KEY || e.key === null) draw();
  });
for (const id of ["cone", "top", "front"])
  get(id).onclick = () => view.preset(id);
document.querySelectorAll("input").forEach((x) => {
  if (!x.closest("#conePicker, #twoGuard") && x.type !== "file")
    x.oninput = () => {
      if (x.id !== "ghost") resetChoice();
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
    if (stale()) return draw();
    const { cmd, next } = result;
    field("coupled").checked = cmd.type === "placeTwo";
    const limits = cmd.type === "placeTwo" ? cmd : cmd.held;
    guard.load(limits?.errors);
    if (limits) {
      field("minConnector").value = String(limits.minConnector);
      field("maxConnector").value = String(limits.maxConnector);
    }
    field("constrained").checked = !!cmd.axis;
    if (cmd.axis) {
      fillAxis(cmd.axis);
      field("degrees").value = String(cmd.degrees);
    }
    coord.forEach((id, i) => (field(id).value = String(cmd.point[i])));
    for (const id of ["minCut", "maxCut", "tolerance"] as const)
      field(id).value = String(cmd[id]);
    field("fall").value = String(cmd.minimumFall ?? "");
    resetChoice();
    picker.showAccepted(next);
    draw();
    pins.value = cmd.pin ?? "";
    notice.textContent =
      "Preview only · " +
      (cmd.axis
        ? "axis limit " + fmt(cmd.degrees!) + "° · "
        : "free direction · ") +
      (cmd.pin ? "requests a pin on the " + partLabel[cmd.pin] : "no new pin") +
      ". Check the allowance and cuts before accepting.";
  } catch (e) {
    notice.textContent = "Proposal skipped · " + (e as Error).message;
  }
};
if (selected) picker.showAccepted(s);
draw();
view.preset("cone");
