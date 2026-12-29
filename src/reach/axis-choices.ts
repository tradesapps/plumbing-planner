import { nearestFree } from "./nearest-free";
import { showMovementFilter } from "./move-filter-view";
import type { MoveOption } from "./move-filter";
import { tapeLabel, movementLabel } from "./tape-label";
import { nearestMark } from "./nearest-mark";
import { nearestHeld } from "./nearest-held";
import { correctAxis } from "./correct-axis";
import type { labPair } from "./lab-pair";
type Report = ReturnType<typeof labPair>;

export function axisChoices(
  host: HTMLElement,
  preview: (offset: number[], cut?: number) => void,
) {
  host.innerHTML = `<div class="tools"><button id="findAxes">Find nearby fits</button>
  <label><input id="reuseAxis" type="checkbox"> Keep cut for one-axis search</label></div>
  <p>Move one coordinate up to ¼″ either way. Up to 256 trials per axis. Aim for a distance gap below 0.00001″.</p>
  <button id="markChoices">Compare 3D moves</button>
  <p>Compare keeping the outlet with tape marks and a custom cut.</p>
  <div id="axisResults" aria-live="polite"></div>`;
  const find = host.querySelector<HTMLButtonElement>("#findAxes")!;
  const same = host.querySelector<HTMLInputElement>("#reuseAxis")!;
  const results = host.querySelector<HTMLElement>("#axisResults")!;
  const clear = () => results.replaceChildren();
  const marks = host.querySelector<HTMLButtonElement>("#markChoices")!;
  same.onchange = clear;
  return (
    a: Report,
    offset: number[] | null,
    reset: boolean,
    requestedCut?: number,
  ) => {
    if (reset || !offset) clear();
    host.hidden = !offset;
    if (!offset) return;
    find.onclick = () => run(false);
    marks.onclick = () => run(true);
    function run(tape: boolean) {
      if (!offset) return;
      clear();
      const title = document.createElement("p");
      title.textContent =
        "Changes from (" + offset.join(", ") + ")″. Choose a row to preview.";
      results.append(title);
      const rows: HTMLButtonElement[] = [];
      function select(button: HTMLButtonElement, next: number[], cut?: number) {
        for (const row of rows)
          row.setAttribute("aria-pressed", String(row === button));
        preview(next, cut);
      }
      const restore = document.createElement("button");
      restore.id = "restoreB";
      restore.textContent = "Restore request";
      restore.onclick = () => select(restore, offset!, requestedCut);
      if (tape) {
        const unique = new Map<string, string>();
        const options: MoveOption[] = [];
        for (const d of [0, 16, 32, 64, 128, -1]) {
          const custom = d === -1;
          const row = document.createElement("button");
          rows.push(row);
          row.id = custom ? "custom" : "gridChoice" + d;
          row.className = "missRow";
          row.disabled = true;
          const label = document.createElement("strong"),
            detail = document.createElement("span");
          row.append(label, detail);
          results.append(row);
          const name = custom ? "Custom" : d ? "1/" + d + "″" : "Keep";
          try {
            const r = custom
              ? nearestFree(a.accepted, a.limits, offset)
              : d
                ? nearestMark(a.accepted, a.limits, offset, d)
                : nearestHeld(a.accepted, a.limits, offset);
            const b = r.best;
            const description = b
              ? custom
                ? "Custom " + Number(b.plan.outlet.toFixed(8)) + "″"
                : d
                  ? name + " grid · " + tapeLabel(b.plan.outlet)
                  : "Keep " + tapeLabel(b.plan.outlet)
              : name;
            options.push({
              key: row.id,
              label: description,
              distance: b?.distance ?? null,
              status: r.status,
              lower: "lower" in r ? r.lower : undefined,
            });
            if (!b) {
              label.textContent = name + " · " + r.status;
              detail.textContent = r.reason;
              continue;
            }
            const cut = b.plan.outlet;
            row.disabled = false;
            const key = JSON.stringify([cut, ...b.adjust]);
            const prior = unique.get(key);
            if (!prior) unique.set(key, name);
            label.textContent =
              name +
              " · " +
              (b.plan.keep && d ? "Keep " : "") +
              (custom ? Number(cut.toFixed(8)) + "″" : tapeLabel(cut)) +
              " · " +
              (b.distance === 0
                ? "No move"
                : "Move " + Number(b.distance.toFixed(7)) + "″");
            detail.textContent =
              (["incomplete", "budget exhausted", "unresolved"].includes(
                r.status,
              )
                ? "Best found · "
                : "") +
              (prior
                ? "Same result as " + prior
                : b.distance === 0
                  ? "Original request fits"
                  : movementLabel(b.adjust));
            row.onclick = () => select(row, b.shift, cut);
          } catch (e) {
            label.textContent = name + " · Check unavailable";
            detail.textContent =
              e instanceof Error ? e.message : "Check inputs.";
          }
        }
        showMovementFilter(results, options);
      } else
        for (const [axisIndex, axis] of ["X", "Y", "Z"].entries()) {
          const row = document.createElement("button");
          rows.push(row);
          row.id = "axis" + axis;
          row.className = "missRow";
          row.disabled = true;
          const label = document.createElement("strong"),
            detail = document.createElement("span");
          row.append(label, detail);
          results.append(row);
          try {
            const r = correctAxis(a.accepted, a.limits, offset, {
              axisIndex,
              travel: 0.25,
              resolution: 0.00001,
              budget: 256,
              reuse: same.checked,
            });
            const { best, status, uncertainty } = r;
            const note = r.trials + " trials · " + status;
            if (best) {
              row.disabled = false;
              label.textContent =
                axis +
                " " +
                (best.adjust > 0 ? "+" : "") +
                Number(best.adjust.toFixed(8)) +
                "″ · " +
                (best.plan.keep
                  ? "Keep outlet"
                  : "Cut " + Number(best.plan.outlet.toFixed(6)) + "″");
              detail.textContent =
                note +
                " · distance gap ≤ " +
                Math.ceil(uncertainty! * 1e8) / 1e8 +
                "″";
              row.onclick = () => select(row, best.shift);
            } else {
              label.textContent =
                axis +
                " · " +
                (status === "excluded"
                  ? "No fit within ±¼″"
                  : status === "blocked"
                    ? "Blocked"
                    : "Still unknown");
              detail.textContent = r.reason ?? note;
            }
          } catch (err) {
            label.textContent = axis + " · Check unavailable";
            detail.textContent =
              err instanceof Error ? err.message : "Check inputs.";
          }
        }
      if (rows.some((row) => !row.disabled)) results.append(restore);
    }
  };
}
