import { heightPanel } from "./height-panel";
import { fourthPanel } from "./four-panel";
import type { PlacedElbows } from "../landing/view";
import { gapPanel } from "./gap-panel";
import { referenceFit } from "./reference-fit";
import { room, visible } from "./exposed";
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
import { shoulder } from "./shoulder";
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
const gap = document.querySelector<HTMLSelectElement>("#gap")!;
const reference = document.querySelector<HTMLSelectElement>("#reference")!;
const cases = document.querySelector<HTMLSelectElement>("#spaceCase")!;
for (const target of all.filter((t) => t.group !== "shallow"))
  cases.append(new Option(target.id + " · " + target.group, target.id));
cases.onchange = () => {
  mode = "guide";
  show(cases.value, Number(gap.value));
};
function show(id: string, requested = 0) {
  cases.value = id;
  const q = all.find((r) => r.id === id)!;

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
  function pick(
    r: typeof initial,
    lower: string = "",
    study?: ReturnType<typeof room> | ReturnType<typeof referenceFit>,
  ) {
    reference.onchange = () => compare(Number(gap.value));
    for (const key of ["transfer", "pipeFaces", "cuts"]) e(key).hidden = false;
    gap.value = String(study ? requested : 0);
    const alt = study && "held" in study ? study : null;
    reference.value = alt ? "family" : "print";
    e("refChoice").hidden = !study;
    const held = alt?.held;
    const why = held?.fail
      ? {
          gap: "The recut loses the requested gap.",
          frame: "The recut hits framing.",
          window: "The recut misses the placement window.",
          unconfirmed: "The recut needs a body check.",
          seating: "The recut cannot seat both ends.",
        }[held.fail]
      : "All three centers stay fixed.";
    e("transfer").textContent = !alt
      ? "Choose Revit tables to test the same cut list."
      : held
        ? "With catalog cuts and rolls, the outlet misses by " +
          f(held.error) +
          "″. " +
          why
        : "No catalog plan met this gap in this search. Testing the Revit dimensions separately.";
    const follow = !study && id === "A05" && r.status === "budget";
    e("follow").hidden = !follow;
    const down = document.getElementById("down") as HTMLSelectElement;
    down.value = lower;
    down.onchange = () => {
      mode = "guide";
      pick(r, down.value);
    };
    const changed = follow && lower !== "";
    const t = { ...r.item.s.end, y: r.item.s.end.y - Number(lower) };
    const item = { ...r.item, s: { ...r.item.s, end: t } };
    const job = { ...baseline(t), deck: { x: 36, diameter: 2.625 } };
    const wall = trial(job, 36);
    const next = changed ? shoulder(item) : null;
    e("changed").textContent = next
      ? (Number(lower) > 0 ? "Changed terminal. " : "Same terminal. ") +
        (next.p
          ? "Tightest modeled gap " +
            f(Math.min(next.p.clearance.margin, next.p.check.margin)) +
            "″. Verify the actual profiles."
          : "The closer elbow bodies require at least 3.5″ and 3.75″ between centers.") +
        " Counts below keep the original work limit."
      : "";

    const grid = mode === "guide" ? null : findReturn(item, +mode);
    const p = study ? study.p : next ? next.p : grid ? grid.p : r.p;
    if (
      p &&
      (p.check.starts[0].distanceTo(wall.f.drop.a) > 1e-8 ||
        p.check.ends[3].distanceTo(wall.f.target) > 1e-8 ||
        p.check.axes[3].distanceTo(wall.f.axis) > 1e-9)
    )
      throw Error("Display terminals differ from recovered cut list");
    const state = study
      ? p
        ? "witness"
        : study.kind === "excluded"
          ? "excluded"
          : "budget"
      : next
        ? next.status
        : p
          ? "witness"
          : grid
            ? "sample"
            : r.status;
    const outcome = study
      ? {
          kept: "Original cuts work",
          recut: "Recut · centers held",
          same: "New cuts · same order",
          changed: "Different order fits",
          excluded: "Gap excluded in 27 orders",
          unfinished: "Some orders still open",
        }[study.kind]
      : state === "witness"
        ? "Route recovered"
        : state === "sample"
          ? "No sampled route"
          : state === "excluded"
            ? "Order excluded"
            : state === "budget"
              ? "Work limit reached"
              : "Order still open";
    const explanation = study
      ? study.p
        ? "Started with " +
          title(alt?.printed?.s.turns ?? q.s.turns) +
          ". " +
          study.tested.length +
          " orders rechecked."
        : alt
          ? "Revit trial only. Same endpoints and placement window."
          : "The original route still works without this gap. Same endpoints and placement window."
      : next
        ? next.proof.boxes +
          " intervals · " +
          (Number(lower) > 0
            ? "Changed end, " + lower + "″ lower."
            : "Original end, trial bodies included.")
        : grid
          ? p
            ? "A sampled roll clears the frame."
            : "This spacing alone cannot rule out a route."
          : r.proof.boxes + " intervals · " + r.probes + " midpoint trials.";
    e("target").innerHTML =
      "<b>" +
      (alt ? "Revit · " : "") +
      (study && !p ? "Original · " : "") +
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
    e("readout").textContent =
      id +
      (Number(lower) > 0 ? " · " + lower + "″ lower" : "") +
      " · " +
      outcome;
    e("pipeFaces").textContent =
      (study
        ? "Original catalog minimum " + f(visible(study.original)) + "″. "
        : "") +
      (p
        ? "Visible pipe " +
          f(p.build.cuts[1] - 1.5) +
          "″ and " +
          f(p.build.cuts[2] - 1.5) +
          "″."
        : study
          ? "Required on both " + requested + "″."
          : "Try a minimum on the original case.");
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
      a.download =
        "return-" + id + (Number(lower) > 0 ? "-lower-" + lower : "") + ".json";
      a.href = URL.createObjectURL(
        new Blob(
          [
            JSON.stringify(
              {
                ...item,
                s: p.s,
                mode: study ? "exposed" : next ? "body" : mode,
                ...(study
                  ? { minimumExposed: requested, originalOrder: q.s.turns }
                  : {}),
                lowerBy: Number(lower),
                build: p.build,
                scope: alt
                  ? "Synthetic Revit table three-bend geometry only."
                  : "Synthetic printed three-bend geometry only.",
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
    const normal = e("readout").textContent;
    const label = e("target").innerHTML;
    const message = e("pipeFaces").textContent;
    let shown: PlacedElbows | null = p;
    const selection: Challenge = {
      ...q,
      s: { ...q.s, source: alt ? "family" : "print" },
    };
    const targetGap = study?.kind === "excluded" ? requested : 0;
    gapPanel(
      { ...q, s: { ...q.s, source: alt ? "family" : "print" } },
      study?.kind === "excluded" ? requested : 0,
      (preview) => {
        shown = preview ?? p;
        e("readout").textContent = preview
          ? id + " · Smaller gap only"
          : normal;
        e("target").innerHTML = label;
        if (preview)
          e("target").querySelector("b")!.textContent =
            "Preview · " + title(preview.s.turns);
        e("pipeFaces").textContent = preview
          ? "Preview only. Exposed " +
            f(preview.build.cuts[1] - 1.5) +
            "″ and " +
            f(preview.build.cuts[2] - 1.5) +
            "″. The " +
            requested +
            "″ request still fails."
          : message;
        draw();
      },
    );
    const baseResult = e("result").innerHTML,
      baseState = e("result").dataset.state;
    fourthPanel(selection, targetGap, (option) => {
      shown = option ?? p;
      e("target").innerHTML = label;
      e("readout").textContent = option ? id + " · Four elbows fit" : normal;
      e("pipeFaces").textContent = option
        ? (requested === 0.25 ? "Full ¼″ request. " : "Full ⅛″ request. ") +
          (q.gate ? "Same second-center window." : "Both terminal frames held.")
        : message;
      e("result").innerHTML = option
        ? "<strong>Four elbows fit</strong>All 27 three-elbow orders remain excluded."
        : baseResult;
      e("result").dataset.state = option ? "witness" : baseState;
      e("save").hidden = !!option;
      if (option)
        e("target").querySelector("b")!.textContent =
          "Revit · " + title(option.s.turns);
      draw();
    });
    e("save").hidden = false;
    heightPanel(
      q,
      !!study && requested === 0.25,
      (site, frame, option) => {
        draw = () =>
          stage.draw(
            site,
            frame,
            view,
            wood,
            tags,
            "outlet",
            option ?? undefined,
            undefined,
            undefined,
            option ? undefined : "Range unavailable",
          );
        draw();
      },
      () => compare(0.25),
    );
    draw = () =>
      stage.draw(
        job,
        wall,
        view,
        wood,
        tags,
        "outlet",
        shown ?? undefined,
        undefined,
        undefined,
        shown ? undefined : outcome,
      );
    buttons("[data-mode]").forEach((b) => {
      press(b, !study && !changed && b.dataset.mode === mode);
      b.onclick = () => {
        mode = b.dataset.mode!;
        pick(r);
      };
    });
    buttons("#orders button").forEach((b, i) =>
      press(b, (!study || !!p) && rows[i] === r),
    );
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
  function compare(value: number) {
    requested = value;
    mode = "guide";
    if (!value) {
      pick(initial);
      return;
    }
    const t =
      reference.value === "family" ? referenceFit(q, value) : room(q, value);
    const selected = t.p
      ? rows.find((row) => row.item.s.turns.join() === t.p!.s.turns.join())!
      : initial;
    pick(selected, "", t);
  }
  reference.onchange = () => compare(Number(gap.value));
  gap.onchange = () => compare(Number(gap.value));
  if (requested) {
    compare(requested);
    return;
  }
  const stop = rows.find((r) => r.status === "budget");
  if (
    stop &&
    id === "A05" &&
    new URLSearchParams(location.search).get("check") === "body"
  ) {
    mode = "guide";
    pick(stop, "0");
  } else pick(initial);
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
