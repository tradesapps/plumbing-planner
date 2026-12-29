import { bendInput, bendOutput } from "./bend-return";
import {
  advanceBend,
  labBend,
  type BendRequest,
  type Strategy,
} from "./lab-bend";
import { editLimits } from "./lab-limits";
import { KEY } from "./session";
import { changedSource } from "./sweep-job";
import { exampleDialog } from "./examples";
import { View } from "./view";
import { downloadJSON, exportPlacement, fixedSummary } from "./outlet-handoff";
import { tapeLabel } from "./tape-label";
import sample from "../../examples/lab-bend.json";
import "./pin.css";
import "./shared.css";
import "./options.css";
import "./lab-pair.css";
import "./lab-bend.css";

const job = new URLSearchParams(location.search).get("case") === "job";
const embedded =
  window.parent !== window &&
  new URLSearchParams(location.search).get("case") === "current";
const key = embedded
  ? bendOutput
  : "dwv.reach.loose.1." + (job ? "job" : "sample");
const raw = () =>
  embedded
    ? sessionStorage.getItem(bendInput)
    : job
      ? localStorage.getItem(KEY)
      : JSON.stringify(sample.start);
const id = (x: string) => document.getElementById(x) as HTMLButtonElement;
const f = (x: number) => Number(x.toFixed(7));
const size = (x: number) =>
  Number.isInteger(x * 128) ? tapeLabel(x) : f(x) + "″";
const choices: Record<Strategy, string> = {
  reuse: "Reuse my pipe",
  single: "One common cut",
  either: "Choose cuts later",
};
document.title = "Reach · Keep my pipe";
id("app").innerHTML =
  `<header><a class="wordmark" href="./">Reach</a><nav><button id="examplesButton">Examples</button><button id="fresh">Fresh copy</button></nav></header>
<section id="pairError" hidden><h1>Try your loose pipe</h1><p id="why"></p><p>In the lab add a trap and outlet pipe. Remember an end, try a different last roll and save with the last bend free.</p><a href="./">Return to lab</a> · <a href="?demo=loose">Try example</a></section>
<main id="body" class="shared options loose" hidden><section class="stage"><div id="view"></div>
<div class="sceneHead"><strong id="active"></strong><div><button id="iso">3D</button><button id="front">Front</button><button id="top">Top</button></div></div>
<div class="legend"><span id="prefix"></span><label id="original"><input id="ghost" type="checkbox" checked> Original in purple</label></div>
</section><aside>
<div class="steps"><span>01 · Compare</span><span>02 · Pin</span><span>03 · Finish</span></div>
<h1>Can I keep this pipe?</h1><p id="intro"></p>
<div id="stale" class="bad" role="alert" hidden>Lab save changed. This tab keeps its own copy. Choose Fresh copy to continue.</div>
<div id="summary"></div>
<label class="scenario">New cuts<select id="grid"><option value="16">1/16″</option><option value="32">1/32″</option><option value="64">1/64″</option><option value="128">1/128″</option><option value="0">Continuous</option></select></label>
<details id="settings"><summary id="scope"></summary><div id="limitPanel"></div></details>
<div id="strategies"></div>
<div id="info" role="status"></div>
<div id="pair"><button id="chooseA"></button><button id="chooseB"></button></div>
<button id="action"></button>
<div class="tools" id="exports" hidden><button id="replay">Accepted steps</button><button id="job">Export job</button></div>
<p class="foot" id="note"></p>
<details><summary>Ends, locks and limits</summary><p id="coords"></p><p id="locks"></p><p>A is the original outlet. B is the remembered point and direction. All strategies hold the connector in place. The existing outlet keeps its exact length, even between marks. New cuts use the selected grid. Calculations use nominal 2″ ABS geometry. Verify grade, clearances and part dimensions separately.</p></details>
<a href="${job ? "?demo=loose" : "?demo=loose&case=job"}" target="_blank" rel="noopener" id="otherPair">${job ? "Try the example" : "Try my saved lab job"} ↗</a>
</aside></main>`;
if (embedded) {
  document.body.classList.add("embedded");
  document.querySelector("header")!.hidden = true;
  id("otherPair").hidden = true;
} else exampleDialog(id("examplesButton"));
id("fresh").onclick = () => {
  if (
    sessionStorage.getItem(key) &&
    !confirm(
      "Clear accepted steps in this tab and start a fresh copy? The lab save stays unchanged.",
    )
  )
    return;
  sessionStorage.removeItem(key);
  location.reload();
};
function open() {
  const saved = JSON.parse(sessionStorage.getItem(key) ?? "null");
  let request: BendRequest = saved?.request ?? {
    limits: sample.commands[0].limits,
    denominator: 16,
  };
  let report = labBend(saved?.source ?? raw(), request);
  if (saved && JSON.stringify(report.steps) !== JSON.stringify(saved.steps))
    throw Error("Cannot replay accepted steps. Choose Fresh copy.");
  const source = report.source,
    start = report.steps.start;
  let focus = report.stage === "B" ? 1 : (saved?.focus ?? 0),
    invalid = "";
  id("body").hidden = false;
  const view = new View(
    id("view"),
    () => {},
    () => {},
  );
  for (const k of ["iso", "front", "top"])
    id(k).onclick = () => view.preset(k === "iso" ? "cone" : k);
  const grid = document.querySelector<HTMLSelectElement>("#grid")!,
    ghost = document.querySelector<HTMLInputElement>("#ghost")!;
  grid.value = String(request.denominator ?? 0);
  const group = editLimits(
    id("limitPanel"),
    request.limits,
    sample.commands[0].limits,
    (limits) => {
      invalid = "";
      refresh({ ...request, limits, strategy: undefined });
    },
    (m) => {
      invalid = m;
      draw();
    },
  );
  function refresh(change: BendRequest) {
    if (report.stage !== "preview" || invalid) return;
    const next = labBend(source, change);
    request = change;
    report = next;
    draw();
  }
  grid.onchange = () =>
    refresh({
      ...request,
      denominator: Number(grid.value) || undefined,
      strategy: undefined,
    });
  ghost.onchange = draw;
  function draw() {
    const { stage, selected, accepted, ends } = report;
    const preview = stage === "preview",
      bare = stage === "pin",
      done = !preview && !bare;
    const stale = job && changedSource(source, raw());
    const plan = invalid ? null : report.plan;
    const branch = plan?.plans[focus];
    const state = branch?.next ?? accepted;
    id("stale").hidden = !stale;
    grid.disabled = !preview || !!invalid || stale;
    group.disabled = !preview || stale;
    id("active").textContent =
      (focus ? "B" : "A") +
      " · " +
      (done ? "Accepted" : plan ? "Preview" : "Goal");
    id("prefix").textContent =
      start.locks.pipe === "installed"
        ? "Installed connector"
        : start.locks.pipe === "pin"
          ? "Pinned connector"
          : "Connector held";
    id("original").hidden = !plan;
    view.showOutlet(
      { ...state, locks: accepted.locks },
      undefined,
      { mode: "cone", curves: [], caption: "" },
      ends[focus].point,
      plan && ghost.checked ? start.pose : undefined,
    );
    document
      .querySelectorAll(".steps span")
      .forEach((n, i) =>
        n.classList.toggle("current", i === (preview ? 0 : bare ? 1 : 2)),
      );
    id("intro").textContent =
      (embedded ? "Current job" : job ? "Lab copy" : "Example") +
      " · " +
      (preview
        ? "Keep the connector. Compare two possible ends."
        : bare
          ? "The bend is pinned. The socket is still empty."
          : "Finish saved in this tab.");
    id("summary").innerHTML =
      "<div>Loose pipe<strong>" +
      size(report.outlet) +
      "</strong></div><div>Last roll<strong>" +
      f(start.pose.turn) +
      "°" +
      (plan ? " → " + f(plan.turn) + "°" : "") +
      "</strong></div>";
    const limits = request.limits;
    id("scope").textContent =
      "Limits · " +
      size(limits.tolerance) +
      " tip · " +
      limits.degrees +
      "° axis · " +
      (limits.minimumFall === undefined
        ? "fall off"
        : limits.minimumFall + "″/ft");
    id("strategies").replaceChildren();
    for (const k of Object.keys(choices) as Strategy[]) {
      const p = invalid ? null : report.choices[k];
      const el = document.createElement("button");
      el.id = k;
      el.disabled = !p || !preview || stale;
      el.setAttribute("aria-pressed", String(k === selected && !!p));
      const cuts = p
        ? [...new Set(p.plans.map((x) => size(x.cut)))].join(" / ")
        : "";
      el.innerHTML =
        "<strong>" +
        choices[k] +
        "</strong><span>" +
        (invalid
          ? "Limits incomplete"
          : p
            ? cuts + " · " + f(p.turn) + "°"
            : report.reasons[k]) +
        "</span>";
      el.onclick = () => refresh({ ...request, strategy: k });
      id("strategies").append(el);
    }
    id("info").className = plan ? "good" : "bad";
    id("info").textContent =
      invalid ||
      (plan
        ? (selected === "reuse" && report.keepsCurrent
            ? "The original roll also works. "
            : "") +
          (preview
            ? (plan.change === 0
                ? "Keep the roll."
                : "Turn " +
                  (plan.change > 0 ? "+" : "") +
                  f(plan.change) +
                  "°. ") +
              (selected === "reuse"
                ? " Reuse the existing pipe."
                : " " + choices[selected] + ".")
            : bare
              ? "Switch A and B before accepting a pipe."
              : "Accepted " + (focus ? "B" : "A") + " · " + size(branch!.cut))
        : report.reasons[selected]);
    for (const i of [0, 1]) {
      const el = id(i ? "chooseB" : "chooseA"),
        v = plan?.plans[i];
      el.disabled = done && focus !== i;
      el.setAttribute("aria-pressed", String(focus === i));
      el.innerHTML =
        "<b>" +
        (i ? "B" : "A") +
        "</b><span>" +
        (i ? "Remembered" : "Original") +
        "<strong>" +
        (v ? size(v.cut) : "Show target") +
        "</strong></span><span>Worst miss<strong>" +
        (v ? size(v.worst.miss) : "—") +
        "</strong></span>";
      el.onclick = () => {
        focus = i;
        draw();
      };
    }
    id("action").hidden = done;
    id("action").disabled = stale || !plan;
    id("action").textContent = preview
      ? "Pin bend only"
      : "Accept " +
        (focus ? "B" : "A") +
        " · " +
        (branch ? size(branch.cut) : "");
    id("action").onclick = () => {
      if (stale || !plan || done) return;
      try {
        const next = advanceBend(
          report,
          raw(),
          request,
          preview ? "pin" : focus ? "B" : "A",
        );
        const chosen = { ...request, strategy: selected, stage: next.stage };
        sessionStorage.setItem(
          key,
          JSON.stringify({ source, request: chosen, steps: next.steps, focus }),
        );
        report = next;
        request = chosen;
        draw();
      } catch (e) {
        id("info").className = "bad";
        id("info").textContent =
          e instanceof Error ? e.message : "Could not save changes.";
      }
    };
    id("exports").hidden = preview;
    id("job").onclick = () => exportPlacement(accepted);
    id("replay").onclick = () => downloadJSON(report.steps, "loose-pipe.json");
    id("note").textContent = preview
      ? "Pinning sets the loose outlet aside in this tab. Your lab save stays unchanged."
      : "Exports contain accepted steps only. The lab save stays unchanged.";
    if (embedded)
      id("note").textContent = preview
        ? "Try pinning here first. The lab stays unchanged until you use the result."
        : "Return this step to the lab below, or cancel to discard the comparison.";
    id("coords").textContent = ends
      .map(
        (end, i) =>
          (i ? "B" : "A") +
          " · XYZ (in) " +
          end.point.map(f).join(", ") +
          "\nAxis " +
          end.axis.map(f).join(", "),
      )
      .join("\n");
    id("locks").textContent =
      "Connector " +
      size(report.connector) +
      " · " +
      (fixedSummary(accepted) || "No locks");
  }
  if (job)
    window.addEventListener("storage", (e) => {
      if (!e.key || e.key === KEY) draw();
    });
  draw();
  view.preset("cone");
}
try {
  open();
} catch (e) {
  id("body").hidden = true;
  id("pairError").hidden = false;
  id("why").textContent =
    e instanceof Error ? e.message : "Cannot read this job.";
}
