import "../bay/style.css";
import "../bay/tags.css";
import "./share.css";
import "./branch.css";
import { branchPacket, branchStudy, type BranchRow } from "./fixed-b";
import { tandemScene, type Camera } from "./tandem-scene";
const study = branchStudy();
const e = (id: string) => document.getElementById(id) as HTMLButtonElement;
const fmt = (v: number) => +v.toFixed(7) + "″";
const view = tandemScene(e("space"), focus);
const params = new URLSearchParams(location.search);
let camera: Camera = "bridge",
  wood = true,
  tags = true;
let selected = study.marks[8][params.get("mode") === "free" ? "free" : "fixed"];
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
  e(key).onclick = () => choose(study.marks[8 + selected.shift * 64][key]);
}
function choose(row: BranchRow) {
  selected = row;
  const { held, station, shift, cut, t, over, status } = row;
  const other = study.marks[8 + shift * 64][held ? "free" : "fixed"];
  const nearest = study.nearest(shift, held);
  const pass = status === "conditional";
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
    `<h2>${labels[status]} · ${shift === 0 ? "original" : (shift > 0 ? "+" : "") + fmt(shift)}</h2>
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
 <p>${pass ? "Nominal geometry only." : nearest ? "Nearest passing mark needs " + fmt(Math.abs(nearest.shift - shift)) + (nearest.shift < shift ? " lower." : " higher.") : "No passing mark."} Gaps below 0.001″ are too small for a field conclusion.</p>`;
  e("save").disabled = !pass;
  draw(false);
}
e("save").onclick = () => {
  if (selected.status !== "conditional") return;
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob(
      [JSON.stringify(branchPacket(selected.shift, selected.held), null, 2)],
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
choose(selected);
focus(camera);
