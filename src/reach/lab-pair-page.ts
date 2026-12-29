import { axisChoices } from "./axis-choices";
import { showMiss, type Ghost } from "./miss-view";
import { shiftedPair, shiftQuery } from "./moved-pair";
import { showMargin } from "./lab-margin-view";
import { editLimits } from "./lab-limits";
import { advancePair, labPair } from "./lab-pair";
import { KEY } from "./session";
import { changedSource } from "./sweep-job";
import { exampleDialog } from "./examples";
import { View } from "./view";
import { downloadJSON, exportPlacement, fixedSummary } from "./outlet-handoff";
import { showRoll } from "./shared-clock";
import example from "../../examples/lab-pair.json";
import "./pin.css";
import "./shared.css";
import "./lab-pair.css";

const fromLab = new URLSearchParams(location.search).get("case") === "job";
const demoMiss = new URLSearchParams(location.search).get("case") === "miss";
const key =
  "dwv.reach.lab-pair.1." + (fromLab ? "job" : demoMiss ? "miss" : "sample");
const raw = () =>
  fromLab ? localStorage.getItem(KEY) : JSON.stringify(example.start);
const reference = example.commands[0];
const id = (name: string) => document.getElementById(name) as HTMLButtonElement;
const fmt = (n: number) => Number(n.toFixed(7)) + "″";
const heading = fromLab ? "Lab copy" : "Example";
document.title = "Reach · Current and remembered ends";
id("app").innerHTML =
  `<header><a class="wordmark" href="./">Reach</a><nav><button id="examplesButton">Examples</button><button id="freshPair">Fresh copy</button></nav></header>
<section id="pairError" hidden><h1>Open two ends</h1><p id="why"></p><p>In the lab, add a trap and an outlet pipe. Choose Remember end, try a different last roll and save.</p><a href="./">Return to lab</a> · <a href="?demo=pair">Use an example</a></section>
<main class="shared labPair" id="body" hidden>
<section class="stage" aria-label="Dry assembly comparison">
<div id="view"></div>
<div class="sceneHead"><strong id="active"></strong><div><button id="iso">3D</button><button id="front">Front</button><button id="top">Top</button></div></div>
<div class="legend"><span id="linkState"></span><label><input type="checkbox" id="overlay" checked> <b id="other"></b></label></div></section>
<aside>
<div class="steps"><span>01 · Compare</span><span>02 · Keep A</span><span>03 · Fit B</span></div>
<h1>Two ends, one connector</h1>
<p id="intro"></p><p id="stale" hidden class="bad" role="status">Lab save changed. This copy keeps its accepted steps. Open a fresh copy to continue.</p>
<details id="settings"><summary id="scope"></summary><div id="limitPanel"></div><p id="profile"></p>
<p>Geometry only. Check actual dimensions, clearance and local requirements separately.</p><button id="query">Export query</button></details>
<details id="movement" hidden><summary id="moveTitle">Move B after pinning</summary>
<fieldset id="shiftFields"><legend>Shift from remembered B · inches</legend>
<div class="shiftFields">${["X", "Y", "Z"].map((k) => "<label>" + k + '<input id="shift' + k + '" inputmode="text" type="number" step="any" value="0"></label>').join("")}</div>
<div class="tools">${fromLab ? "" : '<button id="moveKeep">Reuse</button><button id="moveSwap">Replace</button><button id="moveMiss">Miss</button>'}<button id="moveUndo">Original B</button></div></fieldset><p id="shiftStatus" role="status"></p><div id="corrections" hidden></div></details>
<div id="closest" hidden></div>
<div id="summary"><span>Connector<strong id="cut"></strong></span><span>Outlet pipe<strong id="cutAction"></strong></span></div>
<div id="pair"><button id="chooseA"></button><button id="chooseB"></button></div>
<div id="endView"></div><div id="measurements" aria-live="polite"></div>
<div id="info" role="status"></div><button id="action"></button>
<div class="tools" id="exports"><button id="commands">Accepted steps</button><button id="job">Export job</button></div>
<p id="pairNote"></p>
<details><summary>Targets and locks</summary><p id="coords"></p><p id="locks"></p></details>
<a id="otherPair"></a>
</aside></main>`;
exampleDialog(id("examplesButton"));
id("freshPair").onclick = () => {
  if (
    !id("exports").hidden &&
    !id("body").hidden &&
    !confirm(
      "Replace the steps in this tab with a fresh copy? Your lab save stays unchanged.",
    )
  )
    return;
  sessionStorage.removeItem(key);
  location.reload();
};
const otherPair = document.querySelector<HTMLAnchorElement>("#otherPair")!;
otherPair.href = fromLab ? "?demo=pair" : "?demo=pair&case=job";
otherPair.textContent = fromLab ? "Try the example" : "Open my lab save";
otherPair.target = "_blank";
otherPair.rel = "noopener";

function open() {
  const prior = JSON.parse(sessionStorage.getItem(key) ?? "null");
  let report = labPair(
    prior ? prior.source : raw(),
    prior?.limits ?? reference,
    prior?.shift ? 1 : (prior?.step ?? (demoMiss ? 1 : 0)),
  );
  let shift: number[] | null = prior?.shift ?? null;
  let requestedCut: number | undefined = prior?.requestedCut;
  let committed = !!shift;
  const restored = shift
    ? shiftedPair(report, shift, true, report.source, requestedCut)
    : report;
  if (prior && JSON.stringify(restored.steps) !== JSON.stringify(prior.steps))
    throw Error("The saved steps no longer replay. Open a fresh copy.");
  let focus = report.step ? 1 : 0;
  id("body").hidden = false;
  const overlay = document.querySelector<HTMLInputElement>("#overlay")!;
  const view = new View(
    id("view"),
    () => {},
    () => {},
  );
  for (const k of ["iso", "front", "top"])
    id(k).onclick = () => view.preset(k === "iso" ? "cone" : k);
  let ghost: Ghost = null;
  const choose = (index: number) => {
    ghost = null;
    focus = index;
    draw();
  };
  let message = "";
  const editor = editLimits(
    id("limitPanel"),
    report.limits,
    reference,
    (limits) => {
      report = labPair(report.source, limits);
      message = "";
      draw();
    },
    (reason) => {
      message = reason;
      draw();
    },
  );
  const inputs = ["X", "Y", "Z"].map(
    (k) => document.getElementById("shift" + k) as HTMLInputElement,
  );
  const moves = document.getElementById("shiftFields") as HTMLFieldSetElement;
  const write = (v: number[]) =>
    inputs.forEach((input, i) => (input.value = String(v[i])));
  if (shift) write(shift);
  const axes = axisChoices(id("corrections"), (values, cut) => {
    requestedCut = cut;
    write(values);
    updateShift(true);
  });
  function updateShift(preview = false) {
    if (report.step !== 1 || committed) return;
    if (!preview) requestedCut = undefined;
    focus = 1;
    ghost = null;
    const values = inputs.map((x) => x.valueAsNumber);
    message = values.every(Number.isFinite)
      ? ""
      : "Enter three signed offsets in inches.";
    shift =
      message || (!preview && values.every((x) => x === 0)) ? null : values;
    draw(!preview);
  }
  moves.oninput = () => updateShift();
  for (const [k, v] of Object.entries({
    moveKeep: [-1.25, -0.32, 0.12],
    moveSwap: [-1.25, -0.33, 0.12],
    moveMiss: [0.25, 0, 0],
    moveUndo: [0, 0, 0],
  })) {
    if (id(k))
      id(k).onclick = () => {
        write(v);
        updateShift();
      };
  }
  function draw(resetAxes = false) {
    let showing: ReturnType<typeof shiftedPair> | typeof report = report;
    if (shift) {
      try {
        showing = shiftedPair(
          report,
          shift,
          committed,
          report.source,
          requestedCut,
        );
      } catch (e) {
        message = e instanceof Error ? e.message : "Cannot replay shift.";
      }
    }
    const { plan, ends, step, accepted, steps, held, cuts, source, windows } =
      showing;
    const stale = changedSource(source, raw());
    id("stale").hidden = !stale;
    editor.disabled = !!step || stale;
    id("movement").hidden = step !== 1 && !shift;
    moves.disabled = step !== 1 || stale;
    axes(
      report,
      moves.disabled || message ? null : shift,
      resetAxes,
      requestedCut,
    );
    id("moveTitle").textContent = shift
      ? (committed ? "Accepted B shift" : "Preview B shift") +
        " · " +
        shift.map((v) => fmt(v)).join(", ")
      : "Move B after pinning";
    id("shiftStatus").textContent =
      message && step
        ? message
        : !step
          ? ""
          : (shift ? "Shifted" : "Original") +
            " B · XYZ " +
            ends[1].point.map((v) => fmt(v)).join(", ") +
            ". Direction fixed. " +
            (plan
              ? plan.sameOutlet
                ? "Keep both cuts."
                : "Use " + fmt(plan.outlets[1]) + " outlet."
              : showing.failure);
    id("shiftStatus").className = plan && !message ? "" : "bad";
    const { limits } = report;
    id("scope").textContent =
      message && !step
        ? "Check limits before continuing"
        : (step ? "Fixed limits" : "Edit limits") +
          " · " +
          (limits.minimumFall === undefined
            ? "fall unchecked"
            : limits.minimumFall + "″/ft fall") +
          " · " +
          fmt(limits.tolerance) +
          " tip";
    id("query").disabled = !!message;
    id("query").onclick = () =>
      downloadJSON(
        shift
          ? shiftQuery(report, shift, requestedCut)
          : { start: steps.start, commands: [{ type: "labPair", ...limits }] },
        "lab-pair-query.json",
      );
    for (const k of ["summary", "pair", "endView"]) id(k).hidden = !!message;
    const diagnostic = showMiss(
      id("closest"),
      !message && "minimum" in showing ? showing.minimum : undefined,
      report.accepted.pose,
      ends[1].point,
      limits.tolerance,
      !plan,
      ghost,
      (v) => {
        focus = 1;
        ghost = v;
        draw();
      },
    );
    if (message) {
      showMargin(id("measurements"), undefined, focus);
      id("active").textContent = step ? "A · Accepted" : "Original assembly";
      id("intro").textContent = step
        ? "Keep A. Enter all offsets to try B."
        : "Fix the limits to compare again.";
      id("action").hidden = true;
      id("info").className = "bad";
      id("info").textContent = message;
      overlay.parentElement!.hidden = true;
      view.showOutlet(accepted, undefined, {
        mode: "cone",
        curves: [],
        caption: "",
      });
      return;
    }
    const active = plan?.states[focus] ?? accepted;
    const lock = accepted.locks.pipe;
    const target = focus
      ? shift
        ? "B · Shifted"
        : "B · Remembered"
      : step
        ? "A · Accepted"
        : "A · Current";
    id("active").textContent = plan
      ? target
      : diagnostic
        ? "A · Purple B"
        : step
          ? "A · Accepted"
          : "Original assembly";
    id("other").textContent = focus ? "Purple · A" : "Purple · B";
    overlay.parentElement!.hidden = !plan;
    id("linkState").textContent =
      { pin: "Pinned", installed: "Installed", free: "Free" }[lock] +
      " connector";
    id("linkState").style.setProperty(
      "--link",
      lock === "pin" ? "#ed8525" : lock === "installed" ? "#3c4759" : "#008682",
    );
    view.showOutlet(
      { ...active, locks: accepted.locks },
      undefined,
      { mode: "cone", curves: [], caption: "" },
      ends[focus].point,
      diagnostic ??
        (overlay.checked ? plan?.states[1 - focus].pose : undefined),
    );
    document
      .querySelectorAll(".steps span")
      .forEach((el, i) => el.classList.toggle("current", step === i));
    id("intro").textContent = demoMiss
      ? step === 2
        ? "Example saved in this tab. Restart to try another cut."
        : "A is pinned. The example starts with B moved ¼″ in X. Try keeping both pieces, then compare a new outlet. Only acceptance saves B."
      : heading +
        " · " +
        accepted.pose.angle +
        "° pair. " +
        (plan
          ? "Compare dry positions. Keep the first elbow in place."
          : "No common fit under these limits. Your assembly is unchanged.");
    id("stale").hidden = !stale;
    id("cut").textContent = plan
      ? (plan.keepConnector ? "Keep " : "Change to ") + fmt(plan.connector)
      : step
        ? fmt(report.plan!.connector)
        : fmt(cuts.connector);
    id("cutAction").textContent = !plan
      ? step
        ? fmt(report.plan!.outlets[0])
        : fmt(cuts.outlet)
      : plan.keepOutlet
        ? "Keep " + fmt(cuts.outlet)
        : plan.sameOutlet
          ? "Use " + fmt(plan.outlets[0])
          : "Swap for B";
    for (const i of [0, 1]) {
      const button = id(i ? "chooseB" : "chooseA");
      const label = i
        ? shift
          ? "Shifted"
          : "Remembered"
        : step
          ? "Accepted"
          : "Current";
      const pose =
        plan?.states[i].pose ?? (step && !i ? report.accepted.pose : undefined);
      button.innerHTML =
        "<b>" +
        (i ? "B" : "A") +
        "</b><span>" +
        label +
        "<strong>" +
        (pose
          ? fmt((plan ?? report.plan!).outlets[i]) + " outlet"
          : "Show goal") +
        "</strong></span><span>" +
        (pose
          ? "Last roll<strong>" + Number(pose.turn.toFixed(5)) + "°</strong>"
          : "Connector<strong>" +
            (windows[i].span?.map(fmt).join(" – ") ?? "No range") +
            "</strong>") +
        "</span>";
      button.setAttribute("aria-pressed", String(focus === i));
      button.onclick = () => choose(i);
    }
    showRoll(
      id("endView"),
      plan?.states[0] ?? accepted,
      plan?.states[1] ?? null,
      focus,
      choose,
    );
    showMargin(id("measurements"), plan?.measurements[focus], focus);
    const info = id("info");
    info.className = plan ? "good" : "bad";
    info.textContent = !plan
      ? [showing.failure, shift ? null : windows[focus].reason]
          .filter(Boolean)
          .join(" · ")
      : step === 0
        ? held
          ? "Keep the " +
            (lock === "installed" ? "installed" : "pinned") +
            " connector."
          : "Accept A to pin this connector on the copy."
        : step === 1
          ? "A accepted. B keeps the connector."
          : "B accepted. Both steps are saved in this tab.";
    const action = id("action");
    action.hidden = !plan || step === 2;
    if (!plan && shift)
      id("info").textContent =
        "A stays fixed. " + (showing.failure ?? "Try another offset.");
    action.disabled = stale;
    action.textContent =
      focus !== step
        ? "Preview " + (step ? "B" : "A")
        : step
          ? shift
            ? "Accept shifted B"
            : "Accept B"
          : held
            ? "Accept A"
            : "Accept A & pin connector";
    id("exports").hidden = !step;
    id("commands").onclick = () => downloadJSON(steps, "lab-pair-steps.json");
    id("job").onclick = () => exportPlacement(accepted);
    id("pairNote").textContent =
      "Previews never change the lab save. Exports include accepted steps only.";
    id("coords").textContent = ends
      .map(
        (e, i) =>
          (i ? "B" : "A") +
          " · XYZ (in) " +
          e.point.map((n) => n.toFixed(4)).join(", ") +
          "\nAxis " +
          e.axis.map((n) => n.toFixed(5)).join(", "),
      )
      .join("\n");
    id("locks").textContent = fixedSummary(accepted) || "No locks";
    id("profile").textContent =
      "2″ ABS · Charlotte " +
      (accepted.pose.angle === 45 ? "321" : "324") +
      " pair and 706 X. Lengths include insertion. Connector uncertainty applies even to a pinned or installed piece. " +
      (limits.minimumFall === undefined
        ? "Fall unchecked."
        : "Check fall over the entire roll uncertainty.");
    action.onclick = () => {
      if (step !== focus) {
        choose(step);
        return;
      }
      try {
        const next = shift
          ? shiftedPair(report, shift, true, raw(), requestedCut)
          : advancePair(report, raw());
        sessionStorage.setItem(
          key,
          JSON.stringify({
            source,
            limits,
            shift,
            requestedCut,
            step: next.step,
            steps: next.steps,
          }),
        );
        if (shift) committed = true;
        else report = next as typeof report;
        choose(1);
      } catch (error) {
        draw();
        info.textContent =
          error instanceof Error ? error.message : "Unable to save this step.";
        info.className = "bad";
      }
    };
  }
  overlay.onchange = () => draw();
  if (fromLab)
    window.addEventListener("storage", (event) => {
      if (!event.key || event.key === KEY) draw();
    });
  if (demoMiss) {
    document.querySelector(".labPair h1")!.textContent =
      "Keep the pipe or cut a new one?";
    id("freshPair").textContent = "Restart example";
    id("intro").after(id("axisResults"));
    if (!prior) {
      write([0.25, 0, 0]);
      updateShift();
      id("markChoices").click();
    } else draw();
  } else draw();
  view.preset("cone");
}
try {
  open();
} catch (error) {
  id("body").hidden = true;
  id("pairError").hidden = false;
  id("why").textContent =
    error instanceof Error ? error.message : "Unable to open a copy.";
}
