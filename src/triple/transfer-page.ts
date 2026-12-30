import "../bay/style.css";
import "../bay/tags.css";
import "../stack/style.css";
import "../landing/style.css";
import "./misses.css";
import "./transfer.css";
import { baseline, trial } from "../landing/join";
import { viewer, type View } from "../landing/view";
import { reconstruct, type Build } from "./check";
import { separation } from "./interference";
import type { Set3 } from "./mixed";
import type { Challenge } from "./return-batch";
import a from "../../tests/triple/returns/A-inputs.json";
import b from "../../tests/triple/returns/B-inputs.json";
import c from "../../tests/triple/returns/C-inputs.json";
import a0 from "../../tests/triple/returns/A-guided.ndjson?raw";
import b0 from "../../tests/triple/returns/B-guided.ndjson?raw";
import c0 from "../../tests/triple/returns/C-guided.ndjson?raw";
import stock from "../../tests/triple/returns/marks.ndjson?raw";
import edge from "../../tests/triple/returns/contact.ndjson?raw";
import bounds from "../../tests/triple/returns/held.ndjson?raw";

type Pose = { build: Build; turns: Set3 };
type Mark = {
  id: string;
  x: number;
  y: number;
  error: number;
  same: Pose | null;
  other: Pose | null;
  adjacent: Pose | null;
};
const rows = <T>(file: string): T[] =>
  file
    .trim()
    .split("\n")
    .map((line) => JSON.parse(line));
const controls = [...a, ...b, ...c] as Challenge[];
const originals = [a0, b0, c0].flatMap((d) =>
  rows<{ id: string; trials: { build: Build }[] }>(d),
);
const marks = rows<Mark>(stock);
type Edge = { id: string; gaps: number[] } & (
  (Pose & { state: "contact" }) | { state: "overlap"; turns: Set3 }
);
const edgeRows = rows<Edge>(edge);
const contacts = edgeRows.filter(
  (t): t is Edge & Pose => t.state === "contact",
);
const exclusions = rows<{ id: string; checks: { verdict: string }[] }>(bounds);
const examples = ["A05", "A22", "A20", "C15", "C18"];
const by = (id: string) => document.getElementById(id)!;
const site = by("site") as HTMLSelectElement;
const stage = viewer(by("space"), focus);
let camera: View = "bay",
  wood = true,
  tags = true,
  draw = () => {};
const n = (x: number) => Number(x.toFixed(6));
function press(button: HTMLElement, on: boolean) {
  button.setAttribute("aria-pressed", String(on));
}
function focus(v: View) {
  camera = v;
  stage.frame(v, true);
  document
    .querySelectorAll<HTMLElement>("[data-view]")
    .forEach((el) => press(el, el.dataset.view === v));
  draw();
}
function choose(id: string, mode = "held") {
  const m = marks.find((r) => r.id === id)!;
  site.value = id;
  by("cases")
    .querySelectorAll("button")
    .forEach((el) => press(el, el.textContent === id));
  const q = controls.find((r) => r.id === id)!;
  const original = originals.find((r) => r.id === id)!.trials[0].build;
  const base = { turns: q.s.turns, build: original };
  const nearest = m.same ?? m.other;
  const touch = contacts.find((r) => r.id === id);
  const pair = nearest ?? touch;
  const result = by("result");
  const selected =
    mode === "held" ? pair : mode === "original" ? base : m.adjacent;
  const job = { ...baseline(q.s.end), deck: { x: 36, diameter: 2.625 } };
  const wall = trial(job, 36);
  const head = mode === "held";
  const diagnostic = head && !!touch;
  const ball = diagnostic && Math.min(m.x, m.y) > 1.5;
  let title = "",
    detail = "";
  if (!selected) {
    const proof = exclusions.find((k) => k.id === id)!.checks;
    if (
      !head ||
      proof.length !== 27 ||
      proof.some((p) => p.verdict !== "excluded")
    )
      throw Error("Incomplete exclusion");
    title = "All 27 triples excluded";
    detail =
      "Both short cuts stay fixed in order. No roll or outer cut closes this route with the listed parts and placement limits. Other lengths or bend counts remain possible.";
  } else if (diagnostic) {
    title = ball ? "Trial shoulders touch" : "Hub faces touch";
    detail = ball
      ? "The 1½″ corner balls meet even with visible pipe. Check the molded shape."
      : "Two ¾″ seats use the entire 1½″ connector. The ends meet with zero room between those hubs. Verify the real faces and assembly access.";
  } else if (head) {
    title = m.same ? "Keep the two cuts" : "Keep the cuts, change elbows";
    detail =
      "The model clears with both short pieces at the nearest marks. Re-solve the two outer cuts and rolls" +
      (m.other ? " and change the elbow order." : ".");
  } else if (mode === "original") {
    title = "Original exact route";
    detail =
      "The unrounded cut list closes this route. Compare the two internal lengths with the nearest tape marks.";
  } else {
    title = "Choose before cutting";
    detail =
      "An adjacent 1/16″ mark works in the original elbow order. The two outer cuts and rolls also change.";
  }
  by("target").innerHTML =
    `<b>Nearest cuts · ${m.x}″ and ${m.y}″</b>Rounding alone misses by ${n(m.error)}″ with the old rolls and outer cuts.`;
  result.dataset.state = !selected
    ? "excluded"
    : diagnostic
      ? "touch"
      : "witness";
  result.innerHTML = `<strong>${title}</strong>${detail}`;
  by("readout").dataset.state = result.dataset.state;
  const { x, y, z, grade } = q.s.end;
  by("measurements").textContent =
    "From (36, 3.9375, 0)″ straight down to (" +
    [x, y, z].map(n).join(", ") +
    ")″. Y is up. Exit along +Z at " +
    grade +
    "″ per foot. " +
    (q.gate
      ? "Second center X from " +
        n(q.gate.left) +
        "″ to " +
        n(q.gate.right) +
        "″."
      : "No added limit on second center X.");
  const rejected = exclusions
    .find((r) => r.id === id)!
    .checks.filter((o) => o.verdict === "excluded").length;
  const conflict = edgeRows.find((t) => t.id === id && t.state === "overlap");
  const count = contacts.filter((t) => t.id === id).length;
  by("evidence").textContent = nearest
    ? "A working arrangement is shown for the rounded pair. Other orders may also work."
    : "At the nearest marks, " +
      rejected +
      " of 27 orders fail the geometry checks. " +
      count +
      " reach the target at contact. " +
      (conflict
        ? conflict.turns.join("° → ") +
          "° would overlap the trial bodies by " +
          n(-Math.min(...conflict.gaps)) +
          "″ at the worst joint."
        : "");
  by("methods").replaceChildren();
  for (const [key, label] of [
    ["original", "Original"],
    ["held", "Hold cuts"],
    ["adjacent", "Next marks"],
  ]) {
    if (key === "adjacent" && !m.adjacent) continue;
    const button = document.createElement("button");
    button.textContent = label;
    button.dataset.mode = key;
    press(button, mode === key);
    button.onclick = () => choose(id, key);
    by("methods").append(button);
  }
  by("cuts").replaceChildren();
  if (selected) {
    const s = { ...q.s, turns: selected.turns };
    const check = reconstruct(s, selected.build),
      sep = separation(check);
    if (
      !check.agrees ||
      check.starts[0].distanceTo(wall.f.drop.a) > 1e-8 ||
      check.ends[3].distanceTo(wall.f.target) > 1e-8 ||
      check.axes[3].distanceTo(wall.f.axis) > 1e-9 ||
      (q.gate &&
        (check.centers[1].x < q.gate.left ||
          check.centers[1].x > q.gate.right)) ||
      (head &&
        (selected.build.cuts[1] !== m.x || selected.build.cuts[2] !== m.y)) ||
      (diagnostic ? Math.abs(sep.margin) > 1e-9 : !sep.separate)
    )
      throw Error("Inconsistent recorded placement " + id);
    const cuts = selected.build.cuts;
    by("cuts").innerHTML =
      `<b>${s.turns.join("° → ")}°</b>${["Drop", "Connector 1", "Connector 2", "Outlet"].map((label, i) => `<div class="row"><span>${label}</span><strong>${n(cuts[i])}″</strong></div>`).join("")}<p>Rolls · ${selected.build.rolls.map((v) => n(v) + "°").join(" / ")}</p>`;
    draw = () =>
      stage.draw(job, wall, camera, wood, tags, "outlet", { s, check });
  } else
    draw = () =>
      stage.draw(
        job,
        wall,
        camera,
        wood,
        tags,
        "outlet",
        undefined,
        undefined,
        undefined,
        "Pair excluded",
      );
  by("readout").textContent = id + " · " + title;
  draw();
}
for (const id of examples) {
  const el = document.createElement("button");
  el.textContent = id;
  el.onclick = () => choose(id);
  by("cases").append(el);
}
for (const r of marks) {
  const state = r.same
    ? "Same order"
    : r.other
      ? "New order"
      : contacts.some((v) => v.id === r.id)
        ? "Contact"
        : "Excluded";
  site.add(new Option(r.id + " · " + state, r.id));
}
site.onchange = () => choose(site.value);
document
  .querySelectorAll<HTMLButtonElement>("[data-view]")
  .forEach((el) => (el.onclick = () => focus(el.dataset.view as View)));
by("wood").onclick = () => {
  wood = !wood;
  press(by("wood"), wood);
  draw();
};
by("tags").onclick = () => {
  tags = !tags;
  press(by("tags"), tags);
  draw();
};
by("plus").onclick = () => stage.zoom(1.3);
by("minus").onclick = () => stage.zoom(0.8);
const initial = new URLSearchParams(location.search).get("case");
focus("bay");
choose(marks.find((r) => r.id === initial)?.id ?? "A05");
