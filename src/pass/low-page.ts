import { facePanel } from "./face-panel";
import "../bay/style.css";
import "../bay/tags.css";
import "./join.css";
import "./end.css";
import "./vent.css";
import { demo, receiverFromJob } from "./receiver";
import { endScene, type Lens } from "./end-scene";
const get = (id: string) => document.getElementById(id)!;
const f = (id: string) => get(id) as HTMLInputElement;
const write = (id: string, v: string) => (get(id).textContent = v);
const buttons = (sel: string) =>
  Array.from(document.querySelectorAll<HTMLButtonElement>(sel));
const press = (b: HTMLElement, active: boolean) =>
  b.setAttribute("aria-pressed", String(active));
const inch = (n: number, d = 3) => +n.toFixed(d) + "″";
const ledger = (id: string, rows: [string, string][]) =>
  (get(id).innerHTML = rows
    .map(([k, v]) => `<span>${k}</span><b>${v}</b>`)
    .join(""));
import "./low.css";
import { initial } from "./plumb";
import { exampleWall, readWall } from "./vent";
import {
  defaultLow,
  lowReturn,
  levelReturn,
  depthTrade,
  lowPacket,
} from "./low";
let site = demo(),
  base = defaultLow(site, exampleWall),
  settings = { ...initial, source: "print" as "print" | "table" };
let margin = 0,
  pitch = 0.42,
  lens: Lens = "wall",
  wood = true,
  tags = true,
  token = 0;
const faces = facePanel();
const stage = endScene(get("space"), focus);
const prepare = () => {
  const low = { ...base, cut: +f("cut").value };
  return {
    low,
    print: levelReturn(site, { ...settings, source: "print" }, low, margin),
    table: levelReturn(site, { ...settings, source: "table" }, low, margin),
  };
};
let pair = prepare();
const trade = () => pair[settings.source];
function focus(l: Lens) {
  lens = l;
  render(true);
}
const read = () => lowReturn(site, { ...settings, pitch }, pair.low);
function balance() {
  pair = prepare();
  pitch = trade().trial.a.settings.pitch;
  render(true);
}
function render(move = false) {
  const b = read(),
    d = depthTrade(b),
    best = trade(),
    w = best.window;
  faces.update(b, margin);
  const ok =
    b.balance >= margin - 1e-9 && ["exception", "allowance"].includes(b.status);
  const invalid = {
    drain: "The drain trial misses its own checks.",
    cuts: "One of the links is too short to span the sockets.",
    arm: "The tap leaves the tested arm range.",
    opening: "The riser overlaps the proposed opening.",
    axes: "The part axes fail to meet.",
    frame:
      "The return fails a framing or separation screen. Inspect the values below.",
  }[b.status as "drain" | "cuts" | "arm" | "opening" | "axes" | "frame"];
  const title = ok
    ? "Both clear · vent exception"
    : invalid
      ? "Layout needs space"
      : b.balance >= 0
        ? "Reserve short"
        : b.trap < 0 && b.hub < 0
          ? "Both limits missed"
          : b.hub < 0
            ? "Hub reaches deck"
            : "Trap misses ceiling limit";
  const reason = ok
    ? "Below-rim return at ¼″/ft. This needs a separate venting decision and a new wall opening."
    : (invalid ??
      (w
        ? "Try Balance gaps or adjust the drain diagonal into the green band."
        : "No common height range at this setting. The two limits use assumed exterior dimensions."));
  get("result").className =
    ok || (b.balance >= 0 && !invalid) ? "allowance" : "wood";
  get("result").innerHTML = "<h2>" + title + "</h2><p>" + reason + "</p>";
  write("readout", title);
  get("readout").dataset.tone = ok ? "warn" : "bad";
  write(
    "source",
    (site.section.source === "job" ? "Local job" : "Example") +
      " · low vent trial",
  );
  for (const [id, n] of [
    ["atTrap", b.trap],
    ["atWall", b.hub],
  ] as const) {
    const el = get(id);
    el.dataset.low = String(n < margin);
    el.querySelector("strong")!.textContent = (n > 0 ? "+" : "") + inch(n, 4);
  }
  const bestPitch = best.trial.a.settings.pitch;
  const lo = Math.max(0.25, Math.min(pitch, bestPitch) - 0.023),
    hi = Math.min(1, Math.max(pitch, bestPitch) + 0.023);
  const min = Math.min(lo, Math.max(0.25, bestPitch - 0.04)),
    max = Math.max(hi, Math.min(1, bestPitch + 0.04));
  // Keep the same local scale during a drag.
  const slider = f("pitch");
  if (move || !slider.dataset.init) {
    slider.min = String(min);
    slider.max = String(max);
    slider.dataset.init = "1";
  }
  slider.value = String(pitch);
  const p = (n: number) =>
    (100 * (n - Number(slider.min))) /
    (Number(slider.max) - Number(slider.min));
  let ticks = "";
  for (
    let j = Math.ceil(+slider.min * 100);
    j <= Math.floor(+slider.max * 100);
    j++
  )
    ticks += '<span style="left:' + p(j / 100) + '%"></span>';
  get("ruler").innerHTML =
    ticks +
    (w
      ? '<i style="left:' +
        Math.max(0, p(w.lo)) +
        "%;width:" +
        Math.max(0, Math.min(100, p(w.hi)) - Math.max(0, p(w.lo))) +
        '%"></i>'
      : "") +
    '<b style="left:' +
    p(pitch) +
    '%"></b>';
  write("first", inch(+slider.min, 4));
  write("last", inch(+slider.max, 4));
  write("pitchValue", inch(pitch, 5) + "/ft");
  write("cutValue", inch(pair.low.cut));
  write(
    "span",
    (w
      ? "Height band " + inch(w.lo, 5) + "–" + inch(w.hi, 5) + "/ft. "
      : "No height band. ") +
      "Ticks mark 0.01″/ft. " +
      (margin ? "Each gap must reach 1/32″." : "Gaps show nominal space."),
  );
  const show = (d: number) => (d > 0 ? "+" : "") + inch(d, 4);
  ledger("compare", [
    ["Best smaller gap · catalog", show(pair.print.trial.balance)],
    ["Best smaller gap · Revit", show(pair.table.trial.balance)],
  ]);
  write(
    "limits",
    "Requires a below-rim exception, an open end bay and two 22½° bends" +
      (site.section.limits.smallBends ? "." : ", currently off.") +
      " The vent is an open stub. No allowance for joint play.",
  );
  write(
    "impact",
    "The trap outlet must be at least " +
      inch(d.minDepth, 4) +
      " deep for the hub and at most " +
      inch(d.maxDepth, 4) +
      " for the conservative trap shape. If the bottom instead lies under the inlet, the second limit gains " +
      inch(b.a.base.body.A * b.a.base.trial.q.sf, 4) +
      ". Confirm the actual fitting.",
  );
  ledger("metrics", [
    ["Current outlet depth", inch(d.shoulder, 4)],
    ["Plate radial gap", inch(b.bore.radialGap, 4)],
    ["Hole to stud", inch(b.byStud)],
    ["Side of joist", inch(b.frame)],
    ["Return to trap screen", inch(b.separation)],
    ["Inside wall at tip", inch(b.endGap)],
  ]);
  ledger(
    "cuts",
    b.cuts.map((n, i) => [
      ["Arm cut", "After wye", "Vent link", "Return pipe", "Riser"][i],
      inch(n, 4),
    ]),
  );
  buttons("[data-source]").forEach((el) =>
    press(el, el.dataset.source === settings.source),
  );
  buttons("[data-lens]").forEach((el) => press(el, el.dataset.lens === lens));
  press(get("reserve"), margin > 0);
  press(get("tags"), tags);
  press(get("wood"), wood);
  get("save").hidden = !ok;
  stage.draw(b.a.base, lens, wood, tags, move, b.a, undefined, b);
}
buttons("[data-lens]").forEach(
  (el) => (el.onclick = () => focus(el.dataset.lens as Lens)),
);
buttons("[data-source]").forEach(
  (el) =>
    (el.onclick = () => {
      settings.source = el.dataset.source === "print" ? "print" : "table";
      balance();
    }),
);
get("reserve").onclick = () => {
  margin = margin ? 0 : 1 / 32;
  balance();
};
get("best").onclick = balance;
get("atTrap").onclick = () => focus("trap");
get("atWall").onclick = () => focus("bore");
f("pitch").oninput = () => {
  pitch = +f("pitch").value;
  render();
};
f("cut").oninput = balance;
get("less").onclick = () => {
  pitch = Math.max(0.25, pitch - 0.005);
  render(true);
};
get("more").onclick = () => {
  pitch = Math.min(1, pitch + 0.005);
  render(true);
};
get("wood").onclick = () => {
  wood = !wood;
  render();
};
get("tags").onclick = () => {
  tags = !tags;
  render();
};
get("plus").onclick = () => stage.zoom(1.35);
get("minus").onclick = () => stage.zoom(1 / 1.35);
get("save").onclick = () => {
  const b = read();
  if (b.balance < margin - 1e-9 || get("save").hidden) return;
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([JSON.stringify({ ...lowPacket(b), margin }, null, 2)], {
      type: "application/json",
    }),
  );
  a.download = "Reach-low-return.json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};
function reset() {
  faces.reset();
  token++;
  lens = "wall";
  wood = tags = true;
  f("cut").value = "1.5";
  margin = 0;
  settings.source = "print";
  write("message", "");
  f("file").value = "";
  balance();
}
get("reset").onclick = reset;
get("restore").onclick = () => {
  site = demo();
  base = defaultLow(site, exampleWall);
  settings = { ...initial };
  reset();
};
f("file").onchange = async () => {
  const file = f("file").files?.[0];
  if (!file) return;
  const id = ++token;
  try {
    const raw = JSON.parse(await file.text());
    if (id !== token) return;
    const r = receiverFromJob(raw),
      j = raw.job;
    const deck = Number(j.subfloorLayerIn) * Number(j.subfloorLayers),
      required = Number(j.constraints?.trapBottomClearanceIn ?? 0);
    if (!(
      deck > 0 &&
      deck <= 6 &&
      required >= 0 &&
      required < r.section.joistDepth &&
      j.material === "ABS" &&
      +j.drainSize === 3
    ))
      throw Error("Check the ABS section.");
    const low = defaultLow(r, readWall(j), j);
    for (const source of ["print", "table"] as const)
      levelReturn(r, { ...initial, deck, required, source }, low);
    site = r;
    base = low;
    settings = { ...initial, deck, required };
    reset();
  } catch (e) {
    if (id === token)
      write(
        "message",
        "Previous section retained. " +
          (e instanceof Error ? e.message : "Check file."),
      );
  }
};
reset();
if (new URLSearchParams(location.search).get("case") === "height") {
  (get("faces") as HTMLDetailsElement).open = true;
  focus("bore");
}
