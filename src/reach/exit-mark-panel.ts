import { exitMarks, type MarkLimits } from "./exit-marks";
import { fixedBy, type Target } from "./model";
import type { Session } from "./session";

const fmt = (n: number) => Number(n.toFixed(6));
export function markPanel(
  root: HTMLElement,
  refresh: () => void,
  commit: (limits: MarkLimits, pin: boolean) => void,
) {
  root.innerHTML = `<label class="modeAxis"><input type="checkbox" id="tryTape"> Try 1/16″ tape marks</label>
 <div id="tapeOptions">
 <div id="tapeFields">
 <label>Max inlet (in)<input type="number" step="any" min="0" id="stockA" placeholder="Optional"></label>
 <label>Max pipe (in)<input type="number" step="any" min="0" id="stockB" placeholder="Optional"></label>
 <label>Max miss (in)<input type="number" step="any" min="0" id="pointTol" placeholder="Choose"></label></div>
 <div id="tapeBars"></div><p id="tapeMiss"></p><small id="tapeCoverage"></small>
 <p role="status" id="tapeStatus"></p>
 <div class="actions"><button id="keepTape">Accept tape fit</button><button id="holdTape">Accept &amp; pin pipe</button></div>
 <small>Fixed angles and exit length. No allowance for saw or setting errors.</small>
 </div>`;
  const pick = (id: string) => root.querySelector<HTMLElement>("#" + id)!;
  const field = (id: string) => pick(id) as HTMLInputElement;
  const active = field("tryTape");
  const number = (id: string) => {
    const f = field(id);
    return f.validity.valid
      ? f.value === ""
        ? undefined
        : f.valueAsNumber
      : NaN;
  };
  const limits = () => ({
    maxInlet: number("stockA"),
    maxConnector: number("stockB"),
    tolerance: number("pointTol"),
  });
  const accept = pick("keepTape") as HTMLButtonElement,
    pin = pick("holdTape") as HTMLButtonElement;
  accept.onclick = () => commit(limits(), false);
  pin.onclick = () => commit(limits(), true);
  root.oninput = refresh;
  function render(
    s: Session,
    target: Target | null,
    rank: number,
    both: boolean,
  ) {
    root.hidden = !target;
    pick("tapeOptions").hidden = !active.checked;
    accept.disabled = pin.disabled = true;
    const status = pick("tapeStatus");
    for (const id of ["tapeMiss", "tapeCoverage", "tapeBars", "tapeStatus"])
      pick(id).replaceChildren();
    if (!target || !active.checked) return null;
    const l = limits();
    if (Object.values(l).some((v) => v !== undefined && !Number.isFinite(v))) {
      status.textContent =
        "Enter nonnegative lengths or clear the invalid limit.";
      return null;
    }
    const r = exitMarks(s, target, rank + 1, l, both);
    if (!r.best || !r.baseline) {
      status.textContent = "No allowed pair at these stock lengths and pins.";
      return null;
    }
    const scale = Math.max(
      r.baseline.miss,
      r.best.miss,
      l.tolerance ?? 0,
      1e-10,
    );
    for (const [name, row] of [
      ["Rounded separately", r.baseline],
      ["Closest pair", r.best],
    ] as const) {
      const block = document.createElement("div");
      block.innerHTML =
        "<div><b>" +
        name +
        "</b><span>" +
        fmt(row.miss) +
        "″ miss</span></div><small>" +
        fmt(row.inlet) +
        "″ inlet · " +
        fmt(row.connector) +
        '″ connector</small><div class="errorTrack"><i style="width:' +
        100 * (row.miss / scale) +
        '%"></i>' +
        (l.tolerance === undefined
          ? ""
          : '<em style="left:' + 100 * (l.tolerance / scale) + '%"></em>') +
        "</div>";
      pick("tapeBars").append(block);
    }
    pick("tapeMiss").textContent =
      "Δ XYZ (in)   " +
      r.best.vector.map(fmt).join("   ") +
      " · angle " +
      r.best.degrees.toExponential(1) +
      "°";
    pick("tapeCoverage").textContent =
      r.checked +
      " checks cover " +
      r.domain.toLocaleString("en-US") +
      " allowed pairs for this path.";
    status.textContent =
      r.status === "measured"
        ? "Set a maximum miss to accept this approximation."
        : r.status === "within"
          ? "Within your limit. Acceptance moves the outlet to the measured point."
          : "Outside your limit. The saved assembly stays in place.";
    accept.disabled = r.status !== "within" || !!fixedBy(s.locks, "last");
    pin.disabled = accept.disabled || !!fixedBy(s.locks, "pipe");
    return r.best;
  }
  function reset(enabled = false) {
    active.checked = enabled;
    for (const id of ["stockA", "stockB", "pointTol"]) field(id).value = "";
  }
  return { render, reset, active };
}
