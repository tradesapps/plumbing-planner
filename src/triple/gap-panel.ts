import { gapLimit } from "./gap-limit";
import type { Challenge } from "./return-batch";
import type { Option3 } from "./catalog";

const format = (x: number, up = false) =>
  ((up ? Math.ceil(x * 1e5) : Math.floor(x * 1e5)) / 1e5).toFixed(5) + "″";
export function gapPanel(
  q: Challenge,
  requested: number,
  display: (p: Option3 | null) => void,
) {
  const panel = document.querySelector<HTMLElement>("#gapLimit")!;
  panel.hidden = !requested;
  panel.replaceChildren();
  if (!requested) return;
  const check = document.createElement("button");
  check.textContent = "How close can we get?";
  check.id = "checkGap";
  const note = document.createElement("p");
  note.setAttribute("aria-live", "polite");
  panel.append(check, note);
  check.onclick = () => {
    const v = gapLimit(q);
    if (v.status === "excluded") {
      note.textContent =
        "Even touching hubs cannot fit in these 27 orders with these stops and trial bodies. Removing the preference alone is insufficient.";
      check.hidden = true;
      return;
    }
    if (!v.p || v.lower === null || v.upper === null) {
      note.textContent = "The spacing limit is still open.";
      check.hidden = true;
      return;
    }
    const p = v.p;
    if (v.lower >= requested)
      throw Error("Candidate contradicts the requested clearance exclusion");
    const margin = Math.min(p.clearance.margin, p.check.margin);
    note.textContent =
      "Both gaps reach " +
      format(v.lower) +
      ". All 27 orders miss " +
      format(v.upper, true) +
      ". The best common gap is " +
      format(Math.max(0, requested - v.upper)) +
      " to " +
      format(requested - v.lower, true) +
      " short. " +
      (v.status === "open" ? "A narrower interval remains undecided. " : "") +
      "Tightest modeled clearance on this option " +
      format(margin) +
      ". Check actual parts.";
    let shown = false;
    const toggle = () => {
      check.textContent = shown
        ? "Restore requested result"
        : "Inspect smaller gap in 3D";
    };
    toggle();
    check.onclick = () => {
      shown = !shown;
      display(shown ? p : null);
      toggle();
    };
  };
}
