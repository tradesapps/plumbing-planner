import { bendStep, clearBend } from "./before-pin";
import { Vector3 } from "three";
import sample from "../../examples/finish.json";
import { bendInput, bendOutput } from "./bend-return";
import { outletFrame } from "./finish-return";
import { KEY, read } from "./session";

import { View } from "./view";
import { finish, finishWindow, finishCut } from "./finish";
import { pipeDatums } from "./pipe-datums";
import { tapeLabel } from "./tape-label";
import { editLimits } from "./lab-limits";
import type { LabLimits } from "./lab-pair";
import { downloadJSON, exportPlacement, fixedSummary } from "./outlet-handoff";
import { exampleDialog } from "./examples";
import "./pin.css";
import "./lab-pair.css";
import "./finish.css";

const fromLab = new URLSearchParams(location.search).get("case") === "job";
const pinCase = new URLSearchParams(location.search).get("case") === "pin";
const embedded =
  window.parent !== window &&
  new URLSearchParams(location.search).get("case") === "current";
const key = embedded
  ? bendOutput
  : "dwv.reach.finish." + (fromLab ? "job" : pinCase ? "pin" : "sample");
const id = (k: string) => document.getElementById(k) as HTMLButtonElement;
const field = (k: string) => document.getElementById(k) as HTMLInputElement;
const fmt = (n: number) => Number(n.toFixed(7)) + "″";
const label = (x: number) =>
  Number.isInteger(x * 128) ? tapeLabel(x) : fmt(x);
document.title = "Reach · Finish the outlet";
id("app").innerHTML =
  `<header><a href="./" class="wordmark">Reach</a><nav><button id="examplesButton">Examples</button><button id="fresh">Fresh copy</button></nav></header>
<section id="pairError" hidden><h1>Finish the outlet</h1><p id="why"></p><p>Remember an end in the lab. Pin the last bend or mark it installed, leave the outlet free and save.</p><a href="./">Lab</a> · <a href="?demo=finish">Example</a></section>
<main class="finish" id="body" hidden>
<section class="stage"><div id="view"></div><div class="sceneHead"><strong id="active"></strong><div><button id="iso">3D</button><button id="front">Front</button><button id="socket">Socket</button></div></div>
<div class="legend"><span id="legend"></span></div></section>
<aside>
<div class="steps"><span>01 · Bend fixed</span><span id="step">02 · Fit pipe</span></div>
<h1>Finish the outlet</h1><p id="intro"></p>
<div id="summary"><span>Cut length<strong id="cut"></strong></span><span>Exposed<strong id="shown"></strong></span></div>
<p id="span"></p>
<fieldset id="picker"><div class="tools"><button id="low">Shortest</button><button id="pick">Suggested</button><button id="high">Longest</button></div>
<label>Try a cut · in<input type="number" id="customCut" step="any"></label></fieldset>
<div id="info" role="status"></div>
<button id="action">Accept outlet</button>
<div class="tools" id="exports" hidden><button id="replay">Accepted steps</button><button id="job">Export job</button></div>
<fieldset id="movement"><legend>Move the goal · inches from remembered end</legend>
<div class="tools"><button id="reset">Original</button><button id="long">+¼″ along</button><button id="side">⅛″ sideways</button></div>
<label>Along outlet<input id="along" type="number" step="any"></label><label>Sideways<input id="across" type="number" step="any"></label></fieldset>
<details><summary id="scope">Measurement and stock</summary><div id="limitPanel"></div><p id="coords"></p><p id="locks"></p></details>
<p class="foot">2″ ABS · Full ¾″ insertion assumed. Fitting bodies are schematic. Check actual parts and clearance separately.</p>
<a id="otherPair" target="_blank" rel="noopener" href="${fromLab ? "?demo=finish" : "?demo=finish&case=job"}">${fromLab ? "Try the example" : "Open my lab save"}</a>
</aside></main>`;
if (embedded) {
  document.body.classList.add("embedded");
  document.querySelector("header")!.hidden = true;
  id("otherPair").hidden = true;
} else exampleDialog(id("examplesButton"));
id("fresh").onclick = () => {
  if (
    sessionStorage.getItem(key) &&
    !confirm("Discard this tab’s accepted outlet and open a fresh copy?")
  )
    return;
  if (pinCase) clearBend();
  sessionStorage.removeItem(key);
  location.reload();
};
function open() {
  const prior = pinCase ? bendStep() : null;
  if (pinCase && !prior) return;
  const saved = JSON.parse(sessionStorage.getItem(key) ?? "null");
  const raw = () =>
    embedded
      ? sessionStorage.getItem(bendInput)
      : fromLab
        ? localStorage.getItem(KEY)
        : JSON.stringify(prior?.locked ?? sample.start);
  const source = saved?.source ?? raw();
  if (!source) throw Error("No saved assembly.");
  const s = read(source),
    frame = outletFrame(s);
  if (s.locks.last === "free" || s.locks.tail !== "free")
    throw Error("The bend must be fixed and its outlet free.");
  const defaults = sample.commands[0].request;
  let limits: LabLimits = saved?.limits ?? defaults,
    invalid = "",
    socket = false;
  const accepted = saved ? finishCut(s, saved.command).next : null;
  id("body").hidden = false;
  id("intro").textContent =
    (embedded ? "Current lab" : fromLab ? "Lab copy" : "Example") +
    " · " +
    s.pose.angle +
    "° pair. Last bend " +
    (s.locks.last === "pin" ? "pinned" : "installed") +
    " at " +
    s.pose.turn +
    "°. Only the straight outlet can change.";
  id("locks").textContent = fixedSummary(s);
  field("along").value = String(saved?.along ?? 0);
  // Older trials saved the basis vector here. Recover the displacement from the requested point.
  field("across").value = String(
    saved && typeof saved.across === "object"
      ? new Vector3(...saved.command.request.point)
          .sub(frame.end.point)
          .dot(frame.sideAxis)
      : (saved?.across ?? 0),
  );
  const picker = document.querySelector<HTMLFieldSetElement>("#picker")!,
    movement = document.querySelector<HTMLFieldSetElement>("#movement")!;
  const view = new View(
    id("view"),
    () => {},
    () => {},
  );
  const input = field("customCut");
  const editor = editLimits(
    id("limitPanel"),
    limits,
    defaults,
    (q) => {
      invalid = "";
      limits = q;
      draw();
    },
    (reason) => {
      invalid = reason;
      draw();
    },
  );
  function draw(exact?: number) {
    const along = field("along").valueAsNumber,
      side = field("across").valueAsNumber;
    const r = frame.request(limits, along, side);
    const stale = source !== raw();
    editor.disabled = movement.disabled = picker.disabled = !!saved || stale;
    const info = id("info");
    let state = accepted ?? s;
    let good = false;
    id("step").textContent = saved ? "02 · Accepted" : "02 · Fit pipe";
    id("action").disabled = true;
    id("action").hidden = !!saved;
    id("exports").hidden = !saved && !prior;
    id("span").textContent = "";
    id("cut").textContent = id("shown").textContent = "—";
    id("coords").textContent = "";
    id("low").disabled = id("high").disabled = id("pick").disabled = true;
    if (exact === undefined) input.value = "";
    try {
      if (invalid) throw Error(invalid);
      if (!Number.isFinite(along) || !Number.isFinite(side))
        throw Error("Enter both target offsets.");
      const range = finishWindow(s, r);
      id("coords").textContent =
        "Requested XYZ · " +
        r.point.map(fmt).join(", ") +
        " · worst direction error " +
        Number(range.degrees.toFixed(5)) +
        "°";
      if (!range.span) throw Error(range.reason!);
      const [lo, hi] = range.span;
      id("span").textContent = "Allowed cut · " + fmt(lo) + " to " + fmt(hi);
      for (const [key, val] of [
        ["low", lo],
        ["high", hi],
        ["pick", range.choice],
      ] as const) {
        id(key).disabled = false;
        id(key).onclick = () => {
          input.value = String(val);
          draw(val);
        };
      }
      const { plan } = finish(s, r, saved?.command.cut ?? exact);
      if (!plan) throw Error("Select a cut in the interval.");
      if (accepted && JSON.stringify(plan.next) !== JSON.stringify(accepted))
        throw Error("Accepted steps changed. Open a fresh copy.");
      state = plan.next;
      if (exact === undefined) input.value = String(plan.cut);
      id("cut").textContent = label(plan.cut);
      id("shown").textContent = label(state.pose.tail!);
      info.textContent =
        (saved
          ? "Accepted. "
          : plan.cut === range.original
            ? "Keep the existing pipe. "
            : "Preview. ") +
        "Worst tip miss " +
        fmt(plan.worst.miss) +
        " · " +
        fmt(Math.max(0, r.tolerance - plan.worst.miss)) +
        " left.";
      good = true;
      id("action").disabled = !!saved || stale;
      id("action").onclick = () => {
        if (source !== raw()) {
          draw();
          return;
        }
        try {
          const command = plan.replay.commands[0];
          finishCut(s, command);
          sessionStorage.setItem(
            key,
            JSON.stringify({ source, along, across: side, limits, command }),
          );
          location.reload();
        } catch (e) {
          info.textContent = e instanceof Error ? e.message : "Unable to save.";
        }
      };
    } catch (e) {
      info.textContent = e instanceof Error ? e.message : "Check this length.";
    }
    if (stale)
      info.textContent = "The lab save changed. Open a fresh copy to continue.";
    info.className = good && !stale ? "good" : "bad";
    id("active").textContent = saved
      ? "Accepted"
      : good
        ? "Preview"
        : "Original";
    id("socket").disabled = !good;
    const measure =
      socket && good ? pipeDatums(state.pose, state.locks, "tail") : undefined;
    view.showOutlet(
      state,
      undefined,
      { mode: "cone", curves: [], caption: "" },
      measure ? undefined : r.point,
      undefined,
      measure,
    );
    if (measure) view.focusCut(measure);
    else if (socket) {
      socket = false;
      view.preset("cone");
    }
    id("legend").textContent = measure
      ? "Orange · ¾″ inside socket"
      : "Fixed last elbow · " + s.pose.turn + "°";
  }
  if (saved || prior) {
    id("exports").hidden = false;
    id("replay").onclick = () =>
      downloadJSON(
        {
          start: prior?.start ?? s,
          commands: [
            ...(prior?.commands ?? []),
            ...(saved ? [saved.command] : []),
          ],
        },
        "finish-steps.json",
      );
    id("job").onclick = () => exportPlacement(accepted ?? s);
  }
  for (const [k, x, y] of [
    ["reset", 0, 0],
    ["long", 0.25, 0],
    ["side", 0, 0.125],
  ] as const)
    id(k).onclick = () => {
      field("along").value = String(x);
      field("across").value = String(y);
      draw();
    };
  movement.oninput = () => draw();
  input.oninput = () => draw(input.valueAsNumber);
  id("socket").onclick = () => {
    socket = true;
    draw(input.valueAsNumber);
  };
  for (const k of ["iso", "front"])
    id(k).onclick = () => {
      socket = false;
      draw(input.valueAsNumber);
      view.preset(k === "iso" ? "cone" : "front");
    };
  if (fromLab || embedded)
    window.addEventListener("storage", () => draw(input.valueAsNumber));
  draw();
  view.preset("cone");
}
try {
  open();
} catch (e) {
  id("body").hidden = true;
  id("pairError").hidden = false;
  id("why").textContent =
    e instanceof Error ? e.message : "Cannot load the job.";
}
