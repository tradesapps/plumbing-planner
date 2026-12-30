import "../bay/style.css";
import "../bay/tags.css";
import "./section.css";
import { section, sectionPacket } from "./section";
import { measurements } from "./reading";
import { sectionScene, type View } from "./section-scene";
const e = (id: string) => document.getElementById(id) as HTMLInputElement;
const scene = sectionScene(e("space"), focus);
const press = (el: Element, b: boolean) =>
  el.setAttribute("aria-pressed", String(b));
const fmt = (x: number, n = 3) => +x.toFixed(n) + "″";
const preset = document.querySelector<HTMLSelectElement>("#preset")!;
for (const i of [3, 4, 0, 1, 2, 5]) {
  const m = measurements[i];
  preset.add(
    new Option(
      m.name + (m.shift && i !== 5 ? " · stack " + fmt(m.shift, 7) : ""),
      String(i),
    ),
  );
}
const name = new URLSearchParams(location.search).get("case");
let lens: View = "section",
  between = name === "recut" || name === "header",
  wood = true,
  tags = true;
preset.value = name === "read" ? "1" : name === "drawn" ? "0" : "3";
e("header").checked = name === "header";
let s = section(+preset.value, between, e("header").checked);
function focus(v: View) {
  lens = v;
  paint(true);
}
const evidence = {
  stable: "One cut survives",
  flips: "Reading can flip the result",
  excluded: "Excluded even at best",
  unresolved: "Unresolved",
};
function paint(move = false) {
  const { row, join, header, marked, full, status } = s;
  const q = row.fixed,
    trial = q.base.t.trial,
    h = trial.h;
  const far = h.q.join.z - h.r.extent;
  const text =
    status === "conditional"
      ? "Allowance retained"
      : status === "allowance"
        ? "Pipe only · allowance missed"
        : header
          ? "Header blocks the drain"
          : q.issues[0];
  const p = row.physical;
  const gap = (v: number) =>
    fmt(Math.abs(v), 6) + (v < 0 ? " short" : " clear");
  const face = "Stud " + (p.i + 1) + " · " + p.side;
  const extra = s.checks[1].status;
  const compare = between
    ? s.checks[0].status === "excluded"
      ? "No cut clears in this range. Showing a blocked mark."
      : extra === "excluded"
        ? "No cut keeps the extra allowance in this range."
        : "Search spans 4⅜″ to 4⅞″."
    : marked +
      "/9 marked cuts clear the vent path. " +
      full +
      " keep the allowance.";
  const summary = header
    ? "Both drain runs cross the near header. Changing a vent cut cannot free them."
    : compare;
  e("result").className =
    status === "conditional"
      ? "clear"
      : status === "allowance"
        ? "allowance"
        : "wood";
  e("result").innerHTML =
    `<h2>${text}</h2><p>${summary}</p><p>Link <b>${fmt(row.cut, 6)}</b> · Wall run <b>${fmt(q.run, 5)}</b></p>`;
  const guide: [View, string, string][] = [
    ["trap", "Shower", "1.193° tilt · proposed bore"],
    [
      "bay",
      "Near turn",
      header ? "Header clash" : fmt(trial.behindNeed) + " needed behind",
    ],
    ["far", "Drain main", fmt(far) + " beyond joists to wye"],
    ["bore", "Vent takeoff", "Tilted hole · " + fmt(trial.edge) + " edge"],
    ["turn", "Held riser", fmt(join.exposed) + " between lips"],
    ["post", face, gap(p.gap)],
    [
      "end",
      "Vent stack",
      "Wye at " + fmt(q.fitting!.join.y - h.settings.deck) + " above floor",
    ],
  ];
  e("guide").innerHTML = guide
    .map(
      ([v, a, b]) =>
        `<button data-lens="${v}"><b>${a}</b><span>${b} ›</span></button>`,
    )
    .join("");
  e("survey").innerHTML =
    `<strong>At ±1/32″ per hole center</strong><p>Pipe · ${evidence[s.readings[0]]}<br>Allowance · ${evidence[s.readings[1]]}</p><p>Upper cuts over 4⅜–4⅞″. Only the hole readings vary. The 3D view uses the selected measurements.</p>`;
  const active = guide.find((v) => v[0] === lens);
  e("readout").textContent = active
    ? active[1] + " · " + active[2]
    : lens === "whole"
      ? "Open ends assumed · 3″ drain main"
      : "Blue upright held · 2″ vent stack";
  e("save").hidden = status === "blocked";
  press(e("wood"), wood);
  press(e("tags"), tags);
  press(e("between"), between);
  press(e("marks"), !between);
  document.querySelectorAll<HTMLButtonElement>("[data-lens]").forEach((b) => {
    const v = b.dataset.lens as View;
    press(b, v === lens);
    b.onclick = () => focus(v);
  });
  scene.draw(s, lens, wood, tags, move);
}
function solve(v?: View) {
  s = section(+preset.value, between, e("header").checked);
  if (v) focus(v);
  else paint();
}
preset.onchange = () => solve();
e("header").onchange = () => solve("bay");
e("marks").onclick = () => {
  between = false;
  solve();
};
e("between").onclick = () => {
  between = true;
  solve();
};
e("reset").onclick = () => {
  wood = tags = true;
  between = false;
  e("header").checked = false;
  preset.value = "3";
  solve("section");
};
e("wood").onclick = () => {
  wood = !wood;
  paint();
};
e("tags").onclick = () => {
  tags = !tags;
  paint();
};
e("plus").onclick = () => scene.zoom(1.25);
e("minus").onclick = () => scene.zoom(0.8);
e("save").onclick = () => {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([JSON.stringify(sectionPacket(s), null, 2)], {
      type: "application/json",
    }),
  );
  a.download = "reach-section.json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1500);
};
paint(true);
