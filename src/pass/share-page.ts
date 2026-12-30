import "../bay/style.css";
import { ventSurvey, surveyPacket, type Survey } from "./vent-survey";
import "../bay/tags.css";
import "./share.css";
import {
  ventChoice,
  ventPacket,
  ventBetween,
  betweenPacket,
  type VentTrial,
} from "./vent-choice";
import { tandemScene, type Camera } from "./tandem-scene";
const e = (s: string) => document.getElementById(s) as HTMLInputElement;
const fmt = (n: number) =>
  (Math.abs(n) > 0 && Math.abs(n) < 1e-6 ? n.toExponential(2) : +n.toFixed(9)) +
  "″";
const view = tandemScene(e("space"), focus);
let camera: Camera = "bridge",
  wood = true,
  tags = true;
const params = new URLSearchParams(location.search);
for (const k of ["depth", "step", "reading"]) {
  const c = e(k) as unknown as HTMLSelectElement;
  if (Array.from(c.options).some((opt) => opt.value === params.get(k)))
    c.value = params.get(k)!;
}
e("hold").checked = params.get("hold") === "1";
const solve = () =>
  ventChoice(+e("depth").value, +e("step").value, e("hold").checked);
let survey: Survey | null = null;
let x = solve(),
  t = x.selected;
function focus(c: Camera) {
  camera = c;
  draw(true);
}
function draw(move: boolean) {
  view.draw(
    t.q,
    camera,
    wood,
    tags,
    move,
    undefined,
    x.d,
    survey ? { ...t.over, extra: survey.depth - survey.r } : t.over,
    undefined,
    undefined,
    x.held ? "Held vent" : "Vent A",
  );
  document
    .querySelectorAll<HTMLElement>("[data-view]")
    .forEach((b) =>
      b.setAttribute("aria-pressed", String(b.dataset.view === camera)),
    );
  e("wood").setAttribute("aria-pressed", String(wood));
  e("tags").setAttribute("aria-pressed", String(tags));
}
const names = {
  conditional: "Both clear",
  allowance: "Allowance short",
  crossing: "B blocked",
  blocked: "A blocked",
};
function choose(trial: VentTrial) {
  t = trial;
  const { q, over, status, cut } = t;
  const { physical, extra, fixed } = q.row;
  const pass = status === "conditional";
  const row = (k: string, v: number) =>
    `<div class="row"><span>${k}</span><b class="${v < 0 ? "low" : ""}">${fmt(v)}</b></div>`;
  const warning =
    status === "blocked"
      ? "A’s vent fails the stud check."
      : status === "crossing"
        ? "B overlaps the vent at this depth."
        : status === "allowance"
          ? "The pipe clears the wood but misses the requested extra diameter."
          : t.score < 0.001
            ? "Below 0.001″ of modeled margin. Verify dimensions before relying on this."
            : "The listed clearances pass under the trial dimensions.";
  e("cut").textContent = fmt(cut);
  const offGrid = !x.trials.includes(t);
  e("map").classList.toggle("recovered", offGrid);
  if (!offGrid) e("index").value = String(x.trials.indexOf(t));
  e("inspect").innerHTML =
    `<strong>${offGrid ? "Between marks · " : ""}${names[status]} · ${fmt(cut)} cut</strong>
 ${row("Clear of wood", physical.gap)}
 ${row("Beyond stud allowance", extra.reserve)}
 ${row("B to vent", over.clearance)}
 ${row("B to rear plane", over.wall)}
 <p>${warning}</p>
 <p>Stack branch ${fmt(fixed.fitting!.join.y)} above floor · ${fmt(Math.abs(fixed.fitting!.join.y - x.base.row.fixed.fitting!.join.y))} change. Riser and stack axis held.</p>`;
  e("save").disabled = !pass;
  e("readout").textContent = `${names[status]} · ${fmt(cut)} cut`;
  draw(false);
}
let early = false;
function coverage() {
  e("between").hidden = x.held || !!x.best.length;
  if (e("between").hidden) return;
  const limit = early ? 1 : 2048;
  const full = ventBetween(x.extra, true, limit);
  const physical =
    full.t || x.close.length ? null : ventBetween(x.extra, false, limit);
  const hit = full.t ?? physical?.t;
  const report = (s: typeof full) =>
    s.t
      ? "cut found"
      : s.range.status === "excluded"
        ? "excluded over 4⅜–4⅞″"
        : "unfinished";
  e("coverage").textContent =
    "Allowance target · " +
    report(full) +
    ". Physical clearance · " +
    (physical ? report(physical) : "cut found") +
    ". " +
    (full.range.checked + (physical?.range.checked ?? 0)) +
    " intervals checked in this family.";
  e("recover").disabled = !hit;
  e("recover").onclick = () => {
    if (hit) choose(hit);
  };
  e("pause").textContent = early ? "Resume search" : "Limit to 1 per check";
  if (hit) {
    e("result").innerHTML +=
      hit.status === "conditional"
        ? "<p><b>Found between marks · both clear</b></p>"
        : "<p>Between marks · allowance short</p>";
    if (hit.status === "conditional") e("result").className = "clear";
    choose(hit);
  }
}
e("pause").onclick = () => {
  early = !early;
  refresh(false);
};

function showReading(s: Survey) {
  const { baseline, best, depth, r, held, full, physical } = s;
  const status = (v: string) =>
    v === "found"
      ? "one layout fits"
      : v === "excluded"
        ? "no common layout"
        : "unfinished";
  e("step").disabled = true;
  e("map").hidden = e("between").hidden = true;
  e("result").className = full.match ? "clear" : "allowance";
  e("result").innerHTML =
    `<h2>Allowance · ${status(full.status)}</h2><p>Wood clearance · ${status(physical.status)}. ${held ? "A’s vent held." : "A can be recut once."} Only this crossing family.</p>`;
  function display(chosen: boolean) {
    const v = chosen && best ? best : baseline;
    t = v.t;
    const clear = v.status === "conditional";
    const label = clear
      ? "Both clear"
      : v.status === "allowance"
        ? "Allowance short"
        : "Blocked";
    const text = (k: string, n: number) =>
      `<div class="row"><span>${k}</span><b class="${n < 0 ? "low" : ""}">${fmt(n)}</b></div>`;
    e("inspect").innerHTML = `<strong>${label} · ${fmt(t.cut)} cut</strong>
    ${text("Worst wood gap", v.gap)}
    ${text("Beyond allowance", v.reserve)}
    ${text("At shallowest depth", v.wall)}
    ${text("B to vent", t.over.clearance)}
    <p>${chosen ? "Set the offset for " + fmt(depth - r) + " extra depth before assembly." : "Offset chosen at nominal depth. " + (held ? "Vent held." : "A selected at 1/128″ steps.")} No adjustment after placement.</p>
    <p>${best ? "Only a plan for error meeting both targets can be saved." : "No common plan verified. An individual measured site may still work."} Synthetic geometry only.</p>`;
    e("drawn").setAttribute("aria-pressed", String(!chosen));
    e("robust").setAttribute("aria-pressed", String(chosen));
    e("save").disabled = !chosen || !clear;
    e("readout").textContent =
      label + " · " + (chosen ? "Planned for error" : "Nominal layout");
    draw(false);
  }
  e("drawn").onclick = () => display(false);
  e("robust").disabled = !best;
  e("robust").onclick = () => display(true);
  display(!!best);
}
function refresh(reset = true) {
  const reading = +e("reading").value;
  survey = reading ? ventSurvey(x.extra, 1 / reading, x.held) : null;
  e("survey").hidden = !survey;
  if (survey) return showReading(survey);

  const { held, trials, best, close } = x;
  e("map").hidden = held;
  e("step").disabled = held;
  e("result").className = best.length ? "clear" : "allowance";
  const title = held
    ? best.length
      ? "Original vent clears"
      : "Original vent blocks B"
    : `On grid · ${best.length} clear · ${close.length} allowance only`;
  e("result").innerHTML =
    `<h2>${title}</h2><p>${held ? "Release the connector to compare new cuts." : `${trials.length} samples. ${best.length ? "Check the smallest gap below." : "See the continuous check below."}`}</p>`;
  e("strip").innerHTML = trials
    .map(
      (a) =>
        `<i class="${a.status}" title="${fmt(a.cut)} · ${names[a.status]}"></i>`,
    )
    .join("");
  e("legend").innerHTML = Object.entries(names)
    .map(
      ([k, v]) =>
        `<span><i class="${k}"></i>${trials.filter((t) => t.status === k).length} ${v}</span>`,
    )
    .join("");
  e("index").max = String(trials.length - 1);
  e("closest").disabled = !best.length;
  e("allowance").disabled = !close.length;
  choose(x.selected);
  if (reset) early = false;
  coverage();
}
for (const k of ["step", "hold", "depth", "reading"])
  e(k).onchange = () => {
    x = solve();
    refresh();
  };
e("original").onclick = () => choose(x.initial);
e("closest").onclick = () => choose(x.best[0]);
e("allowance").onclick = () => choose(x.close[0]);
e("index").oninput = () => choose(x.trials[+e("index").value]);
e("strip").onclick = (event) => {
  const r = e("strip").getBoundingClientRect();
  choose(
    x.trials[
      Math.max(
        0,
        Math.min(
          x.trials.length - 1,
          Math.floor((x.trials.length * (event.clientX - r.left)) / r.width),
        ),
      )
    ],
  );
};
document
  .querySelectorAll<HTMLElement>("[data-view]")
  .forEach((b) => (b.onclick = () => focus(b.dataset.view as Camera)));
e("wood").onclick = () => {
  wood = !wood;
  draw(false);
};
e("tags").onclick = () => {
  tags = !tags;
  draw(false);
};
e("plus").onclick = () => view.zoom(1.25);
e("minus").onclick = () => view.zoom(0.8);
e("save").onclick = () => {
  if (t.status !== "conditional" || e("save").disabled) return;
  const packet = survey
    ? surveyPacket(survey.depth, survey.r, survey.held)
    : x.trials.includes(t)
      ? ventPacket(x.extra, x.step, x.held, t.i)
      : betweenPacket(x.extra, t.cut);
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([JSON.stringify(packet, null, 2)], { type: "application/json" }),
  );
  a.download = "reach-shared-vent.json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};
refresh();
focus(camera);
