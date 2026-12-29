import { fraction } from "./two-mark-panel";
import { twoGuardedMarks } from "./two-guarded-marks";
import { twoError, type Errors } from "./two-error";
import type { Pose } from "./model";
import type { Session } from "./session";
import type { TwoRequest } from "./two-cuts";
const fmt = (x: number) => String(+x.toFixed(6));
export function twoErrorPanel(
  el: HTMLElement,
  draw: () => void,
  select: (p: Pose) => void,
) {
  el.innerHTML = `<label><input type="checkbox" id="guard"> Require full error range</label>
 <div id="limitsBox" hidden><small>Use your own ± limits. These example values are illustrative.</small>
 <div class="coords">${[
   ["linkSaw", "Link (in)"],
   ["endSaw", "Outlet (in)"],
   ["jointSetting", "Roll (°)"],
 ]
   .map(
     ([id, label]) =>
       "<label>" +
       label +
       '<input type="number" step="any" min="0" id="' +
       id +
       '"></label>',
   )
   .join("")}</div>
 <p id="safeCount"></p><button id="safePreview">Preview best covered pair</button>
 <p id="rangeResult" role="status"></p></div>`;
  const field = (id: string) => el.querySelector<HTMLInputElement>("#" + id)!;
  const guard = field("guard"),
    fields = field("limitsBox"),
    report = field("rangeResult");
  const preview = el.querySelector<HTMLButtonElement>("#safePreview")!,
    count = field("safeCount");
  const inputs = [field("linkSaw"), field("endSaw"), field("jointSetting")];
  function load(value?: Errors) {
    guard.checked = !!value;
    const e = value ?? { connector: 0.01, outlet: 0.01, turn: 0.25 };
    [e.connector, e.outlet, e.turn].forEach(
      (v, i) => (inputs[i].value = String(v)),
    );
  }
  load();
  for (const input of [guard, ...inputs]) input.oninput = draw;
  function clear(enabled: boolean) {
    el.hidden = !enabled;
    fields.hidden = !guard.checked;
    report.textContent = "";
    count.textContent = "";
    preview.hidden = true;
    preview.onclick = null;
  }
  function search(s: Session, p: number[], r: TwoRequest) {
    if (!guard.checked) return;
    const [connector, outlet, turn] = inputs.map((i) => i.valueAsNumber);
    const errors = { connector, outlet, turn };
    const result = twoGuardedMarks(s, p, r, errors);
    const best = result.best;
    count.textContent =
      result.count +
      " tape " +
      (result.count === 1 ? "pair" : "pairs") +
      " covering all errors" +
      (best
        ? " · " +
          fraction(best.fit.connector) +
          " + " +
          fraction(best.fit.outlet) +
          " at " +
          fmt(best.fit.pose.turn) +
          "° gives the smallest worst miss of " +
          fmt(best.range.position!.miss) +
          "″."
        : " · " + result.failure);
    if (best?.range.covered) {
      preview.hidden = false;
      preview.onclick = () => select(best.fit.pose);
    }
    return errors;
  }
  function check(
    s: Session,
    p: number[],
    r: TwoRequest,
    pose: Pose,
    errors?: Errors,
  ) {
    if (!errors) return;
    const x = twoError(s, p, r, pose, errors),
      w = x.position;
    const rows = [
      x.covered ? "Entire range meets limits" : "Outside limits · " + x.reason,
    ];
    if (w)
      rows.push(
        "Max miss " + fmt(w.miss) + "″ · margin " + fmt(w.margin) + "″",
        "At " +
          fmt(w.connector) +
          "″ + " +
          fmt(w.outlet) +
          "″ and " +
          fmt(w.turn) +
          "°",
      );
    if (x.direction)
      rows.push(
        "Max angle " +
          fmt(x.direction.degrees) +
          "° · margin " +
          fmt(x.direction.margin) +
          "°",
      );
    if (x.fall)
      rows.push(
        "Min outlet fall " +
          (x.fall.exit.rate === null
            ? "vertical"
            : fmt(x.fall.exit.rate) + " in/ft"),
      );
    rows.push(
      "Spare stock · link " +
        fmt(x.stock.connector) +
        "″ · outlet " +
        fmt(x.stock.outlet) +
        "″",
    );
    report.textContent = rows.join("\n");
    report.className = x.covered ? "pass" : "stop";
    return { errors, covered: x.covered };
  }
  return { check, clear, load, search };
}
