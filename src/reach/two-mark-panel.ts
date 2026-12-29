import { twoMarks } from "./two-marks";
import type { Pose } from "./model";
import type { Session } from "./session";
import type { TwoRequest } from "./two-cuts";
import { twoSlice } from "./two-windows";

export function fraction(x: number) {
  let n = Math.round(x * 16) % 16,
    d = 16;
  if (!n) return x + "″";
  while (n % 2 === 0) {
    n /= 2;
    d /= 2;
  }
  return (Math.floor(x) ? Math.floor(x) + " " : "") + n + "/" + d + "″";
}
export function markPanel(el: HTMLElement, select: (p: Pose) => void) {
  el.innerHTML = `<summary></summary><p id="markErrors"></p><div id="markChoices">
 <div class="coords"><label>Connector<select id="linkMark"></select></label><label>Outlet<select id="outMark"></select></label></div>
 <div class="row"><button id="bestMarks">Best pair</button><button id="tryMarks">Preview pair</button></div></div>
 <small>Each pair uses the best allowed turn. Nominal cuts only. No allowance for saw or setting error.</small>`;
  const link = el.querySelector<HTMLSelectElement>("#linkMark")!,
    out = el.querySelector<HTMLSelectElement>("#outMark")!;
  const summary = el.querySelector("summary")!,
    tip = el.querySelector<HTMLElement>("#markErrors")!;
  let previous = "";
  return (s: Session, p: number[], r: TwoRequest) => {
    const signature = JSON.stringify([s, p, r]);
    const result = twoMarks(s, p, r);
    const { best, rounded, count, rows } = result;
    el.hidden = false;
    summary.textContent =
      "1/16″ tape · " +
      count +
      (count === 1 ? " pair" : " pairs") +
      " within limits";
    el.querySelector<HTMLElement>("#markChoices")!.hidden = !count;
    if (!best || !rounded) {
      tip.textContent = result.failure;
      return;
    }
    const line = (name: string, x: typeof best) =>
      name +
      " " +
      fraction(x.connector) +
      " + " +
      fraction(x.outlet) +
      " · " +
      Number(x.miss.toFixed(5)) +
      "″ miss";
    tip.textContent = line("Rounded", rounded) + "\n" + line("Best", best);
    if (!count) return;
    if (previous === signature) return;
    previous = signature;
    link.replaceChildren(
      ...rows.map(
        (row) => new Option(fraction(row.connector), String(row.connector)),
      ),
    );
    function outlets() {
      const row = rows[link.selectedIndex];
      out.replaceChildren(
        ...Array.from(
          { length: row.count },
          (_, i) =>
            new Option(
              fraction(row.first + i / 16),
              String(row.first + i / 16),
            ),
        ),
      );
      out.value = String(row.best);
    }
    link.onchange = outlets;
    function highlight() {
      link.value = String(best!.connector);
      outlets();
      out.value = String(best!.outlet);
    }
    highlight();
    function show() {
      select(
        twoSlice(s, p, r, best!.pose.turn, +link.value, +out.value).fit.pose,
      );
    }
    el.querySelector<HTMLButtonElement>("#bestMarks")!.onclick = () => {
      highlight();
      show();
    };
    el.querySelector<HTMLButtonElement>("#tryMarks")!.onclick = show;
  };
}
