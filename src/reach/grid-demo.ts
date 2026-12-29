import { cutWindow } from "./cut-window";
import { recutOptions, recutAt, type Recuts } from "./recut";
import { build } from "./model";
import {
  gridExample,
  exampleLimits,
  gridMiss,
  measuredFirst,
  remainingTurns,
  gridStudy,
  gridTrial,
  keepGrid,
  type Study,
} from "./grid-example";
import { fixedTurn, tryFixedTurn } from "./fixed-turn";
import { KEY, adopt, read, recall, apply } from "./session";
import { View } from "./view";
import { fraction } from "./wrap-panel";
import "./grid-demo.css";

const el = (id: string) => document.getElementById(id)!;
const btn = (id: string) => el(id) as HTMLButtonElement;
const key = KEY + ".demo.grid";
document.title = "Reach · Tape grid";
el("app").innerHTML = `
<header><div class="brand"><svg viewBox="0 0 32 32" width="30" height="30"><rect width="32" height="32" rx="9" fill="#00756f"/><path d="M9 5v7l14 8v7M5 9h8m6 14h8" stroke="white" stroke-width="3" fill="none"/></svg>Reach <span>Tape grid</span></div><a href="./" id="returnLab">Return to lab ↗</a></header>
<main><section id="model">
 <div id="stage"></div>
 <div class="top"><div><b id="kind">PREVIEW</b><h1>Trap + 45° pair</h1></div>
 <div class="group"><button id="iso">Iso</button><button id="front">Front</button><button id="top">Top</button></div></div>
 <div class="bottom"><button id="swap">Show accepted</button><span>Drag to orbit</span></div>
 <div class="metrics"><div>First roll<strong id="roll"></strong></div><div>Second roll<strong id="turn"></strong></div><div>Outlet miss<strong id="miss"></strong></div><div>Axis error<strong id="tilt"></strong></div></div>
</section>
<aside>
 <div class="line"><h2 id="count"></h2><span id="lock"></span></div>
 <p id="hint"></p>
 <p id="turnRange" hidden></p>
 <section id="between" hidden>
 <b>Between marks · ±0.5° allowed</b>
 <p id="usable"></p>
 <button id="midpoint">Preview midpoint</button>
 <button id="applyTurn" hidden>Apply second roll</button>
 </section>
 <section id="recuts" hidden>
 <button id="shorter"></button>
 <div id="stockTrial" hidden>
  <div class="line"><b id="stockCount"></b><div class="group"><button aria-label="Previous cut" id="prevCut">←</button><button aria-label="Next cut" id="nextCut">→</button></div></div>
  <strong id="cutLabel"></strong>
  <p id="cutInfo" role="status"></p>
  <p id="cutSpan"></p><p id="testedCuts"></p>
  <div class="actions"><button id="cancelCut">Cancel</button><button id="applyCut">Apply cut &amp; roll</button></div>
 </div>
 </section>
 <div class="group filters" id="filters"><button id="near">Closest end</button><button id="wide">Widest allowance</button></div>
 <div id="diagram" role="group" aria-label="Verified pairs by signed lead and connector tape ticks"></div>
 <div class="line legend" id="legend"><span>Less tolerance</span><i></i><span>More tolerance</span></div>
 <div id="pick">
  <div class="line"><b id="selection"></b><div class="group"><button aria-label="Previous pair" id="prev">←</button><button aria-label="Next pair" id="next">→</button></div></div>
  <div class="marks"><div>Lead<strong id="lead"></strong></div><div>Connector<strong id="connector"></strong></div></div>
  <div id="room" role="status"></div>
  <div class="line"><span id="boundary"></span><button id="inspectMiss">See miss</button></div>
  <div id="explain" role="status" hidden></div>
 </div>
 <div class="actions"><button id="acceptGrid">Apply</button><button id="pinGrid">Apply &amp; pin first</button><button hidden id="releaseGrid">Release first pin</button></div>
 <small id="note" role="status"></small>
 <details id="record"><summary id="recordTitle">Record a glued first elbow</summary>
 <div id="freeRecord">
 <p>Look downstream on the lead. Start at straight down, positive clockwise. Enter the actual roll. This keeps the accepted second roll, even if it misses.</p>
 <div class="line"><label>First roll (°) <input id="actual" type="number" min="-180" max="180" step="any" required></label>
 <button id="tryActual">Preview</button></div>
 <div id="confirmRow" hidden><button id="install">Record as installed</button> <button id="cancelActual">Cancel</button></div>
 </div>
 <div id="fixedRecord" hidden><p id="gluedInfo"></p><button id="correctGrid">Correct installed record</button></div>
 <small id="recordNote" role="status"></small></details>
 <details><summary>Geometry and measuring references</summary>
 <p>Illustrative 2″ ABS assembly with a rigid 706 X trap, two 321 elbows, 1″ exposed lead and <span id="exposure"></span> exposed connector. The remembered end comes from 0° / −15°.</p>
 <p>Each step is 1/16″ on a 7½″ circumference. Look downstream along each straight pipe. Lead zero is straight down. Connector zero follows the first inlet projected onto its cross-section. Positive marks run clockwise.</p>
 <p>Each offered setting meets a ¼ in/ft minimum on the connector and exit with ±0.5° on each dry joint. The wide 1.2″ and 20° outlet limits help show alternatives. A pinned joint stays fixed. The allowance compares separate errors up to ±10° at each free joint.</p>
 <p>Nominal geometry only. Excludes fitting curves, trap link pitch, field fit and code approval. Changes stay in this tab.</p></details>
</aside></main>`;
type Row = Study["rows"][number];
const view = new View(
  el("stage"),
  () => {},
  () => {},
);
const signed = (v: number) =>
  v === 0
    ? "Zero"
    : fraction(Math.abs(v) / 16, 16) + "″ " + (v > 0 ? "CW" : "CCW");
const fmt = (v: number) => Number(v.toFixed(4));
let accepted = gridExample();
let damaged = false;
try {
  const raw = sessionStorage.getItem(key);
  if (raw) accepted = read(raw);
} catch {
  damaged = true;
}
const actualInput = el("actual") as HTMLInputElement;
let measured: typeof accepted | undefined;
const { minimum, limits, second } = exampleLimits;
let cuts: Recuts | undefined;
let cutIndex = 0;
const lengthIn = (n: number) =>
  (Number.isInteger(n * 16) ? fraction(n, 16) : "≈" + n.toFixed(7)) + "″";
let custom: number | undefined;
let midpoint: number | undefined;
let study = gridStudy(accepted),
  selected = study.initial,
  original = false,
  inspecting = false;
function drawGrid() {
  const { rows } = study;
  const xs = rows.map((r) => r.x),
    ys = rows.map((r) => r.y);
  const x0 = Math.min(...xs),
    x1 = Math.max(...xs),
    y0 = Math.min(...ys),
    y1 = Math.max(...ys);
  const n = Math.max(1, x1 - x0),
    m = Math.max(1, y1 - y0);
  const h = y1 === y0 ? 110 : 255;
  const x = (v: number) => (x1 === x0 ? 210 : 46 + (332 * (v - x0)) / n);
  const y = (v: number) => (y0 === y1 ? 32 : 18 + ((h - 82) * (y1 - v)) / m);
  let content = "";
  for (let v = x0; v <= x1; v++) {
    const show = (v - x0) % 3 === 0 || v === x1;
    content +=
      '<path d="M' +
      x(v) +
      " 10V" +
      (h - 53) +
      '"/>' +
      (show
        ? '<text x="' + x(v) + '" y="' + (h - 33) + '">' + v + "</text>"
        : "");
  }
  for (let v = y0; v <= y1; v++) {
    content +=
      '<path d="M34 ' +
      y(v) +
      'H390"/>' +
      (study.held
        ? ""
        : (v - y0) % 2 === 0 || v === y1
          ? '<text x="18" y="' + (y(v) + 4) + '">' + v + "</text>"
          : "");
  }
  const max = Math.max(0.01, ...rows.map((r) => r.lower?.width ?? 0));
  el("diagram").innerHTML =
    '<svg viewBox="0 0 400 ' +
    h +
    '">' +
    content +
    '<text x="207" y="' +
    (h - 8) +
    '">Connector ticks →</text>' +
    rows
      .map((row) => {
        const k = (row.lower?.width ?? 0) / max;
        return (
          '<circle data-pair="' +
          row.rank +
          '" cx="' +
          x(row.x) +
          '" cy="' +
          y(row.y) +
          '" r="7" fill="hsl(177, 63%, ' +
          (83 - 58 * k) +
          '%)"><title>Lead ' +
          signed(row.y) +
          " · connector " +
          signed(row.x) +
          "</title></circle>"
        );
      })
      .join("") +
    "</svg>";
  el("diagram")
    .querySelectorAll("circle")
    .forEach((c) => {
      c.addEventListener("click", () =>
        pick(rows[Number(c.getAttribute("data-pair")) - 1]),
      );
    });
}
function paint() {
  const trial = selected && gridTrial(accepted, study, selected);
  const failure = inspecting ? gridMiss(accepted, study, selected) : undefined;
  const choice = cuts?.choices[cutIndex];
  const fine = cuts?.fine;
  const cutPose =
    cuts && (choice || fine)
      ? recutAt(accepted, cuts, cutIndex).pose
      : undefined;
  const p = cuts
    ? original || !cutPose
      ? accepted.pose
      : cutPose
    : custom !== undefined
      ? tryFixedTurn(accepted, minimum, limits, second, custom).pose
      : (measured?.pose ??
        failure?.pose ??
        (original || !trial ? accepted.pose : trial.pose));
  const info = el("explain");
  info.hidden = !failure;
  if (failure) {
    const { reason, value, limit, grade, first, second } = failure;
    const sign = (n: number) => (n > 0 ? "+" : "") + Number(n.toFixed(6)) + "°";
    const unit = grade ? " in/ft" : reason === "position" ? "″" : "°";
    const title = grade
      ? (reason === "connector" ? "Connector" : "Exit") + " fall"
      : reason === "position"
        ? "Outlet miss"
        : "Axis error";
    info.textContent =
      title +
      " " +
      value.toFixed(8) +
      unit +
      (grade ? " < " : " > ") +
      limit +
      unit +
      " · First " +
      sign(first) +
      " / second " +
      sign(second);
  }
  btn("inspectMiss").hidden = !selected?.failure;
  btn("inspectMiss").textContent = failure ? "Back to pair" : "See miss";
  el("kind").classList.toggle("failure", !!failure);
  view.show(
    { ...accepted, pose: p },
    recall(accepted),
    undefined,
    false,
    "auto",
  );
  const { point, axis } = recall(accepted);
  const actual = build(p);
  el("roll").textContent = (failure ? fmt(p.roll) : p.roll) + "°";
  el("turn").textContent = fmt(p.turn) + "°";
  el("miss").textContent = fmt(actual.point.distanceTo(point)) + "″";
  el("tilt").textContent =
    fmt((actual.axis.angleTo(axis) * 180) / Math.PI) + "°";
  el("exposure").textContent = lengthIn(p.gap);
  el("kind").textContent = cuts
    ? original || !cutPose
      ? "ACCEPTED · 2″ ABS"
      : "SHORTER CUT · PREVIEW"
    : custom !== undefined
      ? "BETWEEN MARKS · PREVIEW"
      : measured
        ? "MEASUREMENT PREVIEW"
        : failure
          ? "MISSED LIMIT · 2″ ABS"
          : original || !trial
            ? "ACCEPTED · 2″ ABS"
            : "PREVIEW · 2″ ABS";
  el("swap").textContent = original ? "Show preview" : "Show accepted";
  const empty = !trial;
  const preview = custom !== undefined || !!cuts;
  btn("swap").hidden = cuts ? !cutPose : empty || !!measured || preview;
  el("recuts").hidden = !study.held || custom !== undefined || !!failure;
  el("stockTrial").hidden = !cuts;
  btn("shorter").hidden = !!cuts;
  if (cuts) {
    el("stockCount").textContent = choice
      ? "Option " + (cutIndex + 1) + " of " + cuts.choices.length
      : "No verified tape pair";
    btn("prevCut").hidden = btn("nextCut").hidden = cuts.choices.length < 2;
    btn("applyCut").hidden = !cutPose;
    btn("applyCut").disabled = damaged || original;
    el("cutLabel").textContent = choice
      ? "Cut " +
        lengthIn(cuts.request.maxCut) +
        " → " +
        lengthIn(choice.cut) +
        " · roll " +
        choice.turn +
        "°"
      : "";
    el("cutInfo").textContent = choice
      ? lengthIn(cutPose!.gap) +
        " exposed + two ¾″ insertions. Wrap " +
        signed(choice.inches * 16) +
        "."
      : cuts.continuous === "verified"
        ? "A continuous option exists between marks."
        : cuts.continuous === "grade"
          ? "The fixed connector misses the minimum fall."
          : "No continuous option verified within this stock.";
    if (fine) {
      const [a, b] = fine.span;
      const m = fine.rounded;
      el("stockCount").textContent = "Between marks · model only";
      el("cutLabel").textContent =
        lengthIn(fine.cut) + " cut · " + fine.turn.toFixed(7) + "°";
      const explanation =
        m.reason === "direction"
          ? "Axis error " + m.degrees.toFixed(6) + "° exceeds 20°."
          : m.reason === "position"
            ? "Outlet miss " + m.distance.toFixed(6) + "″ exceeds 1.2″."
            : "No rounded pair verified under both errors.";
      el("cutInfo").textContent =
        "No verified tape pair. Allowed roll ≈" +
        a.toFixed(6) +
        "° to " +
        b.toFixed(6) +
        "°. Nearest marks " +
        lengthIn(m.cut) +
        " / " +
        m.turn +
        "°. " +
        explanation +
        " Saves full precision. Check actual parts before cutting.";
    }
    const range =
      cutPose &&
      cutWindow(
        accepted,
        { ...cuts.request, cut: build(cutPose).cut },
        cutPose.turn,
      );
    el("cutSpan").textContent = range?.interval
      ? "At this roll, cuts ≈" +
        range.interval[0].toFixed(6) +
        "″ to " +
        range.interval[1].toFixed(6) +
        "″. " +
        range.ticks.length +
        " cut ticks. Nearest limit ≈" +
        range.margin!.toFixed(6) +
        "″ away. Peak lateral miss ≈" +
        range.peakDistance.toFixed(6) +
        "″ at " +
        range.distanceTurn.toFixed(5) +
        "°."
      : "";
    el("testedCuts").textContent =
      cuts.tested +
      " cut and wrap pairs · " +
      cuts.unverified +
      " unresolved · ±1/32″ saw and ±0.5° roll";
  }
  el("between").hidden =
    !!cuts || !study.held || !remainingTurns(accepted).intervals.length;
  el("turnRange").hidden = !!cuts || !study.held;
  el("hint").hidden = !!cuts;
  el("count").textContent = cuts
    ? "Shorter connectors"
    : study.rows.length + " verified pairs";
  btn("midpoint").disabled = !!failure;
  btn("midpoint").textContent = preview
    ? "Cancel"
    : "Preview " + fmt(midpoint ?? 0) + "°";
  btn("applyTurn").hidden = !preview;
  btn("applyTurn").disabled = damaged;
  btn("releaseGrid").disabled = damaged || !!failure || preview;
  btn("correctGrid").disabled = damaged || !!failure || preview;
  btn("tryActual").disabled = damaged || !!failure || preview;
  el("confirmRow").hidden = !measured;
  for (const id of [
    "diagram",
    "filters",
    "legend",
    "pick",
    "acceptGrid",
    "pinGrid",
  ])
    el(id).hidden =
      empty || !!measured || preview || (id === "pinGrid" && !!study.held);
  if (empty || measured || preview) return;
  el("diagram")
    .querySelectorAll("circle")
    .forEach((c) =>
      c.classList.toggle(
        "selected",
        Number(c.getAttribute("data-pair")) === selected.rank,
      ),
    );
  el("selection").textContent =
    "Allowance rank " + selected.rank + " of " + study.rows.length;
  el("lead").textContent = study.held
    ? accepted.pose.roll +
      "° · " +
      (accepted.locks.first === "installed" ? "installed" : "pinned")
    : signed(selected.y);
  el("connector").textContent = signed(selected.x);
  el("room").textContent = selected.lower
    ? "±" +
      Math.floor(selected.lower.width * 1e4) / 1e4 +
      "° verified per free joint"
    : "Allowance unresolved";
  const miss = selected.failure;
  el("boundary").textContent = miss
    ? "At ±" +
      Math.ceil(miss.width * 1e4) / 1e4 +
      "°, " +
      miss.reason +
      " can miss."
    : "No failure demonstrated up to the checked limit.";
  for (const [id, row] of [
    ["near", study.nearest],
    ["wide", study.rows[0]],
  ] as const)
    btn(id).setAttribute(
      "aria-pressed",
      String(!original && !failure && row === selected),
    );
  btn("acceptGrid").disabled = btn("pinGrid").disabled =
    original || !!failure || damaged;
  btn("releaseGrid").disabled = damaged || !!failure || preview;
}
function pick(row: Row) {
  inspecting = false;
  selected = row;
  original = false;
  paint();
}
function refresh(message: string) {
  measured = undefined;
  custom = undefined;
  cuts = undefined;
  btn("shorter").textContent =
    "Compare cuts below " + lengthIn(build(accepted.pose).cut);
  midpoint = undefined;
  study = gridStudy(accepted);
  el("note").textContent = damaged
    ? "Stored job cannot be read. Saving is disabled."
    : message;
  el("count").textContent = study.rows.length + " verified pairs";
  const installed = accepted.locks.first === "installed";
  const free = !study.held;
  const angle = accepted.pose.roll + "°";
  el("hint").textContent = !study.rows.length
    ? "No verified connector marks for " +
      angle +
      " among " +
      study.result.tested +
      " tested. " +
      study.result.unresolved +
      " unresolved."
    : study.held
      ? "First elbow fixed at " + angle + ". Choose another connector mark."
      : "Pick a dot. Lead ticks increase upward, connector ticks to the right.";
  el("lock").textContent = installed
    ? "First installed"
    : study.held
      ? "First pinned"
      : "Two free joints";
  el("between").hidden = true;
  el("turnRange").hidden = free;
  if (study.held) {
    const r = remainingTurns(accepted);
    const robust = fixedTurn(accepted, minimum, limits, second);
    if (r.intervals.length) {
      el("between").hidden = false;
      el("usable").textContent = robust.intervals.length
        ? "Second roll (approx.) " +
          robust.intervals
            .map(([a, b]) => fmt(a) + "° to " + fmt(b) + "°")
            .join(" or ")
        : "No interval remains for this setting error.";
      midpoint = robust.choices.find((c) => c.status === "covered")?.turn;
      btn("midpoint").hidden = midpoint === undefined;
      if (robust.intervals.length && midpoint === undefined)
        el("usable").textContent += " Midpoint replay unresolved.";
    }
    el("turnRange").textContent = r.intervals.length
      ? "Nominal second roll before errors (approx.) " +
        r.intervals
          .map(([lo, hi]) => fmt(lo) + "° to " + fmt(hi) + "°")
          .join(" or ")
      : !r.connectorOK
        ? "Fixed connector misses the fall minimum."
        : r.reason;
  }
  btn("releaseGrid").hidden = accepted.locks.first !== "pin";
  el("recordTitle").textContent = installed
    ? "Installed first elbow · " + angle
    : "Record a glued first elbow";
  el("record").hidden = !installed && !free;
  el("freeRecord").hidden = !free;
  el("fixedRecord").hidden = !installed;
  el("gluedInfo").textContent =
    "The first elbow stays at " +
    angle +
    ". Correcting this record turns it into a pin. Release the pin separately before entering a new measurement.";
  el("recordNote").textContent = "";
  actualInput.value = String(accepted.pose.roll);
  if (study.rows.length) drawGrid();
  else el("diagram").replaceChildren();
  pick(study.initial);
  if (
    study.held &&
    study.initial &&
    study.initial.choice.turn !== accepted.pose.turn
  ) {
    original = true;
    paint();
  }
}
function store(next: typeof accepted, message: string) {
  try {
    sessionStorage.setItem(key, JSON.stringify(next));
  } catch {
    el("note").textContent = "Could not save. Accepted assembly unchanged.";
    return;
  }
  accepted = next;
  refresh(message);
}
btn("inspectMiss").onclick = () => {
  original = false;
  inspecting = !inspecting;
  paint();
};
btn("swap").onclick = () => {
  inspecting = false;
  original = !original;
  paint();
};
btn("near").onclick = () => pick(study.nearest!);
btn("wide").onclick = () => pick(study.rows[0]);
for (const [id, dir] of [
  ["prev", -1],
  ["next", 1],
] as const)
  btn(id).onclick = () =>
    pick(
      study.rows[
        (selected.rank - 1 + dir + study.rows.length) % study.rows.length
      ],
    );
for (const id of ["iso", "front", "top"])
  btn(id).onclick = () => view.preset(id);
btn("acceptGrid").onclick = () =>
  store(keepGrid(accepted, study, selected), "Applied and saved in this tab.");
btn("pinGrid").onclick = () =>
  store(
    keepGrid(accepted, study, selected, true),
    "First elbow pinned. Saved in this tab.",
  );
btn("releaseGrid").onclick = () =>
  store(
    apply(accepted, { type: "lock", part: "first", state: "free" }),
    "First pin released. Angles preserved.",
  );
btn("shorter").onclick = () => {
  cuts = recutOptions(accepted);
  cutIndex = 0;
  original = false;
  paint();
};
for (const [id, dir] of [
  ["prevCut", -1],
  ["nextCut", 1],
] as const)
  btn(id).onclick = () => {
    if (!cuts?.choices.length) return;
    cutIndex = (cutIndex + cuts.choices.length + dir) % cuts.choices.length;
    original = false;
    paint();
  };
btn("cancelCut").onclick = () => {
  cuts = undefined;
  original = true;
  paint();
};
btn("applyCut").onclick = () => {
  if (cuts && !original && !damaged)
    store(
      recutAt(accepted, cuts, cutIndex),
      "Shorter connector and second roll saved. First elbow unchanged.",
    );
};
btn("midpoint").onclick = () => {
  custom = custom === undefined ? midpoint : undefined;
  paint();
};
btn("applyTurn").onclick = () => {
  if (custom === undefined || damaged) return;
  const checked = tryFixedTurn(accepted, minimum, limits, second, custom);
  store(
    adopt(accepted, checked.pose),
    "Second roll saved at " + fmt(custom) + "°. First elbow unchanged.",
  );
};
function cancelMeasurement() {
  measured = undefined;
  el("recordNote").textContent = "";
  paint();
}
actualInput.oninput = cancelMeasurement;
btn("cancelActual").onclick = cancelMeasurement;
btn("tryActual").onclick = () => {
  if (!actualInput.reportValidity()) return;
  measured = measuredFirst(accepted, actualInput.valueAsNumber);
  el("recordNote").textContent =
    "First " +
    measured.pose.roll +
    "° with second " +
    measured.pose.turn +
    "°. Recording fixes the first elbow and upstream parts.";
  paint();
};
btn("install").onclick = () => {
  if (!measured || damaged || measured.pose.roll !== actualInput.valueAsNumber)
    return;
  store(
    measured,
    "First elbow installed. Second roll unchanged until you apply.",
  );
};
btn("correctGrid").onclick = () => {
  if (
    accepted.locks.first !== "installed" ||
    !confirm("Correct the installed first elbow to a pin at the same angle?")
  )
    return;
  store(
    apply(accepted, { type: "correct", part: "first" }),
    "Corrected to a pin. Release separately to change the angle.",
  );
};
refresh("Only applied changes save in this tab.");
