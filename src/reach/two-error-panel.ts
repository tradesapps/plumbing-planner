import { coveredChart } from "./covered-chart";
import { heldCuts } from "./held-cuts";
import { keptTurns } from "./kept-turns";
import { fraction } from "./two-mark-panel";
import { heldMarks, twoGuardedMarks } from "./two-guarded-marks";
import { heldError, twoError, type Errors } from "./two-error";
import { build, fixedBy, type Pose } from "./model";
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
 <small id="heldExplain"></small><div class="coords">${[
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
 <div id="coveredCuts"></div><p id="rangeResult" role="status"></p><div id="kept"></div></div>`;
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
  const chart = coveredChart(field("coveredCuts"), select);
  load();
  for (const input of [guard, ...inputs]) input.oninput = draw;
  function clear(enabled: boolean) {
    el.hidden = !enabled && !guard.checked;
    field("heldExplain").textContent = "";
    fields.hidden = !guard.checked;
    report.textContent = "";
    field("kept").replaceChildren();
    field("coveredCuts").replaceChildren();
    count.textContent = "";
    preview.hidden = true;
    preview.onclick = null;
  }
  function search(s: Session, p: number[], r: TwoRequest, pair: boolean) {
    if (!guard.checked) return;
    const [connector, outlet, turn] = inputs.map((i) => i.valueAsNumber);
    const errors = { connector, outlet, turn };
    const held = !!fixedBy(s.locks, "pipe");
    if (fixedBy(s.locks, "last") || (!held && !pair)) {
      const msg = held
        ? "Last bend held. Full error checks require a free last roll."
        : "Choose both cuts or pin the connector for full error checks.";
      field("heldExplain").textContent = msg;
      throw Error(msg);
    }
    if (held)
      field("heldExplain").textContent =
        "Connector held at " +
        build(s.pose).cut +
        "″. Link ± models uncertainty only. Enter 0 for an exact measurement.";
    preview.textContent = held
      ? "Preview covered outlet"
      : "Preview best covered pair";
    const result = (held ? heldMarks : twoGuardedMarks)(s, p, r, errors);
    const best = result.best;
    count.textContent =
      result.count +
      " tape " +
      (held
        ? result.count === 1
          ? "outlet mark"
          : "outlet marks"
        : result.count === 1
          ? "pair"
          : "pairs") +
      (held ? " at 1/16″ covering all errors" : " covering all errors") +
      (best
        ? " · " +
          (held
            ? best.fit.connector + "″ held"
            : fraction(best.fit.connector)) +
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
    if (held) {
      const cuts = heldCuts(s, p, r, errors);
      const host = field("coveredCuts");
      const text = document.createElement("p");
      host.append(text);
      if (cuts.choice && cuts.span && cuts.midpoint) {
        const { span, choice, midpoint, denominator } = cuts;
        const show = (n: number) => Number(n.toFixed(9)) + "″";
        text.textContent =
          "Fixed target · covered outlet cuts " +
          span.map(show).join(" to ") +
          (denominator
            ? ". Coarsest mark tested that fits is 1/" + denominator + "″."
            : ". No mark through 1/128″. Check field precision.");
        const option = (name: string, item: typeof choice, id: string) => {
          const button = document.createElement("button");
          button.id = id;
          button.textContent = name + " " + show(item.cut);
          button.onclick = () => select(item.pose);
          host.append(button);
        };
        if (denominator && denominator > 16)
          option("Preview 1/" + denominator + "″ mark ·", choice, "fineMark");
        option("Preview midpoint ·", midpoint, "fineMid");
      } else text.textContent = "No covered cut · " + cuts.failure;
    } else chart(s, p, r, errors);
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
    const x = (fixedBy(s.locks, "pipe") ? heldError : twoError)(
        s,
        p,
        r,
        pose,
        errors,
      ),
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
    const m = build(pose);
    const { turns, best, failure } = keptTurns(
      s,
      p,
      r,
      m.cut,
      m.tailCut!,
      errors,
    );
    const box = field("kept");
    const note = document.createElement("small");
    note.textContent = failure
      ? "Keep these cuts · " + failure
      : "Keep both cuts · allowed roll settings";
    box.append(note);
    if (best) {
      const button = (label: string, turn: number) => {
        const b = document.createElement("button");
        b.textContent = label;
        b.onclick = () => select({ ...pose, turn });
        return b;
      };
      for (const [a, b] of turns) {
        const row = document.createElement("div");
        row.className = "row";
        row.append(button(fmt(a) + "°", a));
        if (a !== b) row.append(" to ", button(fmt(b) + "°", b));
        box.append(row);
      }
      box.append(
        button(
          "Nearest to accepted · " + fmt(best.pose.turn) + "°",
          best.pose.turn,
        ),
      );
    }
    return { errors, covered: x.covered };
  }
  return { check, clear, load, search };
}
