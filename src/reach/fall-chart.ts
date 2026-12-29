import { connectCoverage, coveragePanel } from "./coverage-panel";
import { sampleRolls, type fallScan } from "./fall-scan";
import { fallRow } from "./fall-map";
import type { Session } from "./session";
import type { Span } from "./segment";

export const chartPanel = `<div id="fallChart" hidden>
<div id="fallBounds"></div>
<svg id="gradePlot" role="img" aria-label="First roll across, second roll up. Teal marks allowed pairs." viewBox="0 0 360 208">
  <rect x="37" y="10" width="306" height="164" rx="3" fill="#fff"/>
  <path id="centerBands" stroke="#c8c1ec" stroke-width="5" stroke-linecap="round"/>
  <path id="gradeBands" stroke="#74cbbb" stroke-width="2" stroke-linecap="round"/>
  <path stroke="#436872" stroke-dasharray="3 4" d="M37 92H343"/>
  <g fill="#395869" font-size="12" text-anchor="end"><text x="32" y="15">180°</text><text x="32" y="96">0°</text><text x="32" y="174">−180°</text></g>
  <g fill="#395869" font-size="12"><text id="gradeLo" x="37" y="194"/><text x="190" y="194" text-anchor="middle">First roll →</text><text x="343" y="194" id="gradeHi" text-anchor="end"/></g>
  <circle id="gradeDot" r="6" stroke="white" stroke-width="2" fill="#18499b"/>
</svg>
<small id="fallResolution"></small>
<div id="centerRecovery" hidden><small id="centerNote"></small>
<button id="tryCenter" type="button"></button></div>
${coveragePanel}
<div id="fallHits" hidden><label for="fallHit">Sampled matches</label><select id="fallHit"></select></div>
<div class="row"><label for="fallFirst">First roll (°)</label><input type="number" id="fallFirst" step="any"></div>
</div>`;
const y = (t: number) => 92 - (t * 82) / 180;

export function gradeChart(
  s: Session,
  minimum: number,
  [lo, hi]: Span,
  pick: (roll: number, turn?: number) => void,
  scan?: ReturnType<typeof fallScan>,
) {
  const el = (id: string) => document.getElementById(id)!;
  const plot = el("gradePlot");
  const single = lo === hi;

  connectCoverage(s, minimum, single ? undefined : scan, pick);
  const paths: string[] = [];
  const x = (roll: number) =>
    single ? 190 : 37 + ((roll - lo) / (hi - lo)) * 306;
  const rows =
    scan?.rows ??
    sampleRolls([lo, hi]).map((roll) => ({
      roll,
      intervals: fallRow(s, minimum, roll).intervals,
    }));
  for (const { roll, intervals } of rows)
    for (const [a, b] of intervals)
      paths.push("M" + x(roll) + " " + y(a) + "V" + y(b));
  const hits = el("fallHit") as HTMLSelectElement;
  el("fallHits").hidden = !scan || !rows.length || single;
  hits.replaceChildren(
    new Option("Choose a tested roll…", ""),
    ...rows.map(
      ({ roll }, i) =>
        new Option(i + 1 + " · " + Number(roll.toFixed(6)) + "°", String(roll)),
    ),
  );
  hits.onchange = () => {
    if (hits.value !== "") pick(Number(hits.value));
  };
  el("gradeBands").setAttribute("stroke-width", scan ? "4" : "2");
  el("gradeBands").setAttribute("d", paths.join(""));
  el("gradeLo").textContent = single ? "" : Number(lo.toFixed(3)) + "°";
  el("gradeHi").textContent = single ? "" : Number(hi.toFixed(3)) + "°";
  el("fallResolution").textContent =
    (single
      ? "One fixed first roll."
      : "181 first rolls drawn. Each selection is solved again.") +
    " Second roll increases upward. Tap to try the nearest allowed second turn.";
  if (scan)
    el("fallResolution").textContent =
      scan.rows.length +
      " of " +
      scan.tested +
      " first rolls match. " +
      (scan.unsampled
        ? "Grid spacing " +
          Number(scan.spacing.toFixed(6)) +
          "°. Angles between samples remain open. Enter any first roll below."
        : "First roll fixed.");
  const recovery = scan?.recovery;
  el("centerRecovery").hidden = !recovery || single;
  el("centerBands").setAttribute(
    "d",
    !recovery || single
      ? ""
      : recovery.spans.map(([a, b]) => "M" + x(a) + " 7H" + x(b)).join(""),
  );
  if (recovery && !single) {
    const { spans, best } = recovery;
    const bounds = spans
      .map(([a, b]) => {
        const lo = Number(a.toFixed(6)),
          hi = Number(b.toFixed(6));
        return lo === hi ? "near " + lo + "°" : lo + "° to " + hi + "°";
      })
      .join(" or ");
    el("centerNote").textContent = !spans.length
      ? "The outlet is outside the bend center’s reach at these limits."
      : "Violet · possible first roll " +
        bounds +
        ". " +
        (best
          ? "A separate check found a pair."
          : "No fit found in the extra probes. The range remains open.");
    const show = el("tryCenter");
    show.hidden = !best;
    if (best) {
      show.textContent =
        "Try recovered pair · " + Number(best.pose.roll.toFixed(6)) + "°";
      show.onclick = () => pick(best.pose.roll, best.pose.turn);
    }
  }
  plot.onclick = (e) => {
    const box = plot.getBoundingClientRect();
    const u = Math.max(
      0,
      Math.min(1, (((e.clientX - box.left) / box.width) * 360 - 37) / 306),
    );
    const v = ((92 - ((e.clientY - box.top) / box.height) * 208) * 180) / 82;
    const exact = u === 1 ? hi : lo + u * (hi - lo);
    const best = scan?.rows.reduce<number | undefined>(
      (hit, r) =>
        hit === undefined || Math.abs(exact - r.roll) < Math.abs(exact - hit)
          ? r.roll
          : hit,
      undefined,
    );
    pick(
      best !== undefined && Math.abs(best - exact) <= scan!.spacing * 3
        ? best
        : exact,
      Math.max(-180, Math.min(180, v)),
    );
  };
  return (roll?: number, turn?: number) => {
    const dot = el("gradeDot");
    if (scan)
      hits.selectedIndex = rows.findIndex((row) => row.roll === roll) + 1;
    dot.style.display = roll === undefined ? "none" : "";
    if (roll !== undefined && turn !== undefined) {
      dot.setAttribute("cx", String(x(roll)));
      dot.setAttribute("cy", String(y(turn)));
    }
  };
}
