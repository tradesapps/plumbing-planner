import { profilePanel, orderPanel } from "./order-panel";
import { lastTurn } from "./tail-panel";
import { liftStudy } from "./lift";
import { pinComparison, pinnedPacket } from "./wye-pin";
import "../bay/style.css";
import "../bay/tags.css";
import "./share.css";
import "./branch.css";
import { branchPacket, branchStudy, type BranchRow } from "./fixed-b";
import { tandemScene, type Camera } from "./tandem-scene";
let study = branchStudy();
const e = (id: string) => document.getElementById(id) as HTMLButtonElement;
const fmt = (v: number) => +v.toFixed(7) + "″";
const view = tandemScene(e("space"), focus);
const params = new URLSearchParams(location.search);
let camera: Camera = "bridge",
  wood = true,
  tags = true;
let selected = study.marks[8][params.get("mode") === "free" ? "free" : "fixed"];
const wye = document.getElementById("wye") as HTMLSelectElement;
function pin() {
  return wye.value === "a" || wye.value === "b" ? wye.value : null;
}
function switchPin(held: boolean) {
  const fixed = pin();
  e("changeHeight").hidden = e("changeRise").hidden = !!fixed;
  e("wyeInfo").hidden = !fixed;
  e("profiles").hidden = e("orders").hidden = !fixed || !held;
  if (fixed && held) {
    orderPanel(study, fixed === "b");
    profilePanel(study, fixed === "b");
  }
  e("turnTest").hidden = !fixed || !held;
  if (fixed && held) lastTurn(study, fixed === "b");
  e("lift").hidden = fixed !== "a" || !held;
  if (!e("lift").hidden) {
    const trial = liftStudy(study),
      cover = trial.cover();
    e("bound").textContent =
      cover.status === "excluded"
        ? "No cut within ±⅛″ clears B and meets ¼″ per foot in this arrangement. All " +
          cover.checked +
          " intervals checked."
        : "Search unfinished.";
    const add = document.getElementById("add") as HTMLInputElement;
    function update() {
      const r = trial.sample(+add.value / 64);
      e("liftValues").textContent =
        (r.lift > 0 ? "+" : "") +
        fmt(r.lift) +
        " · " +
        fmt(r.pitch) +
        "/ft · " +
        (r.gap < 0 ? fmt(-r.gap) + " overlap" : fmt(r.gap) + " clear") +
        " · " +
        (r.short > 1e-10 ? fmt(r.short) + " fall short" : "meets fall") +
        " · " +
        (r.reserve < 0
          ? fmt(-r.reserve) + " allowance short"
          : "stud allowance met");
    }
    add.oninput = update;
    update();
  }
  if (!fixed) {
    setGrade(selected.pitch);
    return;
  }
  const q = pinComparison(study, held),
    p = q[fixed];
  choose(p.row);
  e("wyeInfo").innerHTML =
    `<strong>One rigid direction · ${fmt(p.rise)}/ft</strong>
 <p>Wye bearing ${p.bearing.toFixed(5)}° · side stop ${fixed === "a" ? "as drawn" : fmt(q.displacement) + " from original"}. The two pins differ by ${Math.abs(q.rotation).toFixed(5)}°.</p>
 <p>Both pins keep the junction center. The opposite roll would require a sideways ratio of at least ${p.floor.toFixed(5)}. This pin gives ${p.ratio.toFixed(5)}. Only the same hand remains in this assembly.</p>`;
}
wye.onchange = () => switchPin(selected.held);
function focus(c: Camera) {
  camera = c;
  draw(true);
}
function draw(move: boolean) {
  const { t, over } = selected;
  view.draw(
    t.q,
    camera,
    wood,
    tags,
    move,
    undefined,
    study.site.d,
    over,
    undefined,
    undefined,
    "Vent A",
  );
  document
    .querySelectorAll<HTMLElement>("[data-view]")
    .forEach((b) =>
      b.setAttribute("aria-pressed", String(b.dataset.view === camera)),
    );
  for (const [k, v] of Object.entries({
    wood,
    tags,
    fixed: selected.held,
    free: !selected.held,
  }))
    e(k).setAttribute("aria-pressed", String(v));
}
const labels = {
  wood: "Stud clash",
  collision: "Pipes overlap",
  allowance: "Allowance short",
  conditional: "Both clear",
  unresolved: "Unresolved",
};
const buttons = new Map<BranchRow, HTMLButtonElement>();
function bands() {
  e("bands").replaceChildren();
  buttons.clear();
  for (const key of ["fixed", "free"] as const) {
    const line = document.createElement("div");
    line.innerHTML = `<b>${key === "fixed" ? "Glued" : "Free"}</b>`;
    for (const pair of study.marks) {
      const row = pair[key];
      const b = document.createElement("button");
      b.className = row.status;
      b.title = `B ${key} · ${fmt(row.shift)} · ${labels[row.status]}`;
      b.setAttribute("aria-label", b.title);
      b.dataset.tick = String(row.shift * 64);
      b.dataset.mode = key;
      b.onclick = () => choose(row);
      line.appendChild(b);
      buttons.set(row, b);
    }
    e("bands").appendChild(line);
    e(key).onclick = () =>
      pin()
        ? switchPin(key === "fixed")
        : choose(study.marks[8 + Math.round(selected.shift * 64)][key]);
  }
}
const slider = document.getElementById("pitch") as HTMLInputElement;
function setGrade(p: number) {
  study = branchStudy(p);
  bands();
  choose(
    study.marks[8 + Math.round(selected.shift * 64)][
      selected.held ? "fixed" : "free"
    ],
  );
}
slider.oninput = () => setGrade(+slider.value / 2000);
e("flat").onclick = () => setGrade(0.25);
function choose(row: BranchRow) {
  selected = row;
  const { held, station, shift, cut, t, over, status } = row;
  const other = pin()
    ? study.at(shift, !held, row.pitch)
    : study.marks[8 + shift * 64][held ? "free" : "fixed"];
  const nearest = pin() ? null : study.nearest(shift, held);
  const pass = status === "conditional";
  const grades = study.pitches(shift, held);
  slider.value = String(Math.round(row.pitch * 2000));
  e("grade").textContent = fmt(row.pitch);
  e("matches").textContent =
    grades.passing.length + " of 21 rises pass here · 0.0005″ steps";
  e("solve").disabled = !grades.best;
  e("solve").onclick = () => {
    if (grades.best) setGrade(grades.best.pitch);
  };

  buttons.forEach((b, r) => b.setAttribute("aria-pressed", String(r === row)));
  e("height").textContent = fmt(station.y);
  e("nearest").disabled = !nearest || pass;
  e("nearest").onclick = () => {
    if (nearest) choose(nearest);
  };
  e("result").className = pass
    ? "clear"
    : status === "allowance"
      ? "allowance"
      : "wood";
  e("result").innerHTML =
    `<h2>${labels[status]} · ${Math.abs(shift) < 1e-12 ? "original" : (shift > 0 ? "+" : "") + fmt(shift)}</h2>
 <p>${held ? "All ten B stops held." : "B can be recut."} ${held ? "Unbuilt" : "Glued"} at the same height · ${labels[other.status].toLowerCase()}.</p>`;
  e("readout").textContent =
    `B ${held ? "glued" : "unbuilt"} · ${fmt(over.clearance)} to vent`;
  const line = (name: string, n: number) =>
    `<div class="row"><span>${name}</span><b class="${n < 0 ? "low" : ""}">${fmt(n)}</b></div>`;
  e("inspect").innerHTML =
    `<strong>${held ? "Installed offset" : "New offset"}</strong>
 ${line("A connector", cut)}
 ${line("A to B", over.clearance)}
 ${line("B to rear plane", over.wall)}
 ${line("A to wood", t.q.row.physical.gap)}
 ${line("Beyond stud allowance", t.q.row.extra.reserve)}
 <p>${pass ? "Nominal geometry only." : nearest ? "Nearest passing mark needs " + fmt(Math.abs(nearest.shift - shift)) + (nearest.shift < shift ? " lower." : " higher.") : pin() ? "This wye cannot turn in place." : "No passing mark."} Gaps below 0.001″ are too small for a field conclusion.</p>`;
  e("save").disabled = !pass;
  draw(false);
}
e("save").onclick = () => {
  if (selected.status !== "conditional") return;
  const which = pin();
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob(
      [
        JSON.stringify(
          which
            ? pinnedPacket(selected.held, which)
            : branchPacket(selected.shift, selected.held, selected.pitch),
          null,
          2,
        ),
      ],
      { type: "application/json" },
    ),
  );
  a.download = "reach-stack-height.json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};
e("original").onclick = () =>
  choose(study.marks[8][selected.held ? "fixed" : "free"]);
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
bands();
choose(selected);
if (params.get("case") === "rise") e("solve").click();
if (["pin", "turn", "orders", "profiles"].includes(params.get("case") ?? "")) {
  if (params.get("case") === "turn") e("turnTest").setAttribute("open", "");
  if (params.get("case") === "profiles") e("profiles").setAttribute("open", "");
  if (params.get("case") === "orders") e("orders").setAttribute("open", "");
  wye.value = "a";
  switchPin(selected.held);
}
focus(camera);
