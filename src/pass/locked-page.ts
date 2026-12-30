import { heightMarks, surveyRun } from "./run-survey";
import { comparisonPacket } from "./locked-replay";
import { stayLevel } from "./run-stops";
import { ventSite } from "./vent-choice";
import { challenges, comparePins, reopenLocked } from "./locked-replay";
import "../bay/style.css";
import "../bay/tags.css";
import "./share.css";
import "./locked.css";
import { locked, lockedPacket, type Setup, type LockRow } from "./locked";
import { tandemScene, type Camera } from "./tandem-scene";
const e = (id: string) => document.getElementById(id) as HTMLInputElement;
const view = tandemScene(e("space"), focus);
let camera: Camera = "bridge",
  wood = true,
  tags = true;
const s: Setup = { depth: 1.625, between: true, locks: {} };
let m = locked(s),
  chosen = m.original!;
const fmt = (n: number) =>
  (Math.abs(n) < 1e-8 && n !== 0 ? n.toExponential(2) : +n.toFixed(8)) + "″";
function focus(c: Camera) {
  camera = c;
  draw(true);
}
function draw(move: boolean) {
  view.draw(
    chosen.q,
    camera,
    wood,
    tags,
    move,
    undefined,
    chosen.d,
    chosen.over,
    undefined,
    undefined,
    s.locks.vent ? "Held vent" : "Vent A",
  );
  document
    .querySelectorAll<HTMLElement>("[data-view]")
    .forEach((b) =>
      b.setAttribute("aria-pressed", String(b.dataset.view === camera)),
    );
  for (const [k, v] of Object.entries({ wood, tags }))
    e(k).setAttribute("aria-pressed", String(v));
}
const names = [
  "3 bends · left 3/64″",
  "3 bends · left 1/32″",
  "4 bends · left",
  "4 bends · right",
  "6 bends · center",
];
const cards = new Map<LockRow, HTMLButtonElement>();
let sameHeight:
  { key: string; level: ReturnType<typeof stayLevel> } | undefined;
function choose(r: LockRow) {
  chosen = r;
  const ok = r.status === "pass";
  const near = r.status === "allowance";
  const msg = ok ? "Both clear" : near ? "Allowance short" : "Crossing blocked";
  const limit = Math.min(r.clearance, r.reserve);
  e("readout").textContent = msg + " · " + names[r.index];
  e("save").disabled = !ok;
  e("method").disabled = !!s.locks.vent;
  e("grade").disabled = !!s.locks.vent;
  const head = r.q.row.fixed;
  const change = e("shift");
  change.hidden = head.pitch === 0.25 || !!sameHeight;
  const pane = e("runDetail");
  pane.hidden = !sameHeight;
  e("turnWye").setAttribute("aria-pressed", String(!!sameHeight));
  if (sameHeight) {
    const { level: t, key } = sameHeight;
    const why =
      t.status === "pass"
        ? "Full allowance at the original height."
        : t.status === "allowance"
          ? "Clears wood. Full allowance excluded at this height."
          : t.status === "excluded"
            ? "No physical fit at this height in the tested family."
            : "Grade search incomplete.";
    pane.innerHTML =
      "<strong>" +
      key +
      " · " +
      why +
      "</strong><p>Both stack stops stay put. The wye turns " +
      t.angle.toFixed(5) +
      "° and the side stop moves " +
      fmt(t.move) +
      ".</p><p>Vent cut " +
      fmt(t.base.cut) +
      " → " +
      fmt(t.pick.cut) +
      ". Rise " +
      fmt(t.config.pitch ?? 0.25) +
      " per foot. B stays pinned.</p><p>Only the original fitting order and ¼″–0.26″/ft. A turn requires a loose wye. Changing settings leaves this comparison.</p>";
  }
  if (sameHeight) {
    const original = sameHeight.level.s;
    const btn = document.createElement("button");
    btn.id = "checkReading";
    btn.textContent = "Test measurement error";
    pane.append(btn);
    btn.onclick = () => {
      const table = document.createElement("div");
      table.id = "errors";
      table.setAttribute("role", "status");
      const answers = [0, 1 / 32, 1 / 16].map((gain) =>
        surveyRun(original, gain),
      );
      table.innerHTML =
        "<strong>One layout for all readings</strong><p>Allow 1/32″ less rear space and up to 1/64″ radial error at each stud hole. Keep the same stack height and drop B.</p>" +
        answers
          .map((a, i) => {
            const label = {
              pass: "Full allowance",
              allowance: "Wood clears only",
              excluded: "No guarantee",
              unfinished: "Unfinished",
            }[a.status];
            const proof = a.proof;
            const evidence = proof
              ? "A cut " +
                fmt(proof.cut) +
                " · " +
                fmt(proof.pitch) +
                " per foot. Worst wood gap " +
                fmt(proof.gap) +
                "."
              : "";
            return (
              '<div class="stress" data-status="' +
              a.status +
              '"><b>' +
              ["As drawn", "+ 1/32″ depth", "+ 1/16″ depth"][i] +
              "</b><strong>" +
              label +
              "</strong></div>" +
              (proof ? "<p>" + evidence + "</p>" : "")
            );
          })
          .join("") +
        (answers[2].shapeOnly
          ? "<p>Extra depth alone cannot restore full allowance through these stud holes at this stack height.</p>"
          : "") +
        "<p>Each row can use a different vent and offset. No guarantee means this family cannot cover every reading with one layout. The 3D view and download still show the nominal selection.</p>";
      const move = document.createElement("button");
      move.id = "marksHeight";
      move.textContent = "Try a loose wye on 1/64″ marks";
      move.onclick = () => {
        const m = heightMarks(original);
        const detail = document.createElement("div");
        detail.id = "marked";
        const state =
          m.status === "nearest"
            ? "Nearest passing height mark"
            : m.status === "excluded"
              ? "No passing mark"
              : m.found.length
                ? "Closer marks unresolved"
                : "Search incomplete";
        detail.innerHTML =
          "<strong>" +
          state +
          "</strong><p>At +1/16″ depth with the same reading errors and drop B.</p>" +
          m.found
            .map(({ shift, study }) => {
              const w = study.proof!;
              const action =
                shift === 0
                  ? "Keep height"
                  : (shift > 0 ? "Raise" : "Lower") +
                    " " +
                    Math.abs(shift) * 64 +
                    "/64″";
              return (
                "<b>" +
                action +
                "</b><p>Vent cut " +
                fmt(w.cut) +
                " · " +
                fmt(w.pitch) +
                " per foot. Spare stud allowance " +
                fmt(w.reserve) +
                " radially. B to vent " +
                fmt(w.row.over.clearance) +
                ".</p>"
              );
            })
            .join("") +
          "<p>" +
          m.tried.length +
          " marks checked within ±1/16″. Both run stops move with the wye. Intermediate heights remain open. Nominal drawing and download unchanged.</p>";
        move.replaceWith(detail);
      };
      table.append(move);
      btn.replaceWith(table);
    };
  }
  if (!change.hidden) {
    const reference = ventSite(s.depth).trial(r.cut, 0).q.row.fixed.fitting!;
    const next = head.fitting!;
    const rise = next.join.y - reference.join.y;
    const move = next.branchStop.distanceTo(reference.branchStop);
    const rotate = (next.branch.angleTo(reference.branch) * 180) / Math.PI;
    change.textContent =
      "At the same cut, compared with ¼″/ft, the stack wye rises " +
      fmt(rise) +
      " and the side stop moves " +
      fmt(move) +
      ". Branch turns " +
      rotate.toFixed(4) +
      "°. Requires a loose connection.";
  }
  cards.forEach((button, row) =>
    button.setAttribute("aria-pressed", String(r === row)),
  );
  for (const k of ["vent", "drop"] as const) {
    const fixed = !!s.locks[k];
    e(k).textContent =
      (fixed ? "Release " : "Pin ") + (k === "vent" ? "vent A" : "drop B");
    e(k).setAttribute("aria-pressed", String(fixed));
    e(k).disabled = !fixed && !ok;
  }
  const line = (k: string, n: number) =>
    '<div class="row"><span>' +
    k +
    '</span><b class="' +
    (n < 0 ? "low" : "") +
    '">' +
    fmt(n) +
    "</b></div>";
  const info = ok
    ? limit < 0.001
      ? "Less than 0.001″ of modeled margin. Check actual dimensions."
      : "Nominal fit in this example."
    : near
      ? "The pipe clears wood. The requested extra diameter misses by " +
        fmt(-2 * r.reserve) +
        "."
      : "This offset needs " + fmt(r.short) + " more depth. The pipes overlap.";
  e("inspect").innerHTML =
    "<strong>" +
    msg +
    "</strong><p>" +
    info +
    "</p>" +
    line("A rise per foot", head.pitch) +
    line("A connector cut", r.cut) +
    line("B plumb cut", r.d.starts[0].distanceTo(r.d.ends[0])) +
    line("Pipe to wood", r.q.row.physical.gap) +
    line("Extra radial allowance", r.reserve) +
    line("B to vent", r.over.clearance) +
    line("B to deck", r.d.check.deckGap) +
    line("B to wall or stud", Math.min(r.over.wall, r.over.edge)) +
    "<p>B below the plate · " +
    r.d.parts.join(" → ") +
    "</p>";
  const pins = s.locks;
  const pair = (p: number[][], name: string) =>
    "<b>" +
    name +
    "</b><p>" +
    p.map((v) => v.map((x) => +x.toFixed(6)).join(", ")).join("<br>") +
    "</p>";
  e("endpoints").innerHTML =
    pair(r.pins.vent.ends, pins.vent ? "Pinned vent" : "Loose vent") +
    pair(r.pins.drop, pins.drop ? "Pinned drop" : "Loose drop");
  draw(false);
}
function display(r: LockRow) {
  const groups = [
    ["Clear", m.full],
    ["Allowance short", m.near],
    ["Blocked", m.clashes],
  ] as const;
  const title = m.full.length
    ? m.full.length + " clear " + (m.full.length === 1 ? "option" : "options")
    : m.near.length
      ? "Only allowance exceptions"
      : "No fit in this menu";
  const extra = s.locks.vent
    ? "Vent held at both ends."
    : !s.between
      ? "Only the 17 marks checked."
      : m.cuts.length > 17
        ? "Added a cut between marks."
        : m.coverage === "excluded"
          ? "No full allowance in this cut range for the trial crossing."
          : "Checked marks and the cut range.";
  e("outcome").innerHTML =
    "<strong>" +
    title +
    "</strong><p>" +
    extra +
    (s.locks.drop ? " Drop B held." : "") +
    "</p>";
  e("outcome").dataset.state = m.full.length
    ? "good"
    : m.near.length
      ? "near"
      : "blocked";
  const allowance = m.allowance;
  const panel = e("loss");
  e("lossButton").hidden =
    !!allowance || !m.near.length || m.coverage !== "excluded";
  panel.hidden = !allowance;
  panel.replaceChildren();
  if (allowance) {
    const { low, high, cut } = allowance;
    const lower = (v: number) => fmt(Math.floor(v * 1e6) / 1e6);
    const upper = (v: number) => fmt(Math.ceil(v * 1e6) / 1e6);
    if (
      low !== null &&
      high !== null &&
      m.options.some((r) => r.cut === cut && r.status === "allowance")
    ) {
      panel.innerHTML = `<strong>Keep ${lower(low)} of ⅛″</strong>
       <meter min="0" max="0.125" value="${low}" aria-label="Extra pipe diameter retained"></meter>
       <p>Best extra diameter at the stud holes is between ${lower(low)} and ${upper(high)}. A ${fmt(cut!)} connector works at the lower bound. That leaves ${lower(0.125 - high)} to ${upper(0.125 - low)} short.</p>
       <p>Fixed holes and pipe sizes. Only the extra allowance changes. This remains an exception.</p>`;
    } else
      panel.textContent =
        "Could not verify the extra diameter for this selection.";
  }
  const root = e("choices");
  cards.clear();
  root.replaceChildren();
  for (const [label, rows] of groups) {
    if (!rows.length) continue;
    const container = document.createElement("div");
    container.className = "group";
    const heading = document.createElement("b");
    heading.textContent = label + " · " + rows.length;
    container.append(heading);
    rows.forEach((option) => {
      const b = document.createElement("button");
      b.dataset.choice = option.id;
      b.dataset.state = option.status;
      b.title =
        names[option.index] +
        " · " +
        option.turn +
        " · A cut " +
        fmt(option.cut);
      b.textContent =
        ["3a", "3b", "4L", "4R", "6"][option.index] +
        (option.turn === "rolled" ? " roll" : " back");
      b.setAttribute("aria-label", b.title + " · " + label);
      b.onclick = () => choose(option);
      container.append(b);
      cards.set(option, b);
    });
    if (rows !== m.full && !rows.includes(r)) {
      const detail = document.createElement("details");
      const summary = document.createElement("summary");
      summary.textContent = heading.textContent;
      heading.remove();
      detail.append(summary, container);
      root.append(detail);
    } else root.append(container);
  }
  const key = document.createElement("small");
  key.textContent =
    "Bends below plate · 3a shifts left 3/64″, 3b 1/32″. L and R turn left or right. Above, roll to the side or go straight back.";
  root.append(key);
  if (!cards.has(r)) {
    const b = document.createElement("button");
    b.textContent = "Selected route · " + fmt(r.cut) + " cut";
    b.onclick = () => choose(r);
    root.append(b);
    cards.set(r, b);
  }
  choose(r);
}
function refresh(same = false) {
  sameHeight = undefined;
  e("opened").hidden = true;
  markStep(-1);
  s.depth = +e("depth").value;
  const pitch = +e("grade").value;
  if (pitch === 0.25) delete s.pitch;
  else s.pitch = pitch;
  s.between = e("method").value === "solve";
  m = locked(s);
  const prior =
    same &&
    chosen.status === "pass" &&
    m.options.find((o) => o.id === chosen.id);
  display(prior || m.pick);
}
e("vent").onclick = () => {
  if (s.locks.vent) delete s.locks.vent;
  else s.locks.vent = chosen.pins.vent;
  refresh(true);
};
e("drop").onclick = () => {
  if (s.locks.drop) delete s.locks.drop;
  else s.locks.drop = chosen.pins.drop;
  refresh(true);
};
e("lossButton").onclick = () => {
  m = locked(s, true);
  const improved = m.options.find(
    (r) =>
      r.cut === m.allowance?.cut &&
      r.index === chosen.index &&
      r.turn === "rolled" &&
      r.status === "allowance",
  );
  display(improved ?? m.pick);
};
e("grade").onchange =
  e("depth").onchange =
  e("method").onchange =
    () => refresh();
document
  .querySelectorAll<HTMLElement>("[data-view]")
  .forEach((b) => (b.onclick = () => focus(b.dataset.view as Camera)));
e("wood").onclick = () => {
  wood = !wood;
  draw(false);
};
e("tags").onclick = () => {
  tags = !tags;
  draw(false);
};
e("plus").onclick = () => view.zoom(1.25);
e("minus").onclick = () => view.zoom(0.8);
e("save").onclick = () => {
  if (e("save").disabled) return;
  const packet =
    sameHeight && sameHeight.level.pick.id === chosen.id
      ? comparisonPacket(sameHeight.key)
      : lockedPacket(s, chosen.id);
  const a = document.createElement("a");
  a.download = "reach-locked.json";
  a.href = URL.createObjectURL(
    new Blob([JSON.stringify(packet, null, 2)], { type: "application/json" }),
  );
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};
const examples = e("challenge") as unknown as HTMLSelectElement;
const depth = e("depth") as unknown as HTMLSelectElement;
const picks: Record<string, string> = {
  "P02-2": "Between marks",
  "P03-4": "Survey error",
  "P10-3": "Wood only",
  "P01-4": "Blocked",
  "P02-1": "Both held",
};
const group = document.createElement("optgroup");
group.label = "Try a comparison";
for (const [id, title] of Object.entries(picks))
  group.append(new Option(title + " · " + id, id));
examples.append(group);
const rest = document.createElement("optgroup");
rest.label = "Other frozen cases";
for (const p of challenges)
  if (!picks[p.id]) rest.append(new Option(p.id + " · " + fmt(p.depth), p.id));
examples.append(rest);
function markStep(i: number) {
  e("steps")
    .querySelectorAll("button")
    .forEach((b, j) => b.setAttribute("aria-pressed", String(i === j)));
}
function restore(
  setup: Setup,
  result: ReturnType<typeof locked>,
  r: LockRow,
  active?: typeof sameHeight,
) {
  sameHeight = active;
  s.depth = setup.depth;
  if (setup.pitch === undefined) delete s.pitch;
  else s.pitch = setup.pitch;
  const selector = e("grade") as unknown as HTMLSelectElement;
  selector.querySelector("[data-level]")?.remove();
  if (s.pitch !== undefined && ![0.25, 0.255, 0.26].includes(s.pitch)) {
    const opt = new Option(fmt(s.pitch) + " · solved", String(s.pitch));
    opt.dataset.level = "";
    selector.append(opt);
  }
  selector.value = String(s.pitch ?? 0.25);
  s.between = setup.between;
  s.locks = structuredClone(setup.locks);
  m = result;
  depth.querySelector("[data-trial]")?.remove();
  if (!Array.from(depth.options).some((o) => +o.value === s.depth)) {
    const opt = new Option(fmt(s.depth), String(s.depth));
    opt.dataset.trial = "";
    depth.append(opt);
  }
  depth.value = String(s.depth);
  e("method").value = s.between ? "solve" : "marks";
  display(r);
}
function challenge() {
  const id = examples.value;
  examples.querySelector("[data-opened]")?.remove();
  e("opened").hidden = true;
  e("compare").hidden = !id;
  e("steps").replaceChildren();
  if (!id) {
    const setup = { depth: 1.625, between: true, locks: {} };
    const result = locked(setup);
    restore(setup, result, result.original!);
    return;
  }
  const rows = comparePins(id);
  e("note").textContent =
    "Same drop B at " +
    fmt(rows[0].s.depth) +
    " extra depth. Each step reloads that wall at ¼″/ft.";
  rows.forEach(({ s: setup, result }, i) => {
    const b = document.createElement("button");
    b.dataset.step = String(i);
    b.dataset.state = result.pick.status;
    b.textContent = ["Both held", "Free A · 17 marks", "Free A · finer"][i];
    const label = document.createElement("b");
    label.textContent = {
      pass: "Clear",
      allowance: "Allowance short",
      clash: "Blocked",
    }[result.pick.status];
    b.append(label);
    b.onclick = () => {
      restore(setup, result, result.pick);
      markStep(i);
      e("opened").hidden = true;
    };
    e("steps").append(b);
  });
  e("turnWye").onclick = () => {
    const level = stayLevel(rows[0].s);
    restore(level.config, level.result, level.pick, { key: id, level });
    markStep(-1);
    e("opened").hidden = true;
  };
  e("steps").querySelector("button")!.click();
}
examples.onchange = challenge;
const input = e("input");
e("open").onclick = () => input.click();
input.onchange = async () => {
  const file = input.files?.[0];
  if (!file) return;
  input.value = "";
  const notice = e("opened");
  try {
    if (file.size > 262144) throw Error("File too large");
    const saved = reopenLocked(await file.text());
    examples.querySelector("[data-opened]")?.remove();
    const opened = new Option("Reopened layout", "saved");
    opened.dataset.opened = "";
    opened.disabled = true;
    examples.prepend(opened);
    examples.value = "saved";
    e("steps").replaceChildren();
    e("compare").hidden = true;
    restore(
      saved.s,
      saved.result,
      saved.chosen,
      saved.level && saved.key
        ? { key: saved.key, level: saved.level }
        : undefined,
    );
    notice.textContent =
      "Layout verified. The selected route and its pins match.";
    notice.dataset.state = "ok";
  } catch {
    notice.textContent =
      "This file does not match a clear layout from this viewer. Current selection kept.";
    notice.dataset.state = "error";
  }
  notice.hidden = false;
};
const query = new URLSearchParams(location.search).get("case");
if (query && challenges.some((c) => c.id === query)) {
  examples.value = query;
  challenge();
} else display(chosen);
focus(camera);
