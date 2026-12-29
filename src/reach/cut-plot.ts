import { checkedCuts, cutSummary } from "./checked-cuts";
import type { Session } from "./session";
import { cutMap, type CutMap } from "./cut-map";
import type { Plan } from "./lab-connector";
import { fraction } from "./wrap-panel";
export const cutPlot = `<div id="linkPlot" hidden>
<div id="linkGraph"></div>
<small id="linkResolution"></small>
<div id="linkBoth" hidden><div id="linkVerified"></div><button class="plain" type="button" id="linkMid">Use checked midpoint</button></div>
<div class="row"><label for="linkCut">New cut (in)</label><input type="number" id="linkCut" step="any"></div>
<div class="row"><button type="button" class="plain" id="linkAlign">Use aligned cut</button><select aria-label="Sixteenth inch cut marks" id="linkTicks"></select></div>
</div>`;
// Hide binary noise in generated settings without rounding a boundary
// during replay. An edit always replaces the generated value.
const generated = new WeakMap<HTMLInputElement, number>();
function edited(this: HTMLInputElement) {
  generated.delete(this);
}
export function suggest(field: HTMLInputElement, value: number) {
  field.value = String(Number(value.toFixed(10)));
  generated.set(field, value);
  field.addEventListener("input", edited, true);
}
export function reading(field: HTMLInputElement) {
  return generated.get(field) ?? field.valueAsNumber;
}
const fmt = (v: number) => Number(v.toFixed(7));
const x = (u: number) => 65 + u * 226,
  y = (v: number) => 15 + v * 118;
function diagram(m: CutMap) {
  const strips = m.rows
    .map((row) => {
      if (!row.span) return "";
      const a = m.ratios(row.turn, row.span[0]),
        b = m.ratios(row.turn, row.span[1]);
      return '<path d="M' + x(a.x) + " " + y(a.y) + " V" + y(b.y) + '"/>';
    })
    .join("");
  const aligned = y(m.ratios(m.low, m.aligned).y);
  return `<svg viewBox="0 0 304 168" role="img" aria-label="Cut in inches versus second roll in degrees. Vertical bars show sampled cut ranges.">
 <rect x="65" y="15" width="226" height="118" rx="3" fill="#f8fcfc" stroke="#bcd8d7"/>
 <g stroke="#68c6bd" stroke-width="2.5" stroke-linecap="round">${strips}</g>
 <path d="M65 ${aligned} H291" stroke="#04726b" stroke-dasharray="4 3"/>
 <g font-size="10" fill="#284455">
 <text x="59" y="19" text-anchor="end">${fmt(m.top)}″</text>
 <text x="59" y="136" text-anchor="end">${fmt(m.bottom)}″</text>
 <text x="65" y="149">${fmt(m.low)}°</text>
 <text x="291" y="149" text-anchor="end">${fmt(m.high)}°</text>
 <text x="178" y="163" text-anchor="middle">Second roll</text>
 </g>
 <circle id="linkMarker" r="4.5" stroke="#633211" stroke-width="1.5" fill="#ff9a41" visibility="hidden"/>
 </svg>`;
}
export function connectCutPlot(change: () => void) {
  const el = (id: string) => document.getElementById(id)!;
  const graph = el("linkGraph"),
    ticks = el("linkTicks") as HTMLSelectElement;
  const cut = el("linkCut") as HTMLInputElement,
    turn = el("linkAngle") as HTMLInputElement;
  let map: CutMap | undefined;
  let combined: ReturnType<typeof checkedCuts>;
  const both = el("linkBoth"),
    summary = el("linkVerified"),
    mid = el("linkMid") as HTMLButtonElement;
  let center: number | undefined;
  mid.onclick = () => {
    if (center !== undefined) choose(center);
  };
  function choose(value: number) {
    suggest(cut, value);
    change();
  }
  cut.oninput = change;
  ticks.onchange = () => {
    if (ticks.value) choose(Number(ticks.value));
  };
  el("linkAlign").onclick = () => {
    if (map) choose(map.aligned);
  };
  graph.onclick = (event) => {
    const svg = graph.querySelector("svg");
    const transform = svg?.getScreenCTM();
    if (!map || !transform) return;
    const p = new DOMPoint(event.clientX, event.clientY).matrixTransform(
      transform.inverse(),
    );
    const a = (p.x - 65) / 226,
      b = (p.y - 15) / 118;
    if (a < 0 || a > 1 || b < 0 || b > 1) return;
    const point = map.sample(a, b);
    suggest(turn, point.turn);
    choose(point.cut);
  };
  return {
    open(plan: Plan, arc: [number, number] | undefined, source: Session) {
      combined = arc ? checkedCuts(plan, source) : undefined;
      map = arc ? cutMap(plan, arc) : undefined;
      el("linkPlot").hidden = !map;
      if (!map) return;
      graph.innerHTML = diagram(map);
      el("linkResolution").textContent =
        "Tap a cut and roll. " +
        map.rows.length +
        " samples across this interval. Each choice is rechecked.";
      suggest(cut, map.aligned);
    },
    value() {
      return map ? reading(cut) : undefined;
    },
    update() {
      if (!map) return;
      const a = reading(turn),
        c = reading(cut);
      const r =
        Number.isFinite(a) && a >= map.low && a <= map.high
          ? map.evaluate(a)
          : undefined;
      center = undefined;
      both.hidden = true;
      mid.hidden = true;
      ticks.disabled = true;
      ticks.replaceChildren();
      const report = r && combined?.(a);
      if (report) {
        both.hidden = false;
        summary.textContent = cutSummary(report);
        if (report.checked) {
          center = (report.checked[0] + report.checked[1]) / 2;
          mid.hidden = false;
        }
      }
      const list = report?.ticks ?? r?.ticks ?? [];
      ticks.replaceChildren(
        new Option(
          list.length
            ? "1/16″ cuts (" + list.length + ")"
            : report
              ? "No checked 1/16″ cut"
              : "No 1/16″ cut",
          "",
        ),
        ...list.map((n) => new Option(fraction(n, 16) + "″", String(n))),
      );
      ticks.disabled = !list.length;
      ticks.value = list.includes(c) ? String(c) : "";
      const marker = el("linkMarker"),
        pos = map.ratios(a, c);
      const visible = !!r && Number.isFinite(c) && pos.y >= 0 && pos.y <= 1;
      marker.setAttribute("visibility", visible ? "visible" : "hidden");
      if (visible) {
        marker.setAttribute("cx", String(x(pos.x)));
        marker.setAttribute("cy", String(y(pos.y)));
        marker.setAttribute(
          "fill",
          r?.interval && r.interval[0] <= c && r.interval[1] >= c
            ? "#ff9a41"
            : "#bf3525",
        );
      }
      if (!r) throw Error("Choose a roll in this interval.");
      if (!Number.isFinite(c)) throw Error("Enter a new cut length.");
      if (!r.interval || c < r.interval[0] - 1e-10 || c > r.interval[1] + 1e-10)
        throw Error(
          r.interval
            ? "At this roll use a cut from ≈" +
                fmt(r.interval[0]) +
                "″ to " +
                fmt(r.interval[1]) +
                "″."
            : "No verified cut here.",
        );
    },
  };
}
