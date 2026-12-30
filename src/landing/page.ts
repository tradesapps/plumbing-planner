import { panel } from "../triple/panel";
import "../bay/style.css";
import "../bay/tags.css";
import "../stack/style.css";
import "./style.css";
import { viewer, type View } from "./view";
import { fixed, type Band } from "./model";
import {
  baseline,
  placements,
  trial,
  grid,
  retain,
  type Result,
  type Job,
  type Hold,
} from "./join";

const el = (s: string) => document.getElementById(s)!;
const field = (s: string) => el(s) as HTMLInputElement;
const num = (n: number, d = 4) => n.toFixed(d) + "″";
const press = (s: string, b: boolean) =>
  el(s).setAttribute("aria-pressed", String(b));
let job: Job = baseline(fixed),
  choice: Result,
  wood = true,
  tags = true,
  side = 1,
  x = 36,
  continuous = true,
  view: View = "room";
const scene = viewer(el("space"), camera);
const piece = () => field("piece").value as Hold["id"];
function camera(v: View) {
  view = v;
  for (const b of Array.from(
    document.querySelectorAll<HTMLButtonElement>("[data-view]"),
  ))
    b.setAttribute("aria-pressed", String(v === b.dataset.view));
  scene.frame(v, expanded);
  draw();
}
let expanded = false;
const mixed = panel(draw, () => {
  expanded = false;
  el("pairPanel").hidden = false;
  window.scrollTo(0, 0);
  el("multi").hidden = true;
  show();
  camera("room");
});
function expand(streetMode = false, duoMode = false) {
  if (job.pin) return;
  expanded = true;
  el("pairPanel").hidden = true;
  el("multi").hidden = false;
  el("multi").scrollTop = 0;
  mixed.open(streetMode, duoMode);
  camera("bay");
  window.scrollTo(0, 0);
}
el("try3").onclick = () => expand();
function draw() {
  if (expanded) {
    scene.draw(
      mixed.job,
      mixed.wall,
      view,
      wood,
      tags,
      "outlet",
      mixed.option(),
      mixed.direct(),
      mixed.pair(),
    );
    return;
  }
  scene.draw(job, choice, view, wood, tags, piece());
}
function plot(bands: Band[], reserve: boolean) {
  const px = (v: number) => 16 + (v - 32) * 39;
  const color = reserve ? "#098672" : "#cf7721";
  return `<svg viewBox="0 0 344 64" role="img" aria-label="Stack position along the wall. Vertical ticks are two inches apart.">
 <path d="M16 27H328" stroke="#cbd7d8" stroke-width="7" stroke-linecap="round" />
 ${bands.map((b) => `<rect x="${px(b.low) - 0.7}" y="19" width="${1.4 + px(b.high) - px(b.low)}" height="16" rx="1" fill="${color}"/>`).join("")}
 ${[32, 34, 36, 38, 40].map((v) => `<path d="M${px(v)} 19v16" stroke="#39525b" stroke-width="1.3"/><text x="${px(v)}" y="54" fill="#4d636a" text-anchor="middle" font-size="12">${v}″</text>`).join("")}
 <path d="M${px(x)} 19l-6 -10h12Z" fill="#152e3b"/><circle cx="${px(x)}" cy="27" r="4.5" fill="#fff" stroke="#152e3b" stroke-width="2"/>
 </svg>`;
}
function report(r: Result, empty: boolean) {
  const { f, status, t } = r;
  const selected = continuous ? "Continuous" : "Five positions";
  const note =
    job.deck && f.wood !== null
      ? `Radial gap ${num(f.wood)} at the hole.`
      : "Opening follows the proposed position.";
  const blocked = empty && continuous;
  let title = "",
    body = "";
  if (blocked) {
    title = job.pin
      ? "Held pipe blocks this trial"
      : "No pair through these holes";
    body = job.pin
      ? "No placement remains with this pipe fixed. Release the hold or change the opening."
      : "Neither band reaches the fixed hole with bare pipe. A different fitting sequence remains possible.";
  } else if (status === "fits") {
    title = job.pin ? "Both ends stay fixed" : "Nominal connection";
    body = `${note} ${num(f.link.exposed)} exposed between hubs. First hub clears deck by ${num(f.deckGap)}.`;
  } else if (status === "allowance") {
    title = "Physical fit · allowance short";
    body = `${note} Missing ${num(0.0625 - f.wood!)} radially for the requested ⅛″ extra diameter.`;
  } else if (status === "pin") {
    title = "Held ends would move";
    body = "Change stack position or release the held cut.";
  } else if (status === "connector") {
    title = "Elbows would overlap";
    body = `Missing ${num(-f.link.exposed)} between centers for two complete hubs.`;
  } else if (status === "deck") {
    title = "First hub enters the floor";
    body = `The upper lip rises ${num(-f.deckGap)} past the underside of the deck.`;
  } else if (status === "wood") {
    title = "Pipe meets wood";
    body = `The pipe overhangs the bore by ${num(-f.wood!)}.`;
  } else {
    title = "Unresolved";
    body = "This trial needs an additional profile or cut check.";
  }
  const fits = !blocked && (status === "fits" || status === "allowance");
  if (!continuous) body += " Try continuous placement between ticks.";
  const a = el("result");
  a.className = fits ? (status === "fits" ? "clear" : "allowance") : "wood";
  a.innerHTML = `<h2>${title}</h2><p>${body}</p>`;
  el("readout").dataset.state = fits ? status : "blocked";
  el("readout").innerHTML =
    `<b>${selected} · ${title}</b><p>${fits ? "Tap a bend for a closer look." : "Each end is shown separately."}</p>`;
  field("pin").disabled = !job.pin && !fits;
  field("piece").disabled = !!job.pin;
  press("pin", !!job.pin);
  el("pin").textContent = job.pin ? "Release" : "Hold pipe";
  el("holdNote").textContent = job.pin
    ? `Gold · ${num(job.pin.cut.length)} held. ${r.fixed ? "No endpoint motion." : "Trial would move this pipe."}`
    : "Hold the floor pipe and switch sides to compare.";
  const cuts =
    fits && r.pose
      ? [
          ["Upper stack link", num(t.c.cuts.link.length)],
          ["Vertical drop", num(f.drop.length)],
          ["Short connector", num(f.link.length)],
          ["Floor pipe", num(f.outlet.length)],
          ["First roll", r.pose.roll.toFixed(3) + "°"],
          ["Second roll", r.pose.turn.toFixed(3) + "°"],
        ]
      : [];
  el("cuts").innerHTML = cuts
    .map(([name, value]) => `<span>${name}</span><b>${value}</b>`)
    .join("");
  el("replay").textContent = fits
    ? "Rebuilt from cuts and turns. Maximum position error under 0.000001″."
    : "No connected cut list for this choice.";
}
function show() {
  el("try3").hidden = !!job.pin;
  const strict = placements(job),
    physical = placements(job, false);
  const reserve = strict.choices.length > 0;
  const bands = (reserve ? strict : physical).choices
    .slice()
    .sort((a, b) => a.low - b.low);
  const specs = grid(job);
  press("five", !continuous);
  press("every", continuous);
  const slider = field("station");
  const b = bands.find((k) => k.sign === side) ?? bands[0];
  if (continuous && b) {
    side = b.sign;
    x = b.low + ((b.high - b.low) * Number(slider.value)) / 1000;
  } else if (continuous)
    x = job.pin && job.pin.id !== "outlet" ? job.pin.cut.a.x : 36;
  choice = trial(job, x);
  el("x").textContent = num(x);
  el("chart").innerHTML = plot(continuous ? bands : [], reserve);
  slider.hidden = !continuous || !b || b.low === b.high;
  el("choices").innerHTML = continuous
    ? bands
        .map(
          (b) =>
            `<button data-side="${b.sign}" aria-pressed="${side === b.sign}">${b.sign === 1 ? "Left" : "Right"}<span>${b.low === b.high ? num(b.low) : num(b.low, 3) + " – " + num(b.high, 3)}</span></button>`,
        )
        .join("")
    : specs
        .map(
          (k) =>
            `<button data-grid="${k.x}" aria-pressed="${k.x === x}">${k.x}″<span>${k.status === "fits" ? "Fits" : "Miss"}</span></button>`,
        )
        .join("");
  for (const b of Array.from(
    document.querySelectorAll<HTMLButtonElement>("[data-side]"),
  ))
    b.onclick = () => {
      side = +b.dataset.side!;
      show();
    };
  for (const b of Array.from(
    document.querySelectorAll<HTMLButtonElement>("[data-grid]"),
  ))
    b.onclick = () => {
      x = +b.dataset.grid!;
      show();
    };
  report(choice, !bands.length);
  draw();
}
for (const b of Array.from(
  document.querySelectorAll<HTMLButtonElement>("[data-view]"),
))
  b.onclick = () => camera(b.dataset.view as View);
el("wood").onclick = () => {
  wood = !wood;
  press("wood", wood);
  draw();
};
el("tags").onclick = () => {
  tags = !tags;
  press("tags", tags);
  draw();
};
el("plus").onclick = () => scene.zoom(1.3);
el("minus").onclick = () => scene.zoom(1 / 1.3);
el("five").onclick = () => {
  continuous = false;
  x = 36;
  show();
};
el("every").onclick = () => {
  continuous = true;
  show();
};
field("station").oninput = show;
field("piece").onchange = draw;
el("pin").onclick = () => {
  if (job.pin) delete job.pin;
  else job.pin = retain(choice, piece());
  show();
};
field("deck").onchange = () => {
  const x = field("deck").value;
  job.deck = x === "free" ? undefined : { x: Number(x), diameter: 2.625 };
  show();
};
el("save").onclick = () => {
  const a = document.createElement("a");
  const { t, f, pose, error, status } = choice;
  const connected = status === "fits" || status === "allowance";
  const data = {
    scope:
      "Hypothetical two exact 45 degree ABS bends. No framing permission or compliance decision.",
    job,
    x,
    status,
    continuous,
    physical: placements(job, false),
    requested: placements(job),
    connection: connected
      ? {
          pose,
          error,
          drop: f.drop,
          link: f.link,
          outlet: f.outlet,
          wallLink: t.c.cuts.link,
        }
      : null,
  };
  a.href = URL.createObjectURL(
    new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }),
  );
  a.download = "wall-to-floor.json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};
function init(grid = false) {
  job = baseline(fixed);
  side = 1;
  x = 36;
  continuous = !grid;
  field("piece").value = "outlet";
  field("station").value = "500";
  field("deck").value = "free";
  wood = tags = true;
  press("wood", true);
  press("tags", true);
  show();
  camera("room");
}
el("reset").onclick = () => init();
init(new URLSearchParams(location.search).get("case") === "grid");

if (new URLSearchParams(location.search).get("case") === "fixed") expand();

if (new URLSearchParams(location.search).get("case") === "street") expand(true);

if (new URLSearchParams(location.search).get("case") === "two")
  expand(false, true);
