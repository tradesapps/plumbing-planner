import "../bay/style.css";
import "../bay/tags.css";
import "./share.css";
import { ventChoice, ventPacket, type VentTrial } from "./vent-choice";
import { tandemScene, type Camera } from "./tandem-scene";
const e = (s: string) => document.getElementById(s) as HTMLInputElement;
const fmt = (n: number) => +n.toFixed(7) + "″";
const view = tandemScene(e("space"), focus);
let camera: Camera = "bridge",
  wood = true,
  tags = true;
const params = new URLSearchParams(location.search);
for (const k of ["depth", "step"]) {
  const c = e(k) as unknown as HTMLSelectElement;
  if (Array.from(c.options).some((opt) => opt.value === params.get(k)))
    c.value = params.get(k)!;
}
e("hold").checked = params.get("hold") === "1";
const solve = () =>
  ventChoice(+e("depth").value, +e("step").value, e("hold").checked);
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
    t.over,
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
  e("index").value = String(x.trials.indexOf(t));
  e("inspect").innerHTML = `<strong>${names[status]} · ${fmt(cut)} cut</strong>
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
function refresh() {
  const { held, trials, best, close } = x;
  e("map").hidden = held;
  e("step").disabled = held;
  e("result").className = best.length ? "clear" : "allowance";
  const title = held
    ? best.length
      ? "Original vent clears"
      : "Original vent blocks B"
    : `${best.length} clear · ${close.length} allowance only`;
  e("result").innerHTML =
    `<h2>${title}</h2><p>${held ? "Release the connector to compare new cuts." : `${trials.length} samples. ${best.length ? "Check the smallest gap below." : "Cuts between marks remain open."}`}</p>`;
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
}
for (const k of ["step", "hold", "depth"])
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
  if (t.status !== "conditional") return;
  const packet = ventPacket(x.extra, x.step, x.held, t.i);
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
