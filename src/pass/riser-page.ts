import "../bay/style.css";
import "../bay/tags.css";
import "./join.css";
import "./end.css";
import "./vent.css";
import "./reverse.css";
import "./riser.css";
import { initial } from "./plumb";
import { exampleWall, readWall } from "./vent";
import { receiverFromJob } from "./receiver";
import {
  reverse,
  reverseExample,
  reverseInput,
  checkReverse,
  nearTurn,
} from "./reverse";
import { reverseScene, type ReverseLens } from "./reverse-scene";
import {
  elbows,
  riser,
  riserPacket,
  riseAngle,
  singleRoll,
  type Riser,
} from "./riser";
const el = (id: string) => document.getElementById(id)!;
const f = (id: string) => el(id) as HTMLInputElement;
const set = (id: string, msg: string) => (el(id).textContent = msg);
const press = (node: HTMLElement, on: boolean) =>
  node.setAttribute("aria-pressed", String(on));
const mm = (n: number) => +n.toFixed(4) + "″";
const label = (q: Riser) =>
  q.e.name.replace("-", " + ") +
  (q.e.hand === 0 ? "" : q.e.hand < 0 ? " · A" : " · B");
const links = Array.from(
  document.querySelectorAll<HTMLButtonElement>("[data-lens]"),
);
let r = reverseExample(),
  low = reverseInput(r, exampleWall),
  deck = 0.75,
  required = 0;
let held = true,
  index = 0,
  wood = true,
  tags = true,
  request = 0;
let lens: ReverseLens = "bore",
  active: Riser | undefined;
const viewer = reverseScene(el("space"), focus);
function focus(next: ReverseLens) {
  lens = next;
  paint(true);
}
function setup() {
  const preset = +f("case").value;
  const roll =
    preset === 45 ? singleRoll(45) : preset === 22 ? singleRoll(22.5) : preset;
  const source = f("sourceRef").value === "table" ? "table" : "print";
  const h = reverse(
    r,
    { ...initial, pitch: 0.25, side: -1, source, deck, required },
    low,
    { ...nearTurn, roll },
  );
  const start = checkReverse(h, "angled", 6);
  const options = elbows(h).map((e) => riser(start, e, held));
  return { start, options, roll };
}
function scene() {
  const { options } = setup();
  const good = options.findIndex((q) => q.pass);
  const window = options.findIndex((q) => q.window);
  index = good >= 0 ? good : window >= 0 ? window : 0;
  f("cut").value = "50";
  focus("bore");
}
function paint(move = false, cut = false) {
  const { start, options, roll } = setup(),
    base = options[index];
  const { min, max } = base;
  const t =
    cut && !held && base.window
      ? riser(
          start,
          base.e,
          false,
          min + ((max - min) * Number(f("cut").value)) / 100,
        )
      : active &&
          active.e.hand === base.e.hand &&
          active.e.name === base.e.name &&
          active.start.h.choice.roll === roll &&
          active.start.h.r === r &&
          active.start.h.settings.source === base.start.h.settings.source &&
          active.held === held
        ? active
        : base;
  active = t;
  const title = t.pass
    ? held
      ? "Existing pipe fits the turn"
      : "Earlier turn fits"
    : t.independent.length
      ? "Drain or plate conflict"
      : t.window
        ? "Full length reaches framing"
        : "No cut clears this turn";
  let note = t.independent.length
    ? "Still blocked by " +
      t.independent.join(", ") +
      ". Changing the upper pipe cannot resolve this."
    : t.pass
      ? "The turn reaches plumb with " + mm(t.gap) + " of modeled clearance."
      : t.worst + " is short by " + mm(-t.gap) + ".";
  if (held && !t.pass && t.window) note += " Try turning earlier.";
  if (!held && t.pass)
    note += " Lower pipe shortened by " + mm(t.original - t.cut) + ".";
  if (!held && start.fails.includes("stud") && t.pass)
    note += " The original straight pipe hit a stud.";
  set(
    "source",
    (r.section.source === "control" ? "Example" : "Local job") + " · 1½″ vent",
  );
  set("readout", title);
  el("readout").dataset.tone = t.pass ? "warn" : "bad";
  el("result").className = t.pass ? "allowance" : "wood";
  el("result").innerHTML = "<h2>" + title + "</h2><p>" + note + "</p>";
  set(
    "turn",
    "Required turn " +
      riseAngle(start.h.up).toFixed(4) +
      "° at " +
      roll.toFixed(4) +
      "° roll. " +
      (options.some((q) => !q.e.mid)
        ? "One bend matches the axis."
        : "A single 22½° or 45° bend misses plumb."),
  );
  el("plans").replaceChildren();
  options.forEach((entry, i) => {
    const b = document.createElement("button"),
      q = index === i ? t : entry;
    press(b, i === index);
    b.innerHTML =
      label(q) +
      "<span>" +
      (q.independent.length
        ? "Blocked below"
        : q.pass
          ? mm(q.gap) + " clear"
          : mm(-q.gap) + " short") +
      "</span>";
    b.className = q.pass ? "good" : "";
    b.onclick = () => {
      index = i;
      active = undefined;
      paint();
    };
    el("plans").append(b);
  });
  f("cut").disabled = held || !t.window || min === max;
  f("cut").value =
    held || !t.window || min === max
      ? "100"
      : String((100 * (t.cut - min)) / (max - min));
  set("length", mm(t.cut));
  set("short", t.window ? mm(min) : "");
  set("long", t.window ? mm(max) : "");
  set(
    "spanNote",
    !t.window
      ? "No supported interval for this pair."
      : held
        ? "Held at both ends. Labels show the available cut range."
        : "Slide within the modeled interval. Previous end in gold.",
  );
  el("metrics").innerHTML = [
    ["Original length", mm(t.original)],
    ["Upper cut", mm(t.vertical)],
    ["Upright axis X", mm(t.seat.x)],
    ["Depth in wall", mm(t.seat.z)],
    ["Tightest point", t.worst],
  ]
    .map(([k, v]) => "<span>" + k + "</span><b>" + v + "</b>")
    .join("");
  for (const btn of links) press(btn, btn.dataset.lens === lens);
  press(el("keep"), held);
  press(el("early"), !held);
  press(el("wood"), wood);
  press(el("tags"), tags);
  el("save").hidden = !t.pass;
  viewer.draw(t.trial, lens, wood, tags, move, t);
}
for (const btn of links)
  btn.onclick = () => focus(btn.dataset.lens as ReverseLens);
el("wood").onclick = () => {
  wood = !wood;
  paint();
};
el("tags").onclick = () => {
  tags = !tags;
  paint();
};
el("plus").onclick = () => viewer.zoom(1.35);
el("minus").onclick = () => viewer.zoom(1 / 1.35);
el("keep").onclick = () => {
  held = true;
  scene();
};
el("early").onclick = () => {
  held = false;
  scene();
};
f("cut").oninput = () => paint(false, true);
f("case").onchange = f("sourceRef").onchange = () => {
  active = undefined;
  scene();
};
el("save").onclick = () => {
  if (!active?.pass) return;
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([JSON.stringify(riserPacket(active), null, 2)], {
      type: "application/json",
    }),
  );
  a.download = "Reach-riser.json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};
function reset() {
  request++;
  f("case").value = "39";
  f("sourceRef").value = "table";
  f("file").value = "";
  set("error", "");
  wood = tags = held = true;
  active = undefined;
  scene();
}
el("reset").onclick = () => {
  r = reverseExample();
  low = reverseInput(r, exampleWall);
  deck = 0.75;
  required = 0;
  reset();
};
f("file").onchange = async () => {
  const file = f("file").files?.[0];
  if (!file) return;
  const id = ++request;
  try {
    const data = JSON.parse(await file.text());
    if (id !== request) return;
    const site = receiverFromJob(data),
      j = data.job,
      wall = readWall(j),
      cl = reverseInput(site, wall, j);
    const d = Number(j.subfloorLayerIn) * Number(j.subfloorLayers),
      req = Number(j.constraints?.trapBottomClearanceIn ?? 0);
    if (!(
      d > 0 &&
      d <= 6 &&
      j.material === "ABS" &&
      +j.drainSize === 3 &&
      req >= 0 &&
      req < site.section.joistDepth
    ))
      throw Error();
    for (const source of ["table", "print"] as const)
      for (const roll of [singleRoll(22.5), singleRoll(45), -40]) {
        const candidate = reverse(
          site,
          { ...initial, pitch: 0.25, side: -1, source, deck: d, required: req },
          cl,
          { ...nearTurn, roll },
        );
        if (!(
          candidate.arm > 1 &&
          candidate.feed > 1 &&
          Number.isFinite(candidate.residual)
        ))
          throw Error();
      }
    r = site;
    low = cl;
    deck = d;
    required = req;
    reset();
  } catch {
    if (id === request)
      set("error", "Check the ABS section. Previous section retained.");
  }
};
reset();
