import { sidePanel } from "./side-panel";
import type { Offset } from "./side-map";
import { pipeDatums, type Straight } from "./pipe-datums";
import { partLabel } from "./outlet-handoff";
import { travelPanel } from "./pin-travel-panel";
import { View } from "./view";
import { exampleDialog } from "./examples";
import {
  sideways,
  fineOutlet,
  pinPairs,
  pinLimits,
  replayWalk,
  shiftOutlet,
} from "./pin-walk";
import { downloadJSON, exportPlacement } from "./outlet-handoff";
import { fraction } from "./two-mark-panel";
import { build } from "./model";
import "./pin.css";

const id = (k: string) => document.getElementById(k)!;
const button = (k: string) => id(k) as HTMLButtonElement;
const key = "dwv.reach.pin.walk.1";
const pairs = pinPairs();
const fmt = (n: number, d = 5) => String(Number(n.toFixed(d)));
const signed = (n: number) => (n > 0 ? "+" : "") + fmt(n) + "″";
let side: Offset | undefined;
let steps: number[] = [];
let prior: number | undefined;
let restored = false,
  fine = false;
try {
  const saved = JSON.parse(sessionStorage.getItem(key) ?? "[]");
  const list = Array.isArray(saved) ? saved : saved.steps;
  const mode = saved.fine === true;
  replayWalk(list, mode, saved.side);
  side = saved.side;
  steps = list;
  fine = mode;
} catch {
  restored = true;
}
let choice = steps[0] ?? 0,
  ticks = steps[1] ?? 0;
let state = replayWalk(steps, fine, side);
document.title = "Reach · Pin a pipe";
id("app").innerHTML = `
<header><a href="./" aria-label="Reach lab" class="wordmark"><svg width="27" height="28" viewBox="0 0 28 28" fill="none" stroke="currentColor" stroke-width="4"><path d="M4 24V12a8 8 0 0 1 8-8h12M12 24v-8a4 4 0 0 1 4-4h8"/></svg>Reach</a>
<nav><button id="examplesButton">Examples</button><button id="reset">Start over</button></nav></header>
<main><section class="stage" aria-label="Interactive 3D assembly">
<div id="view"></div>
<div class="sceneHead"><select id="inspectCut" aria-label="Inspect pipe cuts"><option value="">Inspect cuts</option><option value="lead">Trap link</option><option value="pipe">Connector</option><option value="tail">Outlet</option></select><div><button id="iso">3D</button><button id="front">Front</button><button id="top">Top</button></div></div>
<div id="cutStrip" hidden></div><div class="legend" id="legend"><span>Installed elbow</span><span id="linkState"></span><label><input type="checkbox" id="show" checked> Overlay accepted</label></div>
</section><aside>
<div class="steps" aria-label="Progress"><span>01 · Pick</span><span>02 · Move</span><span>03 · Save</span></div>
<h1 id="title"></h1>
<p id="intro"></p>
<section id="pair">${pairs.map((x, i) => '<button id="pair' + i + '"><b>' + String.fromCharCode(65 + i) + "</b><span>Connector<strong>" + fraction(x.connector) + "</strong></span><span>Outlet<strong>" + fraction(x.cut) + "</strong></span><span>Tip miss<strong>" + fmt(x.miss) + "″</strong></span></button>").join("")}</section>
<button id="sideMode" hidden></button><div id="sidePanel" hidden></div><section id="move" hidden>
<div class="read"><label for="slide">Shift along outlet axis</label><strong id="shift"></strong></div>
<input id="slide" type="range" min="-96" max="128" step="1">
<div class="jumps"><button id="minus" aria-label="Back one thirty-second">−</button><button id="zero">Original</button><button id="quarter">+¼″</button><button id="inch">+1″</button><button id="plus" aria-label="Forward one thirty-second">+</button></div>
</section>
<div id="travel"></div><button id="returnTarget" hidden></button><div id="finer" hidden><button id="fineChoice"></button><small id="fineLimits"></small></div><section id="lengths" hidden></section>
<div id="info" role="status"></div>
<button id="action"></button>
<div class="tools"><button id="back">Discard preview</button><button id="job">Export job</button></div>
<details><summary>Dimensions and limits</summary>
<p id="cutCoords"></p><p>2″ ABS · 22.5° pair. Charlotte 324 elbows with a rigid 706 X trap. Cut lengths include ¾″ for each engaged socket. The first elbow is installed. Orange indicates a planned pin.</p>
<p>Example limits are illustrative. Connector up to 4 9/16″, outlet up to 8¾″. Both saw cuts ±0.01″ and final roll ±0.25°. Tip within 0.0345″ and exit within 1°. Minimum fall on both runs ¼″ per foot.</p>
<p id="detail"></p><p>Nominal geometry only. Check stock, fit, clearance and local code separately.</p>
<a href="?demo=cone&case=marks" target="_blank" rel="noopener">Open the full example separately ↗</a></details>
<small id="note"></small>
</aside></main>`;
exampleDialog(id("examplesButton"));
const view = new View(
  id("view"),
  () => {},
  () => {},
);
const slider = id("slide") as HTMLInputElement;
const show = id("show") as HTMLInputElement;
const travel = travelPanel(id("travel"), (n) => {
  fine = false;
  prior = ticks;
  ticks = n * 32;
  draw();
});
const sideControls = sidePanel(id("sidePanel"), (n, depth) => {
  ticks = depth;
  side = n;
  draw();
});
id("sideMode").onclick = () => {
  fine = false;
  prior = undefined;
  if (!validDepth()) ticks = 0;
  side = side ? undefined : [0, 0];
  draw();
};
let accept: () => void;
function set(next: number[], mode = false, offset?: Offset) {
  const checked = replayWalk(next, mode, offset);
  side = offset;
  sessionStorage.setItem(
    key,
    JSON.stringify(
      offset
        ? { steps: next, side: offset }
        : mode
          ? { steps: next, fine: mode }
          : next,
    ),
  );
  fine = mode;
  prior = undefined;
  state = checked;
  steps = next;
  document.querySelector("aside")!.scrollTop = 0;
  ticks = next[1] ?? 0;
  choice = next[0] ?? 0;
  restored = false;
  draw();
}
function validDepth() {
  return Number.isFinite(ticks) && ticks >= -96 && ticks <= 128;
}
function draw() {
  const step = steps.length,
    done = step === 2,
    start = step === 0;
  const { s, replay } = state;
  const selected = pairs[choice];
  const validSide = side?.every(
    (x) => Number.isFinite(x) && Math.abs(x) <= 0.1,
  );
  const across =
    side && validSide && validDepth()
      ? sideways(done ? replayWalk([choice]).s : s, side, ticks)
      : null;
  const nominal = start || side ? null : shiftOutlet(s, ticks);
  const alt = nominal && !nominal.cmd ? fineOutlet(s, ticks) : null;
  const shifted = fine && alt ? alt : nominal;
  id("finer").hidden = !alt || done;
  if (alt) {
    id("fineChoice").textContent = fine
      ? "Return to 1/16″ marks"
      : "Keep target · try " + fmt(alt.cut, 7) + "″ cut";
    id("fineLimits").textContent =
      "Allowed cut " +
      alt.span.map((n) => fmt(n, 6) + "″").join(" to ") +
      (alt.denominator
        ? ". On 1/" + alt.denominator + "″ marks."
        : ". Continuous only through 1/128″.") +
      " Check field precision.";
  }
  const pose = side
    ? (across?.choice?.pose ?? s.pose)
    : (shifted?.pose ?? selected.pose);
  const data = build(pose);
  const goal = across?.target ?? shifted?.point ?? pinLimits.point;
  const check = across?.choice?.range ?? shifted?.check ?? selected.check;
  const ok = side ? !!across?.choice : !!check.covered;
  const w = check.position;
  const selectedCut = (id("inspectCut") as HTMLSelectElement).value as
    Straight | "";
  const measure = selectedCut
    ? pipeDatums(pose, s.locks, selectedCut)
    : undefined;
  id("legend").hidden = !!measure;
  id("cutStrip").hidden = !measure;
  id("cutCoords").hidden = !measure;
  if (measure) {
    const { before, after, length, shown, heldBy, lock, cutStart, cutEnd } =
      measure;
    const label = heldBy
      ? (lock === "installed" ? "Installed through " : "Pinned through ") +
        partLabel[heldBy]
      : "Free pipe";
    const hidden = (n: number) => "<b>" + fmt(n) + "″ in hub</b>";
    id("cutStrip").innerHTML =
      "<strong>" +
      fmt(length, 7) +
      "″ cut · " +
      label +
      "</strong><div>" +
      [
        before ? hidden(before) : "",
        "<span>" + fmt(shown, 7) + "″ exposed</span>",
        after ? hidden(after) : "",
      ]
        .filter(Boolean)
        .join(" + ") +
      "</div>";
    const xyz = (v: typeof cutStart) =>
      v
        .toArray()
        .map((n) => fmt(n, 6))
        .join(", ");
    id("cutCoords").textContent =
      "Cut ends in inches (" +
      xyz(cutStart) +
      ") to (" +
      xyz(cutEnd) +
      "). Full socket engagement assumed. Exterior shapes are schematic.";
  }
  view.showOutlet(
    { ...s, pose },
    !measure && !done && show.checked ? s.pose : undefined,
    { mode: "cone", curves: [], caption: "" },
    measure ? undefined : goal,
    undefined,
    measure,
  );
  id("linkState").style.setProperty("--link", start ? "#008682" : "#ed8525");
  id("linkState").textContent = start ? "Free connector" : "Pinned connector";
  show.parentElement!.hidden = done;
  document
    .querySelectorAll(".steps span")
    .forEach((node, i) => node.classList.toggle("current", i === step));
  id("title").textContent = start
    ? "Pin a connector"
    : done
      ? "Outlet saved"
      : "Move the target";
  id("intro").textContent = start
    ? "Both pairs reach the target. Choose one with room for a saw error."
    : done
      ? "The first elbow stayed installed. The connector stayed pinned. Replay both placements or export the final job."
      : side
        ? "Depth moves along the outlet axis. Tap a square or type offsets within ±0.1″ across and up. Each entry is checked."
        : "Try +¼″ or use ± for 1/32″ steps. The connector stays pinned.";
  id("pair").hidden = !start;
  id("sideMode").hidden = step !== 1;
  id("sideMode").textContent = side
    ? "Return to axial moves"
    : "Move sideways instead";
  sideControls(s, step === 1 ? side : undefined, ticks);
  id("move").hidden = step !== 1 || !!side;
  pairs.forEach((_, i) =>
    id("pair" + i).setAttribute("aria-pressed", String(choice === i)),
  );
  travel(step === 1 && !side ? s : null, ticks / 32);
  id("travel").hidden = !!side;
  document.body.classList.toggle("moving", step === 1);
  id("returnTarget").hidden = prior === undefined;
  if (prior !== undefined)
    id("returnTarget").textContent = "Return to request " + signed(prior / 32);
  slider.value = String(ticks);
  id("shift").textContent = signed(ticks / 32);
  slider.setAttribute("aria-valuetext", signed(ticks / 32));
  button("minus").disabled = ticks <= -96;
  button("plus").disabled = ticks >= 128;
  id("lengths").hidden = start;
  id("lengths").innerHTML =
    "<span>Held<strong>" +
    fraction(data.cut) +
    "</strong></span><span>Outlet<strong>" +
    (fine || side ? fmt(data.tailCut!, 7) + "″" : fraction(data.tailCut!)) +
    "</strong></span><span>Change<strong>" +
    signed(data.tailCut! - pairs[choice].cut) +
    "</strong></span>";
  id("info").className = ok ? "good" : "bad";
  const headline = side
    ? !validDepth()
      ? "Use depth from −3″ to +4″"
      : !validSide
        ? "Enter both offsets within ±0.1″"
        : !ok
          ? "No covered cut · pin kept"
          : across?.kind === "keep"
            ? "Keep outlet · roll " + fmt(pose.turn, 4) + "°"
            : "New cut · roll " + fmt(pose.turn, 4) + "°"
    : ok
      ? fine
        ? "Target kept · finer cut"
        : Number.isInteger(ticks)
          ? "Within all limits"
          : "Adjusted target · within limits"
      : start
        ? "Connector can exceed stock"
        : "No covered 1/16″ outlet mark";
  const description =
    side && !ok
      ? (across?.failure ?? "Showing the accepted assembly.")
      : w
        ? "Worst tip miss " + fmt(w.miss) + "″ of 0.0345″."
        : "A long cut could exceed the stock by " +
          fmt(-check.stock.connector) +
          "″. Try the other pair.";
  id("info").innerHTML =
    "<strong>" + headline + "</strong><p>" + description + "</p>";
  if (side && across?.span) {
    const interval = document.createElement("p");
    interval.textContent =
      "Cuts " +
      across.span.map((x) => fmt(x, 6) + "″").join(" – ") +
      (across.kind === "continuous" ? ". No mark through 1/128″." : "");
    id("info").append(interval);
  }
  if (done && side)
    id("intro").textContent +=
      " Depth " +
      signed(ticks / 32) +
      ", across " +
      signed(side[0]) +
      ", up " +
      signed(side[1]) +
      ".";
  id("detail").textContent =
    "Last roll " +
    fmt(pose.turn, 4) +
    "°." +
    (shifted?.turns.length
      ? " Allowed settings " +
        shifted.turns
          .map(([a, b]) => fmt(a, 4) + "° to " + fmt(b, 4) + "°")
          .join(" or ") +
        "."
      : "") +
    " Target in inches (" +
    goal.map((v) => fmt(v, 4)).join(", ") +
    ").";
  const unchanged =
    step === 1 && (side ? !ticks && !side.some((x) => x !== 0) : ticks === 0);
  button("action").disabled = !ok || unchanged;
  button("action").textContent = start
    ? "Accept & pin connector"
    : done
      ? "Download both steps"
      : side
        ? "Accept sideways move"
        : fine
          ? "Accept finer cut"
          : Number.isInteger(ticks)
            ? "Accept outlet"
            : "Accept shifted target & outlet";
  accept = () => {
    if (!ok) return;
    if (done) downloadJSON(replay, "reach-two-steps.json");
    else if (start) set([choice]);
    else if (side) set([choice, ticks], false, side);
    else if (ticks) set([choice, ticks], fine);
  };
  id("back").textContent = done ? "Try another move" : "Discard preview";
  button("back").disabled = unchanged;
  id("back").hidden = start;
  id("job").hidden = start;
  id("note").textContent = restored
    ? "Saved steps could not be verified. Showing the original example."
    : done
      ? "Saved in this tab. Downloads can be replayed locally."
      : "Only accepted steps are saved in this tab.";
}
pairs.forEach(
  (_, i) =>
    (id("pair" + i).onclick = () => {
      choice = i;
      draw();
    }),
);
for (const camera of ["iso", "front", "top"])
  id(camera).onclick = () => view.preset(camera === "iso" ? "cone" : camera);
id("action").onclick = () => accept();
id("job").onclick = () => exportPlacement(state.s);
id("back").onclick = () => {
  if (steps.length === 2) set([choice]);
  else if (side) {
    side = [0, 0];
    ticks = 0;
    draw();
  } else {
    fine = false;
    prior = undefined;
    ticks = 0;
    draw();
  }
};
id("returnTarget").onclick = () => {
  if (prior === undefined) return;
  ticks = prior;
  prior = undefined;
  fine = false;
  draw();
};
id("inspectCut").onchange = draw;
id("reset").onclick = () => {
  (id("inspectCut") as HTMLSelectElement).value = "";
  set([]);
};
id("show").onchange = draw;
id("fineChoice").onclick = () => {
  fine = !fine;
  draw();
};
slider.oninput = () => {
  fine = false;
  prior = undefined;
  ticks = slider.valueAsNumber;
  draw();
};
for (const [k, v] of [
  ["minus", -1],
  ["plus", 1],
  ["quarter", 8],
  ["inch", 32],
  ["zero", 0],
] as const)
  id(k).onclick = () => {
    fine = false;
    prior = undefined;
    ticks =
      v === 1 ? Math.floor(ticks) + 1 : v === -1 ? Math.ceil(ticks) - 1 : v;
    draw();
  };
draw();
view.preset("cone");
