import "../bay/style.css";
import "../bay/tags.css";
import "./style.css";
import { scene, type View } from "./scene";
import {
  type Setup,
  type Pin,
  type Piece,
  type Trial,
  basic,
  assess,
  options,
  pipe,
  lock,
  names,
} from "./choices";
import { matching } from "./section";

const el = (id: string) => document.getElementById(id)!;
const input = (id: string) => el(id) as HTMLInputElement;
const inch = (n: number, places = 4) => n.toFixed(places) + "″";
let wood = true,
  tags = true,
  view: View = "orbit",
  selected: Piece = "link",
  stack = 36;
let pin: Pin | undefined, t: Trial;
const stage = scene(el("space"), choose);
const keys = Object.keys(names) as Piece[];
const get = (t: Trial, k: Piece) => pipe(t.c, t.r, k);
function choose(k: Piece) {
  selected = k;
  show();
}
function setup(): Setup {
  const p = input("pitch").value;
  const g = p === "mix" ? 0.25 : +p;
  return {
    source: input("source").value === "print" ? "print" : "revit",
    connector: +input("bridge").value,
    jig: { ...basic.jig, shift: +input("shift").value },
    plumb: input("plumb").checked,
    pitch:
      p === "mix"
        ? { ...matching, trap: 0 }
        : { washer: g, trap: g, inlet: g, vanity: g },
  };
}
function show() {
  const s = setup();
  const list = options(s, pin);
  const { min, max, empty } = list.find((k) => k.stackX === stack)!.band;
  const station = input("station");
  const x = empty ? undefined : min + (max - min) * (+station.value / 1000);
  t = assess(s, stack, pin, x);
  const cut = get(t, selected);
  const overlap = pin ? get(t, pin.id) : undefined;
  stage.draw(t, selected, pin, wood, tags);
  el("piece").textContent = names[selected];
  el("length").textContent = inch(cut.length) + " trial cut";
  const locked = pin !== undefined;
  const btn = input("pin");
  btn.disabled = !pin && t.status === "blocked";
  btn.setAttribute("aria-pressed", String(locked));
  btn.textContent = locked ? "Release" : "Hold pipe";
  el("held").textContent = pin
    ? `${names[pin.id]} held · ${inch(pin.pipe.length)}. ${t.matches ? "Both ends unchanged." : "Gold stays fixed. Coral shows the proposed pipe."}`
    : "";
  el("readout").textContent = pin
    ? names[pin.id] +
      " held · " +
      (t.matches ? "both ends fixed" : "conflicting trial")
    : names[selected] + " · " + inch(cut.length);
  const ok = list.filter((k) => k.status === "nominal").length;
  el("summary").textContent = ok + " of 5 nominal";
  el("cap").innerHTML = list
    .map(
      (k) =>
        `<button data-stack="${k.stackX}" data-status="${k.status}" aria-pressed="${stack === k.stackX}" aria-label="${k.stackX} inches, ${k.status}">${k.stackX}″</button>`,
    )
    .join("");
  document.querySelectorAll<HTMLButtonElement>("[data-stack]").forEach(
    (b) =>
      (b.onclick = () => {
        stack = +b.dataset.stack!;
        show();
      }),
  );
  const worst = t.bores.reduce((a, b) => (a.physical < b.physical ? a : b));
  const title = {
    nominal: "Fits the stated assumptions",
    allowance: "Pipe clears, allowance short",
    unverified: "Check the fitting profile",
    blocked: t.reasons[0],
  }[t.status];
  const result = el("result");
  result.className = {
    nominal: "clear",
    allowance: "allowance",
    unverified: "",
    blocked: "wood",
  }[t.status];
  const messages = t.reasons.slice(1);
  if (pin && overlap && !t.matches)
    messages.unshift(
      "The trial moves the two ends by " +
        inch(pin.pipe.a.distanceTo(overlap.a)) +
        " and " +
        inch(pin.pipe.b.distanceTo(overlap.b)) +
        ".",
    );
  if (t.status === "unverified")
    messages.push(
      empty
        ? "No wye position clears the assumed sweep."
        : "The assumed fitting envelope reaches into a stud. Check actual hub dimensions.",
    );
  if (worst.physical < 0)
    messages.push(`Stud ${worst.i + 1} interference ${inch(-worst.physical)}.`);
  else if (worst.reserve < 0)
    messages.push(
      `Stud ${worst.i + 1} clears by ${inch(worst.physical)}. Missing ${inch(-worst.reserve)} radially.`,
    );
  else if (t.status === "nominal")
    messages.push(
      `Least radial clearance ${inch(worst.physical)}. Spare beyond allowance ${inch(worst.reserve)}.`,
    );
  if (!t.checked.aligned)
    messages.push(
      "The drawn trial follows the tee pitch. The trap cannot meet it.",
    );
  if (t.s.plumb) messages.push("Tested with both bends in the wall plane.");
  result.innerHTML = `<h2>${title}</h2><p>${messages.join(" ")}</p>`;
  station.disabled = !t.movable;
  el("mark").textContent = inch(t.x, 3);
  el("range").textContent =
    (empty
      ? "Sweep does not fit"
      : inch(min, 3) + " to " + inch(max, 3) + " in this bay") +
    (t.forced ? " · set by held ends" : "");
  el("clearance").textContent =
    `Riser offset from plumb ${inch(t.checked.offPlumb)} over ${inch(t.r.riser.length + 1.5, 1)} from elbow center.`;
  const compare = (source: "print" | "revit") =>
    assess({ ...s, source }, stack, undefined, t.x);
  const a = compare("print"),
    b = compare("revit");
  el("inspect").innerHTML = keys
    .map(
      (k) =>
        `<button class="cut ${pin?.id === k ? "pin" : ""}" data-part="${k}" aria-pressed="${k === selected}"><b>${names[k]}</b><span>${inch(get(a, k).length)}</span><span>${inch(get(b, k).length)}</span></button>`,
    )
    .join("");
  el("inspect")
    .querySelectorAll<HTMLButtonElement>("button")
    .forEach((b) => (b.onclick = () => choose(b.dataset.part as Piece)));
  const rows = [
    ["Upper tee height", inch(t.c.ports.upper.y)],
    ["Lower tee height", inch(t.c.ports.lower.y)],
    ["Rebuilt endpoint error", inch(t.checked.error)],
    ["Mating axes", t.checked.aligned ? "Aligned" : "Mismatch"],
    ...t.bores.map((h) => [
      "Stud " + (h.i + 1) + " radial gap",
      inch(h.physical),
    ]),
  ];
  el("report").innerHTML = rows
    .map(([k, v]) => `<span>${k}</span><b>${v}</b>`)
    .join("");
}
function camera(v: View) {
  view = v;
  document
    .querySelectorAll<HTMLButtonElement>("[data-view]")
    .forEach((b) =>
      b.setAttribute("aria-pressed", String(b.dataset.view === v)),
    );
  stage.frame(view);
}
document
  .querySelectorAll<HTMLButtonElement>("[data-view]")
  .forEach((b) => (b.onclick = () => camera(b.dataset.view as View)));
for (const k of ["source", "bridge", "pitch", "plumb", "shift"])
  input(k).onchange = show;
input("station").oninput = show;
el("pin").onclick = () => {
  pin = pin ? undefined : lock(t, selected);
  show();
};
el("tags").onclick = () => {
  tags = !tags;
  el("tags").setAttribute("aria-pressed", String(tags));
  show();
};
el("wood").onclick = () => {
  wood = !wood;
  el("wood").setAttribute("aria-pressed", String(wood));
  show();
};
el("plus").onclick = () => stage.zoom(1.3);
el("minus").onclick = () => stage.zoom(1 / 1.3);
el("reset").onclick = () => {
  pin = undefined;
  selected = "link";
  stack = 36;
  for (const [k, v] of Object.entries({
    bridge: "2",
    pitch: "0.25",
    shift: "0",
    source: "print",
    station: "500",
  }))
    input(k).value = v;
  input("plumb").checked = false;
  wood = tags = true;
  for (const k of ["wood", "tags"]) el(k).setAttribute("aria-pressed", "true");
  show();
  camera("orbit");
};
el("save").onclick = () => {
  const record = {
    description:
      "Rigid 2-inch ABS control only. Unconfirmed fitting pitches and envelopes, vents and framing. No construction approval.",
    pin,
    trial: t,
    cuts: Object.fromEntries(keys.map((k) => [k, get(t, k)])),
    stackChoices: options(t.s, pin).map((k) => ({
      stackX: k.stackX,
      status: k.status,
      reasons: k.reasons,
      band: k.band,
    })),
  };
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([JSON.stringify(record, null, 2)], { type: "application/json" }),
  );
  a.download = "shared-stack.json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};
show();
camera(view);
