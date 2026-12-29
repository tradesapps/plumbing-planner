import { outletShortfall } from "./outlet-shortfall";
import type { ConeQuery } from "./cone-window";
import type { Session } from "./session";
type Mode = "keepPoint" | "keepAxis";
const number = (x: number) =>
  x > 0 && x < 0.00001 ? "<0.00001" : String(+x.toFixed(5));
export function shortfallPanel(root: HTMLElement, draw: () => void) {
  let mode: Mode | undefined;
  function clear() {
    mode = undefined;
    root.hidden = true;
    root.replaceChildren();
  }
  function compare(s: Session, p: number[], r: ConeQuery) {
    const result = outletShortfall(s, p, r);
    if (result.compatible) {
      clear();
      return;
    }
    root.hidden = false;
    root.innerHTML =
      "<strong>Why it misses</strong><p>Compare one limit at a time. Both previews leave your settings unchanged.</p>";
    function option(id: Mode, label: string, blocked: string | null) {
      const fit = result[id];
      const button = document.createElement("button");
      button.id = id;
      button.setAttribute("aria-pressed", String(mode === id));
      button.disabled = !fit;
      button.textContent = label;
      const sub = document.createElement("span");
      sub.textContent = fit
        ? id === "keepAxis"
          ? number(fit.miss) +
            "″ miss · " +
            number(fit.extraDistance) +
            "″ over"
          : number(fit.degrees) +
            "° off · " +
            number(fit.extraDegrees) +
            "° over"
        : "Unavailable · " + blocked;
      button.appendChild(sub);
      button.onclick = () => {
        mode = mode === id ? undefined : id;
        draw();
      };
      root.appendChild(button);
    }
    option("keepPoint", "Hold position limit", result.pointBlock);
    option("keepAxis", "Hold direction limit", result.axisBlock);
    if (!mode) return;
    const trial = result[mode];
    if (!trial) {
      mode = undefined;
      return;
    }
    const exit = document.createElement("button");
    exit.id = "exitComparison";
    exit.textContent = "Exit comparison";
    exit.onclick = () => {
      mode = undefined;
      draw();
    };
    root.appendChild(exit);
    return { fit: trial, keepPoint: mode === "keepPoint" };
  }
  return {
    clear,
    compare,
    get active() {
      return mode !== undefined;
    },
  };
}
