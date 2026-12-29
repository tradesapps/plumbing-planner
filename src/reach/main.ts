import remainder from "../../examples/remainder.json";
import { lastRoll, remainingError } from "./last-roll";
import singlePiece from "../../examples/nearest-piece.json";
import fixedLab from "../../examples/fixed-lab.json";
import { pieceDialog } from "./piece-dialog";
import { fittingDatums, socketReport, catalog } from "./fitting-datums";
import { chooseDemo, choiceGuide } from "./choose-demo";
import { pendingPanel } from "./pending-panel";
import { pipeDatums } from "./pipe-datums";
import { exampleDialog } from "./examples";
import {
  connectorDemo,
  connectorGuide,
  showConnectorGuide,
  connectGuide,
} from "./connector-demo";
import { connectorPanel, connectConnector } from "./connector-panel";
import { recoverDemo } from "./recover-demo";
import { fallDemo } from "./fall-demo";
import { fallPanel, connectFall } from "./fall-panel";
import { wrapSheet } from "./wrap-sheet";
import { circumference } from "./wrap-panel";
import { connectWrapTrials } from "./wrap-trial";
import { clockPanel, drawClock } from "./clock-panel";
import type { Elbow } from "./clocking";
import { marksDemo } from "./marks-demo";
import { drawMarked } from "./marked-panel";
import { drawError } from "./setting-panel";
import {
  build,
  frame,
  inletCut,
  fixedBy,
  parts,
  wrap,
  leg,
  type Part,
  type Pose,
  type Target,
} from "./model";
import {
  KEY,
  availablePins,
  adopt,
  apply,
  remember,
  recall,
  forget,
  fresh,
  read,
  restore,
  type Session,
} from "./session";
import { solve, targetAt, targetFrom } from "./solve";
import { choosePair } from "./pair-map";
import { drawPair, resetRow, rowAngle, wirePair } from "./pair-panel";
import { aim, chooseAim, wholeMark } from "./aim";
import { drawRoom, rollPanel } from "./roll-panel";
import { tapePanel, drawTape } from "./tape-panel";
import { fitStock, moveLink } from "./fit-stock";
import { compareStock, stockDifference } from "./find-cut";
import { alignCut } from "./align-cut";
import { trapCut, atTrapCut, separation } from "./trap-cut";
import { atRoll, rollRanges } from "./rolls";
import { segment, position, stationFit, type Segment } from "./segment";
import { land } from "./land";
import { cutSheet, cutPlan, describeSlope } from "./cuts";
import { maps, available, type Sweep } from "./map";
import { improve, atHeading, type Improved } from "./improve";
import { refine, type Refined } from "./refine";
import { headings, type HeadingReport } from "./headings";
import { drawHeadings, headingPanel } from "./heading-panel";
import { fitEnds } from "./ends";
import { compare, type Choice } from "./compare";
import { View } from "./view";
import "./reach.css";

const $ = <T extends HTMLElement = HTMLElement>(id: string) =>
  document.getElementById(id) as T;
const labels = {
  trap: "Trap",
  lead: "Inlet pipe",
  first: "First elbow",
  pipe: "Connector",
  last: "Second elbow",
  tail: "Outlet pipe",
};
const sliders = [
  ["trap", "Trap rotation"],
  ["roll", "First roll"],
  ["gap", "Exposed gap"],
  ["turn", "Second roll"],
] as const;
const fmt = (x: number) => (Math.abs(x) < 0.0005 ? "0.000" : x.toFixed(3));
const xyz = (v: Target["axis"]) => v.toArray().map(fmt).join("  ");
const fields = ["X", "Y", "Z", "Axis X", "Axis Y", "Axis Z"];
const exampleName = new URLSearchParams(location.search).get("demo");
const showRemainder = exampleName === "remainder";
const showNearestDemo = exampleName === "single";
const showPlaceDemo =
  exampleName === "place" || showNearestDemo || showRemainder;
const showChoiceDemo = exampleName === "choose";
const showMarksDemo = exampleName === "marks";
const showRecoverDemo = exampleName === "recover";
const showFallDemo = exampleName === "fall" || showRecoverDemo;
const showConnectorDemo = exampleName === "connector";
const demo =
  showPlaceDemo ||
  showChoiceDemo ||
  showConnectorDemo ||
  exampleName === "trap" ||
  showMarksDemo ||
  showFallDemo;
const storageKey = demo ? KEY + ".demo." + exampleName : KEY;
function storage() {
  return demo ? window.sessionStorage : window.localStorage;
}
if (demo)
  document.title = showPlaceDemo
    ? showNearestDemo
      ? "Reach · Compare one change"
      : "Reach · Place an outlet pipe"
    : showChoiceDemo
      ? "Reach · One pin and two finishes"
      : showConnectorDemo
        ? "Reach · Try a shorter connector"
        : showRecoverDemo
          ? "Reach · Recover a missed pair"
          : showFallDemo
            ? "Reach · Keep the first elbow"
            : showMarksDemo
              ? "Reach · Cut and roll trial"
              : "Reach · 5″ connector demo";
$("app").innerHTML = `
<header>
  <div class="brand"><svg viewBox="0 0 36 36" width="36" height="36" fill="none" aria-hidden="true"><rect width="36" height="36" rx="10" fill="#007975"/><path d="M10 6v8l16 8v8" stroke="white" stroke-width="5" stroke-linejoin="round"/><path d="M6 10h8m8 16h8" stroke="white" stroke-width="2"/></svg>
    Reach ${demo ? '<b class="demoBadge">Demo</b>' : "<span>DWV assembly lab</span>"}</div>
  <div class="tools"><span id="saved"></span><input id="import" type="file" accept=".json,application/json" hidden><button id="open">Open</button><button id="export">Export</button><button id="save">Save</button></div>
</header>
<main>
 <section class="stage">
  <div id="viewport" aria-label="3D pipe assembly. Drag to orbit, scroll to zoom."></div>
  <div class="float top"><div><div class="kicker">02 IN &nbsp;/&nbsp; ABS &nbsp;·&nbsp; HUB × HUB</div><h1 id="family"></h1><button id="showFall" hidden></button></div>
    <div class="switch views"><button id="pickMode" aria-pressed="false">Pick part</button><button id="iso">Iso</button><button id="front">Front</button><button id="top">Top</button></div>
  </div>
  <div class="float lower">
    <div class="toggles"><label><input type="checkbox" id="map" checked> Reach map</label><select id="sweep" aria-label="Reach map sweep"><option value="auto">Auto</option>${Object.entries(
      maps,
    )
      .map(([k, v]) => `<option value="${k}">${v}</option>`)
      .join(
        "",
      )}</select><label id="ghostLabel"><input type="checkbox" id="ghost" checked> Previous</label></div>
    <div id="mapInfo"></div>
  </div>
  <div class="metrics">${["Link cut", "Face gap", "Offset", "Vertical Δ"].map((s, j) => `<div><small>${s}</small><strong id="m${j}"></strong> in</div>`).join("")}</div>
 </section>
 <aside>
  ${
    showPlaceDemo
      ? `<div class="demoBand" id="placeGuide">
    <div class="row"><strong>${showRemainder ? "Pin and solve the rest" : showNearestDemo ? "Which cut gets closer?" : "Fill the empty socket"}</strong><button id="resetPlace">Restart</button></div>
    <small id="placeHint"></small><div id="placeHere"></div><a href="./" id="returnLab">Return to lab</a>
    </div>`
      : showChoiceDemo
        ? choiceGuide
        : showConnectorDemo
          ? connectorGuide + connectorPanel
          : showFallDemo
            ? `<div class="demoBand" id="fallBand">
    <div class="row"><strong>${showRecoverDemo ? "Recover a missed pair" : "Keep the first elbow"}</strong><a href="./" id="returnLab">Return to lab</a></div>
    <small id="fallSteps"></small>
    ${showRecoverDemo ? `<div class="row presets"><button id="recoverExact">Exact end</button><button id="recoverRange">0.4″ and 5°</button></div><small id="recoverSummary" role="status"></small>` : ""}
    </div>`
            : showMarksDemo
              ? `<div class="demoBand" id="marksBand">
    <div class="row"><strong>Cut and roll trial</strong><a href="./" id="returnLab">Return to lab</a></div>
    <small>Compare ±0.012″ cuts and ±0.1° rolls. Blue is the proposal. Saves stay in this tab.</small>
    <div class="row presets"><button id="sawOnly">Saw only</button><button id="rollsOnly">Rolls only</button><button id="together">Together</button></div>
    <div id="demoResult" role="status"></div>
  </div>`
              : demo
                ? `<div class="demoBand"><div class="row"><strong>5″ connector · trap demo</strong><a href="./" id="returnLab">Return to lab</a></div><small>Try both roll pairs or slide the heading. Saves stay in this tab. Export to keep a copy.</small></div>`
                : ""
  }
  <div id="pendingOutlet" hidden></div>
  <div id="partInspector" class="block" hidden>
    <div class="row"><strong id="partName">Pick a part</strong><button id="endPick" class="plain">Done</button></div>
    <div id="inspectPipes" class="row"><span>See inside</span><button id="inspect-lead">Inlet</button><button id="inspect-pipe">Connector</button><button id="inspect-tail">Outlet</button></div>
    <div id="inspectFittings" class="row"><span>Sockets</span><button id="inspect-trap">Trap</button><button id="inspect-first">First bend</button><button id="inspect-last">Last bend</button></div>
    <div id="partInfo" role="status"></div>
    <div id="cutReadout" hidden><div id="cutEnds"></div>
      <section id="sockets" hidden>
      <div class="socketKey"><b>Face</b><b>Stop</b><span>¾″ insertion</span></div>
      <div id="socketIn"></div><div id="socketOut"></div>
      <p id="socketSize"></p>
      <details><summary>XYZ and directions</summary><div id="socketPoints"></div>
      <button id="socketFile">All sockets · JSON</button></details>
      <a id="sourceHub" href="${catalog.url}" rel="noopener" target="_blank"></a>
      <p>Nominal dimensions · schematic shell</p></section>
    <div class="row"><button id="cutFit">Side view</button><button id="cutExit">Whole assembly</button></div></div>
    <div class="row"><small id="partStatus"></small><button id="pinPicked" hidden>Pin</button></div>
  </div>
  ${clockPanel}
  ${showMarksDemo ? rollPanel : ""}
  <div class="block compare">
    <div class="row"><h2>Fixed pipe end</h2><button id="examplesButton">Examples</button></div>
    <div class="samples"><button id="example">Try 4″ × 14″</button><button id="rolled">Try rolled</button><button id="corner">90° corner</button></div>
    <button class="plain" id="narrow">Try a fit missed by ¼° steps</button>
    <button id="continuePin" hidden>Compare from pin</button>
    <div id="compareIntro"><small id="hint">Compare two pairs of bends and cut the final straight pipe to reach the same point.</small></div>
    <div class="row presets"><button id="remember">Remember end</button><button id="recall">Compare saved</button><button id="forget" class="plain">Clear</button></div>
    <small id="bookmark" role="status"></small>
    <div id="rollRemainder" hidden><p id="currentMiss"></p><button id="tryLast">Solve last roll</button><p id="lastResult" role="status"></p></div>
    <button hidden id="placePipe">Place a pipe</button>
    <button hidden id="tryFinish">Fit pipe to fixed elbow</button>
    <button hidden id="tryBend">Can I keep this pipe?</button>
    ${!demo ? connectorPanel : ""}
    <details id="alignment" hidden><summary>Fit a cut to a fixed pipe end</summary>
      <small>Match a fixed point and outgoing direction. Enter the unrounded axis. The first option holds both lengths.</small>
      <div class="fields">${fields.map((s, i) => `<label>${s}<input id="align${i}" type="number" step="any"></label>`).join("")}</div>
      <div class="row"><label for="alignLength">Connector cut (in)</label><input id="alignLength" type="number" step="any" value="5"></div>
      <div class="row presets"><button id="alignExample" class="plain">Load twin example</button><button id="alignSaved" class="plain">Use saved end</button></div>
      <button id="alignTry">Find matching headings</button>
      <div class="row presets"><button class="plain" id="fitStock">Vary trap link</button><button class="plain" id="findCut">Find other cut lengths</button></div>
      <small>Vary trap link keeps the exact connector. Other cut lengths keep the link and compare with your stock. Leave blank for new pipe.</small>
      <small id="alignError" role="status"></small>
    </details>
    <details id="landing"><summary>Reach a point · direction free</summary>
     <small>Enter XYZ in inches. Preview holds the first elbow. Explore varies its roll while keeping the inlet and trap in place.</small>
     <div class="fields">${[7, 4, -13].map((x, i) => `<label>${fields[i]}<input type="number" step="any" id="land${i}" value="${x}"></label>`).join("")}</div>
     <div class="row presets"><button id="landTry">Preview point</button><button id="landSaved">Use saved XYZ</button></div>
     <div class="row"><label for="looseCut">Connector cut (in)</label><input id="looseCut" type="number" step="any" placeholder="Optional"></div>
     <small>For roll exploration only. Includes both sockets. Leave blank to vary the length.</small>
     <div class="row presets"><button id="rollTry">Explore first roll</button><button id="rollSaved">Explore saved XYZ</button></div>
     <div id="cutHeadingTools">
       <small>Keep the trap link and connector cut. Turn the trap and both bends.</small>
       <div class="row presets"><button id="turnCut">Explore trap turns</button><button id="cutExample" class="plain">Load 5″ example</button></div>
     </div>
     <small id="landError" role="status"></small>
    </details>
    <details id="lineInput"><summary>Reach along a line · direction free</summary>
      <small>Keep the first elbow. Find stretches between A and B in inches.</small>
      ${[
        [7, -8, -10],
        [7, 12, -10],
      ]
        .map(
          (row, j) =>
            `<div class="fields">${row.map((v, i) => `<label>${j ? "B" : "A"} · ${fields[i]}<input type="number" step="any" id="line${j}${i}" value="${v}"></label>`).join("")}</div>`,
        )
        .join("")}
      <div class="row"><label for="minFall">Min. fall (in/ft)</label><input id="minFall" type="number" min="0" step="any" placeholder="Optional"></div>
      <small>Connector and outlet only. Blank allows any grade. Zero allows level pipe.</small>
      <div class="row presets"><button id="tryLine">Find stretches</button><button id="fallExample" class="plain">Load grade example</button></div><small id="lineError" role="status"></small>
    </details>
    <div id="options" hidden>
      <div id="aligned" hidden><label for="alignedSelect" id="alignedTitle"></label><select id="alignedSelect"></select>
        <div id="stockInfo" hidden></div>
        <button id="otherCuts" class="plain">Find other cut lengths</button></div>
      <div id="lineControl" hidden>
        <label for="lineSelect">Reachable from A · inches</label>
        <div id="lineChart" aria-label="All reaches from A to B"></div>
        <select id="lineSelect"></select>
        <div class="row"><label for="lineValue">Station</label><input type="number" id="lineValue" step="any"></div>
        <input type="range" id="lineRange" step="any" aria-label="Move along stretch">
        <div id="pairRow" hidden><label for="pairChoice">Roll pair · first / second</label><select id="pairChoice"></select>
          <div id="pairSummary"><label id="overlayLabel"><input type="checkbox" id="overlay" checked> Show both paths</label>
          <div id="pairFacts" role="status"></div></div><button id="matchAxis" class="plain">Solve again using this outlet axis</button></div>
        <small id="gradeNote" hidden></small>
        <small id="lineNote" role="status"></small>
      </div>
      <div class="row"><code id="point-label"></code><button class="plain" id="further">Extend 1″</button></div>
      ${headingPanel}
      <label class="stationToggle"><input id="sliding" type="checkbox"> <span id="endsLabel">Slide bends between fixed ends</span></label>
      <small id="cutOrder"></small><div id="choices"></div>
      <div id="travel" hidden>
        <div class="row"><label for="stationNumber">Exposed inlet (in)</label><input type="number" id="stationNumber" step="any"></div>
        <input type="range" id="station" aria-label="Slide bends" step="any">
        <div class="row"><small id="travelRange"></small><button class="plain" id="center">Balance</button></div>
        <small>Outer pipes show ¼–36 in each in this study.</small>
      </div>
      <div class="row presets"><button id="cancel">Cancel</button><button id="accept">Apply fit</button></div>
      <details id="keepFit">
        <summary>Apply fit and pin a part</summary>
        <label for="pinPart">Hold everything through</label>
        <div class="row presets"><select id="pinPart"></select><button id="adopt">Apply &amp; pin</button></div>
        <small id="pinNote"></small>
      </details>
      <small id="optionNote" role="status"></small>
    </div>
  </div>
  ${showMarksDemo ? "" : rollPanel}
  ${tapePanel}
  <details class="block" id="fall">
    <summary id="fallTitle">Straight pipe grades</summary>
    <p>Flow from inlet to outlet. Positive fall goes down. A negative value means the pipe rises.</p>
    <div id="fallRows"></div>
    ${fallPanel}
    <small>Full cuts, including socket insertion. Excludes the trap body and curves. Verify actual pitch and code separately.</small>
  </details>
  <details class="block" id="cuts"><summary>Accepted cut list</summary>
   <small id="acceptedOnly">Preview excluded. Apply a fit to change this list.</small>
   <pre id="cutText"></pre><button id="downloadCuts">Download cut list</button>
  </details>
  <div class="block" id="assembly">
    <div class="row"><h2>Assembly</h2><button id="reset" class="plain">Reset free parts</button></div>
    <div class="row"><div class="switch angle"><button id="b45">2 × 45°</button><button id="b22">2 × 22.5°</button></div>
    <label><input type="checkbox" id="hasTrap"> Add trap</label></div>
    ${sliders.map(([id, label]) => `<div class="control" id="${id}Row"><label for="${id}">${label}</label><input type="range" id="${id}" min="${id === "gap" ? 0 : -180}" max="${id === "gap" ? 12 : 180}" step="${id === "gap" ? 0.0625 : 1}"><input type="number" aria-label="${label} value" id="${id}Val" step="any"><span>${id === "gap" ? "in" : "°"}</span></div>`).join("")}
    <div class="row" id="leadInfo" hidden><small id="leadLength"></small><button class="plain" id="removeLead">Remove inlet</button></div>
    <div class="row" id="tailInfo" hidden><small id="tailLength"></small><button class="plain" id="removeTail">Remove outlet</button></div>
    <div class="row note"><span>Shortest exposed pipe</span><code id="minimum"></code></div>
    <div class="row note"><span>Outlet XYZ</span><code id="position"></code></div>
    <div class="row note"><span>Axis XYZ</span><code id="axis"></code></div>
  </div>
  <div class="block" id="locks">
    <div class="row"><h2>Keep in place</h2><span class="note" id="held"></span></div>
    ${parts.map((k) => `<div class="row lock" id="row-${k}"><span>${labels[k]}</span><div class="switch">${["Free", "Pin", "Installed"].map((n, j) => `<button aria-label="${n} ${labels[k]}" id="${k}${j}">${n}</button>`).join("")}</div><button class="plain" id="correct${k}">Correct</button></div>`).join("")}
    <small>Locks save automatically and hold all parts up to that point.</small>
  </div>
  <div class="block solve">
   <div class="row"><h2>Outlet target</h2><button id="here" class="plain">Use current</button></div>
   <div class="row presets"><button id="longer">Change length</button><button id="around">Rotate 45°</button></div>
   <details id="coords"><summary>Edit point and direction</summary><div class="fields">${fields.map((s, j) => `<label>${s}<input id="x${j}" type="number" step="any"></label>`).join("")}</div></details>
   <button id="compare">Compare with outlet pipe</button>
   <button id="resolve">Solve connection <span>→</span></button>
   <div id="message" role="status"></div>
   <details><summary>Dimensions &amp; limits</summary><p id="dim"></p>
   <p>Full insertion assumed. The gap measures spare length between hub faces. Schematic bodies. Geometry only. Check access, physical conflicts and required grades separately.</p>
   <a href="https://www.charlottepipe.com/uploads/documents/technical/Plastic_Pipe_Fittings_DC-DWV609.pdf" target="_blank" rel="noopener">Charlotte DC-DWV · April 7, 2026</a></details>
  </div>
 </aside>
</main>`;
const input = (id: string) => $<HTMLInputElement>(id);
const button = (id: string) => $<HTMLButtonElement>(id);
const on = (id: string, fn: () => void) => ($(id).onclick = fn);
const say = (msg: string, bad = false) => {
  $("message").textContent = msg;
  $("message").classList.toggle("error", bad);
};
exampleDialog($("examplesButton"));
let session = fresh(),
  previous: Pose | undefined,
  goal: Target | undefined;
let preview: Choice | undefined;
const pinPart = $<HTMLSelectElement>("pinPart");
function describePin() {
  const part = pinPart.value as Part;
  if (!part) return;
  const after = parts
    .slice(parts.indexOf(part) + 1)
    .map((k) => labels[k].toLowerCase());
  $("pinNote").textContent =
    "Saves the entire fit. Pins only the " +
    (part === "lead" && preview?.pose.trap != null
      ? "trap link"
      : labels[part].toLowerCase()) +
    ". " +
    (after.length
      ? "You can still adjust the " + after.join(", ") + "."
      : "The full run stays fixed.") +
    " No installation recorded.";
}
pinPart.onchange = describePin;
function blockFit() {
  button("matchAxis").disabled = true;
  button("accept").disabled = button("adopt").disabled = true;
  $("keepFit").hidden = true;
  button("pinPicked").disabled = true;
}
let comparing: Target | undefined;
type RangeStudy =
  Segment | ReturnType<typeof rollRanges> | ReturnType<typeof trapCut>;
let study: RangeStudy | undefined;
let otherPair: Choice | undefined;
const outletPanel = pendingPanel(
  () => session,
  paint,
  () => {
    clearOptions();
    view.picking = false;
    closeUp = undefined;
    goal = undefined;
    previous = undefined;
    fill(build(session.pose));
    invalid = false;
  },
  (next) => {
    previous = undefined;
    changed(next);
    view.picking = true;
    picked = "tail";
    paint();
    say("Outlet accepted. The bend stays fixed. Save to keep this finish.");
  },
);
let restoredSession = false;
let invalid = false,
  damaged = false;
try {
  const saved = storage().getItem(storageKey);
  if (saved) {
    session = read(saved);
    if (!demo || showChoiceDemo) outletPanel.load(saved);
    restoredSession = true;
    $("saved").textContent = "Restored";
  }
} catch {
  damaged = true;
  $("saved").textContent = "Storage unavailable";
}
let guidePart: Elbow = "first";
const guidePanel = $<HTMLDetailsElement>("clockPanel");
guidePanel.ontoggle = paint;
const wrapTrial = connectWrapTrials(
  () => session,
  paint,
  (pose) => {
    const next = apply(session, { type: "place", change: pose });
    previous = session.pose;
    changed(next);
    say("Applied the two tape marks. Save to retain the angles.");
  },
);
on("clockFirst", () => {
  guidePart = "first";
  paint();
});
on("clockLast", () => {
  guidePart = "last";
  paint();
});
if (showFallDemo) {
  $("fallBand").after($("fall"));
  $("fallRows").before($("fallTurn"));
}
const labConnector =
  demo && !showConnectorDemo
    ? undefined
    : connectConnector(
        () => session,
        paint,
        (next, pin) => {
          previous = session.pose;
          changed(next);
          say(
            pin === "trap"
              ? "Trap pinned. Both elbows stay adjustable."
              : pin === "first"
                ? "First elbow pinned. Connector and second elbow stay adjustable."
                : pin
                  ? "Connector pinned. Second elbow stays adjustable."
                  : "Applied connector trial. Save to keep this assembly.",
          );
          if (pin) save();
        },
      );
let fallActive = false;
const fallTrial = connectFall(
  () => session,
  paint,
  (pose, pin) => {
    const next = adopt(session, pose, pin ? "first" : undefined);
    previous = session.pose;
    changed(next);
    say(
      pin
        ? "Pinned the first elbow. Try a different second turn."
        : "Applied the roll selection. All lengths are unchanged.",
    );
    if (pin) {
      save();
      button("mapFall").click();
    }
  },
);
let closeUp: Part | undefined;
let focused: Part | undefined;
let picked: Part | undefined;
const view = new View($("viewport"), setTarget, (part) => {
  closeUp = undefined;
  picked = part;
  if (part === "first" || part === "last") {
    guidePart = part;
    guidePanel.open = true;
  }
  paint();
  $("partInspector").closest("aside")!.scrollTop = 0;
});
function picking(value: boolean) {
  closeUp = undefined;
  view.picking = value;
  picked = undefined;
  paint();
  if (value) $("partInspector").closest("aside")!.scrollTop = 0;
}
for (const part of parts)
  on("inspect-" + part, () => {
    if (!view.picking) return;
    picked = closeUp = part;
    focused = undefined;
    paint();
  });
on("socketFile", () =>
  download(
    "sockets.json",
    JSON.stringify(
      socketReport({ ...session, pose: preview?.pose ?? session.pose }),
      null,
      2,
    ),
    "application/json",
  ),
);
on("cutExit", () => {
  closeUp = undefined;
  paint();
});
on("cutFit", () => {
  focused = undefined;
  paint();
});
on("pickMode", () => picking(!view.picking));
on("endPick", () => picking(false));
on("pinPicked", () => {
  if (!picked || !view.picking || button("pinPicked").disabled) return;
  if (comparing) {
    if (
      !preview ||
      button("accept").disabled ||
      !availablePins(session, preview.pose).includes(picked)
    )
      return;
    pinPart.value = picked;
    button("adopt").click();
  } else if (!fixedBy(session.locks, picked)) button(picked + "1").click();
});
function describePicked(p: Pose) {
  $("pickMode").setAttribute("aria-pressed", String(view.picking));
  $("partInspector").hidden = !view.picking;
  $("viewport").classList.toggle("picking", view.picking);
  if (!view.picking) return;
  const pose = { ...session, pose: p };
  const plan = cutPlan(pose);
  for (const k of ["lead", "pipe", "tail"] as const) {
    const select = button("inspect-" + k);
    select.hidden = !plan.rows.some((row) => row.part === k);
    select.setAttribute("aria-pressed", String(k === closeUp && k === picked));
  }
  for (const k of ["trap", "first", "last"] as const) {
    const select = button("inspect-" + k);
    select.hidden = k === "trap" && p.trap === null;
    select.setAttribute("aria-pressed", String(k === closeUp && k === picked));
  }
  const part = picked;
  const item = plan.rows.find((r) => r.part === part);
  const action = button("pinPicked");
  if (
    !part ||
    (!item &&
      part !== "first" &&
      part !== "last" &&
      !(part === "trap" && p.trap !== null))
  ) {
    picked = undefined;
    $("partName").textContent = "Pick a part";
    $("partInfo").textContent =
      "Click a visible fitting or pipe in 3D. Drag to orbit.";
    $("partStatus").textContent = "";
    action.hidden = action.disabled = true;
    return;
  }
  $("partName").textContent =
    (preview ? "Preview" : "Accepted") + " · " + (item?.label ?? labels[part]);
  $("partInfo").textContent = item
    ? fmt(item.cut) +
      "″ cut · " +
      fmt(item.exposed) +
      "″ exposed · " +
      item.sockets +
      " × ¾″ insertion"
    : part === "trap"
      ? "706 X · heading " +
        fmt(p.trap!) +
        "° · outlet face 7.34375″ out, 1.75″ up"
      : plan.elbow +
        " · " +
        p.angle +
        "° bend · roll " +
        fmt(part === "first" ? p.roll : p.turn) +
        "° · center to face " +
        leg(p.angle) +
        "″";
  const locked = fixedBy(session.locks, part);
  const blocked = comparing && (!preview || button("accept").disabled);
  $("partStatus").textContent = locked
    ? locked === part
      ? session.locks[part] === "pin"
        ? "Pinned"
        : "Installed"
      : "Held by " + labels[locked]
    : blocked
      ? "No applicable preview."
      : preview
        ? "Saves full fit and holds through this part."
        : "Holds this part and earlier pieces.";
  action.hidden = action.disabled = !!locked || !!blocked;
  action.textContent = preview ? "Apply & pin" : "Pin";
}

const asText = (x: number) => String(Number(x.toFixed(6)));
const sweep = $<HTMLSelectElement>("sweep");
on("showFall", () => {
  const panel = $<HTMLDetailsElement>("fall");
  panel.open = true;
  panel.scrollIntoView({ block: "nearest" });
});
function displayGrades(p: Pose) {
  const { rows } = cutPlan({ ...session, pose: p });
  const flags = rows.filter((r) => r.slope !== "falling");
  $("showFall").hidden = !flags.length;
  $("showFall").textContent = flags
    .map((r) => r.label + " " + r.slope)
    .join(" · ");
  $("fallTitle").textContent =
    (preview ? "Preview" : "Accepted") + " · straight pipe grades";
  $("fallRows").replaceChildren(
    ...rows.map((r) => {
      const row = document.createElement("div"),
        label = document.createElement("strong"),
        values = document.createElement("div");
      row.className = r.slope;
      label.textContent = r.label;
      values.textContent = describeSlope(r);
      row.append(label, values);
      return row;
    }),
  );
}
function updateRoom() {
  drawRoom(
    { ...session, pose: preview?.pose ?? session.pose },
    !!preview,
    labels,
  );
}
let aiming = false;
let trialAngle: number | undefined;
let wholeAngle: number | undefined;
let typingAngle = false;
const aimChoice = $<HTMLSelectElement>("aimChoice");
const jointLabel = {
  trap: "Trap heading",
  roll: "First roll",
  turn: "Second roll",
};
let jointMap = false;
let cutMode = false;
function changeRow(index: number, turn?: number) {
  trialAngle = turn;
  rowIndex = index;
  paint();
}
let rowIndex: number | undefined;
wirePair(changeRow);
function mode(both: boolean, cuts = false) {
  cutMode = cuts;
  jointMap = both;
  resetRow();
  changeRow(0);
}
on("cutMode", () => mode(false, true));
on("singleJoint", () => mode(false));
on("bothJoints", () => mode(true));
function aimReport() {
  if (jointMap)
    return drawPair(
      session,
      recall(session),
      input("pointLimit").valueAsNumber,
      input("dirLimit").valueAsNumber,
      changeRow,
    );
  return aim(
    session,
    recall(session),
    input("pointLimit").valueAsNumber,
    input("dirLimit").valueAsNumber,
  );
}
function trialResult(report: ReturnType<typeof aim>) {
  const rank = aimChoice.selectedIndex + 1;
  return jointMap
    ? choosePair(
        session,
        recall(session),
        rowAngle(),
        report.position,
        report.direction,
        rank,
        trialAngle,
      )
    : chooseAim(session, recall(session), report, rank, trialAngle);
}
function aimPreview() {
  $("aimTool").hidden = !!comparing || !session.outlet;
  if ($("aimTool").hidden || !$<HTMLDetailsElement>("rollRoom").open)
    aiming = false;
  button("aimStart").textContent = aiming
    ? "Stop aiming"
    : "Aim at remembered end";
  button("aimStart").setAttribute("aria-pressed", String(aiming));
  $("aimTrial").hidden = !aiming;
  if (!aiming) return;
  $("jointError").hidden = true;
  $("pairPanel").hidden = !jointMap;
  $("markedPanel").hidden = !cutMode;
  $("aimLabel").hidden = cutMode;
  $("cutMode").setAttribute("aria-pressed", String(cutMode));
  $("singleJoint").setAttribute("aria-pressed", String(!jointMap && !cutMode));
  $("bothJoints").setAttribute("aria-pressed", String(jointMap));
  $("aimLabel").textContent = jointMap
    ? "Second roll · inlet and cuts held"
    : "Move one joint · accepted cuts held";
  button("aimApply").textContent = jointMap
    ? "Apply both rolls"
    : "Apply this angle";
  const index = rowIndex ?? Math.max(0, aimChoice.selectedIndex);
  rowIndex = undefined;
  button("aimApply").hidden = $("aimControls").hidden = aimChoice.hidden = true;
  try {
    if (cutMode) {
      const position = input("pointLimit").valueAsNumber,
        direction = input("dirLimit").valueAsNumber;
      const c = drawMarked(session, position, direction);
      if (!c) {
        $("aimNote").textContent =
          "No match on these marks. Try a finer spacing or the continuous roll map.";
        return;
      }
      drawError(
        { ...session, pose: c.pose },
        recall(session),
        position,
        direction,
        input("holdLink").checked,
      );
      $("aimNote").textContent =
        "Blue trial · " +
        asText(c.distance) +
        "″ and " +
        asText(c.degrees) +
        "° miss. Solid parts remain accepted.";
      button("aimApply").textContent = "Apply cuts and rolls";
      button("aimApply").hidden = !c.canApply;
      if (!c.canApply)
        $("aimNote").textContent +=
          " Compare mode needs a covered plan to apply.";
      return c.pose;
    }
    const report = aimReport();
    aimChoice.replaceChildren(
      ...report.choices.map(
        (c) =>
          new Option(
            jointLabel[c.joint] +
              " · " +
              asText(c.span[0]) +
              "° to " +
              asText(c.span[1]) +
              "°",
          ),
      ),
    );
    if (!report.choices.length) {
      $("aimNote").textContent = jointMap
        ? "No available second rotation for this row. Accepted assembly unchanged."
        : "No single free rotation meets both limits. Accepted assembly unchanged.";
      return;
    }
    aimChoice.selectedIndex = Math.min(index, report.choices.length - 1);
    const c = report.choices[aimChoice.selectedIndex];
    $("aimControls").hidden = aimChoice.hidden = false;
    wholeAngle = wholeMark(c);
    button("aimWhole").disabled = wholeAngle === undefined;
    button("aimWhole").textContent =
      wholeAngle === undefined ? "No whole degree" : "Try " + wholeAngle + "°";
    const x = trialAngle ?? c.pose[c.joint]!;
    for (const control of [input("aimSlider"), input("aimAngle")]) {
      control.min = String(c.span[0]);
      control.max = String(c.span[1]);
      control.disabled = c.span[0] === c.span[1];
      if (!(typingAngle && control.id === "aimAngle") && Number.isFinite(x))
        control.value = String(x);
    }
    const result = trialResult(report);
    button("aimApply").hidden = aimChoice.hidden = false;
    $("aimNote").textContent =
      "Blue trial · " +
      (jointMap ? "First " + asText(result.pose.roll) + "° · " : "") +
      jointLabel[c.joint] +
      " " +
      asText(result.pose[c.joint]!) +
      "°. Miss " +
      asText(result.distance) +
      "″ / " +
      asText(result.degrees) +
      "°. " +
      (trialAngle === undefined ? "Closest point in this interval. " : "") +
      "Solid parts remain accepted.";
    if (jointMap)
      drawError(
        { ...session, pose: result.pose },
        recall(session),
        report.position,
        report.direction,
      );
    return result.pose;
  } catch (e) {
    $("aimNote").textContent = (e as Error).message;
  }
}
on("aimStart", () => {
  trialAngle = undefined;
  jointMap = false;
  cutMode = false;
  resetRow();
  aiming = !aiming;
  aimChoice.selectedIndex = 0;
  paint();
});
function setTrial(angle?: number) {
  trialAngle = angle;
  paint();
}
aimChoice.onchange = () => setTrial();
on("aimWhole", () => setTrial(wholeAngle));
on("aimBest", () => setTrial());
$("jointError").ontoggle = paint;
$("rollRoom").ontoggle = paint;
$("rollRoom").oninput = (e) => {
  if (
    $("jointError").contains(e.target as Node) ||
    $("markedPanel").contains(e.target as Node)
  ) {
    paint();
    return;
  }
  if (e.target === aimChoice || $("pairPanel").contains(e.target as Node))
    return;
  if (e.target === input("aimAngle") || e.target === input("aimSlider")) {
    typingAngle = e.target === input("aimAngle");
    setTrial((e.target as HTMLInputElement).valueAsNumber);
    typingAngle = false;
  } else {
    resetRow();
    setTrial();
  }
};
on("aimApply", () => {
  if (!aiming || comparing || button("aimApply").hidden) return;
  try {
    const result = cutMode
      ? drawMarked(
          session,
          input("pointLimit").valueAsNumber,
          input("dirLimit").valueAsNumber,
        )
      : trialResult(aimReport());
    if (!result || ("canApply" in result && !result.canApply))
      throw Error("Choose a verified trial.");
    const next = apply(session, { type: "place", change: result.pose });
    previous = session.pose;
    changed(next);
    say(
      (cutMode
        ? "Applied cuts and rolls. Miss "
        : jointMap
          ? "Applied two rolls. Miss "
          : "Applied one rotation. Miss ") +
        asText(result.distance) +
        "″ / " +
        asText(result.degrees) +
        "°. Save to retain it.",
    );
  } catch (e) {
    $("aimNote").textContent = (e as Error).message;
  }
});
function updateTape() {
  drawTape({ ...session, pose: preview?.pose ?? session.pose }, !!preview);
}
$("tape").ontoggle = updateTape;
$("tape").onchange = updateTape;
function paint() {
  const p = preview?.pose ?? session.pose,
    l = session.locks,
    m = build(p);
  const savedEnd = session.outlet ? recall(session) : undefined;
  const aimed = aimPreview();
  if (showRecoverDemo) {
    $("fallSteps").textContent =
      (!savedEnd
        ? "Remember an end first."
        : fixedBy(l, "last")
          ? "Both rolls are held. Test the end limits below."
          : fixedBy(l, "first")
            ? "First elbow held. Try other second settings below."
            : "Compare the exact end with a wider allowance. Blue shows the trial. Pin the first elbow to keep it.") +
      " Saves stay in this tab.";
  } else if (showFallDemo) {
    $("fallSteps").textContent =
      (fixedBy(l, "last")
        ? "Both turns are held. Check the limits below."
        : fixedBy(l, "first")
          ? "The first roll is held. Try another second turn in the teal range, then apply and save."
          : "Pick a teal point below to preview two rolls in blue. Apply and pin the first to keep it while trying the rest.") +
      " Saves stay in this tab.";
  }
  if (showMarksDemo) {
    const result = $("demoResult");
    const facts = $("errorFacts");
    const showing =
      aiming && cutMode && aimed && $<HTMLDetailsElement>("jointError").open;
    result.dataset.state = showing ? facts.dataset.state : "idle";
    result.textContent = showing
      ? facts.textContent
      : !savedEnd
        ? "Remember an end to use the trial."
        : aiming && cutMode && !aimed
          ? $("aimNote").textContent
          : "Choose a preset to compare against the remembered end.";
    for (const id of ["sawOnly", "rollsOnly", "together"]) {
      button(id).disabled = !savedEnd || !!comparing;
      const angle = id === "sawOnly" ? 0 : 0.1;
      button(id).setAttribute(
        "aria-pressed",
        String(
          !!showing &&
            input("firstError").valueAsNumber === angle &&
            input("secondError").valueAsNumber === angle &&
            input("sawError").valueAsNumber ===
              (id === "rollsOnly" ? 0 : 0.012),
        ),
      );
    }
  }
  const canPlace =
    (!demo || showPlaceDemo) &&
    !comparing &&
    !aimed &&
    !preview &&
    l.tail === "free" &&
    !outletPanel.hasChoices();
  button("placePipe").hidden = !canPlace;
  const canRoll =
    (!demo || showRemainder) &&
    !!savedEnd &&
    l.pipe !== "free" &&
    l.last === "free" &&
    l.tail === "free" &&
    !comparing &&
    !aimed &&
    !preview;
  $("rollRemainder").hidden = !canRoll;
  if (canRoll) {
    const { miss, degrees } = remainingError(session);
    $("currentMiss").textContent =
      "Connector held · " +
      asText(m.cut) +
      "″ cut. Current miss " +
      fmt(miss) +
      "″ · " +
      fmt(degrees) +
      "°.";
    $("lastResult").textContent =
      lastTrial?.job === session
        ? lastTrial.note
        : "Only the last elbow can turn. All cuts stay fixed.";
    button("tryLast").disabled = miss <= 1e-10 && degrees <= 1e-8;
  }
  if (showPlaceDemo) {
    $("placeHint").textContent =
      (l.tail !== "free"
        ? "The outlet is held. Save or restart this example."
        : showRemainder
          ? canRoll
            ? button("tryLast").disabled
              ? "The held connector and last roll now reach the remembered end."
              : "Try Solve last roll. Save separately to keep it."
            : fixedBy(l, "last")
              ? "The last elbow is held. Restart for a new trial."
              : picked === "pipe"
                ? "Pin the selected connector, then reload."
                : "Choose the connector suggestion. Place it, then pin it. The first elbow is installed."
          : showNearestDemo
            ? "Try changing the connector or the outlet. Compare the miss at full precision and on a tape. Rolls stay fixed."
            : p.tail === null
              ? "Last bend installed. Try a 7.502″ pipe, then 7″. Compare the miss or see inside the hub."
              : "Outlet placed. Pick the outlet and pin it to hold the new length.") +
      " Changes stay in this tab.";
  }
  button("tryFinish").hidden =
    !!demo ||
    !savedEnd ||
    l.last === "free" ||
    l.tail !== "free" ||
    !!comparing ||
    !!aimed ||
    !!preview;
  button("tryBend").hidden =
    (!!demo && !showChoiceDemo) ||
    !savedEnd ||
    session.pose.trap === null ||
    session.pose.tail === null ||
    !!fixedBy(l, "last") ||
    !!comparing ||
    !!aimed ||
    !!preview;
  button("recall").hidden = button("forget").hidden = !savedEnd;
  button("remember").disabled = aiming || (invalid && !comparing);
  button("remember").textContent =
    (savedEnd ? "Replace" : "Remember") +
    (comparing || goal ? " target" : " current end");
  $("bookmark").textContent = savedEnd
    ? "Remembered · " + xyz(savedEnd.point) + " in"
    : "";
  $("bookmark").title = savedEnd ? "Axis " + xyz(savedEnd.axis) : "";
  $("acceptedOnly").hidden = !comparing;
  $("cutText").textContent = cutSheet(session);
  displayGrades(p);
  updateTape();
  updateRoom();
  describePicked(p);
  $("family").textContent =
    (p.trap !== null ? "Trap + " : "") + p.angle + "° offset";
  $("row-lead").hidden = $("leadInfo").hidden = p.lead === null;
  const trapped = p.trap !== null;
  $("cutHeadingTools").hidden = !trapped;
  $("alignment").hidden = !trapped || !!comparing;
  button("alignSaved").hidden = !savedEnd;
  button("matchAxis").disabled = button("accept").disabled;
  $("narrow").hidden = !trapped || !!comparing || !!fixedBy(l, "trap");
  $("hint").textContent = trapped
    ? "Examples start at the trap outlet. Try 4″ × 14″ to vary the link between two hubs."
    : "Compare bend pairs and cut the straight pipes to reach the same point.";
  $("row-lead").querySelector("span")!.textContent = trapped
    ? "Trap link"
    : "Inlet pipe";
  $("removeLead").hidden = trapped;
  button("removeLead").disabled = !!fixedBy(l, "lead");
  $("leadLength").textContent =
    p.lead === null
      ? ""
      : (trapped ? "Trap link cut " : "Inlet cut ") +
        fmt(inletCut(p)!) +
        " in · " +
        fmt(p.lead) +
        " in showing";
  $("row-tail").hidden = $("tailInfo").hidden = p.tail === null;
  button("removeTail").disabled = l.tail !== "free";
  $("tailLength").textContent =
    p.tail === null
      ? ""
      : "Outlet cut " +
        fmt(m.tailCut!) +
        " in · " +
        fmt(p.tail) +
        " in showing";
  $("family").textContent += preview ? " · Preview" : "";
  $("landing").hidden = $("lineInput").hidden = !!comparing;
  $("lineControl").hidden = !study;
  button("landSaved").hidden = button("rollSaved").hidden = !savedEnd;
  $("continuePin").hidden =
    !!comparing ||
    !parts.some((k) => l[k] === "pin") ||
    l.tail !== "free" ||
    session.pose.tail === null;
  $("compareIntro").hidden = !!comparing;
  $("options").hidden = !comparing;
  $("assembly").inert = !!comparing;
  $("locks").hidden = !!comparing;
  document.querySelector<HTMLElement>(".solve")!.hidden = !!comparing;
  button("compare").disabled = invalid || !!comparing;
  button("resolve").hidden = !!comparing;
  const shortest = Math.min(p.gap, p.tail ?? Infinity, p.lead ?? Infinity);
  $("minimum").textContent =
    fmt(shortest) +
    " in · " +
    (shortest === p.gap
      ? "connector"
      : shortest === p.tail
        ? "outlet"
        : !trapped
          ? "inlet"
          : "trap link");
  $("position").textContent = xyz(m.point);
  $("axis").textContent = xyz(m.axis);
  [m.cut, p.gap, Math.hypot(m.point.x, m.point.y), m.point.z].forEach(
    (v, j) => ($("m" + j).textContent = fmt(v)),
  );
  $("dim").textContent =
    `${p.angle === 45 ? "321 · p. 32 · 1.500" : "324 · p. 33 · 0.500"} in from bend center to socket stop. Each hub adds 0.750 in (p. 10). Connector cut = gap + 1.500 in. Outlet cut = exposed + 0.750 in.${p.trap !== null ? " Rigid 706 X · p. 57 · outlet face 7.34375 in out, 1.750 in up. Trap link cut = exposed + 1.500 in for two hubs." : ""}`;
  $("trapRow").hidden = $("row-trap").hidden = p.trap === null;
  input("hasTrap").checked = p.trap !== null;
  input("hasTrap").disabled =
    !!fixedBy(l, "trap") || (!trapped && p.lead !== null);
  for (const [id] of sliders) {
    const locked = !!fixedBy(
      l,
      id === "roll"
        ? "first"
        : id === "gap"
          ? "pipe"
          : id === "turn"
            ? "last"
            : "trap",
    );
    input(id).disabled = input(id + "Val").disabled = locked;
    input(id).value = input(id + "Val").value = asText(p[id] ?? 0);
  }
  for (const k of parts) {
    const installed = l[k] === "installed";
    $("correct" + k).hidden = !installed;
    for (const [j, state] of ["free", "pin", "installed"].entries()) {
      const b = button(k + j);
      b.setAttribute("aria-pressed", String(l[k] === state));
      b.disabled = installed;
      b.hidden = installed && j !== 2;
    }
  }
  $("held").textContent =
    parts.filter((k) => l[k] !== "free").length + " locked";
  for (const [id, n] of [
    ["b45", 45],
    ["b22", 22.5],
  ] as const) {
    button(id).setAttribute("aria-pressed", String(p.angle === n));
    button(id).disabled = !!fixedBy(l, "first");
  }
  $("ghostLabel").hidden = !previous;
  button("resolve").disabled = invalid || !goal;
  for (const option of Array.from(sweep.options))
    option.disabled =
      option.value !== "auto" && !available(session, option.value as Sweep);
  if (sweep.selectedOptions[0]?.disabled) sweep.value = "auto";
  sweep.hidden = !input("map").checked;
  const turns = study && "coverage" in study;
  const overlay = turns && input("overlay").checked ? otherPair : undefined;
  const activePair = $<HTMLSelectElement>("pairChoice").selectedIndex + 1;
  const wrapChoice = wrapTrial(
    aiming || !!comparing || !!study || fallActive,
    guidePanel.open,
  );
  const fallChoice = fallTrial(
    aiming || !!comparing || !!study || !!wrapChoice,
  );
  if (fallActive && !fallChoice)
    wrapTrial(aiming || !!comparing || !!study, guidePanel.open);
  fallActive = !!fallChoice;
  if (showRecoverDemo) {
    const sampled = $("fallResolution").textContent?.split(". ")[0] || "";
    const matching = !$("fallChart").hidden && input("fallSaved").checked;
    $("recoverSummary").textContent =
      fallChoice && matching
        ? (sampled.startsWith("0 of ")
            ? "Fit between samples"
            : "Checked fit") +
          " · " +
          Number(fallChoice.roll.toFixed(5)) +
          "° / " +
          Number(fallChoice.turn.toFixed(5)) +
          "°. Grid · " +
          sampled +
          "."
        : matching
          ? $("fallStatus").textContent
          : "";
    for (const id of ["recoverExact", "recoverRange"]) {
      button(id).disabled = !savedEnd || button("mapFall").disabled;
      const exact = id === "recoverExact";
      button(id).setAttribute(
        "aria-pressed",
        String(
          matching &&
            input("fallDistance").valueAsNumber === (exact ? 0 : 0.4) &&
            input("fallDegrees").valueAsNumber === (exact ? 0 : 5) &&
            input("fallRate").valueAsNumber === 0.25,
        ),
      );
    }
  }
  const connectorChoice = labConnector?.(
    aiming || !!comparing || !!study || !!fallChoice || !!wrapChoice,
  );
  if (showConnectorDemo) showConnectorGuide(session, connectorChoice);
  const outletTrial = outletPanel.draw(
    (!!demo && !showChoiceDemo) ||
      !!study ||
      !!comparing ||
      aiming ||
      !!fallChoice ||
      !!wrapChoice ||
      !!connectorChoice ||
      !!closeUp,
  );
  if (showChoiceDemo) {
    const open = !$("pendingOutlet").hidden;
    $("glueBend").hidden = !open || l.last !== "pin";
    $("choiceInfo").textContent = open
      ? "The last socket is empty. Preview A or B below. You can save and reload, or record the bend as installed before deciding."
      : fixedBy(l, "last") && m.tailCut !== null
        ? "The elbow stays " +
          (l.last === "installed" ? "installed" : "fixed") +
          ". The outlet cut is " +
          asText(m.tailCut) +
          "″. Save to keep this finish in the tab."
        : !$("tryBend").hidden
          ? "The connector is installed. Compare A and B, choose Pin bend only, then Use bare pin. You can choose the last pipe later."
          : "Restart to try the two original outlets, 7″ and 7½″.";
  }
  const shortTrial =
    outletTrial?.pose ?? connectorChoice ?? fallChoice ?? wrapChoice?.pose;
  const guide = guidePanel.open
    ? drawClock(
        { ...session, pose: p },
        guidePart,
        preview
          ? "Solid preview"
          : aimed || shortTrial
            ? "Accepted solid"
            : "Accepted",
      )
    : undefined;
  if (!view.picking || !picked || picked !== closeUp) closeUp = undefined;
  $("cutReadout").hidden = !closeUp;
  const socket =
    closeUp === "first" || closeUp === "last" || closeUp === "trap";
  $("sockets").hidden = !socket;
  $("cutEnds").hidden = socket;
  if (closeUp === "first" || closeUp === "last" || closeUp === "trap") {
    const data = { ...session, pose: p },
      d = fittingDatums(data, closeUp);
    const xyz = (v: number[]) => v.map(asText).join(", ");
    const describe = (c: typeof d.inlet.connection) =>
      c
        ? (c.pipe === "lead" && p.trap !== null
            ? "Trap link"
            : labels[c.pipe]) +
          " · " +
          asText(c.length) +
          "″ cut"
        : "Open socket";
    $("socketIn").textContent = "In · " + describe(d.inlet.connection);
    $("socketOut").textContent = "Out · " + describe(d.outlet.connection);
    $("socketSize").textContent = d.intersection
      ? "Center to stop " +
        d.dimensions.A +
        "″ · to face " +
        d.dimensions.faceLeg +
        "″"
      : "Inlet axis to outlet stop " +
        d.dimensions.A +
        "″ · rise " +
        d.dimensions.rise +
        "″";
    $("socketPoints").textContent = [
      ...[d.inlet, d.outlet].map((port) =>
        [
          port.port === "inlet" ? "Inlet" : "Outlet",
          "Face (in) " + xyz(port.face),
          "Stop (in) " + xyz(port.stop),
          "Outward " + xyz(port.normal),
        ].join("\n"),
      ),
      d.intersection
        ? "Leg intersection (in) " + xyz(d.intersection)
        : "Rigid trap",
    ].join("\n\n");
    $("sourceHub").textContent =
      "Charlotte · " + d.model + " · pp. 10, " + d.page + " ↗";
    view.showCut(data, d);
    if (focused !== closeUp) view.focusCut(d);
    focused = closeUp;
    $("mapInfo").textContent =
      (preview ? "Preview" : "Accepted") +
      " · " +
      d.model +
      " · " +
      labels[d.part];
    $("ghostLabel").hidden = sweep.hidden = input("map").disabled = true;
    return;
  }
  if (closeUp) {
    const measure = pipeDatums(p, l, closeUp);
    const xyz = (v: typeof m.point) =>
      v
        .toArray()
        .map((n) => asText(n))
        .join(", ");
    $("cutEnds").textContent =
      "Amber · inside hub. Teal · exposed.\nCut ends (in)\n" +
      xyz(measure.cutStart) +
      "\n" +
      xyz(measure.cutEnd);
    view.showCut({ ...session, pose: p }, measure);
    if (focused !== closeUp) view.focusCut(measure);
    focused = closeUp;
    $("mapInfo").textContent =
      (preview ? "Preview" : "Accepted") +
      " · " +
      fmt(measure.length) +
      "″ cut";
    $("ghostLabel").hidden = sweep.hidden = input("map").disabled = true;
    return;
  }
  if (outletTrial?.close) {
    const data = { ...session, pose: outletTrial.pose };
    const measure = pipeDatums(data.pose, l, "tail");
    view.showCut(data, measure);
    view.focusCut(measure);
    focused = "tail";
    $("mapInfo").textContent = "Preview · orange inside hub";
    $("ghostLabel").hidden = sweep.hidden = input("map").disabled = true;
    return;
  }
  const caption = view.show(
    { ...session, pose: p },
    outletTrial?.target ??
      wrapChoice?.target ??
      (aiming || connectorChoice || (fallChoice && input("fallSaved").checked)
        ? savedEnd
        : (comparing ?? goal)),
    shortTrial
      ? shortTrial
      : aiming
        ? aimed
        : turns
          ? undefined
          : comparing
            ? preview && input("ghost").checked
              ? session.pose
              : undefined
            : previous && input("ghost").checked
              ? previous
              : undefined,
    input("map").checked && !comparing && !aiming && !shortTrial,
    sweep.value as Sweep | "auto",
    study && "start" in study ? study : undefined,
    picked,
    overlay ? { pose: overlay.pose, active: activePair } : undefined,
    guide,
    !!shortTrial,
  );
  if (focused) {
    view.preset("keep");
    focused = undefined;
  }
  $("ghostLabel").hidden =
    !!shortTrial || aiming || turns || (comparing ? !preview : !previous);
  input("map").disabled = aiming || !!comparing || !!shortTrial;
  sweep.hidden ||= aiming || !!comparing || !!shortTrial;
  $("mapInfo").textContent = outletTrial
    ? "Blue · outlet preview"
    : view.picking
      ? "Click a part · Drag to orbit"
      : connectorChoice
        ? "Blue · connector trial"
        : fallChoice
          ? "Blue · roll and fall"
          : wrapChoice
            ? "Blue · wrap marks"
            : aiming
              ? aimed
                ? cutMode
                  ? "Blue · cuts and rolls"
                  : jointMap
                    ? "Blue · two-roll trial"
                    : "Blue · one-joint trial"
                : "Remembered end"
              : overlay
                ? "Solid " + activePair + " · Violet " + (3 - activePair)
                : turns
                  ? "Trap heading · fixed landing point"
                  : study
                    ? "start" in study
                      ? "Violet · reachable from A toward B"
                      : "First roll · fixed landing point"
                    : comparing
                      ? "Orange ring · fixed pipe end"
                      : sweep.hidden
                        ? "Drag to orbit · Scroll to zoom"
                        : caption + (fixedBy(l, "last") ? "" : " · Pick a dot");
}
function fill(t: Target) {
  [...t.point, ...t.axis].forEach((x, j) => (input("x" + j).value = asText(x)));
}
function clearOptions() {
  outletPanel.cancel();
  aiming = false;
  picked = undefined;
  study = undefined;
  comparing = undefined;
  preview = undefined;
}
function setTarget(t: Target) {
  clearOptions();
  invalid = false;
  goal = t;
  fill(t);
  say("Target selected. Solve to fit the free section.");
  paint();
}
function changed(next: Session) {
  clearOptions();
  session = next;
  $("alignError").textContent =
    $("landError").textContent =
    $("lineError").textContent =
      "";
  goal = undefined;
  invalid = false;
  fill(build(next.pose));
  $("saved").textContent = "Unsaved";
  say("Choose a target on the map or use a preset.");
  paint();
}
sweep.onchange = paint;
function place(change: Partial<Pose>) {
  try {
    const s = apply(session, { type: "place", change });
    previous = undefined;
    changed(s);
  } catch (e) {
    paint();
    say((e as Error).message, true);
  }
}
for (const [id] of sliders) {
  input(id).oninput = () => place({ [id]: input(id).valueAsNumber });
  input(id + "Val").onchange = () => {
    const val = input(id + "Val").valueAsNumber;
    if (
      !Number.isFinite(val) ||
      val < Number(input(id).min) ||
      val > Number(input(id).max)
    ) {
      paint();
      say("Value outside the control range.", true);
      return;
    }
    place({ [id]: val });
  };
}
for (const k of parts) {
  for (const [j, state] of (["free", "pin", "installed"] as const).entries())
    on(k + j, () => {
      if (
        state === "installed" &&
        !confirm(
          "Record as installed? This fixes the part and upstream geometry. Only an explicit correction can release it.",
        )
      )
        return;
      const next = apply(session, { type: "lock", part: k, state });
      const pending = goal;
      changed(next);
      if (pending) setTarget(pending);
      save();
    });
  on("correct" + k, () => {
    if (confirm("Correct installed record and change it to a removable pin?")) {
      changed(apply(session, { type: "correct", part: k }));
      save();
    }
  });
}
for (const mode of ["iso", "top", "front"]) on(mode, () => view.preset(mode));
for (const id of ["map", "ghost", "overlay"]) input(id).onchange = paint;
on("b45", () => place({ angle: 45 }));
on("b22", () => place({ angle: 22.5 }));
input("hasTrap").onchange = () =>
  place({ trap: input("hasTrap").checked ? 0 : null, lead: null });
on("reset", () => {
  const change: Partial<Pose> = {};
  const l = session.locks;
  if (!fixedBy(l, "trap")) change.trap = null;
  if (!fixedBy(l, "lead")) change.lead = null;
  if (!fixedBy(l, "first")) {
    change.roll = 15;
    change.angle = 45;
  }
  if (!fixedBy(l, "pipe")) change.gap = 3;
  if (!fixedBy(l, "last")) change.turn = 0;
  if (!fixedBy(l, "tail")) change.tail = null;
  place(change);
  view.preset();
});
on("remember", () => {
  try {
    session = remember(session, comparing ?? goal ?? targetAt(session.pose));
    paint();
    save();
  } catch (e) {
    say((e as Error).message, true);
  }
});
let lastTrial: { job: Session; note: string } | undefined;
on("tryLast", () => {
  if ($("rollRemainder").hidden || button("tryLast").disabled) return;
  try {
    const r = lastRoll(session);
    previous = session.pose;
    view.picking = false;
    input("ghost").checked = true;
    lastTrial = {
      job: r.next,
      note:
        "Last roll " +
        asText(session.pose.turn) +
        "° → " +
        asText(r.next.pose.turn) +
        "°. Previous miss " +
        fmt(r.before.miss) +
        "″ · " +
        fmt(r.before.degrees) +
        "°. Check the blue overlay. Save separately.",
    };
    changed(r.next);
    view.preset("cone");
  } catch (e) {
    lastTrial = {
      job: session,
      note:
        (e instanceof Error ? e.message : "No match.") +
        " Kept the held connector and original pose.",
    };
    paint();
  }
});
let openPiece: ReturnType<typeof pieceDialog> | undefined;
on("placePipe", () => {
  if (button("placePipe").hidden) return;
  openPiece ??= pieceDialog(
    () => session,
    (next, part) => {
      previous = session.pose;
      changed(next);
      view.picking = true;
      picked = part;
      closeUp = undefined;
      paint();
      view.preset();
      $("partInspector").closest("aside")!.scrollTop = 0;
      say("Placed. Pin to hold this pipe or save to keep the change.");
    },
  );
  const pipe = picked === "lead" || picked === "pipe" ? picked : "tail";
  openPiece(
    pipe,
    showPlaceDemo && pipe === "tail" && session.pose.tail === null
      ? 7.502
      : undefined,
    showNearestDemo || showRemainder,
  );
});
for (const trigger of ["tryBend", "tryFinish"])
  on(trigger, async () => {
    if (button(trigger).hidden || document.getElementById("bendDialog")) return;
    try {
      const { tryBend } = await import("./bend-dialog");
      if (button(trigger).hidden || document.getElementById("bendDialog"))
        return;
      tryBend(
        () => session,
        (next, pending) => {
          outletPanel.load(pending);
          previous = undefined;
          closeUp = undefined;
          view.picking = true;
          changed(next);
          picked = next.pose.tail === null ? "last" : "tail";
          paint();
          $("partInspector").closest("aside")!.scrollTop = 0;
          say(
            trigger === "tryFinish"
              ? "Outlet fitted. Remembered end unchanged. Save to keep the pipe."
              : next.pose.tail === null
                ? "Elbow pinned. Outlet socket left open. Save to keep this pin."
                : "Elbow pinned and pipe fitted. Save to keep this assembly.",
          );
        },
        trigger === "tryFinish" ? "finish" : "bend",
      );
    } catch (e) {
      say(
        e instanceof Error ? e.message : "Cannot open the current assembly.",
        true,
      );
    }
  });
on("recall", () => showOptions(recall(session)));
on("forget", () => {
  session = forget(session);
  paint();
  save();
});
const stretches = $<HTMLSelectElement>("lineSelect");
const lineRange = input("lineRange"),
  lineValue = input("lineValue");
function pickStation(x: number, typing = false) {
  const active = study;
  if (!active) return;
  const [lo, hi] = active.spans[stretches.selectedIndex];
  function miss(message: string) {
    blockFit();
    $("lineNote").textContent = message + " Last preview retained.";
  }
  if (!Number.isFinite(x) || x < lo - 1e-9 || x > hi + 1e-9)
    return miss("Choose a value in this range.");
  x = Math.max(lo, Math.min(hi, x));
  const angular = "point" in active;
  const point = angular ? active.point : position(active, x);
  const pair = $<HTMLSelectElement>("pairChoice");
  const trial =
    "coverage" in active ? atTrapCut(session, point, active.cut, x) : undefined;
  const idx = Math.max(
    0,
    Math.min(pair.selectedIndex, (trial?.length ?? 1) - 1),
  );
  if (trial) {
    pair.replaceChildren(
      ...trial.map(
        (r, j) =>
          new Option(
            j +
              1 +
              " · " +
              fmt(r.fit!.pose.roll) +
              "° / " +
              fmt(r.fit!.pose.turn) +
              "°",
            String(j),
          ),
      ),
    );
    pair.selectedIndex = idx;
    pair.disabled = trial.length < 2;
  }
  const r = trial
    ? trial[idx]
    : angular
      ? atRoll(session, point, x, active.cut)
      : stationFit(session, active, x);
  if (!r?.fit) return miss(r?.reason ?? "Heading boundary unresolved.");
  otherPair = trial?.[1 - idx]?.fit;
  if (trial) {
    $("overlayLabel").hidden = !otherPair;
    const pairInfo = $("pairFacts");
    if (otherPair) {
      const a = trial[0].fit!,
        b = trial[1].fit!;
      const diff = separation(a.pose, b.pose);
      pairInfo.textContent =
        fmt(diff.centers) +
        "″ between second centers · " +
        fmt(diff.degrees) +
        "° between outlets. " +
        "Shortest exposed ① " +
        fmt(a.margin) +
        "″ ② " +
        fmt(b.margin) +
        "″. Same three cuts.";
    } else
      pairInfo.textContent =
        "One pair at this heading with current locks and cut.";
  }
  lineRange.value = String(x);
  if (!typing)
    lineValue.value =
      lo === hi || x === lo || x === hi ? String(x) : String(+x.toFixed(9));
  $("lineChart").style.setProperty(
    "--station",
    (angular ? (100 * (x + 180)) / 360 : (100 * x) / active.length) + "%",
  );
  $("lineNote").textContent = active.unresolved
    ? "Near a numerical boundary. Coverage unresolved."
    : angular
      ? "−180° to +180° · outlet direction varies."
      : "Violet spans · outlet direction varies.";
  showOptions(targetFrom([...point, ...r.axis]), false, undefined, r.fit);
}
function chooseStretch() {
  if (!study) return;
  const [lo, hi] = study.spans[stretches.selectedIndex];
  for (const el of [lineRange, lineValue]) {
    el.min = String(lo);
    el.max = String(hi);
    el.disabled = lo === hi;
  }
  pickStation((lo + hi) / 2);
}
lineRange.oninput = () => pickStation(lineRange.valueAsNumber);
lineValue.oninput = () => pickStation(lineValue.valueAsNumber, true);
stretches.onchange = chooseStretch;
$<HTMLSelectElement>("pairChoice").onchange = () =>
  pickStation(lineValue.valueAsNumber, true);
function openRanges(line: RangeStudy) {
  study = line;
  const angular = "point" in line;
  const offset = angular ? -180 : 0;
  const width = angular ? 360 : line.length;
  $("gradeNote").hidden = true;
  const turns = "coverage" in line;
  $("pairRow").hidden = !turns;
  if (turns) {
    $("pairChoice").replaceChildren();
    $("gradeNote").hidden = false;
    $("gradeNote").textContent =
      (line.coverage === "held" ? "Trap held" : "Numerical heading range") +
      " · " +
      fmt(line.cut) +
      "″ connector cut.";
  }
  if ("limits" in line && line.limits) {
    $("gradeNote").hidden = false;
    $("gradeNote").textContent =
      cutLimits(line.limits) +
      (line.cut === undefined
        ? ""
        : " Using " + fmt(line.cut) + "″ in this trial.");
  }
  if (!angular && line.geometric) {
    $("gradeNote").hidden = false;
    $("gradeNote").textContent =
      "Before fall filter · " +
      describeSpans(line.geometric) +
      ". Violet meets " +
      line.minimumFall +
      " in/ft on connector and outlet only.";
  }
  const title = turns
    ? "Trap heading · degrees"
    : angular
      ? "First roll · degrees"
      : "Reachable from A · inches";
  document.querySelector("label[for=lineSelect]")!.textContent = title;
  document.querySelector("label[for=lineValue]")!.textContent = turns
    ? "Trap heading"
    : angular
      ? "First roll"
      : "Station";
  $("lineChart").setAttribute("aria-label", title);
  lineRange.setAttribute("aria-label", title);
  $("lineChart").replaceChildren(
    ...line.spans.map(([a, b], index) => {
      const bar = document.createElement("button");
      bar.style.left = (100 * (a - offset)) / width + "%";
      bar.style.width = (100 * (b - a)) / width + "%";
      bar.title =
        "Select " +
        a.toFixed(6) +
        " – " +
        b.toFixed(6) +
        (angular ? "°" : " in");
      bar.setAttribute("aria-label", bar.title);
      bar.onclick = () => {
        stretches.selectedIndex = index;
        chooseStretch();
      };
      return bar;
    }),
  );
  stretches.replaceChildren(
    ...line.spans.map(([a, b], i) => {
      const v = (x: number) => x.toFixed(6);
      return new Option(
        i +
          1 +
          " / " +
          line.spans.length +
          " · " +
          (a === b ? "contact " + v(a) : v(a) + " – " + v(b)),
        String(i),
      );
    }),
  );
  chooseStretch();
  $("options").closest("aside")!.scrollTop = 0;
}
function describeSpans(spans: Segment["spans"]) {
  return spans
    .map(([a, b]) => (a === b ? fmt(a) + "″" : fmt(a) + "–" + fmt(b) + "″"))
    .join(", ");
}
on("fallExample", () => {
  [
    [10, -3, -7.25],
    [10, 3, -7.25],
  ].forEach((row, j) =>
    row.forEach((v, i) => (input("line" + j + i).value = String(v))),
  );
  input("minFall").value = "0.25";
  $("lineError").textContent =
    "Example coordinates loaded. Use 45° bends, no trap or inlet pipe and first roll 0° for the reference result.";
});
on("tryLine", () => {
  const point = (j: number) =>
    [0, 1, 2].map((i) => input("line" + j + i).valueAsNumber);
  try {
    const minimum = input("minFall");
    if (minimum.validity.badInput)
      throw Error("Check minimum fall in inches per foot.");
    const line = segment(
      session,
      point(0),
      point(1),
      minimum.value === "" ? undefined : minimum.valueAsNumber,
    );
    if (!line.spans.length && line.geometric?.length)
      throw Error(
        "Geometric reach · " +
          describeSpans(line.geometric) +
          ". No verified station meets " +
          line.minimumFall +
          " in/ft on both straights." +
          (line.unresolved ? " Numerical boundary unresolved." : ""),
      );
    if (!line.spans.length)
      throw Error(
        line.unresolved
          ? "Numerical boundary unresolved."
          : "No reach along this line for the current first elbow and locks.",
      );
    $("lineError").textContent = "";
    openRanges(line);
  } catch (e) {
    $("lineError").textContent = (e as Error).message;
  }
});
function cutLimits([a, b]: [number, number]) {
  return (
    "Connector cut at this point · " +
    (b - a < 1e-8 ? fmt(a) : fmt(a) + "–" + fmt(b)) +
    "″."
  );
}
function loadEnd(t: Target) {
  [...t.point, ...t.axis].forEach(
    (v, i) => (input("align" + i).value = String(v)),
  );
  $("alignError").textContent = "";
}
type AlignMode = "both" | "freeCut" | "freeLink";
function align(t: Target, cut: number | undefined, mode: AlignMode = "both") {
  const free = mode === "freeCut",
    link = mode === "freeLink";
  const { choices, reason } = free
    ? compareStock(session, t, cut)
    : link
      ? fitStock(session, t, cut!)
      : alignCut(session, t, cut!);
  if (!choices.length) throw Error(reason);
  $("alignError").textContent = "";
  $("alignedTitle").textContent = link
    ? "Keep connector · solve outer lengths"
    : free
      ? "Fixed axis · largest minimum exposure first"
      : "Verified trap headings · fixed cut and axis";
  const drop = $<HTMLSelectElement>("alignedSelect");
  drop.replaceChildren(
    ...choices.map(
      (c, j) =>
        new Option(
          j +
            1 +
            " / " +
            choices.length +
            " · " +
            fmt(c.pose.trap!) +
            (free
              ? "° · cut " +
                c.connectorCut.toFixed(5) +
                "″ · min " +
                c.margin.toFixed(5) +
                "″"
              : "° · roll " + fmt(c.pose.roll) + "°"),
          String(j),
        ),
    ),
  );
  drop.disabled = choices.length === 1;
  function chooseHeading() {
    study = undefined;
    const fit = choices[drop.selectedIndex];
    function describeChange(c: Choice) {
      const stock = $("stockInfo");
      stock.hidden = false;
      stock.classList.toggle("tight", c.margin < 0.125);
      const change = c.leadCut! - inletCut(session.pose)!;
      const delta =
        Math.abs(change) < 1e-9
          ? "unchanged"
          : (change > 0 ? "+" : "−") + Math.abs(change).toFixed(6) + "″";
      stock.textContent =
        "Link cut " +
        c.leadCut!.toFixed(6) +
        "″ (" +
        delta +
        "). Outlet cut " +
        c.tailCut.toFixed(6) +
        "″. " +
        (fixedBy(session.locks, "trap")
          ? "Held heading."
          : "Numerical matches · coverage unresolved.");
    }
    showOptions(t, false, undefined, fit, link ? describeChange : undefined);
    $("aligned").hidden = false;
    $("otherCuts").hidden = free;
    $("otherCuts").onclick = () => {
      try {
        align(t, cut, "freeCut");
      } catch (e) {
        $("optionNote").textContent = (e as Error).message;
      }
    };
    const stock = $("stockInfo");
    stock.hidden = !free && !link;
    if (free) {
      const delta = cut === undefined ? undefined : stockDifference(fit, cut);
      const note =
        delta === undefined
          ? "New connector"
          : Math.abs(delta) < 1e-8
            ? "Stock matches"
            : (delta > 0 ? "+" : "−") +
              Math.abs(delta).toFixed(6) +
              "″ " +
              (delta > 0 ? "spare" : "short");
      stock.classList.toggle(
        "tight",
        fit.margin < 0.125 || (delta ?? 0) < -1e-8,
      );
      stock.textContent =
        note +
        " · " +
        fit.margin.toFixed(6) +
        "″ minimum exposed. " +
        (fixedBy(session.locks, "trap")
          ? "Held heading."
          : "Numerical matches · coverage unresolved.");
    }
    $("cutOrder").textContent =
      (link
        ? "Connector held · Axis "
        : free
          ? "Link held · Axis "
          : "Link and cut held · Axis ") + xyz(t.axis.clone().normalize());
  }
  drop.onchange = chooseHeading;
  chooseHeading();
}
$("alignment").oninput = () => {
  $("alignError").textContent = "";
};
on("alignExample", () => {
  loadEnd(
    targetFrom([
      18.03634348765545, 0, -9.583709716977893, 0.20324158175903426, 0,
      -0.9791286225231524,
    ]),
  );
  input("alignLength").value = "5";
  $("alignError").textContent =
    "Twin example uses 45° elbows and 1″ of trap link showing.";
});
on("alignSaved", () => loadEnd(recall(session)));
function fitEnteredEnd(mode: AlignMode) {
  try {
    const length = input("alignLength");
    if (length.validity.badInput)
      throw Error("Enter a valid connector length.");
    align(
      targetFrom(fields.map((_, i) => input("align" + i).valueAsNumber)),
      length.value === "" ? undefined : length.valueAsNumber,
      mode,
    );
  } catch (e) {
    $("alignError").textContent = (e as Error).message;
  }
}
on("alignTry", () => fitEnteredEnd("both"));
on("findCut", () => fitEnteredEnd("freeCut"));
on("fitStock", () => fitEnteredEnd("freeLink"));
on("matchAxis", () => {
  if (
    !comparing ||
    !study ||
    !("coverage" in study) ||
    button("accept").disabled
  )
    return;
  try {
    loadEnd(comparing);
    input("alignLength").value = String(study.cut);
    $<HTMLDetailsElement>("alignment").open = true;
    align(comparing, study.cut);
  } catch (e) {
    $("lineNote").textContent = (e as Error).message;
  }
});
on("cutExample", () => {
  [7, 18, -8].forEach((v, i) => (input("land" + i).value = String(v)));
  input("looseCut").value = "5";
  $("landError").textContent =
    "Reference uses 45° elbows and 1″ of trap link showing.";
});
on("turnCut", () => {
  try {
    const r = trapCut(
      session,
      [0, 1, 2].map((i) => input("land" + i).valueAsNumber),
      input("looseCut").valueAsNumber,
    );
    if (!r.spans.length)
      throw Error(
        r.coverage === "held"
          ? "No fit at the held heading."
          : "No verified heading for this cut and point.",
      );
    $("landError").textContent = "";
    openRanges(r);
  } catch (e) {
    $("landError").textContent = (e as Error).message;
  }
});
function exploreRolls(point: number[]) {
  try {
    const length = input("looseCut");
    if (length.validity.badInput)
      throw Error("Enter the full connector cut in inches.");
    const result = rollRanges(
      session,
      point,
      length.value === "" ? undefined : length.valueAsNumber,
    );
    if (!result.spans.length && result.limits && result.cut !== undefined) {
      const [lo, hi] = result.limits;
      const diff =
        result.cut < lo
          ? " Short by " + fmt(lo - result.cut) + "″."
          : result.cut > hi
            ? " Long by " + fmt(result.cut - hi) + "″."
            : " Boundary unresolved.";
      throw Error(cutLimits(result.limits) + diff);
    }
    if (!result.spans.length)
      throw Error(
        result.unresolved
          ? "Numerical boundary unresolved."
          : fixedBy(session.locks, "first")
            ? "The held first elbow cannot reach this point with these locks."
            : "No first roll found in this bend family with this inlet.",
      );
    $("landError").textContent = "";
    openRanges(result);
  } catch (e) {
    $("landError").textContent = (e as Error).message;
  }
}
on("rollTry", () =>
  exploreRolls([0, 1, 2].map((i) => input("land" + i).valueAsNumber)),
);
on("rollSaved", () => exploreRolls(recall(session).point.toArray()));
function landHere(point: number[]) {
  const r = land(session, point);
  $("landError").textContent = r.reason ?? "";
  if (!r.fit) return;
  showOptions(targetFrom([...point, ...r.axis]), false, undefined, r.fit);
}
on("landTry", () =>
  landHere([0, 1, 2].map((i) => input("land" + i).valueAsNumber)),
);
on("landSaved", () => {
  const point = recall(session).point.toArray();
  point.forEach((v, i) => (input("land" + i).value = String(v)));
  landHere(point);
});
on("here", () => setTarget(targetAt(session.pose)));
on("longer", () => {
  const p = session.pose;
  setTarget(targetAt({ ...p, gap: p.gap <= 9 ? p.gap + 3 : p.gap - 3 }));
});
on("around", () => {
  const p = session.pose;
  setTarget(targetAt({ ...p, roll: wrap(p.roll + 45) }));
});
fields.forEach(
  (_, j) =>
    (input("x" + j).oninput = () => {
      clearOptions();
      const values = fields.map((_, i) => input("x" + i).valueAsNumber);
      invalid =
        !values.every(Number.isFinite) || Math.hypot(...values.slice(3)) < 1e-9;
      goal = invalid ? undefined : targetFrom(values);
      say(
        invalid
          ? "Supply six values with a nonzero axis."
          : "Target changed. Solve to compare.",
        invalid,
      );
      paint();
    }),
);
on("resolve", () => {
  if (!goal) return;
  const r = solve(session.pose, session.locks, goal);
  if (r.status !== "fit") {
    say(r.reason + " Assembly retained.", true);
    return;
  }
  previous = session.pose;
  changed(apply(session, { type: "place", change: r.pose }));
  say(
    `Geometric match · ${fmt(r.error)} in / ${fmt(r.degrees)}° error.${input("ghost").checked ? " Previous pose in blue." : ""}`,
  );
});
on("removeTail", () => place({ tail: null }));
on("removeLead", () => place({ lead: null }));
input("sliding").onchange = () => {
  if (comparing) showOptions(comparing, input("sliding").checked);
};
type Scan = { report: HeadingReport | Refined | Improved; selected?: Choice };
function explore(t: Target, refineArcs = false) {
  const report = (refineArcs ? refine : headings)(
    session,
    t,
    Number($<HTMLSelectElement>("angleStep").value),
  );
  showOptions(t, true, { report, selected: report.choices[0] });
}
on("narrow", () => {
  $<HTMLSelectElement>("angleStep").value = ".25";
  explore(
    targetFrom([
      14.367642620632566, 5.253319668388047, -1.534670869299984,
      0.7136681737043266, 0.6981283876233945, -0.0573976675126294,
    ]),
  );
});
on("refine", () => {
  if (comparing) explore(comparing, true);
});
on("rotateTray", () => {
  if (!comparing) return;
  if ($("rotation").hidden) explore(comparing);
  else showOptions(comparing, true);
});
$<HTMLSelectElement>("angleStep").onchange = () => {
  if (comparing) explore(comparing);
};
function showOptions(
  t: Target,
  sliding = session.pose.lead !== null,
  scan?: Scan,
  landing?: Choice,
  onStation?: (fit: Choice) => void,
) {
  picked = undefined;
  $("aligned").hidden = true;
  if (!landing) study = undefined;
  $("further").hidden = !!landing;
  const trial = scan?.selected
    ? { ...session, pose: { ...session.pose, trap: scan.selected.pose.trap } }
    : session;
  $("rotationRow").hidden = !!landing || session.pose.trap === null;
  $("rotation").hidden = !scan;
  $("rotateTray").textContent = scan
    ? "Return to original heading"
    : "Explore trap rotation";
  $("rotateTray").setAttribute("aria-expanded", String(!!scan));
  input("sliding").closest("label")!.hidden = !!scan || !!landing;
  $("angleStep").hidden = !scan || scan.report.coverage === "locked";
  function graph(c?: Choice) {
    if (!scan) return;
    const { report } = scan;
    function pick(selected: Choice) {
      showOptions(t, true, { report, selected });
    }
    function tryYaw(yaw: number, angle?: Choice["angle"]) {
      const first = angle ?? c?.angle ?? session.pose.angle;
      const fits = [first, first === 45 ? 22.5 : 45] as const;
      for (const family of fits) {
        const fit = atHeading(session, t, family, yaw);
        if ("pose" in fit) {
          pick(fit);
          return;
        }
      }
      $("yawMiss").textContent =
        !Number.isFinite(yaw) || Math.abs(yaw) > 180
          ? "Enter a heading between −180° and 180°."
          : "Neither pair matched there. Previous view retained.";
      blockFit();
    }
    function optimize() {
      if (!("refinement" in report)) return;
      const next = improve(session, t, report);
      showOptions(t, true, { report: next, selected: next.choices[0] });
    }
    drawHeadings(report, c, pick, tryYaw, optimize);
  }
  if (scan && !scan.selected) graph();
  const previousAngle =
    scan?.selected?.angle ?? preview?.angle ?? session.pose.angle;
  input("sliding").checked = sliding;
  const trapped = trial.pose.trap !== null;
  const parallel =
    frame(landing?.pose.trap ?? trial.pose.trap).i.distanceTo(
      t.axis.clone().normalize(),
    ) <= 1e-10;
  $("travel").querySelector("label")!.textContent = trapped
    ? "Exposed trap link (in)"
    : "Exposed inlet (in)";
  $("endsLabel").textContent = trapped
    ? "Solve trap link and outlet"
    : parallel
      ? "Slide bends between fixed ends"
      : "Solve both end cuts";
  $("travel").hidden = true;
  comparing = t;
  preview = undefined;
  const options = landing
    ? [landing]
    : sliding
      ? ([45, 22.5] as const).map((a) => fitEnds(trial, t, a))
      : compare(session, t);
  const container = $("choices");
  container.replaceChildren();
  $("point-label").textContent = "XYZ  " + xyz(t.point);
  $("cutOrder").textContent =
    (trapped
      ? "Trap link + connector + outlet"
      : sliding || session.pose.lead !== null
        ? "Inlet + connector + outlet"
        : "Connector + outlet") +
    (trial.pose.trap === null
      ? ""
      : " · trap held at " + fmt(trial.pose.trap) + "°");
  if (landing)
    $("cutOrder").textContent =
      (study && "coverage" in study
        ? "Link and cut held"
        : study && "point" in study
          ? "Inlet held"
          : "First elbow held") +
      " · Direction free · Result axis " +
      xyz(t.axis);
  function describe(b: HTMLButtonElement, c: Choice) {
    b.querySelector(".cuts")!.textContent =
      "Cut  " +
      (c.leadCut === undefined ? "" : fmt(c.leadCut) + "″ + ") +
      fmt(c.connectorCut) +
      "″ + " +
      fmt(c.tailCut) +
      "″";
    b.querySelector(".lengths")!.textContent =
      "Showing " +
      (c.pose.lead === null ? "" : fmt(c.pose.lead) + "″ + ") +
      fmt(c.pose.gap) +
      "″ + " +
      fmt(c.pose.tail!) +
      "″ · Min " +
      fmt(c.margin) +
      "″";
    const rolls = b.querySelector(".rolls");
    if (rolls)
      rolls.textContent =
        "First roll " +
        fmt(c.pose.roll) +
        "° · Second " +
        fmt(c.pose.turn) +
        "°";
  }
  function choose(c: Choice, typing = false) {
    picked = undefined;
    button("accept").disabled = false;
    const active = button(c.angle === 45 ? "opt45" : "opt22");
    active.onclick = landing ? null : () => choose(c);
    describe(active, c);
    $("travel").hidden = !c.interval;
    if (c.interval) {
      button("center").textContent = parallel ? "Balance" : "Maximize minimum";
      const [lo, hi] = c.interval;
      $("travel").hidden = false;
      const slider = input("station"),
        number = input("stationNumber");
      slider.min = number.min = String(lo);
      slider.max = number.max = String(hi);
      slider.value = String(c.pose.lead);
      if (!typing) number.value = String(Number(c.pose.lead!.toFixed(9)));
      slider.disabled = number.disabled = button("center").disabled = lo === hi;
      $("travelRange").textContent =
        lo === hi
          ? "Fixed at " + asText(lo) + " in"
          : asText(lo) + "–" + asText(hi) + " in";
      function move(x?: number, typing = false) {
        const result = landing
          ? moveLink(session, t, c, x)
          : fitEnds(trial, t, c.angle, x);
        if ("reason" in result) {
          blockFit();
          $("optionNote").textContent = result.reason;
          return;
        }
        choose(result, typing);
      }
      slider.oninput = () => move(slider.valueAsNumber);
      number.oninput = () => move(number.valueAsNumber, true);
      button("center").onclick = () => move();
    }
    preview = c;
    onStation?.(c);
    const available = availablePins(session, c.pose);
    const selected = pinPart.value as Part;
    pinPart.replaceChildren(
      ...available.map(
        (k) =>
          new Option(
            k === "lead" && c.pose.trap !== null ? "Trap link" : labels[k],
            k,
          ),
      ),
    );
    if (available.includes(selected)) pinPart.value = selected;
    else if (available.includes("first")) pinPart.value = "first";
    $("keepFit").hidden = button("adopt").disabled = available.length === 0;
    describePin();
    graph(c);
    container
      .querySelectorAll("button")
      .forEach((b) =>
        b.setAttribute(
          "aria-pressed",
          String(b.dataset.angle === String(c.angle)),
        ),
      );
    $("optionNote").textContent =
      (c.margin < 0.125
        ? "Under ⅛″ exposed. Check clearance and assembly access. "
        : "") +
      "Preview only · " +
      fmt(c.error) +
      " in / " +
      fmt(c.degrees) +
      "° miss. Save and export use the accepted assembly.";
    paint();
  }
  for (const o of options) {
    const b = document.createElement("button");
    b.dataset.angle = String(o.angle);
    b.className = "option";
    b.id = o.angle === 45 ? "opt45" : "opt22";
    container.append(b);
    const head = document.createElement("strong");
    head.textContent = "2 × " + o.angle + "°";
    b.append(head);
    const info = document.createElement("small");
    if ("reason" in o) {
      b.disabled = true;
      info.textContent = o.reason;
    } else {
      b.onclick = () => choose(o);
      info.className = "cuts";
      const sub = document.createElement("small");
      sub.className = "lengths";
      if (landing || (!parallel && sliding)) {
        const rolls = document.createElement("small");
        rolls.className = "rolls";
        b.append(rolls);
      }
      b.append(sub, info);
      describe(b, o);
    }
    b.append(info);
  }
  const first =
    options.find(
      (o): o is Choice => "pose" in o && o.angle === previousAngle,
    ) ?? options.find((o): o is Choice => "pose" in o);
  blockFit();
  if (first) choose(first);
  else {
    $("optionNote").textContent = scan
      ? scan.report.coverage === "locked"
        ? "No match at the locked heading. Assembly retained."
        : "No tested fit. Unchecked headings remain unresolved."
      : "No match with this inlet and current locks. Assembly retained.";
    paint();
  }
  if (!scan && !study) $("options").closest("aside")!.scrollTop = 0;
}
function exampleTarget(data: number[]) {
  const t = targetFrom(data);
  if (session.pose.trap === null) return t;
  const { i, start, zero, side } = frame(session.pose.trap, 0);
  const world = (v: Target["axis"]) =>
    zero
      .clone()
      .multiplyScalar(v.x)
      .addScaledVector(side, v.y)
      .addScaledVector(i, -v.z);
  return { point: start.add(world(t.point)), axis: world(t.axis) };
}
on("corner", () => showOptions(exampleTarget([12, 0, -12, 1, 0, 0]), true));
on("rolled", () => {
  // Only the observed point and direction enter this inverse problem.
  showOptions(
    exampleTarget([
      2.321947296724256, 5.526366348432658, -18.15057268303061,
      -0.12317351595567788, 0.5062360065955823, -0.8535533905932738,
    ]),
    true,
  );
});
on("example", () => {
  const target = exampleTarget(
    session.pose.trap === null ? [4, 0, -14, 0, 0, -1] : [0, 4, -14, 0, 0, -1],
  );
  showOptions(target);
});
on("compare", () => showOptions(goal ?? targetAt(session.pose)));
on("further", () => {
  if (!comparing) return;
  const { point, axis } = comparing;
  const next = {
    point: point.clone().addScaledVector(axis.clone().normalize(), 1),
    axis,
  };
  if (!$("rotation").hidden) explore(next, !$("rangeDetails").hidden);
  else showOptions(next, input("sliding").checked);
});
on("cancel", () => {
  clearOptions();
  paint();
  say("Preview closed. Assembly retained.");
});
on("continuePin", () => showOptions(targetAt(session.pose), false));
on("adopt", () => {
  if (
    !preview ||
    !comparing ||
    button("accept").disabled ||
    button("adopt").disabled
  )
    return;
  try {
    const part = pinPart.value as Part;
    const next = adopt(session, preview.pose, part);
    previous = session.pose;
    changed(next);
    $("keepFit").removeAttribute("open");
    say(labels[part] + " pinned. Earlier pieces are held in place.");
    save();
  } catch (e) {
    $("optionNote").textContent = (e as Error).message;
  }
});
on("accept", () => {
  if (!preview || button("accept").disabled) return;
  const choice = preview;
  previous = session.pose;
  changed(apply(session, { type: "place", change: choice.pose }));
  say("Applied " + choice.angle + "° pair. Save to keep the outlet cut.");
});
function save() {
  if (damaged) return say("Storage unavailable. Export a copy instead.", true);
  try {
    storage().setItem(storageKey, JSON.stringify(outletPanel.file()));
    $("saved").textContent = demo ? "Tab saved" : "Saved locally";
  } catch {
    say("Save failed. Export a copy instead.", true);
  }
}
on("save", save);
on("open", () => input("import").click());
let lastRead = 0;
input("import").onchange = async () => {
  const file = input("import").files?.[0];
  input("import").value = "";
  if (!file) return;
  const request = ++lastRead,
    original = session;
  try {
    if (file.size > 100000)
      throw Error("Choose a Reach assembly JSON file under 100 kB.");
    const copy = await file.text();
    if (request !== lastRead || original !== session) return;
    const next = restore(session, copy);
    if (
      !confirm(
        "Open this assembly in place of the current one? Your saved copy remains until you save again.",
      )
    )
      return;
    previous = undefined;
    if (!demo || showChoiceDemo) outletPanel.load(copy);
    changed(next);
    view.preset();
  } catch (e) {
    if (request === lastRead && original === session)
      say((e as Error).message, true);
  }
};
on("export", () =>
  download(
    demo ? "reach-demo.json" : "reach.json",
    JSON.stringify(outletPanel.file(), null, 2),
    "application/json",
  ),
);
function outputWrap(print: boolean) {
  const note = $("printNote");
  try {
    const svg = wrapSheet(
      session,
      circumference("wrapFirst"),
      circumference("wrapLast"),
    );
    note.textContent = "Accepted only. Print at 100% and verify the 2″ scale.";
    if (!print)
      return download("reach-wraps.svg", svg, "image/svg+xml;charset=utf-8");
    document.getElementById("printSheet")?.remove();
    const sheet = document.createElement("div");
    sheet.id = "printSheet";
    sheet.innerHTML = svg;
    document.body.appendChild(sheet);
    window.addEventListener("afterprint", () => sheet.remove(), { once: true });
    window.print();
  } catch (e) {
    note.textContent = (e as Error).message;
  }
}
on("printWrap", () => outputWrap(true));
on("getWrap", () => outputWrap(false));
on("downloadCuts", () =>
  download("reach-cuts.txt", cutSheet(session), "text/plain;charset=utf-8"),
);
function download(name: string, text: string, type: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
if (showPlaceDemo) {
  if (!restoredSession)
    session = read(
      JSON.stringify(
        showRemainder
          ? remainder.start
          : showNearestDemo
            ? singlePiece.start
            : fixedLab,
      ),
    );
  $("placeHere").append($("placePipe"));
  if (showRemainder) {
    $("placeHere").prepend($("rollRemainder"));
    $("placePipe").textContent = "Compare single cuts";
  }
  if (showNearestDemo) $("placePipe").textContent = "Compare single cuts";
  input("map").checked = false;
  on("resetPlace", () => {
    if (!confirm("Discard this tab’s example and restore the original job?"))
      return;
    storage().removeItem(storageKey);
    location.reload();
  });
} else if (showChoiceDemo) {
  if (!restoredSession) session = chooseDemo();
  $("tryHere").append($("tryBend"));
  $("tryBend").textContent = "Compare ends and pin the bend";
  on("restartChoice", () => {
    if (
      !confirm(
        "Restart this tab’s example? This clears only its trial and saved choice.",
      )
    )
      return;
    storage().removeItem(storageKey);
    location.reload();
  });
  on("glueBend", () => button("last2").click());
  input("map").checked = false;
} else if (showConnectorDemo && !restoredSession) session = connectorDemo();
else if (showRecoverDemo && !restoredSession) session = recoverDemo();
else if (showFallDemo && !restoredSession) session = fallDemo();
else if (showMarksDemo && !restoredSession) session = marksDemo();
else if (demo && !restoredSession)
  session = apply(session, { type: "place", change: { trap: 0, lead: 1 } });
fill(build(session.pose));
paint();
say("Choose a target on the map or use a preset.");
if (showConnectorDemo) {
  connectGuide(
    () => session,
    () => {
      previous = undefined;
      changed(connectorDemo());
      save();
      view.preset("top");
    },
  );
  view.preset("top");
} else if (showRecoverDemo) {
  const preset = (exact: boolean) => {
    if (!session.outlet || button("mapFall").disabled) return;
    $<HTMLDetailsElement>("fall").open = true;
    input("fallSaved").checked = true;
    input("fallRate").value = "0.25";
    input("fallDistance").value = exact ? "0" : "0.4";
    input("fallDegrees").value = exact ? "0" : "5";
    button("mapFall").click();
    if ($("fallChart").hidden || fixedBy(session.locks, "first")) return;
    if (exact) {
      if (!$("tryCenter").hidden) button("tryCenter").click();
    } else {
      button("boundFall").click();
      if (!$("coverageChoices").hidden) button("coverageMid").click();
    }
  };
  on("recoverExact", () => preset(true));
  on("recoverRange", () => preset(false));
  preset(!restoredSession);
  view.preset();
} else if (showFallDemo) {
  $<HTMLDetailsElement>("fall").open = true;
  button("mapFall").click();
  view.preset();
} else if (showMarksDemo) {
  const preset = (angle: number, error: number) => {
    if (!session.outlet || comparing) return;
    input("firstError").value = String(angle);
    input("secondError").value = String(angle);
    input("sawError").value = String(error);
    $<HTMLDetailsElement>("rollRoom").open = true;
    $<HTMLDetailsElement>("jointError").open = true;
    aiming = true;
    mode(false, true);
  };
  on("sawOnly", () => preset(0, 0.012));
  on("rollsOnly", () => preset(0.1, 0));
  on("together", () => preset(0.1, 0.012));
  if (!restoredSession) preset(0.1, 0.012);
  view.preset("pair");
} else if (showChoiceDemo || showPlaceDemo) {
  view.preset("cone");
} else if (demo) {
  button("cutExample").click();
  $("landError").textContent = "";
  if (!restoredSession) {
    const line = trapCut(session, [7, 18, -8], 5);
    openRanges(line);
    pickStation(65);
    view.preset("pair");
  }
}
