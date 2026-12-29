import tapeExample from "../../examples/exit-marks.json";
import { markPanel } from "./exit-mark-panel";
import { useExitMarks } from "./exit-marks";
import swapCase from "../../examples/exit-families.json";
import { exitFamilies, useExitFamily } from "./exit-families";
import example from "../../examples/fixed-exit.json";
import { useFixedExit } from "./fixed-exit";
import { targetFrom } from "./solve";
import {
  openLabCopy,
  fixedSummary,
  exportPlacement,
  partLabel,
} from "./outlet-handoff";
import {
  build,
  DEPTH,
  fixedBy,
  leg,
  RAD,
  parts,
  LINK,
  type Part,
} from "./model";
import { fresh, read, apply, KEY } from "./session";
import { envelope, heldBearings, remainingCircle } from "./envelope";
import { withInlet, useInletCut } from "./inlet-cuts";
import {
  cutPanel,
  acceptedCut,
  validLength,
  type Link,
} from "./outlet-cut-panel";
import { useOutletCut } from "./outlet-cuts";
import { sectionView, turnDial } from "./volume-section";
import { outletGuide } from "./outlet-guide";
import { View } from "./view";
import { suggest, reading } from "./cut-plot";
import "./reach.css";
import "./volume.css";

const demo = new URLSearchParams(location.search).get("demo");
const tapeDemo = demo === "tape";
let requested: number[] | undefined;
const swap = demo === "swap",
  directed = demo === "axis" || swap || tapeDemo;
const key = "dwv.reach.v1.demo." + (directed ? demo : "volume");
const twin = (tapeDemo ? tapeExample : swap ? swapCase : example).commands[1]
  .target!;
let both = swap;
let requireAxis = directed;
let axis = directed ? twin.slice(3) : [1, 0, 0];
let previewAxis: number[] | undefined;
function initial(angle: 45 | 22.5 = 45) {
  const s = apply(fresh(), {
    type: "place",
    change: {
      trap: swap ? 23 : 0,
      lead: swap ? 6.5 : 1,
      gap: swap ? 8 : 2.75,
      angle,
      roll: 15,
      turn: 0,
    },
  });
  const xyz =
    angle === 45
      ? [16.5, 2, -4.5]
      : build({ ...s.pose, roll: 24, turn: 110, trap: 9 }).point.toArray();
  return { s, xyz, copied: false };
}
function restore() {
  try {
    const data = JSON.parse(sessionStorage.getItem(key) ?? "null");
    if (
      data &&
      data.s?.pose?.trap != null &&
      Array.isArray(data.xyz) &&
      data.xyz.length === 3 &&
      data.xyz.every(Number.isFinite)
    ) {
      requireAxis = data.requireAxis === true;
      both = data.both === true;
      if (
        Array.isArray(data.requested) &&
        data.requested.length === 6 &&
        data.requested.every(Number.isFinite)
      )
        requested = data.requested;
      if (
        Array.isArray(data.axis) &&
        data.axis.length === 3 &&
        data.axis.every(Number.isFinite)
      )
        axis = data.axis;
      return {
        s: read(JSON.stringify(data.s)),
        xyz: data.xyz as number[],
        copied: data.copied === true,
      };
    }
  } catch {}
  return directed ? { ...initial(22.5), xyz: twin.slice(0, 3) } : initial();
}
let { s, xyz, copied } = restore();
let rank = 0;
const el = (id: string) => document.getElementById(id)!;
const field = (id: string) => el(id) as HTMLInputElement;
const button = (id: string) => el(id) as HTMLButtonElement;
const fmt = (n: number) => Number(n.toFixed(4));
const triple = (v: number[]) => v.map(fmt).join("   ");
document.title = directed
  ? "Reach · Fixed outlet"
  : "Reach · One point, four paths";
document.body.className = "volume";
el("app").innerHTML = `<header>
<div class="brand"><svg viewBox="0 0 36 36" width="34" height="34" aria-hidden="true"><rect width="36" height="36" rx="10" fill="#007975"/><path d="M10 6v8l16 8v8" stroke="white" stroke-width="5" fill="none"/></svg> Reach <span>Outlet explorer</span></div>
<div class="tools"><button id="restart">Reset demo</button><a href="./" id="returnLab">Return to lab</a></div></header>
<main><section class="stage">
<div id="viewport" aria-label="Drag to orbit the assembly, scroll to zoom"></div>
<div class="float top"><div><div class="kicker">2 IN · ABS · 706 X TRAP</div><h1 id="title"></h1></div>
<div class="switch views"><button id="iso">Iso</button><button id="front">Front</button><button id="top">Top</button></div></div>
<div class="float lower"><span id="legend"></span><label><input id="reachWire" type="checkbox">3D reach</label><label><input id="ghost" type="checkbox" checked>Show accepted</label></div>
<div class="metrics">${["Heading", "First roll", "Second roll", "Pipe cut"].map((t, i) => "<div><small>" + t + '</small><strong id="vm' + i + '"></strong></div>').join("")}</div></section>
<aside>
<div class="block">
 <div class="row"><h2>Outlet point</h2><div class="switch"><button id="pair45">2 × 45°</button><button id="pair22">2 × 22.5°</button></div></div>
 <div id="xyz">${["X", "Y", "Z"].map((k, i) => "<label>" + k + '<input type="number" step="any" id="v' + i + '"></label>').join("")}</div>
 <label class="modeAxis"><input type="checkbox" id="requireAxis"> Match outgoing direction</label>
 <div id="axisPane">
 <div id="axisInputs">${["X", "Y", "Z"].map((k, i) => "<label>Axis " + k + '<input type="number" step="any" id="axis' + i + '"></label>').join("")}</div>
 <p id="endType"></p>
 <small>Both upstream cuts can change unless held. Direction is normalized. Lengths in inches.</small>
 <label class="modeAxis"><input type="checkbox" id="bothPairs"> Compare 22.5° and 45° pairs</label>
 <div id="pairStats"></div><a id="swapDemo" href="?demo=swap" target="_blank" rel="noopener">Try a two-family example</a>
 <label id="compareAxis"><input type="checkbox" id="altFit" checked> <span id="otherPath">Overlay other path in purple</span></label>
 </div>
 <div id="freePane">
 <label class="bearing">Bearing <input id="bearing" type="range" min="-180" max="180" step=".1"><output id="bearingText"></output></label>
 <div id="branches"></div>
 <div id="swing"><label>Second roll (°) <input type="number" min="-180" max="180" step="any" id="swingValue"></label><button id="turnTo">Preview roll</button></div>
 <div id="section"></div>
 <div id="wireCaption"></div>
 <div id="radius"></div>
 <small id="hint"></small></div>
</div>
<div class="block" id="cutPanel"></div>
<div class="block" id="routes">
 <div class="row"><h2 id="count"></h2><button class="plain" id="accepted">Use accepted end</button></div>
 <div id="paths"></div>
 <div id="direction"></div><div id="spare"></div>
 <div id="tapeTrial"></div>
 <div class="actions" id="exactActions"><button id="apply">Apply</button><button id="pinTrap">Pin trap</button><button id="pinLead">Pin inlet</button><button id="pinFirst">Pin first elbow</button><button id="pinPipe">Pin connector</button></div>
 <div id="originalAim"><p id="landed"></p><button id="requestedPoint">Check original target</button></div>
 <div id="feedback" role="status"></div>
 <div id="locks"></div>
</div>
<div class="block">
 <div class="row"><h2>Accepted assembly</h2><span id="origin"></span></div>
 <p id="savedParts"></p>
 <div id="exchange"><button id="exportFit">Export accepted</button><button id="importLab">Copy saved lab job</button></div>
 <small id="exchangeNote" role="status">Use Open in the lab to load the exported file. The saved job stays unchanged.</small>
</div>
<div class="block"><strong>Displayed dimensions</strong>
<p id="parts"></p>
<small>Nominal geometry. With direction unchecked the outlet can turn freely. Check fall, clearance and local rules separately. This demo saves in this tab.</small></div>
</aside></main>`;
const view = new View(
  el("viewport"),
  () => {},
  () => {},
);
if (directed) field("ghost").checked = false;
const fields = [0, 1, 2].map((i) => field("v" + i));
const directions = [0, 1, 2].map((i) => field("axis" + i));
function validAxis() {
  return (
    Number.isFinite(Math.hypot(...axis) ** 2) && Math.hypot(...axis) > 1e-10
  );
}
function aim() {
  return targetFrom([...xyz, ...axis]);
}
function warn(message: string) {
  el("feedback").textContent = message;
}
function save() {
  try {
    sessionStorage.setItem(
      key,
      JSON.stringify({ s, xyz, copied, requireAxis, axis, both, requested }),
    );
  } catch {
    warn("Session storage unavailable. Keep this tab open.");
  }
}
let pending: number | null = null;
let link: Link = "pipe";
const refreshCut = cutPanel(el("cutPanel"), (n, k) => {
  if (k) link = k;
  pending = n;
  rank = 0;
  warn("");
  update(false);
});
function trialSession() {
  if (
    pending === null ||
    !validLength(pending, link) ||
    pending === acceptedCut(s, link)
  )
    return s;
  return link === "lead"
    ? withInlet(s, pending)
    : apply(s, { type: "place", change: { gap: pending - 2 * DEPTH } });
}
const tape = markPanel(
  el("tapeTrial"),
  () => {
    warn("");
    update(false);
  },
  (limits, pin) => {
    if (!requireAxis || !tape.active.checked) return;
    const result = useExitMarks(
      s,
      aim(),
      rank + 1,
      limits,
      pin ? "pipe" : undefined,
      both,
    );
    requested = [...xyz, ...axis];
    s = result;
    const m = build(s.pose);
    xyz = m.point.toArray();
    axis = m.axis.toArray();
    pending = null;
    tape.reset();
    rank = acceptedRank();
    warn("Accepted measured marks. XYZ now shows the actual end.");
    save();
    update();
  },
);
tape.reset(tapeDemo && !requested);
el("requestedPoint").onclick = () => {
  if (!requested) return;
  requireAxis = true;
  axis = requested.slice(3);
  pending = null;
  tape.reset();
  target(requested.slice(0, 3));
};
function update(setFields = true) {
  if (setFields) fields.forEach((f, i) => suggest(f, xyz[i]));
  const valid = xyz.every(Number.isFinite);
  if (setFields) directions.forEach((f, i) => suggest(f, axis[i]));
  field("requireAxis").checked = requireAxis;
  el("axisPane").hidden = !requireAxis;
  el("freePane").hidden = requireAxis;
  el("cutPanel").hidden = requireAxis;
  el("endType").textContent =
    s.pose.tail === null
      ? "Target at outlet face · no tail"
      : "Fixed outlet pipe · " + fmt(s.pose.tail + DEPTH) + "″ cut";
  const cutValid = requireAxis || refreshCut(s, xyz, pending, link);
  const trial = trialSession(),
    p = trial.pose;
  const data = envelope(trial, valid ? xyz : build(p).point.toArray());
  const familyReport =
    requireAxis &&
    valid &&
    validAxis() &&
    Number.isFinite(Math.hypot(...xyz)) &&
    Math.hypot(...xyz) < 1e100
      ? exitFamilies(s, aim(), both)
      : undefined;
  const matches = familyReport?.choices ?? [];
  field("bothPairs").checked = both;
  el("swapDemo").hidden = swap;
  el("pairStats").textContent =
    both && familyReport
      ? familyReport.summary
          .map(
            (g) =>
              g.angle +
              "° · " +
              (g.blockedBy
                ? "held by " + partLabel[g.blockedBy]
                : g.paths + " path" + (g.paths === 1 ? "" : "s")),
          )
          .join("    ")
      : "";
  el("pair45").parentElement!.hidden = requireAxis;

  const rows = requireAxis
    ? matches.map((m) => ({
        pose: m.pose,
        axis: build(m.pose).axis.toArray(),
        miss: m.error,
      }))
    : valid && cutValid
      ? data.options
      : [];
  el("compareAxis").hidden = matches.length < 2;
  if (rank >= rows.length) rank = 0;
  const selected = rows[rank];
  const measuring = requireAxis && tape.active.checked;
  const measured = tape.render(
    s,
    selected && requireAxis ? aim() : null,
    rank,
    both,
  );
  const pose = measured?.pose ?? selected?.pose ?? s.pose;
  el("exactActions").hidden = measuring;
  el("originalAim").hidden = !requested;
  if (requested)
    el("landed").textContent =
      "Original XYZ " +
      triple(requested.slice(0, 3)) +
      " · accepted miss " +
      fmt(build(s.pose).point.distanceTo(targetFrom(requested).point)) +
      "″";
  if (measuring) el("compareAxis").hidden = true;
  previewAxis = selected?.axis;
  const other = matches.findIndex((m) => m.pose.angle !== pose.angle);
  const altIndex =
    other >= 0 ? other : (rank + 1) % Math.max(1, matches.length);
  el("otherPath").textContent = "Overlay path " + (altIndex + 1) + " in purple";
  el("spare").textContent = "";

  const section = sectionView(p, valid ? xyz : build(p).point.toArray());
  const held = !!fixedBy(s.locks, "trap"),
    first = !!fixedBy(s.locks, "first");
  const fullyHeld = !!fixedBy(s.locks, "last");
  const circle =
    first && !fixedBy(s.locks, "last") ? remainingCircle(trial) : null;
  const dial = circle ? turnDial(pose.turn, circle.radius, p.turn) : null;
  field("bearing").parentElement!.hidden = held;
  el("swing").hidden = !circle;
  if (circle) suggest(field("swingValue"), pose.turn);
  el("branches").replaceChildren();
  if (held && !first && valid) {
    const bearings = heldBearings(trial, section.radius, xyz[2]);
    for (const b of bearings) {
      const btn = document.createElement("button");
      btn.textContent = "Bearing " + fmt(b.bearing) + "°";
      btn.setAttribute(
        "aria-pressed",
        String(Math.hypot(b.point[0] - xyz[0], b.point[1] - xyz[1]) < 1e-7),
      );
      btn.onclick = () => target(b.point);
      el("branches").append(btn);
    }
  }
  el("section").hidden = fullyHeld;
  el("reachWire").parentElement!.hidden = fullyHeld || requireAxis;
  el("section").innerHTML = dial?.svg ?? section.svg;
  const chart = el("section").querySelector("svg")!;
  chart.onclick = (e) => {
    const transform = chart.getScreenCTM();
    if (!transform) return;
    const xy = new DOMPoint(e.clientX, e.clientY).matrixTransform(
      transform.inverse(),
    );
    if (dial && circle) {
      const angle = dial.pick(xy.x, xy.y);
      if (angle !== null) target(circle.point(angle));
      return;
    }
    const point = section.pick(xy.x, xy.y);
    if (held && !first) {
      const bearings = heldBearings(
        trial,
        Math.hypot(point[0], point[1]),
        point[2],
      );
      const distance = (v: number[]) =>
        Math.hypot(point[0] - v[0], point[1] - v[1]);
      bearings.sort((a, b) => distance(a.point) - distance(b.point));
      if (bearings.length) return target(bearings[0].point);
    }
    target(point);
  };
  field("bearing").disabled = !valid;
  field("bearing").value = String(section.bearing);
  el("bearingText").textContent = Number(section.bearing.toFixed(2)) + "°";
  el("radius").textContent =
    valid && section.at
      ? "At Z " +
        fmt(xyz[2]) +
        "″ · radius " +
        fmt(section.at[0]) +
        "–" +
        fmt(section.at[1]) +
        "″"
      : "Select an elevation inside the section.";
  if (circle)
    el("radius").textContent = selected
      ? "Sweep around the fixed connector"
      : "Dial shows accepted turn. Target missed.";
  el("hint").textContent = circle
    ? "Tap the dial or enter a roll from −180° to 180°. Only the second elbow moves."
    : held
      ? "Pick a radius and height in teal. Choose a bearing on either side of the pinned trap."
      : "Pick a point in the teal section, then turn the bearing. Coordinates in inches.";
  if (fullyHeld) {
    el("radius").textContent =
      "Outlet fixed at " + triple(build(s.pose).point.toArray()) + "″";
    el("hint").textContent =
      "All joints held. Use the accepted end to return to the fixed point.";
  }
  el("count").textContent =
    rows.length +
    " path" +
    (rows.length === 1 ? "" : "s") +
    (requireAxis ? " to this end" : " to this point");
  el("paths").replaceChildren();
  if (!rows.length)
    el("paths").textContent = !valid
      ? "Enter three finite coordinates."
      : requireAxis
        ? !validAxis()
          ? "Enter a nonzero direction."
          : held
            ? "No verified match with the held parts."
            : "No verified match at these dimensions."
        : fullyHeld
          ? "This assembly has a fixed end."
          : !cutValid
            ? "Enter a valid length."
            : data.status === "outside"
              ? circle
                ? "Outside the outlet circle. Pick a roll on the dial."
                : "Outside the free envelope. Pick inside the teal section."
              : data.status === "held"
                ? "Pinned parts prevent this fit. Try the accepted end."
                : "No verified placement at this precision.";
  for (const [i, row] of rows.entries()) {
    const b = document.createElement("button");
    b.setAttribute("aria-pressed", String(i === rank));
    b.innerHTML =
      "<b>" +
      (i + 1) +
      "</b><span>" +
      (requireAxis && both ? row.pose.angle + "° · " : "Trap ") +
      fmt(row.pose.trap!) +
      "°</span><span>" +
      fmt(row.pose.roll) +
      "° / " +
      fmt(row.pose.turn) +
      "°</span>";
    if (requireAxis) {
      const m = matches[i];
      const extra = document.createElement("small");
      extra.textContent =
        "Inlet " +
        fmt(m.leadCut) +
        "″ · connector " +
        fmt(m.connectorCut) +
        "″";
      b.append(extra);
    }
    b.onclick = () => {
      rank = i;
      warn("");
      update();
      el("paths").querySelectorAll("button")[i].focus({ preventScroll: true });
    };
    el("paths").append(b);
  }
  el("direction").textContent = selected
    ? "Outlet axis   " + triple(selected.axis)
    : "Accepted assembly unchanged";
  if (matches[rank]) {
    const m = matches[rank];
    const spare = (v: number) =>
      v === 0 ? "exact" : fmt(Math.abs(v)) + "″ " + (v < 0 ? "short" : "spare");
    const grade = (v: number | null) =>
      v === null ? "vertical" : fmt(v) + " in/ft";
    el("spare").textContent =
      "Inlet " +
      spare(m.inletSpare) +
      " · connector " +
      spare(m.connectorSpare) +
      " (before kerf)\nFall · connector " +
      grade(m.connectorGrade) +
      " · exit " +
      grade(m.exitGrade) +
      "\nInlet link level. Negative fall rises.";
    el("direction").textContent =
      "Shortest exposure " +
      fmt(m.margin) +
      "″ · error " +
      m.error.toExponential(1) +
      "″ / " +
      m.degrees.toExponential(1) +
      "°";
  }
  el("title").textContent = selected
    ? "Path " + (rank + 1) + " of " + rows.length
    : "Accepted assembly";
  el("legend").textContent = selected
    ? "Solid preview · " + pose.angle + "° elbows"
    : "No preview";
  if (measuring) {
    el("legend").textContent = measured
      ? "Tape preview · " + fmt(measured.miss) + "″ miss"
      : "No tape preview";
    el("direction").textContent = "";
    el("spare").textContent = "";
    el("title").textContent = measured
      ? "Tape fit " + (rank + 1)
      : "Exact path";
  }
  field("ghost").disabled = !selected;
  el("parts").textContent =
    "Inlet link " +
    fmt((pose.lead ?? LINK) + 2 * DEPTH) +
    "″ · connector " +
    fmt(pose.gap + 2 * DEPTH) +
    "″ · exposed " +
    fmt(pose.gap) +
    "″. Face to center " +
    leg(pose.angle) +
    "″." +
    (p.tail === null ? "" : " Outlet pipe cut " + fmt(p.tail + DEPTH) + "″.");
  el("savedParts").textContent =
    "Inlet " +
    fmt(acceptedCut(s, "lead")) +
    "″ · connector " +
    fmt(s.pose.gap + 2 * DEPTH) +
    "″ · " +
    (fixedSummary(s) || "All parts loose");
  el("origin").textContent = copied ? "Lab copy" : "Demo";
  el("restart").textContent = copied ? "Exit copy" : "Reset demo";
  for (const id of ["pair45", "pair22"]) {
    button(id).disabled = held || copied;
    button(id).setAttribute(
      "aria-pressed",
      String(p.angle === (id === "pair45" ? 45 : 22.5)),
    );
  }
  button("pinTrap").disabled = !selected || held;
  button("pinFirst").disabled = !selected || !!fixedBy(s.locks, "first");
  button("pinLead").disabled = !selected || !!fixedBy(s.locks, "lead");
  button("pinPipe").disabled = !selected || !!fixedBy(s.locks, "pipe");
  button("apply").disabled = !selected || fullyHeld;
  el("locks").replaceChildren();
  for (const [index, part] of parts.entries())
    if (s.locks[part] === "pin") {
      const b = document.createElement("button");
      b.textContent = "Release " + partLabel[part];
      b.disabled = parts.slice(index + 1).some((k) => s.locks[k] !== "free");
      b.onclick = () => {
        pending = null;
        s = apply(s, { type: "lock", part, state: "free" });
        if (!xyz.every(Number.isFinite)) xyz = build(s.pose).point.toArray();
        if (!validAxis()) axis = build(s.pose).axis.toArray();
        rank = acceptedRank();
        save();
        warn("Pin released.");
        update();
      };
      el("locks").append(b);
    }
  el("vm3").previousElementSibling!.textContent =
    link === "lead" ? "Inlet cut" : "Pipe cut";
  [pose.trap!, pose.roll, pose.turn, acceptedCut({ ...s, pose }, link)].forEach(
    (v, i) => (el("vm" + i).textContent = fmt(v) + (i === 3 ? "″" : "°")),
  );
  const guide =
    !requireAxis && !fullyHeld && field("reachWire").checked
      ? outletGuide(trial)
      : undefined;
  el("wireCaption").textContent = guide
    ? guide.caption + " · illustrative lines"
    : "";
  view.showOutlet(
    { ...s, pose },
    selected && field("ghost").checked ? s.pose : undefined,
    guide,
    !selected && valid && cutValid ? xyz : undefined,
    !measuring && matches.length > 1 && field("altFit").checked
      ? matches[altIndex].pose
      : undefined,
  );
}
function target(point: number[], fill = true) {
  xyz = point;
  rank = 0;
  warn("");
  update(fill);
}
function commit(pin?: Part) {
  if (requireAxis && tape.active.checked) return;
  requested = undefined;
  const use = link === "lead" ? useInletCut : useOutletCut;
  s = requireAxis
    ? (both ? useExitFamily : useFixedExit)(s, aim(), rank + 1, pin)
    : use(s, xyz, pending ?? acceptedCut(s, link), rank + 1, pin);
  pending = null;
  rank = acceptedRank();
  warn(
    pin
      ? pin === "trap"
        ? "Trap pinned. Both elbows can still turn."
        : pin === "lead"
          ? "Inlet pinned. Both elbows can still turn."
          : pin === "pipe"
            ? "Connector pinned. Only the second elbow can turn."
            : "First elbow pinned. The second can still turn."
      : "Placement accepted.",
  );
  save();
  update();
}
field("requireAxis").onchange = () => {
  requireAxis = field("requireAxis").checked;
  tape.reset();
  if (requireAxis) axis = previewAxis ?? build(s.pose).axis.toArray();
  pending = null;
  link = "pipe";
  rank = 0;
  warn("");
  update();
};
for (const f of directions)
  f.oninput = () => {
    axis = directions.map(reading);
    rank = 0;
    warn("");
    update(false);
  };
field("bothPairs").onchange = () => {
  both = field("bothPairs").checked;
  rank = 0;
  warn("");
  update(false);
};
field("altFit").onchange = () => update(false);
for (const f of fields) f.oninput = () => target(fields.map(reading), false);
field("bearing").oninput = () => {
  const a = field("bearing").valueAsNumber * RAD,
    r = Math.hypot(xyz[0], xyz[1]);
  target([r * Math.cos(a), r * Math.sin(a), xyz[2]]);
};
function previewTurn() {
  const f = field("swingValue");
  if (!Number.isFinite(f.valueAsNumber) || !f.validity.valid) {
    f.setCustomValidity("Choose a roll from −180° to 180°.");
    f.reportValidity();
    f.setCustomValidity("");
    return;
  }
  target(remainingCircle(trialSession()).point(reading(f)));
}
el("turnTo").onclick = previewTurn;
field("swingValue").onkeydown = (e) => {
  if (e.key === "Enter") previewTurn();
};
el("apply").onclick = () => commit();
el("pinTrap").onclick = () => commit("trap");
el("pinFirst").onclick = () => commit("first");
el("pinLead").onclick = () => commit("lead");
el("pinPipe").onclick = () => commit("pipe");
el("accepted").onclick = () => {
  pending = null;
  axis = build(s.pose).axis.toArray();
  xyz = build(s.pose).point.toArray();
  rank = acceptedRank();
  warn("");
  update();
};
el("reachWire").onchange = () => update(false);
el("ghost").onchange = () => update();
function reset(angle: 45 | 22.5, example = false) {
  if (
    copied &&
    !confirm(
      "Leave this separate copy and return to the demo? Export it first to keep your changes. The lab stays unchanged.",
    )
  )
    return;
  pending = null;
  link = "pipe";
  requested = undefined;
  tape.reset(tapeDemo && example);
  copied = false;
  ({ s, xyz } = initial(angle));
  requireAxis = example;
  both = swap && example;
  if (example) {
    xyz = twin.slice(0, 3);
    axis = twin.slice(3);
  } else axis = build(s.pose).axis.toArray();
  rank = 0;
  warn("");
  save();
  update();
  view.preset();
}
el("restart").onclick = () => reset(directed ? 22.5 : 45, directed);
el("pair45").onclick = () => reset(45);
el("pair22").onclick = () => reset(22.5);
for (const id of ["iso", "top", "front"])
  el(id).onclick = () => view.preset(id);
el("exportFit").onclick = () => {
  exportPlacement(s);
  el("exchangeNote").textContent =
    "Exported the accepted assembly. Use Open in the lab to load it.";
};
el("importLab").onclick = () => {
  const note = el("exchangeNote");
  try {
    const next = openLabCopy(s, localStorage.getItem(KEY));
    if (
      !confirm(
        "Replace this explorer session with a separate copy of the saved lab job?",
      )
    )
      return;
    ({ s, xyz } = next);
    pending = null;
    link = "pipe";
    requested = undefined;
    tape.reset();
    copied = true;
    axis = build(s.pose).axis.toArray();
    rank = acceptedRank();
    save();
    warn("");
    update();
    view.preset();
    note.textContent =
      "Working on a copy. Installed records can only be corrected in the lab.";
  } catch (error) {
    note.textContent =
      error instanceof Error ? error.message : "Cannot read the saved lab job.";
  }
};
function acceptedRank() {
  const rows =
    requireAxis && validAxis()
      ? exitFamilies(s, aim(), both).choices
      : envelope(s, xyz).options;
  const savedRank = rows.findIndex(
    (x) =>
      x.pose.angle === s.pose.angle &&
      Math.abs(x.pose.roll - s.pose.roll) < 1e-7 &&
      Math.abs(x.pose.turn - s.pose.turn) < 1e-7 &&
      Math.abs(x.pose.trap! - s.pose.trap!) < 1e-7,
  );
  return Math.max(0, savedRank);
}
rank = acceptedRank();
update();
