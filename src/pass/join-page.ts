import { reusePanel } from "./reuse-panel";
import "../bay/style.css";
import "../bay/tags.css";
import "./join.css";
import {
  connection,
  defaults,
  packet,
  type Setting,
  type Scenario,
} from "./connection";
import { demo, receiverFromJob } from "./receiver";
import { joinScene, type Lens } from "./join-scene";
import type { Dimensions } from "./fall-budget";
import type { Side } from "./bay-return";

const el = (id: string) => document.getElementById(id)!;
const f = (id: string) => el(id) as HTMLInputElement;
const buttons = (selector: string) =>
  Array.from(document.querySelectorAll<HTMLButtonElement>(selector));
const press = (b: HTMLElement, active: boolean) =>
  b.setAttribute("aria-pressed", String(active));
const inch = (x: number, n = 4) => +x.toFixed(n) + "″";
const direction = (x: number) =>
  Math.abs(x) < 1e-7 ? "—" : inch(Math.abs(x)) + (x < 0 ? " up" : " down");
let extra = 0;
let original = demo(),
  opts: Setting = { ...defaults },
  n = 0,
  lens: Lens = "route",
  wood = true,
  tags = true;
const stage = joinScene(el("space"), focus);
function focus(v: Lens, i?: number) {
  lens = v;
  if (i !== undefined) n = i;
  render(true);
}
function render(move = false) {
  const q = connection(original, opts);
  const { site: r, plan: p, screen, reason } = q;
  const g = r.section.gates;
  reusePanel(original, q, n, extra);
  buttons("[data-extra]").forEach((b) =>
    press(b, Number(b.dataset.extra) === extra),
  );
  const title = el("result");
  const pinned = !!opts.hold;
  const base = original.section.gates;
  const hypothetical = opts.scenario !== "entered";
  el("source").textContent =
    `${original.section.source === "job" ? "Local job" : "Example"} · ${inch(r.section.grade)}/ft${hypothetical ? " · What if" : ""}`;
  const why = {
    pin: "Changing side moves the held inlet. Return to its side or release the hold.",
    turn: `The first hub would need ${inch(-p.hub)} more distance beyond the joist face. Try the other side.`,
    space:
      "The selected station leaves too little room for a socket. Move the tie-in away from the ends.",
    wood: `At the worst face, the pipe overlaps the opening by ${inch(-screen.gap)} radially. Inspect a joist below.`,
    screen:
      "The ellipse checks need a closer look at this cut. No verified option here.",
    allowance: `Tightest radial gap ${inch(screen.gap)}. The extra ⅛″ diameter goal misses by ${inch(-screen.extra)}.`,
    clear: `Tightest radial gap ${inch(screen.gap)}. The extra ⅛″ diameter goal has ${inch(screen.extra)} to spare. Check other clearances separately.`,
  }[reason];
  el("hypothesis").textContent =
    opts.scenario === "entered"
      ? "Recorded opening heights and diameters. The main stays fixed."
      : opts.scenario === "centers"
        ? "Hypothetical heights only. Same diameters. The main stays fixed."
        : "Hypothetical heights and diameters 1/16″ larger. The main stays fixed.";
  title.className =
    reason === "clear" ? "clear" : q.exportable ? "allowance" : "wood";
  title.innerHTML = `<h2>${q.status}</h2><p>${why}</p>`;
  el("readout").dataset.tone =
    reason === "clear" ? "ok" : q.exportable ? "warn" : "bad";
  el("readout").textContent =
    (lens === "bore" ? "J" + g[n].index + " · " : "") +
    (hypothetical ? "What if · " : "") +
    q.status;
  el("range").textContent = q.window
    ? `Connector range ${inch(q.window.lo)} – ${inch(q.window.hi)} with the bore screen.`
    : q.mechanical
      ? "No cut in 1½–12″ passed this bore screen."
      : "No cut in 1½–12″ clears these socket limits.";
  el("distance").textContent = inch(opts.station) + " / " + inch(r.main.length);
  el("length").textContent = q.pinOK ? inch(q.cut, 5) : "Held";
  f("cut").disabled = pinned;
  if (q.pinOK) f("cut").value = String(q.cut);
  el("hold").textContent = pinned
    ? "Release held inlet"
    : "Hold pipe through joists";
  press(el("hold"), pinned);
  f("hold").disabled = !pinned && !q.exportable;
  el("held").textContent = !pinned
    ? "Hold a clear inlet, then slide the tie-in."
    : q.pinOK
      ? "Both ends of the gold pipe are fixed. The connector cut follows the selected wye."
      : "Gold marks the original inlet. No replacement shown.";
  buttons("[data-side]").forEach((b) =>
    press(b, +b.dataset.side! === opts.side),
  );
  buttons("[data-lens]").forEach((b) => press(b, b.dataset.lens === lens));
  buttons("[data-scenario]").forEach((b) =>
    press(b, b.dataset.scenario === opts.scenario),
  );
  el("inspect").innerHTML =
    `<div class="cuthead"><span>Joist</span><span>Height change</span><span>Radial gap</span></div>` +
    g
      .map(
        (h, i) =>
          `<button class="cut" data-row="${i}" aria-pressed="${i === n}"><b>J${h.index}</b><span>${direction(h.depth - base[i].depth)}</span><span>${q.draw ? inch(screen.rows[i].gap) : "—"}</span></button>`,
      )
      .join("");
  buttons("[data-row]").forEach(
    (b) => (b.onclick = () => focus("bore", +b.dataset.row!)),
  );
  el("clearance").textContent =
    "Negative gap means wood contact. Select a joist to look through the opening.";
  el("cuts").innerHTML = q.draw
    ? Object.values(p.pipes)
        .map(
          (h, i) =>
            `<span>${["Inlet", "Along the bay", "Connector", "Main before", "Main after"][i]}</span><b>${inch(h.length, 5)}</b>`,
        )
        .join("")
    : "No continuous centerline at these settings.";
  el("save").hidden = !q.exportable;
  el("save").onclick = () => {
    if (!q.exportable) return;
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob([JSON.stringify(packet(q), null, 2)], {
        type: "application/json",
      }),
    );
    a.download = "bay-return.json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  el("hold").onclick = () => {
    if (pinned) {
      opts.hold = undefined;
      if (q.pinOK) opts.cut = q.cut;
    } else if (q.exportable) opts.hold = p.pipes.feed;
    render();
  };
  stage.draw(original, q, lens, n, wood, tags, move);
}
buttons("[data-lens]").forEach(
  (b) => (b.onclick = () => focus(b.dataset.lens as Lens)),
);
buttons("[data-scenario]").forEach(
  (b) =>
    (b.onclick = () => {
      opts.scenario = b.dataset.scenario as Scenario;
      render();
    }),
);
buttons("[data-side]").forEach(
  (b) =>
    (b.onclick = () => {
      opts.side = +b.dataset.side! as Side;
      render(true);
    }),
);
f("reference").onchange = () => {
  opts.source = f("reference").value as Dimensions;
  render();
};
f("cut").oninput = () => {
  opts.cut = +f("cut").value;
  render();
};
f("station").oninput = () => {
  opts.station = +f("station").value;
  render(lens === "joint" || lens === "route" || lens === "plan");
};
el("plus").onclick = () => stage.zoom(1.35);
el("minus").onclick = () => stage.zoom(1 / 1.35);
el("wood").onclick = () => {
  wood = !wood;
  press(el("wood"), wood);
  render();
};
el("tags").onclick = () => {
  tags = !tags;
  press(el("tags"), tags);
  render();
};
buttons("[data-extra]").forEach(
  (b) =>
    (b.onclick = () => {
      extra = Number(b.dataset.extra);
      render();
    }),
);
function reset() {
  extra = 0;
  opts = { ...defaults };
  n = 0;
  wood = true;
  tags = true;
  lens = "route";
  press(el("wood"), true);
  press(el("tags"), true);
  f("station").max = String(original.main.length);
  f("station").value = String(Math.min(24, original.main.length / 2));
  opts.station = +f("station").value;
  f("reference").value = opts.source;
  render(true);
}
el("reset").onclick = reset;
let ticket = 0;
el("restore").onclick = () => {
  ticket++;
  original = demo();
  el("message").textContent = "";
  f("file").value = "";
  reset();
};
f("file").onchange = async () => {
  const file = f("file").files?.[0];
  if (!file) return;
  const id = ++ticket;
  try {
    const data = JSON.parse(await file.text());
    if (id !== ticket) return;
    const next = receiverFromJob(data);
    if (Number(data.job.drainSize) !== 3) throw Error("Use a 3″ main");
    connection(next, defaults);
    original = next;
    reset();
    el("message").textContent = "";
  } catch (e) {
    if (id === ticket)
      el("message").textContent =
        "Previous section retained. " +
        (e instanceof Error ? e.message : "Check job file.");
  }
};
reset();
