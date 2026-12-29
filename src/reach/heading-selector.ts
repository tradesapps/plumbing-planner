import type { CutLimits } from "./cut-limits";
import { threeRanges } from "./three-ranges";
import type { Session } from "./session";
import type { Target } from "./model";

type Ranges = ReturnType<typeof threeRanges>["intervals"];
const degrees = (a: number) => Number(a.toFixed(7)) + "°";

export function headingSelector(
  root: HTMLElement,
  choose: (heading: number) => void,
) {
  root.innerHTML = `<div class="row"><strong>Heading ranges</strong><small id="rangeCount"></small></div>
 <div id="arcs"></div>
 <div id="probeBar"><input type="range" step="any" aria-label="Explore the heading range" id="probe">
 <div class="row"><button id="low"></button><button id="center">Midpoint</button><button id="high"></button></div></div>
 <small id="rangeNote"></small>`;
  const get = (id: string) => root.querySelector<HTMLElement>("#" + id)!;
  const slider = get("probe") as HTMLInputElement;
  const low = get("low") as HTMLButtonElement,
    high = get("high") as HTMLButtonElement;
  let ranges: Ranges = [];
  let active = -1;
  slider.oninput = () => choose(slider.valueAsNumber);
  low.onclick = () => choose(ranges[active].from);
  high.onclick = () => choose(ranges[active].to);
  get("center").onclick = () => choose(ranges[active].witness.pose.trap!);
  function sync(a: number) {
    active = ranges.findIndex(
      (r) =>
        (a > r.from || (a === r.from && r.includeFrom)) &&
        (a < r.to || (a === r.to && r.includeTo)),
    );
    Array.from(get("arcs").children).forEach((el, i) =>
      el.setAttribute("aria-pressed", String(i === active)),
    );
    const r = ranges[active];
    get("probeBar").hidden = !r || r.to === r.from;
    if (!r || r.to === r.from) return;
    // Keep the slider inside open ends. Closed limit buttons use
    // the unrounded roots. Every selected heading is probed again.
    const inset = Math.min(0.000001, (r.to - r.from) * 0.01);
    slider.min = String(r.from + (r.includeFrom ? 0 : inset));
    slider.max = String(r.to - (r.includeTo ? 0 : inset));
    slider.value = String(a);
    low.disabled = !r.includeFrom;
    high.disabled = !r.includeTo;
    low.textContent = r.includeFrom ? "Use lower" : "Lower open";
    high.textContent = r.includeTo ? "Use upper" : "Upper open";
  }
  function refresh(
    s: Session,
    t: Target,
    limits?: CutLimits,
    minimum?: number,
  ) {
    ranges = threeRanges(s, t, limits, minimum).intervals;
    get("arcs").replaceChildren(
      ...ranges.map((r) => {
        const button = document.createElement("button");
        const width = r.to - r.from;
        button.append(
          width === 0
            ? degrees(r.from)
            : (r.includeFrom ? "[" : "(") +
                degrees(r.from) +
                ", " +
                degrees(r.to) +
                (r.includeTo ? "]" : ")"),
        );
        const size = document.createElement("small");
        size.textContent =
          width === 0 ? "Single fit" : Number(width.toPrecision(4)) + "° wide";
        button.append(size);
        button.onclick = () => choose(r.witness.pose.trap!);
        return button;
      }),
    );
    root.hidden = false;
    get("rangeCount").textContent = ranges.length + " regular";
    get("rangeNote").textContent = ranges.length
      ? "Numerical limits · ( ) excludes a limit, [ ] includes it."
      : "No regular range verified. Check separate slides or another target.";
  }
  return { refresh, sync };
}
