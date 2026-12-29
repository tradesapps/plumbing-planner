import { View } from "./view";
import { exampleDialog } from "./examples";
import { downloadJSON, exportPlacement } from "./outlet-handoff";
import { type Scenario, sharedWalk } from "./shared-walk";
import { build } from "./model";
import "./pin.css";
import "./shared.css";
const key = "dwv.reach.shared.1";
const id = (k: string) => document.getElementById(k) as HTMLButtonElement;
let scenario: Scenario = "change";
let short = false,
  step = 0,
  focus = 0,
  restoreError = false;
try {
  const saved = JSON.parse(sessionStorage.getItem(key) ?? "null");
  if (saved) {
    sharedWalk(saved.short, saved.step, saved.scenario);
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
<label class="scenario">Second target<select id="scenario"><option value="change">Replace outlet</option><option value="reuse">Roll only</option><option value="tight">Tight fit</option></select></label>
<p id="intro"></p><div id="spans" aria-label="Connector cut ranges in inches"></div>
<div class="tools" id="choiceRow"><button id="shortCut">4½″ · A only</button><button id="jointCut">4 9/16″ · Both</button></div>
<p id="sameLengths"></p><div id="pair"><button id="chooseA"></button><button id="chooseB"></button></div>
<div id="info" role="status"></div><button id="action"></button>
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
  scenario = cases.value as Scenario;
  short = false;
  focus = 0;
  draw();
};
const fmt = (n: number) => Number(n.toFixed(6)) + "″";
function save(n: number) {
  sharedWalk(short, n, scenario);
  if (n)
    sessionStorage.setItem(key, JSON.stringify({ short, step: n, scenario }));
  else sessionStorage.removeItem(key);
  step = n;
  focus = n ? 1 : 0;
  restoreError = false;
  draw();
}
function draw() {
  const { ends, same, both, pinned, final, connector, steps, accepted } =
    sharedWalk(short, step, scenario);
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
  id("choiceRow").hidden = !!same;
  id("sameLengths").hidden = !same;
  if (same?.plan) {
    if (!step)
      id("intro").textContent =
        "Both pieces stay the same length. Compare the last bend at A and B.";
    const { interval, outlet } = same.plan;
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
  const lo = bands[0][0] - 0.01,
    hi = bands[1][1] + 0.01;
  const percent = (x: number) => ((x - lo) / (hi - lo)) * 100 + "%";
  id("spans").innerHTML = bands
    .map(
      ([a, b], i) =>
        "<div><b>" +
        ["A", "B", same ? "Pair" : "Both"][i] +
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
  if (same) {
    id("info").className = scenario === "tight" ? "bad" : "good";
    id("info").textContent =
      scenario === "tight"
        ? "Between marks through 1/128″. This narrow interval is a model result. Check field precision."
        : "Keep both cuts. Only the last elbow rolls, from 60° to 43°.";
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
  scenario = "change";
  save(0);
};
for (const k of ["iso", "front", "top"])
  id(k).onclick = () => view.preset(k === "iso" ? "cone" : k);
draw();
view.preset("cone");
