import { changesPanel } from "./changes-panel";
import { exampleDialog } from "./examples";
import { KEY } from "./session";
import { jobCopy, readJobCopy, changedSource } from "./sweep-job";
import gradeCase from "../../examples/three-grade.json";
import { fallThreshold, gradeOf } from "./three-grade";
import pairCase from "../../examples/three-families.json";
import { familyPanel } from "./family-panel";
import { bendTrial, useThreeFamily } from "./three-families";
import stockCase from "../../examples/three-stock.json";
import { stockPanel } from "./stock-panel";
import { checkLimits, type CutLimits } from "./cut-limits";
import narrow from "../../examples/three-ranges.json";
import { headingSelector } from "./heading-selector";
import regular from "../../examples/three-cuts.json";
import parallel from "../../examples/three-parallel.json";
import tangent from "../../examples/three-tangent.json";
import { threeCuts, threeCutsAt, type Placement } from "./three-cuts";
import { fresh, read, availablePins } from "./session";
import { build, inletCut, type Part } from "./model";
import { partLabel, fixedSummary, exportPlacement } from "./outlet-handoff";
import { targetFrom } from "./solve";
import { View } from "./view";
import "./reach.css";
import "./volume.css";
import "./sweep.css";

const get = (id: string) => document.getElementById(id)!;
const input = (id: string) => get(id) as HTMLInputElement;
const fmt = (x: number) => String(+x.toFixed(4));
const name = new URLSearchParams(location.search).get("case");
const job = name === "job";
let source: string | undefined;
const example =
  name === "grade"
    ? gradeCase
    : name === "pairs"
      ? pairCase
      : name === "stock"
        ? stockCase
        : name === "narrow"
          ? narrow
          : name === "parallel"
            ? parallel
            : name === "tangent"
              ? tangent
              : regular;
const key =
  "dwv.reach.v1.demo.sweep." +
  (job ? "job" : example === regular ? "regular" : name);
let savedMinimum =
  example === gradeCase ? gradeCase.commands[1].minimum : undefined;
let caps: CutLimits =
  example === stockCase ? stockCase.commands[1].limits! : {};
let s = fresh(),
  values = example.commands[1].target!.slice(),
  heading = example === pairCase || example === gradeCase ? 30 : 23.456,
  station: number | undefined;
s.pose = { ...s.pose, trap: 0, lead: 1, tail: 2 };
if (job) {
  const previous = sessionStorage.getItem(key);
  const data =
    previous === null
      ? jobCopy(localStorage.getItem(KEY))
      : readJobCopy(previous);
  if (previous === null) sessionStorage.setItem(key, JSON.stringify(data));
  s = data.s;
  source = data.source;
  values = data.values;
  caps = data.caps ?? {};
  savedMinimum = data.minimum;
  heading = s.pose.trap!;
  const actual = build(s.pose);
  if (
    actual.point.distanceTo(targetFrom(values).point) < 1e-7 &&
    actual.axis.distanceTo(targetFrom(values).axis) < 2e-8
  )
    station = inletCut(s.pose);
} else
  try {
    const data = JSON.parse(sessionStorage.getItem(key) ?? "null");
    if (
      data?.s?.pose?.trap != null &&
      data.s.pose.tail != null &&
      Array.isArray(data.values) &&
      data.values.length === 6 &&
      data.values.every(Number.isFinite)
    ) {
      if (data.minimum !== undefined) fallThreshold(data.minimum);
      savedMinimum = data.minimum;
      caps = checkLimits(data.caps ?? {});
      s = read(JSON.stringify(data.s));
      values = data.values;
      heading = s.pose.trap!;
      station = inletCut(s.pose);
    }
  } catch {}
document.body.className = "volume sweep";
document.title = "Reach · Three cuts";
get("app").innerHTML =
  `<header><div class="brand">Reach <span>Three cuts</span></div><div class="tools"><button id="examplesButton">Examples</button><button id="reset">Reset example</button><a href="./">Return to lab</a></div></header>
<main><section class="stage"><div id="viewport"></div>
<div class="float top"><div><div class="kicker" id="bendTitle">2 IN · ABS</div><h1>One fixed outlet</h1></div><div class="switch views"><button id="iso">Iso</button><button id="front">Front</button><button id="top">Top</button></div></div>
<div class="float lower"><span id="legend"></span><label><input id="ghost" type="checkbox"> Show accepted</label></div>
<div class="metrics">${["Heading", "Inlet cut", "Connector", "Outlet cut"].map((t, i) => "<div><small>" + t + '</small><strong id="m' + i + '"></strong></div>').join("")}</div></section>
<aside><div class="block"><div class="row"><h2>Explore cuts</h2><select id="cases" aria-label="Example"><option value="regular">Free heading</option><option value="grade">Check fall</option><option value="pairs">Compare bends</option><option value="stock">Pieces on hand</option><option value="narrow">Between samples</option><option value="parallel">Parallel pipes</option><option value="tangent">Full bend</option></select></div>
<div id="jobNote" hidden><strong>Saved job · tab copy</strong>
 <p>Export the accepted JSON and open it in the lab to take a fit back. Only Save in the lab updates the original.</p>
 <button id="remembered">Use remembered outlet</button><p id="jobState" role="status"></p></div>
 <div id="families"></div><div id="fallPanel"><label>Minimum fall (in/ft) <input id="sweepFall" type="number" min="0" step="any" placeholder="Off"></label>
 <small>Connector and outlet only. Trap link stays level.</small><div id="gradeIssue" role="status"></div></div>
 <div id="stockPanel"></div><p id="coverage"></p><div id="chart"></div><div id="arcPanel" hidden></div>
<div class="row"><label>Trap heading (°) <input type="number" step="any" id="heading"></label><button id="special">Use slide</button></div>
<label class="bearing" id="gridBar">Nearest sample<input id="grid" type="range" min="0" step="1"><output id="sample"></output></label>
<div id="slide"><div class="row"><label>Inlet cut (in) <input id="station" type="number" step="any"></label><button id="midpoint">Midpoint</button></div>
<input type="range" id="length" aria-label="Slide inlet cut" step="any"><div id="interval"></div><small id="rate"></small></div>
<div id="status" role="status"></div>
<div id="changeReport"></div><div class="actions"><select id="pin" aria-label="Part to pin"></select><button id="resolve">Accept fit</button></div><p id="holds"></p>
</div>
<div class="block"><div class="row"><h2>Outlet target</h2><button id="accepted">Use accepted end</button></div>
<div class="coords">${["X", "Y", "Z", "Axis X", "Axis Y", "Axis Z"].map((t, i) => "<label>" + t + '<input type="number" id="x' + i + '" step="any"></label>').join("")}</div>
<small>XYZ in inches. The direction is normalized. Previewing leaves the accepted placement unchanged.</small></div>
<div class="block"><button id="export">Export accepted JSON</button><p id="receipt"></p><small>Saved in this tab only. Nominal geometry. Check clearance, fall and code separately.</small></div></aside></main>`;
exampleDialog(get("examplesButton"));
const changes = changesPanel(get("changeReport"));
const minimumField = input("sweepFall");
minimumField.value = savedMinimum === undefined ? "" : String(savedMinimum);
minimumField.oninput = () => {
  station = undefined;
  draw(true);
};
function readMinimum() {
  if (minimumField.validity.badInput)
    throw Error("Enter a nonnegative minimum.");
  if (minimumField.value === "") return undefined;
  const n = minimumField.valueAsNumber;
  fallThreshold(n);
  return n;
}
function describeGrade(n: ReturnType<typeof gradeOf>) {
  return typeof n === "string" ? n : fmt(n) + " in/ft";
}
const view = new View(
  get("viewport"),
  () => {},
  () => {},
);
const fields = values.map((_, i) => input("x" + i));
const cases = get("cases") as HTMLSelectElement;
cases.add(new Option("Saved job", "job"));
cases.value = job ? "job" : example === regular ? "regular" : name!;
function isStale() {
  if (!source) return false;
  try {
    return changedSource(source, localStorage.getItem(KEY));
  } catch {
    return true;
  }
}
if (job) {
  document.title = "Reach · Saved job copy";
  get("jobNote").hidden = false;
  get("reset").textContent = "Refresh copy";
  get("remembered").hidden = !s.outlet;
  get("remembered").onclick = () => {
    if (!s.outlet) return;
    values = [...s.outlet];
    heading = s.pose.trap!;
    station = undefined;
    angle = s.pose.angle;
    fill();
    draw(true);
  };
  window.addEventListener("storage", (event) => {
    if (event.key === KEY || event.key === null) draw();
  });
}
cases.onchange = () => {
  location.search = "?demo=sweep&case=" + cases.value;
};
get("reset").onclick = () => {
  if (job) {
    try {
      const copy = jobCopy(localStorage.getItem(KEY), s);
      if (
        !confirm(
          "Replace this tab copy and its limits with the saved lab job? Existing holds must still match.",
        )
      )
        return;
      sessionStorage.setItem(key, JSON.stringify(copy));
    } catch (e) {
      get("jobState").textContent = (e as Error).message;
      return;
    }
  } else sessionStorage.removeItem(key);
  location.reload();
};
for (const id of ["iso", "front", "top"])
  get(id).onclick = () => view.preset(id);
const pin = get("pin") as HTMLSelectElement;
const target = () => targetFrom(fields.map((x) => x.valueAsNumber));
function fill() {
  fields.forEach((f, i) => (f.value = String(values[i])));
  input("heading").value = String(heading);
  get("resolve").textContent = "Accept fit";
  pin.replaceChildren(
    new Option("No new pin", ""),
    ...availablePins(s, s.pose).map(
      (k) => new Option("Pin " + partLabel[k], k),
    ),
  );
  get("holds").textContent = fixedSummary(s) || "All parts adjustable";
}
let angle = s.pose.angle;
const family = familyPanel(
  get("families"),
  (next, a) => {
    angle = next;
    station = undefined;
    if (a !== undefined) input("heading").value = String(a);
    draw(true);
  },
  () => {
    input("ghost").checked = false;
    draw();
  },
  example === pairCase,
);
const stock = stockPanel(get("stockPanel"), caps, () => {
  station = undefined;
  draw(true);
});
const arcs = headingSelector(get("arcPanel"), choose);
let scan: ReturnType<typeof threeCuts> | undefined;
function plot(choices: Placement[], angle: number) {
  const chart = get("chart");
  if (!choices.length) {
    chart.replaceChildren();
    return;
  }
  const left = choices[0].pose.trap!,
    right = choices.at(-1)!.pose.trap!;
  const x = (a: number) =>
    left === right ? 162 : 12 + (300 * (a - left)) / (right - left);
  const max = Math.max(
    ...choices.flatMap((r) => [r.leadCut, r.connectorCut, r.tailCut]),
  );
  chart.innerHTML = `<svg viewBox="-26 0 350 114" role="img" aria-label="Cut lengths at verified samples, by heading"><text x="5" y="14" text-anchor="end">${max.toFixed(1)}″</text><text x="5" y="51" text-anchor="end">${(max / 2).toFixed(1)}″</text><text x="5" y="88" text-anchor="end">0″</text><path d="M12 10H312M12 47H312M12 84H312" stroke="#dae4e8"/>${angle >= left && angle <= right ? '<path d="M' + x(angle) + ' 5v83" stroke="#556775" stroke-dasharray="3 2"/>' : ""}${choices.map((r) => [r.leadCut, r.connectorCut, r.tailCut].map((y, i) => '<circle cx="' + x(r.pose.trap!) + '" cy="' + (84 - (74 * y) / max) + '" r="2.15" fill="' + ["#6350ac", "#007572", "#b95711"][i] + '"/>').join("")).join("")}<text x="12" y="103">${fmt(left)}°</text><text x="312" y="103" text-anchor="end">${fmt(right)}°</text></svg><div class="key"><span>● Inlet</span><span>● Connector</span><span>● Outlet</span></div>`;
}
function draw(rescan = false) {
  input("resolve").disabled = true;
  let alternative: typeof s.pose | undefined;
  let result: Placement | undefined,
    message = "";
  const a = input("heading").valueAsNumber;
  stock.report();
  get("gradeIssue").textContent = "";
  get("slide").hidden = true;
  try {
    if (rescan) {
      scan = undefined;
      family.hide();
      get("arcPanel").hidden = true;
    }
    if (!fields.every((f) => Number.isFinite(f.valueAsNumber)))
      throw Error("Enter all six target values.");
    const t = target(),
      limits = stock.read(),
      minimum = readMinimum();
    const trial = bendTrial(s, angle);
    if (!scan) {
      scan = threeCuts(trial, t, 1, [], limits, minimum);
      family.refresh(s, t, limits, minimum);
      arcs.refresh(trial, t, limits, minimum);
    }
    const r =
      Number.isFinite(a) && Math.abs(a) <= 180
        ? threeCutsAt(trial, t, a, undefined, limits, minimum)
        : { status: "enter −180° to 180°" as const };
    if ("span" in r) {
      const {
        min,
        max,
        minOpen,
        maxOpen,
        midpoint,
        connectorPerInlet,
        tailPerInlet,
      } = r.span;
      get("slide").hidden = false;
      const length = input("length");
      length.min = String(
        minOpen ? min + Math.min(0.0001, (max - min) / 4) : min,
      );
      length.max = String(
        maxOpen ? max - Math.min(0.0001, (max - min) / 4) : max,
      );
      station ??= midpoint.leadCut;
      if (document.activeElement !== input("station"))
        input("station").value = Number.isFinite(station)
          ? String(station)
          : "";
      length.value = String(station);
      length.disabled = input("station").disabled = min === max;
      get("interval").textContent =
        min === max
          ? "Held at " + fmt(min) + "″"
          : (minOpen ? "(" : "[") +
            fmt(min) +
            ", " +
            fmt(max) +
            (maxOpen ? ")" : "]") +
            (minOpen || maxOpen
              ? " in · ( ) excludes the limit"
              : " in · both limits included");
      get("rate").textContent =
        "Per +1″ inlet · connector " +
        fmt(connectorPerInlet) +
        "″ · outlet " +
        (tailPerInlet > 0 ? "+" : "") +
        tailPerInlet +
        "″";
      const fit = threeCutsAt(trial, t, a, station, limits, minimum);
      if (fit.status === "found") result = fit.choice;
      else message = "Enter an inlet cut inside the interval.";
    } else if (r.status === "found") result = r.choice;
    else if (r.status === "stock") {
      stock.report(undefined, r.failed);
      const issue = r.failed[0];
      message = issue
        ? "Outside " +
          issue.piece +
          " limit by " +
          Number(Math.abs(issue.spare).toFixed(5)) +
          "″"
        : "No verified fit within these limits.";
    } else message = "No verified fit at this heading · " + r.status;
    if (scan.fall.blocked) {
      message = "The fixed outlet misses the required fall.";
      get("gradeIssue").textContent =
        "Outlet " +
        describeGrade(scan.fall.outlet) +
        " · change the outlet direction to meet this minimum.";
    } else if (r.status === "connector fall") {
      const plain = threeCutsAt(trial, t, a);
      const fit =
        plain.status === "found"
          ? plain.choice
          : "span" in plain
            ? plain.span.midpoint
            : undefined;
      if (fit)
        get("gradeIssue").textContent =
          "Connector " +
          describeGrade(gradeOf(build(fit.pose).v)) +
          " · below " +
          minimum +
          " in/ft at this heading.";
      message = "The connector misses the required fall.";
    }
    if (result) stock.report(result);
    alternative = family.draw(s, t, limits, angle, a, result, minimum);
  } catch (e) {
    message = (e as Error).message;
  }
  const choices = scan?.choices ?? [],
    trades = scan?.trades ?? [];
  get("coverage").textContent = scan
    ? (scan.step === null
        ? "Held heading"
        : choices.length + " fits on the 1° grid") +
      (trades.length ? " · slide available" : "")
    : "Check the outlet target.";
  get("special").hidden = !trades.length;
  get("gridBar").hidden = !choices.length || scan?.step === null;
  const grid = input("grid");
  grid.max = String(Math.max(0, choices.length - 1));
  if (choices.length) {
    const near = choices.reduce(
      (p, r, i) =>
        Math.abs(r.pose.trap! - a) < Math.abs(choices[p].pose.trap! - a)
          ? i
          : p,
      0,
    );
    grid.value = String(near);
    get("sample").textContent = fmt(choices[near].pose.trap!) + "°";
  }
  plot(choices, a);
  arcs.sync(a);
  const p = result?.pose ?? s.pose;
  get("bendTitle").textContent = "2 IN · ABS · TWO " + p.angle + "° BENDS";
  get("status").textContent = result
    ? "Verified · rolls " +
      fmt(p.roll) +
      "° / " +
      fmt(p.turn) +
      "° · miss < 0.000001″"
    : message;
  changes(s, result?.pose);
  const stale = isStale();
  if (job)
    get("jobState").textContent = stale
      ? "The lab save changed. Refresh this copy or open a new tab before accepting another fit."
      : s.outlet
        ? "Remembered outlet available."
        : "Target starts at the saved end.";
  input("resolve").disabled = !result || stale;
  get("legend").textContent = result
    ? "Preview · fixed XYZ and axis"
    : "Showing accepted";
  const m = build(p);
  [p.trap!, inletCut(p)!, m.cut, m.tailCut!].forEach(
    (v, i) => (get("m" + i).textContent = fmt(v) + (i ? "″" : "°")),
  );
  view.showOutlet(
    { ...s, pose: p },
    result && input("ghost").checked ? s.pose : undefined,
    undefined,
    undefined,
    alternative,
  );
}
function choose(a: number) {
  input("heading").value = String(a);
  station = undefined;
  draw();
}
input("grid").oninput = () =>
  choose(scan!.choices[input("grid").valueAsNumber].pose.trap!);
input("heading").oninput = () => {
  station = undefined;
  draw();
};
get("special").onclick = () => choose(scan!.trades[0].heading);
get("midpoint").onclick = () => {
  station = undefined;
  draw();
};
for (const id of ["station", "length"])
  input(id).oninput = () => {
    station = input(id).valueAsNumber;
    draw();
  };
input("ghost").onchange = () => {
  family.clear();
  draw();
};
for (const f of fields)
  f.oninput = () => {
    station = undefined;
    draw(true);
  };
get("accepted").onclick = () => {
  const m = build(s.pose);
  values = [...m.point, ...m.axis];
  heading = s.pose.trap!;
  angle = s.pose.angle;
  station = inletCut(s.pose);
  fill();
  draw(true);
};
get("export").onclick = () => exportPlacement(s);
pin.onchange = () =>
  (get("resolve").textContent = pin.value ? "Accept & pin" : "Accept fit");
get("resolve").onclick = () => {
  if (isStale()) {
    draw();
    return;
  }
  try {
    const t = target(),
      a = input("heading").valueAsNumber;
    const limits = stock.read(),
      minimum = readMinimum();
    const next = useThreeFamily(
      s,
      t,
      angle,
      a,
      (pin.value || undefined) as Part | undefined,
      "span" in
        threeCutsAt(bendTrial(s, angle), t, a, undefined, limits, minimum)
        ? station
        : undefined,
      limits,
      minimum,
    );
    values = fields.map((f) => f.valueAsNumber);
    sessionStorage.setItem(
      key,
      JSON.stringify({ s: next, values, caps: limits, minimum, source }),
    );
    s = next;
    heading = a;
    fill();
    get("resolve").textContent = "Accept fit";
    get("receipt").textContent = "Accepted at " + fmt(a) + "° in this tab.";
    draw(true);
  } catch (e) {
    get("status").textContent = (e as Error).message;
  }
};
fill();
draw(true);
view.preset();
