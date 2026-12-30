import { portPanel } from "./port-panel";
import "../bay/style.css";
import "../bay/tags.css";
import "./join.css";
import "./end.css";
import "./vent.css";
import "./reverse.css";
import "./riser.css";
import "./direct.css";
import {
  direct,
  directSite,
  directPacket,
  type Mount,
  gradeAngle,
} from "./direct";
import { reverseScene, type ReverseLens } from "./reverse-scene";
const el = (id: string) => document.getElementById(id)!;
const input = (id: string) => el(id) as HTMLInputElement;
const txt = (id: string, s: string) => (el(id).textContent = s);
const pressed = (e: HTMLElement, v: boolean) =>
  e.setAttribute("aria-pressed", String(v));
const mm = (x: number) => +x.toFixed(4) + "″";
let site = directSite(),
  lens: ReverseLens = "trap",
  mount: Mount = "square",
  wood = true,
  tags = true,
  id = 0;
const view = reverseScene(el("space"), focus);
const lenses = Array.from(
  document.querySelectorAll<HTMLButtonElement>("[data-lens]"),
);
const setups = Array.from(
  document.querySelectorAll<HTMLButtonElement>("[data-mode]"),
);
function focus(l: ReverseLens) {
  lens = l;
  paint(true);
}
function trial() {
  return direct(
    site,
    mount,
    input("sourceRef").value === "table" ? "table" : "print",
    1,
    +input("size").value,
  );
}
function paint(move = false) {
  const q = trial(),
    { t, h } = q;
  const hole = h.settings.hole,
    clearance = hole - h.physicalHole,
    reserve = hole - h.targetHole;
  const caption = {
    square: [
      "Angular conflict",
      "A plumb drop and a square trap leave a " +
        gradeAngle.toFixed(4) +
        "° mismatch. Red shows the plumb pipe against the inclined inlet.",
    ],
    pitched: [
      "Needs verified trap pitch",
      "A plumb pipe works only if the trap provides the full fall angle. The actual port angle is unknown.",
    ],
    inclined: [
      "Needs an inclined outlet",
      "A square trap needs the shower outlet tilted by " +
        gradeAngle.toFixed(4) +
        "°. The center moves " +
        mm(q.shift) +
        " through this deck.",
    ],
    pair: [
      "Requires 22½° parts",
      "A pair of 326 street bends takes up the angle. Exclude this option if those fittings are disabled.",
    ],
  }[mount];
  let [title, note] = caption;
  if (q.compatible && !q.pass) {
    title = clearance < 0 ? "Pipe hits the deck" : "Placement blocked";
    note =
      clearance < 0
        ? "The hole is " + mm(-clearance) + " too small in diameter."
        : "Other limits remain. " +
          t.trial.fails.join(", ") +
          " " +
          t.worst +
          ".";
  } else if (q.pass && reserve < 0)
    note +=
      " Pipe clears but the extra diameter is " + mm(-reserve) + " short.";
  el("result").innerHTML = "<h2>" + title + "</h2><p>" + note + "</p>";
  el("result").className = q.pass ? "allowance" : "wood";
  txt("readout", title);
  el("readout").dataset.tone = q.pass ? "warn" : "bad";
  txt(
    "source",
    (site.r.section.source === "control" ? "Example" : "Local job") +
      " · 2″ shower",
  );
  el("line").setAttribute(
    "d",
    {
      square: "M53 8V60",
      pitched: "M53 8V60",
      inclined: "M53 8L65 60",
      pair: "M53 8V26L61 42L65 60",
    }[mount],
  );
  el("line").setAttribute("stroke", q.pass ? "#147191" : "#c04427");
  el("socket").setAttribute(
    "d",
    mount === "pitched"
      ? "M53 47V68H82V36L101 41"
      : "M62 47L67 68H86V36L105 41",
  );
  txt(
    "angle",
    mount === "square"
      ? "Axes differ by 1.1935°"
      : q.turn.toFixed(4) + "° flow turn",
  );
  txt(
    "description",
    mount === "inclined"
      ? "Tilted pipe · square trap"
      : mount === "pair"
        ? "Offset pipe · square trap"
        : mount === "pitched"
          ? "Plumb pipe · pitch assumed"
          : "Plumb pipe · tilted inlet",
  );
  el("metrics").innerHTML = (
    q.compatible
      ? [
          ["Deck hole needed", mm(h.physicalHole)],
          ["With extra diameter", mm(h.targetHole)],
          ["Pipe through deck", mm(h.drop)],
          ["Trap to tee cut", mm(t.trial.lengths[1])],
          ["Trap bottom margin", mm(h.body.lower)],
          ["Takeoff roll", h.choice.roll.toFixed(5) + "°"],
          ["321 vent turn", t.pass ? mm(t.gap) + " clear" : "Check layout"],
        ]
      : [
          ["Required fall", "¼″ per foot"],
          ["Slope from plumb + square", "0″ per foot"],
          ["Axis offset at inlet", mm(h.drop * Math.hypot(h.k.x, h.k.z))],
        ]
  )
    .map(([k, v]) => "<span>" + k + "</span><b>" + v + "</b>")
    .join("");
  for (const b of setups) pressed(b, b.dataset.mode === mount);
  for (const b of lenses) pressed(b, b.dataset.lens === lens);
  pressed(el("wood"), wood);
  pressed(el("tags"), tags);
  el("save").hidden = !q.pass;
  view.draw(t.trial, lens, wood, tags, move, t, !q.compatible);
}
for (const b of lenses) b.onclick = () => focus(b.dataset.lens as ReverseLens);
for (const b of setups)
  b.onclick = () => {
    mount = b.dataset.mode as Mount;
    paint();
  };
el("wood").onclick = () => {
  wood = !wood;
  paint();
};
el("tags").onclick = () => {
  tags = !tags;
  paint();
};
el("plus").onclick = () => view.zoom(1.35);
el("minus").onclick = () => view.zoom(1 / 1.35);
input("size").onchange = input("sourceRef").onchange = () => paint();
el("save").onclick = () => {
  const q = trial();
  if (!q.pass) return;
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([JSON.stringify(directPacket(q), null, 2)], {
      type: "application/json",
    }),
  );
  a.download = "Reach-inlet.json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};
const resetPanel = portPanel();
function reset() {
  resetPanel();
  mount = "square";
  input("sourceRef").value = "table";
  input("size").value = "2.5";
  tags = wood = true;
  txt("error", "");
  focus("trap");
}
el("reset").onclick = () => {
  id++;
  site = directSite();
  input("file").value = "";
  reset();
};
input("file").onchange = async () => {
  const file = input("file").files?.[0];
  if (!file) return;
  const token = ++id;
  try {
    const data = JSON.parse(await file.text());
    if (token !== id) return;
    if (!data?.job) throw Error();
    const candidate = directSite(data);
    for (const source of ["print", "table"] as const)
      for (const key of ["inclined", "pitched", "pair"] as const) {
        const a = direct(candidate, key, source);
        if (
          !Number.isFinite(a.h.residual) ||
          a.h.drop <= 0 ||
          a.h.arm < 1 ||
          a.h.feed < 1
        )
          throw Error();
      }
    site = candidate;
    reset();
  } catch {
    if (token === id)
      txt("error", "Unsupported section. Previous section retained.");
  }
};
reset();
