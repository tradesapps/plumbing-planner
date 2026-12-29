import { settingRoom } from "./setting-room";
import { showRoll } from "./shared-clock";
import { View } from "./view";
import { exampleDialog } from "./examples";
import { downloadJSON, exportPlacement } from "./outlet-handoff";
import { type Scenario, sharedWalk, limits } from "./shared-walk";
import { build } from "./model";
import "./pin.css";
import "./shared.css";
const key = "dwv.reach.shared.1";
const id = (k: string) => document.getElementById(k) as HTMLButtonElement;
let grid: number | null | undefined,
  compare = false;
function clearChoice() {
  grid = undefined;
  compare = false;
}
let scenario: Scenario = "change";
let shift = 0,
  edge = 0;
let short = false,
  step = 0,
  focus = 0,
  restoreError = false;
try {
  const saved = JSON.parse(sessionStorage.getItem(key) ?? "null");
  if (saved) {
    sharedWalk(
      saved.short,
      saved.step,
      saved.scenario,
      saved.shift,
      saved.edge,
      saved.grid,
    );
    grid = saved.grid;
    compare = grid !== undefined;
    edge = saved.edge ?? 0;
    shift = saved.shift ?? 0;
    scenario = saved.scenario ?? "change";
    short = saved.short;
    step = saved.step;
    focus = 1;
  }
} catch {
  restoreError = true;
}
document.title = "Reach · One cut, two targets";
id("app").innerHTML = `
<header><a class="wordmark" href="./">Reach</a><nav><button id="examplesButton">Examples</button><button id="reset">Start over</button></nav></header>
<main class="shared"><section class="stage" aria-label="3D placement comparison">
<div id="view"></div>
<div class="sceneHead"><strong id="active"></strong><div><button id="iso">3D</button><button id="front">Front</button><button id="top">Top</button></div></div>
<div class="legend"><span>Installed elbow</span><span id="linkState"></span><label><input type="checkbox" id="overlay" checked> <b id="other"></b></label></div></section>
<aside><div class="steps"><span>01 · Compare</span><span>02 · Pin A</span><span>03 · Fit B</span></div>
<h1>One cut, two targets</h1>
<label class="scenario">Second target<select id="scenario"><option value="change">Replace outlet</option><option value="reuse">Roll only</option><option value="move">Move B</option><option value="tight">Tight fit</option></select></label>
<div id="motion" hidden>
<label for="slide">Move B along connector <strong id="shift"></strong></label>
<input id="slide" type="range" step="1" min="-45" max="60">
<div class="tools"><button id="easy">Easy</button><button id="small">Finer</button><button id="narrow">Tight</button><button id="different">Replace</button></div>
<details id="ranges"><summary>Travel on tape marks</summary><div id="bandRows"></div></details>
<p id="alternate"></p><button id="requestAgain">Return to request</button>
</div>
<p id="intro"></p><div id="spans" aria-label="Connector cut ranges in inches"></div>
<div class="tools" id="choiceRow"><button id="shortCut">4½″ · A only</button><button id="jointCut">4 9/16″ · Both</button></div>
<div id="allowance"><button id="compareRoll" aria-controls="rollRows">Compare roll allowance</button><div id="rollRows"></div></div>
<p id="sameLengths"></p><div id="pair"><button id="chooseA"></button><button id="chooseB"></button></div>
<div id="endView"></div><div id="info" role="status"></div><button id="action"></button>
<div class="tools" id="exports"><button id="commands">Accepted steps</button><button id="job">Export job</button></div>
<details><summary>Limits and stock</summary><p>2″ ABS · 22.5° Charlotte 324 pair after a rigid 706 X trap. First bend installed. Connector stock up to 10″ here, versus 4 9/16″ in Pin a pipe. Outlet stock up to 8¾″.</p><p>Each cut ±0.01″, last roll ±0.25°. Tip within 0.0345″, axis within 1°, both runs at least ¼″/ft fall. Alternative dry placements only. Clearance, installation and code checks remain separate.</p></details>
<small id="note"></small></aside></main>`;
exampleDialog(id("examplesButton"));
const view = new View(
  id("view"),
  () => {},
  () => {},
);
const overlay = document.querySelector<HTMLInputElement>("#overlay")!;
const cases = document.querySelector<HTMLSelectElement>("#scenario")!;
cases.onchange = () => {
  if (step) return;
  shift = 0;
  edge = 0;
  clearChoice();
  scenario = cases.value as Scenario;
  short = false;
  focus = 0;
  draw();
};
const slider = document.querySelector<HTMLInputElement>("#slide")!;
function moveTo(n: number) {
  if (!step && scenario === "move") {
    clearChoice();
    shift = n;
    edge = 0;
    draw();
  }
}
slider.oninput = () => moveTo(slider.valueAsNumber);
const stops = { easy: 0, small: -16, narrow: 30, different: 50 };
for (const [name, n] of Object.entries(stops))
  id(name).onclick = () => moveTo(n);
const fmt = (n: number) => Number(n.toFixed(7)) + "″";
function save(n: number) {
  sharedWalk(short, n, scenario, shift, edge, grid);
  if (n)
    sessionStorage.setItem(
      key,
      JSON.stringify({ short, step: n, scenario, shift, edge, grid }),
    );
  else sessionStorage.removeItem(key);
  step = n;
  focus = n ? 1 : 0;
  restoreError = false;
  draw();
}
function draw() {
  const {
    ends,
    alternatives,
    optimized,
    selected,
    same,
    both,
    pinned,
    final,
    connector,
    steps,
    accepted,
    bands: grids,
    actual,
  } = sharedWalk(short, step, scenario, shift, edge, grid, compare);
  const blocked = !final;
  const active = focus && final ? final : pinned;
  const other = focus ? pinned : final;
  view.showOutlet(
    { ...active, locks: accepted.locks },
    undefined,
    { mode: "cone", curves: [], caption: "" },
    ends[focus].point,
    overlay.checked && final ? other?.pose : undefined,
  );
  id("active").textContent = focus
    ? blocked
      ? "A · B blocked"
      : "End B"
    : "End A";
  id("other").textContent = focus ? "Purple · A" : "Purple · B";
  overlay.parentElement!.hidden = blocked;
  id("linkState").style.setProperty("--link", step ? "#ed8525" : "#008682");
  id("linkState").textContent = step ? "Pinned connector" : "Free connector";
  document
    .querySelectorAll(".steps span")
    .forEach((el, i) => el.classList.toggle("current", step === i));
  id("intro").textContent = !step
    ? "Try both ends. Only the shared cut keeps B available."
    : step === 1
      ? "A is pinned. Try B with the same connector."
      : "Both placements saved in this tab. B is the accepted end.";
  id("shortCut").disabled = id("jointCut").disabled = !!step;
  id("shortCut").setAttribute("aria-pressed", String(short));
  id("jointCut").setAttribute("aria-pressed", String(!short));
  cases.disabled = !!step;
  cases.value = scenario;
  id("motion").hidden = scenario !== "move";
  slider.disabled = !!step;
  slider.value = String(shift);
  id("shift").textContent = (shift > 0 ? "+" : "") + fmt(shift / 1000);
  slider.setAttribute("aria-valuetext", id("shift").textContent!);
  for (const [name, n] of Object.entries(stops)) {
    id(name).disabled = !!step;
    id(name).setAttribute("aria-pressed", String(n === shift));
  }
  if (scenario === "move") {
    const box = id("bandRows");
    box.replaceChildren();
    const toPct = (n: number) => ((n + 0.045) / 0.105) * 100;
    const signed = (n: number) =>
      (n > 0 ? "+" : "") + Number(n.toFixed(9)) + "″";
    for (const g of grids) {
      const row = document.createElement("button");
      const n = g.nearest;
      row.id = "band" + g.denominator;
      row.disabled =
        !!step || !g.complete || !n || n.adjust === 0 || edge === g.denominator;
      row.innerHTML =
        "<b>1/" +
        g.denominator +
        "″</b><span>" +
        g.union
          .map(
            ([a, b]) =>
              '<i style="left:' +
              toPct(a) +
              "%;width:" +
              (toPct(b) - toPct(a)) +
              '%"></i>',
          )
          .join("") +
        '<em style="left:' +
        toPct(shift / 1000) +
        '%"></em></span><strong>' +
        (!n ? "No band" : n.adjust ? signed(n.adjust) : "Covered") +
        "</strong>";
      row.onclick = () => {
        clearChoice();
        edge = g.denominator;
        draw();
      };
      box.append(row);
    }
    const note = document.createElement("small");
    note.textContent =
      "Shift range −0.045″ to +0.060″. Orange marks the request. Select a signed adjustment to preview.";
    box.append(note);
    id("alternate").hidden = !edge;
    id("alternate").textContent =
      "Request " +
      signed(shift / 1000) +
      " · " +
      (step ? "Accepted " : "Preview ") +
      signed(actual);
    id("requestAgain").hidden = !edge || !!step;
    id("requestAgain").onclick = () => moveTo(shift);
    id("shift").textContent = (edge ? "Requested " : "") + signed(shift / 1000);
  }
  id("allowance").hidden = !same?.plan;
  const toggle = id("compareRoll"),
    rows = id("rollRows");
  toggle.setAttribute("aria-expanded", String(compare));
  toggle.textContent = compare ? "Hide comparison" : "Compare roll allowance";
  toggle.onclick = () => {
    compare = !compare;
    draw();
  };
  rows.replaceChildren();
  rows.hidden = !compare;
  if (compare && alternatives.length) {
    const label = document.createElement("p");
    label.textContent =
      "Total roll error allowed at both ends. Each cut includes ±0.01″ saw error. The chart above uses the original ±0.25°.";
    rows.append(label);
    const head = document.createElement("div");
    head.innerHTML = "<b>Grid</b><b>Link ″</b><b>Outlet ″</b><b>Roll ±</b>";
    rows.append(head);
    for (const row of alternatives) {
      const button = document.createElement("button");
      const n = row.denominator;
      const title = n ? "1/" + n : "Any";
      button.id = "best" + (n ?? "Any");
      button.setAttribute("aria-pressed", String(grid === n));
      const choice = row.status === "unresolved" ? null : row.plan;
      button.disabled = !!step || !choice;
      const metric = (v: number) =>
        n ? String(v) : "≈" + Number(v.toFixed(5));
      button.innerHTML =
        "<b>" +
        title +
        "</b>" +
        (choice
          ? "<span>" +
            metric(choice.connector) +
            "</span><span>" +
            metric(choice.outlet) +
            "</span><strong>" +
            Math.floor(row.covered! * 10000) / 10000 +
            "°</strong>"
          : "<span class=noPair>" +
            (row.status === "unresolved" ? "Unresolved" : "No pair at ±0.25°") +
            "</span>");
      button.onclick = () => {
        grid = n;
        focus = 0;
        draw();
        id(button.id).focus({ preventScroll: true });
      };
      rows.append(button);
    }
    const original = document.createElement("button");
    original.id = "baselinePair";
    original.textContent = "Original pair";
    original.disabled = !!step || grid === undefined;
    original.onclick = () => {
      grid = undefined;
      focus = 0;
      draw();
    };
    rows.append(original);
    const note = document.createElement("small");
    note.textContent =
      "Any allows continuous lengths. Keep full precision for replay.";
    rows.append(note);
  }
  id("choiceRow").hidden = !!same;
  id("sameLengths").hidden = !selected;
  if (selected) {
    if (!step)
      id("intro").textContent =
        "Both pieces stay the same length. Compare the last bend at A and B.";
    const { interval, outlet } = selected;
    id("sameLengths").textContent =
      "Connector " +
      fmt(connector) +
      " · outlet " +
      fmt(outlet) +
      ". Allowed outlet " +
      interval.map(fmt).join(" – ") +
      " (" +
      fmt(interval[1] - interval[0]) +
      " wide).";
  }
  const bands = [...both.windows.map((x) => x.span!), same?.span ?? both.span!];
  const lo = Math.min(...bands.map((x) => x[0])) - 0.01,
    hi = Math.max(...bands.map((x) => x[1])) + 0.01;
  const percent = (x: number) => ((x - lo) / (hi - lo)) * 100 + "%";
  id("spans").innerHTML = bands
    .map(
      ([a, b], i) =>
        "<div><b>" +
        ["A", "B", selected ? "Pair" : "Both"][i] +
        '</b><span><i style="left:' +
        percent(a) +
        ";width:" +
        ((b - a) / (hi - lo)) * 100 +
        '%"></i><em style="left:' +
        percent(connector) +
        '"></em></span>' +
        a.toFixed(5) +
        " – " +
        b.toFixed(5) +
        "″</div>",
    )
    .join("");
  for (const [i, name] of ["A", "B"].entries()) {
    const node = id("choose" + name),
      p = i ? final : pinned;
    node.setAttribute("aria-pressed", String(focus === i));
    node.innerHTML =
      "<b>" +
      name +
      "</b>" +
      (p
        ? "<span>Outlet<strong>" +
          fmt(build(p.pose).tailCut!) +
          "</strong></span><span>Last roll<strong>" +
          Number(p.pose.turn.toFixed(4)) +
          "°</strong></span>"
        : "<span><strong>Outside B’s range</strong>Show requested goal</span>");
    node.onclick = () => {
      focus = i;
      draw();
    };
  }
  showRoll(id("endView"), pinned, final, focus, (n) => {
    focus = n;
    draw();
  });
  if (final) {
    const label = document.createElement("div");
    label.id = "settingRoom";
    label.setAttribute("aria-live", "polite");
    const end = ends[focus];
    const show = (x: number) =>
      x < 0.0001 ? "<0.0001°" : Math.floor(x * 10000) / 10000 + "°";
    label.textContent =
      "At the numerical boundary. No extra adjustment verified.";
    try {
      const room = settingRoom(
        active,
        end.point,
        { ...limits, axis: end.axis },
        limits.errors,
      );
      if (room)
        label.textContent =
          (focus ? "B" : "A") +
          " · Extra room with errors included" +
          (Math.min(room.counter, room.clockwise) < 0.0001
            ? " · near limit"
            : "") +
          "\n↶ " +
          show(room.counter) +
          " counterclockwise  /  ↷ " +
          show(room.clockwise) +
          " clockwise";
    } catch (error) {
      console.warn("Roll limits unavailable", error);
      label.textContent =
        "Adjustment limits unavailable. Keep the preview setting.";
    }
    id("endView").append(label);
  }
  id("info").className = blocked ? "bad" : "good";
  id("info").textContent = blocked
    ? "A works. B needs at least " +
      fmt(bands[1][0]) +
      ". This connector is " +
      fmt(bands[1][0] - connector) +
      " short." +
      (step ? " Start over to try the shared cut." : "")
    : "Both ends work with " +
      fmt(connector) +
      ". Only the last roll and outlet cut change.";
  if (selected) {
    id("info").className = scenario === "tight" ? "bad" : "good";
    id("info").textContent =
      scenario === "tight"
        ? "Between marks through 1/128″. This narrow interval is a model result. Check field precision."
        : "Keep both cuts. Only the last elbow rolls, from 60° to 43°.";
  }
  if (scenario === "move") {
    const tape = same?.tape,
      q = tape?.choice;
    if (!step)
      id("intro").textContent = tape
        ? "Pairs · " +
          tape.totals
            .map((t) => t.count + " at 1/" + t.denominator + "″")
            .join(" · ")
        : "No common pair. Both rows below use the same connector.";
    id("info").className = q ? "good" : "bad";
    id("info").textContent = q
      ? "Keep " +
        q.connector +
        " + " +
        q.outlet +
        ". Shared marks at 1/" +
        q.denominator +
        "″. Only roll changes."
      : selected
        ? "Continuous pair only. No common marks through 1/128″. Check field precision."
        : "Keep " +
          fmt(connector) +
          " connector. B requires a different outlet cut.";
  }
  if (optimized) {
    id("info").className = "good";
    id("info").textContent =
      (grid ? "1/" + grid + "″ grid" : "Continuous pair") +
      " · Both ends cover ±" +
      Math.floor(optimized.covered! * 10000) / 10000 +
      "° total. Dial room is additional to the original ±0.25°.";
    id("sameLengths").textContent =
      "Connector " +
      fmt(connector) +
      " · outlet " +
      fmt(selected!.outlet) +
      ". Keep both lengths. Only the last roll changes.";
  }
  id("action").textContent =
    step === 2
      ? "Download both placements"
      : step === 1
        ? blocked
          ? "B blocked by pin"
          : focus
            ? "Accept B"
            : "Preview B"
        : focus
          ? "Return to A to pin"
          : "Accept A & pin connector";
  id("action").disabled = step === 1 && blocked;
  const download = () => downloadJSON(steps, "shared-placements.json");
  id("action").onclick = () => {
    if (step === 2) download();
    else if (step === focus) save(step + 1);
    else {
      focus = step;
      draw();
    }
  };
  id("exports").hidden = !step;
  id("commands").hidden = step === 2;
  id("commands").onclick = download;
  id("job").onclick = () => exportPlacement(accepted);
  id("note").textContent = restoreError
    ? "Saved choice could not be replayed. Showing a fresh example."
    : "Solid pipe shows the selected preview. Exports include accepted steps only.";
}
id("shortCut").onclick = () => {
  short = true;
  draw();
};
id("jointCut").onclick = () => {
  short = false;
  draw();
};
overlay.onchange = draw;
id("reset").onclick = () => {
  short = false;
  clearChoice();
  scenario = "change";
  shift = 0;
  edge = 0;
  save(0);
};
for (const k of ["iso", "front", "top"])
  id(k).onclick = () => view.preset(k === "iso" ? "cone" : k);
draw();
view.preset("cone");
