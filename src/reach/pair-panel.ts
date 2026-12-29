import { markedPairs } from "./marks";
import { boundRolls } from "./pair-bounds";
import { pairAt, pairMap } from "./pair-map";
import type { Session } from "./session";
import type { Target } from "./model";
import type { Span } from "./segment";

export const pairPanel = `
<div id="pairPanel" hidden>
 <div class="row"><label for="gridStep">First roll step</label>
 <select id="gridStep"><option>15</option><option selected>2</option><option>1</option><option>0.25</option></select>°</div>
 <div class="row"><label for="markStep">Elbow marks</label>
 <select id="markStep"><option value="0">Off</option><option value="1">1°</option><option value="5">5°</option><option value="15">15°</option></select></div>
 <div id="markPanel" hidden><small id="markCount"></small>
 <select id="markPairs" aria-label="Marked roll pair"></select>
 <button id="tryMarks">Try these marks</button></div>
 <button id="boundRolls" aria-pressed="false">Check between rows</button>
 <div id="boundPanel" hidden>
 <div id="rollWidths" role="status"></div>
 <svg id="rollStrip" viewBox="0 0 336 34" role="img" aria-label="First roll ranges"></svg>
 <button id="useBound">Try recovered row</button>
 </div>
 <small id="pairCoverage"></small>
 <svg id="rollChart" role="img" viewBox="0 0 336 164" aria-label="First roll horizontally, allowed second roll vertically"></svg>
 <div class="row"><label for="firstTrial">First roll (°)</label><input type="number" id="firstTrial" min="-180" max="180" step="any"></div>
 <div class="row presets"><button id="recoverPair">Recovered pair</button><button id="nearestRow">Nearest row</button></div>
</div>`;

const el = (id: string) => document.getElementById(id)!;
const first = () => el("firstTrial") as HTMLInputElement;
type Chart = ReturnType<typeof pairMap>;
let cached: { key: string; chart: Chart } | undefined;
let roll: number | undefined;
let bounding = false;
const markStep = () => Number((el("markStep") as HTMLSelectElement).value);
const choicesList = () => el("markPairs") as HTMLSelectElement;
let marks: { key: string; report: ReturnType<typeof markedPairs> } | undefined;
function showMarks(
  key: string,
  s: Session,
  t: Target,
  position: number,
  direction: number,
) {
  const step = markStep();
  el("markPanel").hidden = !step;
  if (!step) return;
  key += ":" + step;
  if (key === marks?.key) return;
  const report = markedPairs(s, t, position, direction, step);
  marks = { key, report };
  const n = report.count;
  const fmt = (v: number) => Number(v.toFixed(4));
  el("markCount").textContent = report.lastHeld
    ? "Both joints held."
    : (report.firstHeld ? "First roll held. " : "") +
      (n
        ? n +
          " marked " +
          (n === 1 ? "fit" : "fits") +
          ". " +
          (n > 6 ? "Top six. " : "") +
          "Sorted by the larger share of either limit used."
        : "No fit on these marks. Finer angles may work.");
  const list = choicesList();
  list.replaceChildren(
    ...report.choices.map(
      (c) =>
        new Option(
          fmt(c.roll) +
            "° / " +
            fmt(c.turn) +
            "° · " +
            fmt(c.distance) +
            "″ / " +
            fmt(c.degrees) +
            "°",
        ),
    ),
  );
  list.hidden = el("tryMarks").hidden = !n;
}
type Bounds = ReturnType<typeof boundRolls>;
let bounded: { key: string; result: Bounds } | undefined;
function showBounds(r: Bounds, refresh: (index: number) => void) {
  const fmt = (n: number) => Number(n.toFixed(5)) + "°";
  el("rollWidths").textContent =
    "Teal fits " +
    fmt(r.widths.covered) +
    " · gray excluded " +
    fmt(r.widths.excluded) +
    " · amber unresolved " +
    fmt(r.widths.unresolved) +
    ". " +
    r.tested +
    " / " +
    r.budget +
    " checks, " +
    fmt(r.resolution) +
    " resolution.";
  const strip = el("rollStrip");
  const open = r.bands.filter((b) => b.state !== "excluded");
  const a = open[0]?.span[0] ?? -180,
    b = open.at(-1)?.span[1] ?? 180;
  const pad = Math.max(0.001, (b - a) * 0.08);
  const left = Math.max(-180, a - pad),
    right = Math.min(180, b + pad);
  const x = (n: number) => (336 * (n - left)) / (right - left);
  const colors = {
    covered: "#008579",
    excluded: "#bbc9d4",
    unresolved: "#ecab43",
  };
  strip.onclick = (e) => {
    const rect = strip.getBoundingClientRect();
    roll =
      left +
      Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width)) *
        (right - left);
    refresh(0);
  };
  strip.innerHTML =
    r.bands
      .filter((k) => k.span[0] < right && k.span[1] > left)
      .map((k) => {
        const start = Math.max(0, x(k.span[0])),
          end = Math.min(336, x(k.span[1]));
        return `<rect x="${start}" y="4" width="${end - start}" height="11" fill="${colors[k.state]}"><title>${fmt(k.span[0])} to ${fmt(k.span[1])} · ${k.state}</title></rect>`;
      })
      .join("") +
    `<text y="30">${fmt(left)}</text><text x="336" y="30" text-anchor="end">${fmt(right)}</text>`;
  (el("useBound") as HTMLButtonElement).disabled = !r.candidate;
  el("useBound").textContent = r.candidate
    ? "Try " + fmt(r.candidate.roll)
    : "No midpoint fit";
}

export function resetRow() {
  bounding = false;
  roll = undefined;
}
export function rowAngle() {
  return first().valueAsNumber;
}
export function wirePair(refresh: (index: number, turn?: number) => void) {
  const select = (value?: number, index = 0) => {
    roll = value;
    refresh(index);
  };
  el("markStep").onchange = () => select(roll);
  el("tryMarks").onclick = () => {
    const m = marks?.report.choices[choicesList().selectedIndex];
    if (!m) return;
    roll = m.roll;
    refresh(m.rank - 1, m.turn);
  };
  el("boundRolls").onclick = () => {
    bounding = !bounding;
    select();
  };
  el("useBound").onclick = () => select(bounded?.result.candidate?.roll);
  el("recoverPair").onclick = () => select();
  el("nearestRow").onclick = () => {
    const rows = cached?.chart.rows;
    if (!rows?.length) return;
    const x = rowAngle();
    select(
      rows.reduce((best, r) =>
        Math.abs(r.roll - x) < Math.abs(best.roll - x) ? r : best,
      ).roll,
    );
  };
  first().oninput = () => select(rowAngle());
  el("gridStep").onchange = () => select();
}

function scale(values: number[], lo: number, hi: number) {
  const a = Math.min(...values),
    b = Math.max(...values);
  const pad = Math.max(0.0001, (b - a) * 0.09);
  const left = Math.max(-180, a - pad),
    right = Math.min(180, b + pad);
  return {
    left,
    right,
    at: (n: number) => lo + ((hi - lo) * (n - left)) / (right - left),
  };
}
function plot(
  chart: Chart,
  firstRoll: number,
  spans: Span[],
  refresh: (index: number) => void,
) {
  const svg = el("rollChart");
  const rows = chart.rows.filter((r) => r.roll !== firstRoll);
  if (spans.length) rows.push({ roll: firstRoll, spans });
  svg.toggleAttribute("hidden", !rows.length);
  if (!rows.length) return;
  const X = scale(
    rows.map((r) => r.roll),
    57,
    321,
  );
  const Y = scale(
    rows.flatMap((r) => r.spans.flat()),
    129,
    16,
  );
  const tick = (v: number) => Number(v.toFixed(4)) + "°";
  const point = (x: number, y: number, text: string, anchor = "middle") =>
    `<text x="${x}" y="${y}" text-anchor="${anchor}">${text}</text>`;
  let content =
    '<rect x="57" y="16" width="264" height="113" fill="#fff" rx="5"/>';
  for (let i = 0; i < 5; i++) {
    const y = 16 + (113 * i) / 4;
    content += `<path d="M57 ${y} H321" stroke="#dfebf2"/>`;
  }
  content +=
    point(53, 20, tick(Y.right), "end") +
    point(53, 129, tick(Y.left), "end") +
    point(56, 146, tick(X.left), "start") +
    point(321, 146, tick(X.right), "end") +
    point(189, 157, "First roll →") +
    point(53, 72, "2nd ↑", "end");
  for (const r of rows) {
    const x = X.at(r.roll);
    const active = firstRoll === r.roll;
    for (const [a, b] of r.spans) {
      content += `<line x1="${x}" y1="${Y.at(a)}" x2="${x}" y2="${Y.at(b)}" stroke="${active ? "#633fbb" : "#06998e"}" stroke-width="${active ? 4 : 2}" stroke-linecap="round"/>`;
    }
  }
  if (chart.exact)
    content += `<circle cx="${X.at(chart.exact.roll)}" cy="${Y.at(chart.exact.turn)}" r="4.6" fill="#ed7620" stroke="white" stroke-width="1.6"/>`;
  svg.innerHTML = content;
  svg.onclick = (e) => {
    const rect = svg.getBoundingClientRect();
    const x = ((e.clientX - rect.left) * 336) / rect.width,
      y = ((e.clientY - rect.top) * 164) / rect.height;
    let min = Infinity,
      index = 0;
    for (const row of rows)
      row.spans.forEach(([a, b], i) => {
        const d = Math.hypot(
          X.at(row.roll) - x,
          Math.max(0, Y.at(b) - y, y - Y.at(a)),
        );
        if (d < min) {
          min = d;
          roll = row.roll;
          index = i;
        }
      });
    refresh(index);
  };
}

export function drawPair(
  s: Session,
  t: Target,
  position: number,
  direction: number,
  refresh: (index: number) => void,
) {
  const step = Number((el("gridStep") as HTMLSelectElement).value);
  const key = JSON.stringify([s, position, direction, step]);
  const chart =
    key === cached?.key
      ? cached.chart
      : pairMap(s, t, position, direction, step);
  cached = { key, chart };
  showMarks(key, s, t, position, direction);
  const enabled = bounding && !chart.held;
  el("boundRolls").hidden = !!chart.held;
  el("boundRolls").setAttribute("aria-pressed", String(enabled));
  el("boundPanel").hidden = !enabled;
  if (enabled) {
    if (bounded?.key !== key)
      bounded = { key, result: boundRolls(s, t, position, direction) };
    showBounds(bounded.result, refresh);
  }
  const chosen =
    roll ??
    chart.recommended?.roll ??
    (enabled ? bounded?.result.candidate?.roll : undefined) ??
    s.pose.roll;
  if (!Object.is(chosen, rowAngle())) first().value = String(chosen);
  first().disabled = !!chart.held;
  const recover = el("recoverPair") as HTMLButtonElement;
  recover.disabled = !chart.recommended;
  recover.textContent = chart.exact ? "Exact pair" : "Best sampled";
  (el("nearestRow") as HTMLButtonElement).disabled = !chart.rows.length;
  el("pairCoverage").textContent = chart.blocked
    ? "Second elbow held."
    : chart.held
      ? "First roll held. Second roll varies continuously."
      : chart.hits +
        " of " +
        chart.tested +
        " grid rows fit. " +
        (chart.localStep
          ? "Also sampled near the best fit at " +
            Number(chart.localStep.toPrecision(3)) +
            "°. "
          : "") +
        (enabled
          ? "Violet shows selection."
          : "Unsampled rolls unresolved. Violet shows selection.") +
        (chart.exact ? " Orange dot is exact." : "");
  const row =
    Number.isFinite(chosen) && Math.abs(chosen) <= 180
      ? pairAt(s, t, chosen, position, direction)
      : undefined;
  plot(chart, chosen, row?.choices.map((c) => c.span) ?? [], refresh);
  if (!row) throw Error("Enter a first roll within ±180°.");
  return row;
}
