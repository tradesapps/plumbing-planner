import "./style.css";
import "./tags.css";
import { scene, type Camera } from "./scene";
import { search } from "./search";
import { coverage, explain } from "./coverage";
import { extremum } from "./ellipse";
import { slide } from "./slide";
import type { Job } from "./model";

const el = (id: string) => document.getElementById(id)!;
const input = (id: string) => el(id) as HTMLSelectElement;
const fmt = (n: number) => (Math.abs(n) < 0.00005 ? 0 : n).toFixed(4) + "″";
function read(): Job {
  const two = input("case").value === "two",
    diameter = +input("diameter").value;
  if (input("case").value === "diagonal")
    return {
      grade: +input("grade").value,
      holes: [
        { x: 16, z: 3.25, diameter },
        { x: 32, z: 6.5, diameter },
        { x: 48, z: 3.25, diameter },
      ],
      end: { x: 64, z: 0 },
    };
  return {
    grade: +input("grade").value,
    holes: two
      ? [
          { x: 16, z: 3.5, diameter },
          { x: 32, z: -2, diameter },
        ]
      : [
          {
            x: 16,
            z:
              input("case").value === "offset"
                ? 1 / 32
                : input("case").value === "miss"
                  ? 0.08
                  : input("case").value === "edge"
                    ? 9 + 1 / 32
                    : 4.25,
            diameter,
          },
        ],
    end: { x: two ? 48 : 32, z: 0 },
  };
}
let flexible = false,
  angular = false;
const limited = el("limited") as HTMLInputElement;
const limit = () => ({ elbows, budget: limited.checked ? 10 : undefined });
let job = read(),
  elbows = 4,
  result = search(job, { elbows }),
  movable = slide(job, { elbows }),
  index = 0,
  selected = "p2",
  wood = true,
  tags = true;
const view = scene(el("space"), select);
function select(id: string) {
  if (!paths()[index] && !id.startsWith("b")) return;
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
  const plan = paths()[index];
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
let physical = slide(job, limit(), 0);
function hasException() {
  return flexible && !movable.plans.length && physical.plans.length > 0;
}
function proof() {
  if (!flexible)
    return coverage(job, limit(), "center", result.plans, result.complete);
  return coverage(
    job,
    limit(),
    "allowance",
    movable.plans,
    movable.complete,
    angular,
  );
}
function paths() {
  return flexible
    ? hasException()
      ? physical.plans
      : movable.plans
    : result.plans;
}
function render() {
  const { kind, minimum, visited, margins } = result;
  const plans = paths();
  const plan = plans[index],
    margin = margins[0];
  const audit = proof();
  const excluded = result.status === "count-excluded";
  const title = !plan
    ? excluded
      ? `At least ${minimum} elbows if centered`
      : "No path found in this plane"
    : kind === "clear"
      ? "Bore allowance met"
      : kind === "wood"
        ? "Pipe intersects wood"
        : "Pipe clears · allowance short";
  const reason = !plan
    ? excluded
      ? `Each lateral shift needs a turn out and a turn back. ${minimum > 6 ? "Try angled crossings." : "Try " + minimum + " elbows on this layout."}`
      : "This leaves other grades and arrangements open."
    : kind === "clear"
      ? `${fmt(margin.gap)} radial gap at each bore. ${fmt(margin.spare)} remains after the allowance.`
      : kind === "wood"
        ? `Pipe intrudes ${fmt(-margin.gap)} radially. The drawing shows a conflict.`
        : `Pipe clears by ${fmt(margin.gap)} radially. The diameter misses the target by ${fmt(margin.needed - job.holes[0].diameter)}.`;
  el("result").className = !plan ? "neutral" : kind;
  el("result").innerHTML =
    `<h2>${title}</h2><p>${reason}</p>${!plan && excluded && minimum <= 6 ? '<button id="expand">Try ' + minimum + " elbows →</button>" : ""}`;
  const expand = document.getElementById("expand");
  if (expand) expand.onclick = () => solve(minimum);
  el("counts").textContent =
    `Checked ${visited} signed sequences. ${plans.length} reached B through the bore centers before the diameter check.${result.uncertain ? " Some numerical cases remain unresolved." : ""}`;
  el("center").setAttribute("aria-pressed", String(!flexible));
  el("within").setAttribute("aria-pressed", String(flexible && !angular));
  el("angle").setAttribute("aria-pressed", String(angular));
  if (flexible) {
    const path = movable.plans[index];
    const label = path
      ? path.turns.length
        ? "Fits within the bores"
        : "Straight pipe fits"
      : "No allowance fit found";
    const note = path
      ? `${path.offsets.map((a, i) => "J" + (i + 1) + " · " + path.headings[i] + "° · " + fmt(a) + " offset").join(" · ")}. At least ${fmt(path.floor)} radial room left after the allowance.`
      : "Try the centered view for shortfalls. Other crossing directions remain open.";
    el("result").className = path ? "clear" : "neutral";
    el("result").innerHTML = `<h2>${label}</h2><p>${note}</p>`;
    el("counts").textContent =
      `${movable.visited} signed sequences. ${movable.plans.length} examples within the allowance. ${movable.unresolved} unresolved at the bounds. The centered comparison reached the outlet with ${result.plans.length} before the diameter check. Lateral motion uses available space, without joint play.`;
  } else if (movable.plans.length && !result.plans.length) {
    el("result").insertAdjacentHTML(
      "beforeend",
      `<p><b>${movable.plans[0].turns.length ? "An off-center route fits." : "A straight pipe fits off center."}</b> Select Use bore space.</p>`,
    );
  }
  if (hasException()) {
    const p = physical.plans[index];
    const missing = Math.max(
      ...job.holes.map(
        (h, i) =>
          extremum(job.grade, p.offsets[i], 0.125, p.headings[i]).upper -
          h.diameter / 2,
      ),
    );
    el("result").className = "allowance";
    el("result").innerHTML =
      `<h2>Pipe clears · allowance short</h2><p>Minimum radial gap ${fmt(p.floor)}. Allowance short by ${fmt(Math.max(0, missing))} radially. No opening moved.</p>`;
    const extra = coverage(
      job,
      limit(),
      "pipe",
      physical.plans,
      physical.complete,
      angular,
    );
    el("coverage").innerHTML = explain(audit, elbows) + explain(extra, elbows);
  } else el("coverage").innerHTML = explain(audit, elbows);
  if (
    !plan &&
    job.holes.length === 3 &&
    !angular &&
    audit.state !== "incomplete"
  ) {
    el("result").insertAdjacentHTML(
      "beforeend",
      '<button id="tryAngle">Allow ±22½° crossings →</button>',
    );
    el("tryAngle").onclick = () => el("angle").click();
  }
  if (audit.state === "incomplete") {
    el("result").insertAdjacentHTML(
      "afterbegin",
      "<b>Stopped early · coverage incomplete</b>",
    );
    if (!plan)
      el("result").innerHTML =
        '<h2>Stopped early · coverage incomplete</h2><button id="finish">Finish search →</button>';
    const finish = document.getElementById("finish");
    if (finish)
      finish.onclick = () => {
        limited.checked = false;
        solve(elbows);
      };
  }
  if (plan && plan.gap < 0.0625)
    el("result").insertAdjacentHTML(
      "beforeend",
      `<p><b>Tight assembly</b> · ${fmt(plan.gap)} shortest exposed pipe. Check working space.</p>`,
    );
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
  selected = "p" + (paths()[index]?.trace.crossings[0].run ?? 0);
  render();
}
function solve(cap: number, frame = false) {
  elbows = cap;
  job = read();
  result = search(job, limit());
  movable = slide(job, limit(), 0.125, angular);
  physical = slide(job, limit(), 0, angular);
  index = 0;
  selected = paths().length ? "p" + paths()[0].trace.crossings[0].run : "b0";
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
  input(id).onchange = () => {
    if (id === "case") {
      if (input("case").value === "diagonal") {
        input("diameter").value = "3.5";
        angular = false;
        flexible = true;
      } else if (+input("diameter").value > 3) {
        input("diameter").value = "2.625";
        angular = false;
        flexible = false;
      }
    }
    solve(elbows, id === "case");
  };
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
    scope: "Graded plane, forward only. Nominal ABS faces and bore check only.",
    mode: angular ? "lateral + angled" : flexible ? "lateral" : "centered",
    job,
    elbows,
    coverage: proof(),
    exception: hasException(),
    assessment: hasException()
      ? { ...physical, plans: paths().length }
      : flexible
        ? { ...movable, plans: paths().length }
        : { ...result, plans: paths().length },
    selected: paths()[index] ?? null,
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
el("center").onclick = () => {
  angular = false;
  flexible = false;
  solve(elbows);
};
el("within").onclick = () => {
  angular = false;
  flexible = true;
  solve(elbows);
};
el("angle").onclick = () => {
  angular = true;
  flexible = true;
  solve(elbows);
};
limited.onchange = () => solve(elbows);
const initial = new URL(location.href).searchParams.get("case");
if (["offset", "edge", "two", "miss"].includes(initial ?? ""))
  input("case").value = initial!;
if (initial === "diagonal") {
  input("case").value = initial;
  input("diameter").value = "3.5";
  flexible = true;
  angular = true;
}
solve(initial === "offset" || initial === "miss" ? 2 : 4, true);
