import { errorPanel, drawDrift } from "./fall-error-panel";
import { fallBand } from "./fall-band";
import { fallScan, matchedPair, matchedRow } from "./fall-scan";
import { fallAim, tryFallAim } from "./fall-aim";
import { fixedBy } from "./model";
import { chartPanel, gradeChart } from "./fall-chart";
import { fallMap, fallPair, fallRow } from "./fall-map";
import { fallTurns, tryFall } from "./fall-turn";
import type { Session } from "./session";
import type { Pose } from "./model";

export const fallPanel = `<section id="fallTurn">
<strong>Find rolls by fall</strong>
<div class="row"><label for="fallRate">Min. fall (in/ft)</label><input type="number" id="fallRate" min="0" value="0.25" step="any"></div>
<div id="fallMatch" hidden>
<label><input id="fallSaved" type="checkbox"> Also match remembered end</label>
<div id="fallLimits" hidden>
<div class="row"><label for="fallDistance">Max miss (in)</label><input type="number" id="fallDistance" step="any" min="0" value="0.0625"></div>
<div class="row"><label for="fallDegrees">Max angle (°)</label><input type="number" id="fallDegrees" step="any" min="0" max="180" value="1"></div>
</div></div>
<div class="row presets"><button id="findFall">Find roll intervals</button><button id="mapFall">Map both</button></div>
<small id="fallHint">Intervals hold the first roll. Map both to vary it. Trap and cuts stay fixed.</small>
${chartPanel}
<div id="fallStatus" role="status"></div>
<div id="fallTrial" hidden>
<label for="fallSpan">Second roll · continuous range</label><select id="fallSpan"></select>
<input type="range" id="fallSlide" min="0" max="1000" step="1" aria-label="Position in roll interval">
<div class="row"><label for="fallAngle">Trial roll (°)</label><input type="number" id="fallAngle" step="any"></div>
<div id="firstBand" hidden>
<label for="bandSpan">First roll at this second setting</label>
<select id="bandSpan"></select>
<input type="range" id="bandSlide" min="0" max="1000" step="1" aria-label="Sweep first roll keeping second setting">
<small id="bandNote"></small>
</div>
<div id="fallValue" role="status"></div>
<div class="row presets"><button id="cancelFall">Discard</button><button id="applyFall">Apply turn</button></div>
<button id="pinFall" hidden>Apply &amp; pin first elbow</button>
</div>
${errorPanel}
<small>Connector and exit axis only. Excludes trap link, lead and fitting curves. No code check.</small></section>`;

const number = (v: number) => Number(v.toFixed(5));
const slope = (v: number | null) =>
  v === null ? "vertical" : number(v) + " in/ft";
export function connectFall(
  current: () => Session,
  repaint: () => void,
  accept: (pose: Pose, pin?: boolean) => void,
) {
  const el = (id: string) => document.getElementById(id)!;
  const input = (id: string) => el(id) as HTMLInputElement;
  const panel = el("fall") as HTMLDetailsElement;
  const find = el("findFall") as HTMLButtonElement;
  const pin = el("pinFall") as HTMLButtonElement;
  const apply = el("applyFall") as HTMLButtonElement;
  const field = input("fallAngle"),
    slider = input("fallSlide"),
    rate = input("fallRate");
  const span = el("fallSpan") as HTMLSelectElement;
  const status = el("fallStatus");
  const map = el("mapFall") as HTMLButtonElement;
  const first = input("fallFirst");
  const saved = input("fallSaved");
  const limits = () => ({
    position: input("fallDistance").valueAsNumber,
    direction: input("fallDegrees").valueAsNumber,
  });
  el("fallMatch").oninput = () => {
    clear();
    repaint();
  };
  let chartSource: Session | undefined;
  let chart: ReturnType<typeof gradeChart> | undefined;
  let result:
    | { source: Session; report: ReturnType<typeof fallTurns>; roll?: number }
    | undefined;
  function clear() {
    result = undefined;
    chartSource = undefined;
    chart = undefined;
    el("fallChart").hidden = true;
    el("fallTrial").hidden = true;
    status.textContent = "";
  }
  const bandSpan = el("bandSpan") as HTMLSelectElement;
  const sweep = input("bandSlide");
  function showBand(
    source: Session,
    minimum: number,
    roll: number,
    turn: number,
  ) {
    const { intervals } = fallBand(source, minimum, limits(), turn);
    const index = intervals.findIndex(
      ([a, b]) => roll >= a - 1e-9 && roll <= b + 1e-9,
    );
    if (index < 0) return;
    el("firstBand").hidden = false;
    const [a, b] = intervals[index];
    bandSpan.replaceChildren(
      ...intervals.map(
        ([l, h], i) =>
          new Option(number(l) + "° to " + number(h) + "°", String(i)),
      ),
    );
    bandSpan.selectedIndex = index;
    bandSpan.disabled = intervals.length === 1;
    sweep.disabled = a === b;
    sweep.value = String(a === b ? 0 : (1000 * (roll - a)) / (b - a));
    el("bandNote").textContent =
      "First " +
      number(roll) +
      "° · " +
      (a === b ? "single value." : "second elbow moves with the first.");
    function move(v: number) {
      first.value = String(v);
      row(source, v, turn, true);
    }
    bandSpan.onchange = () => {
      const [l, h] = intervals[bandSpan.selectedIndex];
      move((l + h) / 2);
    };
    sweep.oninput = () =>
      move(
        sweep.valueAsNumber === 1000
          ? b
          : a + ((b - a) * sweep.valueAsNumber) / 1000,
      );
  }
  function trial() {
    el("firstBand").hidden = true;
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
    chart?.();
    const [a, b] = report.intervals[span.selectedIndex];
    const turn = field.valueAsNumber;
    try {
      if (!Number.isFinite(turn) || turn < a - 1e-10 || turn > b + 1e-10)
        throw Error("Enter an angle inside the selected interval.");
      const matched = saved.checked
        ? result.roll === undefined
          ? tryFallAim(source, report.minimum, limits(), turn)
          : matchedPair(source, report.minimum, limits(), result.roll, turn)
        : undefined;
      const r =
        matched ??
        (result.roll === undefined
          ? tryFall(source, report.minimum, turn)
          : fallPair(source, report.minimum, result.roll, turn));
      chart?.(r.pose.roll, turn);
      if (matched && result.roll !== undefined && !pin.hidden)
        showBand(source, report.minimum, result.roll, turn);
      slider.value = String(a === b ? 0 : (1000 * (turn - a)) / (b - a));
      el("fallValue").textContent =
        "Blue · " +
        (report.hasTail ? "outlet" : "exit axis (no tail)") +
        " " +
        slope(r.exit) +
        "\nXYZ " +
        r.point.map(number).join(", ") +
        " in" +
        (matched
          ? "\nMiss " +
            number(matched.distance) +
            "″ / " +
            number(matched.degrees) +
            "°"
          : "");
      pin.disabled = apply.disabled = false;
      return r.pose;
    } catch (e) {
      pin.disabled = apply.disabled = true;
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
  function row(
    source: Session,
    roll?: number,
    requested?: number,
    keepTurn = false,
  ) {
    result = undefined;
    chart?.();
    el("fallTrial").hidden = true;
    try {
      const minimum = rate.valueAsNumber;
      const aimed = saved.checked
        ? roll === undefined
          ? fallAim(source, minimum, limits())
          : matchedRow(source, minimum, limits(), roll)
        : undefined;
      const report =
        aimed ??
        (roll === undefined
          ? fallTurns(source, minimum)
          : fallRow(source, minimum, roll));
      result = { source, report, roll };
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
        (roll === undefined ? " · exit " + slope(exit) : "") +
        "\n" +
        (aimed?.reason
          ? aimed.reason
          : !connectorOK
            ? "Connector misses. A second turn cannot change it."
            : held
              ? "Held by " +
                held +
                (exitOK ? " · meets limit" : " · misses limit")
              : !intervals.length
                ? "No second roll meets this limit."
                : totalDegrees === 0
                  ? "Single matching turn."
                  : number(totalDegrees) + "° available across the full turn.");
      if (held && intervals.length) chart?.(source.pose.roll, source.pose.turn);
      if (!held && intervals.length) {
        span.replaceChildren(
          ...intervals.map(
            ([a, b], i) =>
              new Option(number(a) + "° to " + number(b) + "°", String(i)),
          ),
        );
        el("fallTrial").hidden = false;
        pin.hidden = roll === undefined || !!fixedBy(source.locks, "first");
        if (requested === undefined) select(0.5);
        else {
          let distance = Infinity;
          intervals.forEach(([a, b], i) => {
            const nearest = Math.max(a, Math.min(b, requested));
            if (Math.abs(nearest - requested) < distance) {
              distance = Math.abs(nearest - requested);
              span.selectedIndex = i;
              slider.disabled = a === b;
              field.value = String(keepTurn ? requested : nearest);
            }
          });
        }
      }
    } catch (e) {
      status.textContent = (e as Error).message;
    }
    repaint();
  }
  find.onclick = () => {
    clear();
    row(current());
  };
  map.onclick = () => {
    clear();
    const source = current();
    const minimum = rate.valueAsNumber;
    try {
      const { range, firstHeld } = fallMap(source, minimum);
      if (!range)
        throw Error(
          firstHeld
            ? "Held first roll has no fit for this limit."
            : "No connector roll meets this limit.",
        );
      const [lo, hi] = range;
      const pick = (roll: number, turn?: number) => {
        first.value = String(roll);
        row(source, roll, turn);
      };
      chartSource = source;
      const scan = saved.checked
        ? fallScan(source, minimum, limits())
        : undefined;
      chart = gradeChart(source, minimum, range, pick, scan);
      el("fallChart").hidden = false;
      first.disabled = lo === hi;
      el("fallBounds").textContent =
        lo === hi
          ? "First roll " +
            number(lo) +
            "°" +
            (firstHeld ? " held by " + firstHeld : " only")
          : "First roll " + number(lo) + "° to " + number(hi) + "°";
      first.oninput = () => row(source, first.valueAsNumber);
      const hit =
        scan?.rows.find((r) => r.roll === source.pose.roll) ?? scan?.rows[0];
      first.value = String(
        hit
          ? hit.roll
          : source.pose.roll >= lo && source.pose.roll <= hi
            ? source.pose.roll
            : lo === hi
              ? lo
              : 0,
      );
      row(
        source,
        first.valueAsNumber,
        firstHeld ? source.pose.turn : undefined,
      );
    } catch (e) {
      status.textContent = (e as Error).message;
      repaint();
    }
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
  el("gradeRisk").oninput = repaint;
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
  pin.onclick = () => {
    const pose = trial();
    if (pose && !pin.hidden && !fixedBy(current().locks, "first")) {
      clear();
      accept(pose, true);
    }
  };
  panel.ontoggle = () => {
    if (panel.open) repaint();
    if (!panel.open && (result || chartSource)) {
      clear();
      repaint();
    }
  };
  return (blocked: boolean) => {
    if (!current().outlet) saved.checked = false;
    el("fallMatch").hidden = !current().outlet;
    el("fallLimits").hidden = !saved.checked;
    find.disabled = blocked;
    map.disabled = blocked;
    if (chartSource && chartSource !== current()) clear();
    el("fallHint").textContent = blocked
      ? "Finish the active trial to use the accepted assembly."
      : saved.checked
        ? "Intervals hold the first roll. Map both to look for a match at other rolls. Trap and cuts stay fixed."
        : "Intervals hold the first roll. Map both to vary it. Trap and cuts stay fixed.";
    if (blocked) clear();
    const pose = trial();
    el("gradeRisk").hidden = blocked;
    if (!blocked && panel.open)
      drawDrift(
        current(),
        pose,
        rate.valueAsNumber,
        saved.checked ? limits() : undefined,
        (turn, roll) => {
          if (roll !== undefined) {
            if (!chartSource) map.click();
            if (!chartSource) return;
            first.value = String(roll);
            row(current(), roll, turn, true);
            return;
          }
          if (!pose) clear();
          row(current(), pose ? result?.roll : undefined, turn, true);
        },
      );
    return pose;
  };
}
