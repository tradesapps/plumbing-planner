import "../bay/style.css";
import "../bay/tags.css";
import "../stack/style.css";
import "../landing/style.css";
import "./misses.css";
import inputsA from "../../tests/triple/returns/A-inputs.json";
import inputsB from "../../tests/triple/returns/B-inputs.json";
import { viewer, type View } from "../landing/view";
import { baseline, trial } from "../landing/join";
import { findReturn, recoverReturn, type Challenge } from "./return-batch";
import { ordersFor } from "./overshoot";
const e = (id: string) => document.getElementById(id) as HTMLButtonElement;
const buttons = (query: string) =>
  Array.from(document.querySelectorAll<HTMLButtonElement>(query));
const press = (el: HTMLElement, v: boolean) =>
  el.setAttribute("aria-pressed", String(v));
const stage = viewer(e("space"), focus);
const all = [...inputsA, ...inputsB] as Challenge[];
const ids = ["A05", "A21", "A27", "B18", "B31"];
const f = (n: number) => +n.toFixed(5);
let view: View = "bay",
  wood = true,
  tags = true,
  mode = "guide",
  draw = () => {};
function focus(v: View) {
  view = v;
  stage.frame(v, true);
  buttons("[data-view]").forEach((b) => press(b, v === b.dataset.view));
  draw();
}
const title = (v: number[]) => v.join("° · ") + "°";
function show(id: string) {
  const q = all.find((r) => r.id === id)!;
  const job = { ...baseline(q.s.end), deck: { x: 36, diameter: 2.625 } };
  const wall = trial(job, 36);
  const rows = ordersFor("all").map((turns) => {
    const item = { ...q, s: { ...q.s, turns } };
    return { item, ...recoverReturn(item) };
  });
  const initial = rows.find((r) => r.item.s.turns.join() === q.s.turns.join())!;
  buttons("#cases button").forEach((b) => press(b, b.textContent === id));
  const count = (key: string) => rows.filter((r) => r.status === key).length;
  e("counts").textContent =
    count("witness") +
    " verified · " +
    count("excluded") +
    " excluded · " +
    (count("open") + count("budget")) +
    " unfinished";
  e("orders").replaceChildren();
  function pick(r: typeof initial) {
    const item = r.item,
      t = item.s.end;
    const grid = mode === "guide" ? null : findReturn(item, +mode);
    const p = grid ? grid.p : r.p;
    if (
      p &&
      (p.check.starts[0].distanceTo(wall.f.drop.a) > 1e-8 ||
        p.check.ends[3].distanceTo(wall.f.target) > 1e-8 ||
        p.check.axes[3].distanceTo(wall.f.axis) > 1e-9)
    )
      throw Error("Display terminals differ from recovered cut list");
    const state = p ? "witness" : grid ? "sample" : r.status;
    const outcome =
      state === "witness"
        ? "Route recovered"
        : state === "sample"
          ? "No sampled route"
          : state === "excluded"
            ? "Order excluded"
            : state === "budget"
              ? "Work limit reached"
              : "Order still open";
    const explanation = grid
      ? p
        ? "A sampled roll clears the frame."
        : "This spacing alone cannot rule out a route."
      : r.proof.boxes + " intervals · " + r.probes + " midpoint trials.";
    e("target").innerHTML =
      "<b>" +
      title(item.s.turns) +
      "</b>Target (" +
      [t.x, t.y, t.z].map(f).join(", ") +
      ") · " +
      t.grade +
      "″/ft" +
      (q.gate
        ? "<br>Middle X " + f(q.gate.left) + "–" + f(q.gate.right) + "″"
        : "");
    e("result").dataset.state = state;
    e("result").innerHTML = "<strong>" + outcome + "</strong>" + explanation;
    e("readout").textContent = id + " · " + outcome;
    e("cuts").innerHTML = p
      ? '<div class="row"><b>Cut length</b><b>Next roll</b></div>' +
        p.build.cuts
          .map(
            (c, i) =>
              '<div class="row"><span>' +
              f(c) +
              "″</span><b>" +
              (i < 3 ? f(p.build.rolls[i]) + "°" : "Outlet") +
              "</b></div>",
          )
          .join("")
      : "";
    e("save").disabled = !p;
    e("save").onclick = () => {
      if (!p) return;
      const a = document.createElement("a");
      a.download = "return-" + id + ".json";
      a.href = URL.createObjectURL(
        new Blob(
          [
            JSON.stringify(
              {
                ...item,
                mode,
                build: p.build,
                scope: "Synthetic printed three-bend geometry only.",
              },
              null,
              2,
            ),
          ],
          { type: "application/json" },
        ),
      );
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    };
    draw = () =>
      stage.draw(
        job,
        wall,
        view,
        wood,
        tags,
        "outlet",
        p ?? undefined,
        undefined,
        undefined,
        p ? undefined : outcome,
      );
    buttons("[data-mode]").forEach((b) => {
      press(b, b.dataset.mode === mode);
      b.onclick = () => {
        mode = b.dataset.mode!;
        pick(r);
      };
    });
    buttons("#orders button").forEach((b, i) => press(b, rows[i] === r));
    draw();
  }
  for (const r of rows) {
    const b = document.createElement("button");
    b.className = r.status;
    b.title = title(r.item.s.turns) + " · " + r.status;
    b.setAttribute("aria-label", b.title);
    b.textContent = r.p ? "✓" : r.status === "excluded" ? "×" : "?";
    b.onclick = () => {
      mode = "guide";
      pick(r);
    };
    e("orders").append(b);
  }
  e("reset").onclick = () => pick(initial);
  pick(initial);
}
for (const id of ids) {
  const b = document.createElement("button");
  b.textContent = id;
  b.onclick = () => show(id);
  e("cases").append(b);
}
buttons("[data-view]").forEach(
  (b) => (b.onclick = () => focus(b.dataset.view as View)),
);
e("wood").onclick = () => {
  wood = !wood;
  press(e("wood"), wood);
  draw();
};
e("tags").onclick = () => {
  tags = !tags;
  press(e("tags"), tags);
  draw();
};
e("plus").onclick = () => stage.zoom(1.3);
e("minus").onclick = () => stage.zoom(0.8);
show(
  ids.find((k) => k === new URLSearchParams(location.search).get("case")) ??
    ids[0],
);
focus(view);
