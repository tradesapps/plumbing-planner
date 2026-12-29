import { DEPTH } from "./model";
import { coneCuts, coneWindows, type ConeQuery } from "./cone-window";
import type { Session } from "./session";
import type { Span } from "./segment";
import { adopt } from "./session";

const fmt = (x: number) => String(+x.toFixed(7));
function html(name: string, label: string) {
  return `<div class="adjust"><label>${label}<input type="number" step="any" id="${name}"></label>
 <div><button id="${name}Lo"></button><input type="range" step="any" id="${name}Slider" aria-label="${label} slider"><button id="${name}Hi"></button></div></div>`;
}
export function conePicker(root: HTMLElement, redraw: () => void) {
  root.innerHTML = `<div class="row"><strong>Other fits</strong><button id="closest">Use closest</button></div><div id="intervals"></div>${html("chooseTurn", "Roll (°)")}${html("chooseCut", "Outlet cut (in)")}<small id="cutHint">Roll changes reset the cut to the closest one at that roll.</small>`;
  const byId = (id: string) => root.querySelector<HTMLInputElement>("#" + id)!;
  function control(name: string, choose: (n: number) => void) {
    const field = byId(name),
      slider = byId(name + "Slider"),
      lo = byId(name + "Lo"),
      hi = byId(name + "Hi");
    field.oninput = () => choose(field.valueAsNumber);
    slider.oninput = () => choose(slider.valueAsNumber);
    return (span: Span | undefined, n: number) => {
      const host = field.closest<HTMLElement>(".adjust")!;
      host.hidden = !span;
      if (!span) return;
      const [a, b] = span;
      lo.textContent = fmt(a);
      hi.textContent = fmt(b);
      lo.onclick = () => choose(a);
      hi.onclick = () => choose(b);
      slider.min = String(a);
      slider.max = String(b);
      field.disabled = slider.disabled = lo.disabled = hi.disabled = a === b;
      slider.value = String(n);
      if (document.activeElement !== field) field.value = String(n);
    };
  }
  let turn: number | undefined,
    cut: number | undefined,
    range = 0;
  function reset() {
    turn = cut = undefined;
    range = 0;
    root.hidden = true;
  }
  const angle = control("chooseTurn", (n) => {
    turn = n;
    cut = undefined;
    redraw();
  });
  const length = control("chooseCut", (n) => {
    cut = n;
    redraw();
  });
  byId("closest").onclick = () => {
    reset();
    redraw();
  };
  function options(s: Session, p: number[], r: ConeQuery, preferred: number) {
    const { turns } = coneWindows(s, p, r);
    root.hidden = !turns.length;
    if (!turns.length) return;
    const v = turn ?? preferred;
    const index = turns.findIndex(([a, b]) => v >= a - 1e-10 && v <= b + 1e-10);
    if (index >= 0) range = index;
    const list = byId("intervals");
    list.replaceChildren(
      ...turns.map(([a, b], i) => {
        const btn = document.createElement("button");
        btn.textContent =
          a === b ? fmt(a) + "°" : fmt(a) + "° – " + fmt(b) + "°";
        btn.setAttribute("aria-pressed", String(i === index));
        btn.onclick = () => {
          turn = (a + b) / 2;
          cut = undefined;
          redraw();
        };
        return btn;
      }),
    );
    list.hidden = turns.length < 2;
    angle(turns[range], v);
    length(undefined, 0);
    if (index < 0)
      throw Error(
        "Roll outside the allowed range. Choose a boundary or use closest.",
      );
    const base = coneCuts(s, p, r, v);
    length([base.min.cut, base.max.cut], cut ?? base.fit.cut);
    if (turn === undefined && cut === undefined) return;
    return cut === undefined ? base.fit : coneCuts(s, p, r, v, cut).fit;
  }
  function accept(
    s: Session,
    p: number[],
    r: ConeQuery,
    preferred: number,
    pin?: "last" | "tail",
  ) {
    const { fit } = coneCuts(s, p, r, turn ?? preferred, cut);
    return adopt(s, fit.pose, pin);
  }
  return {
    options,
    accept,
    reset,
    showAccepted(s: Session) {
      turn = s.pose.turn;
      cut = s.pose.tail! + DEPTH;
    },
    get custom() {
      return turn !== undefined || cut !== undefined;
    },
  };
}
