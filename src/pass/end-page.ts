import "../bay/style.css";
import "../bay/tags.css";
import "./join.css";
import "./end.css";
import { endScene, type Lens } from "./end-scene";
import { evaluate, exportStudy, type Obstacle } from "./bypass";
import { demo, receiverFromJob } from "./receiver";
import { endTable } from "./ends";
import type { Dimensions } from "./fall-budget";
const el = (key: string) => document.getElementById(key)!;
const f = (key: string) => el(key) as HTMLInputElement;
const each = (key: string) =>
  Array.from(document.querySelectorAll<HTMLButtonElement>(key));
const set = (key: string, value: string) => (el(key).textContent = value);
const press = (b: HTMLElement, on: boolean) =>
  b.setAttribute("aria-pressed", String(on));
const inch = (n: number, d = 3) => +n.toFixed(d) + "″";
let site = demo(),
  deck = 0.75,
  lens: Lens = "route",
  wood = true,
  tags = true,
  locked = false,
  obstacle: Obstacle = "unknown",
  prior = "",
  selected = "";
const stage = endScene(el("space"), focus);
function focus(target: Lens) {
  lens = target;
  render(true);
}
function solve() {
  return evaluate(
    site,
    f("reference").value as Dimensions,
    +f("station").value / 100,
    obstacle,
    deck,
    +f("opening").value,
  );
}
function patterns() {
  const { trial } = solve();
  const start = locked
    ? trial.start
    : { depth: +f("depth").value, z: site.fixtureZ!, reach: 7.56 };
  const key = JSON.stringify([start, site]);
  if (prior === key) return;
  prior = key;
  press(el("match"), locked);
  set("depthLabel", inch(start.depth, 4));
  set(
    "active",
    locked
      ? "Trial shoulder held in plan and depth. Drag the slider to free it."
      : "Free start within 7.56″ in plan of the shower. The drawing above stays fixed.",
  );
  const rows = endTable(site, start);
  set(
    "count",
    rows.open.length +
      " open · " +
      (rows.results.length - rows.open.length) +
      " excluded" +
      (rows.remaining ? " · " + rows.remaining + " untested" : ""),
  );
  const paths = el("paths");
  paths.classList.toggle("long", site.section.gates.length > 3);
  const items = rows.results;
  const select = (index: number) => {
    const q = items[index],
      w = q.worst;
    selected = q.word;
    pressSelection(index);
    const label = [...q.word]
      .map((c) => ({ B: "bore", N: "zero end", F: "far end", U: "under" })[c])
      .join(" → ");
    set(
      "detail",
      label +
        ". " +
        (q.small
          ? "A selected hole is narrower than the pipe."
          : q.excluded
            ? `${w.from} to ${w.to} needs at least ${inch(Math.floor(w.shortage * 1e5) / 1e5, 5)} more fall.`
            : "Height alone leaves this path open. There may still be clashes or no compatible fitting sequence."),
    );
  };
  function pressSelection(i: number) {
    const old = paths.querySelector(
      "button[aria-pressed=true]",
    ) as HTMLElement | null;
    if (old) press(old, false);
    press(paths.children[i] as HTMLElement, true);
  }
  paths.replaceChildren(
    ...items.map((item, i) => {
      const b = document.createElement("button");
      b.textContent = item.word;
      b.className = item.excluded ? "excluded" : "possible";
      b.setAttribute(
        "aria-label",
        item.word + (item.excluded ? " excluded" : " open"),
      );
      b.onclick = () => select(i);
      return b;
    }),
  );
  const index = items.findIndex((q) => q.word === selected);
  select(
    index >= 0
      ? index
      : Math.max(
          0,
          items.findIndex((q) => !q.excluded),
        ),
  );
}
function render(move = false) {
  const study = solve(),
    { trial: a, state } = study;
  const { aperture, q } = a;
  const short = state === "short",
    hidden = short || state === "geometry";
  const [title, why] = {
    short: [
      "Main ends too soon",
      `This setback screen needs ${inch(q.lower - q.upper)} more projected run. Other turn positions need separate checks.`,
    ],
    deck: [
      "Drop hits the edge",
      `The pipe overlaps the assumed deck opening by ${inch(-aperture.radialGap, 4)} radially.`,
    ],
    geometry: [
      "Outside this trial",
      "The length, grade or clearance conditions do not establish a route for these inputs.",
    ],
    hit: [
      "Feed runs into wood",
      `At the header the center is ${inch(study.header.depth)} down inside ${inch(site.section.joistDepth)} of wood. Sliding the wye cannot move this feed.`,
    ],
    plumb: [
      "Square trap misses",
      `The shown drop needs ${a.tilt.toFixed(4)}° from plumb to give the arm its fall. A plumb inlet conflicts with this square trap.`,
    ],
    unknown: [
      "Header needs checking",
      "The centerline test alone does not clear the pipe body.",
    ],
    allowance: [
      "Pipe clears · allowance short",
      `The deck leaves ${inch(aperture.radialGap, 4)} radial clearance. Its hole needs ${inch(-aperture.diameterMargin, 4)} more diameter for the extra ⅛″ goal.`,
    ],
    conditional: [
      "Centerlines meet",
      `The assumed hole clears the extra ⅛″ by ${inch(aperture.diameterMargin, 4)}. Confirm the end bay and inlet tilt.`,
    ],
  }[state];
  el("result").className =
    state === "allowance" || state === "unknown"
      ? "allowance"
      : state === "conditional"
        ? "clear"
        : "wood";
  el("result").innerHTML = `<h2>${title}</h2><p>${why}</p>`;
  set(
    "source",
    (site.section.source === "job" ? "Local job" : "Example") +
      " · " +
      inch(site.section.grade) +
      "/ft",
  );
  set(
    "readout",
    hidden
      ? title
      : state === "hit"
        ? "Header · centerline clash"
        : state === "plumb"
          ? "Plumb port · tilt conflict"
          : state === "deck"
            ? title
            : "No joist holes · vent unresolved",
  );
  el("readout").dataset.tone = study.exportable ? "warn" : "bad";
  set("distance", hidden ? "—" : inch(q.pastEnd, 2));
  set("left", hidden ? "" : inch(study.minBeyond, 2));
  set("right", hidden ? "" : inch(study.maxBeyond, 2));
  f("station").disabled = hidden;
  set(
    "range",
    hidden
      ? "The supported layout is hidden."
      : `Main extends ${inch(q.mainPast)} past the ends. Wye center needs at least ${inch(study.minBeyond)} there with these setbacks.`,
  );
  set(
    "deck",
    `${inch(deck)} deck · ${inch(+f("opening").value)} hole · ${a.tilt.toFixed(4)}° tilt required. ${hidden ? "" : "Drop to trap stop " + inch(a.drop, 4) + "."}`,
  );
  el("cuts").innerHTML = hidden
    ? "No supported cuts."
    : [
        ["Drop", a.drop],
        ["Parallel feed", a.feed],
        ["Diagonal", q.pipes.diagonal.length],
        ["Main before wye", q.pipes.upstream.length],
        ["Main after wye", q.pipes.downstream.length],
      ]
        .map(([label, n]) => `<span>${label}</span><b>${inch(+n, 5)}</b>`)
        .join("");
  el("save").hidden = !study.exportable;
  each("[data-lens]").forEach((b) => press(b, lens === b.dataset.lens));
  each("[data-test]").forEach((b) => press(b, obstacle === b.dataset.test));
  press(el("wood"), wood);
  press(el("tags"), tags);
  stage.draw(study, lens, wood, tags, move);
  patterns();
}
each("[data-lens]").forEach(
  (b) => (b.onclick = () => focus(b.dataset.lens as Lens)),
);
each("[data-test]").forEach(
  (b) =>
    (b.onclick = () => {
      obstacle = b.dataset.test as Obstacle;
      focus(
        obstacle === "header" ? "end" : obstacle === "plumb" ? "trap" : "route",
      );
    }),
);
el("match").onclick = () => {
  locked = true;
  patterns();
};
el("four").onclick = () => {
  locked = false;
  f("depth").value = "4";
  patterns();
};
f("depth").oninput = () => {
  locked = false;
  patterns();
};
f("station").oninput = () => render(lens === "joint" || lens === "end");
f("reference").onchange = () => render(true);
f("opening").onchange = () => render();
el("wood").onclick = () => {
  wood = !wood;
  render();
};
el("tags").onclick = () => {
  tags = !tags;
  render();
};
el("plus").onclick = () => stage.zoom(1.35);
el("minus").onclick = () => stage.zoom(1 / 1.35);
el("save").onclick = () => {
  const blob = new Blob([JSON.stringify(exportStudy(solve()), null, 2)], {
    type: "application/json",
  });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = "Reach-end-trial.json";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
};
function reset() {
  f("station").value = "50";
  f("reference").value = "print";
  f("opening").value = "2.5";
  f("depth").value = "4";
  obstacle = "unknown";
  wood = true;
  tags = true;
  locked = false;
  selected = "";
  prior = "";
  focus("route");
}
el("reset").onclick = reset;
let ticket = 0;
el("restore").onclick = () => {
  ticket++;
  site = demo();
  deck = 0.75;
  set("message", "");
  f("file").value = "";
  reset();
};
f("file").onchange = async () => {
  const file = f("file").files?.[0];
  if (!file) return;
  const token = ++ticket;
  try {
    const data = JSON.parse(await file.text());
    if (token !== ticket) return;
    const r = receiverFromJob(data);
    const d =
      Number(data.job.subfloorLayerIn) * Number(data.job.subfloorLayers);
    if (Number(data.job.drainSize) !== 3 || !(d > 0 && d <= 6))
      throw Error("Check the 3″ main and deck layers.");
    const preview = evaluate(r, "print", 0.5, "unknown", d);
    endTable(r, preview.trial.start);
    endTable(r, { depth: 4, z: r.fixtureZ!, reach: 7.56 });
    site = r;
    deck = d;
    set("message", "");
    reset();
  } catch (e) {
    if (token === ticket)
      set(
        "message",
        "Previous section retained. " +
          (e instanceof Error ? e.message : "Check file."),
      );
  }
};
reset();
