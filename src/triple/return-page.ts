import "../bay/style.css";
import "../bay/tags.css";
import "../stack/style.css";
import "../landing/style.css";
import "./return.css";
import { viewer, type View } from "../landing/view";
import { trial, baseline } from "../landing/join";
import { fixed } from "../landing/model";
import { evaluateWindow, trace, type SetName } from "./overshoot";
import type { Option3 } from "./catalog";

const el = (id: string) => document.getElementById(id)!;
const f = (id: string) => el(id) as HTMLInputElement;
const inch = (x: number) => Math.abs(x).toFixed(4) + "″";
const pretty = (x: number) => +Math.abs(x).toFixed(4) + "″";
const dir = (x: number) =>
  pretty(x) + (x < 0 ? " left" : x > 0 ? " right" : "");
const buttons = (s: string) =>
  Array.from(document.querySelectorAll<HTMLButtonElement>(s));
const press = (b: HTMLElement, y: boolean) =>
  b.setAttribute("aria-pressed", String(y));
let view: View = "bay",
  wood = true,
  tags = true,
  choice = 0;
const stage = viewer(el("space"), camera);
let update = () => {};
function camera(v: View) {
  view = v;
  buttons("[data-view]").forEach((b) => press(b, v === b.dataset.view));
  stage.frame(v, true);
  update();
}
const memo = new Map<string, ReturnType<typeof evaluateWindow>>();
function render() {
  const offset = +f("offset").value,
    depth = +f("depth").value,
    room = +f("reach").value / 16,
    set = f("set").value as SetName;
  const job = {
    ...baseline({ ...fixed, x: 36 + offset, y: -depth }),
    deck: { x: 36, diameter: 2.625 },
  };
  const wall = trial(job, 36);
  const w = { offset, depth, room, set };
  const key = JSON.stringify(w);
  if (!memo.has(key)) {
    if (memo.size > 64) memo.clear();
    memo.set(key, evaluateWindow(w, 5000, set === "single" ? 0.05 : 0.25));
  }
  const r = memo.get(key)!;
  const n = r.plans.length;
  choice = n ? (choice + n) % n : 0;
  const plan = r.plans[choice];
  const fail = r.excluded === r.rows.length;
  const outside = plan ? trace(plan).outside : 0;
  buttons("[data-space]").forEach((b) =>
    press(b, room === Number(b.dataset.space) / 16),
  );
  el("limit").textContent = pretty(room) + " per side";
  el("recipe").hidden = !plan;
  el("browse").hidden = n < 2;
  const title = plan
    ? outside > 1e-7
      ? "Pass and return"
      : "Inside the span"
    : fail
      ? "Excluded for these bends"
      : "Still open";
  const note = plan
    ? `${plan.s.turns.join("° → ")}°. ${outside > 1e-7 ? "Middle corner passes the span by " + inch(outside) + "." : "No sideways reversal needed."}`
    : fail
      ? `No allowed cuts and rolls fit with ${pretty(room)} of extra room.${room < 2 ? " Try a wider limit." : ""}`
      : "The sampled layouts did not pass. The remaining orders have no exclusion.";
  el("proof").className = plan ? "yes" : fail ? "no" : "close";
  el("proof").innerHTML = `<h2>${title}</h2><p>${note}</p>`;
  el("readout").dataset.state = plan ? "fits" : fail ? "blocked" : "allowance";
  el("readout").innerHTML =
    `<b>${plan ? plan.s.turns.join("° · ") + "° · " + pretty(outside) + " past span" : title}</b><p>${pretty(offset)} between pipe axes · ${pretty(depth)} deep</p>`;
  el("status").innerHTML =
    `<b>${n} of ${r.rows.length} orders verified</b> · ${r.excluded} excluded · ${r.open} open · ${r.budget} unfinished`;
  el("counter").textContent = `${choice + 1} / ${n}`;
  el("profile").innerHTML = diagram(plan, offset, room);
  if (plan)
    el("cuts").innerHTML = plan.build.cuts
      .map(
        (l, i) =>
          `<span>${["Vertical", "First link", "Second link", "Floor"][i]}</span><b>${inch(l)}</b>` +
          (i < 3
            ? `<span>Bend ${i + 1} roll</span><b>${plan.build.rolls[i].toFixed(4)}°</b>`
            : ""),
      )
      .join("");
  el("download").onclick = () => {
    if (!plan) return;
    const b = document.createElement("a");
    b.href = URL.createObjectURL(
      new Blob(
        [
          JSON.stringify(
            {
              scope: "Nominal projection. No installation clearance.",
              limits: w,
              trace: trace(plan),
              ...plan,
            },
            null,
            2,
          ),
        ],
        { type: "application/json" },
      ),
    );
    b.download = "return-route.json";
    b.click();
    setTimeout(() => URL.revokeObjectURL(b.href), 1000);
  };
  update = () =>
    stage.draw(
      job,
      wall,
      view,
      wood,
      tags,
      "outlet",
      plan,
      undefined,
      undefined,
      plan ? undefined : fail ? "Outside limits" : "Still open",
    );
  update();
}
function diagram(plan: Option3 | undefined, width: number, room: number) {
  const scale = 260 / Math.max(width + room * 2, 0.04);
  const px = (x: number) => 170 + scale * (x - width / 2);
  const ax = px(0),
    bx = px(width),
    left = px(-room),
    right = px(width + room);
  const t = plan ? trace(plan) : null;
  const mid = t ? px(t.mid) : 0;
  return `<div class="row"><b>Sideways movement</b><small>AXIS TO AXIS</small></div><svg viewBox="0 0 340 127" role="img" aria-label="Sideways projection of the three elbow centers">
 <rect x="${left}" y="20" width="${right - left}" height="86" fill="#e5eeed" rx="5"/>
 <rect x="${ax}" y="20" width="${bx - ax}" height="86" fill="#b5d6cf"/>
 <path stroke="#71948c" stroke-dasharray="3 3" d="M${ax} 20v86M${bx} 20v86"/>
 <text x="${ax}" y="13">Drop</text><text x="${bx}" y="122">Floor</text>
 ${t ? `<path stroke="#0d6a57" fill="none" stroke-linecap="round" stroke-linejoin="round" stroke-width="4" d="M${ax} 25 L${mid} 63 L${bx} 101"/><circle cx="${mid}" cy="63" r="6" fill="#d98a27" stroke="white" stroke-width="2"/>` : ""}
 <circle cx="${ax}" cy="25" r="4" fill="#15343c"/><circle cx="${bx}" cy="101" r="4" fill="#15343c"/></svg>
 <div>${t ? dir(t.first) + " → " + dir(t.second) + " · net " + pretty(width) : "The shaded span runs from drop to floor axis."}</div>`;
}
function reset() {
  choice = 0;
  render();
}
function preset(name: string) {
  f("offset").value = name === "small" ? "0.125" : "0.375";
  f("depth").value = "8.75";
  f("set").value = name === "large" ? "single" : "all";
  f("reach").value = name === "large" ? "24" : name === "small" ? "2" : "0";
  reset();
}
buttons("[data-view]").forEach(
  (b) => (b.onclick = () => camera(b.dataset.view as View)),
);
buttons("[data-space]").forEach(
  (b) =>
    (b.onclick = () => {
      f("reach").value = b.dataset.space!;
      reset();
    }),
);
buttons("[data-preset]").forEach(
  (b) => (b.onclick = () => preset(b.dataset.preset!)),
);
el("prev").onclick = () => {
  choice--;
  render();
};
el("next").onclick = () => {
  choice++;
  render();
};
el("reset").onclick = () => {
  preset("large");
  camera("bay");
};
for (const id of ["depth", "offset", "set"]) el(id).onchange = reset;
el("reach").onchange = reset;
el("reach").oninput = () => {
  el("limit").textContent =
    pretty(+f("reach").value / 16) + " · release to check";
};
el("wood").onclick = () => {
  wood = !wood;
  press(el("wood"), wood);
  update();
};
el("tags").onclick = () => {
  tags = !tags;
  press(el("tags"), tags);
  update();
};
el("plus").onclick = () => stage.zoom(1.3);
el("minus").onclick = () => stage.zoom(1 / 1.3);
preset("large");
camera("bay");
