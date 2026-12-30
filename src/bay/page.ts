import "./style.css";
import "./tags.css";
import { scene, type Camera } from "./scene";
import { search } from "./search";
import type { Job } from "./model";

const el = (id: string) => document.getElementById(id)!;
const input = (id: string) => el(id) as HTMLSelectElement;
const fmt = (n: number) => n.toFixed(4) + "″";
function read(): Job {
  const two = input("case").value === "two",
    diameter = +input("diameter").value;
  return {
    grade: +input("grade").value,
    holes: two
      ? [
          { x: 16, z: 3.5, diameter },
          { x: 32, z: -2, diameter },
        ]
      : [{ x: 16, z: 4.25, diameter }],
    end: { x: two ? 48 : 32, z: 0 },
  };
}
let job = read(),
  elbows = 4,
  result = search(job, { elbows }),
  index = 0,
  selected = "p2",
  wood = true,
  tags = true;
const view = scene(el("space"), select);
function select(id: string) {
  if (!result.plans[index] && !id.startsWith("b")) return;
  selected = id;
  paint();
}
function camera(mode: Camera) {
  document
    .querySelectorAll<HTMLElement>("[data-view]")
    .forEach((b) =>
      b.setAttribute("aria-pressed", String(b.dataset.view === mode)),
    );
  view.frame(
    job,
    mode,
    selected.startsWith("b") ? Number(selected.slice(1)) : 0,
  );
}
function paint() {
  const plan = result.plans[index];
  view.redraw(job, plan, selected, wood, tags);
  const b = Number(selected.slice(1)),
    r = plan?.trace.runs[b];
  const text = selected.startsWith("b")
    ? `J${b + 1} &nbsp; · &nbsp; Center ${job.holes[b].x}″ along, ${job.holes[b].z}″ across`
    : selected.startsWith("e")
      ? `Elbow ${b + 1} &nbsp; · &nbsp; ${plan.turns[b]}° &nbsp; / &nbsp; ABS ${Math.abs(plan.turns[b]) === 45 ? 321 : 324}`
      : `P${b + 1} &nbsp; · &nbsp; Cut ${fmt(r.cut)} &nbsp; / &nbsp; ${r.grade.toFixed(3)}″ per ft`;
  el("readout").innerHTML = text;
  document
    .querySelectorAll<HTMLElement>("[data-id]")
    .forEach((btn) =>
      btn.setAttribute("aria-pressed", String(btn.dataset.id === selected)),
    );
}
function render() {
  const { plans, kind, minimum, visited, margins } = result;
  const plan = plans[index],
    margin = margins[0];
  const excluded = result.status === "count-excluded";
  const title = !plan
    ? excluded
      ? `At least ${minimum} elbows needed`
      : "No path found in this plane"
    : kind === "clear"
      ? "Bore allowance met"
      : kind === "wood"
        ? "Pipe intersects wood"
        : "Pipe clears · allowance short";
  const reason = !plan
    ? excluded
      ? `Each lateral shift needs a turn out and a turn back. Try ${minimum} elbows on this layout.`
      : "This leaves other grades and arrangements open."
    : kind === "clear"
      ? `${fmt(margin.gap)} radial gap at each bore. ${fmt(margin.spare)} remains after the allowance.`
      : kind === "wood"
        ? `Pipe intrudes ${fmt(-margin.gap)} radially. The drawing shows a conflict.`
        : `Pipe clears by ${fmt(margin.gap)} radially. The diameter misses the target by ${fmt(margin.needed - job.holes[0].diameter)}.`;
  el("result").className = !plan ? "neutral" : kind;
  el("result").innerHTML =
    `<h2>${title}</h2><p>${reason}</p>${!plan && excluded ? '<button id="expand">Try ' + minimum + " elbows →</button>" : ""}`;
  const expand = document.getElementById("expand");
  if (expand) expand.onclick = () => solve(minimum);
  el("counts").textContent =
    `Checked ${visited} signed sequences. ${plans.length} reached B through the bore centers before the diameter check.${result.uncertain ? " Some numerical cases remain unresolved." : ""}`;
  el("inspect").innerHTML = plan
    ? `<div class="row"><h2>${kind === "wood" ? "Conflict" : "Path"} ${index + 1} of ${plans.length}</h2><div class="pair"><button id="prev" aria-label="Previous path" ${index === 0 ? "disabled" : ""}>←</button><button id="next" aria-label="Next path" ${index === plans.length - 1 ? "disabled" : ""}>→</button></div></div>
 <div class="turns">${plan.turns.map((a, i) => `<button data-id="e${i}">${a > 0 ? "+" : ""}${a}°</button>`).join("")}</div>
 <div class="cuthead"><span>Pipe</span><span>Cut length</span><span>Fall / ft</span></div>
 ${plan.trace.runs.map((r, i) => `<button data-id="p${i}" class="cut"><b>P${i + 1}</b><span>${fmt(r.cut)}</span><span>${r.grade.toFixed(4)}″</span></button>`).join("")}`
    : "";
  if (plan) {
    el("prev").onclick = () => change(-1);
    el("next").onclick = () => change(1);
    document
      .querySelectorAll<HTMLElement>("[data-id]")
      .forEach((btn) => (btn.onclick = () => select(btn.dataset.id!)));
  }
  paint();
}
function change(step: number) {
  index += step;
  selected = "p" + (result.plans[index]?.trace.crossings[0].run ?? 0);
  render();
}
function solve(cap: number, frame = false) {
  elbows = cap;
  job = read();
  result = search(job, { elbows });
  index = 0;
  selected = result.plans.length
    ? "p" + result.plans[0].trace.crossings[0].run
    : "b0";
  el("cap")
    .querySelectorAll("button")
    .forEach((btn) =>
      btn.setAttribute("aria-pressed", String(+btn.textContent! === cap)),
    );
  render();
  if (frame) camera("orbit");
}
el("cap")
  .querySelectorAll("button")
  .forEach((btn) => (btn.onclick = () => solve(+btn.textContent!)));
for (const id of ["case", "diameter", "grade"])
  input(id).onchange = () => solve(elbows, id === "case");
document
  .querySelectorAll<HTMLElement>("[data-view]")
  .forEach((btn) => (btn.onclick = () => camera(btn.dataset.view as Camera)));
el("plus").onclick = () => view.zoom(1.25);
el("minus").onclick = () => view.zoom(0.8);
el("wood").onclick = () => {
  el("wood").setAttribute("aria-pressed", String((wood = !wood)));
  paint();
};
el("tags").onclick = () => {
  el("tags").setAttribute("aria-pressed", String((tags = !tags)));
  paint();
};
el("save").onclick = () => {
  const output = {
    scope:
      "Graded plane, forward only, centered crossings. Nominal ABS faces and bore check only.",
    job,
    elbows,
    assessment: { ...result, plans: result.plans.length },
    selected: result.plans[index] ?? null,
  };
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(output, null, 2)], { type: "application/json" }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = "Reach-joist.json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};
solve(4, true);
