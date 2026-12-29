import { combinedTurn } from "./combined-turn";
import { turnOptions } from "./turn-options";
import { wrap } from "./model";
import type { Session } from "./session";
import type { Plan } from "./lab-connector";

export const turnPanel = `<div id="linkRetarget">
 <button type="button" id="linkFindTurns">Keep cut &amp; find turns</button>
 <div id="linkTurns" hidden>
  <div id="linkTurnReport" role="status"></div>
  <div id="linkTurnButtons"><button id="linkNearest" type="button"></button><button id="linkWidest" type="button"></button></div>
 </div>
</div>`;
const n = (x: number) => Number(x.toFixed(6));
const signed = (v: number) => (v > 0 ? "+" : "") + n(v) + "°";
export function connectTurnPanel(
  get: () => { source: Session; plan: Plan; turn: number; cut?: number },
  set: (turn: number, cut?: number) => void,
) {
  const el = (id: string) => document.getElementById(id)!;
  const buttons = el("linkTurnButtons"),
    box = el("linkTurns"),
    note = el("linkTurnReport");
  const nearest = el("linkNearest"),
    widest = el("linkWidest");
  function clear() {
    box.hidden = buttons.hidden = true;
    note.textContent = "";
    nearest.onclick = widest.onclick = null;
  }
  el("linkFindTurns").onclick = () => {
    clear();
    box.hidden = false;
    try {
      const { source, plan, turn, cut } = get();
      const result = combinedTurn(
        source,
        plan.request,
        plan.source.pose.roll,
        turn,
        cut,
      );
      const options = turnOptions(result);
      const text = [
        (cut === undefined ? "Measured " : "New cut ") +
          n(result.cut) +
          "″ · from " +
          n(turn) +
          "°",
      ];
      if (options) {
        text.push(
          ...result.intervals.map(([a, b]) =>
            a === b
              ? "Checked point " + n(a) + "°"
              : "Checked ≈" + n(a) + "° to " + n(b) + "°",
          ),
        );
        if (options.room)
          text.push("Middle has ≈" + n(options.room) + "° each way.");
        const choose = (value: number) => {
          try {
            set(value, cut);
          } catch (e) {
            clear();
            box.hidden = false;
            note.textContent = (e as Error).message;
          }
        };
        buttons.hidden = false;
        nearest.textContent = "Nearest · " + signed(options.delta);
        nearest.onclick = () => choose(options.near);
        widest.hidden = Math.abs(wrap(options.near - options.center)) < 1e-10;
        widest.textContent = "Middle · " + signed(options.centerDelta);
        widest.onclick = () => choose(options.center);
      } else
        text.push(
          result.possible.length
            ? "No turn verified within this budget."
            : "No shared turn for these settings.",
        );
      if (result.pending.length) text.push("Some angles remain unresolved.");
      note.textContent = text.join("\n");
    } catch (e) {
      note.textContent = (e as Error).message;
    }
  };
  return clear;
}
