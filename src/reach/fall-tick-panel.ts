import { fallTicks } from "./fall-ticks";
import { fraction } from "./wrap-panel";
import { pipeWrap } from "./wrap-mark";
import type { Session } from "./session";
import type { Limits } from "./fall-aim";
export const tickPanel = `<details id="driftTape" hidden><summary>Try connector marks</summary>
<div class="row"><label for="driftWrap">Full wrap (in)</label><input id="driftWrap" type="number" step="any" min="1" max="100" placeholder="${pipeWrap.toFixed(4)}"></div>
<div class="row"><label for="driftDivision">Tape marks</label><select id="driftDivision"><option value="16">1/16″</option><option value="32">1/32″</option></select></div>
<small>Blank uses 2⅜″ OD. Look downstream. Zero follows the first inlet axis projected onto the connector cross-section.</small>
<button type="button" id="findDriftTicks">Check marks for fall and end</button>
<small id="driftTotal" role="status"></small>
<select id="tickPreview" aria-label="Preview connector mark" hidden></select></details>`;

export function drawTicks(
  s: Session,
  minimum: number,
  first: number,
  second: number,
  limits: Limits,
  preview: (turn: number) => void,
) {
  const el = (id: string) => document.getElementById(id)!;
  const wrap = el("driftWrap") as HTMLInputElement;
  const list = el("tickPreview") as HTMLSelectElement;
  const out = el("driftTotal");
  el("driftTape").hidden = false;
  list.hidden = true;
  list.replaceChildren();
  out.textContent = "";
  el("findDriftTicks").onclick = () => {
    try {
      const division = Number((el("driftDivision") as HTMLSelectElement).value);
      const t = fallTicks(
        s,
        minimum,
        first,
        second,
        limits,
        wrap.value === "" && !wrap.validity.badInput
          ? undefined
          : wrap.valueAsNumber,
        division,
      );
      out.textContent =
        t.choices.length +
        " of " +
        t.tested +
        " verified · " +
        t.rejected +
        " rejected · " +
        t.unresolved.length +
        " unresolved. " +
        t.note;
      if (!t.choices.length) return;
      list.replaceChildren(
        new Option("Preview a connector mark…", ""),
        ...t.choices.map(({ inches, turn, exit }) => {
          const distance =
            inches === 0
              ? "Zero"
              : fraction(Math.abs(inches!), division) +
                "″ " +
                (inches! > 0 ? "CW" : "CCW");
          return new Option(
            distance +
              " · " +
              Number(turn.toFixed(4)) +
              "° · " +
              (exit === null ? "vertical" : Number(exit.toFixed(4)) + " in/ft"),
            String(turn),
          );
        }),
      );
      list.hidden = false;
      list.onchange = () => {
        if (list.value !== "") preview(Number(list.value));
      };
    } catch (e) {
      out.textContent = (e as Error).message;
    }
  };
  // Stop a selection event bubbling to the parent before change runs.
  list.oninput = (event) => event.stopPropagation();
}
