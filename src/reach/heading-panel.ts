import type { Improved } from "./improve";
import type { Refined } from "./refine";
import { wrap } from "./model";
import type { HeadingReport } from "./headings";
import type { Choice } from "./compare";

export const headingPanel = `
<div class="row heading-title" id="rotationRow"><button id="rotateTray" aria-expanded="false">Explore trap rotation</button><select id="angleStep" aria-label="Heading sample spacing"><option value="5">5°</option><option value="1" selected>1°</option><option value=".25">¼°</option></select></div>
<div id="rotation" hidden>
 <small id="coverage" role="status"></small>
 <button id="refine" class="plain">Search between samples</button>
 <details id="rangeDetails" hidden><summary id="rangeSummary"></summary><div id="rangeList"></div></details>
 <div id="manualYaw" hidden>
   <div class="row"><label for="yawValue">Heading (°)</label><input id="yawValue" type="number" step="any" min="-180" max="180"><button id="tryYaw">Try</button></div>
   <small id="yawMiss" role="status"></small>
   <input type="range" id="yawRange" aria-label="Trap heading inside range" step="any" hidden>
   <small id="yawBounds" hidden></small>
   <button id="improve" class="plain">Improve shortest piece</button>
   <small id="gain"></small>
 </div>
 <div id="graphWrap">
  <svg id="yawPlot" viewBox="0 0 340 86" role="img" aria-label="Shortest exposure at each sampled fit by heading"></svg>
  <div class="row legend"><small>● 45° &nbsp; <span>● 22.5°</span></small><small>Higher = longer minimum</small></div>
  <div class="row rank"><button id="prevYaw" aria-label="Previous ranked fit">‹</button><select id="headingList" aria-label="Ranked fits"></select><button id="nextYaw" aria-label="Next ranked fit">›</button></div>
 </div>
</div>`;

export function drawHeadings(
  report: HeadingReport | Refined | Improved,
  selected: Choice | undefined,
  pick: (c: Choice) => void,
  tryYaw: (n: number, angle?: Choice["angle"]) => void,
  optimize: () => void,
) {
  const el = <T extends HTMLElement = HTMLElement>(id: string) =>
    document.getElementById(id) as T;
  const { choices, step, tested } = report;
  el("coverage").textContent =
    step === null
      ? "Heading held by a lock."
      : choices.length +
        " fits · " +
        tested +
        " headings at " +
        step +
        "° plus alignments. Between samples unresolved.";
  const info = "refinement" in report ? report.refinement : null;
  el("refine").hidden = step === null || !!info;
  el("rangeDetails").hidden = !info || step === null;
  if (info && step !== null) {
    el("coverage").textContent =
      choices.length + " tested fits · " + info.examined + " intervals checked";
    el("rangeSummary").textContent =
      "Heading ranges · " +
      info.openDegrees.toFixed(5) +
      "° unresolved across both pairs";
    const rows = el("rangeList");
    rows.replaceChildren();
    for (const b of info.bands) {
      if (b.state === "outside") continue;
      const row = document.createElement("small");
      row.className = b.state;
      row.textContent =
        b.angle +
        "° pair · " +
        b.lo.toFixed(5) +
        "° to " +
        b.hi.toFixed(5) +
        "° · " +
        (b.state === "open" ? "open" : "inside bounds");
      if (b.state === "interior") {
        const jump = document.createElement("button");
        jump.className = "plain";
        jump.textContent = "Try";
        jump.onclick = () => {
          el<HTMLDetailsElement>("rangeDetails").open = false;
          tryYaw((b.lo + b.hi) / 2, b.angle);
        };
        row.append(" ", jump);
      }
      rows.append(row);
    }
  }
  const active = selected?.pose.trap;
  const inside = info?.bands.find(
    (b) =>
      b.state === "interior" &&
      b.angle === selected?.angle &&
      active != null &&
      b.lo <= active &&
      b.hi >= active,
  );
  el("manualYaw").hidden = step === null;
  const yaw = el<HTMLInputElement>("yawValue");
  yaw.value = active == null ? "" : String(+active.toFixed(9));
  el("yawMiss").textContent = "";
  el("tryYaw").onclick = () => tryYaw(yaw.valueAsNumber);
  yaw.onkeydown = (e) => {
    if (e.key === "Enter") tryYaw(yaw.valueAsNumber);
  };
  const range = el<HTMLInputElement>("yawRange");
  range.hidden = el("yawBounds").hidden = !inside;
  if (inside) {
    range.min = String(inside.lo);
    range.max = String(inside.hi);
    range.value = String(active);
    range.oninput = () => tryYaw(range.valueAsNumber, inside.angle);
    el("yawBounds").textContent =
      inside.lo.toFixed(5) +
      "° to " +
      inside.hi.toFixed(5) +
      "° · inside bounds";
  }
  const local = "local" in report ? report.local : null;
  el("improve").hidden =
    !!local || !info?.bands.some((b) => b.state === "interior");
  el("improve").onclick = optimize;
  el("gain").textContent =
    local?.previous != null && local.best != null
      ? "Best tested minimum " +
        local.previous.toFixed(4) +
        "″ → " +
        local.best.toFixed(4) +
        "″ · " +
        local.evaluations +
        " local trials"
      : "";
  el("graphWrap").hidden = !choices.length;
  if (!choices.length) return;
  const list = el<HTMLSelectElement>("headingList");
  const current = choices.findIndex(
    (c) => c.angle === selected?.angle && c.pose.trap === selected?.pose.trap,
  );
  list.replaceChildren(
    ...choices.map(
      (c, i) =>
        new Option(
          "#" +
            (i + 1) +
            " · " +
            +c.pose.trap!.toFixed(5) +
            "° · " +
            c.angle +
            "° pair · " +
            c.margin.toFixed(3) +
            "″ min",
          String(i),
        ),
    ),
  );
  if (current < 0) list.add(new Option("Manual heading", "manual"));
  list.selectedIndex = current < 0 ? choices.length : current;
  list.onchange = () => {
    if (list.selectedIndex < choices.length) pick(choices[list.selectedIndex]);
  };
  el<HTMLButtonElement>("prevYaw").disabled = current <= 0;
  el<HTMLButtonElement>("nextYaw").disabled = current >= choices.length - 1;
  el("prevYaw").onclick = () => pick(choices[current - 1]);
  el("nextYaw").onclick = () => pick(choices[current + 1]);
  // Unwrap at the largest empty arc so fits across ±180° remain neighbors.
  const values = choices.map((c) => c.pose.trap!).sort((a, b) => a - b);
  let start = values[0],
    largest = start + 360 - values.at(-1)!;
  for (let i = 1; i < values.length; i++)
    if (values[i] - values[i - 1] > largest) {
      largest = values[i] - values[i - 1];
      start = values[i];
    }
  const span = 360 - largest;
  const points = choices.map((c) => ({
    x:
      span < 1e-8
        ? 170
        : 19 + (302 * ((c.pose.trap! - start + 360) % 360)) / span,
    y: 60 - (50 * c.margin) / Math.max(choices[0].margin, 0.001),
  }));
  const svg = document.getElementById("yawPlot") as unknown as SVGSVGElement;
  const label = (v: number) => Number(wrap(v).toFixed(3)) + "°";
  svg.innerHTML =
    '<path d="M19 8 V61 H321" fill="none" stroke="#c5d8dc"/>' +
    (span < 1e-8
      ? '<text x="170" text-anchor="middle" y="79">' + label(start) + "</text>"
      : '<text x="3" y="79">' +
        label(start) +
        '</text><text x="170" text-anchor="middle" y="79">Trap heading</text><text x="337" y="79" text-anchor="end">' +
        label(start + span) +
        "</text>") +
    points
      .map(
        ({ x, y }, i) =>
          '<circle cx="' +
          x +
          '" cy="' +
          y +
          '" r="3.3" fill="' +
          (choices[i].angle === 45 ? "#037d76" : "#5f60b5") +
          '"/>',
      )
      .join("") +
    (current < 0
      ? ""
      : '<circle r="6" cx="' +
        points[current].x +
        '" cy="' +
        points[current].y +
        '" fill="none" stroke="#c0500b" stroke-width="2"/>');
  svg.onclick = (e) => {
    const matrix = svg.getScreenCTM();
    if (!matrix) return;
    const hit = new DOMPoint(e.clientX, e.clientY).matrixTransform(
      matrix.inverse(),
    );
    let best = -1,
      dist = 13;
    points.forEach(({ x, y }, i) => {
      const d = Math.hypot(hit.x - x, hit.y - y);
      if (d < dist) {
        best = i;
        dist = d;
      }
    });
    if (best !== -1) pick(choices[best]);
  };
}
