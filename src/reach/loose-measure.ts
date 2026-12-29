import { measuredOutlet } from "./measured-outlet";
import type { pendingOptions } from "./pending-finish";
import type { Session } from "./session";
import { DEPTH } from "./model";
import { tapeLabel } from "./tape-label";

type Record = ReturnType<typeof pendingOptions>;
const fmt = (n: number) => Number(n.toFixed(8)) + "″";
export const format = (x: number) =>
  x > 0 && Number.isInteger(x * 128) ? tapeLabel(x) : fmt(x);
export function looseMeasure(host: HTMLElement, refresh: () => void) {
  const box = document.createElement("details");
  box.id = "measurePiece";
  box.innerHTML =
    '<summary>Check a pipe in hand</summary><label>Full cut · in<input type="number" id="actualPipe" step="any" min="0" inputmode="decimal"></label><div class="presets row"><button id="cutA">A</button><button id="cutB">B</button><button id="myPipe">Original</button></div><div id="tapeBars"></div><p id="measuredStatus" role="status"></p><small>Orange is inside the hub. Limits include the saved uncertainties. A boundary has no extra room.</small>';
  host.querySelector(".endList")!.before(box);
  const input = box.querySelector<HTMLInputElement>("input")!;
  const id = (k: string) => box.querySelector<HTMLButtonElement>("#" + k)!;
  box.ontoggle = refresh;
  input.oninput = refresh;
  const value = () => input.valueAsNumber;
  function reset() {
    input.value = "";
    box.open = false;
  }
  function compare(s: Session, r: Record) {
    if (!box.open) return null;
    const cut = value();
    const original = r.pending.original.pose.tail! + DEPTH;
    for (const [i, k] of ["cutA", "cutB", "myPipe"].entries()) {
      const length = i === 2 ? original : r.plans[i].cut;
      id(k).textContent = ["A", "B", "Original"][i] + " · " + format(length);
      id(k).onclick = () => {
        input.value = String(length);
        refresh();
      };
    }
    const ok = Number.isFinite(cut) && cut > 0;
    const result = measuredOutlet(s, r.pending, ok ? cut : original);
    const max = Math.max(
      ...result.options.map((x) => x.range[1]),
      ok ? cut : 0,
    );
    const pct = (x: number) => (100 * x) / max + "%";
    id("tapeBars").innerHTML = result.options
      .map(
        ({ range: [a, b] }, i) =>
          "<div><b>" +
          (i ? "B" : "A") +
          "</b> " +
          fmt(a) +
          " – " +
          fmt(b) +
          '<div class="measureLine"><i style="width:' +
          pct(DEPTH) +
          '"></i><b style="left:' +
          pct(a) +
          ";width:" +
          pct(b - a) +
          '"></b>' +
          (ok ? '<em style="left:' + pct(cut) + '"></em>' : "") +
          "</div></div>",
      )
      .join("");
    id("measuredStatus").textContent = !ok
      ? "Enter the full pipe length or choose a preset."
      : cut <= DEPTH
        ? "The pipe would not extend beyond the ¾″ socket."
        : format(cut - DEPTH) +
          " exposed. " +
          (result.common
            ? "Shared range " +
              fmt(result.common[0]) +
              " – " +
              fmt(result.common[1]) +
              "."
            : "The ranges do not overlap.");
    return ok ? result : undefined;
  }
  return { compare, reset };
}
