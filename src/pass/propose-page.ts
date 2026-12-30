import { sourcePanel, wyeSource } from "./wye-source";
import { fitInsert, infillMotion, type Parking } from "./infill";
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
let top: RequestB["top"];
const read = (): RequestB => ({
  flat: e("flat").checked,
  near: e("tailSpace").value === "off" ? undefined : +e("tailSpace").value,
  positions: { a: 111, b: +e("station").value },
  top,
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
    result.status === "bay" && !top
      ? dropB(q, undefined, true, "print", "right")
      : chosen?.d;
  const over =
    result.status === "bay" && drop ? crossB(q, drop, 0, 0) : chosen?.over;
  const fit =
    chosen?.closure && over
      ? fitInsert(over, e("park").value as Parking, +e("length").value)
      : undefined;
  const position = +e("stroke").value / 100;
  const split = fit?.pass ? { fit, position } : undefined;
  e("splice").hidden = !fit;
  if (fit) {
    e("motion").hidden = !fit.pass;
    e("inspectSplit").disabled = !fit.pass;
    e("limits").className = fit.pass ? "" : "warn";
    e("limits").textContent =
      `${fmt(fit.minPiece)} – ${fmt(fit.maxPiece)} in this parking layout. ` +
      (fit.pass
        ? "Motion fits the model."
        : fit.room < 0
          ? `${fmt(-fit.room)} outside range.`
          : "Motion unverified.");
    if (split) {
      const motion = infillMotion(fit, position);
      e("phase").textContent = motion.phase;
      e("lengths").textContent =
        `Base · insert · upper stub  ${fit.cuts.map(fmt).join(" / ")}`;
      if (camera === "splice") e("readout").textContent = motion.phase;
    }
  }
  if (camera === "splice" && !split) camera = over ? "bridge" : "joints";
  if (camera !== "splice" && chosen?.closure)
    e("readout").textContent = "One-piece stroke blocked";
  view.draw(
    q,
    camera,
    wood,
    tags,
    move,
    undefined,
    drop,
    over,
    undefined,
    split,
  );
  for (const b of Array.from(
    document.querySelectorAll<HTMLElement>("[data-view]"),
  )) {
    b.setAttribute("aria-pressed", String(b.dataset.view === camera));
    if (b.dataset.view === "top") (b as HTMLButtonElement).disabled = !chosen;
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
  return `${r.d.parts.length} lower (${name}) · ${r.turn === "rolled" ? "roll" : "back"} · ${r.order === "opposed" ? "fixed" : r.order === "whole" ? "whole" : "top last"}`;
}
function choose(id: number) {
  if (result.status !== "menu") return;
  chosen = result.rows.find((x) => x.id === id);
  const r = chosen;
  if (!r) throw Error("Unknown trial");
  const { over: o, seating: s } = r;
  e("save").disabled = !r.pass;
  e("save").hidden = !!top?.installed;
  e("stroke").value = "100";
  if (r.closure) camera = "splice";
  e("pinTop").disabled = !top && !r.pass;
  const info =
    r.exception && result.near
      ? `Main reserve short by ${fmt(result.near.deficit)}`
      : r.closure
        ? "Fits in place · blocked stroke"
        : r.pass
          ? `${fmt(r.margin)} smallest selected gap`
          : !s
            ? `Vent overlap of ${fmt(-o.clearance)}`
            : `Overhead short by ${fmt(-s.margin)}`;
  e("readout").textContent =
    `${r.pass ? "Option" : r.exception ? "Exception" : "Miss"} ${id} · ${info}`;
  e("choice").innerHTML =
    `<strong class="${r.pass ? "" : "warn"}">${info}</strong>
 <p>A station ${req.positions.a === result.q.a ? "stays at 111″" : "111″ → " + fmt(result.q.a)} · B held at ${fmt(result.q.b)}.</p>
 <p>${r.d.shift ? "Move B left " + fmt(-r.d.shift) + " in the same hole" : "B stays centered"}. ${fmt(r.d.allowanceGap)} above bore allowance.</p>
 <p>${r.closure ? `The middle group must lift ${fmt(r.closure.minLift)} to clear the lower sleeve and drop ${fmt(-r.closure.maxLift)} to clear the top. No aligned start in one piece.` : !s ? "Upper offset hits the fixed vent. Seating untested." : `${fmt(o.clearance)} at vent. ${r.order === "whole" ? "Lift together" : "Seat top pipe last"}. ${r.seating?.pass ? fmt(s.margin) + " left overhead." : "Finished shape fits, final lift does not."}`}</p>`;
  if (top) {
    const dx = Math.abs(o.start.x - top.x);
    e("choice").innerHTML +=
      `<p>${dx ? `A mirrored return would miss by ${fmt(dx)} sideways.` : "Lower and upper axes align in plan."} Offset cuts ${fmt(o.pipes[1].length)} and ${fmt(o.pipes[3].length)}. Middle cut ${fmt(o.pipes[2].length)}.</p>`;
  }
  render(true);
}
function refs() {
  const x = result;
  const enabled = req.positions.b >= 132 && x.status !== "bay";
  const box = document.getElementById("refs") as HTMLDetailsElement;
  box.hidden = !enabled;
  if (!enabled) {
    box.open = false;
    e("recutB").checked = false;
  }
  e("sourceResult").innerHTML = enabled
    ? sourcePanel(
        wyeSource(x.main.initial, x.near?.tail ?? 0),
        e("recutB").checked,
      )
    : "";
}
e("recutB").onchange = refs;
function update() {
  refs();
  const x = result;
  const options = e("option") as unknown as HTMLSelectElement;
  options.replaceChildren();
  chosen = undefined;
  e("pinTop").disabled = !top;
  e("pinTop").setAttribute("aria-pressed", String(!!top));
  e("pinTop").textContent = top ? "Release top pipe" : "Pin top pipe";
  e("installedLabel").hidden = !top;
  e("installed").checked = !!top?.installed;
  e("capRoom").disabled = !!top?.installed;
  e("pinNote").textContent = top
    ? `${top.installed ? "Installed" : "Design pin"} · X ${fmt(top.x)} · height ${fmt(top.bottom)} to 54.75″. ${top.installed ? "Only a rigid middle section moving axially is tested." : "The pipe may move during assembly."}`
    : "Pin the final position of both top pipe ends, then try centering B at the hole.";

  e("options").hidden = true;
  e("save").disabled = true;
  const panel = e("result");
  panel.className = "";
  function summary(title: string, detail: string) {
    panel.innerHTML = `<h2>${title}</h2><p>${detail}</p>`;
    e("readout").textContent = title;
  }
  const trial = x.main.result?.extent;
  const inconclusive = x.main.state === "unresolved";
  e("mainTrial").hidden = x.status === "bay" || !(trial || inconclusive);
  const near = x.status === "bay" ? undefined : x.near;
  e("lipView").hidden = !trial && !near?.clear;
  e("shortList").hidden = !(inconclusive && req.flat && x.main.best < 8.25);
  e("exceptionNote").textContent = near
    ? `${near.space < 0 ? fmt(-near.space) + " short of seating" : fmt(near.space) + " between lips"}. Reaching ¼″ with this tail would take ${fmt(near.deficit)} more along the main (${fmt(near.planChange)} in plan). The pins have not moved.`
    : "";

  e("spacing").textContent = trial
    ? `Flat ends leave ${fmt(trial.gaps.lips)} between faces and ${fmt(trial.margin)} above the tightest reserve. The earlier screen left this open.`
    : `At most ${fmt(x.main.best)} center spacing. The seats take 8″. ${req.flat ? "The trial needs at least 8¼″ including reserve." : "The initial screen asks for 10.37″. Try flat ends."}`;
  if (x.status === "bay") {
    panel.className = "wood";
    summary(
      "Blocked inside this bay",
      `Even a separate 2⅜″ swept pipe needs at least ${fmt(x.bay.back)} extra behind the fixed vent or ${fmt(x.bay.front)} in front. Leaving this bay is untested.`,
    );
    focus(top ? "joints" : "bridge");
    return;
  }
  if (x.status === "main") {
    const blocked = x.main.state === "excluded";
    panel.className = blocked ? "wood" : "allowance";
    summary(
      near
        ? "No clear seat gap"
        : blocked
          ? "Two wyes ruled out"
          : "Main spacing undecided",
      near
        ? "This tail setting uses all available spacing or more. No wall options tried."
        : blocked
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
      : top?.installed
        ? `${x.rows.filter((r) => r.over.pass).length} finished shapes fit. Neither installed end can move. Other assembly sequences remain open.`
        : n
          ? "Fewest lower bends first. Compare with misses below."
          : "Listed trials exhausted. Other shapes or assembly orders may work.",
  );
  const exceptions = x.rows
    .filter((r) => r.exception)
    .sort((a, b) => a.d.parts.length - b.d.parts.length || b.margin - a.margin);
  if (x.near) {
    summary(
      `${n} strict · ${exceptions.length} allowance only`,
      `${x.checked} of ${x.total} tried. ${x.complete ? "" : "Search unfinished. "}Each exception clears the trial shapes but misses the ¼″ gap. Inspection only.`,
    );
  }
  const misses = x.rows
    .filter((r) => !r.pass && !r.exception)
    .sort((a, b) => b.margin - a.margin);
  for (const [title, rows] of [
    ["Screened", x.solutions],
    ["Reserve short · inspect only", exceptions],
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
const controls = Array.from(
  document.querySelectorAll<HTMLSelectElement>(
    "select:not(#option):not(#park):not(#length)",
  ),
);
for (const c of controls) c.onchange = run;
e("tailSpace").onchange = () => {
  run();
  if (result.status === "menu" && result.near) focus("conflict");
};
e("pinTop").onclick = () => {
  if (!top) {
    if (!chosen?.pass) return;
    const p = chosen.over.pipes[4];
    top = { x: p.a.x, bottom: p.a.y, installed: false };
    camera = "top";
  } else top = undefined;
  run();
};
e("installed").onchange = () => {
  if (!top) return;
  top = { ...top, installed: e("installed").checked };
  run();
};
for (const id of ["park", "length"])
  e(id).onchange = () => {
    e("stroke").value = "100";
    focus("splice");
  };
e("inspectSplit").onclick = () => focus("splice");
function scrub(n: number) {
  e("stroke").value = String(n);
  const move = camera !== "splice";
  camera = "splice";
  render(move);
}
e("stroke").oninput = () => scrub(+e("stroke").value);
e("strokeStart").onclick = () => scrub(0);
e("strokeEnd").onclick = () => scrub(100);
e("lipView").onclick = () => focus("conflict");
e("flat").onchange = () => {
  run();
  if (result.status === "menu" && result.q.extent) focus("conflict");
};
e("reset").onclick = () => {
  e("flat").checked = false;
  top = undefined;
  e("park").value = "outside";
  e("length").value = "3";
  for (const c of controls)
    c.selectedIndex = Math.max(
      0,
      Array.from(c.options).findIndex((o) => o.defaultSelected),
    );
  camera = "bridge";
  run();
};
e("option").onchange = () => choose(+e("option").value);
for (const b of Array.from(
  document.querySelectorAll<HTMLElement>("[data-view]"),
))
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
if (
  ["reserve", "source"].includes(
    new URLSearchParams(location.search).get("case") ?? "",
  )
) {
  e("station").value = "133.375";
  e("flat").checked = true;
  e("tailSpace").value = "0";
  run();
  focus("conflict");
  if (new URLSearchParams(location.search).get("case") === "source")
    (document.getElementById("refs") as HTMLDetailsElement).open = true;
}
if (new URLSearchParams(location.search).get("case") === "barrels") {
  e("station").value = "132";
  e("flat").checked = true;
  run();
  focus("conflict");
}
if (
  new URLSearchParams(location.search).get("case") === "splice" &&
  chosen?.pass
) {
  const a = chosen.over.pipes[4].a;
  top = { x: a.x, bottom: a.y, installed: true };
  e("inlet").value = "fixed";
  run();
  e("splice").scrollIntoView({ block: "center" });
}
