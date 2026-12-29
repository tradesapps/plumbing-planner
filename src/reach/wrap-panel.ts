import { pipeWrap, wrapMark } from "./wrap-mark";
import type { Elbow } from "./clocking";
import type { Session } from "./session";

export const wrapPanel = `<details id="wrapPanel">
<summary>Measure around the pipe</summary>
<small>Blank uses 2⅜″ pipe OD. Measurements here are temporary.</small>
<div class="row" id="wrapFirstRow"><label for="wrapFirst">Lead wrap (in)</label><input type="number" id="wrapFirst" step="any" placeholder="${pipeWrap.toFixed(4)}"></div>
<div class="row" id="wrapLastRow"><label for="wrapLast">Connector wrap (in)</label><input type="number" id="wrapLast" step="any" placeholder="${pipeWrap.toFixed(4)}"></div>
<div class="row"><label for="wrapTick">Tape marks</label><select id="wrapTick"><option value="16">1/16″</option><option value="32">1/32″</option></select></div>
<div id="wrapResult" role="status"></div>
<div class="row presets"><button id="printWrap">Print accepted wraps</button><button id="getWrap">Save SVG</button></div>
<small id="printNote" role="status">Accepted only. Print at 100% and verify the 2″ scale.</small>
<section id="wrapSearch">
<strong>Try both marks together</strong>
<div class="row"><label for="wrapTarget">Match</label><select id="wrapTarget"><option value="solid">Current outlet</option><option value="saved">Remembered end</option></select></div>
<div class="row"><label for="wrapPosition">Outlet shift (in)</label><input id="wrapPosition" type="number" min="0" step="any" value="0.0625"></div>
<div class="row"><label for="wrapDirection">Direction (°)</label><input id="wrapDirection" type="number" min="0" max="180" step="any" value="1"></div>
<button id="findWrap">Compare tape marks</button>
<small id="wrapHint">Each way from zero through the first tick at or past a half turn. Cuts and trap held.</small>
<div id="wrapSummary" role="status"></div>
<div id="wrapPlans" hidden>
<label for="wrapPlan">Blue trial · first and second marks</label>
<select id="wrapPlan"></select><div id="wrapMiss"></div>
<div class="row presets"><button id="cancelWrap">Discard</button><button id="applyWrap">Apply pair</button></div>
</div></section></details>`;

export function fraction(length: number, division: number) {
  const whole = Math.trunc(length);
  let num = Math.round((length - whole) * division);
  if (!num) return String(whole);
  while (!(num % 2)) {
    num /= 2;
    division /= 2;
  }
  return (whole ? whole + " " : "") + num + "/" + division;
}

function strip(clockwise: number) {
  const x = 160 + (144 * clockwise) / 180;
  return `<svg viewBox="0 0 320 58" role="img" aria-label="One wrap centered on zero, clockwise to the right">
  <path d="M16 10H304V32H16Z" fill="white" stroke="#bdd0da"/>
  ${Array.from({ length: 13 }, (_, i) => `<path d="M${16 + 24 * i} 32v-6" stroke="#65819a"/>`).join("")}
  <path d="M160 5V35" stroke="#187cb2" stroke-width="2"/>
  <path d="M160 21H${x} M${x} 9V31" stroke="#c34a05" stroke-width="3"/>
  <g font-size="12" fill="#254457"><text x="16" y="49">← CCW</text><text x="160" y="49" text-anchor="middle">Zero</text><text x="304" y="49" text-anchor="end">CW →</text></g></svg>`;
}
const el = (id: string) => document.getElementById(id)!;
export function circumference(id: string) {
  const input = el(id) as HTMLInputElement;
  return input.value === "" && !input.validity.badInput
    ? undefined
    : input.valueAsNumber;
}
export function drawWrap(s: Session, part: Elbow) {
  const panel = el("wrapPanel") as HTMLDetailsElement;
  const first = part === "first";
  el("wrapFirstRow").hidden = s.pose.trap === null && s.pose.lead === null;
  const output = el("wrapResult");
  const update = () => {
    try {
      const division = Number((el("wrapTick") as HTMLSelectElement).value);
      const r = wrapMark(
        s,
        part,
        circumference(first ? "wrapFirst" : "wrapLast"),
        division,
      );
      if (!r.mark) {
        output.textContent = r.note;
        return;
      }
      const { cw, ccw, nearest, error } = r.mark;
      const direction =
        r.clockwise === 0 ? "at zero" : r.clockwise < 0 ? "CCW" : "CW";
      output.innerHTML =
        strip(r.clockwise) +
        `<strong>${cw.toFixed(5)}″ CW · ${ccw.toFixed(5)}″ CCW</strong>
      <div>Nearest · ${fraction(nearest, division)}″ ${direction} (${error > 0.000005 ? "+" : ""}${Number(error.toFixed(5))}°)</div>
      <small>Positive error is clockwise. ${r.note}</small>`;
    } catch (e) {
      output.textContent = (e as Error).message;
    }
  };
  panel.oninput = update;
  panel.ontoggle = update;
  if (panel.open) update();
}
