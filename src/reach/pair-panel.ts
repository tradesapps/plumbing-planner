import { pairAt, pairMap } from "./pair-map";
import type { Session } from "./session";
import type { Target } from "./model";
import type { Span } from "./segment";

export const pairPanel = `
<div id="pairPanel" hidden>
 <div class="row"><label for="gridStep">First roll step</label>
 <select id="gridStep"><option>15</option><option selected>2</option><option>1</option><option>0.25</option></select>°</div>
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

export function resetRow() {
  roll = undefined;
}
export function rowAngle() {
  return first().valueAsNumber;
}
export function wirePair(refresh: (index: number) => void) {
  const select = (value?: number, index = 0) => {
    roll = value;
    refresh(index);
  };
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
  const chosen = roll ?? chart.recommended?.roll ?? s.pose.roll;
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
        "Unsampled rolls unresolved. Violet shows selection." +
        (chart.exact ? " Orange dot is exact." : "");
  const row =
    Number.isFinite(chosen) && Math.abs(chosen) <= 180
      ? pairAt(s, t, chosen, position, direction)
      : undefined;
  plot(chart, chosen, row?.choices.map((c) => c.span) ?? [], refresh);
  if (!row) throw Error("Enter a first roll within ±180°.");
  return row;
}
