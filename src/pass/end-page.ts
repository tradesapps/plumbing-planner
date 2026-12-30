import "../bay/style.css";
import "../bay/tags.css";
import "./join.css";
import "./end.css";
import { endScene, type Lens } from "./end-scene";
import { evaluate, exportStudy, type Obstacle } from "./bypass";
import { demo, receiverFromJob } from "./receiver";
import { rollWindow, directions, type GradeChoice } from "./pitch";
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
let pitch: "same" | GradeChoice["vary"] = "same",
  slope = 0.5,
  required = 0;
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
    pitch === "same" ? undefined : { vary: pitch, inPerFt: slope },
    required,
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
  const body = study.body;
  const grade = (n: number) => inch(n, 4) + "/ft";
  const low = body.lower,
    high = body.upper;
  const deficit = body.state === "below";
  const top = body.state === "top";
  const text = deficit
    ? `The assumed trap bottom extends ${inch(-high)}–${inch(-low)} below the ceiling limit. Try Roll link.`
    : top
      ? `The trap misses the upper setback by ${inch(0.25 - body.headroom)}. Reduce the slope.`
      : body.state === "uncertain"
        ? `The low point could be ${inch(-low)} below or ${inch(high)} above the limit. Verify the body.`
        : `The assumed trap has ${inch(low)}–${inch(high)} to spare above the limit.`;
  const window = rollWindow(site, a.source, deck, required);
  const [title, why] = {
    grade: [
      "Diagonal too flat",
      `The two 45° joints force ${grade(q.diag)} on the link, below ${grade(site.section.grade)}. Try Roll link.`,
    ],
    seat: [
      deficit
        ? "Trap below ceiling screen"
        : top
          ? "Too close to the deck"
          : "Check the low point",
      text,
    ],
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
      `At the header the center is ${inch(study.header.depth)} down inside ${inch(site.section.joistDepth)} of wood.`,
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
  each("[data-pitch]").forEach((b) => press(b, b.dataset.pitch === pitch));
  el("adjust").hidden = pitch === "same";
  set("gradeLabel", pitch === "feed" ? "Feed fall" : "Diagonal fall");
  set("gradeValue", grade(slope));
  el("grades").innerHTML = [
    ["Feed", q.feedGrade],
    ["Diagonal", q.diag],
    ["Main", site.section.grade],
  ]
    .map(([label, n]) => `<div>${label}<b>${grade(+n)}</b></div>`)
    .join("");
  set(
    "seat",
    hidden
      ? ""
      : (state === "seat" ? "" : text + " ") +
          `Ceiling limit ${inch(body.height)} below joist tops. Model radius ${inch(body.radius)}.`,
  );
  const feed = pitch === "feed";
  set(
    "pitchTip",
    feed
      ? `For a steeper feed, the diagonal meets grade again at ${grade(q.threshold)}. Check the upper clearance as you lift the trap.`
      : window
        ? `Trap screen alone accepts diagonal fall ${grade(window.lo)}–${grade(window.hi)} with feed at ${grade(site.section.grade)}.`
        : "No interval in the tested diagonal grades for this trap screen.",
  );
  el("find").hidden = feed ? q.threshold > 3 : !window;
  set("find", feed ? "Try grade threshold" : "Try middle of range");
  set(
    "source",
    (site.section.source === "job" ? "Local job" : "Example") +
      " · " +
      inch(site.section.grade) +
      "/ft",
  );
  set(
    "readout",
    hidden || state === "grade" || state === "seat"
      ? title
      : state === "hit"
        ? "Header · centerline clash"
        : state === "plumb"
          ? "Plumb port · tilt conflict"
          : state === "deck"
            ? title
            : "No joist holes · vent unresolved",
  );
  el("readout").dataset.tone =
    study.exportable && state !== "seat" ? "warn" : "bad";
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
function changePitch(target: typeof pitch, n: number) {
  pitch = target;
  slope = n;
  f("grade").min = String(site.section.grade);
  f("grade").max = String(
    Math.min(3, Math.max(1, Math.ceil(n * 2) / 2, 2 * site.section.grade)),
  );
  f("grade").value = String(n);
  focus("trap");
}
each("[data-pitch]").forEach(
  (b) =>
    (b.onclick = () => {
      const target = b.dataset.pitch as typeof pitch;
      changePitch(
        target,
        site.section.grade *
          (target === "feed" ? 1.5 : target === "diagonal" ? 2 : 1),
      );
    }),
);
el("find").onclick = () => {
  const w = rollWindow(
    site,
    f("reference").value as Dimensions,
    deck,
    required,
  );
  if (pitch === "feed") changePitch("feed", directions(site).threshold);
  else if (w) changePitch("diagonal", (w.lo + w.hi) / 2);
};
el("inspectTrap").onclick = () => focus("trap");
f("grade").oninput = () => {
  slope = +f("grade").value;
  render(lens === "trap" || lens === "joint");
};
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
  pitch = "same";
  slope = site.section.grade;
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
  required = 0;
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
    const clearance = Number(data.job.constraints?.trapBottomClearanceIn ?? 0);
    if (!(clearance >= 0 && clearance <= r.section.joistDepth))
      throw Error("Check trap clearance");
    const preview = evaluate(r, "print", 0.5, "unknown", d);
    endTable(r, preview.trial.start);
    endTable(r, { depth: 4, z: r.fixtureZ!, reach: 7.56 });
    site = r;
    deck = d;
    required = clearance;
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
