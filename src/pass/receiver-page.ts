import { fallBudget } from "./fall-budget";
import "../bay/style.css";
import "../bay/tags.css";
import "./style.css";
import "./receiver.css";
import { survey, type Angle } from "./receiver-scene";
import { demo, receiverFromJob, exact } from "./receiver";
import { field } from "./field";
const el = (id: string) => document.getElementById(id)!;
const input = (id: string) => el(id) as HTMLInputElement;
const by = (selector: string) =>
  Array.from(document.querySelectorAll<HTMLButtonElement>(selector));
const press = (b: HTMLElement, on: boolean) =>
  b.setAttribute("aria-pressed", String(on));
const inch = (n: number) => +n.toFixed(4) + "″";
const feet = (n: number) => +n.toFixed(2) + " ft";
const gap = (n: number) =>
  n > 0 ? (n < 0.0001 ? "<0.0001″ short" : inch(n) + " short") : "Open";
const face = (o: ReturnType<typeof field>["at"]) =>
  Math.max(o.gap, o.through ?? -Infinity);
const state = (o: ReturnType<typeof field>["at"]) =>
  o.tooSmall ? "OD too large" : gap(face(o));
let site = demo(),
  n = site.section.gates.length - 1,
  v: Angle = "orbit",
  wood = true,
  tags = true;
const stage = survey(el("space"), select);
function select(i: number) {
  n = i;
  render(v === "bore");
}
function render(frame = false) {
  const p = site.section,
    g = p.gates[n],
    t = site.main.length * (+input("station").value / 100);
  const a = {
    ...exact,
    centerError: +input("center").value,
    mainError: +input("main").value,
  };
  const r = field(site, n, t, a);
  const { at, limit, entered, multi } = r;
  const tip = face(limit);
  const budget = input("budget").value;
  const source = budget === "table" ? "table" : "print";
  const whole = fallBudget(site, 0, p.gates.length - 1, source, a);
  const single = fallBudget(site, n, n, source, a);
  const constrained = budget !== "free";
  const last = p.gates.length - 1;
  const branch = whole
    ? constrained
      ? whole.withFittings
      : whole.withoutFittings
    : null;
  const raw =
    constrained && single ? Math.max(face(entered), single.raw) : face(entered);
  const one = single && constrained ? Math.max(tip, single.withFittings) : tip;
  const pair = multi.center.center;
  const cuts = multi.faces.faces;
  const which = "J" + g.index;
  const factor = a.centerError + a.mainError;
  el("source").textContent =
    (p.source === "control" ? "Example" : "Saved job") +
    " · " +
    inch(p.grade) +
    "/ft · 2″ branch";
  el("subtitle").textContent =
    "Compare one opening with the full crossing. All heights use the joist top.";
  const title = limit.tooSmall
    ? "Pipe wider than opening"
    : one > 0
      ? which + " · " + gap(one)
      : raw > 0
        ? "Recheck both elevations"
        : "Single opening still open";
  const msg = limit.tooSmall
    ? "The nominal pipe OD exceeds the recorded diameter."
    : one > 0
      ? "Lower bound through the wood to any tie-in." +
        (constrained ? " Assumes turn and wye." : "") +
        (factor > 0 ? " Includes the selected height range." : "")
      : "This check leaves a possibility. A physical connection still needs fittings and clearance.";
  el("result").className = one > 0 || limit.tooSmall ? "allowance" : "neutral";
  el("result").innerHTML = `<h2>${title}</h2><p>${msg}</p>`;
  el("combined").innerHTML =
    `<b>All ${last + 1} → main</b><b>${branch === null ? "OD too large" : gap(branch)}</b>`;
  const column = (i: number) => {
    const b = fallBudget(site, i, i, source, a);
    return b ? gap(Math.max(face(r.rows[i]), b.withFittings)) : "Too small";
  };
  el("inspect").innerHTML =
    `<div class="cuthead"><span>Joist</span><span>Center only</span><span>${constrained ? "Turn + wye" : "Full bore"}</span></div>` +
    r.rows
      .map(
        (q, i) =>
          `<button data-row="${i}" aria-pressed="${n === i}" class="cut"><b>J${q.index}</b><span>${q.tooSmall ? "Too small" : gap(q.gap)}</span><span>${constrained ? column(i) : state(q)}</span></button>`,
      )
      .join("");
  by("[data-row]").forEach((b) => (b.onclick = () => select(+b.dataset.row!)));
  by("[data-view]").forEach((b) => press(b, b.dataset.view === v));
  by("[data-stop]").forEach((b) =>
    press(b, b.dataset.stop === input("station").value),
  );
  el("pos").textContent = feet(t / 12) + " of " + feet(site.main.length / 12);
  const row = (label: string, value: string) =>
    `<div><span>${label}</span><b>${value}</b></div>`;
  el("calculation").innerHTML = at.tooSmall
    ? ""
    : row("Shortest plan distance", feet(at.run / 12)) +
      row("Fall needed", inch(at.need)) +
      row("Most fall available", inch(at.available)) +
      row("At the middle of the wood", gap(at.gap)) +
      row("Through " + inch(p.width) + " of wood", state(at));
  el("breakdown").innerHTML = whole
    ? row("Bare crossing to main", gap(whole.bare)) +
      (constrained
        ? row("First hub to corner", "+" + inch(whole.first)) +
          row("Wye branch to main", "+" + inch(whole.wye))
        : "") +
      row("Favorable height change", "−" + inch(factor)) +
      row("Remaining lower bound", gap(branch!))
    : "Opening too small.";
  el("meaning").textContent = at.tooSmall
    ? "Try another opening."
    : (at.meanGrade !== null && at.meanGrade > 0
        ? "At most about " + inch(at.meanGrade) + "/ft on the direct line. "
        : "") +
      "The tie-in slider compares distances only. The table above checks the whole main.";
  el("change").textContent = limit.tooSmall
    ? "Check the opening diameter."
    : raw > 0
      ? `At the entered heights the relative drop needs at least ${inch(raw)} more (${(raw * 25.4).toFixed(2)} mm) through this bore. ${factor > 0 ? "Favorable shifts together add " + inch(factor) + "." : ""}`
      : "The entered heights pass this necessary condition only.";
  el("together").textContent = "All " + p.gates.length + " openings in order";
  el("whole").textContent =
    `Across ${inch(multi.span)}, the tightest pair of centers needs ${inch(pair.required)} of fall. ${pair.available >= 0 ? "At most " + inch(pair.available) + " is available." : "The downstream opening is too high."} ${pair.shortfall > 0 ? gap(pair.shortfall) + ". " : ""}${cuts.shortfall > 0 ? "Including the wood faces, " + gap(cuts.shortfall) + "." : "The openings alone do not rule out a path."} The main height cannot change this test.`;
  const b = r.ends.rows[n];
  el("under").textContent =
    (b.under.low > 0
      ? "Even below the joist the drain is " + gap(b.under.low) + " at best. "
      : "Going below is unresolved. ") +
    (b.near.low > 0 && b.far.low > 0
      ? "Neither end has enough fall under the floor."
      : "Bypassing a joist end remains unresolved.") +
    " Different openings or a trap crossing a joist need a separate check.";
  el("readout").textContent =
    v === "bore"
      ? which + " · Ø" + inch(g.diameter) + " · centered section"
      : which + " → main · " + feet(at.run / 12) + " in plan";
  el("plot").innerHTML = bars(
    [
      ["One · center", limit.tooSmall ? null : limit.gap],
      [constrained ? "One + wye" : "One · faces", limit.tooSmall ? null : one],

      ["All · faces", cuts.shortfall],
      ["All → main", branch],
    ],
    which,
  );
  el("save").onclick = () => {
    const link = document.createElement("a");
    link.href = URL.createObjectURL(
      new Blob(
        [
          JSON.stringify(
            {
              scope: "Necessary fall only. No physical connection established.",
              site,
              selected: g.index,
              a,
              budget,
              combined: whole,
              single,
              ...r,
            },
            null,
            2,
          ),
        ],
        { type: "application/json" },
      ),
    );
    link.download = "fall-check.json";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  };
  stage.draw(site, r, n, v, wood, tags, frame);
}
function bars(rows: [string, number | null][], which: string) {
  const scale = 100 / Math.max(0.125, ...rows.map(([, x]) => x ?? 0));
  return `<div class="key"><b>Missing fall · inches</b><span>${which} to main vs all bores</span></div><div class="bars">${rows.map(([name, s], i) => `<div><span>${name}</span><i><em style="width:${Math.max(0, (s ?? 0) * scale)}%;background:${i < 2 ? "#f6c86d" : "#ff9176"}"></em></i><b>${s === null ? "OD" : s > 0 ? (s < 0.0001 ? "<0.0001″" : inch(s)) : "Open"}</b></div>`).join("")}</div>`;
}
function reset() {
  n = site.section.gates.length - 1;
  v = "orbit";
  wood = true;
  tags = true;
  for (const id of ["wood", "tags"]) press(el(id), true);
  input("center").value = input("main").value = "0";
  input("budget").value = "free";
  input("station").value = "100";
  render(true);
}
for (const id of ["center", "main"]) {
  el(id).innerHTML = ["Exact", "± 1/16″", "± ⅛″", "± ¼″", "± 5/16″"]
    .map(
      (h, i) =>
        `<option value="${[0, 0.0625, 0.125, 0.25, 0.3125][i]}">${h}</option>`,
    )
    .join("");
  el(id).onchange = () => render();
}
by("[data-view]").forEach(
  (b) =>
    (b.onclick = () => {
      v = b.dataset.view as Angle;
      render(true);
    }),
);
by("[data-stop]").forEach(
  (b) =>
    (b.onclick = () => {
      input("station").value = b.dataset.stop!;
      render();
    }),
);
el("budget").onchange = () => render();
el("station").oninput = () => render();
el("reset").onclick = reset;
el("tags").onclick = () => {
  tags = !tags;
  press(el("tags"), tags);
  render();
};
el("wood").onclick = () => {
  wood = !wood;
  press(el("wood"), wood);
  render();
};
el("plus").onclick = () => stage.zoom(1.35);
el("minus").onclick = () => stage.zoom(1 / 1.35);
let seq = 0;
el("restore").onclick = () => {
  seq++;
  site = demo();
  input("file").value = "";
  el("errorMessage").textContent = "";
  reset();
};
input("file").onchange = async () => {
  const file = input("file").files?.[0];
  if (!file) return;
  const id = ++seq;
  try {
    const data = JSON.parse(await file.text());
    if (id !== seq) return;
    const next = receiverFromJob(data);
    if (Number(data.job.drainSize) !== 3)
      throw Error("This view assumes a 3″ main.");
    field(next, 0, next.main.length);
    site = next;
    reset();
    el("errorMessage").textContent = "";
  } catch (e) {
    if (id === seq)
      el("errorMessage").textContent =
        "Previous section retained. " +
        (e instanceof Error ? e.message : "Check the job file.");
  }
};
reset();
