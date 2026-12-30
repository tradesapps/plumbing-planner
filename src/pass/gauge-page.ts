import "../bay/style.css";
import "./gauge.css";
import { gaugeTrial, gaugePacket, readings, observation } from "./gauge-trial";
import { continuous } from "./gauge-bound";
import { refit, refitPacket } from "./refit";
import type { Gauge } from "./gauge";

const el = (id: string) => document.getElementById(id)!;
const input = (id: string) => el(id) as HTMLInputElement;
const mm = (n: number) => +n.toFixed(4) + "″";
const signed = (n: number) =>
  (n >= 0 ? "+" : "−") + Math.abs(n).toFixed(4) + "″";
const names = ["x", "z", "drift"];
const labels = [
  "Center along wall · X",
  "Center into wall · Z",
  "Skew · change in X",
];
const errors = [0, 1 / 32, 1 / 16, 1 / 8];
const add = (id: string, label: string, on: () => void) => {
  const b = document.createElement("button");
  b.textContent = label;
  b.onclick = on;
  el(id).append(b);
  return b;
};
let trial = gaugeTrial(),
  error = 1 / 32,
  request = 0;
const choices = readings.map((r, i) => add("choices", r.title, () => pick(i)));
const buttons = errors.map((e, i) =>
  add("errors", ["Exact", "±1⁄32″", "±1⁄16″", "±⅛″"][i], () => {
    error = e;
    paint();
  }),
);
names.forEach((name, i) => {
  const field = document.createElement("div");
  const lim = i === 2 ? 0.5 : 0.25;
  field.innerHTML = `<div class="row"><label for="${name}">${labels[i]}</label><b id="v${name}"></b></div><input id="${name}" type="range" min="-${lim}" max="${lim}" step="0.00390625">`;
  el("controls").append(field);
  input(name).oninput = paint;
});
function face(q: Gauge, side: "under" | "over") {
  const v = q[side];
  const color =
    v.physical < 0 ? "#ff9984" : v.reserve < 0 ? "#ffd48e" : "#8ae2c4";
  const ellipse = (r: number, attr: string) =>
    `<ellipse rx="${q.major * r * 100}" ry="${q.minor * r * 100}" ${attr}/>`;
  const scale = Math.max(
    145,
    Math.ceil(
      104 * q.major +
        100 * Math.max(...[q.under, q.over].map((p) => Math.hypot(p.dx, p.dz))),
    ),
  );
  const transform = `translate(${v.dx * 100},${v.dz * 100}) rotate(${(q.phi * 180) / Math.PI})`;
  return `<figure><figcaption>${side === "under" ? "Deck underside" : "Plate top"}</figcaption>
 <svg viewBox="-${scale} -${scale} ${2 * scale} ${2 * scale}" role="img" aria-label="Physical margin ${signed(v.physical)}">
 <defs><pattern id="grain${side}" width="8" height="8" patternUnits="userSpaceOnUse"><path d="M0 8 8 0" stroke="#ae8253" stroke-width="1.6"/></pattern>
 <mask maskUnits="userSpaceOnUse" id="cut${side}" x="-200" y="-200" width="400" height="400">
 <rect x="-200" y="-200" width="400" height="400" fill="white"/><circle r="106.25" fill="black"/>
 </mask></defs>
 <path d="M-128 -128h256v256h-256z M0 -106.25a106.25 106.25 0 1 0 0 212.5a106.25 106.25 0 1 0 0 -212.5" fill-rule="evenodd" fill="url(#grain${side})"/>
 <circle r="106.25" fill="#0f2631" stroke="#f4ce98" stroke-width="2"/>
 <g transform="${transform}">
 ${ellipse(1.0125, 'stroke="#fff" stroke-width="1.25" stroke-dasharray="4 3" fill="none"')}
 ${ellipse(0.95, 'stroke="#7bd6ff" stroke-width="2" fill="#388cb3" fill-opacity=".58"')}
 ${ellipse(0.805, 'stroke="#79b7cb" fill="#132e3a"')}
 </g>
 <g mask="url(#cut${side})"><g transform="${transform}">
 ${ellipse(1.0125, 'fill="#ffb451" fill-opacity=".72"')}
 ${ellipse(0.95, 'fill="#ff7056"')}
 </g></g>
 <path d="M-13 0H13M0 -13V13" stroke="#ccd8dc" stroke-width="1"/>
 <circle cx="${v.dx * 100}" cy="${v.dz * 100}" r="3" fill="#7bd6ff"/>
 </svg><b style="color:${color}">${signed(v.physical)}</b></figure>`;
}
function pick(i: number) {
  const p = readings[i];
  [p.x, p.z, p.drift].forEach((n, j) => (input(names[j]).value = String(n)));
  paint();
}
function measure() {
  const [x, z, d] = names.map((name) => Number(input(name).value));
  return gaugePacket(trial, observation(x, z, d), error);
}
let compare = false;
let budget = 0;
const aims = [0, 1, 25].map((n, i) =>
  add("aims", ["Original", "Center only", "25 aims"][i], () => {
    budget = n;
    paint();
  }),
);
const hole = () =>
  observation(+input("x").value, +input("z").value, +input("drift").value);
function search() {
  return refit(
    trial,
    hole(),
    error,
    input("newSource").value === "print" ? "print" : "table",
    budget,
  );
}
function proof(a: ReturnType<typeof search>) {
  el("coverage").hidden = budget !== 25;
  if (budget !== 25) return;
  const { results } = continuous(trial.trial.h, a.fixed, error, a.source);
  const answer = (r: (typeof results)[number]) => {
    const blocked = r.why === "x" || r.why === "z";
    const witness =
      a.best &&
      a.best.view.frame >= 0 &&
      a.best.view[r.test === "pipe" ? "physical" : "reserve"] >= 0;
    return blocked
      ? '<b class="excluded">Excluded</b>'
      : witness
        ? '<b class="example">Example fits</b>'
        : '<b class="unknown">Unresolved</b>';
  };
  el("cells").innerHTML =
    "<span>Cuts</span><span>Pipe</span><span>With extra</span><span>Fixed</span>" +
    answer(results[0]) +
    answer(results[1]) +
    "<span>Variable</span>" +
    answer(results[2]) +
    answer(results[3]);
  const b = results[2],
    c = results[3];
  const lost = (r: typeof b) => r.why === "x" || r.why === "z";
  const failed = lost(b) ? b : lost(c) ? c : null;
  el("reason").textContent = failed
    ? (failed === b ? "No straight pipe" : "No pipe with the extra diameter") +
      " from this tee can cross both faces. The " +
      failed.why.toUpperCase() +
      " limits conflict after " +
      failed.trace.length +
      " passes, even with variable cuts."
    : "A surviving range alone proves no placement. Example fits refers to the displayed readings only.";
}
function applySkew(d: number) {
  compare = true;
  budget = 25;
  error = 0;
  input("newSource").value = "table";
  input("x").value = input("z").value = "0";
  input("drift").value = String(d);
  paint();
}
el("lessSkew").onclick = () => applySkew(0.125);
el("moreSkew").onclick = () => applySkew(0.25);

function comparePlan() {
  el("compare").hidden = !compare;
  el("datum").hidden = !compare;
  el("tryFit").textContent = compare
    ? "← Return to fixed pipe"
    : "Try a new route in the same hole →";
  el("question").textContent = compare
    ? "Can we use this hole?"
    : "Will it clear both faces?";
  el("intro").textContent = compare
    ? "Try the center first, then let the pipe pass off center. Every attempt uses the same opening."
    : "The pipe stays fixed. Move the opening or change the drill angle through the deck and plate.";
  if (!compare) return measure();
  aims.forEach((b, i) =>
    b.setAttribute("aria-pressed", String(budget === [0, 1, 25][i])),
  );
  const a = search();
  proof(a);
  const b = a.best;
  const center = a.center;
  const title = !budget
    ? "Original pipe"
    : !b
      ? "No placement at these aims"
      : a.clear
        ? "Allowance recovered"
        : "No full margin in this sample";
  const why = !budget
    ? "Choose Center only to solve for the new tap."
    : !center
      ? "Center aim unsupported."
      : center.rear < 0
        ? "Center needs " + mm(-center.rear) + " more rear space."
        : center.hub < 0
          ? "Center puts the tee " + mm(-center.hub) + " into the deck."
          : !center.count
            ? "Center fails the layout checks."
            : "Center reaches the opening.";
  const result = budget
    ? " " +
      a.tested +
      " of " +
      a.total +
      " aims tried. " +
      (b
        ? a.clear +
          " of " +
          a.checked +
          " layouts cover the allowance at this reading precision."
        : "Original pipe still shown.")
    : "";
  el("verdict").innerHTML = "<b>" + title + "</b>" + why + result;
  const rows: string[][] = [];
  if (b) {
    const h = b.trial.trial.h,
      initial = trial.trial.h;
    rows.push(
      ["Takeoff roll", h.choice.roll.toFixed(5) + "°"],
      ["Arm cut change", signed(h.arm - initial.arm)],
      ["Lower vent cut", mm(b.trial.cut)],
      [
        "Upper turn",
        b.trial.e.name +
          " " +
          (b.trial.e.hand === 1 ? "B" : b.trial.e.hand === -1 ? "A" : ""),
      ],
      ["Behind the wall", signed(b.trial.trial.rear)],
      ["Tee below deck", signed(h.ventTop)],
      ["Hole margin at ±" + mm(error), signed(b.margin)],
    );
  }
  el("differences").innerHTML = rows
    .map(([k, v]) => "<span>" + k + "</span><b>" + v + "</b>")
    .join("");
  return b ? gaugePacket(b.trial, b.reading, error) : measure();
}
function example() {
  compare = true;
  budget = 0;
  error = 0;
  input("newSource").value = "table";
  input("x").value = input("drift").value = "0";
  input("z").value = "-0.25";
  paint();
}
el("example").onclick = example;
el("tryFit").onclick = () => {
  compare = !compare;
  budget = 0;
  paint();
};
input("newSource").onchange = paint;

function paint() {
  const { observed: q, worst, limits } = comparePlan();
  const [x, z, d] = names.map((name) => Number(input(name).value));
  names.forEach(
    (name) => (el("v" + name).textContent = mm(+input(name).value)),
  );
  choices.forEach((b, i) => {
    const r = readings[i];
    b.setAttribute(
      "aria-pressed",
      String(r.x === x && r.z === z && r.drift === d),
    );
  });
  buttons.forEach((b, i) =>
    b.setAttribute("aria-pressed", String(errors[i] === error)),
  );
  el("source").textContent =
    (trial.trial.h.r.section.source === "control" ? "Example" : "Local job") +
    " · 39° takeoff";
  el("faces").innerHTML = face(q, "under") + face(q, "over");
  const title = {
    clear: "Opening clears the allowance",
    allowance: "Pipe clears, allowance falls short",
    contact: "Pipe intersects wood",
    frame: "Opening crosses a framing limit",
  }[q.status];
  const detail =
    q.status === "frame"
      ? "Outside the " +
        (q.edge < q.seat ? "wall footprint" : "stud seat limit") +
        " by " +
        mm(-q.frame) +
        "."
      : q.status === "contact"
        ? "The pipe extends " + mm(-q.physical) + " past the opening."
        : q.status === "allowance"
          ? "The limiting gap is " +
            mm(q.physical) +
            ". The extra envelope needs " +
            mm(-q.reserve) +
            " more."
          : "The extra envelope clears by " + mm(q.reserve) + ".";
  el("result").className =
    q.status === "frame" || q.status === "contact" ? "wood" : q.status;
  el("result").innerHTML = "<h2>" + title + "</h2><p>" + detail + "</p>";
  el("reading").innerHTML = "Physical margin<b>" + signed(q.physical) + "</b>";
  el("range").innerHTML = "With allowance<b>" + signed(q.reserve) + "</b>";
  const limit = (w: number | null) =>
    w === null ? "Already short" : "±" + mm(Math.floor(w * 10000) / 10000);
  el("numbers").innerHTML = [
    ["To wall edge", signed(q.edge)],
    ["To stud seat", signed(q.seat)],
    ["Max reading error · pipe + frame", limit(limits.physical)],
    ["Max error · with allowance", limit(limits.reserve)],
  ]
    .map(([a, b]) => "<span>" + a + "</span><b>" + b + "</b>")
    .join("");
  const good = Math.min(worst.reserve, worst.frame) >= -1e-10;
  el("certainty").className = good ? "" : "warn";
  el("certainty").textContent =
    (good
      ? "The full reading range clears the allowance."
      : worst.frame < 0
        ? "The hole can cross a framing limit."
        : worst.physical < 0
          ? "Pipe contact is possible within the reading range."
          : "Pipe clears throughout. The allowance can be lost.") +
    " Worst physical margin " +
    signed(worst.physical) +
    ".";
}
el("save").onclick = () => {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(
    new Blob(
      [
        JSON.stringify(
          compare && budget ? refitPacket(search()) : measure(),
          null,
          2,
        ),
      ],
      {
        type: "application/json",
      },
    ),
  );
  link.download =
    compare && budget ? "Reach-refit.json" : "Reach-opening-check.json";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
};
el("reset").onclick = () => {
  request++;
  compare = false;
  budget = 0;
  input("newSource").value = "table";
  trial = gaugeTrial();
  input("file").value = "";
  el("error").textContent = "";
  error = 1 / 32;
  pick(0);
};
input("file").onchange = async () => {
  const file = input("file").files?.[0];
  if (!file) return;
  const id = ++request;
  try {
    const record = JSON.parse(await file.text());
    if (id !== request) return;
    if (!record?.job) throw Error();
    trial = gaugeTrial(record);
    budget = 0;
    el("error").textContent = "";
    pick(0);
  } catch {
    if (id === request)
      el("error").textContent =
        "No supported 39° trial for this file. Previous trial retained.";
  }
};
if (new URLSearchParams(location.search).get("case") === "skew")
  applySkew(0.25);
else if (new URLSearchParams(location.search).get("case") === "refit")
  example();
else pick(0);
