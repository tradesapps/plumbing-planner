import "../bay/style.css";
import "../bay/tags.css";
import "./propose.css";
import {
  proposeB,
  proposalPacket,
  type RequestB,
  type TrialB,
} from "./coupled";
import { crossB } from "./cross-b";
import { dropB } from "./drop-b";
import { tandemScene, type Camera } from "./tandem-scene";
const e = (id: string) => document.getElementById(id) as HTMLInputElement;
const fmt = (n: number) => +n.toFixed(5) + "″";
const read = (): RequestB => ({
  positions: { a: 111, b: +e("station").value },
  loose: e("inlet").value === "free",
  extra: +e("depth").value,
  headroom: +e("capRoom").value,
  budget: +e("limit").value,
});
const view = tandemScene(e("space"), focus);
let camera: Camera = "bridge",
  wood = true,
  tags = true,
  req = read(),
  result = proposeB(req),
  chosen: TrialB | undefined;
function focus(next: Camera) {
  camera = next;
  render(true);
}
function render(move: boolean) {
  const q = result.status === "menu" ? result.q : result.main.initial;
  const drop =
    result.status === "bay"
      ? dropB(q, undefined, true, "print", "right")
      : chosen?.d;
  const over =
    result.status === "bay" && drop ? crossB(q, drop, 0, 0) : chosen?.over;
  view.draw(q, camera, wood, tags, move, undefined, drop, over);
  for (const b of Array.from(document.querySelectorAll<HTMLElement>("[data-view]"))) {
    b.setAttribute("aria-pressed", String(b.dataset.view === camera));
    if (b.dataset.view === "drop" || b.dataset.view === "bridge")
      (b as HTMLButtonElement).disabled = !drop;
  }
  e("wood").setAttribute("aria-pressed", String(wood));
  e("tags").setAttribute("aria-pressed", String(tags));
}
function label(r: TrialB) {
  const name =
    r.d.shift === -3 / 64
      ? "−3/64″"
      : r.d.shift === -1 / 32
        ? "−1/32″"
        : r.choice === "left"
          ? "left"
          : r.choice === "right"
            ? "right"
            : "center";
  return `${r.d.parts.length} lower (${name}) · ${r.turn === "rolled" ? "roll" : "back"} · ${r.order === "whole" ? "whole" : "top last"}`;
}
function choose(id: number) {
  if (result.status !== "menu") return;
  chosen = result.rows.find((x) => x.id === id);
  const r = chosen;
  if (!r) throw Error("Unknown trial");
  const { over: o, seating: s } = r;
  e("save").disabled = !r.pass;
  const info = r.pass
    ? `${fmt(r.margin)} smallest selected gap`
    : !s
      ? `Vent overlap of ${fmt(-o.clearance)}`
      : `Overhead short by ${fmt(-s.margin)}`;
  e("readout").textContent = `${r.pass ? "Option" : "Miss"} ${id} · ${info}`;
  e("choice").innerHTML =
    `<strong class="${r.pass ? "" : "warn"}">${info}</strong>
 <p>A station ${req.positions.a === result.q.a ? "stays at 111″" : "111″ → " + fmt(result.q.a)} · B held at ${fmt(result.q.b)}.</p>
 <p>${r.d.shift ? "Move B left " + fmt(-r.d.shift) + " in the same hole" : "B stays centered"}. ${fmt(r.d.allowanceGap)} above bore allowance.</p>
 <p>${!s ? "Upper offset hits the fixed vent. Seating untested." : `${fmt(o.clearance)} at vent. ${r.order === "whole" ? "Lift together" : "Seat top pipe last"}. ${r.pass ? fmt(s.margin) + " left overhead." : "Finished shape fits, final lift does not."}`}</p>`;
  render(true);
}
function update() {
  const x = result;
  const options = e("option") as unknown as HTMLSelectElement;
  options.replaceChildren();
  chosen = undefined;
  e("options").hidden = true;
  e("save").disabled = true;
  const panel = e("result");
  panel.className = "";
  function summary(title: string, detail: string) {
    panel.innerHTML = `<h2>${title}</h2><p>${detail}</p>`;
    e("readout").textContent = title;
  }
  if (x.status === "bay") {
    panel.className = "wood";
    summary(
      "Blocked inside this bay",
      `Even a separate 2⅜″ swept pipe needs at least ${fmt(x.bay.back)} extra behind the fixed vent or ${fmt(x.bay.front)} in front. Leaving this bay is untested.`,
    );
    focus("bridge");
    return;
  }
  if (x.status === "main") {
    const blocked = x.main.state === "excluded";
    panel.className = blocked ? "wood" : "allowance";
    summary(
      blocked ? "Two wyes ruled out" : "Main spacing undecided",
      blocked
        ? `${fmt(x.main.shortage)} short with two separate 601s. A different join is outside this search.`
        : "Enough length for seats, but the envelope check is inconclusive. No wall options tried.",
    );
    focus("joints");
    return;
  }
  const n = x.solutions.length;
  panel.className = !x.complete ? "allowance" : n ? "clear" : "allowance";
  summary(
    `${n} screened · ${x.checked} of ${x.total} tried`,
    !x.complete
      ? "Search unfinished. More trials remain."
      : n
        ? "Fewest lower bends first. Compare with misses below."
        : "Listed trials exhausted. Other shapes or assembly orders may work.",
  );
  const misses = x.rows
    .filter((r) => !r.pass)
    .sort((a, b) => b.margin - a.margin);
  for (const [title, rows] of [
    ["Screened", x.solutions],
    ["Misses · inspect only", misses],
  ] as const) {
    if (!rows.length) continue;
    const group = document.createElement("optgroup");
    group.label = title;
    for (const r of rows)
      group.append(new Option(`${r.id} · ${label(r)}`, String(r.id)));
    options.append(group);
  }
  if (!x.checked) {
    focus("joints");
    return;
  }
  e("options").hidden = false;
  choose(+options.value);
}
e("save").onclick = () => {
  if (!chosen?.pass) return;
  const data = proposalPacket(req, chosen.id);
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }),
  );
  a.download = `reach-option-${chosen.id}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};
function run() {
  req = read();
  result = proposeB(req);
  camera =
    result.status === "menu" && result.checked && camera === "joints"
      ? "bridge"
      : camera;
  update();
}
const controls = Array.from(document.querySelectorAll<HTMLSelectElement>(
  "select:not(#option)",
));
for (const c of controls) c.onchange = run;
e("reset").onclick = () => {
  for (const c of controls)
    c.selectedIndex = Math.max(
      0,
      Array.from(c.options).findIndex((o) => o.defaultSelected),
    );
  camera = "bridge";
  run();
};
e("option").onchange = () => choose(+e("option").value);
for (const b of Array.from(document.querySelectorAll<HTMLElement>("[data-view]")))
  b.onclick = () => focus(b.dataset.view as Camera);
e("wood").onclick = () => {
  wood = !wood;
  render(false);
};
e("tags").onclick = () => {
  tags = !tags;
  render(false);
};
e("plus").onclick = () => view.zoom(1.25);
e("minus").onclick = () => view.zoom(0.8);
update();
