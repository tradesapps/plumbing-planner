import { fallTurns, tryFall } from "./fall-turn";
import type { Session } from "./session";
import type { Pose } from "./model";

export const fallPanel = `<section id="fallTurn">
<strong>Turn the second elbow</strong>
<div class="row"><label for="fallRate">Min. fall (in/ft)</label><input type="number" id="fallRate" min="0" value="0.25" step="any"></div>
<button id="findFall">Find roll intervals</button>
<small id="fallHint">First elbow, trap and all cuts stay fixed.</small>
<div id="fallStatus" role="status"></div>
<div id="fallTrial" hidden>
<label for="fallSpan">Second roll · continuous range</label><select id="fallSpan"></select>
<input type="range" id="fallSlide" min="0" max="1000" step="1" aria-label="Position in roll interval">
<div class="row"><label for="fallAngle">Trial roll (°)</label><input type="number" id="fallAngle" step="any"></div>
<div id="fallValue" role="status"></div>
<div class="row presets"><button id="cancelFall">Discard</button><button id="applyFall">Apply turn</button></div>
</div>
<small>Connector and exit axis only. Excludes trap link, lead and fitting curves. No code check.</small></section>`;

const number = (v: number) => Number(v.toFixed(5));
const slope = (v: number | null) =>
  v === null ? "vertical" : number(v) + " in/ft";
export function connectFall(
  current: () => Session,
  repaint: () => void,
  accept: (pose: Pose) => void,
) {
  const el = (id: string) => document.getElementById(id)!;
  const input = (id: string) => el(id) as HTMLInputElement;
  const panel = el("fall") as HTMLDetailsElement;
  const find = el("findFall") as HTMLButtonElement;
  const apply = el("applyFall") as HTMLButtonElement;
  const field = input("fallAngle"),
    slider = input("fallSlide"),
    rate = input("fallRate");
  const span = el("fallSpan") as HTMLSelectElement;
  const status = el("fallStatus");
  let result:
    { source: Session; report: ReturnType<typeof fallTurns> } | undefined;
  function clear() {
    result = undefined;
    el("fallTrial").hidden = true;
    status.textContent = "";
  }
  function trial() {
    if (!result) return;
    const { source, report } = result;
    if (
      !panel.open ||
      find.disabled ||
      source !== current() ||
      rate.valueAsNumber !== report.minimum
    ) {
      clear();
      return;
    }
    if (report.held || !report.intervals.length) return;
    const [a, b] = report.intervals[span.selectedIndex];
    const turn = field.valueAsNumber;
    try {
      if (!Number.isFinite(turn) || turn < a || turn > b)
        throw Error("Enter an angle inside the selected interval.");
      const r = tryFall(source, report.minimum, turn);
      slider.value = String(a === b ? 0 : (1000 * (turn - a)) / (b - a));
      el("fallValue").textContent =
        "Blue · " +
        (report.hasTail ? "outlet" : "exit axis (no tail)") +
        " " +
        slope(r.exit) +
        "\nXYZ " +
        r.point.map(number).join(", ") +
        " in";
      apply.disabled = false;
      return r.pose;
    } catch (e) {
      apply.disabled = true;
      el("fallValue").textContent = (e as Error).message;
    }
  }
  function select(fraction: number) {
    if (!result) return;
    const [lo, hi] = result.report.intervals[span.selectedIndex];
    const t =
      fraction === 0 ? lo : fraction === 1 ? hi : lo + (hi - lo) * fraction;
    field.value = String(t);
    slider.disabled = lo === hi;
  }
  find.onclick = () => {
    clear();
    try {
      const source = current();
      const report = fallTurns(source, rate.valueAsNumber);
      result = { source, report };
      const {
        intervals,
        connectorOK,
        held,
        totalDegrees,
        connector,
        exit,
        exitOK,
      } = report;
      status.textContent =
        "Connector " +
        slope(connector) +
        " · exit " +
        slope(exit) +
        "\n" +
        (!connectorOK
          ? "Connector misses. A second turn cannot change it."
          : held
            ? "Held by " +
              held +
              (exitOK ? " · meets limit" : " · misses limit")
            : !intervals.length
              ? "No second roll meets this limit."
              : number(totalDegrees) + "° available across the full turn.");
      if (!held && intervals.length) {
        span.replaceChildren(
          ...intervals.map(
            ([a, b], i) =>
              new Option(number(a) + "° to " + number(b) + "°", String(i)),
          ),
        );
        el("fallTrial").hidden = false;
        select(0.5);
      }
    } catch (e) {
      status.textContent = (e as Error).message;
    }
    repaint();
  };
  span.onchange = () => {
    select(0.5);
    repaint();
  };
  slider.oninput = () => {
    select(slider.valueAsNumber / 1000);
    repaint();
  };
  field.oninput = repaint;
  rate.oninput = () => {
    clear();
    repaint();
  };
  el("cancelFall").onclick = () => {
    clear();
    repaint();
  };
  apply.onclick = () => {
    const pose = trial();
    if (pose) {
      clear();
      accept(pose);
    }
  };
  panel.ontoggle = () => {
    if (!panel.open && result) {
      clear();
      repaint();
    }
  };
  return (blocked: boolean) => {
    find.disabled = blocked;
    el("fallHint").textContent = blocked
      ? "Finish the active trial to use the accepted assembly."
      : "First elbow, trap and all cuts stay fixed.";
    if (blocked) clear();
    return trial();
  };
}
