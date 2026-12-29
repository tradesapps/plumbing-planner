import { fallRow } from "./fall-map";
import type { Session } from "./session";
import type { Span } from "./segment";

export const chartPanel = `<div id="fallChart" hidden>
<div id="fallBounds"></div>
<svg id="gradePlot" role="img" aria-label="First roll across, second roll up. Teal marks allowed pairs." viewBox="0 0 360 208">
  <rect x="37" y="10" width="306" height="164" rx="3" fill="#fff"/>
  <path id="gradeBands" stroke="#74cbbb" stroke-width="2" stroke-linecap="round"/>
  <path stroke="#436872" stroke-dasharray="3 4" d="M37 92H343"/>
  <g fill="#395869" font-size="12" text-anchor="end"><text x="32" y="15">180°</text><text x="32" y="96">0°</text><text x="32" y="174">−180°</text></g>
  <g fill="#395869" font-size="12"><text id="gradeLo" x="37" y="194"/><text x="190" y="194" text-anchor="middle">First roll →</text><text x="343" y="194" id="gradeHi" text-anchor="end"/></g>
  <circle id="gradeDot" r="6" stroke="white" stroke-width="2" fill="#18499b"/>
</svg>
<small id="fallResolution"></small>
<div class="row"><label for="fallFirst">First roll (°)</label><input type="number" id="fallFirst" step="any"></div>
</div>`;
const y = (t: number) => 92 - (t * 82) / 180;

export function gradeChart(
  s: Session,
  minimum: number,
  [lo, hi]: Span,
  pick: (roll: number, turn: number) => void,
) {
  const el = (id: string) => document.getElementById(id)!;
  const plot = el("gradePlot");
  const single = lo === hi;
  const steps = single ? 0 : 180;
  const paths: string[] = [];
  const x = (roll: number) =>
    single ? 190 : 37 + ((roll - lo) / (hi - lo)) * 306;
  for (let j = 0; j <= steps; j++) {
    const roll = j === 0 ? lo : j === steps ? hi : lo + ((hi - lo) * j) / steps;
    for (const [a, b] of fallRow(s, minimum, roll).intervals)
      paths.push("M" + x(roll) + " " + y(a) + "V" + y(b));
  }
  el("gradeBands").setAttribute("d", paths.join(""));
  el("gradeLo").textContent = single ? "" : Number(lo.toFixed(3)) + "°";
  el("gradeHi").textContent = single ? "" : Number(hi.toFixed(3)) + "°";
  el("fallResolution").textContent =
    (single
      ? "One fixed first roll."
      : "181 first rolls drawn. Each selection is solved again.") +
    " Second roll increases upward. Tap to try the nearest allowed second turn.";
  plot.onclick = (e) => {
    const box = plot.getBoundingClientRect();
    const u = Math.max(
      0,
      Math.min(1, (((e.clientX - box.left) / box.width) * 360 - 37) / 306),
    );
    const v = ((92 - ((e.clientY - box.top) / box.height) * 208) * 180) / 82;
    pick(u === 1 ? hi : lo + u * (hi - lo), Math.max(-180, Math.min(180, v)));
  };
  return (roll?: number, turn?: number) => {
    const dot = el("gradeDot");
    dot.style.display = roll === undefined ? "none" : "";
    if (roll !== undefined && turn !== undefined) {
      dot.setAttribute("cx", String(x(roll)));
      dot.setAttribute("cy", String(y(turn)));
    }
  };
}
