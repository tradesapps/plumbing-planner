import { compareErrors } from "./compare-errors";
import { markedCuts } from "./marked-cuts";
import { divisions } from "./tape";
import { recall, type Session } from "./session";

export const markedPanel = `<div id="markedPanel" hidden>
 <div class="row"><label for="planTape">Tape</label><select id="planTape">${divisions.map((d) => `<option value="${d}" ${d === 16 ? "selected" : ""}>1/${d}″</option>`).join("")}</select>
 <label for="planAngle">Elbows</label><select id="planAngle"><option value="1">1°</option><option value="5">5°</option><option value="15">15°</option></select></div>
 <label><input type="checkbox" id="holdLink"> Keep connector cut exact</label>
 <label style="display:block;margin-top:6px"><input type="checkbox" id="checkPlans" style="width:auto"> Compare plans with errors</label>
 <p id="planCount"></p>
 <select id="planChoices" aria-label="Best rolls per cut set"></select>
 <div id="planDiff"></div>
 <small>Adjacent marks on each free cut only. Trap heading stays fixed. Nominal hub depths. Check slope and clearance separately.</small>
</div>`;
const el = (id: string) => document.getElementById(id)!;
const select = (id: string) => el(id) as HTMLSelectElement;
let cache: { key: string; result: ReturnType<typeof markedCuts> } | undefined;
export function drawMarked(s: Session, position: number, direction: number) {
  const division = Number(select("planTape").value),
    step = Number(select("planAngle").value),
    hold = (el("holdLink") as HTMLInputElement).checked;
  const compare = (el("checkPlans") as HTMLInputElement).checked;
  const errors = ["sawError", "firstError", "secondError"].map(
    (id) => (el(id) as HTMLInputElement).valueAsNumber,
  );
  const key = JSON.stringify([
    s,
    position,
    direction,
    step,
    division,
    hold,
    compare,
    compare ? errors : null,
  ]);
  const list = select("planChoices");
  const fmt = (x: number) => Number(x.toFixed(6));
  if (cache?.key !== key) {
    const prior = cache?.result.choices[list.selectedIndex]?.pose;
    const invalid =
      compare &&
      errors.some((x, i) => !Number.isFinite(x) || x < 0 || (i > 0 && x > 180));
    const checked =
      compare && !invalid
        ? compareErrors(
            s,
            recall(s),
            position,
            direction,
            step,
            division,
            hold,
            errors[0],
            errors[1],
            errors[2],
          )
        : undefined;
    const result =
      checked ??
      markedCuts(s, recall(s), position, direction, step, division, hold);
    cache = { key, result };
    el("planCount").textContent = invalid
      ? "Check the error inputs below. Showing nominal plans only."
      : checked
        ? `${checked.choices.length} of ${checked.count} nominal fits checked · ${checked.covered} covered · ${checked.failed} failed · ${checked.unresolved} unresolved · ${checked.untested} untested. Up to six per cut set.`
        : result.count +
          " fits · " +
          result.choices.length +
          " of " +
          result.valid +
          " valid cut sets work. Best rolls per set shown.";
    list.replaceChildren(
      ...result.choices.map(
        (c, i) =>
          new Option(
            `${i + 1} · ${checked ? checked.choices[i].status + " · " : ""}${fmt(c.pose.roll)}° / ${fmt(c.pose.turn)}° · ${fmt(c.distance)}″ miss`,
          ),
      ),
    );
    list.setAttribute(
      "aria-label",
      checked ? "Tested cut sets and roll pairs" : "Best rolls per cut set",
    );
    const same = result.choices.findIndex(
      (c) => JSON.stringify(c.pose) === JSON.stringify(prior),
    );
    if (same >= 0) list.selectedIndex = same;
    list.hidden = !result.choices.length;
  }
  const c = cache.result.choices[list.selectedIndex];
  el("planDiff").innerHTML = c
    ? `<table><thead><tr><th>Cut (in)</th><th>Accepted</th><th>Trial</th></tr></thead>
 <tbody>${c.cuts.map((r) => `<tr><th>${r.label}${r.held ? " · held" : ""}</th><td>${fmt(r.nominal)}</td><td>${r.cut === r.nominal ? fmt(r.cut) : `<strong>${fmt(r.cut)}</strong>`}</td></tr>`).join("")}</tbody></table>
 <small>${fmt(c.minimum)}″ shortest exposed${c.minimum === 0 ? " · hub contact" : ""}</small>`
    : "";
  if (!c) return;
  const evaluation = "status" in c ? c.status : undefined;
  return { ...c, canApply: !compare || evaluation === "covered" };
}
