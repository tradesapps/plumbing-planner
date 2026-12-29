import marks from "../../examples/shared-mark.json";
import { sharedMark } from "./shared-mark";
import data from "../../examples/shared-bend.json";
import { build } from "./model";
import { read } from "./session";
import { sharedBend } from "./shared-bend";
import { View } from "./view";
import { downloadJSON, exportPlacement } from "./outlet-handoff";
import { exampleDialog } from "./examples";
import { tapeLabel } from "./tape-label";
import "./pin.css";
import "./shared.css";
import "./options.css";

const markDemo = new URLSearchParams(location.search).get("case") === "mark";
const key = markDemo ? "dwv.reach.options.mark.1" : "dwv.reach.options.1";
const id = (k: string) => document.getElementById(k) as HTMLButtonElement;
const select = (k: string) => document.getElementById(k) as HTMLSelectElement;
const fmt = (x: number) => Number(x.toFixed(6));
const cut = (x: number) =>
  Number.isInteger(x * 128) ? tapeLabel(x) : Number(x.toFixed(8)) + "″";
const scenarios = [
  ["Two lengths", 60.4, 7.5],
  ["One length", 60.2, 7],
  ["Between marks", 60.4, 7.52],
  ["No overlap", 61, 7.5],
  ["Off center", 61, 7.04],
] as const;
const s = read(JSON.stringify(data.start));
document.title = "Reach · Keep two ends open";
id("app").innerHTML =
  `<header><a class="wordmark" href="./">Reach</a><nav><button id="examplesButton">Examples</button><button id="fresh">Start over</button></nav></header>
<main class="shared options"><section class="stage"><div id="view"></div>
<div class="sceneHead"><strong id="active"></strong><div><button id="iso">3D</button><button id="front">Front</button><button id="top">Top</button></div></div>
<div class="legend"><span>Installed connector</span><label id="other"><input id="overlay" type="checkbox" checked> Purple alternative</label></div></section>
<aside>
<div class="steps"><span>01 · Compare</span><span>02 · Pin</span><span>03 · Finish</span></div>
<h1>One bend, two options</h1><p id="intro">Pin the elbow now. Decide which end to fit later.</p>
<label class="scenario">Second end<select id="case">${scenarios.map(([label], i) => '<option value="' + i + '">' + label + "</option>").join("")}</select></label>
<label class="scenario">Outlet cuts<select id="grid"><option value="16">1/16″ marks</option><option value="32">1/32″ marks</option><option value="64">1/64″ marks</option><option value="128">1/128″ marks</option><option value="0">Continuous</option></select></label>
<div class="tools" id="modes"><button id="bend">Bend only</button><button id="one">Same pipe</button></div>
<label class="scenario" id="lengthRow" hidden>Shared cut<select id="length"></select></label>
<div id="compare"></div>
<div id="rollChart"></div>
<div id="pair"><button id="chooseA"></button><button id="chooseB"></button></div>
<div id="info" role="status"></div>
<button id="action">Pin bend only</button>
<div class="tools" id="exports" hidden><button id="replay">Accepted steps</button><button id="job">Export job</button></div>
<p class="foot" id="note"></p><details><summary>How to read the chart</summary><p>Each row shows all nominal last-elbow settings in degrees that serve that end. The middle of the widest overlap gives the most additional roll room. In Same pipe, the chart applies to the chosen mark and ± indicates extra roll room. The solid pipe is the preview for the selected end.</p><p>The 2″ ABS example includes ±0.01″ on both pipes, ±0.25° on the bend, <span id="radius">0.0345</span>″ tip radius, 1° direction allowance and ¼″/ft fall on both outgoing runs. Geometry only.</p></details>
</aside></main>`;
exampleDialog(id("examplesButton"));
id("fresh").onclick = () => {
  if (
    sessionStorage.getItem(key) &&
    !confirm("Clear the selected bend and pipe in this example?")
  )
    return;
  sessionStorage.removeItem(key);
  location.reload();
};
function open() {
  const prior = JSON.parse(sessionStorage.getItem(key) ?? "null");
  const scenario = select("case"),
    grid = select("grid");
  const overlay = document.querySelector<HTMLInputElement>("#overlay")!;
  let focus = prior?.focus ?? 0,
    step = prior?.step ?? 0;
  let one = prior?.one ?? markDemo,
    requested: number | undefined = prior?.requested;
  if (!prior && markDemo) scenario.value = "4";
  if (prior) {
    scenario.value = prior.scenario;
    grid.value = prior.grid;
  }
  const view = new View(
    id("view"),
    () => {},
    () => {},
  );
  for (const k of ["iso", "front", "top"])
    id(k).onclick = () => view.preset(k === "iso" ? "cone" : k);
  function draw() {
    const [, turn, outletLength] = scenarios[Number(scenario.value)];
    const b = build({ ...s.pose, turn, tail: outletLength - 0.75 });
    const ends =
      scenario.value === "4"
        ? marks.commands[0].ends
        : [
            data.commands[0].ends[0],
            {
              ...data.commands[0].ends[1],
              point: b.point.toArray(),
              axis: b.axis.toArray(),
            },
          ];
    const result = sharedBend(s, ends, Number(grid.value) || undefined);
    const d = Number(grid.value);
    const joint = d ? sharedMark(s, ends, d, requested) : null;
    const selectedMark = joint?.marks.find((x) => x.cut === joint.plan?.same);
    const plan = one ? joint?.plan : result.plan;
    const turns = one ? (selectedMark?.turns ?? []) : result.turns;
    const windows = result.windows.map((w, i) =>
      one ? { ...w, turns: selectedMark?.windows[i] ?? [] } : w,
    );
    id("radius").textContent = String(ends[0].tolerance);
    id("modes").hidden = !d;
    id("lengthRow").hidden = !one || !selectedMark;
    const length = select("length");
    length.disabled = !!step;
    length.replaceChildren(
      ...(joint?.marks ?? []).map(
        (x) =>
          new Option(
            cut(x.cut) +
              " · ±" +
              fmt(x.room) +
              "°" +
              (x.cut === joint?.best ? " ★" : ""),
            String(x.cut),
            false,
            x.cut === selectedMark?.cut,
          ),
      ),
    );
    length.onchange = () => {
      requested = Number(length.value);
      draw();
    };
    for (const k of ["one", "bend"]) {
      id(k).setAttribute("aria-pressed", String(one === (k === "one")));
      id(k).disabled = !!step;
      id(k).onclick = () => {
        one = k === "one";
        draw();
      };
    }
    id("compare").textContent =
      !d || !result.plan
        ? ""
        : !joint?.plan
          ? "No shared piece on this grid. Choose Bend only to use separate cuts."
          : "Bend only " +
            fmt(result.plan.turn) +
            "° · Same pipe " +
            fmt(joint.plan.turn) +
            "°";
    id("intro").textContent = one
      ? "Keep one cut available for either end. Pinning only fixes the elbow."
      : "Pin the elbow now. Decide which end to fit later.";

    const replay = plan
      ? {
          start: s,
          commands: plan.plans[focus].replay.commands.slice(
            0,
            step === 1 ? 2 : 3,
          ),
        }
      : null;
    if (prior && JSON.stringify(replay) !== JSON.stringify(prior.replay))
      throw Error("The saved steps cannot be replayed. Start over.");
    scenario.disabled = grid.disabled = step !== 0;
    const selected = plan?.plans[focus];
    const state = selected?.next ?? s;
    const compare = !!plan && step !== 2 && plan.same === null;
    id("other").hidden = !compare;
    id("active").textContent =
      (focus ? "B" : "A") +
      " · " +
      (step === 2 ? "Accepted" : plan ? "Preview" : "Goal");
    view.showOutlet(
      { ...state, locks: step ? state.locks : s.locks },
      undefined,
      { mode: "cone", curves: [], caption: "" },
      ends[focus].point,
      compare && overlay.checked ? plan?.plans[1 - focus].next.pose : undefined,
    );
    const rows = [windows[0].turns, windows[1].turns, turns];
    const values = rows.flat(2);
    const min = Math.floor(Math.min(60, ...values) * 10) / 10 - 0.02,
      max = Math.ceil(Math.max(60.1, ...values) * 10) / 10 + 0.02;
    const scale = (x: number) => (100 * (x - min)) / (max - min);
    id("rollChart").innerHTML = rows
      .map(
        (arcs, i) =>
          "<div><strong>" +
          ["A", "B", "Both"][i] +
          "</strong><span>" +
          (arcs.length
            ? arcs.map(([a, b]) => fmt(a) + "° – " + fmt(b) + "°").join(", ")
            : "No interval") +
          '</span><div class="track">' +
          arcs
            .map(
              ([a, b]) =>
                '<i style="left:' +
                scale(a) +
                "%;width:" +
                (scale(b) - scale(a)) +
                '%"></i>',
            )
            .join("") +
          (plan ? '<em style="left:' + scale(plan.turn) + '%"></em>' : "") +
          "</div></div>",
      )
      .join("");
    for (const i of [0, 1]) {
      const button = id(i ? "chooseB" : "chooseA"),
        p = plan?.plans[i];
      button.innerHTML =
        "<b>" +
        (i ? "B" : "A") +
        "</b><span>Outlet<strong>" +
        (p ? cut(p.cut) : "Show goal") +
        "</strong></span><span>" +
        (p ? "Worst miss<strong>" + fmt(p.worst.miss) + "″</strong>" : "") +
        "</span>";
      button.disabled = step === 2 && i !== focus;
      button.setAttribute("aria-pressed", String(i === focus));
      button.onclick = () => {
        focus = i;
        draw();
      };
    }
    document
      .querySelectorAll(".steps span")
      .forEach((n, i) => n.classList.toggle("current", i === step));
    id("info").className = plan ? "good" : "bad";
    id("info").textContent = plan
      ? (step ? "Pinned" : "Center") +
        " · " +
        fmt(plan.turn) +
        "° · ±" +
        fmt(plan.room) +
        "° extra room. " +
        (plan.same !== null
          ? "One cut serves either end."
          : "Each end takes a different cut at this setting.")
      : one
        ? (joint?.failure ?? "Choose a tape grid.")
        : result.failure +
          " " +
          windows
            .map((w, i) =>
              w.failure ? (i ? "B" : "A") + " · " + w.failure : "",
            )
            .join(" ");
    id("note").textContent =
      step === 2
        ? "This tab holds the selected finish. Start over to try a different option."
        : step
          ? "The socket is open. Switch A and B to compare before accepting a pipe."
          : "Preview only. Pinning leaves the outlet empty.";
    const action = id("action");
    action.hidden = step === 2;
    action.disabled = !plan;
    action.textContent = step
      ? "Accept " +
        (focus ? "B" : "A") +
        " · " +
        (selected ? cut(selected.cut) : "")
      : "Pin bend only";
    action.onclick = () => {
      if (!plan || step === 2) return;
      const next = {
        step: step + 1,
        focus,
        one,
        requested,
        scenario: scenario.value,
        grid: grid.value,
        replay: {
          start: s,
          commands: plan.plans[focus].replay.commands.slice(0, step ? 3 : 2),
        },
      };
      sessionStorage.setItem(key, JSON.stringify(next));
      location.reload();
    };
    id("exports").hidden = !step;
    id("job").onclick = () =>
      exportPlacement(step === 1 ? plan!.locked : state);
    id("replay").onclick = () => downloadJSON(replay, "bend-options.json");
  }
  overlay.onchange = draw;
  scenario.onchange = grid.onchange = () => {
    requested = undefined;
    if (!Number(grid.value)) one = false;
    draw();
  };
  draw();
  view.preset("cone");
}
try {
  open();
} catch (e) {
  document.querySelector("aside")!.textContent =
    e instanceof Error ? e.message : "Start over.";
}
