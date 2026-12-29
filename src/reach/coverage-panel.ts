import { coveredPair, fallCoverage } from "./fall-coverage";
import type { Limits } from "./fall-aim";
import type { Span } from "./segment";
import type { Session } from "./session";

export const coveragePanel = `<div id="coveragePanel" hidden>
<button id="boundFall" type="button">Check between samples</button>
<div id="coverageReport" hidden>
<small id="coverageSummary" role="status"></small>
<div id="coverageChoices" hidden>
<label for="coverageSpan">Covered first rolls</label>
<select id="coverageSpan"></select>
<input id="coverageSlide" type="range" min="0" max="1000" step="1" aria-label="First roll with automatic second setting">
<div class="row presets"><button id="coverageLow">Low</button><button id="coverageMid">Middle</button><button id="coverageHigh">High</button></div>
<small>Each preview picks a matching second setting. It can jump between settings.</small>
</div>
</div></div>`;

const angle = (v: number) =>
  v > 0 && v < 0.000001 ? "<0.000001°" : Number(v.toFixed(6)) + "°";
export function connectCoverage(
  s: Session,
  minimum: number,
  limits: Limits | undefined,
  pick: (roll: number, turn: number) => void,
) {
  const el = (id: string) => document.getElementById(id)!;
  const panel = el("coveragePanel");
  const report = el("coverageReport");
  const select = el("coverageSpan") as HTMLSelectElement;
  const slider = el("coverageSlide") as HTMLInputElement;
  const choices = el("coverageChoices");
  const button = el("boundFall");
  report.hidden = true;
  button.hidden = false;
  panel.hidden = !limits;
  if (!limits) return;
  button.onclick = () => {
    report.hidden = false;
    choices.hidden = true;
    try {
      const r = fallCoverage(s, minimum, {
        position: limits.position,
        direction: limits.direction,
      });
      const { covered, excluded, unresolved } = r.widths;
      const groups: Span[] = [];
      for (const c of r.cells) {
        if (c.state !== "covered") continue;
        const end = groups.at(-1);
        if (end && end[1] === c.span[0]) end[1] = c.span[1];
        else groups.push([...c.span]);
      }
      el("coverageSummary").textContent =
        "First rolls within the connector range\n" +
        angle(covered) +
        " covered · " +
        angle(excluded) +
        " excluded · " +
        angle(unresolved) +
        " unresolved.\n" +
        r.tested +
        (r.tested === 1 ? " cell checked · " : " cells checked · ") +
        r.pending +
        " pending." +
        (r.example && !groups.length
          ? " A single match need not span an interval."
          : "");
      button.hidden = true;
      if (!groups.length) return;
      select.replaceChildren(
        ...groups.map(
          ([a, b], i) => new Option(angle(a) + " to " + angle(b), String(i)),
        ),
      );
      select.disabled = groups.length === 1;
      choices.hidden = false;
      slider.value = "500";
      function preview(n: number) {
        const [lo, hi] = groups[select.selectedIndex];
        const roll = n === 1000 ? hi : lo + ((hi - lo) * n) / 1000;
        slider.value = String(n);
        const pair = coveredPair(s, r, roll);
        pick(roll, pair.pose.turn);
      }
      slider.oninput = () => preview(slider.valueAsNumber);
      select.onchange = () => preview(500);
      el("coverageLow").onclick = () => preview(0);
      el("coverageMid").onclick = () => preview(500);
      el("coverageHigh").onclick = () => preview(1000);
    } catch (e) {
      el("coverageSummary").textContent = (e as Error).message;
    }
  };
}
